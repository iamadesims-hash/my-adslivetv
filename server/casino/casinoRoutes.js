import express from "express";
import crypto from "crypto";
import {
  adsgamonStore,
  extractBearerOrAdminToken,
  getWallet,
  isAuthorizedAdminToken,
  persistNow as persistAdSGamOnNow,
  pushNotification,
  recordWalletTransaction,
  resolveVerifiedActorUser,
} from "../adsgamon/store.js";
import {
  CASINO_SLOT_CATEGORIES,
  CASINO_SLOT_GAMES,
  CASINO_SLOT_GAMES_MAP,
} from "./gameConfigs.js";
import { evaluateSlotSpin, hashServerSeed, verifySpinResult } from "./rngEngine.js";
import { evaluateGameLicense } from "./licensingGuard.js";
import {
  casinoHubStore,
  ensurePlayerSeed,
  hashVoucherPin,
  logBrandAudit,
  logCasinoHubAdmin,
  persistCasinoHubNow,
  rotatePlayerSeed,
  schedulePersistCasinoHub,
} from "./store.js";
import {
  broadcastGameStatus,
  broadcastJackpotUpdate,
  broadcastTickerWin,
} from "./wsBroadcaster.js";

function maskPlayerName(name) {
  const clean = String(name || "Player").trim();
  if (clean.length <= 3) return `${clean}***`;
  return `${clean.slice(0, 4)}***`;
}

async function maybeSendTelegramBigWinAlert({ playerName, gameTitle, multiplier, payout }) {
  const token = String(process.env.TELEGRAM_BOT_TOKEN || "").trim();
  const chatId = String(process.env.TELEGRAM_CHAT_ID || "").trim();
  if (!token || !chatId) return;
  try {
    const text = `🎰 BIG WIN ALERT (${multiplier}x)\nGame: ${gameTitle}\nPlayer: ${maskPlayerName(
      playerName
    )}\nPayout: ₦${Number(payout).toLocaleString()}`;
    await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text }),
    });
  } catch {
    // Non-blocking alert
  }
}

