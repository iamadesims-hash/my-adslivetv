import express from "express";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import {
  CREATOR_ROLES,
  UPLOADS_DIR,
  hearMusicStore,
  persistHearMusicNow,
  recordMusicAudit,
  resolveSafeUploadPath,
  sanitizeMediaUrl,
  schedulePersistHearMusic,
} from "./store.js";
import {
  getMaskedApiStatus,
  isAllowedDownloadHost,
  searchLiveMusicCatalog,
  syncRealtimeMusicCatalog,
} from "./realtimeSync.js";
import { awardExpressEarning } from "../earnings-express/engine.js";
import {
  extractBearerOrAdminToken,
  getWallet,
  hashPassword,
  isAuthorizedAdminToken,
  persistNow as persistAdSGamOnNow,
  pushNotification,
  recordWalletTransaction,
  resolveVerifiedActorUser,
  verifyPassword,
} from "../adsgamon/store.js";
import { creatorSessions } from "./store.js";

let musicSyncBooted = false;

const ALLOWED_BINARY_UPLOADS = new Map([
  ["audio/mpeg", { ext: ".mp3", kind: "AUDIO" }],
  ["audio/mp3", { ext: ".mp3", kind: "AUDIO" }],
  ["audio/mp4", { ext: ".m4a", kind: "AUDIO" }],
  ["audio/x-m4a", { ext: ".m4a", kind: "AUDIO" }],
  ["audio/aac", { ext: ".m4a", kind: "AUDIO" }],
  ["audio/wav", { ext: ".wav", kind: "AUDIO" }],
  ["audio/x-wav", { ext: ".wav", kind: "AUDIO" }],
  ["audio/flac", { ext: ".flac", kind: "AUDIO" }],
  ["audio/x-flac", { ext: ".flac", kind: "AUDIO" }],
  ["audio/ogg", { ext: ".ogg", kind: "AUDIO" }],
  ["video/mp4", { ext: ".mp4", kind: "VIDEO" }],
  ["video/webm", { ext: ".webm", kind: "VIDEO" }],
  ["image/jpeg", { ext: ".jpg", kind: "IMAGE" }],
  ["image/jpg", { ext: ".jpg", kind: "IMAGE" }],
  ["image/png", { ext: ".png", kind: "IMAGE" }],
  ["image/webp", { ext: ".webp", kind: "IMAGE" }],
]);

const EXT_TO_CONTENT_TYPE = {
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".wav": "audio/wav",
  ".flac": "audio/flac",
  ".ogg": "audio/ogg",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

const API_CREDENTIAL_KEYS = [
  "SPOTIFY_CLIENT_ID",
  "SPOTIFY_CLIENT_SECRET",
  "YOUTUBE_API_KEY",
  "LASTFM_API_KEY",
  "DEEZER_APP_ID",
  "AUDIUS_APP_NAME",
];

function serializeCreator(creator) {
  if (!creator) return null;
  const { passwordHash: _omit, ...safe } = creator;
  return safe;
}

function parseLyricsText(raw) {
  const text = String(raw || "").trim();
  if (!text) return [];
  const lines = text.split(/\r?\n/).slice(0, 120);
  const parsed = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!line) continue;
    const match = line.match(/^\[?(\d{1,2}):(\d{2})\]?\s+(.+)$/);
    if (match) {
      const timeSec = Number(match[1]) * 60 + Number(match[2]);
      parsed.push({ timeSec, line: match[3].trim().slice(0, 180) });
    } else {
      parsed.push({ timeSec: i * 10, line: line.slice(0, 180) });
    }
  }
  return parsed;
}

function normalizeHandle(raw, fallbackName = "creator") {
  const cleaned = String(raw || fallbackName)
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "")
    .slice(0, 24);
  return `@${cleaned || "creator"}`;
}

function estimateCreatorRoyaltyNgn(tracks, creator) {
  const splitPct = Math.max(0, Math.min(100, Number(creator?.royaltySplitPct ?? 80)));
  const totalPlays = tracks.reduce((sum, t) => sum + Number(t.playsCount || 0), 0);
  const playRevenue = totalPlays * 0.12 * (splitPct / 100);
  const unlockRevenue = hearMusicStore.unlocks
    .filter((u) => tracks.some((t) => t.id === u.trackId))
    .reduce((sum, u) => sum + Number(u.amountPaidNgn || 0) * (splitPct / 100), 0);
  const tipPct = Math.max(0, 100 - Number(hearMusicStore.studioConfig?.tipFeePct ?? 10)) / 100;
  const tipsRevenue = hearMusicStore.comments
    .filter((c) => c.tipAmountNgn > 0 && tracks.some((t) => t.id === c.trackId))
    .reduce((sum, c) => sum + Number(c.tipAmountNgn || 0) * tipPct, 0);
  return Math.round(playRevenue + unlockRevenue + tipsRevenue);
}

