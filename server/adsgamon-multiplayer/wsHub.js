import crypto from "crypto";
import { WebSocketServer } from "ws";
import {
  adsgamonStore,
  DEFAULT_USER_ID,
  getWallet,
  persistNow,
  pushNotification,
  recordWalletTransaction,
  resolveAuthSession,
} from "../adsgamon/store.js";
import {
  appendMpAdminLog,
  createDefaultDecisionModel,
  multiplayerStore,
  persistMultiplayerNow,
  schedulePersistMultiplayer,
  syncMpRoomClock,
} from "./store.js";
import {
  LUDO_COLORS,
  chooseBestAiLudoMove,
  computeLudoWinProbabilities,
  initLudoState,
  moveLudoTokenServer,
  pickNextAvailableColorIndex,
  resolveColorIndex,
  rollLudoDiceServer,
} from "./ludoEngine.js";
import {
  chooseBestAiWhotAction,
  computeWhotWinProbabilities,
  drawWhotMarketServer,
  initWhotState,
  playWhotCardServer,
} from "./whotEngine.js";

const AI_PLAYER_NAMES = [
  "Kazeem [AI Ninja]",
  "Zainab [AI Queen]",
  "Chidi [AI Tactician]",
  "Ngozi [AI Striker]",
];

let wssInstance = null;
let pumpInterval = null;
let heartbeatInterval = null;
const aiLastStepAt = new Map();

export function resolveMpUserFromToken(tokenOrId) {
  const session = resolveAuthSession(tokenOrId);
  if (session?.user) return session.user;
  return adsgamonStore.users[DEFAULT_USER_ID];
}

export function computeSpectatorOddsForTable(table) {
  const cfg = multiplayerStore.configs[table.gameType];
  const marginPct = Number(cfg?.spectatorMarginPct || 7.0);
  const edge = 1 - Math.min(0.18, Math.max(0.02, marginPct / 100));
  const decisionModel = table.decisionModel || createDefaultDecisionModel();

  let probs = [];
  if (table.status === "IN_PROGRESS" && table.state) {
    probs =
      table.gameType === "LUDO"
        ? computeLudoWinProbabilities(table.state)
        : computeWhotWinProbabilities(table.state);
  } else {
    const n = Math.max(2, table.seats.length || table.maxPlayers || 2);
    probs = Array.from({ length: n }, () => 1 / n);
  }

  return table.seats.map((seat, idx) => {
    let p = Math.max(0.08, Math.min(0.92, probs[idx] || 1 / Math.max(2, table.seats.length)));
    if (decisionModel.mode === "ADMIN_BIAS_SEAT" && decisionModel.favoredSeatIdx === idx) {
      p = Math.min(0.92, p + 0.14);
    }
    const rawOverride = decisionModel.spectatorOddsOverrides?.[idx];
    const overrideNum = Number(rawOverride);
    const hasOverride = Number.isFinite(overrideNum) && overrideNum >= 1.05 && overrideNum <= 50;
    const odds = hasOverride
      ? Number(overrideNum.toFixed(2))
      : Number(Math.max(1.12, Math.min(12.0, edge / p)).toFixed(2));
    const colorIndex =
      typeof seat.colorIndex === "number" ? seat.colorIndex : resolveColorIndex(seat.color, idx);
    return {
      seatIdx: idx,
      userId: seat.userId,
      name: seat.name,
      isAi: Boolean(seat.isAi),
      color: seat.color || LUDO_COLORS[colorIndex % 4],
      colorIndex,
      winProbPct: Number((p * 100).toFixed(1)),
      odds,
      adminOverride: hasOverride,
    };
  });
}

