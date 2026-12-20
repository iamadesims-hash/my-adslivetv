import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  CalendarCheck,
  CheckCircle2,
  Coins,
  Download,
  Eye,
  Flame,
  Loader2,
  MousePointerClick,
  RefreshCw,
  Sparkles,
  Trophy,
  Upload,
  Wallet,
  Zap,
  AlertCircle,
  Lock,
} from "lucide-react";
import { useEarningsExpress } from "./useEarningsExpress";
import { AdEarningsAndFirebaseCard } from "../ads/AdEarningsAndFirebaseCard";
import type {
  ExpressActionType,
  ExpressAiCoach,
  ExpressBootstrapPayload,
} from "./types";

interface RewardsExpressHubProps {
  authToken: string | null;
  onBack?: () => void;
  onRequireAuth?: () => void;
  onOpenSection?: (section: "stream" | "wc" | "schedules" | "partners") => void;
  standalone?: boolean;
}

const ACTION_META: Record<
  ExpressActionType,
  {
    icon: React.FC<{ className?: string }>;
    accent: string;
    border: string;
    cta: string;
    targetSection?: "stream" | "wc" | "schedules" | "partners";
  }
> = {
  CLICK: {
    icon: MousePointerClick,
    accent: "text-sky-300 bg-sky-500/15",
    border: "border-sky-400/25",
    cta: "Earn on Matches",
    targetSection: "stream",
  },
  VISIT: {
    icon: Eye,
    accent: "text-emerald-300 bg-emerald-500/15",
    border: "border-emerald-400/25",
    cta: "Claim Daily Visit",
  },
  WATCH_STREAM: {
    icon: Zap,
    accent: "text-yellow-300 bg-yellow-400/15",
    border: "border-yellow-400/30",
    cta: "Watch Live Now",
    targetSection: "stream",
  },
  UPLOAD_EXPRESS: {
    icon: Upload,
    accent: "text-purple-300 bg-purple-500/15",
    border: "border-purple-400/25",
    cta: "Open Creator Studio",
    targetSection: "schedules",
  },
  DOWNLOAD_EXPRESS: {
    icon: Download,
    accent: "text-amber-300 bg-amber-500/15",
    border: "border-amber-400/25",
    cta: "Browse Downloads",
    targetSection: "wc",
  },
};

const ACTION_ORDER: ExpressActionType[] = [
  "CLICK",
  "VISIT",
  "WATCH_STREAM",
  "UPLOAD_EXPRESS",
  "DOWNLOAD_EXPRESS",
];

