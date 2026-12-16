export type PlatformRole = "PLAYER" | "SHOP" | "AGENT" | "ADMIN";
export type PlayerVertical = "SPORTSBOOK" | "VIRTUALS" | "INSTANT_GAMES" | "CASINO" | "JACKPOT" | "MY_BETS";
export type BetMode = "SINGLE" | "MULTIPLE" | "SYSTEM";
export type SystemBetType = "Trixie" | "Yankee" | "Heinz" | "RoundRobin";

export interface AdSGamOnSelection {
  key: string;
  label: string;
  shortLabel: string;
  odds: number;
  trend: "up" | "down" | "flat";
}

export interface AdSGamOnMarket {
  marketKey: string;
  label: string;
  suspended: boolean;
  selections: AdSGamOnSelection[];
}

export interface AdSGamOnStatRow {
  label: string;
  home: string | number;
  away: string | number;
}

export interface AdSGamOnLineupPlayer {
  name: string;
  number: string | number;
  position: string;
}

export interface AdSGamOnTeamLineup {
  formation?: string;
  starters: AdSGamOnLineupPlayer[];
  subs: AdSGamOnLineupPlayer[];
}

export interface AdSGamOnBookmakerPrice {
  bookmaker: string;
  homeOdds: number;
  drawOdds?: number;
  awayOdds: number;
}

export interface SportsbookProviderEntry {
  active: boolean;
  label: string;
  count: number;
  note: string;
}

export interface SportsbookProvidersStatus {
  espn: SportsbookProviderEntry;
  sportmonks: SportsbookProviderEntry;
  rapidapi: SportsbookProviderEntry;
  oddsApi: SportsbookProviderEntry;
  openligadb: SportsbookProviderEntry;
  lastSyncAt: number;
}

export interface AdSGamOnMatch {
  id: string;
  espnEventId?: string;
  espnSportPath?: string;
  sport: string;
  league: string;
  country: string;
  homeTeam: string;
  awayTeam: string;
  homeLogo?: string;
  awayLogo?: string;
  homeScore: number;
  awayScore: number;
  status: "LIVE" | "UPCOMING" | "FINISHED";
  statusDetail?: string;
  minute: number;
  kickoffAt: string;
  venue?: string;
  attendance?: number;
  referee?: string;
  broadcastChannels?: string[];
  highlightsUrl?: string;
  winProbability?: { home: number; draw: number; away: number };
  bookmakerOdds?: AdSGamOnBookmakerPrice[];
  stats?: AdSGamOnStatRow[];
  lineups?: {
    home: AdSGamOnTeamLineup;
    away: AdSGamOnTeamLineup;
  };
  commentary?: { minute: number; type: string; text: string }[];
  isSuspended: boolean;
  isBoosted: boolean;
  provider: string;
  events: { minute: number; type: string; text: string }[];
  markets: AdSGamOnMarket[];
}

export interface BetSlipLeg {
  matchId: string;
  matchName: string;
  league: string;
  marketKey: string;
  selectionKey: string;
  selectionName: string;
  odds: number;
  isBanker: boolean;
  status?: string;
}

export interface BetTicket {
  id: string;
  ticketCode: string;
  userId: string;
  shopId: string | null;
  mode: BetMode;
  systemType: SystemBetType | null;
  stake: number;
  remainingStake: number;
  stakePerCombo: number;
  totalOdds: number;
  bonusPercent: number;
  bonusAmount: number;
  potentialPayout: number;
  cut1Eligible: boolean;
  cut1Payout: number;
  cashoutValue: number;
  settledPayout: number;
  usedBonusWallet: boolean;
  status: "OPEN" | "WON" | "LOST" | "VOID" | "CASHOUT" | "PARTIAL_CASHOUT" | "CUT1_WON";
  createdAt: string;
  settledAt: string | null;
  shopPaidOut?: boolean;
  legs: BetSlipLeg[];
}

export interface AdSGamOnWallet {
  id: string;
  userId: string;
  currency: string;
  mainBalance: number;
  bonusBalance: number;
  adscoinPoints: number;
  rolloverTarget: number;
  rolloverProgress: number;
  welcomeBonusStatus: string;
  updatedAt: string;
}

