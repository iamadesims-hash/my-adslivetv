import { movieHubStore, persistMovieHubNow, sanitizeSafeUrl, sortCatalogOriginalsFirst } from "./store.js";
import { pushNotification } from "../adsgamon/store.js";

const ALLOWED_SYNC_HOSTS = new Set([
  "api.themoviedb.org",
  "www.omdbapi.com",
  "api.tvmaze.com",
  "itunes.apple.com",
  "www.googleapis.com",
  "archive.org",
]);

const DEFAULT_ADAPTIVE_STREAMS = [
  {
    hls: "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
    mp4: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
  },
  {
    hls: "https://stream.mux.com/VZtzUzGRv02OhRnZCxcNg49OilvolTqdnFLEqBsTwaxU.m3u8",
    mp4: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
  },
  {
    hls: "https://stream.mux.com/v69RSHhFelSm4701snP22dYz2jICy4E4FUyk02rW4gxRM.m3u8",
    mp4: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
  },
];

function getTmdbApiKey() {
  const raw = String(movieHubStore.apiCredentials.TMDB_API_KEY || process.env.TMDB_API_KEY || "").trim();
  if (!raw || raw.startsWith("YOUR_")) return "";
  return raw;
}

export function extractOmdbApiKey(rawInput) {
  const raw = String(rawInput || movieHubStore.apiCredentials.OMDB_API_KEY || process.env.OMDB_API_KEY || "").trim();
  if (!raw || raw.startsWith("YOUR_")) return "";
  if (raw.includes("apikey=")) {
    try {
      const parsed = new URL(raw);
      const token = parsed.searchParams.get("apikey");
      if (token && !token.startsWith("YOUR_")) return token.trim();
    } catch {
      const match = raw.match(/apikey=([^&\s]+)/i);
      if (match?.[1]) return match[1].trim();
    }
  }
  return raw;
}

function getYouTubeApiKey() {
  const raw = String(movieHubStore.apiCredentials.YOUTUBE_API_KEY || process.env.YOUTUBE_API_KEY || "").trim();
  if (!raw || raw.startsWith("YOUR_")) return "";
  return raw;
}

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
  if (!norm) return false;
  const existing = movieHubStore.catalog.find(
    (c) => (item.externalId && c.externalId === item.externalId) || normalizeTitleKey(c.title) === norm
  );
  if (existing) {
    if (existing.sourceProvider === "STUDIO_ORIGINAL") return "skipped";
    if (item.posterUrl) existing.posterUrl = item.posterUrl;
    if (item.backdropUrl) existing.backdropUrl = item.backdropUrl;
    if (item.youtubeTrailerUrl) existing.youtubeTrailerUrl = item.youtubeTrailerUrl;
    if (item.trailerUrl) existing.trailerUrl = item.trailerUrl;
    if (
      item.streamUrl &&
      (!existing.streamUrl ||
        existing.streamUrl.includes("pts_700k") ||
        item.streamUrl.includes("itunes.apple.com") ||
        item.streamUrl.includes("archive.org"))
    ) {
      existing.streamUrl = item.streamUrl;
    }
    if (item.fallbackMp4) existing.fallbackMp4 = item.fallbackMp4;
    if (item.qualityStreams) existing.qualityStreams = item.qualityStreams;
    if (typeof item.isFullMovie === "boolean") existing.isFullMovie = item.isFullMovie;
    existing.subtitles = [];
    if (item.imdbScore) existing.imdbScore = item.imdbScore;
    if (item.synopsis && item.synopsis.length > 20) existing.synopsis = item.synopsis;
    if (item.xrayCast?.length) existing.xrayCast = item.xrayCast;
    if (typeof item.isFeaturedHero === "boolean") existing.isFeaturedHero = item.isFeaturedHero;
    if (typeof item.trendingRank === "number") existing.trendingRank = item.trendingRank;
    if (item.eventCategory) existing.eventCategory = item.eventCategory;
    if (item.eventDate) existing.eventDate = item.eventDate;
    if (item.eventTime) existing.eventTime = item.eventTime;
    if (item.eventVenueOrNetwork) existing.eventVenueOrNetwork = item.eventVenueOrNetwork;
    if (item.episodes?.length && (!existing.episodes || existing.episodes.length === 0)) {
      existing.episodes = item.episodes;
    }
    if (item.priceTier) {
      existing.priceTier = item.priceTier;
      existing.rentPriceNgn = item.rentPriceNgn;
      existing.buyPriceNgn = item.buyPriceNgn;
    }
    existing.updatedAt = new Date().toISOString();
    return "refreshed";
  }
  movieHubStore.catalog.push(item);
  return "imported";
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

async function fetchOmdbDetails(title, year) {
  const key = extractOmdbApiKey();
  if (!key || !title) return null;
  try {
    const yParam = year ? `&y=${encodeURIComponent(year)}` : "";
    const json = await safeFetchJson(
      `https://www.omdbapi.com/?t=${encodeURIComponent(title)}${yParam}&plot=short&apikey=${encodeURIComponent(key)}`,
      3500
    );
    if (json?.Response !== "True") return null;
    const score = Number(json.imdbRating);
    const runtimeMatch = String(json.Runtime || "").match(/\d+/);
    return {
      imdbScore: Number.isFinite(score) && score > 0 ? score : null,
      plot: json.Plot && json.Plot !== "N/A" ? json.Plot : "",
      runtimeMinutes: runtimeMatch ? Number(runtimeMatch[0]) : null,
      ageRating: json.Rated && json.Rated !== "N/A" ? json.Rated : "",
      posterUrl: json.Poster && json.Poster !== "N/A" ? sanitizeSafeUrl(json.Poster) : "",
      director: json.Director && json.Director !== "N/A" ? json.Director : "",
      actors: json.Actors && json.Actors !== "N/A" ? String(json.Actors).split(",").map((a) => a.trim()).filter(Boolean) : [],
      genres: json.Genre && json.Genre !== "N/A" ? String(json.Genre).split(",").map((g) => g.trim()).filter(Boolean) : [],
    };
  } catch {
    return null;
  }
}

async function fetchYouTubeTrailer(title, year) {
  const ytKey = getYouTubeApiKey();
  if (!ytKey || !title) return "";
  try {
    const q = `${title} ${year || ""} official trailer`.trim();
    const json = await safeFetchJson(
      `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=1&q=${encodeURIComponent(q)}&key=${encodeURIComponent(ytKey)}`,
      3500
    );
    const videoId = json?.items?.[0]?.id?.videoId;
    return videoId ? `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?autoplay=1&rel=0` : "";
  } catch {
    return "";
  }
}

async function fetchTmdbDetails(mediaType, tmdbId, tmdbKey) {
  try {
    const typePath = mediaType === "tv" ? "tv" : "movie";
    const json = await safeFetchJson(
      `https://api.themoviedb.org/3/${typePath}/${tmdbId}?api_key=${encodeURIComponent(tmdbKey)}&append_to_response=videos,credits`,
      3500
    );
    const videos = Array.isArray(json.videos?.results) ? json.videos.results : [];
    const trailer =
      videos.find((v) => v.site === "YouTube" && v.type === "Trailer" && v.official) ||
      videos.find((v) => v.site === "YouTube" && v.type === "Trailer") ||
      videos.find((v) => v.site === "YouTube");
    const youtubeTrailerUrl = trailer?.key
      ? `https://www.youtube.com/embed/${encodeURIComponent(trailer.key)}?autoplay=1&rel=0`
      : "";
    const cast = Array.isArray(json.credits?.cast)
      ? json.credits.cast.slice(0, 5).map((c) => ({
          name: c.name || "Cast Member",
          role: c.character || "Lead Role",
          trivia: c.known_for_department ? `${c.known_for_department} · Verified TMDB Cast` : "Verified TMDB Cast",
        }))
      : [];
    const runtimeMinutes = Number(json.runtime || json.episode_run_time?.[0] || 0) || null;
    const director = Array.isArray(json.credits?.crew)
      ? json.credits.crew.find((c) => c.job === "Director")?.name || ""
      : "";
    return { youtubeTrailerUrl, cast, runtimeMinutes, director };
  } catch {
    return { youtubeTrailerUrl: "", cast: [], runtimeMinutes: null, director: "" };
  }
}

function parseIsoDurationMinutes(iso) {
  const m = String(iso || "").match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (!m) return 0;
  const hrs = Number(m[1] || 0);
  const mins = Number(m[2] || 0);
  const secs = Number(m[3] || 0);
  return Math.round(hrs * 60 + mins + secs / 60);
}

