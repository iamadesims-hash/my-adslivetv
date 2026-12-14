import express from "express";
import crypto from "crypto";
import {
  adsgamonStore,
  DEFAULT_USER_ID,
  getWallet,
  recordWalletTransaction,
} from "../adsgamon/store.js";
import { CASINO_CATEGORIES, CASINO_GAMES, CASINO_GAMES_MAP } from "./catalog.js";
import {
  appendCasinoAdminLog,
  buildDefaultCasinoConfigs,
  casinoStore,
  createLiveTableRecord,
  ensureAll36CasinoTablesSeeded,
  getCasinoPlayerControl,
  persistCasinoNow,
} from "./store.js";
import {
  broadcastCasinoLobbyAndRoom,
  handleCasinoInteractiveAction,
  placeCasinoBetOnTable,
  sanitizeCasinoTableForViewer,
  sanitizeCasinoTableSummary,
  settleCasinoTable,
  startNextCasinoRound,
  voidAndRefundCasinoTable,
} from "./wsHub.js";

function resolveUserFromReq(req) {
  const authHeader = req.headers.authorization || "";
  const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (bearer && adsgamonStore.authSessions?.[bearer]) {
    const uid = adsgamonStore.authSessions[bearer];
    if (adsgamonStore.users[uid]) return adsgamonStore.users[uid];
  }
  const candidateId = String(req.query.userId || req.body?.userId || DEFAULT_USER_ID);
  return adsgamonStore.users[candidateId] || adsgamonStore.users[DEFAULT_USER_ID];
}

