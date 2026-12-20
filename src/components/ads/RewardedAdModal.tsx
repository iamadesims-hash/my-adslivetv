import React, { useEffect, useState } from "react";
import { CheckCircle2, Coins, Loader2, Play, Sparkles, X } from "lucide-react";
import { useFirebase } from "../../lib/FirebaseContext";

interface RewardedAdModalProps {
  open: boolean;
  authToken: string | null;
  rewardNgn?: number;
  onClose: () => void;
  onCompleted?: (earnedNgn: number, coins: number) => void;
}

export const RewardedAdModal: React.FC<RewardedAdModalProps> = ({
  open,
  authToken,
  rewardNgn = 65,
  onClose,
  onCompleted,
}) => {
  const [secondsLeft, setSecondsLeft] = useState(8);
  const [claiming, setClaiming] = useState(false);
  const [resultMsg, setResultMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const { syncAdReceiptToFirestore, firebaseUser } = useFirebase();

  useEffect(() => {
    if (!open) return;
    setSecondsLeft(8);
    setResultMsg(null);
    setErrorMsg(null);
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [open]);

  if (!open) return null;

  const handleClaim = async () => {
    setClaiming(true);
    setErrorMsg(null);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch("/api/ads/track", {
        method: "POST",
        headers,
        body: JSON.stringify({
          slotId: "rewards_rewarded_video",
          network: "GAM",
          eventType: "REWARDED_COMPLETE",
          pagePath: typeof window !== "undefined" ? window.location.pathname : "/rewards",
          dedupKey: `rewarded_${Math.floor(Date.now() / 45000)}`,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not verify rewarded ad.");
      if (json.credited && json.receipt) {
        const ngn = Number(json.receipt.userShareNgn || rewardNgn);
        const coins = Number(json.receipt.coinsEarned || 40);
        setResultMsg(`Credited +₦${ngn.toLocaleString()} & +${coins} AdsCoins to your wallet!`);
        if (firebaseUser) {
          void syncAdReceiptToFirestore({
            slotId: "rewards_rewarded_video",
            network: json.receipt.network,
            format: "REWARDED",
            eventType: "REWARDED_COMPLETE",
            userShareNgn: ngn,
            coinsEarned: coins,
            receiptRef: json.receipt.id,
          });
        }
        onCompleted?.(ngn, coins);
      } else {
        setErrorMsg(
          json.skipReason === "GUEST_VIEW"
            ? "Sign in to receive rewarded ad payouts in your wallet."
            : json.skipReason === "COOLDOWN_ACTIVE"
            ? "Cooldown active — please wait a few seconds before watching another rewarded ad."
            : json.skipReason === "DAILY_AD_CAP_REACHED"
            ? "Daily ad reward cap reached! Come back tomorrow."
            : "Rewarded view tracked."
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to claim rewarded payout.");
    } finally {
      setClaiming(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[95] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[#0F172A] border border-yellow-400/40 rounded-2xl max-w-md w-full overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
          <div className="flex items-center gap-2 text-sm font-black text-white">
            <Play className="w-4 h-4 text-yellow-400 fill-current" />
            Rewarded Sponsor Video
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
            aria-label="Close rewarded ad"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="rounded-xl bg-gradient-to-br from-[#102047] via-[#0B1736] to-[#0A2E2A] border border-white/10 p-6 text-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-yellow-400/15 border border-yellow-400/35 mx-auto flex items-center justify-center">
              <Sparkles className="w-7 h-7 text-yellow-300" />
            </div>
            <div className="text-base font-black text-white">
              AdSLiveTv Google Ad Manager Rewarded Spot
            </div>
            <p className="text-xs text-slate-300">
              Complete this sponsor break to earn instant wallet credit &amp; AdsCoin XP.
            </p>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/35 text-xs font-black text-emerald-300">
              <Coins className="w-3.5 h-3.5" />
              Reward: +₦{rewardNgn.toLocaleString()} + 40 AdsCoins
            </div>
          </div>

          {resultMsg && (
            <div className="p-3 rounded-xl bg-emerald-950/90 border border-emerald-400/50 text-xs font-bold text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{resultMsg}</span>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-950/80 border border-red-400/40 text-xs font-bold text-red-200">
              {errorMsg}
            </div>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white cursor-pointer"
            >
              {resultMsg ? "Done" : "Cancel"}
            </button>
            {!resultMsg && (
              <button
                type="button"
                disabled={secondsLeft > 0 || claiming}
                onClick={handleClaim}
                className="px-5 py-2.5 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {claiming ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Crediting...
                  </>
                ) : secondsLeft > 0 ? (
                  `Reward unlocks in ${secondsLeft}s`
                ) : (
                  <>
                    <Coins className="w-3.5 h-3.5" /> Claim Ad Reward
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
