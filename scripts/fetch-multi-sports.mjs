import { fetchEspnGames } from "./fetch-espn-scoreboard.mjs";

function isConfiguredKey(val) {
  return typeof val === "string" && val.trim().length > 8 && !val.trim().startsWith("your_");
}

function normTeam(name) {
  return String(name || "")
    .toLowerCase()
    .replace(/\b(fc|cf|sc|ac|as|afc|fk|sk|cd|ud|rcd|club|united|city)\b/g, "")
    .replace(/[^a-z0-9]/g, "")
    .trim();
}

function matchSignature(home, away) {
  return `${normTeam(home)}_vs_${normTeam(away)}`;
}

// 1. API-Football (v3.football.api-sports.io)
async function fetchApiFootball() {
  const key = process.env.API_FOOTBALL_KEY;
  if (!isConfiguredKey(key)) return [];
  try {
    const res = await fetch("https://v3.football.api-sports.io/fixtures?live=all", {
      headers: { "x-apisports-key": key.trim() },
    });
    if (!res.ok) return [];
    const json = await res.json();
    const list = Array.isArray(json?.response) ? json.response : [];
    return list.map((item) => ({
      eventId: `apifb-${item.fixture?.id}`,
      priority: 2,
      league: item.league?.name || "API-Football Live",
      sport: "soccer",
      date: item.fixture?.date || new Date().toISOString(),
      status: item.fixture?.status?.elapsed ? `${item.fixture.status.elapsed}'` : item.fixture?.status?.short || "LIVE",
      state: ["1H", "HT", "2H", "ET", "P", "LIVE"].includes(item.fixture?.status?.short) ? "in" : "pre",
      homeTeam: item.teams?.home?.name || "Home",
      awayTeam: item.teams?.away?.name || "Away",
      homeLogo: item.teams?.home?.logo || "",
      awayLogo: item.teams?.away?.logo || "",
      homeScore: String(item.goals?.home ?? 0),
      awayScore: String(item.goals?.away ?? 0),
      watchUrl: "",
      provider: "API-Football",
    }));
  } catch (err) {
    console.error("[API-Football]", err.message);
    return [];
  }
}

// 2. Sportmonks Football API v3
async function fetchSportmonks() {
  const token = process.env.SPORTMONKS_API_TOKEN;
  if (!isConfiguredKey(token)) return [];
  try {
    const res = await fetch(
      `https://api.sportmonks.com/v3/football/livescores/inplay?api_token=${encodeURIComponent(token.trim())}&include=participants;scores;league`
    );
    if (!res.ok) return [];
    const json = await res.json();
    const list = Array.isArray(json?.data) ? json.data : [];
    return list.map((fx) => {
      const parts = Array.isArray(fx.participants) ? fx.participants : [];
      const home = parts.find((p) => p.meta?.location === "home") || parts[0] || {};
      const away = parts.find((p) => p.meta?.location === "away") || parts[1] || {};
      const scores = Array.isArray(fx.scores) ? fx.scores : [];
      const curHome = scores.find((s) => s.description === "CURRENT" && s.score?.participant === "home")?.score?.goals ?? 0;
      const curAway = scores.find((s) => s.description === "CURRENT" && s.score?.participant === "away")?.score?.goals ?? 0;
      return {
        eventId: `sm-${fx.id}`,
        priority: 2,
        league: fx.league?.name || "Sportmonks Live",
        sport: "soccer",
        date: fx.starting_at || new Date().toISOString(),
        status: fx.minute ? `${fx.minute}'` : "LIVE",
        state: "in",
        homeTeam: home.name || "Home",
        awayTeam: away.name || "Away",
        homeLogo: home.image_path || "",
        awayLogo: away.image_path || "",
        homeScore: String(curHome),
        awayScore: String(curAway),
        watchUrl: "",
        provider: "Sportmonks",
      };
    });
  } catch (err) {
    console.error("[Sportmonks]", err.message);
    return [];
  }
}

