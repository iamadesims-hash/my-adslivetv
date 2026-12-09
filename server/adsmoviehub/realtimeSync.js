import { movieHubStore, persistMovieHubNow, sanitizeSafeUrl } from "./store.js";
import { pushNotification } from "../adsgamon/store.js";

const ALLOWED_SYNC_HOSTS = new Set([
  "api.themoviedb.org",
  "www.omdbapi.com",
  "api.tvmaze.com",
  "itunes.apple.com",
]);

const DEFAULT_ADAPTIVE_STREAMS = [
  {
    hls: "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
    mp4: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4",
  },
  {
    hls: "https://test-streams.mux.dev/pts_700k/playlist.m3u8",
    mp4: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4",
  },
  {
    hls: "https://stream.mux.com/v69RSHhFelSm4701snP22dYz2jICy4E4FUyk02rW4gxRM.m3u8",
    mp4: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4",
  },
];

async function safeFetchJson(url, timeoutMs = 4500) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("Invalid external API URL");
  }
  if (parsed.protocol !== "https:" || !ALLOWED_SYNC_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new Error("Blocked external host by SSRF policy");
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(parsed.toString(), {
      signal: controller.signal,
      headers: { Accept: "application/json", "User-Agent": "AdSMovieHub/1.0" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function normalizeTitleKey(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function upsertImportedTitle(item) {
  const norm = normalizeTitleKey(item.title);
  const existing = movieHubStore.catalog.find(
    (c) => (item.externalId && c.externalId === item.externalId) || normalizeTitleKey(c.title) === norm
  );
  if (existing) {
    if (item.posterUrl && !existing.posterUrl) existing.posterUrl = item.posterUrl;
    if (item.imdbScore) existing.imdbScore = item.imdbScore;
    existing.updatedAt = new Date().toISOString();
    return false;
  }
  movieHubStore.catalog.unshift(item);
  return true;
}

const TMDB_GENRE_MAP = {
  28: "Action",
  12: "Adventure",
  16: "Animation",
  35: "Comedy",
  80: "Crime",
  99: "Documentary",
  18: "Drama",
  14: "Fantasy",
  27: "Horror",
  9648: "Mystery",
  878: "Sci-Fi",
  53: "Thriller",
};

export async function syncRealtimeMoviesAndSeries({ force = false } = {}) {
  const now = Date.now();
  const lastMs = movieHubStore.syncStatus.lastSyncAt ? Date.parse(movieHubStore.syncStatus.lastSyncAt) : 0;
  if (!force && lastMs && now - lastMs < 180000) {
    return {
      skipped: true,
      importedCount: 0,
      provider: movieHubStore.syncStatus.lastProvider,
      lastSyncAt: movieHubStore.syncStatus.lastSyncAt,
      totalCatalog: movieHubStore.catalog.length,
    };
  }

  let importedCount = 0;
  const providersUsed = [];
  const tmdbKey = String(movieHubStore.apiCredentials.TMDB_API_KEY || "").trim();

  // 1. Primary TMDB live API (if admin/env key provided)
  if (tmdbKey && !tmdbKey.startsWith("YOUR_")) {
    try {
      const [moviesJson, tvJson] = await Promise.all([
        safeFetchJson(`https://api.themoviedb.org/3/movie/now_playing?api_key=${encodeURIComponent(tmdbKey)}&language=en-US&page=1`),
        safeFetchJson(`https://api.themoviedb.org/3/tv/on_the_air?api_key=${encodeURIComponent(tmdbKey)}&language=en-US&page=1`),
      ]);
      providersUsed.push("TMDB");

      (moviesJson.results || []).slice(0, 6).forEach((m, idx) => {
        const streamPair = DEFAULT_ADAPTIVE_STREAMS[idx % DEFAULT_ADAPTIVE_STREAMS.length];
        const year = Number(String(m.release_date || "2026").slice(0, 4)) || 2026;
        const genres = Array.isArray(m.genre_ids)
          ? m.genre_ids.map((g) => TMDB_GENRE_MAP[g]).filter(Boolean).slice(0, 3)
          : ["Drama"];
        const added = upsertImportedTitle({
          id: `mov_tmdb_${m.id}`,
          title: String(m.title || "Untitled Premiere"),
          tagline: "Newly released theatrical stream synced live via TMDB.",
          synopsis: String(m.overview || "Newly released feature film now available on AdSMovieHub."),
          type: "MOVIE",
          genre: genres.length ? genres : ["Drama"],
          releaseYear: year,
          runtimeMinutes: 115 + (idx % 3) * 11,
          ageRating: m.adult ? "18+" : "13+",
          imdbScore: Number(Number(m.vote_average || 7.6).toFixed(1)),
          qualityBadge: "4K UHD",
          posterAsset: idx % 2 === 0 ? "lagos" : "vault",
          posterUrl: m.poster_path ? sanitizeSafeUrl(`https://image.tmdb.org/t/p/w500${m.poster_path}`) : "",
          backdropAsset: "orbital",
          backdropUrl: m.backdrop_path ? sanitizeSafeUrl(`https://image.tmdb.org/t/p/w1280${m.backdrop_path}`) : "",
          cardAccent: "#FACC15",
          isFeaturedHero: false,
          trendingRank: 10 + idx,
          priceTier: idx % 3 === 0 ? "VIP_ONLY" : "RENT_BUY",
          rentPriceNgn: 1400,
          buyPriceNgn: 3900,
          rentHours: 48,
          creatorId: "usr_creator_02",
          creatorName: "TMDB Premieres Partner",
          creatorSharePct: 70,
          viewsCount: Math.round((m.popularity || 80) * 120),
          likesCount: Math.round((m.vote_count || 120) * 2),
          dislikesCount: 12,
          trailerUrl: streamPair.mp4,
          streamUrl: streamPair.hls,
          fallbackMp4: streamPair.mp4,
          qualityStreams: {
            "4K UHD": streamPair.hls,
            "1080p HD": streamPair.hls,
            "480p Saver": streamPair.mp4,
          },
          subtitles: [{ lang: "EN", label: "English (CC)", cues: ["[00:00] Synced live via AdSMovieHub Cloud."] }],
          introStartSec: 8,
          introEndSec: 25,
          chapters: [{ title: "Opening Scene", startSec: 0 }],
          xrayCast: [],
          episodes: [],
          sourceProvider: "TMDB",
          externalId: `tmdb_m_${m.id}`,
          status: "PUBLISHED",
          downloadable: true,
          fileSizeMb: 1250,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
        if (added) importedCount += 1;
      });

      (tvJson.results || []).slice(0, 4).forEach((s, idx) => {
        const streamPair = DEFAULT_ADAPTIVE_STREAMS[(idx + 1) % DEFAULT_ADAPTIVE_STREAMS.length];
        const added = upsertImportedTitle({
          id: `ser_tmdb_${s.id}`,
          title: String(s.name || "Untitled Series"),
          tagline: "Live on-the-air series synced automatically via TMDB.",
          synopsis: String(s.overview || "Trending television series streaming weekly episodes on AdSMovieHub."),
          type: "SERIES",
          genre: ["Drama", "Mystery"],
          releaseYear: Number(String(s.first_air_date || "2026").slice(0, 4)) || 2026,
          runtimeMinutes: 48,
          ageRating: "16+",
          imdbScore: Number(Number(s.vote_average || 8.0).toFixed(1)),
          qualityBadge: "1080p HD",
          posterAsset: "meridian",
          posterUrl: s.poster_path ? sanitizeSafeUrl(`https://image.tmdb.org/t/p/w500${s.poster_path}`) : "",
          backdropAsset: "orbital",
          backdropUrl: s.backdrop_path ? sanitizeSafeUrl(`https://image.tmdb.org/t/p/w1280${s.backdrop_path}`) : "",
          cardAccent: "#38BDF8",
          isFeaturedHero: false,
          trendingRank: 16 + idx,
          priceTier: idx === 0 ? "VIP_ONLY" : "RENT_BUY",
          rentPriceNgn: 1800,
          buyPriceNgn: 5200,
          rentHours: 48,
          creatorId: "usr_creator_03",
          creatorName: "Global Series Network",
          creatorSharePct: 70,
          viewsCount: Math.round((s.popularity || 65) * 140),
          likesCount: Math.round((s.vote_count || 80) * 2),
          dislikesCount: 9,
          trailerUrl: streamPair.mp4,
          streamUrl: streamPair.hls,
          fallbackMp4: streamPair.mp4,
          qualityStreams: { "1080p HD": streamPair.hls, "480p Saver": streamPair.mp4 },
          subtitles: [{ lang: "EN", label: "English (CC)", cues: ["[00:00] Live series premiere."] }],
          introStartSec: 10,
          introEndSec: 30,
          chapters: [{ title: "Episode 1 Opening", startSec: 0 }],
          xrayCast: [],
          episodes: [
            {
              id: `ep_tmdb_${s.id}_1`,
              seasonNumber: 1,
              episodeNumber: 1,
              title: "Season Premiere",
              synopsis: s.overview || "Opening chapter of the season.",
              runtimeMinutes: 48,
              streamUrl: streamPair.hls,
              fallbackMp4: streamPair.mp4,
              fileSizeMb: 640,
            },
          ],
          sourceProvider: "TMDB",
          externalId: `tmdb_tv_${s.id}`,
          status: "PUBLISHED",
          downloadable: true,
          fileSizeMb: 640,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
        if (added) importedCount += 1;
      });
    } catch (err) {
      console.warn("TMDB sync warning:", err?.message || err);
    }
  }

  // 2. Live keyless Apple iTunes Movie Feed + TVMaze Web Schedule (works cleanly out of the box)
  try {
    const itunesJson = await safeFetchJson(
      "https://itunes.apple.com/search?media=movie&entity=movie&term=thriller&limit=6"
    );
    if (Array.isArray(itunesJson.results) && itunesJson.results.length > 0) {
      providersUsed.push("ITUNES_LIVE");
      itunesJson.results.slice(0, 5).forEach((item, idx) => {
        if (!item.trackName) return;
        const streamPair = DEFAULT_ADAPTIVE_STREAMS[idx % DEFAULT_ADAPTIVE_STREAMS.length];
        const previewMp4 = sanitizeSafeUrl(item.previewUrl, streamPair.mp4);
        const hiResArt = item.artworkUrl100
          ? sanitizeSafeUrl(String(item.artworkUrl100).replace("100x100bb", "600x600bb"))
          : "";
        const added = upsertImportedTitle({
          id: `mov_itn_${item.trackId}`,
          title: String(item.trackName),
          tagline: `${item.primaryGenreName || "Cinema"} Premiere · Direct Digital Release`,
          synopsis: String(item.longDescription || item.shortDescription || "Digital cinema release synced live to AdSMovieHub."),
          type: "MOVIE",
          genre: [item.primaryGenreName || "Thriller", "Cinema"],
          releaseYear: Number(String(item.releaseDate || "2025").slice(0, 4)) || 2025,
          runtimeMinutes: item.trackTimeMillis ? Math.max(85, Math.round(item.trackTimeMillis / 60000)) : 114,
          ageRating: item.contentAdvisoryRating || "16+",
          imdbScore: Number((7.4 + (idx % 4) * 0.3).toFixed(1)),
          qualityBadge: "1080p HD",
          posterAsset: idx % 2 === 0 ? "vault" : "lagos",
          posterUrl: hiResArt,
          backdropAsset: "orbital",
          backdropUrl: "",
          cardAccent: "#FACC15",
          isFeaturedHero: false,
          trendingRank: 20 + idx,
          priceTier: idx % 2 === 0 ? "FREE" : "RENT_BUY",
          rentPriceNgn: idx % 2 === 0 ? 0 : 1200,
          buyPriceNgn: idx % 2 === 0 ? 0 : 3400,
          rentHours: 48,
          creatorId: "usr_creator_03",
          creatorName: String(item.artistName || "Studio Distribution"),
          creatorSharePct: 70,
          viewsCount: 24500 + idx * 4100,
          likesCount: 2410 + idx * 320,
          dislikesCount: 28,
          trailerUrl: previewMp4,
          streamUrl: streamPair.hls,
          fallbackMp4: previewMp4,
          qualityStreams: {
            "1080p HD": streamPair.hls,
            "720p": streamPair.hls,
            "480p Saver": previewMp4,
          },
          subtitles: [{ lang: "EN", label: "English (CC)", cues: ["[00:00] Digital release stream active."] }],
          introStartSec: 5,
          introEndSec: 18,
          chapters: [{ title: "Feature Presentation", startSec: 0 }],
          xrayCast: item.artistName ? [{ name: item.artistName, role: "Director", trivia: "Licensed digital theater release." }] : [],
          episodes: [],
          sourceProvider: "ITUNES",
          externalId: `itunes_${item.trackId}`,
          status: "PUBLISHED",
          downloadable: true,
          fileSizeMb: 1180,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
        if (added) importedCount += 1;
      });
    }
  } catch (err) {
    console.warn("iTunes feed sync warning:", err?.message || err);
  }

  try {
    const tvMaze = await safeFetchJson("https://api.tvmaze.com/schedule/web");
    if (Array.isArray(tvMaze) && tvMaze.length > 0) {
      providersUsed.push("TVMAZE_LIVE");
      const seenShowIds = new Set();
      let addedTv = 0;
      for (const entry of tvMaze) {
        if (addedTv >= 4) break;
        const show = entry?._embedded?.show || entry?.show;
        if (!show || !show.name || seenShowIds.has(show.id)) continue;
        seenShowIds.add(show.id);
        const streamPair = DEFAULT_ADAPTIVE_STREAMS[addedTv % DEFAULT_ADAPTIVE_STREAMS.length];
        const summaryClean = String(show.summary || "Live newly aired streaming series episode.")
          .replace(/<[^>]+>/g, "")
          .trim();
        const imgUrl = sanitizeSafeUrl(show.image?.original || show.image?.medium || "");
        const added = upsertImportedTitle({
          id: `ser_tvm_${show.id}`,
          title: String(show.name),
          tagline: `${show.webChannel?.name || show.network?.name || "Web Premiere"} · New Episode Live`,
          synopsis: summaryClean || "Newly aired streaming series synced in real time.",
          type: "SERIES",
          genre: Array.isArray(show.genres) && show.genres.length > 0 ? show.genres.slice(0, 3) : ["Drama"],
          releaseYear: Number(String(show.premiered || "2026").slice(0, 4)) || 2026,
          runtimeMinutes: Number(show.runtime || show.averageRuntime || 45),
          ageRating: "13+",
          imdbScore: Number(show.rating?.average || 7.9),
          qualityBadge: "1080p HD",
          posterAsset: "crown",
          posterUrl: imgUrl,
          backdropAsset: "stadium",
          backdropUrl: "",
          cardAccent: "#38BDF8",
          isFeaturedHero: false,
          trendingRank: 28 + addedTv,
          priceTier: addedTv % 2 === 0 ? "AVOD" : "VIP_ONLY",
          rentPriceNgn: 1100,
          buyPriceNgn: 3200,
          rentHours: 48,
          creatorId: "usr_creator_02",
          creatorName: show.webChannel?.name || "Global Series Hub",
          creatorSharePct: 70,
          viewsCount: 19400 + addedTv * 3200,
          likesCount: 1850 + addedTv * 240,
          dislikesCount: 14,
          trailerUrl: streamPair.mp4,
          streamUrl: streamPair.hls,
          fallbackMp4: streamPair.mp4,
          qualityStreams: {
            "1080p HD": streamPair.hls,
            "480p Saver": streamPair.mp4,
          },
          subtitles: [{ lang: "EN", label: "English (CC)", cues: ["[00:00] Newly aired episode synced from live schedule."] }],
          introStartSec: 8,
          introEndSec: 25,
          chapters: [{ title: entry.name || "Latest Episode", startSec: 0 }],
          xrayCast: [],
          episodes: [
            {
              id: `ep_tvm_${entry.id || show.id}`,
              seasonNumber: Number(entry.season || 1),
              episodeNumber: Number(entry.number || 1),
              title: String(entry.name || "Latest Release"),
              synopsis: summaryClean.slice(0, 180) || "Latest synced episode.",
              runtimeMinutes: Number(entry.runtime || show.runtime || 45),
              streamUrl: streamPair.hls,
              fallbackMp4: streamPair.mp4,
              fileSizeMb: 580,
            },
          ],
          sourceProvider: "TVMAZE",
          externalId: `tvmaze_${show.id}`,
          status: "PUBLISHED",
          downloadable: true,
          fileSizeMb: 580,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
        if (added) importedCount += 1;
        addedTv += 1;
      }
    }
  } catch (err) {
    console.warn("TVMaze sync warning:", err?.message || err);
  }

  const providerLabel = providersUsed.length > 0 ? providersUsed.join(" + ") : "STUDIO_CACHE";
  movieHubStore.syncStatus.lastSyncAt = new Date().toISOString();
  movieHubStore.syncStatus.lastProvider = providerLabel;
  movieHubStore.syncStatus.importedCount = importedCount;
  movieHubStore.syncStatus.history.unshift({
    at: movieHubStore.syncStatus.lastSyncAt,
    provider: providerLabel,
    importedCount,
    totalCatalog: movieHubStore.catalog.length,
  });
  movieHubStore.syncStatus.history = movieHubStore.syncStatus.history.slice(0, 12);

  if (importedCount > 0) {
    pushNotification({
      category: "NEWS",
      title: `AdSMovieHub Live Sync: ${importedCount} New Releases`,
      message: `Fresh movies & series imported via ${providerLabel}.`,
      severity: "success",
    });
  }

  persistMovieHubNow();
  return {
    skipped: false,
    importedCount,
    provider: providerLabel,
    lastSyncAt: movieHubStore.syncStatus.lastSyncAt,
    totalCatalog: movieHubStore.catalog.length,
  };
}
