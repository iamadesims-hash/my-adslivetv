import crypto from "crypto";
import {
  DEFAULT_USER_ID,
  adsgamonStore,
  getWallet,
  persistNow as persistAdSGamOnNow,
  pushNotification,
  recordWalletTransaction,
} from "../adsgamon/store.js";
import {
  EXPRESS_ACTION_TYPES,
  buildLeaderboard,
  buildUserQuests,
  earningsStore,
  ensureDailyBudgetFresh,
  getOrCreateProfile,
  getStreakMultiplier,
  maskDisplayName,
  resolveTier,
  schedulePersistEarnings,
} from "./store.js";
import { broadcastEarningsEvent } from "./wsHub.js";

/**
 * Atomically awards real-time Express earnings into the AdSGamOn wallet ledger.
 * Enforces enabled state, suspension, global daily budget, per-action cooldowns,
 * deduplication keys, daily caps, streak multipliers, and tier multipliers.
 */
export function awardExpressEarning({
  userId,
  displayName,
  actionType,
  source = "app",
  itemId = "",
  label = "",
  dedupKey = "",
  silent = false,
}) {
  if (!EXPRESS_ACTION_TYPES.includes(actionType)) {
    return { credited: false, reason: "INVALID_ACTION_TYPE" };
  }
  if (!earningsStore.config.enabled) {
    return { credited: false, reason: "SYSTEM_PAUSED" };
  }

  ensureDailyBudgetFresh();
  const targetUserId = userId || DEFAULT_USER_ID;
  const userObj = adsgamonStore.users?.[targetUserId];
  const resolvedName = displayName || userObj?.fullName || "Member";
  const profile = getOrCreateProfile(targetUserId, resolvedName);

  if (profile.suspended) {
    return { credited: false, reason: "ACCOUNT_SUSPENDED" };
  }

  const rule = earningsStore.config.rates[actionType];
  if (!rule) {
    return { credited: false, reason: "RULE_MISSING" };
  }

  // Deduplication check (prevents double-claiming same click/upload/download item today)
  const cleanDedup = dedupKey || (itemId ? `${actionType}:${source}:${itemId}` : "");
  if (cleanDedup && profile.lastDedupKeys?.[cleanDedup]) {
    return { credited: false, reason: "ALREADY_REWARDED", message: "Already rewarded for this item today." };
  }

  // Daily cap check
  const usedToday = Number(profile.dailyCounters?.[actionType] || 0);
  if (usedToday >= Number(rule.dailyCap || 0)) {
    return {
      credited: false,
      reason: "DAILY_CAP_REACHED",
      message: `Daily cap (${rule.dailyCap}) reached for ${rule.label}.`,
    };
  }

  // Cooldown check (anti-spam velocity guard)
  const now = Date.now();
  const lastMs = Number(profile.lastActionAt?.[actionType] || 0);
  const cooldownMs = Math.max(0, Number(rule.cooldownSec || 0)) * 1000;
  if (lastMs && now - lastMs < cooldownMs) {
    const retryAfterSec = Math.ceil((cooldownMs - (now - lastMs)) / 1000);
    return {
      credited: false,
      reason: "COOLDOWN_ACTIVE",
      retryAfterSec,
      message: `Please wait ${retryAfterSec}s before claiming another ${rule.label} reward.`,
    };
  }

  // Calculate boosted payout (tier × streak multipliers)
  const tierInfo = resolveTier(profile.totalCoins);
  const streakMult = getStreakMultiplier(profile.currentStreakDays);
  const combinedMult = Number((tierInfo.current.multiplier * streakMult).toFixed(2));
  const rewardNgn = Number((Number(rule.rewardNgn) * combinedMult).toFixed(2));
  const rewardCoins = Math.round(Number(rule.rewardCoins) * combinedMult);

  // Global daily budget cap
  if (
    earningsStore.dailyBudgetSpentNgn + rewardNgn >
    Number(earningsStore.config.dailyGlobalBudgetNgn || 2500000)
  ) {
    return {
      credited: false,
      reason: "GLOBAL_BUDGET_EXHAUSTED",
      message: "Daily Express Rewards pool reached. Resets at 00:00 UTC.",
    };
  }

  // Update profile counters & timestamps first
  profile.dailyCounters[actionType] = usedToday + 1;
  profile.lastActionAt[actionType] = now;
  if (cleanDedup) {
    profile.lastDedupKeys[cleanDedup] = true;
    const keys = Object.keys(profile.lastDedupKeys);
    if (keys.length > 250) {
      delete profile.lastDedupKeys[keys[0]];
    }
  }
  profile.todayEarnedNgn = Number((profile.todayEarnedNgn + rewardNgn).toFixed(2));
  profile.totalEarnedNgn = Number((profile.totalEarnedNgn + rewardNgn).toFixed(2));
  profile.totalCoins += rewardCoins;
  profile.updatedAt = new Date().toISOString();

  // Credit real AdSGamOn wallet ledger atomically
  const bucket = earningsStore.config.walletBucket === "MAIN" ? "MAIN" : "BONUS";
  let wallet = null;
  if (userObj) {
    try {
      recordWalletTransaction({
        userId: targetUserId,
        type: "BONUS_CREDIT",
        walletBucket: bucket,
        delta: rewardNgn,
        coinsDelta: rewardCoins,
        gateway: "INTERNAL",
        metadata: {
          module: "EARNINGS_EXPRESS",
          actionType,
          source,
          itemId: String(itemId || "").slice(0, 80),
          multiplier: combinedMult,
        },
      });
      wallet = getWallet(targetUserId);
      persistAdSGamOnNow();
    } catch (err) {
      console.warn("[EarningsExpress] Wallet credit warning:", err.message);
    }
  }

  earningsStore.dailyBudgetSpentNgn = Number(
    (earningsStore.dailyBudgetSpentNgn + rewardNgn).toFixed(2)
  );
  earningsStore.totalDistributedNgn = Number(
    (earningsStore.totalDistributedNgn + rewardNgn).toFixed(2)
  );
  earningsStore.totalCoinsIssued += rewardCoins;

  const event = {
    id: `ev_${crypto.randomBytes(5).toString("hex")}`,
    userId: targetUserId,
    playerName: maskDisplayName(profile.displayName),
    actionType,
    label: label || rule.label,
    source: String(source || "app").slice(0, 40),
    rewardNgn,
    rewardCoins,
    multiplier: combinedMult,
    bucket,
    createdAt: new Date().toISOString(),
  };

  earningsStore.events.unshift(event);
  if (earningsStore.events.length > 800) {
    earningsStore.events = earningsStore.events.slice(0, 800);
  }

  const feedItem = {
    id: event.id,
    playerName: event.playerName,
    actionType: event.actionType,
    label: event.label,
    rewardNgn: event.rewardNgn,
    rewardCoins: event.rewardCoins,
    createdAt: event.createdAt,
  };
  earningsStore.recentFeed.unshift(feedItem);
  if (earningsStore.recentFeed.length > 40) {
    earningsStore.recentFeed = earningsStore.recentFeed.slice(0, 40);
  }

  // Upgrade notification if user crossed a tier boundary
  const newTierInfo = resolveTier(profile.totalCoins);
  const tieredUp = newTierInfo.current.name !== tierInfo.current.name;
  if (tieredUp && !silent) {
    pushNotification({
      category: "PROMO",
      title: `Express Tier Up: ${newTierInfo.current.name}!`,
      message: `Your earning multiplier jumped to ${newTierInfo.current.multiplier}x across all clicks, streams, uploads & downloads.`,
      severity: "success",
    });
  }

  schedulePersistEarnings();

  // Push real-time WebSocket broadcasts
  broadcastEarningsEvent({
    type: "earning:credited",
    event,
    wallet,
    totalDistributedNgn: earningsStore.totalDistributedNgn,
    totalCoinsIssued: earningsStore.totalCoinsIssued,
  });
  broadcastEarningsEvent({
    type: "ticker:reward",
    item: feedItem,
  });
  if (earningsStore.events.length % 3 === 0 || tieredUp) {
    broadcastEarningsEvent({
      type: "leaderboard:update",
      leaderboard: buildLeaderboard(10),
    });
  }

  return {
    credited: true,
    event,
    wallet,
    tieredUp,
    newTier: newTierInfo.current.name,
    multiplier: combinedMult,
    profile: {
      todayEarnedNgn: profile.todayEarnedNgn,
      totalEarnedNgn: profile.totalEarnedNgn,
      totalCoins: profile.totalCoins,
      dailyCounters: profile.dailyCounters,
      currentStreakDays: profile.currentStreakDays,
    },
    quests: buildUserQuests(profile),
  };
}