export function sanitizeTableForViewer(table, viewerUserId = DEFAULT_USER_ID) {
  const spectatorMarkets = computeSpectatorOddsForTable(table);
  const mySeatIdx = table.seats.findIndex((s) => !s.isAi && s.userId === viewerUserId);

  let publicState = null;
  if (table.state) {
    if (table.gameType === "LUDO") {
      publicState = {
        ...table.state,
        secondsToAct: table.state.turnDeadlineAt
          ? Math.max(0, Math.ceil((table.state.turnDeadlineAt - Date.now()) / 1000))
          : 0,
      };
    } else {
      const st = table.state;
      const seatCounts = {};
      for (let i = 0; i < (st.seatsCount || table.seats.length); i++) {
        seatCounts[i] = Array.isArray(st.hands?.[i]) ? st.hands[i].length : 0;
      }
      publicState = {
        seatsCount: st.seatsCount,
        deckCount: Array.isArray(st.deck) ? st.deck.length : 0,
        topDiscard: st.discardPile?.[st.discardPile.length - 1] || null,
        discardCount: st.discardPile?.length || 0,
        seatCardCounts: seatCounts,
        myHand: mySeatIdx >= 0 && Array.isArray(st.hands?.[mySeatIdx]) ? st.hands[mySeatIdx] : [],
        ninjaCombos: st.ninjaCombos || {},
        activeShape: st.activeShape,
        activeNumber: st.activeNumber,
        pendingPickCount: st.pendingPickCount || 0,
        pendingPickType: st.pendingPickType || null,
        turnSeatIdx: st.turnSeatIdx,
        turnCount: st.turnCount,
        winnerSeatIdx: st.winnerSeatIdx,
        phase: st.phase,
        lastCardBanner: st.lastCardBanner || null,
        lastActionText: st.lastActionText,
        secondsToAct: st.turnDeadlineAt
          ? Math.max(0, Math.ceil((st.turnDeadlineAt - Date.now()) / 1000))
          : 0,
      };
    }
  }

  const roomClock = syncMpRoomClock(table.gameType);
  const dm = table.decisionModel || createDefaultDecisionModel();

  return {
    id: table.id,
    title: table.title,
    gameType: table.gameType,
    buyIn: table.buyIn,
    potTotal: table.potTotal,
    houseRakePct: table.houseRakePct,
    maxPlayers: table.maxPlayers,
    status: table.status,
    pausedByAdmin: Boolean(table.pausedByAdmin),
    hostUserId: table.hostUserId,
    hostName: table.hostName,
    mySeatIdx,
    seats: table.seats.map((s, idx) => {
      const colorIndex =
        typeof s.colorIndex === "number" ? s.colorIndex : resolveColorIndex(s.color, idx);
      return {
        seatIdx: idx,
        userId: s.userId,
        name: s.name,
        isAi: Boolean(s.isAi),
        color: s.color || LUDO_COLORS[colorIndex % 4],
        colorIndex,
        paidStake: Number(s.paidStake || 0),
      };
    }),
    spectatorMarkets,
    decisionModel: {
      mode: dm.mode || "FAIR_PLAY",
      favoredSeatIdx: dm.favoredSeatIdx ?? null,
      spectatorOddsOverrides: dm.spectatorOddsOverrides || {},
      nextForcedDice: table.state?.nextForcedDice || dm.nextForcedDice || null,
      nextWhotCard: dm.nextWhotCard || null,
    },
    roomClock,
    state: publicState,
    chat: (table.chat || []).slice(-25),
    winnerInfo: table.winnerInfo || null,
    provableHash: table.provableHash,
    createdAt: table.createdAt,
    settledAt: table.settledAt || null,
  };
}

export function broadcastLobbyAndRoom(table) {
  if (!wssInstance || wssInstance.clients.size === 0) return;
  let hasOpenClient = false;
  for (const client of wssInstance.clients) {
    if (client.readyState === 1) {
      hasOpenClient = true;
      break;
    }
  }
  if (!hasOpenClient) return;

  const payloadSummary = multiplayerStore.tables
    .slice(0, 24)
    .map((t) => sanitizeTableForViewer(t, null));
  const roomClocks = {
    LUDO: syncMpRoomClock("LUDO"),
    NINJA_WHOT: syncMpRoomClock("NINJA_WHOT"),
  };

  for (const client of wssInstance.clients) {
    if (client.readyState !== 1) continue;
    try {
      client.send(
        JSON.stringify({
          type: "LOBBY_UPDATE",
          tables: payloadSummary,
          roomClocks,
          spectatorBetsCount: multiplayerStore.spectatorBets.length,
        })
      );
      if (table && (!client.subscribedTableId || client.subscribedTableId === table.id)) {
        client.send(
          JSON.stringify({
            type: "ROOM_STATE",
            table: sanitizeTableForViewer(table, client.userId || DEFAULT_USER_ID),
          })
        );
      }
    } catch {
      // ignore dead sockets
    }
  }
}

