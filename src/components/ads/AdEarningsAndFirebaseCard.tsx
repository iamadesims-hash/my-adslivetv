import React, { useCallback, useEffect, useState } from "react";
import {
  Cloud,
  Coins,
  Eye,
  LogIn,
  LogOut,
  MousePointerClick,
  Play,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { useFirebase } from "../../lib/FirebaseContext";
import { RewardedAdModal } from "./RewardedAdModal";

interface MyAdEarnings {
  todayEarnedNgn: number;
  totalEarnedNgn: number;
  totalCoins: number;
  dailyCapNgn: number;
  impressions: number;
  viewables: number;
  clicks: number;
  rewardedCompletions: number;
  byNetwork: Record<string, { count: number; ngn: number }>;
  recentReceipts: Array<{
    id: string;
    slotName: string;
    network: string;
    eventType: string;
    userShareNgn: number;
    coinsEarned: number;
    createdAt: string;
  }>;
}

interface AdEarningsAndFirebaseCardProps {
  authToken: string | null;
  onRequireAuth?: () => void;
  onEarned?: (msg: string) => void;
}

function formatNgn(val: number): string {
  return `₦${Number(val || 0).toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

export const AdEarningsAndFirebaseCard: React.FC<AdEarningsAndFirebaseCardProps> = ({
  authToken,
  onRequireAuth,
  onEarned,
}) => {
  const {
    firebaseUser,
    firestoreConnected,
    authError,
    syncedReceipts,
    signInWithGoogle,
    signOutFirebase,
  } = useFirebase();
  const [earnings, setEarnings] = useState<MyAdEarnings | null>(null);
  const [loading, setLoading] = useState(false);
  const [rewardedOpen, setRewardedOpen] = useState(false);

  const loadMyEarnings = useCallback(async () => {
    if (!authToken) {
      setEarnings(null);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/ads/my-earnings", {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        setEarnings(await res.json());
      }
    } catch {
      // Non-fatal
    } finally {
      setLoading(false);
    }
  }, [authToken]);

  useEffect(() => {
    void loadMyEarnings();
  }, [loadMyEarnings]);

  return (
    <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Per-Ad Earnings Breakdown (AdSense + Ad Manager) */}
      <div className="lg:col-span-7 bg-[#0F172A] border border-yellow-400/25 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-black text-white flex items-center gap-2">
              <Coins className="w-4 h-4 text-yellow-400" />
              Google AdSense &amp; Ad Manager Earnings
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Earn NGN automatically from every display, in-feed, in-article, anchor &amp; rewarded ad shown on AdSLiveTv.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (!authToken) {
                  onRequireAuth?.();
                  return;
                }
                setRewardedOpen(true);
              }}
              className="px-3.5 py-2 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] text-xs font-black flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Watch Rewarded Ad
            </button>
            <button
              type="button"
              onClick={loadMyEarnings}
              disabled={loading}
              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 cursor-pointer"
              aria-label="Refresh ad earnings"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="bg-[#0A1128] border border-white/10 rounded-xl p-3">
            <div className="text-[10px] font-bold text-slate-400 flex items-center gap-1">
              <Coins className="w-3 h-3 text-emerald-400" /> Today Ads
            </div>
            <div className="text-lg font-black text-emerald-300 mt-0.5">
              {formatNgn(earnings?.todayEarnedNgn || 0)}
            </div>
          </div>
          <div className="bg-[#0A1128] border border-white/10 rounded-xl p-3">
            <div className="text-[10px] font-bold text-slate-400 flex items-center gap-1">
              <Eye className="w-3 h-3 text-sky-400" /> Ad Views
            </div>
            <div className="text-lg font-black text-white mt-0.5">
              {earnings?.impressions || 0}
            </div>
          </div>
          <div className="bg-[#0A1128] border border-white/10 rounded-xl p-3">
            <div className="text-[10px] font-bold text-slate-400 flex items-center gap-1">
              <MousePointerClick className="w-3 h-3 text-yellow-400" /> Ad Clicks
            </div>
            <div className="text-lg font-black text-white mt-0.5">
              {earnings?.clicks || 0}
            </div>
          </div>
          <div className="bg-[#0A1128] border border-white/10 rounded-xl p-3">
            <div className="text-[10px] font-bold text-slate-400">Rewarded Ads</div>
            <div className="text-lg font-black text-amber-300 mt-0.5">
              {earnings?.rewardedCompletions || 0}
            </div>
          </div>
        </div>

        {earnings && earnings.recentReceipts.length > 0 ? (
          <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1 text-xs">
            {earnings.recentReceipts.slice(0, 6).map((r) => (
              <div
                key={r.id}
                className="bg-[#0A1128] border border-white/10 rounded-lg px-3 py-1.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0 truncate text-slate-200">
                  <span className="font-bold text-sky-300">{r.network}</span> · {r.slotName} ({r.eventType})
                </div>
                <span className="font-black text-emerald-300 shrink-0">
                  +{formatNgn(r.userShareNgn)}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-xs text-slate-400 bg-[#0A1128]/70 border border-white/5 rounded-xl p-3 text-center">
            {authToken
              ? "Browse AdSLiveTv or tap Watch Rewarded Ad to record your first Google Ad earning receipt."
              : "Sign in to earn NGN & AdsCoins on every single ad displayed across AdSLiveTv."}
          </div>
        )}
      </div>

      {/* Firebase Google Auth & Cloud Receipt Sync */}
      <div className="lg:col-span-5 bg-[#0F172A] border border-sky-400/25 rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-black text-white flex items-center gap-2">
              <Cloud className="w-4 h-4 text-sky-400" />
              Firebase Cloud Sync
            </h2>
            <span
              className={`text-[10px] font-black px-2 py-0.5 rounded border ${
                firestoreConnected
                  ? "bg-emerald-500/15 border-emerald-400/35 text-emerald-300"
                  : "bg-slate-700/40 border-white/10 text-slate-300"
              }`}
            >
              {firestoreConnected ? "CONNECTED" : "INITIALIZING"}
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Link your Google account via Firebase Authentication to securely back up every ad-earning receipt in Cloud Firestore.
          </p>

          {authError && (
            <div className="text-[11px] text-red-300 bg-red-950/60 border border-red-400/30 rounded-lg px-2.5 py-2">
              {authError}
            </div>
          )}

          {firebaseUser ? (
            <div className="bg-[#0A1128] border border-emerald-400/25 rounded-xl p-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-black text-white flex items-center gap-1.5 truncate">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  {firebaseUser.displayName || "Google Member"}
                </div>
                <div className="text-[10px] text-slate-400 truncate">
                  {firebaseUser.email} · {syncedReceipts.length} receipts synced
                </div>
              </div>
              <button
                type="button"
                onClick={() => void signOutFirebase()}
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-bold text-slate-200 flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <LogOut className="w-3 h-3" /> Sign Out
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="w-full py-2.5 rounded-xl bg-white hover:bg-slate-100 text-[#0A1128] text-xs font-black flex items-center justify-center gap-2 shadow cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              Continue with Google (Firebase Sync)
            </button>
          )}
        </div>

        <div className="text-[11px] text-slate-400 border-t border-white/10 pt-3 flex items-center justify-between">
          <span>Ads.txt Verification</span>
          <a
            href="/ads.txt"
            target="_blank"
            rel="noreferrer"
            className="text-sky-300 hover:text-sky-200 font-bold"
          >
            View /ads.txt ↗
          </a>
        </div>
      </div>

      <RewardedAdModal
        open={rewardedOpen}
        authToken={authToken}
        onClose={() => setRewardedOpen(false)}
        onCompleted={(ngn, coins) => {
          onEarned?.(`Rewarded ad complete! +${formatNgn(ngn)} & +${coins} AdsCoins.`);
          void loadMyEarnings();
        }}
      />
    </section>
  );
};
