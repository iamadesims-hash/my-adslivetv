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
  CASINO_GAMES_MAP,
  handTotalBJ,
  prepareRoundStartState,
  resolveCasinoRound,
} from "./catalog.js";
import {
  appendCasinoAdminLog,
  casinoStore,
  ensureAll36CasinoTablesSeeded,
  getCasinoPlayerControl,
  persistCasinoNow,
  schedulePersistCasino,
} from "./store.js";

let casinoWss = null;
let casinoPumpTimer = null;
let casinoHeartbeatTimer = null;
const aiBetCooldown = new Map();

export function resolveCasinoUserFromToken(tokenOrId) {
  const session = resolveAuthSession(tokenOrId);
  if (session?.user) return session.user;
  return adsgamonStore.users[DEFAULT_USER_ID];
}

export function sanitizeCasinoTableSummary(table) {
  const cfg = casinoStore.configs[table.gameKey] || CASINO_GAMES_MAP[table.gameKey];
  const dec = casinoStore.decisions[table.gameKey] || { mode: "FAIR_RNG" };
  const game = CASINO_GAMES_MAP[table.gameKey];
  const now = Date.now();
  const totalPot = table.bets.reduce((s, b) => s + Number(b.stake || 0), 0);
  const playDurationSec = Number(cfg?.playDurationSec ?? cfg?.roundDurationSec ?? 240);
  const waitDurationSec = Number(cfg?.waitDurationSec ?? 300);
  return {
    id: table.id,
    gameKey: table.gameKey,
    gameName: table.gameName,
    category: table.category,
    family: table.family,
    tagline: game?.tagline || "",
    backdropKey: game?.backdropKey || "salon",
    tableLabel: table.tableLabel,
    hostName: table.hostName,
    isPrivate: Boolean(table.isPrivate),
    enabled: cfg?.enabled !== false,
    rtpPct: Number(cfg?.rtpPct ?? game?.rtpPct ?? 97),
    houseEdgePct: Number(cfg?.houseEdgePct ?? game?.houseEdgePct ?? 3),
    minStake: Number(cfg?.minStake ?? table.minStake ?? 100),
    maxStake: Number(cfg?.maxStake ?? 250000),
    roundDurationSec: playDurationSec,
    playDurationSec,
    waitDurationSec,
    roomMode: cfg?.roomMode || "TIMED_3_5M",
    decisionMode: dec.mode || "FAIR_RNG",
    phase: table.phase,
    roundNumber: table.roundNumber,
    secondsRemaining: Math.max(0, Math.ceil((table.phaseEndsAt - now) / 1000)),
    seatsCount: table.seats.length,
    humanSeatsCount: table.seats.filter((s) => !s.isAi).length,
    maxSeats: Number(cfg?.maxSeats ?? game?.maxSeats ?? 8),
    totalPot: Number(totalPot.toFixed(2)),
    currentMultiplier: Number(table.currentMultiplier || 1.0),
    lastOutcomeSummary: table.lastOutcome?.summary || null,
  };
}

export function sanitizeCasinoTableForViewer(table, viewerUserId = DEFAULT_USER_ID) {
  const summary = sanitizeCasinoTableSummary(table);
  const game = CASINO_GAMES_MAP[table.gameKey];
  const dec = casinoStore.decisions[table.gameKey] || null;
  const overrides = dec?.marketOddsOverrides || {};
  const mergedMarkets = (game?.markets || []).map((m) => {
    const customOdd = overrides[m.key];
    return customOdd && Number(customOdd) >= 1.01
      ? { ...m, oddsHint: `${Number(customOdd).toFixed(2)}x` }
      : m;
  });
  const myBets = table.bets.filter((b) => !b.isAi && b.userId === viewerUserId);

  let publicPreState = null;
  if (table.family === "BLACKJACK" && table.preState) {
    const customHand = table.preState.playerHandsByUser?.[viewerUserId];
    const pCards = customHand?.cards || table.preState.playerBaseCards || [];
    const dCards = table.preState.dealerCards || [];
    publicPreState = {
      dealerUpCards: table.phase === "BETTING" ? [dCards[0]] : dCards,
      playerCards: pCards,
      playerTotal: handTotalBJ(pCards),
      doubled: Boolean(customHand?.doubled),
      stood: Boolean(customHand?.stood),
    };
  } else if (table.family === "HI_LO_STUDIO" && table.preState?.anchorCard) {
    publicPreState = {
      anchorCard: table.preState.anchorCard,
    };
  }

  return {
    ...summary,
    rulesSummary: game?.rulesSummary || "",
    markets: mergedMarkets,
    decisionControl: dec,
    roundSeedHash: table.roundSeedHash,
    phaseEndsAt: table.phaseEndsAt,
    seats: table.seats,
    bets: table.bets.slice(-30),
    myBets,
    preState: publicPreState,
    lastOutcome: table.lastOutcome,
    recentOutcomes: table.recentOutcomes.slice(0, 14),
    chat: table.chat.slice(-24),
  };
}

