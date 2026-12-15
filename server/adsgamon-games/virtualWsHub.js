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
  appendAdminGameLog,
  gamesStore,
  getPlayerControl,
  persistGamesNow,
  schedulePersistGames,
} from "./store.js";
import {
  ensureVirtualRoundActive,
  rotateVirtualRoundSync,
  simulateVirtualOutcome,
} from "./aiEngine.js";

let virtualWss = null;
let virtualPumpTimer = null;
let virtualHeartbeatTimer = null;

function getVirtualPhaseDurations() {
  const vCfg = gamesStore.virtualConfig || {};
  const playSec = Math.max(30, Number(vCfg.playDurationSec || vCfg.roundDurationSec || 270)); // 4-5m default 270s
  const waitSec = Math.max(15, Number(vCfg.waitDurationSec || 360)); // 5-7m default 360s
  const fullTimeSec = Math.min(20, Math.max(10, Math.round(waitSec * 0.04)));
  const prematchSec = Math.max(5, waitSec - fullTimeSec);
  return { playSec, waitSec, prematchSec, fullTimeSec };
}

const TEAM_PALETTES = {
  RMA: { primary: "#F8FAFC", secondary: "#FACC15", accent: "#1E293B" },
  MCI: { primary: "#38BDF8", secondary: "#FFFFFF", accent: "#0C4A6E" },
  ARS: { primary: "#EF4444", secondary: "#FFFFFF", accent: "#991B1B" },
  BAR: { primary: "#1D4ED8", secondary: "#DC2626", accent: "#FACC15" },
  LIV: { primary: "#DC2626", secondary: "#FEF08A", accent: "#7F1D1D" },
  BAY: { primary: "#E11D48", secondary: "#F8FAFC", accent: "#881337" },
  INT: { primary: "#2563EB", secondary: "#0F172A", accent: "#FACC15" },
  PSG: { primary: "#1E3A8A", secondary: "#EF4444", accent: "#F8FAFC" },
  LEV: { primary: "#DC2626", secondary: "#090D16", accent: "#FACC15" },
  CHE: { primary: "#1D4ED8", secondary: "#F8FAFC", accent: "#93C5FD" },
  BOS: { primary: "#16A34A", secondary: "#F8FAFC", accent: "#14532D" },
  DEN: { primary: "#1E3A8A", secondary: "#FACC15", accent: "#B91C1C" },
  LAL: { primary: "#7E22CE", secondary: "#FACC15", accent: "#F8FAFC" },
  DAL: { primary: "#0284C7", secondary: "#0F172A", accent: "#E2E8F0" },
  GSW: { primary: "#2563EB", secondary: "#FACC15", accent: "#F8FAFC" },
  OKC: { primary: "#0EA5E9", secondary: "#F97316", accent: "#F8FAFC" },
  MIL: { primary: "#15803D", secondary: "#FDE68A", accent: "#1E293B" },
  MIN: { primary: "#0F172A", secondary: "#38BDF8", accent: "#22C55E" },
  SIN: { primary: "#F97316", secondary: "#0F172A", accent: "#FFFFFF" },
  ALC: { primary: "#16A34A", secondary: "#FACC15", accent: "#FFFFFF" },
  DJO: { primary: "#2563EB", secondary: "#FFFFFF", accent: "#EF4444" },
  ZVE: { primary: "#0F172A", secondary: "#FACC15", accent: "#FFFFFF" },
  MED: { primary: "#0EA5E9", secondary: "#0F172A", accent: "#FFFFFF" },
  SWI: { primary: "#E11D48", secondary: "#FFFFFF", accent: "#FACC15" },
  SAB: { primary: "#7C3AED", secondary: "#F472B6", accent: "#FFFFFF" },
  GAU: { primary: "#10B981", secondary: "#FACC15", accent: "#0F172A" },
  VER: { primary: "#1E3A8A", secondary: "#EF4444", accent: "#FACC15" },
  LEC: { primary: "#DC2626", secondary: "#0F172A", accent: "#FACC15" },
  NOR: { primary: "#F97316", secondary: "#0F172A", accent: "#38BDF8" },
  HAM: { primary: "#EF4444", secondary: "#FACC15", accent: "#0F172A" },
  PIA: { primary: "#FB923C", secondary: "#1E293B", accent: "#FFFFFF" },
  RUS: { primary: "#0F172A", secondary: "#2DD4BF", accent: "#FFFFFF" },
};

const AI_BETTORS = [
  { id: "ai_p1", name: "K. Adeyemi", tier: "Diamond" },
  { id: "ai_p2", name: "T. Okoro", tier: "Platinum" },
  { id: "ai_p3", name: "S. Bello", tier: "Gold" },
  { id: "ai_p4", name: "M. Hassan", tier: "Diamond" },
  { id: "ai_p5", name: "D. Boateng", tier: "Gold" },
  { id: "ai_p6", name: "C. Eze", tier: "Platinum" },
];

const virtualArenaState = {
  roundNumber: 0,
  phase: "PREMATCH",
  paused: false,
  phaseStartedAt: Date.now(),
  phaseEndsAt: Date.now() + getVirtualPhaseDurations().prematchSec * 1000,
  progressPct: 0,
  targetSims: {},
  scheduledMoments: {},
  liveScores: {},
  liveStatsByFixture: {},
  tacticsByFixture: {},
  actorsByFixture: {},
  ballByFixture: {},
  activeEventBanner: {},
  eventFeeds: {},
  liveTickets: [],
  spectatorBets: [],
  arenaChat: [],
  multiplayerLeaderboard: [],
  aiSeedCount: 0,
};

function getLiveStakesByFixture() {
  const map = {};
  for (const t of virtualArenaState.liveTickets || []) {
    if (t.isAi || t.status !== "OPEN") continue;
    if (!map[t.fixtureId]) map[t.fixtureId] = {};
    map[t.fixtureId][t.pick] = Number(map[t.fixtureId][t.pick] || 0) + Number(t.stake || 0);
  }
  return map;
}

function getTeamPalette(kit, shortCode, fallbackPrimary, fallbackSecondary) {
  if (kit && kit.primary) return kit;
  return (
    TEAM_PALETTES[shortCode] || {
      primary: fallbackPrimary,
      secondary: fallbackSecondary,
      accent: "#0F172A",
    }
  );
}

function resolveUserFromToken(tokenOrId) {
  const session = resolveAuthSession(tokenOrId);
  if (session?.user) return session.user;
  return adsgamonStore.users[DEFAULT_USER_ID];
}

function getShortLastName(fullName, fallback) {
  if (!fullName) return fallback;
  const clean = String(fullName).split(" (")[0].trim();
  if (clean.includes(":")) return fallback;
  const parts = clean.split(" ");
  return parts[parts.length - 1] || clean;
}

