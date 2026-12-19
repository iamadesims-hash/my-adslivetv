import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const DATA_DIR = path.join(__dirname, "data");
export const UPLOADS_DIR = path.join(DATA_DIR, "uploads");
const STORE_FILE = path.join(DATA_DIR, "hearmusic-db.json");

let persistTimer = null;

export const CREATOR_ROLES = ["ARTIST", "MANAGER", "SONGWRITER", "DJ"];
export const TRACK_STATUSES = [
  "PUBLISHED",
  "PENDING_REVIEW",
  "DRAFT",
  "REJECTED",
  "ARCHIVED",
];

export function isValidMediaUrl(raw) {
  if (!raw || typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (
    trimmed.startsWith("/assets/") ||
    trimmed.startsWith("/src/assets/") ||
    trimmed.startsWith("/api/hearmusic/media/")
  ) {
    return !trimmed.includes("..") && !/[<>"']/.test(trimmed);
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    // Block loopback and link-local metadata endpoints
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "0.0.0.0" ||
      host === "169.254.169.254" ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function sanitizeMediaUrl(raw, fallback = "") {
  return isValidMediaUrl(raw) ? String(raw).trim() : fallback;
}

export function resolveSafeUploadPath(filename) {
  if (!filename || typeof filename !== "string") return null;
  const clean = path.basename(filename);
  if (!clean || clean !== filename || clean.includes("..") || !/^[a-zA-Z0-9._-]+$/.test(clean)) {
    return null;
  }
  const baseResolved = path.resolve(UPLOADS_DIR);
  const fullResolved = path.resolve(baseResolved, clean);
  if (!fullResolved.startsWith(baseResolved + path.sep)) {
    return null;
  }
  return fullResolved;
}

export function maskApiValue(raw) {
  const val = String(raw || "").trim();
  if (!val) return "";
  if (val.length <= 8) return "••••" + val.slice(-2);
  return `${val.slice(0, 4)}••••${val.slice(-4)}`;
}

const initialArtists = [
  {
    id: "art_burna_studio",
    name: "Kaelen Eko",
    handle: "@kaeleneko",
    verified: true,
    genre: "Afrobeats",
    country: "Nigeria",
    monthlyListeners: 4820400,
    followersCount: 1940200,
    coverAsset: "lagosGold",
    coverUrl: "",
    bio: "Lagos-born Afro-fusion vocalist blending live brass horns, highlife guitars, and stadium percussion.",
  },
  {
    id: "art_amapiano_collective",
    name: "Zuri & Mpho",
    handle: "@zurimpho",
    verified: true,
    genre: "Amapiano",
    country: "South Africa · Nigeria",
    monthlyListeners: 3195000,
    followersCount: 1120500,
    coverAsset: "amapianoNight",
    coverUrl: "",
    bio: "Analog log-drum architects shaping midnight Amapiano & soulful dancefloor anthems.",
  },
  {
    id: "art_crown_bars",
    name: "Toby Crown",
    handle: "@tobycrown",
    verified: true,
    genre: "Hip-Hop",
    country: "UK · Nigeria",
    monthlyListeners: 2640800,
    followersCount: 985300,
    coverAsset: "hiphopCrown",
    coverUrl: "",
    bio: "Lyrical storyteller fusing gritty 808 percussion with soulful choir harmonies.",
  },
  {
    id: "art_velvet_duet",
    name: "Sora & Damson",
    handle: "@soradamson",
    verified: true,
    genre: "R&B / Soul",
    country: "Nigeria",
    monthlyListeners: 1875400,
    followersCount: 742100,
    coverAsset: "studioSession",
    coverUrl: "",
    bio: "Warm analog R&B and Alte duet known for one-take acoustic & studio visual sessions.",
  },
];

const initialTracks = [
  {
    id: "trk_eko_gold_horizon",
    title: "Gold Over Third Mainland",
    artistId: "art_burna_studio",
    artistName: "Kaelen Eko",
    featuring: "feat. Sora",
    albumTitle: "Lagos Courtyard Sessions",
    genre: "Afrobeats",
    mood: "Party",
    mediaType: "BOTH",
    durationSec: 214,
    bpm: 106,
    releaseYear: 2026,
    coverAsset: "lagosGold",
    coverUrl: "",
    backdropAsset: "afrobeatsStage",
    backdropUrl: "",
    audioUrl: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3",
    videoUrl: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    hlsVideoUrl: "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
    qualityBadge: "Hi-Fi 24-bit",
    priceTier: "FREE",
    unlockPriceNgn: 0,
    downloadable: true,
    fileSizeMb: 8.4,
    videoSizeMb: 42.6,
    playsCount: 1842910,
    likesCount: 142300,
    repostsCount: 28410,
    chartRank: 1,
    chartDelta: 2,
    isFeaturedHero: true,
    isExplicit: false,
    status: "PUBLISHED",
    ownerCreatorId: null,
    uploaderRole: "ARTIST",
    royaltySplitPct: 80,
    reviewNote: "Approved editorial premiere.",
    sourceProvider: "STUDIO_ORIGINAL",
    externalId: "orig_eko_gold_2026",
    lyrics: [
      { timeSec: 0, line: "Sunrise hitting bronze across the lagoon" },
      { timeSec: 12, line: "Brass section breathing, Lagos waking up in tune" },
      { timeSec: 26, line: "Every step heavy like the drums in the courtyard" },
      { timeSec: 42, line: "Turn the dial higher, let the whole city hear it" },
      { timeSec: 58, line: "Gold over Third Mainland, we never slow down" },
      { timeSec: 76, line: "Hands in the skyline, rhythm taking the crown" },
    ],
    createdAt: new Date(Date.now() - 86400000 * 6).toISOString(),
  },
  {
    id: "trk_amapiano_midnight_vu",
    title: "Midnight Log Drum (Studio Cut)",
    artistId: "art_amapiano_collective",
    artistName: "Zuri & Mpho",
    featuring: "",
    albumTitle: "Smoked Vinyl Vol. 2",
    genre: "Amapiano",
    mood: "Workout",
    mediaType: "AUDIO",
    durationSec: 248,
    bpm: 113,
    releaseYear: 2026,
    coverAsset: "amapianoNight",
    coverUrl: "",
    backdropAsset: "amapianoNight",
    backdropUrl: "",
    audioUrl: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3",
    videoUrl: "",
    hlsVideoUrl: "",
    qualityBadge: "320kbps MP3",
    priceTier: "FREE",
    unlockPriceNgn: 0,
    downloadable: true,
    fileSizeMb: 9.6,
    videoSizeMb: 0,
    playsCount: 1294500,
    likesCount: 98400,
    repostsCount: 19220,
    chartRank: 2,
    chartDelta: 1,
    isFeaturedHero: false,
    isExplicit: false,
    status: "PUBLISHED",
    ownerCreatorId: null,
    uploaderRole: "DJ",
    royaltySplitPct: 80,
    reviewNote: "Approved studio cut.",
    sourceProvider: "STUDIO_ORIGINAL",
    externalId: "orig_amapiano_vu_2026",
    lyrics: [
      { timeSec: 0, line: "Warm needles glowing on the analog board" },
      { timeSec: 18, line: "Shaker in the pocket, log drum hits the floor" },
      { timeSec: 38, line: "From Johannesburg to Victoria Island lights" },
      { timeSec: 60, line: "Midnight frequency keeping the crowd alive" },
    ],
    createdAt: new Date(Date.now() - 86400000 * 5).toISOString(),
  },
  {
    id: "trk_crown_concrete_echo",
    title: "Concrete Halo (Official Video)",
    artistId: "art_crown_bars",
    artistName: "Toby Crown",
    featuring: "feat. Kaelen Eko",
    albumTitle: "Soundstage Chronicles",
    genre: "Hip-Hop",
    mood: "Focus",
    mediaType: "BOTH",
    durationSec: 198,
    bpm: 92,
    releaseYear: 2026,
    coverAsset: "hiphopCrown",
    coverUrl: "",
    backdropAsset: "hiphopCrown",
    backdropUrl: "",
    audioUrl: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3",
    videoUrl: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    hlsVideoUrl: "https://stream.mux.com/VZtzUzGRv02OhRnZCxcNg49OilvolTqdnFLEqBsTwaxU.m3u8",
    qualityBadge: "1080p HD Video",
    priceTier: "FREE",
    unlockPriceNgn: 0,
    downloadable: true,
    fileSizeMb: 7.8,
    videoSizeMb: 54.2,
    playsCount: 984120,
    likesCount: 84210,
    repostsCount: 15800,
    chartRank: 3,
    chartDelta: -1,
    isFeaturedHero: true,
    isExplicit: true,
    status: "PUBLISHED",
    ownerCreatorId: null,
    uploaderRole: "ARTIST",
    royaltySplitPct: 80,
    reviewNote: "Approved official video.",
    sourceProvider: "STUDIO_ORIGINAL",
    externalId: "orig_crown_halo_2026",
    lyrics: [
      { timeSec: 0, line: "Single overhead beam in a quiet concrete room" },
      { timeSec: 15, line: "Wrote the whole verse before the bassline boomed" },
      { timeSec: 32, line: "Emerald shadows on the studio wall" },
      { timeSec: 50, line: "Never fold under pressure when the lights stand tall" },
    ],
    createdAt: new Date(Date.now() - 86400000 * 4).toISOString(),
  },
  {
    id: "trk_sora_analog_duet",
    title: "Velvet Condenser (Live Studio Session)",
    artistId: "art_velvet_duet",
    artistName: "Sora & Damson",
    featuring: "",
    albumTitle: "Late Night Tape",
    genre: "R&B / Soul",
    mood: "Chill",
    mediaType: "BOTH",
    durationSec: 232,
    bpm: 84,
    releaseYear: 2026,
    coverAsset: "studioSession",
    coverUrl: "",
    backdropAsset: "studioSession",
    backdropUrl: "",
    audioUrl: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-4.mp3",
    videoUrl: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    hlsVideoUrl: "https://stream.mux.com/v69RSHhFelSm4701snP22dYz2jICy4E4FUyk02rW4gxRM.m3u8",
    qualityBadge: "Lossless FLAC",
    priceTier: "FREE",
    unlockPriceNgn: 0,
    downloadable: true,
    fileSizeMb: 24.5,
    videoSizeMb: 48.0,
    playsCount: 742800,
    likesCount: 69300,
    repostsCount: 11400,
    chartRank: 4,
    chartDelta: 3,
    isFeaturedHero: true,
    isExplicit: false,
    status: "PUBLISHED",
    ownerCreatorId: null,
    uploaderRole: "SONGWRITER",
    royaltySplitPct: 80,
    reviewNote: "Approved live studio session.",
    sourceProvider: "STUDIO_ORIGINAL",
    externalId: "orig_sora_duet_2026",
    lyrics: [
      { timeSec: 0, line: "Warm lamps humming in the wooden booth" },
      { timeSec: 16, line: "Two voices harmonizing honest truth" },
      { timeSec: 34, line: "Faders pushed softly to the golden line" },
      { timeSec: 52, line: "Stay till the morning tape runs out of time" },
    ],
    createdAt: new Date(Date.now() - 86400000 * 3).toISOString(),
  },
  {
    id: "trk_arena_anthem_live",
    title: "Stadium Floodlights (Live Encore)",
    artistId: "art_burna_studio",
    artistName: "Kaelen Eko",
    featuring: "feat. Zuri & Mpho",
    albumTitle: "Live at Eko Dome",
    genre: "Afrobeats",
    mood: "Party",
    mediaType: "BOTH",
    durationSec: 265,
    bpm: 110,
    releaseYear: 2026,
    coverAsset: "afrobeatsStage",
    coverUrl: "",
    backdropAsset: "afrobeatsStage",
    backdropUrl: "",
    audioUrl: "https://www.soundhelix.com/examples/mp3/SoundHelix-Song-5.mp3",
    videoUrl: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    hlsVideoUrl: "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
    qualityBadge: "Hi-Fi Master",
    priceTier: "PREMIUM",
    unlockPriceNgn: 350,
    downloadable: true,
    fileSizeMb: 28.2,
    videoSizeMb: 68.4,
    playsCount: 1520400,
    likesCount: 131800,
    repostsCount: 24900,
    chartRank: 5,
    chartDelta: 0,
    isFeaturedHero: true,
    isExplicit: false,
    status: "PUBLISHED",
    ownerCreatorId: null,
    uploaderRole: "MANAGER",
    royaltySplitPct: 80,
    reviewNote: "Approved premium master.",
    sourceProvider: "STUDIO_ORIGINAL",
    externalId: "orig_arena_live_2026",
    lyrics: [
      { timeSec: 0, line: "Thirty thousand voices singing back the hook" },
      { timeSec: 18, line: "Green and amber lasers lighting up the roof" },
      { timeSec: 36, line: "Bassline shaking every seat inside the dome" },
      { timeSec: 55, line: "This is where the rhythm always finds its home" },
    ],
    createdAt: new Date(Date.now() - 86400000 * 2).toISOString(),
  },
];

const initialPlaylists = [
  {
    id: "pl_afrobeats_hot",
    title: "Afrobeats & Naija Top 50",
    subtitle: "Daily curated heat from Lagos, London, and Johannesburg.",
    curator: "AdSHearMusic Editorial",
    coverAsset: "lagosGold",
    coverUrl: "",
    mood: "Party",
    isEditorial: true,
    ownerUserId: "system",
    trackIds: ["trk_eko_gold_horizon", "trk_arena_anthem_live", "trk_amapiano_midnight_vu"],
    followersCount: 412000,
    createdAt: new Date(Date.now() - 86400000 * 10).toISOString(),
  },
  {
    id: "pl_amapiano_night",
    title: "Midnight Amapiano & Club",
    subtitle: "Deep log drums, private school piano, and late-night mixes.",
    curator: "AdSHearMusic Club Desk",
    coverAsset: "amapianoNight",
    coverUrl: "",
    mood: "Workout",
    isEditorial: true,
    ownerUserId: "system",
    trackIds: ["trk_amapiano_midnight_vu", "trk_eko_gold_horizon"],
    followersCount: 289400,
    createdAt: new Date(Date.now() - 86400000 * 8).toISOString(),
  },
  {
    id: "pl_video_premieres",
    title: "Official Music Video Premieres",
    subtitle: "High-definition live sessions and visual cinema.",
    curator: "AdSHearMusic Video",
    coverAsset: "afrobeatsStage",
    coverUrl: "",
    mood: "Focus",
    isEditorial: true,
    ownerUserId: "system",
    trackIds: ["trk_crown_concrete_echo", "trk_sora_analog_duet", "trk_arena_anthem_live"],
    followersCount: 356900,
    createdAt: new Date(Date.now() - 86400000 * 7).toISOString(),
  },
  {
    id: "pl_late_night_soul",
    title: "Velvet R&B & Acoustic Sessions",
    subtitle: "Analog studio recordings for late-night focus and unwind.",
    curator: "AdSHearMusic Chill",
    coverAsset: "studioSession",
    coverUrl: "",
    mood: "Chill",
    isEditorial: true,
    ownerUserId: "system",
    trackIds: ["trk_sora_analog_duet", "trk_crown_concrete_echo"],
    followersCount: 194500,
    createdAt: new Date(Date.now() - 86400000 * 4).toISOString(),
  },
];

function createDefaultStore() {
  return {
    tracks: JSON.parse(JSON.stringify(initialTracks)),
    artists: JSON.parse(JSON.stringify(initialArtists)),
    playlists: JSON.parse(JSON.stringify(initialPlaylists)),
    creatorAccounts: {}, // { [creatorId]: { id, role, email, fullName, stageName, handle, bio, genre, country, labelOrRoster, bookingEmail, socialHandle, royaltySplitPct, verificationStatus, linkedArtistId, passwordHash, earningsNgn, createdAt, updatedAt } }
    likes: {},
    reposts: {},
    follows: {},
    downloads: [],
    unlocks: [],
    history: {},
    comments: [
      {
        id: "mcmt_01",
        trackId: "trk_eko_gold_horizon",
        userId: "usr_demo_01",
        userName: "Chinedu Okafor",
        text: "That live horn transition at 0:26 hits like an arena encore!",
        timestampSec: 26,
        tipAmountNgn: 500,
        createdAt: new Date(Date.now() - 3600000 * 4).toISOString(),
      },
      {
        id: "mcmt_02",
        trackId: "trk_crown_concrete_echo",
        userId: "usr_demo_02",
        userName: "Amina Bello",
        text: "Cleanest video cinematography on AdSHearMusic right now.",
        timestampSec: 15,
        tipAmountNgn: 0,
        createdAt: new Date(Date.now() - 3600000 * 2).toISOString(),
      },
    ],
    apiCredentials: {
      SPOTIFY_CLIENT_ID: "",
      SPOTIFY_CLIENT_SECRET: "",
      YOUTUBE_API_KEY: "",
      LASTFM_API_KEY: "",
      DEEZER_APP_ID: "",
      AUDIUS_APP_NAME: "AdSHearMusic",
    },
    studioConfig: {
      autoApproveVerifiedCreators: true,
      allowCreatorDirectUpload: true,
      allowFreeDownloads: true,
      maxUploadMb: 20,
      platformFeePct: 20,
      tipFeePct: 10,
      syncIntervalMinutes: 15,
      maintenanceMode: false,
    },
    auditLogs: [
      {
        id: "aud_boot_01",
        actor: "System",
        role: "BACKEND",
        action: "STORE_INITIALIZED",
        target: "AdSHearMusic",
        detail: "Initialized catalog, studio policies, and real-time API registry.",
        createdAt: new Date().toISOString(),
      },
    ],
    syncStatus: {
      lastSyncAt: null,
      lastProvider: "Studio Seed + Pending Live Sync",
      importedCount: initialTracks.length,
      sources: ["Apple Music RSS", "iTunes Charts", "Deezer Charts", "Audius Discovery", "Studio Originals"],
      providerReport: [],
    },
  };
}

export const hearMusicStore = createDefaultStore();
// Active creator session tokens stay strictly in server RAM
export const creatorSessions = new Map();

export function recordMusicAudit({ actor = "System", role = "BACKEND", action, target = "", detail = "" }) {
  const entry = {
    id: `aud_${crypto.randomBytes(4).toString("hex")}`,
    actor: String(actor).slice(0, 80),
    role: String(role).slice(0, 24),
    action: String(action).slice(0, 64),
    target: String(target).slice(0, 120),
    detail: String(detail).slice(0, 260),
    createdAt: new Date().toISOString(),
  };
  if (!Array.isArray(hearMusicStore.auditLogs)) hearMusicStore.auditLogs = [];
  hearMusicStore.auditLogs.unshift(entry);
  if (hearMusicStore.auditLogs.length > 250) {
    hearMusicStore.auditLogs = hearMusicStore.auditLogs.slice(0, 250);
  }
  return entry;
}

export function loadHearMusicStore() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    if (!fs.existsSync(STORE_FILE)) {
      fs.writeFileSync(STORE_FILE, JSON.stringify(hearMusicStore, null, 2));
      return;
    }
    const raw = fs.readFileSync(STORE_FILE, "utf8");
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      if (Array.isArray(parsed.tracks) && parsed.tracks.length > 0) {
        hearMusicStore.tracks = parsed.tracks.map((t) => ({
          status: "PUBLISHED",
          ownerCreatorId: null,
          uploaderRole: "ARTIST",
          royaltySplitPct: 80,
          reviewNote: "",
          ...t,
        }));
      }
      if (Array.isArray(parsed.artists) && parsed.artists.length > 0) hearMusicStore.artists = parsed.artists;
      if (Array.isArray(parsed.playlists) && parsed.playlists.length > 0) hearMusicStore.playlists = parsed.playlists;
      if (parsed.creatorAccounts && typeof parsed.creatorAccounts === "object") {
        hearMusicStore.creatorAccounts = parsed.creatorAccounts;
      }
      if (parsed.likes && typeof parsed.likes === "object") hearMusicStore.likes = parsed.likes;
      if (parsed.reposts && typeof parsed.reposts === "object") hearMusicStore.reposts = parsed.reposts;
      if (parsed.follows && typeof parsed.follows === "object") hearMusicStore.follows = parsed.follows;
      if (Array.isArray(parsed.downloads)) hearMusicStore.downloads = parsed.downloads;
      if (Array.isArray(parsed.unlocks)) hearMusicStore.unlocks = parsed.unlocks;
      if (parsed.history && typeof parsed.history === "object") hearMusicStore.history = parsed.history;
      if (Array.isArray(parsed.comments)) hearMusicStore.comments = parsed.comments;
      if (parsed.apiCredentials && typeof parsed.apiCredentials === "object") {
        hearMusicStore.apiCredentials = { ...hearMusicStore.apiCredentials, ...parsed.apiCredentials };
      }
      if (parsed.studioConfig && typeof parsed.studioConfig === "object") {
        hearMusicStore.studioConfig = { ...hearMusicStore.studioConfig, ...parsed.studioConfig };
      }
      if (Array.isArray(parsed.auditLogs)) {
        hearMusicStore.auditLogs = parsed.auditLogs.slice(0, 250);
      }
      if (parsed.syncStatus && typeof parsed.syncStatus === "object") {
        hearMusicStore.syncStatus = { ...hearMusicStore.syncStatus, ...parsed.syncStatus };
      }
    }
  } catch (err) {
    console.warn("AdSHearMusic load warning:", err?.message || err);
  }
}

export function persistHearMusicNow() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(STORE_FILE, JSON.stringify(hearMusicStore, null, 2));
  } catch (err) {
    console.warn("AdSHearMusic persist error:", err?.message || err);
  }
}

export function schedulePersistHearMusic() {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    persistHearMusicNow();
  }, 1500);
}

loadHearMusicStore();
