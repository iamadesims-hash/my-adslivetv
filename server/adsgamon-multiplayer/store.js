import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, "data");
const STORE_FILE = path.join(DATA_DIR, "multiplayer-db.json");

let persistTimer = null;

export const defaultMultiplayerConfigs = {
  LUDO: {
    key: "LUDO",
    name: "Ludo Royal Multiplayer",
    enabled: true,
    houseRakePct: 6.0,
    minBuyIn: 200,
    maxBuyIn: 100000,
    maxPlayers: 4,
    turnTimerSec: 22,
    spectatorMarginPct: 7.0,
    adscoinPer1000: 18,
    allowAiFill: true,
    diceCount: 2,
    badge: "2-DICE · 2-4P",
  },
  NINJA_WHOT: {
    key: "NINJA_WHOT",
    name: "Ninja Whot! Card Arena",
    enabled: true,
    houseRakePct: 6.0,
    minBuyIn: 200,
    maxBuyIn: 100000,
    maxPlayers: 4,
    turnTimerSec: 22,
    spectatorMarginPct: 7.0,
    adscoinPer1000: 18,
    allowAiFill: true,
    badge: "PRO CARDS",
  },
};

export const multiplayerStore = {
  configs: JSON.parse(JSON.stringify(defaultMultiplayerConfigs)),
  tables: [],
  spectatorBets: [],
  matchLedger: [
    {
      id: "mp_seed_ludo_01",
      tableId: "tbl_seed_01",
      gameType: "LUDO",
      gameName: "Ludo Royal Multiplayer",
      buyIn: 2500,
      potTotal: 10000,
      houseRake: 600,
      winnerPayout: 9400,
      winnerUserId: "usr_creator_02",
      winnerName: "Tunde AccaMaster",
      winnerType: "HUMAN",
      playersCount: 4,
      turnsPlayed: 38,
      provableHash: crypto.createHash("sha256").update("seed_ludo_01").digest("hex"),
      status: "SETTLED",
      createdAt: new Date(Date.now() - 2400000).toISOString(),
    },
    {
      id: "mp_seed_whot_02",
      tableId: "tbl_seed_02",
      gameType: "NINJA_WHOT",
      gameName: "Ninja Whot! Card Arena",
      buyIn: 5000,
      potTotal: 10000,
      houseRake: 600,
      winnerPayout: 9400,
      winnerUserId: "usr_creator_03",
      winnerName: "Amaka GoalQueen",
      winnerType: "HUMAN",
      playersCount: 2,
      turnsPlayed: 19,
      provableHash: crypto.createHash("sha256").update("seed_whot_02").digest("hex"),
      status: "SETTLED",
      createdAt: new Date(Date.now() - 1200000).toISOString(),
    },
  ],
  playerControls: {},
  adminLogs: [
    {
      id: "mplog_init",
      action: "Initialized AdSGamOn Real-Time WebSocket Ludo & Ninja Whot Engine",
      actor: "SYSTEM",
      createdAt: new Date().toISOString(),
    },
  ],
};

function hydrateFromDisk() {
  try {
    if (!fs.existsSync(STORE_FILE)) return;
    const raw = fs.readFileSync(STORE_FILE, "utf8");
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return;
    if (parsed.configs) {
      for (const k of Object.keys(defaultMultiplayerConfigs)) {
        if (parsed.configs[k]) {
          multiplayerStore.configs[k] = { ...defaultMultiplayerConfigs[k], ...parsed.configs[k] };
        }
      }
    }
    if (Array.isArray(parsed.tables)) {
      const LUDO_COLORS = ["RED", "GREEN", "YELLOW", "BLUE"];
      multiplayerStore.tables = parsed.tables.map((tbl) => {
        if (!tbl || typeof tbl !== "object") return tbl;
        const normalizedSeats = Array.isArray(tbl.seats)
          ? tbl.seats.map((s, idx) => {
              const upperColor = String(s.color || "").toUpperCase();
              const resolvedIdx =
                typeof s.colorIndex === "number"
                  ? s.colorIndex
                  : Math.max(0, LUDO_COLORS.indexOf(upperColor)) || idx % 4;
              return {
                ...s,
                color: LUDO_COLORS[resolvedIdx % 4] || upperColor || LUDO_COLORS[idx % 4],
                colorIndex: resolvedIdx % 4,
              };
            })
          : [];

        if (tbl.gameType === "LUDO" && tbl.state && typeof tbl.state === "object") {
          const st = tbl.state;
          const diceCount = Number(st.diceCount) === 1 ? 1 : 2;
          return {
            ...tbl,
            seats: normalizedSeats,
            state: {
              ...st,
              diceCount,
              colors: Array.isArray(st.colors)
                ? st.colors
                : normalizedSeats.map((s) => s.colorIndex),
              dicePair: Array.isArray(st.dicePair)
                ? st.dicePair
                : st.lastDice
                  ? [Number(st.lastDice)]
                  : null,
              remainingDice: Array.isArray(st.remainingDice) ? st.remainingDice : [],
              diceTokensMap:
                st.diceTokensMap && typeof st.diceTokensMap === "object" ? st.diceTokensMap : {},
              rollHistory: Array.isArray(st.rollHistory) ? st.rollHistory : [],
              isDoubleRoll: Boolean(st.isDoubleRoll),
              earnedBonusThisTurn: Boolean(st.earnedBonusThisTurn),
              nextForcedDice: Array.isArray(st.nextForcedDice) ? st.nextForcedDice : null,
            },
          };
        }

        return { ...tbl, seats: normalizedSeats };
      });
    }
    if (Array.isArray(parsed.spectatorBets)) multiplayerStore.spectatorBets = parsed.spectatorBets;
    if (Array.isArray(parsed.matchLedger)) multiplayerStore.matchLedger = parsed.matchLedger;
    if (parsed.playerControls) multiplayerStore.playerControls = parsed.playerControls;
    if (Array.isArray(parsed.adminLogs)) multiplayerStore.adminLogs = parsed.adminLogs;
  } catch (err) {
    console.warn("Multiplayer DB hydrate warning:", err?.message || err);
  }
}