export function broadcastCasinoLobbyAndRoom(table, eventType = "ROOM_STATE", extra = {}) {
  if (!casinoWss || casinoWss.clients.size === 0) return;
  let hasOpenClient = false;
  for (const client of casinoWss.clients) {
    if (client.readyState === 1) {
      hasOpenClient = true;
      break;
    }
  }
  if (!hasOpenClient) return;

  const lobbyTables = casinoStore.tables.map(sanitizeCasinoTableSummary);

  for (const client of casinoWss.clients) {
    if (client.readyState !== 1) continue;
    const uid = client.userId || DEFAULT_USER_ID;

    if (client.subscribedTableId === table?.id) {
      client.send(
        JSON.stringify({
          type: eventType,
          table: sanitizeCasinoTableForViewer(table, uid),
          ...extra,
        })
      );
    }

    if (client.subscribedLobby) {
      client.send(
        JSON.stringify({
          type: "LOBBY_UPDATE",
          tables: lobbyTables,
        })
      );
    }
  }
}

export function seatUserInCasinoTable(table, user) {
  const existing = table.seats.find((s) => !s.isAi && s.userId === user.id);
  if (existing) return existing;
  const maxSeats = casinoStore.configs[table.gameKey]?.maxSeats || 8;
  if (table.seats.length >= maxSeats) {
    const aiIdx = table.seats.findIndex((s) => s.isAi);
    if (aiIdx >= 0) {
      table.seats.splice(aiIdx, 1);
    }
  }
  const seat = {
    seatIndex: table.seats.length,
    userId: user.id,
    name: user.fullName || user.email || "VIP Player",
    avatarCode: (user.fullName || "VP")
      .split(" ")
      .map((w) => w[0])
      .join("")
      .slice(0, 2)
      .toUpperCase(),
    isAi: false,
    netSessionProfit: 0,
    lastWin: 0,
  };
  table.seats.push(seat);
  return seat;
}

export function placeCasinoBetOnTable({ table, user, marketKey, stake, isAi = false }) {
  const game = CASINO_GAMES_MAP[table.gameKey];
  const cfg = casinoStore.configs[table.gameKey] || game;
  if (!game || cfg?.enabled === false) {
    throw new Error(`${table.gameName} is currently paused by Administrator.`);
  }
  if (table.phase !== "BETTING") {
    throw new Error("Betting window locked for current spin/deal. Next round starts in a few seconds!");
  }
  const validMarket = game.markets.find((m) => m.key === marketKey) || game.markets[0];
  if (!validMarket) {
    throw new Error("Invalid betting market selected.");
  }

  const numStake = Number(stake);
  if (!Number.isFinite(numStake) || numStake <= 0) {
    throw new Error("Invalid stake amount.");
  }

  let walletAfter = null;
  if (!isAi) {
    const ctrl = getCasinoPlayerControl(user.id);
    if (ctrl.isBannedFromCasino) {
      throw new Error("Your account casino privileges are restricted by Administrator.");
    }
    const minS = Number(cfg.minStake || 100);
    const maxS = ctrl.customMaxStake ? Math.min(Number(cfg.maxStake || 250000), Number(ctrl.customMaxStake)) : Number(cfg.maxStake || 250000);
    if (numStake < minS) throw new Error(`Minimum stake for ${game.name} is ₦${minS.toLocaleString()}.`);
    if (numStake > maxS) throw new Error(`Maximum stake allowed is ₦${maxS.toLocaleString()}.`);

    const debit = recordWalletTransaction({
      userId: user.id,
      type: "CASINO_STAKE",
      walletBucket: "MAIN",
      delta: -numStake,
      gateway: "INTERNAL",
      metadata: {
        tableId: table.id,
        gameKey: table.gameKey,
        marketKey: validMarket.key,
        roundNumber: table.roundNumber,
      },
    });
    walletAfter = debit.wallet;
    seatUserInCasinoTable(table, user);
  }

  const bet = {
    id: `cbet_${crypto.randomBytes(5).toString("hex")}`,
    userId: user.id,
    playerName: isAi ? user.name : user.fullName || "VIP Player",
    isAi,
    marketKey: validMarket.key,
    marketLabel: validMarket.shortLabel || validMarket.label,
    stake: Number(numStake.toFixed(2)),
    cashedOutMult: null,
    status: "ACTIVE",
    payout: 0,
    createdAt: new Date().toISOString(),
  };

  table.bets.push(bet);
  broadcastCasinoLobbyAndRoom(table, "ROOM_STATE");
  return { bet, wallet: walletAfter };
}

