import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, "data");
const DB_FILE = path.join(DATA_DIR, "ads-hub-db.json");

export const VALID_NETWORKS = ["ADSENSE", "GAM", "HYBRID"];
export const VALID_FORMATS = [
  "DISPLAY",
  "IN_FEED",
  "IN_ARTICLE",
  "MULTIPLEX",
  "ANCHOR",
  "REWARDED",
  "VIDEO_PREROLL",
  "INTERSTITIAL",
];
export const VALID_EVENT_TYPES = [
  "IMPRESSION",
  "VIEWABLE",
  "CLICK",
  "REWARDED_COMPLETE",
];

const envPubId = String(process.env.ADSENSE_PUBLISHER_ID || "").trim();
const envGamCode = String(process.env.GAM_NETWORK_CODE || "").trim();
const envImaTag = String(process.env.GAM_IMA_VAST_TAG_URL || "").trim();

export const DEFAULT_ADS_CONFIG = {
  configId: "global",
  adsenseEnabled: true,
  adsensePublisherId: envPubId,
  autoAdsEnabled: false,
  gamEnabled: true,
  gamNetworkCode: envGamCode,
  gamImaVastTagUrl: envImaTag,
  anchorAdsEnabled: true,
  vignetteAdsEnabled: false,
  rewardedAdsEnabled: true,
  userAdRewardsEnabled: true,
  walletBucket: "BONUS", // "BONUS" or "MAIN"
  usdToNgnRate: 1580,
  userRevenueSharePct: 35,
  defaultImpressionNgn: 1.5,
  defaultClickNgn: 18,
  defaultRewardedNgn: 65,
  impressionCooldownSec: 12,
  clickCooldownSec: 10,
  rewardedCooldownSec: 45,
  dailyUserCapNgn: 3500,
  customAdsTxtLines: "",
  updatedAt: new Date().toISOString(),
};