// 3. Football-Data.org v4
async function fetchFootballData() {
  const token = process.env.FOOTBALL_DATA_TOKEN;
  if (!isConfiguredKey(token)) return [];
  try {
    const res = await fetch("https://api.football-data.org/v4/matches", {
      headers: { "X-Auth-Token": token.trim() },
    });
    if (!res.ok) return [];
    const json = await res.json();
    const list = Array.isArray(json?.matches) ? json.matches : [];
    return list.map((m) => {
      const st = m.status || "TIMED";
      const state = ["IN_PLAY", "PAUSED", "LIVE"].includes(st) ? "in" : st === "FINISHED" ? "post" : "pre";
      return {
        eventId: `fd-${m.id}`,
        priority: 3,
        league: m.competition?.name || "Football-Data",
        sport: "soccer",
        date: m.utcDate || new Date().toISOString(),
        status: m.minute ? `${m.minute}'` : state === "in" ? "LIVE" : state === "post" ? "FT" : "UPCOMING",
        state,
        homeTeam: m.homeTeam?.shortName || m.homeTeam?.name || "Home",
        awayTeam: m.awayTeam?.shortName || m.awayTeam?.name || "Away",
        homeLogo: m.homeTeam?.crest || "",
        awayLogo: m.awayTeam?.crest || "",
        homeScore: String(m.score?.fullTime?.home ?? 0),
        awayScore: String(m.score?.fullTime?.away ?? 0),
        watchUrl: "",
        provider: "Football-Data.org",
      };
    });
  } catch (err) {
    console.error("[Football-Data]", err.message);
    return [];
  }
}

// 4. TheSportsDB v1/v2
async function fetchTheSportsDb() {
  const key = process.env.THESPORTSDB_API_KEY;
  if (!isConfiguredKey(key)) return [];
  try {
    const today = new Date().toISOString().slice(0, 10);
    const res = await fetch(
      `https://www.thesportsdb.com/api/v1/json/${encodeURIComponent(key.trim())}/eventsday.php?d=${today}&s=Soccer`
    );
    if (!res.ok) return [];
    const json = await res.json();
    const list = Array.isArray(json?.events) ? json.events : [];
    return list.map((ev) => ({
      eventId: `tsdb-${ev.idEvent}`,
      priority: 4,
      league: ev.strLeague || "TheSportsDB",
      sport: "soccer",
      date: ev.strTimestamp || `${ev.dateEvent}T${ev.strTime || "00:00:00"}Z`,
      status: ev.strStatus || "Scheduled",
      state: /live|1h|2h|ht/i.test(ev.strStatus || "") ? "in" : /ft|finished/i.test(ev.strStatus || "") ? "post" : "pre",
      homeTeam: ev.strHomeTeam || "Home",
      awayTeam: ev.strAwayTeam || "Away",
      homeLogo: ev.strHomeTeamBadge || "",
      awayLogo: ev.strAwayTeamBadge || "",
      homeScore: String(ev.intHomeScore ?? 0),
      awayScore: String(ev.intAwayScore ?? 0),
      watchUrl: ev.strVideo || "",
      provider: "TheSportsDB",
    }));
  } catch (err) {
    console.error("[TheSportsDB]", err.message);
    return [];
  }
}

export async function fetchAllProviderGames() {
  const [espn, apiFb, sportmonks, fd, tsdb] = await Promise.all([
    fetchEspnGames().catch(() => []),
    fetchApiFootball(),
    fetchSportmonks(),
    fetchFootballData(),
    fetchTheSportsDb(),
  ]);

  const merged = [];
  const seenSignatures = new Set();

  // ESPN leads with watchUrl + playbackId, followed by API-Football, Sportmonks, Football-Data, TheSportsDB
  for (const g of [...espn, ...apiFb, ...sportmonks, ...fd, ...tsdb]) {
    const sig = matchSignature(g.homeTeam, g.awayTeam);
    if (seenSignatures.has(sig)) continue;
    seenSignatures.add(sig);
    merged.push({ ...g, provider: g.provider || "ESPN" });
  }

  const stateRank = { in: 0, pre: 1, post: 2 };
  merged.sort((a, b) => {
    const sDiff = (stateRank[a.state] ?? 1) - (stateRank[b.state] ?? 1);
    if (sDiff !== 0) return sDiff;
    return (a.priority ?? 5) - (b.priority ?? 5);
  });

  return {
    games: merged,
    providersActive: {
      espn: true,
      apiFootball: isConfiguredKey(process.env.API_FOOTBALL_KEY),
      sportmonks: isConfiguredKey(process.env.SPORTMONKS_API_TOKEN),
      footballData: isConfiguredKey(process.env.FOOTBALL_DATA_TOKEN),
      theSportsDb: isConfiguredKey(process.env.THESPORTSDB_API_KEY),
    },
  };
}