export function settleMultiplayerTable(table, winnerSeatIdx, reason = "MATCH_COMPLETE") {
  if (table.status === "SETTLED" || table.status === "VOIDED") return null;

  const winnerSeat = table.seats[winnerSeatIdx] || table.seats[0];
  const potTotal = Number(table.potTotal || 0);
  const cfg = multiplayerStore.configs[table.gameType];
  const rakePct = Number(table.houseRakePct ?? cfg?.houseRakePct ?? 6.0);
  const houseRake = Number(((potTotal * rakePct) / 100).toFixed(2));
  const winnerPayout = Number(Math.max(0, potTotal - houseRake).toFixed(2));

  table.status = "SETTLED";
  if (table.state) {
    table.state.phase = "FINISHED";
    table.state.winnerSeatIdx = winnerSeatIdx;
  }
  table.settledAt = new Date().toISOString();
  table.winnerInfo = {
    seatIdx: winnerSeatIdx,
    userId: winnerSeat.userId,
    name: winnerSeat.name,
    isAi: Boolean(winnerSeat.isAi),
    potTotal,
    houseRake,
    winnerPayout,
    reason,
  };

  if (!winnerSeat.isAi && winnerPayout > 0) {
    recordWalletTransaction({
      userId: winnerSeat.userId,
      type: "BET_PAYOUT",
      walletBucket: "MAIN",
      delta: winnerPayout,
      metadata: {
        vertical: `MULTIPLAYER_${table.gameType}`,
        tableId: table.id,
        potTotal,
        houseRake,
      },
    });
    const w = getWallet(winnerSeat.userId);
    const coins = Math.max(5, Math.floor((table.buyIn / 1000) * Number(cfg?.adscoinPer1000 || 18)));
    w.adscoinPoints = Number(w.adscoinPoints || 0) + coins;

    if (winnerPayout >= 2000) {
      pushNotification({
        category: "CASHOUT",
        title: `${cfg?.name || table.gameType} Champion: ₦${winnerPayout.toLocaleString()}`,
        message: `${winnerSeat.name} won table "${table.title}" (${reason}).`,
        severity: "success",
      });
    }
  }

  // Settle all live spectator bets on this table
  let spectatorWonCount = 0;
  for (const bet of multiplayerStore.spectatorBets) {
    if (bet.tableId !== table.id || bet.status !== "PENDING") continue;
    const won = Number(bet.pickSeatIdx) === Number(winnerSeatIdx);
    if (won) {
      const payout = Number((bet.stake * bet.odds).toFixed(2));
      bet.status = "WON";
      bet.payout = payout;
      bet.settledAt = new Date().toISOString();
      spectatorWonCount += 1;
      recordWalletTransaction({
        userId: bet.userId,
        type: "BET_PAYOUT",
        walletBucket: "MAIN",
        delta: payout,
        metadata: {
          vertical: `MP_SPECTATOR_${table.gameType}`,
          tableId: table.id,
          pick: bet.pickLabel,
        },
      });
    } else {
      bet.status = "LOST";
      bet.payout = 0;
      bet.settledAt = new Date().toISOString();
    }
  }

  const ledgerEntry = {
    id: `mp_${crypto.randomBytes(5).toString("hex")}`,
    tableId: table.id,
    gameType: table.gameType,
    gameName: cfg?.name || table.gameType,
    buyIn: table.buyIn,
    potTotal,
    houseRake,
    winnerPayout,
    winnerUserId: winnerSeat.userId,
    winnerName: winnerSeat.name,
    winnerType: winnerSeat.isAi ? "AI" : "HUMAN",
    playersCount: table.seats.length,
    participants: table.seats.map((s) => ({
      userId: s.userId,
      name: s.name,
      isAi: Boolean(s.isAi),
    })),
    turnsPlayed: table.state?.turnCount || 0,
    provableHash: table.provableHash,
    status: "SETTLED",
    createdAt: table.settledAt,
  };
  multiplayerStore.matchLedger.unshift(ledgerEntry);
  if (multiplayerStore.matchLedger.length > 400) {
    multiplayerStore.matchLedger = multiplayerStore.matchLedger.slice(0, 400);
  }

  adsgamonStore.instantGamesHistory.unshift({
    id: ledgerEntry.id,
    game: `${cfg?.name || table.gameType} (${table.seats.length}P)`,
    stake: table.buyIn,
    target: `${table.title} Winner`,
    outcome: `${winnerSeat.name} Won (${ledgerEntry.turnsPlayed} turns)`,
    won: !winnerSeat.isAi,
    payout: winnerSeat.isAi ? 0 : winnerPayout,
    provableHash: table.provableHash,
    createdAt: table.settledAt,
  });

  if (spectatorWonCount > 0) {
    appendMpAdminLog(`Settled ${table.gameType} #${table.id} — ${spectatorWonCount} spectator bet(s) won`);
  }

  persistNow();
  persistMultiplayerNow();
  broadcastLobbyAndRoom(table);
  return ledgerEntry;
}