function buildInitialActorsForFixture(fixture) {
  const homePalette = getTeamPalette(fixture.homeKit, fixture.homeShort, "#FACC15", "#0F172A");
  const awayPalette = getTeamPalette(fixture.awayKit, fixture.awayShort, "#38BDF8", "#0F172A");
  const actors = [];

  if (fixture.sport === "FOOTBALL") {
    const homeSlots = [
      [7, 50],
      [22, 24],
      [22, 74],
      [38, 38],
      [42, 63],
      [47, 22],
      [48, 50],
    ];
    const awaySlots = [
      [93, 50],
      [78, 24],
      [78, 74],
      [62, 38],
      [58, 63],
      [53, 78],
      [52, 50],
    ];
    const homeLineup = fixture.homeLineup || [];
    const awayLineup = fixture.awayLineup || [];
    for (let i = 0; i < 7; i++) {
      const hp = homeLineup[i] || { num: i + 1, name: `${fixture.homeShort} #${i + 1}`, pos: i === 0 ? "GK" : "MF", rating: 87 };
      actors.push({
        id: `${fixture.id}_h_${i}`,
        side: "HOME",
        teamShort: fixture.homeShort,
        num: hp.num,
        name: getShortLastName(hp.name, `#${hp.num}`),
        fullName: hp.name,
        pos: hp.pos,
        rating: hp.rating,
        x: homeSlots[i][0],
        y: homeSlots[i][1],
        vx: 0,
        vy: 0,
        action: i === 0 ? "READY" : "RUN",
        stamina: 99,
        palette: homePalette,
        hasBall: i === 6,
      });
      const ap = awayLineup[i] || { num: i + 1, name: `${fixture.awayShort} #${i + 1}`, pos: i === 0 ? "GK" : "MF", rating: 86 };
      actors.push({
        id: `${fixture.id}_a_${i}`,
        side: "AWAY",
        teamShort: fixture.awayShort,
        num: ap.num,
        name: getShortLastName(ap.name, `#${ap.num}`),
        fullName: ap.name,
        pos: ap.pos,
        rating: ap.rating,
        x: awaySlots[i][0],
        y: awaySlots[i][1],
        vx: 0,
        vy: 0,
        action: i === 0 ? "READY" : "RUN",
        stamina: 99,
        palette: awayPalette,
        hasBall: false,
      });
    }
    return { actors, ball: { x: 50, y: 50, speedKmh: 0, arcHeight: 0 } };
  }

  if (fixture.sport === "BASKETBALL") {
    const homeSlots = [
      [28, 50],
      [35, 22],
      [35, 78],
      [44, 34],
      [45, 66],
    ];
    const awaySlots = [
      [72, 50],
      [65, 22],
      [65, 78],
      [56, 34],
      [55, 66],
    ];
    const hl = fixture.homeLineup || [];
    const al = fixture.awayLineup || [];
    for (let i = 0; i < 5; i++) {
      const hp = hl[i] || { num: i * 4 + 3, name: `${fixture.homeShort} #${i + 1}`, pos: "G", rating: 88 };
      actors.push({
        id: `${fixture.id}_h_${i}`,
        side: "HOME",
        teamShort: fixture.homeShort,
        num: hp.num,
        name: getShortLastName(hp.name, `#${hp.num}`),
        fullName: hp.name,
        pos: hp.pos,
        rating: hp.rating,
        x: homeSlots[i][0],
        y: homeSlots[i][1],
        vx: 0,
        vy: 0,
        action: i === 0 ? "DRIBBLE" : "CUT",
        stamina: 99,
        palette: homePalette,
        hasBall: i === 0,
      });
      const ap = al[i] || { num: i * 5 + 2, name: `${fixture.awayShort} #${i + 1}`, pos: "G", rating: 87 };
      actors.push({
        id: `${fixture.id}_a_${i}`,
        side: "AWAY",
        teamShort: fixture.awayShort,
        num: ap.num,
        name: getShortLastName(ap.name, `#${ap.num}`),
        fullName: ap.name,
        pos: ap.pos,
        rating: ap.rating,
        x: awaySlots[i][0],
        y: awaySlots[i][1],
        vx: 0,
        vy: 0,
        action: "DEFEND",
        stamina: 99,
        palette: awayPalette,
        hasBall: false,
      });
    }
    return { actors, ball: { x: 28, y: 50, speedKmh: 0, arcHeight: 0 } };
  }

  if (fixture.sport === "TENNIS") {
    actors.push(
      {
        id: `${fixture.id}_h_0`,
        side: "HOME",
        teamShort: fixture.homeShort,
        num: 1,
        name: getShortLastName(fixture.homeTeam, fixture.homeShort),
        fullName: fixture.homeTeam,
        pos: "P1",
        rating: fixture.homeRating?.attack || 93,
        x: 16,
        y: 48,
        vx: 0,
        vy: 0,
        action: "SERVE",
        stamina: 99,
        palette: homePalette,
        hasBall: true,
      },
      {
        id: `${fixture.id}_a_0`,
        side: "AWAY",
        teamShort: fixture.awayShort,
        num: 2,
        name: getShortLastName(fixture.awayTeam, fixture.awayShort),
        fullName: fixture.awayTeam,
        pos: "P2",
        rating: fixture.awayRating?.attack || 92,
        x: 84,
        y: 52,
        vx: 0,
        vy: 0,
        action: "RETURN",
        stamina: 99,
        palette: awayPalette,
        hasBall: false,
      }
    );
    return { actors, ball: { x: 18, y: 48, speedKmh: 0, arcHeight: 0 } };
  }

  // MOTORSPORT (2 Hero Drivers + 4 Pack Cars)
  const hNum = fixture.homeLineup?.[0]?.num || 1;
  const aNum = fixture.awayLineup?.[0]?.num || 16;
  const hDriver = fixture.homeTeam.split(" (")[0];
  const aDriver = fixture.awayTeam.split(" (")[0];
  actors.push(
    {
      id: `${fixture.id}_h_0`,
      side: "HOME",
      teamShort: fixture.homeShort,
      num: hNum,
      name: getShortLastName(hDriver, fixture.homeShort),
      fullName: fixture.homeTeam,
      pos: "P1",
      rating: fixture.homeRating?.pace || 95,
      x: 0.04,
      y: 0.5,
      vx: 312,
      vy: 0,
      action: "GRID_LAUNCH",
      stamina: 100,
      palette: homePalette,
      hasBall: false,
      lap: 1,
      drs: false,
      tyre: "SOFT",
    },
    {
      id: `${fixture.id}_a_0`,
      side: "AWAY",
      teamShort: fixture.awayShort,
      num: aNum,
      name: getShortLastName(aDriver, fixture.awayShort),
      fullName: fixture.awayTeam,
      pos: "P2",
      rating: fixture.awayRating?.pace || 94,
      x: 0.025,
      y: 0.45,
      vx: 309,
      vy: 0,
      action: "GRID_LAUNCH",
      stamina: 100,
      palette: awayPalette,
      hasBall: false,
      lap: 1,
      drs: false,
      tyre: "SOFT",
    },
    {
      id: `${fixture.id}_pack_1`,
      side: "PACK",
      teamShort: "PACK",
      num: 55,
      name: "Sainz",
      fullName: "Carlos Sainz",
      pos: "P3",
      rating: 90,
      x: 0.99,
      y: 0.52,
      vx: 304,
      vy: 0,
      action: "CRUISE",
      stamina: 98,
      palette: { primary: "#0284C7", secondary: "#FFFFFF", accent: "#0F172A" },
      hasBall: false,
      lap: 1,
      drs: false,
      tyre: "MED",
    },
    {
      id: `${fixture.id}_pack_2`,
      side: "PACK",
      teamShort: "PACK",
      num: 14,
      name: "Alonso",
      fullName: "Fernando Alonso",
      pos: "P4",
      rating: 89,
      x: 0.96,
      y: 0.46,
      vx: 301,
      vy: 0,
      action: "CRUISE",
      stamina: 98,
      palette: { primary: "#10B981", secondary: "#FFFFFF", accent: "#064E3B" },
      hasBall: false,
      lap: 1,
      drs: false,
      tyre: "MED",
    }
  );
  return { actors, ball: { x: 50, y: 50, speedKmh: 312, arcHeight: 0 } };
}

function buildScheduledMoments(fixture, sim) {
  const moments = [];
  if (fixture.sport === "FOOTBALL") {
    const hg = Math.max(0, Number(sim.homeScore || 0));
    const ag = Math.max(0, Number(sim.awayScore || 0));
    const hAttack = (fixture.homeLineup || []).filter((p) => p.pos !== "GK");
    const aAttack = (fixture.awayLineup || []).filter((p) => p.pos !== "GK");
    const slots = [];
    for (let i = 0; i < hg; i++) slots.push("HOME");
    for (let i = 0; i < ag; i++) slots.push("AWAY");
    slots.sort(() => Math.random() - 0.5);
    const total = slots.length;
    slots.forEach((side, idx) => {
      const pct = Math.min(93, Math.max(12, Math.round(((idx + 1) / (total + 1)) * 88)));
      const pool = side === "HOME" ? hAttack : aAttack;
      const scorer = pool.length ? pool[pool.length - 1 - (idx % Math.min(3, pool.length))] : null;
      const shotSpeed = 98 + Math.floor(Math.random() * 24);
      moments.push({
        pct,
        side,
        triggered: false,
        scorerName: scorer ? `#${scorer.num} ${getShortLastName(scorer.name, fixture.homeShort)}` : side === "HOME" ? fixture.homeShort : fixture.awayShort,
        kind: "GOAL",
        label: `GOAL! ${scorer ? `#${scorer.num} ${getShortLastName(scorer.name, "")}` : side} · ${shotSpeed} km/h strike`,
        minute: Math.max(4, Math.min(90, Math.round((pct / 100) * 90))),
      });
    });
    // Add authentic real-life match incidents (Corners, Yellow Cards, Big Saves)
    const midH = hAttack[0] || { num: 8, name: fixture.homeShort };
    const midA = aAttack[0] || { num: 6, name: fixture.awayShort };
    moments.push(
      {
        pct: 14,
        side: "HOME",
        triggered: false,
        scorerName: `#${midH.num} ${getShortLastName(midH.name, fixture.homeShort)}`,
        kind: "CORNER",
        label: `CORNER KICK · #${midH.num} ${getShortLastName(midH.name, fixture.homeShort)} swings it toward the near post`,
        minute: 13,
      },
      {
        pct: 41,
        side: "AWAY",
        triggered: false,
        scorerName: `#${midA.num} ${getShortLastName(midA.name, fixture.awayShort)}`,
        kind: "YELLOW_CARD",
        label: `YELLOW CARD · #${midA.num} ${getShortLastName(midA.name, fixture.awayShort)} booked for tactical foul`,
        minute: 37,
      },
      {
        pct: 69,
        side: "HOME",
        triggered: false,
        scorerName: fixture.homeShort,
        kind: "VAR_CHECK",
        label: `HIGH TEMPO PRESSURE · Sweeping counter-attack splits midfield lines`,
        minute: 62,
      }
    );
    if (total === 0) {
      moments.push({
        pct: 48,
        side: "HOME",
        triggered: false,
        scorerName: fixture.homeShort,
        kind: "SAVE",
        label: `FINGER-TIP SAVE! Keeper denies top-corner curler`,
        minute: 44,
      });
    }
    return moments.sort((a, b) => a.pct - b.pct);
  }

  if (fixture.sport === "BASKETBALL") {
    const hl = fixture.homeLineup || [];
    const al = fixture.awayLineup || [];
    const checkpoints = [18, 36, 56, 76, 92];
    checkpoints.forEach((pct, i) => {
      const side = (i + (sim.winnerCode === "1" ? 0 : 1)) % 2 === 0 ? "HOME" : "AWAY";
      const pool = side === "HOME" ? hl : al;
      const shooter = pool.length ? pool[Math.max(0, pool.length - 1 - (i % pool.length))] : null;
      const play = i === 1 ? "CHASEDOWN BLOCK" : i % 2 === 0 ? "3PT SWISH" : "SLAM DUNK";
      moments.push({
        pct,
        side,
        triggered: false,
        scorerName: shooter ? `#${shooter.num} ${getShortLastName(shooter.name, "")}` : side,
        kind: play,
        label: `${play}! ${shooter ? `#${shooter.num} ${getShortLastName(shooter.name, "")}` : side} ignites arena`,
        minute: Math.round((pct / 100) * 48),
      });
    });
    return moments;
  }

  if (fixture.sport === "TENNIS") {
    const hLast = getShortLastName(fixture.homeTeam, fixture.homeShort);
    const aLast = getShortLastName(fixture.awayTeam, fixture.awayShort);
    const checkpoints = [22, 48, 72, 91];
    checkpoints.forEach((pct, i) => {
      const side = i === 3 ? (sim.winnerCode === "1" ? "HOME" : "AWAY") : i % 2 === 0 ? "HOME" : "AWAY";
      const name = side === "HOME" ? hLast : aLast;
      const spd = 198 + Math.floor(Math.random() * 21);
      const kind = i === 0 ? "ACE" : i === 3 ? "MATCH POINT" : "WINNER";
      moments.push({
        pct,
        side,
        triggered: false,
        scorerName: name,
        kind,
        label: `${kind}! ${name} fires ${spd} km/h down the line`,
        minute: i + 1,
      });
    });
    return moments;
  }

  // MOTORSPORT
  const hLast = getShortLastName(fixture.homeTeam.split(" (")[0], fixture.homeShort);
  const aLast = getShortLastName(fixture.awayTeam.split(" (")[0], fixture.awayShort);
  const winnerSide = sim.winnerCode === "1" ? "HOME" : "AWAY";
  return [
    {
      pct: 20,
      side: "HOME",
      triggered: false,
      scorerName: hLast,
      kind: "DRS_PASS",
      label: `DRS ACTIVE! ${hLast} clocks 334 km/h into Turn 1`,
      minute: 11,
    },
    {
      pct: 48,
      side: winnerSide === "HOME" ? "AWAY" : "HOME",
      triggered: false,
      scorerName: sim.safetyCar ? "RACE CONTROL" : aLast,
      kind: sim.safetyCar ? "SAFETY_CAR" : "FAST_LAP",
      label: sim.safetyCar
        ? `SAFETY CAR DEPLOYED · Pit lane undercut frenzy!`
        : `PURPLE SECTOR! ${aLast} sets 1:27.412 lap`,
      minute: 26,
    },
    {
      pct: 78,
      side: winnerSide,
      triggered: false,
      scorerName: winnerSide === "HOME" ? hLast : aLast,
      kind: "OVERTAKE",
      label: `LATE-BRAKING OVERTAKE! ${winnerSide === "HOME" ? hLast : aLast} seizes P1`,
      minute: 42,
    },
    {
      pct: 94,
      side: winnerSide,
      triggered: false,
      scorerName: winnerSide === "HOME" ? hLast : aLast,
      kind: "CHECKERED",
      label: `CHECKERED FLAG! ${winnerSide === "HOME" ? hLast : aLast} wins (+${sim.gapSec || 1.4}s)`,
      minute: 53,
    },
  ];
}