export function createAdSHearMusicRouter({ adminSessionToken } = {}) {
  const router = express.Router();

  if (!musicSyncBooted) {
    musicSyncBooted = true;
    syncRealtimeMusicCatalog({ force: false }).catch((err) =>
      console.warn("Initial AdSHearMusic sync:", err?.message || err)
    );
  }

  function resolveUser(req, res = null) {
    return resolveVerifiedActorUser(req, res);
  }

  function requireHearMusicAdmin(req, res, next) {
    const token = extractBearerOrAdminToken(req);
    const authorized = isAuthorizedAdminToken(token, adminSessionToken, ["ADMINISTRATOR", "ADMIN"]);
    if (authorized) {
      req.adminActor = authorized.actor;
      return next();
    }
    return res
      .status(401)
      .json({ error: "Admin authorization required for AdSHearMusic studio & backend controls." });
  }

  function extractCreatorToken(req) {
    const header = String(req.headers["x-creator-token"] || "").trim();
    if (header) return header;
    const auth = String(req.headers.authorization || "").trim();
    if (auth.toLowerCase().startsWith("bearer ")) return auth.slice(7).trim();
    return "";
  }

  function resolveCreator(req, res = null) {
    const token = extractCreatorToken(req);
    if (!token || !creatorSessions.has(token)) {
      if (res) res.status(401).json({ error: "Please sign in to your AdSHearMusic creator account." });
      return null;
    }
    const creatorId = creatorSessions.get(token);
    const creator = hearMusicStore.creatorAccounts?.[creatorId];
    if (!creator) {
      creatorSessions.delete(token);
      if (res) res.status(401).json({ error: "Creator session expired. Please sign in again." });
      return null;
    }
    if (creator.verificationStatus === "SUSPENDED") {
      creatorSessions.delete(token);
      if (res) res.status(403).json({ error: "This creator account is currently suspended." });
      return null;
    }
    return creator;
  }

  function isUserVip(user) {
    const plan = String(user?.subscriptionPlan || user?.vipTier || "").toUpperCase();
    return plan === "VIP" || plan === "PREMIUM" || plan === "GOLD";
  }

  function hasUnlockedTrack(track, user) {
    if (!track) return false;
    if (track.priceTier === "FREE" || track.priceTier === "AVOD") return true;
    if (isUserVip(user)) return true;
    if (!user) return false;
    return hearMusicStore.unlocks.some((u) => u.userId === user.id && u.trackId === track.id);
  }

  function serializeTrack(track, user) {
    const unlocked = hasUnlockedTrack(track, user);
    return {
      ...track,
      status: track.status || "PUBLISHED",
      unlocked,
      effectiveUnlockNgn: isUserVip(user) ? 0 : Number(track.unlockPriceNgn || 0),
    };
  }

  function getPublishedTracks() {
    return hearMusicStore.tracks.filter((t) => (t.status || "PUBLISHED") === "PUBLISHED");
  }

  function buildCreatorCountByRole() {
    const counts = { ARTIST: 0, MANAGER: 0, SONGWRITER: 0, DJ: 0 };
    for (const c of Object.values(hearMusicStore.creatorAccounts || {})) {
      if (counts[c.role] !== undefined) counts[c.role] += 1;
    }
    return counts;
  }

  function buildUserBootstrapPayload(user) {
    const userId = user?.id || "usr_demo_01";
    const tracks = getPublishedTracks().map((t) => serializeTrack(t, user));
    const sortedByPlays = [...tracks].sort((a, b) => (b.playsCount || 0) - (a.playsCount || 0));
    const musicVideos = tracks.filter((t) => t.mediaType === "VIDEO" || t.mediaType === "BOTH");
    const userPlaylists = hearMusicStore.playlists.filter(
      (p) => p.isEditorial || p.ownerUserId === userId
    );
    const likedTrackIds = Array.isArray(hearMusicStore.likes[userId]) ? hearMusicStore.likes[userId] : [];
    const repostedTrackIds = Array.isArray(hearMusicStore.reposts[userId])
      ? hearMusicStore.reposts[userId]
      : [];
    const followedArtistIds = Array.isArray(hearMusicStore.follows[userId])
      ? hearMusicStore.follows[userId]
      : [];
    const downloads = hearMusicStore.downloads.filter((d) => d.userId === userId);
    const history = Array.isArray(hearMusicStore.history[userId])
      ? hearMusicStore.history[userId]
      : [];

    const cfg = hearMusicStore.studioConfig || {};
    return {
      user: user
        ? {
            id: user.id,
            fullName: user.fullName,
            email: user.email,
            subscriptionPlan: user.subscriptionPlan || "Free",
            kycStatus: user.kycStatus || "UNVERIFIED",
            isVip: isUserVip(user),
          }
        : {
            id: "guest",
            fullName: "Guest Listener",
            email: "guest@adshearmusic.com",
            subscriptionPlan: "Free",
            kycStatus: "UNVERIFIED",
            isVip: false,
          },
      wallet: getWallet(userId),
      tracks,
      topCharts: sortedByPlays.slice(0, 25),
      musicVideos,
      artists: hearMusicStore.artists,
      playlists: userPlaylists,
      likedTrackIds,
      repostedTrackIds,
      followedArtistIds,
      downloads,
      history,
      comments: hearMusicStore.comments.slice(0, 80),
      syncStatus: hearMusicStore.syncStatus,
      studioPolicy: {
        allowCreatorDirectUpload: Boolean(cfg.allowCreatorDirectUpload ?? true),
        allowFreeDownloads: Boolean(cfg.allowFreeDownloads ?? true),
        maxUploadMb: Math.max(5, Math.min(50, Number(cfg.maxUploadMb ?? 20))),
        maintenanceMode: Boolean(cfg.maintenanceMode ?? false),
      },
      creatorCountByRole: buildCreatorCountByRole(),
    };
  }

  function buildCreatorMePayload(creator) {
    const myTracks = hearMusicStore.tracks
      .filter((t) => t.ownerCreatorId === creator.id)
      .sort((a, b) => Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0));
    const totalPlays = myTracks.reduce((sum, t) => sum + Number(t.playsCount || 0), 0);
    const totalLikes = myTracks.reduce((sum, t) => sum + Number(t.likesCount || 0), 0);
    const totalReposts = myTracks.reduce((sum, t) => sum + Number(t.repostsCount || 0), 0);
    const trackIds = new Set(myTracks.map((t) => t.id));
    const totalDownloads = hearMusicStore.downloads.filter((d) => trackIds.has(d.trackId)).length;
    const estEarningsNgn = estimateCreatorRoyaltyNgn(myTracks, creator);

    const managedArtists = hearMusicStore.artists.filter((a) => {
      if (creator.linkedArtistId && a.id === creator.linkedArtistId) return true;
      return myTracks.some((t) => t.artistId === a.id);
    });

    return {
      creator: serializeCreator(creator),
      myTracks,
      managedArtists,
      stats: {
        totalTracks: myTracks.length,
        publishedTracks: myTracks.filter((t) => t.status === "PUBLISHED").length,
        pendingTracks: myTracks.filter((t) => t.status === "PENDING_REVIEW").length,
        draftTracks: myTracks.filter((t) => t.status === "DRAFT").length,
        totalPlays,
        totalLikes,
        totalReposts,
        totalDownloads,
        estEarningsNgn,
      },
      studioPolicy: {
        allowCreatorDirectUpload: Boolean(hearMusicStore.studioConfig?.allowCreatorDirectUpload ?? true),
        autoApproveVerifiedCreators: Boolean(
          hearMusicStore.studioConfig?.autoApproveVerifiedCreators ?? true
        ),
        maxUploadMb: Math.max(5, Math.min(50, Number(hearMusicStore.studioConfig?.maxUploadMb ?? 20))),
      },
    };
  }

  function buildAdminOverviewPayload() {
    const allTracks = [...hearMusicStore.tracks].sort(
      (a, b) => Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0)
    );
    const allCreators = Object.values(hearMusicStore.creatorAccounts || {})
      .map((c) => {
        const owned = allTracks.filter((t) => t.ownerCreatorId === c.id);
        return {
          ...serializeCreator(c),
          tracksCount: owned.length,
          totalPlays: owned.reduce((s, t) => s + Number(t.playsCount || 0), 0),
          estEarningsNgn: estimateCreatorRoyaltyNgn(owned, c),
        };
      })
      .sort((a, b) => Date.parse(b.createdAt || 0) - Date.parse(a.createdAt || 0));

    const tipsRevenueNgn = hearMusicStore.comments.reduce(
      (sum, c) => sum + Number(c.tipAmountNgn || 0),
      0
    );
    const unlocksRevenueNgn = hearMusicStore.unlocks.reduce(
      (sum, u) => sum + Number(u.amountPaidNgn || 0),
      0
    );
    const totalPlays = allTracks.reduce((sum, t) => sum + Number(t.playsCount || 0), 0);

    return {
      kpis: {
        totalTracks: allTracks.length,
        publishedTracks: allTracks.filter((t) => (t.status || "PUBLISHED") === "PUBLISHED").length,
        pendingReview: allTracks.filter((t) => t.status === "PENDING_REVIEW").length,
        draftTracks: allTracks.filter((t) => t.status === "DRAFT").length,
        rejectedTracks: allTracks.filter((t) => t.status === "REJECTED").length,
        totalCreators: allCreators.length,
        verifiedCreators: allCreators.filter((c) => c.verificationStatus === "VERIFIED").length,
        totalPlays,
        downloadsCount: hearMusicStore.downloads.length,
        tipsRevenueNgn,
        unlocksRevenueNgn,
        totalPlaylists: hearMusicStore.playlists.length,
        creatorCountByRole: buildCreatorCountByRole(),
      },
      tracks: allTracks,
      creators: allCreators,
      playlists: hearMusicStore.playlists,
      apiStatus: getMaskedApiStatus(),
      studioConfig: hearMusicStore.studioConfig,
      syncStatus: hearMusicStore.syncStatus,
      auditLogs: (hearMusicStore.auditLogs || []).slice(0, 100),
    };
  }

  // ------------------------------------------------------------------
  // PUBLIC LISTENING & STREAMING ROUTES
  // ------------------------------------------------------------------

  router.get("/bootstrap", (req, res) => {
    const user = resolveUser(req, null);
    res.json(buildUserBootstrapPayload(user));
  });

  router.post("/sync", async (req, res) => {
    try {
      const result = await syncRealtimeMusicCatalog({ force: Boolean(req.body?.force ?? true) });
      const user = resolveUser(req, null);
      res.json({
        success: true,
        ...result,
        ...buildUserBootstrapPayload(user),
      });
    } catch (err) {
      res.status(500).json({ error: err?.message || "Failed to sync live music feeds" });
    }
  });

  router.get("/search", async (req, res) => {
    const q = String(req.query.q || "");
    const mode = String(req.query.mode || "ALL").toUpperCase();
    const user = resolveUser(req, null);
    const results = await searchLiveMusicCatalog(q, mode);
    res.json({
      tracks: results.map((t) => serializeTrack(t, user)),
      syncStatus: hearMusicStore.syncStatus,
    });
  });

  // Safe local uploaded media streamer with byte-range support
  router.get("/media/:filename", (req, res) => {
    const safePath = resolveSafeUploadPath(req.params.filename);
    if (!safePath || !fs.existsSync(safePath)) {
      return res.status(404).json({ error: "Media file not found." });
    }
    const stat = fs.statSync(safePath);
    const ext = path.extname(safePath).toLowerCase();
    const contentType = EXT_TO_CONTENT_TYPE[ext] || "application/octet-stream";

    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "public, max-age=86400");
    res.setHeader("Accept-Ranges", "bytes");

    const range = req.headers.range;
    if (range && (contentType.startsWith("audio/") || contentType.startsWith("video/"))) {
      const parts = range.replace(/bytes=/, "").split("-");
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
      if (Number.isNaN(start) || Number.isNaN(end) || start >= stat.size || end >= stat.size || start > end) {
        res.status(416).setHeader("Content-Range", `bytes */${stat.size}`);
        return res.end();
      }
      res.status(206);
      res.setHeader("Content-Range", `bytes ${start}-${end}/${stat.size}`);
      res.setHeader("Content-Length", end - start + 1);
      res.setHeader("Content-Type", contentType);
      return fs.createReadStream(safePath, { start, end }).pipe(res);
    }

    res.setHeader("Content-Length", stat.size);
    res.setHeader("Content-Type", contentType);
    return fs.createReadStream(safePath).pipe(res);
  });

  router.post("/tracks/:id/play", (req, res) => {
    const user = resolveUser(req, null);
    const track = hearMusicStore.tracks.find(
      (t) => t.id === req.params.id && (t.status || "PUBLISHED") === "PUBLISHED"
    );
    if (!track) return res.status(404).json({ error: "Track not found." });

    track.playsCount = Number(track.playsCount || 0) + 1;

    const userId = user?.id || "usr_demo_01";
    const list = Array.isArray(hearMusicStore.history[userId]) ? hearMusicStore.history[userId] : [];
    const filtered = list.filter((h) => h.trackId !== track.id);
    filtered.unshift({ trackId: track.id, playedAt: new Date().toISOString() });
    hearMusicStore.history[userId] = filtered.slice(0, 40);

    if (user) {
      const w = getWallet(user.id);
      if (w) {
        w.adscoinPoints = Number(w.adscoinPoints || 0) + 2;
      }
      try {
        awardExpressEarning({
          userId: user.id,
          displayName: user.fullName || user.email,
          actionType: "WATCH_STREAM",
          source: "hearmusic",
          itemId: track.id,
          label: `Streamed ${track.title}`,
          silent: true,
        });
      } catch {
        // non-blocking reward hook
      }
    }

    schedulePersistHearMusic();
    res.json({
      success: true,
      playsCount: track.playsCount,
      history: hearMusicStore.history[userId],
      wallet: getWallet(userId),
    });
  });

  router.post("/tracks/:id/like", (req, res) => {
    const user = resolveUser(req, res);
    if (!user) return;
    const track = hearMusicStore.tracks.find(
      (t) => t.id === req.params.id && (t.status || "PUBLISHED") === "PUBLISHED"
    );
    if (!track) return res.status(404).json({ error: "Track not found." });

    const list = Array.isArray(hearMusicStore.likes[user.id]) ? hearMusicStore.likes[user.id] : [];
    const exists = list.includes(track.id);
    if (exists) {
      hearMusicStore.likes[user.id] = list.filter((id) => id !== track.id);
      track.likesCount = Math.max(0, Number(track.likesCount || 0) - 1);
    } else {
      hearMusicStore.likes[user.id] = [track.id, ...list];
      track.likesCount = Number(track.likesCount || 0) + 1;
    }
    persistHearMusicNow();
    res.json({
      success: true,
      liked: !exists,
      likesCount: track.likesCount,
      likedTrackIds: hearMusicStore.likes[user.id],
    });
  });

  router.post("/tracks/:id/repost", (req, res) => {
    const user = resolveUser(req, res);
    if (!user) return;
    const track = hearMusicStore.tracks.find(
      (t) => t.id === req.params.id && (t.status || "PUBLISHED") === "PUBLISHED"
    );
    if (!track) return res.status(404).json({ error: "Track not found." });

    const list = Array.isArray(hearMusicStore.reposts[user.id]) ? hearMusicStore.reposts[user.id] : [];
    const exists = list.includes(track.id);
    if (exists) {
      hearMusicStore.reposts[user.id] = list.filter((id) => id !== track.id);
      track.repostsCount = Math.max(0, Number(track.repostsCount || 0) - 1);
    } else {
      hearMusicStore.reposts[user.id] = [track.id, ...list];
      track.repostsCount = Number(track.repostsCount || 0) + 1;
    }
    persistHearMusicNow();
    res.json({
      success: true,
      reposted: !exists,
      repostsCount: track.repostsCount,
      repostedTrackIds: hearMusicStore.reposts[user.id],
    });
  });

  router.post("/artists/:id/follow", (req, res) => {
    const user = resolveUser(req, res);
    if (!user) return;
    const artist = hearMusicStore.artists.find((a) => a.id === req.params.id);
    if (!artist) return res.status(404).json({ error: "Artist not found." });

    const list = Array.isArray(hearMusicStore.follows[user.id]) ? hearMusicStore.follows[user.id] : [];
    const exists = list.includes(artist.id);
    if (exists) {
      hearMusicStore.follows[user.id] = list.filter((id) => id !== artist.id);
      artist.followersCount = Math.max(0, Number(artist.followersCount || 0) - 1);
    } else {
      hearMusicStore.follows[user.id] = [artist.id, ...list];
      artist.followersCount = Number(artist.followersCount || 0) + 1;
    }
    persistHearMusicNow();
    res.json({
      success: true,
      following: !exists,
      followersCount: artist.followersCount,
      followedArtistIds: hearMusicStore.follows[user.id],
    });
  });

  router.post("/playlists", (req, res) => {
    const user = resolveUser(req, res);
    if (!user) return;
    const title = String(req.body?.title || "").trim().slice(0, 64);
    const subtitle = String(req.body?.subtitle || "Personal mix on AdSHearMusic").trim().slice(0, 140);
    const initialTrackId = req.body?.trackId ? String(req.body.trackId) : null;
    if (!title) return res.status(400).json({ error: "Playlist name is required." });

    const playlist = {
      id: `pl_usr_${crypto.randomBytes(4).toString("hex")}`,
      title,
      subtitle,
      curator: user.fullName,
      coverAsset: "amapianoNight",
      coverUrl: "",
      mood: "Custom",
      isEditorial: false,
      ownerUserId: user.id,
      trackIds: initialTrackId ? [initialTrackId] : [],
      followersCount: 1,
      createdAt: new Date().toISOString(),
    };
    hearMusicStore.playlists.unshift(playlist);
    persistHearMusicNow();
    res.json({
      success: true,
      playlist,
      playlists: hearMusicStore.playlists.filter((p) => p.isEditorial || p.ownerUserId === user.id),
    });
  });

  router.post("/playlists/:id/tracks", (req, res) => {
    const user = resolveUser(req, res);
    if (!user) return;
    const playlist = hearMusicStore.playlists.find(
      (p) => p.id === req.params.id && !p.isEditorial && p.ownerUserId === user.id
    );
    if (!playlist) return res.status(404).json({ error: "Custom playlist not found." });
    const trackId = String(req.body?.trackId || "");
    const action = String(req.body?.action || "ADD").toUpperCase();
    if (!trackId) return res.status(400).json({ error: "Track ID is required." });

    if (action === "REMOVE") {
      playlist.trackIds = playlist.trackIds.filter((id) => id !== trackId);
    } else if (!playlist.trackIds.includes(trackId)) {
      playlist.trackIds.push(trackId);
    }
    persistHearMusicNow();
    res.json({
      success: true,
      playlist,
      playlists: hearMusicStore.playlists.filter((p) => p.isEditorial || p.ownerUserId === user.id),
    });
  });

  router.delete("/playlists/:id", (req, res) => {
    const user = resolveUser(req, res);
    if (!user) return;
    const idx = hearMusicStore.playlists.findIndex(
      (p) => p.id === req.params.id && !p.isEditorial && p.ownerUserId === user.id
    );
    if (idx === -1) return res.status(404).json({ error: "Custom playlist not found." });
    hearMusicStore.playlists.splice(idx, 1);
    persistHearMusicNow();
    res.json({
      success: true,
      playlists: hearMusicStore.playlists.filter((p) => p.isEditorial || p.ownerUserId === user.id),
    });
  });

  router.post("/tracks/:id/unlock", (req, res) => {
    const user = resolveUser(req, res);
    if (!user) return;
    const track = hearMusicStore.tracks.find(
      (t) => t.id === req.params.id && (t.status || "PUBLISHED") === "PUBLISHED"
    );
    if (!track) return res.status(404).json({ error: "Track not found." });

    if (hasUnlockedTrack(track, user)) {
      return res.json({
        success: true,
        track: serializeTrack(track, user),
        wallet: getWallet(user.id),
      });
    }

    const price = Math.max(50, Number(track.unlockPriceNgn || 350));
    const bucket = String(req.body?.paymentBucket || "MAIN").toUpperCase() === "BONUS" ? "BONUS" : "MAIN";

    try {
      recordWalletTransaction({
        userId: user.id,
        type: "MARKETPLACE_BUY",
        walletBucket: bucket,
        delta: -price,
        gateway: "INTERNAL",
        metadata: { musicRelease: track.title, artist: track.artistName, quality: track.qualityBadge },
      });
    } catch (err) {
      return res.status(400).json({ error: err.message || "Insufficient wallet balance." });
    }

    hearMusicStore.unlocks.unshift({
      id: `munl_${crypto.randomBytes(4).toString("hex")}`,
      userId: user.id,
      trackId: track.id,
      amountPaidNgn: price,
      createdAt: new Date().toISOString(),
    });

    pushNotification({
      category: "DEAL",
      title: `Unlocked Hi-Fi Release: ${track.title}`,
      message: `${track.artistName} (${track.qualityBadge}) unlocked for lossless streaming & offline download.`,
      severity: "success",
    });

    persistHearMusicNow();
    persistAdSGamOnNow();
    res.json({
      success: true,
      track: serializeTrack(track, user),
      wallet: getWallet(user.id),
    });
  });

  router.post("/download/queue", (req, res) => {
    const user = resolveUser(req, res);
    if (!user) return;
    if (hearMusicStore.studioConfig?.allowFreeDownloads === false && !isUserVip(user)) {
      return res.status(403).json({ error: "Offline downloads are currently restricted to VIP members." });
    }
    const { trackId, mediaMode = "AUDIO", quality = "320kbps MP3" } = req.body || {};
    const track = hearMusicStore.tracks.find(
      (t) => t.id === trackId && (t.status || "PUBLISHED") === "PUBLISHED"
    );
    if (!track) return res.status(404).json({ error: "Track not found." });

    if (!hasUnlockedTrack(track, user)) {
      return res.status(403).json({
        error: `Unlock ${track.title} (${track.unlockPriceNgn} NGN) or activate VIP Pass to download offline.`,
      });
    }

    const mode = mediaMode === "VIDEO" && (track.videoUrl || track.hlsVideoUrl) ? "VIDEO" : "AUDIO";
    const sizeMb =
      mode === "VIDEO"
        ? Number(track.videoSizeMb || 42.0)
        : quality.includes("FLAC")
          ? Number(((track.fileSizeMb || 8.5) * 2.8).toFixed(1))
          : Number(track.fileSizeMb || 8.5);

    const existing = hearMusicStore.downloads.find(
      (d) => d.userId === user.id && d.trackId === track.id && d.mediaType === mode
    );
    if (existing) {
      existing.quality = quality;
      existing.fileSizeMb = sizeMb;
      persistHearMusicNow();
      return res.json({
        success: true,
        download: existing,
        downloads: hearMusicStore.downloads.filter((d) => d.userId === user.id),
      });
    }

    const item = {
      id: `mdl_${crypto.randomBytes(4).toString("hex")}`,
      userId: user.id,
      trackId: track.id,
      title: track.title,
      artistName: track.artistName,
      coverAsset: track.coverAsset,
      coverUrl: track.coverUrl,
      mediaType: mode,
      quality,
      fileSizeMb: sizeMb,
      offlineToken: `HM-${crypto.randomBytes(6).toString("hex").toUpperCase()}`,
      createdAt: new Date().toISOString(),
    };
    hearMusicStore.downloads.unshift(item);
    persistHearMusicNow();

    let expressReward = null;
    try {
      const rewardRes = awardExpressEarning({
        userId: user.id,
        displayName: user.fullName || user.email,
        actionType: "DOWNLOAD_EXPRESS",
        source: "hearmusic",
        itemId: track.id,
        label: `Downloaded ${track.title}`,
      });
      if (rewardRes?.credited) expressReward = rewardRes.event;
    } catch {
      // non-blocking reward hook
    }

    res.json({
      success: true,
      download: item,
      expressReward,
      downloads: hearMusicStore.downloads.filter((d) => d.userId === user.id),
    });
  });

  router.get("/download/:id/file", async (req, res) => {
    const user = resolveUser(req, res);
    if (!user) return;
    const dl = hearMusicStore.downloads.find((d) => d.id === req.params.id && d.userId === user.id);
    if (!dl) return res.status(404).json({ error: "Offline download record not found." });

    const track = hearMusicStore.tracks.find((t) => t.id === dl.trackId);
    if (!track) return res.status(404).json({ error: "Track not found." });
    if (!hasUnlockedTrack(track, user)) {
      return res.status(403).json({ error: "Entitlement required to export offline track." });
    }

    const targetUrl =
      dl.mediaType === "VIDEO"
        ? track.videoUrl || track.audioUrl
        : track.audioUrl || track.videoUrl;
    const safeName = `${dl.artistName}_${dl.title}`
      .replace(/[^a-z0-9]+/gi, "_")
      .replace(/^_+|_+$/g, "")
      .toLowerCase();

    // Support downloading locally uploaded creator studio files safely
    if (typeof targetUrl === "string" && targetUrl.startsWith("/api/hearmusic/media/")) {
      const localName = targetUrl.slice("/api/hearmusic/media/".length);
      const localPath = resolveSafeUploadPath(localName);
      if (localPath && fs.existsSync(localPath)) {
        const ext = path.extname(localPath).toLowerCase() || (dl.mediaType === "VIDEO" ? ".mp4" : ".mp3");
        res.setHeader("Content-Type", EXT_TO_CONTENT_TYPE[ext] || "application/octet-stream");
        res.setHeader("Content-Disposition", `attachment; filename="${safeName}${ext}"`);
        res.setHeader("X-Content-Type-Options", "nosniff");
        return fs.createReadStream(localPath).pipe(res);
      }
    }

    try {
      const parsed = new URL(targetUrl);
      if (parsed.protocol === "https:" && isAllowedDownloadHost(parsed.hostname)) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 9000);
        try {
          const upstream = await fetch(parsed.toString(), {
            signal: controller.signal,
            headers: { "User-Agent": "AdSHearMusic/2.0" },
          });
          if (upstream.ok) {
            const contentType =
              upstream.headers.get("content-type") ||
              (dl.mediaType === "VIDEO" ? "video/mp4" : "audio/mpeg");
            const ext =
              contentType.includes("mp4") || dl.mediaType === "VIDEO"
                ? "mp4"
                : contentType.includes("m4a") || parsed.pathname.endsWith(".m4a")
                  ? "m4a"
                  : "mp3";
            const buf = Buffer.from(await upstream.arrayBuffer());
            res.setHeader("Content-Type", contentType);
            res.setHeader("Content-Disposition", `attachment; filename="${safeName}.${ext}"`);
            res.setHeader("X-Content-Type-Options", "nosniff");
            return res.send(buf);
          }
        } finally {
          clearTimeout(timer);
        }
      }
    } catch {
      // Fall through to clean offline manifest export
    }

    const offlinePack = {
      platform: "AdSHearMusic Offline Audio & Video Pack",
      downloadId: dl.id,
      offlineToken: dl.offlineToken,
      title: track.title,
      artist: track.artistName,
      album: track.albumTitle,
      mediaType: dl.mediaType,
      quality: dl.quality,
      streamSource: targetUrl,
      lyrics: track.lyrics || [],
      exportedAt: new Date().toISOString(),
    };
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${safeName}_adshearmusic.json"`);
    res.send(JSON.stringify(offlinePack, null, 2));
  });

  router.delete("/download/:id", (req, res) => {
    const user = resolveUser(req, res);
    if (!user) return;
    const idx = hearMusicStore.downloads.findIndex((d) => d.id === req.params.id && d.userId === user.id);
    if (idx === -1) return res.status(404).json({ error: "Download item not found." });
    hearMusicStore.downloads.splice(idx, 1);
    persistHearMusicNow();
    res.json({
      success: true,
      downloads: hearMusicStore.downloads.filter((d) => d.userId === user.id),
    });
  });

  router.post("/tracks/:id/comment", (req, res) => {
    const user = resolveUser(req, res);
    if (!user) return;
    const track = hearMusicStore.tracks.find(
      (t) => t.id === req.params.id && (t.status || "PUBLISHED") === "PUBLISHED"
    );
    if (!track) return res.status(404).json({ error: "Track not found." });

    const text = String(req.body?.text || "").trim().slice(0, 320);
    if (!text) return res.status(400).json({ error: "Comment cannot be empty." });

    const comment = {
      id: `mcmt_${crypto.randomBytes(4).toString("hex")}`,
      trackId: track.id,
      userId: user.id,
      userName: user.fullName,
      text,
      timestampSec: Math.max(0, Math.round(Number(req.body?.timestampSec) || 0)),
      tipAmountNgn: 0,
      createdAt: new Date().toISOString(),
    };
    hearMusicStore.comments.unshift(comment);
    if (hearMusicStore.comments.length > 200) hearMusicStore.comments = hearMusicStore.comments.slice(0, 200);
    persistHearMusicNow();
    res.json({
      success: true,
      comment,
      comments: hearMusicStore.comments.filter((c) => c.trackId === track.id),
    });
  });

  router.post("/tracks/:id/tip", (req, res) => {
    const user = resolveUser(req, res);
    if (!user) return;
    const track = hearMusicStore.tracks.find(
      (t) => t.id === req.params.id && (t.status || "PUBLISHED") === "PUBLISHED"
    );
    if (!track) return res.status(404).json({ error: "Track not found." });

    const amount = Math.max(100, Math.min(100000, Math.round(Number(req.body?.amountNgn) || 500)));
    const message = String(req.body?.message || `Big love for ${track.title}!`).trim().slice(0, 220);

    try {
      recordWalletTransaction({
        userId: user.id,
        type: "MARKETPLACE_BUY",
        walletBucket: "MAIN",
        delta: -amount,
        gateway: "INTERNAL",
        metadata: { artistTip: track.artistName, trackTitle: track.title },
      });
    } catch (err) {
      return res.status(400).json({ error: err.message || "Insufficient balance for artist tip." });
    }

    const comment = {
      id: `mcmt_${crypto.randomBytes(4).toString("hex")}`,
      trackId: track.id,
      userId: user.id,
      userName: user.fullName,
      text: message,
      timestampSec: Math.max(0, Math.round(Number(req.body?.timestampSec) || 0)),
      tipAmountNgn: amount,
      createdAt: new Date().toISOString(),
    };
    hearMusicStore.comments.unshift(comment);

    pushNotification({
      category: "DEAL",
      title: `Artist Tip Sent: ${amount.toLocaleString()} NGN`,
      message: `You tipped ${track.artistName} on "${track.title}".`,
      severity: "success",
    });

    persistHearMusicNow();
    persistAdSGamOnNow();
    res.json({
      success: true,
      comment,
      comments: hearMusicStore.comments.filter((c) => c.trackId === track.id),
      wallet: getWallet(user.id),
    });
  });

  // ------------------------------------------------------------------
  // CREATOR ACCOUNT SYSTEM (ARTIST · MANAGER · SONGWRITER · DJ)
  // ------------------------------------------------------------------

  router.post("/creator/signup", (req, res) => {
    const role = String(req.body?.role || "ARTIST").toUpperCase();
    if (!CREATOR_ROLES.includes(role)) {
      return res.status(400).json({ error: "Select a valid role: Artist, Manager, Songwriter, or DJ." });
    }
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    const fullName = String(req.body?.fullName || "").trim().slice(0, 80);
    const stageName = String(req.body?.stageName || fullName).trim().slice(0, 80);
    const genre = String(req.body?.genre || "Afrobeats").trim().slice(0, 48);
    const country = String(req.body?.country || "Nigeria").trim().slice(0, 48);
    const bio = String(req.body?.bio || "").trim().slice(0, 400);
    const labelOrRoster = String(req.body?.labelOrRoster || "").trim().slice(0, 80);
    const bookingEmail = String(req.body?.bookingEmail || email).trim().slice(0, 120);
    const socialHandle = String(req.body?.socialHandle || "").trim().slice(0, 64);

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: "Enter a valid email address." });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: "Password must be at least 8 characters long." });
    }
    if (!fullName || !stageName) {
      return res.status(400).json({ error: "Full name and stage/brand name are required." });
    }

    const exists = Object.values(hearMusicStore.creatorAccounts || {}).some(
      (c) => String(c.email || "").toLowerCase() === email
    );
    if (exists) {
      return res.status(409).json({ error: "A creator account with this email already exists." });
    }

    const creatorId = `crt_${crypto.randomBytes(6).toString("hex")}`;
    const handle = normalizeHandle(socialHandle || stageName, stageName);
    let linkedArtistId = null;

    if (role === "ARTIST" || role === "DJ") {
      linkedArtistId = `art_${creatorId}`;
      hearMusicStore.artists.push({
        id: linkedArtistId,
        name: stageName,
        handle,
        verified: false,
        genre,
        country,
        monthlyListeners: 0,
        followersCount: 0,
        coverAsset: role === "DJ" ? "amapianoNight" : "lagosGold",
        coverUrl: "",
        bio: bio || `Official ${role === "DJ" ? "DJ" : "Artist"} profile on AdSHearMusic.`,
      });
    }

    const defaultRoyalty = Math.max(0, Math.min(100, 100 - Number(hearMusicStore.studioConfig?.platformFeePct ?? 20)));
    const creator = {
      id: creatorId,
      role,
      email,
      fullName,
      stageName,
      handle,
      bio,
      genre,
      country,
      labelOrRoster,
      bookingEmail,
      socialHandle: handle,
      royaltySplitPct: defaultRoyalty,
      verificationStatus: "PENDING",
      linkedArtistId,
      passwordHash: hashPassword(password),
      earningsNgn: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    hearMusicStore.creatorAccounts[creatorId] = creator;
    const token = `hmcrt_${crypto.randomBytes(24).toString("hex")}`;
    creatorSessions.set(token, creatorId);

    recordMusicAudit({
      actor: stageName,
      role,
      action: "CREATOR_SIGNUP",
      target: email,
      detail: `Created new ${role} studio account.`,
    });
    persistHearMusicNow();

    res.status(201).json({
      success: true,
      token,
      ...buildCreatorMePayload(creator),
    });
  });

  router.post("/creator/signin", (req, res) => {
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required." });
    }
    const creator = Object.values(hearMusicStore.creatorAccounts || {}).find(
      (c) => String(c.email || "").toLowerCase() === email
    );
    if (!creator || !verifyPassword(password, creator.passwordHash)) {
      return res.status(401).json({ error: "Invalid email or password." });
    }
    if (creator.verificationStatus === "SUSPENDED") {
      return res.status(403).json({ error: "This creator account has been suspended by studio administrators." });
    }

    const token = `hmcrt_${crypto.randomBytes(24).toString("hex")}`;
    creatorSessions.set(token, creator.id);

    recordMusicAudit({
      actor: creator.stageName,
      role: creator.role,
      action: "CREATOR_SIGNIN",
      target: creator.email,
      detail: "Signed into AdSHearMusic Creator Studio.",
    });
    persistHearMusicNow();

    res.json({
      success: true,
      token,
      ...buildCreatorMePayload(creator),
    });
  });

  router.post("/creator/signout", (req, res) => {
    const token = extractCreatorToken(req);
    if (token) creatorSessions.delete(token);
    res.json({ success: true });
  });

  router.get("/creator/me", (req, res) => {
    const creator = resolveCreator(req, res);
    if (!creator) return;
    res.json(buildCreatorMePayload(creator));
  });

  router.patch("/creator/profile", (req, res) => {
    const creator = resolveCreator(req, res);
    if (!creator) return;

    const nextStageName = req.body?.stageName !== undefined
      ? String(req.body.stageName).trim().slice(0, 80)
      : creator.stageName;
    if (nextStageName) creator.stageName = nextStageName;

    if (req.body?.bio !== undefined) creator.bio = String(req.body.bio).trim().slice(0, 400);
    if (req.body?.genre !== undefined) creator.genre = String(req.body.genre).trim().slice(0, 48);
    if (req.body?.country !== undefined) creator.country = String(req.body.country).trim().slice(0, 48);
    if (req.body?.labelOrRoster !== undefined) {
      creator.labelOrRoster = String(req.body.labelOrRoster).trim().slice(0, 80);
    }
    if (req.body?.bookingEmail !== undefined) {
      creator.bookingEmail = String(req.body.bookingEmail).trim().slice(0, 120);
    }
    if (req.body?.socialHandle !== undefined) {
      const h = normalizeHandle(req.body.socialHandle, creator.stageName);
      creator.socialHandle = h;
      creator.handle = h;
    }
    if (req.body?.royaltySplitPct !== undefined) {
      const num = Number(req.body.royaltySplitPct);
      if (Number.isFinite(num)) {
        creator.royaltySplitPct = Math.max(0, Math.min(95, Math.round(num)));
      }
    }
    creator.updatedAt = new Date().toISOString();

    if (creator.linkedArtistId) {
      const linked = hearMusicStore.artists.find((a) => a.id === creator.linkedArtistId);
      if (linked) {
        linked.name = creator.stageName;
        linked.bio = creator.bio || linked.bio;
        linked.genre = creator.genre || linked.genre;
        linked.country = creator.country || linked.country;
        linked.handle = creator.handle;
      }
    }

    recordMusicAudit({
      actor: creator.stageName,
      role: creator.role,
      action: "PROFILE_UPDATED",
      target: creator.id,
      detail: `Updated ${creator.role} studio profile.`,
    });
    persistHearMusicNow();
    res.json({ success: true, ...buildCreatorMePayload(creator) });
  });

  // ------------------------------------------------------------------
  // UPLOAD & PUBLISH STUDIO ROUTES (BINARY FILES + SAFE HTTPS URLS)
  // ------------------------------------------------------------------

  router.post(
    "/creator/upload-binary",
    express.raw({
      type: [
        "audio/mpeg",
        "audio/mp3",
        "audio/mp4",
        "audio/x-m4a",
        "audio/aac",
        "audio/wav",
        "audio/x-wav",
        "audio/flac",
        "audio/x-flac",
        "audio/ogg",
        "video/mp4",
        "video/webm",
        "image/jpeg",
        "image/jpg",
        "image/png",
        "image/webp",
      ],
      limit: "50mb",
    }),
    (req, res) => {
      const creator = resolveCreator(req, res);
      if (!creator) return;
      if (hearMusicStore.studioConfig?.allowCreatorDirectUpload === false) {
        return res.status(403).json({ error: "Direct uploads are temporarily disabled by studio admin." });
      }

      const contentType = String(req.headers["content-type"] || "").split(";")[0].trim().toLowerCase();
      const spec = ALLOWED_BINARY_UPLOADS.get(contentType);
      if (!spec) {
        return res.status(415).json({
          error: "Unsupported file format. Upload MP3, M4A, WAV, FLAC, OGG, MP4, WebM, JPG, PNG, or WebP.",
        });
      }
      if (!Buffer.isBuffer(req.body) || req.body.length < 32) {
        return res.status(400).json({ error: "Uploaded file is empty or corrupted." });
      }

      const maxMb = Math.max(5, Math.min(50, Number(hearMusicStore.studioConfig?.maxUploadMb ?? 20)));
      if (req.body.length > maxMb * 1024 * 1024) {
        return res.status(413).json({ error: `File exceeds the studio upload limit of ${maxMb} MB.` });
      }

      const filename = `hm_${Date.now()}_${crypto.randomBytes(6).toString("hex")}${spec.ext}`;
      const safePath = resolveSafeUploadPath(filename);
      if (!safePath) {
        return res.status(400).json({ error: "Unable to allocate safe upload path." });
      }

      if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
      fs.writeFileSync(safePath, req.body);

      const sizeMb = Number((req.body.length / (1024 * 1024)).toFixed(2));
      recordMusicAudit({
        actor: creator.stageName,
        role: creator.role,
        action: "BINARY_UPLOAD",
        target: filename,
        detail: `Uploaded ${spec.kind} file (${sizeMb} MB, ${contentType}).`,
      });
      persistHearMusicNow();

      res.status(201).json({
        success: true,
        url: `/api/hearmusic/media/${filename}`,
        filename,
        sizeMb,
        mime: contentType,
        mediaKind: spec.kind,
      });
    }
  );

  router.post("/creator/tracks", (req, res) => {
    const creator = resolveCreator(req, res);
    if (!creator) return;
    if (hearMusicStore.studioConfig?.allowCreatorDirectUpload === false) {
      return res.status(403).json({ error: "New track uploads are temporarily paused by studio admin." });
    }

    const title = String(req.body?.title || "").trim().slice(0, 120);
    const artistName = String(req.body?.artistName || creator.stageName).trim().slice(0, 80);
    const featuring = String(req.body?.featuring || "").trim().slice(0, 80);
    const albumTitle = String(req.body?.albumTitle || `${title} - Single`).trim().slice(0, 100);
    const genre = String(req.body?.genre || creator.genre || "Afrobeats").trim().slice(0, 48);
    const mood = String(req.body?.mood || "Party").trim().slice(0, 32);
    const requestedIntent = String(req.body?.publishIntent || "SUBMIT").toUpperCase();
    const audioUrl = sanitizeMediaUrl(req.body?.audioUrl, "");
    const videoUrl = sanitizeMediaUrl(req.body?.videoUrl, "");
    const coverUrl = sanitizeMediaUrl(req.body?.coverUrl, "");

    if (!title) return res.status(400).json({ error: "Track title is required." });
    if (!audioUrl && !videoUrl) {
      return res.status(400).json({ error: "Upload an audio/video file or provide a valid HTTPS media URL." });
    }

    const mediaType = audioUrl && videoUrl ? "BOTH" : videoUrl ? "VIDEO" : "AUDIO";
    const priceTier = String(req.body?.priceTier || "FREE").toUpperCase() === "PREMIUM" ? "PREMIUM" : "FREE";
    const unlockPriceNgn =
      priceTier === "PREMIUM"
        ? Math.max(50, Math.min(50000, Math.round(Number(req.body?.unlockPriceNgn) || 350)))
        : 0;
    const durationSec = Math.max(15, Math.min(3600, Math.round(Number(req.body?.durationSec) || 210)));
    const bpm = Math.max(50, Math.min(240, Math.round(Number(req.body?.bpm) || 108)));
    const releaseYear = Math.max(1990, Math.min(2030, Math.round(Number(req.body?.releaseYear) || 2026)));
    const qualityBadge = String(req.body?.qualityBadge || (mediaType === "VIDEO" ? "1080p HD Video" : "320kbps MP3"))
      .trim()
      .slice(0, 32);

    const canAutoPublish =
      creator.verificationStatus === "VERIFIED" &&
      hearMusicStore.studioConfig?.autoApproveVerifiedCreators !== false;

    let status = "PENDING_REVIEW";
    if (requestedIntent === "DRAFT") status = "DRAFT";
    else if (requestedIntent === "PUBLISH" && canAutoPublish) status = "PUBLISHED";
    else if (requestedIntent === "SUBMIT" && canAutoPublish) status = "PUBLISHED";

    const artistId = creator.linkedArtistId || `art_${creator.id}`;
    if (!hearMusicStore.artists.some((a) => a.id === artistId)) {
      hearMusicStore.artists.push({
        id: artistId,
        name: artistName,
        handle: creator.handle,
        verified: creator.verificationStatus === "VERIFIED",
        genre,
        country: creator.country || "Nigeria",
        monthlyListeners: 0,
        followersCount: 0,
        coverAsset: "lagosGold",
        coverUrl,
        bio: creator.bio || `${artistName} on AdSHearMusic.`,
      });
    }

    const track = {
      id: `trk_crt_${crypto.randomBytes(5).toString("hex")}`,
      title,
      artistId,
      artistName,
      featuring,
      albumTitle,
      genre,
      mood,
      mediaType,
      durationSec,
      bpm,
      releaseYear,
      coverAsset: coverUrl ? "lagosGold" : mediaType === "VIDEO" ? "afrobeatsStage" : "studioSession",
      coverUrl,
      backdropAsset: coverUrl ? "afrobeatsStage" : "studioSession",
      backdropUrl: coverUrl,
      audioUrl,
      videoUrl,
      hlsVideoUrl: "",
      qualityBadge,
      priceTier,
      unlockPriceNgn,
      downloadable: req.body?.downloadable !== false,
      fileSizeMb: Math.max(0.5, Number(req.body?.fileSizeMb) || 6.5),
      videoSizeMb: videoUrl ? Math.max(1, Number(req.body?.videoSizeMb) || 18.0) : 0,
      playsCount: 0,
      likesCount: 0,
      repostsCount: 0,
      chartRank: hearMusicStore.tracks.length + 1,
      chartDelta: 0,
      isFeaturedHero: false,
      isExplicit: Boolean(req.body?.isExplicit),
      status,
      ownerCreatorId: creator.id,
      uploaderRole: creator.role,
      royaltySplitPct: creator.royaltySplitPct ?? 80,
      reviewNote:
        status === "PUBLISHED"
          ? "Auto-published for verified creator."
          : status === "PENDING_REVIEW"
            ? "Submitted to AdSHearMusic editorial review queue."
            : "Saved as private draft.",
      sourceProvider: "CREATOR_UPLOAD",
      externalId: `creator_${Date.now()}`,
      lyrics: parseLyricsText(req.body?.lyricsText),
      createdAt: new Date().toISOString(),
    };

    hearMusicStore.tracks.unshift(track);

    try {
      awardExpressEarning({
        userId: creator.linkedUserId || creator.id,
        displayName: creator.stageName || artistName,
        actionType: "UPLOAD_EXPRESS",
        source: "hearmusic_studio",
        itemId: track.id,
        label: `Uploaded ${title}`,
      });
    } catch {
      // non-blocking reward hook
    }

    if (status === "PENDING_REVIEW") {
      pushNotification({
        category: "SYSTEM",
        title: `New Upload Pending Review: ${title}`,
        message: `${artistName} (${creator.role}) submitted a release for AdSHearMusic moderation.`,
        severity: "info",
      });
    }

    recordMusicAudit({
      actor: creator.stageName,
      role: creator.role,
      action: status === "PUBLISHED" ? "TRACK_PUBLISHED" : status === "PENDING_REVIEW" ? "TRACK_SUBMITTED" : "TRACK_DRAFTED",
      target: title,
      detail: `${mediaType} release (${priceTier}${unlockPriceNgn ? ` · ${unlockPriceNgn} NGN` : ""}).`,
    });
    persistHearMusicNow();

    res.status(201).json({
      success: true,
      track,
      ...buildCreatorMePayload(creator),
    });
  });

  router.patch("/creator/tracks/:id", (req, res) => {
    const creator = resolveCreator(req, res);
    if (!creator) return;
    const track = hearMusicStore.tracks.find(
      (t) => t.id === req.params.id && t.ownerCreatorId === creator.id
    );
    if (!track) return res.status(404).json({ error: "Release not found in your catalog." });

    if (req.body?.title !== undefined) {
      const next = String(req.body.title).trim().slice(0, 120);
      if (next) track.title = next;
    }
    if (req.body?.featuring !== undefined) track.featuring = String(req.body.featuring).trim().slice(0, 80);
    if (req.body?.albumTitle !== undefined) track.albumTitle = String(req.body.albumTitle).trim().slice(0, 100);
    if (req.body?.genre !== undefined) track.genre = String(req.body.genre).trim().slice(0, 48);
    if (req.body?.mood !== undefined) track.mood = String(req.body.mood).trim().slice(0, 32);
    if (req.body?.coverUrl !== undefined) {
      const safeCover = sanitizeMediaUrl(req.body.coverUrl, track.coverUrl);
      track.coverUrl = safeCover;
      track.backdropUrl = safeCover;
    }
    if (req.body?.audioUrl !== undefined && req.body.audioUrl !== "") {
      track.audioUrl = sanitizeMediaUrl(req.body.audioUrl, track.audioUrl);
    }
    if (req.body?.videoUrl !== undefined) {
      track.videoUrl = req.body.videoUrl ? sanitizeMediaUrl(req.body.videoUrl, track.videoUrl) : "";
    }
    track.mediaType = track.audioUrl && track.videoUrl ? "BOTH" : track.videoUrl ? "VIDEO" : "AUDIO";
    if (req.body?.lyricsText !== undefined) {
      track.lyrics = parseLyricsText(req.body.lyricsText);
    }
    if (req.body?.priceTier !== undefined) {
      track.priceTier = String(req.body.priceTier).toUpperCase() === "PREMIUM" ? "PREMIUM" : "FREE";
      track.unlockPriceNgn =
        track.priceTier === "PREMIUM"
          ? Math.max(50, Math.min(50000, Math.round(Number(req.body?.unlockPriceNgn ?? track.unlockPriceNgn) || 350)))
          : 0;
    }
    if (req.body?.downloadable !== undefined) track.downloadable = Boolean(req.body.downloadable);
    if (req.body?.isExplicit !== undefined) track.isExplicit = Boolean(req.body.isExplicit);

    if (req.body?.publishIntent) {
      const intent = String(req.body.publishIntent).toUpperCase();
      const canAutoPublish =
        creator.verificationStatus === "VERIFIED" &&
        hearMusicStore.studioConfig?.autoApproveVerifiedCreators !== false;
      if (intent === "ARCHIVE") {
        track.status = "ARCHIVED";
      } else if (intent === "DRAFT") {
        track.status = "DRAFT";
      } else if (intent === "SUBMIT" || intent === "PUBLISH") {
        track.status = canAutoPublish ? "PUBLISHED" : "PENDING_REVIEW";
      }
    }

    recordMusicAudit({
      actor: creator.stageName,
      role: creator.role,
      action: "TRACK_UPDATED",
      target: track.title,
      detail: `Updated metadata/status (${track.status}).`,
    });
    persistHearMusicNow();
    res.json({ success: true, track, ...buildCreatorMePayload(creator) });
  });

  router.delete("/creator/tracks/:id", (req, res) => {
    const creator = resolveCreator(req, res);
    if (!creator) return;
    const idx = hearMusicStore.tracks.findIndex(
      (t) => t.id === req.params.id && t.ownerCreatorId === creator.id
    );
    if (idx === -1) return res.status(404).json({ error: "Release not found in your catalog." });
    const [removed] = hearMusicStore.tracks.splice(idx, 1);

    recordMusicAudit({
      actor: creator.stageName,
      role: creator.role,
      action: "TRACK_DELETED",
      target: removed.title,
      detail: "Deleted release from creator studio.",
    });
    persistHearMusicNow();
    res.json({ success: true, ...buildCreatorMePayload(creator) });
  });

  // ------------------------------------------------------------------
  // ADMIN, STUDIO, ADMINISTRATIVE & BACKEND CONTROL ROUTES
  // ------------------------------------------------------------------

  router.get("/admin/overview", requireHearMusicAdmin, (_req, res) => {
    res.json(buildAdminOverviewPayload());
  });

  router.post("/admin/tracks/:id/moderate", requireHearMusicAdmin, (req, res) => {
    const idx = hearMusicStore.tracks.findIndex((t) => t.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: "Track not found." });
    const track = hearMusicStore.tracks[idx];
    const action = String(req.body?.action || "").toUpperCase();
    const reviewNote = String(req.body?.reviewNote || "").trim().slice(0, 220);

    if (action === "DELETE") {
      hearMusicStore.tracks.splice(idx, 1);
      recordMusicAudit({
        actor: req.adminActor || "Administrator",
        role: "ADMIN",
        action: "ADMIN_TRACK_DELETED",
        target: track.title,
        detail: reviewNote || "Removed release from AdSHearMusic catalog.",
      });
      persistHearMusicNow();
      return res.json({ success: true, ...buildAdminOverviewPayload() });
    }

    if (action === "PUBLISH") track.status = "PUBLISHED";
    else if (action === "REJECT") track.status = "REJECTED";
    else if (action === "ARCHIVE") track.status = "ARCHIVED";
    else if (action === "FEATURE") track.isFeaturedHero = true;
    else if (action === "UNFEATURE") track.isFeaturedHero = false;

    if (reviewNote) track.reviewNote = reviewNote;
    if (req.body?.chartRank !== undefined) {
      const rank = Number(req.body.chartRank);
      if (Number.isFinite(rank) && rank >= 1) track.chartRank = Math.round(rank);
    }
    if (req.body?.downloadable !== undefined) track.downloadable = Boolean(req.body.downloadable);
    if (req.body?.priceTier !== undefined) {
      track.priceTier = String(req.body.priceTier).toUpperCase() === "PREMIUM" ? "PREMIUM" : "FREE";
    }
    if (req.body?.unlockPriceNgn !== undefined) {
      track.unlockPriceNgn =
        track.priceTier === "PREMIUM"
          ? Math.max(0, Math.min(50000, Math.round(Number(req.body.unlockPriceNgn) || 0)))
          : 0;
    }

    recordMusicAudit({
      actor: req.adminActor || "Administrator",
      role: "ADMIN",
      action: `ADMIN_TRACK_${action || "UPDATED"}`,
      target: track.title,
      detail: reviewNote || `Status: ${track.status}`,
    });
    persistHearMusicNow();
    res.json({ success: true, track, ...buildAdminOverviewPayload() });
  });

  router.post("/admin/creators/:id/status", requireHearMusicAdmin, (req, res) => {
    const creator = hearMusicStore.creatorAccounts?.[req.params.id];
    if (!creator) return res.status(404).json({ error: "Creator account not found." });

    const nextStatus = String(req.body?.verificationStatus || "").toUpperCase();
    if (["VERIFIED", "PENDING", "SUSPENDED"].includes(nextStatus)) {
      creator.verificationStatus = nextStatus;
      if (nextStatus === "SUSPENDED") {
        for (const [tok, cid] of creatorSessions.entries()) {
          if (cid === creator.id) creatorSessions.delete(tok);
        }
      }
      if (creator.linkedArtistId) {
        const artist = hearMusicStore.artists.find((a) => a.id === creator.linkedArtistId);
        if (artist) artist.verified = nextStatus === "VERIFIED";
      }
    }
    if (req.body?.royaltySplitPct !== undefined) {
      const split = Number(req.body.royaltySplitPct);
      if (Number.isFinite(split)) creator.royaltySplitPct = Math.max(0, Math.min(100, Math.round(split)));
    }
    creator.updatedAt = new Date().toISOString();

    recordMusicAudit({
      actor: req.adminActor || "Administrator",
      role: "ADMIN",
      action: `CREATOR_${creator.verificationStatus}`,
      target: `${creator.stageName} (${creator.role})`,
      detail: String(req.body?.badgeNote || `Royalty split: ${creator.royaltySplitPct}%`).slice(0, 180),
    });
    persistHearMusicNow();
    res.json({ success: true, creator: serializeCreator(creator), ...buildAdminOverviewPayload() });
  });

  router.post("/admin/apis", requireHearMusicAdmin, (req, res) => {
    if (!hearMusicStore.apiCredentials) hearMusicStore.apiCredentials = {};
    const updates = req.body?.credentials || {};
    const clearKeys = Array.isArray(req.body?.clearKeys) ? req.body.clearKeys : [];
    const changed = [];

    for (const key of API_CREDENTIAL_KEYS) {
      if (clearKeys.includes(key)) {
        hearMusicStore.apiCredentials[key] = "";
        changed.push(`cleared ${key}`);
        continue;
      }
      const raw = updates[key];
      if (typeof raw === "string" && raw.trim().length > 0) {
        hearMusicStore.apiCredentials[key] = raw.trim().slice(0, 256);
        changed.push(`updated ${key}`);
      }
    }

    recordMusicAudit({
      actor: req.adminActor || "Administrator",
      role: "ADMIN",
      action: "API_KEYS_UPDATED",
      target: "External Music Providers",
      detail: changed.length > 0 ? changed.join(", ") : "No changes submitted.",
    });
    persistHearMusicNow();

    res.json({
      success: true,
      apiStatus: getMaskedApiStatus(),
      changed,
    });
  });

  router.post("/admin/config", requireHearMusicAdmin, (req, res) => {
    const cfg = hearMusicStore.studioConfig || {};
    const body = req.body || {};

    if (body.autoApproveVerifiedCreators !== undefined) {
      cfg.autoApproveVerifiedCreators = Boolean(body.autoApproveVerifiedCreators);
    }
    if (body.allowCreatorDirectUpload !== undefined) {
      cfg.allowCreatorDirectUpload = Boolean(body.allowCreatorDirectUpload);
    }
    if (body.allowFreeDownloads !== undefined) {
      cfg.allowFreeDownloads = Boolean(body.allowFreeDownloads);
    }
    if (body.maintenanceMode !== undefined) {
      cfg.maintenanceMode = Boolean(body.maintenanceMode);
    }
    if (body.maxUploadMb !== undefined) {
      const n = Number(body.maxUploadMb);
      if (Number.isFinite(n)) cfg.maxUploadMb = Math.max(5, Math.min(50, Math.round(n)));
    }
    if (body.platformFeePct !== undefined) {
      const n = Number(body.platformFeePct);
      if (Number.isFinite(n)) cfg.platformFeePct = Math.max(0, Math.min(50, Math.round(n)));
    }
    if (body.tipFeePct !== undefined) {
      const n = Number(body.tipFeePct);
      if (Number.isFinite(n)) cfg.tipFeePct = Math.max(0, Math.min(40, Math.round(n)));
    }
    if (body.syncIntervalMinutes !== undefined) {
      const n = Number(body.syncIntervalMinutes);
      if (Number.isFinite(n)) cfg.syncIntervalMinutes = Math.max(5, Math.min(120, Math.round(n)));
    }

    hearMusicStore.studioConfig = cfg;
    recordMusicAudit({
      actor: req.adminActor || "Administrator",
      role: "ADMIN",
      action: "STUDIO_CONFIG_UPDATED",
      target: "Backend Policy",
      detail: `Max upload ${cfg.maxUploadMb}MB · Fee ${cfg.platformFeePct}% · Sync ${cfg.syncIntervalMinutes}m`,
    });
    persistHearMusicNow();
    res.json({ success: true, studioConfig: cfg, ...buildAdminOverviewPayload() });
  });

  router.post("/admin/sync", requireHearMusicAdmin, async (req, res) => {
    try {
      const result = await syncRealtimeMusicCatalog({ force: true });
      recordMusicAudit({
        actor: req.adminActor || "Administrator",
        role: "ADMIN",
        action: "MANUAL_SYNC_TRIGGERED",
        target: "All Music Feeds",
        detail: `Added ${result.addedCount} new tracks; ${result.total} published.`,
      });
      res.json({ success: true, syncResult: result, ...buildAdminOverviewPayload() });
    } catch (err) {
      res.status(500).json({ error: err?.message || "Sync failed." });
    }
  });

  router.get("/admin/export", requireHearMusicAdmin, (_req, res) => {
    const safeCreators = Object.values(hearMusicStore.creatorAccounts || {}).map(serializeCreator);
    const snapshot = {
      exportedAt: new Date().toISOString(),
      platform: "AdSHearMusic",
      studioConfig: hearMusicStore.studioConfig,
      syncStatus: hearMusicStore.syncStatus,
      apiStatus: getMaskedApiStatus(),
      creators: safeCreators,
      artists: hearMusicStore.artists,
      playlists: hearMusicStore.playlists,
      tracks: hearMusicStore.tracks,
      auditLogs: hearMusicStore.auditLogs,
    };
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="adshearmusic-backup-${new Date().toISOString().slice(0, 10)}.json"`
    );
    res.send(JSON.stringify(snapshot, null, 2));
  });

  return router;
}
