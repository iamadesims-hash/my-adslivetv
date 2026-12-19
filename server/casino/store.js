import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";
import { CASINO_SLOT_GAMES, DEFAULT_STUDIO_BRAND } from "./gameConfigs.js";
import { generateServerSeed, hashServerSeed } from "./rngEngine.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, "data");
const STORE_FILE = path.join(DATA_DIR, "casino-hub-db.json");

let persistTimer = null;

function buildDefaultGameSettings() {
  const settings = {};
  for (const g of CASINO_SLOT_GAMES) {
    settings[g.internalId] = {
      internalId: g.internalId,
      rtpPct: g.rtpPct,
      volatility: g.volatility,
      minBet: g.minBet,
      maxBet: g.maxBet,
      isHot: g.isHot,
      isActive: g.isActive,
      displayTitle: g.displayTitle,
      studioBrand: g.studioBrand,
      providerBadge: g.providerBadge,
    };
  }
  return settings;
}

function buildDefaultLicenses() {
  const licenses = {};
  for (const g of CASINO_SLOT_GAMES) {
    licenses[g.internalId] = {
      gameInternalId: g.internalId,
      licensingMode: g.licensingMode,
      aggregatorCode: g.aggregatorCode,
      contractId: g.contractId,
      licenseKeyMasked: "",
      licenseExpiresAt: g.licenseExpiresAt,
      jurisdictionAllowlist: [...g.jurisdictionAllowlist],
      killSwitch: false,
      isActive: true,
      updatedBy: "SYSTEM",
      updatedAt: new Date().toISOString(),
    };
  }
  return licenses;
}

export const casinoHubStore = {
  globalBrandMode: "ORIGINAL", // ORIGINAL | LICENSED_RGS
  showOriginalEditionBadge: true,
  marqueeText:
    "Exclusive VIP Referral Bonus: Earn 0.8% commission on player casino turnover!  •  Instant Paystack, Flutterwave & Crypto deposits active 24/7  •  12 Provably Fair AdSGamOn Originals live now!",
  promoBanner: {
    title: "Welcome Bonus + Daily Cashback",
    subtitle: "Claim up to 100% deposit boost & 10% weekly slot cashback across all 12 AdSGamOn Originals.",
    ctaLabel: "Claim Promo",
    active: true,
  },
  jackpot: {
    currency: "NGN",
    currentAmount: 9152905397.0,
    seedAmount: 9000000000.0,
    contributionPct: 0.5,
    lastWinnerName: "Chidi_VIP",
    lastWinnerAmount: 4250000.0,
    lastTriggeredAt: new Date(Date.now() - 86400000 * 3).toISOString(),
    updatedAt: new Date().toISOString(),
  },
  gameSettings: buildDefaultGameSettings(),
  licenses: buildDefaultLicenses(),
  playerSeeds: {}, // { [userId]: { serverSeed, clientSeed, nonce, prevServerSeed, prevServerSeedHash } }
  favorites: {}, // { [userId]: string[] }
  spins: [], // recent spins (newest first, capped)
  idempotency: {}, // { [key]: { response, createdAt } }
  bigWinTicker: [
    {
      id: "bw_seed_01",
      playerName: "Tunde***",
      gameTitle: "Treasures of Aztec",
      multiplier: 142.5,
      payout: 712500,
      currency: "NGN",
      createdAt: new Date(Date.now() - 180000).toISOString(),
    },
    {
      id: "bw_seed_02",
      playerName: "Amaka***",
      gameTitle: "Crazy777",
      multiplier: 88.0,
      payout: 440000,
      currency: "NGN",
      createdAt: new Date(Date.now() - 420000).toISOString(),
    },
  ],
  vouchers: [], // { id, pinHash, maskedPin, amountNgn, createdBy, redeemedBy, status, createdAt, redeemedAt }
  riskAlerts: [],
  adminLogs: [
    {
      id: "chub_log_boot",
      actor: "SYSTEM",
      action: "INIT_CASINO_HUB",
      target: "AdSGamOn Originals",
      detail: "Initialized 12 provably fair slot titles & strict licensing guard.",
      createdAt: new Date().toISOString(),
    },
  ],
  brandAuditLogs: [
    {
      id: "brand_log_boot",
      actor: "SYSTEM",
      change: "TRADEMARK_SANITIZATION_VERIFIED",
      gameId: "ALL",
      previous: null,
      next: { studioBrand: DEFAULT_STUDIO_BRAND, providerBadge: "ADS" },
      createdAt: new Date().toISOString(),
    },
  ],
};