function initializeMatchdayRoundState(round) {
  const now = Date.now();
  const { prematchSec } = getVirtualPhaseDurations();
  virtualArenaState.roundNumber = round.roundNumber;
  virtualArenaState.phase = "PREMATCH";
  virtualArenaState.paused = false;
  virtualArenaState.phaseStartedAt = now;
  virtualArenaState.phaseEndsAt = now + prematchSec * 1000;
  virtualArenaState.progressPct = 0;
  virtualArenaState.targetSims = {};
  virtualArenaState.scheduledMoments = {};
  virtualArenaState.liveScores = {};
  virtualArenaState.liveStatsByFixture = {};
  virtualArenaState.tacticsByFixture = {};
  virtualArenaState.actorsByFixture = {};
  virtualArenaState.ballByFixture = {};
  virtualArenaState.activeEventBanner = {};
  virtualArenaState.eventFeeds = {};
  virtualArenaState.liveTickets = [];
  virtualArenaState.spectatorBets = [];
  virtualArenaState.aiSeedCount = 0;

  for (const f of round.fixtures || []) {
    const sim = simulateVirtualOutcome(f);
    virtualArenaState.targetSims[f.id] = sim;
    virtualArenaState.scheduledMoments[f.id] = buildScheduledMoments(f, sim);
    virtualArenaState.liveScores[f.id] = {
      home: 0,
      away: 0,
      display: f.sport === "MOTORSPORT" ? "GRID" : "0 - 0",
      clock: f.sport === "FOOTBALL" ? "0'" : f.sport === "BASKETBALL" ? "Q1 12:00" : f.sport === "TENNIS" ? "Warmup" : "Grid",
    };
    virtualArenaState.tacticsByFixture[f.id] = {
      HOME: f.homeFormation || "Balanced",
      AWAY: f.awayFormation || "Balanced",
    };
    virtualArenaState.liveStatsByFixture[f.id] = {
      momentum: 0,
      possessionHome: 50,
      possessionAway: 50,
      shotsHome: 0,
      shotsAway: 0,
      onTargetHome: 0,
      onTargetAway: 0,
      xgHome: 0,
      xgAway: 0,
      cornersHome: 0,
      cornersAway: 0,
      yellowHome: 0,
      yellowAway: 0,
      fgPctHome: 48,
      fgPctAway: 47,
      threePtHome: 0,
      threePtAway: 0,
      rebHome: 0,
      rebAway: 0,
      acesHome: 0,
      acesAway: 0,
      firstServeHome: 68,
      firstServeAway: 66,
      speedHome: 312,
      speedAway: 309,
      tyreWearHome: 100,
      tyreWearAway: 100,
    };
    const { actors, ball } = buildInitialActorsForFixture(f);
    virtualArenaState.actorsByFixture[f.id] = actors;
    virtualArenaState.ballByFixture[f.id] = ball;
    virtualArenaState.eventFeeds[f.id] = [
      {
        id: `ev_${crypto.randomBytes(3).toString("hex")}`,
        minute: 0,
        kind: "KICKOFF",
        text: `${f.leagueShort || f.league}: ${f.homeTeam} vs ${f.awayTeam} at ${f.venue}. Pre-match window open.`,
        side: "NEUTRAL",
        createdAt: new Date().toISOString(),
      },
    ];
  }

  seedAiPrematchBets(round.fixtures || [], 6);
}

function seedAiPrematchBets(fixtures, count = 3) {
  if (!fixtures.length) return;
  const stakes = [1500, 3000, 5000, 8500, 12500, 20000];
  for (let i = 0; i < count; i++) {
    const f = fixtures[Math.floor(Math.random() * fixtures.length)];
    if (!f || !f.markets?.length) continue;
    const mkt = f.markets[Math.floor(Math.random() * Math.min(3, f.markets.length))];
    const bot = AI_BETTORS[Math.floor(Math.random() * AI_BETTORS.length)];
    const stake = stakes[Math.floor(Math.random() * stakes.length)];
    virtualArenaState.liveTickets.unshift({
      id: `vbet_ai_${crypto.randomBytes(3).toString("hex")}`,
      userId: bot.id,
      userName: bot.name,
      vipTier: bot.tier,
      isAi: true,
      fixtureId: f.id,
      sport: f.sport,
      matchLabel: `${f.homeShort} vs ${f.awayShort}`,
      pick: mkt.code,
      pickLabel: mkt.label,
      odds: mkt.odds,
      stake,
      potentialPayout: Number((stake * mkt.odds).toFixed(2)),
      status: "OPEN",
      payout: 0,
      createdAt: new Date().toISOString(),
    });
  }
  if (virtualArenaState.liveTickets.length > 48) {
    virtualArenaState.liveTickets = virtualArenaState.liveTickets.slice(0, 48);
  }
}

function evaluateFixtureWin(fixture, sim, pick) {
  if (fixture.sport === "FOOTBALL") {
    return (
      pick === sim.winnerCode ||
      (pick === "1X" && (sim.winnerCode === "1" || sim.winnerCode === "X")) ||
      (pick === "OV2.5" && sim.homeScore + sim.awayScore >= 3) ||
      (pick === "GG" && sim.homeScore > 0 && sim.awayScore > 0)
    );
  }
  if (fixture.sport === "BASKETBALL") {
    const line = Number(fixture.totalLine || 216.5);
    return (
      pick === sim.winnerCode ||
      (pick === "SPREAD_1" && sim.homeScore - sim.awayScore >= 4.5) ||
      (pick === "OV_PTS" && sim.homeScore + sim.awayScore > line) ||
      (pick === "UN_PTS" && sim.homeScore + sim.awayScore < line) ||
      (pick === "HIGH_2H" && Boolean(sim.highSecondHalf))
    );
  }
  if (fixture.sport === "TENNIS") {
    return (
      pick === sim.winnerCode ||
      (pick === "SET1_1" && sim.set1Winner === "1") ||
      (pick === "OV_GAMES" && Number(sim.totalGames) > 21.5) ||
      (pick === "STRAIGHT_2_0" && Boolean(sim.straightSets)) ||
      (pick === "TIEBREAK_YES" && Boolean(sim.tiebreakPlayed))
    );
  }
  if (fixture.sport === "MOTORSPORT") {
    return (
      pick === sim.winnerCode ||
      (pick === "FAST_LAP_1" && sim.fastestLap === "1") ||
      (pick === "PODIUM_BOTH" && Boolean(sim.bothTop4)) ||
      (pick === "SAFETY_CAR" && Boolean(sim.safetyCar)) ||
      (pick === "GAP_UNDER_3S" && Number(sim.gapSec || 9) < 3.0)
    );
  }
  return false;
}

