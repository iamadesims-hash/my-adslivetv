import express from "express";
import crypto from "crypto";
import {
  adsgamonStore,
  DEFAULT_USER_ID,
  getWallet,
  persistNow,
  pushNotification,
  recordWalletTransaction,
} from "../adsgamon/store.js";
import {
  appendMpAdminLog,
  buildMpPlayerStatsTable,
  getMpPlayerControl,
  multiplayerStore,
  persistMultiplayerNow,
  schedulePersistMultiplayer,
} from "./store.js";
import {
  LUDO_COLORS,
  initLudoState,
  moveLudoTokenServer,
  pickNextAvailableColorIndex,
  resolveColorIndex,
  rollLudoDiceServer,
} from "./ludoEngine.js";
import { drawWhotMarketServer, initWhotState, playWhotCardServer } from "./whotEngine.js";
import {
  broadcastLobbyAndRoom,
  computeSpectatorOddsForTable,
  sanitizeTableForViewer,
  seedInitialMultiplayerTables,
  settleMultiplayerTable,
  startTableWithAiFill,
  stepAiOrTimeoutTable,
  voidAndRefundMultiplayerTable,
} from "./wsHub.js";

function sha256(val) {
  return crypto.createHash("sha256").update(String(val)).digest("hex");
}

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