export function voidAndRefundMultiplayerTable(table, actor = "ADMIN") {
  if (table.status === "VOIDED" || table.status === "SETTLED") {
    throw new Error(`Table is already ${table.status}.`);
  }

  for (const seat of table.seats) {
    if (!seat.isAi && Number(seat.paidStake) > 0) {
      recordWalletTransaction({
        userId: seat.userId,
        type: "ADMIN_ADJUST",
        walletBucket: "MAIN",
        delta: Number(seat.paidStake),
        gateway: "MP_TABLE_VOID_REFUND",
        metadata: { tableId: table.id, gameType: table.gameType },
      });
    }
  }

  for (const bet of multiplayerStore.spectatorBets) {
    if (bet.tableId === table.id && bet.status === "PENDING") {
      bet.status = "VOIDED";
      bet.payout = Number(bet.stake);
      bet.settledAt = new Date().toISOString();
      recordWalletTransaction({
        userId: bet.userId,
        type: "ADMIN_ADJUST",
        walletBucket: "MAIN",
        delta: Number(bet.stake),
        gateway: "MP_SPECTATOR_VOID_REFUND",
        metadata: { tableId: table.id },
      });
    }
  }

  table.status = "VOIDED";
  if (table.state) table.state.phase = "FINISHED";
  table.settledAt = new Date().toISOString();
  appendMpAdminLog(`Voided & refunded table "${table.title}" (${table.gameType})`, actor);
  persistNow();
  persistMultiplayerNow();
  broadcastLobbyAndRoom(table);
}

export function startTableWithAiFill(table) {
  if (table.status !== "WAITING") return table;
  const cfg = multiplayerStore.configs[table.gameType];
  const targetPlayers = Math.max(2, Math.min(4, Number(table.maxPlayers || 2)));

  while (table.seats.length < targetPlayers) {
    const idx = table.seats.length;
    const nextColorIdx = pickNextAvailableColorIndex(table.seats);
    table.seats.push({
      seatIdx: idx,
      userId: `ai_bot_${table.id}_${idx}`,
      name: AI_PLAYER_NAMES[idx % AI_PLAYER_NAMES.length],
      isAi: true,
      color: LUDO_COLORS[nextColorIdx],
      colorIndex: nextColorIdx,
      paidStake: table.buyIn,
    });
    table.potTotal = Number((Number(table.potTotal || 0) + Number(table.buyIn)).toFixed(2));
  }

  table.status = "IN_PROGRESS";
  table.state =
    table.gameType === "LUDO"
      ? initLudoState(table.seats, Number(cfg?.diceCount || 2))
      : initWhotState(table.seats);
  const timerSec = Number(cfg?.turnTimerSec || 22);
  table.state.turnDeadlineAt = Date.now() + timerSec * 1000;

  schedulePersistMultiplayer();
  broadcastLobbyAndRoom(table);
  return table;
}

