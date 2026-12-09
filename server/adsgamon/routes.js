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
  });

  return router;
}