export function createAdSGamOnMultiplayerRouter({ adminSessionToken }) {
  const router = express.Router();

  seedInitialMultiplayerTables();

  function requireAdmin(req, res, next) {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : String(req.headers["x-admin-token"] || "").trim();
    if (!token || token !== adminSessionToken) {
      return res.status(401).json({ error: "Multiplayer Administrator authorization required." });
    }
    next();
  }

  function validateMpBuyIn(user, gameType, rawBuyIn) {
    const cfg = multiplayerStore.configs[gameType];
    if (!cfg) throw new Error(`Unknown multiplayer game '${gameType}'.`);
    if (!cfg.enabled) throw new Error(`${cfg.name} is temporarily paused by Administrator.`);
    const ctrl = getMpPlayerControl(user.id);
    if (ctrl.isBannedFromMultiplayer) {
      throw new Error("Your account multiplayer privileges are restricted by Admin.");
    }
    const buyIn = Number(rawBuyIn);
    if (!Number.isFinite(buyIn) || buyIn < cfg.minBuyIn) {
      throw new Error(`Minimum buy-in for ${cfg.name} is ₦${cfg.minBuyIn.toLocaleString()}.`);
    }
    const maxCap = ctrl.customMaxStake ? Math.min(cfg.maxBuyIn, Number(ctrl.customMaxStake)) : cfg.maxBuyIn;
    if (buyIn > maxCap) {
      throw new Error(`Maximum allowed buy-in is ₦${maxCap.toLocaleString()}.`);
    }
    return { cfg, ctrl, buyIn: Number(buyIn.toFixed(2)) };
  }

  // ------------------------------------------------------------------
  // 1. PLAYER LOBBY & BOOTSTRAP
  // ------------------------------------------------------------------
  router.get("/bootstrap", (req, res) => {
    const user = resolveUserFromReq(req);
    const wallet = getWallet(user.id);
    const ctrl = getMpPlayerControl(user.id);

    const tables = multiplayerStore.tables
      .slice(0, 24)
      .map((t) => sanitizeTableForViewer(t, user.id));

    const mySpectatorBets = multiplayerStore.spectatorBets
      .filter((b) => b.userId === user.id)
      .slice(0, 30);

    res.json({
      user: {
        id: user.id,
        fullName: user.fullName,
        vipTier: user.vipTier || "Bronze",
        isBannedFromMultiplayer: Boolean(ctrl.isBannedFromMultiplayer),
        customMaxStake: ctrl.customMaxStake,
      },
      wallet,
      configs: multiplayerStore.configs,
      tables,
      mySpectatorBets,
      recentMatches: multiplayerStore.matchLedger.slice(0, 25),
    });
  });

  // ------------------------------------------------------------------
  // 2. CREATE, JOIN, START, CHAT & LEAVE MULTIPLAYER TABLES
  // ------------------------------------------------------------------
  router.post("/tables/create", (req, res) => {
    const user = resolveUserFromReq(req);
    const {
      gameType = "LUDO",
      title,
      buyIn = 500,
      maxPlayers = 2,
      preferredColor = "RED",
      startWithAiNow = true,
    } = req.body || {};

    try {
      const cleanType = String(gameType).toUpperCase() === "NINJA_WHOT" ? "NINJA_WHOT" : "LUDO";
      const { cfg, ctrl, buyIn: stake } = validateMpBuyIn(user, cleanType, buyIn);
      const seatsTarget = Math.min(cfg.maxPlayers || 4, Math.max(2, Number(maxPlayers || 2)));
      const chosenColorIdx = resolveColorIndex(preferredColor, 0);

      if (startWithAiNow && !cfg.allowAiFill) {
        return res.status(400).json({ error: "AI table fill is disabled by Administrator. Wait for live human challengers." });
      }

      recordWalletTransaction({
        userId: user.id,
        type: "BET_STAKE",
        walletBucket: "MAIN",
        delta: -stake,
        metadata: { vertical: `MULTIPLAYER_${cleanType}`, action: "CREATE_TABLE" },
      });

      const effectiveRake = Math.max(
        1,
        Number((cfg.houseRakePct - Number(ctrl.vipRakeDiscountPct || 0)).toFixed(2))
      );
      const table = {
        id: `tbl_${cleanType.toLowerCase()}_${crypto.randomBytes(4).toString("hex")}`,
        title: String(title || `${user.fullName.split(" ")[0]}'s ${cleanType === "LUDO" ? "Ludo Royal" : "Ninja Whot!"} Table`).slice(0, 48),
        gameType: cleanType,
        buyIn: stake,
        potTotal: stake,
        houseRakePct: effectiveRake,
        maxPlayers: seatsTarget,
        status: "WAITING",
        pausedByAdmin: false,
        hostUserId: user.id,
        hostName: user.fullName,
        seats: [
          {
            seatIdx: 0,
            userId: user.id,
            name: user.fullName,
            isAi: false,
            color: LUDO_COLORS[chosenColorIdx],
            colorIndex: chosenColorIdx,
            paidStake: stake,
          },
        ],
        state: null,
        chat: [
          {
            id: `c_${crypto.randomBytes(3).toString("hex")}`,
            sender: "Table Referee",
            text: `${user.fullName} opened table for ₦${stake.toLocaleString()} Buy-In!`,
            createdAt: new Date().toISOString(),
          },
        ],
        provableHash: sha256(crypto.randomBytes(16).toString("hex")),
        createdAt: new Date().toISOString(),
      };

      multiplayerStore.tables.unshift(table);

      if (startWithAiNow) {
        startTableWithAiFill(table);
      } else {
        broadcastLobbyAndRoom(table);
      }

      persistNow();
      persistMultiplayerNow();

      res.json({
        success: true,
        table: sanitizeTableForViewer(table, user.id),
        wallet: getWallet(user.id),
      });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post("/tables/:tableId/join", (req, res) => {
    const user = resolveUserFromReq(req);
    const table = multiplayerStore.tables.find((t) => t.id === req.params.tableId);
    if (!table) return res.status(404).json({ error: "Multiplayer table not found." });
    if (table.status !== "WAITING") {
      return res.status(400).json({ error: "Table match has already started. You can spectate and bet live!" });
    }
    if (table.seats.some((s) => !s.isAi && s.userId === user.id)) {
      return res.json({ success: true, table: sanitizeTableForViewer(table, user.id), wallet: getWallet(user.id) });
    }
    if (table.seats.length >= table.maxPlayers) {
      return res.status(400).json({ error: "Table seats are full." });
    }

    try {
      const { cfg } = validateMpBuyIn(user, table.gameType, table.buyIn);
      recordWalletTransaction({
        userId: user.id,
        type: "BET_STAKE",
        walletBucket: "MAIN",
        delta: -table.buyIn,
        metadata: { vertical: `MULTIPLAYER_${table.gameType}`, tableId: table.id, action: "JOIN_TABLE" },
      });

      const seatIdx = table.seats.length;
      const joinColorIdx = pickNextAvailableColorIndex(table.seats);
      table.seats.push({
        seatIdx,
        userId: user.id,
        name: user.fullName,
        isAi: false,
        color: LUDO_COLORS[joinColorIdx],
        colorIndex: joinColorIdx,
        paidStake: table.buyIn,
      });
      table.potTotal = Number((Number(table.potTotal || 0) + table.buyIn).toFixed(2));
      table.chat.push({
        id: `c_${crypto.randomBytes(3).toString("hex")}`,
        sender: "Table Referee",
        text: `${user.fullName} took Seat ${seatIdx + 1} (${LUDO_COLORS[joinColorIdx]})!`,
        createdAt: new Date().toISOString(),
      });

      if (table.seats.length >= table.maxPlayers) {
        table.status = "IN_PROGRESS";
        table.state =
          table.gameType === "LUDO"
            ? initLudoState(table.seats, Number(cfg?.diceCount || 2))
            : initWhotState(table.seats);
        table.state.turnDeadlineAt = Date.now() + Number(cfg.turnTimerSec || 22) * 1000;
      }

      persistNow();
      persistMultiplayerNow();
      broadcastLobbyAndRoom(table);

      res.json({
        success: true,
        table: sanitizeTableForViewer(table, user.id),
        wallet: getWallet(user.id),
      });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post("/tables/:tableId/start-ai", (req, res) => {
    const user = resolveUserFromReq(req);
    const table = multiplayerStore.tables.find((t) => t.id === req.params.tableId);
    if (!table) return res.status(404).json({ error: "Table not found." });
    if (table.status !== "WAITING") {
      return res.status(400).json({ error: "Table already in progress or closed." });
    }
    const cfg = multiplayerStore.configs[table.gameType];
    if (!cfg.allowAiFill) {
      return res.status(403).json({ error: "AI Bot Seat Fill is disabled by Administrator." });
    }
    startTableWithAiFill(table);
    persistMultiplayerNow();
    res.json({ success: true, table: sanitizeTableForViewer(table, user.id) });
  });

  // ------------------------------------------------------------------
  // 3. REAL-TIME LUDO GAMEPLAY ACTIONS
  // ------------------------------------------------------------------
  router.post("/tables/:tableId/ludo/roll", (req, res) => {
    const user = resolveUserFromReq(req);
    const table = multiplayerStore.tables.find((t) => t.id === req.params.tableId);
    if (!table || table.gameType !== "LUDO") return res.status(404).json({ error: "Ludo table not found." });
    if (table.status !== "IN_PROGRESS" || !table.state) return res.status(400).json({ error: "Match is not active." });

    const seatIdx = table.seats.findIndex((s) => !s.isAi && s.userId === user.id);
    if (seatIdx < 0) return res.status(403).json({ error: "You are spectating this table." });

    try {
      const cfg = multiplayerStore.configs.LUDO;
      const rollRes = rollLudoDiceServer(table.state, seatIdx, Number(cfg.turnTimerSec || 22));
      schedulePersistMultiplayer();
      broadcastLobbyAndRoom(table);
      res.json({ success: true, ...rollRes, table: sanitizeTableForViewer(table, user.id) });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post("/tables/:tableId/ludo/move", (req, res) => {
    const user = resolveUserFromReq(req);
    const table = multiplayerStore.tables.find((t) => t.id === req.params.tableId);
    if (!table || table.gameType !== "LUDO") return res.status(404).json({ error: "Ludo table not found." });
    if (table.status !== "IN_PROGRESS" || !table.state) return res.status(400).json({ error: "Match is not active." });

    const seatIdx = table.seats.findIndex((s) => !s.isAi && s.userId === user.id);
    if (seatIdx < 0) return res.status(403).json({ error: "You are spectating this table." });

    try {
      const cfg = multiplayerStore.configs.LUDO;
      const { tokenIdx, dieValue } = req.body || {};
      const moveRes = moveLudoTokenServer(
        table.state,
        seatIdx,
        Number(tokenIdx),
        Number(cfg.turnTimerSec || 22),
        dieValue !== undefined && dieValue !== null ? Number(dieValue) : null
      );
      if (moveRes.winnerSeatIdx !== null) {
        settleMultiplayerTable(table, moveRes.winnerSeatIdx, "ALL_4_TOKENS_CROWNED");
      } else {
        schedulePersistMultiplayer();
        broadcastLobbyAndRoom(table);
      }
      res.json({
        success: true,
        ...moveRes,
        table: sanitizeTableForViewer(table, user.id),
        wallet: getWallet(user.id),
      });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // ------------------------------------------------------------------
  // 4. REAL-TIME NINJA WHOT GAMEPLAY ACTIONS
  // ------------------------------------------------------------------
  router.post("/tables/:tableId/whot/play", (req, res) => {
    const user = resolveUserFromReq(req);
    const table = multiplayerStore.tables.find((t) => t.id === req.params.tableId);
    if (!table || table.gameType !== "NINJA_WHOT") {
      return res.status(404).json({ error: "Ninja Whot table not found." });
    }
    if (table.status !== "IN_PROGRESS" || !table.state) return res.status(400).json({ error: "Match is not active." });

    const seatIdx = table.seats.findIndex((s) => !s.isAi && s.userId === user.id);
    if (seatIdx < 0) return res.status(403).json({ error: "You are spectating this table." });

    try {
      const cfg = multiplayerStore.configs.NINJA_WHOT;
      const { cardId, demandedShape } = req.body || {};
      const playRes = playWhotCardServer(
        table.state,
        seatIdx,
        String(cardId || ""),
        String(demandedShape || "CIRCLE"),
        Number(cfg.turnTimerSec || 22)
      );
      if (playRes.won) {
        settleMultiplayerTable(table, playRes.winnerSeatIdx, "CHECK_UP_EMPTY_HAND");
      } else {
        schedulePersistMultiplayer();
        broadcastLobbyAndRoom(table);
      }
      res.json({
        success: true,
        ...playRes,
        table: sanitizeTableForViewer(table, user.id),
        wallet: getWallet(user.id),
      });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post("/tables/:tableId/whot/draw", (req, res) => {
    const user = resolveUserFromReq(req);
    const table = multiplayerStore.tables.find((t) => t.id === req.params.tableId);
    if (!table || table.gameType !== "NINJA_WHOT") {
      return res.status(404).json({ error: "Ninja Whot table not found." });
    }
    if (table.status !== "IN_PROGRESS" || !table.state) return res.status(400).json({ error: "Match is not active." });

    const seatIdx = table.seats.findIndex((s) => !s.isAi && s.userId === user.id);
    if (seatIdx < 0) return res.status(403).json({ error: "You are spectating this table." });

    try {
      const cfg = multiplayerStore.configs.NINJA_WHOT;
      const drawRes = drawWhotMarketServer(table.state, seatIdx, Number(cfg.turnTimerSec || 22));
      schedulePersistMultiplayer();
      broadcastLobbyAndRoom(table);
      res.json({
        success: true,
        ...drawRes,
        table: sanitizeTableForViewer(table, user.id),
      });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // ------------------------------------------------------------------
  // 5. LIVE SPECTATOR / FRONTEND TABLE BETTING
  // ------------------------------------------------------------------
  router.post("/tables/:tableId/spectator-bet", (req, res) => {
    const user = resolveUserFromReq(req);
    const table = multiplayerStore.tables.find((t) => t.id === req.params.tableId);
    if (!table) return res.status(404).json({ error: "Table not found." });
    if (table.status !== "WAITING" && table.status !== "IN_PROGRESS") {
      return res.status(400).json({ error: "Table betting closed — match already settled." });
    }

    const ctrl = getMpPlayerControl(user.id);
    if (ctrl.isBannedFromMultiplayer) {
      return res.status(403).json({ error: "Your account multiplayer betting privileges are restricted." });
    }

    const { seatIdx, stake = 500 } = req.body || {};
    const numStake = Number(stake);
    if (!Number.isFinite(numStake) || numStake < 50 || numStake > 500000) {
      return res.status(400).json({ error: "Spectator stake must be between ₦50 and ₦500,000." });
    }

    const markets = computeSpectatorOddsForTable(table);
    const market = markets.find((m) => m.seatIdx === Number(seatIdx));
    if (!market) return res.status(400).json({ error: "Selected seat not found on this table." });

    try {
      recordWalletTransaction({
        userId: user.id,
        type: "BET_STAKE",
        walletBucket: "MAIN",
        delta: -numStake,
        metadata: {
          vertical: `MP_SPECTATOR_${table.gameType}`,
          tableId: table.id,
          pick: market.name,
        },
      });

      const bet = {
        id: `mpb_${crypto.randomBytes(5).toString("hex")}`,
        tableId: table.id,
        tableTitle: table.title,
        gameType: table.gameType,
        userId: user.id,
        userName: user.fullName,
        pickSeatIdx: market.seatIdx,
        pickLabel: `${market.name} (${market.color})`,
        odds: market.odds,
        stake: numStake,
        payout: 0,
        status: "PENDING",
        createdAt: new Date().toISOString(),
      };
      multiplayerStore.spectatorBets.unshift(bet);
      if (multiplayerStore.spectatorBets.length > 400) {
        multiplayerStore.spectatorBets = multiplayerStore.spectatorBets.slice(0, 400);
      }

      persistNow();
      persistMultiplayerNow();
      broadcastLobbyAndRoom(table);

      res.json({
        success: true,
        bet,
        wallet: getWallet(user.id),
      });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // ------------------------------------------------------------------
  // 6. ISOLATED MULTIPLAYER ADMIN & PLAYERS GOVERNANCE SYSTEM
  // ------------------------------------------------------------------
  router.get("/admin/overview", requireAdmin, (_req, res) => {
    const settledMatches = multiplayerStore.matchLedger.filter((m) => m.status === "SETTLED");
    const totalPotVolume = settledMatches.reduce((a, m) => a + Number(m.potTotal || 0), 0);
    const totalHouseRake = settledMatches.reduce((a, m) => a + Number(m.houseRake || 0), 0);
    const specVolume = multiplayerStore.spectatorBets
      .filter((b) => b.status !== "VOIDED")
      .reduce((a, b) => a + Number(b.stake || 0), 0);
    const specPayout = multiplayerStore.spectatorBets
      .filter((b) => b.status === "WON")
      .reduce((a, b) => a + Number(b.payout || 0), 0);

    res.json({
      metrics: {
        activeTablesCount: multiplayerStore.tables.filter(
          (t) => t.status === "WAITING" || t.status === "IN_PROGRESS"
        ).length,
        totalMatchesSettled: settledMatches.length,
        totalPotVolume: Number(totalPotVolume.toFixed(2)),
        totalHouseRake: Number(totalHouseRake.toFixed(2)),
        spectatorVolume: Number(specVolume.toFixed(2)),
        spectatorGgr: Number((specVolume - specPayout).toFixed(2)),
      },
      configs: Object.values(multiplayerStore.configs),
      activeTables: multiplayerStore.tables.slice(0, 30).map((t) => sanitizeTableForViewer(t, null)),
      players: buildMpPlayerStatsTable(adsgamonStore.users),
      spectatorBets: multiplayerStore.spectatorBets.slice(0, 100),
      matchLedger: multiplayerStore.matchLedger.slice(0, 120),
      adminLogs: multiplayerStore.adminLogs.slice(0, 60),
    });
  });

  router.post("/admin/configs/:gameType", requireAdmin, (req, res) => {
    const key = String(req.params.gameType || "").toUpperCase();
    const cfg = multiplayerStore.configs[key];
    if (!cfg) return res.status(404).json({ error: `Multiplayer game '${key}' not found.` });

    const {
      enabled,
      houseRakePct,
      minBuyIn,
      maxBuyIn,
      turnTimerSec,
      spectatorMarginPct,
      adscoinPer1000,
      allowAiFill,
      diceCount,
    } = req.body || {};

    if (enabled !== undefined) cfg.enabled = Boolean(enabled);
    if (houseRakePct !== undefined) cfg.houseRakePct = Math.min(25, Math.max(0.5, Number(houseRakePct)));
    if (minBuyIn !== undefined) cfg.minBuyIn = Math.max(50, Number(minBuyIn));
    if (maxBuyIn !== undefined) cfg.maxBuyIn = Math.max(cfg.minBuyIn, Number(maxBuyIn));
    if (turnTimerSec !== undefined) cfg.turnTimerSec = Math.min(90, Math.max(10, Number(turnTimerSec)));
    if (spectatorMarginPct !== undefined) cfg.spectatorMarginPct = Math.min(20, Math.max(1, Number(spectatorMarginPct)));
    if (adscoinPer1000 !== undefined) cfg.adscoinPer1000 = Math.max(0, Number(adscoinPer1000));
    if (allowAiFill !== undefined) cfg.allowAiFill = Boolean(allowAiFill);
    if (diceCount !== undefined && key === "LUDO") {
      cfg.diceCount = Number(diceCount) === 1 ? 1 : 2;
      cfg.badge = cfg.diceCount === 2 ? "2-DICE · 2-4P" : "1-DICE · 2-4P";
    }

    appendMpAdminLog(
      `Updated ${cfg.name} (Enabled=${cfg.enabled}, Rake=${cfg.houseRakePct}%, Timer=${cfg.turnTimerSec}s, AiFill=${cfg.allowAiFill}${key === "LUDO" ? `, Dice=${cfg.diceCount}` : ""})`
    );
    persistMultiplayerNow();
    res.json({ success: true, config: cfg });
  });

  router.post("/admin/tables/:tableId/pause", requireAdmin, (req, res) => {
    const table = multiplayerStore.tables.find((t) => t.id === req.params.tableId);
    if (!table) return res.status(404).json({ error: "Table not found." });
    table.pausedByAdmin = req.body?.paused !== undefined ? Boolean(req.body.paused) : !table.pausedByAdmin;
    appendMpAdminLog(`${table.pausedByAdmin ? "Paused" : "Resumed"} live table "${table.title}"`);
    persistMultiplayerNow();
    broadcastLobbyAndRoom(table);
    res.json({ success: true, table: sanitizeTableForViewer(table, null) });
  });

  router.post("/admin/tables/:tableId/step-turn", requireAdmin, (req, res) => {
    const table = multiplayerStore.tables.find((t) => t.id === req.params.tableId);
    if (!table) return res.status(404).json({ error: "Table not found." });
    if (table.status !== "IN_PROGRESS" || !table.state) {
      return res.status(400).json({ error: "Table is not currently in progress." });
    }
    try {
      const stepped = stepAiOrTimeoutTable(table, true);
      if (!stepped) return res.status(400).json({ error: "No turn step available to advance." });
      appendMpAdminLog(`Admin Console stepped next turn on "${table.title}" (${table.gameType})`);
      persistMultiplayerNow();
      res.json({ success: true, table: sanitizeTableForViewer(table, null) });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post("/admin/tables/:tableId/ludo/override-dice", requireAdmin, (req, res) => {
    const table = multiplayerStore.tables.find((t) => t.id === req.params.tableId);
    if (!table || table.gameType !== "LUDO") return res.status(404).json({ error: "Ludo table not found." });
    if (table.status !== "IN_PROGRESS" || !table.state) {
      return res.status(400).json({ error: "Table is not currently active." });
    }
    const { d1 = 6, d2 = 6 } = req.body || {};
    const v1 = Math.max(1, Math.min(6, Math.round(Number(d1))));
    const v2 = Math.max(1, Math.min(6, Math.round(Number(d2))));
    table.state.nextForcedDice = [v1, v2];
    appendMpAdminLog(`Admin set next dice roll [${v1}, ${v2}] on Ludo table "${table.title}"`);
    persistMultiplayerNow();
    broadcastLobbyAndRoom(table);
    res.json({ success: true, nextForcedDice: [v1, v2], table: sanitizeTableForViewer(table, null) });
  });

  router.post("/admin/tables/:tableId/force-winner", requireAdmin, (req, res) => {
    const table = multiplayerStore.tables.find((t) => t.id === req.params.tableId);
    if (!table) return res.status(404).json({ error: "Table not found." });
    const seatIdx = Math.max(0, Math.min(table.seats.length - 1, Number(req.body?.seatIdx ?? 0)));
    const entry = settleMultiplayerTable(table, seatIdx, "ADMIN_OFFICIAL_RESOLUTION");
    if (!entry) return res.status(400).json({ error: "Table already settled or voided." });
    appendMpAdminLog(`Administrator forced official winner Seat ${seatIdx + 1} on "${table.title}"`);
    persistMultiplayerNow();
    res.json({ success: true, ledgerEntry: entry });
  });

  router.post("/admin/tables/:tableId/void", requireAdmin, (req, res) => {
    const table = multiplayerStore.tables.find((t) => t.id === req.params.tableId);
    if (!table) return res.status(404).json({ error: "Table not found." });
    try {
      voidAndRefundMultiplayerTable(table, "ADMIN");
      res.json({ success: true, table: sanitizeTableForViewer(table, null) });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post("/admin/players/:userId/control", requireAdmin, (req, res) => {
    const targetUserId = String(req.params.userId || "");
    const user = adsgamonStore.users[targetUserId];
    if (!user) return res.status(404).json({ error: "Player not found." });

    const { isBannedFromMultiplayer, customMaxStake, vipRakeDiscountPct, adminNote, creditBonusAmount } =
      req.body || {};
    const ctrl = getMpPlayerControl(targetUserId);

    if (isBannedFromMultiplayer !== undefined) {
      ctrl.isBannedFromMultiplayer = Boolean(isBannedFromMultiplayer);
    }
    if (customMaxStake !== undefined) {
      ctrl.customMaxStake =
        customMaxStake === "" || customMaxStake === null ? null : Math.max(50, Number(customMaxStake));
    }
    if (vipRakeDiscountPct !== undefined) {
      ctrl.vipRakeDiscountPct = Math.min(5, Math.max(0, Number(vipRakeDiscountPct)));
    }
    if (adminNote !== undefined) ctrl.adminNote = String(adminNote).slice(0, 200);
    ctrl.updatedAt = new Date().toISOString();

    const bonusNum = Number(creditBonusAmount || 0);
    if (Number.isFinite(bonusNum) && bonusNum > 0) {
      recordWalletTransaction({
        userId: targetUserId,
        type: "BONUS_CREDIT",
        walletBucket: "MAIN",
        delta: bonusNum,
        gateway: "ADMIN_MULTIPLAYER_REWARD",
        metadata: { reason: "Ludo/Whot Admin Bonus" },
      });
      pushNotification({
        category: "WALLET",
        title: `Ludo & Whot Reward: ₦${bonusNum.toLocaleString()}`,
        message: `Credited to ${user.fullName} by Multiplayer Admin.`,
        severity: "success",
      });
    }

    appendMpAdminLog(
      `Updated Multiplayer Player ${user.fullName} (Banned=${ctrl.isBannedFromMultiplayer}, MaxBuyIn=${ctrl.customMaxStake ?? "Default"}${bonusNum > 0 ? `, Bonus +₦${bonusNum}` : ""})`
    );
    persistNow();
    persistMultiplayerNow();
    res.json({ success: true, control: ctrl, wallet: getWallet(targetUserId) });
  });

  router.post("/admin/spectator-bets/:betId/void", requireAdmin, (req, res) => {
    const bet = multiplayerStore.spectatorBets.find((b) => b.id === req.params.betId);
    if (!bet) return res.status(404).json({ error: "Spectator bet not found." });
    if (bet.status === "VOIDED") return res.status(400).json({ error: "Already voided." });

    const delta = Number((bet.stake - Number(bet.payout || 0)).toFixed(2));
    if (delta > 0) {
      recordWalletTransaction({
        userId: bet.userId,
        type: "ADMIN_ADJUST",
        walletBucket: "MAIN",
        delta,
        gateway: "ADMIN_MP_BET_VOID",
        metadata: { betId: bet.id },
      });
    } else if (delta < 0) {
      const w = getWallet(bet.userId);
      const claw = Math.min(w.mainBalance, Math.abs(delta));
      if (claw > 0) {
        recordWalletTransaction({
          userId: bet.userId,
          type: "ADMIN_ADJUST",
          walletBucket: "MAIN",
          delta: -claw,
          gateway: "ADMIN_MP_BET_VOID",
          metadata: { betId: bet.id },
        });
      }
    }

    bet.status = "VOIDED";
    appendMpAdminLog(`Voided Spectator Bet ${bet.id} (${bet.userName}) — net wallet adjusted.`);
    persistNow();
    persistMultiplayerNow();
    res.json({ success: true, bet });
  });

  return router;
}
