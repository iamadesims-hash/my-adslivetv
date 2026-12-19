import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";
import { CASINO_GAMES, CASINO_GAMES_MAP, prepareRoundStartState } from "./catalog.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, "data");
const STORE_FILE = path.join(DATA_DIR, "casino-db.json");

let persistTimer = null;

export function buildDefaultCasinoConfigs() {
  const map = {};
  for (const g of CASINO_GAMES) {
    map[g.key] = {
      key: g.key,
      name: g.name,
      category: g.category,
      family: g.family,
      enabled: true,
      rtpPct: g.rtpPct,
      houseEdgePct: g.houseEdgePct,
      minStake: g.minStake,
      maxStake: g.maxStake,
      roundDurationSec: 240,
      playDurationSec: 240, // 3-5 minutes active betting/play
      waitDurationSec: 300, // 4-6 minutes wait for next round
      roomMode: "TIMED_3_5M", // TIMED_3_5M | ADMIN_DECISION_ROOM | OPEN_FREE_PLAY | PAUSED_MAINTENANCE
      timingSchemaV2: true,
      aiBotsCount: g.aiBotsCount,
      maxSeats: g.maxSeats,
      adscoinPer1000: g.adscoinPer1000,
    };
  }
  return map;
}

export function buildDefaultCasinoDecisions() {
  const map = {};
  for (const g of CASINO_GAMES) {
    map[g.key] = {
      mode: "FAIR_RNG", // FAIR_RNG | ADMIN_EXACT | FAVOR_PLAYER | FAVOR_HOUSE
      forcedMarketWin: null,
      forcedExactValue: null,
      marketOddsOverrides: {},
      oneShotOnly: true,
      updatedAt: null,
    };
  }
  return map;
}

const AI_BOT_PROFILES = [
  { userId: "ai_cas_kazeem", name: "Kazeem VIP", avatarCode: "KZ" },
  { userId: "ai_cas_zainab", name: "Zainab Crown", avatarCode: "ZN" },
  { userId: "ai_cas_chidi", name: "Chidi MonteCarlo", avatarCode: "CH" },
  { userId: "ai_cas_ngozi", name: "Ngozi Aces", avatarCode: "NG" },
  { userId: "ai_cas_emeka", name: "Emeka HighRoller", avatarCode: "EM" },
  { userId: "ai_cas_bola", name: "Bola Vault", avatarCode: "BL" },
];

export const casinoStore = {
  configs: buildDefaultCasinoConfigs(),
  decisions: buildDefaultCasinoDecisions(),
  tables: [],
  playerControls: {},
  roundLedger: [],
  spectatorBets: [],
  adminLogs: [
    {
      id: "cas_adm_init",
      actor: "SYSTEM",
      action: "Initialized 36 Real-Time AI Multiplayer Casino Games & Admin Engine",
      createdAt: new Date().toISOString(),
    },
  ],
};

function loadPersistedCasino() {
  try {
    if (!fs.existsSync(STORE_FILE)) return;
    const raw = fs.readFileSync(STORE_FILE, "utf8");
    const parsed = JSON.parse(raw);
    if (parsed.configs) {
      for (const [k, cfg] of Object.entries(parsed.configs)) {
        if (casinoStore.configs[k]) {
          const merged = { ...casinoStore.configs[k], ...cfg };
          if (!cfg.timingSchemaV2) {
            merged.playDurationSec = 240;
            merged.waitDurationSec = 300;
            merged.roundDurationSec = 240;
            merged.roomMode = merged.roomMode || "TIMED_3_5M";
            merged.timingSchemaV2 = true;
          }
          casinoStore.configs[k] = merged;
        }
      }
    }
    if (parsed.decisions) {
      for (const [k, dec] of Object.entries(parsed.decisions)) {
        if (casinoStore.decisions[k]) {
          casinoStore.decisions[k] = {
            ...casinoStore.decisions[k],
            ...dec,
            marketOddsOverrides: {
              ...casinoStore.decisions[k].marketOddsOverrides,
              ...(dec.marketOddsOverrides || {}),
            },
          };
        }
      }
    }
    if (parsed.playerControls) casinoStore.playerControls = parsed.playerControls;
    if (Array.isArray(parsed.roundLedger)) casinoStore.roundLedger = parsed.roundLedger.slice(0, 350);
    if (Array.isArray(parsed.spectatorBets)) casinoStore.spectatorBets = parsed.spectatorBets.slice(0, 200);
    if (Array.isArray(parsed.adminLogs)) casinoStore.adminLogs = parsed.adminLogs.slice(0, 200);
  } catch (err) {
    console.error("Failed loading casino-db.json:", err.message);
  }
}