export const DEFAULT_AD_SLOTS = [
  {
    slotId: "top_leaderboard",
    name: "Header Leaderboard Banner",
    network: "HYBRID",
    format: "DISPLAY",
    placement: "Global Top Header (Below Hero)",
    adsenseSlotId: String(process.env.ADSENSE_SLOT_LEADERBOARD || "").trim(),
    gamAdUnitPath: envGamCode ? `/${envGamCode}/adslivetv_top_leaderboard` : "",
    sizes: [[728, 90], [970, 90], [320, 50]],
    enabled: true,
    rpmEstimateUsd: 1.85,
    rewardImpressionNgn: 1.5,
    rewardClickNgn: 18,
    impressions: 0,
    viewables: 0,
    clicks: 0,
    rewardedCompletions: 0,
    estimatedRevenueUsd: 0,
    userPayoutsNgn: 0,
    updatedAt: new Date().toISOString(),
  },
  {
    slotId: "match_player_preroll",
    name: "Live Stream Pre-Roll Video",
    network: "GAM",
    format: "VIDEO_PREROLL",
    placement: "Live Match Player Container",
    adsenseSlotId: String(process.env.ADSENSE_SLOT_PREROLL || "").trim(),
    gamAdUnitPath: envGamCode ? `/${envGamCode}/adslivetv_stream_preroll` : "",
    sizes: [[640, 360], [1280, 720]],
    enabled: true,
    rpmEstimateUsd: 5.4,
    rewardImpressionNgn: 4,
    rewardClickNgn: 35,
    impressions: 0,
    viewables: 0,
    clicks: 0,
    rewardedCompletions: 0,
    estimatedRevenueUsd: 0,
    userPayoutsNgn: 0,
    updatedAt: new Date().toISOString(),
  },
  {
    slotId: "match_center_rectangle",
    name: "Match Center Medium Rectangle",
    network: "ADSENSE",
    format: "DISPLAY",
    placement: "Live Match Hub Sidebar",
    adsenseSlotId: String(process.env.ADSENSE_SLOT_RECTANGLE || "").trim(),
    gamAdUnitPath: envGamCode ? `/${envGamCode}/adslivetv_match_rect` : "",
    sizes: [[300, 250], [336, 280]],
    enabled: true,
    rpmEstimateUsd: 2.15,
    rewardImpressionNgn: 2,
    rewardClickNgn: 20,
    impressions: 0,
    viewables: 0,
    clicks: 0,
    rewardedCompletions: 0,
    estimatedRevenueUsd: 0,
    userPayoutsNgn: 0,
    updatedAt: new Date().toISOString(),
  },
  {
    slotId: "scores_in_feed",
    name: "Live Scores In-Feed Native",
    network: "ADSENSE",
    format: "IN_FEED",
    placement: "Live Scores Feed",
    adsenseSlotId: String(process.env.ADSENSE_SLOT_INFEED || "").trim(),
    gamAdUnitPath: envGamCode ? `/${envGamCode}/adslivetv_scores_infeed` : "",
    sizes: [[728, 90], [320, 100]],
    enabled: true,
    rpmEstimateUsd: 1.9,
    rewardImpressionNgn: 1.5,
    rewardClickNgn: 16,
    impressions: 0,
    viewables: 0,
    clicks: 0,
    rewardedCompletions: 0,
    estimatedRevenueUsd: 0,
    userPayoutsNgn: 0,
    updatedAt: new Date().toISOString(),
  },
  {
    slotId: "news_in_article",
    name: "News In-Article Fluid Unit",
    network: "ADSENSE",
    format: "IN_ARTICLE",
    placement: "Sports News Reader",
    adsenseSlotId: String(process.env.ADSENSE_SLOT_INARTICLE || "").trim(),
    gamAdUnitPath: envGamCode ? `/${envGamCode}/adslivetv_news_article` : "",
    sizes: [[336, 280], [728, 90]],
    enabled: true,
    rpmEstimateUsd: 2.4,
    rewardImpressionNgn: 2,
    rewardClickNgn: 22,
    impressions: 0,
    viewables: 0,
    clicks: 0,
    rewardedCompletions: 0,
    estimatedRevenueUsd: 0,
    userPayoutsNgn: 0,
    updatedAt: new Date().toISOString(),
  },
  {
    slotId: "news_multiplex",
    name: "News Multiplex Grid",
    network: "ADSENSE",
    format: "MULTIPLEX",
    placement: "Sports News Footer Grid",
    adsenseSlotId: String(process.env.ADSENSE_SLOT_MULTIPLEX || "").trim(),
    gamAdUnitPath: envGamCode ? `/${envGamCode}/adslivetv_news_multiplex` : "",
    sizes: [[728, 250], [300, 250]],
    enabled: true,
    rpmEstimateUsd: 1.65,
    rewardImpressionNgn: 1.5,
    rewardClickNgn: 15,
    impressions: 0,
    viewables: 0,
    clicks: 0,
    rewardedCompletions: 0,
    estimatedRevenueUsd: 0,
    userPayoutsNgn: 0,
    updatedAt: new Date().toISOString(),
  },
  {
    slotId: "moviehub_banner",
    name: "AdSMovieHub Cinema Banner",
    network: "HYBRID",
    format: "DISPLAY",
    placement: "AdSMovieHub Header",
    adsenseSlotId: String(process.env.ADSENSE_SLOT_MOVIEHUB || "").trim(),
    gamAdUnitPath: envGamCode ? `/${envGamCode}/adslivetv_moviehub_banner` : "",
    sizes: [[728, 90], [320, 50]],
    enabled: true,
    rpmEstimateUsd: 2.75,
    rewardImpressionNgn: 2.5,
    rewardClickNgn: 24,
    impressions: 0,
    viewables: 0,
    clicks: 0,
    rewardedCompletions: 0,
    estimatedRevenueUsd: 0,
    userPayoutsNgn: 0,
    updatedAt: new Date().toISOString(),
  },
  {
    slotId: "hearmusic_banner",
    name: "AdSHearMusic Companion Banner",
    network: "HYBRID",
    format: "DISPLAY",
    placement: "AdSHearMusic Player View",
    adsenseSlotId: String(process.env.ADSENSE_SLOT_HEARMUSIC || "").trim(),
    gamAdUnitPath: envGamCode ? `/${envGamCode}/adslivetv_hearmusic_banner` : "",
    sizes: [[728, 90], [320, 50]],
    enabled: true,
    rpmEstimateUsd: 2.1,
    rewardImpressionNgn: 2,
    rewardClickNgn: 18,
    impressions: 0,
    viewables: 0,
    clicks: 0,
    rewardedCompletions: 0,
    estimatedRevenueUsd: 0,
    userPayoutsNgn: 0,
    updatedAt: new Date().toISOString(),
  },
  {
    slotId: "rewards_rewarded_video",
    name: "Rewards Express Watch-to-Earn",
    network: "GAM",
    format: "REWARDED",
    placement: "Rewards Express Hub Modal",
    adsenseSlotId: String(process.env.ADSENSE_SLOT_REWARDED || "").trim(),
    gamAdUnitPath: envGamCode ? `/${envGamCode}/adslivetv_rewarded_earn` : "",
    sizes: [[640, 360], [300, 250]],
    enabled: true,
    rpmEstimateUsd: 8.5,
    rewardImpressionNgn: 65,
    rewardClickNgn: 45,
    impressions: 0,
    viewables: 0,
    clicks: 0,
    rewardedCompletions: 0,
    estimatedRevenueUsd: 0,
    userPayoutsNgn: 0,
    updatedAt: new Date().toISOString(),
  },
  {
    slotId: "casino_lobby_banner",
    name: "Casino Hub Partner Banner",
    network: "GAM",
    format: "DISPLAY",
    placement: "AdSGamOn Casino Lobby",
    adsenseSlotId: "",
    gamAdUnitPath: envGamCode ? `/${envGamCode}/adslivetv_casino_banner` : "",
    sizes: [[728, 90], [320, 50]],
    enabled: true,
    rpmEstimateUsd: 3.1,
    rewardImpressionNgn: 2,
    rewardClickNgn: 22,
    impressions: 0,
    viewables: 0,
    clicks: 0,
    rewardedCompletions: 0,
    estimatedRevenueUsd: 0,
    userPayoutsNgn: 0,
    updatedAt: new Date().toISOString(),
  },
  {
    slotId: "sticky_bottom_anchor",
    name: "Sticky Bottom Anchor Bar",
    network: "HYBRID",
    format: "ANCHOR",
    placement: "Global Viewport Footer Anchor",
    adsenseSlotId: String(process.env.ADSENSE_SLOT_ANCHOR || "").trim(),
    gamAdUnitPath: envGamCode ? `/${envGamCode}/adslivetv_bottom_anchor` : "",
    sizes: [[728, 90], [320, 50]],
    enabled: true,
    rpmEstimateUsd: 2.35,
    rewardImpressionNgn: 1.5,
    rewardClickNgn: 20,
    impressions: 0,
    viewables: 0,
    clicks: 0,
    rewardedCompletions: 0,
    estimatedRevenueUsd: 0,
    userPayoutsNgn: 0,
    updatedAt: new Date().toISOString(),
  },
  {
    slotId: "marketplace_sidebar",
    name: "Marketplace Native Card",
    network: "ADSENSE",
    format: "IN_FEED",
    placement: "Deals & Sellers Marketplace",
    adsenseSlotId: String(process.env.ADSENSE_SLOT_MARKETPLACE || "").trim(),
    gamAdUnitPath: envGamCode ? `/${envGamCode}/adslivetv_marketplace_native` : "",
    sizes: [[300, 250], [320, 100]],
    enabled: true,
    rpmEstimateUsd: 2.2,
    rewardImpressionNgn: 1.5,
    rewardClickNgn: 18,
    impressions: 0,
    viewables: 0,
    clicks: 0,
    rewardedCompletions: 0,
    estimatedRevenueUsd: 0,
    userPayoutsNgn: 0,
    updatedAt: new Date().toISOString(),
  },
];

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function createInitialStore() {
  return {
    config: structuredClone(DEFAULT_ADS_CONFIG),
    slots: structuredClone(DEFAULT_AD_SLOTS),
    totals: {
      impressions: 0,
      viewables: 0,
      clicks: 0,
      rewardedCompletions: 0,
      estimatedRevenueUsd: 0,
      totalUserPayoutsNgn: 0,
      totalCoinsIssued: 0,
    },
    userStats: {},
    events: [],
    adminLogs: [],
  };
}