export function handleCasinoInteractiveAction({ table, user, action, payload = {} }) {
  if (table.family === "BLACKJACK") {
    if (table.phase !== "BETTING" && table.phase !== "RESOLVING") {
      throw new Error("Round already settled.");
    }
    const hasBet = table.bets.some((b) => !b.isAi && b.userId === user.id && b.marketKey === "MAIN_HAND");
    if (!hasBet) {
      throw new Error("Place a Main Hand bet first to Hit, Stand, or Double.");
    }
    if (!table.preState.playerHandsByUser) table.preState.playerHandsByUser = {};
    if (!table.preState.playerHandsByUser[user.id]) {
      table.preState.playerHandsByUser[user.id] = {
        cards: [...(table.preState.playerBaseCards || [])],
        stood: false,
        doubled: false,
      };
    }
    const hand = table.preState.playerHandsByUser[user.id];
    if (hand.stood || handTotalBJ(hand.cards) > 21) {
      throw new Error("Your Blackjack hand is already locked.");
    }

    if (action === "HIT") {
      const nextCard = table.preState.deck?.pop();
      if (nextCard) hand.cards.push(nextCard);
      if (handTotalBJ(hand.cards) >= 21) hand.stood = true;
    } else if (action === "STAND") {
      hand.stood = true;
    } else if (action === "DOUBLE") {
      const mainBet = table.bets.find((b) => !b.isAi && b.userId === user.id && b.marketKey === "MAIN_HAND");
      if (!mainBet) throw new Error("Main hand bet missing.");
      recordWalletTransaction({
        userId: user.id,
        type: "CASINO_DOUBLE",
        walletBucket: "MAIN",
        delta: -mainBet.stake,
        gateway: "INTERNAL",
        metadata: { tableId: table.id, roundNumber: table.roundNumber },
      });
      mainBet.stake = Number((mainBet.stake * 2).toFixed(2));
      hand.doubled = true;
      const nextCard = table.preState.deck?.pop();
      if (nextCard) hand.cards.push(nextCard);
      hand.stood = true;
    }

    broadcastCasinoLobbyAndRoom(table, "ROOM_STATE");
    return {
      playerCards: hand.cards,
      playerTotal: handTotalBJ(hand.cards),
      stood: hand.stood,
      wallet: getWallet(user.id),
    };
  }

  if (table.family === "CRASH") {
    if (table.phase !== "RESOLVING") {
      throw new Error("Cash out is available while the multiplier is climbing live!");
    }
    const crashTarget = Number(table.preState?.hiddenCrashPoint || 1.5);
    const liveMult = Number(table.currentMultiplier || 1.0);
    if (liveMult >= crashTarget) {
      throw new Error("Crashed before cashout registered!");
    }
    const activeHumanBets = table.bets.filter(
      (b) => !b.isAi && b.userId === user.id && !b.cashedOutMult
    );
    if (activeHumanBets.length === 0) {
      throw new Error("No open bet to cash out in this flight.");
    }
    for (const b of activeHumanBets) {
      b.cashedOutMult = liveMult;
    }
    broadcastCasinoLobbyAndRoom(table, "ROOM_STATE");
    return { cashedOutMult: liveMult, wallet: getWallet(user.id) };
  }

  throw new Error(`Interactive action '${action}' is not active on ${table.gameName}.`);
}

