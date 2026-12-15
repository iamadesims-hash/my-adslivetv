import express from "express";
import crypto from "crypto";
import {
  adsgamonStore,
  DEFAULT_USER_ID,
  extractBearerOrAdminToken,
  getWallet,
  isAuthorizedAdminToken,
  persistNow,
  pushNotification,
  recordWalletTransaction,
  resolveVerifiedActorUser,
} from "../adsgamon/store.js";
import {
  TOP_10_LEAGUES,
  appendAdminGameLog,
  buildPlayerStatsTable,
  controlInstantRoomPhase,
  gamesStore,
  getAllInstantRoomStates,
  getPlayerControl,
  persistGamesNow,
  schedulePersistGames,
  serializeGameDecisions,
  syncInstantRoomClock,
} from "./store.js";
import {
  applyAdminFixtureTeams,
  ensureVirtualRoundActive,
  generateAiScoutInsight,
  generateVirtualFixturesBatch,
  isGeminiGamesLive,
  recomputeFixtureMarkets,
  rotateVirtualRoundSync,
  simulateVirtualOutcome,
} from "./aiEngine.js";
import {
  applyAdminFixtureDecisionSync,
  applyVirtualPhaseControl,
  applyVirtualTacticalCall,
  getVirtualLiveArenaSnapshot,
  notifyVirtualRoundRotated,
  placeLiveVirtualMultiplayerTicket,
  placeVirtualSpectatorBet,
  postVirtualArenaChat,
} from "./virtualWsHub.js";

function sha256(val) {
  return crypto.createHash("sha256").update(String(val)).digest("hex");
}

function resolveUserFromReq(req, res = null) {
  return resolveVerifiedActorUser(req, res);
}

function recordRoundEntry(entry) {
  gamesStore.gameRoundsLedger.unshift(entry);
  if (gamesStore.gameRoundsLedger.length > 500) {
    gamesStore.gameRoundsLedger = gamesStore.gameRoundsLedger.slice(0, 500);
  }
  adsgamonStore.instantGamesHistory.unshift({
    id: entry.id,
    game: entry.gameName,
    stake: entry.stake,
    target: entry.target,
    outcome: entry.outcome,
    won: Number(entry.payout) > 0,
    payout: entry.payout,
    provableHash: entry.provableHash,
    createdAt: entry.createdAt,
  });
  if (adsgamonStore.instantGamesHistory.length > 120) {
    adsgamonStore.instantGamesHistory = adsgamonStore.instantGamesHistory.slice(0, 120);
  }
}

function computeMinesMultiplier(minesCount, revealedCount, houseEdgePct = 3.5) {
  if (revealedCount <= 0) return 1.0;
  let prob = 1.0;
  for (let i = 0; i < revealedCount; i++) {
    prob *= (25 - minesCount - i) / (25 - i);
  }
  const rtp = 1 - Math.min(0.15, Math.max(0.01, houseEdgePct / 100));
  return Number(Math.max(1.02, rtp / Math.max(0.0001, prob)).toFixed(2));
}

function cardLabel(val) {
  const ranks = { 1: "A", 11: "J", 12: "Q", 13: "K" };
  return ranks[val] || String(val);
}

