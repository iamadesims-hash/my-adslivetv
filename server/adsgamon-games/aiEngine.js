import crypto from "crypto";
import { GoogleGenAI } from "@google/genai";
import { TOP_10_LEAGUES, gamesStore } from "./store.js";

const AI_MODEL = process.env.GEMINI_GAMES_MODEL || "gemini-4-hydrogen";

let geminiClient = null;
function getGeminiClient() {
  const key = process.env.GEMINI_API_KEY;
  if (!key || key.startsWith("YOUR_") || key.startsWith("MY_")) return null;
  if (!geminiClient) {
    geminiClient = new GoogleGenAI({
      apiKey: key,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return geminiClient;
}

export function isGeminiGamesLive() {
  return Boolean(getGeminiClient());
}

function clampOdd(val, min = 1.12, max = 14.5) {
  return Number(Math.max(min, Math.min(max, val)).toFixed(2));
}

function generateTop10LeaguePairs(sportsEnabled = {}, focusLeagueCode = "ALL") {
  const pairs = [];
  for (const league of TOP_10_LEAGUES) {
    if (sportsEnabled[league.sport] === false) continue;
    if (focusLeagueCode && focusLeagueCode !== "ALL" && league.code !== focusLeagueCode) continue;

    const shuffled = [...league.teams].sort(() => Math.random() - 0.5);
    const matchCount =
      focusLeagueCode && focusLeagueCode !== "ALL"
        ? Math.floor(shuffled.length / 2)
        : league.code === "EPL" || league.code === "NBA" || league.code === "ATP_WTA"
          ? 2
          : 1;

    for (let i = 0; i + 1 < shuffled.length && i / 2 < matchCount; i += 2) {
      pairs.push([shuffled[i], shuffled[i + 1], league]);
    }
  }
  return pairs;
}

function pickConditions(sportKey) {
  if (sportKey === "FOOTBALL") {
    return ["Clear Floodlights · 18°C · Fast Turf", "Light Rain · 14°C · Slick Pitch", "Crisp Evening · 20°C · Dry Grass"][
      Math.floor(Math.random() * 3)
    ];
  }
  if (sportKey === "BASKETBALL") {
    return ["Arena Packed · High Tempo Index", "Playoff Intensity · Tight Rim Defense", "Fast Transition Pace · 104 Poss."][
      Math.floor(Math.random() * 3)
    ];
  }
  if (sportKey === "TENNIS") {
    return ["Dry Hard Court · Low Bounce", "Warm Sun · High Topspin Grip", "Evening Floodlights · Medium Speed"][
      Math.floor(Math.random() * 3)
    ];
  }
  return ["Dry Track · 29°C Asphalt · High DRS", "Damp Sector 3 · Intermediates Threat", "Optimal Grip · Soft Tyre Strategy"][
    Math.floor(Math.random() * 3)
  ];
}

function computeDerivedOdds(sportKey, homeTeam, awayTeam, marginPct = 6.0) {
  const edgeMult = 1 - Math.min(0.15, Math.max(0.01, marginPct / 100));
  const homePower =
    homeTeam.attack * 0.35 +
    (homeTeam.midfield || homeTeam.attack) * 0.2 +
    homeTeam.defense * 0.25 +
    (homeTeam.clutch || 88) * 0.1 +
    homeTeam.form * 0.1 +
    (sportKey === "FOOTBALL" ? 2.2 : 1.5);
  const awayPower =
    awayTeam.attack * 0.35 +
    (awayTeam.midfield || awayTeam.attack) * 0.2 +
    awayTeam.defense * 0.25 +
    (awayTeam.clutch || 88) * 0.1 +
    awayTeam.form * 0.1;
  const diff = (homePower - awayPower) / 10;

  if (sportKey === "FOOTBALL") {
    const rawH = 1 / (1 + Math.exp(-diff));
    const drawProb = 0.26 - Math.min(0.1, Math.abs(diff) * 0.05);
    const p1 = rawH * (1 - drawProb);
    const p2 = (1 - rawH) * (1 - drawProb);
    const p1x = Math.min(0.88, p1 + drawProb);
    const totalAtk = (homeTeam.attack + awayTeam.attack) / 2;
    const ov25Prob = Math.min(0.74, Math.max(0.42, 0.52 + (totalAtk - 89) * 0.03));
    const ggProb = Math.min(0.72, Math.max(0.4, 0.5 + (totalAtk - 89) * 0.025));

    return {
      markets: [
        { code: "1", label: `${homeTeam.short} Win`, odds: clampOdd(edgeMult / p1, 1.25, 7.5) },
        { code: "X", label: "Draw", odds: clampOdd(edgeMult / drawProb, 2.5, 5.2) },
        { code: "2", label: `${awayTeam.short} Win`, odds: clampOdd(edgeMult / p2, 1.25, 7.5) },
        { code: "1X", label: `${homeTeam.short} or Draw`, odds: clampOdd(edgeMult / p1x, 1.12, 2.35) },
        { code: "OV2.5", label: "Over 2.5 Goals", odds: clampOdd(edgeMult / ov25Prob, 1.38, 2.65) },
        { code: "GG", label: "Both Score (GG)", odds: clampOdd(edgeMult / ggProb, 1.42, 2.55) },
      ],
    };
  }

  if (sportKey === "BASKETBALL") {
    const p1 = Math.min(0.82, Math.max(0.18, 1 / (1 + Math.exp(-diff * 1.15))));
    const p2 = 1 - p1;
    const spreadVal = Number((Math.round(Math.abs(homePower - awayPower) * 0.8 + 2.5) - 0.5).toFixed(1));
    const fav = homePower >= awayPower ? homeTeam.short : awayTeam.short;
    const avgPts = Math.round(216 + (homeTeam.attack + awayTeam.attack - 180) * 1.4);

    return {
      totalLine: avgPts - 0.5,
      spreadLabel: `${fav} -${spreadVal}`,
      markets: [
        { code: "1", label: `${homeTeam.short} ML`, odds: clampOdd(edgeMult / p1, 1.18, 5.5) },
        { code: "2", label: `${awayTeam.short} ML`, odds: clampOdd(edgeMult / p2, 1.18, 5.5) },
        { code: "SPREAD_1", label: `${homeTeam.short} -${spreadVal}`, odds: clampOdd((1.91 * edgeMult) / 0.94, 1.72, 2.25) },
        { code: "OV_PTS", label: `Over ${avgPts - 0.5} Pts`, odds: clampOdd((1.88 * edgeMult) / 0.94, 1.65, 2.2) },
        { code: "UN_PTS", label: `Under ${avgPts - 0.5} Pts`, odds: clampOdd((1.88 * edgeMult) / 0.94, 1.65, 2.2) },
        { code: "HIGH_2H", label: "2nd Half Higher", odds: clampOdd((1.82 * edgeMult) / 0.94, 1.62, 2.15) },
      ],
    };
  }

  if (sportKey === "TENNIS") {
    const p1 = Math.min(0.84, Math.max(0.16, 1 / (1 + Math.exp(-diff * 1.25))));
    const p2 = 1 - p1;
    const straightProb = Math.max(0.28, Math.min(0.65, Math.max(p1, p2) * 0.72));
    return {
      totalLine: 21.5,
      markets: [
        { code: "1", label: `${homeTeam.short} Win`, odds: clampOdd(edgeMult / p1, 1.16, 5.8) },
        { code: "2", label: `${awayTeam.short} Win`, odds: clampOdd(edgeMult / p2, 1.16, 5.8) },
        { code: "SET1_1", label: `${homeTeam.short} Set 1`, odds: clampOdd(edgeMult / Math.min(0.8, p1 * 0.96), 1.22, 4.5) },
        { code: "OV_GAMES", label: "Over 21.5 Games", odds: clampOdd((1.86 * edgeMult) / 0.94, 1.65, 2.15) },
        { code: "STRAIGHT_2_0", label: "2-0 Straight Sets", odds: clampOdd(edgeMult / straightProb, 1.65, 3.6) },
        { code: "TIEBREAK_YES", label: "Tiebreak Played", odds: clampOdd((2.15 * edgeMult) / 0.94, 1.75, 2.85) },
      ],
    };
  }

  // MOTORSPORT H2H + Fastest Lap + Sub-3s Gap
  const p1 = Math.min(0.8, Math.max(0.2, 1 / (1 + Math.exp(-diff * 1.1))));
  const p2 = 1 - p1;
  return {
    markets: [
      { code: "1", label: `${homeTeam.short} H2H Win`, odds: clampOdd(edgeMult / p1, 1.22, 4.9) },
      { code: "2", label: `${awayTeam.short} H2H Win`, odds: clampOdd(edgeMult / p2, 1.22, 4.9) },
      { code: "FAST_LAP_1", label: `${homeTeam.short} Fastest Lap`, odds: clampOdd((2.45 * edgeMult) / 0.94, 1.85, 3.6) },
      { code: "PODIUM_BOTH", label: "Both Double Top-4", odds: clampOdd((2.05 * edgeMult) / 0.94, 1.65, 2.75) },
      { code: "SAFETY_CAR", label: "Safety Car Yes", odds: clampOdd((1.78 * edgeMult) / 0.94, 1.5, 2.2) },
      { code: "GAP_UNDER_3S", label: "Margin < 3.0s", odds: clampOdd((1.95 * edgeMult) / 0.94, 1.6, 2.45) },
    ],
  };
}

function buildFallbackScoutNote(sportKey, homeTeam, awayTeam) {
  if (sportKey === "FOOTBALL") {
    return `${homeTeam.coach || "Home Boss"} (${homeTeam.formation || "4-3-3"}) unleashes ${homeTeam.stars[0]} against ${awayTeam.name}'s ${awayTeam.defense} defense at ${homeTeam.venue}.`;
  }
  if (sportKey === "BASKETBALL") {
    return `${homeTeam.formation || "Pro Pace"} battle at ${homeTeam.venue}: ${homeTeam.stars[0]} duels ${awayTeam.stars[0]} (Clutch ${homeTeam.clutch || 90} vs ${awayTeam.clutch || 90}).`;
  }
  if (sportKey === "TENNIS") {
    return `${homeTeam.name} (${homeTeam.formation || "Baseline"}) vs ${awayTeam.name} on ${homeTeam.venue} — Pace ${homeTeam.pace || 90} vs Clutch ${awayTeam.clutch || 90}.`;
  }
  return `${homeTeam.formation || "DRS Aero"} duel at ${homeTeam.venue}: ${homeTeam.short} vs ${awayTeam.short} (Pace ${homeTeam.pace || 94}).`;
}

export function findTeamByIdOrShort(teamKey) {
  const target = String(teamKey || "").trim();
  for (const l of TOP_10_LEAGUES) {
    const found = l.teams.find((t) => t.id === target || t.short === target || t.name === target);
    if (found) return { team: found, league: l };
  }
  return null;
}

export function recomputeFixtureMarkets(fixture, preserveManualOdds = false) {
  const marginPct = Number(gamesStore.virtualConfig.marginPct || 6.0);
  const homeObj = {
    name: fixture.homeTeam,
    short: fixture.homeShort,
    ...(fixture.homeRating || { attack: 88, midfield: 86, defense: 86, clutch: 88, form: 88 }),
  };
  const awayObj = {
    name: fixture.awayTeam,
    short: fixture.awayShort,
    ...(fixture.awayRating || { attack: 88, midfield: 86, defense: 86, clutch: 88, form: 88 }),
  };
  const derived = computeDerivedOdds(fixture.sport, homeObj, awayObj, marginPct);
  if (preserveManualOdds && Array.isArray(fixture.markets) && fixture.markets.length > 0) {
    const manualMap = new Map(fixture.markets.map((m) => [m.code, m]));
    fixture.markets = derived.markets.map((m) => {
      const existing = manualMap.get(m.code);
      return existing && existing.adminEdited ? existing : m;
    });
  } else {
    fixture.markets = derived.markets;
  }
  if (derived.totalLine !== undefined) fixture.totalLine = derived.totalLine;
  if (derived.spreadLabel !== undefined) fixture.spreadLabel = derived.spreadLabel;
  return fixture;
}

export function applyAdminFixtureTeams(fixture, homeTeamId, awayTeamId) {
  if (homeTeamId) {
    const foundH = findTeamByIdOrShort(homeTeamId);
    if (foundH) {
      const h = foundH.team;
      fixture.homeTeam = h.name;
      fixture.homeShort = h.short;
      fixture.venue = h.venue;
      fixture.homeKit = h.kit || fixture.homeKit;
      fixture.homeCoach = h.coach || fixture.homeCoach;
      fixture.homeFormation = h.formation || fixture.homeFormation;
      fixture.homeStars = h.stars || fixture.homeStars;
      fixture.homeLineup = h.lineup || fixture.homeLineup;
      fixture.homeRating = {
        attack: h.attack,
        midfield: h.midfield || h.attack,
        defense: h.defense,
        pace: h.pace || 89,
        stamina: h.stamina || 90,
        clutch: h.clutch || 90,
        form: h.form,
      };
      if (foundH.league) {
        fixture.leagueCode = foundH.league.code;
        fixture.league = foundH.league.name;
        fixture.leagueShort = foundH.league.short;
        fixture.country = foundH.league.country;
        fixture.sport = foundH.league.sport;
      }
    }
  }
  if (awayTeamId) {
    const foundA = findTeamByIdOrShort(awayTeamId);
    if (foundA) {
      const a = foundA.team;
      fixture.awayTeam = a.name;
      fixture.awayShort = a.short;
      fixture.awayKit = a.kit || fixture.awayKit;
      fixture.awayCoach = a.coach || fixture.awayCoach;
      fixture.awayFormation = a.formation || fixture.awayFormation;
      fixture.awayStars = a.stars || fixture.awayStars;
      fixture.awayLineup = a.lineup || fixture.awayLineup;
      fixture.awayRating = {
        attack: a.attack,
        midfield: a.midfield || a.attack,
        defense: a.defense,
        pace: a.pace || 89,
        stamina: a.stamina || 90,
        clutch: a.clutch || 90,
        form: a.form,
      };
    }
  }
  recomputeFixtureMarkets(fixture, false);
  return fixture;
}

function buildFixtureObject(sportKey, home, away, leagueMeta, roundNumber, idx, marginPct) {
  const derived = computeDerivedOdds(sportKey, home, away, marginPct);
  return {
    id: `virt_${leagueMeta.code.toLowerCase()}_r${roundNumber}_${idx + 1}`,
    roundNumber,
    sport: sportKey,
    leagueCode: leagueMeta.code,
    league: leagueMeta.name,
    leagueShort: leagueMeta.short,
    country: leagueMeta.country,
    venue: home.venue,
    conditions: pickConditions(sportKey),
    homeTeam: home.name,
    awayTeam: away.name,
    homeShort: home.short,
    awayShort: away.short,
    homeKit: home.kit || { primary: "#FACC15", secondary: "#0F172A", accent: "#FFFFFF" },
    awayKit: away.kit || { primary: "#38BDF8", secondary: "#0F172A", accent: "#FFFFFF" },
    homeCoach: home.coach || null,
    awayCoach: away.coach || null,
    homeFormation: home.formation || null,
    awayFormation: away.formation || null,
    homeRating: {
      attack: home.attack,
      midfield: home.midfield || home.attack,
      defense: home.defense,
      pace: home.pace || 89,
      stamina: home.stamina || 90,
      clutch: home.clutch || 90,
      form: home.form,
    },
    awayRating: {
      attack: away.attack,
      midfield: away.midfield || away.attack,
      defense: away.defense,
      pace: away.pace || 89,
      stamina: away.stamina || 90,
      clutch: away.clutch || 90,
      form: away.form,
    },
    homeStars: home.stars,
    awayStars: away.stars,
    homeLineup: home.lineup || [],
    awayLineup: away.lineup || [],
    totalLine: derived.totalLine || null,
    spreadLabel: derived.spreadLabel || null,
    aiScoutNote: buildFallbackScoutNote(sportKey, home, away),
    markets: derived.markets,
    decisionMode: null,
    forcedOutcome: null,
  };
}

export async function generateVirtualFixturesBatch(roundNumber, focusLeagueCode = "ALL") {
  const marginPct = Number(gamesStore.virtualConfig.marginPct || 6.0);
  const sportsEnabled = gamesStore.virtualConfig.sportsEnabled || {};
  const pairs = generateTop10LeaguePairs(sportsEnabled, focusLeagueCode);
  const generated = pairs.map(([home, away, leagueMeta], idx) =>
    buildFixtureObject(leagueMeta.sport, home, away, leagueMeta, roundNumber, idx, marginPct)
  );

  const ai = getGeminiClient();
  if (ai && generated.length > 0) {
    try {
      const summaryInput = generated
        .slice(0, 6)
        .map((f) => `${f.id}|${f.sport}|${f.homeTeam} (${f.homeFormation || ""}) vs ${f.awayTeam} (${f.awayFormation || ""}) at ${f.venue}`)
        .join("\n");
      const response = await ai.models.generateContent({
        model: AI_MODEL,
        contents: `You are an elite sportsbook odds & tactical analyst. Write a sharp 1-sentence tactical scout preview (max 18 words each) for each fixture below. Return strict JSON array [{"id":"...","note":"..."}]:\n${summaryInput}`,
        config: {
          responseMimeType: "application/json",
        },
      });
      const notes = JSON.parse(response.text || "[]");
      if (Array.isArray(notes)) {
        const noteMap = new Map(notes.map((n) => [n.id, n.note]));
        for (const f of generated) {
          if (noteMap.has(f.id)) f.aiScoutNote = String(noteMap.get(f.id)).slice(0, 180);
        }
      }
      gamesStore.virtualState.aiProviderMode = `LIVE_GEMINI (${AI_MODEL})`;
    } catch {
      gamesStore.virtualState.aiProviderMode = "TACTICAL_AI_ENGINE";
    }
  } else {
    gamesStore.virtualState.aiProviderMode = "TACTICAL_AI_ENGINE";
  }

  return generated;
}

export function ensureVirtualRoundActive() {
  const now = Date.now();
  const playSec = Math.max(30, Number(gamesStore.virtualConfig.playDurationSec || gamesStore.virtualConfig.roundDurationSec || 270));
  const waitSec = Math.max(15, Number(gamesStore.virtualConfig.waitDurationSec || 360));
  const durationMs = (playSec + waitSec) * 1000;
  const hasTop10Schema =
    Array.isArray(gamesStore.virtualState.fixtures) &&
    gamesStore.virtualState.fixtures.length > 0 &&
    Boolean(gamesStore.virtualState.fixtures[0]?.leagueCode);

  if (!hasTop10Schema) {
    const roundNumber = gamesStore.virtualState.roundNumber || 401;
    const marginPct = Number(gamesStore.virtualConfig.marginPct || 6.0);
    const sportsEnabled = gamesStore.virtualConfig.sportsEnabled || {};
    const pairs = generateTop10LeaguePairs(sportsEnabled, "ALL");
    const seeded = pairs.map(([home, away, leagueMeta], idx) =>
      buildFixtureObject(leagueMeta.sport, home, away, leagueMeta, roundNumber, idx, marginPct)
    );
    gamesStore.virtualState.fixtures = seeded;
    gamesStore.virtualState.roundStartedAt = now;
    gamesStore.virtualState.roundEndsAt = now + durationMs;
  } else if (now >= gamesStore.virtualState.roundEndsAt) {
    rotateVirtualRoundSync();
  }

  return {
    ...gamesStore.virtualState,
    playDurationSec: playSec,
    waitDurationSec: waitSec,
    secondsRemaining: Math.max(0, Math.ceil((gamesStore.virtualState.roundEndsAt - now) / 1000)),
  };
}

export function rotateVirtualRoundSync() {
  const prevFixtures = gamesStore.virtualState.fixtures || [];
  const settledResults = prevFixtures.slice(0, 8).map((f) => {
    const sim = simulateVirtualOutcome(f);
    return {
      id: f.id,
      sport: f.sport,
      homeTeam: f.homeTeam,
      awayTeam: f.awayTeam,
      scoreDisplay: sim.scoreDisplay,
      winnerCode: sim.winnerCode,
      aiSummary: sim.commentary,
    };
  });

  const nextRound = (gamesStore.virtualState.roundNumber || 401) + 1;
  const now = Date.now();
  const playSec = Math.max(30, Number(gamesStore.virtualConfig.playDurationSec || gamesStore.virtualConfig.roundDurationSec || 270));
  const waitSec = Math.max(15, Number(gamesStore.virtualConfig.waitDurationSec || 360));
  const durationMs = (playSec + waitSec) * 1000;
  gamesStore.virtualState.lastResults = settledResults;
  gamesStore.virtualState.roundNumber = nextRound;
  gamesStore.virtualState.roundStartedAt = now;
  gamesStore.virtualState.roundEndsAt = now + durationMs;
  gamesStore.virtualState.fixtures = [];
  return ensureVirtualRoundActive();
}

export function simulateVirtualOutcome(fixture, liveStakesByMarket = null) {
  const seed = crypto.randomBytes(16).toString("hex");
  const hash = crypto.createHash("sha256").update(seed).digest("hex");
  const r1 = parseInt(hash.slice(0, 6), 16) / 0xffffff;
  const r2 = parseInt(hash.slice(6, 12), 16) / 0xffffff;
  const r3 = parseInt(hash.slice(12, 18), 16) / 0xffffff;

  const hr = fixture.homeRating || { attack: 88, defense: 86, form: 88, clutch: 88 };
  const ar = fixture.awayRating || { attack: 88, defense: 86, form: 88, clutch: 88 };
  let homeAdv = (hr.attack - ar.defense + (hr.form - ar.form) * 0.4 + ((hr.clutch || 88) - (ar.clutch || 88)) * 0.2) / 30;

  const activeDecisionMode = String(fixture.decisionMode || gamesStore.virtualConfig.decisionMode || "FAIR_AI").toUpperCase();
  const forced = fixture.forcedOutcome && typeof fixture.forcedOutcome === "object" ? { ...fixture.forcedOutcome } : null;

  // Apply explicit Admin forced scores or winner side override first
  if (forced && (forced.homeScore !== undefined && forced.homeScore !== null) && (forced.awayScore !== undefined && forced.awayScore !== null)) {
    const fh = Math.max(0, Math.floor(Number(forced.homeScore)));
    const fa = Math.max(0, Math.floor(Number(forced.awayScore)));
    const winnerCode = fh > fa ? "1" : fh === fa ? "X" : "2";
    const totalGames = fixture.sport === "TENNIS" ? Math.max(16, (fh + fa) * 9) : fh + fa;
    return {
      hash,
      homeScore: fh,
      awayScore: fa,
      scoreDisplay: fixture.sport === "TENNIS" ? `${fh} - ${fa} (${totalGames}g)` : fixture.sport === "MOTORSPORT" ? `P${fh <= fa ? "1" : "2"} vs P${fh <= fa ? "2" : "1"} (+1.42s)` : `${fh} - ${fa}`,
      winnerCode,
      set1Winner: fh >= fa ? "1" : "2",
      totalGames,
      straightSets: fixture.sport === "TENNIS" ? (fh === 2 && fa === 0) || (fa === 2 && fh === 0) : false,
      tiebreakPlayed: Boolean(forced.tiebreakPlayed ?? Math.abs(fh - fa) <= 1),
      highSecondHalf: Boolean(forced.highSecondHalf ?? true),
      safetyCar: Boolean(forced.safetyCar ?? false),
      bothTop4: true,
      fastestLap: fh >= fa ? "1" : "2",
      gapSec: Number(forced.gapSec || 1.42),
      decisionApplied: "ADMIN_EXACT_SCORE",
      commentary: `Admin Official Decision Result: ${fixture.homeTeam} ${fh} - ${fa} ${fixture.awayTeam}.`,
      timeline: [
        { minute: 15, text: "Opening tactical phase underway." },
        { minute: 68, text: `Decisive breakthrough settles scoreline (${fh}-${fa}).` },
      ],
    };
  }

  // Apply Room Decision Mode / winnerSide override when exact scores are not hardcoded
  let targetWinnerSide = forced?.winnerSide ? String(forced.winnerSide).toUpperCase() : null;
  if (!targetWinnerSide) {
    if (activeDecisionMode === "FAVOR_HOME") targetWinnerSide = "HOME";
    else if (activeDecisionMode === "FAVOR_AWAY") targetWinnerSide = "AWAY";
    else if (activeDecisionMode === "FAVOR_HOUSE" && liveStakesByMarket) {
      const hStake = Number(liveStakesByMarket["1"] || 0) + Number(liveStakesByMarket["1X"] || 0) * 0.5;
      const xStake = Number(liveStakesByMarket["X"] || 0);
      const aStake = Number(liveStakesByMarket["2"] || 0);
      if (fixture.sport === "FOOTBALL") {
        if (xStake <= hStake && xStake <= aStake && xStake < hStake * 0.7) targetWinnerSide = "DRAW";
        else targetWinnerSide = aStake < hStake ? "AWAY" : "HOME";
      } else {
        targetWinnerSide = aStake < hStake ? "AWAY" : "HOME";
      }
    } else if (activeDecisionMode === "FAVOR_PLAYER") {
      homeAdv += hr.attack >= ar.attack ? 1.2 : -1.2;
    }
  }

  if (fixture.sport === "FOOTBALL") {
    let hGoals = Math.max(0, Math.min(6, Math.floor(r1 * 3.1 + Math.max(-0.4, homeAdv * 0.7))));
    let aGoals = Math.max(0, Math.min(6, Math.floor(r2 * 2.9 - Math.max(-0.4, homeAdv * 0.5))));

    if (activeDecisionMode === "HIGH_SCORING" || forced?.ov25 === true) {
      if (hGoals + aGoals < 3) {
        hGoals += 2;
        aGoals += 1;
      }
    }
    if (forced?.gg === true) {
      hGoals = Math.max(1, hGoals);
      aGoals = Math.max(1, aGoals);
    } else if (forced?.gg === false) {
      if (targetWinnerSide === "AWAY") hGoals = 0;
      else aGoals = 0;
    }

    if (targetWinnerSide === "HOME" && hGoals <= aGoals) hGoals = aGoals + 1 + Math.floor(r3 * 2);
    else if (targetWinnerSide === "AWAY" && aGoals <= hGoals) aGoals = hGoals + 1 + Math.floor(r3 * 2);
    else if (targetWinnerSide === "DRAW") {
      const baseD = Math.max(hGoals, aGoals);
      hGoals = forced?.gg === false ? 0 : Math.min(3, Math.max(forced?.gg ? 1 : 0, baseD));
      aGoals = hGoals;
    }

    const winnerCode = hGoals > aGoals ? "1" : hGoals === aGoals ? "X" : "2";
    const starH = (fixture.homeStars?.[0] || fixture.homeShort).split(" (")[0];
    const starA = (fixture.awayStars?.[0] || fixture.awayShort).split(" (")[0];
    return {
      hash,
      homeScore: hGoals,
      awayScore: aGoals,
      scoreDisplay: `${hGoals} - ${aGoals}`,
      winnerCode,
      decisionApplied: targetWinnerSide || activeDecisionMode,
      commentary:
        hGoals > aGoals
          ? `${starH} inspires ${fixture.homeTeam} to a ${hGoals}-${aGoals} statement win over ${fixture.awayTeam}.`
          : aGoals > hGoals
            ? `${starA} silences ${fixture.venue} as ${fixture.awayTeam} claim a ${aGoals}-${hGoals} away triumph.`
            : `Honors even at ${fixture.venue} after a high-tempo ${hGoals}-${aGoals} tactical battle.`,
      timeline: [
        { minute: 19, text: `${starH} tests the goalkeeper with a curling effort.` },
        { minute: 54, text: `Breakthrough! Tempo surges past the hour mark (${Math.min(hGoals, 1)}-${Math.min(aGoals, 1)}).` },
        { minute: 88, text: `Full-Time at ${fixture.venue}: ${fixture.homeShort} ${hGoals} - ${aGoals} ${fixture.awayShort}.` },
      ],
    };
  }

  if (fixture.sport === "BASKETBALL") {
    const base = Math.round((fixture.totalLine || 216.5) / 2);
    let hPts = Math.round(base - 12 + r1 * 26 + homeAdv * 4);
    let aPts = Math.round(base - 12 + r2 * 25 - homeAdv * 3);
    if (activeDecisionMode === "HIGH_SCORING") {
      hPts += 9;
      aPts += 8;
    }
    if (targetWinnerSide === "HOME" && hPts <= aPts) hPts = aPts + 5 + Math.floor(r3 * 7);
    else if (targetWinnerSide === "AWAY" && aPts <= hPts) aPts = hPts + 5 + Math.floor(r3 * 7);
    const finalA = hPts === aPts ? aPts + (r3 > 0.5 ? 3 : -2) : aPts;
    const winnerCode = hPts > finalA ? "1" : "2";
    const starH = (fixture.homeStars?.[0] || fixture.homeShort).split(" (")[0];
    const starA = (fixture.awayStars?.[0] || fixture.awayShort).split(" (")[0];
    const highSecondHalf = r3 > 0.44;
    return {
      hash,
      homeScore: hPts,
      awayScore: finalA,
      scoreDisplay: `${hPts} - ${finalA}`,
      winnerCode,
      highSecondHalf,
      decisionApplied: targetWinnerSide || activeDecisionMode,
      commentary:
        winnerCode === "1"
          ? `${starH} drops 32 PTS & 9 AST as ${fixture.homeTeam} close out ${fixture.awayTeam} (${hPts}-${finalA}).`
          : `${starA} drains back-to-back 4th-quarter threes to lift ${fixture.awayTeam} (${finalA}-${hPts}).`,
      timeline: [
        { minute: 12, text: `Q1 High Pace: ${Math.round(hPts * 0.25)} - ${Math.round(finalA * 0.24)}` },
        { minute: 24, text: `Halftime: ${starH} leading all scorers.` },
        { minute: 48, text: `Final Buzzer: ${fixture.homeShort} ${hPts} - ${finalA} ${fixture.awayShort}.` },
      ],
    };
  }

  if (fixture.sport === "TENNIS") {
    const pHomeWin = Math.min(0.82, Math.max(0.18, 0.5 + homeAdv * 0.28));
    const homeWins = targetWinnerSide === "HOME" ? true : targetWinnerSide === "AWAY" ? false : r1 < pHomeWin;
    const straightSets = r2 < 0.6;
    const set1Winner = homeWins ? (r3 < 0.78 ? "1" : "2") : r3 < 0.78 ? "2" : "1";
    const homeSets = homeWins ? 2 : straightSets ? 0 : 1;
    const awaySets = homeWins ? (straightSets ? 0 : 1) : 2;
    const totalGames = straightSets ? 18 + Math.floor(r3 * 5) : 27 + Math.floor(r3 * 8);
    const tiebreakPlayed = r3 > 0.52;
    return {
      hash,
      homeScore: homeSets,
      awayScore: awaySets,
      scoreDisplay: `${homeSets} - ${awaySets} (${totalGames}g)`,
      winnerCode: homeWins ? "1" : "2",
      set1Winner,
      totalGames,
      straightSets,
      tiebreakPlayed,
      decisionApplied: targetWinnerSide || activeDecisionMode,
      commentary: `${homeWins ? fixture.homeTeam : fixture.awayTeam} converts championship match point in ${straightSets ? "straight sets" : "a gripping 3-set thriller"} (${totalGames} games).`,
      timeline: [
        { minute: 1, text: `Set 1 captured by ${set1Winner === "1" ? fixture.homeShort : fixture.awayShort}.` },
        { minute: 2, text: `${straightSets ? "Dominant baseline hold seals match." : "Deciding 3rd set momentum swing!"}` },
      ],
    };
  }

  // MOTORSPORT F1
  const pHomeWin = Math.min(0.8, Math.max(0.2, 0.5 + homeAdv * 0.25));
  const homeWin = targetWinnerSide === "HOME" ? true : targetWinnerSide === "AWAY" ? false : r1 < pHomeWin;
  const fastestLap = r2 < 0.52 ? "1" : "2";
  const safetyCar = r3 < 0.54;
  const bothTop4 = r2 > 0.28;
  const gapNum = Number((0.4 + r3 * 6.8).toFixed(3));
  return {
    hash,
    homeScore: homeWin ? 1 : 2,
    awayScore: homeWin ? 2 : 1,
    scoreDisplay: homeWin ? `P1 vs P2 (+${gapNum}s)` : `P2 vs P1 (+${gapNum}s)`,
    winnerCode: homeWin ? "1" : "2",
    fastestLap,
    safetyCar,
    bothTop4,
    gapSec: gapNum,
    decisionApplied: targetWinnerSide || activeDecisionMode,
    commentary: `${homeWin ? fixture.homeTeam : fixture.awayTeam} takes the checkered flag at ${fixture.venue} by ${gapNum}s${safetyCar ? " after a mid-race Safety Car!" : "."}`,
    timeline: [
      { minute: 12, text: `Lap 12 DRS battle through Sector 2${safetyCar ? " — Safety Car deployed!" : "."}` },
      { minute: 53, text: `Checkered Flag: ${homeWin ? fixture.homeShort : fixture.awayShort} claims H2H victory!` },
    ],
  };
}

export async function generateAiScoutInsight(fixture) {
  const ai = getGeminiClient();
  const baseText = `${fixture.aiScoutNote} Key Advantage: ${
    fixture.homeRating.attack + fixture.homeRating.form >= fixture.awayRating.attack + fixture.awayRating.form
      ? `${fixture.homeTeam} holds superior offensive & form metrics (${fixture.homeRating.attack} ATK / ${fixture.homeRating.form} FORM).`
      : `${fixture.awayTeam} enters with sharper counter-attacking telemetry (${fixture.awayRating.attack} ATK / ${fixture.awayRating.form} FORM).`
  }`;

  if (!ai) {
    return { provider: "TACTICAL_AI_ENGINE", insight: baseText };
  }

  try {
    const response = await ai.models.generateContent({
      model: AI_MODEL,
      contents: `Provide a concise, sharp 2-sentence betting & performance breakdown for ${fixture.sport} matchup "${fixture.homeTeam} vs ${fixture.awayTeam}" at "${fixture.venue}". Home stars: ${(fixture.homeStars || []).join(", ")}. Away stars: ${(fixture.awayStars || []).join(", ")}. Ratings Home(ATK ${fixture.homeRating.attack}, DEF ${fixture.homeRating.defense}, FORM ${fixture.homeRating.form}) vs Away(ATK ${fixture.awayRating.attack}, DEF ${fixture.awayRating.defense}, FORM ${fixture.awayRating.form}).`,
    });
    return {
      provider: `GEMINI (${AI_MODEL})`,
      insight: (response.text || baseText).trim(),
    };
  } catch {
    return { provider: "TACTICAL_AI_ENGINE", insight: baseText };
  }
}
