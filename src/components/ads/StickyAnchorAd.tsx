import React, { useState } from "react";
import { X } from "lucide-react";
import { GoogleAdUnit, type AdEarnedPayload } from "./GoogleAdUnit";

interface StickyAnchorAdProps {
  authToken?: string | null;
  onAdEarned?: (payload: AdEarnedPayload) => void;
  onOpenRewards?: () => void;
}

export const StickyAnchorAd: React.FC<StickyAnchorAdProps> = ({
  authToken,
  onAdEarned,
  onOpenRewards,
}) => {
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) return null;

  return (
    <div className="hidden xl:block fixed bottom-14 left-0 right-0 z-20 px-4 pb-2 pointer-events-none">
      <div className="max-w-4xl mx-auto relative pointer-events-auto shadow-2xl">
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Close anchor ad"
          className="absolute -top-2.5 -right-1.5 z-10 w-6 h-6 rounded-full bg-[#0F172A] border border-white/25 text-slate-200 hover:text-white flex items-center justify-center shadow cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
        <GoogleAdUnit
          slotId="sticky_bottom_anchor"
          authToken={authToken}
          compact
          onAdEarned={onAdEarned}
          onOpenRewards={onOpenRewards}
        />
      </div>
    </div>
  );
};
