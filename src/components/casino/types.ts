import type { AdSGamOnWallet } from "../adsgamon/types";

export type CasinoHubCategoryId =
  | "ALL"
  | "HOT"
  | "SLOT"
  | "FISHING"
  | "MINI_GAMES"
  | "LIVE"
  | "FAVORITES";

export interface CasinoSlotSymbol {
  id: string;
  label: string;
  weight: number;
  pay3?: number;
  numVal?: number;
  isPrize?: boolean;
  isDoubleZero?: boolean;
}

export interface CasinoSlotSpecialItem {
  id: string;
  label: string;
  mult: number;
  weight: number;
}

export interface CasinoSlotGame {
  internalId: string;
  displayTitle: string;
  originalEditionLabel: string;
  tagline: string;
  mechanicType: string;
  layout: {
    cols: number;
    rows: number | number[];
    specialCol: boolean;
    topRowCols: number;
  };
  paylines: number;
  rtpPct: number;
  volatility: "LOW" | "MEDIUM" | "HIGH";
  maxWinMult: number;
  minBet: number;
  maxBet: number;
  extraBetEnabled: boolean;
  isHot: boolean;
  isActive: boolean;
  categories: string[];
  studioBrand: string;
  providerBadge: string;
  licensingMode: "ORIGINAL" | "LICENSED_RGS";
  aggregatorCode: string;
  contractId: string;
  licenseExpiresAt: string | null;
  jurisdictionAllowlist: string[];
  killSwitch: boolean;
  theme: {
    primary: string;
    secondary: string;
    surface: string;
    glow: string;
  };
  symbols: CasinoSlotSymbol[];
  specialReel: CasinoSlotSpecialItem[] | null;
  rules: string;
  livePlayers: number;
  isFavorite: boolean;
}

export interface CasinoJackpotState {
  currency: string;
  currentAmount: number;
  seedAmount: number;
  contributionPct: number;
  lastWinnerName: string;
  lastWinnerAmount: number;
  lastTriggeredAt: string;
  updatedAt: string;
}

export interface CasinoTickerWinItem {
  id: string;
  playerName: string;
  gameTitle: string;
  multiplier: number;
  payout: number;
  currency: string;
  createdAt: string;
}

export interface CasinoProvablyFairMeta {
  serverSeedHash: string;
  clientSeed: string;
  nonce: number;
  prevServerSeed?: string | null;
  prevServerSeedHash?: string | null;
  hmacDigest?: string;
}

export interface CasinoSpinOutcome {
  internalId: string;
  displayTitle: string;
  grid: string[][];
  topRow: string[];
  specialResult: CasinoSlotSpecialItem | null;
  winLines: { lineIndex: number; symbol: string; baseMult: number }[];
  cascades: { step: number; multiplier: number; symbols: string[]; payoutMult: number }[];
  featureTriggered: string | null;
  freeSpinsAwarded: number;
  multiplier: number;
  totalMultiplier: number;
  betAmount: number;
  effectiveStake: number;
  payout: number;
  netProfit: number;
  isBigWin: boolean;
  isTickerWin: boolean;
  provablyFair: CasinoProvablyFairMeta;
}

export interface CasinoHubGamesResponse {
  categories: { id: CasinoHubCategoryId; label: string }[];
  games: CasinoSlotGame[];
  jackpot: CasinoJackpotState;
  marqueeText: string;
  promoBanner: {
    title: string;
    subtitle: string;
    ctaLabel: string;
    active: boolean;
  };
  bigWinTicker: CasinoTickerWinItem[];
  globalBrandMode: "ORIGINAL" | "LICENSED_RGS";
  showOriginalEditionBadge: boolean;
  wallet: AdSGamOnWallet | null;
  provablyFair: CasinoProvablyFairMeta | null;
}

export interface CasinoSpinHistoryItem {
  id: string;
  gameInternalId: string;
  gameTitle: string;
  mode: "REAL" | "DEMO";
  betAmount: number;
  effectiveStake: number;
  payout: number;
  netProfit: number;
  totalMultiplier: number;
  featureTriggered: string | null;
  provablyFair: CasinoProvablyFairMeta;
  createdAt: string;
}

export interface CasinoAdminOverviewData {
  kpis: {
    totalWagered: number;
    totalPayouts: number;
    ggr: number;
    netProfit: number;
    totalRealSpins: number;
    totalDemoSpins: number;
    activeGames: number;
    totalGames: number;
    enforcementMode: string;
    rgsConfigured: boolean;
  };
  globalBrandMode: "ORIGINAL" | "LICENSED_RGS";
  showOriginalEditionBadge: boolean;
  marqueeText: string;
  promoBanner: {
    title: string;
    subtitle: string;
    ctaLabel: string;
    active: boolean;
  };
  jackpot: CasinoJackpotState;
  gameStats: {
    internalId: string;
    displayTitle: string;
    studioBrand: string;
    providerBadge: string;
    rtpPct: number;
    volatility: "LOW" | "MEDIUM" | "HIGH";
    minBet: number;
    maxBet: number;
    isHot: boolean;
    isActive: boolean;
    spinsCount: number;
    wagered: number;
    payouts: number;
    ggr: number;
    license: {
      gameInternalId: string;
      licensingMode: "ORIGINAL" | "LICENSED_RGS";
      aggregatorCode: string;
      contractId: string;
      licenseExpiresAt: string | null;
      jurisdictionAllowlist: string[];
      killSwitch: boolean;
      isActive: boolean;
      updatedBy: string;
      updatedAt: string;
    };
  }[];
  players: {
    id: string;
    fullName: string;
    email: string;
    wallet: AdSGamOnWallet;
  }[];
  riskAlerts: {
    id: string;
    severity: string;
    playerName: string;
    userId: string;
    gameTitle: string;
    detail: string;
    createdAt: string;
  }[];
  adminLogs: {
    id: string;
    actor: string;
    action: string;
    target: string;
    detail: string;
    createdAt: string;
  }[];
  brandAuditLogs: {
    id: string;
    actor: string;
    change: string;
    gameId: string;
    previous: unknown;
    next: unknown;
    createdAt: string;
  }[];
}
