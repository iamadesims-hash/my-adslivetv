import express from "express";
import crypto from "crypto";
import {
  adsgamonStore,
  DEFAULT_USER_ID,
  getWallet,
  maskSecret,
  recordWalletTransaction,
} from "./store.js";
import {
  calculateBetSummary,
  computeCashoutOffer,
  runAutoSettlementPass,
} from "./settlementEngine.js";
import {
  refreshVirtualSportsRound,
  syncSportsbookMatches,
  tickLiveInPlayOdds,
} from "./oddsSync.js";

let workersStarted = false;

function ensureSeededSampleBets() {
  if (adsgamonStore.bets.length > 0 || adsgamonStore.matches.length < 3) return;
  const m1 = adsgamonStore.matches[0];
  const m2 = adsgamonStore.matches[1];
  const m3 = adsgamonStore.matches[2];
  const l1 = m1.markets[0]?.selections[0];
  const l2 = m2.markets.find((m) => m.marketKey === "GG_NG")?.selections[0];
  const l3 = m3.markets.find((m) => m.marketKey === "OU_2.5")?.selections[0];
  if (!l1 || !l2 || !l3) return;

  const sampleLegs = [
    {
      matchId: m1.id,
      matchName: `${m1.homeTeam} vs ${m1.awayTeam}`,
      league: m1.league,
      marketKey: "1X2",
      selectionKey: l1.key,
      selectionName: l1.label,
      odds: l1.odds,
      isBanker: false,
      status: "OPEN",
    },
    {
      matchId: m2.id,
      matchName: `${m2.homeTeam} vs ${m2.awayTeam}`,
      league: m2.league,
      marketKey: "GG_NG",
      selectionKey: l2.key,
      selectionName: l2.label,
      odds: l2.odds,
      isBanker: false,
      status: "OPEN",
    },
    {
      matchId: m3.id,
      matchName: `${m3.homeTeam} vs ${m3.awayTeam}`,
      league: m3.league,
      marketKey: "OU_2.5",
      selectionKey: l3.key,
      selectionName: l3.label,
      odds: l3.odds,
      isBanker: false,
      status: "OPEN",
    },
  ];
  const summary = calculateBetSummary({ legs: sampleLegs, mode: "MULTIPLE", stake: 2500 });
  const matchesById = new Map(adsgamonStore.matches.map((m) => [m.id, m]));
  const openBet = {
    id: "bet_sample_open_01",
    ticketCode: "ADG-TKT-77410",
    userId: DEFAULT_USER_ID,
    shopId: null,
    mode: "MULTIPLE",
    systemType: null,
    stake: 2500,
    remainingStake: 2500,
    stakePerCombo: 2500,
    totalOdds: summary.totalOdds,
    bonusPercent: summary.bonusPercent,
    bonusAmount: summary.bonusAmount,
    potentialPayout: summary.potentialPayout,
    cut1Eligible: summary.cut1Eligible,
    cut1Payout: summary.cut1Payout,
    cashoutValue: 0,
    settledPayout: 0,
    usedBonusWallet: false,
    status: "OPEN",
    createdAt: new Date(Date.now() - 900000).toISOString(),
    settledAt: null,
    legs: sampleLegs,
  };
  openBet.cashoutValue = computeCashoutOffer(openBet, matchesById);

  const wonBet = {
    id: "bet_sample_won_02",
    ticketCode: "ADG-TKT-66192",
    userId: DEFAULT_USER_ID,
    shopId: null,
    mode: "MULTIPLE",
    systemType: null,
    stake: 5000,
    remainingStake: 5000,
    stakePerCombo: 5000,
    totalOdds: 3.42,
    bonusPercent: 5,
    bonusAmount: 855,
    potentialPayout: 17955,
    cut1Eligible: false,
    cut1Payout: 0,
    cashoutValue: 0,
    settledPayout: 17955,
    usedBonusWallet: false,
    status: "WON",
    createdAt: new Date(Date.now() - 7200000).toISOString(),
    settledAt: new Date(Date.now() - 1800000).toISOString(),
    legs: sampleLegs.map((l) => ({ ...l, status: "WON" })),
  };

  adsgamonStore.bets.push(openBet, wonBet);
}

export function startAdSGamOnWorkers() {
  if (workersStarted) return;
  workersStarted = true;

  // Initial sync
  syncSportsbookMatches(true)
    .then(() => ensureSeededSampleBets())
    .catch((e) => console.warn("AdSGamOn initial sync:", e?.message || e));

  refreshVirtualSportsRound();

  // Live in-play odds tick & settlement worker every 12 seconds
  setInterval(() => {
    tickLiveInPlayOdds();
    refreshVirtualSportsRound();
  }, 12000);

  // Daily 00:00 UTC & periodic fixture refresh check (every 60s)
  setInterval(() => {
    const todayUtc = new Date().toISOString().slice(0, 10);
    if (adsgamonStore.dailySyncAt !== todayUtc) {
      adsgamonStore.dailySyncAt = todayUtc;
      syncSportsbookMatches(true).catch(() => {});
    }
  }, 60000);
}