export function createCasinoHubRouter({ adminSessionToken } = {}) {
  const router = express.Router();

  function requireCasinoAdmin(req, res, next) {
    const token = extractBearerOrAdminToken(req);
    const authorized = isAuthorizedAdminToken(token, adminSessionToken, ["ADMINISTRATOR", "ADMIN"]);
    if (authorized) {
      req.adminActor = authorized.actor || process.env.ADMIN_EMAIL || "Administrator";
      return next();
    }
    return res.status(401).json({ error: "Administrator authorization required for Casino controls." });
  }

  function serializeGame(game, userFavoritesSet) {
    const setting = casinoHubStore.gameSettings[game.internalId] || {};
    const lic = casinoHubStore.licenses[game.internalId] || {};
    const isActive =
      setting.isActive !== false && lic.isActive !== false && lic.killSwitch !== true;
    const activeBrand =
      casinoHubStore.globalBrandMode === "LICENSED_RGS"
        ? lic.aggregatorCode || "Licensed RGS"
        : setting.studioBrand || game.studioBrand;
    const playerHash = game.internalId
      .split("")
      .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    const livePlayers = isActive ? 140 + ((playerHash * 17 + Math.floor(Date.now() / 15000)) % 420) : 0;

    return {
      internalId: game.internalId,
      displayTitle: setting.displayTitle || game.displayTitle,
      originalEditionLabel: game.originalEditionLabel,
      tagline: game.tagline,
      mechanicType: game.mechanicType,
      layout: game.layout,
      paylines: game.paylines,
      rtpPct: Number(setting.rtpPct ?? game.rtpPct),
      volatility: setting.volatility || game.volatility,
      maxWinMult: game.maxWinMult,
      minBet: Number(setting.minBet ?? game.minBet),
      maxBet: Number(setting.maxBet ?? game.maxBet),
      extraBetEnabled: game.extraBetEnabled,
      isHot: setting.isHot !== undefined ? Boolean(setting.isHot) : game.isHot,
      isActive,
      categories: game.categories,
      studioBrand: activeBrand,
      providerBadge:
        casinoHubStore.globalBrandMode === "LICENSED_RGS"
          ? "RGS"
          : setting.providerBadge || game.providerBadge || "ADS",
      licensingMode: lic.licensingMode || game.licensingMode,
      aggregatorCode: lic.aggregatorCode || game.aggregatorCode,
      contractId: lic.contractId || game.contractId,
      licenseExpiresAt: lic.licenseExpiresAt || null,
      jurisdictionAllowlist: lic.jurisdictionAllowlist || game.jurisdictionAllowlist,
      killSwitch: Boolean(lic.killSwitch),
      theme: game.theme,
      symbols: game.symbols,
      specialReel: game.specialReel || null,
      rules: game.rules,
      livePlayers,
      isFavorite: userFavoritesSet.has(game.internalId),
    };
  }

  // ------------------------------------------------------------------
  // 1. CATALOG, JACKPOT, FAVORITES & PROVABLY FAIR SEEDS
  // ------------------------------------------------------------------
  router.get("/games", (req, res) => {
    const user = resolveVerifiedActorUser(req, null);
    const userId = user?.id || "guest";
    const favs = new Set(Array.isArray(casinoHubStore.favorites[userId]) ? casinoHubStore.favorites[userId] : []);
    const seedInfo = user ? ensurePlayerSeed(user.id) : null;

    res.json({
      categories: CASINO_SLOT_CATEGORIES,
      games: CASINO_SLOT_GAMES.map((g) => serializeGame(g, favs)),
      jackpot: casinoHubStore.jackpot,
      marqueeText: casinoHubStore.marqueeText,
      promoBanner: casinoHubStore.promoBanner,
      bigWinTicker: casinoHubStore.bigWinTicker.slice(0, 12),
      globalBrandMode: casinoHubStore.globalBrandMode,
      showOriginalEditionBadge: casinoHubStore.showOriginalEditionBadge,
      wallet: user ? getWallet(user.id) : null,
      provablyFair: seedInfo
        ? {
            serverSeedHash: hashServerSeed(seedInfo.serverSeed),
            clientSeed: seedInfo.clientSeed,
            nonce: seedInfo.nonce,
            prevServerSeed: seedInfo.prevServerSeed,
            prevServerSeedHash: seedInfo.prevServerSeedHash,
          }
        : null,
    });
  });

  router.get("/jackpot", (_req, res) => {
    res.json({ jackpot: casinoHubStore.jackpot });
  });

  router.post("/favorites", (req, res) => {
    const user = resolveVerifiedActorUser(req, res);
    if (!user) return;
    const gameId = String(req.body?.gameInternalId || req.body?.gameId || "").trim();
    if (!CASINO_SLOT_GAMES_MAP[gameId]) {
      return res.status(404).json({ error: "Game not found." });
    }
    const existing = Array.isArray(casinoHubStore.favorites[user.id])
      ? casinoHubStore.favorites[user.id]
      : [];
    const has = existing.includes(gameId);
    casinoHubStore.favorites[user.id] = has
      ? existing.filter((id) => id !== gameId)
      : [gameId, ...existing];
    persistCasinoHubNow();
    res.json({
      success: true,
      favorited: !has,
      favorites: casinoHubStore.favorites[user.id],
    });
  });

  // ------------------------------------------------------------------
  // 2. ATOMIC, IDEMPOTENT, LICENSE-GUARDED PROVABLY FAIR SPIN
  // ------------------------------------------------------------------
  router.post("/spin", (req, res) => {
    const gameId = String(req.body?.gameInternalId || req.body?.gameId || "").trim();
    const game = CASINO_SLOT_GAMES_MAP[gameId];
    if (!game) return res.status(404).json({ error: "Slot game not found." });

    const mode = String(req.body?.mode || "DEMO").toUpperCase() === "REAL" ? "REAL" : "DEMO";
    const idempotencyKey = String(
      req.headers["x-idempotency-key"] || req.body?.idempotencyKey || ""
    ).trim();

    if (idempotencyKey && casinoHubStore.idempotency[idempotencyKey]) {
      return res.json({
        ...casinoHubStore.idempotency[idempotencyKey].response,
        replayed: true,
      });
    }

    const countryCode = String(
      req.headers["x-country-code"] || req.body?.countryCode || "NG"
    ).toUpperCase();
    const setting = casinoHubStore.gameSettings[gameId] || {};
    const lic = casinoHubStore.licenses[gameId] || {};

    const licenseCheck = evaluateGameLicense({
      gameConfig: { ...game, ...setting },
      licenseRecord: lic,
      mode,
      countryCode,
      globalBrandMode: casinoHubStore.globalBrandMode,
    });
    if (!licenseCheck.allowed) {
      return res.status(403).json({
        error: licenseCheck.reason,
        code: licenseCheck.code,
      });
    }

    const user = mode === "REAL" ? resolveVerifiedActorUser(req, res) : resolveVerifiedActorUser(req, null);
    if (mode === "REAL" && !user) return;

    const minBet = Number(setting.minBet ?? game.minBet);
    const maxBet = Number(setting.maxBet ?? game.maxBet);
    const betAmount = Math.round(Number(req.body?.betAmount || minBet) * 100) / 100;
    if (!Number.isFinite(betAmount) || betAmount < minBet || betAmount > maxBet) {
      return res.status(400).json({
        error: `Bet amount must be between ₦${minBet.toLocaleString()} and ₦${maxBet.toLocaleString()}.`,
      });
    }

    const extraBet = Boolean(req.body?.extraBet && game.extraBetEnabled);
    const effectiveStake = Number((extraBet ? betAmount * 1.5 : betAmount).toFixed(2));

    // Atomic real-money debit BEFORE resolving outcome
    if (mode === "REAL" && user) {
      try {
        recordWalletTransaction({
          userId: user.id,
          type: "GAME_BET",
          walletBucket: "MAIN",
          delta: -effectiveStake,
          gateway: "INTERNAL",
          metadata: {
            module: "CASINO_HUB",
            game: game.displayTitle,
            gameId,
            idempotencyKey: idempotencyKey || undefined,
          },
        });
      } catch (err) {
        return res.status(400).json({ error: err?.message || "Insufficient wallet balance." });
      }
    }

    const actorId = user?.id || "demo_guest";
    const seedState = ensurePlayerSeed(actorId, req.body?.clientSeed || null);
    const spinNonce = seedState.nonce + 1;
    seedState.nonce = spinNonce;

    const outcome = evaluateSlotSpin({
      game: { ...game, rtpPct: Number(setting.rtpPct ?? game.rtpPct) },
      betAmount,
      serverSeed: seedState.serverSeed,
      clientSeed: seedState.clientSeed,
      nonce: spinNonce,
      rtpOverridePct: Number(setting.rtpPct ?? game.rtpPct),
      extraBet,
    });

    // Credit real-money win atomically
    let updatedWallet = null;
    if (mode === "REAL" && user) {
      if (outcome.payout > 0) {
        recordWalletTransaction({
          userId: user.id,
          type: "GAME_WIN",
          walletBucket: "MAIN",
          delta: outcome.payout,
          gateway: "INTERNAL",
          metadata: {
            module: "CASINO_HUB",
            game: game.displayTitle,
            multiplier: outcome.totalMultiplier,
            nonce: spinNonce,
          },
        });
      }
      // Contribute to progressive jackpot pool
      const contribPct = Math.max(0, Math.min(5, Number(casinoHubStore.jackpot.contributionPct || 0.5)));
      const contrib = Number((effectiveStake * (contribPct / 100)).toFixed(2));
      casinoHubStore.jackpot.currentAmount = Number(
        (casinoHubStore.jackpot.currentAmount + contrib).toFixed(2)
      );
      casinoHubStore.jackpot.updatedAt = new Date().toISOString();
      broadcastJackpotUpdate();
      updatedWallet = getWallet(user.id);
      persistAdSGamOnNow();
    }

    const spinRecord = {
      id: `spn_${crypto.randomBytes(5).toString("hex")}`,
      idempotencyKey: idempotencyKey || null,
      userId: actorId,
      playerName: user?.fullName || "Demo Player",
      gameInternalId: gameId,
      gameTitle: setting.displayTitle || game.displayTitle,
      mode,
      currency: "NGN",
      betAmount: outcome.betAmount,
      effectiveStake: outcome.effectiveStake,
      payout: outcome.payout,
      netProfit: outcome.netProfit,
      totalMultiplier: outcome.totalMultiplier,
      featureTriggered: outcome.featureTriggered,
      provablyFair: outcome.provablyFair,
      createdAt: new Date().toISOString(),
    };

    casinoHubStore.spins.unshift(spinRecord);
    if (casinoHubStore.spins.length > 600) {
      casinoHubStore.spins = casinoHubStore.spins.slice(0, 600);
    }

    // Broadcast big wins >= 50x to live marquee ticker
    if (outcome.isTickerWin) {
      const tickerEntry = {
        id: spinRecord.id,
        playerName: maskPlayerName(spinRecord.playerName),
        gameTitle: spinRecord.gameTitle,
        multiplier: outcome.totalMultiplier,
        payout: outcome.payout,
        currency: "NGN",
        createdAt: spinRecord.createdAt,
      };
      casinoHubStore.bigWinTicker.unshift(tickerEntry);
      if (casinoHubStore.bigWinTicker.length > 30) {
        casinoHubStore.bigWinTicker = casinoHubStore.bigWinTicker.slice(0, 30);
      }
      broadcastTickerWin(tickerEntry);
      if (mode === "REAL") {
        void maybeSendTelegramBigWinAlert({
          playerName: spinRecord.playerName,
          gameTitle: spinRecord.gameTitle,
          multiplier: outcome.totalMultiplier,
          payout: outcome.payout,
        });
      }
    }

    // Automated high-payout risk alert
    if (mode === "REAL" && outcome.payout >= 250000) {
      casinoHubStore.riskAlerts.unshift({
        id: `rsk_${crypto.randomBytes(4).toString("hex")}`,
        severity: outcome.totalMultiplier >= 100 ? "HIGH" : "MEDIUM",
        playerName: spinRecord.playerName,
        userId: actorId,
        gameTitle: spinRecord.gameTitle,
        detail: `High payout of ₦${outcome.payout.toLocaleString()} (${outcome.totalMultiplier}x).`,
        createdAt: new Date().toISOString(),
      });
    }

    const responsePayload = {
      success: true,
      spinId: spinRecord.id,
      mode,
      outcome,
      wallet: updatedWallet,
      jackpot: casinoHubStore.jackpot,
      licenseBadge: licenseCheck.studioBrand,
    };

    if (idempotencyKey) {
      casinoHubStore.idempotency[idempotencyKey] = {
        response: responsePayload,
        createdAt: Date.now(),
      };
      const keys = Object.keys(casinoHubStore.idempotency);
      if (keys.length > 500) {
        delete casinoHubStore.idempotency[keys[0]];
      }
    }

    schedulePersistCasinoHub();
    res.json(responsePayload);
  });

  router.post("/seed/rotate", (req, res) => {
    const user = resolveVerifiedActorUser(req, res);
    if (!user) return;
    const rotated = rotatePlayerSeed(user.id, req.body?.clientSeed || null);
    res.json({ success: true, ...rotated });
  });

  router.post("/verify", (req, res) => {
    const { gameInternalId, betAmount = 100, serverSeed, clientSeed, nonce = 1, extraBet = false } = req.body || {};
    const game = CASINO_SLOT_GAMES_MAP[String(gameInternalId || "")];
    if (!game) return res.status(404).json({ error: "Game not found." });
    if (!serverSeed || !clientSeed) {
      return res.status(400).json({ error: "serverSeed and clientSeed are required to verify." });
    }
    const setting = casinoHubStore.gameSettings[game.internalId] || {};
    const verified = verifySpinResult({
      game,
      betAmount: Number(betAmount) || 100,
      serverSeed,
      clientSeed,
      nonce: Number(nonce) || 1,
      rtpPct: Number(setting.rtpPct ?? game.rtpPct),
      extraBet: Boolean(extraBet),
    });
    res.json({ success: true, verified });
  });

  router.get("/history", (req, res) => {
    const user = resolveVerifiedActorUser(req, null);
    const limit = Math.max(5, Math.min(100, Number(req.query.limit) || 30));
    const offset = Math.max(0, Number(req.query.offset) || 0);
    const list = user
      ? casinoHubStore.spins.filter((s) => s.userId === user.id || s.userId === "demo_guest")
      : casinoHubStore.spins.slice(0, 30);
    res.json({
      total: list.length,
      items: list.slice(offset, offset + limit),
    });
  });

  // ------------------------------------------------------------------
  // 3. AGENT REFERRAL & SHOP CASHIER VOUCHER TERMINAL
  // ------------------------------------------------------------------
  router.get("/agent/summary", (req, res) => {
    const user = resolveVerifiedActorUser(req, res);
    if (!user) return;
    const realSpins = casinoHubStore.spins.filter((s) => s.mode === "REAL");
    const turnover = realSpins.reduce((sum, s) => sum + Number(s.effectiveStake || 0), 0);
    const commissionPct = 0.8;
    const estCommission = Number(((turnover * commissionPct) / 100).toFixed(2));
    const baseAppUrl = process.env.PUBLIC_URL || process.env.APP_URL || "https://bet.adslivetv.xyz";
    const refCode = user.referralCode || `ADS-${user.id.slice(-6).toUpperCase()}`;

    res.json({
      referralCode: refCode,
      referralLink: `${baseAppUrl.replace(/\/$/, "")}/casino?ref=${encodeURIComponent(refCode)}`,
      commissionPct,
      totalTurnoverNgn: turnover,
      estCommissionNgn: estCommission,
      recentVouchers: casinoHubStore.vouchers.slice(0, 20),
    });
  });

  router.post("/agent/voucher", (req, res) => {
    const user = resolveVerifiedActorUser(req, res);
    if (!user) return;
    const amount = Math.round(Number(req.body?.amountNgn || 0));
    if (!Number.isFinite(amount) || amount < 100 || amount > 500000) {
      return res.status(400).json({ error: "Voucher amount must be between ₦100 and ₦500,000." });
    }
    const rawPin = `ADS-${crypto.randomBytes(2).toString("hex").toUpperCase()}-${crypto
      .randomBytes(2)
      .toString("hex")
      .toUpperCase()}`;
    const voucher = {
      id: `vch_${crypto.randomBytes(4).toString("hex")}`,
      pinHash: hashVoucherPin(rawPin),
      maskedPin: `ADS-••••-${rawPin.slice(-4)}`,
      amountNgn: amount,
      createdBy: user.fullName || user.email,
      redeemedBy: null,
      status: "ACTIVE",
      createdAt: new Date().toISOString(),
      redeemedAt: null,
    };
    casinoHubStore.vouchers.unshift(voucher);
    logCasinoHubAdmin(user.fullName || "Agent", "SHOP_VOUCHER_CREATED", voucher.maskedPin, `₦${amount}`);
    persistCasinoHubNow();
    res.status(201).json({
      success: true,
      pinCode: rawPin, // returned once at issuance only
      voucher: {
        id: voucher.id,
        maskedPin: voucher.maskedPin,
        amountNgn: voucher.amountNgn,
        status: voucher.status,
        createdAt: voucher.createdAt,
      },
    });
  });

  router.post("/agent/voucher/redeem", (req, res) => {
    const user = resolveVerifiedActorUser(req, res);
    if (!user) return;
    const pin = String(req.body?.pinCode || "").trim().toUpperCase();
    if (!pin) return res.status(400).json({ error: "Enter a valid voucher PIN." });
    const pinHash = hashVoucherPin(pin);
    const voucher = casinoHubStore.vouchers.find((v) => v.pinHash === pinHash);
    if (!voucher) return res.status(404).json({ error: "Voucher PIN not found." });
    if (voucher.status !== "ACTIVE") {
      return res.status(409).json({ error: `Voucher has already been ${voucher.status.toLowerCase()}.` });
    }
    voucher.status = "REDEEMED";
    voucher.redeemedBy = user.fullName || user.id;
    voucher.redeemedAt = new Date().toISOString();

    recordWalletTransaction({
      userId: user.id,
      type: "DEPOSIT",
      walletBucket: "MAIN",
      delta: voucher.amountNgn,
      gateway: "INTERNAL",
      metadata: { voucherMasked: voucher.maskedPin, module: "SHOP_CASHIER" },
    });
    persistCasinoHubNow();
    persistAdSGamOnNow();
    res.json({
      success: true,
      amountNgn: voucher.amountNgn,
      wallet: getWallet(user.id),
    });
  });

  // ------------------------------------------------------------------
  // 4. SUPER ADMIN CASINO CONTROL & COMPLIANCE PANELS
  // ------------------------------------------------------------------
  function buildAdminOverview() {
    const realSpins = casinoHubStore.spins.filter((s) => s.mode === "REAL");
    const totalWagered = Number(
      realSpins.reduce((s, x) => s + Number(x.effectiveStake || 0), 0).toFixed(2)
    );
    const totalPayouts = Number(
      realSpins.reduce((s, x) => s + Number(x.payout || 0), 0).toFixed(2)
    );
    const ggr = Number((totalWagered - totalPayouts).toFixed(2));
    const netProfit = Number((ggr * 0.92).toFixed(2));

    const gameStats = CASINO_SLOT_GAMES.map((g) => {
      const gSpins = realSpins.filter((s) => s.gameInternalId === g.internalId);
      const wagered = gSpins.reduce((s, x) => s + Number(x.effectiveStake || 0), 0);
      const paid = gSpins.reduce((s, x) => s + Number(x.payout || 0), 0);
      const setting = casinoHubStore.gameSettings[g.internalId] || {};
      const lic = casinoHubStore.licenses[g.internalId] || {};
      return {
        internalId: g.internalId,
        displayTitle: setting.displayTitle || g.displayTitle,
        studioBrand: setting.studioBrand || g.studioBrand,
        providerBadge: setting.providerBadge || g.providerBadge,
        rtpPct: Number(setting.rtpPct ?? g.rtpPct),
        volatility: setting.volatility || g.volatility,
        minBet: Number(setting.minBet ?? g.minBet),
        maxBet: Number(setting.maxBet ?? g.maxBet),
        isHot: setting.isHot !== undefined ? Boolean(setting.isHot) : g.isHot,
        isActive: setting.isActive !== false && lic.killSwitch !== true,
        spinsCount: gSpins.length,
        wagered: Number(wagered.toFixed(2)),
        payouts: Number(paid.toFixed(2)),
        ggr: Number((wagered - paid).toFixed(2)),
        license: lic,
      };
    });

    const players = Object.values(adsgamonStore.users || {}).map((u) => ({
      id: u.id,
      fullName: u.fullName,
      email: u.email,
      wallet: getWallet(u.id),
    }));

    return {
      kpis: {
        totalWagered,
        totalPayouts,
        ggr,
        netProfit,
        totalRealSpins: realSpins.length,
        totalDemoSpins: casinoHubStore.spins.length - realSpins.length,
        activeGames: gameStats.filter((g) => g.isActive).length,
        totalGames: gameStats.length,
        enforcementMode: process.env.CASINO_LICENSE_ENFORCEMENT || "strict",
        rgsConfigured: Boolean(process.env.CASINO_RGS_API_URL && process.env.CASINO_RGS_API_KEY),
      },
      globalBrandMode: casinoHubStore.globalBrandMode,
      showOriginalEditionBadge: casinoHubStore.showOriginalEditionBadge,
      marqueeText: casinoHubStore.marqueeText,
      promoBanner: casinoHubStore.promoBanner,
      jackpot: casinoHubStore.jackpot,
      gameStats,
      players,
      riskAlerts: casinoHubStore.riskAlerts.slice(0, 40),
      adminLogs: casinoHubStore.adminLogs.slice(0, 100),
      brandAuditLogs: casinoHubStore.brandAuditLogs.slice(0, 100),
    };
  }

  router.get("/admin/settings", requireCasinoAdmin, (_req, res) => {
    res.json(buildAdminOverview());
  });

  router.get("/admin/overview", requireCasinoAdmin, (_req, res) => {
    res.json(buildAdminOverview());
  });

  router.post("/admin/settings", requireCasinoAdmin, (req, res) => {
    const body = req.body || {};

    if (body.gamePatch && body.gamePatch.internalId) {
      const id = String(body.gamePatch.internalId);
      const target = casinoHubStore.gameSettings[id];
      if (!target) return res.status(404).json({ error: "Game setting not found." });
      const prev = { ...target };

      if (body.gamePatch.rtpPct !== undefined) {
        const rtp = Number(body.gamePatch.rtpPct);
        if (Number.isFinite(rtp)) target.rtpPct = Math.max(88, Math.min(98.5, Number(rtp.toFixed(2))));
      }
      if (body.gamePatch.volatility && ["LOW", "MEDIUM", "HIGH"].includes(body.gamePatch.volatility)) {
        target.volatility = body.gamePatch.volatility;
      }
      if (body.gamePatch.minBet !== undefined) {
        const min = Number(body.gamePatch.minBet);
        if (Number.isFinite(min) && min >= 10) target.minBet = Math.round(min);
      }
      if (body.gamePatch.maxBet !== undefined) {
        const max = Number(body.gamePatch.maxBet);
        if (Number.isFinite(max) && max >= target.minBet) target.maxBet = Math.round(max);
      }
      if (body.gamePatch.isHot !== undefined) target.isHot = Boolean(body.gamePatch.isHot);
      if (body.gamePatch.isActive !== undefined) {
        target.isActive = Boolean(body.gamePatch.isActive);
        if (casinoHubStore.licenses[id]) casinoHubStore.licenses[id].isActive = target.isActive;
      }

      logCasinoHubAdmin(
        req.adminActor,
        "GAME_SETTINGS_UPDATED",
        id,
        `RTP ${target.rtpPct}% · Min ₦${target.minBet} · Active ${target.isActive}`
      );
      logBrandAudit(req.adminActor, "GAME_CONFIG_CHANGED", id, prev, { ...target });
      broadcastGameStatus(id, { isActive: target.isActive, isHot: target.isHot, rtpPct: target.rtpPct });
    }

    if (typeof body.marqueeText === "string") {
      casinoHubStore.marqueeText = body.marqueeText.trim().slice(0, 400);
      logCasinoHubAdmin(req.adminActor, "MARQUEE_UPDATED", "LOBBY", casinoHubStore.marqueeText);
    }

    if (body.promoBanner && typeof body.promoBanner === "object") {
      casinoHubStore.promoBanner = {
        ...casinoHubStore.promoBanner,
        title: String(body.promoBanner.title ?? casinoHubStore.promoBanner.title).slice(0, 80),
        subtitle: String(body.promoBanner.subtitle ?? casinoHubStore.promoBanner.subtitle).slice(0, 200),
        ctaLabel: String(body.promoBanner.ctaLabel ?? casinoHubStore.promoBanner.ctaLabel).slice(0, 32),
        active: Boolean(body.promoBanner.active ?? casinoHubStore.promoBanner.active),
      };
      logCasinoHubAdmin(req.adminActor, "PROMO_BANNER_UPDATED", "LOBBY", casinoHubStore.promoBanner.title);
    }

    if (body.jackpot && typeof body.jackpot === "object") {
      if (body.jackpot.contributionPct !== undefined) {
        const c = Number(body.jackpot.contributionPct);
        if (Number.isFinite(c)) casinoHubStore.jackpot.contributionPct = Math.max(0.1, Math.min(5, c));
      }
      if (body.jackpot.seedAmount !== undefined) {
        const s = Number(body.jackpot.seedAmount);
        if (Number.isFinite(s) && s >= 100000) casinoHubStore.jackpot.seedAmount = s;
      }
      if (body.jackpot.action === "TRIGGER_RESET") {
        casinoHubStore.jackpot.lastTriggeredAt = new Date().toISOString();
        casinoHubStore.jackpot.lastWinnerAmount = casinoHubStore.jackpot.currentAmount;
        casinoHubStore.jackpot.lastWinnerName = String(body.jackpot.winnerName || "VIP_Winner").slice(0, 40);
        casinoHubStore.jackpot.currentAmount = casinoHubStore.jackpot.seedAmount;
        logCasinoHubAdmin(
          req.adminActor,
          "JACKPOT_TRIGGER_RESET",
          casinoHubStore.jackpot.lastWinnerName,
          `Reset pool to ₦${casinoHubStore.jackpot.seedAmount.toLocaleString()}`
        );
      }
      broadcastJackpotUpdate();
    }

    persistCasinoHubNow();
    res.json({ success: true, ...buildAdminOverview() });
  });

  router.post("/admin/compliance", requireCasinoAdmin, (req, res) => {
    const body = req.body || {};

    if (body.globalBrandMode && ["ORIGINAL", "LICENSED_RGS"].includes(body.globalBrandMode)) {
      const prev = casinoHubStore.globalBrandMode;
      casinoHubStore.globalBrandMode = body.globalBrandMode;
      logBrandAudit(req.adminActor, "GLOBAL_BRAND_MODE", "ALL", { mode: prev }, { mode: body.globalBrandMode });
    }
    if (body.showOriginalEditionBadge !== undefined) {
      casinoHubStore.showOriginalEditionBadge = Boolean(body.showOriginalEditionBadge);
    }

    if (body.licensePatch && body.licensePatch.gameInternalId) {
      const gid = String(body.licensePatch.gameInternalId);
      const lic = casinoHubStore.licenses[gid];
      if (!lic) return res.status(404).json({ error: "License record not found." });
      const prev = { ...lic };

      if (["ORIGINAL", "LICENSED_RGS"].includes(body.licensePatch.licensingMode)) {
        lic.licensingMode = body.licensePatch.licensingMode;
      }
      if (body.licensePatch.aggregatorCode !== undefined) {
        lic.aggregatorCode = String(body.licensePatch.aggregatorCode).trim().slice(0, 60);
      }
      if (body.licensePatch.contractId !== undefined) {
        lic.contractId = String(body.licensePatch.contractId).trim().slice(0, 60);
      }
      if (body.licensePatch.licenseExpiresAt !== undefined) {
        lic.licenseExpiresAt = body.licensePatch.licenseExpiresAt || null;
      }
      if (Array.isArray(body.licensePatch.jurisdictionAllowlist)) {
        lic.jurisdictionAllowlist = body.licensePatch.jurisdictionAllowlist
          .map((c) => String(c).trim().toUpperCase())
          .filter(Boolean)
          .slice(0, 40);
      }
      if (body.licensePatch.killSwitch !== undefined) {
        lic.killSwitch = Boolean(body.licensePatch.killSwitch);
        lic.isActive = !lic.killSwitch;
        if (casinoHubStore.gameSettings[gid]) casinoHubStore.gameSettings[gid].isActive = !lic.killSwitch;
        broadcastGameStatus(gid, { isActive: !lic.killSwitch, killSwitch: lic.killSwitch });
      }
      lic.updatedBy = req.adminActor;
      lic.updatedAt = new Date().toISOString();

      logBrandAudit(req.adminActor, "LICENSE_UPDATED", gid, prev, { ...lic });
      logCasinoHubAdmin(req.adminActor, "COMPLIANCE_UPDATED", gid, `Mode ${lic.licensingMode} · Kill ${lic.killSwitch}`);
    }

    persistCasinoHubNow();
    res.json({ success: true, ...buildAdminOverview() });
  });

  router.post("/admin/adjust-wallet", requireCasinoAdmin, (req, res) => {
    const { userId, deltaNgn, reason = "Manual casino adjustment" } = req.body || {};
    const delta = Number(deltaNgn);
    if (!userId || !Number.isFinite(delta) || delta === 0 || Math.abs(delta) > 5000000) {
      return res.status(400).json({ error: "Provide valid userId and non-zero adjustment within ±₦5,000,000." });
    }
    try {
      recordWalletTransaction({
        userId: String(userId),
        type: delta > 0 ? "DEPOSIT" : "GAME_BET",
        walletBucket: "MAIN",
        delta,
        gateway: "INTERNAL",
        metadata: { actor: req.adminActor, reason: String(reason).slice(0, 140), module: "CASINO_ADMIN" },
      });
      pushNotification({
        category: "WALLET",
        title: `Casino Wallet Adjustment (${delta > 0 ? "+" : ""}₦${delta.toLocaleString()})`,
        message: String(reason).slice(0, 140),
        severity: delta > 0 ? "success" : "warning",
      });
      logCasinoHubAdmin(req.adminActor, "MANUAL_WALLET_ADJUST", String(userId), `₦${delta} (${reason})`);
      persistAdSGamOnNow();
      res.json({ success: true, ...buildAdminOverview() });
    } catch (err) {
      res.status(400).json({ error: err?.message || "Adjustment failed." });
    }
  });

  router.get("/admin/audit-export", requireCasinoAdmin, (_req, res) => {
    const report = {
      exportedAt: new Date().toISOString(),
      platform: "AdSGamOn Casino Hub",
      globalBrandMode: casinoHubStore.globalBrandMode,
      enforcement: process.env.CASINO_LICENSE_ENFORCEMENT || "strict",
      licenses: casinoHubStore.licenses,
      brandAuditLogs: casinoHubStore.brandAuditLogs,
      adminLogs: casinoHubStore.adminLogs,
    };
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="adsgamon-casino-compliance-${new Date().toISOString().slice(0, 10)}.json"`
    );
    res.send(JSON.stringify(report, null, 2));
  });

  return router;
}
