import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, "data");
const DB_FILE = path.join(DATA_DIR, "earnings-express-db.json");

export const EXPRESS_ACTION_TYPES = [
  "CLICK",
  "VISIT",
  "WATCH_STREAM",
  "UPLOAD_EXPRESS",
  "DOWNLOAD_EXPRESS",
];

export const DEFAULT_EXPRESS_CONFIG = {
  enabled: true,
  walletBucket: "BONUS", // "BONUS" or "MAIN"
  dailyGlobalBudgetNgn: 2500000,
  aiModel: process.env.GEMINI_EARNINGS_MODEL || "gemini-4-neon",
  rates: {
    CLICK: {
      label: "Verified Clicks",
      description: "Earn on verified match cards, stories, deals & hub clicks.",
      rewardNgn: 15,
      rewardCoins: 10,
      cooldownSec: 8,
      dailyCap: 40,
    },
    VISIT: {
      label: "Site & App Visits",
      description: "Daily check-in & active session visit bonuses across AdSLiveTv.",
      rewardNgn: 120,
      rewardCoins: 75,
      cooldownSec: 300,
      dailyCap: 6,
    },
    WATCH_STREAM: {
      label: "Watch & Stream Live",
      description: "Stream live sports, AdSMovieHub films & AdSHearMusic tracks (per 60s).",
      rewardNgn: 45,
      rewardCoins: 30,
      cooldownSec: 50,
      dailyCap: 90,
    },
    UPLOAD_EXPRESS: {
      label: "Upload Express",
      description: "Instant creator rewards when uploading & publishing audio/video masters.",
      rewardNgn: 500,
      rewardCoins: 350,
      cooldownSec: 20,
      dailyCap: 12,
    },
    DOWNLOAD_EXPRESS: {
      label: "Download Express",
      description: "Verified offline download bonuses on AdSHearMusic & AdSMovieHub.",
      rewardNgn: 85,
      rewardCoins: 50,
      cooldownSec: 15,
      dailyCap: 20,
    },
  },
  streakRewards: [
    { day: 1, rewardNgn: 100, rewardCoins: 50, multiplier: 1.0 },
    { day: 2, rewardNgn: 150, rewardCoins: 80, multiplier: 1.05 },
    { day: 3, rewardNgn: 250, rewardCoins: 140, multiplier: 1.1 },
    { day: 4, rewardNgn: 350, rewardCoins: 200, multiplier: 1.15 },
    { day: 5, rewardNgn: 500, rewardCoins: 300, multiplier: 1.25 },
    { day: 6, rewardNgn: 750, rewardCoins: 450, multiplier: 1.35 },
    { day: 7, rewardNgn: 1500, rewardCoins: 1000, multiplier: 1.5 },
  ],
  tiers: [
    { name: "Bronze", minCoins: 0, multiplier: 1.0 },
    { name: "Silver", minCoins: 1000, multiplier: 1.1 },
    { name: "Gold", minCoins: 3500, multiplier: 1.25 },
    { name: "Platinum", minCoins: 9000, multiplier: 1.45 },
    { name: "Diamond Express", minCoins: 20000, multiplier: 1.75 },
  ],
};

export const DAILY_QUEST_TEMPLATES = [
  {
    id: "q_daily_visit",
    title: "Daily Express Check-In",
    description: "Visit the site or app and check in once today.",
    actionType: "VISIT",
    target: 1,
    bonusNgn: 200,
    bonusCoins: 120,
  },
  {
    id: "q_clicks_5",
    title: "Explorer Click Streak",
    description: "Complete 5 verified match, deal, or media clicks.",
    actionType: "CLICK",
    target: 5,
    bonusNgn: 150,
    bonusCoins: 90,
  },
  {
    id: "q_watch_3",
    title: "Live Viewer Sprint",
    description: "Stream 3 verified minutes of Live Sports, Movies, or Music.",
    actionType: "WATCH_STREAM",
    target: 3,
    bonusNgn: 300,
    bonusCoins: 200,
  },
  {
    id: "q_download_2",
    title: "Download Express Boost",
    description: "Save 2 tracks or movies for offline playback.",
    actionType: "DOWNLOAD_EXPRESS",
    target: 2,
    bonusNgn: 250,
    bonusCoins: 150,
  },
  {
    id: "q_upload_1",
    title: "Creator Upload Express",
    description: "Upload or publish 1 original track/video in Studio.",
    actionType: "UPLOAD_EXPRESS",
    target: 1,
    bonusNgn: 750,
    bonusCoins: 500,
  },
];

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function createInitialStore() {
  return {
    config: structuredClone(DEFAULT_EXPRESS_CONFIG),
    dailyBudgetDate: todayKey(),
    dailyBudgetSpentNgn: 0,
    totalDistributedNgn: 0,
    totalCoinsIssued: 0,
    profiles: {},
    events: [],
    recentFeed: [],
    adminLogs: [],
  };
}

function loadStore() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(DB_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
      return {
        ...createInitialStore(),
        ...parsed,
        config: {
          ...structuredClone(DEFAULT_EXPRESS_CONFIG),
          ...(parsed.config || {}),
          rates: {
            ...structuredClone(DEFAULT_EXPRESS_CONFIG.rates),
            ...(parsed.config?.rates || {}),
          },
        },
      };
    }
  } catch (err) {
    console.warn("[EarningsExpress] Failed to load DB file, initializing clean store:", err.message);
  }
  return createInitialStore();
}

