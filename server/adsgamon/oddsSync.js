import crypto from "crypto";
import { adsgamonStore, persistNow, pushNotification } from "./store.js";
import { runAutoSettlementPass } from "./settlementEngine.js";

const ODDS_CACHE_TTL_MS = 30000;
let lastSyncTimestamp = 0;

function applyOverroundMargin(rawFairProb, marginPercent = adsgamonStore.riskConfig.overroundPercent) {
  const factor = 1 + marginPercent / 100;
  const rawOdds = (1 / Math.max(0.05, Math.min(0.92, rawFairProb))) / factor;
  return Number(Math.max(1.04, Math.min(35.0, rawOdds)).toFixed(2));
}

function buildProMarketsForMatch({ matchId, sport, homeTeam, awayTeam, homeScore, awayScore, status, seedStr, isBoosted }) {
  const hash = crypto.createHash("sha256").update(seedStr || matchId).digest();
  const baseStrength = 0.28 + ((hash[0] % 44) / 100); // 0.28 .. 0.72
  const boostMult = isBoosted ? 1.08 : 1.0;

  let pHome = baseStrength;
  let pDraw = sport === "Football" || sport === "eFootball" ? 0.27 : 0.08;
  let pAway = Math.max(0.12, 1 - pHome - pDraw);

  if (status === "LIVE") {
    const diff = Number(homeScore || 0) - Number(awayScore || 0);
    if (diff > 0) {
      pHome = Math.min(0.86, pHome + diff * 0.18);
      pAway = Math.max(0.06, pAway - diff * 0.14);
    } else if (diff < 0) {
      pAway = Math.min(0.86, pAway + Math.abs(diff) * 0.18);
      pHome = Math.max(0.06, pHome - Math.abs(diff) * 0.14);
    }
    pDraw = Math.max(0.05, 1 - pHome - pAway);
  }

  const o1 = Number((applyOverroundMargin(pHome) * boostMult).toFixed(2));
  const oX = Number((applyOverroundMargin(pDraw) * boostMult).toFixed(2));
  const o2 = Number((applyOverroundMargin(pAway) * boostMult).toFixed(2));

  const overBase = 0.44 + ((hash[1] % 24) / 100);
  const ggProb = 0.48 + ((hash[2] % 22) / 100);

  return [
    {
      marketKey: "1X2",
      label: "Match Result (1X2)",
      suspended: false,
      selections: [
        { key: "1", label: homeTeam, shortLabel: "1", odds: o1, trend: "flat" },
        ...(sport === "Tennis" || sport === "Table Tennis" || sport === "Basketball" || sport === "Cricket"
          ? []
          : [{ key: "X", label: "Draw", shortLabel: "X", odds: oX, trend: "flat" }]),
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
        { key: "OV2.5", label: "Over 2.5", shortLabel: "Ov 2.5", odds: applyOverroundMargin(overBase), trend: "flat" },
        { key: "UN2.5", label: "Under 2.5", shortLabel: "Un 2.5", odds: applyOverroundMargin(1 - overBase), trend: "flat" },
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
        { key: "AH_H_-1.5", label: `${homeTeam} (-1.5)`, shortLabel: "Home -1.5", odds: applyOverroundMargin(Math.max(0.22, pHome - 0.16)), trend: "flat" },
        { key: "AH_A_+1.5", label: `${awayTeam} (+1.5)`, shortLabel: "Away +1.5", odds: applyOverroundMargin(Math.min(0.78, 1 - pHome + 0.16)), trend: "flat" },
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
      label: "First / Anytime Goalscorer",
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
    { id: "adg_fb_01", sport: "Football", league: "Premier League", country: "England", homeTeam: "Arsenal", awayTeam: "Chelsea", homeScore: 2, awayScore: 1, status: "LIVE", minute: 68, kickoffAt: new Date(now - 4080000).toISOString(), provider: "ESPN + OddsAPI" },
    { id: "adg_fb_02", sport: "Football", league: "La Liga", country: "Spain", homeTeam: "Real Madrid", awayTeam: "Barcelona", homeScore: 1, awayScore: 1, status: "LIVE", minute: 54, kickoffAt: new Date(now - 3240000).toISOString(), provider: "ESPN + Sportmonks" },
    { id: "adg_fb_03", sport: "Football", league: "Bundesliga", country: "Germany", homeTeam: "Bayern Munich", awayTeam: "Borussia Dortmund", homeScore: 0, awayScore: 0, status: "UPCOMING", minute: 0, kickoffAt: new Date(now + 5400000).toISOString(), provider: "ESPN" },
    { id: "adg_fb_04", sport: "Football", league: "Serie A", country: "Italy", homeTeam: "Inter Milan", awayTeam: "Napoli", homeScore: 1, awayScore: 0, status: "LIVE", minute: 38, kickoffAt: new Date(now - 2280000).toISOString(), provider: "ESPN" },
    { id: "adg_fb_05", sport: "Football", league: "UEFA Champions League", country: "Europe", homeTeam: "Liverpool", awayTeam: "PSG", homeScore: 0, awayScore: 0, status: "UPCOMING", minute: 0, kickoffAt: new Date(now + 10800000).toISOString(), provider: "Sportmonks" },
    { id: "adg_bb_01", sport: "Basketball", league: "NBA", country: "USA", homeTeam: "Los Angeles Lakers", awayTeam: "Boston Celtics", homeScore: 88, awayScore: 84, status: "LIVE", minute: 34, kickoffAt: new Date(now - 3000000).toISOString(), provider: "ESPN Basketball" },
    { id: "adg_bb_02", sport: "Basketball", league: "NBA", country: "USA", homeTeam: "Golden State Warriors", awayTeam: "Denver Nuggets", homeScore: 0, awayScore: 0, status: "UPCOMING", minute: 0, kickoffAt: new Date(now + 14400000).toISOString(), provider: "ESPN Basketball" },
    { id: "adg_tn_01", sport: "Tennis", league: "ATP Tour Masters", country: "International", homeTeam: "Carlos Alcaraz", awayTeam: "Jannik Sinner", homeScore: 1, awayScore: 1, status: "LIVE", minute: 72, kickoffAt: new Date(now - 4200000).toISOString(), provider: "ESPN Tennis" },
    { id: "adg_tt_01", sport: "Table Tennis", league: "ITTF Setka Cup", country: "International", homeTeam: "Ma Long", awayTeam: "Fan Zhendong", homeScore: 2, awayScore: 1, status: "LIVE", minute: 18, kickoffAt: new Date(now - 900000).toISOString(), provider: "AdSGamOn Feed" },
    { id: "adg_ef_01", sport: "eFootball", league: "GT Sports League eSoccer", country: "Esports", homeTeam: "Man City (Esports)", awayTeam: "Real Madrid (Esports)", homeScore: 3, awayScore: 2, status: "LIVE", minute: 7, kickoffAt: new Date(now - 420000).toISOString(), provider: "AdSGamOn eSim" },
    { id: "adg_ih_01", sport: "Ice Hockey", league: "NHL", country: "North America", homeTeam: "Toronto Maple Leafs", awayTeam: "Edmonton Oilers", homeScore: 2, awayScore: 2, status: "LIVE", minute: 41, kickoffAt: new Date(now - 2460000).toISOString(), provider: "ESPN NHL" },
    { id: "adg_cr_01", sport: "Cricket", league: "IPL T20", country: "India", homeTeam: "Mumbai Indians", awayTeam: "Chennai Super Kings", homeScore: 164, awayScore: 148, status: "LIVE", minute: 17, kickoffAt: new Date(now - 5400000).toISOString(), provider: "AdSGamOn Cricket" },
  ];

  return baseFixtures.map((f, idx) => ({
    ...f,
    isSuspended: false,
    isBoosted: idx === 0,
    events: f.status === "LIVE" ? [{ minute: Math.max(12, f.minute - 9), type: "GOAL", text: `${f.homeTeam} key breakthrough` }] : [],
    markets: buildProMarketsForMatch({
      matchId: f.id,
      sport: f.sport,
      homeTeam: f.homeTeam,
      awayTeam: f.awayTeam,
      homeScore: f.homeScore,
      awayScore: f.awayScore,
      status: f.status,
      seedStr: f.id,
      isBoosted: idx === 0,
    }),
  }));
}

async function fetchEspnMultiSportEvents() {
  const endpoints = [
    { sport: "Football", url: "https://site.api.espn.com/apis/site/v2/sports/soccer/all/scoreboard" },
    { sport: "Basketball", url: "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard" },
    { sport: "Ice Hockey", url: "https://site.api.espn.com/apis/site/v2/sports/hockey/nhl/scoreboard" },
  ];

  const results = await Promise.allSettled(
    endpoints.map(async (ep) => {
      const r = await fetch(ep.url, { signal: AbortSignal.timeout(2600) });
      if (!r.ok) return [];
      const json = await r.json();
      const events = Array.isArray(json.events) ? json.events.slice(0, 12) : [];
      const leagueLabel = json.leagues?.[0]?.shortName || json.leagues?.[0]?.name || ep.sport;

      return events.map((ev) => {
        const comp = ev.competitions?.[0] || {};
        const competitors = comp.competitors || [];
        const homeObj = competitors.find((c) => c.homeAway === "home") || competitors[0] || {};
        const awayObj = competitors.find((c) => c.homeAway === "away") || competitors[1] || {};
        const stState = ev.status?.type?.state || "pre";
        const status = stState === "in" ? "LIVE" : stState === "post" ? "FINISHED" : "UPCOMING";
        const clockStr = String(ev.status?.displayClock || "0").replace(/[^\d]/g, "");
        const minute = Number(clockStr) || (status === "LIVE" ? 45 : 0);
        const homeTeam = homeObj.team?.shortDisplayName || homeObj.team?.displayName || "Home";
        const awayTeam = awayObj.team?.shortDisplayName || awayObj.team?.displayName || "Away";
        const homeScore = Number(homeObj.score || 0);
        const awayScore = Number(awayObj.score || 0);
        const matchId = `espn_${ep.sport.toLowerCase().replace(/\s+/g, "")}_${ev.id}`;

        return {
          id: matchId,
          sport: ep.sport,
          league: ev.season?.slug ? `${leagueLabel}` : leagueLabel,
          country: "Live Feed",
          homeTeam,
          awayTeam,
          homeScore,
          awayScore,
          status,
          minute,
          kickoffAt: ev.date || new Date().toISOString(),
          isSuspended: false,
          isBoosted: false,
          provider: "ESPN Live API",
          events: status === "LIVE" ? [{ minute: Math.max(1, minute - 4), type: "INFO", text: `${ev.status?.type?.shortDetail || "Live Play"}` }] : [],
          markets: buildProMarketsForMatch({
            matchId,
            sport: ep.sport,
            homeTeam,
            awayTeam,
            homeScore,
            awayScore,
            status,
            seedStr: `${matchId}:${homeTeam}:${awayTeam}`,
            isBoosted: false,
          }),
        };
      });
    })
  );

  return results
    .filter((r) => r.status === "fulfilled")
    .flatMap((r) => r.value);
}

async function fetchExternalOddsApiOverlay(matches) {
  const oddsApiKey = adsgamonStore.gatewayConfig.ODDS_API_KEY;
  if (!oddsApiKey || oddsApiKey.startsWith("YOUR_")) return { synced: false, source: "Simulation Engine" };

  try {
    const r = await fetch(
      `https://api.the-odds-api.com/v4/sports/upcoming/odds/?regions=eu&markets=h2h,totals&apiKey=${encodeURIComponent(oddsApiKey)}`,
      { signal: AbortSignal.timeout(3000) }
    );
    if (!r.ok) return { synced: false, source: "OddsAPI Fallback" };
    const data = await r.json();
    if (!Array.isArray(data)) return { synced: false, source: "OddsAPI Fallback" };

    // Overlay matching team names with real bookmaker odds adjusted by Admin overround margin
    const marginFactor = 1 + adsgamonStore.riskConfig.overroundPercent / 100;
    for (const item of data.slice(0, 20)) {
      const bm = item.bookmakers?.[0];
      const h2h = bm?.markets?.find((m) => m.key === "h2h");
      if (!h2h?.outcomes) continue;
      const target = matches.find(
        (m) =>
          m.homeTeam.toLowerCase().includes(String(item.home_team || "").toLowerCase().slice(0, 5)) ||
          String(item.home_team || "").toLowerCase().includes(m.homeTeam.toLowerCase().slice(0, 5))
      );
      if (target) {
        const m1x2 = target.markets.find((mk) => mk.marketKey === "1X2");
        if (m1x2) {
          m1x2.selections = m1x2.selections.map((sel) => {
            const matched = h2h.outcomes.find((o) =>
              sel.key === "X"
                ? o.name === "Draw"
                : sel.key === "1"
                  ? o.name === item.home_team
                  : o.name === item.away_team
            );
            if (!matched) return sel;
            const tuned = Number(Math.max(1.04, matched.price / marginFactor).toFixed(2));
            return { ...sel, odds: tuned };
          });
          target.provider = "ESPN + TheOddsAPI";
        }
      }
    }
    return { synced: true, source: "The Odds API v4" };
  } catch {
    return { synced: false, source: "OddsAPI Fallback" };
  }
}

export async function syncSportsbookMatches(force = false) {
  const now = Date.now();
  if (!force && adsgamonStore.matches.length > 0 && now - lastSyncTimestamp < ODDS_CACHE_TTL_MS) {
    return { matches: adsgamonStore.matches, cached: true };
  }

  const prevStateById = new Map(adsgamonStore.matches.map((m) => [m.id, m]));
  const fallbackCatalog = getFallbackSportsbookCatalog();

  let espnEvents = [];
  try {
    espnEvents = await fetchEspnMultiSportEvents();
  } catch {
    espnEvents = [];
  }

  // Merge live ESPN fixtures + curated multi-sport & eFootball/TableTennis/Cricket slate
  const merged = [...fallbackCatalog];
  for (const ev of espnEvents) {
    if (!merged.some((m) => m.homeTeam === ev.homeTeam && m.awayTeam === ev.awayTeam)) {
      merged.push(ev);
    }
  }

  // Preserve Admin overrides (suspended/boosted) and calculate odds movement trends
  for (const m of merged) {
    const prev = prevStateById.get(m.id);
    if (prev) {
      m.isSuspended = prev.isSuspended;
      m.isBoosted = prev.isBoosted;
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

  await fetchExternalOddsApiOverlay(merged);

  // Sort LIVE first
  merged.sort((a, b) => {
    const rank = { LIVE: 0, UPCOMING: 1, FINISHED: 2 };
    return (rank[a.status] ?? 2) - (rank[b.status] ?? 2);
  });

  // Detect transitions (kick-off, match ended, score changes) for live notifications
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
          title: `GOAL! ${m.homeTeam} ${m.homeScore} - ${m.awayScore} ${m.awayTeam}`,
          message: `${m.league} · ${m.minute}' Live Score Update`,
          matchId: m.id,
          severity: "success",
        });
      }
    }
  }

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
  return { matches: merged, cached: false };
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
    const m1x2 = match.markets.find((mk) => mk.marketKey === "1X2");
    if (m1x2 && Math.random() < 0.45) {
      const idx = Math.floor(Math.random() * m1x2.selections.length);
      const sel = m1x2.selections[idx];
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