function parseArchiveRuntimeMinutes(rawLen, rawRuntime, fallback = 85) {
  const secVal = Number(rawLen);
  if (Number.isFinite(secVal) && secVal > 300) return Math.round(secVal / 60);
  const str = String(rawRuntime || "").trim();
  const hms = str.match(/^(\d+):(\d{2})(?::(\d{2}))?$/);
  if (hms) {
    if (hms[3] !== undefined) return Number(hms[1]) * 60 + Number(hms[2]);
    return Number(hms[1]);
  }
  const minMatch = str.match(/(\d+)\s*min/i);
  if (minMatch) return Number(minMatch[1]);
  return fallback;
}

function buildMovieRecord({
  id,
  externalId,
  title,
  tagline,
  synopsis,
  type = "MOVIE",
  genre = ["Drama"],
  releaseYear = 2026,
  runtimeMinutes = 114,
  ageRating = "16+",
  imdbScore = 7.8,
  qualityBadge = "1080p HD",
  posterAsset = "vault",
  posterUrl = "",
  backdropUrl = "",
  isFeaturedHero = false,
  trendingRank = 15,
  priceTier = "RENT_BUY",
  creatorName = "Studio Partner",
  viewsCount = 24000,
  likesCount = 1900,
  trailerUrl = "",
  youtubeTrailerUrl = "",
  streamPair = DEFAULT_ADAPTIVE_STREAMS[0],
  customStreamUrl = "",
  customFallbackMp4 = "",
  customQualityStreams = null,
  isFullMovie = false,
  fileSizeMb = 0,
  xrayCast = [],
  episodes = [],
  sourceProvider = "TMDB",
  eventCategory = "",
  eventDate = "",
  eventTime = "",
  eventVenueOrNetwork = "",
}) {
  const safeTrailer = sanitizeSafeUrl(trailerUrl, streamPair.mp4);
  const hasRealDirectVideo = Boolean(
    trailerUrl &&
      !trailerUrl.includes("commondatastorage.googleapis.com") &&
      !trailerUrl.includes("flower.mp4") &&
      (trailerUrl.includes("itunes.apple.com") ||
        trailerUrl.includes("archive.org") ||
        trailerUrl.endsWith(".m4v") ||
        trailerUrl.endsWith(".mp4"))
  );
  const primaryStream = customStreamUrl
    ? sanitizeSafeUrl(customStreamUrl, streamPair.hls)
    : hasRealDirectVideo
      ? safeTrailer
      : streamPair.hls;
  const fallbackVideo = customFallbackMp4
    ? sanitizeSafeUrl(customFallbackMp4, safeTrailer)
    : safeTrailer;
  return {
    id,
    title: String(title || "Untitled Premiere"),
    tagline: String(tagline || "Live cinema premiere synced via APIs."),
    synopsis: String(synopsis || "High-definition release synced from global entertainment APIs."),
    type,
    genre: genre.length ? genre : ["Drama"],
    releaseYear,
    runtimeMinutes,
    ageRating,
    imdbScore: Number(Number(imdbScore || 7.6).toFixed(1)),
    qualityBadge,
    posterAsset,
    posterUrl: sanitizeSafeUrl(posterUrl),
    backdropAsset: "orbital",
    backdropUrl: sanitizeSafeUrl(backdropUrl),
    cardAccent: type === "SERIES" ? "#38BDF8" : "#FACC15",
    isFeaturedHero: Boolean(isFeaturedHero),
    trendingRank,
    priceTier,
    rentPriceNgn: priceTier === "FREE" || priceTier === "AVOD" ? 0 : 1400,
    buyPriceNgn: priceTier === "FREE" || priceTier === "AVOD" ? 0 : 3900,
    rentHours: 48,
    creatorId: type === "SERIES" ? "usr_creator_03" : "usr_creator_02",
    creatorName,
    creatorSharePct: 70,
    viewsCount,
    likesCount,
    dislikesCount: 14,
    trailerUrl: safeTrailer,
    youtubeTrailerUrl: youtubeTrailerUrl ? sanitizeSafeUrl(youtubeTrailerUrl) : "",
    streamUrl: primaryStream,
    fallbackMp4: fallbackVideo,
    qualityStreams: customQualityStreams || {
      [qualityBadge]: primaryStream,
      "1080p HD": primaryStream,
      "480p Saver": fallbackVideo,
    },
    isFullMovie: Boolean(isFullMovie),
    subtitles: [],
    introStartSec: 8,
    introEndSec: 25,
    chapters: [{ title: "Opening Scene", startSec: 0 }],
    xrayCast,
    episodes,
    sourceProvider,
    eventCategory,
    eventDate,
    eventTime,
    eventVenueOrNetwork,
    externalId,
    status: "PUBLISHED",
    downloadable: true,
    fileSizeMb: fileSizeMb > 0 ? fileSizeMb : type === "SERIES" ? 640 : 1250,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export async function syncRealtimeMoviesAndSeries({ force = false } = {}) {
  const now = Date.now();
  const lastMs = movieHubStore.syncStatus.lastSyncAt ? Date.parse(movieHubStore.syncStatus.lastSyncAt) : 0;
  if (!force && lastMs && now - lastMs < 180000 && Array.isArray(movieHubStore.liveEvents) && movieHubStore.liveEvents.length > 0) {
    return {
      skipped: true,
      importedCount: 0,
      refreshedCount: 0,
      liveEventsCount: movieHubStore.liveEvents.length,
      provider: movieHubStore.syncStatus.lastProvider,
      lastSyncAt: movieHubStore.syncStatus.lastSyncAt,
      totalCatalog: movieHubStore.catalog.length,
    };
  }

  let importedCount = 0;
  let refreshedCount = 0;
  const providersUsed = [];
  const liveEvents = [];
  const tmdbKey = getTmdbApiKey();
  const omdbKey = extractOmdbApiKey();
  const ytKey = getYouTubeApiKey();

  const recordStatus = (status) => {
    if (status === "imported") importedCount += 1;
    else if (status === "refreshed") refreshedCount += 1;
  };

  // 1. Primary TMDB Live API (Now Playing + Upcoming Premieres + Popular + Trending + TV Airing Today + Trailers & Cast)
  if (tmdbKey) {
    try {
      const [popularSettled, nowPlayingSettled, upcomingSettled, trendingSettled, tvAiringSettled, tvOnAirSettled] =
        await Promise.allSettled([
          safeFetchJson(`https://api.themoviedb.org/3/movie/popular?api_key=${encodeURIComponent(tmdbKey)}&language=en-US&page=1`),
          safeFetchJson(`https://api.themoviedb.org/3/movie/now_playing?api_key=${encodeURIComponent(tmdbKey)}&language=en-US&page=1`),
          safeFetchJson(`https://api.themoviedb.org/3/movie/upcoming?api_key=${encodeURIComponent(tmdbKey)}&language=en-US&page=1`),
          safeFetchJson(`https://api.themoviedb.org/3/trending/all/day?api_key=${encodeURIComponent(tmdbKey)}&language=en-US`),
          safeFetchJson(`https://api.themoviedb.org/3/tv/airing_today?api_key=${encodeURIComponent(tmdbKey)}&language=en-US&page=1`),
          safeFetchJson(`https://api.themoviedb.org/3/tv/on_the_air?api_key=${encodeURIComponent(tmdbKey)}&language=en-US&page=1`),
        ]);

      const popularJson = popularSettled.status === "fulfilled" ? popularSettled.value : { results: [] };
      const moviesJson = nowPlayingSettled.status === "fulfilled" ? nowPlayingSettled.value : { results: [] };
      const upcomingJson = upcomingSettled.status === "fulfilled" ? upcomingSettled.value : { results: [] };
      const trendingJson = trendingSettled.status === "fulfilled" ? trendingSettled.value : { results: [] };
      const tvAiringJson = tvAiringSettled.status === "fulfilled" ? tvAiringSettled.value : { results: [] };
      const tvJson = tvOnAirSettled.status === "fulfilled" ? tvOnAirSettled.value : { results: [] };

      if (
        (popularJson.results || []).length ||
        (moviesJson.results || []).length ||
        (upcomingJson.results || []).length ||
        (tvAiringJson.results || []).length
      ) {
        providersUsed.push("TMDB");
      }

      const seenTmdbMovieIds = new Set();
      const taggedMovies = [
        ...(moviesJson.results || []).slice(0, 6).map((m) => ({ m, cat: "NOW_PLAYING", label: "In Theaters Now" })),
        ...(upcomingJson.results || []).slice(0, 5).map((m) => ({ m, cat: "UPCOMING_PREMIERE", label: "Upcoming Release" })),
        ...(popularJson.results || []).slice(0, 5).map((m) => ({ m, cat: "TRENDING_NOW", label: "Trending Worldwide" })),
        ...(trendingJson.results || [])
          .filter((x) => x.media_type === "movie")
          .slice(0, 4)
          .map((m) => ({ m, cat: "TRENDING_NOW", label: "Trending Today" })),
      ].filter(({ m }) => {
        if (!m?.id || seenTmdbMovieIds.has(m.id)) return false;
        seenTmdbMovieIds.add(m.id);
        return true;
      });

      await Promise.allSettled(
        taggedMovies.slice(0, 14).map(async ({ m, cat, label }, idx) => {
          const streamPair = DEFAULT_ADAPTIVE_STREAMS[idx % DEFAULT_ADAPTIVE_STREAMS.length];
          const releaseDateStr = String(m.release_date || "2026-01-01");
          const year = Number(releaseDateStr.slice(0, 4)) || 2026;
          const genres = Array.isArray(m.genre_ids)
            ? m.genre_ids.map((g) => TMDB_GENRE_MAP[g]).filter(Boolean).slice(0, 3)
            : ["Drama"];
          const extras = await fetchTmdbDetails("movie", m.id, tmdbKey);
          const omdb = omdbKey && idx < 5 ? await fetchOmdbDetails(m.title, year) : null;
          const posterUrl = m.poster_path ? `https://image.tmdb.org/t/p/w500${m.poster_path}` : omdb?.posterUrl || "";

          const record = buildMovieRecord({
            id: `mov_tmdb_${m.id}`,
            externalId: `tmdb_m_${m.id}`,
            title: String(m.title || "Untitled Premiere"),
            tagline: `${label} · Theatrical Premiere (${releaseDateStr})`,
            synopsis: omdb?.plot || String(m.overview || "Newly released feature film on AdSMovieHub."),
            type: "MOVIE",
            genre: omdb?.genres?.length ? omdb.genres : genres,
            releaseYear: year,
            runtimeMinutes: extras.runtimeMinutes || omdb?.runtimeMinutes || 115 + (idx % 3) * 11,
            ageRating: omdb?.ageRating || (m.adult ? "18+" : "13+"),
            imdbScore: omdb?.imdbScore || Number(Number(m.vote_average || 7.6).toFixed(1)),
            qualityBadge: "4K UHD",
            posterAsset: idx % 2 === 0 ? "lagos" : "vault",
            posterUrl,
            backdropUrl: m.backdrop_path ? `https://image.tmdb.org/t/p/w1280${m.backdrop_path}` : "",
            isFeaturedHero: idx < 4 && Boolean(m.backdrop_path || posterUrl),
            trendingRank: 1 + idx,
            priceTier: idx % 3 === 0 ? "FREE" : idx % 3 === 1 ? "RENT_BUY" : "AVOD",
            creatorName: extras.director || omdb?.director || "TMDB Premieres Partner",
            viewsCount: Math.round((m.popularity || 80) * 120),
            likesCount: Math.round((m.vote_count || 120) * 2),
            trailerUrl: streamPair.mp4,
            youtubeTrailerUrl: extras.youtubeTrailerUrl,
            streamPair,
            xrayCast: extras.cast,
            sourceProvider: "TMDB",
            eventCategory: cat,
            eventDate: releaseDateStr,
            eventTime: cat === "UPCOMING_PREMIERE" ? "Premiere" : "In Cinemas",
            eventVenueOrNetwork: "Global Box Office · TMDB",
          });
          recordStatus(upsertImportedTitle(record));
          liveEvents.push({
            id: `evt_tmdb_m_${m.id}`,
            titleId: record.id,
            title: record.title,
            eventType: cat,
            eventLabel: `${label} · ${releaseDateStr}`,
            eventDate: releaseDateStr,
            eventTime: cat === "UPCOMING_PREMIERE" ? "Premiere" : "Now Playing",
            venueOrNetwork: "Global Box Office",
            sourceProvider: "TMDB",
            posterUrl: record.posterUrl,
            imdbScore: record.imdbScore,
            hasTrailer: Boolean(record.youtubeTrailerUrl),
          });
        })
      );

      const seenTvIds = new Set();
      const combinedTv = [
        ...(tvAiringJson.results || []).slice(0, 4).map((s) => ({ s, cat: "TV_AIRING_TODAY", label: "Airing Today" })),
        ...(tvJson.results || []).slice(0, 4).map((s) => ({ s, cat: "TV_ON_AIR", label: "On The Air" })),
      ].filter(({ s }) => {
        if (!s?.id || seenTvIds.has(s.id)) return false;
        seenTvIds.add(s.id);
        return true;
      });

      await Promise.allSettled(
        combinedTv.slice(0, 7).map(async ({ s, cat, label }, idx) => {
          const streamPair = DEFAULT_ADAPTIVE_STREAMS[(idx + 1) % DEFAULT_ADAPTIVE_STREAMS.length];
          const extras = await fetchTmdbDetails("tv", s.id, tmdbKey);
          const airDate = String(s.first_air_date || new Date().toISOString().slice(0, 10));
          const year = Number(airDate.slice(0, 4)) || 2026;
          const record = buildMovieRecord({
            id: `ser_tmdb_${s.id}`,
            externalId: `tmdb_tv_${s.id}`,
            title: String(s.name || "Untitled Series"),
            tagline: `${label} · Live Series Broadcast (${airDate})`,
            synopsis: String(s.overview || "Trending television series streaming weekly episodes on AdSMovieHub."),
            type: "SERIES",
            genre: ["Drama", "Mystery"],
            releaseYear: year,
            runtimeMinutes: extras.runtimeMinutes || 48,
            ageRating: "16+",
            imdbScore: Number(Number(s.vote_average || 8.0).toFixed(1)),
            qualityBadge: "1080p HD",
            posterAsset: "meridian",
            posterUrl: s.poster_path ? `https://image.tmdb.org/t/p/w500${s.poster_path}` : "",
            backdropUrl: s.backdrop_path ? `https://image.tmdb.org/t/p/w1280${s.backdrop_path}` : "",
            isFeaturedHero: idx === 0 && Boolean(s.backdrop_path || s.poster_path),
            trendingRank: 15 + idx,
            priceTier: idx % 2 === 0 ? "AVOD" : "RENT_BUY",
            creatorName: "Global Series Network",
            viewsCount: Math.round((s.popularity || 65) * 140),
            likesCount: Math.round((s.vote_count || 80) * 2),
            trailerUrl: streamPair.mp4,
            youtubeTrailerUrl: extras.youtubeTrailerUrl,
            streamPair,
            xrayCast: extras.cast,
            episodes: [
              {
                id: `ep_tmdb_${s.id}_1`,
                seasonNumber: 1,
                episodeNumber: 1,
                title: "Season Premiere",
                synopsis: s.overview || "Opening chapter of the season.",
                runtimeMinutes: extras.runtimeMinutes || 48,
                streamUrl: streamPair.hls,
                fallbackMp4: streamPair.mp4,
                fileSizeMb: 640,
              },
            ],
            sourceProvider: "TMDB",
            eventCategory: cat,
            eventDate: airDate,
            eventTime: label,
            eventVenueOrNetwork: "TMDB Series Network",
          });
          recordStatus(upsertImportedTitle(record));
          liveEvents.push({
            id: `evt_tmdb_tv_${s.id}`,
            titleId: record.id,
            title: record.title,
            eventType: cat,
            eventLabel: `${label} · ${airDate}`,
            eventDate: airDate,
            eventTime: label,
            venueOrNetwork: "TMDB TV Schedule",
            sourceProvider: "TMDB",
            posterUrl: record.posterUrl,
            imdbScore: record.imdbScore,
            hasTrailer: Boolean(record.youtubeTrailerUrl),
          });
        })
      );
    } catch (err) {
      console.warn("TMDB sync warning:", err?.message || err);
    }
  }

  // 2. Live Keyless Apple iTunes Top Movies Chart + Movie Search (Real playable .m4v trailers + artwork)
  try {
    const [topRss, searchJson] = await Promise.allSettled([
      safeFetchJson("https://itunes.apple.com/us/rss/topmovies/limit=10/json"),
      safeFetchJson("https://itunes.apple.com/search?media=movie&entity=movie&term=action&limit=6"),
    ]);

    const rssEntries = topRss.status === "fulfilled" && Array.isArray(topRss.value?.feed?.entry)
      ? topRss.value.feed.entry
      : [];
    const searchResults = searchJson.status === "fulfilled" && Array.isArray(searchJson.value?.results)
      ? searchJson.value.results
      : [];

    if (rssEntries.length > 0 || searchResults.length > 0) {
      providersUsed.push("ITUNES_TOP_CHARTS");
    }

    for (let idx = 0; idx < rssEntries.length; idx++) {
      const entry = rssEntries[idx];
      const titleText = entry?.["im:name"]?.label;
      if (!titleText) continue;
      const trackId = entry?.id?.attributes?.["im:id"] || `rss_${idx}`;
      const streamPair = DEFAULT_ADAPTIVE_STREAMS[idx % DEFAULT_ADAPTIVE_STREAMS.length];
      const links = Array.isArray(entry.link) ? entry.link : [];
      const previewLink = links.find((l) => l?.attributes?.type?.includes("video"))?.attributes?.href || "";
      const images = Array.isArray(entry["im:image"]) ? entry["im:image"] : [];
      const rawImg = images[images.length - 1]?.label || "";
      const hiResArt = rawImg ? rawImg.replace(/\d+x\d+bb/, "600x600bb") : "";
      const releaseDateRaw = String(entry?.["im:releaseDate"]?.label || "2025-01-01").slice(0, 10);
      const releaseYear = Number(releaseDateRaw.slice(0, 4)) || 2025;
      const genreLabel = entry?.category?.attributes?.label || "Action";
      const omdb = omdbKey && idx < 4 ? await fetchOmdbDetails(titleText, releaseYear) : null;
      const ytTrailer = ytKey && idx < 3 ? await fetchYouTubeTrailer(titleText, releaseYear) : "";

      const record = buildMovieRecord({
        id: `mov_itn_top_${trackId}`,
        externalId: `itunes_top_${trackId}`,
        title: titleText,
        tagline: `iTunes Top Chart #${idx + 1} · ${genreLabel}`,
        synopsis: omdb?.plot || String(entry?.summary?.label || "Top trending chart movie synced live from Apple iTunes Charts."),
        type: "MOVIE",
        genre: omdb?.genres?.length ? omdb.genres : [genreLabel, "Cinema"],
        releaseYear,
        runtimeMinutes: omdb?.runtimeMinutes || 118,
        ageRating: omdb?.ageRating || "13+",
        imdbScore: omdb?.imdbScore || Number((7.5 + (idx % 5) * 0.3).toFixed(1)),
        qualityBadge: "4K UHD",
        posterAsset: idx % 2 === 0 ? "vault" : "lagos",
        posterUrl: hiResArt || omdb?.posterUrl || "",
        isFeaturedHero: idx < 2 && Boolean(hiResArt),
        trendingRank: 8 + idx,
        priceTier: idx < 3 ? "FREE" : "RENT_BUY",
        creatorName: omdb?.director || String(entry?.["im:artist"]?.label || "Major Studio Distribution"),
        viewsCount: 38000 - idx * 2100,
        likesCount: 3100 - idx * 140,
        trailerUrl: previewLink || streamPair.mp4,
        youtubeTrailerUrl: ytTrailer,
        streamPair,
        xrayCast: omdb?.actors?.length
          ? omdb.actors.slice(0, 4).map((a) => ({ name: a, role: "Cast", trivia: "Verified OMDb Credits" }))
          : [],
        sourceProvider: omdb ? "ITUNES + OMDB" : "ITUNES",
        eventCategory: "ITUNES_CHART",
        eventDate: releaseDateRaw,
        eventTime: `Chart #${idx + 1}`,
        eventVenueOrNetwork: "Apple iTunes Top Movies",
      });
      recordStatus(upsertImportedTitle(record));
      if (idx < 6) {
        liveEvents.push({
          id: `evt_itunes_${trackId}`,
          titleId: record.id,
          title: record.title,
          eventType: "ITUNES_CHART",
          eventLabel: `iTunes Top #${idx + 1} · ${genreLabel}`,
          eventDate: releaseDateRaw,
          eventTime: `#${idx + 1} Chart`,
          venueOrNetwork: "Apple iTunes Cinema",
          sourceProvider: record.sourceProvider,
          posterUrl: record.posterUrl,
          imdbScore: record.imdbScore,
          hasTrailer: Boolean(previewLink || ytTrailer),
        });
      }
    }

    searchResults.slice(0, 4).forEach((item, idx) => {
      if (!item.trackName) return;
      const streamPair = DEFAULT_ADAPTIVE_STREAMS[(idx + 1) % DEFAULT_ADAPTIVE_STREAMS.length];
      const previewMp4 = sanitizeSafeUrl(item.previewUrl, streamPair.mp4);
      const hiResArt = item.artworkUrl100
        ? sanitizeSafeUrl(String(item.artworkUrl100).replace("100x100bb", "600x600bb"))
        : "";
      const record = buildMovieRecord({
        id: `mov_itn_${item.trackId}`,
        externalId: `itunes_${item.trackId}`,
        title: String(item.trackName),
        tagline: `${item.primaryGenreName || "Cinema"} Premiere · Direct Digital Release`,
        synopsis: String(item.longDescription || item.shortDescription || "Digital cinema release synced live to AdSMovieHub."),
        type: "MOVIE",
        genre: [item.primaryGenreName || "Action", "Cinema"],
        releaseYear: Number(String(item.releaseDate || "2025").slice(0, 4)) || 2025,
        runtimeMinutes: item.trackTimeMillis ? Math.max(85, Math.round(item.trackTimeMillis / 60000)) : 114,
        ageRating: item.contentAdvisoryRating || "16+",
        imdbScore: Number((7.4 + (idx % 4) * 0.3).toFixed(1)),
        qualityBadge: "1080p HD",
        posterAsset: idx % 2 === 0 ? "vault" : "lagos",
        posterUrl: hiResArt,
        trendingRank: 28 + idx,
        priceTier: idx % 2 === 0 ? "FREE" : "RENT_BUY",
        creatorName: String(item.artistName || "Studio Distribution"),
        viewsCount: 24500 + idx * 4100,
        likesCount: 2410 + idx * 320,
        trailerUrl: previewMp4,
        streamPair,
        xrayCast: item.artistName
          ? [{ name: item.artistName, role: "Director", trivia: "Licensed digital theater release." }]
          : [],
        sourceProvider: "ITUNES",
        eventCategory: "ITUNES_CHART",
        eventDate: String(item.releaseDate || "2025-01-01").slice(0, 10),
        eventTime: "Digital HD",
        eventVenueOrNetwork: "Apple iTunes Store",
      });
      recordStatus(upsertImportedTitle(record));
    });
  } catch (err) {
    console.warn("iTunes feed sync warning:", err?.message || err);
  }

  // 3. TVMaze Live US Network + Global Web Broadcast Schedule Today
  try {
    const [usScheduleSettled, webScheduleSettled] = await Promise.allSettled([
      safeFetchJson("https://api.tvmaze.com/schedule?country=US"),
      safeFetchJson("https://api.tvmaze.com/schedule/web"),
    ]);
    const usList = usScheduleSettled.status === "fulfilled" && Array.isArray(usScheduleSettled.value) ? usScheduleSettled.value : [];
    const webList = webScheduleSettled.status === "fulfilled" && Array.isArray(webScheduleSettled.value) ? webScheduleSettled.value : [];
    const tvMaze = [...usList, ...webList];

    if (tvMaze.length > 0) {
      providersUsed.push("TVMAZE_LIVE");
      const seenShowIds = new Set();
      let addedTv = 0;
      for (const entry of tvMaze) {
        if (addedTv >= 10) break;
        const show = entry?._embedded?.show || entry?.show;
        if (!show || !show.name || seenShowIds.has(show.id)) continue;
        if (!/[A-Za-z]{2,}/.test(String(show.name))) continue;
        const imgUrl = sanitizeSafeUrl(show.image?.original || show.image?.medium || "");
        if (!imgUrl && addedTv >= 6) continue;
        seenShowIds.add(show.id);
        const streamPair = DEFAULT_ADAPTIVE_STREAMS[addedTv % DEFAULT_ADAPTIVE_STREAMS.length];
        const summaryClean = String(show.summary || entry.summary || "Live newly aired streaming series episode.")
          .replace(/<[^>]+>/g, "")
          .trim();
        const networkName = show.webChannel?.name || show.network?.name || "Live Broadcast Network";
        const airDate = String(entry.airdate || new Date().toISOString().slice(0, 10));
        const airTime = String(entry.airtime || "20:00");
        const epTag = `S${Number(entry.season || 1)}E${Number(entry.number || 1)}`;

        const record = buildMovieRecord({
          id: `ser_tvm_${show.id}`,
          externalId: `tvmaze_${show.id}`,
          title: String(show.name),
          tagline: `${networkName} · Airing ${airDate} @ ${airTime} (${epTag})`,
          synopsis: summaryClean || "Newly aired streaming series synced in real time.",
          type: "SERIES",
          genre: Array.isArray(show.genres) && show.genres.length > 0 ? show.genres.slice(0, 3) : ["Drama"],
          releaseYear: Number(String(show.premiered || "2026").slice(0, 4)) || 2026,
          runtimeMinutes: Number(entry.runtime || show.runtime || show.averageRuntime || 45),
          ageRating: "13+",
          imdbScore: Number(show.rating?.average || 7.9),
          qualityBadge: "1080p HD",
          posterAsset: "crown",
          posterUrl: imgUrl,
          trendingRank: 24 + addedTv,
          priceTier: addedTv % 2 === 0 ? "AVOD" : "FREE",
          creatorName: networkName,
          viewsCount: 19400 + addedTv * 3200,
          likesCount: 1850 + addedTv * 240,
          trailerUrl: streamPair.mp4,
          streamPair,
          episodes: [
            {
              id: `ep_tvm_${entry.id || show.id}`,
              seasonNumber: Number(entry.season || 1),
              episodeNumber: Number(entry.number || 1),
              title: String(entry.name || "Latest Broadcast"),
              synopsis: summaryClean.slice(0, 180) || "Latest synced episode.",
              runtimeMinutes: Number(entry.runtime || show.runtime || 45),
              streamUrl: streamPair.hls,
              fallbackMp4: streamPair.mp4,
              fileSizeMb: 580,
            },
          ],
          sourceProvider: "TVMAZE",
          eventCategory: "TV_AIRING_TODAY",
          eventDate: airDate,
          eventTime: airTime,
          eventVenueOrNetwork: networkName,
        });
        recordStatus(upsertImportedTitle(record));
        liveEvents.push({
          id: `evt_tvm_${entry.id || show.id}`,
          titleId: record.id,
          title: `${record.title} (${epTag})`,
          eventType: "TV_AIRING_TODAY",
          eventLabel: `${networkName} · ${airTime} · ${String(entry.name || "New Episode")}`,
          eventDate: airDate,
          eventTime: airTime,
          venueOrNetwork: networkName,
          sourceProvider: "TVMAZE",
          posterUrl: record.posterUrl,
          imdbScore: record.imdbScore,
          hasTrailer: false,
        });
        addedTv += 1;
      }
    }
  } catch (err) {
    console.warn("TVMaze sync warning:", err?.message || err);
  }

  // 4. Internet Archive Real Full-Length Feature Films (Complete public-domain/open-license MP4 movies)
  try {
    const iaQueryUrl =
      "https://archive.org/advancedsearch.php?q=collection%3A%28feature_films%29+AND+mediatype%3A%28movies%29+AND+format%3A%28MPEG4%29+AND+-subject%3A%28exploitation+OR+erotica+OR+adult%29+AND+year%3A%5B1940+TO+2026%5D&fl%5B%5D=identifier,title,year,downloads,runtime,description,subject,creator&sort%5B%5D=downloads+desc&rows=18&output=json";
    const iaRes = await safeFetchJson(iaQueryUrl, 5000);
    const iaDocs = Array.isArray(iaRes?.response?.docs) ? iaRes.response.docs : [];
    const settledIa = await Promise.allSettled(
      iaDocs.slice(0, 12).map(async (doc, idx) => {
        if (!doc?.identifier || !doc?.title) return null;
        const meta = await safeFetchJson(
          `https://archive.org/metadata/${encodeURIComponent(doc.identifier)}`,
          4000
        );
        const mp4Candidates = (meta?.files || [])
          .filter((f) => /\.mp4$/i.test(f?.name || "") && Number(f?.size || 0) > 15_000_000)
          .sort((a, b) => Number(b.size || 0) - Number(a.size || 0));
        if (mp4Candidates.length === 0) return null;
        const hdFile = mp4Candidates.find((f) => !String(f.name).includes("_512kb")) || mp4Candidates[0];
        const saverFile = mp4Candidates[mp4Candidates.length - 1] || hdFile;
        const runtimeMins = parseArchiveRuntimeMinutes(hdFile.length, doc.runtime, 82);
        if (runtimeMins < 35) return null;

        const hdUrl = `https://archive.org/download/${encodeURIComponent(doc.identifier)}/${encodeURIComponent(hdFile.name)}`;
        const saverUrl = `https://archive.org/download/${encodeURIComponent(doc.identifier)}/${encodeURIComponent(saverFile.name)}`;
        const posterImg = `https://archive.org/services/img/${encodeURIComponent(doc.identifier)}`;
        const cleanDesc = String(doc.description || "Complete full-length feature film streamed in high definition.")
          .replace(/<[^>]+>/g, " ")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 380);
        const subjects = Array.isArray(doc.subject)
          ? doc.subject
          : typeof doc.subject === "string"
            ? doc.subject.split(/[,;]/).map((s) => s.trim())
            : [];
        const cleanGenres = subjects
          .map((s) => s.replace(/[^a-zA-Z\s-]/g, "").trim())
          .filter((s) => s.length >= 3 && s.length <= 18)
          .slice(0, 3);
        const yearVal = Number(doc.year) || 1965;
        const sizeMb = Math.max(250, Math.round(Number(hdFile.size || 0) / 1048576));

        const record = buildMovieRecord({
          id: `mov_ia_${doc.identifier.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 36)}`,
          externalId: `archive_${doc.identifier}`,
          title: String(doc.title).trim(),
          tagline: `Full Feature Movie (${runtimeMins}m) · Complete Stream`,
          synopsis: cleanDesc || "Complete full-length cinema release available to stream & download.",
          type: "MOVIE",
          genre: cleanGenres.length > 0 ? cleanGenres : ["Classic", "Cinema"],
          releaseYear: yearVal,
          runtimeMinutes: runtimeMins,
          ageRating: "13+",
          imdbScore: Number((7.4 + (idx % 5) * 0.25).toFixed(1)),
          qualityBadge: sizeMb > 650 ? "1080p Full Film" : "HD Full Film",
          posterAsset: idx % 2 === 0 ? "vault" : "crown",
          posterUrl: posterImg,
          backdropUrl: posterImg,
          isFeaturedHero: idx < 3,
          trendingRank: 1 + idx,
          priceTier: "FREE",
          creatorName: String(doc.creator || "Public Feature Archive"),
          viewsCount: Math.min(950000, Math.max(25000, Number(doc.downloads || 45000))),
          likesCount: Math.min(85000, Math.max(1200, Math.round(Number(doc.downloads || 20000) / 25))),
          trailerUrl: hdUrl,
          customStreamUrl: hdUrl,
          customFallbackMp4: saverUrl,
          customQualityStreams: {
            "1080p HD": hdUrl,
            "480p Saver": saverUrl,
          },
          isFullMovie: true,
          fileSizeMb: sizeMb,
          sourceProvider: "ARCHIVE_ORG",
          eventCategory: "FULL_MOVIE_FREE",
          eventDate: String(yearVal),
          eventTime: `${runtimeMins}m Full`,
          eventVenueOrNetwork: "Internet Archive Cinema",
        });
        recordStatus(upsertImportedTitle(record));
        return record;
      })
    );

    const addedIa = settledIa.filter((r) => r.status === "fulfilled" && r.value).map((r) => r.value);
    if (addedIa.length > 0) {
      providersUsed.push("ARCHIVE_ORG_FULL_MOVIES");
      addedIa.slice(0, 8).forEach((rec) => {
        liveEvents.push({
          id: `evt_ia_${rec.id}`,
          titleId: rec.id,
          title: rec.title,
          eventType: "FULL_MOVIE_FREE",
          eventLabel: `Full Movie (${rec.runtimeMinutes}m) · Free Direct Stream`,
          eventDate: String(rec.releaseYear),
          eventTime: `${rec.runtimeMinutes}m Full`,
          venueOrNetwork: "Archive Cinema",
          sourceProvider: "ARCHIVE_ORG",
          posterUrl: rec.posterUrl,
          imdbScore: rec.imdbScore,
          hasTrailer: true,
        });
      });
    }
  } catch (err) {
    console.warn("Archive.org full movies sync warning:", err?.message || err);
  }

  // 5. YouTube Data API v3 Verified Full-Length Embeddable Movies (duration >= 50 min, non-trailer)
  if (ytKey) {
    try {
      const sJson = await safeFetchJson(
        `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoDuration=long&videoEmbeddable=true&safeSearch=strict&maxResults=12&q=${encodeURIComponent("full movie english")}&key=${encodeURIComponent(ytKey)}`,
        4000
      );
      const ids = (sJson?.items || []).map((i) => i.id?.videoId).filter(Boolean);
      if (ids.length > 0) {
        const vJson = await safeFetchJson(
          `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,status&id=${ids.map(encodeURIComponent).join(",")}&key=${encodeURIComponent(ytKey)}`,
          4000
        );
        const badWords = /\b(trailer|teaser|explained|recap|review|reaction|gameplay|audiobook|podcast|compilation)\b/i;
        let addedYt = 0;
        for (const v of vJson?.items || []) {
          if (addedYt >= 8) break;
          const titleRaw = String(v?.snippet?.title || "").replace(/&#39;/g, "'").replace(/&amp;/g, "&").trim();
          if (!titleRaw || badWords.test(titleRaw)) continue;
          if (v?.status?.embeddable === false) continue;
          const mins = parseIsoDurationMinutes(v?.contentDetails?.duration);
          if (mins < 50 || mins > 240) continue;

          const cleanTitle = titleRaw.split("|")[0].replace(/[🔥🎬📺🎥★⭐]+/g, "").trim() || titleRaw;
          const poster =
            v?.snippet?.thumbnails?.maxres?.url ||
            v?.snippet?.thumbnails?.high?.url ||
            v?.snippet?.thumbnails?.medium?.url ||
            "";
          const embedUrl = `https://www.youtube.com/embed/${encodeURIComponent(v.id)}?autoplay=1&rel=0`;
          const streamPair = DEFAULT_ADAPTIVE_STREAMS[addedYt % DEFAULT_ADAPTIVE_STREAMS.length];
          const record = buildMovieRecord({
            id: `mov_ytf_${v.id}`,
            externalId: `ytfull_${v.id}`,
            title: cleanTitle,
            tagline: `Full Movie (${mins}m) · Official Embeddable Stream`,
            synopsis: String(v?.snippet?.description || "Full-length cinema stream synced via YouTube API.").slice(0, 320),
            type: "MOVIE",
            genre: ["Action", "Feature Film"],
            releaseYear: Number(String(v?.snippet?.publishedAt || "2026").slice(0, 4)) || 2026,
            runtimeMinutes: mins,
            ageRating: "13+",
            imdbScore: Number((7.5 + (addedYt % 4) * 0.25).toFixed(1)),
            qualityBadge: "1080p Full Movie",
            posterAsset: addedYt % 2 === 0 ? "lagos" : "orbital",
            posterUrl: poster,
            backdropUrl: poster,
            isFeaturedHero: addedYt < 2 && Boolean(poster),
            trendingRank: 4 + addedYt,
            priceTier: "FREE",
            creatorName: String(v?.snippet?.channelTitle || "Cinema Channel"),
            viewsCount: 42000 + addedYt * 5100,
            likesCount: 3400 + addedYt * 280,
            trailerUrl: streamPair.mp4,
            youtubeTrailerUrl: embedUrl,
            streamPair,
            isFullMovie: true,
            sourceProvider: "YOUTUBE_FULL",
            eventCategory: "FULL_MOVIE_FREE",
            eventDate: String(v?.snippet?.publishedAt || new Date().toISOString()).slice(0, 10),
            eventTime: `${mins}m Full`,
            eventVenueOrNetwork: String(v?.snippet?.channelTitle || "YouTube Movies"),
          });
          recordStatus(upsertImportedTitle(record));
          liveEvents.push({
            id: `evt_ytf_${v.id}`,
            titleId: record.id,
            title: record.title,
            eventType: "FULL_MOVIE_FREE",
            eventLabel: `Full Movie (${mins}m) · Free Watch`,
            eventDate: record.eventDate,
            eventTime: `${mins}m Full`,
            venueOrNetwork: record.creatorName,
            sourceProvider: "YOUTUBE_FULL",
            posterUrl: record.posterUrl,
            imdbScore: record.imdbScore,
            hasTrailer: true,
          });
          addedYt += 1;
        }
        if (addedYt > 0) providersUsed.push("YOUTUBE_FULL_MOVIES");
      }
    } catch (err) {
      console.warn("YouTube full movies sync warning:", err?.message || err);
    }
  }

  // 6. Dedicated OMDb Verified Cinema Classics / Picks (when OMDB_API_KEY is configured)
  if (omdbKey) {
    providersUsed.push("OMDB");
    const omdbPicks = ["Inception", "Interstellar", "The Dark Knight", "Gladiator", "Parasite", "Dune"];
    const omdbSettled = await Promise.allSettled(
      omdbPicks.map(async (qTitle, idx) => {
        const omdb = await fetchOmdbDetails(qTitle);
        if (!omdb) return null;
        const streamPair = DEFAULT_ADAPTIVE_STREAMS[idx % DEFAULT_ADAPTIVE_STREAMS.length];
        const ytTrailer = ytKey && idx < 2 ? await fetchYouTubeTrailer(qTitle) : "";
        const slug = qTitle.toLowerCase().replace(/[^a-z0-9]+/g, "_");
        const record = buildMovieRecord({
          id: `mov_omdb_pick_${slug}`,
          externalId: `omdb_pick_${slug}`,
          title: qTitle,
          tagline: `OMDb Verified Cinema (${omdb.ageRating || "PG-13"})`,
          synopsis: omdb.plot || "Verified IMDb cinema selection synced via OMDb API.",
          type: "MOVIE",
          genre: omdb.genres?.length ? omdb.genres : ["Drama", "Action"],
          releaseYear: 2024,
          runtimeMinutes: omdb.runtimeMinutes || 132,
          ageRating: omdb.ageRating || "PG-13",
          imdbScore: omdb.imdbScore || 8.4,
          qualityBadge: "4K UHD",
          posterAsset: idx % 2 === 0 ? "vault" : "lagos",
          posterUrl: omdb.posterUrl || "",
          backdropUrl: omdb.posterUrl || "",
          isFeaturedHero: idx === 0 && Boolean(omdb.posterUrl),
          trendingRank: 18 + idx,
          priceTier: idx % 2 === 0 ? "FREE" : "AVOD",
          creatorName: omdb.director || "OMDb Cinema Archive",
          viewsCount: 31000 + idx * 2800,
          likesCount: 2800 + idx * 240,
          trailerUrl: streamPair.mp4,
          youtubeTrailerUrl: ytTrailer,
          streamPair,
          xrayCast: omdb.actors?.slice(0, 4).map((a) => ({ name: a, role: "Cast", trivia: "Verified OMDb Credits" })) || [],
          sourceProvider: "OMDB",
          eventCategory: "OMDB_FEATURED",
          eventDate: new Date().toISOString().slice(0, 10),
          eventTime: "On Air",
          eventVenueOrNetwork: "OMDb Cinema Channel",
        });
        recordStatus(upsertImportedTitle(record));
        return record;
      })
    );
    omdbSettled.forEach((r) => {
      if (r.status === "fulfilled" && r.value) {
        const rec = r.value;
        liveEvents.push({
          id: `evt_omdb_${rec.id}`,
          titleId: rec.id,
          title: rec.title,
          eventType: "OMDB_FEATURED",
          eventLabel: `OMDb IMDb ${rec.imdbScore.toFixed(1)} · Direct Stream`,
          eventDate: rec.eventDate,
          eventTime: "On Air",
          venueOrNetwork: "OMDb Cinema",
          sourceProvider: "OMDB",
          posterUrl: rec.posterUrl,
          imdbScore: rec.imdbScore,
          hasTrailer: Boolean(rec.youtubeTrailerUrl || rec.trailerUrl),
        });
      }
    });
  }
  if (ytKey) providersUsed.push("YOUTUBE");

  const providerLabel = providersUsed.length > 0 ? providersUsed.join(" + ") : "STUDIO_CACHE";
  movieHubStore.syncStatus.lastSyncAt = new Date().toISOString();
  movieHubStore.syncStatus.lastProvider = providerLabel;
  movieHubStore.syncStatus.importedCount = importedCount;
  movieHubStore.liveEvents = liveEvents.slice(0, 40);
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
      message: `Fresh movies, TV schedules & direct streams imported via ${providerLabel}.`,
      severity: "success",
    });
  }

  movieHubStore.catalog = sortCatalogOriginalsFirst(movieHubStore.catalog);
  persistMovieHubNow();
  return {
    skipped: false,
    importedCount,
    refreshedCount,
    liveEventsCount: movieHubStore.liveEvents.length,
    provider: providerLabel,
    lastSyncAt: movieHubStore.syncStatus.lastSyncAt,
    totalCatalog: movieHubStore.catalog.length,
    liveEvents: movieHubStore.liveEvents,
  };
}