function formatNgn(amount: number): string {
  return `₦${Number(amount || 0).toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

export const RewardsExpressHub: React.FC<RewardsExpressHubProps> = ({
  authToken,
  onBack,
  onRequireAuth,
  onOpenSection,
  standalone = false,
}) => {
  const [data, setData] = useState<ExpressBootstrapPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "ok" | "err"; msg: string } | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiCoach, setAiCoach] = useState<ExpressAiCoach | null>(null);

  const { recentFeed: liveFeed, wsConnected, emitExpressEvent } = useEarningsExpress({
    authToken,
    isWatching: false,
  });

  const showNotice = useCallback((type: "ok" | "err", msg: string) => {
    setNotice({ type, msg });
    window.setTimeout(() => {
      setNotice((prev) => (prev?.msg === msg ? null : prev));
    }, 4500);
  }, []);

  const loadBootstrap = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const headers: Record<string, string> = {};
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch("/api/earnings/bootstrap", { headers });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load Earnings Express.");
      setData(json);
      if (json.profile?.aiCoach) {
        setAiCoach(json.profile.aiCoach);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load Earnings Express.");
    } finally {
      setLoading(false);
    }
  }, [authToken]);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  const handleCheckIn = async () => {
    if (!authToken) {
      onRequireAuth?.();
      return;
    }
    setBusyKey("checkin");
    try {
      const res = await fetch("/api/earnings/checkin", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Check-in failed.");
      if (json.bootstrap) setData(json.bootstrap);
      showNotice(
        "ok",
        `Day ${json.streakDay} streak claimed! +${formatNgn(json.rewardNgn)} & +${json.rewardCoins} AdsCoins (${json.multiplier}x)`
      );
    } catch (err) {
      showNotice("err", err instanceof Error ? err.message : "Check-in failed.");
    } finally {
      setBusyKey(null);
    }
  };

  const handleClaimQuest = async (questId: string) => {
    if (!authToken) {
      onRequireAuth?.();
      return;
    }
    setBusyKey(questId);
    try {
      const res = await fetch(`/api/earnings/quests/${encodeURIComponent(questId)}/claim`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not claim quest bonus.");
      if (json.bootstrap) setData(json.bootstrap);
      showNotice(
        "ok",
        `Quest claimed! +${formatNgn(json.event?.rewardNgn || 0)} & +${json.event?.rewardCoins || 0} AdsCoins.`
      );
    } catch (err) {
      showNotice("err", err instanceof Error ? err.message : "Quest claim failed.");
    } finally {
      setBusyKey(null);
    }
  };

  const handleActionCardClick = async (actionType: ExpressActionType) => {
    const meta = ACTION_META[actionType];
    if (actionType === "VISIT") {
      await handleCheckIn();
      return;
    }
    if (authToken) {
      await emitExpressEvent(actionType === "CLICK" ? "CLICK" : "CLICK", "rewards_hub", actionType, `Rewards Hub: ${actionType}`);
    }
    if (meta.targetSection && onOpenSection) {
      onOpenSection(meta.targetSection);
    } else if (standalone && meta.targetSection) {
      window.location.href = "/";
    }
  };

  const handleRunAiCoach = async () => {
    if (!authToken) {
      onRequireAuth?.();
      return;
    }
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch("/api/earnings/ai/yield-coach", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "AI Yield Coach request failed.");
      setAiCoach(json.coach);
      showNotice("ok", "Fresh strategy generated by your AI Yield Coach.");
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Could not reach AI Yield Coach.");
    } finally {
      setAiLoading(false);
    }
  };

  const mergedFeed = liveFeed.length > 0 ? liveFeed : data?.recentFeed || [];
  const profile = data?.profile || null;
  const budgetPct = data
    ? Math.min(
        100,
        Math.round(
          (Number(data.globalStats.dailyBudgetSpentNgn || 0) /
            Math.max(1, Number(data.globalStats.dailyBudgetNgn || 1))) *
            100
        )
      )
    : 0;

  return (
    <div
      className={
        standalone
          ? "min-h-screen bg-[#0A1128] text-slate-100 pb-16"
          : "w-full text-slate-100 pb-10 space-y-6"
      }
    >
      {/* Top Bar (standalone mode) */}
      {standalone && (
        <header className="sticky top-0 z-30 bg-[#0F172A]/95 backdrop-blur border-b border-yellow-400/20 px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-yellow-400" />
                Back
              </button>
            )}
            <span className="text-base sm:text-lg font-black tracking-tight text-white truncate">
              AdS<span className="text-yellow-400">LiveTv</span>{" "}
              <span className="text-emerald-400 font-bold text-sm">Rewards Express</span>
            </span>
          </div>
          <button
            type="button"
            onClick={loadBootstrap}
            className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </header>
      )}

      <div className={standalone ? "max-w-7xl mx-auto px-4 sm:px-6 pt-6 space-y-6" : "space-y-6"}>
        {/* Inline Toast Notice */}
        {notice && (
          <div
            className={`px-4 py-3 rounded-xl border text-xs font-bold flex items-center gap-2 ${
              notice.type === "ok"
                ? "bg-emerald-950/90 border-emerald-400/60 text-emerald-200"
                : "bg-red-950/90 border-red-400/60 text-red-200"
            }`}
          >
            {notice.type === "ok" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
            )}
            <span>{notice.msg}</span>
          </div>
        )}

        {/* Hero Banner */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0F172A] via-[#102047] to-[#0A2E2A] border border-yellow-400/30 p-5 sm:p-7 shadow-2xl">
          <div className="absolute -right-14 -top-14 w-60 h-60 rounded-full bg-yellow-400/10 blur-3xl pointer-events-none" />
          <div className="absolute -left-16 -bottom-16 w-64 h-64 rounded-full bg-emerald-400/10 blur-3xl pointer-events-none" />
          <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-[11px] font-black text-emerald-300 uppercase tracking-wider">
                <Zap className="w-3.5 h-3.5" />
                Real-Time Earnings &amp; Rewards Express
                {wsConnected && (
                  <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                )}
              </div>
              <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                Earn NGN &amp; AdsCoins on Every{" "}
                <span className="text-yellow-400">Click, Visit, Watch, Upload &amp; Download</span>
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                Instant wallet payouts credited directly into your AdSGamOn ledger with streak multipliers, daily quests, and AI-guided yield tips.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {!authToken ? (
                <button
                  type="button"
                  onClick={() => onRequireAuth?.()}
                  className="px-5 py-3 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-xs sm:text-sm shadow-lg flex items-center gap-2 cursor-pointer"
                >
                  <Lock className="w-4 h-4" />
                  Sign In to Start Earning
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleCheckIn}
                  disabled={busyKey === "checkin" || Boolean(profile?.checkedInToday)}
                  className={`px-5 py-3 rounded-xl font-black text-xs sm:text-sm shadow-lg flex items-center gap-2 transition-all cursor-pointer ${
                    profile?.checkedInToday
                      ? "bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 cursor-default"
                      : "bg-yellow-400 hover:bg-yellow-300 text-[#0A1128]"
                  }`}
                >
                  {busyKey === "checkin" ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CalendarCheck className="w-4 h-4" />
                  )}
                  {profile?.checkedInToday
                    ? `Checked In · Day ${profile.currentStreakDays} Streak`
                    : "Claim Daily Visit Streak"}
                </button>
              )}
              <button
                type="button"
                onClick={loadBootstrap}
                className="px-3.5 py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
                Sync
              </button>
            </div>
          </div>

          {data && (
            <div className="relative mt-5 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-300">
              <div className="flex items-center gap-4 flex-wrap">
                <span>
                  Global Pool Paid:{" "}
                  <strong className="text-emerald-300">
                    {formatNgn(data.globalStats.totalDistributedNgn)}
                  </strong>
                </span>
                <span>
                  Active Earners:{" "}
                  <strong className="text-white">{data.globalStats.activeEarners}</strong>
                </span>
                <span>
                  Payout Wallet:{" "}
                  <strong className="text-yellow-300">{data.walletBucket}</strong>
                </span>
              </div>
              <div className="flex items-center gap-2 min-w-[180px]">
                <span className="text-[11px] text-slate-400">Daily Pool</span>
                <div className="flex-1 h-2 bg-white/10 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-400 to-yellow-400"
                    style={{ width: `${budgetPct}%` }}
                  />
                </div>
                <span className="text-[11px] font-bold text-emerald-300">{budgetPct}%</span>
              </div>
            </div>
          )}
        </section>

        {error && (
          <div className="p-4 rounded-xl bg-red-950/70 border border-red-400/40 text-xs font-bold text-red-200 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {error}
          </div>
        )}

        {loading && !data ? (
          <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-12 text-center space-y-3">
            <Loader2 className="w-8 h-8 text-yellow-400 animate-spin mx-auto" />
            <p className="text-xs font-bold text-slate-300">Loading Rewards Express...</p>
          </div>
        ) : data ? (
          <>
            {/* Member KPI Strip */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="bg-[#0F172A] border border-emerald-400/25 rounded-2xl p-4">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-400">
                  <span>Today Earned</span>
                  <Zap className="w-4 h-4 text-emerald-400" />
                </div>
                <div className="text-xl sm:text-2xl font-black text-emerald-300 mt-1">
                  {formatNgn(profile?.todayEarnedNgn || 0)}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">
                  {profile ? `Wallet: ${formatNgn(data.wallet?.bonusBalance ?? data.wallet?.mainBalance ?? 0)}` : "Sign in to track"}
                </div>
              </div>

              <div className="bg-[#0F172A] border border-yellow-400/25 rounded-2xl p-4">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-400">
                  <span>All-Time Earned</span>
                  <Wallet className="w-4 h-4 text-yellow-400" />
                </div>
                <div className="text-xl sm:text-2xl font-black text-yellow-300 mt-1">
                  {formatNgn(profile?.totalEarnedNgn || 0)}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">
                  Credited in real time
                </div>
              </div>

              <div className="bg-[#0F172A] border border-sky-400/25 rounded-2xl p-4">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-400">
                  <span>AdsCoin XP</span>
                  <Coins className="w-4 h-4 text-sky-400" />
                </div>
                <div className="text-xl sm:text-2xl font-black text-white mt-1">
                  {(profile?.totalCoins || 0).toLocaleString()}
                </div>
                <div className="text-[11px] text-sky-300 mt-1">
                  {profile?.nextTier
                    ? `${Math.max(0, profile.nextTier.minCoins - profile.totalCoins).toLocaleString()} to ${profile.nextTier.name}`
                    : profile?.tier?.name || "Bronze Tier"}
                </div>
              </div>

              <div className="bg-[#0F172A] border border-amber-400/25 rounded-2xl p-4">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-400">
                  <span>Reward Multiplier</span>
                  <Flame className="w-4 h-4 text-amber-400" />
                </div>
                <div className="text-xl sm:text-2xl font-black text-amber-300 mt-1">
                  {profile?.combinedMultiplier ? `${profile.combinedMultiplier}x` : "1.0x"}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">
                  {profile?.tier?.name || "Bronze"} ({profile?.tier?.multiplier || 1}x) · Day{" "}
                  {profile?.currentStreakDays || 0} ({profile?.streakMultiplier || 1}x)
                </div>
              </div>
            </section>

            {/* Google AdSense & Ad Manager Per-Ad Earnings + Firebase Cloud Sync */}
            <AdEarningsAndFirebaseCard
              authToken={authToken}
              onRequireAuth={onRequireAuth}
              onEarned={(msg) => showNotice("ok", msg)}
            />

            {/* 5 Live Express Earning Rate Cards */}
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base sm:text-lg font-black text-white">
                  Instant Earning Actions
                </h2>
                <span className="text-xs font-semibold text-slate-400">
                  {data.enabled ? "Live Payouts Active" : "Temporarily Paused"}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {ACTION_ORDER.map((actionType) => {
                  const rule = data.rates[actionType];
                  if (!rule) return null;
                  const meta = ACTION_META[actionType];
                  const Icon = meta.icon;
                  const used = Number(profile?.dailyCounters?.[actionType] || 0);
                  const cap = Math.max(1, Number(rule.dailyCap || 1));
                  const pct = Math.min(100, Math.round((used / cap) * 100));

                  return (
                    <div
                      key={actionType}
                      className={`bg-[#0F172A] border ${meta.border} rounded-2xl p-4 flex flex-col justify-between gap-3`}
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between">
                          <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${meta.accent}`}>
                            <Icon className="w-4 h-4" />
                          </div>
                          <span className="text-[10px] font-black text-slate-400 uppercase">
                            {used}/{cap} today
                          </span>
                        </div>
                        <div>
                          <h3 className="text-sm font-black text-white">{rule.label}</h3>
                          <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                            {rule.description}
                          </p>
                        </div>
                        <div className="flex items-baseline gap-2">
                          <span className="text-lg font-black text-emerald-300">
                            +{formatNgn(rule.rewardNgn)}
                          </span>
                          <span className="text-[11px] font-bold text-yellow-300">
                            +{rule.rewardCoins} XP
                          </span>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-emerald-400 to-yellow-400"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => handleActionCardClick(actionType)}
                          disabled={actionType === "VISIT" && Boolean(profile?.checkedInToday)}
                          className={`w-full py-2 rounded-xl text-[11px] font-black transition-all cursor-pointer ${
                            actionType === "VISIT" && profile?.checkedInToday
                              ? "bg-emerald-500/15 text-emerald-300 border border-emerald-400/30 cursor-default"
                              : "bg-white/10 hover:bg-yellow-400 hover:text-[#0A1128] text-white"
                          }`}
                        >
                          {actionType === "VISIT" && profile?.checkedInToday
                            ? "Claimed Today"
                            : meta.cta}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* 7-Day Visit Streak Check-In Calendar */}
            <section className="bg-[#0F172A] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-black text-white flex items-center gap-2">
                    <Flame className="w-4 h-4 text-amber-400" />
                    7-Day Visit Streak Calendar
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Check in daily to unlock up to <strong className="text-yellow-300">1.5x</strong> multiplier boosts on every action.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCheckIn}
                  disabled={busyKey === "checkin" || Boolean(profile?.checkedInToday)}
                  className={`px-4 py-2 rounded-xl text-xs font-black cursor-pointer ${
                    profile?.checkedInToday
                      ? "bg-emerald-500/15 text-emerald-300 border border-emerald-400/30 cursor-default"
                      : "bg-yellow-400 hover:bg-yellow-300 text-[#0A1128]"
                  }`}
                >
                  {profile?.checkedInToday ? "Today Claimed ✓" : "Claim Today's Bonus"}
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
                {data.streakRewards.map((tier) => {
                  const streak = profile?.currentStreakDays || 0;
                  const claimed = streak >= tier.day;
                  const isNext = streak + 1 === tier.day && !profile?.checkedInToday;
                  return (
                    <div
                      key={tier.day}
                      className={`rounded-xl p-3 border text-center transition-all ${
                        claimed
                          ? "bg-emerald-500/15 border-emerald-400/40"
                          : isNext
                          ? "bg-yellow-400/15 border-yellow-400"
                          : "bg-[#0A1128] border-white/10"
                      }`}
                    >
                      <div className="text-[10px] font-black uppercase text-slate-400">
                        Day {tier.day}
                      </div>
                      <div className="text-sm font-black text-white mt-1">
                        {formatNgn(tier.rewardNgn)}
                      </div>
                      <div className="text-[10px] font-bold text-yellow-300">
                        +{tier.rewardCoins} XP
                      </div>
                      <div className="text-[10px] font-black text-emerald-300 mt-1">
                        {tier.multiplier}x boost
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Daily Quests + Gemini 4 Neon AI Yield Coach */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Daily Express Quests */}
              <div className="lg:col-span-7 bg-[#0F172A] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-3">
                <h2 className="text-base font-black text-white flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-yellow-400" />
                  Daily Express Missions
                </h2>
                <div className="space-y-2.5">
                  {data.quests.map((q) => {
                    const pct = Math.min(100, Math.round((q.progress / Math.max(1, q.target)) * 100));
                    return (
                      <div
                        key={q.id}
                        className="bg-[#0A1128] border border-white/10 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center gap-3 justify-between"
                      >
                        <div className="flex-1 min-w-0 space-y-1.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-black text-white">{q.title}</span>
                            <span className="text-[10px] font-bold text-emerald-300">
                              +{formatNgn(q.bonusNgn)}
                            </span>
                            <span className="text-[10px] font-bold text-yellow-300">
                              +{q.bonusCoins} XP
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400">{q.description}</p>
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-1.5 bg-white/10 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-gradient-to-r from-sky-400 to-emerald-400"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="text-[10px] font-bold text-slate-300 whitespace-nowrap">
                              {q.progress}/{q.target}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleClaimQuest(q.id)}
                          disabled={!q.claimable || busyKey === q.id}
                          className={`px-3.5 py-2 rounded-xl text-xs font-black whitespace-nowrap shrink-0 cursor-pointer ${
                            q.claimed
                              ? "bg-emerald-500/15 text-emerald-300 border border-emerald-400/30 cursor-default"
                              : q.claimable
                              ? "bg-yellow-400 hover:bg-yellow-300 text-[#0A1128]"
                              : "bg-white/5 text-slate-500 border border-white/10 cursor-not-allowed"
                          }`}
                        >
                          {busyKey === q.id
                            ? "Claiming..."
                            : q.claimed
                            ? "Claimed ✓"
                            : q.claimable
                            ? "Claim Bonus"
                            : "In Progress"}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* AI Yield Coach */}
              <div className="lg:col-span-5 bg-gradient-to-br from-[#0F172A] to-[#132245] border border-sky-400/30 rounded-2xl p-4 sm:p-5 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-black text-white flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-sky-400" />
                      AI Yield Coach
                    </h2>
                    <p className="text-[11px] text-slate-400">
                      Personalized daily earning plan from your remaining caps &amp; quests.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleRunAiCoach}
                    disabled={aiLoading}
                    className="px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-[#0A1128] text-xs font-black flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    {aiLoading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    {aiLoading ? "Analyzing..." : aiCoach ? "Refresh Plan" : "Generate Plan"}
                  </button>
                </div>

                {aiError && (
                  <div className="p-3 rounded-xl bg-red-950/70 border border-red-400/40 text-xs font-semibold text-red-200 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{aiError}</span>
                  </div>
                )}

                {aiCoach ? (
                  <div className="space-y-3 flex-1">
                    <div className="bg-[#0A1128] border border-sky-400/25 rounded-xl p-3.5 space-y-1">
                      <div className="text-xs font-black text-white">{aiCoach.headline}</div>
                      <div className="flex flex-wrap items-center gap-3 text-[11px]">
                        <span className="text-emerald-300 font-bold">
                          Remaining Today: {formatNgn(aiCoach.estimatedRemainingPotentialNgn)}
                        </span>
                        <span className="text-yellow-300 font-bold">
                          Focus: {aiCoach.focusAction}
                        </span>
                      </div>
                    </div>
                    <div className="space-y-2">
                      {aiCoach.topTips.slice(0, 3).map((tip, idx) => (
                        <div
                          key={`${tip.actionType}-${idx}`}
                          className="bg-white/5 border border-white/10 rounded-xl p-3 space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-white">{tip.title}</span>
                            <span className="text-[11px] font-black text-emerald-300 whitespace-nowrap">
                              ~{formatNgn(tip.estRewardNgn)}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-300 leading-snug">{tip.detail}</p>
                        </div>
                      ))}
                    </div>
                    <p className="text-[11px] text-amber-200 bg-amber-500/10 border border-amber-400/20 rounded-xl p-2.5">
                      {aiCoach.streakNote}
                    </p>
                  </div>
                ) : (
                  <div className="flex-1 bg-[#0A1128]/70 border border-dashed border-white/15 rounded-xl p-6 flex flex-col items-center justify-center text-center space-y-2">
                    <Sparkles className="w-7 h-7 text-sky-400/70" />
                    <p className="text-xs font-bold text-slate-200">
                      {authToken
                        ? "Tap Generate Plan to maximize your earnings today."
                        : "Sign in to unlock your personalized earning plan."}
                    </p>
                    <p className="text-[11px] text-slate-400 max-w-xs">
                      Analyzes your live daily caps, quest progress, and streak multiplier to highlight the highest-value next actions.
                    </p>
                  </div>
                )}
              </div>
            </section>

            {/* Live Reward Feed + Leaderboard */}
            <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-black text-white flex items-center gap-2">
                    <Zap className="w-4 h-4 text-emerald-400" />
                    Live Reward Feed
                  </h2>
                  <span className="text-[10px] font-bold text-emerald-300">
                    {wsConnected ? "LIVE" : "RECENT"}
                  </span>
                </div>
                {mergedFeed.length === 0 ? (
                  <p className="text-xs text-slate-400 py-6 text-center">
                    No payouts yet today. Claim your daily visit to start the feed!
                  </p>
                ) : (
                  <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                    {mergedFeed.slice(0, 14).map((item) => (
                      <div
                        key={item.id}
                        className="bg-[#0A1128] border border-white/10 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-white truncate">
                            {item.playerName}{" "}
                            <span className="text-slate-400 font-normal">· {item.label}</span>
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {new Date(item.createdAt).toLocaleTimeString()}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-black text-emerald-300">
                            +{formatNgn(item.rewardNgn)}
                          </div>
                          <div className="text-[10px] font-bold text-yellow-300">
                            +{item.rewardCoins} XP
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-3">
                <h2 className="text-base font-black text-white flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-yellow-400" />
                  Top Express Earners
                </h2>
                {data.leaderboard.length === 0 ? (
                  <p className="text-xs text-slate-400 py-6 text-center">
                    Leaderboard fills as members earn rewards today.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                    {data.leaderboard.map((row) => (
                      <div
                        key={row.userId}
                        className="bg-[#0A1128] border border-white/10 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-6 h-6 rounded-lg font-black text-[11px] flex items-center justify-center shrink-0 ${
                              row.rank === 1
                                ? "bg-yellow-400 text-[#0A1128]"
                                : row.rank === 2
                                ? "bg-slate-300 text-[#0A1128]"
                                : row.rank === 3
                                ? "bg-amber-600 text-white"
                                : "bg-white/10 text-slate-300"
                            }`}
                          >
                            {row.rank}
                          </span>
                          <div className="min-w-0">
                            <div className="font-bold text-white truncate">{row.name}</div>
                            <div className="text-[10px] text-slate-400">
                              {row.tier} · {row.streakDays}d streak
                            </div>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-black text-emerald-300">
                            {formatNgn(row.totalEarnedNgn)}
                          </div>
                          <div className="text-[10px] text-yellow-300 font-bold">
                            {row.totalCoins.toLocaleString()} XP
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* Recent Personal Activity */}
            {authToken && data.myHistory.length > 0 && (
              <section className="bg-[#0F172A] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-3">
                <h2 className="text-base font-black text-white">Your Recent Credits</h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="text-[10px] uppercase text-slate-400 border-b border-white/10">
                        <th className="py-2 pr-3">Action</th>
                        <th className="py-2 pr-3">Detail</th>
                        <th className="py-2 pr-3">Multiplier</th>
                        <th className="py-2 pr-3">Reward</th>
                        <th className="py-2 text-right">Time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {data.myHistory.slice(0, 12).map((ev) => (
                        <tr key={ev.id}>
                          <td className="py-2 pr-3 font-bold text-sky-300">{ev.actionType}</td>
                          <td className="py-2 pr-3 text-slate-200">{ev.label}</td>
                          <td className="py-2 pr-3 text-amber-300 font-bold">{ev.multiplier}x</td>
                          <td className="py-2 pr-3 font-black text-emerald-300">
                            +{formatNgn(ev.rewardNgn)}{" "}
                            <span className="text-yellow-300 font-bold">+{ev.rewardCoins} XP</span>
                          </td>
                          <td className="py-2 text-right text-slate-400 whitespace-nowrap">
                            {new Date(ev.createdAt).toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </>
        ) : null}
      </div>
    </div>
  );
};
