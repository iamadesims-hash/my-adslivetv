export interface PublicAdSlot {
  slotId: string;
  name: string;
  network: "ADSENSE" | "GAM" | "HYBRID";
  format:
    | "DISPLAY"
    | "IN_FEED"
    | "IN_ARTICLE"
    | "MULTIPLEX"
    | "ANCHOR"
    | "REWARDED"
    | "VIDEO_PREROLL"
    | "INTERSTITIAL";
  placement: string;
  adsenseSlotId: string;
  gamAdUnitPath: string;
  sizes: [number, number][];
  enabled: boolean;
  rpmEstimateUsd: number;
  rewardImpressionNgn: number;
  rewardClickNgn: number;
}

export interface PublicAdsConfig {
  configId: string;
  adsenseEnabled: boolean;
  adsensePublisherId: string;
  autoAdsEnabled: boolean;
  gamEnabled: boolean;
  gamNetworkCode: string;
  gamImaVastTagUrl: string;
  anchorAdsEnabled: boolean;
  vignetteAdsEnabled: boolean;
  rewardedAdsEnabled: boolean;
  userAdRewardsEnabled: boolean;
  usdToNgnRate: number;
  userRevenueSharePct: number;
  updatedAt: string;
  slots: PublicAdSlot[];
  totals: {
    impressions: number;
    clicks: number;
    rewardedCompletions: number;
    totalUserPayoutsNgn: number;
  };
}

declare global {
  interface Window {
    adsbygoogle?: Record<string, unknown>[];
    googletag?: {
      cmd: Array<() => void>;
      defineSlot?: (
        adUnitPath: string,
        size: [number, number][],
        opt_div: string
      ) => { addService: (service: unknown) => unknown } | null;
      pubads?: () => {
        enableSingleRequest: () => void;
        collapseEmptyDivs: () => void;
      };
      enableServices?: () => void;
      display?: (divId: string) => void;
      destroySlots?: (slots?: unknown[]) => boolean;
      apiReady?: boolean;
    };
  }
}

let cachedConfigPromise: Promise<PublicAdsConfig | null> | null = null;
let adsenseLoadedForClient = "";
let gptLoaded = false;

export function fetchPublicAdsConfig(force = false): Promise<PublicAdsConfig | null> {
  if (!force && cachedConfigPromise) return cachedConfigPromise;
  cachedConfigPromise = fetch("/api/ads/config")
    .then(async (res) => {
      if (!res.ok) return null;
      const cfg: PublicAdsConfig = await res.json();
      if (cfg.adsenseEnabled && /^ca-pub-\d{10,20}$/i.test(cfg.adsensePublisherId)) {
        ensureAdSenseScriptLoaded(cfg.adsensePublisherId);
      }
      if (cfg.gamEnabled && /^\d{4,20}$/.test(cfg.gamNetworkCode)) {
        ensureGptScriptLoaded();
      }
      return cfg;
    })
    .catch(() => null);
  return cachedConfigPromise;
}

export function ensureAdSenseScriptLoaded(publisherId: string): void {
  if (typeof document === "undefined") return;
  const clean = String(publisherId || "").trim();
  if (!/^ca-pub-\d{10,20}$/i.test(clean)) return;
  if (adsenseLoadedForClient === clean) return;
  if (document.querySelector(`script[data-adslivetv-adsense="${clean}"]`)) {
    adsenseLoadedForClient = clean;
    return;
  }
  const script = document.createElement("script");
  script.async = true;
  script.crossOrigin = "anonymous";
  script.dataset.adslivetvAdsense = clean;
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(clean)}`;
  document.head.appendChild(script);
  adsenseLoadedForClient = clean;
}

export function ensureGptScriptLoaded(): void {
  if (typeof document === "undefined" || gptLoaded) return;
  window.googletag = window.googletag || { cmd: [] };
  if (document.querySelector('script[data-adslivetv-gpt="true"]')) {
    gptLoaded = true;
    return;
  }
  const script = document.createElement("script");
  script.async = true;
  script.dataset.adslivetvGpt = "true";
  script.src = "https://securepubads.g.doubleclick.net/tag/js/gpt.js";
  document.head.appendChild(script);
  window.googletag.cmd.push(() => {
    window.googletag?.pubads?.().enableSingleRequest();
    window.googletag?.pubads?.().collapseEmptyDivs();
    window.googletag?.enableServices?.();
  });
  gptLoaded = true;
}