function awardVirtualCoins(userId, stake, ratePer1000 = 10) {
  const w = getWallet(userId);
  const earned = Math.max(1, Math.floor((stake / 1000) * ratePer1000));
  w.adscoinPoints = Number(w.adscoinPoints || 0) + earned;
  return earned;
}

function updateLiveActorMotion(fixture, pct, elapsedSec) {
  const actors = virtualArenaState.actorsByFixture[fixture.id] || [];
  const ball = virtualArenaState.ballByFixture[fixture.id] || { x: 50, y: 50, speedKmh: 0, arcHeight: 0 };
  const sim = virtualArenaState.targetSims[fixture.id];
  const moments = virtualArenaState.scheduledMoments[fixture.id] || [];
  const scoreState = virtualArenaState.liveScores[fixture.id] || { home: 0, away: 0, display: "0 - 0", clock: "0'" };

  // Trigger scheduled highlight moments
  for (const m of moments) {
    if (!m.triggered && pct >= m.pct) {
      m.triggered = true;
      virtualArenaState.activeEventBanner[fixture.id] = {
        id: `ban_${crypto.randomBytes(3).toString("hex")}`,
        kind: m.kind,
        side: m.side,
        label: m.label,
        scorerName: m.scorerName,
        expiresAt: Date.now() + 2800,
      };
      const feed = virtualArenaState.eventFeeds[fixture.id] || [];
      feed.unshift({
        id: `ev_${crypto.randomBytes(3).toString("hex")}`,
        minute: m.minute,
        kind: m.kind,
        text: m.label,
        side: m.side,
        createdAt: new Date().toISOString(),
      });
      virtualArenaState.eventFeeds[fixture.id] = feed.slice(0, 14);

      if (fixture.sport === "FOOTBALL" && m.kind === "GOAL") {
        if (m.side === "HOME") scoreState.home += 1;
        else scoreState.away += 1;
        scoreState.display = `${scoreState.home} - ${scoreState.away}`;
      }
      broadcastVirtual({
        type: "VIRTUAL_EVENT",
        fixtureId: fixture.id,
        sport: fixture.sport,
        banner: virtualArenaState.activeEventBanner[fixture.id],
      });
    }
  }

  // Expire event banners cleanly
  const banner = virtualArenaState.activeEventBanner[fixture.id];
  if (banner && Date.now() > banner.expiresAt) {
    delete virtualArenaState.activeEventBanner[fixture.id];
  }

  const stats = virtualArenaState.liveStatsByFixture[fixture.id];
  const tactics = virtualArenaState.tacticsByFixture[fixture.id] || {};
  const ratio = Math.min(1, Math.max(0, pct / 100));

  if (stats) {
    const hr = fixture.homeRating || { attack: 88, midfield: 88, form: 88 };
    const ar = fixture.awayRating || { attack: 88, midfield: 88, form: 88 };
    const midEdge = ((hr.midfield || hr.attack) - (ar.midfield || ar.attack)) * 0.65;
    const tacticBias =
      (tactics.HOME === "HIGH_PRESS" ? 5 : tactics.HOME === "COUNTER_SURGE" ? 3 : 0) -
      (tactics.AWAY === "HIGH_PRESS" ? 5 : tactics.AWAY === "COUNTER_SURGE" ? 3 : 0);
    const wavePoss = Math.round(50 + midEdge + tacticBias * 0.6 + Math.sin(elapsedSec * 0.9) * 5);
    stats.possessionHome = Math.min(68, Math.max(32, wavePoss));
    stats.possessionAway = 100 - stats.possessionHome;
    stats.momentum = Math.max(-95, Math.min(95, Math.round((stats.possessionHome - 50) * 2.2 + Math.sin(elapsedSec * 1.6) * 24)));

    if (fixture.sport === "FOOTBALL") {
      stats.shotsHome = Math.max(scoreState.home, Math.round(ratio * (6 + (hr.attack - 80) * 0.45)));
      stats.shotsAway = Math.max(scoreState.away, Math.round(ratio * (5 + (ar.attack - 80) * 0.42)));
      stats.onTargetHome = Math.max(scoreState.home, Math.round(stats.shotsHome * 0.48));
      stats.onTargetAway = Math.max(scoreState.away, Math.round(stats.shotsAway * 0.45));
      stats.xgHome = Number(Math.max(scoreState.home * 0.65, stats.shotsHome * 0.14 + scoreState.home * 0.35).toFixed(2));
      stats.xgAway = Number(Math.max(scoreState.away * 0.65, stats.shotsAway * 0.13 + scoreState.away * 0.35).toFixed(2));
      stats.cornersHome = Math.round(ratio * 5 + (tactics.HOME === "HIGH_PRESS" ? 2 : 0));
      stats.cornersAway = Math.round(ratio * 4 + (tactics.AWAY === "HIGH_PRESS" ? 2 : 0));
      stats.yellowHome = pct > 55 ? 1 : 0;
      stats.yellowAway = pct > 41 ? 1 : 0;
    } else if (fixture.sport === "BASKETBALL") {
      stats.fgPctHome = Math.min(61, Math.max(39, Math.round(47 + Math.sin(elapsedSec) * 5 + (hr.attack - 88) * 0.7)));
      stats.fgPctAway = Math.min(60, Math.max(38, Math.round(46 + Math.cos(elapsedSec) * 5 + (ar.attack - 88) * 0.7)));
      stats.threePtHome = Math.round(ratio * (11 + (hr.attack - 88) * 0.5));
      stats.threePtAway = Math.round(ratio * (10 + (ar.attack - 88) * 0.5));
      stats.rebHome = Math.round(ratio * 38);
      stats.rebAway = Math.round(ratio * 36);
    } else if (fixture.sport === "TENNIS") {
      stats.acesHome = Math.round(ratio * (7 + (hr.pace - 88) * 0.4));
      stats.acesAway = Math.round(ratio * (6 + (ar.pace - 88) * 0.4));
      stats.firstServeHome = Math.min(82, Math.max(58, Math.round(67 + Math.sin(elapsedSec * 0.7) * 4)));
      stats.firstServeAway = Math.min(81, Math.max(57, Math.round(65 + Math.cos(elapsedSec * 0.7) * 4)));
    } else if (fixture.sport === "MOTORSPORT") {
      stats.tyreWearHome = Math.max(42, Math.round(100 - ratio * 46));
      stats.tyreWearAway = Math.max(40, Math.round(100 - ratio * 48));
    }
  }

  if (fixture.sport === "FOOTBALL") {
    const min = Math.min(90, Math.max(1, Math.round(ratio * 90)));
    scoreState.clock = min >= 90 ? "90' FT" : `${min}'`;
    const activeMoment = virtualArenaState.activeEventBanner[fixture.id];
    const surgeX = activeMoment
      ? activeMoment.side === "HOME"
        ? 86
        : 14
      : 50 + Math.sin(elapsedSec * 1.35) * 32;
    const surgeY = activeMoment ? 50 + Math.sin(elapsedSec * 4) * 9 : 50 + Math.sin(elapsedSec * 2.2) * 28;
    ball.x = surgeX;
    ball.y = surgeY;
    ball.speedKmh = activeMoment ? 114 : Math.round(58 + Math.abs(Math.cos(elapsedSec * 2.1)) * 34);
    ball.arcHeight = activeMoment ? 12 : Math.abs(Math.sin(elapsedSec * 3.1)) * 5;

    let closestIdx = -1;
    let minDist = 999;
    actors.forEach((a, idx) => {
      if (a.pos === "GK") {
        a.x = a.side === "HOME" ? 6 + Math.sin(elapsedSec * 2) * 1.2 : 94 - Math.sin(elapsedSec * 2) * 1.2;
        a.y = 50 + Math.max(-10, Math.min(10, (ball.y - 50) * 0.35));
        a.action = Math.abs(ball.x - a.x) < 22 ? "DIVE_READY" : "READY";
      } else {
        const lane = idx % 6;
        const baseHomeX = a.side === "HOME" ? 20 + (lane % 3) * 19 : 80 - (lane % 3) * 19;
        const drift = (ball.x - 50) * 0.42;
        const targetX = Math.max(12, Math.min(88, baseHomeX + drift + Math.sin(elapsedSec * 1.9 + idx) * 6.5));
        const baseY = 18 + Math.floor(lane / 2) * 30;
        const targetY = Math.max(10, Math.min(90, baseY + Math.cos(elapsedSec * 2.3 + idx * 1.4) * 10));
        a.vx = targetX - a.x;
        a.vy = targetY - a.y;
        a.x = Number(targetX.toFixed(2));
        a.y = Number(targetY.toFixed(2));
        const d = Math.hypot(a.x - ball.x, a.y - ball.y);
        if (d < minDist) {
          minDist = d;
          closestIdx = idx;
        }
        a.action =
          activeMoment && activeMoment.side === a.side && lane >= 4
            ? activeMoment.kind === "GOAL"
              ? "CELEBRATE"
              : "SHOOT"
            : d < 14
              ? "PRESS"
              : "SPRINT";
      }
      a.hasBall = false;
      a.stamina = Math.max(66, Math.round(99 - ratio * (24 + (idx % 7))));
    });
    if (closestIdx >= 0 && actors[closestIdx]) {
      actors[closestIdx].hasBall = true;
      actors[closestIdx].action = activeMoment?.kind === "GOAL" ? "SHOOT" : "DRIBBLE";
    }
  } else if (fixture.sport === "BASKETBALL" && sim) {
    const hNow = Math.round(sim.homeScore * ratio);
    const aNow = Math.round(sim.awayScore * ratio);
    scoreState.home = hNow;
    scoreState.away = aNow;
    scoreState.display = `${hNow} - ${aNow}`;
    const q = Math.min(4, Math.floor(ratio * 4) + 1);
    const qRemMin = Math.max(0, 11 - Math.floor(((ratio * 4) % 1) * 12));
    const qRemSec = Math.floor(59 - (((ratio * 4) % 1) * 720) % 60);
    scoreState.clock = ratio >= 0.98 ? "FINAL" : `Q${q} ${String(qRemMin).padStart(2, "0")}:${String(Math.max(0, qRemSec)).padStart(2, "0")}`;

    const homePossession = Math.floor(elapsedSec / 3.0) % 2 === 0;
    const attackTargetX = homePossession ? 84 : 16;
    const activeMoment = virtualArenaState.activeEventBanner[fixture.id];

    ball.x = activeMoment ? (activeMoment.side === "HOME" ? 91 : 9) : attackTargetX + Math.sin(elapsedSec * 3.1) * 7;
    ball.y = activeMoment ? 50 : 50 + Math.cos(elapsedSec * 2.7) * 20;
    ball.arcHeight = activeMoment ? 16 : Math.abs(Math.sin(elapsedSec * 4.2)) * 6;
    ball.speedKmh = activeMoment ? 46 : 24;

    actors.forEach((a, idx) => {
      const isHome = a.side === "HOME";
      const onOffense = (isHome && homePossession) || (!isHome && !homePossession);
      const slot = idx % 5;
      const arcX = onOffense
        ? isHome
          ? 70 + (slot % 3) * 8
          : 30 - (slot % 3) * 8
        : isHome
          ? 78 - (slot % 2) * 7
          : 22 + (slot % 2) * 7;
      const spreadY = 16 + slot * 17;
      const nextX = Math.max(10, Math.min(90, arcX + Math.sin(elapsedSec * 2.4 + idx) * 6));
      const nextY = Math.max(12, Math.min(88, spreadY + Math.cos(elapsedSec * 2.1 + idx) * 8));
      a.vx = nextX - a.x;
      a.vy = nextY - a.y;
      a.x = Number(nextX.toFixed(2));
      a.y = Number(nextY.toFixed(2));
      a.hasBall = onOffense && slot === 0;
      a.action = activeMoment && activeMoment.side === a.side && slot === 0 ? "SHOOT_3PT" : onOffense ? "DRIVE" : "GUARD";
      a.stamina = Math.max(68, Math.round(99 - ratio * (22 + (idx % 5))));
    });
  } else if (fixture.sport === "TENNIS" && sim) {
    const setsH = ratio >= 0.96 ? sim.homeScore : ratio > 0.5 ? (sim.set1Winner === "1" ? 1 : 0) : 0;
    const setsA = ratio >= 0.96 ? sim.awayScore : ratio > 0.5 ? (sim.set1Winner === "2" ? 1 : 0) : 0;
    const gNum = Math.min(6, Math.floor((ratio * 12) % 7));
    scoreState.home = setsH;
    scoreState.away = setsA;
    scoreState.display = `${setsH} - ${setsA} (${gNum}:${Math.max(0, gNum - 1)})`;
    scoreState.clock = ratio >= 0.96 ? "MATCH" : `Set ${Math.min(3, setsH + setsA + 1)}`;

    const rallyPhase = elapsedSec * 3.8;
    const ballPing = (Math.sin(rallyPhase) + 1) / 2;
    ball.x = 14 + ballPing * 72;
    ball.y = 50 + Math.sin(rallyPhase * 0.72) * 26;
    ball.arcHeight = Math.sin(ballPing * Math.PI) * 14;
    ball.speedKmh = Math.round(172 + Math.abs(Math.cos(rallyPhase)) * 42);

    actors.forEach((a) => {
      const isHome = a.side === "HOME";
      const targetX = isHome ? 13 + Math.sin(elapsedSec * 1.9) * 3 : 87 - Math.sin(elapsedSec * 1.9) * 3;
      const targetY = Math.max(18, Math.min(82, isHome ? 50 + (ball.y - 50) * 0.7 : 50 + (ball.y - 50) * 0.72));
      a.vx = targetX - a.x;
      a.vy = targetY - a.y;
      a.x = Number(targetX.toFixed(2));
      a.y = Number(targetY.toFixed(2));
      a.hasBall = (isHome && ball.x < 24) || (!isHome && ball.x > 76);
      a.action = a.hasBall ? "FOREHAND_STRIKE" : "SPLIT_STEP";
      a.stamina = Math.max(72, Math.round(99 - ratio * 22));
    });
  } else if (fixture.sport === "MOTORSPORT" && sim) {
    const currentLap = Math.min(53, Math.max(1, Math.round(ratio * 53)));
    scoreState.clock = currentLap >= 53 ? "LAP 53/53" : `LAP ${currentLap}/53`;
    const homeLead = ratio > 0.78 ? sim.winnerCode === "1" : Math.sin(elapsedSec * 1.4) >= 0;
    const gapVal = Number((Math.max(0.18, (sim.gapSec || 1.6) * (0.4 + ratio * 0.6))).toFixed(2));
    scoreState.home = homeLead ? 1 : 2;
    scoreState.away = homeLead ? 2 : 1;
    scoreState.display = homeLead ? `P1 ${fixture.homeShort} (+${gapVal}s)` : `P1 ${fixture.awayShort} (+${gapVal}s)`;

    const baseTrackProgress = (elapsedSec * 0.16) % 1;
    actors.forEach((a, idx) => {
      let offset = 0;
      if (a.side === "HOME") offset = homeLead ? 0.025 : -0.012;
      else if (a.side === "AWAY") offset = homeLead ? -0.012 : 0.025;
      else offset = -0.06 - idx * 0.035;

      const prog = (baseTrackProgress + offset + 1) % 1;
      a.x = Number(prog.toFixed(4));
      a.y = idx % 2 === 0 ? 0.46 : 0.54;
      a.vx = Math.round(308 + (a.side === (homeLead ? "HOME" : "AWAY") ? 26 : 18) + Math.sin(elapsedSec * 3 + idx) * 11);
      a.drs = a.vx > 324;
      a.lap = currentLap;
      a.pos = a.side === "HOME" ? (homeLead ? "P1" : "P2") : a.side === "AWAY" ? (homeLead ? "P2" : "P1") : `P${idx + 1}`;
      a.action = a.drs ? "DRS_OVERTAKE" : sim.safetyCar && ratio > 0.44 && ratio < 0.62 ? "SAFETY_CAR" : "APEX_PUSH";
      a.stamina = Math.max(70, Math.round(100 - ratio * 25));
      if (stats && a.side === "HOME") stats.speedHome = a.vx;
      if (stats && a.side === "AWAY") stats.speedAway = a.vx;
    });
    ball.speedKmh = actors[0]?.vx || 320;
  }
}