function loadStore() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(DB_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
      const mergedSlots = Array.isArray(parsed.slots) && parsed.slots.length > 0
        ? parsed.slots
        : structuredClone(DEFAULT_AD_SLOTS);
      return {
        ...createInitialStore(),
        ...parsed,
        config: {
          ...structuredClone(DEFAULT_ADS_CONFIG),
          ...(parsed.config || {}),
        },
        slots: mergedSlots,
      };
    }
  } catch (err) {
    console.warn("[GoogleAdsHub] Failed to load DB file, starting fresh:", err.message);
  }
  return createInitialStore();
}

export const adsStore = loadStore();

let saveTimer = null;
export function schedulePersistAds() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    persistAdsNow();
  }, 500);
}

export function persistAdsNow() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(adsStore, null, 2), "utf8");
    fs.renameSync(tmp, DB_FILE);
  } catch (err) {
    console.error("[GoogleAdsHub] Failed to persist DB:", err.message);
  }
}

export function getOrCreateUserAdStats(userId) {
  const today = todayKey();
  let stats = adsStore.userStats[userId];
  if (!stats) {
    stats = {
      userId,
      todayDate: today,
      todayEarnedNgn: 0,
      totalEarnedNgn: 0,
      totalCoins: 0,
      impressions: 0,
      viewables: 0,
      clicks: 0,
      rewardedCompletions: 0,
      bySlot: {},
      byNetwork: {
        ADSENSE: { count: 0, ngn: 0 },
        GAM: { count: 0, ngn: 0 },
        HYBRID: { count: 0, ngn: 0 },
      },
      lastEventAt: {},
      lastDedupKeys: {},
    };
    adsStore.userStats[userId] = stats;
  }
  if (stats.todayDate !== today) {
    stats.todayDate = today;
    stats.todayEarnedNgn = 0;
    stats.lastDedupKeys = {};
  }
  return stats;
}