export function settleCasinoTable(table, forcedByAdmin = false) {
  if (table.phase === "SETTLED") return null;
  const game = CASINO_GAMES_MAP[table.gameKey];
  const cfg = casinoStore.configs[table.gameKey] || game;
  const dec = casinoStore.decisions[table.gameKey] || null;

  const { outcome, evaluations } = resolveCasinoRound({
    game,
    config: cfg,
    seed: `${table.roundSeed}:${table.roundNumber}`,
    activeBets: table.bets,
    preState: table.preState || {},
    decisionControl: dec,
  });

  if (dec && dec.oneShotOnly && dec.mode !== "FAIR_RNG") {
    dec.mode = "FAIR_RNG";
    dec.forcedMarketWin = null;
    dec.forcedExactValue = null;
  }

  if (table.family === "CRASH" && outcome?.crashPoint) {
    table.currentMultiplier = outcome.crashPoint;
  }

  const evalMap = Object.fromEntries(evaluations.map((e) => [e.betId, e]));
  let totalStaked = 0;
  let totalPaid = 0;

  for (const bet of table.bets) {
    totalStaked += bet.stake;
    const ev = evalMap[bet.id] || { won: false, multiplier: 0 };
    const payout = ev.won ? Number((bet.stake * ev.multiplier).toFixed(2)) : 0;
    bet.status = ev.won ? "WON" : "LOST";
    bet.payout = payout;
    bet.multiplier = ev.multiplier;
    totalPaid += payout;

    const seat = table.seats.find((s) => s.userId === bet.userId);
    if (seat) {
      seat.lastWin = payout;
      seat.netSessionProfit = Number((seat.netSessionProfit + payout - bet.stake).toFixed(2));
    }

    if (!bet.isAi) {
      if (payout > 0) {
        const rewardCoins = Math.max(
          2,
          Math.round((bet.stake / 1000) * Number(cfg?.adscoinPer1000 || 16))
        );
        recordWalletTransaction({
          userId: bet.userId,
          type: "CASINO_PAYOUT",
          walletBucket: "MAIN",
          delta: payout,
          gateway: "INTERNAL",
          metadata: {
            tableId: table.id,
            gameKey: table.gameKey,
            gameName: game.name,
            roundNumber: table.roundNumber,
            multiplier: ev.multiplier,
            outcomeSummary: outcome.summary,
          },
        });
        recordWalletTransaction({
          userId: bet.userId,
          type: "ADSCOIN_REWARD",
          walletBucket: "ADSCOIN",
          delta: rewardCoins,
          gateway: "INTERNAL",
          metadata: { source: "MULTIPLAYER_CASINO", gameKey: table.gameKey },
        });
        pushNotification({
          category: "CASINO_WIN",
          title: `${game.name} Win!`,
          message: `${bet.playerName} won ₦${payout.toLocaleString()} (${ev.multiplier}x) — ${outcome.summary}`,
          severity: "success",
        });
      } else {
        // Check VIP cashback
        const ctrl = getCasinoPlayerControl(bet.userId);
        if (ctrl.vipCashbackPct > 0) {
          const cashback = Number(((bet.stake * ctrl.vipCashbackPct) / 100).toFixed(2));
          if (cashback >= 5) {
            recordWalletTransaction({
              userId: bet.userId,
              type: "CASINO_VIP_CASHBACK",
              walletBucket: "MAIN",
              delta: cashback,
              gateway: "INTERNAL",
              metadata: { gameKey: table.gameKey, cashbackPct: ctrl.vipCashbackPct },
            });
          }
        }
      }

      // Mirror to global instantGamesHistory so unified My Bets reflects casino play
      if (Array.isArray(adsgamonStore.instantGamesHistory)) {
        adsgamonStore.instantGamesHistory.unshift({
          id: `cas_hist_${bet.id}`,
          gameKey: table.gameKey,
          gameName: game.name,
          userId: bet.userId,
          playerName: bet.playerName,
          stake: bet.stake,
          payout,
          multiplier: ev.multiplier,
          won: ev.won,
          summary: `${bet.marketLabel}: ${outcome.summary}`,
          provableHash: table.roundSeedHash,
          createdAt: new Date().toISOString(),
        });
        if (adsgamonStore.instantGamesHistory.length > 220) {
          adsgamonStore.instantGamesHistory = adsgamonStore.instantGamesHistory.slice(0, 220);
        }
        persistNow();
      }
    }
  }

  // Settle any spectator bets on seated winners
  const openSpecs = casinoStore.spectatorBets.filter(
    (sb) => sb.tableId === table.id && sb.roundNumber === table.roundNumber && sb.status === "OPEN"
  );
  if (openSpecs.length > 0) {
    const topSeat = [...table.seats].sort((a, b) => b.lastWin - a.lastWin)[0];
    for (const sb of openSpecs) {
      const won = topSeat && sb.backedUserId === topSeat.userId && topSeat.lastWin > 0;
      sb.status = won ? "WON" : "LOST";
      sb.settledPayout = won ? Number((sb.stake * sb.odds).toFixed(2)) : 0;
      if (won) {
        recordWalletTransaction({
          userId: sb.bettorUserId,
          type: "CASINO_SPECTATOR_WIN",
          walletBucket: "MAIN",
          delta: sb.settledPayout,
          gateway: "INTERNAL",
          metadata: { tableId: table.id, backedUserId: sb.backedUserId },
        });
      }
    }
  }

  const ledgerEntry = {
    id: `cas_rnd_${crypto.randomBytes(5).toString("hex")}`,
    tableId: table.id,
    gameKey: table.gameKey,
    gameName: game.name,
    category: game.category,
    roundNumber: table.roundNumber,
    betsCount: table.bets.length,
    humanBetsCount: table.bets.filter((b) => !b.isAi).length,
    totalStaked: Number(totalStaked.toFixed(2)),
    totalPaid: Number(totalPaid.toFixed(2)),
    houseNet: Number((totalStaked - totalPaid).toFixed(2)),
    outcomeSummary: outcome.summary,
    provableHash: table.roundSeedHash,
    forcedByAdmin,
    createdAt: new Date().toISOString(),
  };

  if (table.bets.length > 0) {
    casinoStore.roundLedger.unshift(ledgerEntry);
    if (casinoStore.roundLedger.length > 350) {
      casinoStore.roundLedger = casinoStore.roundLedger.slice(0, 350);
    }
  }

  table.lastOutcome = outcome;
  table.recentOutcomes.unshift({
    roundNumber: table.roundNumber,
    summary: outcome.summary,
    color: outcome.color || outcome.winner || outcome.sector || null,
    crashPoint: outcome.crashPoint || null,
    settledAt: new Date().toISOString(),
  });
  if (table.recentOutcomes.length > 16) {
    table.recentOutcomes = table.recentOutcomes.slice(0, 16);
  }

  const waitSec = cfg?.roomMode === "OPEN_FREE_PLAY" ? 6 : Math.max(15, Number(cfg?.waitDurationSec ?? 300));
  table.phase = "SETTLED";
  table.phaseStartedAt = Date.now();
  table.phaseEndsAt = Date.now() + waitSec * 1000;
  schedulePersistCasino();

  broadcastCasinoLobbyAndRoom(table, "ROUND_SETTLED", { ledgerEntry });
  return ledgerEntry;
}

