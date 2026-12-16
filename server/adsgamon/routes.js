import express from "express";
import crypto from "crypto";
import {
  adsgamonStore,
  DEFAULT_USER_ID,
  extractBearerOrAdminToken,
  getWallet,
  isAuthorizedAdminToken,
  maskSecret,
  persistNow,
  pushNotification,
  recordWalletTransaction,
  resolveVerifiedActorUser,
  timingSafeEqualSecret,
} from "./store.js";
import { dispatchSocialAlerts } from "./socialNotifier.js";
import {
  calculateBetSummary,
  computeCashoutOffer,
  runAutoSettlementPass,
} from "./settlementEngine.js";
import {
  fetchMatchDetailFromApis,
  getSportsbookProvidersStatus,
  refreshVirtualSportsRound,
  syncSportsbookMatches,
  tickLiveInPlayOdds,
} from "./oddsSync.js";

let workersStarted = false;

function ensureSeededSampleBets() {
  if (adsgamonStore.bets.length > 0 || adsgamonStore.matches.length < 3) return;
  const m1 = adsgamonStore.matches[0];
  const m2 = adsgamonStore.matches[1];
  const m3 = adsgamonStore.matches[2];
  const l1 = m1.markets[0]?.selections[0];
  const l2 = m2.markets.find((m) => m.marketKey === "GG_NG")?.selections[0];
  const l3 = m3.markets.find((m) => m.marketKey === "OU_2.5")?.selections[0];
  if (!l1 || !l2 || !l3) return;

  const sampleLegs = [
    {
      matchId: m1.id,
      matchName: `${m1.homeTeam} vs ${m1.awayTeam}`,
      league: m1.league,
      marketKey: "1X2",
      selectionKey: l1.key,
      selectionName: l1.label,
      odds: l1.odds,
      isBanker: false,
      status: "OPEN",
    },
    {
      matchId: m2.id,
      matchName: `${m2.homeTeam} vs ${m2.awayTeam}`,
      league: m2.league,
      marketKey: "GG_NG",
      selectionKey: l2.key,
      selectionName: l2.label,
      odds: l2.odds,
      isBanker: false,
      status: "OPEN",
    },
    {
      matchId: m3.id,
      matchName: `${m3.homeTeam} vs ${m3.awayTeam}`,
      league: m3.league,
      marketKey: "OU_2.5",
      selectionKey: l3.key,
      selectionName: l3.label,
      odds: l3.odds,
      isBanker: false,
      status: "OPEN",
    },
  ];
  const summary = calculateBetSummary({ legs: sampleLegs, mode: "MULTIPLE", stake: 2500 });
  const matchesById = new Map(adsgamonStore.matches.map((m) => [m.id, m]));
  const openBet = {
    id: "bet_sample_open_01",
    ticketCode: "ADG-TKT-77410",
    userId: DEFAULT_USER_ID,
    shopId: null,
    mode: "MULTIPLE",
    systemType: null,
    stake: 2500,
    remainingStake: 2500,
    stakePerCombo: 2500,
    totalOdds: summary.totalOdds,
    bonusPercent: summary.bonusPercent,
    bonusAmount: summary.bonusAmount,
    potentialPayout: summary.potentialPayout,
    cut1Eligible: summary.cut1Eligible,
    cut1Payout: summary.cut1Payout,
    cashoutValue: 0,
    settledPayout: 0,
    usedBonusWallet: false,
    status: "OPEN",
    createdAt: new Date(Date.now() - 900000).toISOString(),
    settledAt: null,
    legs: sampleLegs,
  };
  openBet.cashoutValue = computeCashoutOffer(openBet, matchesById);

  const wonBet = {
    id: "bet_sample_won_02",
    ticketCode: "ADG-TKT-66192",
    userId: DEFAULT_USER_ID,
    shopId: null,
    mode: "MULTIPLE",
    systemType: null,
    stake: 5000,
    remainingStake: 5000,
    stakePerCombo: 5000,
    totalOdds: 3.42,
    bonusPercent: 5,
    bonusAmount: 855,
    potentialPayout: 17955,
    cut1Eligible: false,
    cut1Payout: 0,
    cashoutValue: 0,
    settledPayout: 17955,
    usedBonusWallet: false,
    status: "WON",
    createdAt: new Date(Date.now() - 7200000).toISOString(),
    settledAt: new Date(Date.now() - 1800000).toISOString(),
    legs: sampleLegs.map((l) => ({ ...l, status: "WON" })),
  };

  adsgamonStore.bets.push(openBet, wonBet);
}

export function startAdSGamOnWorkers() {
  if (workersStarted) return;
  workersStarted = true;

  // Initial sync
  syncSportsbookMatches(true)
    .then(() => ensureSeededSampleBets())
    .catch((e) => console.warn("AdSGamOn initial sync:", e?.message || e));

  refreshVirtualSportsRound();

  // Live in-play odds tick & settlement worker every 12 seconds
  setInterval(() => {
    tickLiveInPlayOdds();
    refreshVirtualSportsRound();
  }, 12000);

  // Daily 00:00 UTC & periodic fixture refresh check (every 60s)
  setInterval(() => {
    const todayUtc = new Date().toISOString().slice(0, 10);
    if (adsgamonStore.dailySyncAt !== todayUtc) {
      adsgamonStore.dailySyncAt = todayUtc;
      syncSportsbookMatches(true).catch(() => {});
    }
  }, 60000);
}

