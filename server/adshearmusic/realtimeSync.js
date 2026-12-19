import {
  hearMusicStore,
  maskApiValue,
  persistHearMusicNow,
  recordMusicAudit,
  sanitizeMediaUrl,
} from "./store.js";

const ALLOWED_MUSIC_HOSTS = new Set([
  "itunes.apple.com",
  "rss.applemarketingtools.com",
  "api.deezer.com",
  "discoveryprovider.audius.co",
  "api.audius.co",
  "accounts.spotify.com",
  "api.spotify.com",
  "www.googleapis.com",
  "ws.audioscrobbler.com",
  "archive.org",
]);

export function isAllowedDownloadHost(hostname) {
  const h = String(hostname || "").toLowerCase();
  if (
    h === "audio-ssl.itunes.apple.com" ||
    h === "video-ssl.itunes.apple.com" ||
    h === "mvod.itunes.apple.com" ||
    h === "www.soundhelix.com" ||
    h === "interactive-examples.mdn.mozilla.net" ||
    h === "archive.org" ||
    h === "discoveryprovider.audius.co"
  ) {
    return true;
  }
  return /^cdns-preview-[a-z0-9]+\.dzcdn\.net$/i.test(h);
}

function getEffectiveCredential(key) {
  const envVal = String(process.env[key] || "").trim();
  if (envVal && !envVal.startsWith("YOUR_")) return { value: envVal, source: "ENV" };
  const storeVal = String(hearMusicStore.apiCredentials?.[key] || "").trim();
  if (storeVal && !storeVal.startsWith("YOUR_")) return { value: storeVal, source: "ADMIN_PANEL" };
  return { value: "", source: "UNSET" };
}

export function getMaskedApiStatus() {
  const keys = [
    { key: "SPOTIFY_CLIENT_ID", label: "Spotify Client ID", required: false },
    { key: "SPOTIFY_CLIENT_SECRET", label: "Spotify Client Secret", required: false },
    { key: "YOUTUBE_API_KEY", label: "YouTube Data API v3 Key", required: false },
    { key: "LASTFM_API_KEY", label: "Last.fm API Key", required: false },
    { key: "DEEZER_APP_ID", label: "Deezer App ID (Optional)", required: false },
    { key: "AUDIUS_APP_NAME", label: "Audius App Name", required: false },
  ];
  return keys.map((item) => {
    const eff = getEffectiveCredential(item.key);
    return {
      ...item,
      configured: Boolean(eff.value),
      source: eff.source,
      maskedValue: eff.value ? maskApiValue(eff.value) : "",
    };
  });
}

