import { AdSGamOnWallet } from "../adsgamon/types";

export type MultiplayerGameType = "LUDO" | "NINJA_WHOT";
export type WhotShapeType = "CIRCLE" | "TRIANGLE" | "CROSS" | "SQUARE" | "STAR" | "WHOT";

export interface MultiplayerConfigItem {
  key: MultiplayerGameType;
  name: string;
  enabled: boolean;
  houseRakePct: number;
  minBuyIn: number;
  maxBuyIn: number;
  maxPlayers: number;
  turnTimerSec: number;
  playDurationSec?: number;
  waitDurationSec?: number;
  roomMode?: string;
  spectatorMarginPct: number;
  adscoinPer1000: number;
  allowAiFill: boolean;
  diceCount?: number;
  badge: string;
}

export interface MpRoomClockState {
  gameType: MultiplayerGameType;
  phase: "PLAYING" | "WAITING" | "PAUSED";
  roomMode: string;
  playDurationSec: number;
  waitDurationSec: number;
  remainingSec: number;
  phaseStartedAt: number;
  phaseEndsAt: number;
}

export interface MpTableDecisionModel {
  mode: "FAIR_PLAY" | "ADMIN_BIAS_SEAT" | "ADMIN_INSTANT_RESULT";
  favoredSeatIdx: number | null;
  spectatorOddsOverrides: Record<number, number>;
  nextForcedDice: number[] | null;
  nextWhotCard: { shape: string; number: number } | null;
}

export interface TableSeatInfo {
  seatIdx: number;
  userId: string;
  name: string;
  isAi: boolean;
  color: string;
  colorIndex?: number;
  paidStake: number;
}

export interface SpectatorMarketRow {
  seatIdx: number;
  userId: string;
  name: string;
  isAi: boolean;
  color: string;
  winProbPct: number;
  odds: number;
  adminOverride?: boolean;
}

export interface LudoRollHistoryItem {
  seatIdx: number;
  dicePair: number[];
  total: number;
  isDouble: boolean;
  createdAt: string;
}

export interface LudoBoardState {
  seatsCount: number;
  diceCount?: number;
  colors: number[];
  tokens: Record<number, number[]>;
  captures: Record<number, number>;
  turnSeatIdx: number;
  phase: "ROLL" | "MOVE" | "FINISHED";
  lastDice: number | null;
  dicePair?: number[] | null;
  remainingDice?: number[];
  isDoubleRoll?: boolean;
  earnedBonusThisTurn?: boolean;
  consecutiveSixes: number;
  validTokenIndices: number[];
  diceTokensMap?: Record<number, number[]>;
  rollHistory?: LudoRollHistoryItem[];
  turnCount: number;
  winnerSeatIdx: number | null;
  lastActionText: string;
  secondsToAct: number;
}

export interface WhotCard {
  id: string;
  shape: WhotShapeType;
  number: number;
}

export interface WhotGameState {
  seatsCount: number;
  deckCount: number;
  topDiscard: WhotCard | null;
  discardCount: number;
  seatCardCounts: Record<number, number>;
  myHand: WhotCard[];
  ninjaCombos: Record<number, number>;
  activeShape: WhotShapeType;
  activeNumber: number;
  pendingPickCount: number;
  pendingPickType: number | null;
  turnSeatIdx: number;
  turnCount: number;
  winnerSeatIdx: number | null;
  phase: "PLAYING" | "FINISHED";
  lastCardBanner: string | null;
  lastActionText: string;
  secondsToAct: number;
}

export interface MultiplayerTable {
  id: string;
  title: string;
  gameType: MultiplayerGameType;
  buyIn: number;
  potTotal: number;
  houseRakePct: number;
  maxPlayers: number;
  status: "WAITING" | "IN_PROGRESS" | "SETTLED" | "VOIDED";
  pausedByAdmin?: boolean;
  hostUserId: string;
  hostName: string;
  mySeatIdx: number;
  seats: TableSeatInfo[];
  spectatorMarkets: SpectatorMarketRow[];
  decisionModel?: MpTableDecisionModel;
  roomClock?: MpRoomClockState;
  state: LudoBoardState | WhotGameState | null;
  chat: { id: string; sender: string; text: string; createdAt: string }[];
  winnerInfo: {
    seatIdx: number;
    userId: string;
    name: string;
    isAi: boolean;
    potTotal: number;
    houseRake: number;
    winnerPayout: number;
    reason: string;
  } | null;
  provableHash: string;
  createdAt: string;
  settledAt: string | null;
}

export interface SpectatorBetRecord {
  id: string;
  tableId: string;
  tableTitle: string;
  gameType: MultiplayerGameType;
  userId: string;
  userName: string;
  pickSeatIdx: number;
  pickLabel: string;
  odds: number;
  stake: number;
  payout: number;
  status: "PENDING" | "WON" | "LOST" | "VOIDED";
  createdAt: string;
}

export interface MultiplayerMatchLedgerRow {
  id: string;
  tableId: string;
  gameType: MultiplayerGameType;
  gameName: string;
  buyIn: number;
  potTotal: number;
  houseRake: number;
  winnerPayout: number;
  winnerUserId: string;
  winnerName: string;
  winnerType: "HUMAN" | "AI";
  playersCount: number;
  turnsPlayed: number;
  provableHash: string;
  status: "SETTLED" | "VOIDED";
  createdAt: string;
}

export interface MultiplayerBootstrapPayload {
  user: {
    id: string;
    fullName: string;
    vipTier: string;
    isBannedFromMultiplayer: boolean;
    customMaxStake: number | null;
  };
  wallet: AdSGamOnWallet;
  configs: Record<MultiplayerGameType, MultiplayerConfigItem>;
  roomClocks?: Record<MultiplayerGameType, MpRoomClockState>;
  tables: MultiplayerTable[];
  mySpectatorBets: SpectatorBetRecord[];
  recentMatches: MultiplayerMatchLedgerRow[];
}

export interface MpPlayerStatsRow {
  userId: string;
  fullName: string;
  email: string;
  vipTier: string;
  ludoPlayed: number;
  whotPlayed: number;
  matchesWon: number;
  totalBuyIn: number;
  totalPayout: number;
  spectatorBetsCount: number;
  spectatorWagered: number;
  spectatorPayout: number;
  netPlayerProfit: number;
  isBannedFromMultiplayer: boolean;
  customMaxStake: number | null;
  vipRakeDiscountPct: number;
  adminNote: string;
}

export interface MultiplayerAdminOverviewPayload {
  metrics: {
    activeTablesCount: number;
    totalMatchesSettled: number;
    totalPotVolume: number;
    totalHouseRake: number;
    spectatorVolume: number;
    spectatorGgr: number;
  };
  configs: MultiplayerConfigItem[];
  roomClocks?: Record<MultiplayerGameType, MpRoomClockState>;
  activeTables: MultiplayerTable[];
  players: MpPlayerStatsRow[];
  spectatorBets: SpectatorBetRecord[];
  matchLedger: MultiplayerMatchLedgerRow[];
  adminLogs: { id: string; action: string; actor: string; createdAt: string }[];
}
