import crypto from "crypto";

export const DEFAULT_USER_ID = "usr_player_adsgamon_01";

export const adsgamonStore = {
  users: {
    [DEFAULT_USER_ID]: {
      id: DEFAULT_USER_ID,
      email: "player@adslivetv.com",
      phone: "+2348012345678",
      fullName: "Adedolapo Sims",
      role: "PLAYER",
      referralCode: "ADG-SIMS26",
      referredByCode: null,
      vipTier: "Gold",
      lastCheckInAt: null,
      checkInStreak: 2,
      createdAt: new Date().toISOString(),
    },
  },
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
  },
  transactions: [
    {
      id: "tx_init_01",
      reference: "ADG-DEP-908412",
      userId: DEFAULT_USER_ID,
      type: "DEPOSIT",
      walletBucket: "MAIN",
      amount: 125000.0,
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
      balanceBefore: 0,
      balanceAfter: 25000.0,
      gateway: "INTERNAL",
      status: "COMPLETED",
      metadata: { trigger: "WELCOME_MATCH", coupon: "ADSGAMON100" },
      createdAt: new Date(Date.now() - 82800000).toISOString(),
    },
  ],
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
      expiresAt: "2027-12-31T23:59:59.000Z",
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
    sandboxMode: true,
    leagueLimits: {
      "Premier League": 25000000,
      "UEFA Champions League": 30000000,
      "La Liga": 20000000,
      "NBA": 15000000,
      "Virtual Football": 5000000,
    },
  },
  gatewayConfig: {
    ODDS_API_KEY: process.env.ODDS_API_KEY || "",
    SPORTMONKS_TOKEN: process.env.SPORTMONKS_TOKEN || process.env.SPORTMONKS_API_KEY || "",
    PAYSTACK_SECRET_KEY: process.env.PAYSTACK_SECRET_KEY || "",
    FLUTTERWAVE_SECRET_KEY: process.env.FLUTTERWAVE_SECRET_KEY || "",
    CRYPTO_WEBHOOK_SECRET: process.env.CRYPTO_WEBHOOK_SECRET || "",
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
    roundDurationMs: 180000, // 3-minute round countdown
    leagues: ["Virtual Football League", "SRL Champions Cup", "Instant Virtuals"],
    matches: [],
    lastResults: [],
  },
  instantGamesHistory: [],
  matches: [],
  matchesLastSyncAt: 0,
  dailySyncAt: new Date().toISOString().slice(0, 10),
};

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
  return { wallet, tx };
}