export function createAdSGamOnRouter({ adminSessionToken, adminPassword }) {
  const router = express.Router();
  startAdSGamOnWorkers();

  let paystackBanksCache = { banks: [], fetchedAt: 0 };

  function getPaystackCredentials() {
    const secretKey = String(
      adsgamonStore.gatewayConfig.PAYSTACK_SECRET_KEY || process.env.PAYSTACK_SECRET_KEY || ""
    ).trim();
    const publicKey = String(
      adsgamonStore.gatewayConfig.PAYSTACK_PUBLIC_KEY || process.env.PAYSTACK_PUBLIC_KEY || ""
    ).trim();
    const mode = secretKey.startsWith("sk_live_")
      ? "LIVE"
      : secretKey.startsWith("sk_test_")
        ? "TEST"
        : secretKey
          ? "CONFIGURED"
          : "UNCONFIGURED";
    return { secretKey, publicKey, mode };
  }

  async function paystackApiRequest(apiPath, options = {}) {
    const { secretKey } = getPaystackCredentials();
    if (!secretKey) {
      const err = new Error("PAYSTACK_SECRET_KEY is not configured.");
      err.statusCode = 400;
      throw err;
    }
    const cleanPath = apiPath.startsWith("/") ? apiPath : `/${apiPath}`;
    const res = await fetch(`https://api.paystack.co${cleanPath}`, {
      method: options.method || "GET",
      headers: {
        Authorization: `Bearer ${secretKey}`,
        "Content-Type": "application/json",
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: AbortSignal.timeout(6500),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json?.status === false) {
      const err = new Error(json?.message || `Paystack API error (${res.status})`);
      err.statusCode = res.status >= 400 && res.status < 600 ? res.status : 502;
      err.payload = json;
      throw err;
    }
    return json;
  }

  function formatPaystackTxDetail(txData) {
    if (!txData || typeof txData !== "object") return null;
    return {
      id: txData.id ?? null,
      reference: txData.reference || "",
      status: txData.status || "unknown",
      amountNgn: Number(((txData.amount || 0) / 100).toFixed(2)),
      feesNgn: Number(((txData.fees || 0) / 100).toFixed(2)),
      currency: txData.currency || "NGN",
      channel: txData.channel || "",
      gatewayResponse: txData.gateway_response || "",
      paidAt: txData.paid_at || null,
      createdAt: txData.created_at || null,
      customerEmail: txData.customer?.email || "",
      customerCode: txData.customer?.customer_code || "",
      bank: txData.authorization?.bank || "",
      cardType: txData.authorization?.card_type || "",
      last4: txData.authorization?.last4 || "",
      brand: txData.authorization?.brand || "",
      domain: txData.domain || "",
    };
  }

  function resolveSafeCallbackBase(req) {
    const fallbackBase = (process.env.APP_URL || "https://app.adslivetv.xyz").replace(/\/+$/, "");
    const rawOrigin = String(req.headers.origin || "").trim().replace(/\/+$/, "");
    let candidate = rawOrigin;
    if (!candidate && req.headers.referer) {
      try {
        const parsedRef = new URL(String(req.headers.referer));
        candidate = `${parsedRef.protocol}//${parsedRef.host}`;
      } catch {
        candidate = "";
      }
    }
    if (candidate) {
      try {
        const parsed = new URL(candidate);
        const host = parsed.hostname.toLowerCase();
        const isTrustedHost =
          host === "adslivetv.xyz" ||
          host.endsWith(".adslivetv.xyz") ||
          host.endsWith(".run.app") ||
          host === "localhost" ||
          host === "127.0.0.1";
        if ((parsed.protocol === "https:" || host === "localhost" || host === "127.0.0.1") && isTrustedHost) {
          return `${parsed.protocol}//${parsed.host}`;
        }
      } catch {
        // Fallback safely
      }
    }
    return fallbackBase;
  }

  function requireAdSGamOnAdmin(req, res, next) {
    const token = extractBearerOrAdminToken(req);
    const authorized = isAuthorizedAdminToken(token, adminSessionToken, ["ADMINISTRATOR", "ADMIN"]);
    if (authorized) {
      req.adminActor = authorized.actor;
      return next();
    }
    return res.status(401).json({ error: "Admin authorization required for risk/gateway changes." });
  }

  function resolveRequestUser(req, res = null) {
    return resolveVerifiedActorUser(req, res);
  }

  function sanitizeUser(u) {
    if (!u) return null;
    const { passwordHash: _pw, ...safe } = u;
    return safe;
  }

  function buildCreatorLeaderboard() {
    return Object.values(adsgamonStore.users)
      .filter((u) => u.isSeller || Number(u.creatorEarnings || 0) > 0)
      .sort((a, b) => Number(b.creatorEarnings || 0) - Number(a.creatorEarnings || 0))
      .slice(0, 20)
      .map((u, idx) => ({
        rank: idx + 1,
        userId: u.id,
        fullName: u.fullName,
        sellerTier: u.sellerTier || "CREATOR",
        kycStatus: u.kycStatus || "UNVERIFIED",
        creatorEarnings: Number(u.creatorEarnings || 0),
        referralCount: Number(u.referralCount || 0),
        vipTier: u.vipTier || "Free",
      }));
  }

  function buildMaskedGatewayState() {
    const g = adsgamonStore.gatewayConfig;
    return {
      ODDS_API_KEY: { configured: Boolean(g.ODDS_API_KEY), masked: maskSecret(g.ODDS_API_KEY) },
      SPORTMONKS_TOKEN: { configured: Boolean(g.SPORTMONKS_TOKEN), masked: maskSecret(g.SPORTMONKS_TOKEN) },
      RAPIDAPI_KEY: { configured: Boolean(g.RAPIDAPI_KEY), masked: maskSecret(g.RAPIDAPI_KEY) },
      PAYSTACK_SECRET_KEY: { configured: Boolean(g.PAYSTACK_SECRET_KEY), masked: maskSecret(g.PAYSTACK_SECRET_KEY) },
      PAYSTACK_PUBLIC_KEY: { configured: Boolean(g.PAYSTACK_PUBLIC_KEY), masked: maskSecret(g.PAYSTACK_PUBLIC_KEY) },
      FLUTTERWAVE_SECRET_KEY: { configured: Boolean(g.FLUTTERWAVE_SECRET_KEY), masked: maskSecret(g.FLUTTERWAVE_SECRET_KEY) },
      FLUTTERWAVE_WEBHOOK_HASH: { configured: Boolean(g.FLUTTERWAVE_WEBHOOK_HASH), masked: maskSecret(g.FLUTTERWAVE_WEBHOOK_HASH) },
      CRYPTO_WEBHOOK_SECRET: { configured: Boolean(g.CRYPTO_WEBHOOK_SECRET), masked: maskSecret(g.CRYPTO_WEBHOOK_SECRET) },
      TELEGRAM_BOT_TOKEN: { configured: Boolean(g.TELEGRAM_BOT_TOKEN), masked: maskSecret(g.TELEGRAM_BOT_TOKEN) },
      TELEGRAM_CHAT_ID: { configured: Boolean(g.TELEGRAM_CHAT_ID), masked: maskSecret(g.TELEGRAM_CHAT_ID) },
      WHATSAPP_WEBHOOK_URL: { configured: Boolean(g.WHATSAPP_WEBHOOK_URL), masked: maskSecret(g.WHATSAPP_WEBHOOK_URL) },
      XSPACE_WEBHOOK_URL: { configured: Boolean(g.XSPACE_WEBHOOK_URL), masked: maskSecret(g.XSPACE_WEBHOOK_URL) },
      TIKTOK_WEBHOOK_URL: { configured: Boolean(g.TIKTOK_WEBHOOK_URL), masked: maskSecret(g.TIKTOK_WEBHOOK_URL) },
      FACEBOOK_WEBHOOK_URL: { configured: Boolean(g.FACEBOOK_WEBHOOK_URL), masked: maskSecret(g.FACEBOOK_WEBHOOK_URL) },
      INSTAGRAM_WEBHOOK_URL: { configured: Boolean(g.INSTAGRAM_WEBHOOK_URL), masked: maskSecret(g.INSTAGRAM_WEBHOOK_URL) },
    };
  }

  // 1. BOOTSTRAP ENTIRE ECOSYSTEM STATE
  router.get("/bootstrap", async (req, res) => {
    if (adsgamonStore.matches.length > 0) {
      syncSportsbookMatches(false).catch(() => {});
    } else {
      await Promise.race([
        syncSportsbookMatches(false).catch(() => {}),
        new Promise((resolve) => setTimeout(resolve, 3500)),
      ]);
    }
    ensureSeededSampleBets();
    const matchesById = new Map(adsgamonStore.matches.map((m) => [m.id, m]));
    for (const b of adsgamonStore.bets) {
      if (b.status === "OPEN" || b.status === "PARTIAL_CASHOUT") {
        b.cashoutValue = computeCashoutOffer(b, matchesById);
      }
    }

    const user = resolveRequestUser(req, res);
    if (!user) return;
    const wallet = getWallet(user.id);

    res.json({
      user: sanitizeUser(user),
      wallet,
      matches: adsgamonStore.matches,
      matchesLastSyncAt: adsgamonStore.matchesLastSyncAt,
      bets: adsgamonStore.bets.filter(
        (b) => b.userId === user.id || user.id === DEFAULT_USER_ID || String(b.id).startsWith("bet_sample_")
      ),
      transactions: adsgamonStore.transactions.filter((t) => t.userId === user.id || user.id === DEFAULT_USER_ID).slice(0, 60),
      coupons: adsgamonStore.coupons.filter((c) => !c.sealed),
      jackpotPools: adsgamonStore.jackpotPools,
      jackpotEntries: adsgamonStore.jackpotEntries.slice(0, 15),
      virtuals: refreshVirtualSportsRound(),
      instantGamesHistory: adsgamonStore.instantGamesHistory.slice(0, 15),
      shop: adsgamonStore.shop,
      agent: adsgamonStore.agent,
      riskConfig: adsgamonStore.riskConfig,
      riskAlerts: adsgamonStore.riskAlerts,
      depositRequests: (adsgamonStore.depositRequests || [])
        .filter((d) => d.userId === user.id || user.id === DEFAULT_USER_ID)
        .slice(0, 30),
      withdrawalRequests: adsgamonStore.withdrawalRequests.filter((w) => w.userId === user.id || user.id === DEFAULT_USER_ID),
      gateways: buildMaskedGatewayState(),
      featuredBookingCodes: Object.values(adsgamonStore.bookingCodes).slice(0, 6),
      notificationsFeed: adsgamonStore.notificationsFeed.slice(0, 40),
      myKycSubmissions: adsgamonStore.kycSubmissions.filter((k) => k.userId === user.id),
      sealedDeals: adsgamonStore.sealedDeals.filter((d) => d.approved && !d.sealed),
      creatorLeaderboard: buildCreatorLeaderboard(),
      forumPosts: adsgamonStore.forumPosts.slice(0, 30),
      providersStatus: getSportsbookProvidersStatus(),
    });
  });

  // Admin unlock inside AdSGamOn Workspace
  router.post("/admin/unlock", (req, res) => {
    const { passcode } = req.body || {};
    if (passcode && timingSafeEqualSecret(passcode, adminPassword)) {
      return res.json({ success: true, token: adminSessionToken });
    }
    return res.status(401).json({ error: "Invalid administrator passcode." });
  });

  // 2. LIVE MATCHES, MATCH DETAIL HYDRATION & ODDS SYNC
  router.get("/providers-status", (_req, res) => {
    res.json({ success: true, providersStatus: getSportsbookProvidersStatus() });
  });

  router.get("/matches", async (req, res) => {
    const force = req.query.force === "true";
    const result = await syncSportsbookMatches(force);
    res.json(result);
  });

  router.get("/matches/:id", async (req, res) => {
    const match = await fetchMatchDetailFromApis(req.params.id);
    if (!match) {
      return res.status(404).json({ error: "Match fixture not found." });
    }
    res.json({ success: true, match });
  });

  router.post("/matches/sync", async (_req, res) => {
    const result = await syncSportsbookMatches(true);
    res.json({
      success: true,
      count: result.matches.length,
      matches: result.matches,
      providersStatus: result.providersStatus,
    });
  });

  // 3. BET QUOTE & PLACEMENT (PLAYER OR SHOP POS)
  router.post("/bets/quote", (req, res) => {
    const { legs, mode, systemType, stake } = req.body || {};
    const summary = calculateBetSummary({
      legs: Array.isArray(legs) ? legs : [],
      mode: mode || "MULTIPLE",
      systemType: systemType || "Yankee",
      stake: Number(stake || 0),
    });
    res.json(summary);
  });

  router.post("/bets/place", (req, res) => {
    const reqUser = resolveRequestUser(req, res);
    if (!reqUser) return;
    const userId = reqUser.id;
    const {
      legs = [],
      mode = "MULTIPLE",
      systemType = null,
      stake = 0,
      useBonusWallet = false,
      acceptOddsChanges = true,
      shopId = null,
    } = req.body || {};

    if (!Array.isArray(legs) || legs.length === 0) {
      return res.status(400).json({ error: "BetSlip is empty. Add at least 1 selection." });
    }
    if (legs.length > 40) {
      return res.status(400).json({ error: "Maximum 40 selections allowed per ticket." });
    }

    const numStake = Number(stake);
    if (!Number.isFinite(numStake) || numStake < 50) {
      return res.status(400).json({ error: "Minimum stake is ₦50." });
    }
    if (numStake > adsgamonStore.riskConfig.maxStakePerBet) {
      return res.status(400).json({
        error: `Stake exceeds max limit of ₦${adsgamonStore.riskConfig.maxStakePerBet.toLocaleString()}.`,
      });
    }

    const matchesById = new Map(adsgamonStore.matches.map((m) => [m.id, m]));
    const normalizedLegs = [];

    for (const leg of legs) {
      const m = matchesById.get(leg.matchId);
      if (m && m.isSuspended) {
        return res.status(409).json({
          error: `Market suspended for ${m.homeTeam} vs ${m.awayTeam}. Remove suspended leg to place bet.`,
        });
      }
      let currentOdds = Number(leg.odds);
      if (m) {
        const mk = m.markets.find((mkItem) => mkItem.marketKey === leg.marketKey);
        if (mk?.suspended) {
          return res.status(409).json({ error: `${mk.label} is temporarily suspended.` });
        }
        const sel = mk?.selections.find((s) => s.key === leg.selectionKey);
        if (sel) {
          if (!acceptOddsChanges && Math.abs(sel.odds - currentOdds) > 0.01) {
            return res.status(409).json({
              error: `Odds changed for ${leg.selectionName} (${currentOdds} -> ${sel.odds}). Enable Accept Odds Changes or refresh.`,
            });
          }
          currentOdds = sel.odds;
        }
      }
      normalizedLegs.push({
        matchId: leg.matchId,
        matchName: leg.matchName || (m ? `${m.homeTeam} vs ${m.awayTeam}` : "Fixture"),
        league: leg.league || m?.league || "Sportsbook",
        marketKey: leg.marketKey,
        selectionKey: leg.selectionKey,
        selectionName: leg.selectionName,
        odds: currentOdds,
        isBanker: Boolean(leg.isBanker),
        status: "OPEN",
      });
    }

    const quote = calculateBetSummary({
      legs: normalizedLegs,
      mode,
      systemType,
      stake: numStake,
    });

    const wallet = getWallet(userId);
    const totalCost = quote.totalStake;

    try {
      if (!shopId) {
        recordWalletTransaction({
          userId,
          type: "BET_STAKE",
          walletBucket: useBonusWallet ? "BONUS" : "MAIN",
          delta: -totalCost,
          gateway: "INTERNAL",
          metadata: { mode, legsCount: normalizedLegs.length },
        });
        // Progress wagering rollover if bonus active and qualifying >= 3.00 odds
        if (wallet.rolloverTarget > wallet.rolloverProgress && quote.totalOdds >= 3.0) {
          wallet.rolloverProgress = Math.min(
            wallet.rolloverTarget,
            Number((wallet.rolloverProgress + totalCost).toFixed(2))
          );
          if (wallet.rolloverProgress >= wallet.rolloverTarget && wallet.bonusBalance > 0) {
            const unlocked = wallet.bonusBalance;
            recordWalletTransaction({
              userId,
              type: "BONUS_CONVERT",
              walletBucket: "BONUS",
              delta: -unlocked,
              metadata: { reason: "Rollover Completed" },
            });
            recordWalletTransaction({
              userId,
              type: "BONUS_CONVERT",
              walletBucket: "MAIN",
              delta: unlocked,
              metadata: { reason: "Converted Bonus to Cash" },
            });
            wallet.welcomeBonusStatus = "COMPLETED";
          }
        }
        // Award AdSCoin Loyalty points (1 pt per ₦100 staked)
        const earnedCoins = Math.max(1, Math.floor(totalCost / 100));
        recordWalletTransaction({
          userId,
          type: "LOYALTY_REDEEM",
          walletBucket: "ADSCOIN",
          delta: earnedCoins,
          metadata: { reason: "Bet Stake Loyalty Reward" },
        });
      } else {
        // Shop POS Cash Drawer Inflow
        adsgamonStore.shop.drawerBalance = Number((adsgamonStore.shop.drawerBalance + totalCost).toFixed(2));
        adsgamonStore.shop.cashInTotal = Number((adsgamonStore.shop.cashInTotal + totalCost).toFixed(2));
        adsgamonStore.shop.ticketsIssued += 1;
      }

      // Agent turnover & commission tracking
      adsgamonStore.agent.turnoverTotal = Number((adsgamonStore.agent.turnoverTotal + totalCost).toFixed(2));
      adsgamonStore.agent.pendingCommission = Number(
        (adsgamonStore.agent.pendingCommission + totalCost * adsgamonStore.agent.turnoverCommissionRate).toFixed(2)
      );

      const ticketCode = `ADG-TKT-${Math.floor(10000 + Math.random() * 89999)}`;
      const bet = {
        id: `bet_${crypto.randomBytes(6).toString("hex")}`,
        ticketCode,
        userId,
        shopId,
        mode,
        systemType: mode === "SYSTEM" ? systemType : null,
        stake: totalCost,
        remainingStake: totalCost,
        stakePerCombo: quote.stakePerCombo,
        totalOdds: quote.totalOdds,
        bonusPercent: quote.bonusPercent,
        bonusAmount: quote.bonusAmount,
        potentialPayout: quote.potentialPayout,
        cut1Eligible: quote.cut1Eligible,
        cut1Payout: quote.cut1Payout,
        cashoutValue: 0,
        settledPayout: 0,
        usedBonusWallet: Boolean(useBonusWallet),
        status: "OPEN",
        createdAt: new Date().toISOString(),
        settledAt: null,
        legs: normalizedLegs,
      };
      bet.cashoutValue = computeCashoutOffer(bet, matchesById);

      adsgamonStore.bets.unshift(bet);

      // Risk exposure alert trigger if high payout
      if (bet.potentialPayout >= 5000000) {
        adsgamonStore.riskAlerts.unshift({
          id: `rsk_${crypto.randomBytes(3).toString("hex")}`,
          severity: "HIGH",
          title: `High Payout Ticket ${ticketCode}`,
          detail: `Potential liability ₦${bet.potentialPayout.toLocaleString()} across ${bet.legs.length} legs.`,
          createdAt: new Date().toISOString(),
          acknowledged: false,
        });
      }

      persistNow();
      return res.json({ success: true, bet, wallet: getWallet(userId), shop: adsgamonStore.shop });
    } catch (err) {
      return res.status(400).json({ error: err.message || "Failed to place bet." });
    }
  });

  // 4. CASHOUT (FULL OR PARTIAL SLIDER), EDIT BET, REBET
  router.post("/bets/:id/cashout", (req, res) => {
    const reqUser = resolveRequestUser(req, res);
    if (!reqUser) return;
    const bet = adsgamonStore.bets.find((b) => b.id === req.params.id);
    if (!bet) return res.status(404).json({ error: "Ticket not found." });
    if (bet.userId && bet.userId !== reqUser.id) {
      return res.status(403).json({ error: "You can only cash out your own tickets." });
    }
    if (!["OPEN", "PARTIAL_CASHOUT"].includes(bet.status)) {
      return res.status(400).json({ error: "Ticket is already settled." });
    }

    const matchesById = new Map(adsgamonStore.matches.map((m) => [m.id, m]));
    const fullOffer = computeCashoutOffer(bet, matchesById);
    if (fullOffer <= 0) {
      return res.status(400).json({ error: "Cashout currently unavailable for this ticket." });
    }

    const fraction = Math.min(1, Math.max(0.1, Number(req.body?.fraction || 1)));
    const payout = Number((fullOffer * fraction).toFixed(2));
    const isFull = fraction >= 0.99;

    const { wallet, tx } = recordWalletTransaction({
      userId: bet.userId || DEFAULT_USER_ID,
      type: "CASHOUT",
      walletBucket: "MAIN",
      delta: payout,
      gateway: "INTERNAL",
      metadata: { ticketCode: bet.ticketCode, fraction, isFull },
    });

    if (isFull) {
      bet.status = "CASHOUT";
      bet.settledPayout = Number((bet.settledPayout + payout).toFixed(2));
      bet.remainingStake = 0;
      bet.cashoutValue = 0;
      bet.settledAt = new Date().toISOString();
    } else {
      bet.status = "PARTIAL_CASHOUT";
      bet.settledPayout = Number((bet.settledPayout + payout).toFixed(2));
      bet.remainingStake = Number((bet.remainingStake * (1 - fraction)).toFixed(2));
      bet.potentialPayout = Number((bet.potentialPayout * (1 - fraction)).toFixed(2));
      bet.cashoutValue = computeCashoutOffer(bet, matchesById);
    }

    persistNow();
    res.json({ success: true, payout, bet, wallet, tx });
  });

  router.post("/bets/:id/edit", (req, res) => {
    const reqUser = resolveRequestUser(req, res);
    if (!reqUser) return;
    const bet = adsgamonStore.bets.find((b) => b.id === req.params.id);
    if (!bet) return res.status(404).json({ error: "Ticket not found." });
    if (bet.userId && bet.userId !== reqUser.id) {
      return res.status(403).json({ error: "You can only edit your own tickets." });
    }
    if (bet.status !== "OPEN") {
      return res.status(400).json({ error: "Only open tickets can be edited." });
    }

    const { legs } = req.body || {};
    if (!Array.isArray(legs) || legs.length === 0) {
      return res.status(400).json({ error: "Edited ticket must keep at least 1 leg." });
    }

    const matchesById = new Map(adsgamonStore.matches.map((m) => [m.id, m]));
    const cashoutEquity = computeCashoutOffer(bet, matchesById) || bet.remainingStake;
    const quote = calculateBetSummary({
      legs,
      mode: bet.mode,
      systemType: bet.systemType,
      stake: cashoutEquity,
    });

    bet.legs = legs.map((l) => ({ ...l, status: l.status || "OPEN" }));
    bet.remainingStake = cashoutEquity;
    bet.totalOdds = quote.totalOdds;
    bet.bonusPercent = quote.bonusPercent;
    bet.bonusAmount = quote.bonusAmount;
    bet.potentialPayout = quote.potentialPayout;
    bet.cut1Eligible = quote.cut1Eligible;
    bet.cut1Payout = quote.cut1Payout;
    bet.cashoutValue = computeCashoutOffer(bet, matchesById);
    persistNow();

    res.json({ success: true, bet });
  });

  // 5. BOOKING CODE SYSTEM (ADG-XXXXX)
  router.post("/booking-codes", (req, res) => {
    const { legs = [], mode = "MULTIPLE" } = req.body || {};
    if (!Array.isArray(legs) || legs.length === 0) {
      return res.status(400).json({ error: "Add selections before generating a Booking Code." });
    }
    const suffix = crypto.randomBytes(3).toString("hex").toUpperCase().slice(0, 5);
    const code = `ADG-${suffix}`;
    const totalOdds = Number(legs.reduce((acc, l) => acc * Number(l.odds || 1), 1).toFixed(2));
    const entry = {
      code,
      mode,
      totalOdds,
      usesCount: 1,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 86400000 * 3).toISOString(),
      legs,
    };
    adsgamonStore.bookingCodes[code] = entry;
    persistNow();
    res.json({ success: true, bookingCode: entry });
  });

  router.get("/booking-codes/:code", (req, res) => {
    const code = String(req.params.code || "").trim().toUpperCase();
    const found = adsgamonStore.bookingCodes[code];
    if (!found) {
      return res.status(404).json({ error: `Booking code '${code}' not found or expired.` });
    }
    found.usesCount += 1;
    persistNow();
    res.json({ success: true, bookingCode: found });
  });

  // 6. WALLET, GATEWAYS, PAYSTACK/FLUTTERWAVE VERIFY & 3 BONUS TRIGGERS
  function applyDepositAndBonus({ userId, amount, gateway, couponCode = "", metadata = {} }) {
    const { wallet, tx } = recordWalletTransaction({
      userId,
      type: "DEPOSIT",
      walletBucket: "MAIN",
      delta: amount,
      gateway,
      metadata: { channel: gateway, couponApplied: couponCode || null, ...metadata },
    });

    let bonusGranted = 0;
    const cleanCode = String(couponCode || "").trim().toUpperCase();
    if (cleanCode) {
      const cp = adsgamonStore.coupons.find((c) => c.code === cleanCode && c.active && !c.sealed);
      if (cp && amount >= cp.minDeposit && cp.usageCount < cp.maxUsage) {
        bonusGranted =
          cp.discountType === "BONUS_MATCH"
            ? Math.min(150000, Number(((amount * cp.value) / 100).toFixed(2)))
            : Number(cp.value);
        cp.usageCount += 1;
        recordWalletTransaction({
          userId,
          type: "BONUS_CREDIT",
          walletBucket: "BONUS",
          delta: bonusGranted,
          gateway: "INTERNAL",
          metadata: { trigger: "FUND_AND_COUPON", coupon: cp.code },
        });
        wallet.rolloverTarget += bonusGranted * cp.rolloverMult;
        wallet.welcomeBonusStatus = "ACTIVE_ROLLOVER";
      }
    } else if (wallet.welcomeBonusStatus === "ELIGIBLE" && amount >= 1000) {
      bonusGranted = Math.min(100000, amount * 2);
      recordWalletTransaction({
        userId,
        type: "BONUS_CREDIT",
        walletBucket: "BONUS",
        delta: bonusGranted,
        gateway: "INTERNAL",
        metadata: { trigger: "ACTIVATE_BY_FUNDING_200PCT" },
      });
      wallet.rolloverTarget += bonusGranted * 5;
      wallet.welcomeBonusStatus = "ACTIVE_ROLLOVER";
    }
    return { wallet, tx, bonusGranted };
  }

  router.post("/wallet/deposit", async (req, res) => {
    const reqUser = resolveRequestUser(req, res);
    if (!reqUser) return;
    adsgamonStore.depositRequests = adsgamonStore.depositRequests || [];

    const userId = reqUser.id;
    const {
      amount = 0,
      gateway = "PAYSTACK",
      couponCode = "",
      reference = "",
    } = req.body || {};
    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount < 100) {
      return res.status(400).json({ error: "Minimum deposit is ₦100." });
    }

    const cleanGateway = String(gateway || "PAYSTACK").trim().toUpperCase();
    const cleanCoupon = String(couponCode || "").trim().toUpperCase();
    const cleanRef = String(reference || "").trim();

    if (adsgamonStore.riskConfig.sandboxMode) {
      const { wallet, tx, bonusGranted } = applyDepositAndBonus({
        userId,
        amount: numAmount,
        gateway: cleanGateway,
        couponCode: cleanCoupon,
      });

      pushNotification({
        category: "WALLET",
        title: `Deposit Credited: ₦${numAmount.toLocaleString()}`,
        message: `${cleanGateway} payment confirmed${bonusGranted > 0 ? ` + ₦${bonusGranted.toLocaleString()} bonus` : ""}.`,
        severity: "success",
      });
      persistNow();

      return res.json({ success: true, pendingAdminApproval: false, bonusGranted, wallet, tx });
    }

    // Real-Life Mode: Paystack requires Initialize Checkout first, then Admin accepts the funding request
    const nowIso = new Date().toISOString();
    let dep = null;

    if (cleanGateway === "PAYSTACK") {
      if (!cleanRef) {
        return res.status(400).json({
          error: "Initialize Paystack Checkout first before submitting Fund Main Wallet for Admin acceptance.",
          requiresCheckoutInit: true,
        });
      }
      dep = adsgamonStore.depositRequests.find((d) => d.reference === cleanRef);
      if (!dep) {
        return res.status(400).json({
          error: "Paystack checkout reference not found. Click Initialize Paystack Checkout first.",
          requiresCheckoutInit: true,
        });
      }
      if (dep.userId !== userId) {
        return res.status(403).json({ error: "You can only submit your own initialized Paystack checkout." });
      }
      if (dep.status === "APPROVED" || dep.credited) {
        return res.status(400).json({ error: "This Paystack funding request has already been accepted and credited." });
      }
      if (dep.status === "REJECTED") {
        return res.status(400).json({ error: "This funding request was rejected by Admin. Initialize a new Paystack checkout." });
      }

      const { secretKey } = getPaystackCredentials();
      if (secretKey) {
        try {
          const verifyJson = await paystackApiRequest(`/transaction/verify/${encodeURIComponent(cleanRef)}`);
          const txData = verifyJson?.data;
          if (txData) {
            dep.paystackStatus = String(txData.status || dep.paystackStatus || "initialized");
            dep.paystackDetails = formatPaystackTxDetail(txData);
            if (txData.status === "success" && Number(txData.amount || 0) > 0) {
              dep.amount = Number((Number(txData.amount) / 100).toFixed(2));
            }
          }
        } catch {
          // Checkout may still be initialized awaiting customer payment completion
        }
      }

      if (cleanCoupon) dep.couponCode = cleanCoupon;
      dep.submittedForApproval = true;
      dep.status = "PENDING_APPROVAL";
      dep.updatedAt = nowIso;
    } else {
      const manualRef =
        cleanRef || `${cleanGateway.slice(0, 3)}_${Date.now()}_${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
      const existingDep = adsgamonStore.depositRequests.find((d) => d.reference === manualRef);
      if (existingDep) {
        if (existingDep.userId !== userId) {
          return res.status(403).json({ error: "Reference belongs to another account." });
        }
        if (existingDep.status === "APPROVED" || existingDep.credited) {
          return res.status(400).json({ error: "This funding request was already accepted and credited." });
        }
        dep = existingDep;
        if (cleanCoupon) dep.couponCode = cleanCoupon;
        dep.submittedForApproval = true;
        dep.status = "PENDING_APPROVAL";
        dep.updatedAt = nowIso;
      } else {
        dep = {
          id: `dep_${crypto.randomBytes(4).toString("hex")}`,
          reference: manualRef,
          accessCode: "",
          authorizationUrl: "",
          userId,
          userName: reqUser.fullName || "AdSGamOn Player",
          email: reqUser.email || "player@adsgamon.ng",
          amount: numAmount,
          gateway: cleanGateway,
          couponCode: cleanCoupon,
          mode: "LIVE",
          paystackStatus: "manual_transfer",
          paystackDetails: null,
          submittedForApproval: true,
          status: "PENDING_APPROVAL",
          credited: false,
          adminNote: "",
          reviewedBy: null,
          reviewedAt: null,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        adsgamonStore.depositRequests.unshift(dep);
      }
    }

    pushNotification({
      category: "WALLET",
      title: `Main Wallet Funding Queued: ₦${dep.amount.toLocaleString()}`,
      message: `${reqUser.fullName || "Player"} submitted ${dep.gateway} ref ${dep.reference} for Admin approval.`,
      severity: "info",
      metadata: { depositRequestId: dep.id, reference: dep.reference },
    });
    persistNow();

    dispatchSocialAlerts({
      eventType: "DEPOSIT_APPROVAL_REQUEST",
      category: "WALLET",
      title: `Main Wallet Funding Awaiting Admin: ₦${dep.amount.toLocaleString()}`,
      message: `${dep.userName} initialized ${dep.gateway} checkout (${dep.reference}, Paystack status: ${dep.paystackStatus}). Accept in Admin Finance Desk.`,
      metadata: { depositId: dep.id, reference: dep.reference, amount: dep.amount, userId },
    }).catch(() => {});

    return res.json({
      success: true,
      pendingAdminApproval: true,
      depositRequest: dep,
      paystackDetails: dep.paystackDetails,
      wallet: getWallet(userId),
      message: `Main wallet funding (${dep.reference}) queued for Admin acceptance.`,
    });
  });

  router.post("/payments/verify", async (req, res) => {
    const reqUser = resolveRequestUser(req, res);
    if (!reqUser) return;
    adsgamonStore.depositRequests = adsgamonStore.depositRequests || [];
    const userId = reqUser.id;
    const {
      gateway = "PAYSTACK",
      reference = "",
      amount = 0,
      couponCode = "",
    } = req.body || {};

    const cleanGateway = String(gateway || "PAYSTACK").trim().toUpperCase();
    const cleanRef = String(reference || "").trim();
    const cleanCoupon = String(couponCode || "").trim().toUpperCase();
    if (!cleanRef) {
      return res.status(400).json({ error: "Payment reference is required for verification." });
    }

    const isSandboxRef = cleanRef.startsWith("SANDBOX-");
    if (!adsgamonStore.riskConfig.sandboxMode && isSandboxRef) {
      return res.status(400).json({
        error: "Sandbox payment references are disabled while Real-Life gateway mode is active.",
      });
    }

    const { secretKey } = getPaystackCredentials();
    let paystackDetails = null;

    const existing = adsgamonStore.transactions.find((t) => t.metadata?.gatewayRef === cleanRef);
    const existingDep = adsgamonStore.depositRequests.find((d) => d.reference === cleanRef);
    if (existingDep && existingDep.userId !== userId) {
      return res.status(403).json({ error: "You can only verify your own payment reference." });
    }

    if (existing || (existingDep && existingDep.credited)) {
      if (cleanGateway === "PAYSTACK" && secretKey && !isSandboxRef) {
        try {
          const dupVerify = await paystackApiRequest(`/transaction/verify/${encodeURIComponent(cleanRef)}`);
          paystackDetails = formatPaystackTxDetail(dupVerify.data);
        } catch {
          paystackDetails = existing?.metadata?.paystackDetails || existingDep?.paystackDetails || null;
        }
      } else {
        paystackDetails = existing?.metadata?.paystackDetails || existingDep?.paystackDetails || null;
      }
      return res.json({
        success: true,
        duplicate: true,
        pendingAdminApproval: false,
        verifiedMode: "ADMIN_APPROVED",
        depositRequest: existingDep || null,
        wallet: getWallet(userId),
        tx: existing || null,
        paystackDetails,
      });
    }

    let verifiedAmount = Number(amount || existingDep?.amount || 0);
    let verifiedMode = "SANDBOX";

    if (cleanGateway === "PAYSTACK" && secretKey && !isSandboxRef) {
      try {
        const verifyRes = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(cleanRef)}`, {
          headers: { Authorization: `Bearer ${secretKey}` },
          signal: AbortSignal.timeout(6500),
        });
        const verifyJson = await verifyRes.json().catch(() => ({}));
        paystackDetails = formatPaystackTxDetail(verifyJson?.data);
        if (existingDep && verifyJson?.data) {
          existingDep.paystackStatus = String(verifyJson.data.status || existingDep.paystackStatus);
          existingDep.paystackDetails = paystackDetails;
          existingDep.updatedAt = new Date().toISOString();
          persistNow();
        }
        if (!verifyRes.ok || verifyJson?.data?.status !== "success") {
          return res.status(400).json({
            error: verifyJson?.message || `Paystack status: ${verifyJson?.data?.status || "failed"}`,
            paystackDetails,
            depositRequest: existingDep || null,
          });
        }
        verifiedAmount = Number((verifyJson.data.amount || 0) / 100);
        verifiedMode = secretKey.startsWith("sk_live_") ? "LIVE_PAYSTACK" : "TEST_PAYSTACK";
      } catch (err) {
        return res.status(502).json({ error: `Paystack verification error: ${err?.message || "timeout"}` });
      }
    } else if (
      cleanGateway === "FLUTTERWAVE" &&
      adsgamonStore.gatewayConfig.FLUTTERWAVE_SECRET_KEY &&
      !isSandboxRef
    ) {
      try {
        const verifyRes = await fetch(
          `https://api.flutterwave.com/v3/transactions/${encodeURIComponent(cleanRef)}/verify`,
          {
            headers: { Authorization: `Bearer ${adsgamonStore.gatewayConfig.FLUTTERWAVE_SECRET_KEY}` },
            signal: AbortSignal.timeout(5000),
          }
        );
        const verifyJson = await verifyRes.json();
        if (!verifyRes.ok || verifyJson?.data?.status !== "successful") {
          return res.status(400).json({ error: verifyJson?.message || "Flutterwave verification failed." });
        }
        verifiedAmount = Number(verifyJson.data.amount || 0);
        verifiedMode = "LIVE_FLUTTERWAVE";
      } catch (err) {
        return res.status(502).json({ error: `Flutterwave verification error: ${err?.message || "timeout"}` });
      }
    } else if (!adsgamonStore.riskConfig.sandboxMode) {
      return res.status(400).json({
        error: `${cleanGateway} verification key is not configured for Real-Life mode. Configure ${cleanGateway} secret key in Admin Gateways.`,
      });
    }

    if (!Number.isFinite(verifiedAmount) || verifiedAmount < 100) {
      return res.status(400).json({ error: "Verified deposit amount must be at least ₦100." });
    }

    if (!adsgamonStore.riskConfig.sandboxMode) {
      const nowIso = new Date().toISOString();
      let dep = existingDep;
      if (!dep) {
        dep = {
          id: `dep_${crypto.randomBytes(4).toString("hex")}`,
          reference: cleanRef,
          accessCode: "",
          authorizationUrl: "",
          userId,
          userName: reqUser.fullName || "AdSGamOn Player",
          email: paystackDetails?.customerEmail || reqUser.email || "player@adsgamon.ng",
          amount: verifiedAmount,
          gateway: cleanGateway,
          couponCode: cleanCoupon,
          mode: verifiedMode,
          paystackStatus: "success",
          paystackDetails,
          submittedForApproval: true,
          status: "PENDING_APPROVAL",
          credited: false,
          adminNote: "",
          reviewedBy: null,
          reviewedAt: null,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        adsgamonStore.depositRequests.unshift(dep);
      } else {
        dep.amount = verifiedAmount;
        dep.paystackStatus = "success";
        dep.paystackDetails = paystackDetails;
        if (cleanCoupon) dep.couponCode = cleanCoupon;
        if (dep.status === "AWAITING_CHECKOUT") {
          dep.status = "PENDING_APPROVAL";
          dep.submittedForApproval = true;
        }
        dep.updatedAt = nowIso;
      }

      adsgamonStore.webhookLogs.unshift({
        id: `whk_${crypto.randomBytes(4).toString("hex")}`,
        provider: cleanGateway,
        event: "charge.verify",
        reference: cleanRef,
        amount: verifiedAmount,
        status: "VERIFIED_AWAITING_ADMIN",
        createdAt: nowIso,
      });

      pushNotification({
        category: "WALLET",
        title: `${cleanGateway} Payment Verified — Awaiting Admin`,
        message: `₦${verifiedAmount.toLocaleString()} confirmed on ${verifiedMode} (${cleanRef}). Ready for Admin acceptance.`,
        severity: "info",
      });
      persistNow();

      return res.json({
        success: true,
        pendingAdminApproval: dep.status !== "APPROVED",
        verifiedMode,
        depositRequest: dep,
        wallet: getWallet(userId),
        paystackDetails,
      });
    }

    const { wallet, tx, bonusGranted } = applyDepositAndBonus({
      userId,
      amount: verifiedAmount,
      gateway: cleanGateway,
      couponCode: cleanCoupon,
      metadata: {
        gatewayRef: cleanRef,
        verifiedMode,
        ...(paystackDetails ? { paystackDetails } : {}),
      },
    });

    adsgamonStore.webhookLogs.unshift({
      id: `whk_${crypto.randomBytes(4).toString("hex")}`,
      provider: cleanGateway,
      event: "charge.verify",
      reference: cleanRef,
      amount: verifiedAmount,
      status: "PROCESSED",
      createdAt: new Date().toISOString(),
    });

    pushNotification({
      category: "WALLET",
      title: `${cleanGateway} Deposit Verified`,
      message: `₦${verifiedAmount.toLocaleString()} credited cleanly (${verifiedMode}).`,
      severity: "success",
    });
    persistNow();

    res.json({ success: true, pendingAdminApproval: false, verifiedMode, bonusGranted, wallet, tx, paystackDetails });
  });

  async function fetchAllPaystackNigerianBanks() {
    const collected = [];
    const seen = new Set();
    let nextCursor = null;
    let page = 0;

    while (page < 15) {
      page += 1;
      const qs = `country=nigeria&use_cursor=true&perPage=100${
        nextCursor ? `&next=${encodeURIComponent(nextCursor)}` : ""
      }`;
      const json = await paystackApiRequest(`/bank?${qs}`);
      const rows = Array.isArray(json.data) ? json.data : [];
      for (const b of rows) {
        if (!b || !b.name || !b.code || b.active === false) continue;
        const cleanName = String(b.name).trim();
        const cleanCode = String(b.code).trim();
        const dedupeKey = `${cleanCode}::${cleanName.toLowerCase()}`;
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);
        collected.push({
          name: cleanName,
          code: cleanCode,
          slug: String(b.slug || `${cleanCode}-${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`),
          type: String(b.type || "nuban"),
        });
      }
      const cursorNext = json.meta?.next ? String(json.meta.next) : "";
      if (!cursorNext || cursorNext === nextCursor || rows.length === 0) break;
      nextCursor = cursorNext;
    }

    if (collected.length === 0) {
      const fallbackJson = await paystackApiRequest("/bank?country=nigeria&perPage=500");
      for (const b of Array.isArray(fallbackJson.data) ? fallbackJson.data : []) {
        if (!b || !b.name || !b.code || b.active === false) continue;
        const cleanName = String(b.name).trim();
        const cleanCode = String(b.code).trim();
        const dedupeKey = `${cleanCode}::${cleanName.toLowerCase()}`;
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);
        collected.push({
          name: cleanName,
          code: cleanCode,
          slug: String(b.slug || `${cleanCode}-${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`),
          type: String(b.type || "nuban"),
        });
      }
    }

    collected.sort((a, b) => a.name.localeCompare(b.name));
    return collected;
  }

  router.get("/payments/paystack/banks", async (req, res) => {
    const { secretKey } = getPaystackCredentials();
    if (!secretKey) {
      return res.status(400).json({ error: "Paystack secret key is not configured.", banks: [] });
    }
    const forceRefresh = req.query.force === "true";
    const now = Date.now();
    if (!forceRefresh && paystackBanksCache.banks.length > 0 && now - paystackBanksCache.fetchedAt < 15 * 60 * 1000) {
      return res.json({
        banks: paystackBanksCache.banks,
        totalCount: paystackBanksCache.banks.length,
        source: "PAYSTACK_LIVE_CACHE",
        fetchedAt: new Date(paystackBanksCache.fetchedAt).toISOString(),
      });
    }
    try {
      const banks = await fetchAllPaystackNigerianBanks();
      paystackBanksCache = { banks, fetchedAt: now };
      return res.json({
        banks,
        totalCount: banks.length,
        source: "PAYSTACK_LIVE",
        fetchedAt: new Date(now).toISOString(),
      });
    } catch (err) {
      return res.status(err.statusCode || 502).json({
        error: err?.message || "Failed to fetch Paystack banks.",
        banks: paystackBanksCache.banks,
        totalCount: paystackBanksCache.banks.length,
      });
    }
  });

  router.post("/payments/paystack/resolve-account", async (req, res) => {
    const accountNumber = String(req.body?.accountNumber || "").trim();
    const bankCode = String(req.body?.bankCode || "").trim();
    if (!/^\d{10}$/.test(accountNumber)) {
      return res.status(400).json({ error: "Account number must be exactly 10 digits." });
    }
    if (!/^[0-9A-Za-z_-]{2,20}$/.test(bankCode)) {
      return res.status(400).json({ error: "Select a valid Nigerian bank." });
    }
    try {
      const json = await paystackApiRequest(
        `/bank/resolve?account_number=${encodeURIComponent(accountNumber)}&bank_code=${encodeURIComponent(bankCode)}`
      );
      return res.json({
        success: true,
        accountNumber: json.data?.account_number || accountNumber,
        accountName: json.data?.account_name || "",
        bankId: json.data?.bank_id ?? null,
        bankCode,
      });
    } catch (err) {
      return res.status(err.statusCode || 400).json({
        error:
          err?.message ||
          "Could not resolve account name on Paystack. Verify the 10-digit NUBAN and selected bank.",
      });
    }
  });

  router.post("/payments/paystack/initialize", async (req, res) => {
    const reqUser = resolveRequestUser(req, res);
    if (!reqUser) return;
    adsgamonStore.depositRequests = adsgamonStore.depositRequests || [];

    const { amount = 0, email = "", couponCode = "" } = req.body || {};
    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount < 100) {
      return res.status(400).json({ error: "Minimum Paystack checkout deposit is ₦100." });
    }
    const rawEmail = String(email || reqUser.email || "").trim();
    const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail) ? rawEmail : "player@adsgamon.ng";
    const cleanCoupon = String(couponCode || "").trim().toUpperCase();
    const { secretKey, publicKey, mode } = getPaystackCredentials();
    if (!secretKey) {
      return res.status(400).json({
        error: "PAYSTACK_SECRET_KEY is not configured. Configure your live Paystack key in Admin Gateways.",
      });
    }

    const reference = `PSK_${Date.now()}_${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const callbackBase = resolveSafeCallbackBase(req);
    const callbackUrl = `${callbackBase}/adsgamon?paystack_ref=${encodeURIComponent(reference)}`;

    try {
      const json = await paystackApiRequest("/transaction/initialize", {
        method: "POST",
        body: {
          email: validEmail,
          amount: Math.round(numAmount * 100),
          reference,
          currency: "NGN",
          callback_url: callbackUrl,
          channels: ["card", "bank", "ussd", "qr", "mobile_money", "bank_transfer"],
          metadata: {
            userId: reqUser.id,
            userName: reqUser.fullName || "AdSGamOn Player",
            couponCode: cleanCoupon || undefined,
            platform: "AdSLiveTv-AdSGamOn",
          },
        },
      });
      const resData = json.data || {};
      const finalRef = resData.reference || reference;
      const nowIso = new Date().toISOString();

      const depReq = {
        id: `dep_${crypto.randomBytes(4).toString("hex")}`,
        reference: finalRef,
        accessCode: resData.access_code || "",
        authorizationUrl: resData.authorization_url || "",
        userId: reqUser.id,
        userName: reqUser.fullName || "AdSGamOn Player",
        email: validEmail,
        amount: numAmount,
        gateway: "PAYSTACK",
        couponCode: cleanCoupon,
        mode,
        paystackStatus: "initialized",
        paystackDetails: null,
        submittedForApproval: false,
        status: "AWAITING_CHECKOUT",
        credited: false,
        adminNote: "",
        reviewedBy: null,
        reviewedAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      adsgamonStore.depositRequests.unshift(depReq);
      if (adsgamonStore.depositRequests.length > 150) {
        adsgamonStore.depositRequests = adsgamonStore.depositRequests.slice(0, 150);
      }

      adsgamonStore.webhookLogs.unshift({
        id: `whk_${crypto.randomBytes(4).toString("hex")}`,
        provider: "PAYSTACK",
        event: "charge.initialize",
        reference: finalRef,
        amount: numAmount,
        status: "INITIALIZED",
        createdAt: nowIso,
      });
      persistNow();
      return res.json({
        success: true,
        reference: finalRef,
        accessCode: resData.access_code || "",
        authorizationUrl: resData.authorization_url || "",
        callbackUrl,
        publicKey,
        amount: numAmount,
        currency: "NGN",
        mode,
        email: validEmail,
        depositRequest: depReq,
      });
    } catch (err) {
      return res.status(err.statusCode || 502).json({
        error: err?.message || "Failed to initialize Paystack checkout.",
      });
    }
  });

  router.post("/webhooks/paystack", (req, res) => {
    const { secretKey } = getPaystackCredentials();
    const signature = String(req.headers["x-paystack-signature"] || "").trim();
    if (!secretKey || !req.rawBody || !signature) {
      return res.status(401).json({ error: "Invalid Paystack webhook signature." });
    }
    const expectedSig = crypto
      .createHmac("sha512", secretKey)
      .update(req.rawBody)
      .digest("hex");
    if (!timingSafeEqualSecret(signature, expectedSig)) {
      return res.status(401).json({ error: "Paystack webhook signature mismatch." });
    }

    adsgamonStore.depositRequests = adsgamonStore.depositRequests || [];
    const event = String(req.body?.event || "");
    const data = req.body?.data || {};
    const ref = String(data.reference || "").trim();
    const amountNgn = Number(((data.amount || 0) / 100).toFixed(2));
    const nowIso = new Date().toISOString();

    adsgamonStore.webhookLogs.unshift({
      id: `whk_${crypto.randomBytes(4).toString("hex")}`,
      provider: "PAYSTACK",
      event: event || "webhook.event",
      reference: ref || "N/A",
      amount: amountNgn,
      status: event === "charge.success" ? "PAID_AWAITING_ADMIN" : String(data.status || "RECEIVED").toUpperCase(),
      createdAt: nowIso,
    });

    if (event === "charge.success" && ref) {
      let dep = adsgamonStore.depositRequests.find((d) => d.reference === ref);
      const detail = formatPaystackTxDetail(data);
      if (!dep) {
        const metaUid = String(data.metadata?.userId || "");
        const targetUid = adsgamonStore.users[metaUid] ? metaUid : DEFAULT_USER_ID;
        const targetUser = adsgamonStore.users[targetUid];
        dep = {
          id: `dep_${crypto.randomBytes(4).toString("hex")}`,
          reference: ref,
          accessCode: "",
          authorizationUrl: "",
          userId: targetUid,
          userName: targetUser?.fullName || "AdSGamOn Player",
          email: detail?.customerEmail || targetUser?.email || "player@adsgamon.ng",
          amount: amountNgn,
          gateway: "PAYSTACK",
          couponCode: String(data.metadata?.couponCode || "").trim().toUpperCase(),
          mode: secretKey.startsWith("sk_live_") ? "LIVE" : "TEST",
          paystackStatus: "success",
          paystackDetails: detail,
          submittedForApproval: true,
          status: "PENDING_APPROVAL",
          credited: false,
          adminNote: "",
          reviewedBy: null,
          reviewedAt: null,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        adsgamonStore.depositRequests.unshift(dep);
      } else {
        dep.paystackStatus = "success";
        dep.paystackDetails = detail;
        if (amountNgn > 0) dep.amount = amountNgn;
        if (dep.status === "AWAITING_CHECKOUT") {
          dep.status = "PENDING_APPROVAL";
          dep.submittedForApproval = true;
        }
        dep.updatedAt = nowIso;
      }

      pushNotification({
        category: "WALLET",
        title: `Paystack Paid: ₦${amountNgn.toLocaleString()} (Ready for Admin)`,
        message: `Webhook confirmed payment on ref ${ref}. Accept in Admin Finance Desk to credit Main Wallet.`,
        severity: "success",
      });
    }

    persistNow();
    return res.json({ received: true });
  });

  router.post("/wallet/withdraw", async (req, res) => {
    const reqUser = resolveRequestUser(req, res);
    if (!reqUser) return;
    const { amount = 0, gateway = "BANK_USSD", destination = "" } = req.body || {};
    const user = reqUser;
    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount < 500) {
      return res.status(400).json({ error: "Minimum withdrawal is ₦500." });
    }
    if (!destination.trim()) {
      return res.status(400).json({ error: "Provide bank account or USDT wallet destination." });
    }
    if (numAmount > 50000 && user.kycStatus !== "VERIFIED") {
      return res.status(403).json({
        error: "Withdrawals over ₦50,000 require KYC Verification or Verification Token activation.",
        requiresKyc: true,
      });
    }

    try {
      const { wallet, tx } = recordWalletTransaction({
        userId: user.id,
        type: "WITHDRAWAL",
        walletBucket: "MAIN",
        delta: -numAmount,
        gateway,
        metadata: { destination: destination.trim(), status: "PENDING_APPROVAL" },
      });

      const reqItem = {
        id: `wd_${crypto.randomBytes(4).toString("hex")}`,
        reference: tx.reference,
        userId: user.id,
        userName: user.fullName || "AdSGamOn Player",
        amount: numAmount,
        gateway,
        destination: destination.trim(),
        status: "PENDING",
        createdAt: new Date().toISOString(),
      };
      adsgamonStore.withdrawalRequests.unshift(reqItem);
      persistNow();

      dispatchSocialAlerts({
        eventType: "WITHDRAWAL_REQUEST",
        category: "WALLET",
        title: `New Withdrawal Request: ₦${numAmount.toLocaleString()}`,
        message: `${reqItem.userName} requested ${gateway} payout to ${reqItem.destination} (Ref: ${reqItem.reference}).`,
        metadata: { withdrawalId: reqItem.id, userId: user.id, amount: numAmount },
      }).catch(() => {});

      res.json({ success: true, withdrawal: reqItem, wallet, tx });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post("/wallet/activate-bonus", (req, res) => {
    const reqUser = resolveRequestUser(req, res);
    if (!reqUser) return;
    const userId = reqUser.id;
    const { trigger, code = "" } = req.body || {};
    const wallet = getWallet(userId);
    const cleanCode = String(code || "").trim().toUpperCase();

    if (trigger === "COUPON") {
      const cp = adsgamonStore.coupons.find((c) => c.code === cleanCode && c.active && !c.sealed);
      if (!cp) return res.status(404).json({ error: `Promo coupon '${cleanCode}' is invalid or expired.` });
      if (cp.usageCount >= cp.maxUsage) return res.status(400).json({ error: "Coupon usage cap reached." });
      const reward = cp.discountType === "BONUS_MATCH" ? 5000 : Number(cp.value);
      cp.usageCount += 1;
      recordWalletTransaction({
        userId,
        type: "BONUS_CREDIT",
        walletBucket: "BONUS",
        delta: reward,
        metadata: { trigger: "PROMO_COUPON", coupon: cp.code },
      });
      wallet.rolloverTarget += reward * cp.rolloverMult;
      wallet.welcomeBonusStatus = "ACTIVE_ROLLOVER";
      persistNow();
      return res.json({ success: true, reward, message: `Coupon ${cp.code} activated (+₦${reward.toLocaleString()} Bonus)!`, wallet });
    }

    if (trigger === "REFERRAL") {
      if (!cleanCode || cleanCode.length < 4) {
        return res.status(400).json({ error: "Enter a valid referral code (e.g. ADG-FRIEND)." });
      }
      const reward = 3500;
      recordWalletTransaction({
        userId,
        type: "BONUS_CREDIT",
        walletBucket: "BONUS",
        delta: reward,
        metadata: { trigger: "REFERRAL_BONUS", referralCode: cleanCode },
      });
      recordWalletTransaction({
        userId,
        type: "LOYALTY_REDEEM",
        walletBucket: "ADSCOIN",
        delta: 250,
        metadata: { trigger: "REFERRAL_COINS" },
      });
      wallet.rolloverTarget += reward * 3;
      persistNow();
      return res.json({ success: true, reward, message: `Referral bonus unlocked (+₦3,500 & +250 AdSCoins)!`, wallet });
    }

    return res.status(400).json({ error: "Unsupported bonus trigger." });
  });

  // 7. DAILY CHECK-IN SPIN WHEEL & ADSCOIN LOYALTY
  router.post("/loyalty/daily-checkin", (req, res) => {
    const reqUser = resolveRequestUser(req, res);
    if (!reqUser) return;
    const user = reqUser;
    const prizes = [
      { label: "+150 AdSCoins", bucket: "ADSCOIN", amount: 150 },
      { label: "₦500 Free Bet", bucket: "BONUS", amount: 500 },
      { label: "+300 AdSCoins", bucket: "ADSCOIN", amount: 300 },
      { label: "₦1,000 Bonus", bucket: "BONUS", amount: 1000 },
      { label: "₦250 Cashback", bucket: "MAIN", amount: 250 },
      { label: "+500 AdSCoins", bucket: "ADSCOIN", amount: 500 },
    ];
    const selected = prizes[Math.floor(Math.random() * prizes.length)];
    user.checkInStreak = (user.checkInStreak || 0) + 1;
    user.lastCheckInAt = new Date().toISOString();

    const { wallet } = recordWalletTransaction({
      userId: user.id,
      type: "LOYALTY_REDEEM",
      walletBucket: selected.bucket,
      delta: selected.amount,
      metadata: { wheelPrize: selected.label, streak: user.checkInStreak },
    });

    persistNow();
    res.json({ success: true, prize: selected, streak: user.checkInStreak, wallet });
  });

  router.post("/loyalty/redeem", (req, res) => {
    const reqUser = resolveRequestUser(req, res);
    if (!reqUser) return;
    const userId = reqUser.id;
    const { coins = 500, targetBucket = "BONUS" } = req.body || {};
    const coinAmount = Math.max(100, Math.round(Number(coins)));
    const cashEquivalent = targetBucket === "MAIN" ? coinAmount * 0.5 : coinAmount * 1.2;

    try {
      recordWalletTransaction({
        userId,
        type: "LOYALTY_REDEEM",
        walletBucket: "ADSCOIN",
        delta: -coinAmount,
        metadata: { redeemedTo: targetBucket },
      });
      const { wallet } = recordWalletTransaction({
        userId,
        type: "LOYALTY_REDEEM",
        walletBucket: targetBucket === "MAIN" ? "MAIN" : "BONUS",
        delta: cashEquivalent,
        metadata: { fromCoins: coinAmount },
      });
      persistNow();
      res.json({ success: true, credited: cashEquivalent, wallet });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // 8. VIRTUAL SPORTS (3-MIN ROUND TIMER & INSTANT RNG)
  router.get("/virtuals", (_req, res) => {
    res.json(refreshVirtualSportsRound());
  });

  router.post("/virtuals/bet", (req, res) => {
    const reqUser = resolveRequestUser(req, res);
    if (!reqUser) return;
    const userId = reqUser.id;
    const { matchId, pick, odds = 1.85, stake = 500 } = req.body || {};
    const numStake = Number(stake);
    if (!Number.isFinite(numStake) || numStake < 50) {
      return res.status(400).json({ error: "Minimum virtual stake is ₦50." });
    }

    try {
      recordWalletTransaction({
        userId,
        type: "BET_STAKE",
        walletBucket: "MAIN",
        delta: -numStake,
        metadata: { vertical: "VIRTUAL_SPORTS", matchId, pick },
      });

      const h = Math.floor(Math.random() * 4);
      const a = Math.floor(Math.random() * 4);
      const resultCode = h > a ? "1" : h === a ? "X" : "2";
      const won =
        pick === resultCode ||
        (pick === "OV2.5" && h + a > 2) ||
        (pick === "GG" && h > 0 && a > 0);
      const payout = won ? Number((numStake * Number(odds)).toFixed(2)) : 0;

      if (payout > 0) {
        recordWalletTransaction({
          userId,
          type: "BET_PAYOUT",
          walletBucket: "MAIN",
          delta: payout,
          metadata: { vertical: "VIRTUAL_SPORTS", score: `${h}-${a}` },
        });
      }

      persistNow();
      res.json({
        success: true,
        settled: { matchId, score: `${h} - ${a}`, resultCode, won, payout },
        wallet: getWallet(userId),
      });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // 9. PROVABLY FAIR CRASH & INSTANT GAMES HUB
  router.post("/games/crash/play", (req, res) => {
    const reqUser = resolveRequestUser(req, res);
    if (!reqUser) return;
    const userId = reqUser.id;
    const { stake = 500, autoCashout = 2.0 } = req.body || {};
    const numStake = Number(stake);
    const targetMult = Math.max(1.05, Number(autoCashout));
    if (!Number.isFinite(numStake) || numStake < 50) {
      return res.status(400).json({ error: "Minimum Crash stake is ₦50." });
    }

    try {
      recordWalletTransaction({
        userId,
        type: "BET_STAKE",
        walletBucket: "MAIN",
        delta: -numStake,
        metadata: { game: "AVIATOR_CRASH", targetMult },
      });

      const serverSeed = crypto.randomBytes(16).toString("hex");
      const hash = crypto.createHash("sha256").update(serverSeed).digest("hex");
      const rInt = parseInt(hash.slice(0, 8), 16);
      // Heavy-tail Aviator crash distribution with 4% house edge
      const rawCrash = Math.max(1.0, (0.96 * 0xffffffff) / Math.max(1, rInt));
      const crashPoint = Number(Math.min(25.0, rawCrash).toFixed(2));
      const won = crashPoint >= targetMult;
      const payout = won ? Number((numStake * targetMult).toFixed(2)) : 0;

      if (payout > 0) {
        recordWalletTransaction({
          userId,
          type: "BET_PAYOUT",
          walletBucket: "MAIN",
          delta: payout,
          metadata: { game: "AVIATOR_CRASH", crashPoint, targetMult },
        });
      }

      const roundRecord = {
        id: `gm_${crypto.randomBytes(4).toString("hex")}`,
        game: "Aviator Crash",
        stake: numStake,
        target: `${targetMult}x`,
        outcome: `${crashPoint}x`,
        won,
        payout,
        provableHash: hash,
        createdAt: new Date().toISOString(),
      };
      adsgamonStore.instantGamesHistory.unshift(roundRecord);
      persistNow();

      res.json({ success: true, round: roundRecord, crashPoint, wallet: getWallet(userId) });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post("/games/spin/play", (req, res) => {
    const reqUser = resolveRequestUser(req, res);
    if (!reqUser) return;
    const userId = reqUser.id;
    const { stake = 200, pickColor = "YELLOW" } = req.body || {};
    const numStake = Number(stake);
    if (!Number.isFinite(numStake) || numStake < 50) {
      return res.status(400).json({ error: "Minimum Spin stake is ₦50." });
    }

    try {
      recordWalletTransaction({
        userId,
        type: "BET_STAKE",
        walletBucket: "MAIN",
        delta: -numStake,
        metadata: { game: "COLOR_SPIN", pickColor },
      });

      const seed = crypto.randomBytes(16).toString("hex");
      const hash = crypto.createHash("sha256").update(seed).digest("hex");
      const slot = parseInt(hash.slice(0, 4), 16) % 10;
      const landed = slot === 0 ? "GOLD_JACKPOT" : slot % 2 === 0 ? "BLUE" : "YELLOW";
      const mult = landed === "GOLD_JACKPOT" ? 8.0 : 1.92;
      const won = pickColor === landed || (pickColor === "GOLD" && landed === "GOLD_JACKPOT");
      const payout = won ? Number((numStake * mult).toFixed(2)) : 0;

      if (payout > 0) {
        recordWalletTransaction({
          userId,
          type: "BET_PAYOUT",
          walletBucket: "MAIN",
          delta: payout,
          metadata: { game: "COLOR_SPIN", landed },
        });
      }

      const roundRecord = {
        id: `gm_${crypto.randomBytes(4).toString("hex")}`,
        game: "Color & Number Spin",
        stake: numStake,
        target: pickColor,
        outcome: `${landed} (#${slot})`,
        won,
        payout,
        provableHash: hash,
        createdAt: new Date().toISOString(),
      };
      adsgamonStore.instantGamesHistory.unshift(roundRecord);
      persistNow();
      res.json({ success: true, round: roundRecord, wallet: getWallet(userId) });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post("/games/penalty/play", (req, res) => {
    const reqUser = resolveRequestUser(req, res);
    if (!reqUser) return;
    const userId = reqUser.id;
    const { stake = 300, zone = "TOP_LEFT" } = req.body || {};
    const numStake = Number(stake);
    if (!Number.isFinite(numStake) || numStake < 50) {
      return res.status(400).json({ error: "Minimum Penalty stake is ₦50." });
    }

    try {
      recordWalletTransaction({
        userId,
        type: "BET_STAKE",
        walletBucket: "MAIN",
        delta: -numStake,
        metadata: { game: "PENALTY_SHOOTOUT", zone },
      });

      const zones = ["TOP_LEFT", "TOP_RIGHT", "CENTER", "BOTTOM_LEFT", "BOTTOM_RIGHT"];
      const seed = crypto.randomBytes(16).toString("hex");
      const hash = crypto.createHash("sha256").update(seed).digest("hex");
      const keeperDive = zones[parseInt(hash.slice(0, 4), 16) % zones.length];
      const won = keeperDive !== zone;
      const payout = won ? Number((numStake * 1.24).toFixed(2)) : 0;

      if (payout > 0) {
        recordWalletTransaction({
          userId,
          type: "BET_PAYOUT",
          walletBucket: "MAIN",
          delta: payout,
          metadata: { game: "PENALTY_SHOOTOUT", keeperDive },
        });
      }

      const roundRecord = {
        id: `gm_${crypto.randomBytes(4).toString("hex")}`,
        game: "Penalty Shootout",
        stake: numStake,
        target: zone,
        outcome: won ? `GOAL (Keeper dived ${keeperDive})` : `SAVED at ${keeperDive}`,
        won,
        payout,
        provableHash: hash,
        createdAt: new Date().toISOString(),
      };
      adsgamonStore.instantGamesHistory.unshift(roundRecord);
      persistNow();
      res.json({ success: true, round: roundRecord, wallet: getWallet(userId) });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // 10. SUPER JACKPOT & WEEKLY 1X2 POOLS
  router.post("/jackpot/submit", (req, res) => {
    const reqUser = resolveRequestUser(req, res);
    if (!reqUser) return;
    const userId = reqUser.id;
    const { poolId, picks } = req.body || {};
    const pool = adsgamonStore.jackpotPools.find((p) => p.id === poolId);
    if (!pool) return res.status(404).json({ error: "Jackpot pool not found." });
    if (!picks || Object.keys(picks).length < pool.fixtures.length) {
      return res.status(400).json({ error: `Select 1, X, or 2 for all ${pool.fixtures.length} matches.` });
    }

    try {
      const { wallet } = recordWalletTransaction({
        userId,
        type: "BET_STAKE",
        walletBucket: "MAIN",
        delta: -pool.entryFee,
        metadata: { poolId, poolName: pool.name },
      });
      pool.entriesCount += 1;
      const entry = {
        id: `jp_ent_${crypto.randomBytes(4).toString("hex")}`,
        poolId,
        poolName: pool.name,
        picksCount: Object.keys(picks).length,
        entryFee: pool.entryFee,
        status: "ACTIVE",
        createdAt: new Date().toISOString(),
      };
      adsgamonStore.jackpotEntries.unshift(entry);
      persistNow();
      res.json({ success: true, entry, pool, wallet });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // 11. SHOP MODE POS TERMINAL
  router.post("/shop/validate-ticket", (req, res) => {
    if (adsgamonStore.governanceConfig?.shopPosEnabled === false) {
      return res.status(403).json({ error: "Shop POS terminal is paused by Manager/Administrator." });
    }
    const ticketCode = String(req.body?.ticketCode || "").trim().toUpperCase();
    const ticket = adsgamonStore.bets.find((b) => b.ticketCode === ticketCode);
    if (!ticket) {
      return res.status(404).json({ error: `Thermal ticket '${ticketCode}' not found.` });
    }
    res.json({ success: true, ticket });
  });

  router.post("/shop/payout-ticket", (req, res) => {
    if (adsgamonStore.governanceConfig?.shopPosEnabled === false) {
      return res.status(403).json({ error: "Shop POS terminal is paused by Manager/Administrator." });
    }
    const ticketCode = String(req.body?.ticketCode || "").trim().toUpperCase();
    const ticket = adsgamonStore.bets.find((b) => b.ticketCode === ticketCode);
    if (!ticket) return res.status(404).json({ error: "Ticket not found." });
    if (!["WON", "CUT1_WON"].includes(ticket.status)) {
      return res.status(400).json({ error: `Ticket status is ${ticket.status} — not eligible for cash payout.` });
    }
    if (ticket.shopPaidOut) {
      return res.status(400).json({ error: "Ticket has already been paid out at shop counter." });
    }

    const payout = Number(ticket.settledPayout || 0);
    ticket.shopPaidOut = true;
    adsgamonStore.shop.payoutsTotal = Number((adsgamonStore.shop.payoutsTotal + payout).toFixed(2));
    adsgamonStore.shop.drawerBalance = Number(Math.max(0, adsgamonStore.shop.drawerBalance - payout).toFixed(2));
    persistNow();

    res.json({ success: true, payout, ticket, shop: adsgamonStore.shop });
  });

  router.post("/shop/reconcile-shift", (req, res) => {
    const countedCash = Number(req.body?.countedCash || adsgamonStore.shop.drawerBalance);
    const variance = Number((countedCash - adsgamonStore.shop.drawerBalance).toFixed(2));
    const report = {
      id: `shf_${crypto.randomBytes(3).toString("hex")}`,
      shopCode: adsgamonStore.shop.shopCode,
      expectedDrawer: adsgamonStore.shop.drawerBalance,
      countedCash,
      variance,
      ticketsIssued: adsgamonStore.shop.ticketsIssued,
      closedAt: new Date().toISOString(),
    };
    adsgamonStore.shop.reconciliations.unshift(report);
    persistNow();
    res.json({ success: true, report, shop: adsgamonStore.shop });
  });

  // 12. AGENT NETWORK PLATFORM
  router.post("/agent/fund", (req, res) => {
    const amount = Number(req.body?.amount || 0);
    if (!Number.isFinite(amount) || amount < 1000) {
      return res.status(400).json({ error: "Minimum agent wallet top-up is ₦1,000." });
    }
    adsgamonStore.agent.walletBalance = Number((adsgamonStore.agent.walletBalance + amount).toFixed(2));
    persistNow();
    res.json({ success: true, agent: adsgamonStore.agent });
  });

  router.post("/agent/customer-tx", (req, res) => {
    if (adsgamonStore.governanceConfig?.agentCashInEnabled === false) {
      return res.status(403).json({ error: "Agent Cash-In desk is paused by Manager/Administrator." });
    }
    const { customerRef = "PLR-NEW", type = "CASH_IN", amount = 0 } = req.body || {};
    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount < 100) {
      return res.status(400).json({ error: "Minimum customer transaction is ₦100." });
    }
    if (type === "CASH_IN" && adsgamonStore.agent.walletBalance < numAmount) {
      return res.status(400).json({ error: "Insufficient Agent float balance." });
    }

    if (type === "CASH_IN") {
      adsgamonStore.agent.walletBalance = Number((adsgamonStore.agent.walletBalance - numAmount).toFixed(2));
      adsgamonStore.agent.turnoverTotal += numAmount;
      adsgamonStore.agent.pendingCommission = Number(
        (adsgamonStore.agent.pendingCommission + numAmount * 0.02).toFixed(2)
      );
    } else {
      adsgamonStore.agent.walletBalance = Number((adsgamonStore.agent.walletBalance + numAmount).toFixed(2));
    }

    adsgamonStore.agent.customerLogs.unshift({
      id: `cl_${crypto.randomBytes(3).toString("hex")}`,
      customerRef: String(customerRef).trim(),
      type,
      amount: numAmount,
      timestamp: new Date().toISOString(),
    });
    persistNow();
    res.json({ success: true, agent: adsgamonStore.agent });
  });

  router.post("/agent/sub-agents", (req, res) => {
    const { name = "", location = "" } = req.body || {};
    if (!name.trim() || !location.trim()) {
      return res.status(400).json({ error: "Sub-agent name and city/location are required." });
    }
    const sub = {
      id: `sub_${crypto.randomBytes(3).toString("hex")}`,
      code: `SUB-ADG-${Math.floor(300 + Math.random() * 699)}`,
      name: name.trim(),
      location: location.trim(),
      turnover: 0,
      ggr: 0,
      status: "ACTIVE",
      commissionEarned: 0,
    };
    adsgamonStore.agent.subAgents.unshift(sub);
    persistNow();
    res.json({ success: true, subAgent: sub, agent: adsgamonStore.agent });
  });

  router.get("/agent/statement.csv", (_req, res) => {
    const rows = [
      "Code,SubAgent,Location,Turnover,GGR,CommissionEarned,Status",
      ...adsgamonStore.agent.subAgents.map(
        (s) => `"${s.code}","${s.name}","${s.location}",${s.turnover},${s.ggr},${s.commissionEarned},"${s.status}"`
      ),
    ];
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="adsgamon_agent_statement_${Date.now()}.csv"`);
    res.send(rows.join("\n"));
  });

  // 13. KYC REAL-LIFE VERIFICATION & TOKEN / VIP PASS PURCHASE
  router.post("/kyc/submit", async (req, res) => {
    const reqUser = resolveRequestUser(req, res);
    if (!reqUser) return;
    const {
      fullName = reqUser.fullName,
      idType = "NIN",
      idNumber = "",
      dob = "",
      country = "Nigeria",
      documentRef = "",
      selfieRef = "",
    } = req.body || {};

    const cleanNum = String(idNumber || "").trim();
    if (!cleanNum || cleanNum.length < 5) {
      return res.status(400).json({ error: "Enter a valid National ID, BVN, Driver's License, or Passport number." });
    }
    if (!dob.trim()) {
      return res.status(400).json({ error: "Date of birth is required for identity compliance." });
    }

    const maskedNum =
      cleanNum.length > 4
        ? `${idType}-****${cleanNum.slice(-4)}`
        : `${idType}-${cleanNum}`;

    const submission = {
      id: `kyc_${crypto.randomBytes(4).toString("hex")}`,
      userId: reqUser.id,
      fullName: String(fullName || reqUser.fullName).trim(),
      email: reqUser.email,
      idType: String(idType).toUpperCase(),
      idNumberMasked: maskedNum,
      dob: dob.trim(),
      country: country.trim() || "Nigeria",
      documentRef: String(documentRef || `${idType}_DOC_UPLOADED.pdf`).trim(),
      selfieRef: String(selfieRef || "LIVE_SELFIE_CAPTURE.jpg").trim(),
      status: "PENDING_REVIEW",
      tier: "STANDARD_DOC",
      adminNote: "",
      submittedAt: new Date().toISOString(),
      reviewedAt: null,
    };

    adsgamonStore.kycSubmissions.unshift(submission);
    reqUser.kycStatus = "PENDING_REVIEW";
    persistNow();

    dispatchSocialAlerts({
      eventType: "KYC_SUBMITTED",
      category: "KYC",
      title: `New Real-Life KYC Submission: ${submission.fullName}`,
      message: `${submission.idType} (${submission.idNumberMasked}, ${submission.country}) awaiting Admin review.`,
      metadata: { kycId: submission.id, userId: reqUser.id },
    }).catch(() => {});

    res.json({ success: true, submission, user: sanitizeUser(reqUser) });
  });

  router.post("/kyc/purchase-verify", async (req, res) => {
    const reqUser = resolveRequestUser(req, res);
    if (!reqUser) return;
    const { packageId = "VERIFICATION_TOKEN", paymentMethod = "WALLET" } = req.body || {};
    const isVip = packageId === "VIP_VERIFIED_PASS";
    const cost = isVip ? 15000 : 2500;
    const label = isVip ? "VIP Verified Pro Bundle + 4K Stream" : "Instant KYC Verification Token";

    try {
      if (paymentMethod === "WALLET") {
        recordWalletTransaction({
          userId: reqUser.id,
          type: "MARKETPLACE_BUY",
          walletBucket: "MAIN",
          delta: -cost,
          gateway: "INTERNAL",
          metadata: { packageId, label },
        });
      }

      if (isVip) {
        recordWalletTransaction({
          userId: reqUser.id,
          type: "BONUS_CREDIT",
          walletBucket: "BONUS",
          delta: 10000,
          gateway: "INTERNAL",
          metadata: { reason: "VIP Verified Pro Bundle Bonus" },
        });
        reqUser.vipTier = "VIP";
        reqUser.subscriptionPlan = "VIP";
        reqUser.kycTier = "VIP_VERIFIED";
      } else {
        reqUser.kycTier = "PRIORITY_TOKEN";
      }

      reqUser.kycStatus = "VERIFIED";

      const submission = {
        id: `kyc_${crypto.randomBytes(4).toString("hex")}`,
        userId: reqUser.id,
        fullName: reqUser.fullName,
        email: reqUser.email,
        idType: isVip ? "VIP_PASS" : "VERIFICATION_TOKEN",
        idNumberMasked: `${isVip ? "VIP" : "TKN"}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`,
        dob: "Verified Pass",
        country: "Global",
        documentRef: `${packageId}_RECEIPT`,
        selfieRef: "INSTANT_PASS",
        status: "VERIFIED",
        tier: reqUser.kycTier,
        adminNote: `Verified via ${label}`,
        submittedAt: new Date().toISOString(),
        reviewedAt: new Date().toISOString(),
      };
      adsgamonStore.kycSubmissions.unshift(submission);
      persistNow();

      dispatchSocialAlerts({
        eventType: "KYC_TOKEN_PURCHASED",
        category: "KYC",
        title: `KYC Verified via Token Purchase: ${reqUser.fullName}`,
        message: `${label} (₦${cost.toLocaleString()}) activated verified limits & marketplace access.`,
        metadata: { userId: reqUser.id, packageId, cost },
      }).catch(() => {});

      res.json({
        success: true,
        user: sanitizeUser(reqUser),
        wallet: getWallet(reqUser.id),
        submission,
      });
    } catch (err) {
      res.status(400).json({ error: err.message || "Purchase failed." });
    }
  });

  // 14. USER-FACING MARKETPLACE (BUYING + APPLY TO BECOME SELLER + FORUM + LEADERBOARD ONLY)
  router.get("/marketplace", (req, res) => {
    const reqUser = resolveRequestUser(req, res);
    if (!reqUser) return;
    res.json({
      deals: adsgamonStore.sealedDeals.filter((d) => d.approved && !d.sealed),
      myPublishedDeals: adsgamonStore.sealedDeals.filter((d) => d.sellerId === reqUser.id),
      myAgencies: (adsgamonStore.agencies || []).filter((a) => a.ownerUserId === reqUser.id),
      governanceConfig: adsgamonStore.governanceConfig || null,
      leaderboard: buildCreatorLeaderboard(),
      forumPosts: adsgamonStore.forumPosts.slice(0, 40),
      myOrders: adsgamonStore.dealOrders.filter((o) => o.buyerId === reqUser.id),
      myAgencyRequests: adsgamonStore.agencyRequests.filter((r) => r.userId === reqUser.id),
      user: sanitizeUser(reqUser),
      wallet: getWallet(reqUser.id),
    });
  });

  router.post("/marketplace/buy", async (req, res) => {
    const reqUser = resolveRequestUser(req, res);
    if (!reqUser) return;
    const { dealId } = req.body || {};
    const deal = adsgamonStore.sealedDeals.find((d) => d.id === dealId);
    if (!deal || !deal.approved) {
      return res.status(404).json({ error: "Deal not found or not released yet." });
    }
    if (deal.sealed) {
      return res.status(409).json({ error: "This coupon deal has been sealed by Admin." });
    }
    if (deal.soldCount >= deal.totalSlots) {
      return res.status(409).json({ error: "All slots for this deal are sold out." });
    }

    const hasVipPro = Boolean(
      reqUser.isProMode || reqUser.vipTier === "VIP" || reqUser.subscriptionPlan === "VIP"
    );
    const discountPct = hasVipPro
      ? Math.min(40, Math.max(0, Number(adsgamonStore.governanceConfig?.vipDealDiscountPct ?? 15)))
      : 0;
    const finalPriceNgn = Number((Number(deal.priceNgn || 0) * (1 - discountPct / 100)).toFixed(2));

    try {
      const { wallet } = recordWalletTransaction({
        userId: reqUser.id,
        type: "MARKETPLACE_BUY",
        walletBucket: "MAIN",
        delta: -finalPriceNgn,
        gateway: "INTERNAL",
        metadata: {
          dealId: deal.id,
          title: deal.title,
          couponCode: deal.couponCode,
          vipDiscountApplied: discountPct,
        },
      });

      deal.soldCount += 1;

      if (deal.category === "VERIFICATION_TOKEN" || deal.category === "VIP_PASS") {
        reqUser.kycStatus = "VERIFIED";
        reqUser.kycTier = deal.category === "VIP_PASS" ? "VIP_VERIFIED" : "PRIORITY_TOKEN";
        if (deal.category === "VIP_PASS") {
          reqUser.vipTier = "VIP";
          reqUser.subscriptionPlan = "VIP";
          reqUser.isProMode = true;
          reqUser.isSeller = true;
          recordWalletTransaction({
            userId: reqUser.id,
            type: "BONUS_CREDIT",
            walletBucket: "BONUS",
            delta: 10000,
            gateway: "INTERNAL",
            metadata: { dealId: deal.id },
          });
        }
      }

      if (deal.sellerId && deal.sellerId !== "PLATFORM" && adsgamonStore.users[deal.sellerId]) {
        const creatorShare = Number((finalPriceNgn * (deal.payoutRate || 0.75)).toFixed(2));
        const seller = adsgamonStore.users[deal.sellerId];
        seller.creatorEarnings = Number(((seller.creatorEarnings || 0) + creatorShare).toFixed(2));
        recordWalletTransaction({
          userId: seller.id,
          type: "CREATOR_PAYOUT",
          walletBucket: "MAIN",
          delta: creatorShare,
          gateway: "INTERNAL",
          metadata: { fromDeal: deal.title, buyer: reqUser.fullName },
        });
      }

      const order = {
        id: `ord_${crypto.randomBytes(4).toString("hex")}`,
        dealId: deal.id,
        dealTitle: deal.title,
        category: deal.category,
        couponCode: deal.couponCode,
        buyerId: reqUser.id,
        buyerName: reqUser.fullName,
        priceNgn: finalPriceNgn,
        originalPriceNgn: deal.priceNgn,
        vipDiscountApplied: discountPct,
        status: "RELEASED",
        createdAt: new Date().toISOString(),
      };
      adsgamonStore.dealOrders.unshift(order);

      pushNotification({
        category: "DEAL",
        title: `Deal Unlocked: ${deal.title}`,
        message: `${reqUser.fullName} purchased ${deal.category}${discountPct > 0 ? ` (${discountPct}% VIP Pro off)` : ""}. Voucher ${deal.couponCode} activated.`,
        severity: "success",
      });
      persistNow();

      res.json({
        success: true,
        order,
        user: sanitizeUser(reqUser),
        wallet: getWallet(reqUser.id),
      });
    } catch (err) {
      res.status(400).json({ error: err.message || "Purchase could not be completed." });
    }
  });

  router.post("/marketplace/apply-seller", async (req, res) => {
    const reqUser = resolveRequestUser(req, res);
    if (!reqUser) return;
    const {
      applicantName = reqUser.fullName,
      email = reqUser.email,
      businessName = "",
      channelType = "TIPSTER_SELLER",
      region = "Lagos, Nigeria",
      socialHandle = "",
      pitch = "",
    } = req.body || {};

    if (!businessName.trim() || !pitch.trim()) {
      return res.status(400).json({ error: "Provide your Brand/Agency name and audience pitch." });
    }

    const requestItem = {
      id: `agreq_${crypto.randomBytes(4).toString("hex")}`,
      userId: reqUser.id,
      applicantName: String(applicantName || reqUser.fullName).trim(),
      email: String(email || reqUser.email).trim(),
      businessName: businessName.trim(),
      channelType,
      region: region.trim(),
      socialHandle: socialHandle.trim(),
      pitch: pitch.trim(),
      status: "PENDING",
      commissionRate: channelType === "AGENCY" ? 0.14 : 0.75,
      createdAt: new Date().toISOString(),
      reviewedAt: null,
    };

    adsgamonStore.agencyRequests.unshift(requestItem);
    persistNow();

    dispatchSocialAlerts({
      eventType: "AGENCY_REQUEST",
      category: "AGENCY",
      title: `New ${channelType === "AGENCY" ? "Agency Partner" : "Seller"} Request: ${requestItem.businessName}`,
      message: `${requestItem.applicantName} (${requestItem.region}) applied: "${requestItem.pitch.slice(0, 110)}"`,
      metadata: { requestId: requestItem.id, channelType },
    }).catch(() => {});

    res.json({ success: true, request: requestItem });
  });

  router.post("/forum/posts", (req, res) => {
    const reqUser = resolveRequestUser(req, res);
    if (!reqUser) return;
    const { title = "", body = "", category = "MONETIZATION" } = req.body || {};
    if (!title.trim() || !body.trim()) {
      return res.status(400).json({ error: "Title and post message are required." });
    }

    const badge = reqUser.isSeller
      ? `${reqUser.sellerTier || "SELLER"} · ${reqUser.kycStatus}`
      : `${reqUser.vipTier} · ${reqUser.kycStatus === "VERIFIED" ? "VERIFIED" : "MEMBER"}`;

    const post = {
      id: `frm_${crypto.randomBytes(4).toString("hex")}`,
      authorId: reqUser.id,
      authorName: reqUser.fullName,
      authorBadge: badge,
      title: title.trim().slice(0, 140),
      body: body.trim().slice(0, 1000),
      category: String(category).toUpperCase(),
      likes: 0,
      replies: [],
      createdAt: new Date().toISOString(),
    };
    adsgamonStore.forumPosts.unshift(post);
    persistNow();
    res.json({ success: true, post, forumPosts: adsgamonStore.forumPosts.slice(0, 40) });
  });

  router.post("/forum/posts/:id/like", (req, res) => {
    const post = adsgamonStore.forumPosts.find((p) => p.id === req.params.id);
    if (!post) return res.status(404).json({ error: "Post not found." });
    post.likes = (post.likes || 0) + 1;
    persistNow();
    res.json({ success: true, post });
  });

  router.post("/forum/posts/:id/reply", (req, res) => {
    const reqUser = resolveRequestUser(req, res);
    if (!reqUser) return;
    const post = adsgamonStore.forumPosts.find((p) => p.id === req.params.id);
    if (!post) return res.status(404).json({ error: "Post not found." });
    const text = String(req.body?.text || "").trim();
    if (!text) return res.status(400).json({ error: "Reply message cannot be empty." });

    const reply = {
      id: `rep_${crypto.randomBytes(3).toString("hex")}`,
      authorName: reqUser.fullName,
      text: text.slice(0, 500),
      createdAt: new Date().toISOString(),
    };
    post.replies.push(reply);
    persistNow();
    res.json({ success: true, reply, post });
  });

  // 15. LIVE NOTIFICATIONS FEED
  router.get("/notifications", (req, res) => {
    const cat = String(req.query.category || "").toUpperCase();
    const list = cat && cat !== "ALL"
      ? adsgamonStore.notificationsFeed.filter((n) => n.category === cat)
      : adsgamonStore.notificationsFeed;
    res.json({ notifications: list.slice(0, 60) });
  });

  // 16. ADMIN CONTROL PLATFORM (ONLY FOR STANDALONE /admin DIRECTORY)
  router.get("/admin/overview", requireAdSGamOnAdmin, (_req, res) => {
    const usersWithWallets = Object.values(adsgamonStore.users).map((u) => ({
      ...sanitizeUser(u),
      wallet: getWallet(u.id),
    }));
    res.json({
      users: usersWithWallets,
      kycSubmissions: adsgamonStore.kycSubmissions,
      depositRequests: (adsgamonStore.depositRequests || []).slice(0, 100),
      withdrawalRequests: adsgamonStore.withdrawalRequests,
      agencyRequests: adsgamonStore.agencyRequests,
      sealedDeals: adsgamonStore.sealedDeals,
      dealOrders: adsgamonStore.dealOrders.slice(0, 50),
      coupons: adsgamonStore.coupons,
      riskConfig: adsgamonStore.riskConfig,
      riskAlerts: adsgamonStore.riskAlerts,
      gateways: buildMaskedGatewayState(),
      webhookLogs: adsgamonStore.webhookLogs.slice(0, 40),
      socialDispatchLogs: adsgamonStore.socialDispatchLogs.slice(0, 40),
      creatorLeaderboard: buildCreatorLeaderboard(),
      matches: adsgamonStore.matches,
    });
  });

  router.post("/admin/users/:userId/balance", requireAdSGamOnAdmin, (req, res) => {
    const targetUser = adsgamonStore.users[req.params.userId];
    if (!targetUser) return res.status(404).json({ error: "User account not found." });

    const {
      action = "ADD",
      bucket = "MAIN",
      amount = 0,
      vipTier,
      status,
      kycStatus,
      note = "Admin balance adjustment",
    } = req.body || {};

    const wallet = getWallet(targetUser.id);
    const numAmount = Number(amount || 0);

    try {
      if (Number.isFinite(numAmount) && (numAmount > 0 || action === "SET")) {
        let delta = 0;
        const currentVal =
          bucket === "MAIN"
            ? wallet.mainBalance
            : bucket === "BONUS"
              ? wallet.bonusBalance
              : wallet.adscoinPoints;

        if (action === "ADD") delta = Math.abs(numAmount);
        else if (action === "REMOVE") delta = -Math.min(currentVal, Math.abs(numAmount));
        else if (action === "SET") delta = Math.max(0, numAmount) - currentVal;

        if (delta !== 0) {
          recordWalletTransaction({
            userId: targetUser.id,
            type: "ADMIN_ADJUST",
            walletBucket: bucket,
            delta,
            gateway: "ADMIN_DESK",
            metadata: { action, note },
          });
        }
      }

      if (vipTier) {
        targetUser.vipTier = vipTier;
        targetUser.subscriptionPlan = vipTier;
      }
      if (status) targetUser.status = status;
      if (kycStatus) targetUser.kycStatus = kycStatus;

      pushNotification({
        category: "WALLET",
        title: `Admin Updated ${targetUser.fullName}`,
        message: `${action} ${bucket}: ${note}`,
        severity: "info",
      });
      persistNow();

      res.json({
        success: true,
        user: { ...sanitizeUser(targetUser), wallet: getWallet(targetUser.id) },
      });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post("/admin/kyc/:id/decision", requireAdSGamOnAdmin, async (req, res) => {
    const kyc = adsgamonStore.kycSubmissions.find((k) => k.id === req.params.id);
    if (!kyc) return res.status(404).json({ error: "KYC submission not found." });

    const decision = req.body?.decision === "REJECT" ? "REJECTED" : "VERIFIED";
    const adminNote = String(req.body?.adminNote || "").trim();

    kyc.status = decision;
    kyc.adminNote = adminNote || (decision === "VERIFIED" ? "Approved by Compliance Admin" : "Documents unreadable/mismatched");
    kyc.reviewedAt = new Date().toISOString();

    const user = adsgamonStore.users[kyc.userId];
    if (user) {
      user.kycStatus = decision;
      if (decision === "VERIFIED" && user.kycTier === "BASIC") {
        user.kycTier = "FULL_KYC";
      }
    }
    persistNow();

    dispatchSocialAlerts({
      eventType: `KYC_${decision}`,
      category: "KYC",
      title: `KYC ${decision}: ${kyc.fullName}`,
      message: `${kyc.idType} (${kyc.idNumberMasked}) marked ${decision}. Note: ${kyc.adminNote}`,
      metadata: { kycId: kyc.id, decision },
    }).catch(() => {});

    res.json({ success: true, submission: kyc, user: sanitizeUser(user) });
  });

  router.post("/admin/sellers/:id/decision", requireAdSGamOnAdmin, async (req, res) => {
    const agReq = adsgamonStore.agencyRequests.find((a) => a.id === req.params.id);
    if (!agReq) return res.status(404).json({ error: "Seller/Agency application not found." });

    const decision = req.body?.decision === "REJECT" ? "REJECTED" : "APPROVED";
    agReq.status = decision;
    agReq.reviewedAt = new Date().toISOString();

    const user = adsgamonStore.users[agReq.userId];
    if (user && decision === "APPROVED") {
      user.isSeller = true;
      user.sellerTier = agReq.channelType === "AGENCY" ? "ELITE_AGENCY" : "VERIFIED_SELLER";
    }
    persistNow();

    dispatchSocialAlerts({
      eventType: `SELLER_${decision}`,
      category: "AGENCY",
      title: `Seller/Agency ${decision}: ${agReq.businessName}`,
      message: `${agReq.applicantName} (${agReq.channelType}) application ${decision}.`,
      metadata: { requestId: agReq.id, decision },
    }).catch(() => {});

    res.json({ success: true, request: agReq, user: sanitizeUser(user) });
  });

  router.post("/admin/deals", requireAdSGamOnAdmin, (req, res) => {
    const {
      dealId,
      action = "CREATE",
      title = "",
      description = "",
      category = "SEALED_COUPON",
      priceNgn = 2500,
      discountPercent = 20,
      couponCode = "ADSGAMON100",
      totalSlots = 200,
      sellerId = "PLATFORM",
      sellerName = "AdSGamOn Official Trust",
    } = req.body || {};

    if (dealId) {
      const target = adsgamonStore.sealedDeals.find((d) => d.id === dealId);
      if (!target) return res.status(404).json({ error: "Deal not found." });
      if (action === "TOGGLE_SEAL") target.sealed = !target.sealed;
      if (action === "TOGGLE_APPROVE") target.approved = !target.approved;
      if (action === "UPDATE_COUPON" && couponCode) target.couponCode = String(couponCode).toUpperCase();
      persistNow();
      return res.json({ success: true, deal: target, sealedDeals: adsgamonStore.sealedDeals });
    }

    if (!title.trim()) {
      return res.status(400).json({ error: "Deal title is required." });
    }

    const created = {
      id: `deal_${crypto.randomBytes(4).toString("hex")}`,
      sellerId,
      sellerName,
      title: title.trim(),
      description: description.trim() || "Admin released exclusive voucher & betting deal.",
      category,
      priceNgn: Math.max(100, Number(priceNgn)),
      discountPercent: Math.max(0, Math.min(90, Number(discountPercent))),
      couponCode: String(couponCode).trim().toUpperCase(),
      totalSlots: Math.max(1, Number(totalSlots)),
      soldCount: 0,
      payoutRate: sellerId === "PLATFORM" ? 0 : 0.75,
      sealed: false,
      approved: true,
      rating: 5.0,
      createdAt: new Date().toISOString(),
    };
    adsgamonStore.sealedDeals.unshift(created);
    pushNotification({
      category: "DEAL",
      title: `New Coupon Deal Released: ${created.title}`,
      message: `Now live on Deals Marketplace for ₦${created.priceNgn.toLocaleString()}.`,
      severity: "info",
    });
    persistNow();
    res.json({ success: true, deal: created, sealedDeals: adsgamonStore.sealedDeals });
  });

  router.post("/admin/risk", requireAdSGamOnAdmin, (req, res) => {
    const { overroundPercent, maxStakePerBet, maxPayoutPerTicket, sandboxMode, autoSuspendOnGoal } = req.body || {};
    if (overroundPercent !== undefined) {
      adsgamonStore.riskConfig.overroundPercent = Math.min(15, Math.max(2, Number(overroundPercent)));
    }
    if (maxStakePerBet !== undefined) {
      adsgamonStore.riskConfig.maxStakePerBet = Math.max(1000, Number(maxStakePerBet));
    }
    if (maxPayoutPerTicket !== undefined) {
      adsgamonStore.riskConfig.maxPayoutPerTicket = Math.max(50000, Number(maxPayoutPerTicket));
    }
    if (typeof sandboxMode === "boolean") adsgamonStore.riskConfig.sandboxMode = sandboxMode;
    if (typeof autoSuspendOnGoal === "boolean") adsgamonStore.riskConfig.autoSuspendOnGoal = autoSuspendOnGoal;
    persistNow();
    res.json({ success: true, riskConfig: adsgamonStore.riskConfig });
  });

  router.post("/admin/match-control", requireAdSGamOnAdmin, (req, res) => {
    const { matchId, isSuspended, isBoosted } = req.body || {};
    const m = adsgamonStore.matches.find((item) => item.id === matchId);
    if (!m) return res.status(404).json({ error: "Match not found." });

    if (typeof isSuspended === "boolean") {
      m.isSuspended = isSuspended;
      m.markets.forEach((mk) => {
        mk.suspended = isSuspended;
      });
    }
    if (typeof isBoosted === "boolean") {
      m.isBoosted = isBoosted;
      const m1x2 = m.markets.find((mk) => mk.marketKey === "1X2");
      if (m1x2) {
        m1x2.selections.forEach((sel) => {
          sel.odds = Number((isBoosted ? sel.odds * 1.1 : sel.odds / 1.1).toFixed(2));
          sel.trend = isBoosted ? "up" : "down";
        });
      }
    }
    persistNow();
    res.json({ success: true, match: m });
  });

  router.post("/admin/settle-match", requireAdSGamOnAdmin, (req, res) => {
    const { matchId, homeScore, awayScore } = req.body || {};
    const m = adsgamonStore.matches.find((item) => item.id === matchId);
    if (!m) return res.status(404).json({ error: "Match not found." });

    m.homeScore = Number(homeScore ?? m.homeScore);
    m.awayScore = Number(awayScore ?? m.awayScore);
    m.status = "FINISHED";
    m.isSuspended = false;

    const settledCount = runAutoSettlementPass();
    pushNotification({
      category: "MATCH_END",
      title: `Settled: ${m.homeTeam} ${m.homeScore} - ${m.awayScore} ${m.awayTeam}`,
      message: `${settledCount} sportsbook ticket(s) processed automatically.`,
      matchId: m.id,
      severity: "success",
    });
    persistNow();
    res.json({ success: true, match: m, settledTickets: settledCount, bets: adsgamonStore.bets, wallet: getWallet(DEFAULT_USER_ID) });
  });

  router.post("/admin/coupons", requireAdSGamOnAdmin, (req, res) => {
    const { code, discountType = "FREE_BET", value = 2500, minDeposit = 0, rolloverMult = 3, sealToggle = false } = req.body || {};
    const cleanCode = String(code || "").trim().toUpperCase();
    if (!cleanCode || cleanCode.length < 3) {
      return res.status(400).json({ error: "Coupon code must be at least 3 characters." });
    }
    const existing = adsgamonStore.coupons.find((c) => c.code === cleanCode);
    if (existing) {
      if (sealToggle) existing.sealed = !existing.sealed;
      else existing.active = !existing.active;
      persistNow();
      return res.json({ success: true, coupon: existing, coupons: adsgamonStore.coupons });
    }
    const created = {
      id: `cp_${crypto.randomBytes(3).toString("hex")}`,
      code: cleanCode,
      discountType,
      value: Number(value),
      minDeposit: Number(minDeposit),
      rolloverMult: Number(rolloverMult),
      targetTier: "ALL",
      usageCount: 0,
      maxUsage: 2500,
      active: true,
      sealed: false,
      expiresAt: "2027-12-31T23:59:59.000Z",
    };
    adsgamonStore.coupons.unshift(created);
    persistNow();
    res.json({ success: true, coupon: created, coupons: adsgamonStore.coupons });
  });

  router.post("/admin/gateways", requireAdSGamOnAdmin, (req, res) => {
    const allowed = [
      "ODDS_API_KEY",
      "SPORTMONKS_TOKEN",
      "RAPIDAPI_KEY",
      "PAYSTACK_SECRET_KEY",
      "PAYSTACK_PUBLIC_KEY",
      "FLUTTERWAVE_SECRET_KEY",
      "FLUTTERWAVE_WEBHOOK_HASH",
      "CRYPTO_WEBHOOK_SECRET",
      "TELEGRAM_BOT_TOKEN",
      "TELEGRAM_CHAT_ID",
      "WHATSAPP_WEBHOOK_URL",
      "XSPACE_WEBHOOK_URL",
      "TIKTOK_WEBHOOK_URL",
      "FACEBOOK_WEBHOOK_URL",
      "INSTAGRAM_WEBHOOK_URL",
    ];
    for (const key of allowed) {
      const val = req.body?.[key];
      if (typeof val === "string" && val.trim().length > 0 && !val.includes("****")) {
        adsgamonStore.gatewayConfig[key] = val.trim();
      }
    }
    persistNow();
    res.json({ success: true, gateways: buildMaskedGatewayState() });
  });

  router.post("/admin/webhooks/test", requireAdSGamOnAdmin, async (_req, res) => {
    const results = await dispatchSocialAlerts({
      eventType: "ADMIN_TEST_ALERT",
      category: "INFO",
      title: "AdSGamOn Webhook Dispatch Verification",
      message: "Live test alert triggered from Admin Control Suite across Telegram & Social Webhooks.",
      metadata: { timestamp: new Date().toISOString() },
    });
    res.json({ success: true, results, socialDispatchLogs: adsgamonStore.socialDispatchLogs.slice(0, 20) });
  });

  router.post("/admin/withdrawals/:id/decision", requireAdSGamOnAdmin, async (req, res) => {
    const wd = adsgamonStore.withdrawalRequests.find((w) => w.id === req.params.id);
    if (!wd) return res.status(404).json({ error: "Withdrawal request not found." });
    const decision = req.body?.decision === "REJECT" ? "REJECTED" : "APPROVED";
    if (wd.status !== "PENDING") {
      return res.status(400).json({ error: "Withdrawal already processed." });
    }
    wd.status = decision;
    if (decision === "REJECTED") {
      recordWalletTransaction({
        userId: wd.userId || DEFAULT_USER_ID,
        type: "DEPOSIT",
        walletBucket: "MAIN",
        delta: wd.amount,
        gateway: "INTERNAL",
        metadata: { refundForWithdrawal: wd.reference },
      });
    }
    persistNow();

    dispatchSocialAlerts({
      eventType: `WITHDRAWAL_${decision}`,
      category: "WALLET",
      title: `Withdrawal ${decision}: ₦${wd.amount.toLocaleString()}`,
      message: `${wd.userName} (${wd.reference}) marked ${decision}.`,
      metadata: { withdrawalId: wd.id, status: decision },
    }).catch(() => {});

    res.json({ success: true, withdrawal: wd, wallet: getWallet(wd.userId || DEFAULT_USER_ID) });
  });

  router.post("/admin/deposits/:id/check-paystack", requireAdSGamOnAdmin, async (req, res) => {
    adsgamonStore.depositRequests = adsgamonStore.depositRequests || [];
    const dep = adsgamonStore.depositRequests.find((d) => d.id === req.params.id);
    if (!dep) return res.status(404).json({ error: "Deposit funding request not found." });

    if (dep.gateway !== "PAYSTACK") {
      return res.json({ success: true, depositRequest: dep, paystackDetails: dep.paystackDetails || null });
    }

    try {
      const json = await paystackApiRequest(`/transaction/verify/${encodeURIComponent(dep.reference)}`);
      const txData = json?.data;
      if (txData) {
        dep.paystackStatus = String(txData.status || dep.paystackStatus || "unknown");
        dep.paystackDetails = formatPaystackTxDetail(txData);
        if (txData.status === "success" && Number(txData.amount || 0) > 0 && !dep.credited) {
          dep.amount = Number((Number(txData.amount) / 100).toFixed(2));
        }
        dep.updatedAt = new Date().toISOString();
        persistNow();
      }
      return res.json({
        success: true,
        depositRequest: dep,
        paystackDetails: dep.paystackDetails || null,
      });
    } catch (err) {
      return res.status(err.statusCode || 502).json({
        error: err?.message || "Failed to query Paystack status for this reference.",
        depositRequest: dep,
      });
    }
  });

  router.post("/admin/deposits/:id/decision", requireAdSGamOnAdmin, async (req, res) => {
    adsgamonStore.depositRequests = adsgamonStore.depositRequests || [];
    const dep = adsgamonStore.depositRequests.find((d) => d.id === req.params.id);
    if (!dep) return res.status(404).json({ error: "Main wallet funding request not found." });

    const decision = req.body?.decision === "REJECT" ? "REJECTED" : "APPROVED";
    const adminNote = String(req.body?.adminNote || "").trim();
    const confirmManualOverride = Boolean(req.body?.confirmManualOverride);

    if (dep.status === "APPROVED" || dep.credited) {
      return res.status(400).json({ error: "Funding request already approved and credited." });
    }
    if (dep.status === "REJECTED") {
      return res.status(400).json({ error: "Funding request already rejected." });
    }

    const nowIso = new Date().toISOString();
    const actorLabel =
      typeof req.adminActor === "string"
        ? req.adminActor
        : req.adminActor?.actor || "ADMIN";

    if (decision === "REJECTED") {
      dep.status = "REJECTED";
      dep.adminNote = adminNote || "Rejected by Admin";
      dep.reviewedBy = actorLabel;
      dep.reviewedAt = nowIso;
      dep.updatedAt = nowIso;

      pushNotification({
        category: "WALLET",
        title: `Main Wallet Funding Rejected: ₦${dep.amount.toLocaleString()}`,
        message: `${dep.userName} (${dep.reference}) marked REJECTED.`,
        severity: "warning",
      });
      persistNow();

      return res.json({
        success: true,
        depositRequest: dep,
        wallet: getWallet(dep.userId || DEFAULT_USER_ID),
      });
    }

    // APPROVE path: verify Paystack live status when in Real-Life mode
    if (dep.gateway === "PAYSTACK" && !adsgamonStore.riskConfig.sandboxMode) {
      const { secretKey } = getPaystackCredentials();
      if (secretKey) {
        try {
          const json = await paystackApiRequest(`/transaction/verify/${encodeURIComponent(dep.reference)}`);
          const txData = json?.data;
          if (txData) {
            dep.paystackStatus = String(txData.status || dep.paystackStatus || "unknown");
            dep.paystackDetails = formatPaystackTxDetail(txData);
            if (txData.status === "success" && Number(txData.amount || 0) > 0) {
              dep.amount = Number((Number(txData.amount) / 100).toFixed(2));
            }
            dep.updatedAt = nowIso;
            persistNow();
          }
        } catch (err) {
          dep.paystackStatus = dep.paystackStatus || "unverified";
          if (!confirmManualOverride) {
            return res.status(409).json({
              error: `Paystack verification returned: ${err?.message || "not completed"}. Confirm manual approval if payment was confirmed outside Paystack.`,
              requiresManualOverride: true,
              paystackStatus: dep.paystackStatus,
              paystackDetails: dep.paystackDetails || null,
              depositRequest: dep,
            });
          }
        }

        if (dep.paystackStatus !== "success" && !confirmManualOverride) {
          return res.status(409).json({
            error: `Paystack status is "${dep.paystackStatus}" (not yet "success"). Confirm manual approval only if payment was received.`,
            requiresManualOverride: true,
            paystackStatus: dep.paystackStatus,
            paystackDetails: dep.paystackDetails || null,
            depositRequest: dep,
          });
        }
      }
    }

    const { wallet, tx, bonusGranted } = applyDepositAndBonus({
      userId: dep.userId || DEFAULT_USER_ID,
      amount: dep.amount,
      gateway: dep.gateway,
      couponCode: dep.couponCode,
      metadata: {
        gatewayRef: dep.reference,
        depositRequestId: dep.id,
        approvedBy: actorLabel,
        paystackStatus: dep.paystackStatus,
        ...(dep.paystackDetails ? { paystackDetails: dep.paystackDetails } : {}),
      },
    });

    dep.status = "APPROVED";
    dep.credited = true;
    dep.adminNote = adminNote || "Accepted & credited by Admin";
    dep.reviewedBy = actorLabel;
    dep.reviewedAt = nowIso;
    dep.updatedAt = nowIso;

    adsgamonStore.webhookLogs.unshift({
      id: `whk_${crypto.randomBytes(4).toString("hex")}`,
      provider: dep.gateway,
      event: "admin.deposit.approve",
      reference: dep.reference,
      amount: dep.amount,
      status: "APPROVED_CREDITED",
      createdAt: nowIso,
    });

    pushNotification({
      category: "WALLET",
      title: `Main Wallet Credited: ₦${dep.amount.toLocaleString()}`,
      message: `Admin approved ${dep.gateway} ref ${dep.reference}${bonusGranted > 0 ? ` + ₦${bonusGranted.toLocaleString()} bonus` : ""}.`,
      severity: "success",
    });
    persistNow();

    dispatchSocialAlerts({
      eventType: "DEPOSIT_APPROVED",
      category: "WALLET",
      title: `Deposit Approved: ₦${dep.amount.toLocaleString()}`,
      message: `${dep.userName} (${dep.reference}) accepted by Admin.`,
      metadata: { depositId: dep.id, reference: dep.reference, status: "APPROVED", amount: dep.amount },
    }).catch(() => {});

    return res.json({
      success: true,
      depositRequest: dep,
      bonusGranted,
      wallet,
      tx,
    });
  });

  router.get("/admin/paystack/info", requireAdSGamOnAdmin, async (_req, res) => {
    const { secretKey, publicKey, mode } = getPaystackCredentials();
    if (!secretKey) {
      return res.json({
        configured: false,
        mode,
        publicKey,
        maskedSecret: "",
        balances: [],
        totals: null,
        transactions: [],
        settlements: [],
        banksCount: 0,
        fetchedAt: new Date().toISOString(),
        error: "PAYSTACK_SECRET_KEY is not configured.",
      });
    }

    const [balRes, txRes, totRes, setRes, bankRes] = await Promise.allSettled([
      paystackApiRequest("/balance"),
      paystackApiRequest("/transaction?perPage=15"),
      paystackApiRequest("/transaction/totals"),
      paystackApiRequest("/settlement?perPage=5"),
      fetchAllPaystackNigerianBanks(),
    ]);

    const balances =
      balRes.status === "fulfilled" && Array.isArray(balRes.value.data)
        ? balRes.value.data.map((b) => ({
            currency: String(b.currency || "NGN"),
            balanceNgn: Number(((b.balance || 0) / 100).toFixed(2)),
          }))
        : [];

    const totData = totRes.status === "fulfilled" ? totRes.value.data || {} : null;
    const totals = totData
      ? {
          totalTransactions: Number(totData.total_transactions || 0),
          totalVolumeNgn: Number(((totData.total_volume || 0) / 100).toFixed(2)),
          pendingTransfersNgn: Number(((totData.pending_transfers || 0) / 100).toFixed(2)),
        }
      : null;

    const transactions =
      txRes.status === "fulfilled" && Array.isArray(txRes.value.data)
        ? txRes.value.data.map(formatPaystackTxDetail).filter(Boolean)
        : [];

    const settlements =
      setRes.status === "fulfilled" && Array.isArray(setRes.value.data)
        ? setRes.value.data.map((s) => ({
            id: s.id ?? null,
            status: String(s.status || "pending"),
            currency: String(s.currency || "NGN"),
            totalAmountNgn: Number(((s.total_amount || 0) / 100).toFixed(2)),
            settledBy: s.settled_by || "",
            settlementDate: s.settlement_date || s.createdAt || null,
          }))
        : [];

    if (bankRes.status === "fulfilled" && Array.isArray(bankRes.value) && bankRes.value.length > 0) {
      paystackBanksCache = { banks: bankRes.value, fetchedAt: Date.now() };
    }
    const banksCount =
      bankRes.status === "fulfilled" && Array.isArray(bankRes.value)
        ? bankRes.value.length
        : paystackBanksCache.banks.length;

    const firstRejected = [balRes, txRes, totRes, setRes, bankRes].find((r) => r.status === "rejected");

    res.json({
      configured: true,
      mode,
      publicKey,
      maskedSecret: maskSecret(secretKey),
      balances,
      totals,
      transactions,
      settlements,
      banksCount,
      fetchedAt: new Date().toISOString(),
      error: firstRejected ? firstRejected.reason?.message || "Partial Paystack fetch issue" : null,
    });
  });

  router.post("/admin/paystack/verify", requireAdSGamOnAdmin, async (req, res) => {
    const cleanRef = String(req.body?.reference || "").trim();
    if (!/^[A-Za-z0-9._-]{3,120}$/.test(cleanRef)) {
      return res.status(400).json({ error: "Provide a valid Paystack reference." });
    }
    try {
      const json = await paystackApiRequest(`/transaction/verify/${encodeURIComponent(cleanRef)}`);
      return res.json({
        success: true,
        details: formatPaystackTxDetail(json.data),
        rawStatus: json.data?.status || "",
      });
    } catch (err) {
      return res.status(err.statusCode || 400).json({
        error: err?.message || "Failed to fetch Paystack transaction details.",
      });
    }
  });

  return router;
}
