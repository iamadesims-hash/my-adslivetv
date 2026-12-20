export type ExpressActionType =
  | "CLICK"
  | "VISIT"
  | "WATCH_STREAM"
  | "UPLOAD_EXPRESS"
  | "DOWNLOAD_EXPRESS";

export interface ExpressRateRule {
  label: string;
  description: string;
  rewardNgn: number;
  rewardCoins: number;
  cooldownSec: number;
  dailyCap: number;
}

export interface ExpressStreakTier {
  day: number;
  rewardNgn: number;
  rewardCoins: number;
  multiplier: number;
}

export interface ExpressTierInfo {
  name: string;
  minCoins: number;
  multiplier: number;
}

export interface ExpressQuest {
  id: string;
  title: string;
  description: string;
  actionType: ExpressActionType;
  target: number;
  bonusNgn: number;
  bonusCoins: number;
  progress: number;
  completed: boolean;
  claimed: boolean;
  claimable: boolean;
}

export interface ExpressAiCoachTip {
  title: string;
  actionType: string;
  detail: string;
  estRewardNgn: number;
}

export interface ExpressAiCoach {
  headline: string;
  estimatedRemainingPotentialNgn: number;
  focusAction: string;
  topTips: ExpressAiCoachTip[];
  streakNote: string;
  model: string;
  generatedAt: string;
}

export interface ExpressFeedItem {
  id: string;
  playerName: string;
  actionType: string;
  label: string;
  rewardNgn: number;
  rewardCoins: number;
  createdAt: string;
}

export interface ExpressHistoryEvent extends ExpressFeedItem {
  userId: string;
  source: string;
  multiplier: number;
  bucket: string;
}

export interface ExpressLeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  tier: string;
  totalEarnedNgn: number;
  todayEarnedNgn: number;
  totalCoins: number;
  streakDays: number;
}

export interface ExpressUserProfile {
  userId: string;
  displayName: string;
  todayEarnedNgn: number;
  totalEarnedNgn: number;
  totalCoins: number;
  dailyCounters: Record<ExpressActionType, number>;
  currentStreakDays: number;
  checkedInToday: boolean;
  tier: ExpressTierInfo;
  nextTier: ExpressTierInfo | null;
  streakMultiplier: number;
  combinedMultiplier: number;
  aiCoach: ExpressAiCoach | null;
  suspended: boolean;
}

export interface ExpressWalletSummary {
  mainBalance?: number;
  bonusBalance?: number;
  coins?: number;
  currency?: string;
}

export interface ExpressBootstrapPayload {
  enabled: boolean;
  walletBucket: "BONUS" | "MAIN";
  aiModel: string;
  rates: Record<ExpressActionType, ExpressRateRule>;
  streakRewards: ExpressStreakTier[];
  tiers: ExpressTierInfo[];
  globalStats: {
    totalDistributedNgn: number;
    totalCoinsIssued: number;
    dailyBudgetNgn: number;
    dailyBudgetSpentNgn: number;
    activeEarners: number;
  };
  profile: ExpressUserProfile | null;
  wallet: ExpressWalletSummary | null;
  quests: ExpressQuest[];
  recentFeed: ExpressFeedItem[];
  myHistory: ExpressHistoryEvent[];
  leaderboard: ExpressLeaderboardEntry[];
}

export interface ExpressCreditResult {
  credited: boolean;
  reason?: string;
  rewardNgn?: number;
  rewardCoins?: number;
  multiplier?: number;
  label?: string;
  actionType?: string;
  event?: ExpressHistoryEvent;
  wallet?: ExpressWalletSummary;
}

export interface ExpressAdminEarner {
  userId: string;
  displayName: string;
  todayEarnedNgn: number;
  totalEarnedNgn: number;
  totalCoins: number;
  tier: string;
  currentStreakDays: number;
  fraudScore: number;
  fraudVerdict: "CLEAN" | "WATCHLIST" | "HIGH_RISK" | string;
  fraudReasons: string[];
  lastFraudAuditAt: string | null;
  suspended: boolean;
  dailyCounters: Record<string, number>;
}

export interface ExpressAdminBreakdownItem {
  count: number;
  totalNgn: number;
  totalCoins: number;
}

export interface ExpressAdminLog {
  id: string;
  actor: string;
  action: string;
  target: string;
  detail: string;
  createdAt: string;
}

export interface ExpressAdminOverview {
  config: {
    enabled: boolean;
    walletBucket: "BONUS" | "MAIN";
    dailyGlobalBudgetNgn: number;
    aiModel: string;
    rates: Record<ExpressActionType, ExpressRateRule>;
  };
  kpis: {
    totalDistributedNgn: number;
    totalCoinsIssued: number;
    dailyBudgetSpentNgn: number;
    dailyGlobalBudgetNgn: number;
    budgetUsedPct: number;
    activeEarners: number;
    flaggedEarners: number;
    totalEvents: number;
  };
  breakdown: Record<ExpressActionType, ExpressAdminBreakdownItem>;
  earners: ExpressAdminEarner[];
  recentEvents: ExpressHistoryEvent[];
  adminLogs: ExpressAdminLog[];
}