function settleCurrentMatchday() {
  const round = ensureVirtualRoundActive();
  const fixturesMap = new Map((round.fixtures || []).map((f) => [f.id, f]));
  const vCfg = gamesStore.virtualConfig;
  const settledResults = [];

  for (const f of round.fixtures || []) {
    const sim = virtualArenaState.targetSims[f.id] || simulateVirtualOutcome(f);
    virtualArenaState.targetSims[f.id] = sim;
    virtualArenaState.liveScores[f.id] = {
      home: sim.homeScore,
      away: sim.awayScore,
      display: sim.scoreDisplay,
      clock: f.sport === "FOOTBALL" ? "FT" : f.sport === "BASKETBALL" ? "FINAL" : f.sport === "TENNIS" ? "FINAL" : "CHEQUERED",
    };
    settledResults.push({
      id: f.id,
      sport: f.sport,
      homeTeam: f.homeTeam,
      awayTeam: f.awayTeam,
      scoreDisplay: sim.scoreDisplay,
      winnerCode: sim.winnerCode,
      aiSummary: sim.commentary,
    });
  }
  if (settledResults.length > 0) {
    gamesStore.virtualState.lastResults = settledResults.slice(0, 8);
  }

  const wonHumanTickets = [];
  for (const t of virtualArenaState.liveTickets) {
    if (t.status !== "OPEN") continue;
    const f = fixturesMap.get(t.fixtureId);
    const sim = virtualArenaState.targetSims[t.fixtureId];
    if (!f || !sim) {
      t.status = "VOID";
      continue;
    }
    const won = evaluateFixtureWin(f, sim, t.pick);
    const payout = won ? Math.min(vCfg.maxPayout, Number((t.stake * t.odds).toFixed(2))) : 0;
    t.status = won ? "WON" : "LOST";
    t.payout = payout;
    t.scoreDisplay = sim.scoreDisplay;

    if (!t.isAi) {
      if (payout > 0) {
        recordWalletTransaction({
          userId: t.userId,
          type: "BET_PAYOUT",
          walletBucket: "MAIN",
          delta: payout,
          metadata: { vertical: `VIRTUAL_LIVE_${f.sport}`, matchId: f.id, score: sim.scoreDisplay },
        });
        wonHumanTickets.push(t);
      }
      awardVirtualCoins(t.userId, t.stake, 12);

      const entry = {
        id: `vlive_${crypto.randomBytes(4).toString("hex")}`,
        userId: t.userId,
        userName: t.userName,
        category: "VIRTUAL",
        gameKey: `VIRTUAL_${f.sport}`,
        gameName: `${f.homeTeam} vs ${f.awayTeam} (LIVE)`,
        sport: f.sport,
        stake: t.stake,
        multiplier: won ? t.odds : 0,
        payout,
        netProfit: Number((payout - t.stake).toFixed(2)),
        target: `${t.pickLabel} @ ${t.odds}x`,
        outcome: `${sim.scoreDisplay} · ${won ? "WON" : "LOST"}`,
        provableHash: sim.hash,
        status: "SETTLED",
        aiCommentary: sim.commentary,
        createdAt: new Date().toISOString(),
      };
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
        won,
        payout: entry.payout,
        provableHash: entry.provableHash,
        createdAt: entry.createdAt,
      });
      if (adsgamonStore.instantGamesHistory.length > 120) {
        adsgamonStore.instantGamesHistory = adsgamonStore.instantGamesHistory.slice(0, 120);
      }

      if (payout >= 25000) {
        pushNotification({
          category: "CASHOUT",
          title: `Live Virtual ${f.sport} Win: ₦${payout.toLocaleString()}`,
          message: `${t.userName} won on ${f.homeShort} vs ${f.awayShort} (${sim.scoreDisplay})`,
          severity: "success",
        });
      }
    }
  }

  // Settle spectator back bets
  const ticketMap = new Map(virtualArenaState.liveTickets.map((t) => [t.id, t]));
  for (const sb of virtualArenaState.spectatorBets) {
    if (sb.status !== "OPEN") continue;
    const backed = ticketMap.get(sb.targetTicketId);
    const won = backed && backed.status === "WON";
    const payout = won ? Math.min(vCfg.maxPayout, Number((sb.stake * backed.odds).toFixed(2))) : 0;
    sb.status = won ? "WON" : "LOST";
    sb.payout = payout;
    if (payout > 0) {
      recordWalletTransaction({
        userId: sb.userId,
        type: "BET_PAYOUT",
        walletBucket: "MAIN",
        delta: payout,
        metadata: { vertical: "VIRTUAL_SPECTATE_BACK", backedPlayer: sb.targetUserName },
      });
    }
  }

  // Rebuild live multiplayer leaderboard from settled tickets
  virtualArenaState.multiplayerLeaderboard = [...virtualArenaState.liveTickets]
    .filter((t) => t.status === "WON" && t.payout > 0)
    .sort((a, b) => b.payout - a.payout)
    .slice(0, 8)
    .map((t) => ({
      id: t.id,
      userName: t.userName,
      vipTier: t.vipTier,
      matchLabel: t.matchLabel,
      sport: t.sport,
      pickLabel: t.pickLabel,
      stake: t.stake,
      payout: t.payout,
      odds: t.odds,
    }));

  if (wonHumanTickets.length > 0) {
    persistNow();
    persistGamesNow();
  } else {
    schedulePersistGames();
  }

  broadcastVirtual({
    type: "VIRTUAL_SETTLED",
    snapshot: getVirtualLiveArenaSnapshot(DEFAULT_USER_ID),
  });
}