export function createAdSGamOnCasinoRouter({ adminSessionToken }) {
  const router = express.Router();
  ensureAll36CasinoTablesSeeded();

  function requireAdmin(req, res, next) {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : String(req.headers["x-admin-token"] || "").trim();

    if (token && token === adminSessionToken) {
      req.adminActor = "MASTER_ADMIN";
      return next();
    }

    // Also allow authenticated Executive Administrator / Admin governance holders
    if (token && adsgamonStore.authSessions?.[token]) {
      const uid = adsgamonStore.authSessions[token];
      const usr = adsgamonStore.users[uid];
      if (usr && ["ADMINISTRATOR", "ADMIN"].includes(usr.governanceRole || usr.role)) {
        req.adminActor = `${usr.fullName} (${usr.governanceRole || usr.role})`;
        return next();
      }
    }

    return res.status(401).json({ error: "Multiplayer Casino Admin authorization required." });
  }

  // ------------------------------------------------------------------
  // 1. PLAYER LOBBY & 36-GAME CATALOG BOOTSTRAP
  // ------------------------------------------------------------------
  router.get("/bootstrap", (req, res) => {
    ensureAll36CasinoTablesSeeded();
    const user = resolveUserFromReq(req);
    const wallet = getWallet(user.id);
    const ctrl = getCasinoPlayerControl(user.id);

    const games = CASINO_GAMES.map((g) => {
      const cfg = casinoStore.configs[g.key] || g;
      const dec = casinoStore.decisions[g.key] || { mode: "FAIR_RNG", marketOddsOverrides: {} };
      const overrides = dec.marketOddsOverrides || {};
      const liveTable = casinoStore.tables.find((t) => t.gameKey === g.key && !t.isPrivate) ||
        casinoStore.tables.find((t) => t.gameKey === g.key);
      return {
        ...g,
        markets: (g.markets || []).map((m) =>
          overrides[m.key] && Number(overrides[m.key]) >= 1.01
            ? { ...m, oddsHint: `${Number(overrides[m.key]).toFixed(2)}x` }
            : m
        ),
        enabled: cfg.enabled !== false,
        rtpPct: Number(cfg.rtpPct),
        houseEdgePct: Number(cfg.houseEdgePct),
        minStake: Number(cfg.minStake),
        maxStake: Number(cfg.maxStake),
        roundDurationSec: Number(cfg.playDurationSec ?? cfg.roundDurationSec ?? 240),
        playDurationSec: Number(cfg.playDurationSec ?? 240),
        waitDurationSec: Number(cfg.waitDurationSec ?? 300),
        roomMode: cfg.roomMode || "TIMED_3_5M",
        decisionMode: dec.mode || "FAIR_RNG",
        maxSeats: Number(cfg.maxSeats),
        primaryTableId: liveTable?.id || null,
      };
    });

    const tables = casinoStore.tables.map(sanitizeCasinoTableSummary);

    res.json({
      categories: CASINO_CATEGORIES,
      games,
      decisions: casinoStore.decisions,
      tables,
      recentLedger: casinoStore.roundLedger.slice(0, 25),
      playerControl: ctrl,
      wallet,
      user: {
        id: user.id,
        fullName: user.fullName,
        vipTier: user.vipTier,
      },
    });
  });

  // ------------------------------------------------------------------
  // 2. LIVE TABLE ROOM STATE & ACTIONS
  // ------------------------------------------------------------------
  router.get("/tables/:tableId", (req, res) => {
    const user = resolveUserFromReq(req);
    const table = casinoStore.tables.find((t) => t.id === req.params.tableId);
    if (!table) return res.status(404).json({ error: "Live casino table not found." });
    res.json({
      table: sanitizeCasinoTableForViewer(table, user.id),
      wallet: getWallet(user.id),
    });
  });

  router.post("/tables/create", (req, res) => {
    try {
      const user = resolveUserFromReq(req);
      const { gameKey, tableLabel, minStake, isPrivate = false } = req.body || {};
      const game = CASINO_GAMES_MAP[gameKey];
      if (!game) return res.status(400).json({ error: "Select a valid Casino game." });
      const cfg = casinoStore.configs[gameKey] || game;
      if (!cfg.enabled) {
        return res.status(403).json({ error: `${game.name} is temporarily paused by Admin.` });
      }
      const ctrl = getCasinoPlayerControl(user.id);
      if (ctrl.isBannedFromCasino) {
        return res.status(403).json({ error: "Your account casino privileges are restricted." });
      }
      const tbl = createLiveTableRecord({
        gameKey,
        hostName: user.fullName || "VIP Host",
        tableLabel: tableLabel ? String(tableLabel).trim().slice(0, 48) : `${user.fullName?.split(" ")[0] || "VIP"}'s ${game.name}`,
        isPrivate: Boolean(isPrivate),
        minBuyInOverride: minStake ? Math.max(cfg.minStake, Number(minStake)) : cfg.minStake,
      });
      casinoStore.tables.unshift(tbl);
      if (casinoStore.tables.length > 72) {
        // Keep all 36 core tables intact and trim oldest custom tables
        const idx = casinoStore.tables.findLastIndex((t) => t.hostName !== "AdSGamOn Live Dealer");
        if (idx >= 0) casinoStore.tables.splice(idx, 1);
      }
      broadcastCasinoLobbyAndRoom(tbl, "ROOM_STATE");
      res.json({
        table: sanitizeCasinoTableForViewer(tbl, user.id),
        wallet: getWallet(user.id),
      });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post("/tables/:tableId/bet", (req, res) => {
    try {
      const user = resolveUserFromReq(req);
      const table = casinoStore.tables.find((t) => t.id === req.params.tableId);
      if (!table) return res.status(404).json({ error: "Casino table not found." });
      const { marketKey, stake } = req.body || {};
      const result = placeCasinoBetOnTable({
        table,
        user,
        marketKey,
        stake,
        isAi: false,
      });
      res.json({
        bet: result.bet,
        table: sanitizeCasinoTableForViewer(table, user.id),
        wallet: result.wallet || getWallet(user.id),
      });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post("/tables/:tableId/action", (req, res) => {
    try {
      const user = resolveUserFromReq(req);
      const table = casinoStore.tables.find((t) => t.id === req.params.tableId);
      if (!table) return res.status(404).json({ error: "Casino table not found." });
      const { action, payload } = req.body || {};
      const result = handleCasinoInteractiveAction({ table, user, action, payload });
      res.json({
        ...result,
        table: sanitizeCasinoTableForViewer(table, user.id),
      });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post("/tables/:tableId/chat", (req, res) => {
    const user = resolveUserFromReq(req);
    const table = casinoStore.tables.find((t) => t.id === req.params.tableId);
    if (!table) return res.status(404).json({ error: "Casino table not found." });
    const text = String(req.body?.text || "").trim().slice(0, 180);
    if (!text) return res.status(400).json({ error: "Message cannot be empty." });
    const msg = {
      id: `cmsg_${crypto.randomBytes(3).toString("hex")}`,
      userId: user.id,
      name: user.fullName || "VIP Player",
      isAi: false,
      text,
      createdAt: new Date().toISOString(),
    };
    table.chat.push(msg);
    if (table.chat.length > 40) table.chat = table.chat.slice(-40);
    broadcastCasinoLobbyAndRoom(table, "CHAT_MESSAGE");
    res.json({ message: msg });
  });

  router.post("/tables/:tableId/spectate-bet", (req, res) => {
    try {
      const user = resolveUserFromReq(req);
      const table = casinoStore.tables.find((t) => t.id === req.params.tableId);
      if (!table) return res.status(404).json({ error: "Casino table not found." });
      if (table.phase !== "BETTING") {
        return res.status(400).json({ error: "Spectator seat backing is only open during betting." });
      }
      const { backedUserId, stake } = req.body || {};
      const seat = table.seats.find((s) => s.userId === backedUserId);
      if (!seat) return res.status(404).json({ error: "Selected player seat not found." });
      const numStake = Number(stake);
      if (!Number.isFinite(numStake) || numStake < 100 || numStake > 100000) {
        return res.status(400).json({ error: "Spectator stake must be between ₦100 and ₦100,000." });
      }
      const odds = Number(Math.max(1.5, Math.min(6.0, table.seats.length * 0.78)).toFixed(2));
      const debit = recordWalletTransaction({
        userId: user.id,
        type: "CASINO_SPECTATOR_STAKE",
        walletBucket: "MAIN",
        delta: -numStake,
        gateway: "INTERNAL",
        metadata: { tableId: table.id, backedUserId, roundNumber: table.roundNumber },
      });
      const sb = {
        id: `cspec_${crypto.randomBytes(4).toString("hex")}`,
        tableId: table.id,
        roundNumber: table.roundNumber,
        bettorUserId: user.id,
        backedUserId,
        backedName: seat.name,
        stake: numStake,
        odds,
        status: "OPEN",
        settledPayout: 0,
        createdAt: new Date().toISOString(),
      };
      casinoStore.spectatorBets.unshift(sb);
      persistCasinoNow();
      res.json({ spectatorBet: sb, wallet: debit.wallet });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // ------------------------------------------------------------------
  // 3. DEDICATED MULTIPLAYER CASINO ADMIN CONTROLLER
  // ------------------------------------------------------------------
  router.get("/admin/overview", requireAdmin, (_req, res) => {
    ensureAll36CasinoTablesSeeded();

    const configs = CASINO_GAMES.map((g) => ({
      ...g,
      ...(casinoStore.configs[g.key] || {}),
      decision: casinoStore.decisions[g.key] || { mode: "FAIR_RNG", marketOddsOverrides: {} },
    }));

    const players = Object.values(adsgamonStore.users).map((u) => {
      const wallet = getWallet(u.id);
      const ctrl = getCasinoPlayerControl(u.id);
      const userBetsCount = adsgamonStore.instantGamesHistory.filter(
        (h) => h.userId === u.id && CASINO_GAMES_MAP[h.gameKey]
      ).length;
      const totalWon = adsgamonStore.instantGamesHistory
        .filter((h) => h.userId === u.id && CASINO_GAMES_MAP[h.gameKey])
        .reduce((s, h) => s + Number(h.payout || 0), 0);
      const totalStaked = adsgamonStore.instantGamesHistory
        .filter((h) => h.userId === u.id && CASINO_GAMES_MAP[h.gameKey])
        .reduce((s, h) => s + Number(h.stake || 0), 0);

      return {
        userId: u.id,
        fullName: u.fullName,
        email: u.email,
        vipTier: u.vipTier,
        mainBalance: wallet.mainBalance,
        adscoinPoints: wallet.adscoinPoints,
        betsCount: userBetsCount,
        totalStaked: Number(totalStaked.toFixed(2)),
        totalWon: Number(totalWon.toFixed(2)),
        netGgrContribution: Number((totalStaked - totalWon).toFixed(2)),
        ...ctrl,
      };
    });

    const totalVolume = casinoStore.roundLedger.reduce((s, r) => s + Number(r.totalStaked || 0), 0);
    const totalPaid = casinoStore.roundLedger.reduce((s, r) => s + Number(r.totalPaid || 0), 0);

    res.json({
      categories: CASINO_CATEGORIES,
      configs,
      decisions: casinoStore.decisions,
      liveTables: casinoStore.tables.map(sanitizeCasinoTableSummary),
      players,
      roundLedger: casinoStore.roundLedger.slice(0, 80),
      adminLogs: casinoStore.adminLogs.slice(0, 60),
      metrics: {
        totalGames: configs.length,
        enabledGames: configs.filter((c) => c.enabled !== false).length,
        activeTables: casinoStore.tables.filter((t) => t.phase !== "PAUSED").length,
        totalRoundsSettled: casinoStore.roundLedger.length,
        totalVolume: Number(totalVolume.toFixed(2)),
        totalPaid: Number(totalPaid.toFixed(2)),
        houseNetProfit: Number((totalVolume - totalPaid).toFixed(2)),
      },
    });
  });

  router.post("/admin/games/:gameKey/config", requireAdmin, (req, res) => {
    const { gameKey } = req.params;
    const cfg = casinoStore.configs[gameKey];
    if (!cfg) return res.status(404).json({ error: "Casino game configuration not found." });

    const {
      enabled,
      rtpPct,
      houseEdgePct,
      minStake,
      maxStake,
      roundDurationSec,
      playDurationSec,
      waitDurationSec,
      roomMode,
      aiBotsCount,
    } = req.body || {};

    if (typeof enabled === "boolean") cfg.enabled = enabled;
    if (rtpPct !== undefined) {
      const r = Number(rtpPct);
      if (Number.isFinite(r) && r >= 80 && r <= 99.5) {
        cfg.rtpPct = Number(r.toFixed(2));
        cfg.houseEdgePct = Number((100 - cfg.rtpPct).toFixed(2));
      }
    } else if (houseEdgePct !== undefined) {
      const he = Number(houseEdgePct);
      if (Number.isFinite(he) && he >= 0.5 && he <= 20) {
        cfg.houseEdgePct = Number(he.toFixed(2));
        cfg.rtpPct = Number((100 - cfg.houseEdgePct).toFixed(2));
      }
    }
    if (minStake !== undefined && Number(minStake) >= 50) cfg.minStake = Math.round(Number(minStake));
    if (maxStake !== undefined && Number(maxStake) >= cfg.minStake) cfg.maxStake = Math.round(Number(maxStake));
    if (playDurationSec !== undefined) {
      const pd = Number(playDurationSec);
      if (Number.isFinite(pd) && pd >= 30 && pd <= 900) {
        cfg.playDurationSec = Math.round(pd);
        cfg.roundDurationSec = Math.round(pd);
      }
    } else if (roundDurationSec !== undefined) {
      const rd = Number(roundDurationSec);
      if (Number.isFinite(rd) && rd >= 10 && rd <= 900) {
        cfg.roundDurationSec = Math.round(rd);
        cfg.playDurationSec = Math.round(rd);
      }
    }
    if (waitDurationSec !== undefined) {
      const wd = Number(waitDurationSec);
      if (Number.isFinite(wd) && wd >= 15 && wd <= 900) cfg.waitDurationSec = Math.round(wd);
    }
    const allowedRoomModes = ["TIMED_3_5M", "ADMIN_DECISION_ROOM", "OPEN_FREE_PLAY", "PAUSED_MAINTENANCE"];
    if (roomMode && allowedRoomModes.includes(String(roomMode).toUpperCase())) {
      cfg.roomMode = String(roomMode).toUpperCase();
    }
    cfg.timingSchemaV2 = true;
    if (aiBotsCount !== undefined) {
      const bots = Number(aiBotsCount);
      if (bots >= 0 && bots <= 6) cfg.aiBotsCount = Math.round(bots);
    }

    appendCasinoAdminLog(
      `Updated ${cfg.name}: ${cfg.enabled ? "LIVE" : "PAUSED"} · RTP ${cfg.rtpPct}% · Play ${cfg.playDurationSec}s / Wait ${cfg.waitDurationSec}s · ${cfg.roomMode}`,
      req.adminActor
    );
    persistCasinoNow();

    const tbl = casinoStore.tables.find((t) => t.gameKey === gameKey);
    if (tbl) broadcastCasinoLobbyAndRoom(tbl, "ROOM_STATE");
    res.json({ config: cfg });
  });

  router.post("/admin/games/:gameKey/decision", requireAdmin, (req, res) => {
    const { gameKey } = req.params;
    const game = CASINO_GAMES_MAP[gameKey];
    const cfg = casinoStore.configs[gameKey];
    const dec = casinoStore.decisions[gameKey];
    if (!game || !cfg || !dec) {
      return res.status(404).json({ error: "Casino game decision model not found." });
    }

    const {
      mode,
      forcedMarketWin,
      forcedExactValue,
      marketOddsOverrides,
      oneShotOnly,
      playDurationSec,
      waitDurationSec,
      roomMode,
      phaseAction,
    } = req.body || {};

    const allowedModes = ["FAIR_RNG", "ADMIN_EXACT", "FAVOR_PLAYER", "FAVOR_HOUSE"];
    if (mode && allowedModes.includes(String(mode).toUpperCase())) {
      dec.mode = String(mode).toUpperCase();
    }
    if (forcedMarketWin !== undefined) {
      dec.forcedMarketWin = forcedMarketWin ? String(forcedMarketWin) : null;
    }
    if (forcedExactValue !== undefined) {
      dec.forcedExactValue = forcedExactValue === null || forcedExactValue === "" ? null : String(forcedExactValue).slice(0, 32);
    }
    if (marketOddsOverrides && typeof marketOddsOverrides === "object") {
      const nextOverrides = {};
      for (const [mktKey, val] of Object.entries(marketOddsOverrides)) {
        const num = Number(val);
        if (Number.isFinite(num) && num >= 1.01 && num <= 500) {
          nextOverrides[mktKey] = Number(num.toFixed(2));
        }
      }
      dec.marketOddsOverrides = nextOverrides;
    }
    if (oneShotOnly !== undefined) dec.oneShotOnly = Boolean(oneShotOnly);

    if (playDurationSec !== undefined) {
      const pd = Number(playDurationSec);
      if (Number.isFinite(pd) && pd >= 30 && pd <= 900) {
        cfg.playDurationSec = Math.round(pd);
        cfg.roundDurationSec = Math.round(pd);
      }
    }
    if (waitDurationSec !== undefined) {
      const wd = Number(waitDurationSec);
      if (Number.isFinite(wd) && wd >= 15 && wd <= 900) cfg.waitDurationSec = Math.round(wd);
    }
    if (roomMode && ["TIMED_3_5M", "ADMIN_DECISION_ROOM", "OPEN_FREE_PLAY", "PAUSED_MAINTENANCE"].includes(String(roomMode).toUpperCase())) {
      cfg.roomMode = String(roomMode).toUpperCase();
    }
    dec.updatedAt = new Date().toISOString();

    const tablesForGame = casinoStore.tables.filter((t) => t.gameKey === gameKey);
    if (phaseAction) {
      const act = String(phaseAction).toUpperCase();
      for (const tbl of tablesForGame) {
        if (act === "START_PLAY_NOW" || act === "START_NEXT_NOW") {
          startNextCasinoRound(tbl);
        } else if (act === "FORCE_SETTLE") {
          settleCasinoTable(tbl, true);
        } else if (act === "ENTER_WAIT_NOW") {
          tbl.phase = "SETTLED";
          tbl.phaseStartedAt = Date.now();
          tbl.phaseEndsAt = Date.now() + Number(cfg.waitDurationSec || 300) * 1000;
          broadcastCasinoLobbyAndRoom(tbl, "ROOM_STATE");
        }
      }
    } else {
      for (const tbl of tablesForGame) {
        broadcastCasinoLobbyAndRoom(tbl, "ROOM_STATE");
      }
    }

    appendCasinoAdminLog(
      `Decision Control ${game.name}: Mode=${dec.mode}, Target=${dec.forcedMarketWin || dec.forcedExactValue || "Auto"}, Play=${cfg.playDurationSec}s, Wait=${cfg.waitDurationSec}s`,
      req.adminActor
    );
    persistCasinoNow();
    res.json({ ok: true, config: cfg, decision: dec });
  });

  router.post("/admin/games/bulk-control", requireAdmin, (req, res) => {
    const { action, category = "ALL", playDurationSec, waitDurationSec, roomMode } = req.body || {};
    if (action === "RESET_DEFAULTS") {
      casinoStore.configs = buildDefaultCasinoConfigs();
      appendCasinoAdminLog("Reset all 36 Casino games to 3-5m Play / 4-6m Wait defaults", req.adminActor);
      persistCasinoNow();
      return res.json({ ok: true });
    }
    if (action === "SET_TIMERS_3_5M") {
      const pSec = Math.min(900, Math.max(30, Math.round(Number(playDurationSec || 240))));
      const wSec = Math.min(900, Math.max(15, Math.round(Number(waitDurationSec || 300))));
      let count = 0;
      for (const cfg of Object.values(casinoStore.configs)) {
        if (category === "ALL" || cfg.category === category) {
          cfg.playDurationSec = pSec;
          cfg.roundDurationSec = pSec;
          cfg.waitDurationSec = wSec;
          if (roomMode) cfg.roomMode = String(roomMode).toUpperCase();
          cfg.timingSchemaV2 = true;
          count += 1;
        }
      }
      appendCasinoAdminLog(`Updated ${count} casino games timers to Play ${pSec}s / Wait ${wSec}s (${category})`, req.adminActor);
      persistCasinoNow();
      return res.json({ ok: true, updatedCount: count });
    }
    const enableFlag = action === "ENABLE_ALL";
    let count = 0;
    for (const cfg of Object.values(casinoStore.configs)) {
      if (category === "ALL" || cfg.category === category) {
        cfg.enabled = enableFlag;
        count += 1;
      }
    }
    appendCasinoAdminLog(
      `${enableFlag ? "Enabled" : "Paused"} ${count} casino games (${category})`,
      req.adminActor
    );
    persistCasinoNow();
    res.json({ ok: true, updatedCount: count });
  });

  router.post("/admin/tables/:tableId/control", requireAdmin, (req, res) => {
    const table = casinoStore.tables.find((t) => t.id === req.params.tableId);
    if (!table) return res.status(404).json({ error: "Live table not found." });
    const { action } = req.body || {};
    const cfg = casinoStore.configs[table.gameKey];
    const playSec = Math.max(30, Number(cfg?.playDurationSec || 240));

    if (action === "PAUSE") {
      table.phase = "PAUSED";
      appendCasinoAdminLog(`Paused live table ${table.tableLabel}`, req.adminActor);
      broadcastCasinoLobbyAndRoom(table, "ROOM_STATE");
    } else if (action === "RESUME") {
      table.phase = "BETTING";
      table.phaseEndsAt = Date.now() + playSec * 1000;
      appendCasinoAdminLog(`Resumed live table ${table.tableLabel}`, req.adminActor);
      broadcastCasinoLobbyAndRoom(table, "ROOM_STATE");
    } else if (action === "START_NEXT_NOW" || action === "SKIP_WAIT") {
      startNextCasinoRound(table);
      appendCasinoAdminLog(`Skipped wait & opened next round on ${table.tableLabel}`, req.adminActor);
    } else if (action === "FORCE_SETTLE") {
      const entry = settleCasinoTable(table, true);
      appendCasinoAdminLog(`Force settled ${table.tableLabel} round #${table.roundNumber}`, req.adminActor);
      return res.json({ ok: true, entry });
    } else if (action === "VOID_REFUND") {
      const result = voidAndRefundCasinoTable(table, req.adminActor);
      return res.json({ ok: true, ...result });
    } else {
      return res.status(400).json({ error: "Invalid table control action." });
    }

    persistCasinoNow();
    res.json({ ok: true, table: sanitizeCasinoTableSummary(table) });
  });

  router.post("/admin/players/:userId/control", requireAdmin, (req, res) => {
    const { userId } = req.params;
    const ctrl = getCasinoPlayerControl(userId);
    const { isBannedFromCasino, customMaxStake, vipCashbackPct, notes } = req.body || {};
    if (typeof isBannedFromCasino === "boolean") ctrl.isBannedFromCasino = isBannedFromCasino;
    if (customMaxStake !== undefined) {
      ctrl.customMaxStake = customMaxStake ? Number(customMaxStake) : null;
    }
    if (vipCashbackPct !== undefined) {
      ctrl.vipCashbackPct = Math.max(0, Math.min(25, Number(vipCashbackPct) || 0));
    }
    if (notes !== undefined) ctrl.notes = String(notes).slice(0, 180);
    ctrl.updatedAt = new Date().toISOString();

    appendCasinoAdminLog(
      `Updated player ${userId}: ban=${ctrl.isBannedFromCasino}, cashback=${ctrl.vipCashbackPct}%, maxStake=${ctrl.customMaxStake || "Default"}`,
      req.adminActor
    );
    persistCasinoNow();
    res.json({ control: ctrl });
  });

  router.post("/admin/players/:userId/bonus", requireAdmin, (req, res) => {
    try {
      const { userId } = req.params;
      const amount = Number(req.body?.amount);
      if (!Number.isFinite(amount) || amount <= 0 || amount > 500000) {
        return res.status(400).json({ error: "Bonus credit must be between ₦1 and ₦500,000." });
      }
      const { wallet } = recordWalletTransaction({
        userId,
        type: "CASINO_ADMIN_VIP_DROP",
        walletBucket: "MAIN",
        delta: amount,
        gateway: "ADMIN",
        metadata: { actor: req.adminActor },
      });
      appendCasinoAdminLog(`Credited ₦${amount.toLocaleString()} VIP Casino drop to ${userId}`, req.adminActor);
      persistCasinoNow();
      res.json({ wallet });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  return router;
}