hydrateFromDisk();

export function persistMultiplayerNow() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${STORE_FILE}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(multiplayerStore, null, 2), "utf8");
    fs.renameSync(tmp, STORE_FILE);
  } catch (err) {
    console.error("Failed to persist multiplayer DB:", err?.message || err);
  }
}

export function schedulePersistMultiplayer() {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    persistMultiplayerNow();
  }, 350);
}

export function getMpPlayerControl(userId) {
  if (!multiplayerStore.playerControls[userId]) {
    multiplayerStore.playerControls[userId] = {
      userId,
      isBannedFromMultiplayer: false,
      customMaxStake: null,
      vipRakeDiscountPct: 0,
      adminNote: "",
      updatedAt: new Date().toISOString(),
    };
  }
  return multiplayerStore.playerControls[userId];
}

export function appendMpAdminLog(action, actor = "ADMIN") {
  multiplayerStore.adminLogs.unshift({
    id: `mplog_${crypto.randomBytes(4).toString("hex")}`,
    action,
    actor,
    createdAt: new Date().toISOString(),
  });
  if (multiplayerStore.adminLogs.length > 150) {
    multiplayerStore.adminLogs = multiplayerStore.adminLogs.slice(0, 150);
  }
}

export function buildMpPlayerStatsTable(usersMap) {
  const map = new Map();
  for (const u of Object.values(usersMap || {})) {
    const ctrl = getMpPlayerControl(u.id);
    map.set(u.id, {
      userId: u.id,
      fullName: u.fullName,
      email: u.email,
      vipTier: u.vipTier || "Bronze",
      ludoPlayed: 0,
      whotPlayed: 0,
      matchesWon: 0,
      totalBuyIn: 0,
      totalPayout: 0,
      spectatorBetsCount: 0,
      spectatorWagered: 0,
      spectatorPayout: 0,
      netPlayerProfit: 0,
      isBannedFromMultiplayer: Boolean(ctrl.isBannedFromMultiplayer),
      customMaxStake: ctrl.customMaxStake,
      vipRakeDiscountPct: Number(ctrl.vipRakeDiscountPct || 0),
      adminNote: ctrl.adminNote || "",
    });
  }

  for (const m of multiplayerStore.matchLedger) {
    if (m.status === "VOIDED") continue;
    const participants = Array.isArray(m.participants) ? m.participants : [];
    if (participants.length > 0) {
      for (const p of participants) {
        if (p.isAi) continue;
        if (!map.has(p.userId)) continue;
        const row = map.get(p.userId);
        if (m.gameType === "LUDO") row.ludoPlayed += 1;
        else row.whotPlayed += 1;
        row.totalBuyIn += Number(m.buyIn || 0);
        if (p.userId === m.winnerUserId) {
          row.matchesWon += 1;
          row.totalPayout += Number(m.winnerPayout || 0);
        }
      }
    } else if (m.winnerUserId && map.has(m.winnerUserId)) {
      const row = map.get(m.winnerUserId);
      if (m.gameType === "LUDO") row.ludoPlayed += 1;
      else row.whotPlayed += 1;
      row.matchesWon += 1;
      row.totalBuyIn += Number(m.buyIn || 0);
      row.totalPayout += Number(m.winnerPayout || 0);
    }
  }

  for (const b of multiplayerStore.spectatorBets) {
    if (b.status === "VOIDED" || !map.has(b.userId)) continue;
    const row = map.get(b.userId);
    row.spectatorBetsCount += 1;
    row.spectatorWagered += Number(b.stake || 0);
    row.spectatorPayout += Number(b.payout || 0);
  }

  return Array.from(map.values())
    .map((p) => {
      const totalIn = p.totalBuyIn + p.spectatorWagered;
      const totalOut = p.totalPayout + p.spectatorPayout;
      return {
        ...p,
        totalBuyIn: Number(p.totalBuyIn.toFixed(2)),
        totalPayout: Number(p.totalPayout.toFixed(2)),
        spectatorWagered: Number(p.spectatorWagered.toFixed(2)),
        spectatorPayout: Number(p.spectatorPayout.toFixed(2)),
        netPlayerProfit: Number((totalOut - totalIn).toFixed(2)),
      };
    })
    .sort((a, b) => b.totalBuyIn + b.spectatorWagered - (a.totalBuyIn + a.spectatorWagered));
}