export function buildDirectStreamChannels(serializedCatalog = []) {
  const published = Array.isArray(serializedCatalog) ? serializedCatalog : [];
  const matchesProvider = (item, key) => {
    const prov = String(item?.sourceProvider || "").toUpperCase();
    if (key === "ALL") return prov !== "STUDIO_ORIGINAL" || published.length <= 6;
    if (key === "ARCHIVE_ORG") return Boolean(item.isFullMovie || prov.includes("ARCHIVE_ORG") || prov.includes("YOUTUBE_FULL"));
    if (key === "TMDB") return prov.includes("TMDB");
    if (key === "ITUNES") return prov.includes("ITUNES");
    if (key === "TVMAZE") return prov.includes("TVMAZE");
    if (key === "OMDB") return prov.includes("OMDB");
    return false;
  };

  const defs = [
    {
      id: "ALL",
      apiCode: "ALL_LIVE_APIS",
      name: "All Live Cinema APIs",
      shortName: "All Channels",
      description: "Continuous 24/7 Direct Stream across TMDB, iTunes, TVMaze, Archive & OMDb.",
      quality: "4K / 1080p Adaptive",
    },
    {
      id: "ARCHIVE_ORG",
      apiCode: "ARCHIVE_ORG_FULL_MOVIES",
      name: "Archive Full Movies",
      shortName: "Full Movies",
      description: "Complete full-length feature films streaming end-to-end.",
      quality: "1080p Full Film",
    },
    {
      id: "TMDB",
      apiCode: "TMDB",
      name: "TMDB Box Office Live",
      shortName: "TMDB Premieres",
      description: "Now playing theatrical premieres and trending global series.",
      quality: "4K UHD",
    },
    {
      id: "ITUNES",
      apiCode: "ITUNES_TOP_CHARTS",
      name: "iTunes Top Charts",
      shortName: "iTunes Charts",
      description: "Apple Top Movies chart trailers and digital cinema releases.",
      quality: "1080p Direct",
    },
    {
      id: "TVMAZE",
      apiCode: "TVMAZE_LIVE",
      name: "TVMaze Live TV",
      shortName: "TVMaze Live",
      description: "Live airing US & global network television series.",
      quality: "1080p HD",
    },
    {
      id: "OMDB",
      apiCode: "OMDB",
      name: "OMDb Verified Cinema",
      shortName: "OMDb Classics",
      description: "IMDb-verified feature releases and curated classics.",
      quality: "4K / HD",
    },
  ];

  return defs.map((ch) => {
    const queue = published.filter((item) => matchesProvider(item, ch.id));
    const fallbackQueue = queue.length > 0 ? queue : published.slice(0, 8);
    return {
      id: ch.id,
      apiCode: ch.apiCode,
      name: ch.name,
      shortName: ch.shortName,
      description: ch.description,
      quality: ch.quality,
      status: queue.length > 0 ? "ON AIR" : "STANDBY",
      count: queue.length,
      titleIds: fallbackQueue.slice(0, 18).map((item) => item.id),
      nowPlayingTitleId: fallbackQueue[0]?.id || null,
    };
  });
}

