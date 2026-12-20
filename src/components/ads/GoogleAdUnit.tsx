import React, { useEffect, useRef, useState } from "react";
import { Coins, ExternalLink, Sparkles } from "lucide-react";
import { useFirebase } from "../../lib/FirebaseContext";
import {
  PublicAdSlot,
  PublicAdsConfig,
  fetchPublicAdsConfig,
} from "../../lib/googleAdsLoader";

export interface AdEarnedPayload {
  slotId: string;
  slotName: string;
  network: string;
  eventType: string;
  userShareNgn: number;
  coinsEarned: number;
  receiptRef: string;
}

interface GoogleAdUnitProps {
  slotId: string;
  authToken?: string | null;
  className?: string;
  compact?: boolean;
  onAdEarned?: (payload: AdEarnedPayload) => void;
  onOpenRewards?: () => void;
}

function formatNgn(val: number): string {
  return `₦${Number(val || 0).toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

export const GoogleAdUnit: React.FC<GoogleAdUnitProps> = ({
  slotId,
  authToken,
  className = "",
  compact = false,
  onAdEarned,
  onOpenRewards,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const trackedViewRef = useRef(false);
  const pushedAdRef = useRef(false);
  const [config, setConfig] = useState<PublicAdsConfig | null>(null);
  const [slot, setSlot] = useState<PublicAdSlot | null>(null);
  const [lastEarned, setLastEarned] = useState<number | null>(null);
  const { syncAdReceiptToFirestore, firebaseUser } = useFirebase();

  useEffect(() => {
    let active = true;
    void fetchPublicAdsConfig().then((cfg) => {
      if (!active || !cfg) return;
      setConfig(cfg);
      const found = cfg.slots.find((s) => s.slotId === slotId) || null;
      setSlot(found);
    });
    return () => {
      active = false;
    };
  }, [slotId]);

  const useLiveAdSense = Boolean(
    config?.adsenseEnabled &&
      slot?.enabled &&
      (slot.network === "ADSENSE" || slot.network === "HYBRID") &&
      /^ca-pub-\d{10,20}$/i.test(config.adsensePublisherId) &&
      slot.adsenseSlotId
  );

  const useLiveGam = Boolean(
    !useLiveAdSense &&
      config?.gamEnabled &&
      slot?.enabled &&
      (slot.network === "GAM" || slot.network === "HYBRID") &&
      /^\d{4,20}$/.test(config.gamNetworkCode) &&
      slot.gamAdUnitPath
  );

  const gptDivId = `div-gpt-ad-${slotId}`;

  // Trigger Google AdSense or GPT display safely once slot is mounted
  useEffect(() => {
    if (!slot || !slot.enabled || pushedAdRef.current) return;
    if (useLiveAdSense) {
      pushedAdRef.current = true;
      try {
        window.adsbygoogle = window.adsbygoogle || [];
        window.adsbygoogle.push({});
      } catch {
        // Ad blocker or pending script load
      }
    } else if (useLiveGam && window.googletag) {
      pushedAdRef.current = true;
      window.googletag.cmd.push(() => {
        try {
          const pubads = window.googletag?.pubads?.();
          if (pubads && slot.gamAdUnitPath) {
            window.googletag?.defineSlot?.(slot.gamAdUnitPath, slot.sizes, gptDivId)?.addService(pubads);
            window.googletag?.display?.(gptDivId);
          }
        } catch {
          // Ignore GPT define collisions on fast route switches
        }
      });
    }
  }, [slot, useLiveAdSense, useLiveGam, gptDivId]);

  const fireTrack = async (eventType: "VIEWABLE" | "CLICK") => {
    if (!slot || !slot.enabled) return;
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const minuteBucket = Math.floor(Date.now() / 60000);
      const res = await fetch("/api/ads/track", {
        method: "POST",
        headers,
        body: JSON.stringify({
          slotId: slot.slotId,
          network: useLiveGam ? "GAM" : useLiveAdSense ? "ADSENSE" : slot.network,
          eventType,
          pagePath: typeof window !== "undefined" ? window.location.pathname : "/",
          dedupKey: `${slot.slotId}_${eventType}_${minuteBucket}`,
        }),
      });
      if (!res.ok) return;
      const json = await res.json();
      if (json.credited && json.receipt) {
        const share = Number(json.receipt.userShareNgn || 0);
        setLastEarned(share);
        window.setTimeout(() => setLastEarned(null), 4000);
        onAdEarned?.({
          slotId: slot.slotId,
          slotName: slot.name,
          network: json.receipt.network,
          eventType,
          userShareNgn: share,
          coinsEarned: Number(json.receipt.coinsEarned || 0),
          receiptRef: json.receipt.id,
        });
        if (firebaseUser) {
          void syncAdReceiptToFirestore({
            slotId: slot.slotId,
            network: json.receipt.network,
            format: slot.format,
            eventType,
            userShareNgn: share,
            coinsEarned: Number(json.receipt.coinsEarned || 0),
            receiptRef: json.receipt.id,
          });
        }
      }
    } catch {
      // Non-blocking ad tracking
    }
  };

  // Fire viewable impression automatically when slot enters viewport
  useEffect(() => {
    if (!slot || !slot.enabled || trackedViewRef.current) return;
    const node = containerRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (trackedViewRef.current) return;
        const entry = entries[0];
        if (entry && entry.isIntersecting && entry.intersectionRatio >= 0.4) {
          trackedViewRef.current = true;
          void fireTrack("VIEWABLE");
          observer.disconnect();
        }
      },
      { threshold: [0.4] }
    );
    observer.observe(node);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slot?.slotId, slot?.enabled, authToken]);

  if (!slot || !slot.enabled) return null;

  return (
    <div
      ref={containerRef}
      className={`relative rounded-xl border border-white/10 bg-[#0F172A]/85 overflow-hidden ${className}`}
      data-ad-slot={slot.slotId}
      data-ad-network={slot.network}
    >
      {/* Ad Label & Live Earning Badge */}
      <div className="flex items-center justify-between px-3 py-1 border-b border-white/5 bg-black/25 text-[10px] text-slate-400">
        <span className="font-mono uppercase tracking-wider flex items-center gap-1.5">
          <span className="px-1.5 py-0.5 rounded bg-white/10 text-slate-200 font-bold">AD</span>
          <span>
            {useLiveAdSense
              ? "Google AdSense"
              : useLiveGam
              ? "Google Ad Manager"
              : slot.name}
          </span>
        </span>
        <span className="flex items-center gap-1.5 font-bold">
          {lastEarned !== null ? (
            <span className="text-emerald-300 flex items-center gap-1 animate-pulse">
              <Coins className="w-3 h-3" /> +{formatNgn(lastEarned)} earned
            </span>
          ) : config?.userAdRewardsEnabled ? (
            <span className="text-yellow-300/90 flex items-center gap-1">
              <Coins className="w-3 h-3" />
              Earn {formatNgn(slot.rewardImpressionNgn)}/view · {formatNgn(slot.rewardClickNgn)}/click
            </span>
          ) : null}
        </span>
      </div>

      {/* Live Google AdSense Tag */}
      {useLiveAdSense && config ? (
        <div
          className={compact ? "min-h-[60px] flex items-center justify-center p-1" : "min-h-[90px] flex items-center justify-center p-2"}
          onClick={() => void fireTrack("CLICK")}
        >
          <ins
            className="adsbygoogle"
            style={{ display: "block", width: "100%" }}
            data-ad-client={config.adsensePublisherId}
            data-ad-slot={slot.adsenseSlotId}
            data-ad-format={
              slot.format === "IN_ARTICLE"
                ? "fluid"
                : slot.format === "MULTIPLEX"
                ? "autorelaxed"
                : "auto"
            }
            data-full-width-responsive="true"
          />
        </div>
      ) : useLiveGam ? (
        <div
          className={compact ? "min-h-[60px] flex items-center justify-center p-1" : "min-h-[90px] flex items-center justify-center p-2"}
          onClick={() => void fireTrack("CLICK")}
        >
          <div id={gptDivId} className="w-full flex justify-center" />
        </div>
      ) : (
        /* Sponsored / House Frame shown cleanly while live Google IDs are awaiting setup */
        <button
          type="button"
          onClick={() => {
            void fireTrack("CLICK");
            onOpenRewards?.();
          }}
          className={`w-full text-left flex items-center justify-between gap-3 bg-gradient-to-r from-[#0F1E42] via-[#132952] to-[#0E2F2C] hover:brightness-110 transition-all cursor-pointer ${
            compact ? "px-3 py-2" : "px-4 py-3.5"
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className={`${compact ? "w-8 h-8" : "w-10 h-10"} rounded-xl bg-yellow-400/15 border border-yellow-400/30 flex items-center justify-center shrink-0`}>
              <Sparkles className={`${compact ? "w-4 h-4" : "w-5 h-5"} text-yellow-300`} />
            </div>
            <div className="min-w-0">
              <div className={`${compact ? "text-xs" : "text-sm"} font-black text-white truncate`}>
                {slot.name} — Sponsored Partner Placement
              </div>
              <div className="text-[11px] text-slate-300 truncate">
                {config?.userAdRewardsEnabled
                  ? `Tap to support AdSLiveTv & earn up to ${formatNgn(slot.rewardClickNgn)} in Rewards Express.`
                  : "Live sports, movies, music & creator hub sponsorship slot."}
              </div>
            </div>
          </div>
          <span className="px-3 py-1.5 rounded-lg bg-yellow-400 text-[#0A1128] text-[11px] font-black flex items-center gap-1 shrink-0 whitespace-nowrap">
            Explore <ExternalLink className="w-3 h-3" />
          </span>
        </button>
      )}
    </div>
  );
};