function loadStore() {
  try {
    if (!fs.existsSync(STORE_FILE)) return;
    const raw = fs.readFileSync(STORE_FILE, "utf8");
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return;
    if (parsed.globalBrandMode) casinoHubStore.globalBrandMode = parsed.globalBrandMode;
    if (typeof parsed.showOriginalEditionBadge === "boolean") {
      casinoHubStore.showOriginalEditionBadge = parsed.showOriginalEditionBadge;
    }
    if (parsed.marqueeText) casinoHubStore.marqueeText = parsed.marqueeText;
    if (parsed.promoBanner) casinoHubStore.promoBanner = { ...casinoHubStore.promoBanner, ...parsed.promoBanner };
    if (parsed.jackpot) casinoHubStore.jackpot = { ...casinoHubStore.jackpot, ...parsed.jackpot };
    if (parsed.gameSettings) {
      for (const [k, v] of Object.entries(parsed.gameSettings)) {
        if (casinoHubStore.gameSettings[k]) {
          casinoHubStore.gameSettings[k] = { ...casinoHubStore.gameSettings[k], ...v };
        }
      }
    }
    if (parsed.licenses) {
      for (const [k, v] of Object.entries(parsed.licenses)) {
        if (casinoHubStore.licenses[k]) {
          casinoHubStore.licenses[k] = { ...casinoHubStore.licenses[k], ...v };
        }
      }
    }
    if (parsed.playerSeeds) casinoHubStore.playerSeeds = parsed.playerSeeds;
    if (parsed.favorites) casinoHubStore.favorites = parsed.favorites;
    if (Array.isArray(parsed.spins)) casinoHubStore.spins = parsed.spins.slice(0, 600);
    if (Array.isArray(parsed.bigWinTicker)) casinoHubStore.bigWinTicker = parsed.bigWinTicker.slice(0, 30);
    if (Array.isArray(parsed.vouchers)) casinoHubStore.vouchers = parsed.vouchers.slice(0, 200);
    if (Array.isArray(parsed.riskAlerts)) casinoHubStore.riskAlerts = parsed.riskAlerts.slice(0, 100);
    if (Array.isArray(parsed.adminLogs)) casinoHubStore.adminLogs = parsed.adminLogs.slice(0, 250);
    if (Array.isArray(parsed.brandAuditLogs)) {
      casinoHubStore.brandAuditLogs = parsed.brandAuditLogs.slice(0, 250);
    }
  } catch (err) {
    console.warn("casino-hub-db load warning:", err?.message || err);
  }
}

export function persistCasinoHubNow() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${STORE_FILE}.tmp`;
    const snapshot = {
      globalBrandMode: casinoHubStore.globalBrandMode,
      showOriginalEditionBadge: casinoHubStore.showOriginalEditionBadge,
      marqueeText: casinoHubStore.marqueeText,
      promoBanner: casinoHubStore.promoBanner,
      jackpot: casinoHubStore.jackpot,
      gameSettings: casinoHubStore.gameSettings,
      licenses: casinoHubStore.licenses,
      playerSeeds: casinoHubStore.playerSeeds,
      favorites: casinoHubStore.favorites,
      spins: casinoHubStore.spins.slice(0, 600),
      bigWinTicker: casinoHubStore.bigWinTicker.slice(0, 30),
      vouchers: casinoHubStore.vouchers.slice(0, 200),
      riskAlerts: casinoHubStore.riskAlerts.slice(0, 100),
      adminLogs: casinoHubStore.adminLogs.slice(0, 250),
      brandAuditLogs: casinoHubStore.brandAuditLogs.slice(0, 250),
    };
    fs.writeFileSync(tmp, JSON.stringify(snapshot, null, 2), "utf8");
    fs.renameSync(tmp, STORE_FILE);
  } catch (err) {
    console.warn("casino-hub-db persist error:", err?.message || err);
  }
}

export function schedulePersistCasinoHub() {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    persistCasinoHubNow();
  }, 600);
}

export function ensurePlayerSeed(userId, clientSeedOverride = null) {
  if (!casinoHubStore.playerSeeds[userId]) {
    casinoHubStore.playerSeeds[userId] = {
      serverSeed: generateServerSeed(),
      clientSeed: `adsgamon_${crypto.randomBytes(6).toString("hex")}`,
      nonce: 0,
      prevServerSeed: null,
      prevServerSeedHash: null,
    };
  }
  const entry = casinoHubStore.playerSeeds[userId];
  if (clientSeedOverride && typeof clientSeedOverride === "string") {
    const clean = clientSeedOverride.trim().slice(0, 64);
    if (clean) entry.clientSeed = clean;
  }
  return entry;
}

export function rotatePlayerSeed(userId, newClientSeed = null) {
  const entry = ensurePlayerSeed(userId);
  entry.prevServerSeed = entry.serverSeed;
  entry.prevServerSeedHash = hashServerSeed(entry.serverSeed);
  entry.serverSeed = generateServerSeed();
  entry.nonce = 0;
  if (newClientSeed && typeof newClientSeed === "string") {
    const clean = newClientSeed.trim().slice(0, 64);
    if (clean) entry.clientSeed = clean;
  }
  persistCasinoHubNow();
  return {
    revealedServerSeed: entry.prevServerSeed,
    revealedServerSeedHash: entry.prevServerSeedHash,
    newServerSeedHash: hashServerSeed(entry.serverSeed),
    clientSeed: entry.clientSeed,
    nonce: entry.nonce,
  };
}

export function logCasinoHubAdmin(actor, action, target = "", detail = "") {
  casinoHubStore.adminLogs.unshift({
    id: `chlog_${crypto.randomBytes(4).toString("hex")}`,
    actor: String(actor || "ADMIN").slice(0, 80),
    action: String(action).slice(0, 64),
    target: String(target).slice(0, 80),
    detail: String(detail).slice(0, 240),
    createdAt: new Date().toISOString(),
  });
  if (casinoHubStore.adminLogs.length > 250) {
    casinoHubStore.adminLogs = casinoHubStore.adminLogs.slice(0, 250);
  }
  schedulePersistCasinoHub();
}

export function logBrandAudit(actor, change, gameId, previous, next) {
  casinoHubStore.brandAuditLogs.unshift({
    id: `blog_${crypto.randomBytes(4).toString("hex")}`,
    actor: String(actor || "ADMIN").slice(0, 80),
    change: String(change).slice(0, 80),
    gameId: String(gameId || "ALL").slice(0, 64),
    previous,
    next,
    createdAt: new Date().toISOString(),
  });
  if (casinoHubStore.brandAuditLogs.length > 250) {
    casinoHubStore.brandAuditLogs = casinoHubStore.brandAuditLogs.slice(0, 250);
  }
  schedulePersistCasinoHub();
}

export function hashVoucherPin(pin) {
  return crypto.createHash("sha256").update(String(pin).trim().toUpperCase()).digest("hex");
}

loadStore();
