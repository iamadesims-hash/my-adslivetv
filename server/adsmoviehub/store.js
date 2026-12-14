import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, "data");
const STORE_FILE = path.join(DATA_DIR, "moviehub-db.json");

let persistTimer = null;

export function isValidHttpOrAssetUrl(raw) {
  if (!raw || typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/assets/") || trimmed.startsWith("/src/assets/")) {
    return !trimmed.includes("..") && !/[<>"']/.test(trimmed);
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function sanitizeSafeUrl(raw, fallback = "") {
  return isValidHttpOrAssetUrl(raw) ? String(raw).trim() : fallback;
}

const initialCatalog = [
  {
    id: "mov_orbital_horizon",
    title: "Orbital Horizon: Zero Protocol",
    tagline: "Beyond low Earth orbit, one rogue transmission rewrites human history.",
    synopsis:
      "Commander Kaelen Vance intercepts an unauthorized quantum beacon drifting inside a collapsing solar array. With oxygen reserves falling and rival orbital syndicates closing in, his crew must decode the signal before Earth's defense grid triggers total blackout.",
    type: "MOVIE",
    genre: ["Sci-Fi", "Thriller", "Action"],
    releaseYear: 2026,
    runtimeMinutes: 138,
    ageRating: "16+",
    imdbScore: 8.7,
    qualityBadge: "4K UHD",
    posterAsset: "orbital",
    posterUrl: "",
    backdropAsset: "orbital",
    backdropUrl: "",
    cardAccent: "#FACC15",
    isFeaturedHero: true,
    trendingRank: 1,
    priceTier: "VIP_ONLY",
    rentPriceNgn: 1800,
    buyPriceNgn: 4900,
    rentHours: 48,
    creatorId: "usr_creator_02",
    creatorName: "Horizon Pictures Studio",
    creatorSharePct: 70,
    viewsCount: 148920,
    likesCount: 19420,
    dislikesCount: 214,
    trailerUrl: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    streamUrl: "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
    fallbackMp4: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    qualityStreams: {
      "4K UHD": "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
      "1080p HD": "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
      "720p": "https://stream.mux.com/VZtzUzGRv02OhRnZCxcNg49OilvolTqdnFLEqBsTwaxU.m3u8",
      "480p Saver": "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    },
    subtitles: [
      { lang: "EN", label: "English (CC)", cues: ["[00:00] Quantum array telemetry online.", "[00:14] Commander, incoming burst on encrypted band 9.", "[00:32] Initiate orbital burn before debris sweep."] },
      { lang: "FR", label: "Français", cues: ["[00:00] Télémétrie quantique en ligne.", "[00:14] Commandant, signal crypté détecté."] },
      { lang: "ES", label: "Español", cues: ["[00:00] Telemetría cuántica activada.", "[00:14] Comandante, señal entrante detectada."] },
    ],
    introStartSec: 12,
    introEndSec: 38,
    chapters: [
      { title: "Solar Array Breach", startSec: 0 },
      { title: "Signal Decryption", startSec: 45 },
      { title: "Orbital Burn", startSec: 120 },
      { title: "Zero Protocol Finale", startSec: 210 },
    ],
    xrayCast: [
      { name: "Damson Vance", role: "Commander Kaelen", trivia: "Filmed zero-gravity visor sequences in a custom 360-degree gimbal rig." },
      { name: "Elena Park", role: "Dr. Sora Lin", trivia: "Consulted real ESA flight engineers for dialogue accuracy." },
      { name: "Victor Kalu", role: "Director", trivia: "Shot natively in anamorphic 4K laser projection." },
    ],
    episodes: [],
    sourceProvider: "STUDIO_ORIGINAL",
    externalId: "orig_orbital_2026",
    status: "PUBLISHED",
    downloadable: true,
    fileSizeMb: 1840,
    createdAt: new Date(Date.now() - 86400000 * 5).toISOString(),
    updatedAt: new Date(Date.now() - 3600000).toISOString(),
  },
  {
    id: "mov_lagos_express",
    title: "Lagos Night Express",
    tagline: "One armored courier. Twelve hours across Third Mainland Bridge.",
    synopsis:
      "When a retired tactical driver agrees to escort a whistleblower from Victoria Island to Ikeja before dawn, every checkpoint turns hostile. High-octane practical stunts meet razor-sharp street intrigue across neon-soaked Lagos.",
    type: "MOVIE",
    genre: ["Action", "Crime", "Drama"],
    releaseYear: 2026,
    runtimeMinutes: 124,
    ageRating: "18+",
    imdbScore: 8.5,
    qualityBadge: "4K UHD",
    posterAsset: "lagos",
    posterUrl: "",
    backdropAsset: "orbital",
    backdropUrl: "",
    cardAccent: "#FACC15",
    isFeaturedHero: true,
    trendingRank: 2,
    priceTier: "RENT_BUY",
    rentPriceNgn: 1500,
    buyPriceNgn: 4200,
    rentHours: 48,
    creatorId: "usr_creator_03",
    creatorName: "NaijaFrame Originals",
    creatorSharePct: 70,
    viewsCount: 215400,
    likesCount: 28110,
    dislikesCount: 190,
    trailerUrl: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    streamUrl: "https://stream.mux.com/VZtzUzGRv02OhRnZCxcNg49OilvolTqdnFLEqBsTwaxU.m3u8",
    fallbackMp4: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    qualityStreams: {
      "4K UHD": "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
      "1080p HD": "https://stream.mux.com/VZtzUzGRv02OhRnZCxcNg49OilvolTqdnFLEqBsTwaxU.m3u8",
      "720p": "https://stream.mux.com/VZtzUzGRv02OhRnZCxcNg49OilvolTqdnFLEqBsTwaxU.m3u8",
      "480p Saver": "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    },
    subtitles: [
      { lang: "EN", label: "English (CC)", cues: ["[00:00] Third Mainland Bridge traffic clears at 01:00.", "[00:18] Stay below the radar and watch the toll gate."] },
      { lang: "FR", label: "Français", cues: ["[00:00] Le pont reste dégagé jusqu'à l'aube."] },
    ],
    introStartSec: 8,
    introEndSec: 28,
    chapters: [
      { title: "Victoria Island Pickup", startSec: 0 },
      { title: "Bridge Ambush", startSec: 50 },
      { title: "Ikeja Safe House", startSec: 130 },
    ],
    xrayCast: [
      { name: "Tobi Adebayo", role: "Femi 'V8' Cole", trivia: "Performed 85% of precision drift driving stunts himself." },
      { name: "Chioma Nnadi", role: "Adaeze (Whistleblower)", trivia: "Winner of Best Breakout Performance 2026." },
    ],
    episodes: [],
    sourceProvider: "STUDIO_ORIGINAL",
    externalId: "orig_lagos_2026",
    status: "PUBLISHED",
    downloadable: true,
    fileSizeMb: 1460,
    createdAt: new Date(Date.now() - 86400000 * 4).toISOString(),
    updatedAt: new Date(Date.now() - 7200000).toISOString(),
  },
  {
    id: "ser_blue_meridian",
    title: "The Blue Meridian",
    tagline: "Every harbor hides a cipher. Every season deepens the conspiracy.",
    synopsis:
      "A forensic maritime investigator uncovers a shadowy shipping network moving encrypted hardware across West African and Mediterranean ports. Six gripping episodes of slow-burn espionage and relentless cliffhangers.",
    type: "SERIES",
    genre: ["Mystery", "Crime", "Thriller"],
    releaseYear: 2026,
    runtimeMinutes: 54,
    ageRating: "16+",
    imdbScore: 8.9,
    qualityBadge: "4K UHD",
    posterAsset: "meridian",
    posterUrl: "",
    backdropAsset: "orbital",
    backdropUrl: "",
    cardAccent: "#38BDF8",
    isFeaturedHero: true,
    trendingRank: 3,
    priceTier: "RENT_BUY",
    rentPriceNgn: 2200,
    buyPriceNgn: 6500,
    rentHours: 48,
    creatorId: "usr_creator_02",
    creatorName: "Meridian Drama Lab",
    creatorSharePct: 70,
    viewsCount: 184320,
    likesCount: 22950,
    dislikesCount: 145,
    trailerUrl: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    streamUrl: "https://stream.mux.com/v69RSHhFelSm4701snP22dYz2jICy4E4FUyk02rW4gxRM.m3u8",
    fallbackMp4: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    qualityStreams: {
      "4K UHD": "https://stream.mux.com/v69RSHhFelSm4701snP22dYz2jICy4E4FUyk02rW4gxRM.m3u8",
      "1080p HD": "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
      "720p": "https://stream.mux.com/VZtzUzGRv02OhRnZCxcNg49OilvolTqdnFLEqBsTwaxU.m3u8",
      "480p Saver": "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    },
    subtitles: [
      { lang: "EN", label: "English (CC)", cues: ["[00:00] Fog rolls across Pier 14.", "[00:22] Manifest container 408 doesn't exist on customs logs."] },
      { lang: "ES", label: "Español", cues: ["[00:00] La niebla cubre el muelle 14."] },
    ],
    introStartSec: 10,
    introEndSec: 35,
    chapters: [
      { title: "Dockside Ledger", startSec: 0 },
      { title: "Signal Buoy", startSec: 40 },
    ],
    xrayCast: [
      { name: "Nadia Osei", role: "Inspector Zainab", trivia: "Shot across real container terminals in Tangier and Apapa." },
      { name: "Marcus Lindqvist", role: "Capt. Henrik", trivia: "Speaks four languages on set." },
    ],
    episodes: [
      {
        id: "ep_bm_s1e1",
        seasonNumber: 1,
        episodeNumber: 1,
        title: "Ghost Manifest",
        synopsis: "An unmanned freighter drifts into harbor carrying only encrypted drives and an empty bridge.",
        runtimeMinutes: 52,
        streamUrl: "https://stream.mux.com/v69RSHhFelSm4701snP22dYz2jICy4E4FUyk02rW4gxRM.m3u8",
        fallbackMp4: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
        fileSizeMb: 680,
      },
      {
        id: "ep_bm_s1e2",
        seasonNumber: 1,
        episodeNumber: 2,
        title: "Cold Beacon",
        synopsis: "Zainab traces a satellite relay to an offshore platform masquerading as weather research.",
        runtimeMinutes: 54,
        streamUrl: "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
        fallbackMp4: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
        fileSizeMb: 710,
      },
      {
        id: "ep_bm_s1e3",
        seasonNumber: 1,
        episodeNumber: 3,
        title: "Zero Tide",
        synopsis: "A double agent surfaces inside maritime intelligence during a midnight storm.",
        runtimeMinutes: 58,
        streamUrl: "https://stream.mux.com/VZtzUzGRv02OhRnZCxcNg49OilvolTqdnFLEqBsTwaxU.m3u8",
        fallbackMp4: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
        fileSizeMb: 745,
      },
    ],
    sourceProvider: "STUDIO_ORIGINAL",
    externalId: "orig_meridian_2026",
    status: "PUBLISHED",
    downloadable: true,
    fileSizeMb: 2135,
    createdAt: new Date(Date.now() - 86400000 * 3).toISOString(),
    updatedAt: new Date(Date.now() - 5400000).toISOString(),
  },
  {
    id: "mov_crown_gilded",
    title: "Crown of the Gilded Lion",
    tagline: "Empires rise on strategy, betrayal, and unspoken oaths.",
    synopsis:
      "Inside an opulent royal court on the brink of succession crisis, three rival heirs battle across marble halls and secret alliances to claim the sovereign seal.",
    type: "MOVIE",
    genre: ["History", "Drama"],
    releaseYear: 2026,
    runtimeMinutes: 146,
    ageRating: "13+",
    imdbScore: 8.3,
    qualityBadge: "1080p HD",
    posterAsset: "crown",
    posterUrl: "",
    backdropAsset: "orbital",
    backdropUrl: "",
    cardAccent: "#EAB308",
    isFeaturedHero: false,
    trendingRank: 4,
    priceTier: "FREE",
    rentPriceNgn: 0,
    buyPriceNgn: 0,
    rentHours: 0,
    creatorId: "usr_creator_01",
    creatorName: "Royal Guild Cinema",
    creatorSharePct: 70,
    viewsCount: 312800,
    likesCount: 31400,
    dislikesCount: 312,
    trailerUrl: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    streamUrl: "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
    fallbackMp4: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    qualityStreams: {
      "1080p HD": "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
      "720p": "https://stream.mux.com/VZtzUzGRv02OhRnZCxcNg49OilvolTqdnFLEqBsTwaxU.m3u8",
      "480p Saver": "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    },
    subtitles: [
      { lang: "EN", label: "English (CC)", cues: ["[00:00] Trumpet fanfare echoes across the marble court.", "[00:19] The council awaits the royal decree."] },
    ],
    introStartSec: 15,
    introEndSec: 40,
    chapters: [
      { title: "The Succession Banquet", startSec: 0 },
      { title: "Seal of Gold", startSec: 65 },
    ],
    xrayCast: [
      { name: "Chidi Ezeugo", role: "Lord Regent", trivia: "Costumes hand-embroidered with 18k gold-leaf thread." },
      { name: "Amara Diallo", role: "Queen Consort", trivia: "Score recorded with a 64-piece symphony." },
    ],
    episodes: [],
    sourceProvider: "STUDIO_ORIGINAL",
    externalId: "orig_crown_2026",
    status: "PUBLISHED",
    downloadable: true,
    fileSizeMb: 1290,
    createdAt: new Date(Date.now() - 86400000 * 7).toISOString(),
    updatedAt: new Date(Date.now() - 10800000).toISOString(),
  },
  {
    id: "mov_vault_zero",
    title: "Vault Zero: Syndicate",
    tagline: "Sixty seconds to crack an unbreakable subterranean bank.",
    synopsis:
      "A crew of disillusioned cybersecurity architects and heist tacticians attempts the impossible: lifting frozen sovereign reserves from an automated Zurich bullion vault without firing a single shot.",
    type: "MOVIE",
    genre: ["Crime", "Thriller", "Action"],
    releaseYear: 2026,
    runtimeMinutes: 118,
    ageRating: "16+",
    imdbScore: 8.4,
    qualityBadge: "4K UHD",
    posterAsset: "vault",
    posterUrl: "",
    backdropAsset: "orbital",
    backdropUrl: "",
    cardAccent: "#FACC15",
    isFeaturedHero: false,
    trendingRank: 5,
    priceTier: "RENT_BUY",
    rentPriceNgn: 1200,
    buyPriceNgn: 3500,
    rentHours: 48,
    creatorId: "usr_creator_02",
    creatorName: "Syndicate Films",
    creatorSharePct: 70,
    viewsCount: 98400,
    likesCount: 11200,
    dislikesCount: 95,
    trailerUrl: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    streamUrl: "https://stream.mux.com/VZtzUzGRv02OhRnZCxcNg49OilvolTqdnFLEqBsTwaxU.m3u8",
    fallbackMp4: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    qualityStreams: {
      "4K UHD": "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
      "1080p HD": "https://stream.mux.com/VZtzUzGRv02OhRnZCxcNg49OilvolTqdnFLEqBsTwaxU.m3u8",
      "480p Saver": "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    },
    subtitles: [
      { lang: "EN", label: "English (CC)", cues: ["[00:00] Thermal sensors sweeping Sector 4.", "[00:25] Override key accepted. 58 seconds remaining."] },
    ],
    introStartSec: 6,
    introEndSec: 22,
    chapters: [
      { title: "Blueprints & Spoof", startSec: 0 },
      { title: "Laser Grid", startSec: 45 },
    ],
    xrayCast: [
      { name: "Lucas Kane", role: "Mastermind", trivia: "Built a real working biometric vault prop on stage B." },
    ],
    episodes: [],
    sourceProvider: "STUDIO_ORIGINAL",
    externalId: "orig_vault_2026",
    status: "PUBLISHED",
    downloadable: true,
    fileSizeMb: 1120,
    createdAt: new Date(Date.now() - 86400000 * 2).toISOString(),
    updatedAt: new Date(Date.now() - 3600000).toISOString(),
  },
  {
    id: "doc_stadium_kings",
    title: "Kings of the Floodlights",
    tagline: "Unfiltered locker-room access to football's greatest championship nights.",
    synopsis:
      "A four-part sports documentary following managers, tactical analysts, and match-winners behind closed doors before 90-minute European classics and global tournaments.",
    type: "DOCUMENTARY",
    genre: ["Documentary", "Sports"],
    releaseYear: 2026,
    runtimeMinutes: 62,
    ageRating: "PG",
    imdbScore: 9.1,
    qualityBadge: "4K UHD",
    posterAsset: "stadium",
    posterUrl: "",
    backdropAsset: "stadium",
    backdropUrl: "",
    cardAccent: "#10B981",
    isFeaturedHero: false,
    trendingRank: 6,
    priceTier: "AVOD",
    rentPriceNgn: 0,
    buyPriceNgn: 1800,
    rentHours: 48,
    creatorId: "usr_creator_03",
    creatorName: "AdSLiveTv Original Docs",
    creatorSharePct: 70,
    viewsCount: 402100,
    likesCount: 45800,
    dislikesCount: 112,
    trailerUrl: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    streamUrl: "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
    fallbackMp4: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    qualityStreams: {
      "4K UHD": "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
      "1080p HD": "https://stream.mux.com/VZtzUzGRv02OhRnZCxcNg49OilvolTqdnFLEqBsTwaxU.m3u8",
      "480p Saver": "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    },
    subtitles: [
      { lang: "EN", label: "English (CC)", cues: ["[00:00] 80,000 fans roaring beneath the floodlights.", "[00:20] Every pass at 110 BPM decides history."] },
    ],
    introStartSec: 5,
    introEndSec: 20,
    chapters: [
      { title: "Tunnel Tension", startSec: 0 },
      { title: "90th Minute Winner", startSec: 55 },
    ],
    xrayCast: [
      { name: "AdSLiveTv Field Crew", role: "Producers", trivia: "Captured with 14 pitchside cinema cameras at 120fps." },
    ],
    episodes: [
      {
        id: "ep_doc_1",
        seasonNumber: 1,
        episodeNumber: 1,
        title: "Part I: Tactical Chessboard",
        synopsis: "How high-press triggers dismantle possession giants.",
        runtimeMinutes: 58,
        streamUrl: "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
        fallbackMp4: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
        fileSizeMb: 620,
      },
      {
        id: "ep_doc_2",
        seasonNumber: 1,
        episodeNumber: 2,
        title: "Part II: Penalty Shootout Psychology",
        synopsis: "Goalkeepers and strikers break down the ultimate nerve test.",
        runtimeMinutes: 64,
        streamUrl: "https://stream.mux.com/VZtzUzGRv02OhRnZCxcNg49OilvolTqdnFLEqBsTwaxU.m3u8",
        fallbackMp4: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
        fileSizeMb: 690,
      },
    ],
    sourceProvider: "STUDIO_ORIGINAL",
    externalId: "orig_stadium_2026",
    status: "PUBLISHED",
    downloadable: true,
    fileSizeMb: 1310,
    createdAt: new Date(Date.now() - 86400000 * 1).toISOString(),
    updatedAt: new Date(Date.now() - 1800000).toISOString(),
  },
];

export const movieHubStore = {
  catalog: initialCatalog,
  purchases: [
    {
      id: "mp_seed_01",
      userId: "usr_player_adsgamon_01",
      titleId: "mov_lagos_express",
      titleName: "Lagos Night Express",
      purchaseType: "BUY",
      amountPaidNgn: 4200,
      adscoinUsed: 0,
      creatorId: "usr_creator_03",
      creatorPayoutNgn: 2940,
      status: "ACTIVE",
      expiresAt: null,
      createdAt: new Date(Date.now() - 86400000).toISOString(),
    },
  ],
  downloads: [
    {
      id: "dl_seed_01",
      userId: "usr_player_adsgamon_01",
      titleId: "mov_lagos_express",
      episodeId: null,
      titleName: "Lagos Night Express",
      quality: "1080p HD",
      fileSizeMb: 1460,
      progress: 100,
      status: "READY",
      licenseToken: "DRM-LIC-LAGOS-2026-991A",
      createdAt: new Date(Date.now() - 43200000).toISOString(),
    },
  ],
  watchProgress: {
    "usr_player_adsgamon_01:mov_lagos_express": {
      userId: "usr_player_adsgamon_01",
      titleId: "mov_lagos_express",
      episodeId: null,
      positionSec: 42,
      durationSec: 124 * 60,
      updatedAt: new Date(Date.now() - 1800000).toISOString(),
    },
  },
  watchlist: {
    "usr_player_adsgamon_01": ["mov_orbital_horizon", "ser_blue_meridian"],
  },
  userReactions: {},
  comments: [
    {
      id: "cmt_01",
      titleId: "mov_orbital_horizon",
      userId: "usr_creator_02",
      userName: "Tunde AccaMaster",
      text: "That zero-gravity reactor sequence in 4K UHD is elite cinema!",
      timestampSec: 34,
      rating: 5,
      tipAmountNgn: 500,
      isWatchParty: true,
      createdAt: new Date(Date.now() - 7200000).toISOString(),
    },
    {
      id: "cmt_02",
      titleId: "mov_lagos_express",
      userId: "usr_creator_03",
      userName: "Amaka GoalQueen",
      text: "Downloaded on MovieBox mode for my Abuja flight — zero buffering!",
      timestampSec: 18,
      rating: 5,
      tipAmountNgn: 0,
      isWatchParty: false,
      createdAt: new Date(Date.now() - 3600000).toISOString(),
    },
  ],
  mediaRiskConfig: {
    enforceDrmTokens: true,
    antiPiracyWatermark: true,
    maxConcurrentStreams: 3,
    maxDownloadsPerUser: 10,
    creatorRevenueSharePct: 70,
    autoLockFraudSpendLimit: 100000,
    allowGuestFreePreviews: true,
    blockedCountries: [],
    syncIntervalMinutes: 30,
  },
  mediaRiskFlags: [
    {
      id: "flg_seed_01",
      titleId: "mov_vault_zero",
      titleName: "Vault Zero: Syndicate",
      reporterUserId: "usr_creator_02",
      reporterName: "Auto Piracy Shield",
      reason: "CONCURRENT_TOKEN_CHECK",
      detail: "Automated anti-piracy probe verified single-device DRM token lock active.",
      severity: "LOW",
      status: "RESOLVED",
      createdAt: new Date(Date.now() - 86400000).toISOString(),
      resolvedAt: new Date(Date.now() - 43200000).toISOString(),
    },
  ],
  apiCredentials: {
    TMDB_API_KEY: process.env.TMDB_API_KEY || "",
    OMDB_API_KEY: process.env.OMDB_API_KEY || "",
    YOUTUBE_API_KEY: process.env.YOUTUBE_API_KEY || "",
    CDN_DRM_SECRET: process.env.CDN_DRM_SECRET || process.env.STREAM_SIGNING_SECRET || "",
  },
  syncStatus: {
    lastSyncAt: null,
    lastProvider: "INITIAL_SEED",
    importedCount: 0,
    history: [],
  },
  liveEvents: [],
};

const VERIFIED_HLS_BACKUP = "https://stream.mux.com/VZtzUzGRv02OhRnZCxcNg49OilvolTqdnFLEqBsTwaxU.m3u8";
const VERIFIED_MP4_BACKUP = "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4";

function healCatalogItemStreams(item) {
  if (!item || typeof item !== "object") return item;
  const fixUrl = (u) => {
    if (typeof u !== "string") return u;
    if (u.includes("pts_700k/playlist.m3u8")) return VERIFIED_HLS_BACKUP;
    if (u.includes("commondatastorage.googleapis.com")) return VERIFIED_MP4_BACKUP;
    return u;
  };

  item.streamUrl = fixUrl(item.streamUrl);
  item.trailerUrl = fixUrl(item.trailerUrl);
  item.fallbackMp4 = fixUrl(item.fallbackMp4);
  if (item.qualityStreams && typeof item.qualityStreams === "object") {
    for (const qk of Object.keys(item.qualityStreams)) {
      item.qualityStreams[qk] = fixUrl(item.qualityStreams[qk]);
    }
  }
  if (Array.isArray(item.episodes)) {
    item.episodes = item.episodes.map((ep) => ({
      ...ep,
      streamUrl: fixUrl(ep.streamUrl),
      fallbackMp4: fixUrl(ep.fallbackMp4),
    }));
  }
  if (Array.isArray(item.subtitles)) {
    item.subtitles = item.subtitles
      .map((track) => ({
        ...track,
        cues: (track.cues || []).filter(
          (c) => !String(c).includes("AdSMovieHub Cloud") && !String(c).includes("Synced live via AdSMovieHub")
        ),
      }))
      .filter((track) => track.cues.length > 0);
  }
  return item;
}

export function sortCatalogOriginalsFirst(list) {
  const sourceList = Array.isArray(list) ? list : [];
  const byId = new Map();
  for (const item of sourceList) {
    if (item && item.id) byId.set(item.id, healCatalogItemStreams(item));
  }
  for (const orig of initialCatalog) {
    if (!byId.has(orig.id)) {
      byId.set(orig.id, healCatalogItemStreams(JSON.parse(JSON.stringify(orig))));
    }
  }
  return Array.from(byId.values()).sort((a, b) => {
    const aIsApi = a.sourceProvider && a.sourceProvider !== "STUDIO_ORIGINAL" ? 0 : 1;
    const bIsApi = b.sourceProvider && b.sourceProvider !== "STUDIO_ORIGINAL" ? 0 : 1;
    if (aIsApi !== bIsApi) return aIsApi - bIsApi;
    const rankDiff = Number(a.trendingRank ?? 999) - Number(b.trendingRank ?? 999);
    if (rankDiff !== 0) return rankDiff;
    return Date.parse(b.updatedAt || b.createdAt || 0) - Date.parse(a.updatedAt || a.createdAt || 0);
  });
}

function loadMovieHubFromDisk() {
  try {
    if (!fs.existsSync(STORE_FILE)) return;
    const raw = fs.readFileSync(STORE_FILE, "utf8");
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed.catalog) && parsed.catalog.length > 0) {
      movieHubStore.catalog = sortCatalogOriginalsFirst(parsed.catalog);
    }
    if (Array.isArray(parsed.purchases)) movieHubStore.purchases = parsed.purchases;
    if (Array.isArray(parsed.downloads)) movieHubStore.downloads = parsed.downloads;
    if (parsed.watchProgress && typeof parsed.watchProgress === "object") movieHubStore.watchProgress = parsed.watchProgress;
    if (parsed.watchlist && typeof parsed.watchlist === "object") movieHubStore.watchlist = parsed.watchlist;
    if (parsed.userReactions && typeof parsed.userReactions === "object") movieHubStore.userReactions = parsed.userReactions;
    if (Array.isArray(parsed.comments)) movieHubStore.comments = parsed.comments;
    if (parsed.mediaRiskConfig && typeof parsed.mediaRiskConfig === "object") {
      movieHubStore.mediaRiskConfig = { ...movieHubStore.mediaRiskConfig, ...parsed.mediaRiskConfig };
    }
    if (Array.isArray(parsed.mediaRiskFlags)) movieHubStore.mediaRiskFlags = parsed.mediaRiskFlags;
    if (parsed.apiCredentials && typeof parsed.apiCredentials === "object") {
      for (const k of Object.keys(movieHubStore.apiCredentials)) {
        if (parsed.apiCredentials[k]) movieHubStore.apiCredentials[k] = parsed.apiCredentials[k];
      }
    }
    if (parsed.syncStatus && typeof parsed.syncStatus === "object") {
      movieHubStore.syncStatus = { ...movieHubStore.syncStatus, ...parsed.syncStatus };
    }
    if (Array.isArray(parsed.liveEvents)) {
      movieHubStore.liveEvents = parsed.liveEvents;
    }
  } catch (err) {
    console.warn("AdSMovieHub load warning:", err?.message || err);
  }
}

loadMovieHubFromDisk();
writeMovieHubDisk();

export function writeMovieHubDisk() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmpFile = `${STORE_FILE}.${crypto.randomBytes(4).toString("hex")}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(movieHubStore, null, 2), "utf8");
    fs.renameSync(tmpFile, STORE_FILE);
  } catch (err) {
    console.warn("AdSMovieHub persist error:", err?.message || err);
  }
}

export function persistMovieHubNow() {
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    persistTimer = null;
    writeMovieHubDisk();
  }, 150);
}