export function seedInitialMultiplayerTables() {
  const activeCount = multiplayerStore.tables.filter(
    (t) => t.status === "WAITING" || t.status === "IN_PROGRESS"
  ).length;
  if (activeCount > 0) return;

  const hostUser = adsgamonStore.users.usr_creator_02 || adsgamonStore.users[DEFAULT_USER_ID];
  const tLudo = {
    id: `tbl_ludo_${crypto.randomBytes(3).toString("hex")}`,
    title: "Lagos Champions Ludo Arena",
    gameType: "LUDO",
    buyIn: 1000,
    potTotal: 2000,
    houseRakePct: multiplayerStore.configs.LUDO.houseRakePct,
    maxPlayers: 4,
    status: "IN_PROGRESS",
    decisionModel: createDefaultDecisionModel(),
    hostUserId: hostUser.id,
    hostName: hostUser.fullName,
    seats: [
      {
        seatIdx: 0,
        userId: "ai_bot_ludo_demo_0",
        name: "Tunde [AI Pro]",
        isAi: true,
        color: "RED",
        colorIndex: 0,
        paidStake: 1000,
      },
      {
        seatIdx: 1,
        userId: "ai_bot_ludo_demo_1",
        name: "Zainab [AI Queen]",
        isAi: true,
        color: "GREEN",
        colorIndex: 1,
        paidStake: 1000,
      },
    ],
    state: null,
    chat: [
      {
        id: "c_init_ludo",
        sender: "System Referee",
        text: "Live Pro Ludo Exhibition table open — place live spectator bets or create your own cash table!",
        createdAt: new Date().toISOString(),
      },
    ],
    provableHash: crypto.createHash("sha256").update(`init_ludo_${Date.now()}`).digest("hex"),
    createdAt: new Date().toISOString(),
  };
  tLudo.state = initLudoState(tLudo.seats, Number(multiplayerStore.configs.LUDO?.diceCount || 2));

  const tWhot = {
    id: `tbl_whot_${crypto.randomBytes(3).toString("hex")}`,
    title: "Abuja Ninja Whot! Showdown",
    gameType: "NINJA_WHOT",
    buyIn: 1000,
    potTotal: 2000,
    houseRakePct: multiplayerStore.configs.NINJA_WHOT.houseRakePct,
    maxPlayers: 2,
    status: "IN_PROGRESS",
    decisionModel: createDefaultDecisionModel(),
    hostUserId: hostUser.id,
    hostName: hostUser.fullName,
    seats: [
      {
        seatIdx: 0,
        userId: "ai_bot_whot_demo_0",
        name: "Amaka [AI Ninja]",
        isAi: true,
        color: "RED",
        colorIndex: 0,
        paidStake: 1000,
      },
      {
        seatIdx: 1,
        userId: "ai_bot_whot_demo_1",
        name: "Chidi [AI Tactician]",
        isAi: true,
        color: "GREEN",
        colorIndex: 1,
        paidStake: 1000,
      },
    ],
    state: null,
    chat: [
      {
        id: "c_init_whot",
        sender: "System Referee",
        text: "Live Ninja Whot! table in play — watch moves in real time & back your champion!",
        createdAt: new Date().toISOString(),
      },
    ],
    provableHash: crypto.createHash("sha256").update(`init_whot_${Date.now()}`).digest("hex"),
    createdAt: new Date().toISOString(),
  };
  tWhot.state = initWhotState(tWhot.seats);

  multiplayerStore.tables.unshift(tLudo, tWhot);
  schedulePersistMultiplayer();
}