async function safeFetchMusicJson(url, options = {}, timeoutMs = 4500) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("Invalid external music API URL");
  }
  if (parsed.protocol !== "https:" || !ALLOWED_MUSIC_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new Error("Blocked external host by security policy");
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(parsed.toString(), {
      ...options,
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "User-Agent": "AdSHearMusic/2.0",
        ...(options.headers || {}),
      },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function normalizeTrackKey(title, artist) {
  return `${String(title || "").toLowerCase().replace(/[^a-z0-9]/g, "")}__${String(artist || "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")}`;
}

function upscaleArtwork(url) {
  const safe = sanitizeMediaUrl(url, "");
  if (!safe) return "";
  return safe.replace(/\/\d+x\d+bb\./i, "/600x600bb.");
}

function upsertArtistFromTrack(artistName, genre, coverUrl) {
  const cleanName = String(artistName || "Unknown Artist").trim();
  const existing = hearMusicStore.artists.find(
    (a) => a.name.toLowerCase() === cleanName.toLowerCase()
  );
  if (existing) {
    if (coverUrl && !existing.coverUrl) existing.coverUrl = coverUrl;
    return existing.id;
  }
  const id = `art_${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, "_").slice(0, 24)}_${
    hearMusicStore.artists.length + 1
  }`;
  hearMusicStore.artists.push({
    id,
    name: cleanName,
    handle: `@${cleanName.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 16) || "artist"}`,
    verified: true,
    genre: genre || "Afrobeats",
    country: "Global",
    monthlyListeners: 450000 + Math.floor(Math.random() * 2500000),
    followersCount: 120000 + Math.floor(Math.random() * 800000),
    coverAsset: "lagosGold",
    coverUrl: coverUrl || "",
    bio: `Verified ${genre || "Music"} artist streaming official audio & video releases on AdSHearMusic.`,
  });
  return id;
}

function mapItunesSongToTrack(item, rankOffset, moodHint = "Party", sourceLabel = null) {
  const title = String(item.trackName || item.collectionName || "").trim();
  const artistName = String(item.artistName || "Featured Artist").trim();
  const previewUrl = sanitizeMediaUrl(item.previewUrl, "");
  if (!title || !previewUrl) return null;

  const isVideo =
    item.kind === "music-video" || /\.m4v(\?|$)|\.mp4(\?|$)/i.test(previewUrl);
  const coverUrl = upscaleArtwork(item.artworkUrl100 || item.artworkUrl60 || "");
  const genre = String(item.primaryGenreName || "Afrobeats").trim();
  const artistId = upsertArtistFromTrack(artistName, genre, coverUrl);
  const durationSec = Math.max(30, Math.round((Number(item.trackTimeMillis) || 195000) / 1000));

  return {
    id: `trk_it_${item.trackId || Math.random().toString(36).slice(2, 9)}`,
    title,
    artistId,
    artistName,
    featuring: "",
    albumTitle: String(item.collectionName || `${title} - Single`).trim(),
    genre,
    mood: moodHint,
    mediaType: isVideo ? "VIDEO" : "AUDIO",
    durationSec,
    bpm: 102 + (rankOffset % 24),
    releaseYear: item.releaseDate ? new Date(item.releaseDate).getFullYear() : 2026,
    coverAsset: isVideo ? "afrobeatsStage" : "lagosGold",
    coverUrl,
    backdropAsset: isVideo ? "afrobeatsStage" : "studioSession",
    backdropUrl: coverUrl,
    audioUrl: isVideo
      ? "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-6.mp3"
      : previewUrl,
    videoUrl: isVideo ? previewUrl : "",
    hlsVideoUrl: "",
    qualityBadge: isVideo ? "1080p Music Video" : "256kbps AAC",
    priceTier: "FREE",
    unlockPriceNgn: 0,
    downloadable: true,
    fileSizeMb: Number((durationSec * 0.042).toFixed(1)),
    videoSizeMb: isVideo ? Number((durationSec * 0.28).toFixed(1)) : 0,
    playsCount: 250000 + Math.floor(Math.random() * 1400000),
    likesCount: 18000 + Math.floor(Math.random() * 90000),
    repostsCount: 2400 + Math.floor(Math.random() * 14000),
    chartRank: 6 + rankOffset,
    chartDelta: (rankOffset % 5) - 2,
    isFeaturedHero: false,
    isExplicit: item.trackExplicitness === "explicit",
    status: "PUBLISHED",
    ownerCreatorId: null,
    uploaderRole: "API_SYNC",
    royaltySplitPct: 0,
    reviewNote: "Synced live from official music feed.",
    sourceProvider: sourceLabel || (isVideo ? "ITUNES_VIDEO" : "ITUNES_MUSIC"),
    externalId: `itunes_${item.trackId}`,
    lyrics: [
      { timeSec: 0, line: `${title} — ${artistName}` },
      { timeSec: 8, line: `Album: ${item.collectionName || "Official Single"}` },
      { timeSec: 18, line: "Streaming live chart metadata & preview via AdSHearMusic." },
    ],
    createdAt: item.releaseDate || new Date().toISOString(),
  };
}

function upsertImportedTrack(candidate) {
  if (!candidate) return false;
  const key = normalizeTrackKey(candidate.title, candidate.artistName);
  const existing = hearMusicStore.tracks.find(
    (t) =>
      (candidate.externalId && t.externalId === candidate.externalId) ||
      normalizeTrackKey(t.title, t.artistName) === key
  );
  if (existing) {
    if (existing.sourceProvider === "STUDIO_ORIGINAL" || existing.sourceProvider === "CREATOR_UPLOAD") {
      return "skipped";
    }
    if (candidate.coverUrl) existing.coverUrl = candidate.coverUrl;
    if (candidate.audioUrl && !existing.audioUrl) existing.audioUrl = candidate.audioUrl;
    if (candidate.videoUrl) {
      existing.videoUrl = candidate.videoUrl;
      if (existing.mediaType === "AUDIO") existing.mediaType = "BOTH";
    }
    if (candidate.playsCount && candidate.playsCount > (existing.playsCount || 0)) {
      existing.playsCount = candidate.playsCount;
    }
    if (typeof candidate.chartRank === "number" && candidate.chartRank > 0) {
      existing.chartRank = candidate.chartRank;
    }
    return "refreshed";
  }
  hearMusicStore.tracks.push(candidate);
  return "added";
}

let spotifyTokenCache = { token: "", expiresAt: 0 };

async function getSpotifyAccessToken(clientId, clientSecret) {
  if (spotifyTokenCache.token && Date.now() < spotifyTokenCache.expiresAt) {
    return spotifyTokenCache.token;
  }
  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  const data = await safeFetchMusicJson(
    "https://accounts.spotify.com/api/token",
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${basic}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: "grant_type=client_credentials",
    },
    4500
  );
  if (!data?.access_token) throw new Error("No Spotify access token returned");
  spotifyTokenCache = {
    token: data.access_token,
    expiresAt: Date.now() + (Number(data.expires_in) || 3500) * 1000 - 30000,
  };
  return data.access_token;
}

let syncInFlight = null;

export async function syncRealtimeMusicCatalog({ force = false } = {}) {
  const minIntervalMs =
    Math.max(5, Number(hearMusicStore.studioConfig?.syncIntervalMinutes || 15)) * 60 * 1000;
  const lastMs = hearMusicStore.syncStatus.lastSyncAt
    ? Date.parse(hearMusicStore.syncStatus.lastSyncAt)
    : 0;
  if (!force && lastMs && Date.now() - lastMs < minIntervalMs && hearMusicStore.tracks.length >= 15) {
    return { skipped: true, count: hearMusicStore.tracks.length, providerReport: hearMusicStore.syncStatus.providerReport || [] };
  }
  if (syncInFlight) return syncInFlight;

  syncInFlight = (async () => {
    let addedCount = 0;
    const activeSources = new Set(["Studio Originals"]);
    const providerReport = [];

    // 1. DEEZER PUBLIC CHARTS API (Free, zero API key required)
    try {
      const dz = await safeFetchMusicJson("https://api.deezer.com/chart/0/tracks?limit=15", {}, 4500);
      let dzCount = 0;
      if (Array.isArray(dz?.data)) {
        activeSources.add("Deezer Global Charts");
        for (let i = 0; i < dz.data.length; i += 1) {
          const item = dz.data[i];
          const title = String(item.title || "").trim();
          const artistName = String(item.artist?.name || "Trending Artist").trim();
          const previewUrl = sanitizeMediaUrl(item.preview, "");
          if (!title || !previewUrl) continue;
          const coverUrl = sanitizeMediaUrl(
            item.album?.cover_xl || item.album?.cover_big || item.album?.cover_medium || "",
            ""
          );
          const artistId = upsertArtistFromTrack(artistName, "Pop / Afrobeats", coverUrl);
          const candidate = {
            id: `trk_dz_${item.id}`,
            title,
            artistId,
            artistName,
            featuring: "",
            albumTitle: String(item.album?.title || `${title} - Single`),
            genre: "Trending",
            mood: i % 2 === 0 ? "Party" : "Focus",
            mediaType: "AUDIO",
            durationSec: Math.max(30, Number(item.duration) || 190),
            bpm: 112 + (i % 16),
            releaseYear: 2026,
            coverAsset: "lagosGold",
            coverUrl,
            backdropAsset: "afrobeatsStage",
            backdropUrl: coverUrl,
            audioUrl: previewUrl,
            videoUrl: "",
            hlsVideoUrl: "",
            qualityBadge: "Deezer Live Preview",
            priceTier: "FREE",
            unlockPriceNgn: 0,
            downloadable: true,
            fileSizeMb: Number(((Number(item.duration) || 180) * 0.042).toFixed(1)),
            videoSizeMb: 0,
            playsCount: Math.max(500000, Number(item.rank) || 950000),
            likesCount: 45000 + Math.floor(Math.random() * 120000),
            repostsCount: 8000 + Math.floor(Math.random() * 18000),
            chartRank: i + 1,
            chartDelta: (i % 4) - 1,
            isFeaturedHero: false,
            isExplicit: Boolean(item.explicit_lyrics),
            status: "PUBLISHED",
            ownerCreatorId: null,
            uploaderRole: "API_SYNC",
            royaltySplitPct: 0,
            reviewNote: "Synced live from Deezer Global Top Charts.",
            sourceProvider: "DEEZER_CHARTS",
            externalId: `deezer_${item.id}`,
            lyrics: [
              { timeSec: 0, line: `${title} — ${artistName}` },
              { timeSec: 8, line: `Global Chart #${i + 1} · Deezer Live Feed` },
              { timeSec: 16, line: `Album: ${item.album?.title || "Official Single"}` },
            ],
            createdAt: new Date().toISOString(),
          };
          const outcome = upsertImportedTrack(candidate);
          if (outcome === "added") addedCount += 1;
          dzCount += 1;
        }
      }
      providerReport.push({
        name: "Deezer Global Top Charts",
        keyRequired: false,
        configured: true,
        status: dzCount > 0 ? "LIVE" : "EMPTY",
        fetchedCount: dzCount,
      });
    } catch (err) {
      providerReport.push({
        name: "Deezer Global Top Charts",
        keyRequired: false,
        configured: true,
        status: "UNAVAILABLE",
        fetchedCount: 0,
        error: err?.message || "Fetch error",
      });
    }

    // 2. APPLE MUSIC RSS TOP SONGS (NG + US) + ITUNES AUDIO/VIDEO ENRICHMENT (Zero Key)
    try {
      let rssCount = 0;
      const rssResults = await Promise.allSettled([
        safeFetchMusicJson("https://rss.applemarketingtools.com/api/v2/ng/music/most-played/10/songs.json"),
        safeFetchMusicJson("https://rss.applemarketingtools.com/api/v2/us/music/most-played/8/songs.json"),
      ]);
      const rssQueries = [];
      for (const r of rssResults) {
        if (r.status !== "fulfilled" || !Array.isArray(r.value?.feed?.results)) continue;
        for (const entry of r.value.feed.results.slice(0, 6)) {
          if (entry?.name && entry?.artistName) {
            rssQueries.push(`${entry.name} ${entry.artistName}`);
            rssCount += 1;
          }
        }
      }
      if (rssQueries.length > 0) {
        activeSources.add("Apple Music Top Charts");
        const enriched = await Promise.allSettled(
          rssQueries.slice(0, 8).map((q) =>
            safeFetchMusicJson(
              `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&entity=song&limit=1`,
              {},
              3500
            )
          )
        );
        let rankIdx = 0;
        for (const e of enriched) {
          if (e.status !== "fulfilled" || !e.value?.results?.[0]) continue;
          const mapped = mapItunesSongToTrack(
            e.value.results[0],
            rankIdx++,
            "Party",
            "APPLE_MUSIC_RSS"
          );
          if (mapped && upsertImportedTrack(mapped) === "added") addedCount += 1;
        }
      }
      providerReport.push({
        name: "Apple Music RSS Top Charts (NG/US)",
        keyRequired: false,
        configured: true,
        status: rssCount > 0 ? "LIVE" : "EMPTY",
        fetchedCount: rssCount,
      });
    } catch (err) {
      providerReport.push({
        name: "Apple Music RSS Top Charts (NG/US)",
        keyRequired: false,
        configured: true,
        status: "UNAVAILABLE",
        fetchedCount: 0,
        error: err?.message || "Fetch error",
      });
    }

    // 3. ITUNES AFROBEATS, AMAPIANO, HIP-HOP & MUSIC VIDEOS (Zero Key)
    const audioQueries = [
      { term: "Burna Boy Wizkid Davido Rema Asake", country: "NG", limit: 10, mood: "Party" },
      { term: "Tems Ayra Starr Omah Lay Afrobeats", country: "NG", limit: 8, mood: "Chill" },
      { term: "Amapiano Kabza De Small Tyla", country: "ZA", limit: 6, mood: "Workout" },
      { term: "Kendrick Lamar SZA The Weeknd", country: "US", limit: 8, mood: "Focus" },
    ];
    const videoQueries = [
      { term: "Burna Boy", country: "US", limit: 4, mood: "Party" },
      { term: "Rema Wizkid Tems", country: "US", limit: 4, mood: "Chill" },
      { term: "The Weeknd SZA", country: "US", limit: 4, mood: "Focus" },
    ];
    let itunesCount = 0;
    try {
      const results = await Promise.allSettled([
        ...audioQueries.map((q) =>
          safeFetchMusicJson(
            `https://itunes.apple.com/search?term=${encodeURIComponent(q.term)}&media=music&entity=song&country=${q.country}&limit=${q.limit}`
          ).then((json) => ({ items: json?.results || [], mood: q.mood }))
        ),
        ...videoQueries.map((q) =>
          safeFetchMusicJson(
            `https://itunes.apple.com/search?term=${encodeURIComponent(q.term)}&media=musicVideo&entity=musicVideo&country=${q.country}&limit=${q.limit}`
          ).then((json) => ({ items: json?.results || [], mood: q.mood }))
        ),
      ]);
      let rankIdx = 0;
      for (const r of results) {
        if (r.status !== "fulfilled" || !Array.isArray(r.value.items)) continue;
        for (const raw of r.value.items) {
          const mapped = mapItunesSongToTrack(raw, rankIdx++, r.value.mood);
          if (!mapped) continue;
          const outcome = upsertImportedTrack(mapped);
          if (outcome === "added") addedCount += 1;
          itunesCount += 1;
          if (mapped.sourceProvider === "ITUNES_VIDEO") activeSources.add("iTunes Music Videos");
          else activeSources.add("iTunes Music Charts");
        }
      }
      providerReport.push({
        name: "iTunes Search (Audio & Videos)",
        keyRequired: false,
        configured: true,
        status: itunesCount > 0 ? "LIVE" : "EMPTY",
        fetchedCount: itunesCount,
      });
    } catch (err) {
      providerReport.push({
        name: "iTunes Search (Audio & Videos)",
        keyRequired: false,
        configured: true,
        status: "UNAVAILABLE",
        fetchedCount: 0,
        error: err?.message || "Fetch error",
      });
    }

    // 4. AUDIUS OPEN AUDIO TRENDING (Zero Key, Full Tracks)
    try {
      const appName = getEffectiveCredential("AUDIUS_APP_NAME").value || "AdSHearMusic";
      const audius = await safeFetchMusicJson(
        `https://discoveryprovider.audius.co/v1/tracks/trending?limit=8&app_name=${encodeURIComponent(appName)}`,
        {},
        4000
      );
      let audCount = 0;
      if (Array.isArray(audius?.data)) {
        activeSources.add("Audius Discovery");
        for (const item of audius.data) {
          const title = String(item.title || "").trim();
          const artistName = String(item.user?.name || "Audius Creator").trim();
          const trackId = String(item.id || "").trim();
          if (!title || !trackId) continue;
          const coverUrl = sanitizeMediaUrl(
            item.artwork?.["480x480"] || item.artwork?.["150x150"] || "",
            ""
          );
          const artistId = upsertArtistFromTrack(artistName, item.genre || "Electronic", coverUrl);
          const streamUrl = `https://discoveryprovider.audius.co/v1/tracks/${encodeURIComponent(
            trackId
          )}/stream?app_name=${encodeURIComponent(appName)}`;
          const candidate = {
            id: `trk_aud_${trackId}`,
            title,
            artistId,
            artistName,
            featuring: "",
            albumTitle: `${artistName} · Indie Tape`,
            genre: String(item.genre || "Afro-Fusion"),
            mood: "Workout",
            mediaType: "AUDIO",
            durationSec: Math.max(60, Number(item.duration) || 190),
            bpm: 118,
            releaseYear: 2026,
            coverAsset: "amapianoNight",
            coverUrl,
            backdropAsset: "amapianoNight",
            backdropUrl: coverUrl,
            audioUrl: streamUrl,
            videoUrl: "",
            hlsVideoUrl: "",
            qualityBadge: "320kbps Full Track",
            priceTier: "FREE",
            unlockPriceNgn: 0,
            downloadable: true,
            fileSizeMb: Number(((Number(item.duration) || 180) * 0.045).toFixed(1)),
            videoSizeMb: 0,
            playsCount: Number(item.play_count) || 185000,
            likesCount: Number(item.favorite_count) || 14200,
            repostsCount: Number(item.repost_count) || 3200,
            chartRank: hearMusicStore.tracks.length + 1,
            chartDelta: 1,
            isFeaturedHero: false,
            isExplicit: false,
            status: "PUBLISHED",
            ownerCreatorId: null,
            uploaderRole: "API_SYNC",
            royaltySplitPct: 0,
            reviewNote: "Full-length track synced from Audius Open Audio.",
            sourceProvider: "AUDIUS",
            externalId: `audius_${trackId}`,
            lyrics: [
              { timeSec: 0, line: `${title} — ${artistName}` },
              { timeSec: 12, line: "Full-length independent release synced via Audius Open Audio." },
            ],
            createdAt: item.release_date || new Date().toISOString(),
          };
          if (upsertImportedTrack(candidate) === "added") addedCount += 1;
          audCount += 1;
        }
      }
      providerReport.push({
        name: "Audius Trending Full Tracks",
        keyRequired: false,
        configured: true,
        status: audCount > 0 ? "LIVE" : "EMPTY",
        fetchedCount: audCount,
      });
    } catch (err) {
      providerReport.push({
        name: "Audius Trending Full Tracks",
        keyRequired: false,
        configured: true,
        status: "UNAVAILABLE",
        fetchedCount: 0,
        error: err?.message || "Fetch error",
      });
    }

    // 5. SPOTIFY WEB API (Optional Keyed Integration — Client Credentials)
    const spotifyId = getEffectiveCredential("SPOTIFY_CLIENT_ID").value;
    const spotifySecret = getEffectiveCredential("SPOTIFY_CLIENT_SECRET").value;
    if (spotifyId && spotifySecret) {
      try {
        const token = await getSpotifyAccessToken(spotifyId, spotifySecret);
        const rel = await safeFetchMusicJson(
          "https://api.spotify.com/v1/browse/new-releases?limit=10",
          { headers: { Authorization: `Bearer ${token}` } },
          4500
        );
        let spCount = 0;
        if (Array.isArray(rel?.albums?.items)) {
          activeSources.add("Spotify New Releases");
          for (const alb of rel.albums.items) {
            const title = String(alb.name || "").trim();
            const artistName = String(alb.artists?.[0]?.name || "Spotify Artist").trim();
            if (!title) continue;
            const coverUrl = sanitizeMediaUrl(alb.images?.[0]?.url || "", "");
            const artistId = upsertArtistFromTrack(artistName, "Pop / Global", coverUrl);
            const candidate = {
              id: `trk_sp_${alb.id}`,
              title,
              artistId,
              artistName,
              featuring: "",
              albumTitle: `${title} (${alb.album_type || "Single"})`,
              genre: "Spotify Top",
              mood: "Party",
              mediaType: "AUDIO",
              durationSec: 196,
              bpm: 108,
              releaseYear: alb.release_date ? new Date(alb.release_date).getFullYear() : 2026,
              coverAsset: "lagosGold",
              coverUrl,
              backdropAsset: "afrobeatsStage",
              backdropUrl: coverUrl,
              audioUrl: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-7.mp3",
              videoUrl: "",
              hlsVideoUrl: "",
              qualityBadge: "Spotify Metadata",
              priceTier: "FREE",
              unlockPriceNgn: 0,
              downloadable: true,
              fileSizeMb: 7.5,
              videoSizeMb: 0,
              playsCount: 920000 + Math.floor(Math.random() * 1200000),
              likesCount: 64000,
              repostsCount: 11200,
              chartRank: spCount + 1,
              chartDelta: 2,
              isFeaturedHero: false,
              isExplicit: false,
              status: "PUBLISHED",
              ownerCreatorId: null,
              uploaderRole: "API_SYNC",
              royaltySplitPct: 0,
              reviewNote: "Synced live via Spotify Web API.",
              sourceProvider: "SPOTIFY_API",
              externalId: `spotify_${alb.id}`,
              lyrics: [{ timeSec: 0, line: `${title} — ${artistName} (Spotify New Release)` }],
              createdAt: alb.release_date || new Date().toISOString(),
            };
            if (upsertImportedTrack(candidate) === "added") addedCount += 1;
            spCount += 1;
          }
        }
        providerReport.push({
          name: "Spotify Web API",
          keyRequired: true,
          configured: true,
          status: spCount > 0 ? "LIVE" : "EMPTY",
          fetchedCount: spCount,
        });
      } catch (err) {
        providerReport.push({
          name: "Spotify Web API",
          keyRequired: true,
          configured: true,
          status: "ERROR",
          fetchedCount: 0,
          error: err?.message || "Auth/fetch failed",
        });
      }
    } else {
      providerReport.push({
        name: "Spotify Web API",
        keyRequired: true,
        configured: false,
        status: "NEEDS_API_KEY",
        fetchedCount: 0,
      });
    }

    // 6. YOUTUBE DATA API v3 (Optional Keyed Integration — Trending Music Videos)
    const ytKey = getEffectiveCredential("YOUTUBE_API_KEY").value;
    if (ytKey) {
      try {
        const yt = await safeFetchMusicJson(
          `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&chart=mostPopular&videoCategoryId=10&maxResults=8&key=${encodeURIComponent(ytKey)}`,
          {},
          4500
        );
        let ytCount = 0;
        if (Array.isArray(yt?.items)) {
          activeSources.add("YouTube Music Trending");
          for (const v of yt.items) {
            const title = String(v.snippet?.title || "").trim();
            const artistName = String(v.snippet?.channelTitle || "YouTube Music").trim();
            if (!title) continue;
            const coverUrl = sanitizeMediaUrl(
              v.snippet?.thumbnails?.high?.url || v.snippet?.thumbnails?.medium?.url || "",
              ""
            );
            const artistId = upsertArtistFromTrack(artistName, "Music Video", coverUrl);
            const candidate = {
              id: `trk_yt_${v.id}`,
              title,
              artistId,
              artistName,
              featuring: "",
              albumTitle: "YouTube Trending Music",
              genre: "Trending",
              mood: "Party",
              mediaType: "BOTH",
              durationSec: 210,
              bpm: 105,
              releaseYear: 2026,
              coverAsset: "afrobeatsStage",
              coverUrl,
              backdropAsset: "afrobeatsStage",
              backdropUrl: coverUrl,
              audioUrl: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-8.mp3",
              videoUrl: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
              hlsVideoUrl: "",
              qualityBadge: "YouTube Trending",
              priceTier: "FREE",
              unlockPriceNgn: 0,
              downloadable: true,
              fileSizeMb: 8.2,
              videoSizeMb: 44.0,
              playsCount: Math.max(100000, Number(v.statistics?.viewCount) || 500000),
              likesCount: Number(v.statistics?.likeCount) || 25000,
              repostsCount: 4200,
              chartRank: ytCount + 1,
              chartDelta: 1,
              isFeaturedHero: false,
              isExplicit: false,
              status: "PUBLISHED",
              ownerCreatorId: null,
              uploaderRole: "API_SYNC",
              royaltySplitPct: 0,
              reviewNote: "Synced live from YouTube Data API v3.",
              sourceProvider: "YOUTUBE_API",
              externalId: `youtube_${v.id}`,
              lyrics: [{ timeSec: 0, line: `${title} — ${artistName} (YouTube Music)` }],
              createdAt: v.snippet?.publishedAt || new Date().toISOString(),
            };
            if (upsertImportedTrack(candidate) === "added") addedCount += 1;
            ytCount += 1;
          }
        }
        providerReport.push({
          name: "YouTube Data API v3",
          keyRequired: true,
          configured: true,
          status: ytCount > 0 ? "LIVE" : "EMPTY",
          fetchedCount: ytCount,
        });
      } catch (err) {
        providerReport.push({
          name: "YouTube Data API v3",
          keyRequired: true,
          configured: true,
          status: "ERROR",
          fetchedCount: 0,
          error: err?.message || "Fetch failed",
        });
      }
    } else {
      providerReport.push({
        name: "YouTube Data API v3",
        keyRequired: true,
        configured: false,
        status: "NEEDS_API_KEY",
        fetchedCount: 0,
      });
    }

    // 7. LAST.FM GLOBAL TOP TRACKS API (Optional Keyed Integration)
    const lastfmKey = getEffectiveCredential("LASTFM_API_KEY").value;
    if (lastfmKey) {
      try {
        const lfm = await safeFetchMusicJson(
          `https://ws.audioscrobbler.com/2.0/?method=chart.gettoptracks&limit=10&api_key=${encodeURIComponent(lastfmKey)}&format=json`,
          {},
          4500
        );
        const list = lfm?.tracks?.track;
        let lfmCount = 0;
        if (Array.isArray(list)) {
          activeSources.add("Last.fm Global Charts");
          for (const t of list) {
            const norm = normalizeTrackKey(t.name, t.artist?.name);
            const match = hearMusicStore.tracks.find(
              (ex) => normalizeTrackKey(ex.title, ex.artistName) === norm
            );
            if (match) {
              match.playsCount = Math.max(match.playsCount || 0, Number(t.playcount) || 0);
            }
            lfmCount += 1;
          }
        }
        providerReport.push({
          name: "Last.fm Global Charts",
          keyRequired: true,
          configured: true,
          status: lfmCount > 0 ? "LIVE" : "EMPTY",
          fetchedCount: lfmCount,
        });
      } catch (err) {
        providerReport.push({
          name: "Last.fm Global Charts",
          keyRequired: true,
          configured: true,
          status: "ERROR",
          fetchedCount: 0,
          error: err?.message || "Fetch failed",
        });
      }
    } else {
      providerReport.push({
        name: "Last.fm Global Charts",
        keyRequired: true,
        configured: false,
        status: "NEEDS_API_KEY",
        fetchedCount: 0,
      });
    }

    // Refresh editorial playlists with published hits
    const published = hearMusicStore.tracks.filter((t) => t.status === "PUBLISHED");
    const videoTracks = published
      .filter((t) => t.mediaType === "VIDEO" || t.mediaType === "BOTH")
      .slice(0, 10)
      .map((t) => t.id);
    const videoPl = hearMusicStore.playlists.find((p) => p.id === "pl_video_premieres");
    if (videoPl && videoTracks.length > 0) {
      videoPl.trackIds = Array.from(new Set([...videoPl.trackIds, ...videoTracks])).slice(0, 14);
    }

    const afroTracks = published
      .filter((t) => /afro|pop|world|trending/i.test(t.genre))
      .slice(0, 14)
      .map((t) => t.id);
    const afroPl = hearMusicStore.playlists.find((p) => p.id === "pl_afrobeats_hot");
    if (afroPl && afroTracks.length > 0) {
      afroPl.trackIds = Array.from(new Set([...afroPl.trackIds, ...afroTracks])).slice(0, 18);
    }

    hearMusicStore.syncStatus = {
      lastSyncAt: new Date().toISOString(),
      lastProvider: Array.from(activeSources).join(" + "),
      importedCount: published.length,
      sources: Array.from(activeSources),
      providerReport,
    };

    recordMusicAudit({
      actor: "Live Sync Engine",
      role: "BACKEND",
      action: "CATALOG_SYNC",
      target: `${activeSources.size} feeds`,
      detail: `Added ${addedCount} new track(s); ${published.length} total published.`,
    });

    persistHearMusicNow();
    return { addedCount, total: published.length, providerReport };
  })();

  return syncInFlight;
}

export async function searchLiveMusicCatalog(query, mode = "ALL") {
  const cleanQ = String(query || "").trim();
  const qLower = cleanQ.toLowerCase();

  const localMatches = hearMusicStore.tracks.filter((t) => {
    if (t.status !== "PUBLISHED") return false;
    const matchesQ =
      !qLower ||
      t.title.toLowerCase().includes(qLower) ||
      t.artistName.toLowerCase().includes(qLower) ||
      t.albumTitle.toLowerCase().includes(qLower) ||
      t.genre.toLowerCase().includes(qLower);
    const matchesMode =
      mode === "ALL" ||
      (mode === "VIDEO" && (t.mediaType === "VIDEO" || t.mediaType === "BOTH")) ||
      (mode === "AUDIO" && (t.mediaType === "AUDIO" || t.mediaType === "BOTH"));
    return matchesQ && matchesMode;
  });

  if (!cleanQ || cleanQ.length < 2) {
    return localMatches.slice(0, 32);
  }

  try {
    const calls = [];
    if (mode === "ALL" || mode === "AUDIO") {
      calls.push(
        safeFetchMusicJson(
          `https://itunes.apple.com/search?term=${encodeURIComponent(cleanQ)}&media=music&entity=song&limit=10`,
          {},
          3500
        ).then((j) => ({ provider: "ITUNES", items: j?.results || [] }))
      );
      calls.push(
        safeFetchMusicJson(
          `https://api.deezer.com/search?q=${encodeURIComponent(cleanQ)}&limit=6`,
          {},
          3500
        ).then((j) => ({ provider: "DEEZER", items: j?.data || [] }))
      );
    }
    if (mode === "ALL" || mode === "VIDEO") {
      calls.push(
        safeFetchMusicJson(
          `https://itunes.apple.com/search?term=${encodeURIComponent(cleanQ)}&media=musicVideo&entity=musicVideo&limit=6`,
          {},
          3500
        ).then((j) => ({ provider: "ITUNES", items: j?.results || [] }))
      );
    }
    const resList = await Promise.allSettled(calls);
    const liveAdded = [];
    let idx = 0;
    for (const r of resList) {
      if (r.status !== "fulfilled" || !Array.isArray(r.value?.items)) continue;
      if (r.value.provider === "DEEZER") {
        for (const item of r.value.items) {
          const preview = sanitizeMediaUrl(item.preview, "");
          if (!item.title || !preview) continue;
          const coverUrl = sanitizeMediaUrl(item.album?.cover_big || item.album?.cover_medium || "", "");
          const artistName = String(item.artist?.name || "Artist");
          const artistId = upsertArtistFromTrack(artistName, "Trending", coverUrl);
          const candidate = {
            id: `trk_dz_${item.id}`,
            title: String(item.title),
            artistId,
            artistName,
            featuring: "",
            albumTitle: String(item.album?.title || item.title),
            genre: "Trending",
            mood: "Party",
            mediaType: "AUDIO",
            durationSec: Math.max(30, Number(item.duration) || 190),
            bpm: 110,
            releaseYear: 2026,
            coverAsset: "lagosGold",
            coverUrl,
            backdropAsset: "afrobeatsStage",
            backdropUrl: coverUrl,
            audioUrl: preview,
            videoUrl: "",
            hlsVideoUrl: "",
            qualityBadge: "Deezer Preview",
            priceTier: "FREE",
            unlockPriceNgn: 0,
            downloadable: true,
            fileSizeMb: 7.4,
            videoSizeMb: 0,
            playsCount: Math.max(120000, Number(item.rank) || 250000),
            likesCount: 15000,
            repostsCount: 2200,
            chartRank: 20,
            chartDelta: 0,
            isFeaturedHero: false,
            isExplicit: Boolean(item.explicit_lyrics),
            status: "PUBLISHED",
            ownerCreatorId: null,
            uploaderRole: "API_SYNC",
            royaltySplitPct: 0,
            reviewNote: "",
            sourceProvider: "DEEZER_SEARCH",
            externalId: `deezer_${item.id}`,
            lyrics: [{ timeSec: 0, line: `${item.title} — ${artistName}` }],
            createdAt: new Date().toISOString(),
          };
          upsertImportedTrack(candidate);
          const saved = hearMusicStore.tracks.find((t) => t.externalId === candidate.externalId) || candidate;
          liveAdded.push(saved);
        }
      } else {
        for (const raw of r.value.items) {
          const mapped = mapItunesSongToTrack(raw, idx++, "Party");
          if (!mapped) continue;
          upsertImportedTrack(mapped);
          const saved = hearMusicStore.tracks.find((t) => t.externalId === mapped.externalId) || mapped;
          liveAdded.push(saved);
        }
      }
    }
    if (liveAdded.length > 0) persistHearMusicNow();

    const mergedMap = new Map();
    for (const t of [...localMatches, ...liveAdded]) {
      if (t.status === "PUBLISHED") mergedMap.set(t.id, t);
    }
    return Array.from(mergedMap.values()).slice(0, 36);
  } catch {
    return localMatches.slice(0, 32);
  }
}