function broadcastVirtual(payload) {
  if (!virtualWss || virtualWss.clients.size === 0) return;
  let serialized = null;
  for (const client of virtualWss.clients) {
    if (client.readyState === 1) {
      if (!serialized) serialized = JSON.stringify(payload);
      try {
        client.send(serialized);
      } catch {
        // Ignore dead client sockets cleanly
      }
    }
  }
}

function pumpVirtualMatchday() {
  const now = Date.now();
  const round = ensureVirtualRoundActive();
  const { playSec, prematchSec, fullTimeSec } = getVirtualPhaseDurations();
  if (virtualArenaState.roundNumber !== round.roundNumber) {
    initializeMatchdayRoundState(round);
    broadcastVirtual({
      type: "VIRTUAL_SYNC",
      snapshot: getVirtualLiveArenaSnapshot(DEFAULT_USER_ID),
    });
    return;
  }

  if (virtualArenaState.paused || gamesStore.virtualConfig.roomMode === "PAUSED_MAINTENANCE") {
    return;
  }

  if (virtualArenaState.phase === "PREMATCH") {
    if (now >= virtualArenaState.phaseEndsAt) {
      const stakesByFixture = getLiveStakesByFixture();
      for (const f of round.fixtures || []) {
        if (
          f.forcedOutcome ||
          f.decisionMode ||
          (gamesStore.virtualConfig.decisionMode && gamesStore.virtualConfig.decisionMode !== "FAIR_AI")
        ) {
          const updatedSim = simulateVirtualOutcome(f, stakesByFixture[f.id] || null);
          virtualArenaState.targetSims[f.id] = updatedSim;
          virtualArenaState.scheduledMoments[f.id] = buildScheduledMoments(f, updatedSim);
        }
      }
      virtualArenaState.phase = "LIVE_EVENT";
      virtualArenaState.phaseStartedAt = now;
      virtualArenaState.phaseEndsAt = now + playSec * 1000;
      virtualArenaState.progressPct = 0;
      broadcastVirtual({
        type: "VIRTUAL_SYNC",
        snapshot: getVirtualLiveArenaSnapshot(DEFAULT_USER_ID),
      });
    } else {
      if (virtualArenaState.aiSeedCount < 6 && Math.random() < 0.25) {
        virtualArenaState.aiSeedCount += 1;
        seedAiPrematchBets(round.fixtures || [], 1);
      }
      broadcastVirtual({
        type: "VIRTUAL_TICK",
        phase: virtualArenaState.phase,
        paused: virtualArenaState.paused,
        playDurationSec: playSec,
        waitDurationSec: prematchSec + fullTimeSec,
        decisionMode: gamesStore.virtualConfig.decisionMode || "FAIR_AI",
        roomMode: gamesStore.virtualConfig.roomMode || "LIVE_BROADCAST",
        secondsRemaining: Math.max(0, Math.ceil((virtualArenaState.phaseEndsAt - now) / 1000)),
        progressPct: 0,
        liveScores: virtualArenaState.liveScores,
        liveStatsByFixture: virtualArenaState.liveStatsByFixture,
        tacticsByFixture: virtualArenaState.tacticsByFixture,
        liveTickets: virtualArenaState.liveTickets.slice(0, 24),
      });
    }
    return;
  }

  if (virtualArenaState.phase === "LIVE_EVENT") {
    const elapsedMs = now - virtualArenaState.phaseStartedAt;
    const totalMs = Math.max(1000, virtualArenaState.phaseEndsAt - virtualArenaState.phaseStartedAt);
    const pct = Math.min(100, Math.max(0, (elapsedMs / totalMs) * 100));
    virtualArenaState.progressPct = Number(pct.toFixed(1));
    const elapsedSec = elapsedMs / 1000;

    for (const f of round.fixtures || []) {
      updateLiveActorMotion(f, pct, elapsedSec);
    }

    if (now >= virtualArenaState.phaseEndsAt) {
      virtualArenaState.phase = "FULL_TIME";
      virtualArenaState.phaseStartedAt = now;
      virtualArenaState.phaseEndsAt = now + fullTimeSec * 1000;
      virtualArenaState.progressPct = 100;
      settleCurrentMatchday();
    } else {
      broadcastVirtual({
        type: "VIRTUAL_TICK",
        phase: virtualArenaState.phase,
        paused: virtualArenaState.paused,
        playDurationSec: playSec,
        waitDurationSec: prematchSec + fullTimeSec,
        decisionMode: gamesStore.virtualConfig.decisionMode || "FAIR_AI",
        roomMode: gamesStore.virtualConfig.roomMode || "LIVE_BROADCAST",
        secondsRemaining: Math.max(0, Math.ceil((virtualArenaState.phaseEndsAt - now) / 1000)),
        progressPct: virtualArenaState.progressPct,
        liveScores: virtualArenaState.liveScores,
        liveStatsByFixture: virtualArenaState.liveStatsByFixture,
        tacticsByFixture: virtualArenaState.tacticsByFixture,
        actorsByFixture: virtualArenaState.actorsByFixture,
        ballByFixture: virtualArenaState.ballByFixture,
        activeEventBanner: virtualArenaState.activeEventBanner,
        eventFeeds: virtualArenaState.eventFeeds,
      });
    }
    return;
  }

  if (virtualArenaState.phase === "FULL_TIME") {
    if (now >= virtualArenaState.phaseEndsAt) {
      const nextRound = rotateVirtualRoundSync();
      initializeMatchdayRoundState(nextRound);
      schedulePersistGames();
      broadcastVirtual({
        type: "VIRTUAL_SYNC",
        snapshot: getVirtualLiveArenaSnapshot(DEFAULT_USER_ID),
      });
    }
  }
}

export function notifyVirtualRoundRotated() {
  const round = ensureVirtualRoundActive();
  initializeMatchdayRoundState(round);
  broadcastVirtual({
    type: "VIRTUAL_SYNC",
    snapshot: getVirtualLiveArenaSnapshot(DEFAULT_USER_ID),
  });
}