export interface AdSGamOnTransaction {
  id: string;
  reference: string;
  userId: string;
  type: string;
  walletBucket: "MAIN" | "BONUS" | "ADSCOIN";
  amount: number;
  direction?: "CREDIT" | "DEBIT";
  balanceBefore: number;
  balanceAfter: number;
  gateway: string;
  status: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface AdSGamOnCoupon {
  id: string;
  code: string;
  discountType: string;
  value: number;
  minDeposit: number;
  rolloverMult: number;
  targetTier: string;
  usageCount: number;
  maxUsage: number;
  active: boolean;
  expiresAt: string;
}

export interface BookingCodeRecord {
  code: string;
  mode: BetMode;
  totalOdds: number;
  usesCount: number;
  createdAt: string;
  expiresAt: string;
  legs: BetSlipLeg[];
}

export interface JackpotPool {
  id: string;
  name: string;
  prizePool: number;
  consolation11: number;
  consolation10: number;
  entryFee: number;
  closesAt: string;
  entriesCount: number;
  fixtures: {
    id: string;
    home: string;
    away: string;
    league: string;
    odds1: number;
    oddsX: number;
    odds2: number;
  }[];
}

export interface VirtualRoundState {
  roundNumber: number;
  secondsRemaining: number;
  matches: {
    id: string;
    league: string;
    homeTeam: string;
    awayTeam: string;
    odds1: number;
    oddsX: number;
    odds2: number;
    oddsOv25: number;
    oddsGG: number;
  }[];
  lastResults: {
    id: string;
    homeTeam: string;
    awayTeam: string;
    homeScore: number;
    awayScore: number;
    outcome: string;
  }[];
}

export interface InstantGameRound {
  id: string;
  game: string;
  stake: number;
  target: string;
  outcome: string;
  won: boolean;
  payout: number;
  provableHash: string;
  createdAt: string;
}

export interface ShopState {
  id: string;
  shopCode: string;
  name: string;
  location: string;
  cashierName: string;
  drawerBalance: number;
  openingFloat: number;
  cashInTotal: number;
  payoutsTotal: number;
  ticketsIssued: number;
  shiftStartedAt: string;
  reconciliations: {
    id: string;
    shopCode: string;
    expectedDrawer: number;
    countedCash: number;
    variance: number;
    ticketsIssued: number;
    closedAt: string;
  }[];
}

export interface AgentState {
  id: string;
  agentCode: string;
  name: string;
  tier: string;
  walletBalance: number;
  commissionRate: number;
  turnoverCommissionRate: number;
  ggrAccumulated: number;
  turnoverTotal: number;
  pendingCommission: number;
  subAgents: {
    id: string;
    code: string;
    name: string;
    location: string;
    turnover: number;
    ggr: number;
    status: string;
    commissionEarned: number;
  }[];
  customerLogs: {
    id: string;
    customerRef: string;
    type: "CASH_IN" | "CASH_OUT";
    amount: number;
    timestamp: string;
  }[];
}

export interface RiskConfigState {
  overroundPercent: number;
  maxStakePerBet: number;
  maxPayoutPerTicket: number;
  cut1MinLegs: number;
  cut1MinOdds: number;
  autoSuspendOnGoal: boolean;
  sandboxMode: boolean;
  leagueLimits: Record<string, number>;
}

export interface RiskAlertItem {
  id: string;
  severity: "HIGH" | "MEDIUM" | "LOW";
  title: string;
  detail: string;
  createdAt: string;
  acknowledged: boolean;
}

export interface DepositRequestItem {
  id: string;
  reference: string;
  accessCode?: string;
  authorizationUrl?: string;
  userId: string;
  userName: string;
  email: string;
  amount: number;
  gateway: string;
  couponCode?: string;
  mode?: string;
  paystackStatus: string;
  paystackDetails?: PaystackTransactionDetail | null;
  submittedForApproval: boolean;
  status: "AWAITING_CHECKOUT" | "PENDING_APPROVAL" | "APPROVED" | "REJECTED";
  credited: boolean;
  adminNote?: string;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface WithdrawalRequestItem {
  id: string;
  reference: string;
  userId: string;
  userName: string;
  amount: number;
  gateway: string;
  destination: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  createdAt: string;
}

export interface KycSubmission {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  idType: string;
  idNumberMasked: string;
  dob: string;
  country: string;
  documentRef: string;
  selfieRef: string;
  status: "UNVERIFIED" | "PENDING_REVIEW" | "VERIFIED" | "REJECTED";
  tier: string;
  adminNote: string;
  submittedAt: string;
  reviewedAt: string | null;
}

export interface SealedDeal {
  id: string;
  sellerId: string;
  sellerName: string;
  title: string;
  description: string;
  category: "VERIFICATION_TOKEN" | "VIP_PASS" | "SEALED_COUPON" | "TIPSTER_PACK" | string;
  priceNgn: number;
  discountPercent: number;
  couponCode: string;
  totalSlots: number;
  soldCount: number;
  payoutRate: number;
  sealed: boolean;
  approved: boolean;
  rating: number;
  createdAt: string;
}

export interface DealOrder {
  id: string;
  dealId: string;
  dealTitle: string;
  category: string;
  couponCode: string;
  buyerId: string;
  buyerName: string;
  priceNgn: number;
  status: string;
  createdAt: string;
}

export interface AgencyRequest {
  id: string;
  userId: string;
  applicantName: string;
  email: string;
  businessName: string;
  channelType: "TIPSTER_SELLER" | "AGENCY" | string;
  region: string;
  socialHandle: string;
  pitch: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  commissionRate: number;
  createdAt: string;
  reviewedAt: string | null;
}

export interface ForumPost {
  id: string;
  authorId: string;
  authorName: string;
  authorBadge: string;
  title: string;
  body: string;
  category: string;
  likes: number;
  replies: { id: string; authorName: string; text: string; createdAt: string }[];
  createdAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  fullName: string;
  sellerTier: string;
  kycStatus: string;
  creatorEarnings: number;
  referralCount: number;
  vipTier: string;
}

export interface AppNotificationItem {
  id: string;
  category: "GOAL" | "CARD" | "MATCH_START" | "MATCH_END" | "NEWS" | "WALLET" | "KYC" | "AGENCY" | "DEAL" | "PAYOUT" | "INFO" | string;
  title: string;
  message: string;
  matchId?: string | null;
  severity: "success" | "warning" | "info" | "danger" | string;
  createdAt: string;
}

export interface WebhookLogItem {
  id: string;
  provider: string;
  event: string;
  reference: string;
  amount: number;
  status: string;
  createdAt: string;
}

export interface SocialDispatchLogItem {
  id: string;
  eventType: string;
  title: string;
  message: string;
  channels: { channel: string; status: string; detail: string }[];
  createdAt: string;
}

export interface GatewayMaskedStatus {
  ODDS_API_KEY: { configured: boolean; masked: string };
  SPORTMONKS_TOKEN: { configured: boolean; masked: string };
  PAYSTACK_SECRET_KEY: { configured: boolean; masked: string };
  PAYSTACK_PUBLIC_KEY?: { configured: boolean; masked: string };
  FLUTTERWAVE_SECRET_KEY: { configured: boolean; masked: string };
  FLUTTERWAVE_WEBHOOK_HASH?: { configured: boolean; masked: string };
  CRYPTO_WEBHOOK_SECRET: { configured: boolean; masked: string };
  TELEGRAM_BOT_TOKEN?: { configured: boolean; masked: string };
  TELEGRAM_CHAT_ID?: { configured: boolean; masked: string };
  WHATSAPP_WEBHOOK_URL?: { configured: boolean; masked: string };
  XSPACE_WEBHOOK_URL?: { configured: boolean; masked: string };
  TIKTOK_WEBHOOK_URL?: { configured: boolean; masked: string };
  FACEBOOK_WEBHOOK_URL?: { configured: boolean; masked: string };
  INSTAGRAM_WEBHOOK_URL?: { configured: boolean; masked: string };
}

export interface PaystackBank {
  name: string;
  code: string;
  slug: string;
  type: string;
}

export interface PaystackTransactionDetail {
  id: number | null;
  reference: string;
  status: string;
  amountNgn: number;
  feesNgn: number;
  currency: string;
  channel: string;
  gatewayResponse: string;
  paidAt: string | null;
  createdAt: string | null;
  customerEmail: string;
  customerCode: string;
  bank: string;
  cardType: string;
  last4: string;
  brand: string;
  domain: string;
}

export interface PaystackCheckoutSession {
  reference: string;
  accessCode: string;
  authorizationUrl: string;
  publicKey: string;
  amount: number;
  currency: string;
  mode: string;
  email: string;
}

export interface PaystackAdminInfo {
  configured: boolean;
  mode: string;
  publicKey: string;
  maskedSecret: string;
  balances: { currency: string; balanceNgn: number }[];
  totals: {
    totalTransactions: number;
    totalVolumeNgn: number;
    pendingTransfersNgn: number;
  } | null;
  transactions: PaystackTransactionDetail[];
  settlements: {
    id: number | null;
    status: string;
    currency: string;
    totalAmountNgn: number;
    settledBy: string;
    settlementDate: string | null;
  }[];
  banksCount: number;
  fetchedAt: string;
  error: string | null;
}

export interface AdSGamOnUserProfile {
  id: string;
  email: string;
  phone: string;
  fullName: string;
  role: string;
  subscriptionPlan?: string;
  referralCode: string;
  vipTier: string;
  kycStatus: "UNVERIFIED" | "PENDING_REVIEW" | "VERIFIED" | "REJECTED";
  kycTier: string;
  isSeller: boolean;
  sellerTier: string;
  isProMode?: boolean;
  governanceRole?: "PLAYER" | "ADMIN" | "AGENT" | "AGENCY" | "MANAGER" | "ADMINISTRATOR" | string;
  agencyId?: string | null;
  managedTerritory?: string;
  creatorEarnings: number;
  status?: string;
  checkInStreak: number;
}

export interface GovernanceConfig {
  vipProActivationFeeNgn: number;
  vipDealDiscountPct: number;
  proCreatorPayoutRate: number;
  agencyDefaultCommissionPct: number;
  agentMaxDailyFloat: number;
  dailyShiftTargetNgn: number;
  autoApproveVipAgencies: boolean;
  vipSellerInstantPublish: boolean;
  proModeMarketplaceEnabled: boolean;
  shopPosEnabled: boolean;
  agentCashInEnabled: boolean;
  platformPolicyBanner?: string;
}

export interface RoleApplicationItem {
  id: string;
  userId: string;
  applicantName: string;
  email: string;
  targetRole: "ADMIN" | "AGENT" | "AGENCY" | "MANAGER" | "ADMINISTRATOR";
  businessName: string;
  region: string;
  territory: string;
  phone?: string;
  socialHandle?: string;
  experience: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reviewedBy: string | null;
  reviewNote: string;
  createdAt: string;
  reviewedAt: string | null;
}

export interface AgencyRecord {
  id: string;
  code: string;
  name: string;
  ownerUserId: string;
  ownerName: string;
  tier: "AGENT_DESK" | "MASTER_AGENCY" | string;
  region: string;
  commissionPct: number;
  floatBalance: number;
  maxDailyFloat: number;
  turnoverTotal: number;
  subAgentsCount: number;
  status: "ACTIVE" | "PAUSED" | "SUSPENDED";
  socialHandle?: string;
  createdAt: string;
}

export interface ManagerChecklistItem {
  id: string;
  label: string;
  area: string;
  completed: boolean;
  completedBy?: string | null;
  updatedBy?: string | null;
  updatedAt?: string;
}

export interface GovernanceLogItem {
  id: string;
  actor: string;
  role: string;
  action: string;
  createdAt: string;
}

export interface RoleInstructionSection {
  title: string;
  subtitle: string;
  panelPath: string;
  steps: string[];
}

export interface AdSGamOnBootstrapPayload {
  user: AdSGamOnUserProfile;
  wallet: AdSGamOnWallet;
  matches: AdSGamOnMatch[];
  matchesLastSyncAt: number;
  bets: BetTicket[];
  transactions: AdSGamOnTransaction[];
  coupons: AdSGamOnCoupon[];
  jackpotPools: JackpotPool[];
  jackpotEntries: { id: string; poolName: string; entryFee: number; picksCount: number; status: string; createdAt: string }[];
  virtuals: VirtualRoundState;
  instantGamesHistory: InstantGameRound[];
  shop: ShopState;
  agent: AgentState;
  riskConfig: RiskConfigState;
  riskAlerts: RiskAlertItem[];
  depositRequests?: DepositRequestItem[];
  withdrawalRequests: WithdrawalRequestItem[];
  gateways: GatewayMaskedStatus;
  featuredBookingCodes: BookingCodeRecord[];
  notificationsFeed?: AppNotificationItem[];
  myKycSubmissions?: KycSubmission[];
  sealedDeals?: SealedDeal[];
  creatorLeaderboard?: LeaderboardEntry[];
  forumPosts?: ForumPost[];
  providersStatus?: SportsbookProvidersStatus;
}

export function formatNaira(amount: number): string {
  const num = Number(amount || 0);
  return `₦${num.toLocaleString("en-NG", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

export function computeClientBetSummary({
  legs,
  mode,
  systemType,
  stake,
  cut1MinLegs = 10,
  cut1MinOdds = 1.2,
  maxPayout = 25000000,
}: {
  legs: BetSlipLeg[];
  mode: BetMode;
  systemType: SystemBetType;
  stake: number;
  cut1MinLegs?: number;
  cut1MinOdds?: number;
  maxPayout?: number;
}) {
  const cleanStake = Math.max(0, Number(stake) || 0);
  if (legs.length === 0) {
    return {
      combinations: 0,
      totalStake: cleanStake,
      totalOdds: 0,
      bonusPercent: 0,
      bonusAmount: 0,
      potentialPayout: 0,
      cut1Eligible: false,
      cut1Payout: 0,
    };
  }

  if (mode === "SINGLE") {
    const sumReturn = legs.reduce((acc, l) => acc + cleanStake * l.odds, 0);
    return {
      combinations: legs.length,
      totalStake: Number((cleanStake * legs.length).toFixed(2)),
      totalOdds: Number(legs.reduce((acc, l) => acc + l.odds, 0).toFixed(2)),
      bonusPercent: 0,
      bonusAmount: 0,
      potentialPayout: Number(Math.min(sumReturn, maxPayout).toFixed(2)),
      cut1Eligible: false,
      cut1Payout: 0,
    };
  }

  if (mode === "SYSTEM" && legs.length >= 3) {
    const nonBankers = legs.filter((l) => !l.isBanker).length || legs.length;
    const combos =
      systemType === "Trixie"
        ? 4
        : systemType === "Yankee"
          ? 11
          : systemType === "Heinz"
            ? 57
            : Math.max(3, Math.floor((nonBankers * (nonBankers - 1)) / 2));
    const avgOdds = Number(legs.reduce((acc, l) => acc * Math.min(2.4, l.odds), 1).toFixed(2));
    const pot = Math.min(maxPayout, cleanStake * Math.max(1.5, avgOdds * 0.55));
    return {
      combinations: combos,
      totalStake: cleanStake,
      totalOdds: avgOdds,
      bonusPercent: 0,
      bonusAmount: 0,
      potentialPayout: Number(pot.toFixed(2)),
      cut1Eligible: false,
      cut1Payout: 0,
    };
  }

  // MULTIPLE
  const rawOdds = legs.reduce((acc, l) => acc * l.odds, 1);
  const q = legs.filter((l) => l.odds >= cut1MinOdds).length;
  let bonusPercent = 0;
  if (q === 3) bonusPercent = 5;
  else if (q === 4) bonusPercent = 10;
  else if (q === 5) bonusPercent = 15;
  else if (q > 5 && q <= 10) bonusPercent = 15 + (q - 5) * 6;
  else if (q > 10 && q <= 20) bonusPercent = 45 + (q - 10) * 12;
  else if (q > 20 && q <= 30) bonusPercent = 165 + (q - 20) * 18;
  else if (q > 30) bonusPercent = Math.min(500, 345 + (q - 30) * 20);

  const baseWin = cleanStake * rawOdds;
  const bonusAmount = Number(((baseWin * bonusPercent) / 100).toFixed(2));
  const potentialPayout = Number(Math.min(maxPayout, baseWin + bonusAmount).toFixed(2));
  const cut1Eligible = q >= cut1MinLegs;
  const highestOdds = Math.max(...legs.map((l) => l.odds));
  const cut1Payout = cut1Eligible
    ? Number(Math.min(maxPayout, Math.max(cleanStake * 1.15, cleanStake * (rawOdds / highestOdds) * 0.25)).toFixed(2))
    : 0;

  return {
    combinations: 1,
    totalStake: cleanStake,
    totalOdds: Number(rawOdds.toFixed(2)),
    bonusPercent,
    bonusAmount,
    potentialPayout,
    cut1Eligible,
    cut1Payout,
  };
}
