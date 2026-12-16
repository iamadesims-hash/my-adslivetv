import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.join(__dirname, "data");
const DB_FILE = path.join(DATA_DIR, "adsgamon-db.json");

const PERSISTED_KEYS = [
  "users",
  "authSessions",
  "authSessionMeta",
  "wallets",
  "transactions",
  "kycSubmissions",
  "depositRequests",
  "withdrawalRequests",
  "coupons",
  "sealedDeals",
  "dealOrders",
  "agencyRequests",
  "forumPosts",
  "bookingCodes",
  "bets",
  "shop",
  "agent",
  "riskConfig",
  "riskAlerts",
  "jackpotPools",
  "jackpotEntries",
  "instantGamesHistory",
  "notificationsFeed",
  "webhookLogs",
  "socialDispatchLogs",
  "governanceConfig",
  "roleApplications",
  "agencies",
  "managerChecklist",
  "governanceLogs",
];

let saveTimer = null;

export function loadPersistedStore(store) {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(DB_FILE)) {
      savePersistedStoreSync(store);
      return false;
    }
    const raw = fs.readFileSync(DB_FILE, "utf-8");
    if (!raw.trim()) return false;
    const parsed = JSON.parse(raw);

    for (const key of PERSISTED_KEYS) {
      if (parsed[key] !== undefined && parsed[key] !== null) {
        if (key === "users") {
          const mergedUsers = { ...store.users };
          for (const [uid, uObj] of Object.entries(parsed.users || {})) {
            mergedUsers[uid] = { ...(store.users[uid] || {}), ...uObj };
          }
          store.users = mergedUsers;
        } else if (key === "wallets" || key === "bookingCodes" || key === "authSessions" || key === "authSessionMeta") {
          store[key] = { ...store[key], ...parsed[key] };
        } else if (key === "shop" || key === "agent" || key === "riskConfig" || key === "governanceConfig") {
          store[key] = { ...store[key], ...parsed[key] };
        } else {
          store[key] = parsed[key];
        }
      }
    }
    // One-time upgrade from legacy sandboxMode: true snapshots to Real-Life Mode
    if (store.riskConfig && !store.riskConfig.realLifeCheckoutMigrationV1) {
      store.riskConfig.sandboxMode = false;
      store.riskConfig.realLifeCheckoutMigrationV1 = true;
    }
    if (!Array.isArray(store.depositRequests)) {
      store.depositRequests = [];
    }
    // Prune expired (>7d) or orphaned auth sessions after loading users & sessions
    if (store.authSessions && typeof store.authSessions === "object") {
      const now = Date.now();
      const maxAgeMs = 7 * 24 * 60 * 60 * 1000;
      store.authSessionMeta = store.authSessionMeta && typeof store.authSessionMeta === "object" ? store.authSessionMeta : {};
      for (const [tok, uid] of Object.entries(store.authSessions)) {
        const meta = store.authSessionMeta[tok];
        const expired = meta?.expiresAt ? now > Number(meta.expiresAt) : meta?.createdAt ? now - Number(meta.createdAt) > maxAgeMs : false;
        if (!uid || !store.users?.[uid] || expired) {
          delete store.authSessions[tok];
          delete store.authSessionMeta[tok];
        }
      }
    }
    // Restore non-empty gateway overrides saved by admin without clobbering env vars
    if (parsed.gatewayOverrides && typeof parsed.gatewayOverrides === "object") {
      for (const [k, v] of Object.entries(parsed.gatewayOverrides)) {
        if (typeof v === "string" && v.trim() && !store.gatewayConfig[k]) {
          store.gatewayConfig[k] = v.trim();
        }
      }
    }
    return true;
  } catch (err) {
    console.warn("Persistence load warning (using seed defaults):", err?.message || err);
    return false;
  }
}

export function savePersistedStoreSync(store) {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const snapshot = {};
    for (const key of PERSISTED_KEYS) {
      snapshot[key] = store[key];
    }
    snapshot.gatewayOverrides = store.gatewayConfig || {};
    snapshot.savedAt = new Date().toISOString();

    const tmpFile = `${DB_FILE}.${process.pid}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(snapshot, null, 2), "utf-8");
    fs.renameSync(tmpFile, DB_FILE);
  } catch (err) {
    console.warn("Persistence save warning:", err?.message || err);
  }
}

export function schedulePersistStore(store) {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    savePersistedStoreSync(store);
  }, 150);
}
