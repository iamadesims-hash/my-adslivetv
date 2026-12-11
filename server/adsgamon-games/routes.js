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
  TOP_10_LEAGUES,
  appendAdminGameLog,
  buildPlayerStatsTable,
  gamesStore,
  getPlayerControl,
  persistGamesNow,
  schedulePersistGames,
} from "./store.js";
import {
  ensureVirtualRoundActive,
  generateAiScoutInsight,
  generateVirtualFixturesBatch,
  isGeminiGamesLive,
  rotateVirtualRoundSync,
  simulateVirtualOutcome,
} from "./aiEngine.js";
import {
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
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : String(req.headers["x-admin-token"] || "").trim();
    if (!token || token !== adminSessionToken) {
      return res.status(401).json({ error: "Administrator authorization required." });
    }
    next();
  }

  function validateGameWager(user, gameKey, rawStake) {
    const cfg = gamesStore.gameConfigs[gameKey];
    if (!cfg) throw new Error(`Unknown game '${gameKey}'.`);
    if (!cfg.enabled) throw new Error(`${cfg.name} is temporarily paused by Administrator.`);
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
    return { cfg, ctrl, stake: Number(stake.toFixed(2)) };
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
    const user = resolveUserFromReq(req);
    const wallet = getWallet(user.id);
    const virtualRound = ensureVirtualRoundActive();
    const myControl = getPlayerControl(user.id);

    const activeMines = gamesStore.activeSessions.mines[user.id];
    const activeHilo = gamesStore.activeSessions.hilo[user.id];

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
      myRecentRounds,
      topWinners,
    });
  });

  // ------------------------------------------------------------------
  // 2. VIRTUAL SPORTS (FOOTBALL, BASKETBALL, TENNIS, MOTORSPORT)
  // ------------------------------------------------------------------
  router.get("/virtuals", (req, res) => {
    const user = resolveUserFromReq(req);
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
    const user = resolveUserFromReq(req);
    const { fixtureId, side, tactic } = req.body || {};
    try {
      const result = applyVirtualTacticalCall(user, { fixtureId, side, tactic });
      res.json({ success: true, ...result });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post("/virtuals/live-ticket", (req, res) => {
    const user = resolveUserFromReq(req);
    const { matchId, pick, stake = 500 } = req.body || {};
    try {
      const result = placeLiveVirtualMultiplayerTicket(user, { matchId, pick, stake });
      res.json({ success: true, ...result });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post("/virtuals/spectate-player", (req, res) => {
    const user = resolveUserFromReq(req);
    const { targetTicketId, stake = 500 } = req.body || {};
    try {
      const result = placeVirtualSpectatorBet(user, { targetTicketId, stake });
      res.json({ success: true, ...result });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post("/virtuals/chat", (req, res) => {
    const user = resolveUserFromReq(req);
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
    const user = resolveUserFromReq(req);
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
    const user = resolveUserFromReq(req);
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
      const crashPoint = Number(Math.min(cfg.maxMultiplier, rawCrash).toFixed(2));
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
    const user = resolveUserFromReq(req);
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
    const user = resolveUserFromReq(req);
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
    const hitBomb = session.bombIndices.includes(idx);

    if (hitBomb) {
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
    const user = resolveUserFromReq(req);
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
    const user = resolveUserFromReq(req);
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

      const bucketsMap = {
        LOW: [5.5, 2.2, 1.4, 1.1, 0.9, 1.1, 1.4, 2.2, 5.5],
        MEDIUM: [12.0, 3.8, 1.8, 1.0, 0.5, 1.0, 1.8, 3.8, 12.0],
        HIGH: [28.0, 6.2, 2.1, 0.4, 0.2, 0.4, 2.1, 6.2, 28.0],
      };
      const buckets = bucketsMap[cleanRisk];
      const seed = crypto.randomBytes(16).toString("hex");
      const hash = sha256(seed);

      // 8 peg rows (0 = left, 1 = right) => Binomial distribution into 9 slots (0..8)
      const pathDirs = [];
      let slot = 0;
      for (let row = 0; row < 8; row++) {
        const bit = parseInt(hash.slice(row * 2, row * 2 + 2), 16) % 2;
        pathDirs.push(bit);
        slot += bit;
      }

      const rawMult = buckets[slot];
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
    const user = resolveUserFromReq(req);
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
    const user = resolveUserFromReq(req);
    const { choice } = req.body || {};
    const session = gamesStore.activeSessions.hilo[user.id];
    if (!session) return res.status(404).json({ error: "No active Hi-Lo game session." });
    const dir = String(choice || "").toUpperCase();
    if (dir !== "HIGHER" && dir !== "LOWER") {
      return res.status(400).json({ error: "Choice must be HIGHER or LOWER." });
    }

    const cfg = gamesStore.gameConfigs.HILO;
    const prevCard = session.currentCard;
    const nextCard = (parseInt(crypto.randomBytes(2).toString("hex"), 16) % 13) + 1;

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
    const user = resolveUserFromReq(req);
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
    const user = resolveUserFromReq(req);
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
      const roll = Number(((parseInt(hash.slice(0, 6), 16) % 10000) / 100).toFixed(2));
      const threshold = dir === "OVER" ? 100 - chance : chance;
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
    const user = resolveUserFromReq(req);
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
      const slot = parseInt(hash.slice(0, 4), 16) % 10;
      const landed = slot === 0 ? "GOLD_JACKPOT" : slot % 2 === 0 ? "BLUE" : "YELLOW";
      const mult = landed === "GOLD_JACKPOT" ? 8.0 : 1.92;
      const won = pickColor === landed || (pickColor === "GOLD" && landed === "GOLD_JACKPOT");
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

  // G. PENALTY SHOOTOUT PRO
  router.post("/games/penalty/play", (req, res) => {
    const user = resolveUserFromReq(req);
    const { stake = 300, zone = "TOP_LEFT" } = req.body || {};
    try {
      const { cfg, stake: numStake } = validateGameWager(user, "PENALTY", stake);
      recordWalletTransaction({
        userId: user.id,
        type: "BET_STAKE",
        walletBucket: "MAIN",
        delta: -numStake,
        metadata: { game: "PENALTY", zone },
      });

      const zones = ["TOP_LEFT", "TOP_RIGHT", "CENTER", "BOTTOM_LEFT", "BOTTOM_RIGHT"];
      const seed = crypto.randomBytes(16).toString("hex");
      const hash = sha256(seed);
      const keeperDive = zones[parseInt(hash.slice(0, 4), 16) % zones.length];
      const won = keeperDive !== zone;
      const payout = won ? Math.min(cfg.maxPayout, Number((numStake * 1.24).toFixed(2))) : 0;

      if (payout > 0) {
        recordWalletTransaction({
          userId: user.id,
          type: "BET_PAYOUT",
          walletBucket: "MAIN",
          delta: payout,
          metadata: { game: "PENALTY", keeperDive },
        });
      }

      const coinsEarned = awardLoyaltyCoins(user.id, numStake, cfg.adscoinPer1000);
      const entry = {
        id: `gm_${crypto.randomBytes(5).toString("hex")}`,
        userId: user.id,
        userName: user.fullName,
        category: "GAME",
        gameKey: "PENALTY",
        gameName: cfg.name,
        sport: "ARCADE",
        stake: numStake,
        multiplier: won ? 1.24 : 0,
        payout,
        netProfit: Number((payout - numStake).toFixed(2)),
        target: zone,
        outcome: won ? `GOAL (Keeper ${keeperDive})` : `SAVED at ${keeperDive}`,
        provableHash: hash,
        status: "SETTLED",
        aiCommentary: won ? `Top-corner strike beat the keeper's dive to ${keeperDive}!` : `AI Keeper guessed ${keeperDive} and palmed it away.`,
        createdAt: new Date().toISOString(),
      };
      recordRoundEntry(entry);
      persistNow();
      persistGamesNow();

      res.json({ success: true, keeperDive, round: entry, coinsEarned, wallet: getWallet(user.id) });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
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
      virtualConfig: gamesStore.virtualConfig,
      virtualRound,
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

    const { enabled, houseEdgePct, minStake, maxStake, maxPayout, maxMultiplier, adscoinPer1000 } = req.body || {};
    if (enabled !== undefined) cfg.enabled = Boolean(enabled);
    if (houseEdgePct !== undefined) cfg.houseEdgePct = Math.min(25, Math.max(0.5, Number(houseEdgePct)));
    if (minStake !== undefined) cfg.minStake = Math.max(10, Number(minStake));
    if (maxStake !== undefined) cfg.maxStake = Math.max(cfg.minStake, Number(maxStake));
    if (maxPayout !== undefined) cfg.maxPayout = Math.max(1000, Number(maxPayout));
    if (maxMultiplier !== undefined) cfg.maxMultiplier = Math.max(1.2, Number(maxMultiplier));
    if (adscoinPer1000 !== undefined) cfg.adscoinPer1000 = Math.max(0, Number(adscoinPer1000));

    appendAdminGameLog(`Updated ${cfg.name} (Enabled: ${cfg.enabled}, Edge: ${cfg.houseEdgePct}%, MaxStake: ₦${cfg.maxStake.toLocaleString()})`);
    persistGamesNow();
    res.json({ success: true, gameConfig: cfg });
  });

  router.post("/admin/virtuals/config", requireAdmin, (req, res) => {
    const { roundDurationSec, marginPct, minStake, maxStake, maxPayout, aiCommentaryEnabled, sportsEnabled } = req.body || {};
    const vCfg = gamesStore.virtualConfig;
    if (roundDurationSec !== undefined) vCfg.roundDurationSec = Math.min(600, Math.max(30, Number(roundDurationSec)));
    if (marginPct !== undefined) vCfg.marginPct = Math.min(20, Math.max(1, Number(marginPct)));
    if (minStake !== undefined) vCfg.minStake = Math.max(10, Number(minStake));
    if (maxStake !== undefined) vCfg.maxStake = Math.max(vCfg.minStake, Number(maxStake));
    if (maxPayout !== undefined) vCfg.maxPayout = Math.max(5000, Number(maxPayout));
    if (aiCommentaryEnabled !== undefined) vCfg.aiCommentaryEnabled = Boolean(aiCommentaryEnabled);
    if (sportsEnabled && typeof sportsEnabled === "object") {
      vCfg.sportsEnabled = { ...vCfg.sportsEnabled, ...sportsEnabled };
    }

    appendAdminGameLog(`Updated Virtual Sports Config (Margin ${vCfg.marginPct}%, Timer ${vCfg.roundDurationSec}s)`);
    persistGamesNow();
    res.json({ success: true, virtualConfig: vCfg });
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

  router.post("/admin/virtuals/force-outcome", requireAdmin, (req, res) => {
    const { fixtureId, homeScore, awayScore } = req.body || {};
    const round = ensureVirtualRoundActive();
    const fixture = round.fixtures.find((f) => f.id === fixtureId);
    if (!fixture) return res.status(404).json({ error: "Virtual fixture not found." });

    fixture.forcedOutcome = {
      homeScore: Math.max(0, Math.floor(Number(homeScore ?? 2))),
      awayScore: Math.max(0, Math.floor(Number(awayScore ?? 1))),
    };
    appendAdminGameLog(
      `Locked Official Admin Outcome for ${fixture.homeShort} vs ${fixture.awayShort}: ${fixture.forcedOutcome.homeScore}-${fixture.forcedOutcome.awayScore}`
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
