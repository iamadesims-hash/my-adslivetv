export type CasinoCategoryId =
  | "ALL"
  | "CARD_TABLES"
  | "ROULETTE_WHEELS"
  | "DICE_SICBO"
  | "CRASH_RISK"
  | "SLOTS_SHOWS";

export type CasinoBackdropKey =
  | "salon"
  | "roulette"
  | "blackjack"
  | "sicbo"
  | "slots"
  | "gameshow";

export interface CasinoMarketOption {
  key: string;
  label: string;
  shortLabel: string;
  oddsHint: string;
  description?: string;
}

export type CasinoDecisionMode = "FAIR_RNG" | "ADMIN_EXACT" | "FAVOR_PLAYER" | "FAVOR_HOUSE";

export interface CasinoDecisionControl {
  mode: CasinoDecisionMode;
  oneShotOnly: boolean;
  forcedMarketWin: string | null;
  forcedExactValue: string | number | null;
  marketOddsOverrides: Record<string, number>;
  updatedAt?: string;
}

export interface CasinoGameDefinition {
  key: string;
  name: string;
  category: Exclude<CasinoCategoryId, "ALL">;
  family: string;
  tagline: string;
  rulesSummary: string;
  backdropKey: CasinoBackdropKey;
  enabled: boolean;
  rtpPct: number;
  houseEdgePct: number;
  minStake: number;
  maxStake: number;
  roundDurationSec: number;
  playDurationSec?: number;
  waitDurationSec?: number;
  roomMode?: string;
  maxSeats: number;
  adscoinPer1000: number;
  primaryTableId: string | null;
  markets: CasinoMarketOption[];
}

export interface CasinoTableSummary {
  id: string;
  gameKey: string;
  gameName: string;
  category: Exclude<CasinoCategoryId, "ALL">;
  family: string;
  tagline: string;
  backdropKey: CasinoBackdropKey;
  tableLabel: string;
  hostName: string;
  isPrivate: boolean;
  enabled: boolean;
  rtpPct: number;
  houseEdgePct: number;
  minStake: number;
  maxStake: number;
  roundDurationSec: number;
  playDurationSec?: number;
  waitDurationSec?: number;
  roomMode?: string;
  decisionMode?: string;
  phase: "BETTING" | "RESOLVING" | "SETTLED" | "PAUSED";
  roundNumber: number;
  secondsRemaining: number;
  seatsCount: number;
  humanSeatsCount: number;
  maxSeats: number;
  totalPot: number;
  currentMultiplier: number;
  lastOutcomeSummary: string | null;
}

export interface CasinoSeat {
  seatIndex: number;
  userId: string;
  name: string;
  avatarCode: string;
  isAi: boolean;
  netSessionProfit: number;
  lastWin: number;
}

export interface CasinoBetItem {
  id: string;
  userId: string;
  playerName: string;
  isAi: boolean;
  marketKey: string;
  marketLabel: string;
  stake: number;
  cashedOutMult: number | null;
  status: "ACTIVE" | "WON" | "LOST" | "VOID";
  payout: number;
  multiplier?: number;
  createdAt: string;
}

export interface CasinoChatMessage {
  id: string;
  userId: string;
  name: string;
  isAi: boolean;
  text: string;
  createdAt: string;
}

export interface CasinoCard {
  rank: string;
  suit: "S" | "H" | "D" | "C";
  label: string;
  side?: string;
}