export function startNextCasinoRound(table) {
  const game = CASINO_GAMES_MAP[table.gameKey];
  const cfg = casinoStore.configs[table.gameKey] || game;
  const now = Date.now();
  const roundSeed = crypto.randomBytes(16).toString("hex");
  const playSec = Math.max(30, Number(cfg?.playDurationSec ?? cfg?.roundDurationSec ?? 240));
  table.roundNumber += 1;
  table.roundSeed = roundSeed;
  table.roundSeedHash = crypto.createHash("sha256").update(roundSeed).digest("hex");
  table.phase = "BETTING";
  table.phaseStartedAt = now;
  table.phaseEndsAt = now + playSec * 1000;
  table.bets = [];
  table.currentMultiplier = 1.0;
  table.preState = prepareRoundStartState(game, roundSeed);
  broadcastCasinoLobbyAndRoom(table, "ROOM_STATE");
}

export function voidAndRefundCasinoTable(table, actor = "ADMIN") {
  let refunded = 0;
  for (const bet of table.bets) {
    if (!bet.isAi && bet.status === "ACTIVE") {
      recordWalletTransaction({
        userId: bet.userId,
        type: "CASINO_VOID_REFUND",
        walletBucket: "MAIN",
        delta: bet.stake,
        gateway: "INTERNAL",
        metadata: { tableId: table.id, roundNumber: table.roundNumber, actor },
      });
      bet.status = "VOID";
      refunded += bet.stake;
    }
  }
  appendCasinoAdminLog(`Voided & refunded ₦${refunded.toLocaleString()} on ${table.tableLabel}`, actor);
  startNextCasinoRound(table);
  persistCasinoNow();
  return { refunded };
}

