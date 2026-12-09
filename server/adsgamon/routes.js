<<<<<<< HEAD
import { registerMarketplaceAndSellerRoutes } from "./marketplaceAdminRoutes.js";
import express from "express";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { dispatchMultiChannelAlert } from "./notifier.js";
import { runAutomatedSettlement } from "./settler.js";

export function createAdSGamOnRouter(getLiveMatchesAsync) {
  const router = express.Router();

  // Capture exact rawBody buffer BEFORE JSON parsing so Paystack & Flutterwave HMAC webhook signatures verify cleanly
  router.use(
    express.json({
      limit: "2mb",
      verify: (req, _res, buf) => {
        req.rawBody = buf;
      },
    })
  );

  const ADMIN_PASSCODE = (process.env.ADSGAMON_ADMIN_KEY || "ADSRULE2026").trim();
  const AUTH_SECRET = (process.env.ADSGAMON_AUTH_SECRET || "adsgamon_prod_hmac_secret_2026").trim();
  const activeAdminSessions = new Set();

  const DATA_DIR = path.resolve("server/data");
  const DB_FILE = path.join(DATA_DIR, "adsgamon-db.json");
  fs.mkdirSync(DATA_DIR, { recursive: true });

  const defaultSocialChannels = {
    TELEGRAM: {
      enabled: true,
      label: "Telegram Bot & VIP Channel",
      handle: "@AdSGamOnAlertsBot",
      botToken: process.env.TELEGRAM_BOT_TOKEN || "",
      chatId: process.env.TELEGRAM_CHAT_ID || "",
      webhookUrl: process.env.TELEGRAM_WEBHOOK_URL || "",
      secretToken: "",
    },
    X_SPACE: {
      enabled: true,
      label: "X (Twitter) Space & Post Webhook",
      handle: "@AdSLiveTV_XSpace",
      webhookUrl: process.env.X_SPACE_WEBHOOK_URL || "",
      secretToken: "",
    },
    TIKTOK: {
      enabled: true,
      label: "TikTok Creator & Live Webhook",
      handle: "@adslivetv.tiktok",
      webhookUrl: process.env.TIKTOK_WEBHOOK_URL || "",
      secretToken: "",
    },
    WHATSAPP: {
      enabled: true,
      label: "WhatsApp Business / Channel API",
      handle: "+234-ADSGAMON-VIP",
      webhookUrl: process.env.WHATSAPP_WEBHOOK_URL || "",
      secretToken: "",
    },
    FACEBOOK: {
      enabled: true,
      label: "Facebook Page & Group Webhook",
      handle: "fb.com/AdSLiveTVOfficial",
      webhookUrl: process.env.FACEBOOK_WEBHOOK_URL || "",
      secretToken: "",
    },
    INSTAGRAM: {
      enabled: true,
      label: "Instagram Broadcast & DM Webhook",
      handle: "@adslivetv_official",
      webhookUrl: process.env.INSTAGRAM_WEBHOOK_URL || "",
      secretToken: "",
    },
  };

  const store = {
    config: {
      houseMarginPct: 5.5,
      maxStake: 500000,
      maxPayout: 50000000,
      unverifiedWithdrawLimit: 5000,
      verifiedWithdrawLimit: 5000000,
      sellerPlatformFeePct: 5,
      sandboxMode: !process.env.PAYSTACK_SECRET_KEY && !process.env.FLUTTERWAVE_SECRET_KEY,
      suspendedMatches: new Set(),
      boostedMatches: new Set(),
      apiKeys: {
        PAYSTACK_SECRET_KEY: process.env.PAYSTACK_SECRET_KEY || "",
        PAYSTACK_WEBHOOK_SECRET: process.env.PAYSTACK_WEBHOOK_SECRET || process.env.PAYSTACK_SECRET_KEY || "whsec_adsgamon_paystack_test",
        FLUTTERWAVE_SECRET_KEY: process.env.FLUTTERWAVE_SECRET_KEY || "",
        FLUTTERWAVE_SECRET_HASH: process.env.FLUTTERWAVE_SECRET_HASH || "flw_whsec_adsgamon_test",
      },
    },
    users: new Map(), // userId -> { userId, fullName, email, phone, passwordHash, salt, createdAt }
    processedWebhookRefs: new Set(),
    pendingDeposits: new Map(),
    socialChannels: structuredClone(defaultSocialChannels),
    notificationLogs: [],
    wallets: new Map(),
    kycRecords: new Map(),
    ledger: [],
    tickets: new Map(),
    bookingCodes: new Map(),
    withdrawals: [],
    shops: [
      { id: "SHP-01", name: "Ikeja Mega Betting Shop #01", terminal: "POS-IKJ-01", cashIn: 145000, cashOut: 42000, ticketsPrinted: 64 },
      { id: "SHP-02", name: "Lekki Phase 1 Express Kiosk", terminal: "POS-LEK-02", cashIn: 98000, cashOut: 31500, ticketsPrinted: 41 },
    ],
    subAgents: [
      { code: "AGT-LAG01", userId: "agent-tunde", name: "Tunde Bakare", tier: "MASTER_AGENCY", state: "Lagos", turnover: 640000, ggr: 128000, commissionRate: 0.35, earned: 44800 },
      { code: "AGT-ABJ02", userId: "agent-chinedu", name: "Chinedu Okafor", tier: "RETAIL_SHOP", state: "Abuja", turnover: 410000, ggr: 82000, commissionRate: 0.30, earned: 24600 },
    ],
    agencyRequests: [],
    sellerListings: [
      {
        id: "SEAL-801",
        sellerId: "player-ade",
        sellerName: "Ade_D_Sims (👑 VIP)",
        sellerVerified: true,
        sealBadge: "GOLD_SEAL",
        category: "COUPON_SEAL",
        title: "Champions League 18.50x VIP Accumulator Seal",
        description: "Verified 6-fold UCL & EPL tactical slip with 84% historical hit rate.",
        couponCode: "UCLGOLD18",
        priceNgn: 1500,
        tokenPrice: 400,
        discountPct: 25,
        stock: 50,
        soldCount: 14,
        approved: true,
        createdAt: new Date(Date.now() - 7200_000).toISOString(),
      },
    ],
    forumPosts: [
      {
        id: "FRM-501",
        authorId: "player-ade",
        authorName: "Ade Dolapo Sims",
        authorTier: "VIP_VERIFIED",
        category: "HIGH_ROLLER_PICKS",
        title: "UCL Quarter-Final Tactical Breakdown + 12.4x Booking Code",
        content: "Backing Barcelona & PSG Over 2.5 goals tonight. Load booking code ADG-UCL26 or tip below if you cash!",
        bookingCode: "ADG-UCL26",
        likes: 28,
        tipsEarnedNgn: 4500,
        tipsEarnedTokens: 650,
        pinned: true,
        replies: [],
        createdAt: new Date(Date.now() - 3600_000).toISOString(),
      },
    ],
    coupons: new Map([
      ["ADSGAMON100", { code: "ADSGAMON100", bonus: 3000, points: 150, desc: "100% Welcome Bonus + 150 AdSCoins" }],
      ["ADSRULE", { code: "ADSRULE", bonus: 5000, points: 300, desc: "VIP Founder Boost + 300 AdSCoins" }],
      ["VIPFREEBET", { code: "VIPFREEBET", bonus: 1500, points: 75, desc: "Instant Free Bet Voucher" }],
    ]),
    storePackages: [
      { id: "TOKENS_500", type: "TOKENS", title: "500 AdSCoin Starter Pack", tokens: 500, priceNgn: 1000, badge: "POPULAR" },
      { id: "TOKENS_2500", type: "TOKENS", title: "2,500 AdSCoin Pro Bundle", tokens: 2500, priceNgn: 4500, badge: "+10% EXTRA" },
      { id: "VIP_FAST_KYC", type: "VIP_PASS", title: "VIP Fast-Track Verification + 1,000 AdSCoins", tokens: 1000, priceNgn: 3500, tokenCost: 1500, badge: "PRIORITY KYC + 0% FEE" },
    ],
    lastSettlementRun: null,
  };

  function persistState() {
    try {
      const snapshot = {
        savedAt: new Date().toISOString(),
        config: {
          houseMarginPct: store.config.houseMarginPct,
          maxStake: store.config.maxStake,
          maxPayout: store.config.maxPayout,
          unverifiedWithdrawLimit: store.config.unverifiedWithdrawLimit,
          verifiedWithdrawLimit: store.config.verifiedWithdrawLimit,
          sellerPlatformFeePct: store.config.sellerPlatformFeePct,
          suspendedMatches: Array.from(store.config.suspendedMatches),
          boostedMatches: Array.from(store.config.boostedMatches),
        },
        users: Array.from(store.users.entries()),
        processedWebhookRefs: Array.from(store.processedWebhookRefs),
        pendingDeposits: Array.from(store.pendingDeposits.entries()),
        socialChannels: store.socialChannels,
        notificationLogs: store.notificationLogs.slice(0, 200),
        wallets: Array.from(store.wallets.entries()),
        kycRecords: Array.from(store.kycRecords.entries()),
        ledger: store.ledger.slice(0, 600),
        tickets: Array.from(store.tickets.entries()),
        bookingCodes: Array.from(store.bookingCodes.entries()),
        withdrawals: store.withdrawals,
        shops: store.shops,
        subAgents: store.subAgents,
        agencyRequests: store.agencyRequests,
        sellerListings: store.sellerListings,
        forumPosts: store.forumPosts,
        coupons: Array.from(store.coupons.entries()),
      };
      const tmpFile = `${DB_FILE}.tmp`;
      fs.writeFileSync(tmpFile, JSON.stringify(snapshot, null, 2), "utf8");
      fs.renameSync(tmpFile, DB_FILE);
    } catch (err) {
      console.error("[AdSGamOn Persist Error]", err.message);
    }
  }

  function hydrateState() {
    try {
      if (!fs.existsSync(DB_FILE)) {
        const wDef = getWallet("player-default");
        wDef.creatorEarningsNgn = 12500;
        const wAde = getWallet("player-ade");
        wAde.vipVerified = true;
        wAde.kycStatus = "VERIFIED";
        wAde.creatorEarningsNgn = 28500;
        wAde.points = 2450;
        persistState();
        return;
      }
      const raw = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
      if (raw.config) {
        store.config.houseMarginPct = Number(raw.config.houseMarginPct ?? 5.5);
        store.config.maxStake = Number(raw.config.maxStake ?? 500000);
        store.config.maxPayout = Number(raw.config.maxPayout ?? 50000000);
        store.config.unverifiedWithdrawLimit = Number(raw.config.unverifiedWithdrawLimit ?? 5000);
        store.config.verifiedWithdrawLimit = Number(raw.config.verifiedWithdrawLimit ?? 5000000);
        store.config.sellerPlatformFeePct = Number(raw.config.sellerPlatformFeePct ?? 5);
        store.config.suspendedMatches = new Set(raw.config.suspendedMatches || []);
        store.config.boostedMatches = new Set(raw.config.boostedMatches || []);
      }
      if (Array.isArray(raw.users)) store.users = new Map(raw.users);
      if (Array.isArray(raw.processedWebhookRefs)) store.processedWebhookRefs = new Set(raw.processedWebhookRefs);
      if (Array.isArray(raw.pendingDeposits)) store.pendingDeposits = new Map(raw.pendingDeposits);
      if (raw.socialChannels) store.socialChannels = { ...structuredClone(defaultSocialChannels), ...raw.socialChannels };
      if (Array.isArray(raw.notificationLogs)) store.notificationLogs = raw.notificationLogs;
      if (Array.isArray(raw.wallets)) store.wallets = new Map(raw.wallets);
      if (Array.isArray(raw.kycRecords)) store.kycRecords = new Map(raw.kycRecords);
      if (Array.isArray(raw.ledger)) store.ledger = raw.ledger;
      if (Array.isArray(raw.tickets)) store.tickets = new Map(raw.tickets);
      if (Array.isArray(raw.bookingCodes)) store.bookingCodes = new Map(raw.bookingCodes);
      if (Array.isArray(raw.withdrawals)) store.withdrawals = raw.withdrawals;
      if (Array.isArray(raw.shops)) store.shops = raw.shops;
      if (Array.isArray(raw.subAgents)) store.subAgents = raw.subAgents;
      if (Array.isArray(raw.agencyRequests)) store.agencyRequests = raw.agencyRequests;
      if (Array.isArray(raw.sellerListings)) store.sellerListings = raw.sellerListings;
      if (Array.isArray(raw.forumPosts)) store.forumPosts = raw.forumPosts;
      if (Array.isArray(raw.coupons)) store.coupons = new Map(raw.coupons);
    } catch (err) {
      console.error("[AdSGamOn Hydrate Error]", err.message);
    }
  }

  // ==================== REAL USER AUTHENTICATION (SCRYPT + SIGNED HMAC TOKENS) ====================
  function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
    const derived = crypto.scryptSync(String(password), salt, 64).toString("hex");
    return { salt, hash: derived };
  }

  function verifyPassword(password, salt, expectedHash) {
    const derived = crypto.scryptSync(String(password), salt, 64).toString("hex");
    const a = Buffer.from(derived, "hex");
    const b = Buffer.from(String(expectedHash), "hex");
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  function signUserToken(userId) {
    const payload = Buffer.from(JSON.stringify({ userId, exp: Date.now() + 30 * 86400_000 })).toString("base64url");
    const sig = crypto.createHmac("sha256", AUTH_SECRET).update(payload).digest("base64url");
    return `${payload}.${sig}`;
  }

  function verifyUserToken(token) {
    try {
      const [payload, sig] = String(token || "").split(".");
      if (!payload || !sig) return null;
      const expected = crypto.createHmac("sha256", AUTH_SECRET).update(payload).digest("base64url");
      if (sig !== expected) return null;
      const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
      if (!parsed.userId || parsed.exp < Date.now()) return null;
      return parsed.userId;
    } catch {
      return null;
    }
  }

  function resolveUserId(req) {
    const auth = String(req.headers.authorization || "");
    if (auth.startsWith("Bearer ")) {
      const uid = verifyUserToken(auth.slice(7).trim());
      if (uid) return uid;
    }
    return String(req.body?.userId || req.query?.userId || "player-default").trim();
  }

  function getWallet(userId = "player-default") {
    const cleanId = String(userId || "player-default").trim();
    if (!store.wallets.has(cleanId)) {
      store.wallets.set(cleanId, {
        userId: cleanId,
        cash: 15000,
        bonus: 3000,
        rolloverTarget: 15000,
        rolloverCurrent: 3000,
        points: 600,
        creatorEarningsNgn: 0,
        vipVerified: false,
        vipTier: "STANDARD",
        kycStatus: "UNVERIFIED",
        kycRejectionReason: "",
        agencyRole: "NONE",
        sellerSealStatus: "NONE",
        referralCode: `ADG-${cleanId.slice(-4).toUpperCase()}88`,
        redeemed: [],
        lastSpinDate: "",
      });
      persistState();
    }
    return store.wallets.get(cleanId);
  }

  function recordLedger(userId, type, bucket, amount, before, after, gateway = "INTERNAL", note = "") {
    store.ledger.unshift({
      id: `TX-${crypto.randomBytes(3).toString("hex").toUpperCase()}`,
      userId,
      type,
      bucket,
      amount,
      before,
      after,
      gateway,
      note,
      createdAt: new Date().toISOString(),
    });
    if (store.ledger.length > 600) store.ledger.pop();
  }

  function creditDepositIdempotent(userId, amountNgn, reference, gateway, applyBonus = true) {
    const cleanRef = String(reference || "").trim();
    if (!cleanRef) return { duplicate: false, error: "Missing transaction reference" };
    if (store.processedWebhookRefs.has(cleanRef)) {
      return { duplicate: true, wallet: getWallet(userId) };
    }

    const w = getWallet(userId);
    const num = Number(amountNgn);
    const beforeCash = w.cash;
    w.cash = Number((w.cash + num).toFixed(2));
    recordLedger(userId, "DEPOSIT", "CASH", num, beforeCash, w.cash, gateway, `Ref ${cleanRef}`);

    if (applyBonus) {
      const bonusMatch = Math.round(num * 1.0);
      const beforeBonus = w.bonus;
      w.bonus += bonusMatch;
      w.rolloverTarget += bonusMatch * 5;
      w.points += Math.round(num / 25);
      recordLedger(userId, "WELCOME_MATCH", "BONUS", bonusMatch, beforeBonus, w.bonus, gateway, "100% Deposit Match");
    }

    store.processedWebhookRefs.add(cleanRef);
    const pending = store.pendingDeposits.get(cleanRef);
    if (pending) {
      pending.status = "CONFIRMED";
      pending.confirmedAt = new Date().toISOString();
    }
    persistState();
    return { duplicate: false, wallet: w };
  }

  function buildLeaderboards() {
    const sellerStats = new Map();
    for (const item of store.sellerListings) {
      const prev = sellerStats.get(item.sellerId) || { salesCount: 0 };
      prev.salesCount += Number(item.soldCount || 0);
      sellerStats.set(item.sellerId, prev);
    }
    const forumStats = new Map();
    for (const post of store.forumPosts) {
      const prev = forumStats.get(post.authorId) || { tipsNgn: 0, tipsTokens: 0 };
      prev.tipsNgn += Number(post.tipsEarnedNgn || 0);
      prev.tipsTokens += Number(post.tipsEarnedTokens || 0);
      forumStats.set(post.authorId, prev);
    }

    const creatorLeaderboard = Array.from(store.wallets.values())
      .map((w) => {
        const s = sellerStats.get(w.userId) || { salesCount: 0 };
        const f = forumStats.get(w.userId) || { tipsNgn: 0, tipsTokens: 0 };
        const totalRevenueNgn = Number(w.creatorEarningsNgn || 0) + f.tipsNgn;
        return {
          userId: w.userId,
          vipVerified: Boolean(w.vipVerified),
          kycStatus: w.kycStatus,
          totalRevenueNgn,
          adSCoins: Number(w.points || 0),
          sealsSold: s.salesCount,
          forumTipsNgn: f.tipsNgn,
          score: totalRevenueNgn + Number(w.points || 0) * 2,
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 15);

    const agencyLeaderboard = [...store.subAgents]
      .map((a) => ({
        code: a.code,
        userId: a.userId || a.code,
        name: a.name,
        tier: a.tier || "RETAIL_SHOP",
        state: a.state || "Lagos",
        turnover: Number(a.turnover || 0),
        ggr: Number(a.ggr || 0),
        commissionRatePct: Math.round(Number(a.commissionRate || 0.3) * 100),
        earnedPayoutNgn: Number(a.earned || 0),
      }))
      .sort((a, b) => b.earnedPayoutNgn - a.earnedPayoutNgn || b.turnover - a.turnover);

    return { creatorLeaderboard, agencyLeaderboard };
  }

  hydrateState();

  // Background Automated Match Settlement Loop (runs every 30s)
  const settlementInterval = setInterval(async () => {
    try {
      const res = await runAutomatedSettlement(store, getLiveMatchesAsync, getWallet, recordLedger, persistState);
      store.lastSettlementRun = res;
    } catch (err) {
      console.error("[AdSGamOn Auto-Settle Error]", err.message);
    }
  }, 30_000);
  if (settlementInterval.unref) settlementInterval.unref();

  function requireAdmin(req, res, next) {
    const auth = String(req.headers.authorization || "");
    const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
    if (!token || !activeAdminSessions.has(token)) {
      return res.status(401).json({ ok: false, error: "Admin Bearer session required" });
    }
    next();
  }

  function buildFullMarkets(match) {
    const seed = crypto.createHash("sha256").update(String(match.id || match.homeTeam)).digest();
    const boost = store.config.boostedMatches.has(match.id) ? 1.08 : 1.0;
    const vigFactor = Math.max(0.88, 1 - store.config.houseMarginPct / 100);
    const f = (base, idx, span) => Number(((base + (seed[idx] % span) / 100) * vigFactor * boost).toFixed(2));

    return {
      "1X2": { "1": f(1.55, 0, 190), X: f(3.10, 1, 130), "2": f(1.75, 2, 240) },
      OU25: { "Over 2.5": f(1.65, 3, 75), "Under 2.5": f(1.85, 4, 75) },
      OU15: { "Over 1.5": f(1.22, 5, 35), "Under 1.5": f(3.40, 6, 120) },
      OU35: { "Over 3.5": f(2.55, 7, 110), "Under 3.5": f(1.42, 8, 40) },
      DC: { "1X": f(1.18, 9, 45), "12": f(1.24, 10, 40), X2: f(1.32, 11, 65) },
      BTTS: { GG: f(1.68, 12, 70), NG: f(1.92, 13, 70) },
      DNB: { "DNB 1": f(1.30, 14, 90), "DNB 2": f(1.55, 15, 130) },
      HANDICAP: { "Home -1.5": f(2.60, 16, 130), "Away +1.5": f(1.45, 17, 50) },
      CORRECT_SCORE: { "1-0": f(6.50, 18, 250), "2-1": f(7.80, 19, 250), "1-1": f(6.20, 20, 200), "2-0": f(8.50, 21, 300) },
      HT_FT: { "1/1": f(2.40, 22, 160), "X/1": f(4.30, 23, 180), "X/X": f(4.90, 24, 180), "2/2": f(3.10, 25, 220) },
      CORNERS: { "Over 9.5": f(1.82, 26, 55), "Under 9.5": f(1.88, 27, 55) },
      CARDS: { "Over 3.5": f(1.75, 28, 60), "Under 3.5": f(1.95, 29, 60) },
    };
  }

  function calcAccaBonusPct(legs) {
    const qualifying = legs.filter((l) => Number(l.odds) >= 1.2).length;
    if (qualifying < 3) return 0;
    if (qualifying >= 30) return 350;
    return Math.min(350, (qualifying - 2) * 10);
  }


  // ==================== ADSLIVETV UNIFIED VIP STREAM PASSES, AUTH & WEBHOOK UNLOCKS ====================
  router.get("/tv/status", (req, res) => {
    const userId = resolveUserId(req);
    const w = getWallet(userId);
    const authUser = store.users.get(userId) || null;
    res.json({
      ok: true,
      user: authUser ? { userId: authUser.userId, fullName: authUser.fullName, email: authUser.email, phone: authUser.phone } : null,
      vipStreamAccess: Boolean(w.vipVerified || w.vipTier === "VIP_VERIFIED" || w.tvPassActive),
      tvPassExpiresAt: w.tvPassExpiresAt || null,
      wallet: w,
      lastSettlementRun: store.lastSettlementRun,
      webhooks: {
        paystack: "https://app.adslivetv.xyz/api/adsgamon/webhooks/paystack",
        flutterwave: "https://app.adslivetv.xyz/api/adsgamon/webhooks/flutterwave",
      },
    });
  });

  router.post("/tv/unlock-vip", (req, res) => {
    const userId = resolveUserId(req);
    const { plan = "MONTHLY_VIP_4K", payWith = "CASH" } = req.body || {};
    const plans = {
      DAILY_MATCH_PASS: { title: "24-Hour Live Match 4K Pass", priceNgn: 500, tokenCost: 200, days: 1 },
      MONTHLY_VIP_4K: { title: "30-Day AdSLiveTV VIP Ultra 4K + Zero-Ads", priceNgn: 2500, tokenCost: 900, days: 30 },
    };
    const chosen = plans[plan] || plans.MONTHLY_VIP_4K;
    const w = getWallet(userId);

    if (payWith === "TOKENS") {
      if (w.points < chosen.tokenCost) return res.status(400).json({ ok: false, error: `Requires ★ ${chosen.tokenCost} AdSCoins` });
      w.points -= chosen.tokenCost;
      recordLedger(userId, "TV_VIP_UNLOCK", "TOKENS", -chosen.tokenCost, w.points + chosen.tokenCost, w.points, plan, chosen.title);
    } else {
      if (w.cash < chosen.priceNgn) return res.status(400).json({ ok: false, error: `Insufficient Cash (₦${chosen.priceNgn.toLocaleString()} required)` });
      const before = w.cash;
      w.cash -= chosen.priceNgn;
      recordLedger(userId, "TV_VIP_UNLOCK", "CASH", -chosen.priceNgn, before, w.cash, plan, chosen.title);
    }

    w.tvPassActive = true;
    w.vipVerified = true;
    w.vipTier = "VIP_VERIFIED";
    w.tvPassExpiresAt = new Date(Date.now() + chosen.days * 86400_000).toISOString();
    persistState();

    res.json({
      ok: true,
      message: `Unlocked ${chosen.title} on AdSLiveTV!`,
      vipStreamAccess: true,
      tvPassExpiresAt: w.tvPassExpiresAt,
      wallet: w,
    });
  });

  // ==================== 1. REAL USER REGISTRATION & LOGIN ====================
  router.post("/auth/register", (req, res) => {
    const { username = "", fullName = "", email = "", phone = "", password = "" } = req.body || {};
    const cleanUser = String(username || email.split("@")[0] || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, "");

    if (cleanUser.length < 3) {
      return res.status(400).json({ ok: false, error: "Username must be at least 3 characters (letters, numbers, - or _)" });
    }
    if (!email.includes("@") || password.length < 6) {
      return res.status(400).json({ ok: false, error: "Valid email and password (min 6 characters) are required" });
    }
    if (store.users.has(cleanUser)) {
      return res.status(409).json({ ok: false, error: "Username already registered. Please sign in." });
    }

    const { salt, hash } = hashPassword(password);
    const userRecord = {
      userId: cleanUser,
      fullName: String(fullName || cleanUser).trim(),
      email: String(email).trim().toLowerCase(),
      phone: String(phone).trim(),
      passwordHash: hash,
      salt,
      createdAt: new Date().toISOString(),
    };
    store.users.set(cleanUser, userRecord);
    const wallet = getWallet(cleanUser);
    persistState();

    const token = signUserToken(cleanUser);
    res.json({
      ok: true,
      message: `Welcome ${userRecord.fullName}! Account ${cleanUser} created with ₦15,000 Cash + ₦3,000 Bonus.`,
      token,
      user: { userId: userRecord.userId, fullName: userRecord.fullName, email: userRecord.email, phone: userRecord.phone },
      wallet,
    });
  });

  router.post("/auth/login", (req, res) => {
    const { identifier = "", password = "" } = req.body || {};
    const clean = String(identifier).trim().toLowerCase();
    if (!clean || !password) {
      return res.status(400).json({ ok: false, error: "Enter username/email and password" });
    }

    let found = store.users.get(clean);
    if (!found) {
      for (const u of store.users.values()) {
        if (u.email === clean || (u.phone && u.phone === clean)) {
          found = u;
          break;
        }
      }
    }

    if (!found || !verifyPassword(password, found.salt, found.passwordHash)) {
      return res.status(401).json({ ok: false, error: "Invalid credentials" });
    }

    const token = signUserToken(found.userId);
    const wallet = getWallet(found.userId);
    res.json({
      ok: true,
      message: `Signed in as ${found.fullName} (${found.userId})`,
      token,
      user: { userId: found.userId, fullName: found.fullName, email: found.email, phone: found.phone },
      wallet,
    });
  });

  // ==================== 2. LIVE PAYSTACK & FLUTTERWAVE CHECKOUT + CRYPTOGRAPHIC WEBHOOKS ====================
  router.post("/payments/initialize", async (req, res) => {
    const userId = resolveUserId(req);
    const { amount = 0, gateway = "PAYSTACK", email = "", applyBonus = true } = req.body || {};
    const num = Number(amount);
    if (!Number.isFinite(num) || num < 100) {
      return res.status(400).json({ ok: false, error: "Minimum deposit is ₦100" });
    }

    const user = store.users.get(userId);
    const customerEmail = String(email || user?.email || `${userId}@adslivetv.xyz`).trim();
    const reference = `${gateway === "FLUTTERWAVE" ? "FLW" : "PSK"}-${Date.now().toString(36).toUpperCase()}-${crypto
      .randomBytes(2)
      .toString("hex")
      .toUpperCase()}`;

    store.pendingDeposits.set(reference, {
      reference,
      userId,
      amount: num,
      gateway,
      applyBonus: Boolean(applyBonus),
      status: "PENDING",
      createdAt: new Date().toISOString(),
    });
    persistState();

    // Live Paystack API Initialization if PAYSTACK_SECRET_KEY is configured
    if (gateway === "PAYSTACK" && process.env.PAYSTACK_SECRET_KEY) {
      try {
        const resp = await fetch("https://api.paystack.co/transaction/initialize", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            email: customerEmail,
            amount: Math.round(num * 100), // Paystack expects kobo
            reference,
            callback_url: "https://app.adslivetv.xyz/",
            metadata: { userId, applyBonus: Boolean(applyBonus) },
          }),
        });
        const data = await resp.json();
        if (data.status && data.data?.authorization_url) {
          return res.json({
            ok: true,
            mode: "LIVE_PAYSTACK",
            reference,
            authorizationUrl: data.data.authorization_url,
            message: "Redirecting to live Paystack Checkout...",
          });
        }
      } catch (err) {
        console.error("[Paystack Init Error]", err.message);
      }
    }

    // Live Flutterwave v3/v4 Payment Initialization if FLUTTERWAVE_SECRET_KEY is configured
    if (gateway === "FLUTTERWAVE" && process.env.FLUTTERWAVE_SECRET_KEY) {
      try {
        const resp = await fetch("https://api.flutterwave.com/v3/payments", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${process.env.FLUTTERWAVE_SECRET_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            tx_ref: reference,
            amount: num,
            currency: "NGN",
            redirect_url: "https://app.adslivetv.xyz/",
            customer: { email: customerEmail, name: user?.fullName || userId },
            meta: { userId, applyBonus: Boolean(applyBonus) },
          }),
        });
        const data = await resp.json();
        if (data.status === "success" && data.data?.link) {
          return res.json({
            ok: true,
            mode: "LIVE_FLUTTERWAVE",
            reference,
            authorizationUrl: data.data.link,
            message: "Redirecting to live Flutterwave Checkout...",
          });
        }
      } catch (err) {
        console.error("[Flutterwave Init Error]", err.message);
      }
    }

    // Sandbox / Instant Self-Signed Webhook Simulation when live keys aren't set yet
    return res.json({
      ok: true,
      mode: "SANDBOX_WEBHOOK_READY",
      reference,
      amount: num,
      gateway,
      webhookEndpoint: gateway === "FLUTTERWAVE" ? "/api/adsgamon/webhooks/flutterwave" : "/api/adsgamon/webhooks/paystack",
      message: `Initialized ${gateway} checkout ${reference}. Confirm webhook to credit ₦${num.toLocaleString()}!`,
    });
  });

  // Live Paystack Webhook Endpoint (Verifies Paystack-Signature or x-paystack-signature HMAC-SHA512 over rawBody)
  router.post("/webhooks/paystack", (req, res) => {
    const rawBody = req.rawBody || Buffer.from(JSON.stringify(req.body || {}));
    const secret = store.config.apiKeys.PAYSTACK_WEBHOOK_SECRET;
    const xSig = String(req.headers["x-paystack-signature"] || "");
    const pSig = String(req.headers["paystack-signature"] || "");

    let verified = false;
    if (xSig) {
      const expected = crypto.createHmac("sha512", secret).update(rawBody).digest("hex");
      verified = expected === xSig;
    } else if (pSig) {
      // Paystack-Signature format: t=1700000000,v1=whk_xxx:<128-hex>
      const parts = Object.fromEntries(pSig.split(",").map((kv) => kv.split("=")));
      const ts = Number(parts.t || 0);
      const skewOk = ts > 0 && Math.abs(Math.floor(Date.now() / 1000) - ts) <= 300;
      const v1Raw = parts.v1 || "";
      const sigHex = v1Raw.includes(":") ? v1Raw.split(":")[1] : v1Raw;
      const expected = crypto.createHmac("sha512", secret).update(`${parts.t || ""}.`).update(rawBody).digest("hex");
      if (skewOk && sigHex.length === expected.length) {
        verified = crypto.timingSafeEqual(Buffer.from(sigHex, "utf8"), Buffer.from(expected, "utf8"));
      }
    }

    if (!verified) {
      return res.status(401).json({ ok: false, error: "Invalid Paystack HMAC-SHA512 webhook signature" });
    }

    const event = req.body || {};
    if (event.event === "charge.success") {
      const data = event.data || {};
      const ref = String(data.reference || "");
      const pending = store.pendingDeposits.get(ref);
      const userId = String(data.metadata?.userId || pending?.userId || "player-default");
      const amountNgn = Number(data.amount || 0) / 100 || pending?.amount || 0;
      const applyBonus = data.metadata?.applyBonus ?? pending?.applyBonus ?? true;

      if (amountNgn > 0 && ref) {
        creditDepositIdempotent(userId, amountNgn, ref, "PAYSTACK_WEBHOOK", applyBonus);
      }
    }

    return res.status(200).json({ ok: true, received: true });
  });

  // Live Flutterwave Webhook Endpoint (Verifies verif-hash or flutterwave-signature HMAC-SHA256 base64 over rawBody)
  router.post("/webhooks/flutterwave", (req, res) => {
    const rawBody = req.rawBody || Buffer.from(JSON.stringify(req.body || {}));
    const secretHash = store.config.apiKeys.FLUTTERWAVE_SECRET_HASH;
    const verifHash = String(req.headers["verif-hash"] || "");
    const flwSig = String(req.headers["flutterwave-signature"] || "");

    const expectedBase64 = crypto.createHmac("sha256", secretHash).update(rawBody).digest("base64");
    const verified = (verifHash && verifHash === secretHash) || (flwSig && flwSig === expectedBase64);

    if (!verified) {
      return res.status(401).json({ ok: false, error: "Invalid Flutterwave webhook signature" });
    }

    const body = req.body || {};
    const data = body.data || {};
    const status = String(data.status || "").toLowerCase();
    if (status === "successful" || status === "succeeded") {
      const ref = String(data.tx_ref || data.reference || "");
      const pending = store.pendingDeposits.get(ref);
      const userId = String(body.meta?.userId || data.meta?.userId || pending?.userId || "player-default");
      const amountNgn = Number(data.amount || pending?.amount || 0);
      const applyBonus = pending?.applyBonus ?? true;

      if (amountNgn > 0 && ref) {
        creditDepositIdempotent(userId, amountNgn, ref, "FLUTTERWAVE_WEBHOOK", applyBonus);
      }
    }

    return res.status(200).json({ ok: true, received: true });
  });

  // Sandbox Signed Webhook Simulator (generates valid HMAC signature and calls the live webhook endpoint)
  router.post("/payments/simulate-webhook", async (req, res) => {
    const { reference = "" } = req.body || {};
    const pending = store.pendingDeposits.get(reference);
    if (!pending) return res.status(404).json({ ok: false, error: "Pending deposit reference not found" });

    if (pending.gateway === "FLUTTERWAVE") {
      const payload = JSON.stringify({
        event: "charge.completed",
        data: { tx_ref: pending.reference, amount: pending.amount, status: "successful" },
        meta: { userId: pending.userId },
      });
      const sig = crypto.createHmac("sha256", store.config.apiKeys.FLUTTERWAVE_SECRET_HASH).update(payload).digest("base64");
      const r = await fetch("http://127.0.0.1:3000/api/adsgamon/webhooks/flutterwave", {
        method: "POST",
        headers: { "Content-Type": "application/json", "flutterwave-signature": sig },
        body: payload,
      });
      const out = await r.json();
      return res.json({ ok: out.ok, message: `Flutterwave HMAC-SHA256 Webhook confirmed ${pending.reference}!`, wallet: getWallet(pending.userId) });
    } else {
      const payload = JSON.stringify({
        event: "charge.success",
        data: {
          reference: pending.reference,
          amount: Math.round(pending.amount * 100),
          metadata: { userId: pending.userId, applyBonus: pending.applyBonus },
        },
      });
      const sig = crypto.createHmac("sha512", store.config.apiKeys.PAYSTACK_WEBHOOK_SECRET).update(payload).digest("hex");
      const r = await fetch("http://127.0.0.1:3000/api/adsgamon/webhooks/paystack", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-paystack-signature": sig },
        body: payload,
      });
      const out = await r.json();
      return res.json({ ok: out.ok, message: `Paystack HMAC-SHA512 Webhook confirmed ${pending.reference}!`, wallet: getWallet(pending.userId) });
    }
  });

  // ==================== 3. AUTOMATED MATCH SETTLEMENT TRIGGER & STATUS ====================
  router.post("/settlement/run", async (_req, res) => {
    const result = await runAutomatedSettlement(store, getLiveMatchesAsync, getWallet, recordLedger, persistState);
    store.lastSettlementRun = result;
    res.json({ ok: true, ...result });
  });

  // Bootstrap Wallet + Auth User + KYC + Agency + Marketplace + Forums + Leaderboards
  router.get("/bootstrap", (req, res) => {
    const userId = resolveUserId(req);
    const w = getWallet(userId);
    const authUser = store.users.get(userId) || null;
    const kyc = store.kycRecords.get(userId) || null;
    const userWithdrawals = store.withdrawals.filter((x) => x.userId === userId);
    const userAgencyReqs = store.agencyRequests.filter((x) => x.userId === userId);
    const leaderboards = buildLeaderboards();

    res.json({
      ok: true,
      persistedFile: DB_FILE,
      user: authUser ? { userId: authUser.userId, fullName: authUser.fullName, email: authUser.email, phone: authUser.phone } : null,
      wallet: w,
      kyc,
      withdrawals: userWithdrawals,
      agencyRequests: userAgencyReqs,
      storePackages: store.storePackages,
      sellerListings: store.sellerListings.filter((s) => s.approved),
      forumPosts: store.forumPosts,
      leaderboards,
      lastSettlementRun: store.lastSettlementRun,
      config: {
        houseMarginPct: store.config.houseMarginPct,
        maxStake: store.config.maxStake,
        maxPayout: store.config.maxPayout,
        unverifiedWithdrawLimit: store.config.unverifiedWithdrawLimit,
        verifiedWithdrawLimit: store.config.verifiedWithdrawLimit,
        sellerPlatformFeePct: store.config.sellerPlatformFeePct,
        sandboxMode: store.config.sandboxMode,
        paystackWebhookUrl: "https://app.adslivetv.xyz/api/adsgamon/webhooks/paystack",
        flutterwaveWebhookUrl: "https://app.adslivetv.xyz/api/adsgamon/webhooks/flutterwave",
      },
    });
  });

  // Live Markets
  router.get("/markets", async (_req, res) => {
    const rawMatches = typeof getLiveMatchesAsync === "function" ? await getLiveMatchesAsync() : [];
    const events = rawMatches.slice(0, 80).map((m, idx) => ({
      id: m.id,
      sport: m.sport || (idx % 7 === 5 ? "Basketball" : idx % 7 === 6 ? "Tennis" : "Football"),
      league: m.league,
      status: store.config.suspendedMatches.has(m.id) ? "SUSPENDED" : m.status,
      minute: m.minute || "",
      homeTeam: m.homeTeam,
      awayTeam: m.awayTeam,
      homeScore: m.homeScore ?? 0,
      awayScore: m.awayScore ?? 0,
      homeLogo: m.homeLogo || "",
      awayLogo: m.awayLogo || "",
      boosted: store.config.boostedMatches.has(m.id),
      markets: buildFullMarkets(m),
    }));
    res.json({ ok: true, count: events.length, events });
  });

  // Direct Instant Deposit fallback
  router.post("/wallet/fund", (req, res) => {
    const userId = resolveUserId(req);
    const { amount = 0, gateway = "PAYSTACK", applyBonus = true } = req.body || {};
    const num = Number(amount);
    if (!Number.isFinite(num) || num < 100) return res.status(400).json({ ok: false, error: "Minimum deposit is ₦100" });
    const ref = `DEP-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const out = creditDepositIdempotent(userId, num, ref, gateway, applyBonus);
    res.json({ ok: true, reference: ref, message: `Deposited ₦${num.toLocaleString()} via ${gateway} (${ref})`, wallet: out.wallet });
  });

  // Withdrawal Request -> Auto-Dispatches Multi-Channel Alerts
  router.post("/wallet/withdraw", async (req, res) => {
    const userId = resolveUserId(req);
    const { amount = 0, method = "NGN_BANK_TRANSFER", bankName = "", accountNumber = "", accountName = "" } = req.body || {};
    const num = Number(amount);
    const w = getWallet(userId);

    if (!Number.isFinite(num) || num < 1000) return res.status(400).json({ ok: false, error: "Minimum withdrawal is ₦1,000" });
    if (w.cash < num) return res.status(400).json({ ok: false, error: "Insufficient Real Cash balance" });
    if (method === "NGN_BANK_TRANSFER") {
      if (!bankName.trim() || !/^\d{10}$/.test(String(accountNumber).trim()) || !accountName.trim()) {
        return res.status(400).json({ ok: false, error: "Enter valid Bank Name, 10-digit NUBAN Account Number, and Account Name" });
      }
    } else if (!accountNumber.trim()) {
      return res.status(400).json({ ok: false, error: "Enter valid destination wallet address" });
    }

    if (w.kycStatus !== "VERIFIED" && num > store.config.unverifiedWithdrawLimit) {
      return res.status(403).json({
        ok: false,
        requiresKyc: true,
        error: `KYC Verification required for withdrawals above ₦${store.config.unverifiedWithdrawLimit.toLocaleString()}.`,
      });
    }

    const fee = w.vipVerified ? 0 : Math.min(500, Math.round(num * 0.01));
    const netAmount = num - fee;
    const beforeCash = w.cash;
    w.cash -= num;

    const wdrId = `WDR-${Date.now().toString(36).toUpperCase()}`;
    const withdrawal = {
      id: wdrId,
      userId,
      amount: num,
      fee,
      netAmount,
      method,
      bankName: bankName.trim() || "USDT TRC20",
      accountNumber: String(accountNumber).trim(),
      accountName: accountName.trim() || userId,
      kycStatusSnapshot: w.kycStatus,
      vipVerified: w.vipVerified,
      status: "PENDING",
      adminNote: "",
      createdAt: new Date().toISOString(),
    };
    store.withdrawals.unshift(withdrawal);
    recordLedger(userId, "WITHDRAW_HOLD", "CASH", -num, beforeCash, w.cash, method, `Payout ${wdrId}`);
    persistState();

    await dispatchMultiChannelAlert(
      store,
      persistState,
      "NEW_WITHDRAWAL_REQUEST",
      `Payout Request ${wdrId} — ₦${netAmount.toLocaleString()}`,
      `User: ${userId} | Bank: ${withdrawal.bankName} (${withdrawal.accountNumber})`,
      withdrawal
    );

    res.json({ ok: true, message: `Withdrawal ${wdrId} submitted!`, withdrawal, wallet: w });
  });

  // KYC Submission -> Auto-Dispatches Multi-Channel Alerts
  router.post("/kyc/submit", async (req, res) => {
    const userId = resolveUserId(req);
    const { fullName = "", dob = "", phone = "", address = "", idType = "NIN", idNumber = "", docPreview = "" } = req.body || {};
    if (!fullName.trim() || !dob.trim() || !phone.trim() || !address.trim() || !idNumber.trim()) {
      return res.status(400).json({ ok: false, error: "All KYC identity fields are required" });
    }
    const w = getWallet(userId);
    const kycId = `KYC-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const record = {
      kycId,
      userId,
      fullName: fullName.trim(),
      dob: dob.trim(),
      phone: phone.trim(),
      address: address.trim(),
      idType: String(idType).trim(),
      idNumber: String(idNumber).trim(),
      docPreview: String(docPreview || "").slice(0, 120000),
      vipPriority: w.vipVerified,
      status: "PENDING_REVIEW",
      rejectionReason: "",
      submittedAt: new Date().toISOString(),
      reviewedAt: null,
    };
    store.kycRecords.set(userId, record);
    w.kycStatus = "PENDING_REVIEW";
    persistState();

    await dispatchMultiChannelAlert(
      store,
      persistState,
      "NEW_KYC_SUBMISSION",
      `KYC Verification ${kycId} — ${record.fullName}`,
      `User: ${userId} | ID Type: ${record.idType}`,
      { kycId, userId, fullName: record.fullName }
    );

    res.json({ ok: true, message: `KYC Dossier ${kycId} submitted!`, kyc: record, wallet: w });
  });

  // Agency Request
  router.post("/agency/apply", async (req, res) => {
    const userId = resolveUserId(req);
    const { applicantName = "", agencyName = "", tier = "RETAIL_SHOP", state = "", phone = "", projectedVolume = 500000 } = req.body || {};
    if (!applicantName.trim() || !agencyName.trim() || !state.trim() || !phone.trim()) {
      return res.status(400).json({ ok: false, error: "All Agency application fields are required" });
    }
    const w = getWallet(userId);
    const reqId = `AGQ-${Date.now().toString(36).toUpperCase()}`;
    const application = {
      id: reqId,
      userId,
      applicantName: applicantName.trim(),
      agencyName: agencyName.trim(),
      tier,
      state: state.trim(),
      phone: phone.trim(),
      projectedVolume: Number(projectedVolume || 500000),
      status: "PENDING",
      adminNote: "",
      createdAt: new Date().toISOString(),
    };
    store.agencyRequests.unshift(application);
    w.agencyRole = "PENDING";
    persistState();

    await dispatchMultiChannelAlert(
      store,
      persistState,
      "NEW_AGENCY_REQUEST",
      `Agency Application ${reqId} — ${application.agencyName}`,
      `Applicant: ${application.applicantName} | Tier: ${application.tier} | State: ${application.state}`,
      application
    );

    res.json({ ok: true, message: `Agency Application ${reqId} submitted!`, application, wallet: w });
  });

  // Coupon Seals Marketplace
  router.post("/legacy-marketplace/list", (req, res) => {
    const userId = resolveUserId(req);
    const { sellerName = "", category = "COUPON_SEAL", title = "", description = "", couponCode = "", priceNgn = 1000, tokenPrice = 300, stock = 20 } = req.body || {};
    if (!title.trim() || !couponCode.trim()) return res.status(400).json({ ok: false, error: "Title and Coupon Code required" });

    const w = getWallet(userId);
    const sealId = `SEAL-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
    const cleanCode = String(couponCode).trim().toUpperCase();
    const listing = {
      id: sealId,
      sellerId: userId,
      sellerName: sellerName.trim() || userId,
      sellerVerified: true,
      sealBadge: w.vipVerified ? "PLATINUM_SEAL" : "GOLD_SEAL",
      category,
      title: title.trim(),
      description: description.trim() || "Verified AdSGamOn Seal Deal",
      couponCode: cleanCode,
      priceNgn: Math.max(200, Number(priceNgn || 1000)),
      tokenPrice: Math.max(50, Number(tokenPrice || 300)),
      stock: Math.max(1, Number(stock || 20)),
      soldCount: 0,
      approved: true,
      createdAt: new Date().toISOString(),
    };
    if (!store.coupons.has(cleanCode)) {
      store.coupons.set(cleanCode, { code: cleanCode, bonus: Math.round(listing.priceNgn * 1.5), points: 100, desc: listing.title });
    }
    store.sellerListings.unshift(listing);
    persistState();
    res.json({ ok: true, message: `Published Seal ${sealId}!`, listing, wallet: w });
  });

  router.post("/legacy-marketplace/buy", (req, res) => {
    const userId = resolveUserId(req);
    const { listingId = "", payWith = "CASH" } = req.body || {};
    const item = store.sellerListings.find((s) => s.id === listingId && s.approved);
    if (!item || item.stock <= 0) return res.status(400).json({ ok: false, error: "Seal unavailable" });

    const buyer = getWallet(userId);
    const seller = getWallet(item.sellerId);
    const feePct = store.config.sellerPlatformFeePct / 100;

    if (payWith === "TOKENS") {
      if (buyer.points < item.tokenPrice) return res.status(400).json({ ok: false, error: "Insufficient AdSCoins" });
      buyer.points -= item.tokenPrice;
      seller.points += Math.round(item.tokenPrice * (1 - feePct));
    } else {
      if (buyer.cash < item.priceNgn) return res.status(400).json({ ok: false, error: "Insufficient Cash" });
      buyer.cash -= item.priceNgn;
      const sellerNet = Math.round(item.priceNgn * (1 - feePct));
      seller.cash += sellerNet;
      seller.creatorEarningsNgn = Number((seller.creatorEarningsNgn || 0) + sellerNet);
    }
    item.stock -= 1;
    item.soldCount += 1;
    persistState();
    res.json({ ok: true, message: `Unlocked ${item.title}! Code: ${item.couponCode}`, couponCode: item.couponCode, wallet: buyer });
  });

  // VIP Forums
  router.post("/forum/post", (req, res) => {
    const userId = resolveUserId(req);
    const { authorName = "", category = "HIGH_ROLLER_PICKS", title = "", content = "", bookingCode = "" } = req.body || {};
    if (!title.trim() || !content.trim()) return res.status(400).json({ ok: false, error: "Title and content required" });
    const w = getWallet(userId);
    const post = {
      id: `FRM-${crypto.randomBytes(2).toString("hex").toUpperCase()}`,
      authorId: userId,
      authorName: authorName.trim() || userId,
      authorTier: w.vipVerified ? "VIP_VERIFIED" : "ACTIVE_MEMBER",
      category,
      title: title.trim(),
      content: content.trim(),
      bookingCode: String(bookingCode || "").trim().toUpperCase(),
      likes: 1,
      tipsEarnedNgn: 0,
      tipsEarnedTokens: 0,
      pinned: w.vipVerified,
      replies: [],
      createdAt: new Date().toISOString(),
    };
    store.forumPosts.unshift(post);
    w.points += 25;
    persistState();
    res.json({ ok: true, message: "Published to Forum (+25 AdSCoins)!", post, wallet: w });
  });

  router.post("/forum/:postId/reply", (req, res) => {
    const userId = resolveUserId(req);
    const post = store.forumPosts.find((p) => p.id === req.params.postId);
    if (!post) return res.status(404).json({ ok: false, error: "Thread not found" });
    const { text = "" } = req.body || {};
    if (!text.trim()) return res.status(400).json({ ok: false, error: "Reply required" });
    post.replies.push({ id: `RPL-${Date.now().toString(36)}`, authorName: userId, text: text.trim(), createdAt: new Date().toISOString() });
    const w = getWallet(userId);
    w.points += 10;
    persistState();
    res.json({ ok: true, post, wallet: w });
  });

  router.post("/forum/:postId/tip", (req, res) => {
    const userId = resolveUserId(req);
    const post = store.forumPosts.find((p) => p.id === req.params.postId);
    if (!post) return res.status(404).json({ ok: false, error: "Thread not found" });
    const { currency = "CASH", amount = 500 } = req.body || {};
    const num = Number(amount);
    const tipper = getWallet(userId);
    const creator = getWallet(post.authorId);

    if (currency === "TOKENS") {
      if (tipper.points < num) return res.status(400).json({ ok: false, error: "Insufficient Tokens" });
      tipper.points -= num;
      creator.points += num;
      post.tipsEarnedTokens = Number((post.tipsEarnedTokens || 0) + num);
    } else {
      if (tipper.cash < num) return res.status(400).json({ ok: false, error: "Insufficient Cash" });
      tipper.cash -= num;
      creator.cash += num;
      creator.creatorEarningsNgn = Number((creator.creatorEarningsNgn || 0) + num);
      post.tipsEarnedNgn = Number((post.tipsEarnedNgn || 0) + num);
    }
    persistState();
    res.json({ ok: true, message: `Tipped ${post.authorName}!`, post, wallet: tipper });
  });

  // Store & Bonus
  router.post("/store/purchase", (req, res) => {
    const userId = resolveUserId(req);
    const { packageId = "", payWith = "CASH" } = req.body || {};
    const pkg = store.storePackages.find((p) => p.id === packageId);
    if (!pkg) return res.status(404).json({ ok: false, error: "Package not found" });
    const w = getWallet(userId);
    if (payWith === "TOKENS") {
      if (!pkg.tokenCost || w.points < pkg.tokenCost) return res.status(400).json({ ok: false, error: "Insufficient AdSCoins" });
      w.points -= pkg.tokenCost;
    } else {
      if (w.cash < pkg.priceNgn) return res.status(400).json({ ok: false, error: "Insufficient Cash" });
      w.cash -= pkg.priceNgn;
    }
    w.points += pkg.tokens;
    if (pkg.type === "VIP_PASS") {
      w.vipVerified = true;
      w.vipTier = "VIP_VERIFIED";
    }
    persistState();
    res.json({ ok: true, message: `Activated ${pkg.title}!`, wallet: w });
  });

  router.post("/bonus/activate", (req, res) => {
    const userId = resolveUserId(req);
    const { code = "" } = req.body || {};
    const clean = String(code).trim().toUpperCase();
    const w = getWallet(userId);
    if (!clean || w.redeemed.includes(clean)) return res.status(400).json({ ok: false, error: "Invalid or already used code" });
    const coupon = store.coupons.get(clean);
    if (!coupon) return res.status(404).json({ ok: false, error: "Code not found" });
    w.bonus += coupon.bonus;
    w.rolloverTarget += coupon.bonus * 5;
    w.points += coupon.points;
    w.redeemed.push(clean);
    persistState();
    res.json({ ok: true, message: `${coupon.desc} activated!`, wallet: w });
  });

  // Booking Codes & Bets
  router.post("/booking-code", (req, res) => {
    const { legs = [] } = req.body || {};
    if (!Array.isArray(legs) || !legs.length) return res.status(400).json({ ok: false, error: "Select outcomes first" });
    const code = `ADG-${crypto.randomBytes(2).toString("hex").toUpperCase()}${Math.floor(1 + Math.random() * 9)}`;
    store.bookingCodes.set(code, { code, legs, createdAt: new Date().toISOString() });
    persistState();
    res.json({ ok: true, code, legs });
  });

  router.get("/booking-code/:code", (req, res) => {
    const found = store.bookingCodes.get(String(req.params.code || "").trim().toUpperCase());
    if (!found) return res.status(404).json({ ok: false, error: "Booking code not found" });
    res.json({ ok: true, ...found });
  });

  router.post("/bets/place", (req, res) => {
    const userId = resolveUserId(req);
    const { stake = 100, legs = [], betType = "MULTIPLE", channel = "ONLINE", useBonus = false } = req.body || {};
    const numStake = Number(stake);
    if (!Array.isArray(legs) || !legs.length || legs.length > 40) return res.status(400).json({ ok: false, error: "1 to 40 legs required" });
    if (!Number.isFinite(numStake) || numStake < 50 || numStake > store.config.maxStake) return res.status(400).json({ ok: false, error: "Invalid stake" });

    const w = getWallet(userId);
    if (channel === "ONLINE") {
      if (useBonus) {
        if (w.bonus < numStake) return res.status(400).json({ ok: false, error: "Insufficient Bonus" });
        w.bonus -= numStake;
        w.rolloverCurrent += numStake;
      } else {
        if (w.cash < numStake) return res.status(400).json({ ok: false, error: "Insufficient Cash" });
        w.cash -= numStake;
        w.rolloverCurrent += numStake;
      }
    }

    const totalOdds = Number(legs.reduce((acc, l) => acc * Number(l.odds || 1), 1).toFixed(2));
    const bonusPct = calcAccaBonusPct(legs);
    const grossWin = numStake * totalOdds;
    const bonusAmount = Number(((grossWin * bonusPct) / 100).toFixed(2));
    const potentialPayout = Math.min(store.config.maxPayout, Number((grossWin + bonusAmount).toFixed(2)));
    const ticketId = `ADG-${Date.now().toString(36).toUpperCase()}`;

    const ticket = {
      ticketId,
      userId,
      channel,
      betType,
      stake: numStake,
      totalOdds,
      bonusPct,
      bonusAmount,
      potentialPayout,
      cashoutValue: Number((numStake * 0.88).toFixed(2)),
      status: "OPEN",
      legs: legs.map((l) => ({ ...l, result: "PENDING" })),
      createdAt: new Date().toISOString(),
    };
    store.tickets.set(ticketId, ticket);
    w.points += Math.max(10, Math.round(numStake / 50));
    persistState();

    res.json({ ok: true, ticket, wallet: w });
  });

  router.post("/bets/:ticketId/cashout", (req, res) => {
    const t = store.tickets.get(req.params.ticketId);
    if (!t || t.status !== "OPEN" || t.cashoutValue <= 0) return res.status(400).json({ ok: false, error: "Cashout unavailable" });
    const payout = Number(t.cashoutValue.toFixed(2));
    const w = getWallet(t.userId);
    const before = w.cash;
    w.cash += payout;
    t.status = "CASHED_OUT";
    t.cashoutValue = 0;
    recordLedger(t.userId, "FULL_CASHOUT", "CASH", payout, before, w.cash, t.ticketId);
    persistState();
    res.json({ ok: true, payout, ticket: t, wallet: w });
  });

  router.get("/bets", (req, res) => {
    const userId = resolveUserId(req);
    const all = Array.from(store.tickets.values()).reverse();
    const filtered = userId === "player-default" ? all : all.filter((t) => t.userId === userId);
    res.json({ ok: true, tickets: filtered, ledger: store.ledger.slice(0, 80) });
  });

  // Instant Aviator Crash
  router.post("/instant/play", (req, res) => {
    const userId = resolveUserId(req);
    const { game = "AVIATOR_CRASH", stake = 100, targetMultiplier = 2.0 } = req.body || {};
    const numStake = Number(stake);
    const w = getWallet(userId);
    if (numStake < 50 || w.cash < numStake) return res.status(400).json({ ok: false, error: "Insufficient Cash" });
    w.cash -= numStake;
    const roundHash = crypto.randomBytes(16).toString("hex");
    const crashPoint = Number((1.05 + (parseInt(roundHash.slice(0, 4), 16) % 850) / 100).toFixed(2));
    const won = crashPoint >= Number(targetMultiplier);
    const winAmount = won ? Number((numStake * Number(targetMultiplier)).toFixed(2)) : 0;
    if (won) w.cash += winAmount;
    persistState();
    res.json({ ok: true, game, crashPoint, won, winAmount, roundHash, wallet: w });
  });

  // Operations Overview & Admin Endpoints
  router.get("/operations/overview", (_req, res) => {
    res.json({
      ok: true,
      users: Array.from(store.wallets.values()),
      registeredAccounts: Array.from(store.users.values()).map((u) => ({
        userId: u.userId,
        fullName: u.fullName,
        email: u.email,
        phone: u.phone,
        createdAt: u.createdAt,
      })),
      shops: store.shops,
      subAgents: store.subAgents,
      agencyRequests: store.agencyRequests,
      sellerListings: store.sellerListings,
      forumPosts: store.forumPosts,
      tickets: Array.from(store.tickets.values()).reverse(),
      withdrawals: store.withdrawals,
      kycQueue: Array.from(store.kycRecords.values()).reverse(),
      leaderboards: buildLeaderboards(),
      socialChannels: store.socialChannels,
      notificationLogs: store.notificationLogs.slice(0, 50),
      lastSettlementRun: store.lastSettlementRun,
      ledger: store.ledger.slice(0, 80),
    });
  });

  router.post("/admin/unlock", (req, res) => {
    const { passcode = "" } = req.body || {};
    if (String(passcode).trim() !== ADMIN_PASSCODE) return res.status(403).json({ ok: false, error: "Invalid Admin Passcode" });
    const token = `adm_${crypto.randomBytes(24).toString("hex")}`;
    activeAdminSessions.add(token);
    res.json({ ok: true, token });
  });

  router.post("/admin/notifications/channel", requireAdmin, (req, res) => {
    const { channelKey = "", enabled, handle, botToken, chatId, webhookUrl, secretToken } = req.body || {};
    if (!store.socialChannels[channelKey]) return res.status(404).json({ ok: false, error: "Unknown channel" });
    const ch = store.socialChannels[channelKey];
    if (typeof enabled === "boolean") ch.enabled = enabled;
    if (handle !== undefined) ch.handle = String(handle).trim();
    if (botToken !== undefined) ch.botToken = String(botToken).trim();
    if (chatId !== undefined) ch.chatId = String(chatId).trim();
    if (webhookUrl !== undefined) ch.webhookUrl = String(webhookUrl).trim();
    if (secretToken !== undefined) ch.secretToken = String(secretToken).trim();
    persistState();
    res.json({ ok: true, message: `Saved ${ch.label}`, channel: ch });
  });

  router.post("/admin/notifications/test", requireAdmin, async (req, res) => {
    const results = await dispatchMultiChannelAlert(
      store,
      persistState,
      req.body?.eventType || "TEST_BROADCAST",
      "Live Multi-Channel Webhook & Bot Verification Ping",
      "Triggered by Founder Admin Console.",
      { test: true }
    );
    res.json({ ok: true, message: `Dispatched across ${results.length} active channels!`, results });
  });

  router.post("/admin/users/adjust", requireAdmin, (req, res) => {
    const { userId = "player-default", action = "ADD", bucket = "CASH", amount = 0, note = "Admin Adjustment" } = req.body || {};
    const w = getWallet(userId);
    const field = bucket === "BONUS" ? "bonus" : bucket === "TOKENS" ? "points" : "cash";
    const before = Number(w[field] || 0);
    const num = Number(amount);
    if (action === "ADD") w[field] = Number((before + num).toFixed(2));
    else if (action === "SUBTRACT") w[field] = Math.max(0, Number((before - num).toFixed(2)));
    else if (action === "SET") w[field] = Number(num.toFixed(2));
    recordLedger(userId, `ADMIN_${action}_${bucket}`, bucket, w[field] - before, before, w[field], "ADMIN_CONTROLLER", note);
    persistState();
    res.json({ ok: true, message: `Updated ${userId} ${bucket}: ${before} → ${w[field]}`, wallet: w });
  });

  router.post("/admin/users/manage", requireAdmin, (req, res) => {
    const { userId = "", operation = "CREATE", kycStatus = "VERIFIED" } = req.body || {};
    const cleanId = String(userId).trim();
    if (!cleanId) return res.status(400).json({ ok: false, error: "User ID required" });
    if (operation === "DELETE") {
      store.wallets.delete(cleanId);
      store.users.delete(cleanId);
      persistState();
      return res.json({ ok: true, message: `Removed ${cleanId}` });
    }
    const w = getWallet(cleanId);
    if (operation === "TOGGLE_VIP") {
      w.vipVerified = !w.vipVerified;
      w.vipTier = w.vipVerified ? "VIP_VERIFIED" : "STANDARD";
    } else if (operation === "SET_KYC") {
      w.kycStatus = kycStatus;
    } else if (operation === "RESET_ROLLOVER") {
      w.rolloverCurrent = 0;
      w.rolloverTarget = 0;
    }
    persistState();
    res.json({ ok: true, message: `Applied ${operation} on ${cleanId}`, wallet: w });
  });

  router.post("/admin/agency/:id/review", requireAdmin, async (req, res) => {
    const item = store.agencyRequests.find((a) => a.id === req.params.id);
    if (!item) return res.status(404).json({ ok: false, error: "Not found" });
    const { decision = "APPROVE", reason = "" } = req.body || {};
    const w = getWallet(item.userId);
    if (decision === "APPROVE") {
      item.status = "APPROVED";
      const code = `AGT-${item.state.slice(0, 3).toUpperCase()}${Math.floor(10 + Math.random() * 89)}`;
      store.subAgents.unshift({ code, userId: item.userId, name: item.agencyName, tier: item.tier, state: item.state, turnover: 0, ggr: 0, commissionRate: 0.35, earned: 0 });
      w.agencyRole = item.tier;
      w.points += 500;
      persistState();
      await dispatchMultiChannelAlert(store, persistState, "AGENCY_APPROVED", `Agency Live: ${item.agencyName} (${code})`, `State: ${item.state}`, item);
      return res.json({ ok: true, message: `Approved ${item.agencyName} (${code})` });
    }
    item.status = "REJECTED";
    item.adminNote = reason;
    persistState();
    res.json({ ok: true, message: `Rejected ${item.id}` });
  });

  router.post("/admin/marketplace/:id/toggle", requireAdmin, (req, res) => {
    const item = store.sellerListings.find((s) => s.id === req.params.id);
    if (!item) return res.status(404).json({ ok: false, error: "Not found" });
    item.approved = !item.approved;
    persistState();
    res.json({ ok: true, message: `Toggled ${item.id}` });
  });

  router.post("/admin/forum/:id/pin", requireAdmin, (req, res) => {
    const post = store.forumPosts.find((p) => p.id === req.params.id);
    if (!post) return res.status(404).json({ ok: false, error: "Not found" });
    post.pinned = !post.pinned;
    persistState();
    res.json({ ok: true, message: `Toggled pin on ${post.id}` });
  });

  router.post("/admin/kyc/:userId/review", requireAdmin, async (req, res) => {
    const targetUserId = decodeURIComponent(req.params.userId);
    const record = store.kycRecords.get(targetUserId);
    if (!record) return res.status(404).json({ ok: false, error: "Not found" });
    const { decision = "APPROVE", reason = "" } = req.body || {};
    const w = getWallet(targetUserId);
    if (decision === "APPROVE") {
      record.status = "VERIFIED";
      w.kycStatus = "VERIFIED";
      w.points += 250;
      persistState();
      await dispatchMultiChannelAlert(store, persistState, "KYC_APPROVED", `KYC Verified: ${record.fullName}`, `User: ${targetUserId}`, record);
      return res.json({ ok: true, message: `Approved KYC for ${record.fullName}` });
    }
    record.status = "REJECTED";
    record.rejectionReason = reason;
    w.kycStatus = "REJECTED";
    persistState();
    res.json({ ok: true, message: `Rejected KYC for ${record.fullName}` });
  });

  router.post("/admin/withdrawals/:id/review", requireAdmin, async (req, res) => {
    const item = store.withdrawals.find((w) => w.id === req.params.id);
    if (!item || item.status !== "PENDING") return res.status(400).json({ ok: false, error: "Not pending" });
    const { decision = "APPROVE", reason = "" } = req.body || {};
    const w = getWallet(item.userId);
    if (decision === "APPROVE") {
      item.status = "APPROVED_PAID";
      item.adminNote = reason || "Paid";
      persistState();
      await dispatchMultiChannelAlert(store, persistState, "WITHDRAWAL_PAID", `Payout Disbursed: ₦${item.netAmount.toLocaleString()}`, `User: ${item.userId}`, item);
      return res.json({ ok: true, message: `Approved & Paid ${item.id}` });
    }
    item.status = "REJECTED";
    item.adminNote = reason;
    w.cash += item.amount;
    persistState();
    res.json({ ok: true, message: `Rejected & Refunded ${item.id}` });
=======
import express from "express";
import crypto from "crypto";
import {
  adsgamonStore,
  DEFAULT_USER_ID,
  getWallet,
  maskSecret,
  persistNow,
  pushNotification,
  recordWalletTransaction,
} from "./store.js";
import { dispatchSocialAlerts } from "./socialNotifier.js";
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

  function resolveRequestUser(req) {
    const authHeader = req.headers.authorization || "";
    const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    if (bearer && adsgamonStore.authSessions?.[bearer]) {
      const sid = adsgamonStore.authSessions[bearer];
      if (adsgamonStore.users[sid]) return adsgamonStore.users[sid];
    }
    const candidateId = String(req.query.userId || req.body?.userId || DEFAULT_USER_ID);
    return adsgamonStore.users[candidateId] || adsgamonStore.users[DEFAULT_USER_ID];
  }

  function sanitizeUser(u) {
    if (!u) return null;
    const { passwordHash: _pw, ...safe } = u;
    return safe;
  }

  function buildCreatorLeaderboard() {
    return Object.values(adsgamonStore.users)
      .filter((u) => u.isSeller || Number(u.creatorEarnings || 0) > 0)
      .sort((a, b) => Number(b.creatorEarnings || 0) - Number(a.creatorEarnings || 0))
      .slice(0, 20)
      .map((u, idx) => ({
        rank: idx + 1,
        userId: u.id,
        fullName: u.fullName,
        sellerTier: u.sellerTier || "CREATOR",
        kycStatus: u.kycStatus || "UNVERIFIED",
        creatorEarnings: Number(u.creatorEarnings || 0),
        referralCount: Number(u.referralCount || 0),
        vipTier: u.vipTier || "Free",
      }));
  }

  function buildMaskedGatewayState() {
    const g = adsgamonStore.gatewayConfig;
    return {
      ODDS_API_KEY: { configured: Boolean(g.ODDS_API_KEY), masked: maskSecret(g.ODDS_API_KEY) },
      SPORTMONKS_TOKEN: { configured: Boolean(g.SPORTMONKS_TOKEN), masked: maskSecret(g.SPORTMONKS_TOKEN) },
      PAYSTACK_SECRET_KEY: { configured: Boolean(g.PAYSTACK_SECRET_KEY), masked: maskSecret(g.PAYSTACK_SECRET_KEY) },
      PAYSTACK_PUBLIC_KEY: { configured: Boolean(g.PAYSTACK_PUBLIC_KEY), masked: maskSecret(g.PAYSTACK_PUBLIC_KEY) },
      FLUTTERWAVE_SECRET_KEY: { configured: Boolean(g.FLUTTERWAVE_SECRET_KEY), masked: maskSecret(g.FLUTTERWAVE_SECRET_KEY) },
      FLUTTERWAVE_WEBHOOK_HASH: { configured: Boolean(g.FLUTTERWAVE_WEBHOOK_HASH), masked: maskSecret(g.FLUTTERWAVE_WEBHOOK_HASH) },
      CRYPTO_WEBHOOK_SECRET: { configured: Boolean(g.CRYPTO_WEBHOOK_SECRET), masked: maskSecret(g.CRYPTO_WEBHOOK_SECRET) },
      TELEGRAM_BOT_TOKEN: { configured: Boolean(g.TELEGRAM_BOT_TOKEN), masked: maskSecret(g.TELEGRAM_BOT_TOKEN) },
      TELEGRAM_CHAT_ID: { configured: Boolean(g.TELEGRAM_CHAT_ID), masked: maskSecret(g.TELEGRAM_CHAT_ID) },
      WHATSAPP_WEBHOOK_URL: { configured: Boolean(g.WHATSAPP_WEBHOOK_URL), masked: maskSecret(g.WHATSAPP_WEBHOOK_URL) },
      XSPACE_WEBHOOK_URL: { configured: Boolean(g.XSPACE_WEBHOOK_URL), masked: maskSecret(g.XSPACE_WEBHOOK_URL) },
      TIKTOK_WEBHOOK_URL: { configured: Boolean(g.TIKTOK_WEBHOOK_URL), masked: maskSecret(g.TIKTOK_WEBHOOK_URL) },
      FACEBOOK_WEBHOOK_URL: { configured: Boolean(g.FACEBOOK_WEBHOOK_URL), masked: maskSecret(g.FACEBOOK_WEBHOOK_URL) },
      INSTAGRAM_WEBHOOK_URL: { configured: Boolean(g.INSTAGRAM_WEBHOOK_URL), masked: maskSecret(g.INSTAGRAM_WEBHOOK_URL) },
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

    const user = resolveRequestUser(req);
    const wallet = getWallet(user.id);

    res.json({
      user: sanitizeUser(user),
      wallet,
      matches: adsgamonStore.matches,
      matchesLastSyncAt: adsgamonStore.matchesLastSyncAt,
      bets: adsgamonStore.bets.filter(
        (b) => b.userId === user.id || user.id === DEFAULT_USER_ID || String(b.id).startsWith("bet_sample_")
      ),
      transactions: adsgamonStore.transactions.filter((t) => t.userId === user.id || user.id === DEFAULT_USER_ID).slice(0, 60),
      coupons: adsgamonStore.coupons.filter((c) => !c.sealed),
      jackpotPools: adsgamonStore.jackpotPools,
      jackpotEntries: adsgamonStore.jackpotEntries.slice(0, 15),
      virtuals: refreshVirtualSportsRound(),
      instantGamesHistory: adsgamonStore.instantGamesHistory.slice(0, 15),
      shop: adsgamonStore.shop,
      agent: adsgamonStore.agent,
      riskConfig: adsgamonStore.riskConfig,
      riskAlerts: adsgamonStore.riskAlerts,
      withdrawalRequests: adsgamonStore.withdrawalRequests.filter((w) => w.userId === user.id || user.id === DEFAULT_USER_ID),
      gateways: buildMaskedGatewayState(),
      featuredBookingCodes: Object.values(adsgamonStore.bookingCodes).slice(0, 6),
      notificationsFeed: adsgamonStore.notificationsFeed.slice(0, 40),
      myKycSubmissions: adsgamonStore.kycSubmissions.filter((k) => k.userId === user.id),
      sealedDeals: adsgamonStore.sealedDeals.filter((d) => d.approved && !d.sealed),
      creatorLeaderboard: buildCreatorLeaderboard(),
      forumPosts: adsgamonStore.forumPosts.slice(0, 30),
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
    const reqUser = resolveRequestUser(req);
    const {
      userId = reqUser.id,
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

      persistNow();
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

    persistNow();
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
    persistNow();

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
    persistNow();
    res.json({ success: true, bookingCode: entry });
  });

  router.get("/booking-codes/:code", (req, res) => {
    const code = String(req.params.code || "").trim().toUpperCase();
    const found = adsgamonStore.bookingCodes[code];
    if (!found) {
      return res.status(404).json({ error: `Booking code '${code}' not found or expired.` });
    }
    found.usesCount += 1;
    persistNow();
    res.json({ success: true, bookingCode: found });
  });

  // 6. WALLET, GATEWAYS, PAYSTACK/FLUTTERWAVE VERIFY & 3 BONUS TRIGGERS
  function applyDepositAndBonus({ userId, amount, gateway, couponCode = "", metadata = {} }) {
    const { wallet, tx } = recordWalletTransaction({
      userId,
      type: "DEPOSIT",
      walletBucket: "MAIN",
      delta: amount,
      gateway,
      metadata: { channel: gateway, couponApplied: couponCode || null, ...metadata },
    });

    let bonusGranted = 0;
    const cleanCode = String(couponCode || "").trim().toUpperCase();
    if (cleanCode) {
      const cp = adsgamonStore.coupons.find((c) => c.code === cleanCode && c.active && !c.sealed);
      if (cp && amount >= cp.minDeposit && cp.usageCount < cp.maxUsage) {
        bonusGranted =
          cp.discountType === "BONUS_MATCH"
            ? Math.min(150000, Number(((amount * cp.value) / 100).toFixed(2)))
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
    } else if (wallet.welcomeBonusStatus === "ELIGIBLE" && amount >= 1000) {
      bonusGranted = Math.min(100000, amount * 2);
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
    return { wallet, tx, bonusGranted };
  }

  router.post("/wallet/deposit", (req, res) => {
    const reqUser = resolveRequestUser(req);
    const { userId = reqUser.id, amount = 0, gateway = "PAYSTACK", couponCode = "" } = req.body || {};
    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount < 100) {
      return res.status(400).json({ error: "Minimum deposit is ₦100." });
    }

    const { wallet, tx, bonusGranted } = applyDepositAndBonus({
      userId,
      amount: numAmount,
      gateway,
      couponCode,
    });

    pushNotification({
      category: "WALLET",
      title: `Deposit Credited: ₦${numAmount.toLocaleString()}`,
      message: `${gateway} payment confirmed${bonusGranted > 0 ? ` + ₦${bonusGranted.toLocaleString()} bonus` : ""}.`,
      severity: "success",
    });
    persistNow();

    res.json({ success: true, bonusGranted, wallet, tx });
  });

  router.post("/payments/verify", async (req, res) => {
    const reqUser = resolveRequestUser(req);
    const {
      userId = reqUser.id,
      gateway = "PAYSTACK",
      reference = "",
      amount = 0,
      couponCode = "",
    } = req.body || {};

    const cleanRef = String(reference || "").trim();
    if (!cleanRef) {
      return res.status(400).json({ error: "Payment reference is required for verification." });
    }

    const existing = adsgamonStore.transactions.find((t) => t.metadata?.gatewayRef === cleanRef);
    if (existing) {
      return res.json({
        success: true,
        duplicate: true,
        wallet: getWallet(userId),
        tx: existing,
      });
    }

    let verifiedAmount = Number(amount || 0);
    let verifiedMode = "SANDBOX";

    if (gateway === "PAYSTACK" && adsgamonStore.gatewayConfig.PAYSTACK_SECRET_KEY && !cleanRef.startsWith("SANDBOX-")) {
      try {
        const verifyRes = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(cleanRef)}`, {
          headers: { Authorization: `Bearer ${adsgamonStore.gatewayConfig.PAYSTACK_SECRET_KEY}` },
          signal: AbortSignal.timeout(5000),
        });
        const verifyJson = await verifyRes.json();
        if (!verifyRes.ok || verifyJson?.data?.status !== "success") {
          return res.status(400).json({ error: verifyJson?.message || "Paystack verification failed." });
        }
        verifiedAmount = Number((verifyJson.data.amount || 0) / 100);
        verifiedMode = "LIVE_PAYSTACK";
      } catch (err) {
        return res.status(502).json({ error: `Paystack verification error: ${err?.message || "timeout"}` });
      }
    } else if (
      gateway === "FLUTTERWAVE" &&
      adsgamonStore.gatewayConfig.FLUTTERWAVE_SECRET_KEY &&
      !cleanRef.startsWith("SANDBOX-")
    ) {
      try {
        const verifyRes = await fetch(
          `https://api.flutterwave.com/v3/transactions/${encodeURIComponent(cleanRef)}/verify`,
          {
            headers: { Authorization: `Bearer ${adsgamonStore.gatewayConfig.FLUTTERWAVE_SECRET_KEY}` },
            signal: AbortSignal.timeout(5000),
          }
        );
        const verifyJson = await verifyRes.json();
        if (!verifyRes.ok || verifyJson?.data?.status !== "successful") {
          return res.status(400).json({ error: verifyJson?.message || "Flutterwave verification failed." });
        }
        verifiedAmount = Number(verifyJson.data.amount || 0);
        verifiedMode = "LIVE_FLUTTERWAVE";
      } catch (err) {
        return res.status(502).json({ error: `Flutterwave verification error: ${err?.message || "timeout"}` });
      }
    }

    if (!Number.isFinite(verifiedAmount) || verifiedAmount < 100) {
      return res.status(400).json({ error: "Verified deposit amount must be at least ₦100." });
    }

    const { wallet, tx, bonusGranted } = applyDepositAndBonus({
      userId,
      amount: verifiedAmount,
      gateway,
      couponCode,
      metadata: { gatewayRef: cleanRef, verifiedMode },
    });

    adsgamonStore.webhookLogs.unshift({
      id: `whk_${crypto.randomBytes(4).toString("hex")}`,
      provider: gateway,
      event: "charge.verify",
      reference: cleanRef,
      amount: verifiedAmount,
      status: "PROCESSED",
      createdAt: new Date().toISOString(),
    });

    pushNotification({
      category: "WALLET",
      title: `${gateway} Deposit Verified`,
      message: `₦${verifiedAmount.toLocaleString()} credited cleanly (${verifiedMode}).`,
      severity: "success",
    });
    persistNow();

    res.json({ success: true, verifiedMode, bonusGranted, wallet, tx });
  });

  router.post("/wallet/withdraw", async (req, res) => {
    const reqUser = resolveRequestUser(req);
    const { userId = reqUser.id, amount = 0, gateway = "BANK_USSD", destination = "" } = req.body || {};
    const user = adsgamonStore.users[userId] || reqUser;
    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount < 500) {
      return res.status(400).json({ error: "Minimum withdrawal is ₦500." });
    }
    if (!destination.trim()) {
      return res.status(400).json({ error: "Provide bank account or USDT wallet destination." });
    }
    if (numAmount > 50000 && user.kycStatus !== "VERIFIED") {
      return res.status(403).json({
        error: "Withdrawals over ₦50,000 require KYC Verification or Verification Token activation.",
        requiresKyc: true,
      });
    }

    try {
      const { wallet, tx } = recordWalletTransaction({
        userId: user.id,
        type: "WITHDRAWAL",
        walletBucket: "MAIN",
        delta: -numAmount,
        gateway,
        metadata: { destination: destination.trim(), status: "PENDING_APPROVAL" },
      });

      const reqItem = {
        id: `wd_${crypto.randomBytes(4).toString("hex")}`,
        reference: tx.reference,
        userId: user.id,
        userName: user.fullName || "AdSGamOn Player",
        amount: numAmount,
        gateway,
        destination: destination.trim(),
        status: "PENDING",
        createdAt: new Date().toISOString(),
      };
      adsgamonStore.withdrawalRequests.unshift(reqItem);
      persistNow();

      dispatchSocialAlerts({
        eventType: "WITHDRAWAL_REQUEST",
        category: "WALLET",
        title: `New Withdrawal Request: ₦${numAmount.toLocaleString()}`,
        message: `${reqItem.userName} requested ${gateway} payout to ${reqItem.destination} (Ref: ${reqItem.reference}).`,
        metadata: { withdrawalId: reqItem.id, userId: user.id, amount: numAmount },
      }).catch(() => {});

      res.json({ success: true, withdrawal: reqItem, wallet, tx });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post("/wallet/activate-bonus", (req, res) => {
    const reqUser = resolveRequestUser(req);
    const { userId = reqUser.id, trigger, code = "" } = req.body || {};
    const wallet = getWallet(userId);
    const cleanCode = String(code || "").trim().toUpperCase();

    if (trigger === "COUPON") {
      const cp = adsgamonStore.coupons.find((c) => c.code === cleanCode && c.active && !c.sealed);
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
      persistNow();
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
      persistNow();
      return res.json({ success: true, reward, message: `Referral bonus unlocked (+₦3,500 & +250 AdSCoins)!`, wallet });
    }

    return res.status(400).json({ error: "Unsupported bonus trigger." });
  });

  // 7. DAILY CHECK-IN SPIN WHEEL & ADSCOIN LOYALTY
  router.post("/loyalty/daily-checkin", (req, res) => {
    const reqUser = resolveRequestUser(req);
    const { userId = reqUser.id } = req.body || {};
    const user = adsgamonStore.users[userId] || reqUser;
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

    persistNow();
    res.json({ success: true, prize: selected, streak: user.checkInStreak, wallet });
  });

  router.post("/loyalty/redeem", (req, res) => {
    const reqUser = resolveRequestUser(req);
    const { userId = reqUser.id, coins = 500, targetBucket = "BONUS" } = req.body || {};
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
      persistNow();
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
    const reqUser = resolveRequestUser(req);
    const { userId = reqUser.id, matchId, pick, odds = 1.85, stake = 500 } = req.body || {};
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

      persistNow();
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
    const reqUser = resolveRequestUser(req);
    const { userId = reqUser.id, stake = 500, autoCashout = 2.0 } = req.body || {};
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
      persistNow();

      res.json({ success: true, round: roundRecord, crashPoint, wallet: getWallet(userId) });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post("/games/spin/play", (req, res) => {
    const reqUser = resolveRequestUser(req);
    const { userId = reqUser.id, stake = 200, pickColor = "YELLOW" } = req.body || {};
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
      persistNow();
      res.json({ success: true, round: roundRecord, wallet: getWallet(userId) });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post("/games/penalty/play", (req, res) => {
    const reqUser = resolveRequestUser(req);
    const { userId = reqUser.id, stake = 300, zone = "TOP_LEFT" } = req.body || {};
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
      persistNow();
      res.json({ success: true, round: roundRecord, wallet: getWallet(userId) });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // 10. SUPER JACKPOT & WEEKLY 1X2 POOLS
  router.post("/jackpot/submit", (req, res) => {
    const reqUser = resolveRequestUser(req);
    const { userId = reqUser.id, poolId, picks } = req.body || {};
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
      persistNow();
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
    persistNow();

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
    persistNow();
    res.json({ success: true, report, shop: adsgamonStore.shop });
  });

  // 12. AGENT NETWORK PLATFORM
  router.post("/agent/fund", (req, res) => {
    const amount = Number(req.body?.amount || 0);
    if (!Number.isFinite(amount) || amount < 1000) {
      return res.status(400).json({ error: "Minimum agent wallet top-up is ₦1,000." });
    }
    adsgamonStore.agent.walletBalance = Number((adsgamonStore.agent.walletBalance + amount).toFixed(2));
    persistNow();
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
    persistNow();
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
    persistNow();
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

  // 13. KYC REAL-LIFE VERIFICATION & TOKEN / VIP PASS PURCHASE
  router.post("/kyc/submit", async (req, res) => {
    const reqUser = resolveRequestUser(req);
    const {
      fullName = reqUser.fullName,
      idType = "NIN",
      idNumber = "",
      dob = "",
      country = "Nigeria",
      documentRef = "",
      selfieRef = "",
    } = req.body || {};

    const cleanNum = String(idNumber || "").trim();
    if (!cleanNum || cleanNum.length < 5) {
      return res.status(400).json({ error: "Enter a valid National ID, BVN, Driver's License, or Passport number." });
    }
    if (!dob.trim()) {
      return res.status(400).json({ error: "Date of birth is required for identity compliance." });
    }

    const maskedNum =
      cleanNum.length > 4
        ? `${idType}-****${cleanNum.slice(-4)}`
        : `${idType}-${cleanNum}`;

    const submission = {
      id: `kyc_${crypto.randomBytes(4).toString("hex")}`,
      userId: reqUser.id,
      fullName: String(fullName || reqUser.fullName).trim(),
      email: reqUser.email,
      idType: String(idType).toUpperCase(),
      idNumberMasked: maskedNum,
      dob: dob.trim(),
      country: country.trim() || "Nigeria",
      documentRef: String(documentRef || `${idType}_DOC_UPLOADED.pdf`).trim(),
      selfieRef: String(selfieRef || "LIVE_SELFIE_CAPTURE.jpg").trim(),
      status: "PENDING_REVIEW",
      tier: "STANDARD_DOC",
      adminNote: "",
      submittedAt: new Date().toISOString(),
      reviewedAt: null,
    };

    adsgamonStore.kycSubmissions.unshift(submission);
    reqUser.kycStatus = "PENDING_REVIEW";
    persistNow();

    dispatchSocialAlerts({
      eventType: "KYC_SUBMITTED",
      category: "KYC",
      title: `New Real-Life KYC Submission: ${submission.fullName}`,
      message: `${submission.idType} (${submission.idNumberMasked}, ${submission.country}) awaiting Admin review.`,
      metadata: { kycId: submission.id, userId: reqUser.id },
    }).catch(() => {});

    res.json({ success: true, submission, user: sanitizeUser(reqUser) });
  });

  router.post("/kyc/purchase-verify", async (req, res) => {
    const reqUser = resolveRequestUser(req);
    const { packageId = "VERIFICATION_TOKEN", paymentMethod = "WALLET" } = req.body || {};
    const isVip = packageId === "VIP_VERIFIED_PASS";
    const cost = isVip ? 15000 : 2500;
    const label = isVip ? "VIP Verified Pro Bundle + 4K Stream" : "Instant KYC Verification Token";

    try {
      if (paymentMethod === "WALLET") {
        recordWalletTransaction({
          userId: reqUser.id,
          type: "MARKETPLACE_BUY",
          walletBucket: "MAIN",
          delta: -cost,
          gateway: "INTERNAL",
          metadata: { packageId, label },
        });
      }

      if (isVip) {
        recordWalletTransaction({
          userId: reqUser.id,
          type: "BONUS_CREDIT",
          walletBucket: "BONUS",
          delta: 10000,
          gateway: "INTERNAL",
          metadata: { reason: "VIP Verified Pro Bundle Bonus" },
        });
        reqUser.vipTier = "VIP";
        reqUser.subscriptionPlan = "VIP";
        reqUser.kycTier = "VIP_VERIFIED";
      } else {
        reqUser.kycTier = "PRIORITY_TOKEN";
      }

      reqUser.kycStatus = "VERIFIED";

      const submission = {
        id: `kyc_${crypto.randomBytes(4).toString("hex")}`,
        userId: reqUser.id,
        fullName: reqUser.fullName,
        email: reqUser.email,
        idType: isVip ? "VIP_PASS" : "VERIFICATION_TOKEN",
        idNumberMasked: `${isVip ? "VIP" : "TKN"}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`,
        dob: "Verified Pass",
        country: "Global",
        documentRef: `${packageId}_RECEIPT`,
        selfieRef: "INSTANT_PASS",
        status: "VERIFIED",
        tier: reqUser.kycTier,
        adminNote: `Verified via ${label}`,
        submittedAt: new Date().toISOString(),
        reviewedAt: new Date().toISOString(),
      };
      adsgamonStore.kycSubmissions.unshift(submission);
      persistNow();

      dispatchSocialAlerts({
        eventType: "KYC_TOKEN_PURCHASED",
        category: "KYC",
        title: `KYC Verified via Token Purchase: ${reqUser.fullName}`,
        message: `${label} (₦${cost.toLocaleString()}) activated verified limits & marketplace access.`,
        metadata: { userId: reqUser.id, packageId, cost },
      }).catch(() => {});

      res.json({
        success: true,
        user: sanitizeUser(reqUser),
        wallet: getWallet(reqUser.id),
        submission,
      });
    } catch (err) {
      res.status(400).json({ error: err.message || "Purchase failed." });
    }
  });

  // 14. USER-FACING MARKETPLACE (BUYING + APPLY TO BECOME SELLER + FORUM + LEADERBOARD ONLY)
  router.get("/marketplace", (req, res) => {
    const reqUser = resolveRequestUser(req);
    res.json({
      deals: adsgamonStore.sealedDeals.filter((d) => d.approved && !d.sealed),
      leaderboard: buildCreatorLeaderboard(),
      forumPosts: adsgamonStore.forumPosts.slice(0, 40),
      myOrders: adsgamonStore.dealOrders.filter((o) => o.buyerId === reqUser.id),
      myAgencyRequests: adsgamonStore.agencyRequests.filter((r) => r.userId === reqUser.id),
      user: sanitizeUser(reqUser),
      wallet: getWallet(reqUser.id),
    });
  });

  router.post("/marketplace/buy", async (req, res) => {
    const reqUser = resolveRequestUser(req);
    const { dealId } = req.body || {};
    const deal = adsgamonStore.sealedDeals.find((d) => d.id === dealId);
    if (!deal || !deal.approved) {
      return res.status(404).json({ error: "Deal not found or not released yet." });
    }
    if (deal.sealed) {
      return res.status(409).json({ error: "This coupon deal has been sealed by Admin." });
    }
    if (deal.soldCount >= deal.totalSlots) {
      return res.status(409).json({ error: "All slots for this deal are sold out." });
    }

    try {
      const { wallet } = recordWalletTransaction({
        userId: reqUser.id,
        type: "MARKETPLACE_BUY",
        walletBucket: "MAIN",
        delta: -deal.priceNgn,
        gateway: "INTERNAL",
        metadata: { dealId: deal.id, title: deal.title, couponCode: deal.couponCode },
      });

      deal.soldCount += 1;

      if (deal.category === "VERIFICATION_TOKEN" || deal.category === "VIP_PASS") {
        reqUser.kycStatus = "VERIFIED";
        reqUser.kycTier = deal.category === "VIP_PASS" ? "VIP_VERIFIED" : "PRIORITY_TOKEN";
        if (deal.category === "VIP_PASS") {
          reqUser.vipTier = "VIP";
          reqUser.subscriptionPlan = "VIP";
          recordWalletTransaction({
            userId: reqUser.id,
            type: "BONUS_CREDIT",
            walletBucket: "BONUS",
            delta: 10000,
            gateway: "INTERNAL",
            metadata: { dealId: deal.id },
          });
        }
      }

      if (deal.sellerId && deal.sellerId !== "PLATFORM" && adsgamonStore.users[deal.sellerId]) {
        const creatorShare = Number((deal.priceNgn * (deal.payoutRate || 0.75)).toFixed(2));
        const seller = adsgamonStore.users[deal.sellerId];
        seller.creatorEarnings = Number(((seller.creatorEarnings || 0) + creatorShare).toFixed(2));
        recordWalletTransaction({
          userId: seller.id,
          type: "CREATOR_PAYOUT",
          walletBucket: "MAIN",
          delta: creatorShare,
          gateway: "INTERNAL",
          metadata: { fromDeal: deal.title, buyer: reqUser.fullName },
        });
      }

      const order = {
        id: `ord_${crypto.randomBytes(4).toString("hex")}`,
        dealId: deal.id,
        dealTitle: deal.title,
        category: deal.category,
        couponCode: deal.couponCode,
        buyerId: reqUser.id,
        buyerName: reqUser.fullName,
        priceNgn: deal.priceNgn,
        status: "RELEASED",
        createdAt: new Date().toISOString(),
      };
      adsgamonStore.dealOrders.unshift(order);

      pushNotification({
        category: "DEAL",
        title: `Deal Unlocked: ${deal.title}`,
        message: `${reqUser.fullName} purchased ${deal.category}. Voucher ${deal.couponCode} activated.`,
        severity: "success",
      });
      persistNow();

      res.json({
        success: true,
        order,
        user: sanitizeUser(reqUser),
        wallet: getWallet(reqUser.id),
      });
    } catch (err) {
      res.status(400).json({ error: err.message || "Purchase could not be completed." });
    }
  });

  router.post("/marketplace/apply-seller", async (req, res) => {
    const reqUser = resolveRequestUser(req);
    const {
      applicantName = reqUser.fullName,
      email = reqUser.email,
      businessName = "",
      channelType = "TIPSTER_SELLER",
      region = "Lagos, Nigeria",
      socialHandle = "",
      pitch = "",
    } = req.body || {};

    if (!businessName.trim() || !pitch.trim()) {
      return res.status(400).json({ error: "Provide your Brand/Agency name and audience pitch." });
    }

    const requestItem = {
      id: `agreq_${crypto.randomBytes(4).toString("hex")}`,
      userId: reqUser.id,
      applicantName: String(applicantName || reqUser.fullName).trim(),
      email: String(email || reqUser.email).trim(),
      businessName: businessName.trim(),
      channelType,
      region: region.trim(),
      socialHandle: socialHandle.trim(),
      pitch: pitch.trim(),
      status: "PENDING",
      commissionRate: channelType === "AGENCY" ? 0.14 : 0.75,
      createdAt: new Date().toISOString(),
      reviewedAt: null,
    };

    adsgamonStore.agencyRequests.unshift(requestItem);
    persistNow();

    dispatchSocialAlerts({
      eventType: "AGENCY_REQUEST",
      category: "AGENCY",
      title: `New ${channelType === "AGENCY" ? "Agency Partner" : "Seller"} Request: ${requestItem.businessName}`,
      message: `${requestItem.applicantName} (${requestItem.region}) applied: "${requestItem.pitch.slice(0, 110)}"`,
      metadata: { requestId: requestItem.id, channelType },
    }).catch(() => {});

    res.json({ success: true, request: requestItem });
  });

  router.post("/forum/posts", (req, res) => {
    const reqUser = resolveRequestUser(req);
    const { title = "", body = "", category = "MONETIZATION" } = req.body || {};
    if (!title.trim() || !body.trim()) {
      return res.status(400).json({ error: "Title and post message are required." });
    }

    const badge = reqUser.isSeller
      ? `${reqUser.sellerTier || "SELLER"} · ${reqUser.kycStatus}`
      : `${reqUser.vipTier} · ${reqUser.kycStatus === "VERIFIED" ? "VERIFIED" : "MEMBER"}`;

    const post = {
      id: `frm_${crypto.randomBytes(4).toString("hex")}`,
      authorId: reqUser.id,
      authorName: reqUser.fullName,
      authorBadge: badge,
      title: title.trim().slice(0, 140),
      body: body.trim().slice(0, 1000),
      category: String(category).toUpperCase(),
      likes: 0,
      replies: [],
      createdAt: new Date().toISOString(),
    };
    adsgamonStore.forumPosts.unshift(post);
    persistNow();
    res.json({ success: true, post, forumPosts: adsgamonStore.forumPosts.slice(0, 40) });
  });

  router.post("/forum/posts/:id/like", (req, res) => {
    const post = adsgamonStore.forumPosts.find((p) => p.id === req.params.id);
    if (!post) return res.status(404).json({ error: "Post not found." });
    post.likes = (post.likes || 0) + 1;
    persistNow();
    res.json({ success: true, post });
  });

  router.post("/forum/posts/:id/reply", (req, res) => {
    const reqUser = resolveRequestUser(req);
    const post = adsgamonStore.forumPosts.find((p) => p.id === req.params.id);
    if (!post) return res.status(404).json({ error: "Post not found." });
    const text = String(req.body?.text || "").trim();
    if (!text) return res.status(400).json({ error: "Reply message cannot be empty." });

    const reply = {
      id: `rep_${crypto.randomBytes(3).toString("hex")}`,
      authorName: reqUser.fullName,
      text: text.slice(0, 500),
      createdAt: new Date().toISOString(),
    };
    post.replies.push(reply);
    persistNow();
    res.json({ success: true, reply, post });
  });

  // 15. LIVE NOTIFICATIONS FEED
  router.get("/notifications", (req, res) => {
    const cat = String(req.query.category || "").toUpperCase();
    const list = cat && cat !== "ALL"
      ? adsgamonStore.notificationsFeed.filter((n) => n.category === cat)
      : adsgamonStore.notificationsFeed;
    res.json({ notifications: list.slice(0, 60) });
  });

  // 16. ADMIN CONTROL PLATFORM (ONLY FOR STANDALONE /admin DIRECTORY)
  router.get("/admin/overview", requireAdSGamOnAdmin, (_req, res) => {
    const usersWithWallets = Object.values(adsgamonStore.users).map((u) => ({
      ...sanitizeUser(u),
      wallet: getWallet(u.id),
    }));
    res.json({
      users: usersWithWallets,
      kycSubmissions: adsgamonStore.kycSubmissions,
      withdrawalRequests: adsgamonStore.withdrawalRequests,
      agencyRequests: adsgamonStore.agencyRequests,
      sealedDeals: adsgamonStore.sealedDeals,
      dealOrders: adsgamonStore.dealOrders.slice(0, 50),
      coupons: adsgamonStore.coupons,
      riskConfig: adsgamonStore.riskConfig,
      riskAlerts: adsgamonStore.riskAlerts,
      gateways: buildMaskedGatewayState(),
      webhookLogs: adsgamonStore.webhookLogs.slice(0, 40),
      socialDispatchLogs: adsgamonStore.socialDispatchLogs.slice(0, 40),
      creatorLeaderboard: buildCreatorLeaderboard(),
      matches: adsgamonStore.matches,
    });
  });

  router.post("/admin/users/:userId/balance", requireAdSGamOnAdmin, (req, res) => {
    const targetUser = adsgamonStore.users[req.params.userId];
    if (!targetUser) return res.status(404).json({ error: "User account not found." });

    const {
      action = "ADD",
      bucket = "MAIN",
      amount = 0,
      vipTier,
      status,
      kycStatus,
      note = "Admin balance adjustment",
    } = req.body || {};

    const wallet = getWallet(targetUser.id);
    const numAmount = Number(amount || 0);

    try {
      if (Number.isFinite(numAmount) && (numAmount > 0 || action === "SET")) {
        let delta = 0;
        const currentVal =
          bucket === "MAIN"
            ? wallet.mainBalance
            : bucket === "BONUS"
              ? wallet.bonusBalance
              : wallet.adscoinPoints;

        if (action === "ADD") delta = Math.abs(numAmount);
        else if (action === "REMOVE") delta = -Math.min(currentVal, Math.abs(numAmount));
        else if (action === "SET") delta = Math.max(0, numAmount) - currentVal;

        if (delta !== 0) {
          recordWalletTransaction({
            userId: targetUser.id,
            type: "ADMIN_ADJUST",
            walletBucket: bucket,
            delta,
            gateway: "ADMIN_DESK",
            metadata: { action, note },
          });
        }
      }

      if (vipTier) {
        targetUser.vipTier = vipTier;
        targetUser.subscriptionPlan = vipTier;
      }
      if (status) targetUser.status = status;
      if (kycStatus) targetUser.kycStatus = kycStatus;

      pushNotification({
        category: "WALLET",
        title: `Admin Updated ${targetUser.fullName}`,
        message: `${action} ${bucket}: ${note}`,
        severity: "info",
      });
      persistNow();

      res.json({
        success: true,
        user: { ...sanitizeUser(targetUser), wallet: getWallet(targetUser.id) },
      });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  router.post("/admin/kyc/:id/decision", requireAdSGamOnAdmin, async (req, res) => {
    const kyc = adsgamonStore.kycSubmissions.find((k) => k.id === req.params.id);
    if (!kyc) return res.status(404).json({ error: "KYC submission not found." });

    const decision = req.body?.decision === "REJECT" ? "REJECTED" : "VERIFIED";
    const adminNote = String(req.body?.adminNote || "").trim();

    kyc.status = decision;
    kyc.adminNote = adminNote || (decision === "VERIFIED" ? "Approved by Compliance Admin" : "Documents unreadable/mismatched");
    kyc.reviewedAt = new Date().toISOString();

    const user = adsgamonStore.users[kyc.userId];
    if (user) {
      user.kycStatus = decision;
      if (decision === "VERIFIED" && user.kycTier === "BASIC") {
        user.kycTier = "FULL_KYC";
      }
    }
    persistNow();

    dispatchSocialAlerts({
      eventType: `KYC_${decision}`,
      category: "KYC",
      title: `KYC ${decision}: ${kyc.fullName}`,
      message: `${kyc.idType} (${kyc.idNumberMasked}) marked ${decision}. Note: ${kyc.adminNote}`,
      metadata: { kycId: kyc.id, decision },
    }).catch(() => {});

    res.json({ success: true, submission: kyc, user: sanitizeUser(user) });
  });

  router.post("/admin/sellers/:id/decision", requireAdSGamOnAdmin, async (req, res) => {
    const agReq = adsgamonStore.agencyRequests.find((a) => a.id === req.params.id);
    if (!agReq) return res.status(404).json({ error: "Seller/Agency application not found." });

    const decision = req.body?.decision === "REJECT" ? "REJECTED" : "APPROVED";
    agReq.status = decision;
    agReq.reviewedAt = new Date().toISOString();

    const user = adsgamonStore.users[agReq.userId];
    if (user && decision === "APPROVED") {
      user.isSeller = true;
      user.sellerTier = agReq.channelType === "AGENCY" ? "ELITE_AGENCY" : "VERIFIED_SELLER";
    }
    persistNow();

    dispatchSocialAlerts({
      eventType: `SELLER_${decision}`,
      category: "AGENCY",
      title: `Seller/Agency ${decision}: ${agReq.businessName}`,
      message: `${agReq.applicantName} (${agReq.channelType}) application ${decision}.`,
      metadata: { requestId: agReq.id, decision },
    }).catch(() => {});

    res.json({ success: true, request: agReq, user: sanitizeUser(user) });
  });

  router.post("/admin/deals", requireAdSGamOnAdmin, (req, res) => {
    const {
      dealId,
      action = "CREATE",
      title = "",
      description = "",
      category = "SEALED_COUPON",
      priceNgn = 2500,
      discountPercent = 20,
      couponCode = "ADSGAMON100",
      totalSlots = 200,
      sellerId = "PLATFORM",
      sellerName = "AdSGamOn Official Trust",
    } = req.body || {};

    if (dealId) {
      const target = adsgamonStore.sealedDeals.find((d) => d.id === dealId);
      if (!target) return res.status(404).json({ error: "Deal not found." });
      if (action === "TOGGLE_SEAL") target.sealed = !target.sealed;
      if (action === "TOGGLE_APPROVE") target.approved = !target.approved;
      if (action === "UPDATE_COUPON" && couponCode) target.couponCode = String(couponCode).toUpperCase();
      persistNow();
      return res.json({ success: true, deal: target, sealedDeals: adsgamonStore.sealedDeals });
    }

    if (!title.trim()) {
      return res.status(400).json({ error: "Deal title is required." });
    }

    const created = {
      id: `deal_${crypto.randomBytes(4).toString("hex")}`,
      sellerId,
      sellerName,
      title: title.trim(),
      description: description.trim() || "Admin released exclusive voucher & betting deal.",
      category,
      priceNgn: Math.max(100, Number(priceNgn)),
      discountPercent: Math.max(0, Math.min(90, Number(discountPercent))),
      couponCode: String(couponCode).trim().toUpperCase(),
      totalSlots: Math.max(1, Number(totalSlots)),
      soldCount: 0,
      payoutRate: sellerId === "PLATFORM" ? 0 : 0.75,
      sealed: false,
      approved: true,
      rating: 5.0,
      createdAt: new Date().toISOString(),
    };
    adsgamonStore.sealedDeals.unshift(created);
    pushNotification({
      category: "DEAL",
      title: `New Coupon Deal Released: ${created.title}`,
      message: `Now live on Deals Marketplace for ₦${created.priceNgn.toLocaleString()}.`,
      severity: "info",
    });
    persistNow();
    res.json({ success: true, deal: created, sealedDeals: adsgamonStore.sealedDeals });
  });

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
    persistNow();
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
    persistNow();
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
    pushNotification({
      category: "MATCH_END",
      title: `Settled: ${m.homeTeam} ${m.homeScore} - ${m.awayScore} ${m.awayTeam}`,
      message: `${settledCount} sportsbook ticket(s) processed automatically.`,
      matchId: m.id,
      severity: "success",
    });
    persistNow();
    res.json({ success: true, match: m, settledTickets: settledCount, bets: adsgamonStore.bets, wallet: getWallet(DEFAULT_USER_ID) });
  });

  router.post("/admin/coupons", requireAdSGamOnAdmin, (req, res) => {
    const { code, discountType = "FREE_BET", value = 2500, minDeposit = 0, rolloverMult = 3, sealToggle = false } = req.body || {};
    const cleanCode = String(code || "").trim().toUpperCase();
    if (!cleanCode || cleanCode.length < 3) {
      return res.status(400).json({ error: "Coupon code must be at least 3 characters." });
    }
    const existing = adsgamonStore.coupons.find((c) => c.code === cleanCode);
    if (existing) {
      if (sealToggle) existing.sealed = !existing.sealed;
      else existing.active = !existing.active;
      persistNow();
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
      sealed: false,
      expiresAt: "2027-12-31T23:59:59.000Z",
    };
    adsgamonStore.coupons.unshift(created);
    persistNow();
    res.json({ success: true, coupon: created, coupons: adsgamonStore.coupons });
  });

  router.post("/admin/gateways", requireAdSGamOnAdmin, (req, res) => {
    const allowed = [
      "ODDS_API_KEY",
      "SPORTMONKS_TOKEN",
      "PAYSTACK_SECRET_KEY",
      "PAYSTACK_PUBLIC_KEY",
      "FLUTTERWAVE_SECRET_KEY",
      "FLUTTERWAVE_WEBHOOK_HASH",
      "CRYPTO_WEBHOOK_SECRET",
      "TELEGRAM_BOT_TOKEN",
      "TELEGRAM_CHAT_ID",
      "WHATSAPP_WEBHOOK_URL",
      "XSPACE_WEBHOOK_URL",
      "TIKTOK_WEBHOOK_URL",
      "FACEBOOK_WEBHOOK_URL",
      "INSTAGRAM_WEBHOOK_URL",
    ];
    for (const key of allowed) {
      const val = req.body?.[key];
      if (typeof val === "string" && val.trim().length > 0 && !val.includes("****")) {
        adsgamonStore.gatewayConfig[key] = val.trim();
      }
    }
    persistNow();
    res.json({ success: true, gateways: buildMaskedGatewayState() });
  });

  router.post("/admin/webhooks/test", requireAdSGamOnAdmin, async (_req, res) => {
    const results = await dispatchSocialAlerts({
      eventType: "ADMIN_TEST_ALERT",
      category: "INFO",
      title: "AdSGamOn Webhook Dispatch Verification",
      message: "Live test alert triggered from Admin Control Suite across Telegram & Social Webhooks.",
      metadata: { timestamp: new Date().toISOString() },
    });
    res.json({ success: true, results, socialDispatchLogs: adsgamonStore.socialDispatchLogs.slice(0, 20) });
  });

  router.post("/admin/withdrawals/:id/decision", requireAdSGamOnAdmin, async (req, res) => {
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
    persistNow();

    dispatchSocialAlerts({
      eventType: `WITHDRAWAL_${decision}`,
      category: "WALLET",
      title: `Withdrawal ${decision}: ₦${wd.amount.toLocaleString()}`,
      message: `${wd.userName} (${wd.reference}) marked ${decision}.`,
      metadata: { withdrawalId: wd.id, status: decision },
    }).catch(() => {});

    res.json({ success: true, withdrawal: wd, wallet: getWallet(wd.userId || DEFAULT_USER_ID) });
>>>>>>> c3386e64256e03312a6ac22b938bb3622183986c
  });

  return router;
}
