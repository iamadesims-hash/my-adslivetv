import crypto from "crypto";
import express from "express";
import {
  DEFAULT_USER_ID,
  adsgamonStore,
  extractBearerOrAdminToken,
  getWallet,
  isAuthorizedAdminToken,
  persistNow as persistAdSGamOnNow,
  recordWalletTransaction,
  resolveVerifiedActorUser,
} from "../adsgamon/store.js";
import { awardExpressEarning } from "./engine.js";
import { evaluateFraudRisk, generateYieldCoach } from "./geminiOptimizer.js";
import {
  DAILY_QUEST_TEMPLATES,
  EXPRESS_ACTION_TYPES,
  buildLeaderboard,
  buildUserQuests,
  earningsStore,
  ensureDailyBudgetFresh,
  getOrCreateProfile,
  getStreakMultiplier,
  getTodayKey,
  logEarningsAdmin,
  maskDisplayName,
  persistEarningsNow,
  resolveTier,
  schedulePersistEarnings,
} from "./store.js";
import { broadcastEarningsEvent } from "./wsHub.js";

export function createEarningsExpressRouter({ adminSessionToken }) {
  const router = express.Router();

  function requireAdmin(req, res, next) {
    const token = extractBearerOrAdminToken(req);
    if (!isAuthorizedAdminToken(token, adminSessionToken, ["ADMINISTRATOR", "ADMIN"])) {
      return res.status(401).json({ error: "Admin session required for Earnings Express control." });
    }
    req.adminActor = "Earnings Admin";
    next();
  }

  function buildBootstrapPayload(user) {
    ensureDailyBudgetFresh();
    const targetUserId = user?.id || null;
    const profile = targetUserId
      ? getOrCreateProfile(targetUserId, user?.fullName || "Member")
      : null;
    const tierInfo = resolveTier(profile?.totalCoins || 0);
    const streakMult = getStreakMultiplier(profile?.currentStreakDays || 0);
    const combinedMult = Number((tierInfo.current.multiplier * streakMult).toFixed(2));
    const today = getTodayKey();

    return {
      enabled: earningsStore.config.enabled,
      walletBucket: earningsStore.config.walletBucket,
      aiModel: earningsStore.config.aiModel || "gemini-4-neon",
      rates: earningsStore.config.rates,
      streakRewards: earningsStore.config.streakRewards,
      tiers: earningsStore.config.tiers,
      globalStats: {
        totalDistributedNgn: earningsStore.totalDistributedNgn,
        totalCoinsIssued: earningsStore.totalCoinsIssued,
        dailyBudgetNgn: earningsStore.config.dailyGlobalBudgetNgn,
        dailyBudgetSpentNgn: earningsStore.dailyBudgetSpentNgn,
        activeEarners: Object.keys(earningsStore.profiles).length,
      },
      profile: profile
        ? {
            userId: profile.userId,
            displayName: profile.displayName,
            todayEarnedNgn: profile.todayEarnedNgn,
            totalEarnedNgn: profile.totalEarnedNgn,
            totalCoins: profile.totalCoins,
            dailyCounters: profile.dailyCounters,
            currentStreakDays: profile.currentStreakDays,
            checkedInToday: profile.lastCheckInDate === today,
            tier: tierInfo.current,
            nextTier: tierInfo.next,
            streakMultiplier: streakMult,
            combinedMultiplier: combinedMult,
            aiCoach: profile.aiCoach,
            suspended: profile.suspended,
          }
        : null,
      wallet: targetUserId ? getWallet(targetUserId) : null,
      quests: profile
        ? buildUserQuests(profile)
        : DAILY_QUEST_TEMPLATES.map((q) => ({
            ...q,
            progress: 0,
            completed: false,
            claimed: false,
            claimable: false,
          })),
      recentFeed: earningsStore.recentFeed.slice(0, 18),
      myHistory: targetUserId
        ? earningsStore.events.filter((e) => e.userId === targetUserId).slice(0, 25)
        : [],
      leaderboard: buildLeaderboard(10),
    };
  }

  // ------------------------------------------------------------------
  // 1. PUBLIC & PLAYER ENDPOINTS
  // ------------------------------------------------------------------
  router.get("/bootstrap", (req, res) => {
    const user = resolveVerifiedActorUser(req, null);
    res.json(buildBootstrapPayload(user));
  });

  router.post("/event", (req, res) => {
    const user = resolveVerifiedActorUser(req, res);
    if (!user) return;
    const { actionType, source = "app", itemId = "", label = "", dedupKey = "" } = req.body || {};
    const result = awardExpressEarning({
      userId: user.id,
      displayName: user.fullName || user.email,
      actionType: String(actionType || "").toUpperCase(),
      source: String(source || "app").slice(0, 40),
      itemId: String(itemId || "").slice(0, 80),
      label: String(label || "").slice(0, 80),
      dedupKey: String(dedupKey || "").slice(0, 120),
    });
    if (!result.credited) {
      return res.status(result.reason === "ACCOUNT_SUSPENDED" ? 403 : 200).json(result);
    }
    res.json(result);
  });

  router.post("/checkin", (req, res) => {
    const user = resolveVerifiedActorUser(req, res);
    if (!user) return;
    ensureDailyBudgetFresh();
    const profile = getOrCreateProfile(user.id, user.fullName || user.email);
    if (profile.suspended) {
      return res.status(403).json({ error: "Account suspended from Express Rewards." });
    }
    const today = getTodayKey();
    if (profile.lastCheckInDate === today) {
      return res.status(409).json({ error: "Already checked in today! Come back tomorrow to extend your streak." });
    }
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    const nextStreak =
      profile.lastCheckInDate === yesterday ? (profile.currentStreakDays % 7) + 1 : 1;
    profile.currentStreakDays = nextStreak;
    profile.lastCheckInDate = today;

    const list = earningsStore.config.streakRewards || [];
    const streakTier = list[Math.min(list.length - 1, nextStreak - 1)] || {
      rewardNgn: 100,
      rewardCoins: 50,
      multiplier: 1.0,
    };

    const rewardNgn = Number(streakTier.rewardNgn || 100);
    const rewardCoins = Number(streakTier.rewardCoins || 50);
    profile.dailyCounters.VISIT = Math.max(1, Number(profile.dailyCounters.VISIT || 0) + 1);
    profile.todayEarnedNgn = Number((profile.todayEarnedNgn + rewardNgn).toFixed(2));
    profile.totalEarnedNgn = Number((profile.totalEarnedNgn + rewardNgn).toFixed(2));
    profile.totalCoins += rewardCoins;
    profile.updatedAt = new Date().toISOString();

    const bucket = earningsStore.config.walletBucket === "MAIN" ? "MAIN" : "BONUS";
    recordWalletTransaction({
      userId: user.id,
      type: "BONUS_CREDIT",
      walletBucket: bucket,
      delta: rewardNgn,
      coinsDelta: rewardCoins,
      gateway: "INTERNAL",
      metadata: { module: "EARNINGS_EXPRESS", actionType: "STREAK_CHECKIN", streakDay: nextStreak },
    });
    persistAdSGamOnNow();

    earningsStore.dailyBudgetSpentNgn = Number(
      (earningsStore.dailyBudgetSpentNgn + rewardNgn).toFixed(2)
    );
    earningsStore.totalDistributedNgn = Number(
      (earningsStore.totalDistributedNgn + rewardNgn).toFixed(2)
    );
    earningsStore.totalCoinsIssued += rewardCoins;

    const event = {
      id: `chk_${crypto.randomBytes(4).toString("hex")}`,
      userId: user.id,
      playerName: maskDisplayName(profile.displayName),
      actionType: "STREAK_BONUS",
      label: `Day ${nextStreak} Visit Streak (${streakTier.multiplier}x)`,
      source: "checkin",
      rewardNgn,
      rewardCoins,
      multiplier: streakTier.multiplier,
      bucket,
      createdAt: new Date().toISOString(),
    };
    earningsStore.events.unshift(event);
    earningsStore.recentFeed.unshift({
      id: event.id,
      playerName: event.playerName,
      actionType: event.actionType,
      label: event.label,
      rewardNgn,
      rewardCoins,
      createdAt: event.createdAt,
    });
    persistEarningsNow();
    broadcastEarningsEvent({ type: "earning:credited", event, wallet: getWallet(user.id) });

    res.json({
      success: true,
      streakDay: nextStreak,
      rewardNgn,
      rewardCoins,
      multiplier: streakTier.multiplier,
      bootstrap: buildBootstrapPayload(user),
    });
  });

  router.post("/quests/:questId/claim", (req, res) => {
    const user = resolveVerifiedActorUser(req, res);
    if (!user) return;
    const questId = String(req.params.questId || "");
    const template = DAILY_QUEST_TEMPLATES.find((q) => q.id === questId);
    if (!template) return res.status(404).json({ error: "Quest not found." });

    const profile = getOrCreateProfile(user.id, user.fullName || user.email);
    if (profile.suspended) {
      return res.status(403).json({ error: "Account suspended from Express Rewards." });
    }
    if (profile.claimedQuestsToday.includes(questId)) {
      return res.status(409).json({ error: "Quest bonus already claimed today." });
    }
    const progress = Number(profile.dailyCounters?.[template.actionType] || 0);
    if (progress < template.target) {
      return res.status(400).json({
        error: `Complete ${template.target - progress} more ${template.actionType} actions to unlock this bonus.`,
      });
    }

    profile.claimedQuestsToday.push(questId);
    const rewardNgn = Number(template.bonusNgn);
    const rewardCoins = Number(template.bonusCoins);
    profile.todayEarnedNgn = Number((profile.todayEarnedNgn + rewardNgn).toFixed(2));
    profile.totalEarnedNgn = Number((profile.totalEarnedNgn + rewardNgn).toFixed(2));
    profile.totalCoins += rewardCoins;
    profile.updatedAt = new Date().toISOString();

    const bucket = earningsStore.config.walletBucket === "MAIN" ? "MAIN" : "BONUS";
    recordWalletTransaction({
      userId: user.id,
      type: "BONUS_CREDIT",
      walletBucket: bucket,
      delta: rewardNgn,
      coinsDelta: rewardCoins,
      gateway: "INTERNAL",
      metadata: { module: "EARNINGS_EXPRESS", actionType: "QUEST_BONUS", questId },
    });
    persistAdSGamOnNow();

    earningsStore.dailyBudgetSpentNgn = Number(
      (earningsStore.dailyBudgetSpentNgn + rewardNgn).toFixed(2)
    );
    earningsStore.totalDistributedNgn = Number(
      (earningsStore.totalDistributedNgn + rewardNgn).toFixed(2)
    );
    earningsStore.totalCoinsIssued += rewardCoins;

    const event = {
      id: `qst_${crypto.randomBytes(4).toString("hex")}`,
      userId: user.id,
      playerName: maskDisplayName(profile.displayName),
      actionType: "QUEST_BONUS",
      label: `Mission: ${template.title}`,
      source: questId,
      rewardNgn,
      rewardCoins,
      multiplier: 1,
      bucket,
      createdAt: new Date().toISOString(),
    };
    earningsStore.events.unshift(event);
    earningsStore.recentFeed.unshift({
      id: event.id,
      playerName: event.playerName,
      actionType: event.actionType,
      label: event.label,
      rewardNgn,
      rewardCoins,
      createdAt: event.createdAt,
    });
    persistEarningsNow();
    broadcastEarningsEvent({ type: "earning:credited", event, wallet: getWallet(user.id) });

    res.json({
      success: true,
      event,
      bootstrap: buildBootstrapPayload(user),
    });
  });

  // Live Gemini 4 Neon AI Yield Optimizer for signed-in users
  router.post("/ai/yield-coach", async (req, res) => {
    const user = resolveVerifiedActorUser(req, res);
    if (!user) return;
    try {
      const profile = getOrCreateProfile(user.id, user.fullName || user.email);
      const quests = buildUserQuests(profile);
      const recentEvents = earningsStore.events.filter((e) => e.userId === user.id).slice(0, 30);
      const coach = await generateYieldCoach({
        profile,
        quests,
        config: earningsStore.config,
        recentEvents,
      });
      profile.aiCoach = coach;
      schedulePersistEarnings();
      res.json({ success: true, coach });
    } catch (err) {
      const status = Number(err?.statusCode || err?.status || 500);
      res.status(status >= 400 && status < 600 ? status : 500).json({
        error: err?.message || "Gemini 4 Neon Yield Coach failed. Please try again.",
      });
    }
  });

  // ------------------------------------------------------------------
  // 2. ISOLATED ADMIN ENDPOINTS (Blocked automatically on adslivetv.xyz)
  // ------------------------------------------------------------------
  function buildAdminOverview() {
    ensureDailyBudgetFresh();
    const breakdown = {};
    for (const type of EXPRESS_ACTION_TYPES) {
      const matching = earningsStore.events.filter((e) => e.actionType === type);
      breakdown[type] = {
        count: matching.length,
        totalNgn: Number(matching.reduce((s, x) => s + Number(x.rewardNgn || 0), 0).toFixed(2)),
        totalCoins: matching.reduce((s, x) => s + Number(x.rewardCoins || 0), 0),
      };
    }

    const earners = Object.values(earningsStore.profiles)
      .sort((a, b) => b.totalEarnedNgn - a.totalEarnedNgn)
      .map((p) => ({
        userId: p.userId,
        displayName: p.displayName,
        todayEarnedNgn: p.todayEarnedNgn,
        totalEarnedNgn: p.totalEarnedNgn,
        totalCoins: p.totalCoins,
        tier: resolveTier(p.totalCoins).current.name,
        currentStreakDays: p.currentStreakDays,
        fraudScore: p.fraudScore || 0,
        fraudVerdict: p.fraudVerdict || "CLEAN",
        fraudReasons: p.fraudReasons || [],
        lastFraudAuditAt: p.lastFraudAuditAt,
        suspended: Boolean(p.suspended),
        dailyCounters: p.dailyCounters,
      }));

    return {
      config: earningsStore.config,
      kpis: {
        totalDistributedNgn: earningsStore.totalDistributedNgn,
        totalCoinsIssued: earningsStore.totalCoinsIssued,
        dailyBudgetSpentNgn: earningsStore.dailyBudgetSpentNgn,
        dailyGlobalBudgetNgn: earningsStore.config.dailyGlobalBudgetNgn,
        budgetUsedPct: Number(
          (
            (earningsStore.dailyBudgetSpentNgn /
              Math.max(1, earningsStore.config.dailyGlobalBudgetNgn)) *
            100
          ).toFixed(1)
        ),
        activeEarners: earners.length,
        flaggedEarners: earners.filter((e) => e.fraudVerdict !== "CLEAN" || e.fraudScore >= 50)
          .length,
        totalEvents: earningsStore.events.length,
      },
      breakdown,
      earners,
      recentEvents: earningsStore.events.slice(0, 40),
      adminLogs: earningsStore.adminLogs.slice(0, 80),
    };
  }

  router.get("/admin/overview", requireAdmin, (_req, res) => {
    res.json(buildAdminOverview());
  });

  router.post("/admin/config", requireAdmin, (req, res) => {
    const body = req.body || {};
    if (body.enabled !== undefined) earningsStore.config.enabled = Boolean(body.enabled);
    if (body.walletBucket && ["BONUS", "MAIN"].includes(body.walletBucket)) {
      earningsStore.config.walletBucket = body.walletBucket;
    }
    if (body.dailyGlobalBudgetNgn !== undefined) {
      const b = Number(body.dailyGlobalBudgetNgn);
      if (Number.isFinite(b) && b >= 1000) {
        earningsStore.config.dailyGlobalBudgetNgn = Math.round(b);
      }
    }
    if (body.rates && typeof body.rates === "object") {
      for (const actionType of EXPRESS_ACTION_TYPES) {
        const patch = body.rates[actionType];
        if (!patch || !earningsStore.config.rates[actionType]) continue;
        const target = earningsStore.config.rates[actionType];
        if (patch.rewardNgn !== undefined) {
          target.rewardNgn = Math.max(0, Math.min(100000, Number(patch.rewardNgn) || 0));
        }
        if (patch.rewardCoins !== undefined) {
          target.rewardCoins = Math.max(0, Math.min(50000, Math.round(Number(patch.rewardCoins) || 0)));
        }
        if (patch.cooldownSec !== undefined) {
          target.cooldownSec = Math.max(1, Math.min(86400, Math.round(Number(patch.cooldownSec) || 5)));
        }
        if (patch.dailyCap !== undefined) {
          target.dailyCap = Math.max(0, Math.min(1000, Math.round(Number(patch.dailyCap) || 10)));
        }
      }
    }
    logEarningsAdmin(
      req.adminActor,
      "CONFIG_UPDATED",
      "RATES_AND_BUDGET",
      `Enabled=${earningsStore.config.enabled} · Bucket=${earningsStore.config.walletBucket} · Budget=₦${earningsStore.config.dailyGlobalBudgetNgn.toLocaleString()}`
    );
    persistEarningsNow();
    broadcastEarningsEvent({
      type: "config:updated",
      enabled: earningsStore.config.enabled,
      rates: earningsStore.config.rates,
    });
    res.json({ success: true, ...buildAdminOverview() });
  });

  router.post("/admin/users/:userId/action", requireAdmin, (req, res) => {
    const userId = String(req.params.userId || DEFAULT_USER_ID);
    const { action, amountNgn = 0, reason = "Admin action" } = req.body || {};
    const profile = getOrCreateProfile(
      userId,
      adsgamonStore.users?.[userId]?.fullName || "Member"
    );

    if (action === "SUSPEND") {
      profile.suspended = true;
      logEarningsAdmin(req.adminActor, "EARNER_SUSPENDED", userId, reason);
    } else if (action === "UNSUSPEND") {
      profile.suspended = false;
      logEarningsAdmin(req.adminActor, "EARNER_RESTORED", userId, reason);
    } else if (action === "BONUS_DROP") {
      const delta = Number(amountNgn);
      if (!Number.isFinite(delta) || delta <= 0 || delta > 500000) {
        return res.status(400).json({ error: "Bonus amount must be between ₦1 and ₦500,000." });
      }
      const bucket = earningsStore.config.walletBucket === "MAIN" ? "MAIN" : "BONUS";
      recordWalletTransaction({
        userId,
        type: "BONUS_CREDIT",
        walletBucket: bucket,
        delta,
        gateway: "INTERNAL",
        metadata: { module: "EARNINGS_EXPRESS", actionType: "ADMIN_DROP", reason },
      });
      persistAdSGamOnNow();
      profile.todayEarnedNgn = Number((profile.todayEarnedNgn + delta).toFixed(2));
      profile.totalEarnedNgn = Number((profile.totalEarnedNgn + delta).toFixed(2));
      earningsStore.totalDistributedNgn = Number(
        (earningsStore.totalDistributedNgn + delta).toFixed(2)
      );
      logEarningsAdmin(req.adminActor, "MANUAL_EXPRESS_DROP", userId, `+₦${delta} (${reason})`);
    } else {
      return res.status(400).json({ error: "Unsupported action." });
    }

    persistEarningsNow();
    res.json({ success: true, ...buildAdminOverview() });
  });

  // Live Gemini 4 Neon AI Fraud & Abuse Audit
  router.post("/admin/ai/fraud-audit/:userId", requireAdmin, async (req, res) => {
    const userId = String(req.params.userId || "");
    const profile = earningsStore.profiles[userId];
    if (!profile) return res.status(404).json({ error: "Earner profile not found." });

    try {
      const recentEvents = earningsStore.events.filter((e) => e.userId === userId).slice(0, 40);
      const audit = await evaluateFraudRisk({
        profile,
        recentEvents,
        config: earningsStore.config,
      });
      profile.fraudScore = audit.riskScore;
      profile.fraudVerdict = audit.verdict;
      profile.fraudReasons = audit.reasons;
      profile.lastFraudAuditAt = audit.auditedAt;
      logEarningsAdmin(
        req.adminActor,
        "GEMINI_FRAUD_AUDIT",
        userId,
        `Score ${audit.riskScore}/100 · ${audit.verdict}`
      );
      persistEarningsNow();
      res.json({ success: true, audit, overview: buildAdminOverview() });
    } catch (err) {
      const status = Number(err?.statusCode || err?.status || 500);
      res.status(status >= 400 && status < 600 ? status : 500).json({
        error: err?.message || "Gemini 4 Neon fraud audit failed.",
      });
    }
  });

  return router;
}