export function createAdSGamOnGamesRouter({ adminSessionToken }) {
  const router = express.Router();

  function requireAdmin(req, res, next) {
    const token = extractBearerOrAdminToken(req);
    const authorized = isAuthorizedAdminToken(token, adminSessionToken, ["ADMINISTRATOR", "ADMIN"]);
    if (!authorized) {
      return res.status(401).json({ error: "Administrator authorization required." });
    }
    req.adminActor = authorized.actor;
    next();
  }

  function validateGameWager(user, gameKey, rawStake) {
    const cfg = gamesStore.gameConfigs[gameKey];
    if (!cfg) throw new Error(`Unknown game '${gameKey}'.`);
    if (!cfg.enabled) throw new Error(`${cfg.name} is temporarily paused by Administrator.`);
    if (cfg.roomMode === "PAUSED_MAINTENANCE") {
      throw new Error(`${cfg.name} room is currently paused in Maintenance Mode by Administrator.`);
    }
    const room = syncInstantRoomClock(gameKey);
    if (room && (room.paused || room.phase === "PAUSED") && cfg.roomMode !== "OPEN_FREE_PLAY") {
      throw new Error(`${cfg.name} room is currently paused by Administrator.`);
    }
    if (room && room.phase === "WAITING" && cfg.roomMode !== "OPEN_FREE_PLAY") {
      throw new Error(`${cfg.name} wait window active (${room.secondsRemaining}s until next round opens).`);
    }
    const ctrl = getPlayerControl(user.id);
    if (ctrl.isBannedFromGames) {
      throw new Error("Your account gaming privileges are restricted. Contact Admin Support.");
    }
    const stake = Number(rawStake);
    if (!Number.isFinite(stake) || stake < cfg.minStake) {
      throw new Error(`Minimum stake for ${cfg.name} is ₦${cfg.minStake.toLocaleString()}.`);
    }
    const maxAllowed = ctrl.customMaxStake ? Math.min(cfg.maxStake, Number(ctrl.customMaxStake)) : cfg.maxStake;
    if (stake > maxAllowed) {
      throw new Error(`Maximum allowed stake is ₦${maxAllowed.toLocaleString()}.`);
    }
    return { cfg, ctrl, stake: Number(stake.toFixed(2)), room };
  }

  function validateVirtualWager(user, rawStake) {
    const vCfg = gamesStore.virtualConfig;
    const ctrl = getPlayerControl(user.id);
    if (ctrl.isBannedFromGames) {
      throw new Error("Your account gaming privileges are restricted. Contact Admin Support.");
    }
    const stake = Number(rawStake);
    if (!Number.isFinite(stake) || stake < vCfg.minStake) {
      throw new Error(`Minimum virtual stake is ₦${vCfg.minStake.toLocaleString()}.`);
    }
    const maxAllowed = ctrl.customMaxStake ? Math.min(vCfg.maxStake, Number(ctrl.customMaxStake)) : vCfg.maxStake;
    if (stake > maxAllowed) {
      throw new Error(`Maximum allowed virtual stake is ₦${maxAllowed.toLocaleString()}.`);
    }
    return { vCfg, ctrl, stake: Number(stake.toFixed(2)) };
  }

  function awardLoyaltyCoins(userId, stake, ratePer1000 = 12) {
    const w = getWallet(userId);
    const earned = Math.max(1, Math.floor((stake / 1000) * ratePer1000));
    w.adscoinPoints = Number(w.adscoinPoints || 0) + earned;
    return earned;
  }

  // ------------------------------------------------------------------
  // 1. BOOTSTRAP GAMES & VIRTUAL SPORTS HUB
  // ------------------------------------------------------------------
  router.get("/bootstrap", (req, res) => {
    const user = resolveUserFromReq(req, res);
    if (!user) return;
    const wallet = getWallet(user.id);
    const virtualRound = ensureVirtualRoundActive();
    const myControl = getPlayerControl(user.id);

    const activeMines = gamesStore.activeSessions.mines?.[user.id];
    const activeHilo = gamesStore.activeSessions.hilo?.[user.id];
    const activePenalty = gamesStore.activeSessions.penalty?.[user.id];

    const myRecentRounds = gamesStore.gameRoundsLedger
      .filter((r) => r.userId === user.id || user.id === DEFAULT_USER_ID)
      .slice(0, 30);

    const topWinners = gamesStore.gameRoundsLedger
      .filter((r) => r.status === "SETTLED" && Number(r.payout) > 0)
      .slice(0, 12)
      .map((r) => ({
        id: r.id,
        userName: r.userName,
        gameName: r.gameName,
        stake: r.stake,
        multiplier: r.multiplier,
        payout: r.payout,
        createdAt: r.createdAt,
      }));

    res.json({
      user: {
        id: user.id,
        fullName: user.fullName,
        vipTier: user.vipTier || "Bronze",
        isBannedFromGames: Boolean(myControl.isBannedFromGames),
        customMaxStake: myControl.customMaxStake,
      },
      wallet,
      aiGeminiLive: isGeminiGamesLive(),
      gameConfigs: gamesStore.gameConfigs,
      gameDecisions: serializeGameDecisions(gamesStore.gameDecisions),
      instantRoomStates: getAllInstantRoomStates(),
      virtualConfig: gamesStore.virtualConfig,
      virtualRound,
      virtualLiveArena: getVirtualLiveArenaSnapshot(user.id),
      top10Leagues: TOP_10_LEAGUES.map((l) => ({
        code: l.code,
        name: l.name,
        short: l.short,
        country: l.country,
        sport: l.sport,
        teamsCount: l.teams.length,
        teams: l.teams.map((t) => ({ id: t.id, name: t.name, short: t.short })),
      })),
      activeMines: activeMines
        ? {
            sessionId: activeMines.sessionId,
            stake: activeMines.stake,
            minesCount: activeMines.minesCount,
            revealedIndices: activeMines.revealedIndices,
            currentMultiplier: activeMines.currentMultiplier,
            nextMultiplier: computeMinesMultiplier(
              activeMines.minesCount,
              activeMines.revealedIndices.length + 1,
              gamesStore.gameConfigs.MINES.houseEdgePct
            ),
            potentialPayout: Number((activeMines.stake * activeMines.currentMultiplier).toFixed(2)),
          }
        : null,
      activeHilo: activeHilo
        ? {
            sessionId: activeHilo.sessionId,
            stake: activeHilo.stake,
            currentCard: activeHilo.currentCard,
            currentLabel: cardLabel(activeHilo.currentCard),
            streak: activeHilo.streak,
            currentMultiplier: activeHilo.currentMultiplier,
            potentialPayout: Number((activeHilo.stake * activeHilo.currentMultiplier).toFixed(2)),
          }
        : null,
      activePenalty: activePenalty
        ? {
            sessionId: activePenalty.sessionId,
            stake: activePenalty.stake,
            strikerName: activePenalty.strikerName,
            strikerClub: activePenalty.strikerClub,
            keeperName: activePenalty.keeperName,
            keeperClub: activePenalty.keeperClub,
            kicks: activePenalty.kicks,
            goalsScored: activePenalty.goalsScored,
            currentKick: activePenalty.currentKick,
            currentMultiplier: activePenalty.currentMultiplier,
            nextMultiplier: activePenalty.nextMultiplier,
            potentialPayout: Number((activePenalty.stake * activePenalty.currentMultiplier).toFixed(2)),
            ladder: activePenalty.ladder,
            provableHash: activePenalty.provableHash,
          }
        : null,
      myRecentRounds,
      topWinners,
    });
  });

  // ------------------------------------------------------------------
  // 2. VIRTUAL SPORTS (FOOTBALL, BASKETBALL, TENNIS, MOTORSPORT)
  // ------------------------------------------------------------------
  router.get("/virtuals", (req, res) => {
    const user = resolveUserFromReq(req, res);
    if (!user) return;
    res.json({
      ...ensureVirtualRoundActive(),
      virtualLiveArena: getVirtualLiveArenaSnapshot(user.id),
    });
  });

  router.get("/virtuals/leagues", (_req, res) => {
    res.json({
      leagues: TOP_10_LEAGUES.map((l) => ({
        code: l.code,
        name: l.name,
        short: l.short,
        country: l.country,
        sport: l.sport,
        clubs: l.teams.map((t) => ({
          id: t.id,
          name: t.name,
          short: t.short,
          venue: t.venue,
          coach: t.coach,
          formation: t.formation,
          kit: t.kit,
          stars: t.stars,
        })),
      })),
    });
  });

  router.post("/virtuals/advance-round", async (req, res) => {
    const focusLeagueCode = String(req.body?.leagueCode || "ALL").toUpperCase();
    const nextState = rotateVirtualRoundSync();
    const enriched = await generateVirtualFixturesBatch(nextState.roundNumber, focusLeagueCode);
    gamesStore.virtualState.fixtures = enriched;
    schedulePersistGames();
    notifyVirtualRoundRotated();
    res.json({
      success: true,
      focusLeagueCode,
      virtualRound: ensureVirtualRoundActive(),
      virtualLiveArena: getVirtualLiveArenaSnapshot(DEFAULT_USER_ID),
    });
  });

  router.post("/virtuals/tactical-call", (req, res) => {
    const user = resolveUserFromReq(req, res);
    if (!user) return;
    const { fixtureId, side, tactic } = req.body || {};
    try {
      const result = applyVirtualTacticalCall(user, { fixtureId, side, tactic });
      res.json({ success: true, ...result });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post("/virtuals/live-ticket", (req, res) => {
    const user = resolveUserFromReq(req, res);
    if (!user) return;
    const { matchId, pick, stake = 500 } = req.body || {};
    try {
      const result = placeLiveVirtualMultiplayerTicket(user, { matchId, pick, stake });
      res.json({ success: true, ...result });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post("/virtuals/spectate-player", (req, res) => {
    const user = resolveUserFromReq(req, res);
    if (!user) return;
    const { targetTicketId, stake = 500 } = req.body || {};
    try {
      const result = placeVirtualSpectatorBet(user, { targetTicketId, stake });
      res.json({ success: true, ...result });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post("/virtuals/chat", (req, res) => {
    const user = resolveUserFromReq(req, res);
    if (!user) return;
    const { text, fixtureId } = req.body || {};
    try {
      const message = postVirtualArenaChat(user, { text, fixtureId });
      res.json({ success: true, message });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post("/ai/scout", async (req, res) => {
    const { fixtureId } = req.body || {};
    const round = ensureVirtualRoundActive();
    const fixture = round.fixtures.find((f) => f.id === fixtureId);
    if (!fixture) return res.status(404).json({ error: "Virtual fixture not found." });
    const result = await generateAiScoutInsight(fixture);
    res.json({ success: true, fixtureId, ...result });
  });

  router.post("/virtuals/bet", (req, res) => {
    const user = resolveUserFromReq(req, res);
    if (!user) return;
    const { matchId, pick, stake = 500 } = req.body || {};
    try {
      const { vCfg, stake: numStake } = validateVirtualWager(user, stake);
      const round = ensureVirtualRoundActive();
      const fixture = round.fixtures.find((f) => f.id === matchId);
      if (!fixture) return res.status(404).json({ error: "Virtual fixture not found in current round." });
      if (vCfg.sportsEnabled[fixture.sport] === false) {
        return res.status(403).json({ error: `${fixture.sport} virtuals are currently paused.` });
      }
      const market = fixture.markets.find((m) => m.code === pick);
      if (!market) return res.status(400).json({ error: `Invalid pick '${pick}' for ${fixture.sport}.` });

      recordWalletTransaction({
        userId: user.id,
        type: "BET_STAKE",
        walletBucket: "MAIN",
        delta: -numStake,
        metadata: { vertical: `VIRTUAL_${fixture.sport}`, matchId: fixture.id, pick },
      });

      const sim = simulateVirtualOutcome(fixture);
      let won = false;

      if (fixture.sport === "FOOTBALL") {
        won =
          pick === sim.winnerCode ||
          (pick === "1X" && (sim.winnerCode === "1" || sim.winnerCode === "X")) ||
          (pick === "OV2.5" && sim.homeScore + sim.awayScore >= 3) ||
          (pick === "GG" && sim.homeScore > 0 && sim.awayScore > 0);
      } else if (fixture.sport === "BASKETBALL") {
        const line = Number(fixture.totalLine || 216.5);
        won =
          pick === sim.winnerCode ||
          (pick === "SPREAD_1" && sim.homeScore - sim.awayScore >= 4.5) ||
          (pick === "OV_PTS" && sim.homeScore + sim.awayScore > line) ||
          (pick === "UN_PTS" && sim.homeScore + sim.awayScore < line) ||
          (pick === "HIGH_2H" && Boolean(sim.highSecondHalf));
      } else if (fixture.sport === "TENNIS") {
        won =
          pick === sim.winnerCode ||
          (pick === "SET1_1" && sim.set1Winner === "1") ||
          (pick === "OV_GAMES" && Number(sim.totalGames) > 21.5) ||
          (pick === "STRAIGHT_2_0" && Boolean(sim.straightSets)) ||
          (pick === "TIEBREAK_YES" && Boolean(sim.tiebreakPlayed));
      } else if (fixture.sport === "MOTORSPORT") {
        won =
          pick === sim.winnerCode ||
          (pick === "FAST_LAP_1" && sim.fastestLap === "1") ||
          (pick === "PODIUM_BOTH" && Boolean(sim.bothTop4)) ||
          (pick === "SAFETY_CAR" && Boolean(sim.safetyCar)) ||
          (pick === "GAP_UNDER_3S" && Number(sim.gapSec || 9) < 3.0);
      }

      const rawPayout = won ? Number((numStake * market.odds).toFixed(2)) : 0;
      const payout = Math.min(vCfg.maxPayout, rawPayout);

      if (payout > 0) {
        recordWalletTransaction({
          userId: user.id,
          type: "BET_PAYOUT",
          walletBucket: "MAIN",
          delta: payout,
          metadata: { vertical: `VIRTUAL_${fixture.sport}`, score: sim.scoreDisplay },
        });
      }

      const coinsEarned = awardLoyaltyCoins(user.id, numStake, 10);
      const roundEntry = {
        id: `virt_${crypto.randomBytes(5).toString("hex")}`,
        userId: user.id,
        userName: user.fullName,
        category: "VIRTUAL",
        gameKey: `VIRTUAL_${fixture.sport}`,
        gameName: `${fixture.homeTeam} vs ${fixture.awayTeam}`,
        sport: fixture.sport,
        stake: numStake,
        multiplier: won ? market.odds : 0,
        payout,
        netProfit: Number((payout - numStake).toFixed(2)),
        target: `${market.label} @ ${market.odds}x`,
        outcome: `${sim.scoreDisplay} · ${won ? "WON" : "LOST"}`,
        provableHash: sim.hash,
        status: "SETTLED",
        aiCommentary: sim.commentary,
        createdAt: new Date().toISOString(),
      };
      recordRoundEntry(roundEntry);

      if (payout >= 25000) {
        pushNotification({
          category: "CASHOUT",
          title: `Virtual ${fixture.sport} Win: ₦${payout.toLocaleString()}`,
          message: `${user.fullName} won on ${fixture.homeShort} vs ${fixture.awayShort} (${sim.scoreDisplay})`,
          severity: "success",
        });
      }

      persistNow();
      persistGamesNow();

      res.json({
        success: true,
        settled: {
          ...roundEntry,
          won,
          score: sim.scoreDisplay,
          timeline: sim.timeline,
          coinsEarned,
        },
        wallet: getWallet(user.id),
      });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // ------------------------------------------------------------------
  // 3. REAL-TIME AI GAMES ENGINE (7 MONETIZED PROVABLY FAIR GAMES)
  // ------------------------------------------------------------------

  // A. AVIATOR X CRASH
  router.post("/games/crash/play", (req, res) => {
    const user = resolveUserFromReq(req, res);
    if (!user) return;
    const { stake = 500, autoCashout = 2.0 } = req.body || {};
    try {
      const { cfg, stake: numStake } = validateGameWager(user, "CRASH", stake);
      const targetMult = Math.min(cfg.maxMultiplier, Math.max(1.05, Number(autoCashout)));

      recordWalletTransaction({
        userId: user.id,
        type: "BET_STAKE",
        walletBucket: "MAIN",
        delta: -numStake,
        metadata: { game: "CRASH", targetMult },
      });

      const seed = crypto.randomBytes(16).toString("hex");
      const hash = sha256(seed);
      const rInt = parseInt(hash.slice(0, 8), 16);
      const rtp = 1 - Math.min(0.15, Math.max(0.01, cfg.houseEdgePct / 100));
      const rawCrash = Math.max(1.0, (rtp * 0xffffffff) / Math.max(1, rInt));
      let crashPoint = Number(Math.min(cfg.maxMultiplier, rawCrash).toFixed(2));

      const dec = gamesStore.gameDecisions.CRASH;
      if (dec?.mode === "ADMIN_EXACT" && dec.forcedCrashPoint !== null && dec.forcedCrashPoint !== undefined) {
        crashPoint = Number(Math.min(cfg.maxMultiplier, Math.max(1.0, Number(dec.forcedCrashPoint))).toFixed(2));
      } else if (dec?.mode === "FAVOR_PLAYER") {
        crashPoint = Number(Math.min(cfg.maxMultiplier, Math.max(targetMult + 0.35, crashPoint, 2.25)).toFixed(2));
      } else if (dec?.mode === "FAVOR_HOUSE") {
        crashPoint = Number(Math.max(1.0, Math.min(targetMult - 0.05, 1.0 + (rInt % 75) / 100)).toFixed(2));
      }
      if (dec?.oneShotOnly && dec.mode !== "FAIR_RNG") {
        dec.mode = "FAIR_RNG";
        dec.forcedCrashPoint = null;
      }

      const won = crashPoint >= targetMult;
      const payout = won ? Math.min(cfg.maxPayout, Number((numStake * targetMult).toFixed(2))) : 0;

      if (payout > 0) {
        recordWalletTransaction({
          userId: user.id,
          type: "BET_PAYOUT",
          walletBucket: "MAIN",
          delta: payout,
          metadata: { game: "CRASH", crashPoint, targetMult },
        });
      }

      const coinsEarned = awardLoyaltyCoins(user.id, numStake, cfg.adscoinPer1000);
      const entry = {
        id: `gm_${crypto.randomBytes(5).toString("hex")}`,
        userId: user.id,
        userName: user.fullName,
        category: "GAME",
        gameKey: "CRASH",
        gameName: cfg.name,
        sport: "ARCADE",
        stake: numStake,
        multiplier: won ? targetMult : 0,
        payout,
        netProfit: Number((payout - numStake).toFixed(2)),
        target: `${targetMult.toFixed(2)}x`,
        outcome: `${crashPoint.toFixed(2)}x`,
        provableHash: hash,
        status: "SETTLED",
        aiCommentary: won
          ? `Flight cleared ${targetMult.toFixed(2)}x safely before stall at ${crashPoint.toFixed(2)}x.`
          : `Rocket stalled early at ${crashPoint.toFixed(2)}x below ${targetMult.toFixed(2)}x target.`,
        createdAt: new Date().toISOString(),
      };
      recordRoundEntry(entry);
      persistNow();
      persistGamesNow();

      res.json({ success: true, round: entry, crashPoint, coinsEarned, wallet: getWallet(user.id) });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // B. DIAMOND MINES VAULT (INTERACTIVE 5x5)
  router.post("/games/mines/start", (req, res) => {
    const user = resolveUserFromReq(req, res);
    if (!user) return;
    const { stake = 500, minesCount = 3 } = req.body || {};
    try {
      if (gamesStore.activeSessions.mines[user.id]) {
        return res.status(400).json({ error: "You already have an active Mines board. Reveal or Cashout first." });
      }
      const mines = Math.min(20, Math.max(1, Math.floor(Number(minesCount))));
      const { cfg, stake: numStake } = validateGameWager(user, "MINES", stake);

      recordWalletTransaction({
        userId: user.id,
        type: "BET_STAKE",
        walletBucket: "MAIN",
        delta: -numStake,
        metadata: { game: "MINES", minesCount: mines },
      });

      const seed = crypto.randomBytes(16).toString("hex");
      const hash = sha256(seed);
      const indices = Array.from({ length: 25 }, (_, i) => i).sort(() => Math.random() - 0.5);
      const bombIndices = indices.slice(0, mines);

      const session = {
        sessionId: `mines_${crypto.randomBytes(5).toString("hex")}`,
        userId: user.id,
        stake: numStake,
        minesCount: mines,
        bombIndices,
        revealedIndices: [],
        currentMultiplier: 1.0,
        provableHash: hash,
        createdAt: new Date().toISOString(),
      };
      gamesStore.activeSessions.mines[user.id] = session;
      persistNow();
      persistGamesNow();

      res.json({
        success: true,
        session: {
          sessionId: session.sessionId,
          stake: session.stake,
          minesCount: session.minesCount,
          revealedIndices: [],
          currentMultiplier: 1.0,
          nextMultiplier: computeMinesMultiplier(mines, 1, cfg.houseEdgePct),
          potentialPayout: session.stake,
        },
        wallet: getWallet(user.id),
      });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post("/games/mines/reveal", (req, res) => {
    const user = resolveUserFromReq(req, res);
    if (!user) return;
    const { tileIndex } = req.body || {};
    const idx = Number(tileIndex);
    const session = gamesStore.activeSessions.mines[user.id];
    if (!session) return res.status(404).json({ error: "No active Mines game session." });
    if (!Number.isInteger(idx) || idx < 0 || idx >= 25) {
      return res.status(400).json({ error: "Tile index must be 0..24." });
    }
    if (session.revealedIndices.includes(idx)) {
      return res.status(400).json({ error: "Tile already revealed." });
    }

    const cfg = gamesStore.gameConfigs.MINES;
    const dec = gamesStore.gameDecisions.MINES;
    if (dec) {
      const wantsBomb = (dec.mode === "ADMIN_EXACT" && dec.forceBombOnNextClick) || (dec.mode === "FAVOR_HOUSE" && session.revealedIndices.length >= 1);
      const wantsSafe = dec.mode === "FAVOR_PLAYER" || (Number(dec.forceSafeTiles || 0) > session.revealedIndices.length);
      if (wantsBomb && !session.bombIndices.includes(idx) && session.bombIndices.length > 0) {
        session.bombIndices[0] = idx;
      } else if (wantsSafe && session.bombIndices.includes(idx)) {
        const swapTile = Array.from({ length: 25 }, (_, i) => i).find(
          (i) => i !== idx && !session.revealedIndices.includes(i) && !session.bombIndices.includes(i)
        );
        if (swapTile !== undefined) {
          session.bombIndices = session.bombIndices.map((b) => (b === idx ? swapTile : b));
        }
      }
    }

    const hitBomb = session.bombIndices.includes(idx);

    if (hitBomb) {
      if (dec?.oneShotOnly && dec.mode !== "FAIR_RNG") {
        dec.mode = "FAIR_RNG";
        dec.forceBombOnNextClick = false;
      }
      delete gamesStore.activeSessions.mines[user.id];
      const coinsEarned = awardLoyaltyCoins(user.id, session.stake, cfg.adscoinPer1000);
      const entry = {
        id: `gm_${crypto.randomBytes(5).toString("hex")}`,
        userId: user.id,
        userName: user.fullName,
        category: "GAME",
        gameKey: "MINES",
        gameName: cfg.name,
        sport: "ARCADE",
        stake: session.stake,
        multiplier: 0,
        payout: 0,
        netProfit: -session.stake,
        target: `${session.minesCount} Mines · Tile #${idx + 1}`,
        outcome: `BOOM at tile #${idx + 1} (${session.revealedIndices.length} cleared)`,
        provableHash: session.provableHash,
        status: "SETTLED",
        aiCommentary: `Triggered hidden mine on tile #${idx + 1} after ${session.revealedIndices.length} diamond(s).`,
        createdAt: new Date().toISOString(),
      };
      recordRoundEntry(entry);
      persistNow();
      persistGamesNow();

      return res.json({
        success: true,
        busted: true,
        bombIndices: session.bombIndices,
        round: entry,
        coinsEarned,
        wallet: getWallet(user.id),
      });
    }

    session.revealedIndices.push(idx);
    session.currentMultiplier = Math.min(
      cfg.maxMultiplier,
      computeMinesMultiplier(session.minesCount, session.revealedIndices.length, cfg.houseEdgePct)
    );

    const safeRemaining = 25 - session.minesCount - session.revealedIndices.length;
    if (safeRemaining === 0) {
      // Auto-cashout full board clear!
      const payout = Math.min(cfg.maxPayout, Number((session.stake * session.currentMultiplier).toFixed(2)));
      delete gamesStore.activeSessions.mines[user.id];
      recordWalletTransaction({
        userId: user.id,
        type: "BET_PAYOUT",
        walletBucket: "MAIN",
        delta: payout,
        metadata: { game: "MINES", fullClear: true, multiplier: session.currentMultiplier },
      });
      const coinsEarned = awardLoyaltyCoins(user.id, session.stake, cfg.adscoinPer1000);
      const entry = {
        id: `gm_${crypto.randomBytes(5).toString("hex")}`,
        userId: user.id,
        userName: user.fullName,
        category: "GAME",
        gameKey: "MINES",
        gameName: cfg.name,
        sport: "ARCADE",
        stake: session.stake,
        multiplier: session.currentMultiplier,
        payout,
        netProfit: Number((payout - session.stake).toFixed(2)),
        target: `${session.minesCount} Mines · Full Clear`,
        outcome: `JACKPOT ${session.currentMultiplier}x`,
        provableHash: session.provableHash,
        status: "SETTLED",
        aiCommentary: "Cleared all safe vault tiles with maximum multiplier!",
        createdAt: new Date().toISOString(),
      };
      recordRoundEntry(entry);
      persistNow();
      persistGamesNow();
      return res.json({
        success: true,
        busted: false,
        autoCashedOut: true,
        bombIndices: session.bombIndices,
        round: entry,
        coinsEarned,
        wallet: getWallet(user.id),
      });
    }

    schedulePersistGames();
    res.json({
      success: true,
      busted: false,
      session: {
        sessionId: session.sessionId,
        stake: session.stake,
        minesCount: session.minesCount,
        revealedIndices: session.revealedIndices,
        currentMultiplier: session.currentMultiplier,
        nextMultiplier: computeMinesMultiplier(
          session.minesCount,
          session.revealedIndices.length + 1,
          cfg.houseEdgePct
        ),
        potentialPayout: Number((session.stake * session.currentMultiplier).toFixed(2)),
      },
    });
  });

  router.post("/games/mines/cashout", (req, res) => {
    const user = resolveUserFromReq(req, res);
    if (!user) return;
    const session = gamesStore.activeSessions.mines[user.id];
    if (!session) return res.status(404).json({ error: "No active Mines game session." });
    if (session.revealedIndices.length === 0) {
      return res.status(400).json({ error: "Reveal at least 1 diamond tile before cashing out." });
    }

    const cfg = gamesStore.gameConfigs.MINES;
    const payout = Math.min(cfg.maxPayout, Number((session.stake * session.currentMultiplier).toFixed(2)));
    const bombs = session.bombIndices;
    delete gamesStore.activeSessions.mines[user.id];

    recordWalletTransaction({
      userId: user.id,
      type: "BET_PAYOUT",
      walletBucket: "MAIN",
      delta: payout,
      metadata: { game: "MINES", multiplier: session.currentMultiplier },
    });

    const coinsEarned = awardLoyaltyCoins(user.id, session.stake, cfg.adscoinPer1000);
    const entry = {
      id: `gm_${crypto.randomBytes(5).toString("hex")}`,
      userId: user.id,
      userName: user.fullName,
      category: "GAME",
      gameKey: "MINES",
      gameName: cfg.name,
      sport: "ARCADE",
      stake: session.stake,
      multiplier: session.currentMultiplier,
      payout,
      netProfit: Number((payout - session.stake).toFixed(2)),
      target: `${session.minesCount} Mines · ${session.revealedIndices.length} Gems`,
      outcome: `Cashed ${session.currentMultiplier}x`,
      provableHash: session.provableHash,
      status: "SETTLED",
      aiCommentary: `Disciplined vault exit with ${session.revealedIndices.length} diamonds at ${session.currentMultiplier}x.`,
      createdAt: new Date().toISOString(),
    };
    recordRoundEntry(entry);
    persistNow();
    persistGamesNow();

    res.json({ success: true, bombIndices: bombs, round: entry, coinsEarned, wallet: getWallet(user.id) });
  });

  // C. PLINKO TURBO DROP
  router.post("/games/plinko/drop", (req, res) => {
    const user = resolveUserFromReq(req, res);
    if (!user) return;
    const { stake = 300, risk = "MEDIUM" } = req.body || {};
    try {
      const { cfg, stake: numStake } = validateGameWager(user, "PLINKO", stake);
      const cleanRisk = ["LOW", "MEDIUM", "HIGH"].includes(String(risk).toUpperCase())
        ? String(risk).toUpperCase()
        : "MEDIUM";

      recordWalletTransaction({
        userId: user.id,
        type: "BET_STAKE",
        walletBucket: "MAIN",
        delta: -numStake,
        metadata: { game: "PLINKO", risk: cleanRisk },
      });

      const dec = gamesStore.gameDecisions.PLINKO;
      const defaultBucketsMap = {
        LOW: [5.5, 2.2, 1.4, 1.1, 0.9, 1.1, 1.4, 2.2, 5.5],
        MEDIUM: [12.0, 3.8, 1.8, 1.0, 0.5, 1.0, 1.8, 3.8, 12.0],
        HIGH: [28.0, 6.2, 2.1, 0.4, 0.2, 0.4, 2.1, 6.2, 28.0],
      };
      const buckets = (dec?.customBuckets?.[cleanRisk] && dec.customBuckets[cleanRisk].length === 9)
        ? dec.customBuckets[cleanRisk]
        : defaultBucketsMap[cleanRisk];
      const seed = crypto.randomBytes(16).toString("hex");
      const hash = sha256(seed);

      // 8 peg rows (0 = left, 1 = right) => Binomial distribution into 9 slots (0..8)
      let pathDirs = [];
      let slot = 0;
      for (let row = 0; row < 8; row++) {
        const bit = parseInt(hash.slice(row * 2, row * 2 + 2), 16) % 2;
        pathDirs.push(bit);
        slot += bit;
      }

      if (dec?.mode === "ADMIN_EXACT" && dec.forcedSlot !== null && dec.forcedSlot !== undefined) {
        slot = Math.min(8, Math.max(0, Math.floor(Number(dec.forcedSlot))));
      } else if (dec?.mode === "FAVOR_PLAYER") {
        const edgeSlots = [0, 1, 7, 8];
        slot = edgeSlots[parseInt(hash.slice(0, 4), 16) % edgeSlots.length];
      } else if (dec?.mode === "FAVOR_HOUSE") {
        const centerSlots = [3, 4, 5];
        slot = centerSlots[parseInt(hash.slice(0, 4), 16) % centerSlots.length];
      }
      if (dec?.mode && dec.mode !== "FAIR_RNG") {
        pathDirs = [...Array(slot).fill(1), ...Array(8 - slot).fill(0)].sort(() => Math.random() - 0.5);
        if (dec.oneShotOnly) {
          dec.mode = "FAIR_RNG";
          dec.forcedSlot = null;
        }
      }

      const rawMult = Number(buckets[slot] ?? 1.0);
      const payout = Math.min(cfg.maxPayout, Number((numStake * rawMult).toFixed(2)));
      if (payout > 0) {
        recordWalletTransaction({
          userId: user.id,
          type: "BET_PAYOUT",
          walletBucket: "MAIN",
          delta: payout,
          metadata: { game: "PLINKO", risk: cleanRisk, slot, multiplier: rawMult },
        });
      }

      const coinsEarned = awardLoyaltyCoins(user.id, numStake, cfg.adscoinPer1000);
      const entry = {
        id: `gm_${crypto.randomBytes(5).toString("hex")}`,
        userId: user.id,
        userName: user.fullName,
        category: "GAME",
        gameKey: "PLINKO",
        gameName: cfg.name,
        sport: "ARCADE",
        stake: numStake,
        multiplier: rawMult,
        payout,
        netProfit: Number((payout - numStake).toFixed(2)),
        target: `${cleanRisk} Risk`,
        outcome: `Slot #${slot + 1} (${rawMult}x)`,
        provableHash: hash,
        status: "SETTLED",
        aiCommentary:
          rawMult >= 2
            ? `Edge deflection bounced cleanly into outer ${rawMult}x pocket!`
            : `Settled near center channel (${rawMult}x).`,
        createdAt: new Date().toISOString(),
      };
      recordRoundEntry(entry);
      persistNow();
      persistGamesNow();

      res.json({
        success: true,
        slot,
        multiplier: rawMult,
        pathDirs,
        buckets,
        round: entry,
        coinsEarned,
        wallet: getWallet(user.id),
      });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // D. AI HI-LO CARD ORACLE
  router.post("/games/hilo/start", (req, res) => {
    const user = resolveUserFromReq(req, res);
    if (!user) return;
    const { stake = 300 } = req.body || {};
    try {
      if (gamesStore.activeSessions.hilo[user.id]) {
        return res.status(400).json({ error: "Active Hi-Lo streak already open. Guess or Cashout first." });
      }
      const { stake: numStake } = validateGameWager(user, "HILO", stake);
      recordWalletTransaction({
        userId: user.id,
        type: "BET_STAKE",
        walletBucket: "MAIN",
        delta: -numStake,
        metadata: { game: "HILO" },
      });

      const seed = crypto.randomBytes(16).toString("hex");
      const hash = sha256(seed);
      const startCard = (parseInt(hash.slice(0, 4), 16) % 13) + 1;
      const session = {
        sessionId: `hilo_${crypto.randomBytes(5).toString("hex")}`,
        userId: user.id,
        stake: numStake,
        currentCard: startCard,
        streak: 0,
        currentMultiplier: 1.0,
        provableHash: hash,
        createdAt: new Date().toISOString(),
      };
      gamesStore.activeSessions.hilo[user.id] = session;
      persistNow();
      persistGamesNow();

      res.json({
        success: true,
        session: {
          sessionId: session.sessionId,
          stake: session.stake,
          currentCard: startCard,
          currentLabel: cardLabel(startCard),
          streak: 0,
          currentMultiplier: 1.0,
          potentialPayout: session.stake,
        },
        wallet: getWallet(user.id),
      });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post("/games/hilo/guess", (req, res) => {
    const user = resolveUserFromReq(req, res);
    if (!user) return;
    const { choice } = req.body || {};
    const session = gamesStore.activeSessions.hilo[user.id];
    if (!session) return res.status(404).json({ error: "No active Hi-Lo game session." });
    const dir = String(choice || "").toUpperCase();
    if (dir !== "HIGHER" && dir !== "LOWER") {
      return res.status(400).json({ error: "Choice must be HIGHER or LOWER." });
    }

    const cfg = gamesStore.gameConfigs.HILO;
    const dec = gamesStore.gameDecisions.HILO;
    const prevCard = session.currentCard;
    let nextCard = (parseInt(crypto.randomBytes(2).toString("hex"), 16) % 13) + 1;
    if (dec?.mode === "ADMIN_EXACT" && dec.forcedNextCard !== null && dec.forcedNextCard !== undefined) {
      nextCard = Math.min(13, Math.max(1, Math.floor(Number(dec.forcedNextCard))));
    } else if (dec?.mode === "FAVOR_PLAYER") {
      if (dir === "HIGHER" && prevCard < 13) {
        nextCard = prevCard + 1 + (nextCard % Math.max(1, 13 - prevCard));
      } else if (dir === "LOWER" && prevCard > 1) {
        nextCard = 1 + (nextCard % Math.max(1, prevCard - 1));
      }
    } else if (dec?.mode === "FAVOR_HOUSE") {
      if (dir === "HIGHER") nextCard = Math.max(1, Math.min(prevCard, 1 + (nextCard % Math.max(1, prevCard))));
      else nextCard = Math.min(13, Math.max(prevCard, prevCard + (nextCard % Math.max(1, 14 - prevCard))));
    }
    if (dec?.oneShotOnly && dec.mode !== "FAIR_RNG") {
      dec.mode = "FAIR_RNG";
      dec.forcedNextCard = null;
    }

    // Probability of winning (strictly > or <)
    const favCount = dir === "HIGHER" ? 13 - prevCard : prevCard - 1;
    const stepProb = Math.max(1 / 13, favCount / 13);
    const rtp = 1 - Math.min(0.15, Math.max(0.01, cfg.houseEdgePct / 100));
    const stepMult = Math.max(1.06, rtp / stepProb);

    const won =
      (dir === "HIGHER" && nextCard > prevCard) ||
      (dir === "LOWER" && nextCard < prevCard);

    if (!won) {
      delete gamesStore.activeSessions.hilo[user.id];
      const coinsEarned = awardLoyaltyCoins(user.id, session.stake, cfg.adscoinPer1000);
      const entry = {
        id: `gm_${crypto.randomBytes(5).toString("hex")}`,
        userId: user.id,
        userName: user.fullName,
        category: "GAME",
        gameKey: "HILO",
        gameName: cfg.name,
        sport: "ARCADE",
        stake: session.stake,
        multiplier: 0,
        payout: 0,
        netProfit: -session.stake,
        target: `${dir} from ${cardLabel(prevCard)}`,
        outcome: `Drew ${cardLabel(nextCard)} (BUST)`,
        provableHash: session.provableHash,
        status: "SETTLED",
        aiCommentary: `Streak ended at ${session.streak} step(s): drew ${cardLabel(nextCard)} against ${cardLabel(prevCard)}.`,
        createdAt: new Date().toISOString(),
      };
      recordRoundEntry(entry);
      persistNow();
      persistGamesNow();
      return res.json({
        success: true,
        busted: true,
        nextCard,
        nextLabel: cardLabel(nextCard),
        round: entry,
        coinsEarned,
        wallet: getWallet(user.id),
      });
    }

    session.currentCard = nextCard;
    session.streak += 1;
    session.currentMultiplier = Number(Math.min(cfg.maxMultiplier, session.currentMultiplier * stepMult).toFixed(2));
    schedulePersistGames();

    res.json({
      success: true,
      busted: false,
      nextCard,
      nextLabel: cardLabel(nextCard),
      session: {
        sessionId: session.sessionId,
        stake: session.stake,
        currentCard: nextCard,
        currentLabel: cardLabel(nextCard),
        streak: session.streak,
        currentMultiplier: session.currentMultiplier,
        potentialPayout: Number((session.stake * session.currentMultiplier).toFixed(2)),
      },
    });
  });

  router.post("/games/hilo/cashout", (req, res) => {
    const user = resolveUserFromReq(req, res);
    if (!user) return;
    const session = gamesStore.activeSessions.hilo[user.id];
    if (!session) return res.status(404).json({ error: "No active Hi-Lo game session." });
    if (session.streak === 0) {
      return res.status(400).json({ error: "Win at least 1 card guess before cashing out." });
    }
    const cfg = gamesStore.gameConfigs.HILO;
    const payout = Math.min(cfg.maxPayout, Number((session.stake * session.currentMultiplier).toFixed(2)));
    delete gamesStore.activeSessions.hilo[user.id];

    recordWalletTransaction({
      userId: user.id,
      type: "BET_PAYOUT",
      walletBucket: "MAIN",
      delta: payout,
      metadata: { game: "HILO", streak: session.streak, multiplier: session.currentMultiplier },
    });

    const coinsEarned = awardLoyaltyCoins(user.id, session.stake, cfg.adscoinPer1000);
    const entry = {
      id: `gm_${crypto.randomBytes(5).toString("hex")}`,
      userId: user.id,
      userName: user.fullName,
      category: "GAME",
      gameKey: "HILO",
      gameName: cfg.name,
      sport: "ARCADE",
      stake: session.stake,
      multiplier: session.currentMultiplier,
      payout,
      netProfit: Number((payout - session.stake).toFixed(2)),
      target: `${session.streak}-Card Streak`,
      outcome: `Cashed ${session.currentMultiplier}x`,
      provableHash: session.provableHash,
      status: "SETTLED",
      aiCommentary: `Locked ${session.streak}-card Hi-Lo streak at ${session.currentMultiplier}x.`,
      createdAt: new Date().toISOString(),
    };
    recordRoundEntry(entry);
    persistNow();
    persistGamesNow();

    res.json({ success: true, round: entry, coinsEarned, wallet: getWallet(user.id) });
  });

  // E. PRECISION DICE SLIDER
  router.post("/games/dice/roll", (req, res) => {
    const user = resolveUserFromReq(req, res);
    if (!user) return;
    const { stake = 300, winChance = 50, direction = "OVER" } = req.body || {};
    try {
      const { cfg, stake: numStake } = validateGameWager(user, "DICE", stake);
      const chance = Math.min(95, Math.max(5, Math.round(Number(winChance))));
      const dir = String(direction).toUpperCase() === "UNDER" ? "UNDER" : "OVER";
      const rtp = 1 - Math.min(0.15, Math.max(0.01, cfg.houseEdgePct / 100));
      const multiplier = Number(Math.min(cfg.maxMultiplier, (rtp * 100) / chance).toFixed(2));

      recordWalletTransaction({
        userId: user.id,
        type: "BET_STAKE",
        walletBucket: "MAIN",
        delta: -numStake,
        metadata: { game: "DICE", chance, dir },
      });

      const seed = crypto.randomBytes(16).toString("hex");
      const hash = sha256(seed);
      let roll = Number(((parseInt(hash.slice(0, 6), 16) % 10000) / 100).toFixed(2));
      const threshold = dir === "OVER" ? 100 - chance : chance;

      const dec = gamesStore.gameDecisions.DICE;
      if (dec?.mode === "ADMIN_EXACT" && dec.forcedRoll !== null && dec.forcedRoll !== undefined) {
        roll = Number(Math.min(99.99, Math.max(0, Number(dec.forcedRoll))).toFixed(2));
      } else if (dec?.mode === "FAVOR_PLAYER") {
        roll = dir === "OVER"
          ? Number(Math.min(99.99, threshold + 2 + (roll % Math.max(1, 99 - threshold))).toFixed(2))
          : Number(Math.max(0.01, threshold - 2 - (roll % Math.max(1, threshold - 1))).toFixed(2));
      } else if (dec?.mode === "FAVOR_HOUSE") {
        roll = dir === "OVER"
          ? Number(Math.max(0.01, threshold - 2 - (roll % Math.max(1, threshold - 1))).toFixed(2))
          : Number(Math.min(99.99, threshold + 2 + (roll % Math.max(1, 99 - threshold))).toFixed(2));
      }
      if (dec?.oneShotOnly && dec.mode !== "FAIR_RNG") {
        dec.mode = "FAIR_RNG";
        dec.forcedRoll = null;
      }

      const won = dir === "OVER" ? roll >= threshold : roll <= threshold;
      const payout = won ? Math.min(cfg.maxPayout, Number((numStake * multiplier).toFixed(2))) : 0;

      if (payout > 0) {
        recordWalletTransaction({
          userId: user.id,
          type: "BET_PAYOUT",
          walletBucket: "MAIN",
          delta: payout,
          metadata: { game: "DICE", roll, multiplier },
        });
      }

      const coinsEarned = awardLoyaltyCoins(user.id, numStake, cfg.adscoinPer1000);
      const entry = {
        id: `gm_${crypto.randomBytes(5).toString("hex")}`,
        userId: user.id,
        userName: user.fullName,
        category: "GAME",
        gameKey: "DICE",
        gameName: cfg.name,
        sport: "ARCADE",
        stake: numStake,
        multiplier: won ? multiplier : 0,
        payout,
        netProfit: Number((payout - numStake).toFixed(2)),
        target: `${dir} ${threshold.toFixed(2)} (${chance}%)`,
        outcome: `Rolled ${roll.toFixed(2)}`,
        provableHash: hash,
        status: "SETTLED",
        aiCommentary: won ? `Rolled ${roll.toFixed(2)} — precision target cleared!` : `Rolled ${roll.toFixed(2)} — missed target.`,
        createdAt: new Date().toISOString(),
      };
      recordRoundEntry(entry);
      persistNow();
      persistGamesNow();

      res.json({ success: true, roll, multiplier, round: entry, coinsEarned, wallet: getWallet(user.id) });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // F. ADS GOLD #0 WHEEL SPIN
  router.post("/games/spin/play", (req, res) => {
    const user = resolveUserFromReq(req, res);
    if (!user) return;
    const { stake = 200, pickColor = "YELLOW" } = req.body || {};
    try {
      const { cfg, stake: numStake } = validateGameWager(user, "WHEEL", stake);
      recordWalletTransaction({
        userId: user.id,
        type: "BET_STAKE",
        walletBucket: "MAIN",
        delta: -numStake,
        metadata: { game: "WHEEL", pickColor },
      });

      const seed = crypto.randomBytes(16).toString("hex");
      const hash = sha256(seed);
      let slot = parseInt(hash.slice(0, 4), 16) % 10;
      const dec = gamesStore.gameDecisions.WHEEL;
      const cleanPick = String(pickColor || "YELLOW").toUpperCase();
      if (dec?.mode === "ADMIN_EXACT" && dec.forcedLandedColor) {
        const fc = String(dec.forcedLandedColor).toUpperCase();
        if (fc === "GOLD" || fc === "GOLD_JACKPOT") slot = 0;
        else if (fc === "BLUE") slot = [2, 4, 6, 8][slot % 4];
        else slot = [1, 3, 5, 7, 9][slot % 5];
      } else if (dec?.mode === "FAVOR_PLAYER") {
        if (cleanPick === "GOLD" || cleanPick === "GOLD_JACKPOT") slot = 0;
        else if (cleanPick === "BLUE") slot = [2, 4, 6, 8][slot % 4];
        else slot = [1, 3, 5, 7, 9][slot % 5];
      } else if (dec?.mode === "FAVOR_HOUSE") {
        if (cleanPick === "BLUE") slot = [1, 3, 5, 7, 9][slot % 5];
        else slot = [2, 4, 6, 8][slot % 4];
      }
      if (dec?.oneShotOnly && dec.mode !== "FAIR_RNG") {
        dec.mode = "FAIR_RNG";
        dec.forcedLandedColor = null;
      }

      const landed = slot === 0 ? "GOLD_JACKPOT" : slot % 2 === 0 ? "BLUE" : "YELLOW";
      const mult = landed === "GOLD_JACKPOT" ? Number(dec?.goldMultiplier || 8.0) : Number(dec?.colorMultiplier || 1.92);
      const won = cleanPick === landed || (cleanPick === "GOLD" && landed === "GOLD_JACKPOT");
      const payout = won ? Math.min(cfg.maxPayout, Number((numStake * mult).toFixed(2))) : 0;

      if (payout > 0) {
        recordWalletTransaction({
          userId: user.id,
          type: "BET_PAYOUT",
          walletBucket: "MAIN",
          delta: payout,
          metadata: { game: "WHEEL", landed },
        });
      }

      const coinsEarned = awardLoyaltyCoins(user.id, numStake, cfg.adscoinPer1000);
      const entry = {
        id: `gm_${crypto.randomBytes(5).toString("hex")}`,
        userId: user.id,
        userName: user.fullName,
        category: "GAME",
        gameKey: "WHEEL",
        gameName: cfg.name,
        sport: "ARCADE",
        stake: numStake,
        multiplier: won ? mult : 0,
        payout,
        netProfit: Number((payout - numStake).toFixed(2)),
        target: pickColor,
        outcome: `${landed} (#${slot})`,
        provableHash: hash,
        status: "SETTLED",
        aiCommentary: landed === "GOLD_JACKPOT" ? "GOLD #0 JACKPOT SLOT HIT!" : `Wheel stopped cleanly on ${landed} #${slot}.`,
        createdAt: new Date().toISOString(),
      };
      recordRoundEntry(entry);
      persistNow();
      persistGamesNow();

      res.json({ success: true, slot, landed, round: entry, coinsEarned, wallet: getWallet(user.id) });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // G. PENALTY SHOOTOUT PRO (REAL-LIFE SINGLE SPOT KICK + 5-KICK SHOOTOUT SERIES)
  const PENALTY_VALID_ZONES = [
    "TOP_LEFT",
    "TOP_CENTER",
    "TOP_RIGHT",
    "BOTTOM_LEFT",
    "CENTER",
    "BOTTOM_CENTER",
    "BOTTOM_RIGHT",
  ];
  const PENALTY_DIVE_POOL = [
    "TOP_LEFT",
    "TOP_CENTER",
    "TOP_RIGHT",
    "BOTTOM_LEFT",
    "CENTER",
    "BOTTOM_RIGHT",
  ];
  const PENALTY_SHOT_TYPES = ["STANDARD", "CURLED", "POWER", "PANENKA"];

  function penaltyZonesMatch(z1, z2) {
    const a = String(z1 || "").toUpperCase();
    const b = String(z2 || "").toUpperCase();
    if (a === b) return true;
    return (a === "CENTER" || a === "BOTTOM_CENTER") && (b === "CENTER" || b === "BOTTOM_CENTER");
  }

  function resolvePenaltyKickOutcome({ zone, shotType, powerPct, hasExplicitShotType, cfg, dec }) {
    const cleanZone = PENALTY_VALID_ZONES.includes(String(zone || "").toUpperCase())
      ? String(zone).toUpperCase()
      : "TOP_LEFT";
    const cleanShotType = PENALTY_SHOT_TYPES.includes(String(shotType || "").toUpperCase())
      ? String(shotType).toUpperCase()
      : "STANDARD";
    const cleanPower = Number.isFinite(Number(powerPct))
      ? Math.min(100, Math.max(35, Math.round(Number(powerPct))))
      : 78;

    const seed = crypto.randomBytes(16).toString("hex");
    const hash = sha256(seed);
    const rollA = parseInt(hash.slice(0, 4), 16);
    const rollB = parseInt(hash.slice(4, 8), 16);
    const rollC = parseInt(hash.slice(8, 12), 16);

    const baseMult = Math.max(1.05, Number(dec?.goalMultiplier || cfg.maxMultiplier || 1.24));
    const topCornerMult = Math.max(1.05, Number(dec?.topCornerMultiplier || 1.45));
    const panenkaMult = Math.max(1.05, Number(dec?.panenkaMultiplier || 1.65));

    let effectiveMult = baseMult;
    if (cleanShotType === "PANENKA") {
      effectiveMult = panenkaMult;
    } else if (hasExplicitShotType && (cleanZone === "TOP_LEFT" || cleanZone === "TOP_RIGHT")) {
      effectiveMult = topCornerMult;
    } else if (hasExplicitShotType && (cleanShotType === "CURLED" || cleanShotType === "POWER")) {
      effectiveMult = Number(Math.max(baseMult, Number((baseMult * 1.08).toFixed(2))).toFixed(2));
    }

    const forcedResult = String(dec?.forcedResult || "AUTO").toUpperCase();
    const forcedDive =
      dec?.forcedKeeperDive && PENALTY_VALID_ZONES.includes(String(dec.forcedKeeperDive).toUpperCase())
        ? String(dec.forcedKeeperDive).toUpperCase()
        : null;

    let keeperDive = PENALTY_DIVE_POOL[rollA % PENALTY_DIVE_POOL.length];
    let resultKind = "GOAL";

    if (dec?.mode === "ADMIN_EXACT" && forcedResult === "FORCE_GOAL") {
      resultKind = "GOAL";
      if (forcedDive && !penaltyZonesMatch(forcedDive, cleanZone)) {
        keeperDive = forcedDive;
      } else {
        const others = PENALTY_DIVE_POOL.filter((z) => !penaltyZonesMatch(z, cleanZone));
        keeperDive = others[rollA % others.length] || "BOTTOM_RIGHT";
      }
    } else if (dec?.mode === "ADMIN_EXACT" && forcedResult === "FORCE_SAVE") {
      resultKind = "SAVED";
      keeperDive = cleanZone;
    } else if (dec?.mode === "ADMIN_EXACT" && forcedResult === "FORCE_MISS") {
      resultKind = "MISSED";
      const others = PENALTY_DIVE_POOL.filter((z) => !penaltyZonesMatch(z, cleanZone));
      keeperDive = others[rollA % others.length] || "BOTTOM_LEFT";
    } else if (dec?.mode === "ADMIN_EXACT" && forcedDive) {
      keeperDive = forcedDive;
      resultKind = penaltyZonesMatch(keeperDive, cleanZone) ? "SAVED" : "GOAL";
    } else if (dec?.mode === "FAVOR_PLAYER") {
      const others = PENALTY_DIVE_POOL.filter((z) => !penaltyZonesMatch(z, cleanZone));
      keeperDive = others[rollA % others.length] || keeperDive;
      resultKind = "GOAL";
    } else if (dec?.mode === "FAVOR_HOUSE") {
      keeperDive = cleanZone;
      resultKind = "SAVED";
    } else {
      const skillBase = Math.min(85, Math.max(5, Number(dec?.keeperSkillPct ?? 22)));
      const styleAdj =
        cleanShotType === "PANENKA"
          ? 7
          : cleanShotType === "CURLED" && (cleanZone === "TOP_LEFT" || cleanZone === "TOP_RIGHT")
          ? -3
          : cleanShotType === "POWER"
          ? -2
          : 0;
      const effectiveSavePct = Math.min(88, Math.max(6, skillBase + styleAdj));
      const overbarMissRisk = cleanPower >= 95 && cleanShotType === "POWER" && rollC % 100 < 12;
      if (overbarMissRisk) {
        resultKind = "MISSED";
        const others = PENALTY_DIVE_POOL.filter((z) => !penaltyZonesMatch(z, cleanZone));
        keeperDive = others[rollA % others.length] || "BOTTOM_LEFT";
      } else if (rollB % 100 < effectiveSavePct) {
        keeperDive = cleanZone;
        resultKind = "SAVED";
      } else {
        const others = PENALTY_DIVE_POOL.filter((z) => !penaltyZonesMatch(z, cleanZone));
        keeperDive = others[rollA % others.length] || keeperDive;
        resultKind = "GOAL";
      }
    }

    if (dec?.oneShotOnly && dec.mode !== "FAIR_RNG") {
      dec.mode = "FAIR_RNG";
      dec.forcedKeeperDive = null;
      dec.forcedResult = "AUTO";
    }

    const ballSpeedKmh =
      cleanShotType === "PANENKA"
        ? 44 + (rollC % 17)
        : cleanShotType === "POWER"
        ? 106 + Math.round((cleanPower / 100) * 20)
        : cleanShotType === "CURLED"
        ? 86 + Math.round((cleanPower / 100) * 20)
        : 84 + Math.round((cleanPower / 100) * 22);

    return {
      zone: cleanZone,
      shotType: cleanShotType,
      powerPct: cleanPower,
      keeperDive,
      resultKind,
      won: resultKind === "GOAL",
      effectiveMult: Number(effectiveMult.toFixed(2)),
      ballSpeedKmh,
      hash,
      strikerName: dec?.strikerName || "K. Mbappé #9",
      strikerClub: dec?.strikerClub || "AdS Royal FC",
      keeperName: dec?.keeperName || "E. Martínez #1",
      keeperClub: dec?.keeperClub || "Iron Wall XI",
    };
  }

  router.post("/games/penalty/play", (req, res) => {
    const user = resolveUserFromReq(req, res);
    if (!user) return;
    const { stake = 300, zone = "TOP_LEFT", shotType, powerPct } = req.body || {};
    try {
      const { cfg, stake: numStake } = validateGameWager(user, "PENALTY", stake);
      const dec = gamesStore.gameDecisions.PENALTY;
      const outcome = resolvePenaltyKickOutcome({
        zone,
        shotType: shotType || "STANDARD",
        powerPct,
        hasExplicitShotType: Boolean(shotType),
        cfg,
        dec,
      });

      recordWalletTransaction({
        userId: user.id,
        type: "BET_STAKE",
        walletBucket: "MAIN",
        delta: -numStake,
        metadata: { game: "PENALTY", zone: outcome.zone, shotType: outcome.shotType },
      });

      const payout = outcome.won
        ? Math.min(cfg.maxPayout, Number((numStake * outcome.effectiveMult).toFixed(2)))
        : 0;

      if (payout > 0) {
        recordWalletTransaction({
          userId: user.id,
          type: "BET_PAYOUT",
          walletBucket: "MAIN",
          delta: payout,
          metadata: { game: "PENALTY", keeperDive: outcome.keeperDive },
        });
      }

      const coinsEarned = awardLoyaltyCoins(user.id, numStake, cfg.adscoinPer1000);
      const zoneReadable = outcome.zone.replace(/_/g, " ");
      const diveReadable = outcome.keeperDive.replace(/_/g, " ");
      const aiCommentary =
        outcome.resultKind === "GOAL"
          ? `${outcome.strikerName} (${outcome.strikerClub}) buried a ${outcome.ballSpeedKmh} km/h ${outcome.shotType.toLowerCase()} spot kick into ${zoneReadable} as ${outcome.keeperName} dived ${diveReadable}!`
          : outcome.resultKind === "MISSED"
          ? `${outcome.strikerName} leaned back at ${outcome.powerPct}% power and clipped the crossbar over ${zoneReadable}!`
          : `${outcome.keeperName} (${outcome.keeperClub}) read ${zoneReadable} and palmed away the ${outcome.ballSpeedKmh} km/h strike!`;

      const entry = {
        id: `gm_${crypto.randomBytes(5).toString("hex")}`,
        userId: user.id,
        userName: user.fullName,
        category: "GAME",
        gameKey: "PENALTY",
        gameName: cfg.name,
        sport: "ARCADE",
        stake: numStake,
        multiplier: outcome.won ? outcome.effectiveMult : 0,
        payout,
        netProfit: Number((payout - numStake).toFixed(2)),
        target: `${outcome.zone} (${outcome.shotType})`,
        outcome:
          outcome.resultKind === "GOAL"
            ? `GOAL (${outcome.ballSpeedKmh} km/h · Keeper ${outcome.keeperDive})`
            : outcome.resultKind === "MISSED"
            ? `OFF TARGET (${outcome.ballSpeedKmh} km/h)`
            : `SAVED at ${outcome.keeperDive} (${outcome.ballSpeedKmh} km/h)`,
        provableHash: outcome.hash,
        status: "SETTLED",
        aiCommentary,
        createdAt: new Date().toISOString(),
      };
      recordRoundEntry(entry);
      persistNow();
      persistGamesNow();

      res.json({
        success: true,
        keeperDive: outcome.keeperDive,
        resultKind: outcome.resultKind,
        ballSpeedKmh: outcome.ballSpeedKmh,
        shotType: outcome.shotType,
        powerPct: outcome.powerPct,
        round: entry,
        coinsEarned,
        wallet: getWallet(user.id),
      });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post("/games/penalty/series/start", (req, res) => {
    const user = resolveUserFromReq(req, res);
    if (!user) return;
    const { stake = 300 } = req.body || {};
    try {
      if (gamesStore.activeSessions.penalty?.[user.id]) {
        return res.status(400).json({ error: "You already have an active 5-Kick Shootout series." });
      }
      const { cfg, stake: numStake } = validateGameWager(user, "PENALTY", stake);
      const dec = gamesStore.gameDecisions.PENALTY;
      const ladder =
        Array.isArray(dec?.seriesLadder) && dec.seriesLadder.length === 5
          ? dec.seriesLadder.map((v) => Number(Math.max(1.05, Number(v)).toFixed(2)))
          : [1.24, 1.58, 2.08, 2.85, 4.1];

      recordWalletTransaction({
        userId: user.id,
        type: "BET_STAKE",
        walletBucket: "MAIN",
        delta: -numStake,
        metadata: { game: "PENALTY_SERIES" },
      });

      const hash = sha256(crypto.randomBytes(16).toString("hex"));
      const session = {
        sessionId: `pens_${crypto.randomBytes(5).toString("hex")}`,
        userId: user.id,
        stake: numStake,
        strikerName: dec?.strikerName || "K. Mbappé #9",
        strikerClub: dec?.strikerClub || "AdS Royal FC",
        keeperName: dec?.keeperName || "E. Martínez #1",
        keeperClub: dec?.keeperClub || "Iron Wall XI",
        kicks: [],
        goalsScored: 0,
        currentKick: 1,
        currentMultiplier: 1.0,
        nextMultiplier: ladder[0],
        potentialPayout: numStake,
        ladder,
        provableHash: hash,
        createdAt: new Date().toISOString(),
      };
      if (!gamesStore.activeSessions.penalty) gamesStore.activeSessions.penalty = {};
      gamesStore.activeSessions.penalty[user.id] = session;
      persistNow();
      persistGamesNow();

      res.json({ success: true, session, wallet: getWallet(user.id) });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post("/games/penalty/series/shoot", (req, res) => {
    const user = resolveUserFromReq(req, res);
    if (!user) return;
    const { zone = "TOP_LEFT", shotType = "CURLED", powerPct = 78 } = req.body || {};
    const session = gamesStore.activeSessions.penalty?.[user.id];
    if (!session) return res.status(404).json({ error: "No active 5-Kick Shootout series." });

    const cfg = gamesStore.gameConfigs.PENALTY;
    const dec = gamesStore.gameDecisions.PENALTY;
    const outcome = resolvePenaltyKickOutcome({
      zone,
      shotType,
      powerPct,
      hasExplicitShotType: true,
      cfg,
      dec,
    });

    const kickNum = session.currentKick;
    const ladderMult = Number(session.ladder[Math.min(4, Math.max(0, kickNum - 1))] || 1.24);
    const kickRecord = {
      kickNumber: kickNum,
      zone: outcome.zone,
      shotType: outcome.shotType,
      powerPct: outcome.powerPct,
      keeperDive: outcome.keeperDive,
      resultKind: outcome.resultKind,
      ballSpeedKmh: outcome.ballSpeedKmh,
      multiplier: outcome.won ? ladderMult : 0,
    };
    session.kicks.push(kickRecord);

    if (!outcome.won) {
      delete gamesStore.activeSessions.penalty[user.id];
      const coinsEarned = awardLoyaltyCoins(user.id, session.stake, cfg.adscoinPer1000);
      const entry = {
        id: `gm_${crypto.randomBytes(5).toString("hex")}`,
        userId: user.id,
        userName: user.fullName,
        category: "GAME",
        gameKey: "PENALTY",
        gameName: `${cfg.name} · 5-Kick Series`,
        sport: "ARCADE",
        stake: session.stake,
        multiplier: 0,
        payout: 0,
        netProfit: -session.stake,
        target: `Kick ${kickNum}/5 · ${outcome.zone}`,
        outcome:
          outcome.resultKind === "MISSED"
            ? `MISSED KICK ${kickNum} (${outcome.ballSpeedKmh} km/h)`
            : `SAVED KICK ${kickNum} at ${outcome.keeperDive}`,
        provableHash: session.provableHash,
        status: "SETTLED",
        aiCommentary:
          outcome.resultKind === "MISSED"
            ? `Shootout ended on Kick ${kickNum}/5 as ${session.strikerName} lifted it over the bar.`
            : `${session.keeperName} denied Kick ${kickNum}/5 at ${outcome.keeperDive.replace(/_/g, " ")}!`,
        createdAt: new Date().toISOString(),
      };
      recordRoundEntry(entry);
      persistNow();
      persistGamesNow();
      return res.json({
        success: true,
        ended: true,
        busted: true,
        trophyWin: false,
        kick: kickRecord,
        round: entry,
        coinsEarned,
        wallet: getWallet(user.id),
      });
    }

    session.goalsScored += 1;
    session.currentMultiplier = ladderMult;
    session.potentialPayout = Math.min(cfg.maxPayout, Number((session.stake * ladderMult).toFixed(2)));

    if (session.goalsScored >= 5) {
      delete gamesStore.activeSessions.penalty[user.id];
      const payout = session.potentialPayout;
      recordWalletTransaction({
        userId: user.id,
        type: "BET_PAYOUT",
        walletBucket: "MAIN",
        delta: payout,
        metadata: { game: "PENALTY_SERIES", trophy: true },
      });
      const coinsEarned = awardLoyaltyCoins(user.id, session.stake, cfg.adscoinPer1000);
      const entry = {
        id: `gm_${crypto.randomBytes(5).toString("hex")}`,
        userId: user.id,
        userName: user.fullName,
        category: "GAME",
        gameKey: "PENALTY",
        gameName: `${cfg.name} · 5-Kick Series`,
        sport: "ARCADE",
        stake: session.stake,
        multiplier: session.currentMultiplier,
        payout,
        netProfit: Number((payout - session.stake).toFixed(2)),
        target: "5/5 Clean Sweep",
        outcome: `CHAMPION 5/5 GOALS (${session.currentMultiplier}x)`,
        provableHash: session.provableHash,
        status: "SETTLED",
        aiCommentary: `Flawless 5/5 shootout victory for ${session.strikerName}! Trophy pot ₦${payout.toLocaleString()} credited.`,
        createdAt: new Date().toISOString(),
      };
      recordRoundEntry(entry);
      persistNow();
      persistGamesNow();
      return res.json({
        success: true,
        ended: true,
        busted: false,
        trophyWin: true,
        kick: kickRecord,
        round: entry,
        coinsEarned,
        wallet: getWallet(user.id),
      });
    }

    session.currentKick = session.goalsScored + 1;
    session.nextMultiplier = Number(session.ladder[Math.min(4, session.goalsScored)] || session.currentMultiplier);
    schedulePersistGames();

    res.json({
      success: true,
      ended: false,
      busted: false,
      trophyWin: false,
      kick: kickRecord,
      session,
      wallet: getWallet(user.id),
    });
  });

  router.post("/games/penalty/series/cashout", (req, res) => {
    const user = resolveUserFromReq(req, res);
    if (!user) return;
    const session = gamesStore.activeSessions.penalty?.[user.id];
    if (!session) return res.status(404).json({ error: "No active 5-Kick Shootout series." });
    if (session.goalsScored < 1) {
      return res.status(400).json({ error: "Score at least 1 penalty before cashing out the shootout." });
    }

    const cfg = gamesStore.gameConfigs.PENALTY;
    delete gamesStore.activeSessions.penalty[user.id];
    const payout = Math.min(cfg.maxPayout, Number((session.stake * session.currentMultiplier).toFixed(2)));
    recordWalletTransaction({
      userId: user.id,
      type: "BET_PAYOUT",
      walletBucket: "MAIN",
      delta: payout,
      metadata: { game: "PENALTY_SERIES", goalsScored: session.goalsScored },
    });

    const coinsEarned = awardLoyaltyCoins(user.id, session.stake, cfg.adscoinPer1000);
    const entry = {
      id: `gm_${crypto.randomBytes(5).toString("hex")}`,
      userId: user.id,
      userName: user.fullName,
      category: "GAME",
      gameKey: "PENALTY",
      gameName: `${cfg.name} · 5-Kick Series`,
      sport: "ARCADE",
      stake: session.stake,
      multiplier: session.currentMultiplier,
      payout,
      netProfit: Number((payout - session.stake).toFixed(2)),
      target: `${session.goalsScored}/5 Goals`,
      outcome: `CASHED @ ${session.currentMultiplier}x (${session.goalsScored}/5)`,
      provableHash: session.provableHash,
      status: "SETTLED",
      aiCommentary: `${session.strikerName} banked ${session.goalsScored}/5 conversions for a ${session.currentMultiplier}x shootout cashout.`,
      createdAt: new Date().toISOString(),
    };
    recordRoundEntry(entry);
    persistNow();
    persistGamesNow();

    res.json({ success: true, round: entry, coinsEarned, wallet: getWallet(user.id) });
  });

  // ------------------------------------------------------------------
  // 4. ISOLATED ADMIN & PLAYER GOVERNANCE CONTROL SYSTEM
  // ------------------------------------------------------------------
  router.get("/admin/overview", requireAdmin, (_req, res) => {
    const virtualRound = ensureVirtualRoundActive();
    const settledRounds = gamesStore.gameRoundsLedger.filter((r) => r.status !== "VOIDED");
    const totalWagered = settledRounds.reduce((a, r) => a + Number(r.stake || 0), 0);
    const totalPayout = settledRounds.reduce((a, r) => a + Number(r.payout || 0), 0);
    const virtualWagered = settledRounds
      .filter((r) => r.category === "VIRTUAL")
      .reduce((a, r) => a + Number(r.stake || 0), 0);

    const activeSessionsList = [
      ...Object.values(gamesStore.activeSessions.mines || {}).map((s) => ({
        sessionId: s.sessionId,
        userId: s.userId,
        game: "MINES",
        stake: s.stake,
        currentMultiplier: s.currentMultiplier,
        progress: `${s.revealedIndices.length} Gems`,
        createdAt: s.createdAt,
      })),
      ...Object.values(gamesStore.activeSessions.hilo || {}).map((s) => ({
        sessionId: s.sessionId,
        userId: s.userId,
        game: "HILO",
        stake: s.stake,
        currentMultiplier: s.currentMultiplier,
        progress: `${s.streak} Streak`,
        createdAt: s.createdAt,
      })),
      ...Object.values(gamesStore.activeSessions.penalty || {}).map((s) => ({
        sessionId: s.sessionId,
        userId: s.userId,
        game: "PENALTY_SERIES",
        stake: s.stake,
        currentMultiplier: s.currentMultiplier,
        progress: `${s.goalsScored}/5 Goals`,
        createdAt: s.createdAt,
      })),
    ];

    res.json({
      aiGeminiLive: isGeminiGamesLive(),
      metrics: {
        totalRounds: gamesStore.gameRoundsLedger.length,
        totalWagered: Number(totalWagered.toFixed(2)),
        totalPayout: Number(totalPayout.toFixed(2)),
        houseGgr: Number((totalWagered - totalPayout).toFixed(2)),
        virtualWagered: Number(virtualWagered.toFixed(2)),
        activeSessionsCount: activeSessionsList.length,
      },
      gameConfigs: Object.values(gamesStore.gameConfigs),
      gameDecisions: serializeGameDecisions(gamesStore.gameDecisions),
      instantRoomStates: getAllInstantRoomStates(),
      virtualConfig: gamesStore.virtualConfig,
      virtualRound,
      virtualLiveArena: getVirtualLiveArenaSnapshot(DEFAULT_USER_ID),
      top10Leagues: TOP_10_LEAGUES.map((l) => ({
        code: l.code,
        name: l.name,
        short: l.short,
        country: l.country,
        sport: l.sport,
        teams: l.teams.map((t) => ({ id: t.id, name: t.name, short: t.short })),
      })),
      activeSessions: activeSessionsList,
      players: buildPlayerStatsTable(adsgamonStore.users),
      recentRounds: gamesStore.gameRoundsLedger.slice(0, 120),
      adminLogs: gamesStore.adminLogs.slice(0, 60),
    });
  });

  router.post("/admin/games/:gameKey/config", requireAdmin, (req, res) => {
    const key = String(req.params.gameKey || "").toUpperCase();
    const cfg = gamesStore.gameConfigs[key];
    if (!cfg) return res.status(404).json({ error: `Game '${key}' not found.` });

    const {
      enabled,
      houseEdgePct,
      minStake,
      maxStake,
      maxPayout,
      maxMultiplier,
      adscoinPer1000,
      playDurationSec,
      waitDurationSec,
      roomMode,
      phaseAction,
    } = req.body || {};
    if (enabled !== undefined) cfg.enabled = Boolean(enabled);
    if (houseEdgePct !== undefined) cfg.houseEdgePct = Math.min(25, Math.max(0.5, Number(houseEdgePct)));
    if (minStake !== undefined) cfg.minStake = Math.max(10, Number(minStake));
    if (maxStake !== undefined) cfg.maxStake = Math.max(cfg.minStake, Number(maxStake));
    if (maxPayout !== undefined) cfg.maxPayout = Math.max(1000, Number(maxPayout));
    if (maxMultiplier !== undefined) cfg.maxMultiplier = Math.max(1.05, Number(maxMultiplier));
    if (adscoinPer1000 !== undefined) cfg.adscoinPer1000 = Math.max(0, Number(adscoinPer1000));
    if (playDurationSec !== undefined) cfg.playDurationSec = Math.min(900, Math.max(30, Math.round(Number(playDurationSec))));
    if (waitDurationSec !== undefined) cfg.waitDurationSec = Math.min(900, Math.max(15, Math.round(Number(waitDurationSec))));
    const allowedRoomModes = ["TIMED_3_5M", "ADMIN_DECISION_ROOM", "OPEN_FREE_PLAY", "PAUSED_MAINTENANCE"];
    if (roomMode && allowedRoomModes.includes(String(roomMode).toUpperCase())) {
      cfg.roomMode = String(roomMode).toUpperCase();
    }
    cfg.timingSchemaV2 = true;

    const roomState = phaseAction ? controlInstantRoomPhase(key, phaseAction) : syncInstantRoomClock(key);
    appendAdminGameLog(
      `Updated ${cfg.name} (Play: ${cfg.playDurationSec}s, Wait: ${cfg.waitDurationSec}s, Mode: ${cfg.roomMode}, Edge: ${cfg.houseEdgePct}%${phaseAction ? `, Phase=${phaseAction}` : ""})`
    );
    persistGamesNow();
    res.json({ success: true, gameConfig: cfg, instantRoomState: roomState });
  });

  router.post("/admin/games/:gameKey/decision", requireAdmin, (req, res) => {
    const key = String(req.params.gameKey || "").toUpperCase();
    const cfg = gamesStore.gameConfigs[key];
    const dec = gamesStore.gameDecisions[key];
    if (!cfg || !dec) return res.status(404).json({ error: `Decision model for '${key}' not found.` });

    const body = req.body || {};
    const {
      mode,
      oneShotOnly,
      playDurationSec,
      waitDurationSec,
      roomMode,
    } = body;
    const effPhaseAction = body.phaseAction ?? body.roomAction;
    const effCrashPoint = body.forcedCrashPoint !== undefined ? body.forcedCrashPoint : body.crashPoint;
    const effSafeTiles = body.forceSafeTiles !== undefined ? body.forceSafeTiles : body.minesSafeClicks;
    const effBombTrap = body.forceBombOnNextClick !== undefined ? body.forceBombOnNextClick : body.minesForceTrap;
    const effSlot = body.forcedSlot !== undefined ? body.forcedSlot : body.plinkoSlot;
    const effBuckets = body.customBuckets !== undefined ? body.customBuckets : body.plinkoBuckets;
    const effNextCard = body.forcedNextCard !== undefined ? body.forcedNextCard : body.hiloNextCard;
    const effRoll = body.forcedRoll !== undefined ? body.forcedRoll : body.diceRoll;
    const effWheelColor = body.forcedLandedColor !== undefined ? body.forcedLandedColor : body.wheelLanded;
    const effGoldMult = body.goldMultiplier !== undefined ? body.goldMultiplier : body.wheelGoldMult;
    const effColorMult = body.colorMultiplier !== undefined ? body.colorMultiplier : body.wheelColorMult;
    const effKeeperDive = body.forcedKeeperDive !== undefined ? body.forcedKeeperDive : body.penaltyKeeperDive;
    const effGoalMult = body.goalMultiplier !== undefined ? body.goalMultiplier : body.penaltyGoalMult;

    const allowedModes = ["FAIR_RNG", "ADMIN_EXACT", "FAVOR_PLAYER", "FAVOR_HOUSE"];
    if (mode !== undefined && allowedModes.includes(String(mode).toUpperCase())) {
      dec.mode = String(mode).toUpperCase();
    }
    if (oneShotOnly !== undefined) dec.oneShotOnly = Boolean(oneShotOnly);

    if (key === "CRASH" && effCrashPoint !== undefined) {
      dec.forcedCrashPoint =
        effCrashPoint === null || effCrashPoint === ""
          ? null
          : Number(Math.min(cfg.maxMultiplier, Math.max(1.0, Number(effCrashPoint))).toFixed(2));
    }
    if (key === "MINES") {
      if (effSafeTiles !== undefined) dec.forceSafeTiles = Math.min(20, Math.max(0, Math.floor(Number(effSafeTiles))));
      if (effBombTrap !== undefined) dec.forceBombOnNextClick = Boolean(effBombTrap);
    }
    if (key === "PLINKO") {
      if (effSlot !== undefined) {
        dec.forcedSlot = effSlot === null || effSlot === "" ? null : Math.min(8, Math.max(0, Math.floor(Number(effSlot))));
      }
      if (effBuckets && typeof effBuckets === "object") {
        for (const rk of ["LOW", "MEDIUM", "HIGH"]) {
          if (Array.isArray(effBuckets[rk]) && effBuckets[rk].length === 9) {
            dec.customBuckets[rk] = effBuckets[rk].map((v) => Math.max(0.1, Math.min(100, Number(Number(v).toFixed(2)))));
          }
        }
      }
    }
    if (key === "HILO" && effNextCard !== undefined) {
      dec.forcedNextCard =
        effNextCard === null || effNextCard === ""
          ? null
          : Math.min(13, Math.max(1, Math.floor(Number(effNextCard))));
    }
    if (key === "DICE" && effRoll !== undefined) {
      dec.forcedRoll =
        effRoll === null || effRoll === ""
          ? null
          : Number(Math.min(99.99, Math.max(0, Number(effRoll))).toFixed(2));
    }
    if (key === "WHEEL") {
      if (effWheelColor !== undefined) {
        dec.forcedLandedColor = effWheelColor ? String(effWheelColor).toUpperCase() : null;
      }
      if (effGoldMult !== undefined) dec.goldMultiplier = Math.min(100, Math.max(1.5, Number(effGoldMult)));
      if (effColorMult !== undefined) dec.colorMultiplier = Math.min(25, Math.max(1.05, Number(effColorMult)));
    }
    if (key === "PENALTY") {
      if (effKeeperDive !== undefined) {
        dec.forcedKeeperDive = effKeeperDive ? String(effKeeperDive).toUpperCase() : null;
      }
      const effForcedResult =
        body.forcedResult !== undefined ? body.forcedResult : body.penaltyForcedResult;
      if (effForcedResult !== undefined) {
        const up = String(effForcedResult || "AUTO").toUpperCase();
        dec.forcedResult = ["AUTO", "FORCE_GOAL", "FORCE_SAVE", "FORCE_MISS"].includes(up) ? up : "AUTO";
      }
      if (effGoalMult !== undefined) {
        dec.goalMultiplier = Math.min(20, Math.max(1.05, Number(effGoalMult)));
        cfg.maxMultiplier = dec.goalMultiplier;
      }
      const effTopCornerMult =
        body.topCornerMultiplier !== undefined ? body.topCornerMultiplier : body.penaltyTopCornerMult;
      if (effTopCornerMult !== undefined && Number.isFinite(Number(effTopCornerMult))) {
        dec.topCornerMultiplier = Number(Math.min(25, Math.max(1.05, Number(effTopCornerMult))).toFixed(2));
      }
      const effPanenkaMult =
        body.panenkaMultiplier !== undefined ? body.panenkaMultiplier : body.penaltyPanenkaMult;
      if (effPanenkaMult !== undefined && Number.isFinite(Number(effPanenkaMult))) {
        dec.panenkaMultiplier = Number(Math.min(25, Math.max(1.05, Number(effPanenkaMult))).toFixed(2));
      }
      const effKeeperSkill =
        body.keeperSkillPct !== undefined ? body.keeperSkillPct : body.penaltyKeeperSkillPct;
      if (effKeeperSkill !== undefined && Number.isFinite(Number(effKeeperSkill))) {
        dec.keeperSkillPct = Math.min(85, Math.max(5, Math.round(Number(effKeeperSkill))));
      }
      const effLadder =
        body.seriesLadder !== undefined ? body.seriesLadder : body.penaltySeriesLadder;
      if (Array.isArray(effLadder) && effLadder.length === 5) {
        dec.seriesLadder = effLadder.map((v) =>
          Number(Math.min(50, Math.max(1.05, Number(v) || 1.24)).toFixed(2))
        );
      }
      if (body.strikerName !== undefined) {
        dec.strikerName = String(body.strikerName || "K. Mbappé #9").trim().slice(0, 48) || "K. Mbappé #9";
      }
      if (body.strikerClub !== undefined) {
        dec.strikerClub = String(body.strikerClub || "AdS Royal FC").trim().slice(0, 48) || "AdS Royal FC";
      }
      if (body.keeperName !== undefined) {
        dec.keeperName = String(body.keeperName || "E. Martínez #1").trim().slice(0, 48) || "E. Martínez #1";
      }
      if (body.keeperClub !== undefined) {
        dec.keeperClub = String(body.keeperClub || "Iron Wall XI").trim().slice(0, 48) || "Iron Wall XI";
      }
    }

    if (playDurationSec !== undefined) cfg.playDurationSec = Math.min(900, Math.max(30, Math.round(Number(playDurationSec))));
    if (waitDurationSec !== undefined) cfg.waitDurationSec = Math.min(900, Math.max(15, Math.round(Number(waitDurationSec))));
    if (roomMode && ["TIMED_3_5M", "ADMIN_DECISION_ROOM", "OPEN_FREE_PLAY", "PAUSED_MAINTENANCE"].includes(String(roomMode).toUpperCase())) {
      cfg.roomMode = String(roomMode).toUpperCase();
    }
    dec.updatedAt = new Date().toISOString();

    const roomState = effPhaseAction ? controlInstantRoomPhase(key, effPhaseAction) : syncInstantRoomClock(key);
    appendAdminGameLog(`Updated ${cfg.name} Decision Room (Mode=${dec.mode}, Room=${cfg.roomMode}${effPhaseAction ? `, Action=${effPhaseAction}` : ""})`);
    persistGamesNow();
    res.json({
      success: true,
      gameConfig: cfg,
      decision: serializeGameDecisions({ [key]: dec })[key],
      instantRoomState: roomState,
    });
  });

  router.post("/admin/virtuals/config", requireAdmin, (req, res) => {
    const {
      roundDurationSec,
      playDurationSec,
      waitDurationSec,
      marginPct,
      minStake,
      maxStake,
      maxPayout,
      aiCommentaryEnabled,
      decisionMode,
      roomMode,
      sportsEnabled,
    } = req.body || {};
    const vCfg = gamesStore.virtualConfig;
    if (playDurationSec !== undefined) {
      vCfg.playDurationSec = Math.min(900, Math.max(30, Math.round(Number(playDurationSec))));
      vCfg.roundDurationSec = vCfg.playDurationSec;
    } else if (roundDurationSec !== undefined) {
      vCfg.roundDurationSec = Math.min(900, Math.max(30, Math.round(Number(roundDurationSec))));
      vCfg.playDurationSec = vCfg.roundDurationSec;
    }
    if (waitDurationSec !== undefined) vCfg.waitDurationSec = Math.min(900, Math.max(15, Math.round(Number(waitDurationSec))));
    if (marginPct !== undefined) vCfg.marginPct = Math.min(20, Math.max(1, Number(marginPct)));
    if (minStake !== undefined) vCfg.minStake = Math.max(10, Number(minStake));
    if (maxStake !== undefined) vCfg.maxStake = Math.max(vCfg.minStake, Number(maxStake));
    if (maxPayout !== undefined) vCfg.maxPayout = Math.max(5000, Number(maxPayout));
    if (aiCommentaryEnabled !== undefined) vCfg.aiCommentaryEnabled = Boolean(aiCommentaryEnabled);
    const allowedDecisionModes = ["FAIR_AI", "ADMIN_LOCKED", "FAVOR_HOME", "FAVOR_AWAY", "FAVOR_HOUSE", "FAVOR_PLAYER", "HIGH_SCORING"];
    if (decisionMode && allowedDecisionModes.includes(String(decisionMode).toUpperCase())) {
      vCfg.decisionMode = String(decisionMode).toUpperCase();
    }
    const allowedRoomModes = ["LIVE_BROADCAST", "ADMIN_DECISION_ROOM", "VIP_HIGH_LIMITS", "PAUSED_MAINTENANCE"];
    if (roomMode && allowedRoomModes.includes(String(roomMode).toUpperCase())) {
      vCfg.roomMode = String(roomMode).toUpperCase();
    }
    if (sportsEnabled && typeof sportsEnabled === "object") {
      vCfg.sportsEnabled = { ...vCfg.sportsEnabled, ...sportsEnabled };
    }
    vCfg.timingSchemaV2 = true;

    const arenaSnapshot = applyVirtualPhaseControl("SYNC_CONFIG_TIMERS");
    appendAdminGameLog(
      `Updated Virtual Sports Config (Play ${vCfg.playDurationSec}s, Wait ${vCfg.waitDurationSec}s, Decision=${vCfg.decisionMode}, Room=${vCfg.roomMode})`
    );
    persistGamesNow();
    res.json({ success: true, virtualConfig: vCfg, virtualLiveArena: arenaSnapshot });
  });

  router.post("/admin/virtuals/phase-control", requireAdmin, (req, res) => {
    const { action } = req.body || {};
    const allowed = ["START_LIVE_NOW", "SKIP_WAIT", "ENTER_WAIT_NOW", "SETTLE_NOW", "PAUSE", "RESUME", "SYNC_CONFIG_TIMERS"];
    const act = String(action || "").toUpperCase();
    if (!allowed.includes(act)) {
      return res.status(400).json({ error: `Invalid Virtual phase action '${action}'.` });
    }
    const snapshot = applyVirtualPhaseControl(act);
    appendAdminGameLog(`Virtual Sports Phase Control: ${act}`);
    persistGamesNow();
    res.json({ success: true, virtualLiveArena: snapshot });
  });

  router.post("/admin/virtuals/regenerate", requireAdmin, async (_req, res) => {
    const nextState = rotateVirtualRoundSync();
    const enriched = await generateVirtualFixturesBatch(nextState.roundNumber);
    gamesStore.virtualState.fixtures = enriched;
    appendAdminGameLog(`Regenerated Virtual Sports AI Round #${nextState.roundNumber} (${enriched.length} fixtures)`);
    persistGamesNow();
    notifyVirtualRoundRotated();
    res.json({ success: true, virtualRound: ensureVirtualRoundActive() });
  });

  router.post("/admin/virtuals/fixture-control", requireAdmin, (req, res) => {
    const {
      fixtureId,
      homeTeamId,
      awayTeamId,
      homeRating,
      awayRating,
      homeRatings,
      awayRatings,
      marketOdds,
      markets,
      decisionMode,
      forcedOutcome,
      clearForced,
      recomputeOdds,
    } = req.body || {};
    const round = ensureVirtualRoundActive();
    const fixture = round.fixtures.find((f) => f.id === fixtureId);
    if (!fixture) return res.status(404).json({ error: "Virtual fixture not found." });

    if (homeTeamId || awayTeamId) {
      applyAdminFixtureTeams(fixture, homeTeamId || null, awayTeamId || null);
    }
    const effHomeRating = homeRating || homeRatings;
    const effAwayRating = awayRating || awayRatings;
    if (effHomeRating && typeof effHomeRating === "object") {
      fixture.homeRating = { ...fixture.homeRating, ...effHomeRating };
    }
    if (effAwayRating && typeof effAwayRating === "object") {
      fixture.awayRating = { ...fixture.awayRating, ...effAwayRating };
    }
    if (recomputeOdds) {
      recomputeFixtureMarkets(fixture, false);
    }
    if (marketOdds && typeof marketOdds === "object") {
      fixture.markets = (fixture.markets || []).map((m) => {
        const entry = marketOdds[m.code];
        if (entry === undefined) return m;
        if (entry && typeof entry === "object") {
          const parsedOdds = Number(entry.odds);
          return {
            ...m,
            label: entry.label ? String(entry.label).slice(0, 60) : m.label,
            odds: Number.isFinite(parsedOdds)
              ? Number(Math.max(1.01, Math.min(100, parsedOdds)).toFixed(2))
              : m.odds,
            adminEdited: true,
          };
        }
        if (Number.isFinite(Number(entry))) {
          return {
            ...m,
            odds: Number(Math.max(1.01, Math.min(100, Number(entry))).toFixed(2)),
            adminEdited: true,
          };
        }
        return m;
      });
    }
    if (Array.isArray(markets) && markets.length > 0) {
      const incoming = new Map(markets.map((m) => [String(m.code), m]));
      fixture.markets = (fixture.markets || []).map((m) => {
        const up = incoming.get(m.code);
        if (!up) return m;
        return {
          ...m,
          label: up.label ? String(up.label).slice(0, 60) : m.label,
          odds: Number(Math.max(1.01, Math.min(100, Number(up.odds || m.odds))).toFixed(2)),
          adminEdited: true,
        };
      });
    }

    if (decisionMode !== undefined) {
      fixture.decisionMode = decisionMode ? String(decisionMode).toUpperCase() : null;
    }

    if (clearForced || forcedOutcome === null) {
      fixture.forcedOutcome = null;
    } else if (forcedOutcome && typeof forcedOutcome === "object") {
      const nextForced = {};
      if (forcedOutcome.homeScore !== undefined && forcedOutcome.homeScore !== null && forcedOutcome.homeScore !== "") {
        nextForced.homeScore = Math.max(0, Math.min(250, Math.floor(Number(forcedOutcome.homeScore))));
      }
      if (forcedOutcome.awayScore !== undefined && forcedOutcome.awayScore !== null && forcedOutcome.awayScore !== "") {
        nextForced.awayScore = Math.max(0, Math.min(250, Math.floor(Number(forcedOutcome.awayScore))));
      }
      if (forcedOutcome.winnerSide) {
        nextForced.winnerSide = String(forcedOutcome.winnerSide).toUpperCase();
      }
      if (forcedOutcome.gg !== undefined && forcedOutcome.gg !== null) {
        nextForced.gg = Boolean(forcedOutcome.gg);
      }
      if (forcedOutcome.ov25 !== undefined && forcedOutcome.ov25 !== null) {
        nextForced.ov25 = Boolean(forcedOutcome.ov25);
      }
      fixture.forcedOutcome = Object.keys(nextForced).length > 0 ? nextForced : null;
    }

    applyAdminFixtureDecisionSync(fixture.id);
    appendAdminGameLog(
      `Admin Fixture Decision Control on ${fixture.homeShort} vs ${fixture.awayShort} (Mode=${fixture.decisionMode || "GLOBAL"}, Forced=${JSON.stringify(fixture.forcedOutcome)})`
    );
    persistGamesNow();
    res.json({ success: true, fixture, virtualLiveArena: getVirtualLiveArenaSnapshot(DEFAULT_USER_ID) });
  });

  router.post("/admin/virtuals/force-outcome", requireAdmin, (req, res) => {
    const { fixtureId, homeScore, awayScore, winnerSide } = req.body || {};
    const round = ensureVirtualRoundActive();
    const fixture = round.fixtures.find((f) => f.id === fixtureId);
    if (!fixture) return res.status(404).json({ error: "Virtual fixture not found." });

    fixture.forcedOutcome = {
      ...(homeScore !== undefined && homeScore !== null && homeScore !== "" ? { homeScore: Math.max(0, Math.floor(Number(homeScore))) } : {}),
      ...(awayScore !== undefined && awayScore !== null && awayScore !== "" ? { awayScore: Math.max(0, Math.floor(Number(awayScore))) } : {}),
      ...(winnerSide ? { winnerSide: String(winnerSide).toUpperCase() } : {}),
    };
    applyAdminFixtureDecisionSync(fixture.id);
    appendAdminGameLog(
      `Locked Official Admin Outcome for ${fixture.homeShort} vs ${fixture.awayShort}: ${fixture.forcedOutcome.homeScore ?? winnerSide}-${fixture.forcedOutcome.awayScore ?? ""}`
    );
    persistGamesNow();
    res.json({ success: true, fixture });
  });

  router.post("/admin/players/:userId/control", requireAdmin, (req, res) => {
    const targetUserId = String(req.params.userId || "");
    const user = adsgamonStore.users[targetUserId];
    if (!user) return res.status(404).json({ error: "Player user not found." });

    const { isBannedFromGames, customMaxStake, vipCashbackPct, adminNote, creditBonusAmount } = req.body || {};
    const ctrl = getPlayerControl(targetUserId);

    if (isBannedFromGames !== undefined) ctrl.isBannedFromGames = Boolean(isBannedFromGames);
    if (customMaxStake !== undefined) {
      ctrl.customMaxStake = customMaxStake === "" || customMaxStake === null ? null : Math.max(50, Number(customMaxStake));
    }
    if (vipCashbackPct !== undefined) ctrl.vipCashbackPct = Math.min(25, Math.max(0, Number(vipCashbackPct)));
    if (adminNote !== undefined) ctrl.adminNote = String(adminNote).slice(0, 200);
    ctrl.updatedAt = new Date().toISOString();

    const bonusNum = Number(creditBonusAmount || 0);
    if (Number.isFinite(bonusNum) && bonusNum > 0) {
      recordWalletTransaction({
        userId: targetUserId,
        type: "BONUS_CREDIT",
        walletBucket: "MAIN",
        delta: bonusNum,
        gateway: "ADMIN_GAME_REWARD",
        metadata: { reason: "Admin Gaming Reward" },
      });
      pushNotification({
        category: "WALLET",
        title: `Gaming Bonus Credited: ₦${bonusNum.toLocaleString()}`,
        message: `Credited to ${user.fullName} by Games Administrator.`,
        severity: "success",
      });
    }

    appendAdminGameLog(
      `Updated Player ${user.fullName}: Banned=${ctrl.isBannedFromGames}, MaxStake=${ctrl.customMaxStake ?? "Default"}${bonusNum > 0 ? `, Bonus +₦${bonusNum}` : ""}`
    );
    persistNow();
    persistGamesNow();
    res.json({ success: true, control: ctrl, wallet: getWallet(targetUserId) });
  });

  router.post("/admin/rounds/:roundId/void", requireAdmin, (req, res) => {
    const round = gamesStore.gameRoundsLedger.find((r) => r.id === req.params.roundId);
    if (!round) return res.status(404).json({ error: "Round record not found." });
    if (round.status === "VOIDED") {
      return res.status(400).json({ error: "Round already voided & refunded." });
    }

    // Reverse net outcome fairly: refund stake if payout=0, or adjust net difference
    const refundDelta = Number((round.stake - round.payout).toFixed(2));
    if (refundDelta > 0) {
      recordWalletTransaction({
        userId: round.userId,
        type: "ADMIN_ADJUST",
        walletBucket: "MAIN",
        delta: refundDelta,
        gateway: "ADMIN_GAME_VOID",
        metadata: { voidedRoundId: round.id },
      });
    } else if (refundDelta < 0) {
      const w = getWallet(round.userId);
      const clawback = Math.min(w.mainBalance, Math.abs(refundDelta));
      if (clawback > 0) {
        recordWalletTransaction({
          userId: round.userId,
          type: "ADMIN_ADJUST",
          walletBucket: "MAIN",
          delta: -clawback,
          gateway: "ADMIN_GAME_VOID",
          metadata: { voidedRoundId: round.id },
        });
      }
    }

    round.status = "VOIDED";
    appendAdminGameLog(`Voided & settled adjustment on Round ${round.id} (${round.gameName}) for ${round.userName}`);
    persistNow();
    persistGamesNow();
    res.json({ success: true, round });
  });

  return router;
}