export const earningsStore = loadStore();

let persistTimer = null;
export function schedulePersistEarnings() {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    persistEarningsNow();
  }, 500);
}

export function persistEarningsNow() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${DB_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(earningsStore, null, 2), "utf8");
    fs.renameSync(tmp, DB_FILE);
  } catch (err) {
    console.error("[EarningsExpress] Failed to persist store:", err.message);
  }
}

export function ensureDailyBudgetFresh() {
  const today = todayKey();
  if (earningsStore.dailyBudgetDate !== today) {
    earningsStore.dailyBudgetDate = today;
    earningsStore.dailyBudgetSpentNgn = 0;
  }
}

export function resolveTier(totalCoins) {
  const tiers = earningsStore.config.tiers || DEFAULT_EXPRESS_CONFIG.tiers;
  let active = tiers[0];
  for (const t of tiers) {
    if (totalCoins >= t.minCoins) active = t;
  }
  const idx = tiers.findIndex((t) => t.name === active.name);
  const next = idx >= 0 && idx < tiers.length - 1 ? tiers[idx + 1] : null;
  return { current: active, next };
}

export function getOrCreateProfile(userId, displayName = "Member") {
  const today = todayKey();
  let profile = earningsStore.profiles[userId];
  if (!profile) {
    profile = {
      userId,
      displayName: String(displayName || "Member").slice(0, 48),
      totalEarnedNgn: 0,
      todayEarnedNgn: 0,
      totalCoins: 0,
      todayDate: today,
      dailyCounters: {
        CLICK: 0,
        VISIT: 0,
        WATCH_STREAM: 0,
        UPLOAD_EXPRESS: 0,
        DOWNLOAD_EXPRESS: 0,
      },
      claimedQuestsToday: [],
      lastActionAt: {},
      lastDedupKeys: {},
      currentStreakDays: 0,
      lastCheckInDate: null,
      fraudScore: 0,
      fraudVerdict: "CLEAN",
      fraudReasons: [],
      lastFraudAuditAt: null,
      aiCoach: null,
      suspended: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    earningsStore.profiles[userId] = profile;
  }
  if (displayName && displayName !== "Member") {
    profile.displayName = String(displayName).slice(0, 48);
  }
  if (profile.todayDate !== today) {
    profile.todayDate = today;
    profile.todayEarnedNgn = 0;
    profile.dailyCounters = {
      CLICK: 0,
      VISIT: 0,
      WATCH_STREAM: 0,
      UPLOAD_EXPRESS: 0,
      DOWNLOAD_EXPRESS: 0,
    };
    profile.claimedQuestsToday = [];
    profile.lastDedupKeys = {};
  }
  return profile;
}

export function getStreakMultiplier(streakDays) {
  const list = earningsStore.config.streakRewards || DEFAULT_EXPRESS_CONFIG.streakRewards;
  if (!streakDays || streakDays <= 0) return 1.0;
  const match = list[Math.min(list.length - 1, Math.max(0, streakDays - 1))];
  return Number(match?.multiplier || 1.0);
}

export function maskDisplayName(name) {
  const clean = String(name || "User").trim();
  if (clean.length <= 2) return `${clean[0] || "U"}***`;
  return `${clean.slice(0, 2)}***${clean.slice(-2)}`;
}

export function logEarningsAdmin(actor, action, target, detail) {
  earningsStore.adminLogs.unshift({
    id: `earnadm_${crypto.randomBytes(4).toString("hex")}`,
    actor: String(actor || "Admin"),
    action: String(action),
    target: String(target || "GLOBAL"),
    detail: String(detail || ""),
    createdAt: new Date().toISOString(),
  });
  if (earningsStore.adminLogs.length > 250) {
    earningsStore.adminLogs = earningsStore.adminLogs.slice(0, 250);
  }
}

export function buildLeaderboard(limit = 10) {
  return Object.values(earningsStore.profiles)
    .sort((a, b) => b.totalEarnedNgn - a.totalEarnedNgn || b.totalCoins - a.totalCoins)
    .slice(0, limit)
    .map((p, idx) => ({
      rank: idx + 1,
      userId: p.userId,
      name: maskDisplayName(p.displayName),
      tier: resolveTier(p.totalCoins).current.name,
      totalEarnedNgn: Number(p.totalEarnedNgn.toFixed(2)),
      todayEarnedNgn: Number(p.todayEarnedNgn.toFixed(2)),
      totalCoins: p.totalCoins,
      streakDays: p.currentStreakDays,
    }));
}

export function buildUserQuests(profile) {
  return DAILY_QUEST_TEMPLATES.map((q) => {
    const progress = Number(profile.dailyCounters?.[q.actionType] || 0);
    const completed = progress >= q.target;
    const claimed = Array.isArray(profile.claimedQuestsToday)
      ? profile.claimedQuestsToday.includes(q.id)
      : false;
    return {
      ...q,
      progress: Math.min(q.target, progress),
      completed,
      claimed,
      claimable: completed && !claimed,
    };
  });
}

export function getTodayKey() {
  return todayKey();
}
