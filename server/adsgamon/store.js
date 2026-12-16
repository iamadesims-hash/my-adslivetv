import crypto from "crypto";
import { loadPersistedStore, schedulePersistStore } from "./persistence.js";

export const DEFAULT_USER_ID = "usr_player_adsgamon_01";

export function hashPassword(plainPassword) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(String(plainPassword), salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(plainPassword, storedHash) {
  if (!storedHash || !storedHash.includes(":")) return false;
  const [salt, expectedHex] = storedHash.split(":");
  const actualBuf = crypto.scryptSync(String(plainPassword), salt, 64);
  const expectedBuf = Buffer.from(expectedHex, "hex");
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export const adsgamonStore = {
  users: {
    [DEFAULT_USER_ID]: {
      id: DEFAULT_USER_ID,
      email: "player@adslivetv.com",
      phone: "+2348012345678",
      fullName: "Adedolapo Sims",
      role: "PLAYER",
      governanceRole: "PLAYER",
      subscriptionPlan: "Gold",
      isProMode: false,
      agencyId: "agy_master_01",
      managedTerritory: "Lagos Island",
      referralCode: "ADG-SIMS26",
      referredByCode: null,
      vipTier: "Gold",
      kycStatus: "UNVERIFIED",
      kycTier: "BASIC",
      isSeller: true,
      sellerTier: "PRO_CREATOR",
      creatorEarnings: 485000,
      referralCount: 18,
      status: "ACTIVE",
      lastCheckInAt: null,
      checkInStreak: 2,
      passwordHash: null,
      createdAt: new Date(Date.now() - 86400000 * 14).toISOString(),
    },
    usr_creator_02: {
      id: "usr_creator_02",
      email: "tunde.tips@adslivetv.com",
      phone: "+2348099887766",
      fullName: "Tunde AccaMaster",
      role: "AGENT",
      governanceRole: "AGENCY_OWNER",
      subscriptionPlan: "VIP",
      isProMode: true,
      agencyId: "agy_master_01",
      managedTerritory: "Lagos & Abuja",
      referralCode: "ADG-TUNDE99",
      referredByCode: null,
      vipTier: "VIP",
      kycStatus: "VERIFIED",
      kycTier: "VIP_VERIFIED",
      isSeller: true,
      sellerTier: "ELITE_AGENCY",
      creatorEarnings: 1240000,
      referralCount: 64,
      status: "ACTIVE",
      lastCheckInAt: null,
      checkInStreak: 9,
      passwordHash: null,
      createdAt: new Date(Date.now() - 86400000 * 25).toISOString(),
    },
    usr_creator_03: {
      id: "usr_creator_03",
      email: "amaka.picks@adslivetv.com",
      phone: "+2348033445566",
      fullName: "Amaka GoalQueen",
      role: "PLAYER",
      governanceRole: "MANAGER",
      subscriptionPlan: "Premium",
      isProMode: true,
      agencyId: "agy_goalqueen_02",
      managedTerritory: "Victoria Island",
      referralCode: "ADG-AMAKA88",
      referredByCode: null,
      vipTier: "Premium",
      kycStatus: "VERIFIED",
      kycTier: "PRIORITY_TOKEN",
      isSeller: true,
      sellerTier: "VERIFIED_SELLER",
      creatorEarnings: 790000,
      referralCount: 41,
      status: "ACTIVE",
      lastCheckInAt: null,
      checkInStreak: 5,
      passwordHash: null,
      createdAt: new Date(Date.now() - 86400000 * 18).toISOString(),
    },
  },
  authSessions: {},
  authSessionMeta: {},
  wallets: {
    [DEFAULT_USER_ID]: {
      id: "wal_01",
      userId: DEFAULT_USER_ID,
      currency: "NGN",
      mainBalance: 125000.0,
      bonusBalance: 25000.0,
      adscoinPoints: 2450,
      rolloverTarget: 75000.0,
      rolloverProgress: 30000.0,
      welcomeBonusStatus: "ACTIVE_STAGE_1",
      updatedAt: new Date().toISOString(),
    },
    usr_creator_02: {
      id: "wal_02",
      userId: "usr_creator_02",
      currency: "NGN",
      mainBalance: 540000.0,
      bonusBalance: 45000.0,
      adscoinPoints: 8900,
      rolloverTarget: 0,
      rolloverProgress: 0,
      welcomeBonusStatus: "COMPLETED",
      updatedAt: new Date().toISOString(),
    },
    usr_creator_03: {
      id: "wal_03",
      userId: "usr_creator_03",
      currency: "NGN",
      mainBalance: 315000.0,
      bonusBalance: 15000.0,
      adscoinPoints: 4100,
      rolloverTarget: 0,
      rolloverProgress: 0,
      welcomeBonusStatus: "COMPLETED",
      updatedAt: new Date().toISOString(),
    },
  },
  transactions: [
    {
      id: "tx_init_01",
      reference: "ADG-DEP-908412",
      userId: DEFAULT_USER_ID,
      type: "DEPOSIT",
      walletBucket: "MAIN",
      amount: 125000.0,
      direction: "CREDIT",
      balanceBefore: 0,
      balanceAfter: 125000.0,
      gateway: "PAYSTACK",
      status: "COMPLETED",
      metadata: { note: "Initial verified sportsbook funding" },
      createdAt: new Date(Date.now() - 86400000).toISOString(),
    },
    {
      id: "tx_init_02",
      reference: "ADG-BON-774109",
      userId: DEFAULT_USER_ID,
      type: "BONUS_CREDIT",
      walletBucket: "BONUS",
      amount: 25000.0,
      direction: "CREDIT",
      balanceBefore: 0,
      balanceAfter: 25000.0,
      gateway: "INTERNAL",
      status: "COMPLETED",
      metadata: { trigger: "WELCOME_MATCH", coupon: "ADSGAMON100" },
      createdAt: new Date(Date.now() - 82800000).toISOString(),
    },
  ],
  kycSubmissions: [
    {
      id: "kyc_sample_01",
      userId: "usr_creator_03",
      fullName: "Amaka GoalQueen",
      email: "amaka.picks@adslivetv.com",
      idType: "NIN",
      idNumberMasked: "NIN-****8812",
      dob: "1996-04-12",
      country: "Nigeria",
      documentRef: "NIN_SLIP_VERIFIED.pdf",
      selfieRef: "SELFIE_LIVE_MATCH_99.jpg",
      status: "VERIFIED",
      tier: "PRIORITY_TOKEN",
      adminNote: "Identity verified cleanly.",
      submittedAt: new Date(Date.now() - 86400000 * 3).toISOString(),
      reviewedAt: new Date(Date.now() - 86400000 * 2).toISOString(),
    },
  ],
  depositRequests: [],
  withdrawalRequests: [
    {
      id: "wd_pending_01",
      reference: "ADG-WDR-44102",
      userId: DEFAULT_USER_ID,
      userName: "Chinedu Okafor",
      amount: 85000.0,
      gateway: "BANK_USSD",
      destination: "GTBank ****4821",
      status: "PENDING",
      createdAt: new Date(Date.now() - 1800000).toISOString(),
    },
    {
      id: "wd_pending_02",
      reference: "ADG-WDR-44109",
      userId: DEFAULT_USER_ID,
      userName: "Tunde Bakare",
      amount: 420000.0,
      gateway: "USDT_TRC20",
      destination: "TXk9...9pQ4",
      status: "PENDING",
      createdAt: new Date(Date.now() - 900000).toISOString(),
    },
  ],
  coupons: [
    {
      id: "cp_01",
      code: "ADSGAMON100",
      discountType: "BONUS_MATCH",
      value: 100,
      minDeposit: 1000,
      rolloverMult: 5,
      targetTier: "ALL",
      usageCount: 312,
      maxUsage: 5000,
      active: true,
      sealed: false,
      expiresAt: "2027-12-31T23:59:59.000Z",
    },
    {
      id: "cp_02",
      code: "ADSRULE",
      discountType: "FREE_BET",
      value: 5000,
      minDeposit: 0,
      rolloverMult: 3,
      targetTier: "ALL",
      usageCount: 194,
      maxUsage: 2000,
      active: true,
      sealed: false,
      expiresAt: "2027-12-31T23:59:59.000Z",
    },
    {
      id: "cp_03",
      code: "VIPFREEBET",
      discountType: "FREE_BET",
      value: 15000,
      minDeposit: 5000,
      rolloverMult: 3,
      targetTier: "Gold",
      usageCount: 41,
      maxUsage: 500,
      active: true,
      sealed: false,
      expiresAt: "2027-12-31T23:59:59.000Z",
    },
  ],
  sealedDeals: [
    {
      id: "deal_kyc_token",
      sellerId: "PLATFORM",
      sellerName: "AdSGamOn Official Trust",
      title: "Instant KYC Verification Token",
      description: "Priority identity badge, instant withdrawal fast-track, and Seller Marketplace eligibility.",
      category: "VERIFICATION_TOKEN",
      priceNgn: 2500,
      discountPercent: 0,
      couponCode: "KYC-FAST-PASS",
      totalSlots: 1000,
      soldCount: 142,
      payoutRate: 0,
      sealed: false,
      approved: true,
      rating: 4.9,
      createdAt: new Date(Date.now() - 86400000 * 5).toISOString(),
    },
    {
      id: "deal_vip_pass",
      sellerId: "PLATFORM",
      sellerName: "AdSGamOn Official Trust",
      title: "VIP Verified Pro Bundle + 4K Stream",
      description: "Full KYC Verification approval + AdSLiveTv VIP 4K Pass + ₦10,000 Bonus Bet Credit.",
      category: "VIP_PASS",
      priceNgn: 15000,
      discountPercent: 25,
      couponCode: "VIPFREEBET",
      totalSlots: 500,
      soldCount: 89,
      payoutRate: 0,
      sealed: false,
      approved: true,
      rating: 5.0,
      createdAt: new Date(Date.now() - 86400000 * 4).toISOString(),
    },
    {
      id: "deal_coupon_seal_01",
      sellerId: "usr_creator_02",
      sellerName: "Tunde AccaMaster",
      title: "Weekend UCL 12-Leg Sealed Coupon Deal",
      description: "Verified creator sealed slip + bonus match voucher (ADSGAMON100 unlocked on purchase).",
      category: "SEALED_COUPON",
      priceNgn: 3500,
      discountPercent: 30,
      couponCode: "ADSGAMON100",
      totalSlots: 250,
      soldCount: 118,
      payoutRate: 0.75,
      sealed: false,
      approved: true,
      rating: 4.8,
      createdAt: new Date(Date.now() - 86400000 * 2).toISOString(),
    },
    {
      id: "deal_tipster_02",
      sellerId: "usr_creator_03",
      sellerName: "Amaka GoalQueen",
      title: "Premier League BTTS & Corners Syndicate Pack",
      description: "Weekly high-yield statistical picks + ₦5,000 Free Bet coupon release.",
      category: "TIPSTER_PACK",
      priceNgn: 5000,
      discountPercent: 20,
      couponCode: "ADSRULE",
      totalSlots: 150,
      soldCount: 74,
      payoutRate: 0.75,
      sealed: false,
      approved: true,
      rating: 4.9,
      createdAt: new Date(Date.now() - 86400000).toISOString(),
    },
  ],
  dealOrders: [],
  agencyRequests: [
    {
      id: "agreq_01",
      userId: "usr_creator_03",
      applicantName: "Amaka GoalQueen",
      email: "amaka.picks@adslivetv.com",
      businessName: "GoalQueen Tipster Syndicate",
      channelType: "TIPSTER_SELLER",
      region: "Lagos, Nigeria",
      socialHandle: "@AmakaGoalQueen",
      pitch: "Daily EPL & UCL verified slips for 18k Telegram subscribers.",
      status: "APPROVED",
      commissionRate: 0.75,
      createdAt: new Date(Date.now() - 86400000 * 4).toISOString(),
      reviewedAt: new Date(Date.now() - 86400000 * 3).toISOString(),
    },
    {
      id: "agreq_02",
      userId: DEFAULT_USER_ID,
      applicantName: "Ibrahim Musa",
      email: "ibrahim.abuja@example.com",
      businessName: "Wuse SuperBet Agency Hub",
      channelType: "AGENCY",
      region: "Abuja FCT",
      socialHandle: "@WuseBetHub",
      pitch: "Operating 4 retail betting terminals requesting Master Agent & Shop API access.",
      status: "PENDING",
      commissionRate: 0.14,
      createdAt: new Date(Date.now() - 3600000 * 2).toISOString(),
      reviewedAt: null,
    },
  ],
  forumPosts: [
    {
      id: "frm_01",
      authorId: "usr_creator_02",
      authorName: "Tunde AccaMaster",
      authorBadge: "ELITE AGENCY · VERIFIED",
      title: "How I hit 64 active referrals & ₦1.24M creator payouts using Sealed Coupon Deals",
      body: "Pairing ESPN live form trackers with 5-leg Cut-1 insurance slips drives higher conversion for weekend followers. Focus on Over 1.5 + Draw No Bet combos.",
      category: "MONETIZATION",
      likes: 42,
      replies: [
        { id: "rep_1", authorName: "Amaka GoalQueen", text: "Cut-1 insurance keeps subscribers profitable even on 1 upset!", createdAt: new Date(Date.now() - 7200000).toISOString() },
      ],
      createdAt: new Date(Date.now() - 86400000).toISOString(),
    },
    {
      id: "frm_02",
      authorId: "usr_creator_03",
      authorName: "Amaka GoalQueen",
      authorBadge: "PRO SELLER · KYC VERIFIED",
      title: "UCL Quarter-Final Goal & Card Alerts Strategy Thread",
      body: "Watch minute 60-75 live odds dips when high-press teams pick up two yellow cards. Instant cashout triggers save bankroll.",
      category: "STRATEGY",
      likes: 29,
      replies: [],
      createdAt: new Date(Date.now() - 43200000).toISOString(),
    },
  ],
  bookingCodes: {
    "ADG-8492X": {
      code: "ADG-8492X",
      mode: "MULTIPLE",
      totalOdds: 6.48,
      usesCount: 148,
      createdAt: new Date(Date.now() - 3600000).toISOString(),
      expiresAt: new Date(Date.now() + 86400000 * 2).toISOString(),
      legs: [
        {
          matchId: "adg_fb_01",
          matchName: "Arsenal vs Chelsea",
          league: "Premier League",
          marketKey: "1X2",
          selectionKey: "1",
          selectionName: "Arsenal (Home)",
          odds: 1.85,
          isBanker: false,
        },
        {
          matchId: "adg_fb_02",
          matchName: "Real Madrid vs Barcelona",
          league: "La Liga",
          marketKey: "GG_NG",
          selectionKey: "GG",
          selectionName: "Both Teams To Score (GG)",
          odds: 1.62,
          isBanker: false,
        },
        {
          matchId: "adg_fb_03",
          matchName: "Bayern Munich vs Borussia Dortmund",
          league: "Bundesliga",
          marketKey: "OU_2.5",
          selectionKey: "OV2.5",
          selectionName: "Over 2.5 Goals",
          odds: 2.16,
          isBanker: false,
        },
      ],
    },
  },
  bets: [],
  shop: {
    id: "shop_lagos_01",
    shopCode: "SHOP-ADG-104",
    name: "AdSGamOn Victoria Island Flagship Kiosk",
    location: "Plot 14 Adeola Odeku, Lagos",
    cashierName: "Emeka Johnson",
    drawerBalance: 485000.0,
    openingFloat: 200000.0,
    cashInTotal: 365000.0,
    payoutsTotal: 80000.0,
    ticketsIssued: 29,
    shiftStartedAt: new Date(Date.now() - 18000000).toISOString(),
    reconciliations: [],
  },
  agent: {
    id: "agt_master_01",
    agentCode: "AGT-NG-0091",
    name: "Sims Master Agency Ltd",
    tier: "MASTER_AGENT",
    walletBalance: 1450000.0,
    commissionRate: 0.14,
    turnoverCommissionRate: 0.025,
    ggrAccumulated: 940000.0,
    turnoverTotal: 6820000.0,
    pendingCommission: 148500.0,
    subAgents: [
      { id: "sub_01", code: "SUB-ADG-201", name: "Ikeja Terminal Hub", location: "Ikeja, Lagos", turnover: 2150000, ggr: 320000, status: "ACTIVE", commissionEarned: 44800 },
      { id: "sub_02", code: "SUB-ADG-202", name: "Wuse Zone 4 BetShop", location: "Abuja FCT", turnover: 1890000, ggr: 275000, status: "ACTIVE", commissionEarned: 38500 },
      { id: "sub_03", code: "SUB-ADG-203", name: "Port Harcourt Express", location: "Rivers State", turnover: 1240000, ggr: 185000, status: "ACTIVE", commissionEarned: 25900 },
    ],
    customerLogs: [
      { id: "cl_01", customerRef: "PLR-8821", type: "CASH_IN", amount: 25000, timestamp: new Date(Date.now() - 2700000).toISOString() },
      { id: "cl_02", customerRef: "PLR-4105", type: "CASH_OUT", amount: 42500, timestamp: new Date(Date.now() - 1500000).toISOString() },
    ],
  },
  riskConfig: {
    overroundPercent: 5.5,
    maxStakePerBet: 500000,
    maxPayoutPerTicket: 25000000,
    cut1MinLegs: 10,
    cut1MinOdds: 1.2,
    autoSuspendOnGoal: true,
    sandboxMode: false,
    leagueLimits: {
      "Premier League": 25000000,
      "UEFA Champions League": 30000000,
      "La Liga": 20000000,
      NBA: 15000000,
      "Virtual Football": 5000000,
    },
  },
  gatewayConfig: {
    ODDS_API_KEY: process.env.ODDS_API_KEY || "",
    SPORTMONKS_TOKEN: process.env.SPORTMONKS_TOKEN || process.env.SPORTMONKS_API_KEY || "",
    PAYSTACK_SECRET_KEY: process.env.PAYSTACK_SECRET_KEY || "",
    PAYSTACK_PUBLIC_KEY: process.env.PAYSTACK_PUBLIC_KEY || "",
    FLUTTERWAVE_SECRET_KEY: process.env.FLUTTERWAVE_SECRET_KEY || "",
    FLUTTERWAVE_WEBHOOK_HASH: process.env.FLUTTERWAVE_WEBHOOK_HASH || "",
    CRYPTO_WEBHOOK_SECRET: process.env.CRYPTO_WEBHOOK_SECRET || "",
    TELEGRAM_BOT_TOKEN: process.env.TELEGRAM_BOT_TOKEN || "",
    TELEGRAM_CHAT_ID: process.env.TELEGRAM_CHAT_ID || "",
    WHATSAPP_WEBHOOK_URL: process.env.WHATSAPP_WEBHOOK_URL || "",
    XSPACE_WEBHOOK_URL: process.env.XSPACE_WEBHOOK_URL || "",
    TIKTOK_WEBHOOK_URL: process.env.TIKTOK_WEBHOOK_URL || "",
    FACEBOOK_WEBHOOK_URL: process.env.FACEBOOK_WEBHOOK_URL || "",
    INSTAGRAM_WEBHOOK_URL: process.env.INSTAGRAM_WEBHOOK_URL || "",
  },
  riskAlerts: [
    {
      id: "rsk_01",
      severity: "HIGH",
      title: "Sharp Multi-Leg Accumulator Exposure",
      detail: "14 tickets converged on Arsenal + Over 2.5 Goals (Projected liability: ₦6.4M)",
      createdAt: new Date(Date.now() - 720000).toISOString(),
      acknowledged: false,
    },
    {
      id: "rsk_02",
      severity: "MEDIUM",
      title: "In-Play Latency Guard Active",
      detail: "Auto-suspending 1X2 during VAR check on Champions League feed",
      createdAt: new Date(Date.now() - 320000).toISOString(),
      acknowledged: false,
    },
  ],
  jackpotPools: [
    {
      id: "jp_super_12",
      name: "AdSGamOn Super 12 Jackpot",
      prizePool: 25000000,
      consolation11: 1500000,
      consolation10: 350000,
      entryFee: 200,
      closesAt: new Date(Date.now() + 86400000).toISOString(),
      fixtures: [
        { id: "jp1_m1", home: "Arsenal", away: "Chelsea", league: "Premier League", odds1: 1.85, oddsX: 3.6, odds2: 4.1 },
        { id: "jp1_m2", home: "Liverpool", away: "Newcastle", league: "Premier League", odds1: 1.62, oddsX: 4.2, odds2: 5.0 },
        { id: "jp1_m3", home: "Real Madrid", away: "Atletico Madrid", league: "La Liga", odds1: 1.95, oddsX: 3.45, odds2: 3.85 },
        { id: "jp1_m4", home: "Inter Milan", away: "AC Milan", league: "Serie A", odds1: 2.05, oddsX: 3.35, odds2: 3.7 },
        { id: "jp1_m5", home: "Bayern Munich", away: "Leverkusen", league: "Bundesliga", odds1: 1.78, oddsX: 3.9, odds2: 4.15 },
        { id: "jp1_m6", home: "PSG", away: "Marseille", league: "Ligue 1", odds1: 1.55, oddsX: 4.3, odds2: 5.4 },
        { id: "jp1_m7", home: "Juventus", away: "Napoli", league: "Serie A", odds1: 2.25, oddsX: 3.2, odds2: 3.3 },
        { id: "jp1_m8", home: "Aston Villa", away: "Tottenham", league: "Premier League", odds1: 2.35, oddsX: 3.55, odds2: 2.85 },
        { id: "jp1_m9", home: "Sevilla", away: "Villarreal", league: "La Liga", odds1: 2.45, oddsX: 3.25, odds2: 2.9 },
        { id: "jp1_m10", home: "Porto", away: "Benfica", league: "Primeira Liga", odds1: 2.3, oddsX: 3.3, odds2: 3.05 },
        { id: "jp1_m11", home: "Ajax", away: "Feyenoord", league: "Eredivisie", odds1: 2.15, oddsX: 3.5, odds2: 3.15 },
        { id: "jp1_m12", home: "Dortmund", away: "RB Leipzig", league: "Bundesliga", odds1: 2.1, oddsX: 3.6, odds2: 3.25 },
      ],
      entriesCount: 1842,
    },
    {
      id: "jp_mega_15",
      name: "AdSGamOn Mega 15 Pool",
      prizePool: 75000000,
      consolation11: 3500000,
      consolation10: 850000,
      entryFee: 500,
      closesAt: new Date(Date.now() + 86400000 * 2).toISOString(),
      fixtures: Array.from({ length: 15 }, (_, i) => ({
        id: `jp2_m${i + 1}`,
        home: ["Man City", "Barcelona", "Napoli", "Bournemouth", "Lyon", "Roma", "Betis", "Celtic", "PSV", "Galatasaray", "Monza", "Brentford", "Lille", "Athletic Club", "Fulham"][i],
        away: ["Man United", "Valencia", "Lazio", "Brighton", "Monaco", "Fiorentina", "Sociedad", "Rangers", "AZ Alkmaar", "Fenerbahce", "Torino", "West Ham", "Nice", "Girona", "Crystal Palace"][i],
        league: "European Mega Pool",
        odds1: Number((1.75 + (i % 5) * 0.18).toFixed(2)),
        oddsX: Number((3.25 + (i % 3) * 0.25).toFixed(2)),
        odds2: Number((2.8 + (i % 4) * 0.45).toFixed(2)),
      })),
      entriesCount: 924,
    },
  ],
  jackpotEntries: [],
  virtualState: {
    roundNumber: 4082,
    roundStartedAt: Date.now(),
    roundDurationMs: 270000,
    leagues: ["Virtual Football League", "SRL Champions Cup", "Instant Virtuals"],
    matches: [],
    lastResults: [],
  },
  instantGamesHistory: [],
  notificationsFeed: [
    {
      id: "ntf_init_1",
      category: "GOAL",
      title: "GOAL! Jude Bellingham (55')",
      message: "Real Madrid 2 - 1 Manchester City · UEFA Champions League",
      matchId: "m1",
      severity: "success",
      createdAt: new Date(Date.now() - 300000).toISOString(),
    },
    {
      id: "ntf_init_2",
      category: "CARD",
      title: "Yellow Card: Antonio Rüdiger (28')",
      message: "Real Madrid vs Manchester City · Tactical foul in midfield",
      matchId: "m1",
      severity: "warning",
      createdAt: new Date(Date.now() - 600000).toISOString(),
    },
    {
      id: "ntf_init_3",
      category: "NEWS",
      title: "Breaking: FIFA 2026 Hospitality & 4K Stream Transponders Live",
      message: "ESPN Scoreboard primary sync and AdSGamOn Cut-1 booster active across all matchdays.",
      matchId: null,
      severity: "info",
      createdAt: new Date(Date.now() - 900000).toISOString(),
    },
  ],
  webhookLogs: [],
  socialDispatchLogs: [],
  matches: [],
  matchesLastSyncAt: 0,
  dailySyncAt: new Date().toISOString().slice(0, 10),
  governanceConfig: {
    proModeMarketplaceEnabled: true,
    vipSellerInstantPublish: true,
    vipDealDiscountPct: 15,
    proCreatorPayoutRate: 0.85,
    agencyDefaultCommissionPct: 14,
    agentMaxDailyFloat: 5000000,
    shopPosEnabled: true,
    agentCashInEnabled: true,
    dailyShiftTargetNgn: 1500000,
    autoApproveVipAgencies: true,
    vipProActivationFeeNgn: 5000,
    platformPolicyBanner: "VIP Pro Governance Active — Instant Agency Creation & 85% Pro Seller Deals Enabled.",
  },
  agencies: [
    {
      id: "agy_master_01",
      code: "AGT-NG-0091",
      name: "Sims Master Agency Ltd",
      ownerUserId: DEFAULT_USER_ID,
      ownerName: "Adedolapo Sims",
      region: "Lagos & Abuja",
      tier: "MASTER_AGENCY",
      commissionPct: 14,
      floatBalance: 1450000,
      maxDailyFloat: 5000000,
      subAgentsCount: 3,
      turnoverTotal: 6820000,
      status: "ACTIVE",
      socialHandle: "@SimsMasterAgency",
      createdAt: new Date(Date.now() - 86400000 * 14).toISOString(),
    },
    {
      id: "agy_goalqueen_02",
      code: "AGT-NG-0108",
      name: "GoalQueen Syndicate & Betting Hub",
      ownerUserId: "usr_creator_03",
      ownerName: "Amaka GoalQueen",
      region: "Victoria Island, Lagos",
      tier: "PRO_AGENCY",
      commissionPct: 16,
      floatBalance: 680000,
      maxDailyFloat: 3000000,
      subAgentsCount: 2,
      turnoverTotal: 2940000,
      status: "ACTIVE",
      socialHandle: "@AmakaGoalQueen",
      createdAt: new Date(Date.now() - 86400000 * 6).toISOString(),
    },
  ],
  roleApplications: [
    {
      id: "rol_seed_01",
      userId: "usr_creator_02",
      applicantName: "Tunde AccaMaster",
      email: "tunde.tips@adslivetv.com",
      targetRole: "AGENCY",
      businessName: "AccaMaster Lagos Network",
      region: "Lagos Mainland",
      territory: "Ikeja & Surulere",
      phone: "+2348099887766",
      socialHandle: "@TundeAccaMaster",
      experience: "Managing 6 retail shops and VIP sportsbook liquidity.",
      status: "APPROVED",
      reviewedBy: "SYSTEM",
      reviewNote: "Verified VIP Pro Master Agency partner.",
      createdAt: new Date(Date.now() - 86400000 * 10).toISOString(),
      reviewedAt: new Date(Date.now() - 86400000 * 9).toISOString(),
    },
    {
      id: "rol_seed_02",
      userId: "usr_creator_03",
      applicantName: "Amaka GoalQueen",
      email: "amaka.picks@adslivetv.com",
      targetRole: "MANAGER",
      businessName: "Victoria Island Operations Desk",
      region: "Lagos Island",
      territory: "South-West Operations",
      phone: "+2348033445566",
      socialHandle: "@AmakaGoalQueen",
      experience: "Operations shift supervisor overseeing cashiers and sub-agent float.",
      status: "APPROVED",
      reviewedBy: "SYSTEM",
      reviewNote: "Approved as Operations Manager.",
      createdAt: new Date(Date.now() - 86400000 * 5).toISOString(),
      reviewedAt: new Date(Date.now() - 86400000 * 4).toISOString(),
    },
  ],
  managerChecklist: [
    {
      id: "chk_drawer_open",
      title: "Verify Shop POS opening cash float & terminal thermal roll readiness",
      category: "SHOP_POS",
      completed: true,
      updatedBy: "Amaka GoalQueen",
      updatedAt: new Date(Date.now() - 3600000 * 4).toISOString(),
    },
    {
      id: "chk_agent_float",
      title: "Audit Master & Sub-Agent daily liquidity limits (cap ₦5,000,000)",
      category: "AGENCY",
      completed: false,
      updatedBy: "",
      updatedAt: null,
    },
    {
      id: "chk_deals_qa",
      title: "Review newly published VIP Pro Seller Deals & coupon slots in Marketplace",
      category: "MARKETPLACE",
      completed: false,
      updatedBy: "",
      updatedAt: null,
    },
    {
      id: "chk_payout_queue",
      title: "Inspect pending customer & creator withdrawal requests before shift close",
      category: "PAYOUTS",
      completed: false,
      updatedBy: "",
      updatedAt: null,
    },
  ],
  governanceLogs: [
    {
      id: "govlog_init",
      actor: "SYSTEM",
      role: "ADMINISTRATOR",
      action: "Initialized VIP Pro Mode, Agency Registry, Manager Control System & Executive Administrator Suite",
      createdAt: new Date().toISOString(),
    },
  ],
};

// Load persisted state from disk on startup
loadPersistedStore(adsgamonStore);

export function persistNow() {
  schedulePersistStore(adsgamonStore);
}

export function pushNotification({
  category = "INFO",
  title,
  message,
  matchId = null,
  severity = "info",
  metadata = {},
}) {
  const item = {
    id: `ntf_${crypto.randomBytes(4).toString("hex")}`,
    category,
    title,
    message,
    matchId,
    severity,
    metadata,
    createdAt: new Date().toISOString(),
  };
  adsgamonStore.notificationsFeed.unshift(item);
  if (adsgamonStore.notificationsFeed.length > 80) {
    adsgamonStore.notificationsFeed = adsgamonStore.notificationsFeed.slice(0, 80);
  }
  persistNow();
  return item;
}

export function maskSecret(secret) {
  if (!secret || typeof secret !== "string") return "";
  if (secret.length <= 6) return "******";
  return `${secret.slice(0, 3)}****${secret.slice(-4)}`;
}

export function getWallet(userId = DEFAULT_USER_ID) {
  if (!adsgamonStore.wallets[userId]) {
    adsgamonStore.wallets[userId] = {
      id: `wal_${crypto.randomBytes(4).toString("hex")}`,
      userId,
      currency: "NGN",
      mainBalance: 10000,
      bonusBalance: 5000,
      adscoinPoints: 500,
      rolloverTarget: 15000,
      rolloverProgress: 0,
      welcomeBonusStatus: "ELIGIBLE",
      updatedAt: new Date().toISOString(),
    };
    persistNow();
  }
  return adsgamonStore.wallets[userId];
}

export function recordWalletTransaction({
  userId = DEFAULT_USER_ID,
  type,
  walletBucket,
  delta,
  gateway = "INTERNAL",
  metadata = {},
}) {
  const wallet = getWallet(userId);
  const amount = Number(delta);
  if (!Number.isFinite(amount)) {
    throw new Error("Invalid transaction amount");
  }

  let balanceBefore = 0;
  let balanceAfter = 0;

  if (walletBucket === "MAIN") {
    balanceBefore = Number(wallet.mainBalance);
    balanceAfter = Number((balanceBefore + amount).toFixed(2));
    if (balanceAfter < 0) throw new Error("Insufficient Main Cash Balance");
    wallet.mainBalance = balanceAfter;
  } else if (walletBucket === "BONUS") {
    balanceBefore = Number(wallet.bonusBalance);
    balanceAfter = Number((balanceBefore + amount).toFixed(2));
    if (balanceAfter < 0) throw new Error("Insufficient Bonus Balance");
    wallet.bonusBalance = balanceAfter;
  } else if (walletBucket === "ADSCOIN") {
    balanceBefore = Number(wallet.adscoinPoints);
    balanceAfter = Math.round(balanceBefore + amount);
    if (balanceAfter < 0) throw new Error("Insufficient AdSCoin Points");
    wallet.adscoinPoints = balanceAfter;
  } else {
    throw new Error("Unsupported wallet bucket");
  }

  wallet.updatedAt = new Date().toISOString();

  const tx = {
    id: `tx_${crypto.randomBytes(6).toString("hex")}`,
    reference: `ADG-${type.slice(0, 3)}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`,
    userId,
    type,
    walletBucket,
    amount: Math.abs(amount),
    direction: amount >= 0 ? "CREDIT" : "DEBIT",
    balanceBefore,
    balanceAfter,
    gateway,
    status: "COMPLETED",
    metadata,
    createdAt: new Date().toISOString(),
  };

  adsgamonStore.transactions.unshift(tx);
  if (adsgamonStore.transactions.length > 250) {
    adsgamonStore.transactions = adsgamonStore.transactions.slice(0, 250);
  }
  persistNow();
  return { wallet, tx };
}

export const AUTH_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function timingSafeEqualSecret(a, b) {
  const sA = String(a ?? "");
  const sB = String(b ?? "");
  if (!sA || !sB) return false;
  const hA = crypto.createHash("sha256").update(sA).digest();
  const hB = crypto.createHash("sha256").update(sB).digest();
  return crypto.timingSafeEqual(hA, hB);
}

export function issueAuthSession(userId) {
  const token = `ads_usr_${crypto.randomBytes(24).toString("hex")}`;
  adsgamonStore.authSessions = adsgamonStore.authSessions || {};
  adsgamonStore.authSessionMeta = adsgamonStore.authSessionMeta || {};
  const now = Date.now();
  adsgamonStore.authSessions[token] = userId;
  adsgamonStore.authSessionMeta[token] = {
    userId,
    createdAt: now,
    expiresAt: now + AUTH_SESSION_TTL_MS,
  };
  return token;
}

export function revokeAuthSession(token) {
  const cleanToken = String(token || "").trim();
  if (!cleanToken) return;
  if (adsgamonStore.authSessions) delete adsgamonStore.authSessions[cleanToken];
  if (adsgamonStore.authSessionMeta) delete adsgamonStore.authSessionMeta[cleanToken];
}

export function resolveAuthSession(token) {
  const cleanToken = String(token || "").trim();
  if (!cleanToken) return null;
  const userId = adsgamonStore.authSessions?.[cleanToken];
  if (!userId) return null;
  const meta = adsgamonStore.authSessionMeta?.[cleanToken];
  if (meta && Number.isFinite(meta.expiresAt) && Date.now() > meta.expiresAt) {
    revokeAuthSession(cleanToken);
    persistNow();
    return null;
  }
  const user = adsgamonStore.users?.[userId];
  if (!user || user.status === "SUSPENDED") return null;
  return { user, userId, token: cleanToken };
}

export function extractBearerOrAdminToken(req) {
  const authHeader = req.headers.authorization || "";
  if (authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }
  return String(req.headers["x-admin-token"] || "").trim();
}

export function isAuthorizedAdminToken(token, expectedAdminToken, allowedRoles = ["ADMINISTRATOR", "ADMIN"]) {
  if (!token) return null;
  if (expectedAdminToken && timingSafeEqualSecret(token, expectedAdminToken)) {
    return { actor: "MASTER_ADMIN", role: "ADMINISTRATOR", userId: DEFAULT_USER_ID };
  }
  const session = resolveAuthSession(token);
  if (session) {
    const gRole = String(session.user.governanceRole || session.user.role || "").toUpperCase();
    if (allowedRoles.includes(gRole)) {
      return {
        actor: `${session.user.fullName} (${gRole})`,
        role: gRole,
        userId: session.user.id,
        user: session.user,
      };
    }
  }
  return null;
}

export function resolveVerifiedActorUser(req, res = null) {
  const authHeader = req.headers.authorization || "";
  const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (bearer) {
    const session = resolveAuthSession(bearer);
    if (session) return session.user;
    // Allow GET bootstrap/read endpoints to degrade cleanly to guest demo if client holds an expired localStorage token,
    // while rejecting stale tokens on mutating actions so players never unknowingly spend guest demo funds.
    if (req.method !== "GET") {
      if (res) {
        res.status(401).json({ error: "Session expired or invalid. Please sign in again." });
      }
      return null;
    }
  }
  const candidateId = String(req.query?.userId || req.body?.userId || "").trim();
  if (candidateId && candidateId !== DEFAULT_USER_ID && adsgamonStore.users?.[candidateId]) {
    if (res) {
      res.status(401).json({ error: "Sign in required to access or transact on another user account." });
    }
    return null;
  }
  return adsgamonStore.users[DEFAULT_USER_ID];
}