export function applyAdminFixtureDecisionSync(fixtureId = null) {
  const round = ensureVirtualRoundActive();
  const stakesByFixture = getLiveStakesByFixture();
  const targets = fixtureId
    ? (round.fixtures || []).filter((f) => f.id === fixtureId)
    : round.fixtures || [];

  for (const f of targets) {
    const newSim = simulateVirtualOutcome(f, stakesByFixture[f.id] || null);
    virtualArenaState.targetSims[f.id] = newSim;
    const rebuiltMoments = buildScheduledMoments(f, newSim);
    if (virtualArenaState.phase === "LIVE_EVENT" && f.sport === "FOOTBALL") {
      let curH = 0;
      let curA = 0;
      for (const m of rebuiltMoments) {
        if (m.pct <= virtualArenaState.progressPct) {
          m.triggered = true;
          if (m.kind === "GOAL") {
            if (m.side === "HOME") curH += 1;
            else curA += 1;
          }
        }
      }
      if (virtualArenaState.liveScores[f.id]) {
        virtualArenaState.liveScores[f.id].home = curH;
        virtualArenaState.liveScores[f.id].away = curA;
        virtualArenaState.liveScores[f.id].display = `${curH} - ${curA}`;
      }
    }
    virtualArenaState.scheduledMoments[f.id] = rebuiltMoments;
    const { actors, ball } = buildInitialActorsForFixture(f);
    if (virtualArenaState.phase === "PREMATCH") {
      virtualArenaState.actorsByFixture[f.id] = actors;
      virtualArenaState.ballByFixture[f.id] = ball;
    }
  }

  broadcastVirtual({
    type: "VIRTUAL_SYNC",
    snapshot: getVirtualLiveArenaSnapshot(DEFAULT_USER_ID),
  });
}

export function applyVirtualPhaseControl(action) {
  const now = Date.now();
  const round = ensureVirtualRoundActive();
  const { playSec, prematchSec } = getVirtualPhaseDurations();
  const act = String(action || "").toUpperCase();

  if (act === "START_LIVE_NOW" || act === "SKIP_WAIT") {
    const stakesByFixture = getLiveStakesByFixture();
    for (const f of round.fixtures || []) {
      const sim = simulateVirtualOutcome(f, stakesByFixture[f.id] || null);
      virtualArenaState.targetSims[f.id] = sim;
      virtualArenaState.scheduledMoments[f.id] = buildScheduledMoments(f, sim);
    }
    virtualArenaState.phase = "LIVE_EVENT";
    virtualArenaState.paused = false;
    virtualArenaState.phaseStartedAt = now;
    virtualArenaState.phaseEndsAt = now + playSec * 1000;
    virtualArenaState.progressPct = 0;
  } else if (act === "ENTER_WAIT_NOW") {
    virtualArenaState.phase = "PREMATCH";
    virtualArenaState.paused = false;
    virtualArenaState.phaseStartedAt = now;
    virtualArenaState.phaseEndsAt = now + prematchSec * 1000;
    virtualArenaState.progressPct = 0;
  } else if (act === "SETTLE_NOW") {
    virtualArenaState.phase = "FULL_TIME";
    virtualArenaState.paused = false;
    virtualArenaState.phaseStartedAt = now;
    virtualArenaState.phaseEndsAt = now + 15000;
    virtualArenaState.progressPct = 100;
    settleCurrentMatchday();
    return getVirtualLiveArenaSnapshot(DEFAULT_USER_ID);
  } else if (act === "PAUSE") {
    virtualArenaState.paused = true;
  } else if (act === "RESUME") {
    virtualArenaState.paused = false;
    if (virtualArenaState.phaseEndsAt <= now) {
      virtualArenaState.phaseEndsAt = now + (virtualArenaState.phase === "LIVE_EVENT" ? playSec : prematchSec) * 1000;
    }
  } else if (act === "SYNC_CONFIG_TIMERS") {
    if (virtualArenaState.phase === "PREMATCH") {
      virtualArenaState.phaseEndsAt = virtualArenaState.phaseStartedAt + prematchSec * 1000;
      if (virtualArenaState.phaseEndsAt <= now) virtualArenaState.phaseEndsAt = now + 10000;
    } else if (virtualArenaState.phase === "LIVE_EVENT") {
      virtualArenaState.phaseEndsAt = virtualArenaState.phaseStartedAt + playSec * 1000;
      if (virtualArenaState.phaseEndsAt <= now) virtualArenaState.phaseEndsAt = now + 5000;
    }
  }

  broadcastVirtual({
    type: "VIRTUAL_SYNC",
    snapshot: getVirtualLiveArenaSnapshot(DEFAULT_USER_ID),
  });
  return getVirtualLiveArenaSnapshot(DEFAULT_USER_ID);
}

export function applyVirtualTacticalCall(user, { fixtureId, side = "HOME", tactic = "HIGH_PRESS" }) {
  const round = ensureVirtualRoundActive();
  const fixture = (round.fixtures || []).find((f) => f.id === fixtureId);
  if (!fixture) throw new Error("Fixture not found in active matchday.");

  const cleanSide = side === "AWAY" ? "AWAY" : "HOME";
  const allowed = ["HIGH_PRESS", "COUNTER_SURGE", "LOCKDOWN", "CLUTCH_PLAY"];
  const cleanTactic = allowed.includes(String(tactic).toUpperCase()) ? String(tactic).toUpperCase() : "HIGH_PRESS";

  if (!virtualArenaState.tacticsByFixture[fixtureId]) {
    virtualArenaState.tacticsByFixture[fixtureId] = { HOME: "Balanced", AWAY: "Balanced" };
  }
  virtualArenaState.tacticsByFixture[fixtureId][cleanSide] = cleanTactic;

  const teamShort = cleanSide === "HOME" ? fixture.homeShort : fixture.awayShort;
  const coachName = cleanSide === "HOME" ? fixture.homeCoach || teamShort : fixture.awayCoach || teamShort;
  const tacticLabels = {
    HIGH_PRESS: "HIGH PRESS",
    COUNTER_SURGE: "COUNTER SURGE",
    LOCKDOWN: "LOCKDOWN BLOCK",
    CLUTCH_PLAY: "CLUTCH STAR PLAY",
  };
  const label = `COACH CALL · ${coachName} deploys ${teamShort} ${tacticLabels[cleanTactic]}!`;

  virtualArenaState.activeEventBanner[fixtureId] = {
    id: `ban_${crypto.randomBytes(3).toString("hex")}`,
    kind: "TACTICAL_CALL",
    side: cleanSide,
    label,
    scorerName: user?.fullName || coachName,
    expiresAt: Date.now() + 2600,
  };

  const evItem = {
    id: `ev_${crypto.randomBytes(3).toString("hex")}`,
    minute: Math.max(1, Math.round((virtualArenaState.progressPct / 100) * 90)),
    kind: "TACTICAL_CALL",
    text: `${label} (Called by ${user?.fullName || "Coach"})`,
    side: cleanSide,
    createdAt: new Date().toISOString(),
  };
  const feed = virtualArenaState.eventFeeds[fixtureId] || [];
  feed.unshift(evItem);
  virtualArenaState.eventFeeds[fixtureId] = feed.slice(0, 14);

  broadcastVirtual({
    type: "VIRTUAL_TACTIC",
    fixtureId,
    tacticsByFixture: virtualArenaState.tacticsByFixture,
    banner: virtualArenaState.activeEventBanner[fixtureId],
    event: evItem,
    eventFeeds: virtualArenaState.eventFeeds,
  });

  return {
    fixtureId,
    side: cleanSide,
    tactic: cleanTactic,
    label,
    tactics: virtualArenaState.tacticsByFixture[fixtureId],
    banner: virtualArenaState.activeEventBanner[fixtureId],
    event: evItem,
  };
}

export function getVirtualLiveArenaSnapshot(viewerUserId = DEFAULT_USER_ID) {
  const now = Date.now();
  const round = ensureVirtualRoundActive();
  const { playSec, waitSec } = getVirtualPhaseDurations();
  if (virtualArenaState.roundNumber !== round.roundNumber) {
    initializeMatchdayRoundState(round);
  }
  return {
    roundNumber: virtualArenaState.roundNumber,
    phase: virtualArenaState.phase,
    paused: virtualArenaState.paused,
    playDurationSec: playSec,
    waitDurationSec: waitSec,
    decisionMode: gamesStore.virtualConfig.decisionMode || "FAIR_AI",
    roomMode: gamesStore.virtualConfig.roomMode || "LIVE_BROADCAST",
    serverNow: now,
    secondsRemaining: Math.max(0, Math.ceil((virtualArenaState.phaseEndsAt - now) / 1000)),
    progressPct: virtualArenaState.progressPct,
    liveScores: virtualArenaState.liveScores,
    liveStatsByFixture: virtualArenaState.liveStatsByFixture,
    tacticsByFixture: virtualArenaState.tacticsByFixture,
    actorsByFixture: virtualArenaState.actorsByFixture,
    ballByFixture: virtualArenaState.ballByFixture,
    activeEventBanner: virtualArenaState.activeEventBanner,
    eventFeeds: virtualArenaState.eventFeeds,
    liveTickets: virtualArenaState.liveTickets.slice(0, 28),
    myTickets: virtualArenaState.liveTickets.filter((t) => !t.isAi && t.userId === viewerUserId).slice(0, 15),
    spectatorBets: virtualArenaState.spectatorBets.filter((s) => s.userId === viewerUserId).slice(0, 10),
    arenaChat: virtualArenaState.arenaChat.slice(-30),
    multiplayerLeaderboard: virtualArenaState.multiplayerLeaderboard,
  };
}

