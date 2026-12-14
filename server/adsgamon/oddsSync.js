import crypto from "crypto";
import { adsgamonStore, persistNow, pushNotification } from "./store.js";
import { runAutoSettlementPass } from "./settlementEngine.js";

const ODDS_CACHE_TTL_MS = 30000;
const DETAIL_CACHE_TTL_MS = 45000;
let lastSyncTimestamp = 0;
let syncInFlightPromise = null;
const matchDetailCache = new Map();

let lastProvidersStatus = {
  espn: { active: false, label: "ESPN Multi-Sport", count: 0, note: "Pending initial sync" },
  sportmonks: { active: false, label: "SportMonks v3", count: 0, note: "Key not configured" },
  rapidapi: { active: false, label: "RapidAPI Football", count: 0, note: "Key not configured" },
  oddsApi: { active: false, label: "The Odds API v4", count: 0, note: "Key not configured" },
  openligadb: { active: true, label: "OpenLigaDB Bundesliga", count: 0, note: "Ready" },
  lastSyncAt: 0,
};

function isPlaceholderSecret(val) {
  const s = String(val || "").trim();
  if (!s || s.length < 6) return true;
  const upper = s.toUpperCase();
  return (
    upper.startsWith("YOUR_") ||
    upper.includes("PLACEHOLDER") ||
    upper.includes("SPORTMONKS_DEMO") ||
    upper.includes("DEMO_KEY") ||
    s.includes("****")
  );
}