export interface CasinoOutcomePayload {
  type?: string;
  summary: string;
  dealerCards?: CasinoCard[];
  dealerTotal?: number;
  dealerBust?: boolean;
  basePlayerCards?: CasinoCard[];
  basePlayerTotal?: number;
  playerCards?: CasinoCard[];
  bankerCards?: CasinoCard[];
  communityCards?: CasinoCard[];
  playerScore?: number;
  bankerScore?: number;
  playerRank?: string;
  dealerRank?: string;
  dragonCard?: CasinoCard;
  tigerCard?: CasinoCard;
  jokerCard?: CasinoCard;
  cardsDealtCount?: number;
  tailCards?: CasinoCard[];
  anchorCard?: CasinoCard;
  drawnCard?: CasinoCard;
  pocket?: string;
  number?: number;
  color?: string;
  lightningNumbers?: { number: number; multiplier: number }[];
  hitLightning?: { number: number; multiplier: number } | null;
  sector?: string;
  sectorLabel?: string;
  multiplierAwarded?: number;
  dice?: number[];
  sum?: number;
  blue?: number;
  gold?: number;
  beads?: number;
  remainder?: number;
  side?: "HEADS" | "TAILS";
  crashPoint?: number;
  bombs?: number[];
  gemsRevealed?: number;
  zone?: string;
  slotMult?: number;
  clearedFloors?: number;
  drawn?: number[];
  totalSum?: number;
  oddCount?: number;
  reels?: string[][];
  spinMult?: number;
  crownScatters?: number;
  landed?: string;
  multiplier?: number;
  calls?: number[];
  counts?: Record<string, number>;
  topLetter?: string;
  winner?: string;
}

export interface CasinoLiveTable extends CasinoTableSummary {
  rulesSummary: string;
  markets: CasinoMarketOption[];
  decisionControl?: CasinoDecisionControl;
  roundSeedHash: string;
  phaseEndsAt: number;
  seats: CasinoSeat[];
  bets: CasinoBetItem[];
  myBets: CasinoBetItem[];
  preState: {
    dealerUpCards?: CasinoCard[];
    playerCards?: CasinoCard[];
    playerTotal?: number;
    doubled?: boolean;
    stood?: boolean;
    anchorCard?: CasinoCard;
  } | null;
  lastOutcome: CasinoOutcomePayload | null;
  recentOutcomes: {
    roundNumber: number;
    summary: string;
    color: string | null;
    crashPoint: number | null;
    settledAt: string;
  }[];
  chat: CasinoChatMessage[];
}

export interface CasinoRoundLedgerItem {
  id: string;
  tableId: string;
  gameKey: string;
  gameName: string;
  category: string;
  roundNumber: number;
  betsCount: number;
  humanBetsCount: number;
  totalStaked: number;
  totalPaid: number;
  houseNet: number;
  outcomeSummary: string;
  provableHash: string;
  forcedByAdmin: boolean;
  createdAt: string;
}

export interface CasinoBootstrapPayload {
  categories: { id: CasinoCategoryId; label: string }[];
  games: CasinoGameDefinition[];
  tables: CasinoTableSummary[];
  decisions?: Record<string, CasinoDecisionControl>;
  recentLedger: CasinoRoundLedgerItem[];
  playerControl: {
    userId: string;
    isBannedFromCasino: boolean;
    customMaxStake: number | null;
    vipCashbackPct: number;
    notes: string;
  };
  wallet: {
    mainBalance: number;
    bonusBalance: number;
    adscoinPoints: number;
  };
  user: {
    id: string;
    fullName: string;
    vipTier: string;
  };
}

export interface CasinoAdminConfigRow extends CasinoGameDefinition {
  aiBotsCount: number;
}

export interface CasinoAdminPlayerRow {
  userId: string;
  fullName: string;
  email: string;
  vipTier: string;
  mainBalance: number;
  adscoinPoints: number;
  betsCount: number;
  totalStaked: number;
  totalWon: number;
  netGgrContribution: number;
  isBannedFromCasino: boolean;
  customMaxStake: number | null;
  vipCashbackPct: number;
  notes: string;
}

export interface CasinoAdminOverviewPayload {
  categories: { id: CasinoCategoryId; label: string }[];
  configs: CasinoAdminConfigRow[];
  decisions?: Record<string, CasinoDecisionControl>;
  liveTables: CasinoTableSummary[];
  players: CasinoAdminPlayerRow[];
  roundLedger: CasinoRoundLedgerItem[];
  adminLogs: { id: string; actor: string; action: string; createdAt: string }[];
  metrics: {
    totalGames: number;
    enabledGames: number;
    activeTables: number;
    totalRoundsSettled: number;
    totalVolume: number;
    totalPaid: number;
    houseNetProfit: number;
  };
}