export function persistCasinoNow() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const snapshot = {
      configs: casinoStore.configs,
      decisions: casinoStore.decisions,
      playerControls: casinoStore.playerControls,
      roundLedger: casinoStore.roundLedger.slice(0, 350),
      spectatorBets: casinoStore.spectatorBets.slice(0, 200),
      adminLogs: casinoStore.adminLogs.slice(0, 200),
      savedAt: new Date().toISOString(),
    };
    const tmp = `${STORE_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(snapshot, null, 2), "utf8");
    fs.renameSync(tmp, STORE_FILE);
  } catch (err) {
    console.error("Failed saving casino-db.json:", err.message);
  }
}

export function schedulePersistCasino() {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    persistCasinoNow();
  }, 500);
}

loadPersistedCasino();

export function createLiveTableRecord({
  gameKey,
  hostName = "AdSGamOn Live Dealer",
  tableLabel,
  isPrivate = false,
  minBuyInOverride = null,
}) {
  const game = CASINO_GAMES_MAP[gameKey];
  if (!game) throw new Error(`Unknown casino game '${gameKey}'`);
  const cfg = casinoStore.configs[gameKey] || game;
  const now = Date.now();
  const roundSeed = crypto.randomBytes(16).toString("hex");
  const playSec = Math.max(30, Number(cfg.playDurationSec || cfg.roundDurationSec || 240));
  const roundEndsAt = now + playSec * 1000;

  const botsCount = Math.min(cfg.aiBotsCount || 3, Math.max(1, (cfg.maxSeats || 6) - 2));
  const seats = [];
  for (let i = 0; i < botsCount; i += 1) {
    const bot = AI_BOT_PROFILES[i % AI_BOT_PROFILES.length];
    seats.push({
      seatIndex: i,
      userId: bot.userId,
      name: bot.name,
      avatarCode: bot.avatarCode,
      isAi: true,
      netSessionProfit: 0,
      lastWin: 0,
    });
  }

  const preState = prepareRoundStartState(game, roundSeed);

  return {
    id: `ctbl_${gameKey.toLowerCase()}_${crypto.randomBytes(3).toString("hex")}`,
    gameKey,
    gameName: game.name,
    category: game.category,
    family: game.family,
    tableLabel: tableLabel || `${game.name} • Live VIP`,
    hostName,
    isPrivate,
    minStake: minBuyInOverride || cfg.minStake,
    phase: "BETTING", // BETTING | RESOLVING | SETTLED | PAUSED
    roundNumber: 1,
    roundSeed,
    roundSeedHash: crypto.createHash("sha256").update(roundSeed).digest("hex"),
    phaseStartedAt: now,
    phaseEndsAt: roundEndsAt,
    seats,
    bets: [],
    preState,
    currentMultiplier: 1.0,
    lastOutcome: null,
    recentOutcomes: [],
    chat: [
      {
        id: `cmsg_${crypto.randomBytes(3).toString("hex")}`,
        userId: "SYSTEM",
        name: "Live Dealer",
        isAi: true,
        text: `Welcome to ${game.name}! Place your chips before the timer locks.`,
        createdAt: new Date().toISOString(),
      },
    ],
    createdAt: new Date().toISOString(),
  };
}

export function ensureAll36CasinoTablesSeeded() {
  casinoStore.tables = casinoStore.tables.filter((t) => Boolean(CASINO_GAMES_MAP[t.gameKey]));
  const existingByKey = new Set(casinoStore.tables.map((t) => t.gameKey));
  for (const game of CASINO_GAMES) {
    if (!existingByKey.has(game.key)) {
      const tbl = createLiveTableRecord({ gameKey: game.key });
      const playSec = Math.max(30, Number(casinoStore.configs[game.key]?.playDurationSec || 240));
      const offset = Math.floor(Math.random() * 18000);
      tbl.phaseEndsAt = Date.now() + Math.max(60000, playSec * 1000 - offset);
      casinoStore.tables.push(tbl);
    }
  }
}

export function getCasinoPlayerControl(userId) {
  if (!casinoStore.playerControls[userId]) {
    casinoStore.playerControls[userId] = {
      userId,
      isBannedFromCasino: false,
      customMaxStake: null,
      vipCashbackPct: 0,
      notes: "",
      updatedAt: null,
    };
  }
  return casinoStore.playerControls[userId];
}

export function appendCasinoAdminLog(action, actor = "ADMIN") {
  casinoStore.adminLogs.unshift({
    id: `cas_adm_${crypto.randomBytes(4).toString("hex")}`,
    actor,
    action,
    createdAt: new Date().toISOString(),
  });
  if (casinoStore.adminLogs.length > 200) {
    casinoStore.adminLogs = casinoStore.adminLogs.slice(0, 200);
  }
  schedulePersistCasino();
}