function extractSportMonksToken() {
  const raw =
    adsgamonStore.gatewayConfig.SPORTMONKS_TOKEN ||
    process.env.SPORTMONKS_TOKEN ||
    process.env.SPORTMONKS_API_KEY ||
    "";
  const cleaned = String(raw).trim();
  if (!cleaned || isPlaceholderSecret(cleaned)) return "";
  if (cleaned.includes("api_token=")) {
    const match = cleaned.match(/api_token=([^&\s]+)/i);
    return match?.[1]?.trim() || "";
  }
  if (/^https?:\/\//i.test(cleaned)) return "";
  return cleaned;
}

function extractRapidApiCreds() {
  const rawKey =
    adsgamonStore.gatewayConfig.RAPIDAPI_KEY ||
    process.env.RAPIDAPI_KEY ||
    process.env.RAPIDAPI_FOOTBALL_KEY ||
    "";
  const key = String(rawKey).trim();
  if (!key || isPlaceholderSecret(key) || key.toUpperCase().startsWith("X-RAPIDAPI")) {
    return { key: "", host: "" };
  }
  const rawHost = String(
    process.env.RAPIDAPI_FOOTBALL_HOST ||
      process.env.RAPIDAPI_HOST ||
      "api-football-v1.p.rapidapi.com"
  )
    .trim()
    .replace(/^https?:\/\//i, "")
    .split("/")[0];
  const host = /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(rawHost)
    ? rawHost
    : "api-football-v1.p.rapidapi.com";
  return { key, host };
}

function extractOddsApiKey() {
  const raw = adsgamonStore.gatewayConfig.ODDS_API_KEY || process.env.ODDS_API_KEY || "";
  const key = String(raw).trim();
  if (!key || isPlaceholderSecret(key) || /\s/.test(key)) return "";
  return key;
}

export function americanToDecimal(raw) {
  if (raw === null || raw === undefined || raw === "") return null;
  const str = String(raw).trim().toUpperCase();
  if (str === "EVEN" || str === "EV" || str === "PK") return 2.0;
  const num = Number(str.replace(/[^\d.+-]/g, ""));
  if (!Number.isFinite(num) || num === 0) return null;
  let dec;
  if (Math.abs(num) >= 100) {
    dec = num > 0 ? 1 + num / 100 : 1 + 100 / Math.abs(num);
  } else if (num > 1.01 && num < 100) {
    dec = num;
  } else {
    return null;
  }
  if (!Number.isFinite(dec) || dec < 1.03 || dec > 50) return null;
  return Number(dec.toFixed(2));
}

function applyOverroundMargin(rawFairProb, marginPercent = adsgamonStore.riskConfig.overroundPercent) {
  const factor = 1 + marginPercent / 100;
  const rawOdds = 1 / Math.max(0.04, Math.min(0.94, rawFairProb)) / factor;
  return Number(Math.max(1.04, Math.min(35.0, rawOdds)).toFixed(2));
}

function calculateWinProbability(o1, oX, o2) {
  const p1 = o1 > 1 ? 1 / o1 : 0;
  const pX = oX && oX > 1 ? 1 / oX : 0;
  const p2 = o2 > 1 ? 1 / o2 : 0;
  const sum = p1 + pX + p2 || 1;
  const home = Math.round((p1 / sum) * 100);
  const draw = pX > 0 ? Math.round((pX / sum) * 100) : 0;
  const away = Math.max(1, 100 - home - draw);
  return { home, draw, away };
}

function buildProMarketsForMatch({
  matchId,
  sport,
  homeTeam,
  awayTeam,
  homeScore,
  awayScore,
  status,
  seedStr,
  isBoosted,
  apiOdds = null,
}) {
  const hash = crypto.createHash("sha256").update(seedStr || matchId).digest();
  const baseStrength = 0.28 + (hash[0] % 44) / 100;
  const boostMult = isBoosted ? 1.08 : 1.0;
  const twoWayOnly = ["Basketball", "Tennis", "Table Tennis", "Cricket"].includes(sport);

  let pHome = baseStrength;
  let pDraw = twoWayOnly ? 0.0 : sport === "Ice Hockey" ? 0.22 : 0.27;
  let pAway = Math.max(0.12, 1 - pHome - pDraw);

  if (status === "LIVE") {
    const diff = Number(homeScore || 0) - Number(awayScore || 0);
    const step = sport === "Basketball" ? 0.025 : sport === "Cricket" ? 0.01 : 0.16;
    if (diff > 0) {
      pHome = Math.min(0.88, pHome + Math.min(0.42, diff * step));
      pAway = Math.max(0.06, pAway - Math.min(0.35, diff * step * 0.8));
    } else if (diff < 0) {
      pAway = Math.min(0.88, pAway + Math.min(0.42, Math.abs(diff) * step));
      pHome = Math.max(0.06, pHome - Math.min(0.35, Math.abs(diff) * step * 0.8));
    }
    pDraw = twoWayOnly ? 0 : Math.max(0.05, 1 - pHome - pAway);
  }

  let o1 = Number((applyOverroundMargin(pHome) * boostMult).toFixed(2));
  let oX = Number((applyOverroundMargin(Math.max(0.08, pDraw || 0.12)) * boostMult).toFixed(2));
  let o2 = Number((applyOverroundMargin(pAway) * boostMult).toFixed(2));

  if (apiOdds?.homeOdds && apiOdds?.awayOdds) {
    o1 = Number((apiOdds.homeOdds * boostMult).toFixed(2));
    o2 = Number((apiOdds.awayOdds * boostMult).toFixed(2));
    if (apiOdds.drawOdds) {
      oX = Number((apiOdds.drawOdds * boostMult).toFixed(2));
    }
  }

  const overBase = 0.44 + (hash[1] % 24) / 100;
  const ggProb = 0.48 + (hash[2] % 22) / 100;

  if (sport === "Basketball") {
    const spreadVal =
      typeof apiOdds?.spread === "number" && Number.isFinite(apiOdds.spread)
        ? apiOdds.spread
        : pHome >= pAway
          ? -4.5
          : 4.5;
    const totalPts =
      typeof apiOdds?.overUnder === "number" && Number.isFinite(apiOdds.overUnder)
        ? apiOdds.overUnder
        : 218.5 + (hash[3] % 14);
    const spreadAbs = Math.abs(spreadVal);
    const homeSign = spreadVal <= 0 ? `-${spreadAbs}` : `+${spreadAbs}`;
    const awaySign = spreadVal <= 0 ? `+${spreadAbs}` : `-${spreadAbs}`;

    return [
      {
        marketKey: "MONEYLINE",
        label: "Moneyline (Incl. OT)",
        suspended: false,
        selections: [
          { key: "1", label: `${homeTeam} Win`, shortLabel: "1", odds: o1, trend: "flat" },
          { key: "2", label: `${awayTeam} Win`, shortLabel: "2", odds: o2, trend: "flat" },
        ],
      },
      {
        marketKey: "SPREAD",
        label: `Point Spread (${homeSign} / ${awaySign})`,
        suspended: false,
        selections: [
          {
            key: `SP_H_${homeSign}`,
            label: `${homeTeam} (${homeSign})`,
            shortLabel: `Home ${homeSign}`,
            odds: apiOdds?.spreadHomeOdds || 1.91,
            trend: "flat",
          },
          {
            key: `SP_A_${awaySign}`,
            label: `${awayTeam} (${awaySign})`,
            shortLabel: `Away ${awaySign}`,
            odds: apiOdds?.spreadAwayOdds || 1.91,
            trend: "flat",
          },
        ],
      },
      {
        marketKey: "TOTAL_POINTS",
        label: `Total Points (O/U ${totalPts})`,
        suspended: false,
        selections: [
          {
            key: `OV${totalPts}`,
            label: `Over ${totalPts} Pts`,
            shortLabel: `Ov ${totalPts}`,
            odds: apiOdds?.overOdds || applyOverroundMargin(overBase),
            trend: "flat",
          },
          {
            key: `UN${totalPts}`,
            label: `Under ${totalPts} Pts`,
            shortLabel: `Un ${totalPts}`,
            odds: apiOdds?.underOdds || applyOverroundMargin(1 - overBase),
            trend: "flat",
          },
        ],
      },
      {
        marketKey: "1X2",
        label: "Regulation Result (3-Way)",
        suspended: false,
        selections: [
          { key: "1", label: homeTeam, shortLabel: "1", odds: Number((o1 * 1.05).toFixed(2)), trend: "flat" },
          { key: "X", label: "Draw (OT)", shortLabel: "X", odds: 11.5, trend: "flat" },
          { key: "2", label: awayTeam, shortLabel: "2", odds: Number((o2 * 1.05).toFixed(2)), trend: "flat" },
        ],
      },
      {
        marketKey: "HALF_1_WINNER",
        label: "1st Half Moneyline",
        suspended: false,
        selections: [
          { key: "1H_1", label: `${homeTeam} (1H)`, shortLabel: "1H Home", odds: Number(Math.max(1.15, o1 * 0.96).toFixed(2)), trend: "flat" },
          { key: "1H_2", label: `${awayTeam} (1H)`, shortLabel: "1H Away", odds: Number(Math.max(1.15, o2 * 0.96).toFixed(2)), trend: "flat" },
        ],
      },
      {
        marketKey: "ODD_EVEN_POINTS",
        label: "Total Match Points Odd / Even",
        suspended: false,
        selections: [
          { key: "ODD", label: "Odd Total", shortLabel: "Odd", odds: 1.9, trend: "flat" },
          { key: "EVEN", label: "Even Total", shortLabel: "Even", odds: 1.9, trend: "flat" },
        ],
      },
      {
        marketKey: "WIN_MARGIN",
        label: "Winning Margin",
        suspended: false,
        selections: [
          { key: "WM_1_5", label: "1 - 5 Points", shortLabel: "1-5 pts", odds: 2.85, trend: "flat" },
          { key: "WM_6_10", label: "6 - 10 Points", shortLabel: "6-10 pts", odds: 3.1, trend: "flat" },
          { key: "WM_11P", label: "11+ Points", shortLabel: "11+ pts", odds: 2.35, trend: "flat" },
        ],
      },
    ];
  }

  if (sport === "Ice Hockey") {
    const totalLine =
      typeof apiOdds?.overUnder === "number" && Number.isFinite(apiOdds.overUnder)
        ? apiOdds.overUnder
        : 5.5;
    return [
      {
        marketKey: "MONEYLINE",
        label: "Moneyline (Incl. OT/SO)",
        suspended: false,
        selections: [
          { key: "1", label: `${homeTeam} (OT/SO)`, shortLabel: "1 (ML)", odds: Number(Math.max(1.14, o1 * 0.84).toFixed(2)), trend: "flat" },
          { key: "2", label: `${awayTeam} (OT/SO)`, shortLabel: "2 (ML)", odds: Number(Math.max(1.14, o2 * 0.84).toFixed(2)), trend: "flat" },
        ],
      },
      {
        marketKey: "1X2",
        label: "Regulation Time (60 Min)",
        suspended: false,
        selections: [
          { key: "1", label: homeTeam, shortLabel: "1", odds: o1, trend: "flat" },
          { key: "X", label: "Draw (OT)", shortLabel: "X", odds: oX, trend: "flat" },
          { key: "2", label: awayTeam, shortLabel: "2", odds: o2, trend: "flat" },
        ],
      },
      {
        marketKey: "PUCK_LINE",
        label: "Puck Line (-1.5 / +1.5)",
        suspended: false,
        selections: [
          { key: "PL_H_-1.5", label: `${homeTeam} (-1.5)`, shortLabel: "Home -1.5", odds: apiOdds?.spreadHomeOdds || 2.45, trend: "flat" },
          { key: "PL_A_+1.5", label: `${awayTeam} (+1.5)`, shortLabel: "Away +1.5", odds: apiOdds?.spreadAwayOdds || 1.56, trend: "flat" },
        ],
      },
      {
        marketKey: `TOTAL_GOALS_${totalLine}`,
        label: `Total Goals (O/U ${totalLine})`,
        suspended: false,
        selections: [
          { key: `OV${totalLine}`, label: `Over ${totalLine}`, shortLabel: `Ov ${totalLine}`, odds: apiOdds?.overOdds || 1.88, trend: "flat" },
          { key: `UN${totalLine}`, label: `Under ${totalLine}`, shortLabel: `Un ${totalLine}`, odds: apiOdds?.underOdds || 1.92, trend: "flat" },
        ],
      },
      {
        marketKey: "PERIOD_1_WINNER",
        label: "1st Period Winner",
        suspended: false,
        selections: [
          { key: "P1_1", label: homeTeam, shortLabel: "1P Home", odds: 2.75, trend: "flat" },
          { key: "P1_X", label: "Draw", shortLabel: "1P Draw", odds: 2.55, trend: "flat" },
          { key: "P1_2", label: awayTeam, shortLabel: "1P Away", odds: 3.1, trend: "flat" },
        ],
      },
      {
        marketKey: "GG_NG",
        label: "Both Teams To Score 2+ Goals",
        suspended: false,
        selections: [
          { key: "GG", label: "Yes (2+ Each)", shortLabel: "Yes", odds: 1.66, trend: "flat" },
          { key: "NG", label: "No", shortLabel: "No", odds: 2.18, trend: "flat" },
        ],
      },
    ];
  }

  if (sport === "Tennis" || sport === "Table Tennis") {
    const gamesLine = sport === "Table Tennis" ? 74.5 : 22.5;
    return [
      {
        marketKey: "MONEYLINE",
        label: "Match Winner",
        suspended: false,
        selections: [
          { key: "1", label: homeTeam, shortLabel: "1", odds: o1, trend: "flat" },
          { key: "2", label: awayTeam, shortLabel: "2", odds: o2, trend: "flat" },
        ],
      },
      {
        marketKey: "HANDICAP_SETS",
        label: "Set Handicap (-1.5 / +1.5)",
        suspended: false,
        selections: [
          { key: "SH_H_-1.5", label: `${homeTeam} (-1.5 Sets)`, shortLabel: "1 (-1.5)", odds: Number((o1 * 1.48).toFixed(2)), trend: "flat" },
          { key: "SH_A_+1.5", label: `${awayTeam} (+1.5 Sets)`, shortLabel: "2 (+1.5)", odds: Number(Math.max(1.18, o2 * 0.65).toFixed(2)), trend: "flat" },
        ],
      },
      {
        marketKey: "TOTAL_GAMES",
        label: `Total ${sport === "Table Tennis" ? "Points" : "Games"} (O/U ${gamesLine})`,
        suspended: false,
        selections: [
          { key: `OV${gamesLine}`, label: `Over ${gamesLine}`, shortLabel: `Ov ${gamesLine}`, odds: 1.86, trend: "flat" },
          { key: `UN${gamesLine}`, label: `Under ${gamesLine}`, shortLabel: `Un ${gamesLine}`, odds: 1.94, trend: "flat" },
        ],
      },
      {
        marketKey: "SET_1_WINNER",
        label: "1st Set Winner",
        suspended: false,
        selections: [
          { key: "S1_1", label: homeTeam, shortLabel: "S1 Home", odds: Number(Math.max(1.12, o1 * 0.94).toFixed(2)), trend: "flat" },
          { key: "S1_2", label: awayTeam, shortLabel: "S1 Away", odds: Number(Math.max(1.12, o2 * 0.94).toFixed(2)), trend: "flat" },
        ],
      },
      {
        marketKey: "CORRECT_SET_SCORE",
        label: "Correct Set Score",
        suspended: false,
        selections: [
          { key: "CS_2_0", label: "2 - 0", shortLabel: "2-0", odds: 2.35, trend: "flat" },
          { key: "CS_2_1", label: "2 - 1", shortLabel: "2-1", odds: 3.65, trend: "flat" },
          { key: "CS_0_2", label: "0 - 2", shortLabel: "0-2", odds: 3.4, trend: "flat" },
          { key: "CS_1_2", label: "1 - 2", shortLabel: "1-2", odds: 4.5, trend: "flat" },
        ],
      },
    ];
  }

  if (sport === "Cricket") {
    return [
      {
        marketKey: "MONEYLINE",
        label: "Match Winner (Incl. Super Over)",
        suspended: false,
        selections: [
          { key: "1", label: homeTeam, shortLabel: "1", odds: o1, trend: "flat" },
          { key: "2", label: awayTeam, shortLabel: "2", odds: o2, trend: "flat" },
        ],
      },
      {
        marketKey: "TOTAL_RUNS",
        label: "Total Match Runs (O/U 325.5)",
        suspended: false,
        selections: [
          { key: "OV325.5", label: "Over 325.5 Runs", shortLabel: "Ov 325.5", odds: 1.88, trend: "flat" },
          { key: "UN325.5", label: "Under 325.5 Runs", shortLabel: "Un 325.5", odds: 1.92, trend: "flat" },
        ],
      },
      {
        marketKey: "HIGHEST_POWERPLAY",
        label: "Highest 6-Over Powerplay Score",
        suspended: false,
        selections: [
          { key: "PP_1", label: homeTeam, shortLabel: "1 (PP)", odds: 1.9, trend: "flat" },
          { key: "PP_2", label: awayTeam, shortLabel: "2 (PP)", odds: 1.9, trend: "flat" },
        ],
      },
      {
        marketKey: "TOP_BATSMAN_TEAM",
        label: "Team With Match Top Batter",
        suspended: false,
        selections: [
          { key: "TB_1", label: homeTeam, shortLabel: "1 (Bat)", odds: o1, trend: "flat" },
          { key: "TB_2", label: awayTeam, shortLabel: "2 (Bat)", odds: o2, trend: "flat" },
        ],
      },
    ];
  }

  // Football / eFootball full pro markets
  const totalOuLine =
    typeof apiOdds?.overUnder === "number" && [1.5, 2.5, 3.5].includes(apiOdds.overUnder)
      ? apiOdds.overUnder
      : 2.5;

  return [
    {
      marketKey: "1X2",
      label: "Match Result (1X2)",
      suspended: false,
      selections: [
        { key: "1", label: homeTeam, shortLabel: "1", odds: o1, trend: "flat" },
        { key: "X", label: "Draw", shortLabel: "X", odds: oX, trend: "flat" },
        { key: "2", label: awayTeam, shortLabel: "2", odds: o2, trend: "flat" },
      ],
    },
    {
      marketKey: "DC",
      label: "Double Chance",
      suspended: false,
      selections: [
        { key: "1X", label: "Home or Draw", shortLabel: "1X", odds: applyOverroundMargin(Math.min(0.9, pHome + pDraw)), trend: "flat" },
        { key: "12", label: "Home or Away", shortLabel: "12", odds: applyOverroundMargin(Math.min(0.9, pHome + pAway)), trend: "flat" },
        { key: "X2", label: "Draw or Away", shortLabel: "X2", odds: applyOverroundMargin(Math.min(0.9, pDraw + pAway)), trend: "flat" },
      ],
    },
    {
      marketKey: "OU_2.5",
      label: "Over / Under 2.5 Goals",
      suspended: false,
      selections: [
        {
          key: "OV2.5",
          label: "Over 2.5",
          shortLabel: "Ov 2.5",
          odds: totalOuLine === 2.5 && apiOdds?.overOdds ? apiOdds.overOdds : applyOverroundMargin(overBase),
          trend: "flat",
        },
        {
          key: "UN2.5",
          label: "Under 2.5",
          shortLabel: "Un 2.5",
          odds: totalOuLine === 2.5 && apiOdds?.underOdds ? apiOdds.underOdds : applyOverroundMargin(1 - overBase),
          trend: "flat",
        },
      ],
    },
    {
      marketKey: "OU_1.5",
      label: "Over / Under 1.5 Goals",
      suspended: false,
      selections: [
        { key: "OV1.5", label: "Over 1.5", shortLabel: "Ov 1.5", odds: applyOverroundMargin(Math.min(0.84, overBase + 0.24)), trend: "flat" },
        { key: "UN1.5", label: "Under 1.5", shortLabel: "Un 1.5", odds: applyOverroundMargin(Math.max(0.16, 1 - overBase - 0.24)), trend: "flat" },
      ],
    },
    {
      marketKey: "OU_3.5",
      label: "Over / Under 3.5 Goals",
      suspended: false,
      selections: [
        { key: "OV3.5", label: "Over 3.5", shortLabel: "Ov 3.5", odds: applyOverroundMargin(Math.max(0.18, overBase - 0.2)), trend: "flat" },
        { key: "UN3.5", label: "Under 3.5", shortLabel: "Un 3.5", odds: applyOverroundMargin(Math.min(0.82, 1 - overBase + 0.2)), trend: "flat" },
      ],
    },
    {
      marketKey: "OU_0.5",
      label: "Over / Under 0.5 Goals",
      suspended: false,
      selections: [
        { key: "OV0.5", label: "Over 0.5", shortLabel: "Ov 0.5", odds: applyOverroundMargin(0.88), trend: "flat" },
        { key: "UN0.5", label: "Under 0.5", shortLabel: "Un 0.5", odds: applyOverroundMargin(0.12), trend: "flat" },
      ],
    },
    {
      marketKey: "OU_4.5",
      label: "Over / Under 4.5 Goals",
      suspended: false,
      selections: [
        { key: "OV4.5", label: "Over 4.5", shortLabel: "Ov 4.5", odds: applyOverroundMargin(0.16), trend: "flat" },
        { key: "UN4.5", label: "Under 4.5", shortLabel: "Un 4.5", odds: applyOverroundMargin(0.84), trend: "flat" },
      ],
    },
    {
      marketKey: "OU_5.5",
      label: "Over / Under 5.5 Goals",
      suspended: false,
      selections: [
        { key: "OV5.5", label: "Over 5.5", shortLabel: "Ov 5.5", odds: applyOverroundMargin(0.09), trend: "flat" },
        { key: "UN5.5", label: "Under 5.5", shortLabel: "Un 5.5", odds: applyOverroundMargin(0.91), trend: "flat" },
      ],
    },
    {
      marketKey: "GG_NG",
      label: "Both Teams To Score (GG/NG)",
      suspended: false,
      selections: [
        { key: "GG", label: "Yes (GG)", shortLabel: "GG", odds: applyOverroundMargin(ggProb), trend: "flat" },
        { key: "NG", label: "No (NG)", shortLabel: "NG", odds: applyOverroundMargin(1 - ggProb), trend: "flat" },
      ],
    },
    {
      marketKey: "DNB",
      label: "Draw No Bet",
      suspended: false,
      selections: [
        { key: "DNB1", label: `${homeTeam} (DNB)`, shortLabel: "Home DNB", odds: applyOverroundMargin(pHome / Math.max(0.2, pHome + pAway)), trend: "flat" },
        { key: "DNB2", label: `${awayTeam} (DNB)`, shortLabel: "Away DNB", odds: applyOverroundMargin(pAway / Math.max(0.2, pHome + pAway)), trend: "flat" },
      ],
    },
    {
      marketKey: "HANDICAP",
      label: "Asian Handicap (-1.5 / +1.5)",
      suspended: false,
      selections: [
        { key: "AH_H_-1.5", label: `${homeTeam} (-1.5)`, shortLabel: "Home -1.5", odds: apiOdds?.spreadHomeOdds || applyOverroundMargin(Math.max(0.22, pHome - 0.16)), trend: "flat" },
        { key: "AH_A_+1.5", label: `${awayTeam} (+1.5)`, shortLabel: "Away +1.5", odds: apiOdds?.spreadAwayOdds || applyOverroundMargin(Math.min(0.78, 1 - pHome + 0.16)), trend: "flat" },
      ],
    },
    {
      marketKey: "FIRST_HALF_1X2",
      label: "1st Half Result (1X2)",
      suspended: false,
      selections: [
        { key: "1H_1", label: homeTeam, shortLabel: "1H 1", odds: Number((o1 * 1.24).toFixed(2)), trend: "flat" },
        { key: "1H_X", label: "Draw", shortLabel: "1H X", odds: 2.15, trend: "flat" },
        { key: "1H_2", label: awayTeam, shortLabel: "1H 2", odds: Number((o2 * 1.24).toFixed(2)), trend: "flat" },
      ],
    },
    {
      marketKey: "HT_FT",
      label: "Half-Time / Full-Time",
      suspended: false,
      selections: [
        { key: "1_1", label: "Home / Home", shortLabel: "1/1", odds: applyOverroundMargin(pHome * 0.65), trend: "flat" },
        { key: "X_1", label: "Draw / Home", shortLabel: "X/1", odds: applyOverroundMargin(0.18), trend: "flat" },
        { key: "X_X", label: "Draw / Draw", shortLabel: "X/X", odds: applyOverroundMargin(0.16), trend: "flat" },
        { key: "2_2", label: "Away / Away", shortLabel: "2/2", odds: applyOverroundMargin(pAway * 0.65), trend: "flat" },
      ],
    },
    {
      marketKey: "CORRECT_SCORE",
      label: "Correct Score",
      suspended: false,
      selections: [
        { key: "CS_1_0", label: "1 - 0", shortLabel: "1-0", odds: 6.5, trend: "flat" },
        { key: "CS_2_1", label: "2 - 1", shortLabel: "2-1", odds: 8.2, trend: "flat" },
        { key: "CS_1_1", label: "1 - 1", shortLabel: "1-1", odds: 6.1, trend: "flat" },
        { key: "CS_2_0", label: "2 - 0", shortLabel: "2-0", odds: 7.8, trend: "flat" },
        { key: "CS_0_1", label: "0 - 1", shortLabel: "0-1", odds: 9.4, trend: "flat" },
        { key: "CS_2_2", label: "2 - 2", shortLabel: "2-2", odds: 13.5, trend: "flat" },
      ],
    },
    {
      marketKey: "SCORER",
      label: "Anytime Goalscorer",
      suspended: false,
      selections: [
        { key: "AGS_H1", label: `${homeTeam} #9 Anytime`, shortLabel: "Home #9", odds: 2.35, trend: "flat" },
        { key: "AGS_A1", label: `${awayTeam} #10 Anytime`, shortLabel: "Away #10", odds: 2.65, trend: "flat" },
      ],
    },
    {
      marketKey: "CORNERS",
      label: "Total Corners (O/U 9.5)",
      suspended: false,
      selections: [
        { key: "CR_OV9.5", label: "Over 9.5 Corners", shortLabel: "Ov 9.5", odds: 1.88, trend: "flat" },
        { key: "CR_UN9.5", label: "Under 9.5 Corners", shortLabel: "Un 9.5", odds: 1.92, trend: "flat" },
      ],
    },
    {
      marketKey: "CARDS",
      label: "Bookings / Cards (O/U 3.5)",
      suspended: false,
      selections: [
        { key: "CD_OV3.5", label: "Over 3.5 Cards", shortLabel: "Ov 3.5", odds: 1.76, trend: "flat" },
        { key: "CD_UN3.5", label: "Under 3.5 Cards", shortLabel: "Un 3.5", odds: 2.04, trend: "flat" },
      ],
    },
  ];
}

function getFallbackSportsbookCatalog() {
  const now = Date.now();
  const baseFixtures = [
    { id: "adg_fb_01", sport: "Football", league: "Premier League", country: "England", homeTeam: "Arsenal", awayTeam: "Chelsea", homeScore: 2, awayScore: 1, status: "LIVE", minute: 68, kickoffAt: new Date(now - 4080000).toISOString(), provider: "AdSGamOn Core Feed", venue: "Emirates Stadium, London", broadcastChannels: ["Sky Sports Main Event", "SuperSport Premier League"] },
    { id: "adg_fb_02", sport: "Football", league: "La Liga", country: "Spain", homeTeam: "Real Madrid", awayTeam: "Barcelona", homeScore: 1, awayScore: 1, status: "LIVE", minute: 54, kickoffAt: new Date(now - 3240000).toISOString(), provider: "AdSGamOn Core Feed", venue: "Santiago Bernabéu, Madrid", broadcastChannels: ["ESPN+", "LaLigaTV"] },
    { id: "adg_fb_03", sport: "Football", league: "Bundesliga", country: "Germany", homeTeam: "Bayern Munich", awayTeam: "Borussia Dortmund", homeScore: 0, awayScore: 0, status: "UPCOMING", minute: 0, kickoffAt: new Date(now + 5400000).toISOString(), provider: "AdSGamOn Core Feed", venue: "Allianz Arena, Munich", broadcastChannels: ["ESPN+", "Sky Bundesliga"] },
    { id: "adg_tn_01", sport: "Tennis", league: "ATP Tour Masters", country: "International", homeTeam: "Carlos Alcaraz", awayTeam: "Jannik Sinner", homeScore: 1, awayScore: 1, status: "LIVE", minute: 72, kickoffAt: new Date(now - 4200000).toISOString(), provider: "AdSGamOn Tennis Feed", venue: "Centre Court", broadcastChannels: ["Tennis Channel", "ESPN2"] },
    { id: "adg_tt_01", sport: "Table Tennis", league: "WTT Champions", country: "International", homeTeam: "Ma Long", awayTeam: "Fan Zhendong", homeScore: 2, awayScore: 1, status: "LIVE", minute: 18, kickoffAt: new Date(now - 900000).toISOString(), provider: "AdSGamOn Table Feed", venue: "WTT Arena", broadcastChannels: ["WTT Live"] },
    { id: "adg_ef_01", sport: "eFootball", league: "GT Sports League eSoccer", country: "Esports", homeTeam: "Man City (Esports)", awayTeam: "Real Madrid (Esports)", homeScore: 3, awayScore: 2, status: "LIVE", minute: 7, kickoffAt: new Date(now - 420000).toISOString(), provider: "AdSGamOn eSim", venue: "eSports Studio", broadcastChannels: ["Twitch Live"] },
    { id: "adg_cr_01", sport: "Cricket", league: "IPL T20", country: "India", homeTeam: "Mumbai Indians", awayTeam: "Chennai Super Kings", homeScore: 164, awayScore: 148, status: "LIVE", minute: 17, kickoffAt: new Date(now - 5400000).toISOString(), provider: "AdSGamOn Cricket", venue: "Wankhede Stadium", broadcastChannels: ["Star Sports 1", "Willow TV"] },
  ];

  return baseFixtures.map((f, idx) => {
    const markets = buildProMarketsForMatch({
      matchId: f.id,
      sport: f.sport,
      homeTeam: f.homeTeam,
      awayTeam: f.awayTeam,
      homeScore: f.homeScore,
      awayScore: f.awayScore,
      status: f.status,
      seedStr: f.id,
      isBoosted: idx === 0,
    });
    const primary = markets[0];
    const p1 = primary?.selections?.find((s) => s.key === "1")?.odds || 2.0;
    const pX = primary?.selections?.find((s) => s.key === "X")?.odds;
    const p2 = primary?.selections?.find((s) => s.key === "2")?.odds || 2.0;

    return {
      ...f,
      isSuspended: false,
      isBoosted: idx === 0,
      winProbability: calculateWinProbability(p1, pX, p2),
      bookmakerOdds: [{ bookmaker: "AdSGamOn Exchange", homeOdds: p1, drawOdds: pX, awayOdds: p2 }],
      events:
        f.status === "LIVE"
          ? [{ minute: Math.max(8, f.minute - 9), type: "GOAL", text: `${f.homeTeam} key play` }]
          : [],
      markets,
    };
  });
}

function parseEspnEventsList(ep, json) {
  const rawEvents = [];
  if (Array.isArray(json.events)) {
    rawEvents.push(...json.events.slice(0, 14));
  }
  if (rawEvents.length === 0 && Array.isArray(json.leagues)) {
    for (const lg of json.leagues) {
      if (Array.isArray(lg.events)) {
        rawEvents.push(...lg.events.slice(0, 10));
      }
    }
  }
  const leagueFallback = json.leagues?.[0]?.shortName || json.leagues?.[0]?.name || ep.sport;

  return rawEvents
    .map((ev) => {
      const comp = ev.competitions?.[0] || {};
      const competitors = comp.competitors || [];
      if (competitors.length < 2) return null;

      const homeObj = competitors.find((c) => c.homeAway === "home") || competitors[0] || {};
      const awayObj = competitors.find((c) => c.homeAway === "away") || competitors[1] || {};
      const stState = ev.status?.type?.state || "pre";
      const status = stState === "in" ? "LIVE" : stState === "post" ? "FINISHED" : "UPCOMING";
      const clockStr = String(ev.status?.displayClock || "0").replace(/[^\d]/g, "");
      const minute = Number(clockStr) || (status === "LIVE" ? 45 : 0);

      const homeTeam =
        homeObj.team?.shortDisplayName ||
        homeObj.team?.displayName ||
        homeObj.athlete?.displayName ||
        "Home";
      const awayTeam =
        awayObj.team?.shortDisplayName ||
        awayObj.team?.displayName ||
        awayObj.athlete?.displayName ||
        "Away";

      const homeScore = Number(homeObj.score || 0);
      const awayScore = Number(awayObj.score || 0);
      const homeLogo =
        homeObj.team?.logo || homeObj.team?.logos?.[0]?.href || homeObj.athlete?.flag?.href || "";
      const awayLogo =
        awayObj.team?.logo || awayObj.team?.logos?.[0]?.href || awayObj.athlete?.flag?.href || "";

      const leagueSlug = comp.league?.slug || json.leagues?.[0]?.slug || ep.path.split("/")[1] || "";
      const sportCategory = ep.path.split("/")[0];
      const resolvedEspnPath =
        ep.path === "soccer/all" && leagueSlug ? `soccer/${leagueSlug}` : ep.path;

      const leagueName =
        comp.league?.name ||
        ev.season?.slug?.replace(/-/g, " ") ||
        leagueFallback;

      const venue = comp.venue?.fullName
        ? [comp.venue.fullName, comp.venue?.address?.city].filter(Boolean).join(", ")
        : "";

      const broadcastChannels = Array.isArray(comp.broadcasts)
        ? Array.from(
            new Set(
              comp.broadcasts.flatMap((b) => (Array.isArray(b.names) ? b.names : [])).filter(Boolean)
            )
          ).slice(0, 4)
        : [];

      const oddsRaw = Array.isArray(comp.odds) && comp.odds[0] ? comp.odds[0] : null;
      const apiOdds = oddsRaw
        ? {
            homeOdds: americanToDecimal(
              oddsRaw.homeTeamOdds?.moneyLine ?? oddsRaw.moneyline?.home?.close?.odds
            ),
            awayOdds: americanToDecimal(
              oddsRaw.awayTeamOdds?.moneyLine ?? oddsRaw.moneyline?.away?.close?.odds
            ),
            drawOdds: americanToDecimal(
              oddsRaw.drawOdds?.moneyLine ?? oddsRaw.moneyline?.draw?.close?.odds
            ),
            spread: typeof oddsRaw.spread === "number" ? oddsRaw.spread : null,
            spreadHomeOdds: americanToDecimal(oddsRaw.homeTeamOdds?.spreadOdds),
            spreadAwayOdds: americanToDecimal(oddsRaw.awayTeamOdds?.spreadOdds),
            overUnder: typeof oddsRaw.overUnder === "number" ? oddsRaw.overUnder : null,
            overOdds: americanToDecimal(oddsRaw.overOdds),
            underOdds: americanToDecimal(oddsRaw.underOdds),
            providerName: oddsRaw.provider?.name || "ESPN Odds",
          }
        : null;

      const matchId = `espn_${sportCategory}_${ev.id}`;
      const markets = buildProMarketsForMatch({
        matchId,
        sport: ep.sport,
        homeTeam,
        awayTeam,
        homeScore,
        awayScore,
        status,
        seedStr: `${matchId}:${homeTeam}:${awayTeam}`,
        isBoosted: false,
        apiOdds,
      });

      const primary = markets[0];
      const p1 = primary?.selections?.find((s) => s.key === "1")?.odds || 2.0;
      const pX = primary?.selections?.find((s) => s.key === "X")?.odds;
      const p2 = primary?.selections?.find((s) => s.key === "2")?.odds || 2.0;

      const bookmakerOdds = [];
      if (apiOdds?.homeOdds && apiOdds?.awayOdds) {
        bookmakerOdds.push({
          bookmaker: apiOdds.providerName || "ESPN BET",
          homeOdds: apiOdds.homeOdds,
          drawOdds: apiOdds.drawOdds || undefined,
          awayOdds: apiOdds.awayOdds,
        });
      }

      const compDetails = Array.isArray(comp.details)
        ? comp.details.slice(-8).map((d) => ({
            minute: Number(String(d.clock?.displayValue || minute).replace(/[^\d]/g, "")) || minute,
            type: d.scoringPlay ? "GOAL" : d.yellowCard ? "YELLOW_CARD" : d.redCard ? "RED_CARD" : "INFO",
            text:
              d.athletesInvolved?.[0]?.displayName
                ? `${d.type?.text || "Event"}: ${d.athletesInvolved[0].displayName}`
                : d.type?.text || "Match Event",
          }))
        : [];

      const fallbackEvent =
        compDetails.length > 0
          ? compDetails
          : status === "LIVE"
            ? [{ minute: Math.max(1, minute), type: "INFO", text: ev.status?.type?.shortDetail || "Live Play" }]
            : [];

      return {
        id: matchId,
        espnEventId: String(ev.id),
        espnSportPath: resolvedEspnPath,
        sport: ep.sport,
        league: String(leagueName),
        country: comp.venue?.address?.country || "Live Feed",
        homeTeam,
        awayTeam,
        homeLogo,
        awayLogo,
        homeScore,
        awayScore,
        status,
        statusDetail: ev.status?.type?.shortDetail || (status === "LIVE" ? `${minute}'` : "Scheduled"),
        minute,
        kickoffAt: ev.date || new Date().toISOString(),
        venue,
        broadcastChannels,
        winProbability: calculateWinProbability(p1, pX, p2),
        bookmakerOdds,
        isSuspended: false,
        isBoosted: false,
        provider: apiOdds?.homeOdds ? `ESPN + ${apiOdds.providerName}` : "ESPN Live API",
        events: fallbackEvent,
        markets,
      };
    })
    .filter(Boolean);
}

async function fetchEspnMultiSportEvents() {
  const endpoints = [
    { sport: "Football", path: "soccer/all", url: "https://site.api.espn.com/apis/site/v2/sports/soccer/all/scoreboard" },
    { sport: "Football", path: "soccer/eng.1", url: "https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/scoreboard" },
    { sport: "Football", path: "soccer/esp.1", url: "https://site.api.espn.com/apis/site/v2/sports/soccer/esp.1/scoreboard" },
    { sport: "Football", path: "soccer/ger.1", url: "https://site.api.espn.com/apis/site/v2/sports/soccer/ger.1/scoreboard" },
    { sport: "Football", path: "soccer/ita.1", url: "https://site.api.espn.com/apis/site/v2/sports/soccer/ita.1/scoreboard" },
    { sport: "Football", path: "soccer/uefa.champions", url: "https://site.api.espn.com/apis/site/v2/sports/soccer/uefa.champions/scoreboard" },
    { sport: "Basketball", path: "basketball/nba", url: "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard" },
    { sport: "Ice Hockey", path: "hockey/nhl", url: "https://site.api.espn.com/apis/site/v2/sports/hockey/nhl/scoreboard" },
    { sport: "Tennis", path: "tennis/atp", url: "https://site.api.espn.com/apis/site/v2/sports/tennis/atp/scoreboard" },
  ];

  const results = await Promise.allSettled(
    endpoints.map(async (ep) => {
      const r = await fetch(ep.url, { signal: AbortSignal.timeout(2800) });
      if (!r.ok) return [];
      const json = await r.json();
      return parseEspnEventsList(ep, json);
    })
  );

  const list = results
    .filter((r) => r.status === "fulfilled")
    .flatMap((r) => r.value);

  const deduped = [];
  const seenIds = new Set();
  for (const item of list) {
    if (seenIds.has(item.id)) continue;
    seenIds.add(item.id);
    deduped.push(item);
  }
  return deduped;
}

async function fetchSportMonksSportsbookEvents() {
  const token = extractSportMonksToken();
  if (!token) {
    return { configured: false, matches: [], error: null };
  }

  const today = new Date().toISOString().slice(0, 10);
  const urls = [
    `https://api.sportmonks.com/v3/football/livescores/inplay?api_token=${encodeURIComponent(token)}&include=participants;league;scores;state`,
    `https://api.sportmonks.com/v3/football/fixtures/date/${today}?api_token=${encodeURIComponent(token)}&include=participants;league;scores;state`,
  ];

  try {
    const responses = await Promise.allSettled(
      urls.map((u) => fetch(u, { signal: AbortSignal.timeout(3400) }))
    );
    const fixtures = [];
    let authError = null;

    for (const res of responses) {
      if (res.status !== "fulfilled") continue;
      if (!res.value.ok) {
        if (res.value.status === 401 || res.value.status === 403) authError = `HTTP ${res.value.status}`;
        continue;
      }
      const json = await res.value.json();
      if (Array.isArray(json.data)) {
        fixtures.push(...json.data.slice(0, 18));
      }
    }

    const mapped = fixtures
      .map((fx) => {
        const parts = Array.isArray(fx.participants) ? fx.participants : [];
        const home = parts.find((p) => p.meta?.location === "home") || parts[0];
        const away = parts.find((p) => p.meta?.location === "away") || parts[1];
        if (!home || !away) return null;

        const currentScores = (fx.scores || []).filter((s) => s.description === "CURRENT");
        const homeSc =
          currentScores.find((s) => s.participant_id === home.id)?.score?.goals ?? 0;
        const awaySc =
          currentScores.find((s) => s.participant_id === away.id)?.score?.goals ?? 0;

        const devState = String(fx.state?.developer_name || fx.state?.short_name || "").toUpperCase();
        const status =
          devState.includes("INPLAY") || devState.includes("LIVE") || devState.includes("HT")
            ? "LIVE"
            : devState.includes("FT") || devState.includes("FINISHED")
              ? "FINISHED"
              : "UPCOMING";
        const minute = Number(fx.state?.minute || (status === "LIVE" ? 45 : 0));
        const matchId = `sm_fb_${fx.id}`;

        const markets = buildProMarketsForMatch({
          matchId,
          sport: "Football",
          homeTeam: home.name,
          awayTeam: away.name,
          homeScore: homeSc,
          awayScore: awaySc,
          status,
          seedStr: matchId,
          isBoosted: false,
        });
        const primary = markets[0];
        const p1 = primary?.selections?.[0]?.odds || 2.1;
        const pX = primary?.selections?.[1]?.odds || 3.3;
        const p2 = primary?.selections?.[2]?.odds || 3.4;

        return {
          id: matchId,
          sportmonksFixtureId: String(fx.id),
          sport: "Football",
          league: fx.league?.name || "SportMonks Football",
          country: "Live Feed",
          homeTeam: home.name,
          awayTeam: away.name,
          homeLogo: home.image_path || "",
          awayLogo: away.image_path || "",
          homeScore: Number(homeSc || 0),
          awayScore: Number(awaySc || 0),
          status,
          statusDetail: fx.state?.name || (status === "LIVE" ? `${minute}'` : "Scheduled"),
          minute,
          kickoffAt: fx.starting_at || new Date().toISOString(),
          venue: "",
          broadcastChannels: [],
          winProbability: calculateWinProbability(p1, pX, p2),
          bookmakerOdds: [],
          isSuspended: false,
          isBoosted: false,
          provider: "SportMonks v3",
          events: [],
          markets,
        };
      })
      .filter(Boolean);

    return { configured: true, matches: mapped, error: authError };
  } catch (err) {
    return { configured: true, matches: [], error: err?.message || "Network timeout" };
  }
}

async function fetchRapidApiSportsbookEvents() {
  const { key, host } = extractRapidApiCreds();
  if (!key) return { configured: false, matches: [], error: null };

  const today = new Date().toISOString().slice(0, 10);
  const endpoints = [
    `https://${host}/v3/fixtures?live=all`,
    `https://${host}/v3/fixtures?date=${today}`,
  ];

  try {
    const responses = await Promise.allSettled(
      endpoints.map((u) =>
        fetch(u, {
          headers: { "x-rapidapi-key": key, "x-rapidapi-host": host },
          signal: AbortSignal.timeout(2800),
        })
      )
    );

    const rawList = [];
    let authError = null;
    for (const res of responses) {
      if (res.status !== "fulfilled") continue;
      if (!res.value.ok) {
        if (res.value.status === 401 || res.value.status === 403) authError = `HTTP ${res.value.status}`;
        continue;
      }
      const json = await res.value.json();
      if (Array.isArray(json.response)) {
        rawList.push(...json.response.slice(0, 20));
      }
    }

    const mapped = rawList
      .map((item) => {
        const fx = item.fixture;
        const teams = item.teams;
        if (!fx?.id || !teams?.home?.name || !teams?.away?.name) return null;
        const shortSt = String(fx.status?.short || "NS").toUpperCase();
        const status =
          ["1H", "HT", "2H", "ET", "BT", "P", "LIVE"].includes(shortSt)
            ? "LIVE"
            : ["FT", "AET", "PEN"].includes(shortSt)
              ? "FINISHED"
              : "UPCOMING";
        const minute = Number(fx.status?.elapsed || 0);
        const homeScore = Number(item.goals?.home ?? 0);
        const awayScore = Number(item.goals?.away ?? 0);
        const matchId = `ra_fb_${fx.id}`;

        const markets = buildProMarketsForMatch({
          matchId,
          sport: "Football",
          homeTeam: teams.home.name,
          awayTeam: teams.away.name,
          homeScore,
          awayScore,
          status,
          seedStr: matchId,
          isBoosted: false,
        });
        const primary = markets[0];
        const p1 = primary?.selections?.[0]?.odds || 2.1;
        const pX = primary?.selections?.[1]?.odds || 3.3;
        const p2 = primary?.selections?.[2]?.odds || 3.4;

        return {
          id: matchId,
          rapidApiFixtureId: String(fx.id),
          sport: "Football",
          league: item.league?.name || "Football",
          country: item.league?.country || "International",
          homeTeam: teams.home.name,
          awayTeam: teams.away.name,
          homeLogo: teams.home.logo || "",
          awayLogo: teams.away.logo || "",
          homeScore,
          awayScore,
          status,
          statusDetail: fx.status?.long || shortSt,
          minute,
          kickoffAt: fx.date || new Date().toISOString(),
          venue: fx.venue?.name ? [fx.venue.name, fx.venue.city].filter(Boolean).join(", ") : "",
          broadcastChannels: [],
          winProbability: calculateWinProbability(p1, pX, p2),
          bookmakerOdds: [],
          isSuspended: false,
          isBoosted: false,
          provider: "RapidAPI Football",
          events: [],
          markets,
        };
      })
      .filter(Boolean);

    return { configured: true, matches: mapped, error: authError };
  } catch (err) {
    return { configured: true, matches: [], error: err?.message || "Network timeout" };
  }
}

async function fetchOpenLigaSportsbookEvents() {
  try {
    const r = await fetch("https://api.openligadb.de/getmatchdata/bl1", {
      signal: AbortSignal.timeout(2500),
    });
    if (!r.ok) return [];
    const data = await r.json();
    if (!Array.isArray(data)) return [];
    const now = Date.now();

    return data.slice(0, 9).map((m) => {
      const kickoffMs = new Date(m.matchDateTimeUTC || m.matchDateTime || now).getTime();
      const finished = Boolean(m.matchIsFinished);
      const isLive = !finished && kickoffMs <= now && now - kickoffMs < 130 * 60000;
      const status = finished ? "FINISHED" : isLive ? "LIVE" : "UPCOMING";
      const finalRes = (m.matchResults || []).slice(-1)[0];
      const homeScore = Number(finalRes?.pointsTeam1 ?? 0);
      const awayScore = Number(finalRes?.pointsTeam2 ?? 0);
      const minute = isLive ? Math.min(90, Math.max(1, Math.floor((now - kickoffMs) / 60000))) : 0;
      const homeTeam = m.team1?.shortName || m.team1?.teamName || "Home";
      const awayTeam = m.team2?.shortName || m.team2?.teamName || "Away";
      const matchId = `ol_bl1_${m.matchID}`;

      const markets = buildProMarketsForMatch({
        matchId,
        sport: "Football",
        homeTeam,
        awayTeam,
        homeScore,
        awayScore,
        status,
        seedStr: matchId,
        isBoosted: false,
      });
      const primary = markets[0];
      const p1 = primary?.selections?.[0]?.odds || 2.1;
      const pX = primary?.selections?.[1]?.odds || 3.4;
      const p2 = primary?.selections?.[2]?.odds || 3.3;

      return {
        id: matchId,
        sport: "Football",
        league: "Bundesliga",
        country: "Germany",
        homeTeam,
        awayTeam,
        homeLogo: m.team1?.teamIconUrl || "",
        awayLogo: m.team2?.teamIconUrl || "",
        homeScore,
        awayScore,
        status,
        statusDetail: status === "LIVE" ? `${minute}'` : status === "FINISHED" ? "FT" : "Scheduled",
        minute,
        kickoffAt: m.matchDateTimeUTC || new Date().toISOString(),
        venue: m.location?.locationStadium || "",
        broadcastChannels: ["Sky Bundesliga"],
        winProbability: calculateWinProbability(p1, pX, p2),
        bookmakerOdds: [],
        isSuspended: false,
        isBoosted: false,
        provider: "OpenLigaDB",
        events: Array.isArray(m.goals)
          ? m.goals.map((g) => ({
              minute: Number(g.matchMinute || 0),
              type: "GOAL",
              text: `${g.goalGetterName || "Goal"} (${g.scoreTeam1}-${g.scoreTeam2})`,
            }))
          : [],
        markets,
      };
    });
  } catch {
    return [];
  }
}

async function fetchExternalOddsApiOverlay(matches) {
  const oddsApiKey = extractOddsApiKey();
  if (!oddsApiKey) return { synced: false, updatedCount: 0, note: "Key not configured" };

  try {
    const sportKeys = ["upcoming", "soccer_epl", "basketball_nba"];
    const responses = await Promise.allSettled(
      sportKeys.map((sk) =>
        fetch(
          `https://api.the-odds-api.com/v4/sports/${sk}/odds/?regions=eu,us&markets=h2h,totals,spreads&apiKey=${encodeURIComponent(oddsApiKey)}`,
          { signal: AbortSignal.timeout(2200) }
        )
      )
    );

    const items = [];
    let authErr = null;
    for (const res of responses) {
      if (res.status !== "fulfilled") continue;
      if (!res.value.ok) {
        if (res.value.status === 401 || res.value.status === 403) authErr = `HTTP ${res.value.status}`;
        continue;
      }
      const data = await res.value.json();
      if (Array.isArray(data)) items.push(...data);
    }

    if (items.length === 0) {
      return { synced: false, updatedCount: 0, note: authErr || "No active odds returned" };
    }

    const marginFactor = 1 + adsgamonStore.riskConfig.overroundPercent / 100;
    let updatedCount = 0;

    for (const item of items.slice(0, 40)) {
      const bmList = Array.isArray(item.bookmakers) ? item.bookmakers : [];
      if (bmList.length === 0) continue;

      const target = matches.find((m) => {
        const mh = m.homeTeam.toLowerCase();
        const ma = m.awayTeam.toLowerCase();
        const ih = String(item.home_team || "").toLowerCase();
        const ia = String(item.away_team || "").toLowerCase();
        return (
          (mh.includes(ih.slice(0, 5)) || ih.includes(mh.slice(0, 5))) &&
          (ma.includes(ia.slice(0, 5)) || ia.includes(ma.slice(0, 5)))
        );
      });
      if (!target) continue;

      const bm = bmList[0];
      const comparison = bmList.slice(0, 4).map((b) => {
        const h2hM = b.markets?.find((mk) => mk.key === "h2h");
        const hO = h2hM?.outcomes?.find((o) => o.name === item.home_team)?.price || 0;
        const dO = h2hM?.outcomes?.find((o) => o.name === "Draw")?.price;
        const aO = h2hM?.outcomes?.find((o) => o.name === item.away_team)?.price || 0;
        return {
          bookmaker: b.title || b.key,
          homeOdds: Number(Math.max(1.04, hO / marginFactor).toFixed(2)),
          drawOdds: dO ? Number(Math.max(1.04, dO / marginFactor).toFixed(2)) : undefined,
          awayOdds: Number(Math.max(1.04, aO / marginFactor).toFixed(2)),
        };
      });
      target.bookmakerOdds = comparison.filter((c) => c.homeOdds > 1 && c.awayOdds > 1);

      const h2h = bm.markets?.find((mk) => mk.key === "h2h");
      if (h2h?.outcomes) {
        const primaryKey = target.markets.some((mk) => mk.marketKey === "MONEYLINE") ? "MONEYLINE" : "1X2";
        const pm = target.markets.find((mk) => mk.marketKey === primaryKey);
        if (pm) {
          pm.selections = pm.selections.map((sel) => {
            const matched = h2h.outcomes.find((o) =>
              sel.key === "X"
                ? o.name === "Draw"
                : sel.key === "1"
                  ? o.name === item.home_team
                  : o.name === item.away_team
            );
            if (!matched) return sel;
            return { ...sel, odds: Number(Math.max(1.04, matched.price / marginFactor).toFixed(2)) };
          });
        }
      }

      const totals = bm.markets?.find((mk) => mk.key === "totals");
      if (totals?.outcomes?.length >= 2) {
        const ov = totals.outcomes.find((o) => o.name === "Over");
        const un = totals.outcomes.find((o) => o.name === "Under");
        const totMk = target.markets.find(
          (mk) => mk.marketKey === "OU_2.5" || mk.marketKey === "TOTAL_POINTS" || mk.marketKey.startsWith("TOTAL_GOALS_")
        );
        if (totMk && ov && un) {
          totMk.selections = [
            {
              key: `OV${ov.point || 2.5}`,
              label: `Over ${ov.point || 2.5}`,
              shortLabel: `Ov ${ov.point || 2.5}`,
              odds: Number(Math.max(1.05, ov.price / marginFactor).toFixed(2)),
              trend: "flat",
            },
            {
              key: `UN${un.point || 2.5}`,
              label: `Under ${un.point || 2.5}`,
              shortLabel: `Un ${un.point || 2.5}`,
              odds: Number(Math.max(1.05, un.price / marginFactor).toFixed(2)),
              trend: "flat",
            },
          ];
        }
      }

      const spreads = bm.markets?.find((mk) => mk.key === "spreads");
      if (spreads?.outcomes?.length >= 2) {
        const hSp = spreads.outcomes.find((o) => o.name === item.home_team);
        const aSp = spreads.outcomes.find((o) => o.name === item.away_team);
        const spMk = target.markets.find(
          (mk) => mk.marketKey === "SPREAD" || mk.marketKey === "HANDICAP" || mk.marketKey === "PUCK_LINE"
        );
        if (spMk && hSp && aSp) {
          const hPt = hSp.point > 0 ? `+${hSp.point}` : `${hSp.point}`;
          const aPt = aSp.point > 0 ? `+${aSp.point}` : `${aSp.point}`;
          spMk.selections = [
            {
              key: `SP_H_${hPt}`,
              label: `${target.homeTeam} (${hPt})`,
              shortLabel: `Home ${hPt}`,
              odds: Number(Math.max(1.05, hSp.price / marginFactor).toFixed(2)),
              trend: "flat",
            },
            {
              key: `SP_A_${aPt}`,
              label: `${target.awayTeam} (${aPt})`,
              shortLabel: `Away ${aPt}`,
              odds: Number(Math.max(1.05, aSp.price / marginFactor).toFixed(2)),
              trend: "flat",
            },
          ];
        }
      }

      if (!target.provider.includes("OddsAPI")) {
        target.provider = `${target.provider} + TheOddsAPI`;
      }
      const p1 = target.markets[0]?.selections?.find((s) => s.key === "1")?.odds || 2.0;
      const pX = target.markets[0]?.selections?.find((s) => s.key === "X")?.odds;
      const p2 = target.markets[0]?.selections?.find((s) => s.key === "2")?.odds || 2.0;
      target.winProbability = calculateWinProbability(p1, pX, p2);
      updatedCount++;
    }

    return { synced: true, updatedCount, note: `${updatedCount} fixtures priced` };
  } catch (err) {
    return { synced: false, updatedCount: 0, note: err?.message || "OddsAPI Fallback" };
  }
}

export async function syncSportsbookMatches(force = false) {
  const now = Date.now();
  if (!force && adsgamonStore.matches.length > 0 && now - lastSyncTimestamp < ODDS_CACHE_TTL_MS) {
    return { matches: adsgamonStore.matches, cached: true, providersStatus: lastProvidersStatus };
  }
  if (syncInFlightPromise) {
    return syncInFlightPromise;
  }

  syncInFlightPromise = (async () => {
  try {
  const prevStateById = new Map(adsgamonStore.matches.map((m) => [m.id, m]));
  const fallbackCatalog = getFallbackSportsbookCatalog();

  const [espnRes, smRes, raRes, olRes] = await Promise.allSettled([
    fetchEspnMultiSportEvents(),
    fetchSportMonksSportsbookEvents(),
    fetchRapidApiSportsbookEvents(),
    fetchOpenLigaSportsbookEvents(),
  ]);

  const espnEvents = espnRes.status === "fulfilled" ? espnRes.value : [];
  const smData = smRes.status === "fulfilled" ? smRes.value : { configured: false, matches: [], error: null };
  const raData = raRes.status === "fulfilled" ? raRes.value : { configured: false, matches: [], error: null };
  const olEvents = olRes.status === "fulfilled" ? olRes.value : [];

  // Live API priority order: ESPN -> SportMonks -> RapidAPI -> OpenLigaDB -> core sample slots & uncovered sports
  const merged = [];
  const seenKeys = new Set();

  const pushUnique = (ev) => {
    const key = `${ev.sport}:${ev.homeTeam.toLowerCase().slice(0, 8)}:${ev.awayTeam.toLowerCase().slice(0, 8)}`;
    if (seenKeys.has(key)) return false;
    seenKeys.add(key);
    merged.push(ev);
    return true;
  };

  for (const ev of espnEvents) pushUnique(ev);
  for (const ev of smData.matches) pushUnique(ev);
  for (const ev of raData.matches) pushUnique(ev);
  for (const ev of olEvents) pushUnique(ev);

  // Preserve sample booking code ADG-8492X fixtures and vertical variety for sports without live API events today
  for (const fb of fallbackCatalog) {
    const mustKeepForCode = ["adg_fb_01", "adg_fb_02", "adg_fb_03"].includes(fb.id);
    const hasSport = merged.some((m) => m.sport === fb.sport);
    if (mustKeepForCode || !hasSport) {
      if (!merged.some((m) => m.id === fb.id)) {
        merged.push(fb);
      }
    }
  }

  // Preserve Admin overrides + previous detail enrichment + odds trends across ALL markets
  for (const m of merged) {
    const prev = prevStateById.get(m.id);
    if (prev) {
      m.isSuspended = prev.isSuspended;
      m.isBoosted = prev.isBoosted;
      if (prev.stats && !m.stats) m.stats = prev.stats;
      if (prev.lineups && !m.lineups) m.lineups = prev.lineups;
      if (prev.commentary && !m.commentary) m.commentary = prev.commentary;
      if (prev.highlightsUrl && !m.highlightsUrl) m.highlightsUrl = prev.highlightsUrl;
      if (prev.attendance && !m.attendance) m.attendance = prev.attendance;
      if (prev.referee && !m.referee) m.referee = prev.referee;

      for (const mk of m.markets) {
        const prevMk = prev.markets.find((pm) => pm.marketKey === mk.marketKey);
        if (prevMk) {
          mk.suspended = prevMk.suspended || m.isSuspended;
          mk.selections = mk.selections.map((s) => {
            const prevSel = prevMk.selections.find((ps) => ps.key === s.key);
            const trend = prevSel
              ? s.odds > prevSel.odds
                ? "up"
                : s.odds < prevSel.odds
                  ? "down"
                  : "flat"
              : "flat";
            return { ...s, trend };
          });
        }
      }
    }
  }

  const oddsOverlayRes = await fetchExternalOddsApiOverlay(merged);

  // Sort LIVE first, then UPCOMING, then FINISHED
  merged.sort((a, b) => {
    const rank = { LIVE: 0, UPCOMING: 1, FINISHED: 2 };
    return (rank[a.status] ?? 2) - (rank[b.status] ?? 2);
  });

  // Live transitions for notifications
  for (const m of merged) {
    const prev = prevStateById.get(m.id);
    if (prev) {
      if (prev.status === "UPCOMING" && m.status === "LIVE") {
        pushNotification({
          category: "MATCH_START",
          title: `Kick-Off: ${m.homeTeam} vs ${m.awayTeam}`,
          message: `${m.league} match is now LIVE.`,
          matchId: m.id,
          severity: "info",
        });
      } else if (prev.status === "LIVE" && m.status === "FINISHED") {
        pushNotification({
          category: "MATCH_END",
          title: `Full-Time: ${m.homeTeam} ${m.homeScore} - ${m.awayScore} ${m.awayTeam}`,
          message: `${m.league} finished. Open tickets auto-settling.`,
          matchId: m.id,
          severity: "success",
        });
      } else if (m.homeScore > prev.homeScore || m.awayScore > prev.awayScore) {
        pushNotification({
          category: "GOAL",
          title: `SCORE UPDATE! ${m.homeTeam} ${m.homeScore} - ${m.awayScore} ${m.awayTeam}`,
          message: `${m.league} · ${m.statusDetail || `${m.minute}'`}`,
          matchId: m.id,
          severity: "success",
        });
      }
    }
  }

  lastProvidersStatus = {
    espn: {
      active: espnEvents.length > 0,
      label: "ESPN Multi-Sport",
      count: espnEvents.length,
      note: espnEvents.length > 0 ? `${espnEvents.length} fixtures live/pre-match` : "Feed unavailable",
    },
    sportmonks: {
      active: smData.configured && !smData.error,
      label: "SportMonks v3",
      count: smData.matches.length,
      note: !smData.configured
        ? "Key not configured"
        : smData.error || `${smData.matches.length} fixtures synced`,
    },
    rapidapi: {
      active: raData.configured && !raData.error,
      label: "RapidAPI Football",
      count: raData.matches.length,
      note: !raData.configured
        ? "Key not configured"
        : raData.error || `${raData.matches.length} fixtures synced`,
    },
    oddsApi: {
      active: Boolean(extractOddsApiKey()) && oddsOverlayRes.synced,
      label: "The Odds API v4",
      count: oddsOverlayRes.updatedCount,
      note: oddsOverlayRes.note,
    },
    openligadb: {
      active: olEvents.length > 0,
      label: "OpenLigaDB",
      count: olEvents.length,
      note: olEvents.length > 0 ? `${olEvents.length} Bundesliga fixtures` : "Idle",
    },
    lastSyncAt: now,
  };

  adsgamonStore.matches = merged;
  adsgamonStore.matchesLastSyncAt = now;
  lastSyncTimestamp = now;

  const settled = runAutoSettlementPass();
  if (settled > 0) {
    pushNotification({
      category: "PAYOUT",
      title: `${settled} Bet Ticket${settled > 1 ? "s" : ""} Auto-Settled`,
      message: "Completed fixtures processed across Main & Bonus wallets.",
      severity: "success",
    });
  }
  persistNow();
  return { matches: merged, cached: false, providersStatus: lastProvidersStatus };
  } finally {
    syncInFlightPromise = null;
  }
  })();
  return syncInFlightPromise;
}

export function getSportsbookProvidersStatus() {
  return lastProvidersStatus;
}

export async function fetchMatchDetailFromApis(matchId) {
  const match = adsgamonStore.matches.find((m) => m.id === matchId);
  if (!match) return null;

  const cached = matchDetailCache.get(matchId);
  if (cached && Date.now() - cached.fetchedAt < DETAIL_CACHE_TTL_MS) {
    return cached.match;
  }

  let enriched = { ...match };

  // 1. ESPN Summary Hydration (stats, lineups, keyEvents, predictor, pickcenter odds, highlights)
  if (match.espnEventId && match.espnSportPath) {
    try {
      const url = `https://site.api.espn.com/apis/site/v2/sports/${match.espnSportPath}/summary?event=${encodeURIComponent(match.espnEventId)}`;
      const r = await fetch(url, { signal: AbortSignal.timeout(3400) });
      if (r.ok) {
        const sum = await r.json();

        // Stats from boxscore.teams
        const boxTeams = sum.boxscore?.teams || [];
        if (boxTeams.length >= 2) {
          const homeBox =
            boxTeams.find((t) => t.homeAway === "home") || boxTeams[0];
          const awayBox =
            boxTeams.find((t) => t.homeAway === "away") || boxTeams[1];
          const hStats = homeBox?.statistics || [];
          const aStats = awayBox?.statistics || [];
          const parsedStats = [];
          for (const hs of hStats.slice(0, 12)) {
            const label = hs.label || hs.name;
            const as = aStats.find((x) => (x.label || x.name) === label);
            if (label && hs.displayValue !== undefined) {
              parsedStats.push({
                label,
                home: hs.displayValue,
                away: as?.displayValue ?? "-",
              });
            }
          }
          if (parsedStats.length > 0) enriched.stats = parsedStats;
        }

        // Lineups from rosters
        const rosters = Array.isArray(sum.rosters) ? sum.rosters : [];
        if (rosters.length >= 2) {
          const homeRoster = rosters.find((rItem) => rItem.homeAway === "home") || rosters[0];
          const awayRoster = rosters.find((rItem) => rItem.homeAway === "away") || rosters[1];
          const mapPlayers = (rosterObj) => {
            const entries = Array.isArray(rosterObj?.roster) ? rosterObj.roster : [];
            const starters = [];
            const subs = [];
            for (const p of entries) {
              const row = {
                name: p.athlete?.displayName || p.athlete?.shortName || "Player",
                number: p.jersey || "-",
                position: p.position?.abbreviation || p.position?.displayName || "",
              };
              if (p.starter) starters.push(row);
              else subs.push(row);
            }
            return {
              formation: rosterObj?.formation || "",
              starters: starters.slice(0, 11),
              subs: subs.slice(0, 9),
            };
          };
          enriched.lineups = {
            home: mapPlayers(homeRoster),
            away: mapPlayers(awayRoster),
          };
        }

        // Events & commentary from keyEvents or plays
        const rawKeyEvents = Array.isArray(sum.keyEvents)
          ? sum.keyEvents
          : Array.isArray(sum.plays)
            ? sum.plays.slice(-16)
            : [];
        if (rawKeyEvents.length > 0) {
          const mappedEvents = rawKeyEvents.map((evItem) => ({
            minute: Number(String(evItem.clock?.displayValue || enriched.minute).replace(/[^\d]/g, "")) || enriched.minute,
            type: evItem.scoringPlay ? "GOAL" : evItem.type?.text || "EVENT",
            text: evItem.text || evItem.shortText || evItem.type?.text || "Play update",
          }));
          enriched.events = mappedEvents.slice(-12);
          enriched.commentary = mappedEvents.slice().reverse().slice(0, 20);
        }

        // Predictor -> Win Probability
        const pred = sum.predictor;
        if (pred?.homeTeam?.gameProjection) {
          const hPct = Math.round(Number(pred.homeTeam.gameProjection) || 40);
          const aPct = Math.round(Number(pred.awayTeam?.gameProjection) || 40);
          const dPct = Math.max(0, 100 - hPct - aPct);
          enriched.winProbability = { home: hPct, draw: dPct, away: aPct };
        }

        // Pickcenter -> Bookmaker Comparison
        if (Array.isArray(sum.pickcenter) && sum.pickcenter.length > 0) {
          const picks = sum.pickcenter
            .map((p) => {
              const ho = americanToDecimal(p.homeTeamOdds?.moneyLine);
              const ao = americanToDecimal(p.awayTeamOdds?.moneyLine);
              const doO = americanToDecimal(p.drawOdds?.moneyLine);
              if (!ho || !ao) return null;
              return {
                bookmaker: p.provider?.name || "Sportsbook",
                homeOdds: ho,
                drawOdds: doO || undefined,
                awayOdds: ao,
              };
            })
            .filter(Boolean);
          if (picks.length > 0) {
            enriched.bookmakerOdds = picks.slice(0, 4);
          }
        }

        // GameInfo -> venue, attendance, referee
        if (sum.gameInfo?.venue?.fullName) {
          enriched.venue = [sum.gameInfo.venue.fullName, sum.gameInfo.venue.address?.city]
            .filter(Boolean)
            .join(", ");
        }
        if (sum.gameInfo?.attendance) {
          enriched.attendance = Number(sum.gameInfo.attendance);
        }
        if (Array.isArray(sum.gameInfo?.officials) && sum.gameInfo.officials[0]?.displayName) {
          enriched.referee = sum.gameInfo.officials[0].displayName;
        }

        // Highlights video
        const vid = Array.isArray(sum.videos) ? sum.videos[0] : null;
        if (vid) {
          enriched.highlightsUrl =
            vid.links?.source?.HD?.href ||
            vid.links?.source?.href ||
            vid.links?.web?.href ||
            "";
        }
      }
    } catch {
      // Keep base match data if ESPN summary fails
    }
  }

  // 2. RapidAPI Fixture Hydration (if RapidAPI match & missing stats)
  if (match.rapidApiFixtureId && (!enriched.stats || enriched.stats.length === 0)) {
    const { key, host } = extractRapidApiCreds();
    if (key) {
      try {
        const r = await fetch(
          `https://${host}/v3/fixtures?id=${encodeURIComponent(match.rapidApiFixtureId)}`,
          {
            headers: { "x-rapidapi-key": key, "x-rapidapi-host": host },
            signal: AbortSignal.timeout(3400),
          }
        );
        if (r.ok) {
          const json = await r.json();
          const detail = json.response?.[0];
          if (detail) {
            if (Array.isArray(detail.events) && detail.events.length > 0) {
              enriched.events = detail.events.map((e) => ({
                minute: Number(e.time?.elapsed || 0),
                type: String(e.type || "EVENT").toUpperCase(),
                text: `${e.player?.name || "Player"} (${e.detail || e.type})`,
              }));
              enriched.commentary = [...enriched.events].reverse();
            }
            if (Array.isArray(detail.statistics) && detail.statistics.length >= 2) {
              const hs = detail.statistics[0].statistics || [];
              const as = detail.statistics[1].statistics || [];
              enriched.stats = hs.slice(0, 10).map((s) => ({
                label: s.type,
                home: s.value ?? 0,
                away: as.find((x) => x.type === s.type)?.value ?? 0,
              }));
            }
            if (Array.isArray(detail.lineups) && detail.lineups.length >= 2) {
              enriched.lineups = {
                home: {
                  formation: detail.lineups[0].formation || "",
                  starters: (detail.lineups[0].startXI || []).map((p) => ({
                    name: p.player?.name || "Player",
                    number: p.player?.number || "-",
                    position: p.player?.pos || "",
                  })),
                  subs: (detail.lineups[0].substitutes || []).slice(0, 7).map((p) => ({
                    name: p.player?.name || "Sub",
                    number: p.player?.number || "-",
                    position: p.player?.pos || "",
                  })),
                },
                away: {
                  formation: detail.lineups[1].formation || "",
                  starters: (detail.lineups[1].startXI || []).map((p) => ({
                    name: p.player?.name || "Player",
                    number: p.player?.number || "-",
                    position: p.player?.pos || "",
                  })),
                  subs: (detail.lineups[1].substitutes || []).slice(0, 7).map((p) => ({
                    name: p.player?.name || "Sub",
                    number: p.player?.number || "-",
                    position: p.player?.pos || "",
                  })),
                },
              };
            }
          }
        }
      } catch {
        // ignore
      }
    }
  }

  // Ensure MatchDetail always has structured commentary & summary metrics if no live boxscore existed
  if (!enriched.stats || enriched.stats.length === 0) {
    if (enriched.sport === "Basketball") {
      enriched.stats = [
        { label: "Field Goal %", home: enriched.status === "UPCOMING" ? "-" : "48.2%", away: enriched.status === "UPCOMING" ? "-" : "45.6%" },
        { label: "3-Point Made", home: enriched.status === "UPCOMING" ? "-" : 11, away: enriched.status === "UPCOMING" ? "-" : 9 },
        { label: "Rebounds", home: enriched.status === "UPCOMING" ? "-" : 38, away: enriched.status === "UPCOMING" ? "-" : 35 },
        { label: "Assists", home: enriched.status === "UPCOMING" ? "-" : 22, away: enriched.status === "UPCOMING" ? "-" : 19 },
      ];
    } else if (enriched.sport === "Football" || enriched.sport === "eFootball") {
      const hasScore = enriched.status !== "UPCOMING";
      enriched.stats = [
        { label: "Possession", home: hasScore ? "53%" : "-", away: hasScore ? "47%" : "-" },
        { label: "Total Shots", home: hasScore ? Math.max(4, enriched.homeScore * 4 + 5) : "-", away: hasScore ? Math.max(3, enriched.awayScore * 4 + 4) : "-" },
        { label: "Shots on Target", home: hasScore ? Math.max(2, enriched.homeScore * 2 + 2) : "-", away: hasScore ? Math.max(1, enriched.awayScore * 2 + 2) : "-" },
        { label: "Corners", home: hasScore ? 5 : "-", away: hasScore ? 4 : "-" },
      ];
    }
  }

  if (!enriched.commentary || enriched.commentary.length === 0) {
    enriched.commentary =
      enriched.events.length > 0
        ? [...enriched.events].reverse()
        : [
            {
              minute: enriched.minute || 0,
              type: "INFO",
              text: `${enriched.homeTeam} vs ${enriched.awayTeam} (${enriched.league}) · ${enriched.statusDetail || enriched.status}`,
            },
          ];
  }

  // Sync back to store match reference cleanly
  const storeIdx = adsgamonStore.matches.findIndex((m) => m.id === matchId);
  if (storeIdx >= 0) {
    adsgamonStore.matches[storeIdx] = { ...adsgamonStore.matches[storeIdx], ...enriched };
  }

  matchDetailCache.set(matchId, { match: enriched, fetchedAt: Date.now() });
  return enriched;
}

export function syncAdSLiveTvMatchesIntoSportsbook(externalMatches = []) {
  if (!Array.isArray(externalMatches) || externalMatches.length === 0 || adsgamonStore.matches.length === 0) {
    return 0;
  }
  let changed = false;
  for (const ext of externalMatches) {
    const hName = String(ext.homeTeam || "").toLowerCase();
    const aName = String(ext.awayTeam || "").toLowerCase();
    const target = adsgamonStore.matches.find(
      (m) =>
        m.id === ext.id ||
        (m.homeTeam.toLowerCase() === hName && m.awayTeam.toLowerCase() === aName)
    );
    if (!target) continue;
    const nextStatus = ext.status === "FINISHED" ? "FINISHED" : ext.status === "LIVE" ? "LIVE" : target.status;
    if (
      target.homeScore !== Number(ext.homeScore || 0) ||
      target.awayScore !== Number(ext.awayScore || 0) ||
      target.status !== nextStatus
    ) {
      target.homeScore = Number(ext.homeScore || 0);
      target.awayScore = Number(ext.awayScore || 0);
      target.status = nextStatus;
      if (ext.minute !== undefined) target.minute = ext.minute;
      changed = true;
    }
  }
  const settled = runAutoSettlementPass();
  if (settled > 0) {
    pushNotification({
      category: "PAYOUT",
      title: `${settled} Ticket${settled > 1 ? "s" : ""} Settled Automatically`,
      message: "Live broadcast scorelines triggered instant sportsbook payout.",
      severity: "success",
    });
  }
  if (changed || settled > 0) persistNow();
  return settled;
}

export function tickLiveInPlayOdds() {
  if (adsgamonStore.matches.length === 0) return;
  let dirty = false;
  for (const match of adsgamonStore.matches) {
    if (match.status !== "LIVE" || match.isSuspended) continue;
    if (match.minute < 90 && match.sport === "Football" && Math.random() < 0.25) {
      match.minute += 1;
      dirty = true;
      if (match.minute >= 90) {
        match.status = "FINISHED";
        pushNotification({
          category: "MATCH_END",
          title: `Full-Time: ${match.homeTeam} ${match.homeScore} - ${match.awayScore} ${match.awayTeam}`,
          message: `${match.league} ended. Automated bet settlement triggered.`,
          matchId: match.id,
          severity: "success",
        });
      }
    }
    const primaryMarket = match.markets.find((mk) => mk.marketKey === "1X2" || mk.marketKey === "MONEYLINE") || match.markets[0];
    if (primaryMarket && Math.random() < 0.45) {
      const idx = Math.floor(Math.random() * primaryMarket.selections.length);
      const sel = primaryMarket.selections[idx];
      const delta = Math.random() < 0.5 ? 0.03 : -0.03;
      const nextOdds = Number(Math.max(1.06, Math.min(25, sel.odds + delta)).toFixed(2));
      sel.trend = nextOdds > sel.odds ? "up" : nextOdds < sel.odds ? "down" : "flat";
      sel.odds = nextOdds;
      dirty = true;
    }
  }
  const settled = runAutoSettlementPass();
  if (settled > 0) {
    pushNotification({
      category: "PAYOUT",
      title: `${settled} Ticket${settled > 1 ? "s" : ""} Auto-Settled`,
      message: "Winning selections credited directly to player wallets.",
      severity: "success",
    });
    dirty = true;
  }
  if (dirty) persistNow();
}

export function refreshVirtualSportsRound() {
  const vState = adsgamonStore.virtualState;
  const now = Date.now();
  const elapsed = now - vState.roundStartedAt;

  if (vState.matches.length === 0 || elapsed >= vState.roundDurationMs) {
    if (vState.matches.length > 0) {
      const settled = vState.matches.map((vm) => {
        const h = Math.floor(Math.random() * 4);
        const a = Math.floor(Math.random() * 4);
        return { ...vm, homeScore: h, awayScore: a, outcome: h > a ? "1" : h === a ? "X" : "2" };
      });
      vState.lastResults = settled;
    }

    vState.roundNumber += 1;
    vState.roundStartedAt = now;
    const pairs = [
      ["V-Arsenal", "V-Liverpool", "Virtual Football League"],
      ["V-Real Madrid", "V-Bayern", "SRL Champions Cup"],
      ["V-Inter", "V-PSG", "Virtual Football League"],
      ["V-Man City", "V-Barcelona", "Instant Virtuals"],
    ];
    vState.matches = pairs.map(([home, away, league], i) => {
      const id = `virt_${vState.roundNumber}_${i + 1}`;
      return {
        id,
        league,
        homeTeam: home,
        awayTeam: away,
        odds1: Number((1.65 + (i % 3) * 0.25).toFixed(2)),
        oddsX: Number((3.2 + (i % 2) * 0.3).toFixed(2)),
        odds2: Number((2.45 + (i % 4) * 0.35).toFixed(2)),
        oddsOv25: Number((1.72 + (i % 2) * 0.15).toFixed(2)),
        oddsGG: Number((1.68 + (i % 3) * 0.12).toFixed(2)),
      };
    });
  }

  return {
    roundNumber: vState.roundNumber,
    secondsRemaining: Math.max(0, Math.ceil((vState.roundDurationMs - (Date.now() - vState.roundStartedAt)) / 1000)),
    matches: vState.matches,
    lastResults: vState.lastResults,
  };
}