function simulateAiWagerTick(table, now) {
  if (table.phase !== "BETTING") return;
  const aiSeats = table.seats.filter((s) => s.isAi);
  if (aiSeats.length === 0) return;
  const game = CASINO_GAMES_MAP[table.gameKey];
  if (!game || !game.markets.length) return;

  const lastAt = aiBetCooldown.get(table.id) || 0;
  if (now - lastAt < 3200) return;
  aiBetCooldown.set(table.id, now);

  // Pick 1 AI seat that hasn't bet yet in this round
  const unbetSeat = aiSeats.find((s) => !table.bets.some((b) => b.userId === s.userId));
  if (!unbetSeat) return;

  const market = game.markets[Math.floor(Math.random() * game.markets.length)];
  const minS = Number(casinoStore.configs[table.gameKey]?.minStake || 100);
  const stakeOptions = [minS, minS * 2, minS * 5, minS * 10, 2500, 5000].filter(
    (v) => v >= minS && v <= Number(casinoStore.configs[table.gameKey]?.maxStake || 250000)
  );
  const stake = stakeOptions[Math.floor(Math.random() * stakeOptions.length)] || minS;

  placeCasinoBetOnTable({
    table,
    user: unbetSeat,
    marketKey: market.key,
    stake,
    isAi: true,
  });
}

function pumpCasinoTables() {
  const now = Date.now();
  for (const table of casinoStore.tables) {
    if (table.phase === "PAUSED") continue;
    const cfg = casinoStore.configs[table.gameKey];
    if (cfg && (!cfg.enabled || cfg.roomMode === "PAUSED_MAINTENANCE")) continue;

    if (table.phase === "BETTING") {
      // Only actively pump AI wagers & transitions when table has human viewers or recent human activity
      simulateAiWagerTick(table, now);
      if (now >= table.phaseEndsAt) {
        table.phase = "RESOLVING";
        table.phaseStartedAt = now;
        if (table.family === "CRASH") {
          const dec = casinoStore.decisions[table.gameKey];
          if (dec && dec.mode !== "FAIR_RNG") {
            if (dec.forcedExactValue !== null && dec.forcedExactValue !== undefined && Number.isFinite(Number(dec.forcedExactValue))) {
              table.preState.hiddenCrashPoint = Number(Math.max(1.0, Math.min(100, Number(dec.forcedExactValue))).toFixed(2));
            } else if (dec.mode === "FAVOR_HOUSE") {
              table.preState.hiddenCrashPoint = 1.04;
            } else if (dec.mode === "FAVOR_PLAYER") {
              table.preState.hiddenCrashPoint = 3.25;
            }
          }
          const target = Number(table.preState?.hiddenCrashPoint || 1.85);
          const flightMs = Math.min(12000, Math.max(2200, Math.round(Math.log(Math.max(1.05, target)) * 4200)));
          table.phaseEndsAt = now + flightMs;
          table.currentMultiplier = 1.0;
        } else {
          table.phaseEndsAt = now + 2600;
        }
        broadcastCasinoLobbyAndRoom(table, "ROOM_STATE");
      }
    } else if (table.phase === "RESOLVING") {
      if (table.family === "CRASH") {
        const elapsed = Math.max(0, (now - table.phaseStartedAt) / 1000);
        const crashPoint = Number(table.preState?.hiddenCrashPoint || 1.85);
        const nextMult = Number(Math.min(crashPoint, Math.pow(Math.E, elapsed * 0.24)).toFixed(2));
        table.currentMultiplier = nextMult;
        if (nextMult >= crashPoint || now >= table.phaseEndsAt) {
          settleCasinoTable(table, false);
        } else {
          broadcastCasinoLobbyAndRoom(table, "ROUND_TICK");
        }
      } else if (now >= table.phaseEndsAt) {
        settleCasinoTable(table, false);
      }
    } else if (table.phase === "SETTLED") {
      if (now >= table.phaseEndsAt) {
        startNextCasinoRound(table);
      }
    }
  }
}

