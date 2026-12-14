import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, "data");
const STORE_FILE = path.join(DATA_DIR, "multiplayer-db.json");

let persistTimer = null;

export const MP_ROOM_MODES = [
  "TIMED_3_5M",
  "OPEN_FREE_PLAY",
  "ADMIN_DECISION_ROOM",
  "PAUSED_MAINTENANCE",
];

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
    playDurationSec: 240,
    waitDurationSec: 300,
    roomMode: "TIMED_3_5M",
    timingSchemaV2: true,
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
    playDurationSec: 240,
    waitDurationSec: 300,
    roomMode: "TIMED_3_5M",
    timingSchemaV2: true,
    spectatorMarginPct: 7.0,
    adscoinPer1000: 18,
    allowAiFill: true,
    badge: "PRO CARDS",
  },
};

export function createDefaultDecisionModel() {
  return {
    mode: "FAIR_PLAY", // FAIR_PLAY | ADMIN_BIAS_SEAT | ADMIN_INSTANT_RESULT
    favoredSeatIdx: null,
    spectatorOddsOverrides: {},
    nextForcedDice: null,
    nextWhotCard: null,
  };
}

export const multiplayerStore = {
  configs: JSON.parse(JSON.stringify(defaultMultiplayerConfigs)),
  roomClocks: {
    LUDO: {
      phase: "PLAYING",
      phaseStartedAt: Date.now(),
      phaseEndsAt: Date.now() + 240 * 1000,
    },
    NINJA_WHOT: {
      phase: "PLAYING",
      phaseStartedAt: Date.now(),
      phaseEndsAt: Date.now() + 240 * 1000,
    },
  },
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
          const merged = { ...defaultMultiplayerConfigs[k], ...parsed.configs[k] };
          if (!parsed.configs[k].timingSchemaV2) {
            merged.playDurationSec = 240;
            merged.waitDurationSec = 300;
            merged.roomMode = merged.roomMode || "TIMED_3_5M";
            merged.timingSchemaV2 = true;
          }
          multiplayerStore.configs[k] = merged;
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
        const decisionModel = {
          ...createDefaultDecisionModel(),
          ...(tbl.decisionModel && typeof tbl.decisionModel === "object" ? tbl.decisionModel : {}),
        };

        if (tbl.gameType === "LUDO" && tbl.state && typeof tbl.state === "object") {
          const st = tbl.state;
          const diceCount = Number(st.diceCount) === 1 ? 1 : 2;
          return {
            ...tbl,
            decisionModel,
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

        return { ...tbl, decisionModel, seats: normalizedSeats };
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

export function syncMpRoomClock(gameType) {
  const key = String(gameType || "LUDO").toUpperCase() === "NINJA_WHOT" ? "NINJA_WHOT" : "LUDO";
  const cfg = multiplayerStore.configs[key] || defaultMultiplayerConfigs[key];
  const playSec = Math.min(300, Math.max(180, Number(cfg.playDurationSec || 240)));
  const waitSec = Math.min(360, Math.max(240, Number(cfg.waitDurationSec || 300)));
  const roomMode = cfg.roomMode || "TIMED_3_5M";
  const now = Date.now();

  if (!multiplayerStore.roomClocks[key]) {
    multiplayerStore.roomClocks[key] = {
      phase: "PLAYING",
      phaseStartedAt: now,
      phaseEndsAt: now + playSec * 1000,
    };
  }
  const clock = multiplayerStore.roomClocks[key];

  if (roomMode === "PAUSED_MAINTENANCE" || !cfg.enabled) {
    return {
      gameType: key,
      phase: "PAUSED",
      roomMode,
      playDurationSec: playSec,
      waitDurationSec: waitSec,
      remainingSec: Math.max(0, Math.ceil((clock.phaseEndsAt - now) / 1000)),
      phaseStartedAt: clock.phaseStartedAt,
      phaseEndsAt: clock.phaseEndsAt,
    };
  }

  if (roomMode === "OPEN_FREE_PLAY") {
    clock.phase = "PLAYING";
    clock.phaseStartedAt = now;
    clock.phaseEndsAt = now + playSec * 1000;
    return {
      gameType: key,
      phase: "PLAYING",
      roomMode,
      playDurationSec: playSec,
      waitDurationSec: waitSec,
      remainingSec: playSec,
      phaseStartedAt: clock.phaseStartedAt,
      phaseEndsAt: clock.phaseEndsAt,
    };
  }

  while (now >= clock.phaseEndsAt) {
    if (clock.phase === "PLAYING") {
      clock.phase = "WAITING";
      clock.phaseStartedAt = clock.phaseEndsAt;
      clock.phaseEndsAt = clock.phaseStartedAt + waitSec * 1000;
    } else {
      clock.phase = "PLAYING";
      clock.phaseStartedAt = clock.phaseEndsAt;
      clock.phaseEndsAt = clock.phaseStartedAt + playSec * 1000;
    }
  }

  return {
    gameType: key,
    phase: clock.phase,
    roomMode,
    playDurationSec: playSec,
    waitDurationSec: waitSec,
    remainingSec: Math.max(0, Math.ceil((clock.phaseEndsAt - now) / 1000)),
    phaseStartedAt: clock.phaseStartedAt,
    phaseEndsAt: clock.phaseEndsAt,
  };
}

export function controlMpRoomPhase(gameType, action) {
  const key = String(gameType || "LUDO").toUpperCase() === "NINJA_WHOT" ? "NINJA_WHOT" : "LUDO";
  const cfg = multiplayerStore.configs[key] || defaultMultiplayerConfigs[key];
  const playSec = Math.min(300, Math.max(180, Number(cfg.playDurationSec || 240)));
  const waitSec = Math.min(360, Math.max(240, Number(cfg.waitDurationSec || 300)));
  const now = Date.now();
  const clock =
    multiplayerStore.roomClocks[key] ||
    (multiplayerStore.roomClocks[key] = {
      phase: "PLAYING",
      phaseStartedAt: now,
      phaseEndsAt: now + playSec * 1000,
    });

  const clean = String(action || "").toUpperCase();
  if (clean === "START_PLAY_NOW" || clean === "SKIP_WAIT") {
    cfg.enabled = true;
    if (cfg.roomMode === "PAUSED_MAINTENANCE") cfg.roomMode = "TIMED_3_5M";
    clock.phase = "PLAYING";
    clock.phaseStartedAt = now;
    clock.phaseEndsAt = now + playSec * 1000;
  } else if (clean === "ENTER_WAIT_NOW") {
    clock.phase = "WAITING";
    clock.phaseStartedAt = now;
    clock.phaseEndsAt = now + waitSec * 1000;
  } else if (clean === "PAUSE") {
    cfg.roomMode = "PAUSED_MAINTENANCE";
  } else if (clean === "RESUME") {
    cfg.enabled = true;
    cfg.roomMode = "TIMED_3_5M";
    clock.phase = "PLAYING";
    clock.phaseStartedAt = now;
    clock.phaseEndsAt = now + playSec * 1000;
  } else if (clean === "SYNC_CONFIG_TIMERS") {
    clock.phaseStartedAt = now;
    clock.phaseEndsAt = now + (clock.phase === "WAITING" ? waitSec : playSec) * 1000;
  }
  return syncMpRoomClock(key);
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