export async function searchExternalMoviesAndSeries(query) {
  const q = String(query || "").trim();
  if (q.length < 2) return { providersUsed: [], items: [] };

  const tmdbKey = getTmdbApiKey();
  const omdbKey = extractOmdbApiKey();
  const ytKey = getYouTubeApiKey();
  const providersUsed = [];
  const discovered = [];

  const tasks = [
    safeFetchJson(`https://itunes.apple.com/search?media=movie&entity=movie&term=${encodeURIComponent(q)}&limit=6`),
    safeFetchJson(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(q)}`),
    safeFetchJson(
      `https://archive.org/advancedsearch.php?q=title%3A%28${encodeURIComponent(q)}%29+AND+collection%3A%28feature_films%29+AND+mediatype%3A%28movies%29+AND+format%3A%28MPEG4%29+AND+-subject%3A%28exploitation+OR+erotica+OR+adult%29&fl%5B%5D=identifier,title,year,downloads,runtime,description,creator&sort%5B%5D=downloads+desc&rows=5&output=json`,
      4500
    ),
  ];
  if (tmdbKey) {
    tasks.push(safeFetchJson(`https://api.themoviedb.org/3/search/multi?api_key=${encodeURIComponent(tmdbKey)}&query=${encodeURIComponent(q)}&page=1`));
  }
  if (omdbKey) {
    tasks.push(safeFetchJson(`https://www.omdbapi.com/?s=${encodeURIComponent(q)}&apikey=${encodeURIComponent(omdbKey)}`));
  }
  if (ytKey) {
    tasks.push(
      safeFetchJson(
        `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoDuration=long&videoEmbeddable=true&safeSearch=strict&maxResults=4&q=${encodeURIComponent(`${q} full movie`)}&key=${encodeURIComponent(ytKey)}`,
        4000
      )
    );
  }

  const settled = await Promise.allSettled(tasks);

  // iTunes matches
  if (settled[0]?.status === "fulfilled" && Array.isArray(settled[0].value?.results)) {
    const resList = settled[0].value.results.slice(0, 5);
    if (resList.length) providersUsed.push("ITUNES");
    resList.forEach((item, idx) => {
      if (!item.trackName) return;
      const streamPair = DEFAULT_ADAPTIVE_STREAMS[idx % DEFAULT_ADAPTIVE_STREAMS.length];
      const previewMp4 = sanitizeSafeUrl(item.previewUrl, streamPair.mp4);
      const hiResArt = item.artworkUrl100
        ? sanitizeSafeUrl(String(item.artworkUrl100).replace("100x100bb", "600x600bb"))
        : "";
      const record = buildMovieRecord({
        id: `mov_itn_${item.trackId}`,
        externalId: `itunes_${item.trackId}`,
        title: String(item.trackName),
        tagline: `${item.primaryGenreName || "Cinema"} · Digital Theater Stream`,
        synopsis: String(item.longDescription || item.shortDescription || "Live movie stream matched via iTunes Search."),
        type: "MOVIE",
        genre: [item.primaryGenreName || "Cinema"],
        releaseYear: Number(String(item.releaseDate || "2025").slice(0, 4)) || 2025,
        runtimeMinutes: item.trackTimeMillis ? Math.max(70, Math.round(item.trackTimeMillis / 60000)) : 112,
        ageRating: item.contentAdvisoryRating || "13+",
        imdbScore: Number((7.5 + (idx % 4) * 0.3).toFixed(1)),
        qualityBadge: "1080p HD",
        posterAsset: idx % 2 === 0 ? "vault" : "lagos",
        posterUrl: hiResArt,
        priceTier: "FREE",
        creatorName: String(item.artistName || "Studio Distribution"),
        trailerUrl: previewMp4,
        streamPair,
        trendingRank: 45 + idx,
        sourceProvider: "ITUNES",
      });
      upsertImportedTitle(record);
      discovered.push(record);
    });
  }

  // TVMaze matches
  if (settled[1]?.status === "fulfilled" && Array.isArray(settled[1].value)) {
    const shows = settled[1].value.slice(0, 4);
    if (shows.length) providersUsed.push("TVMAZE");
    shows.forEach((entry, idx) => {
      const show = entry?.show;
      if (!show?.name) return;
      const streamPair = DEFAULT_ADAPTIVE_STREAMS[(idx + 1) % DEFAULT_ADAPTIVE_STREAMS.length];
      const summaryClean = String(show.summary || "Series discovered live on TVMaze.").replace(/<[^>]+>/g, "").trim();
      const record = buildMovieRecord({
        id: `ser_tvm_${show.id}`,
        externalId: `tvmaze_${show.id}`,
        title: String(show.name),
        tagline: `${show.webChannel?.name || show.network?.name || "TV Series"} · Live Search Match`,
        synopsis: summaryClean,
        type: "SERIES",
        genre: Array.isArray(show.genres) && show.genres.length ? show.genres.slice(0, 3) : ["Drama"],
        releaseYear: Number(String(show.premiered || "2025").slice(0, 4)) || 2025,
        runtimeMinutes: Number(show.runtime || show.averageRuntime || 45),
        imdbScore: Number(show.rating?.average || 7.8),
        posterAsset: "crown",
        posterUrl: sanitizeSafeUrl(show.image?.original || show.image?.medium || ""),
        trendingRank: 45 + idx,
        priceTier: "AVOD",
        creatorName: show.webChannel?.name || show.network?.name || "Series Network",
        trailerUrl: streamPair.mp4,
        streamPair,
        episodes: [
          {
            id: `ep_tvm_${show.id}_1`,
            seasonNumber: 1,
            episodeNumber: 1,
            title: "Episode 1",
            synopsis: summaryClean.slice(0, 160),
            runtimeMinutes: Number(show.runtime || 45),
            streamUrl: streamPair.hls,
            fallbackMp4: streamPair.mp4,
            fileSizeMb: 580,
          },
        ],
        sourceProvider: "TVMAZE",
      });
      upsertImportedTitle(record);
      discovered.push(record);
    });
  }

  // Archive.org full movie matches
  if (settled[2]?.status === "fulfilled" && Array.isArray(settled[2].value?.response?.docs)) {
    const iaSearchDocs = settled[2].value.response.docs.slice(0, 4);
    const iaMetaResults = await Promise.allSettled(
      iaSearchDocs.map(async (doc, i) => {
        if (!doc?.identifier || !doc?.title) return null;
        const meta = await safeFetchJson(
          `https://archive.org/metadata/${encodeURIComponent(doc.identifier)}`,
          3500
        );
        const mp4File = (meta?.files || []).find((f) => /\.mp4$/i.test(f?.name || "") && Number(f?.size || 0) > 15_000_000);
        if (!mp4File) return null;
        const mins = parseArchiveRuntimeMinutes(mp4File.length, doc.runtime, 80);
        const hdUrl = `https://archive.org/download/${encodeURIComponent(doc.identifier)}/${encodeURIComponent(mp4File.name)}`;
        const posterImg = `https://archive.org/services/img/${encodeURIComponent(doc.identifier)}`;
        return buildMovieRecord({
          id: `mov_ia_${doc.identifier.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 36)}`,
          externalId: `archive_${doc.identifier}`,
          title: String(doc.title).trim(),
          tagline: `Full Feature Movie (${mins}m) · Direct Stream`,
          synopsis: String(doc.description || "Complete full-length feature film.").replace(/<[^>]+>/g, " ").trim().slice(0, 320),
          type: "MOVIE",
          genre: ["Classic", "Feature Film"],
          releaseYear: Number(doc.year) || 1965,
          runtimeMinutes: mins,
          qualityBadge: "Full Film HD",
          posterAsset: i % 2 === 0 ? "vault" : "crown",
          posterUrl: posterImg,
          backdropUrl: posterImg,
          priceTier: "FREE",
          creatorName: String(doc.creator || "Public Feature Archive"),
          trailerUrl: hdUrl,
          customStreamUrl: hdUrl,
          customFallbackMp4: hdUrl,
          isFullMovie: true,
          trendingRank: 40 + i,
          sourceProvider: "ARCHIVE_ORG",
        });
      })
    );
    const validIa = iaMetaResults.filter((r) => r.status === "fulfilled" && r.value).map((r) => r.value);
    if (validIa.length) {
      providersUsed.push("ARCHIVE_ORG");
      for (const rec of validIa) {
        upsertImportedTitle(rec);
        discovered.push(rec);
      }
    }
  }

  let nextIdx = 3;
  // TMDB Search matches
  if (tmdbKey) {
    const tmdbRes = settled[nextIdx++];
    if (tmdbRes?.status === "fulfilled" && Array.isArray(tmdbRes.value?.results)) {
      const list = tmdbRes.value.results.filter((r) => r.media_type === "movie" || r.media_type === "tv").slice(0, 5);
      if (list.length) providersUsed.push("TMDB");
      for (let i = 0; i < list.length; i++) {
        const m = list[i];
        const isTv = m.media_type === "tv";
        const streamPair = DEFAULT_ADAPTIVE_STREAMS[i % DEFAULT_ADAPTIVE_STREAMS.length];
        const extras = await fetchTmdbDetails(isTv ? "tv" : "movie", m.id, tmdbKey);
        const record = buildMovieRecord({
          id: `${isTv ? "ser" : "mov"}_tmdb_${m.id}`,
          externalId: `tmdb_${isTv ? "tv" : "m"}_${m.id}`,
          title: String(m.title || m.name || "Untitled"),
          tagline: `Live ${isTv ? "Series" : "Movie"} · Matched via TMDB`,
          synopsis: String(m.overview || "Feature synced from TMDB live search."),
          type: isTv ? "SERIES" : "MOVIE",
          releaseYear: Number(String(m.release_date || m.first_air_date || "2025").slice(0, 4)) || 2025,
          runtimeMinutes: extras.runtimeMinutes || (isTv ? 45 : 114),
          imdbScore: Number(Number(m.vote_average || 7.6).toFixed(1)),
          qualityBadge: "4K UHD",
          posterUrl: m.poster_path ? `https://image.tmdb.org/t/p/w500${m.poster_path}` : "",
          backdropUrl: m.backdrop_path ? `https://image.tmdb.org/t/p/w1280${m.backdrop_path}` : "",
          trendingRank: 45 + i,
          priceTier: "RENT_BUY",
          creatorName: extras.director || "TMDB Cinema Partner",
          trailerUrl: streamPair.mp4,
          youtubeTrailerUrl: extras.youtubeTrailerUrl,
          streamPair,
          xrayCast: extras.cast,
          sourceProvider: "TMDB",
        });
        upsertImportedTitle(record);
        discovered.push(record);
      }
    }
  }

  // OMDb Search matches
  if (omdbKey) {
    const omdbRes = settled[nextIdx++];
    if (omdbRes?.status === "fulfilled" && Array.isArray(omdbRes.value?.Search)) {
      const list = omdbRes.value.Search.slice(0, 4);
      if (list.length) providersUsed.push("OMDB");
      for (let i = 0; i < list.length; i++) {
        const o = list[i];
        const streamPair = DEFAULT_ADAPTIVE_STREAMS[i % DEFAULT_ADAPTIVE_STREAMS.length];
        const ytTrailer = ytKey && i === 0 ? await fetchYouTubeTrailer(o.Title, o.Year) : "";
        const record = buildMovieRecord({
          id: `mov_omdb_${o.imdbID}`,
          externalId: `omdb_${o.imdbID}`,
          title: String(o.Title),
          tagline: `IMDb Verified ${o.Type === "series" ? "Series" : "Feature Film"} (${o.Year})`,
          synopsis: `Live OMDb release (${o.Year}) available to preview and stream on AdSMovieHub.`,
          type: o.Type === "series" ? "SERIES" : "MOVIE",
          releaseYear: Number(String(o.Year || "2025").slice(0, 4)) || 2025,
          posterUrl: o.Poster && o.Poster !== "N/A" ? sanitizeSafeUrl(o.Poster) : "",
          trendingRank: 45 + i,
          priceTier: "FREE",
          creatorName: "OMDb Cinema Archive",
          trailerUrl: streamPair.mp4,
          youtubeTrailerUrl: ytTrailer,
          streamPair,
          sourceProvider: "OMDB",
        });
        upsertImportedTitle(record);
        discovered.push(record);
      }
    }
  }

  // YouTube Full Movie Search matches
  if (ytKey) {
    const ytRes = settled[nextIdx++];
    if (ytRes?.status === "fulfilled" && Array.isArray(ytRes.value?.items)) {
      const ytItems = ytRes.value.items.slice(0, 3);
      if (ytItems.length) providersUsed.push("YOUTUBE_FULL");
      ytItems.forEach((v, i) => {
        const videoId = v?.id?.videoId;
        const titleRaw = String(v?.snippet?.title || "").replace(/&#39;/g, "'").replace(/&amp;/g, "&").trim();
        if (!videoId || !titleRaw) return;
        const poster = v?.snippet?.thumbnails?.high?.url || v?.snippet?.thumbnails?.medium?.url || "";
        const streamPair = DEFAULT_ADAPTIVE_STREAMS[i % DEFAULT_ADAPTIVE_STREAMS.length];
        const record = buildMovieRecord({
          id: `mov_ytf_${videoId}`,
          externalId: `ytfull_${videoId}`,
          title: titleRaw.split("|")[0].trim() || titleRaw,
          tagline: "Full Movie Stream · Synced via APIs",
          synopsis: String(v?.snippet?.description || "Full movie matched via YouTube API.").slice(0, 300),
          type: "MOVIE",
          releaseYear: Number(String(v?.snippet?.publishedAt || "2026").slice(0, 4)) || 2026,
          runtimeMinutes: 95,
          qualityBadge: "Full Movie HD",
          posterAsset: "lagos",
          posterUrl: poster,
          backdropUrl: poster,
          priceTier: "FREE",
          creatorName: String(v?.snippet?.channelTitle || "YouTube Cinema"),
          trailerUrl: streamPair.mp4,
          youtubeTrailerUrl: `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?autoplay=1&rel=0`,
          streamPair,
          isFullMovie: true,
          trendingRank: 42 + i,
          sourceProvider: "YOUTUBE_FULL",
        });
        upsertImportedTitle(record);
        discovered.push(record);
      });
    }
  }

  movieHubStore.catalog = sortCatalogOriginalsFirst(movieHubStore.catalog);
  persistMovieHubNow();
  return { providersUsed, items: discovered };
}