export function stepAiOrTimeoutTable(table, forceStep = false) {
  if (table.status !== "IN_PROGRESS" || !table.state) return false;
  if (table.pausedByAdmin && !forceStep) return false;
  const st = table.state;
  const turnIdx = st.turnSeatIdx;
  const currentSeat = table.seats[turnIdx];
  if (!currentSeat) return false;

  const now = Date.now();
  const cfg = multiplayerStore.configs[table.gameType];
  const timerSec = Number(cfg?.turnTimerSec || 22);
  const lastStep = aiLastStepAt.get(table.id) || 0;

  const isTimeout = st.turnDeadlineAt && now >= st.turnDeadlineAt;
  const shouldAiAct = currentSeat.isAi && now - lastStep >= 1200;

  if (!forceStep && !shouldAiAct && !isTimeout) return false;
  aiLastStepAt.set(table.id, now);

  if (!table.decisionModel) table.decisionModel = createDefaultDecisionModel();
  const favoredIdx =
    table.decisionModel.mode === "ADMIN_BIAS_SEAT" ? table.decisionModel.favoredSeatIdx : null;

  if (table.gameType === "LUDO") {
    if (st.phase === "ROLL") {
      rollLudoDiceServer(st, turnIdx, timerSec, { decisionModel: table.decisionModel });
      broadcastLobbyAndRoom(table);
      schedulePersistMultiplayer();
      return true;
    }
    if (st.phase === "MOVE") {
      const move = chooseBestAiLudoMove(st, turnIdx, favoredIdx);
      if (!move) {
        st.remainingDice = [];
        st.validTokenIndices = [];
        st.diceTokensMap = {};
        st.turnSeatIdx = (st.turnSeatIdx + 1) % st.seatsCount;
        st.phase = "ROLL";
        st.turnDeadlineAt = now + timerSec * 1000;
      } else {
        const res = moveLudoTokenServer(st, turnIdx, move.tokenIdx, timerSec, move.dieValue);
        if (res.winnerSeatIdx !== null) {
          settleMultiplayerTable(table, res.winnerSeatIdx, "ALL_4_TOKENS_CROWNED");
          return true;
        }
      }
      broadcastLobbyAndRoom(table);
      schedulePersistMultiplayer();
      return true;
    }
    return false;
  }

  // NINJA_WHOT
  const decision = chooseBestAiWhotAction(st, turnIdx, favoredIdx);
  if (decision.action === "PLAY") {
    const res = playWhotCardServer(st, turnIdx, decision.cardId, decision.demandedShape, timerSec);
    if (res.won) {
      settleMultiplayerTable(table, res.winnerSeatIdx, "CHECK_UP_EMPTY_HAND");
      return true;
    }
  } else {
    drawWhotMarketServer(st, turnIdx, timerSec, { decisionModel: table.decisionModel });
  }
  broadcastLobbyAndRoom(table);
  schedulePersistMultiplayer();
  return true;
}

