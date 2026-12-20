import React from "react";
import { Zap, X, Coins } from "lucide-react";
import type { LiveRewardToast } from "./useEarningsExpress";

interface LiveEarningsTickerBarProps {
  toast: LiveRewardToast | null;
  onDismiss: () => void;
  onOpenRewards?: () => void;
}

const ACTION_LABELS: Record<string, string> = {
  CLICK: "Verified Click Reward",
  VISIT: "Visit Bonus Credited",
  WATCH_STREAM: "Watch & Stream Reward",
  UPLOAD_EXPRESS: "Upload Express Bonus",
  DOWNLOAD_EXPRESS: "Download Express Bonus",
  STREAK_BONUS: "Visit Streak Bonus",
  QUEST_BONUS: "Daily Quest Completed",
};

export const LiveEarningsTickerBar: React.FC<LiveEarningsTickerBarProps> = ({
  toast,
  onDismiss,
  onOpenRewards,
}) => {
  if (!toast) return null;

  return (
    <div
      className="fixed bottom-20 left-4 right-4 sm:left-auto sm:right-5 sm:bottom-6 z-[75] max-w-sm ml-auto pointer-events-auto"
      role="status"
      aria-live="polite"
    >
      <div className="bg-[#0F172A]/95 backdrop-blur-md border border-emerald-400/50 shadow-[0_10px_40px_rgba(16,185,129,0.28)] rounded-2xl px-4 py-3 flex items-center gap-3">
        <button
          type="button"
          onClick={onOpenRewards}
          className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-400 to-yellow-400 text-[#0A1128] flex items-center justify-center shrink-0 shadow cursor-pointer"
          aria-label="Open Rewards Express"
        >
          <Zap className="w-5 h-5 fill-current" />
        </button>

        <div
          className="flex-1 min-w-0 cursor-pointer"
          onClick={onOpenRewards}
        >
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-black text-emerald-300">
              +₦{toast.rewardNgn.toLocaleString(undefined, { maximumFractionDigits: 2 })}
            </span>
            <span className="text-[11px] font-bold text-yellow-300 flex items-center gap-0.5">
              <Coins className="w-3 h-3" />+{toast.rewardCoins}
            </span>
            {toast.multiplier > 1 && (
              <span className="text-[10px] font-black text-[#0A1128] bg-yellow-400 px-1.5 py-0.5 rounded">
                {toast.multiplier}x
              </span>
            )}
          </div>
          <div className="text-[11px] font-semibold text-white truncate">
            {ACTION_LABELS[toast.actionType] || toast.label}
          </div>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          aria-label="Dismiss reward notification"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
