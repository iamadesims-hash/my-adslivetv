const LEAGUES = [
  { sport: "soccer", league: "eng.1", label: "Premier League", priority: 1 },
  { sport: "soccer", league: "uefa.champions", label: "Champions League", priority: 2 },
  { sport: "soccer", league: "esp.1", label: "La Liga", priority: 3 },
  { sport: "soccer", league: "ita.1", label: "Serie A", priority: 4 },
  { sport: "soccer", league: "ger.1", label: "Bundesliga", priority: 5 },
  { sport: "basketball", league: "nba", label: "NBA", priority: 6 },
];

function getTodayYYYYMMDD() {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  const d = String(now.getUTCDate()).padStart(2, "0");
  return `${y}${m}${d}`;
}

function extractPlaybackIdFromUrl(urlStr) {
  if (!urlStr || typeof urlStr !== "string") return null;
  try {
    const u = new URL(urlStr);
    return (
      u.searchParams.get("id") ||
      u.searchParams.get("airingId") ||
      u.searchParams.get("playbackId") ||
      u.searchParams.get("gameId") ||
      (u.pathname.match(/\/id\/([a-zA-Z0-9_-]+)/)?.[1] ?? null)
    );
  } catch {
    return null;
  }
}

export async function fetchEspnGames(dateStr = getTodayYYYYMMDD()) {
  const seenEventIds = new Set();
  const results = [];

  await Promise.all(
    LEAGUES.map(async ({ sport, league, label, priority }) => {
      const endpoint = `https://site.api.espn.com/apis/site/v2/sports/${sport}/${league}/scoreboard?dates=${dateStr}`;
      try {
        const res = await fetch(endpoint, {
          headers: { "User-Agent": "AdSLiveTv-ScheduleSync/1.0" },
        });
        if (!res.ok) return;
        const json = await res.json();
        const events = Array.isArray(json?.events) ? json.events : [];

        for (const ev of events) {
          const eventId = String(ev.id);
          if (seenEventIds.has(eventId)) continue;
          seenEventIds.add(eventId);

          const comp = ev.competitions?.[0] || {};
          const competitors = Array.isArray(comp.competitors) ? comp.competitors : [];
          const home = competitors.find((c) => c.homeAway === "home") || competitors[0] || {};
          const away = competitors.find((c) => c.homeAway === "away") || competitors[1] || {};

          const links = Array.isArray(ev.links) ? ev.links : [];
          const watchLinks = links
            .filter(
              (l) =>
                (Array.isArray(l.rel) && l.rel.some((r) => ["watch", "live", "stream", "gamecast"].includes(r))) ||
                (l.href && l.href.includes("espn.com/watch"))
            )
            .map((l) => ({
              text: l.text || l.shortText || "Watch",
              rel: l.rel || [],
              url: l.href,
              extractedId: extractPlaybackIdFromUrl(l.href),
            }));

          const broadcasts = [];
          for (const b of comp.broadcasts || []) {
            broadcasts.push({
              market: b.market || "national",
              names: b.names || [],
            });
          }
          for (const gb of comp.geoBroadcasts || []) {
            broadcasts.push({
              type: gb.type?.shortName || "TV/Stream",
              market: gb.market?.type || "National",
              network: gb.media?.shortName || "ESPN",
              airingId: gb.media?.id || null,
            });
          }

          const primaryWatch =
            watchLinks.find((w) => w.url?.includes("watch")) ||
            watchLinks[0] ||
            null;

          results.push({
            eventId,
            priority,
            leagueSlug: league,
            league: label,
            sport,
            name: ev.name || `${away.team?.displayName || "Away"} vs ${home.team?.displayName || "Home"}`,
            date: ev.date,
            status: ev.status?.type?.shortDetail || ev.status?.type?.description || "Scheduled",
            state: ev.status?.type?.state || "pre",
            homeTeam: home.team?.displayName || "Home",
            awayTeam: away.team?.displayName || "Away",
            homeScore: home.score ?? "0",
            awayScore: away.score ?? "0",
            watchUrl: primaryWatch?.url || `https://www.espn.com/${sport}/game/_/gameId/${eventId}`,
            espnPlaybackId:
              primaryWatch?.extractedId ||
              broadcasts.find((b) => b.airingId)?.airingId ||
              eventId,
            watchLinks,
            broadcasts,
          });
        }
      } catch (err) {
        console.error(`[ESPN Sync] Failed for ${sport}/${league}:`, err.message);
      }
    })
  );

  // Sort by: 1) Live games ("in") first, 2) League priority (EPL -> UCL -> La Liga -> Serie A -> Bundesliga -> NBA), 3) Kickoff time
  const stateRank = { in: 0, pre: 1, post: 2 };
  results.sort((a, b) => {
    const sDiff = (stateRank[a.state] ?? 1) - (stateRank[b.state] ?? 1);
    if (sDiff !== 0) return sDiff;
    if (a.priority !== b.priority) return a.priority - b.priority;
    return new Date(a.date).getTime() - new Date(b.date).getTime();
  });

  return results;
}

// Run directly via CLI: `node scripts/fetch-espn-scoreboard.mjs [YYYYMMDD]`
if (import.meta.url === `file://${process.argv[1]}`) {
  const targetDate = process.argv[2] || getTodayYYYYMMDD();
  const games = await fetchEspnGames(targetDate);
  console.log(JSON.stringify({ ok: true, date: targetDate, count: games.length, games }, null, 2));
}