export function createAdSGamOnRouter({ adminSessionToken, adminPassword }) {
  const router = express.Router();
  startAdSGamOnWorkers();

  function requireAdSGamOnAdmin(req, res, next) {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : String(req.headers["x-admin-token"] || "").trim();
    if (token && token === adminSessionToken) {
      return next();
    }
    return res.status(401).json({ error: "Admin authorization required for risk/gateway changes." });
  }

  function buildMaskedGatewayState() {
    const g = adsgamonStore.gatewayConfig;
    return {
      ODDS_API_KEY: { configured: Boolean(g.ODDS_API_KEY), masked: maskSecret(g.ODDS_API_KEY) },
      SPORTMONKS_TOKEN: { configured: Boolean(g.SPORTMONKS_TOKEN), masked: maskSecret(g.SPORTMONKS_TOKEN) },
      PAYSTACK_SECRET_KEY: { configured: Boolean(g.PAYSTACK_SECRET_KEY), masked: maskSecret(g.PAYSTACK_SECRET_KEY) },
      FLUTTERWAVE_SECRET_KEY: { configured: Boolean(g.FLUTTERWAVE_SECRET_KEY), masked: maskSecret(g.FLUTTERWAVE_SECRET_KEY) },
      CRYPTO_WEBHOOK_SECRET: { configured: Boolean(g.CRYPTO_WEBHOOK_SECRET), masked: maskSecret(g.CRYPTO_WEBHOOK_SECRET) },
    };
  }

  // 1. BOOTSTRAP ENTIRE ECOSYSTEM STATE
  router.get("/bootstrap", async (req, res) => {
    await syncSportsbookMatches(false);
    ensureSeededSampleBets();
    const matchesById = new Map(adsgamonStore.matches.map((m) => [m.id, m]));
    for (const b of adsgamonStore.bets) {
      if (b.status === "OPEN" || b.status === "PARTIAL_CASHOUT") {
        b.cashoutValue = computeCashoutOffer(b, matchesById);
      }
    }

    const userId = String(req.query.userId || DEFAULT_USER_ID);
    const user = adsgamonStore.users[userId] || adsgamonStore.users[DEFAULT_USER_ID];
    const wallet = getWallet(user.id);

    res.json({
      user,
      wallet,
      matches: adsgamonStore.matches,
      matchesLastSyncAt: adsgamonStore.matchesLastSyncAt,
      bets: adsgamonStore.bets,
      transactions: adsgamonStore.transactions.slice(0, 60),
      coupons: adsgamonStore.coupons,
      jackpotPools: adsgamonStore.jackpotPools,
      jackpotEntries: adsgamonStore.jackpotEntries.slice(0, 15),
      virtuals: refreshVirtualSportsRound(),
      instantGamesHistory: adsgamonStore.instantGamesHistory.slice(0, 15),
      shop: adsgamonStore.shop,
      agent: adsgamonStore.agent,
      riskConfig: adsgamonStore.riskConfig,
      riskAlerts: adsgamonStore.riskAlerts,
      withdrawalRequests: adsgamonStore.withdrawalRequests,
      gateways: buildMaskedGatewayState(),
      featuredBookingCodes: Object.values(adsgamonStore.bookingCodes).slice(0, 6),
    });
  });

  // Admin unlock inside AdSGamOn Workspace
  router.post("/admin/unlock", (req, res) => {
    const { passcode } = req.body || {};
    if (passcode && passcode === adminPassword) {
      return res.json({ success: true, token: adminSessionToken });
    }
    return res.status(401).json({ error: "Invalid administrator passcode." });
  });

  // 2. LIVE MATCHES & ODDS SYNC
  router.get("/matches", async (req, res) => {
    const force = req.query.force === "true";
    const result = await syncSportsbookMatches(force);
    res.json(result);
  });

  router.post("/matches/sync", async (_req, res) => {
    const result = await syncSportsbookMatches(true);
    res.json({ success: true, count: result.matches.length, matches: result.matches });
  });

  // 3. BET QUOTE & PLACEMENT (PLAYER OR SHOP POS)
  router.post("/bets/quote", (req, res) => {
    const { legs, mode, systemType, stake } = req.body || {};
    const summary = calculateBetSummary({
      legs: Array.isArray(legs) ? legs : [],
      mode: mode || "MULTIPLE",
      systemType: systemType || "Yankee",
      stake: Number(stake || 0),
    });
    res.json(summary);
  });

  router.post("/bets/place", (req, res) => {
    const {
      userId = DEFAULT_USER_ID,
      legs = [],
      mode = "MULTIPLE",
      systemType = null,
      stake = 0,
      useBonusWallet = false,
      acceptOddsChanges = true,
      shopId = null,
    } = req.body || {};

    if (!Array.isArray(legs) || legs.length === 0) {
      return res.status(400).json({ error: "BetSlip is empty. Add at least 1 selection." });
    }
    if (legs.length > 40) {
      return res.status(400).json({ error: "Maximum 40 selections allowed per ticket." });
    }

    const numStake = Number(stake);
    if (!Number.isFinite(numStake) || numStake < 50) {
      return res.status(400).json({ error: "Minimum stake is ₦50." });
    }
    if (numStake > adsgamonStore.riskConfig.maxStakePerBet) {
      return res.status(400).json({
        error: `Stake exceeds max limit of ₦${adsgamonStore.riskConfig.maxStakePerBet.toLocaleString()}.`,
      });
    }

    const matchesById = new Map(adsgamonStore.matches.map((m) => [m.id, m]));
    const normalizedLegs = [];

    for (const leg of legs) {
      const m = matchesById.get(leg.matchId);
      if (m && m.isSuspended) {
        return res.status(409).json({
          error: `Market suspended for ${m.homeTeam} vs ${m.awayTeam}. Remove suspended leg to place bet.`,
        });
      }
      let currentOdds = Number(leg.odds);
      if (m) {
        const mk = m.markets.find((mkItem) => mkItem.marketKey === leg.marketKey);
        if (mk?.suspended) {
          return res.status(409).json({ error: `${mk.label} is temporarily suspended.` });
        }
        const sel = mk?.selections.find((s) => s.key === leg.selectionKey);
        if (sel) {
          if (!acceptOddsChanges && Math.abs(sel.odds - currentOdds) > 0.01) {
            return res.status(409).json({
              error: `Odds changed for ${leg.selectionName} (${currentOdds} -> ${sel.odds}). Enable Accept Odds Changes or refresh.`,
            });
          }
          currentOdds = sel.odds;
        }
      }
      normalizedLegs.push({
        matchId: leg.matchId,
        matchName: leg.matchName || (m ? `${m.homeTeam} vs ${m.awayTeam}` : "Fixture"),
        league: leg.league || m?.league || "Sportsbook",
        marketKey: leg.marketKey,
        selectionKey: leg.selectionKey,
        selectionName: leg.selectionName,
        odds: currentOdds,
        isBanker: Boolean(leg.isBanker),
        status: "OPEN",
      });
    }

    const quote = calculateBetSummary({
      legs: normalizedLegs,
      mode,
      systemType,
      stake: numStake,
    });

    const wallet = getWallet(userId);
    const totalCost = quote.totalStake;

    try {
      if (!shopId) {
        recordWalletTransaction({
          userId,
          type: "BET_STAKE",
          walletBucket: useBonusWallet ? "BONUS" : "MAIN",
          delta: -totalCost,
          gateway: "INTERNAL",
          metadata: { mode, legsCount: normalizedLegs.length },
        });
        // Progress wagering rollover if bonus active and qualifying >= 3.00 odds
        if (wallet.rolloverTarget > wallet.rolloverProgress && quote.totalOdds >= 3.0) {
          wallet.rolloverProgress = Math.min(
            wallet.rolloverTarget,
            Number((wallet.rolloverProgress + totalCost).toFixed(2))
          );
          if (wallet.rolloverProgress >= wallet.rolloverTarget && wallet.bonusBalance > 0) {
            const unlocked = wallet.bonusBalance;
            recordWalletTransaction({
              userId,
              type: "BONUS_CONVERT",
              walletBucket: "BONUS",
              delta: -unlocked,
              metadata: { reason: "Rollover Completed" },
            });
            recordWalletTransaction({
              userId,
              type: "BONUS_CONVERT",
              walletBucket: "MAIN",
              delta: unlocked,
              metadata: { reason: "Converted Bonus to Cash" },
            });
            wallet.welcomeBonusStatus = "COMPLETED";
          }
        }
        // Award AdSCoin Loyalty points (1 pt per ₦100 staked)
        const earnedCoins = Math.max(1, Math.floor(totalCost / 100));
        recordWalletTransaction({
          userId,
          type: "LOYALTY_REDEEM",
          walletBucket: "ADSCOIN",
          delta: earnedCoins,
          metadata: { reason: "Bet Stake Loyalty Reward" },
        });
      } else {
        // Shop POS Cash Drawer Inflow
        adsgamonStore.shop.drawerBalance = Number((adsgamonStore.shop.drawerBalance + totalCost).toFixed(2));
        adsgamonStore.shop.cashInTotal = Number((adsgamonStore.shop.cashInTotal + totalCost).toFixed(2));
        adsgamonStore.shop.ticketsIssued += 1;
      }

      // Agent turnover & commission tracking
      adsgamonStore.agent.turnoverTotal = Number((adsgamonStore.agent.turnoverTotal + totalCost).toFixed(2));
      adsgamonStore.agent.pendingCommission = Number(
        (adsgamonStore.agent.pendingCommission + totalCost * adsgamonStore.agent.turnoverCommissionRate).toFixed(2)
      );

      const ticketCode = `ADG-TKT-${Math.floor(10000 + Math.random() * 89999)}`;
      const bet = {
        id: `bet_${crypto.randomBytes(6).toString("hex")}`,
        ticketCode,
        userId,
        shopId,
        mode,
        systemType: mode === "SYSTEM" ? systemType : null,
        stake: totalCost,
        remainingStake: totalCost,
        stakePerCombo: quote.stakePerCombo,
        totalOdds: quote.totalOdds,
        bonusPercent: quote.bonusPercent,
        bonusAmount: quote.bonusAmount,
        potentialPayout: quote.potentialPayout,
        cut1Eligible: quote.cut1Eligible,
        cut1Payout: quote.cut1Payout,
        cashoutValue: 0,
        settledPayout: 0,
        usedBonusWallet: Boolean(useBonusWallet),
        status: "OPEN",
        createdAt: new Date().toISOString(),
        settledAt: null,
        legs: normalizedLegs,
      };
      bet.cashoutValue = computeCashoutOffer(bet, matchesById);

      adsgamonStore.bets.unshift(bet);

      // Risk exposure alert trigger if high payout
      if (bet.potentialPayout >= 5000000) {
        adsgamonStore.riskAlerts.unshift({
          id: `rsk_${crypto.randomBytes(3).toString("hex")}`,
          severity: "HIGH",
          title: `High Payout Ticket ${ticketCode}`,
          detail: `Potential liability ₦${bet.potentialPayout.toLocaleString()} across ${bet.legs.length} legs.`,
          createdAt: new Date().toISOString(),
          acknowledged: false,
        });
      }

      return res.json({ success: true, bet, wallet: getWallet(userId), shop: adsgamonStore.shop });
    } catch (err) {
      return res.status(400).json({ error: err.message || "Failed to place bet." });
    }
  });

  // 4. CASHOUT (FULL OR PARTIAL SLIDER), EDIT BET, REBET
  router.post("/bets/:id/cashout", (req, res) => {
    const bet = adsgamonStore.bets.find((b) => b.id === req.params.id);
    if (!bet) return res.status(404).json({ error: "Ticket not found." });
    if (!["OPEN", "PARTIAL_CASHOUT"].includes(bet.status)) {
      return res.status(400).json({ error: "Ticket is already settled." });
    }

    const matchesById = new Map(adsgamonStore.matches.map((m) => [m.id, m]));
    const fullOffer = computeCashoutOffer(bet, matchesById);
    if (fullOffer <= 0) {
      return res.status(400).json({ error: "Cashout currently unavailable for this ticket." });
    }

    const fraction = Math.min(1, Math.max(0.1, Number(req.body?.fraction || 1)));
    const payout = Number((fullOffer * fraction).toFixed(2));
    const isFull = fraction >= 0.99;

    const { wallet, tx } = recordWalletTransaction({
      userId: bet.userId || DEFAULT_USER_ID,
      type: "CASHOUT",
      walletBucket: "MAIN",
      delta: payout,
      gateway: "INTERNAL",
      metadata: { ticketCode: bet.ticketCode, fraction, isFull },
    });

    if (isFull) {
      bet.status = "CASHOUT";
      bet.settledPayout = Number((bet.settledPayout + payout).toFixed(2));
      bet.remainingStake = 0;
      bet.cashoutValue = 0;
      bet.settledAt = new Date().toISOString();
    } else {
      bet.status = "PARTIAL_CASHOUT";
      bet.settledPayout = Number((bet.settledPayout + payout).toFixed(2));
      bet.remainingStake = Number((bet.remainingStake * (1 - fraction)).toFixed(2));
      bet.potentialPayout = Number((bet.potentialPayout * (1 - fraction)).toFixed(2));
      bet.cashoutValue = computeCashoutOffer(bet, matchesById);
    }

    res.json({ success: true, payout, bet, wallet, tx });
  });

  router.post("/bets/:id/edit", (req, res) => {
    const bet = adsgamonStore.bets.find((b) => b.id === req.params.id);
    if (!bet) return res.status(404).json({ error: "Ticket not found." });
    if (bet.status !== "OPEN") {
      return res.status(400).json({ error: "Only open tickets can be edited." });
    }

    const { legs } = req.body || {};
    if (!Array.isArray(legs) || legs.length === 0) {
      return res.status(400).json({ error: "Edited ticket must keep at least 1 leg." });
    }

    const matchesById = new Map(adsgamonStore.matches.map((m) => [m.id, m]));
    const cashoutEquity = computeCashoutOffer(bet, matchesById) || bet.remainingStake;
    const quote = calculateBetSummary({
      legs,
      mode: bet.mode,
      systemType: bet.systemType,
      stake: cashoutEquity,
    });

    bet.legs = legs.map((l) => ({ ...l, status: l.status || "OPEN" }));
    bet.remainingStake = cashoutEquity;
    bet.totalOdds = quote.totalOdds;
    bet.bonusPercent = quote.bonusPercent;
    bet.bonusAmount = quote.bonusAmount;
    bet.potentialPayout = quote.potentialPayout;
    bet.cut1Eligible = quote.cut1Eligible;
    bet.cut1Payout = quote.cut1Payout;
    bet.cashoutValue = computeCashoutOffer(bet, matchesById);

    res.json({ success: true, bet });
  });

  // 5. BOOKING CODE SYSTEM (ADG-XXXXX)
  router.post("/booking-codes", (req, res) => {
    const { legs = [], mode = "MULTIPLE" } = req.body || {};
    if (!Array.isArray(legs) || legs.length === 0) {
      return res.status(400).json({ error: "Add selections before generating a Booking Code." });
    }
    const suffix = crypto.randomBytes(3).toString("hex").toUpperCase().slice(0, 5);
    const code = `ADG-${suffix}`;
    const totalOdds = Number(legs.reduce((acc, l) => acc * Number(l.odds || 1), 1).toFixed(2));
    const entry = {
      code,
      mode,
      totalOdds,
      usesCount: 1,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 86400000 * 3).toISOString(),
      legs,
    };
    adsgamonStore.bookingCodes[code] = entry;
    res.json({ success: true, bookingCode: entry });
  });

  router.get("/booking-codes/:code", (req, res) => {
    const code = String(req.params.code || "").trim().toUpperCase();
    const found = adsgamonStore.bookingCodes[code];
    if (!found) {
      return res.status(404).json({ error: `Booking code '${code}' not found or expired.` });
    }
    found.usesCount += 1;
    res.json({ success: true, bookingCode: found });
  });

  // 6. WALLET, GATEWAYS & 3 BONUS ACTIVATION TRIGGERS
  router.post("/wallet/deposit", (req, res) => {
    const { userId = DEFAULT_USER_ID, amount = 0, gateway = "PAYSTACK", couponCode = "" } = req.body || {};
    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount < 100) {
      return res.status(400).json({ error: "Minimum deposit is ₦100." });
    }

    const { wallet, tx } = recordWalletTransaction({
      userId,
      type: "DEPOSIT",
      walletBucket: "MAIN",
      delta: numAmount,
      gateway,
      metadata: { channel: gateway, couponApplied: couponCode || null },
    });

    let bonusGranted = 0;
    const cleanCode = String(couponCode || "").trim().toUpperCase();
    if (cleanCode) {
      const cp = adsgamonStore.coupons.find((c) => c.code === cleanCode && c.active);
      if (cp && numAmount >= cp.minDeposit && cp.usageCount < cp.maxUsage) {
        bonusGranted =
          cp.discountType === "BONUS_MATCH"
            ? Math.min(150000, Number(((numAmount * cp.value) / 100).toFixed(2)))
            : Number(cp.value);
        cp.usageCount += 1;
        recordWalletTransaction({
          userId,
          type: "BONUS_CREDIT",
          walletBucket: "BONUS",
          delta: bonusGranted,
          gateway: "INTERNAL",
          metadata: { trigger: "FUND_AND_COUPON", coupon: cp.code },
        });
        wallet.rolloverTarget += bonusGranted * cp.rolloverMult;
        wallet.welcomeBonusStatus = "ACTIVE_ROLLOVER";
      }
    } else if (wallet.welcomeBonusStatus === "ELIGIBLE" && numAmount >= 1000) {
      // Trigger 1: Activate by Funding (200% Welcome Match up to ₦100,000)
      bonusGranted = Math.min(100000, numAmount * 2);
      recordWalletTransaction({
        userId,
        type: "BONUS_CREDIT",
        walletBucket: "BONUS",
        delta: bonusGranted,
        gateway: "INTERNAL",
        metadata: { trigger: "ACTIVATE_BY_FUNDING_200PCT" },
      });
      wallet.rolloverTarget += bonusGranted * 5;
      wallet.welcomeBonusStatus = "ACTIVE_ROLLOVER";
    }

    res.json({ success: true, bonusGranted, wallet, tx });
  });

  router.post("/wallet/withdraw", (req, res) => {
    const { userId = DEFAULT_USER_ID, amount = 0, gateway = "BANK_USSD", destination = "" } = req.body || {};
    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount < 500) {
      return res.status(400).json({ error: "Minimum withdrawal is ₦500." });
    }
    if (!destination.trim()) {
      return res.status(400).json({ error: "Provide bank account or USDT wallet destination." });
    }

    try {
      const { wallet, tx } = recordWalletTransaction({
        userId,
        type: "WITHDRAWAL",
        walletBucket: "MAIN",
        delta: -numAmount,
        gateway,
        metadata: { destination: destination.trim(), status: "PENDING_APPROVAL" },
      });

      const reqItem = {
        id: `wd_${crypto.randomBytes(4).toString("hex")}`,
        reference: tx.reference,
        userId,
        userName: adsgamonStore.users[userId]?.fullName || "AdSGamOn Player",
        amount: numAmount,
        gateway,
        destination: destination.trim(),
        status: "PENDING",
        createdAt: new Date().toISOString(),
      };
      adsgamonStore.withdrawalRequests.unshift(reqItem);

      res.json({ success: true, withdrawal: reqItem, wallet, tx });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post("/wallet/activate-bonus", (req, res) => {
    const { userId = DEFAULT_USER_ID, trigger, code = "" } = req.body || {};
    const wallet = getWallet(userId);
    const cleanCode = String(code || "").trim().toUpperCase();

    if (trigger === "COUPON") {
      const cp = adsgamonStore.coupons.find((c) => c.code === cleanCode && c.active);
      if (!cp) return res.status(404).json({ error: `Promo coupon '${cleanCode}' is invalid or expired.` });
      if (cp.usageCount >= cp.maxUsage) return res.status(400).json({ error: "Coupon usage cap reached." });
      const reward = cp.discountType === "BONUS_MATCH" ? 5000 : Number(cp.value);
      cp.usageCount += 1;
      recordWalletTransaction({
        userId,
        type: "BONUS_CREDIT",
        walletBucket: "BONUS",
        delta: reward,
        metadata: { trigger: "PROMO_COUPON", coupon: cp.code },
      });
      wallet.rolloverTarget += reward * cp.rolloverMult;
      wallet.welcomeBonusStatus = "ACTIVE_ROLLOVER";
      return res.json({ success: true, reward, message: `Coupon ${cp.code} activated (+₦${reward.toLocaleString()} Bonus)!`, wallet });
    }

    if (trigger === "REFERRAL") {
      if (!cleanCode || cleanCode.length < 4) {
        return res.status(400).json({ error: "Enter a valid referral code (e.g. ADG-FRIEND)." });
      }
      const reward = 3500;
      recordWalletTransaction({
        userId,
        type: "BONUS_CREDIT",
        walletBucket: "BONUS",
        delta: reward,
        metadata: { trigger: "REFERRAL_BONUS", referralCode: cleanCode },
      });
      recordWalletTransaction({
        userId,
        type: "LOYALTY_REDEEM",
        walletBucket: "ADSCOIN",
        delta: 250,
        metadata: { trigger: "REFERRAL_COINS" },
      });
      wallet.rolloverTarget += reward * 3;
      return res.json({ success: true, reward, message: `Referral bonus unlocked (+₦3,500 & +250 AdSCoins)!`, wallet });
    }

    return res.status(400).json({ error: "Unsupported bonus trigger." });
  });

  // 7. DAILY CHECK-IN SPIN WHEEL & ADSCOIN LOYALTY
  router.post("/loyalty/daily-checkin", (req, res) => {
    const { userId = DEFAULT_USER_ID } = req.body || {};
    const user = adsgamonStore.users[userId] || adsgamonStore.users[DEFAULT_USER_ID];
    const prizes = [
      { label: "+150 AdSCoins", bucket: "ADSCOIN", amount: 150 },
      { label: "₦500 Free Bet", bucket: "BONUS", amount: 500 },
      { label: "+300 AdSCoins", bucket: "ADSCOIN", amount: 300 },
      { label: "₦1,000 Bonus", bucket: "BONUS", amount: 1000 },
      { label: "₦250 Cashback", bucket: "MAIN", amount: 250 },
      { label: "+500 AdSCoins", bucket: "ADSCOIN", amount: 500 },
    ];
    const selected = prizes[Math.floor(Math.random() * prizes.length)];
    user.checkInStreak = (user.checkInStreak || 0) + 1;
    user.lastCheckInAt = new Date().toISOString();

    const { wallet } = recordWalletTransaction({
      userId: user.id,
      type: "LOYALTY_REDEEM",
      walletBucket: selected.bucket,
      delta: selected.amount,
      metadata: { wheelPrize: selected.label, streak: user.checkInStreak },
    });

    res.json({ success: true, prize: selected, streak: user.checkInStreak, wallet });
  });

  router.post("/loyalty/redeem", (req, res) => {
    const { userId = DEFAULT_USER_ID, coins = 500, targetBucket = "BONUS" } = req.body || {};
    const coinAmount = Math.max(100, Math.round(Number(coins)));
    const cashEquivalent = targetBucket === "MAIN" ? coinAmount * 0.5 : coinAmount * 1.2;

    try {
      recordWalletTransaction({
        userId,
        type: "LOYALTY_REDEEM",
        walletBucket: "ADSCOIN",
        delta: -coinAmount,
        metadata: { redeemedTo: targetBucket },
      });
      const { wallet } = recordWalletTransaction({
        userId,
        type: "LOYALTY_REDEEM",
        walletBucket: targetBucket === "MAIN" ? "MAIN" : "BONUS",
        delta: cashEquivalent,
        metadata: { fromCoins: coinAmount },
      });
      res.json({ success: true, credited: cashEquivalent, wallet });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // 8. VIRTUAL SPORTS (3-MIN ROUND TIMER & INSTANT RNG)
  router.get("/virtuals", (_req, res) => {
    res.json(refreshVirtualSportsRound());
  });

  router.post("/virtuals/bet", (req, res) => {
    const { userId = DEFAULT_USER_ID, matchId, pick, odds = 1.85, stake = 500 } = req.body || {};
    const numStake = Number(stake);
    if (!Number.isFinite(numStake) || numStake < 50) {
      return res.status(400).json({ error: "Minimum virtual stake is ₦50." });
    }

    try {
      recordWalletTransaction({
        userId,
        type: "BET_STAKE",
        walletBucket: "MAIN",
        delta: -numStake,
        metadata: { vertical: "VIRTUAL_SPORTS", matchId, pick },
      });

      const h = Math.floor(Math.random() * 4);
      const a = Math.floor(Math.random() * 4);
      const resultCode = h > a ? "1" : h === a ? "X" : "2";
      const won =
        pick === resultCode ||
        (pick === "OV2.5" && h + a > 2) ||
        (pick === "GG" && h > 0 && a > 0);
      const payout = won ? Number((numStake * Number(odds)).toFixed(2)) : 0;

      if (payout > 0) {
        recordWalletTransaction({
          userId,
          type: "BET_PAYOUT",
          walletBucket: "MAIN",
          delta: payout,
          metadata: { vertical: "VIRTUAL_SPORTS", score: `${h}-${a}` },
        });
      }

      res.json({
        success: true,
        settled: { matchId, score: `${h} - ${a}`, resultCode, won, payout },
        wallet: getWallet(userId),
      });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // 9. PROVABLY FAIR CRASH & INSTANT GAMES HUB
  router.post("/games/crash/play", (req, res) => {
    const { userId = DEFAULT_USER_ID, stake = 500, autoCashout = 2.0 } = req.body || {};
    const numStake = Number(stake);
    const targetMult = Math.max(1.05, Number(autoCashout));
    if (!Number.isFinite(numStake) || numStake < 50) {
      return res.status(400).json({ error: "Minimum Crash stake is ₦50." });
    }

    try {
      recordWalletTransaction({
        userId,
        type: "BET_STAKE",
        walletBucket: "MAIN",
        delta: -numStake,
        metadata: { game: "AVIATOR_CRASH", targetMult },
      });

      const serverSeed = crypto.randomBytes(16).toString("hex");
      const hash = crypto.createHash("sha256").update(serverSeed).digest("hex");
      const rInt = parseInt(hash.slice(0, 8), 16);
      // Heavy-tail Aviator crash distribution with 4% house edge
      const rawCrash = Math.max(1.0, (0.96 * 0xffffffff) / Math.max(1, rInt));
      const crashPoint = Number(Math.min(25.0, rawCrash).toFixed(2));
      const won = crashPoint >= targetMult;
      const payout = won ? Number((numStake * targetMult).toFixed(2)) : 0;

      if (payout > 0) {
        recordWalletTransaction({
          userId,
          type: "BET_PAYOUT",
          walletBucket: "MAIN",
          delta: payout,
          metadata: { game: "AVIATOR_CRASH", crashPoint, targetMult },
        });
      }

      const roundRecord = {
        id: `gm_${crypto.randomBytes(4).toString("hex")}`,
        game: "Aviator Crash",
        stake: numStake,
        target: `${targetMult}x`,
        outcome: `${crashPoint}x`,
        won,
        payout,
        provableHash: hash,
        createdAt: new Date().toISOString(),
      };
      adsgamonStore.instantGamesHistory.unshift(roundRecord);

      res.json({ success: true, round: roundRecord, crashPoint, wallet: getWallet(userId) });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post("/games/spin/play", (req, res) => {
    const { userId = DEFAULT_USER_ID, stake = 200, pickColor = "YELLOW" } = req.body || {};
    const numStake = Number(stake);
    if (!Number.isFinite(numStake) || numStake < 50) {
      return res.status(400).json({ error: "Minimum Spin stake is ₦50." });
    }

    try {
      recordWalletTransaction({
        userId,
        type: "BET_STAKE",
        walletBucket: "MAIN",
        delta: -numStake,
        metadata: { game: "COLOR_SPIN", pickColor },
      });

      const seed = crypto.randomBytes(16).toString("hex");
      const hash = crypto.createHash("sha256").update(seed).digest("hex");
      const slot = parseInt(hash.slice(0, 4), 16) % 10;
      const landed = slot === 0 ? "GOLD_JACKPOT" : slot % 2 === 0 ? "BLUE" : "YELLOW";
      const mult = landed === "GOLD_JACKPOT" ? 8.0 : 1.92;
      const won = pickColor === landed || (pickColor === "GOLD" && landed === "GOLD_JACKPOT");
      const payout = won ? Number((numStake * mult).toFixed(2)) : 0;

      if (payout > 0) {
        recordWalletTransaction({
          userId,
          type: "BET_PAYOUT",
          walletBucket: "MAIN",
          delta: payout,
          metadata: { game: "COLOR_SPIN", landed },
        });
      }

      const roundRecord = {
        id: `gm_${crypto.randomBytes(4).toString("hex")}`,
        game: "Color & Number Spin",
        stake: numStake,
        target: pickColor,
        outcome: `${landed} (#${slot})`,
        won,
        payout,
        provableHash: hash,
        createdAt: new Date().toISOString(),
      };
      adsgamonStore.instantGamesHistory.unshift(roundRecord);
      res.json({ success: true, round: roundRecord, wallet: getWallet(userId) });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post("/games/penalty/play", (req, res) => {
    const { userId = DEFAULT_USER_ID, stake = 300, zone = "TOP_LEFT" } = req.body || {};
    const numStake = Number(stake);
    if (!Number.isFinite(numStake) || numStake < 50) {
      return res.status(400).json({ error: "Minimum Penalty stake is ₦50." });
    }

    try {
      recordWalletTransaction({
        userId,
        type: "BET_STAKE",
        walletBucket: "MAIN",
        delta: -numStake,
        metadata: { game: "PENALTY_SHOOTOUT", zone },
      });

      const zones = ["TOP_LEFT", "TOP_RIGHT", "CENTER", "BOTTOM_LEFT", "BOTTOM_RIGHT"];
      const seed = crypto.randomBytes(16).toString("hex");
      const hash = crypto.createHash("sha256").update(seed).digest("hex");
      const keeperDive = zones[parseInt(hash.slice(0, 4), 16) % zones.length];
      const won = keeperDive !== zone;
      const payout = won ? Number((numStake * 1.24).toFixed(2)) : 0;

      if (payout > 0) {
        recordWalletTransaction({
          userId,
          type: "BET_PAYOUT",
          walletBucket: "MAIN",
          delta: payout,
          metadata: { game: "PENALTY_SHOOTOUT", keeperDive },
        });
      }

      const roundRecord = {
        id: `gm_${crypto.randomBytes(4).toString("hex")}`,
        game: "Penalty Shootout",
        stake: numStake,
        target: zone,
        outcome: won ? `GOAL (Keeper dived ${keeperDive})` : `SAVED at ${keeperDive}`,
        won,
        payout,
        provableHash: hash,
        createdAt: new Date().toISOString(),
      };
      adsgamonStore.instantGamesHistory.unshift(roundRecord);
      res.json({ success: true, round: roundRecord, wallet: getWallet(userId) });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // 10. SUPER JACKPOT & WEEKLY 1X2 POOLS
  router.post("/jackpot/submit", (req, res) => {
    const { userId = DEFAULT_USER_ID, poolId, picks } = req.body || {};
    const pool = adsgamonStore.jackpotPools.find((p) => p.id === poolId);
    if (!pool) return res.status(404).json({ error: "Jackpot pool not found." });
    if (!picks || Object.keys(picks).length < pool.fixtures.length) {
      return res.status(400).json({ error: `Select 1, X, or 2 for all ${pool.fixtures.length} matches.` });
    }

    try {
      const { wallet } = recordWalletTransaction({
        userId,
        type: "BET_STAKE",
        walletBucket: "MAIN",
        delta: -pool.entryFee,
        metadata: { poolId, poolName: pool.name },
      });
      pool.entriesCount += 1;
      const entry = {
        id: `jp_ent_${crypto.randomBytes(4).toString("hex")}`,
        poolId,
        poolName: pool.name,
        picksCount: Object.keys(picks).length,
        entryFee: pool.entryFee,
        status: "ACTIVE",
        createdAt: new Date().toISOString(),
      };
      adsgamonStore.jackpotEntries.unshift(entry);
      res.json({ success: true, entry, pool, wallet });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // 11. SHOP MODE POS TERMINAL
  router.post("/shop/validate-ticket", (req, res) => {
    const ticketCode = String(req.body?.ticketCode || "").trim().toUpperCase();
    const ticket = adsgamonStore.bets.find((b) => b.ticketCode === ticketCode);
    if (!ticket) {
      return res.status(404).json({ error: `Thermal ticket '${ticketCode}' not found.` });
    }
    res.json({ success: true, ticket });
  });

  router.post("/shop/payout-ticket", (req, res) => {
    const ticketCode = String(req.body?.ticketCode || "").trim().toUpperCase();
    const ticket = adsgamonStore.bets.find((b) => b.ticketCode === ticketCode);
    if (!ticket) return res.status(404).json({ error: "Ticket not found." });
    if (!["WON", "CUT1_WON"].includes(ticket.status)) {
      return res.status(400).json({ error: `Ticket status is ${ticket.status} — not eligible for cash payout.` });
    }
    if (ticket.shopPaidOut) {
      return res.status(400).json({ error: "Ticket has already been paid out at shop counter." });
    }

    const payout = Number(ticket.settledPayout || 0);
    ticket.shopPaidOut = true;
    adsgamonStore.shop.payoutsTotal = Number((adsgamonStore.shop.payoutsTotal + payout).toFixed(2));
    adsgamonStore.shop.drawerBalance = Number(Math.max(0, adsgamonStore.shop.drawerBalance - payout).toFixed(2));

    res.json({ success: true, payout, ticket, shop: adsgamonStore.shop });
  });

  router.post("/shop/reconcile-shift", (req, res) => {
    const countedCash = Number(req.body?.countedCash || adsgamonStore.shop.drawerBalance);
    const variance = Number((countedCash - adsgamonStore.shop.drawerBalance).toFixed(2));
    const report = {
      id: `shf_${crypto.randomBytes(3).toString("hex")}`,
      shopCode: adsgamonStore.shop.shopCode,
      expectedDrawer: adsgamonStore.shop.drawerBalance,
      countedCash,
      variance,
      ticketsIssued: adsgamonStore.shop.ticketsIssued,
      closedAt: new Date().toISOString(),
    };
    adsgamonStore.shop.reconciliations.unshift(report);
    res.json({ success: true, report, shop: adsgamonStore.shop });
  });

  // 12. AGENT NETWORK PLATFORM
  router.post("/agent/fund", (req, res) => {
    const amount = Number(req.body?.amount || 0);
    if (!Number.isFinite(amount) || amount < 1000) {
      return res.status(400).json({ error: "Minimum agent wallet top-up is ₦1,000." });
    }
    adsgamonStore.agent.walletBalance = Number((adsgamonStore.agent.walletBalance + amount).toFixed(2));
    res.json({ success: true, agent: adsgamonStore.agent });
  });

  router.post("/agent/customer-tx", (req, res) => {
    const { customerRef = "PLR-NEW", type = "CASH_IN", amount = 0 } = req.body || {};
    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount < 100) {
      return res.status(400).json({ error: "Minimum customer transaction is ₦100." });
    }
    if (type === "CASH_IN" && adsgamonStore.agent.walletBalance < numAmount) {
      return res.status(400).json({ error: "Insufficient Agent float balance." });
    }

    if (type === "CASH_IN") {
      adsgamonStore.agent.walletBalance = Number((adsgamonStore.agent.walletBalance - numAmount).toFixed(2));
      adsgamonStore.agent.turnoverTotal += numAmount;
      adsgamonStore.agent.pendingCommission = Number(
        (adsgamonStore.agent.pendingCommission + numAmount * 0.02).toFixed(2)
      );
    } else {
      adsgamonStore.agent.walletBalance = Number((adsgamonStore.agent.walletBalance + numAmount).toFixed(2));
    }

    adsgamonStore.agent.customerLogs.unshift({
      id: `cl_${crypto.randomBytes(3).toString("hex")}`,
      customerRef: String(customerRef).trim(),
      type,
      amount: numAmount,
      timestamp: new Date().toISOString(),
    });
    res.json({ success: true, agent: adsgamonStore.agent });
  });

  router.post("/agent/sub-agents", (req, res) => {
    const { name = "", location = "" } = req.body || {};
    if (!name.trim() || !location.trim()) {
      return res.status(400).json({ error: "Sub-agent name and city/location are required." });
    }
    const sub = {
      id: `sub_${crypto.randomBytes(3).toString("hex")}`,
      code: `SUB-ADG-${Math.floor(300 + Math.random() * 699)}`,
      name: name.trim(),
      location: location.trim(),
      turnover: 0,
      ggr: 0,
      status: "ACTIVE",
      commissionEarned: 0,
    };
    adsgamonStore.agent.subAgents.unshift(sub);
    res.json({ success: true, subAgent: sub, agent: adsgamonStore.agent });
  });

  router.get("/agent/statement.csv", (_req, res) => {
    const rows = [
      "Code,SubAgent,Location,Turnover,GGR,CommissionEarned,Status",
      ...adsgamonStore.agent.subAgents.map(
        (s) => `"${s.code}","${s.name}","${s.location}",${s.turnover},${s.ggr},${s.commissionEarned},"${s.status}"`
      ),
    ];
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="adsgamon_agent_statement_${Date.now()}.csv"`);
    res.send(rows.join("\n"));
  });

  // 13. ADMIN & RISK MANAGEMENT PLATFORM
  router.post("/admin/risk", requireAdSGamOnAdmin, (req, res) => {
    const { overroundPercent, maxStakePerBet, maxPayoutPerTicket, sandboxMode, autoSuspendOnGoal } = req.body || {};
    if (overroundPercent !== undefined) {
      adsgamonStore.riskConfig.overroundPercent = Math.min(15, Math.max(2, Number(overroundPercent)));
    }
    if (maxStakePerBet !== undefined) {
      adsgamonStore.riskConfig.maxStakePerBet = Math.max(1000, Number(maxStakePerBet));
    }
    if (maxPayoutPerTicket !== undefined) {
      adsgamonStore.riskConfig.maxPayoutPerTicket = Math.max(50000, Number(maxPayoutPerTicket));
    }
    if (typeof sandboxMode === "boolean") adsgamonStore.riskConfig.sandboxMode = sandboxMode;
    if (typeof autoSuspendOnGoal === "boolean") adsgamonStore.riskConfig.autoSuspendOnGoal = autoSuspendOnGoal;
    res.json({ success: true, riskConfig: adsgamonStore.riskConfig });
  });

  router.post("/admin/match-control", requireAdSGamOnAdmin, (req, res) => {
    const { matchId, isSuspended, isBoosted } = req.body || {};
    const m = adsgamonStore.matches.find((item) => item.id === matchId);
    if (!m) return res.status(404).json({ error: "Match not found." });

    if (typeof isSuspended === "boolean") {
      m.isSuspended = isSuspended;
      m.markets.forEach((mk) => {
        mk.suspended = isSuspended;
      });
    }
    if (typeof isBoosted === "boolean") {
      m.isBoosted = isBoosted;
      const m1x2 = m.markets.find((mk) => mk.marketKey === "1X2");
      if (m1x2) {
        m1x2.selections.forEach((sel) => {
          sel.odds = Number((isBoosted ? sel.odds * 1.1 : sel.odds / 1.1).toFixed(2));
          sel.trend = isBoosted ? "up" : "down";
        });
      }
    }
    res.json({ success: true, match: m });
  });

  router.post("/admin/settle-match", requireAdSGamOnAdmin, (req, res) => {
    const { matchId, homeScore, awayScore } = req.body || {};
    const m = adsgamonStore.matches.find((item) => item.id === matchId);
    if (!m) return res.status(404).json({ error: "Match not found." });

    m.homeScore = Number(homeScore ?? m.homeScore);
    m.awayScore = Number(awayScore ?? m.awayScore);
    m.status = "FINISHED";
    m.isSuspended = false;

    const settledCount = runAutoSettlementPass();
    res.json({ success: true, match: m, settledTickets: settledCount, bets: adsgamonStore.bets, wallet: getWallet(DEFAULT_USER_ID) });
  });

  router.post("/admin/coupons", requireAdSGamOnAdmin, (req, res) => {
    const { code, discountType = "FREE_BET", value = 2500, minDeposit = 0, rolloverMult = 3 } = req.body || {};
    const cleanCode = String(code || "").trim().toUpperCase();
    if (!cleanCode || cleanCode.length < 3) {
      return res.status(400).json({ error: "Coupon code must be at least 3 characters." });
    }
    const existing = adsgamonStore.coupons.find((c) => c.code === cleanCode);
    if (existing) {
      existing.active = !existing.active;
      return res.json({ success: true, coupon: existing, coupons: adsgamonStore.coupons });
    }
    const created = {
      id: `cp_${crypto.randomBytes(3).toString("hex")}`,
      code: cleanCode,
      discountType,
      value: Number(value),
      minDeposit: Number(minDeposit),
      rolloverMult: Number(rolloverMult),
      targetTier: "ALL",
      usageCount: 0,
      maxUsage: 2500,
      active: true,
      expiresAt: "2027-12-31T23:59:59.000Z",
    };
    adsgamonStore.coupons.unshift(created);
    res.json({ success: true, coupon: created, coupons: adsgamonStore.coupons });
  });

  router.post("/admin/gateways", requireAdSGamOnAdmin, (req, res) => {
    const allowed = [
      "ODDS_API_KEY",
      "SPORTMONKS_TOKEN",
      "PAYSTACK_SECRET_KEY",
      "FLUTTERWAVE_SECRET_KEY",
      "CRYPTO_WEBHOOK_SECRET",
    ];
    for (const key of allowed) {
      const val = req.body?.[key];
      if (typeof val === "string" && val.trim().length > 0 && !val.includes("****")) {
        adsgamonStore.gatewayConfig[key] = val.trim();
      }
    }
    res.json({ success: true, gateways: buildMaskedGatewayState() });
  });

  router.post("/admin/withdrawals/:id/decision", requireAdSGamOnAdmin, (req, res) => {
    const wd = adsgamonStore.withdrawalRequests.find((w) => w.id === req.params.id);
    if (!wd) return res.status(404).json({ error: "Withdrawal request not found." });
    const decision = req.body?.decision === "REJECT" ? "REJECTED" : "APPROVED";
    if (wd.status !== "PENDING") {
      return res.status(400).json({ error: "Withdrawal already processed." });
    }
    wd.status = decision;
    if (decision === "REJECTED") {
      recordWalletTransaction({
        userId: wd.userId || DEFAULT_USER_ID,
        type: "DEPOSIT",
        walletBucket: "MAIN",
        delta: wd.amount,
        gateway: "INTERNAL",
        metadata: { refundForWithdrawal: wd.reference },
      });
    }
    res.json({ success: true, withdrawal: wd, wallet: getWallet(wd.userId || DEFAULT_USER_ID) });
  });

  return router;
}