export function placeLiveVirtualMultiplayerTicket(user, { matchId, pick, stake = 500 }) {
  const round = ensureVirtualRoundActive();
  if (virtualArenaState.roundNumber !== round.roundNumber) {
    initializeMatchdayRoundState(round);
  }
  if (gamesStore.virtualConfig.roomMode === "PAUSED_MAINTENANCE") {
    throw new Error("Virtual Sports Room is temporarily paused by Administrator.");
  }
  if (virtualArenaState.phase === "FULL_TIME" || (virtualArenaState.phase === "LIVE_EVENT" && virtualArenaState.progressPct >= 75)) {
    throw new Error("Live kickoff betting window closed past 75% match progress — wait for next round.");
  }

  const vCfg = gamesStore.virtualConfig;
  const ctrl = getPlayerControl(user.id);
  if (ctrl.isBannedFromGames) {
    throw new Error("Your account gaming privileges are restricted. Contact Admin Support.");
  }
  const numStake = Number(stake);
  if (!Number.isFinite(numStake) || numStake < vCfg.minStake) {
    throw new Error(`Minimum virtual stake is ₦${vCfg.minStake.toLocaleString()}.`);
  }
  const maxAllowed = ctrl.customMaxStake ? Math.min(vCfg.maxStake, Number(ctrl.customMaxStake)) : vCfg.maxStake;
  if (numStake > maxAllowed) {
    throw new Error(`Maximum allowed virtual stake is ₦${maxAllowed.toLocaleString()}.`);
  }

  const fixture = (round.fixtures || []).find((f) => f.id === matchId);
  if (!fixture) throw new Error("Virtual fixture not found in current round.");
  if (vCfg.sportsEnabled?.[fixture.sport] === false) {
    throw new Error(`${fixture.sport} virtuals are currently paused by Administrator.`);
  }
  const market = (fixture.markets || []).find((m) => m.code === pick);
  if (!market) throw new Error(`Invalid market '${pick}' for ${fixture.sport}.`);

  const cleanStake = Number(numStake.toFixed(2));
  recordWalletTransaction({
    userId: user.id,
    type: "BET_STAKE",
    walletBucket: "MAIN",
    delta: -cleanStake,
    metadata: { vertical: `VIRTUAL_LIVE_${fixture.sport}`, matchId: fixture.id, pick },
  });

  const ticket = {
    id: `vbet_${crypto.randomBytes(4).toString("hex")}`,
    userId: user.id,
    userName: user.fullName || "VIP Player",
    vipTier: user.vipTier || "Bronze",
    isAi: false,
    fixtureId: fixture.id,
    sport: fixture.sport,
    matchLabel: `${fixture.homeShort} vs ${fixture.awayShort}`,
    pick: market.code,
    pickLabel: market.label,
    odds: market.odds,
    stake: cleanStake,
    potentialPayout: Math.min(vCfg.maxPayout, Number((cleanStake * market.odds).toFixed(2))),
    status: "OPEN",
    payout: 0,
    createdAt: new Date().toISOString(),
  };

  virtualArenaState.liveTickets.unshift(ticket);
  if (virtualArenaState.liveTickets.length > 60) {
    virtualArenaState.liveTickets = virtualArenaState.liveTickets.slice(0, 60);
  }
  appendAdminGameLog(`Live Virtual Multiplayer Ticket: ${user.fullName} staked ₦${cleanStake.toLocaleString()} on ${ticket.matchLabel} (${ticket.pickLabel})`);
  persistNow();
  schedulePersistGames();

  broadcastVirtual({
    type: "VIRTUAL_BET_PLACED",
    ticket,
    liveTickets: virtualArenaState.liveTickets.slice(0, 28),
  });

  return { ticket, wallet: getWallet(user.id) };
}

export function placeVirtualSpectatorBet(user, { targetTicketId, stake = 500 }) {
  if (virtualArenaState.phase === "FULL_TIME" || (virtualArenaState.phase === "LIVE_EVENT" && virtualArenaState.progressPct >= 65)) {
    throw new Error("Spectator backing closed past 65% match progress.");
  }
  const target = virtualArenaState.liveTickets.find((t) => t.id === targetTicketId && t.status === "OPEN");
  if (!target) throw new Error("Target live ticket is no longer open.");

  const vCfg = gamesStore.virtualConfig;
  const numStake = Number(stake);
  if (!Number.isFinite(numStake) || numStake < vCfg.minStake || numStake > vCfg.maxStake) {
    throw new Error(`Stake must be between ₦${vCfg.minStake.toLocaleString()} and ₦${vCfg.maxStake.toLocaleString()}.`);
  }

  const cleanStake = Number(numStake.toFixed(2));
  recordWalletTransaction({
    userId: user.id,
    type: "BET_STAKE",
    walletBucket: "MAIN",
    delta: -cleanStake,
    metadata: { vertical: "VIRTUAL_SPECTATE_BACK", targetTicketId, targetUser: target.userName },
  });

  const specBet = {
    id: `vspec_${crypto.randomBytes(4).toString("hex")}`,
    userId: user.id,
    userName: user.fullName || "VIP Player",
    targetTicketId: target.id,
    targetUserName: target.userName,
    matchLabel: target.matchLabel,
    pickLabel: target.pickLabel,
    odds: target.odds,
    stake: cleanStake,
    status: "OPEN",
    payout: 0,
    createdAt: new Date().toISOString(),
  };

  virtualArenaState.spectatorBets.unshift(specBet);
  persistNow();
  return { specBet, wallet: getWallet(user.id) };
}

export function postVirtualArenaChat(user, { text, fixtureId }) {
  const cleanText = String(text || "").trim().slice(0, 180);
  if (!cleanText) throw new Error("Message cannot be empty.");
  const msg = {
    id: `vchat_${crypto.randomBytes(3).toString("hex")}`,
    userId: user.id,
    userName: user.fullName || "VIP Player",
    vipTier: user.vipTier || "Bronze",
    fixtureId: fixtureId || null,
    text: cleanText,
    createdAt: new Date().toISOString(),
  };
  virtualArenaState.arenaChat.push(msg);
  if (virtualArenaState.arenaChat.length > 50) {
    virtualArenaState.arenaChat = virtualArenaState.arenaChat.slice(-50);
  }
  broadcastVirtual({
    type: "VIRTUAL_CHAT",
    message: msg,
    arenaChat: virtualArenaState.arenaChat.slice(-30),
  });
  return msg;
}

export function attachVirtualSportsWebSocket(httpServer) {
  const round = ensureVirtualRoundActive();
  if (virtualArenaState.roundNumber !== round.roundNumber) {
    initializeMatchdayRoundState(round);
  }

  if (!virtualWss) {
    virtualWss = new WebSocketServer({ noServer: true });

    httpServer.on("upgrade", (req, socket, head) => {
      const reqUrl = req.url || "";
      if (!reqUrl.startsWith("/ws/adsgamon-virtuals")) return;

      virtualWss.handleUpgrade(req, socket, head, (ws) => {
        virtualWss.emit("connection", ws, req);
      });
    });

    virtualWss.on("connection", (ws, req) => {
      const parsed = new URL(req.url || "/ws/adsgamon-virtuals", "http://localhost");
      const token = parsed.searchParams.get("token") || "";
      const user = resolveUserFromToken(token);
      ws.userId = user.id;
      ws.isAlive = true;

      ws.on("pong", () => {
        ws.isAlive = true;
      });
      ws.on("error", () => {
        // Prevent uncaught socket errors from crashing the hub
      });

      ws.send(
        JSON.stringify({
          type: "VIRTUAL_SYNC",
          snapshot: getVirtualLiveArenaSnapshot(user.id),
        })
      );

      ws.on("message", (rawBuf) => {
        try {
          const msg = JSON.parse(rawBuf.toString());
          if (msg.type === "CHAT" && msg.text) {
            const sender = adsgamonStore.users[ws.userId] || user;
            postVirtualArenaChat(sender, { text: msg.text, fixtureId: msg.fixtureId });
          } else if (msg.type === "REQUEST_SYNC") {
            ws.send(
              JSON.stringify({
                type: "VIRTUAL_SYNC",
                snapshot: getVirtualLiveArenaSnapshot(ws.userId),
              })
            );
          } else if (msg.type === "PING") {
            ws.isAlive = true;
            ws.send(JSON.stringify({ type: "PONG", ts: Date.now() }));
          }
        } catch {
          // Ignore malformed WS payloads cleanly
        }
      });
    });

    virtualWss.on("close", () => {
      if (virtualHeartbeatTimer) {
        clearInterval(virtualHeartbeatTimer);
        virtualHeartbeatTimer = null;
      }
      if (virtualPumpTimer) {
        clearInterval(virtualPumpTimer);
        virtualPumpTimer = null;
      }
    });
  }

  if (!virtualHeartbeatTimer) {
    virtualHeartbeatTimer = setInterval(() => {
      if (!virtualWss) return;
      for (const client of virtualWss.clients) {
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

  if (!virtualPumpTimer) {
    virtualPumpTimer = setInterval(pumpVirtualMatchday, 400);
  }

  return virtualWss;
}