export function attachCasinoWebSocket(httpServer) {
  ensureAll36CasinoTablesSeeded();

  if (!casinoWss) {
    casinoWss = new WebSocketServer({ noServer: true });

    httpServer.on("upgrade", (req, socket, head) => {
      const reqUrl = req.url || "";
      if (!reqUrl.startsWith("/ws/adsgamon-casino")) return;

      casinoWss.handleUpgrade(req, socket, head, (ws) => {
        casinoWss.emit("connection", ws, req);
      });
    });

    casinoWss.on("connection", (ws, req) => {
      const parsed = new URL(req.url || "/ws/adsgamon-casino", "http://localhost");
      const token = parsed.searchParams.get("token") || "";
      const user = resolveCasinoUserFromToken(token);
      ws.userId = user.id;
      ws.subscribedLobby = true;
      ws.subscribedTableId = parsed.searchParams.get("tableId") || null;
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
          userId: user.id,
          tables: casinoStore.tables.map(sanitizeCasinoTableSummary),
        })
      );

      if (ws.subscribedTableId) {
        const tbl = casinoStore.tables.find((t) => t.id === ws.subscribedTableId);
        if (tbl) {
          ws.send(
            JSON.stringify({
              type: "ROOM_STATE",
              table: sanitizeCasinoTableForViewer(tbl, ws.userId),
            })
          );
        }
      }

      ws.on("message", (rawBuf) => {
        try {
          const msg = JSON.parse(rawBuf.toString());
          if (msg.type === "SUBSCRIBE_TABLE") {
            ws.subscribedTableId = msg.tableId || null;
            if (msg.token) {
              const u = resolveCasinoUserFromToken(msg.token);
              ws.userId = u?.id || ws.userId;
            }
            const tbl = casinoStore.tables.find((t) => t.id === ws.subscribedTableId);
            if (tbl) {
              ws.send(
                JSON.stringify({
                  type: "ROOM_STATE",
                  table: sanitizeCasinoTableForViewer(tbl, ws.userId),
                })
              );
            }
          } else if (msg.type === "SUBSCRIBE_LOBBY") {
            ws.subscribedLobby = true;
            ws.send(
              JSON.stringify({
                type: "LOBBY_UPDATE",
                tables: casinoStore.tables.map(sanitizeCasinoTableSummary),
              })
            );
          } else if (msg.type === "CHAT" && ws.subscribedTableId && msg.text) {
            const tbl = casinoStore.tables.find((t) => t.id === ws.subscribedTableId);
            const sender = adsgamonStore.users[ws.userId] || user;
            if (tbl) {
              tbl.chat.push({
                id: `cmsg_${crypto.randomBytes(3).toString("hex")}`,
                userId: sender.id,
                name: sender.fullName || "VIP Player",
                isAi: false,
                text: String(msg.text).slice(0, 180),
                createdAt: new Date().toISOString(),
              });
              if (tbl.chat.length > 40) tbl.chat = tbl.chat.slice(-40);
              broadcastCasinoLobbyAndRoom(tbl, "CHAT_MESSAGE");
            }
          } else if (msg.type === "PING") {
            ws.isAlive = true;
            ws.send(JSON.stringify({ type: "PONG", ts: Date.now() }));
          }
        } catch {
          // Ignore malformed client WS frames
        }
      });
    });

    casinoWss.on("close", () => {
      if (casinoHeartbeatTimer) {
        clearInterval(casinoHeartbeatTimer);
        casinoHeartbeatTimer = null;
      }
      if (casinoPumpTimer) {
        clearInterval(casinoPumpTimer);
        casinoPumpTimer = null;
      }
    });
  }

  if (!casinoHeartbeatTimer) {
    casinoHeartbeatTimer = setInterval(() => {
      if (!casinoWss) return;
      for (const client of casinoWss.clients) {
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

  if (!casinoPumpTimer) {
    casinoPumpTimer = setInterval(pumpCasinoTables, 450);
  }
  return casinoWss;
}