export function attachMultiplayerWebSocket(httpServer) {
  if (wssInstance) return wssInstance;
  wssInstance = new WebSocketServer({ noServer: true });

  httpServer.on("upgrade", (request, socket, head) => {
    const reqUrl = request.url || "";
    if (!reqUrl.startsWith("/ws/adsgamon-multiplayer")) return;
    wssInstance.handleUpgrade(request, socket, head, (ws) => {
      wssInstance.emit("connection", ws, request);
    });
  });

  wssInstance.on("connection", (ws, request) => {
    const urlObj = new URL(request.url || "/ws/adsgamon-multiplayer", "http://localhost");
    const tokenParam = urlObj.searchParams.get("token") || "";
    const user = resolveMpUserFromToken(tokenParam);
    ws.userId = user?.id || DEFAULT_USER_ID;
    ws.subscribedTableId = urlObj.searchParams.get("tableId") || null;
    ws.isAlive = true;

    ws.on("pong", () => {
      ws.isAlive = true;
    });
    ws.on("error", () => {
      // Prevent uncaught socket errors
    });

    ws.send(
      JSON.stringify({
        type: "CONNECTED",
        userId: ws.userId,
        roomClocks: {
          LUDO: syncMpRoomClock("LUDO"),
          NINJA_WHOT: syncMpRoomClock("NINJA_WHOT"),
        },
        tables: multiplayerStore.tables.slice(0, 24).map((t) => sanitizeTableForViewer(t, ws.userId)),
      })
    );

    if (ws.subscribedTableId) {
      const tbl = multiplayerStore.tables.find((t) => t.id === ws.subscribedTableId);
      if (tbl) {
        ws.send(
          JSON.stringify({
            type: "ROOM_STATE",
            table: sanitizeTableForViewer(tbl, ws.userId),
          })
        );
      }
    }

    ws.on("message", (raw) => {
      try {
        const msg = JSON.parse(String(raw));
        if (msg.type === "SUBSCRIBE_TABLE") {
          ws.subscribedTableId = msg.tableId || null;
          if (msg.token) {
            const u = resolveMpUserFromToken(msg.token);
            ws.userId = u?.id || ws.userId;
          }
          const tbl = multiplayerStore.tables.find((t) => t.id === ws.subscribedTableId);
          if (tbl) {
            ws.send(
              JSON.stringify({
                type: "ROOM_STATE",
                table: sanitizeTableForViewer(tbl, ws.userId),
              })
            );
          }
        } else if (msg.type === "CHAT" && msg.tableId && msg.text) {
          const tbl = multiplayerStore.tables.find((t) => t.id === msg.tableId);
          if (!tbl) return;
          const senderUser = adsgamonStore.users[ws.userId];
          tbl.chat = tbl.chat || [];
          tbl.chat.push({
            id: `c_${crypto.randomBytes(3).toString("hex")}`,
            sender: senderUser?.fullName || "Player",
            text: String(msg.text).slice(0, 140),
            createdAt: new Date().toISOString(),
          });
          if (tbl.chat.length > 40) tbl.chat = tbl.chat.slice(-40);
          schedulePersistMultiplayer();
          broadcastLobbyAndRoom(tbl);
        } else if (msg.type === "PING") {
          ws.isAlive = true;
          ws.send(JSON.stringify({ type: "PONG", ts: Date.now() }));
        }
      } catch {
        // ignore invalid frames
      }
    });
  });

  wssInstance.on("close", () => {
    if (heartbeatInterval) {
      clearInterval(heartbeatInterval);
      heartbeatInterval = null;
    }
    if (pumpInterval) {
      clearInterval(pumpInterval);
      pumpInterval = null;
    }
  });

  if (!heartbeatInterval) {
    heartbeatInterval = setInterval(() => {
      if (!wssInstance) return;
      for (const client of wssInstance.clients) {
        if (client.isAlive === false) {
          try {
            client.terminate();
          } catch {
            // ignore
          }
          continue;
        }
        client.isAlive = false;
        try {
          client.ping();
        } catch {
          // ignore
        }
      }
    }, 30000);
  }

  seedInitialMultiplayerTables();

  if (!pumpInterval) {
    pumpInterval = setInterval(() => {
      for (const tbl of multiplayerStore.tables) {
        if (tbl.status === "IN_PROGRESS") {
          try {
            stepAiOrTimeoutTable(tbl);
          } catch {
            // safeguard pump loop
          }
        }
      }
      // Keep live showcase tables alive if all previous exhibition tables finished
      const hasOpen = multiplayerStore.tables.some(
        (t) => t.status === "WAITING" || t.status === "IN_PROGRESS"
      );
      if (!hasOpen) {
        seedInitialMultiplayerTables();
        broadcastLobbyAndRoom(null);
      }
      if (multiplayerStore.tables.length > 40) {
        multiplayerStore.tables = multiplayerStore.tables.slice(0, 40);
      }
    }, 950);
  }

  return wssInstance;
}