export function logAdsAdmin(actor, action, target, detail) {
  adsStore.adminLogs.unshift({
    id: `adsadm_${crypto.randomBytes(4).toString("hex")}`,
    actor: String(actor || "Ad Ops Admin"),
    action: String(action),
    target: String(target || "GLOBAL"),
    detail: String(detail || ""),
    createdAt: new Date().toISOString(),
  });
  if (adsStore.adminLogs.length > 250) {
    adsStore.adminLogs = adsStore.adminLogs.slice(0, 250);
  }
}

export function generateAdsTxt() {
  const lines = [
    "# AdSLiveTv Authorized Digital Sellers (Google AdSense & Google Ad Manager)",
    `# Updated: ${adsStore.config.updatedAt || new Date().toISOString()}`,
  ];
  const pubIdRaw = String(adsStore.config.adsensePublisherId || "").trim();
  const normalizedPub = pubIdRaw.replace(/^ca-/i, "");
  if (/^pub-\d{10,20}$/i.test(normalizedPub)) {
    lines.push(`google.com, ${normalizedPub}, DIRECT, f08c47fec0942fa0`);
  } else {
    lines.push("# Configure ADSENSE_PUBLISHER_ID (ca-pub-XXXXXXXXXXXX) in /admin -> Ad Ops to activate Google AdSense authorization.");
  }
  const gamCode = String(adsStore.config.gamNetworkCode || "").trim();
  if (/^\d{4,20}$/.test(gamCode)) {
    lines.push(`# Google Ad Manager Network Code: ${gamCode}`);
  }
  const custom = String(adsStore.config.customAdsTxtLines || "").trim();
  if (custom) {
    lines.push("");
    lines.push("# Additional Authorized Sellers");
    for (const line of custom.split(/\r?\n/)) {
      const clean = line.trim();
      if (clean) lines.push(clean);
    }
  }
  return `${lines.join("\n")}\n`;
}

export function getPublicAdsConfig() {
  const c = adsStore.config;
  return {
    configId: c.configId,
    adsenseEnabled: Boolean(c.adsenseEnabled),
    adsensePublisherId: String(c.adsensePublisherId || ""),
    autoAdsEnabled: Boolean(c.autoAdsEnabled),
    gamEnabled: Boolean(c.gamEnabled),
    gamNetworkCode: String(c.gamNetworkCode || ""),
    gamImaVastTagUrl: String(c.gamImaVastTagUrl || ""),
    anchorAdsEnabled: Boolean(c.anchorAdsEnabled),
    vignetteAdsEnabled: Boolean(c.vignetteAdsEnabled),
    rewardedAdsEnabled: Boolean(c.rewardedAdsEnabled),
    userAdRewardsEnabled: Boolean(c.userAdRewardsEnabled),
    usdToNgnRate: Number(c.usdToNgnRate || 1580),
    userRevenueSharePct: Number(c.userRevenueSharePct || 35),
    updatedAt: c.updatedAt,
    slots: adsStore.slots.map((s) => ({
      slotId: s.slotId,
      name: s.name,
      network: s.network,
      format: s.format,
      placement: s.placement,
      adsenseSlotId: s.adsenseSlotId,
      gamAdUnitPath: s.gamAdUnitPath,
      sizes: s.sizes,
      enabled: Boolean(s.enabled),
      rpmEstimateUsd: Number(s.rpmEstimateUsd || 0),
      rewardImpressionNgn: Number(s.rewardImpressionNgn || 0),
      rewardClickNgn: Number(s.rewardClickNgn || 0),
    })),
    totals: {
      impressions: adsStore.totals.impressions,
      clicks: adsStore.totals.clicks,
      rewardedCompletions: adsStore.totals.rewardedCompletions,
      totalUserPayoutsNgn: Number(adsStore.totals.totalUserPayoutsNgn.toFixed(2)),
    },
  };
}
