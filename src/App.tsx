import React, { useState, useEffect, useRef, useCallback } from "react";
import { 
  Play, 
  Pause, 
  Award, 
  Radio, 
  Tv, 
  Database, 
  Key, 
  Settings, 
  MessageSquare, 
  Send, 
  Sparkles, 
  Shield, 
  User, 
  Info, 
  Calendar, 
  MapPin, 
  TrendingUp, 
  Users, 
  Heart, 
  Share2, 
  Maximize2, 
  CreditCard, 
  ChevronRight, 
  Zap, 
  RefreshCw, 
  BarChart3, 
  AlertCircle, 
  Trash2, 
  Check, 
  Lock, 
  Gift,
  Moon,
  Copy,
  ArrowLeft,
  ShoppingBag,
  Wallet
} from "lucide-react";

import {
  Match,
  MatchStatus, 
  NewsArticle, 
  User as UserType, 
  BettingAffiliate, 
  ChatMessage,
  SleepMoodStatus,
  ReferralStats,
  StreamTransponder
} from "./types";
import { HlsVideoPlayer } from "./components/HlsVideoPlayer";
import {
  EspnLiveEventsBoard,
  EspnLeagueSummary,
  EspnLiveEventsCounts,
} from "./components/EspnLiveEventsBoard";
import { AdSGamOnHub } from "./components/adsgamon/AdSGamOnHub";
import { AdSMovieHub } from "./components/adsmoviehub/AdSMovieHub";
import { AdSHearMusicHub } from "./components/adshearmusic/AdSHearMusicHub";
import { RewardsExpressHub } from "./components/earnings/RewardsExpressHub";
import { LiveEarningsTickerBar } from "./components/earnings/LiveEarningsTickerBar";
import { useEarningsExpress } from "./components/earnings/useEarningsExpress";
import { GoogleAdUnit, type AdEarnedPayload } from "./components/ads/GoogleAdUnit";
import { StickyAnchorAd } from "./components/ads/StickyAnchorAd";
import { NotificationCenter } from "./components/NotificationCenter";
import { KycLoginPopup } from "./components/KycLoginPopup";
import { ConnectedWalletBonusModal } from "./components/adsgamon/ConnectedWalletBonusModal";
import type { WalletModalTab } from "./components/adsgamon/WalletBonusModal";
import { AdSGamOnBootstrapPayload, formatNaira } from "./components/adsgamon/types";
import { goBackPage, hasPreviousAppRoute, navigateToPath } from "./utils/navigation";
import { FintechHeader } from "./components/ecosystem/FintechHeader";
import { MobileBottomNav } from "./components/ecosystem/MobileBottomNav";
import { LiveOddsTickerStrip } from "./components/ecosystem/LiveOddsTickerStrip";
import { BroadcastSportsbookStage } from "./components/ecosystem/BroadcastSportsbookStage";
import { PremieresAndMarketplaceRails } from "./components/ecosystem/PremieresAndMarketplaceRails";
import { MusicCasinoArena } from "./components/ecosystem/MusicCasinoArena";
import { BrandLogo } from "./components/BrandLogo";
import type { MarketplaceTileItem, QuickBetSelection } from "./components/ecosystem/types";

interface AppProps {
  authToken?: string | null;
  onAuthTokenChange?: (token: string | null) => void;
}

const LiveSpectatorCount: React.FC<{ initialCount?: number }> = ({ initialCount = 14820 }) => {
  const [count, setCount] = useState(initialCount);
  useEffect(() => {
    const id = setInterval(() => {
      setCount((prev) => Math.max(1200, prev + Math.floor(Math.random() * 50) - 20));
    }, 4000);
    return () => clearInterval(id);
  }, []);
  return <span>👥 Specs: <b className="text-white tabular-nums">{count.toLocaleString()}</b></span>;
};

const DEFAULT_ESPN_TRANSPONDER: StreamTransponder = {
  id: "espn-direct",
  name: "ESPN Direct Stream",
  quality: "1080p Low-Latency",
  streamUrl: "https://stream.mux.com/v69RSHhFelSm4701snP22dYz2jICy4E4FUyk02rW4gxRM.m3u8",
  playbackId: "v69RSHhFelSm4701snP22dYz2jICy4E4FUyk02rW4gxRM",
  fallbackMp4: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
  protocol: "HLS",
};

const DEFAULT_ESPN_MATCH: Match = {
  id: "espn-direct-hub",
  league: "ESPN Direct Stream • Live Hub",
  homeTeam: "ESPN Direct",
  homeLogo: "",
  awayTeam: "Live Stream",
  awayLogo: "",
  homeScore: 0,
  awayScore: 0,
  status: MatchStatus.LIVE,
  statusDetail: "LIVE 24/7",
  minute: 1,
  date: "LIVE NOW",
  time: "24/7",
  venue: "ESPN Global Studio",
  streamUrl: DEFAULT_ESPN_TRANSPONDER.streamUrl,
  playbackId: DEFAULT_ESPN_TRANSPONDER.playbackId,
  streamProvider: "MUX",
  dataSource: "ESPN",
  broadcastChannels: ["ESPN", "ESPN+"],
  events: [],
  stats: {
    possession: { home: 50, away: 50 },
    shots: { home: 0, away: 0 },
    shotsOnTarget: { home: 0, away: 0 },
    xG: { home: 0, away: 0 },
    corners: { home: 0, away: 0 },
    fouls: { home: 0, away: 0 },
    saves: { home: 0, away: 0 },
    yellowCards: { home: 0, away: 0 },
    redCards: { home: 0, away: 0 },
  },
  lineups: {
    home: { formation: "4-3-3", startingXI: [], substitutes: [] },
    away: { formation: "4-3-3", startingXI: [], substitutes: [] },
  },
  commentary: [],
};

const VIEWER_STORAGE_KEY = "adslivetv_viewer_id";

function getOrCreateViewerId(): string {
  try {
    const existing = window.localStorage.getItem(VIEWER_STORAGE_KEY);
    if (existing && existing.trim()) return existing.trim();
    const generated =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? `vw_${crypto.randomUUID()}`
        : `vw_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(VIEWER_STORAGE_KEY, generated);
    return generated;
  } catch {
    return "vw_session_guest";
  }
}

export default function App({ authToken: sharedAuthToken, onAuthTokenChange }: AppProps = {}) {
  // STATE MANAGEMENT
  const [matches, setMatches] = useState<Match[]>([]);
  const [activeMatch, setActiveMatch] = useState<Match | null>(null);
  const [news, setNews] = useState<NewsArticle[]>([]);
  const [affiliates, setAffiliates] = useState<BettingAffiliate[]>([]);
  const [currentUser, setCurrentUser] = useState<UserType>({
    id: "guest-id",
    email: "",
    name: "Guest Fan",
    role: "Guest",
    subscriptionPlan: "Free"
  });

  // UI tabs and controls
  const [activeTab, setActiveTab] = useState<"stream" | "scores" | "wc" | "news" | "vip" | "partners" | "schedules" | "rewards">("stream");
  const [headerSearchQuery, setHeaderSearchQuery] = useState("");
  const [matchDetailTab, setMatchDetailTab] = useState<"stats" | "lineup" | "commentary" | "events">("commentary");
  const [selectedNews, setSelectedNews] = useState<NewsArticle | null>(null);
  const [loadingSummaryId, setLoadingSummaryId] = useState<string | null>(null);
  const [newsSummaries, setNewsSummaries] = useState<Record<string, string>>({});


  // Custom chat state
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    { id: "1", sender: "ai", text: "Welcome to the **AdSLiveTv** Pundit Box! I'm your AI Tactical Analyst. Choose any live match, and I can forecast line statistics, 4-3-3 high-press plans, or tell you who is leading Group A!", timestamp: "16:47" }
  ]);
  const [inputMessage, setInputMessage] = useState("");
  const [loadingChat, setLoadingChat] = useState(false);

  // Poll state
  const [pollVotes, setPollVotes] = useState<Record<string, { homeVotes: number; drawVotes: number; awayVotes: number; userVoted?: string }>>({});
  
  // Floating stream reactions
  const [floatingReactions, setFloatingReactions] = useState<{ id: number; symbol: string; x: number; y: number }[]>([]);
  const [streamAudioLang, setStreamAudioLang] = useState("English (US)");
  const [streamResolution, setStreamResolution] = useState("1080p Ultra HD");
  const [mockChats, setMockChats] = useState<{ id: string; user: string; text: string; sub: string }[]>([
    { id: "c1", user: "Zizou_Fan", text: "What a screamer from Vinícius!", sub: "VIP" },
    { id: "c2", user: "GoonerSam", text: "Saka's extension has literally made my year 🔴⚪", sub: "Premium" },
    { id: "c3", user: "TacticalPep", text: "Madrid's high line will suffer against Haaland in the second half.", sub: "Free" }
  ]);
  const [newChatInput, setNewChatInput] = useState("");

  const [localAuthToken, setLocalAuthToken] = useState<string | null>(null);
  const activeAuthToken = sharedAuthToken !== undefined ? sharedAuthToken : localAuthToken;
  const activeAuthTokenRef = useRef<string | null>(activeAuthToken);
  activeAuthTokenRef.current = activeAuthToken;
  const viewerIdRef = useRef<string>(getOrCreateViewerId());
  const updateAuthToken = (tok: string | null) => {
    setLocalAuthToken(tok);
    if (onAuthTokenChange) onAuthTokenChange(tok);
  };
  const getViewerHeaders = useCallback((includeJson = false): Record<string, string> => {
    const headers: Record<string, string> = {
      "X-Viewer-Id": viewerIdRef.current,
    };
    if (includeJson) headers["Content-Type"] = "application/json";
    if (activeAuthTokenRef.current) {
      headers.Authorization = `Bearer ${activeAuthTokenRef.current}`;
    }
    return headers;
  }, []);

  // Real-time Earnings & Rewards Express hook (visit ping, 60s watch heartbeat, click rewards & live WS toast)
  const {
    lastToast: earningsToast,
    dismissToast: dismissEarningsToast,
    emitExpressEvent,
    pushToast: pushEarningsToast,
  } = useEarningsExpress({
    authToken: activeAuthToken,
    isWatching: activeTab === "stream" || activeTab === "wc" || activeTab === "schedules",
    watchLabel:
      activeTab === "wc"
        ? "AdSMovieHub Stream"
        : activeTab === "schedules"
        ? "AdSHearMusic Stream"
        : activeMatch
        ? `${activeMatch.homeTeam} vs ${activeMatch.awayTeam}`
        : "Live Sports Stream",
  });

  const handleAdEarned = useCallback(
    (payload: AdEarnedPayload) => {
      pushEarningsToast({
        id: payload.receiptRef,
        actionType: payload.eventType === "CLICK" ? "CLICK" : "WATCH_STREAM",
        label: `${payload.network} · ${payload.slotName}`,
        rewardNgn: payload.userShareNgn,
        rewardCoins: payload.coinsEarned,
        multiplier: 1,
        createdAt: Date.now(),
      });
    },
    [pushEarningsToast]
  );

  // Subscription Checkout Simulation State
  const [checkoutModalOpen, setCheckoutModalOpen] = useState(false);
  const [checkoutPlan, setCheckoutPlan] = useState<"Premium" | "VIP" | null>(null);
  const [couponCode, setCouponCode] = useState("");
  const [couponResult, setCouponResult] = useState<string | null>(null);
  const [validatedCouponDiscount, setValidatedCouponDiscount] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState<"stripe" | "paypal" | "crypto">("stripe");
  const [creditCardNumber, setCreditCardNumber] = useState("4242 4242 4242 4242");
  const [checkoutProcessing, setCheckoutProcessing] = useState(false);

  // Unified AdSGamOn Dual-Wallet & 3 Bonus Triggers Modal State
  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [walletModalTab, setWalletModalTab] = useState<WalletModalTab>("DEPOSIT");
  const [sharedWalletData, setSharedWalletData] = useState<AdSGamOnBootstrapPayload | null>(null);
  const [walletSyncKey, setWalletSyncKey] = useState(0);
  const openWalletModal = useCallback((tab: WalletModalTab = "DEPOSIT") => {
    setWalletModalTab(tab);
    setWalletModalOpen(true);
  }, []);

  // SleepMood, Referrals & HLS Transponders State
  const [sleepMood, setSleepMood] = useState<SleepMoodStatus | null>(null);
  const [referralStats, setReferralStats] = useState<ReferralStats | null>(null);
  const [referralModalOpen, setReferralModalOpen] = useState(false);
  const [transponders, setTransponders] = useState<StreamTransponder[]>([DEFAULT_ESPN_TRANSPONDER]);
  const [activeTransponder, setActiveTransponder] = useState<StreamTransponder | null>(DEFAULT_ESPN_TRANSPONDER);
  const [refFriendName, setRefFriendName] = useState("");
  const [refFriendPlan, setRefFriendPlan] = useState<"Free" | "Premium" | "VIP">("Free");
  const [referralClaiming, setReferralClaiming] = useState(false);
  const [copiedRefLink, setCopiedRefLink] = useState(false);

  // Real Auth Modal & Login-Only KYC Popup states
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [authEmail, setAuthEmail] = useState("");
  const [authName, setAuthName] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [kycPopupOpen, setKycPopupOpen] = useState(false);
  
  // States for tracking global active platform push notifications broadcast
  const [activeBroadcast, setActiveBroadcast] = useState<{ id: string; title: string; message: string; type: string } | null>(null);
  const [dismissedBroadcastId, setDismissedBroadcastId] = useState<string | null>(null);

  // --- MATCH NOTIFICATION SUBSCRIPTIONS AND PIP ---
  const [subscribedMatchIds, setSubscribedMatchIds] = useState<string[]>([]);
  const [successToast, setSuccessToast] = useState<string | null>(null);
  const [goalAlert, setGoalAlert] = useState<{ matchId: string; title: string; subtitle: string; minute: number; homeTeam: string; awayTeam: string; homeScore: number; awayScore: number } | null>(null);
  const [isPlayoutActive, setIsPlayoutActive] = useState<boolean>(true);
  const previousMatchesRef = useRef<Match[]>([]);

  // External Feeds Integration (Strictly ESPN + SportMonks v3 + RapidAPI)
  const [selectedApiFeed, setSelectedApiFeed] = useState<"all" | "espn" | "local" | "api-football">("all");
  const [liveOnlyFeed, setLiveOnlyFeed] = useState<boolean>(false);
  const [manualTransponderOverride, setManualTransponderOverride] = useState<boolean>(false);
  const [activeDataSource, setActiveDataSource] = useState<string>("ESPN + SportMonks v3 + RapidAPI");
  const [apiLeagues, setApiLeagues] = useState<any[]>([]);
  const [apiFeatures, setApiFeatures] = useState<any[]>([]);
  const [providersStatus, setProvidersStatus] = useState<Record<string, { active: boolean; mode: string }>>({});
  const [apiLoading, setApiLoading] = useState<boolean>(false);
  const [espnEvents, setEspnEvents] = useState<Match[]>([]);
  const [espnCounts, setEspnCounts] = useState<EspnLiveEventsCounts | undefined>(undefined);
  const [espnLeagues, setEspnLeagues] = useState<EspnLeagueSummary[]>([]);
  const [espnUpdatedAt, setEspnUpdatedAt] = useState<string>("");
  const [espnLoading, setEspnLoading] = useState<boolean>(false);
  const selectedApiFeedRef = useRef(selectedApiFeed);
  const liveOnlyFeedRef = useRef(liveOnlyFeed);
  const activeMatchRef = useRef<Match | null>(activeMatch);
  const subscribedMatchIdsRef = useRef<string[]>(subscribedMatchIds);
  const hydratedMatchIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    selectedApiFeedRef.current = selectedApiFeed;
  }, [selectedApiFeed]);

  useEffect(() => {
    liveOnlyFeedRef.current = liveOnlyFeed;
  }, [liveOnlyFeed]);

  useEffect(() => {
    activeMatchRef.current = activeMatch;
  }, [activeMatch]);

  useEffect(() => {
    subscribedMatchIdsRef.current = subscribedMatchIds;
  }, [subscribedMatchIds]);

  // Web Audio Synthesizer Beep for Bell click
  const playSubtleBeep = () => {
    try {
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.frequency.setValueAtTime(880, audioCtx.currentTime); // A5 high beep
      osc.type = "sine";
      gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.3);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.3);
    } catch (e) {
      console.warn("Audio Context blocked or failed:", e);
    }
  };

  // Web Audio Synthesizer Goal Alert Stadium Horn for push alerts
  const playAudioGoalSound = () => {
    try {
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc1 = audioCtx.createOscillator();
      const osc2 = audioCtx.createOscillator();
      const gainNode = audioCtx.createGain();
      osc1.connect(gainNode);
      osc2.connect(gainNode);
      gainNode.connect(audioCtx.destination);
      osc1.frequency.setValueAtTime(330, audioCtx.currentTime); // E4
      osc2.frequency.setValueAtTime(440, audioCtx.currentTime); // A4
      osc1.type = "sawtooth";
      osc2.type = "sawtooth";
      gainNode.gain.setValueAtTime(0.25, audioCtx.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 1.2);
      osc1.start();
      osc2.start();
      osc1.stop(audioCtx.currentTime + 1.2);
      osc2.stop(audioCtx.currentTime + 1.2);
    } catch (e) {
      console.warn("Audio Context blocked or failed:", e);
    }
  };

  const handleToggleSubscribe = (e: React.MouseEvent, matchId: string) => {
    e.stopPropagation();
    let updated: string[];
    let subscribed: boolean;
    if (subscribedMatchIds.includes(matchId)) {
      updated = subscribedMatchIds.filter(id => id !== matchId);
      subscribed = false;
    } else {
      updated = [...subscribedMatchIds, matchId];
      subscribed = true;
    }
    setSubscribedMatchIds(updated);
    playSubtleBeep();
    
    const targetMatch = matches.find(m => m.id === matchId);
    if (targetMatch) {
      if (subscribed) {
        setSuccessToast(`🔔 Push subscribe active: You will receive real-time goal alerts for ${targetMatch.homeTeam} vs ${targetMatch.awayTeam}!`);
      } else {
        setSuccessToast(`🔕 Unsubscribed: Real-time goal alerts disabled for ${targetMatch.homeTeam} vs ${targetMatch.awayTeam}.`);
      }
      setTimeout(() => setSuccessToast(null), 4000);
    }
  };
  // --- END OF NEW STATES ---
  
  // Ref to match container
  const commentaryEndRef = useRef<HTMLDivElement>(null);

  // FETCH DATA ON MOUNT
  useEffect(() => {
    fetchInitialData();
    // Refresh scores and commentary periodically to create real-time ticker
    const interval = setInterval(() => refreshMatches(false), 12000);
    return () => clearInterval(interval);
  }, []);

  const fetchSleepMoodAndReferrals = async () => {
    try {
      const headers = getViewerHeaders(false);
      const [smRes, refRes] = await Promise.all([
        fetch("/api/sleepmood/status", { headers }),
        fetch("/api/referrals/my-stats", { headers })
      ]);
      if (smRes.ok) {
        setSleepMood(await smRes.json());
      }
      if (refRes.ok) {
        setReferralStats(await refRes.json());
      }
    } catch (err) {
      console.warn("Failed to sync SleepMood/Referrals:", err);
    }
  };

  const trackStreamView = async () => {
    try {
      const res = await fetch("/api/sleepmood/track-view", {
        method: "POST",
        headers: getViewerHeaders(false),
      });
      if (res.ok) {
        setSleepMood(await res.json());
      }
    } catch (err) {
      console.warn("Failed to track stream view:", err);
    }
  };

  const fetchInitialData = async () => {
    try {
      // Check ?ref= referral link arrival
      const params = new URLSearchParams(window.location.search);
      const refParam = params.get("ref");
      if (refParam) {
        fetch("/api/referrals/claim", {
          method: "POST",
          headers: getViewerHeaders(true),
          body: JSON.stringify({
            friendName: "Invited Fan",
            upgradedPlan: "Free",
            referrerId: refParam
          })
        }).catch(() => {});
        window.history.replaceState({}, document.title, window.location.pathname);
        setSuccessToast(`🎁 Welcome via referral invite (${refParam})! Sign-up credit applied.`);
        setTimeout(() => setSuccessToast(null), 5000);
      }

      const [userRes, trRes, newsRes, affiliatesRes] = await Promise.allSettled([
        fetch("/api/user", { headers: getViewerHeaders(false) }),
        fetch("/api/streams/transponders"),
        fetch("/api/news"),
        fetch("/api/affiliates")
      ]);

      if (userRes.status === "fulfilled" && userRes.value.ok) {
        setCurrentUser(await userRes.value.json());
      }

      if (trRes.status === "fulfilled" && trRes.value.ok) {
        const trData = await trRes.value.json();
        const list: StreamTransponder[] = trData.transponders || [];
        if (list.length > 0) {
          setTransponders(list);
          const espnFirst = list.find((t) => t.id === "espn-direct") || list[0];
          setActiveTransponder(espnFirst);
        }
      }

      if (newsRes.status === "fulfilled" && newsRes.value.ok) {
        const data = await newsRes.value.json();
        setNews(data);
        if (data.length > 0) {
          setSelectedNews(data[0]);
        }
      }

      if (affiliatesRes.status === "fulfilled" && affiliatesRes.value.ok) {
        setAffiliates(await affiliatesRes.value.json());
      }

      await Promise.allSettled([
        fetchSleepMoodAndReferrals(),
        refreshMatches(false),
        fetchEspnLiveEvents(false),
        fetch("/api/external/leagues?provider=espn")
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => { if (Array.isArray(d)) setApiLeagues(d); }),
        fetch("/api/external/features?provider=espn")
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => { if (Array.isArray(d)) setApiFeatures(d); }),
        fetch("/api/external/providers-status")
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => { if (d && typeof d === "object") setProvidersStatus(d); }),
      ]);
    } catch (err) {
      console.warn("Initial data sync warning:", err);
    }
  };

  const fetchEspnLiveEvents = useCallback(async (force = false) => {
    if (force) setEspnLoading(true);
    try {
      const res = await fetch(`/api/espn/live-events${force ? "?force=true" : ""}`);
      if (!res.ok) return;
      const payload = await res.json();
      if (Array.isArray(payload.events)) {
        setEspnEvents(payload.events);
      }
      if (payload.counts) {
        setEspnCounts(payload.counts);
      }
      if (Array.isArray(payload.leagues)) {
        setEspnLeagues(payload.leagues);
      }
      if (payload.updatedAt) {
        setEspnUpdatedAt(payload.updatedAt);
      }
    } catch (err) {
      console.warn("ESPN live events sync skipped:", err);
    } finally {
      if (force) setEspnLoading(false);
    }
  }, []);

  const hydrateMatchDetails = useCallback(async (matchId: string, forceHydrate = false) => {
    if (!matchId) return;
    if (!forceHydrate && hydratedMatchIdsRef.current.has(matchId)) return;
    hydratedMatchIdsRef.current.add(matchId);
    try {
      const res = await fetch(`/api/matches/${encodeURIComponent(matchId)}`);
      if (!res.ok) return;
      const detailed: Match = await res.json();
      setMatches((prev) => prev.map((m) => (m.id === detailed.id ? { ...m, ...detailed } : m)));
      setEspnEvents((prev) => prev.map((m) => (m.id === detailed.id ? { ...m, ...detailed } : m)));
      setActiveMatch((prev) => (prev && prev.id === detailed.id ? { ...prev, ...detailed } : prev));
    } catch (err) {
      console.warn("Match detail hydration skipped:", err);
    }
  }, []);

  const refreshMatches = async (force: boolean = false) => {
    try {
      const feed = selectedApiFeedRef.current;
      const liveOnly = liveOnlyFeedRef.current;
      const matchesUrl = `/api/external/matches?provider=${feed}&liveOnly=${liveOnly ? "true" : "false"}${force ? "&force=true" : ""}`;

      if (!force) {
        fetchEspnLiveEvents(false);
      }

      const viewerHeaders = getViewerHeaders(false);
      const [alertRes, userRes, smRes, matchesRes] = await Promise.allSettled([
        fetch("/api/broadcast/active"),
        fetch("/api/user", { headers: viewerHeaders }),
        fetch("/api/sleepmood/status", { headers: viewerHeaders }),
        fetch(matchesUrl)
      ]);

      if (alertRes.status === "fulfilled" && alertRes.value.ok) {
        const alertData = await alertRes.value.json();
        const nextAlert = alertData.alert || null;
        setActiveBroadcast((prev) =>
          JSON.stringify(prev) === JSON.stringify(nextAlert) ? prev : nextAlert
        );
      }

      if (userRes.status === "fulfilled" && userRes.value.ok) {
        const u = await userRes.value.json();
        setCurrentUser((prev) =>
          prev.id === u.id &&
          prev.subscriptionPlan === u.subscriptionPlan &&
          prev.role === u.role &&
          prev.kycStatus === u.kycStatus
            ? prev
            : u
        );
      }

      if (smRes.status === "fulfilled" && smRes.value.ok) {
        const nextSm = await smRes.value.json();
        setSleepMood((prev) =>
          prev &&
          prev.locked === nextSm.locked &&
          prev.viewsUsed === nextSm.viewsUsed &&
          prev.viewsLimit === nextSm.viewsLimit &&
          prev.reason === nextSm.reason
            ? prev
            : nextSm
        );
      }

      if (matchesRes.status === "fulfilled" && matchesRes.value.ok) {
        const headerSource = matchesRes.value.headers.get("x-data-source");
        const data = await matchesRes.value.json();
        if (!Array.isArray(data)) return;

        const resolvedSource =
          headerSource ||
          data[0]?.dataSource ||
          (feed === "all"
            ? "ESPN + SportMonks v3 + RapidAPI"
            : feed === "espn"
              ? "ESPN"
              : feed === "api-football"
                ? "RapidAPI"
                : "SportMonks v3");
        setActiveDataSource((prev) => (prev === resolvedSource ? prev : resolvedSource));

        // Real-time score change checking for subscribed matches
        const prevData = previousMatchesRef.current;
        const activeSubs = subscribedMatchIdsRef.current;
        if (prevData && prevData.length > 0 && activeSubs.length > 0) {
          data.forEach((newM: Match) => {
            const oldM = prevData.find(om => om.id === newM.id);
            if (oldM && activeSubs.includes(newM.id)) {
              const homeScoreChanged = newM.homeScore > oldM.homeScore;
              const awayScoreChanged = newM.awayScore > oldM.awayScore;
              if (homeScoreChanged || awayScoreChanged) {
                const scorerName = homeScoreChanged
                  ? (newM.events?.[0]?.player || `${newM.homeTeam} Player`)
                  : (newM.events?.[0]?.player || `${newM.awayTeam} Player`);

                setGoalAlert({
                  matchId: newM.id,
                  title: `⚽ GOAL FOR ${homeScoreChanged ? newM.homeTeam.toUpperCase() : newM.awayTeam.toUpperCase()}!`,
                  subtitle: `${scorerName} scores a magnificent strike!`,
                  minute: newM.minute || 90,
                  homeTeam: newM.homeTeam,
                  awayTeam: newM.awayTeam,
                  homeScore: newM.homeScore,
                  awayScore: newM.awayScore
                });
                playAudioGoalSound();
              }
            }
          });
        }

        previousMatchesRef.current = data;
        setMatches((prev) => {
          const merged = data.map((m: Match) => {
            const existing = prev.find((em) => em.id === m.id);
            if (existing && (existing.lineups?.home?.startingXI?.length || existing.commentary?.length > (m.commentary?.length || 0))) {
              return {
                ...m,
                lineups: m.lineups?.home?.startingXI?.length ? m.lineups : existing.lineups,
                commentary: (m.commentary?.length || 0) >= (existing.commentary?.length || 0) ? m.commentary : existing.commentary,
                events: (m.events?.length || 0) >= (existing.events?.length || 0) ? m.events : existing.events,
                highlightsUrl: m.highlightsUrl || existing.highlightsUrl,
                streamUrl: m.hasDirectApiStream ? m.streamUrl : existing.hasDirectApiStream ? existing.streamUrl : m.streamUrl,
                hasDirectApiStream: m.hasDirectApiStream || existing.hasDirectApiStream,
              };
            }
            return m;
          });
          if (
            prev.length === merged.length &&
            prev.every((pm, idx) => {
              const nm = merged[idx];
              return (
                pm.id === nm.id &&
                pm.status === nm.status &&
                pm.minute === nm.minute &&
                pm.homeScore === nm.homeScore &&
                pm.awayScore === nm.awayScore &&
                pm.streamUrl === nm.streamUrl &&
                (pm.events?.length || 0) === (nm.events?.length || 0) &&
                (pm.commentary?.length || 0) === (nm.commentary?.length || 0)
              );
            })
          ) {
            return prev;
          }
          return merged;
        });

        // Auto select active match if none or update existing selected match state ONLY when meaningful fields changed
        if (data.length > 0) {
          const currentActive = activeMatchRef.current;
          const updated = currentActive ? data.find((m: Match) => m.id === currentActive.id) : null;
          if (updated) {
            setActiveMatch((prev) => {
              if (!prev || prev.id !== updated.id) return updated;
              const nextStreamUrl = updated.hasDirectApiStream
                ? updated.streamUrl
                : prev.hasDirectApiStream
                  ? prev.streamUrl
                  : updated.streamUrl;
              const nextHasDirect = updated.hasDirectApiStream || prev.hasDirectApiStream;
              const nextEventsLen = Math.max(updated.events?.length || 0, prev.events?.length || 0);
              const nextCommLen = Math.max(updated.commentary?.length || 0, prev.commentary?.length || 0);
              if (
                prev.status === updated.status &&
                prev.minute === updated.minute &&
                prev.homeScore === updated.homeScore &&
                prev.awayScore === updated.awayScore &&
                prev.streamUrl === nextStreamUrl &&
                prev.hasDirectApiStream === nextHasDirect &&
                (prev.events?.length || 0) === nextEventsLen &&
                (prev.commentary?.length || 0) === nextCommLen
              ) {
                return prev;
              }
              return {
                ...updated,
                lineups: updated.lineups?.home?.startingXI?.length ? updated.lineups : prev.lineups,
                commentary: (updated.commentary?.length || 0) >= (prev.commentary?.length || 0) ? updated.commentary : prev.commentary,
                events: (updated.events?.length || 0) >= (prev.events?.length || 0) ? updated.events : prev.events,
                highlightsUrl: updated.highlightsUrl || prev.highlightsUrl,
                streamUrl: nextStreamUrl,
                hasDirectApiStream: nextHasDirect,
              };
            });
          } else {
            const firstEspnLive = data.find(
              (m: Match) => m.status === MatchStatus.LIVE && (m.dataSource === "ESPN" || m.id.startsWith("espn"))
            );
            const firstLive = data.find((m: Match) => m.status === MatchStatus.LIVE);
            const firstEspn = data.find((m: Match) => m.dataSource === "ESPN" || m.id.startsWith("espn"));
            const chosen = firstEspnLive || firstLive || firstEspn || data[0];
            setActiveMatch(chosen);
            if (chosen?.id) hydrateMatchDetails(chosen.id);
          }
        } else {
          setActiveMatch(null);
        }
      }
    } catch (e) {
      console.warn("Background refresh skipped:", e);
    }
  };

  const handleManualRefetch = async () => {
    setApiLoading(true);
    try {
      await Promise.allSettled([refreshMatches(true), fetchEspnLiveEvents(true)]);
      const feed = selectedApiFeedRef.current;
      if (feed !== "local") {
        const [leaguesRes, featuresRes] = await Promise.allSettled([
          fetch(`/api/external/leagues?provider=${feed}`),
          fetch(`/api/external/features?provider=${feed}`)
        ]);
        if (leaguesRes.status === "fulfilled" && leaguesRes.value.ok) {
          setApiLeagues(await leaguesRes.value.json());
        }
        if (featuresRes.status === "fulfilled" && featuresRes.value.ok) {
          setApiFeatures(await featuresRes.value.json());
        }
      }
    } finally {
      setApiLoading(false);
    }
  };

  const selectApiFeed = async (
    feed: "all" | "espn" | "local" | "api-football",
    overrideLiveOnly?: boolean
  ) => {
    setSelectedApiFeed(feed);
    selectedApiFeedRef.current = feed;
    const liveOnly = overrideLiveOnly !== undefined ? overrideLiveOnly : liveOnlyFeedRef.current;
    setApiLoading(true);
    try {
      const leagueProvider = feed === "api-football" ? "api-football" : "espn";
      const [matchesRes, leaguesRes, featuresRes] = await Promise.allSettled([
        fetch(`/api/external/matches?provider=${feed}&liveOnly=${liveOnly ? "true" : "false"}&force=true`),
        fetch(`/api/external/leagues?provider=${leagueProvider}`),
        fetch(`/api/external/features?provider=${feed}`)
      ]);

      if (matchesRes.status === "fulfilled" && matchesRes.value.ok) {
        const headerSource = matchesRes.value.headers.get("x-data-source");
        const data = await matchesRes.value.json();
        if (Array.isArray(data)) {
          setActiveDataSource(
            headerSource ||
              data[0]?.dataSource ||
              (feed === "all"
                ? "ESPN + SportMonks v3 + RapidAPI"
                : feed === "espn"
                  ? "ESPN"
                  : feed === "local"
                    ? "SportMonks v3"
                    : "RapidAPI")
          );
          previousMatchesRef.current = data;
          setMatches(data);
          if (data.length > 0) {
            const firstEspnLive = data.find(
              (m: Match) => m.status === MatchStatus.LIVE && (m.dataSource === "ESPN" || m.id.startsWith("espn"))
            );
            const firstLive = data.find((m: Match) => m.status === MatchStatus.LIVE);
            const firstEspn = data.find((m: Match) => m.dataSource === "ESPN" || m.id.startsWith("espn"));
            const chosen = firstEspnLive || firstLive || firstEspn || data[0];
            setActiveMatch(chosen);
            setManualTransponderOverride(false);
            if (chosen?.id) hydrateMatchDetails(chosen.id, true);
          } else {
            setActiveMatch(null);
          }
        }
      }
      if (leaguesRes.status === "fulfilled" && leaguesRes.value.ok) {
        setApiLeagues(await leaguesRes.value.json());
      }
      if (featuresRes.status === "fulfilled" && featuresRes.value.ok) {
        setApiFeatures(await featuresRes.value.json());
      }
    } catch (e) {
      console.warn("Error switching API Feed:", e);
    } finally {
      setApiLoading(false);
    }
  };

  const toggleLiveOnlyFeed = () => {
    const next = !liveOnlyFeed;
    setLiveOnlyFeed(next);
    liveOnlyFeedRef.current = next;
    selectApiFeed(selectedApiFeedRef.current, next);
  };

  const handleSelectMatch = (match: Match) => {
    setActiveMatch(match);
    setManualTransponderOverride(false);
    fetchPoll(match.id);
    hydrateMatchDetails(match.id, true);
    setIsPlayoutActive(true);
    if (match.status === MatchStatus.LIVE) {
      trackStreamView();
    }
    void emitExpressEvent(
      "CLICK",
      "match_card",
      match.id,
      `${match.homeTeam} vs ${match.awayTeam}`
    );
  };

  const handleSelectTransponder = useCallback((t: StreamTransponder) => {
    setActiveTransponder(t);
    setManualTransponderOverride(true);
    trackStreamView();
    setSuccessToast(`📡 Switched feed to ${t.name} (${t.quality})`);
    setTimeout(() => setSuccessToast(null), 3000);
  }, []);

  const handleUseDirectApiStream = useCallback(() => setManualTransponderOverride(false), []);
  const handleUpgradeFromPlayer = useCallback(() => setActiveTab("vip"), []);
  const handleOpenReferralsFromPlayer = useCallback(() => {
    fetchSleepMoodAndReferrals();
    setReferralModalOpen(true);
  }, []);
  const handleToggleFloatingPipFromPlayer = useCallback(() => {
    setIsPlayoutActive((prev) => !prev);
  }, []);

  const fetchPoll = async (matchId: string) => {
    try {
      const res = await fetch(`/api/polls/${matchId}`);
      if (res.ok) {
        const data = await res.json();
        setPollVotes(prev => ({ ...prev, [matchId]: data }));
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleVotePoll = async (option: "home" | "draw" | "away") => {
    if (!activeMatch) return;
    try {
      const res = await fetch(`/api/polls/${activeMatch.id}/vote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ vote: option, userId: currentUser.id })
      });
      if (res.ok) {
        const data = await res.json();
        setPollVotes(prev => ({
          ...prev,
          [activeMatch.id]: { ...data.poll, userVoted: option }
        }));
      } else {
        const err = await res.json();
        setSuccessToast(err.error || "Failed to vote!");
        setTimeout(() => setSuccessToast(null), 4000);
      }
    } catch (err) {
      console.error(err);
    }
  };


  // TRIGGER PREDICTIONS VIA GEMINI
  const [generatingPrediction, setGeneratingPrediction] = useState(false);
  const handleGetPrediction = async () => {
    if (!activeMatch) return;
    setGeneratingPrediction(true);
    try {
      const res = await fetch("/api/gemini/predict", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ matchId: activeMatch.id })
      });
      if (res.ok) {
        const data = await res.json();
        setActiveMatch(prev => prev ? { ...prev, prediction: data.prediction } : null);
        
        // Add prediction as special message in AI assistant
        setChatMessages(prev => [
          ...prev,
          {
            id: Date.now().toString(),
            sender: "ai",
            text: `📊 **AdSLiveTv OPTA Pundit Prediction for ${activeMatch.homeTeam} vs ${activeMatch.awayTeam}**:\n\n${data.prediction}`,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          }
        ]);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setGeneratingPrediction(false);
    }
  };

  // SUMMARIZE BASE NEWS
  const handleSummarizeNews = async (articleId: string) => {
    setLoadingSummaryId(articleId);
    try {
      const targetArticle =
        news.find((n) => n.id === articleId) ||
        (selectedNews?.id === articleId ? selectedNews : null);
      const res = await fetch(`/api/news/${encodeURIComponent(articleId)}/summarize`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          targetArticle
            ? {
                title: targetArticle.title,
                description: targetArticle.description,
                content: targetArticle.content,
              }
            : {}
        ),
      });
      if (res.ok) {
        const data = await res.json();
        setNewsSummaries(prev => ({ ...prev, [articleId]: data.summary }));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingSummaryId(null);
    }
  };

  // SEND MESSAGE TO AI ASSISTANT CHAT
  const handleSendChat = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!inputMessage.trim()) return;

    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      sender: "user",
      text: inputMessage,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setChatMessages(prev => [...prev, userMsg]);
    const originalText = inputMessage;
    setInputMessage("");
    setLoadingChat(true);

    try {
      const response = await fetch("/api/gemini/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: [...chatMessages, userMsg] })
      });

      if (response.ok) {
        const data = await response.json();
        setChatMessages(prev => [
          ...prev,
          {
            id: (Date.now() + 1).toString(),
            sender: "ai",
            text: data.text,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          }
        ]);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingChat(false);
    }
  };

  // LIVE EMOJI FLOATING SYSTEM
  const triggerReaction = (symbol: string) => {
    const id = Date.now() + Math.random();
    const x = 30 + Math.random() * 40; // center scatter
    const y = 80;
    setFloatingReactions(prev => [...prev, { id, symbol, x, y }]);
    
    // Auto clean
    setTimeout(() => {
      setFloatingReactions(prev => prev.filter(r => r.id !== id));
    }, 2000);
  };

  // USER CHAT SIMULATION ON BROADCAST
  const handleSendMockChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChatInput.trim()) return;
    const item = {
      id: "my-chat-" + Date.now(),
      user: currentUser.name || "Anon Fan",
      text: newChatInput,
      sub: currentUser.subscriptionPlan
    };
    setMockChats(prev => [...prev, item]);
    setNewChatInput("");
  };

  // AFFILIATE BETTING TRACK METRIC
  const handleClickAffiliate = async (id: string, url: string) => {
    try {
      await fetch(`/api/affiliates/${id}/click`, { method: "POST" });
      const affiliatesRes = await fetch("/api/affiliates");
      if (affiliatesRes.ok) {
        const data = await affiliatesRes.json();
        setAffiliates(data);
      }
    } catch (err) {
      console.error(err);
    }
    const link = document.createElement("a");
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // REAL USER LOGIN / REGISTRATION + LOGIN-ONLY KYC POPUP
  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSubmitting(true);
    try {
      const endpoint = authMode === "register" ? "/api/auth/register" : "/api/auth/login";
      const payload =
        authMode === "register"
          ? { name: authName.trim(), email: authEmail.trim(), password: authPassword }
          : { email: authEmail.trim(), password: authPassword };
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || "Authentication failed. Check your credentials.");
        return;
      }
      if (data.token) updateAuthToken(data.token);
      setCurrentUser({
        id: data.user.id,
        email: data.user.email,
        name: data.user.fullName || data.user.name || "AdSLiveTv Member",
        role: data.user.role === "Administrator" ? "Administrator" : "Registered User",
        subscriptionPlan: (data.user.subscriptionPlan as UserType["subscriptionPlan"]) || "Free",
        kycStatus: data.user.kycStatus,
      });
      setAuthModalOpen(false);
      setAuthPassword("");
      await fetchSleepMoodAndReferrals();
      setSuccessToast(`Signed in as ${data.user.fullName || data.user.name}`);
      setTimeout(() => setSuccessToast(null), 4000);
      if (data.user?.kycStatus !== "VERIFIED") {
        setKycPopupOpen(true);
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Network error while signing in.");
    } finally {
      setAuthSubmitting(false);
    }
  };

  // LOGOUT
  const handleLogout = async () => {
    try {
      if (activeAuthToken) {
        await fetch("/api/auth/logout", {
          method: "POST",
          headers: { Authorization: `Bearer ${activeAuthToken}` },
        });
      }
      const res = await fetch("/api/user/logout", {
        method: "POST",
        headers: getViewerHeaders(false),
      });
      updateAuthToken(null);
      setKycPopupOpen(false);
      if (res.ok) {
        const data = await res.json();
        setCurrentUser(data.user);
        await fetchSleepMoodAndReferrals();
        setSuccessToast("Logged out to Guest Free viewer mode.");
        setTimeout(() => setSuccessToast(null), 4000);
      }
    } catch (err) {
      console.error(err);
    }
  };

  // SUBSCRIPTION PAYMENT & COUPON VALIDATION
  const triggerCheckout = (planName: "Premium" | "VIP") => {
    setCheckoutPlan(planName);
    setCheckoutModalOpen(true);
    setCouponCode("");
    setCouponResult(null);
    setValidatedCouponDiscount(0);
    setPaymentMethod("stripe");
  };

  const handleApplyCoupon = async () => {
    if (!couponCode.trim()) return;
    try {
      const res = await fetch("/api/coupons/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: couponCode })
      });
      const data = await res.json();
      setCouponResult(data.message);
      setValidatedCouponDiscount(data.valid ? data.discountPercent : 0);
    } catch {
      setCouponResult("Unable to verify coupon right now.");
      setValidatedCouponDiscount(0);
    }
  };

  const handleProcessCheckout = async () => {
    if (!checkoutPlan) return;
    setCheckoutProcessing(true);
    try {
      const res = await fetch("/api/payments/create-checkout", {
        method: "POST",
        headers: getViewerHeaders(true),
        body: JSON.stringify({
          plan: checkoutPlan,
          paymentMethod,
          couponCode: validatedCouponDiscount > 0 ? couponCode : ""
        })
      });
      if (res.ok) {
        const data = await res.json();
        setCurrentUser(data.user);
        if (data.sleepMood) setSleepMood(data.sleepMood);
        setCheckoutModalOpen(false);
        setSuccessToast(
          `✅ Upgraded to ${data.plan} via ${String(data.provider).toUpperCase()}! Paid $${Number(data.finalPrice).toFixed(2)}${data.appliedCoupon ? ` (Code: ${data.appliedCoupon})` : ""}.`
        );
        setTimeout(() => setSuccessToast(null), 5000);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setCheckoutProcessing(false);
    }
  };

  const handleClaimReferral = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refFriendName.trim()) return;
    setReferralClaiming(true);
    try {
      const res = await fetch("/api/referrals/claim", {
        method: "POST",
        headers: getViewerHeaders(true),
        body: JSON.stringify({
          friendName: refFriendName.trim(),
          upgradedPlan: refFriendPlan
        })
      });
      if (res.ok) {
        const data = await res.json();
        setReferralStats((prev) =>
          prev
            ? {
                ...prev,
                referralsCount: data.referralsCount,
                requiredCount: data.requiredCount,
                points: data.points,
                rankBadge: data.rankBadge,
                bonusVipDays: data.bonusVipDays,
                unlockedFreeAccess: data.unlockedFreeAccess,
                rewardCoupons: data.rewardCoupons,
                referredUsers: data.referredUsers
              }
            : null
        );
        if (data.sleepMood) setSleepMood(data.sleepMood);
        setRefFriendName("");
        setSuccessToast(
          data.unlockedFreeAccess
            ? "🎉 Referral goal met! SleepMood unlocked for free streaming!"
            : `🎁 Referral credited! (${data.referralsCount}/${data.requiredCount} completed)`
        );
        setTimeout(() => setSuccessToast(null), 5000);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setReferralClaiming(false);
    }
  };

  const handleCopyReferralLink = () => {
    if (!referralStats?.referralLink) return;
    navigator.clipboard?.writeText(referralStats.referralLink).catch(() => {});
    setCopiedRefLink(true);
    setTimeout(() => setCopiedRefLink(false), 2500);
  };

  return (
    <div className="min-h-screen bg-[#0B0F17] text-white font-sans selection:bg-[#F5B800] selection:text-[#0B0F17] flex flex-col pb-32 lg:pb-16">
      
      {/* GLOBAL DISPATCH / FCM BROADCAST PUSH BANNERS */}
      {activeBroadcast && dismissedBroadcastId !== activeBroadcast.id && (
        <div className={`py-2 px-4 sm:px-6 flex items-center justify-between gap-4 text-xs transition-all ${
          activeBroadcast.type === 'danger' 
            ? 'bg-rose-600 text-white' 
            : activeBroadcast.type === 'warning'
            ? 'bg-[#F5B800] text-[#0B0F17] font-bold'
            : 'bg-[#1A73E8] text-white'
        }`}>
          <div className="flex items-center gap-2.5 min-w-0">
            <span className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase font-bold tracking-wider shrink-0 ${
              activeBroadcast.type === 'warning' ? 'bg-black/15 text-[#0B0F17]' : 'bg-black/30 text-white'
            }`}>
              {activeBroadcast.type === 'danger' ? 'Alert' : activeBroadcast.type === 'warning' ? 'Update' : 'Notice'}
            </span>
            <span className="font-bold truncate">{activeBroadcast.title}</span>
            <span className="hidden sm:inline truncate opacity-90">{activeBroadcast.message}</span>
          </div>
          <button 
            type="button"
            onClick={() => setDismissedBroadcastId(activeBroadcast.id)} 
            className="text-base font-bold font-mono px-2 leading-none hover:opacity-75 transition-opacity shrink-0 cursor-pointer"
            title="Dismiss Notice"
          >
            ×
          </button>
        </div>
      )}

      {/* RESPONSIVE FINTECH HEADER */}
      <FintechHeader
        activeTab={activeTab}
        onSelectTab={(tab) => setActiveTab(tab)}
        onNavigatePath={navigateToPath}
        onBack={() => {
          if (activeTab !== "stream") setActiveTab("stream");
          else goBackPage("/");
        }}
        canGoBack={activeTab !== "stream" || hasPreviousAppRoute()}
        walletData={sharedWalletData}
        onOpenDeposit={() => openWalletModal("DEPOSIT")}
        onOpenWalletTab={(tab) => openWalletModal(tab)}
        currentUser={currentUser}
        onOpenAuth={() => {
          setAuthError(null);
          setAuthModalOpen(true);
        }}
        onLogout={handleLogout}
        onSelectMatchId={(mid) => {
          const found = matches.find((m) => m.id === mid);
          if (found) setActiveMatch(found);
          setActiveTab("stream");
        }}
        onRefreshMatches={() => refreshMatches(false)}
        searchQuery={headerSearchQuery}
        onSearchChange={setHeaderSearchQuery}
      />

      {/* LIVE ODDS & PROMO TICKER STRIP */}
      <LiveOddsTickerStrip
        matches={matches}
        onUpgradeVip={() => setActiveTab("vip")}
        onSelectMatch={(m) => {
          handleSelectMatch(m);
          setActiveTab("stream");
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
      />

      {/* MAIN CONTAINER */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto px-3 py-4 sm:px-5 sm:py-5 flex flex-col gap-5 sm:gap-6">

        {/* Google AdSense / GAM Top Leaderboard Banner */}
        <GoogleAdUnit
          slotId="top_leaderboard"
          authToken={activeAuthToken}
          onAdEarned={handleAdEarned}
          onOpenRewards={() => setActiveTab("rewards")}
        />

        {/* ---------------- 1. TAB: LIVE STREAMING & ECOSYSTEM HUB ---------------- */}
        {activeTab === "stream" && (
          <div className="space-y-6">
            {/* UPPER STAGE: 3-col Broadcast + Chat + Sportsbook (Desktop) | 2-col + stacked slip (Tablet) | Stacked + collapsible chat (Mobile) */}
            {(() => {
              const displayMatch = activeMatch || DEFAULT_ESPN_MATCH;
              return (
                <BroadcastSportsbookStage
                  displayMatch={displayMatch}
                  transponders={transponders}
                  activeTransponder={activeTransponder}
                  onSelectTransponder={handleSelectTransponder}
                  manualTransponderOverride={manualTransponderOverride}
                  onUseDirectApiStream={handleUseDirectApiStream}
                  locked={Boolean(sleepMood?.locked)}
                  lockReason={sleepMood?.reason}
                  viewsUsed={sleepMood?.viewsUsed ?? 0}
                  viewsLimit={sleepMood?.viewsLimit ?? 2}
                  onUpgradeClick={handleUpgradeFromPlayer}
                  onOpenReferrals={handleOpenReferralsFromPlayer}
                  onToggleFloatingPip={handleToggleFloatingPipFromPlayer}
                  isFloatingPipActive={isPlayoutActive}
                  streamResolution={streamResolution}
                  onResolutionChange={setStreamResolution}
                  vodSourceUrl={
                    displayMatch.status === MatchStatus.FINISHED &&
                    displayMatch.highlightsUrl &&
                    /\.(m3u8|mp4)(\?.*)?$/i.test(displayMatch.highlightsUrl)
                      ? displayMatch.highlightsUrl
                      : undefined
                  }
                  floatingReactions={floatingReactions}
                  onTriggerReaction={triggerReaction}
                  mockChats={mockChats}
                  newChatInput={newChatInput}
                  onNewChatInputChange={setNewChatInput}
                  onSendMockChat={handleSendMockChat}
                  chatMessages={chatMessages}
                  inputMessage={inputMessage}
                  onInputMessageChange={setInputMessage}
                  onSendAiChat={handleSendChat}
                  loadingChat={loadingChat}
                  onGetPrediction={handleGetPrediction}
                  generatingPrediction={generatingPrediction}
                  onOpenSportsbook={() => setActiveTab("partners")}
                  onOpenCashout={() => openWalletModal("WITHDRAW")}
                  onPlaceQuickBet={(bet: QuickBetSelection, stakeAmt: number) => {
                    emitExpressEvent("CLICK", `Live Bet ${bet.pickLabel}`);
                    setSuccessToast(
                      `Bet slip queued: ${bet.pick} (${bet.pickLabel}) @ ${bet.odds.toFixed(2)} for ₦${stakeAmt.toLocaleString()}`
                    );
                    setTimeout(() => setSuccessToast(null), 4000);
                  }}
                  walletBalanceNgn={sharedWalletData?.wallet?.mainBalance ?? 0}
                />
              );
            })()}

            {/* ADSMOVIEHUB PREMIERES & ADSCT MARKETPLACE RAILS */}
            <PremieresAndMarketplaceRails
              onOpenMovies={() => {
                setActiveTab("wc");
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              onOpenMarketplace={() => navigateToPath("/marketplace")}
              onQuickBuy={(item: MarketplaceTileItem) => {
                emitExpressEvent("CLICK", item.title);
                if (item.category === "Voucher") {
                  openWalletModal("DEPOSIT");
                  setSuccessToast(`${item.title} ready in wallet deposit.`);
                  setTimeout(() => setSuccessToast(null), 3500);
                } else {
                  navigateToPath("/marketplace");
                }
              }}
            />

            {/* MUSIC & CASINO ARENA (Waveform Player, Creators, Crash Stage, Table Tiles, Voucher Redeem, Mini-Player) */}
            <MusicCasinoArena
              onOpenMusicHub={() => {
                setActiveTab("schedules");
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              onOpenCasino={() => navigateToPath("/casino")}
              onRedeemVoucher={(code: string) => {
                emitExpressEvent("CLICK", `Voucher ${code}`);
                setSuccessToast(`Opening wallet to apply voucher ${code}.`);
                setTimeout(() => setSuccessToast(null), 3500);
                openWalletModal("BONUSES");
              }}
              walletBalanceNgn={sharedWalletData?.wallet?.mainBalance ?? 0}
            />

            {/* MATCH ANALYTICS & LIVE FIXTURE SELECTOR (Single Player Synced) */}
            <section className="bg-[#111827] border border-[#1F2937] rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <BarChart3 className="w-4 h-4 text-[#F5B800] shrink-0" />
                  <h2 className="text-base sm:text-lg font-extrabold font-display tracking-tight text-white truncate">
                    Live Match Switcher &amp; Analytics
                  </h2>
                  <span className="px-2 py-0.5 rounded bg-[#0B0F17] border border-[#1F2937] text-[10px] font-mono font-bold text-[#1A73E8] uppercase shrink-0">
                    {activeDataSource}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleLiveOnlyFeed}
                    className={`h-8 px-2.5 rounded-lg border text-[11px] font-mono font-bold cursor-pointer transition-colors ${
                      liveOnlyFeed
                        ? "bg-[#1A73E8] border-[#1A73E8] text-white"
                        : "bg-[#0B0F17] border-[#1F2937] text-slate-300 hover:text-white"
                    }`}
                  >
                    {liveOnlyFeed ? "Live Only" : "All Today"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleManualRefetch()}
                    className="h-8 px-2.5 rounded-lg bg-[#0B0F17] hover:bg-[#161F31] border border-[#1F2937] text-[11px] font-semibold text-[#F5B800] cursor-pointer transition-colors"
                  >
                    {apiLoading ? "Syncing..." : "Refresh"}
                  </button>
                </div>
              </div>

              {matches.length > 0 && (
                <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
                  {matches
                    .filter((item) => {
                      if (!headerSearchQuery.trim()) return true;
                      const q = headerSearchQuery.toLowerCase();
                      return (
                        item.homeTeam.toLowerCase().includes(q) ||
                        item.awayTeam.toLowerCase().includes(q) ||
                        item.league.toLowerCase().includes(q)
                      );
                    })
                    .slice(0, 12)
                    .map((item) => {
                      const selected = activeMatch?.id === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            handleSelectMatch(item);
                            window.scrollTo({ top: 0, behavior: "smooth" });
                          }}
                          className={`w-[225px] shrink-0 p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                            selected
                              ? "bg-[#161F31] border-[#F5B800]"
                              : "bg-[#0B0F17] border-[#1F2937] hover:border-slate-600"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-[10px] font-mono mb-2">
                            <span className="text-slate-400 truncate">{item.league}</span>
                            <span
                              className={`font-bold shrink-0 ${
                                item.status === MatchStatus.LIVE
                                  ? "text-[#F5B800]"
                                  : "text-slate-500"
                              }`}
                            >
                              {item.status === MatchStatus.LIVE ? `${item.minute}'` : item.time}
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-xs font-bold text-white">
                            <span className="truncate">{item.homeTeam}</span>
                            <span className="font-mono tabular-nums">{item.homeScore}</span>
                          </div>
                          <div className="flex items-center justify-between text-xs font-bold text-white mt-1">
                            <span className="truncate">{item.awayTeam}</span>
                            <span className="font-mono tabular-nums">{item.awayScore}</span>
                          </div>
                        </button>
                      );
                    })}
                </div>
              )}

              {activeMatch && (
                <div className="pt-2 border-t border-[#1F2937] flex flex-col gap-3">
                  <div className="flex flex-wrap gap-1.5">
                    {(["commentary", "events", "stats", "lineup"] as const).map((tabKey) => (
                      <button
                        key={tabKey}
                        type="button"
                        onClick={() => setMatchDetailTab(tabKey)}
                        className={`h-9 px-3 rounded-lg text-xs font-bold capitalize cursor-pointer transition-colors ${
                          matchDetailTab === tabKey
                            ? "bg-[#F5B800] text-[#0B0F17]"
                            : "bg-[#0B0F17] border border-[#1F2937] text-slate-300 hover:text-white"
                        }`}
                      >
                        {tabKey}
                      </button>
                    ))}
                  </div>

                  {matchDetailTab === "stats" && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-center">
                      {[
                        { label: "Possession", value: `${activeMatch.stats.possession.home}% / ${activeMatch.stats.possession.away}%` },
                        { label: "xG", value: `${activeMatch.stats.xG.home.toFixed(2)} / ${activeMatch.stats.xG.away.toFixed(2)}` },
                        { label: "Shots", value: `${activeMatch.stats.shots.home} / ${activeMatch.stats.shots.away}` },
                        { label: "On Target", value: `${activeMatch.stats.shotsOnTarget.home} / ${activeMatch.stats.shotsOnTarget.away}` },
                        { label: "Corners", value: `${activeMatch.stats.corners.home} / ${activeMatch.stats.corners.away}` },
                        { label: "Fouls", value: `${activeMatch.stats.fouls.home} / ${activeMatch.stats.fouls.away}` },
                      ].map((s) => (
                        <div key={s.label} className="bg-[#0B0F17] border border-[#1F2937] rounded-xl p-2.5">
                          <div className="text-sm font-mono font-bold text-white tabular-nums">{s.value}</div>
                          <div className="text-[10px] font-mono text-slate-400 uppercase mt-0.5">{s.label}</div>
                        </div>
                      ))}
                    </div>
                  )}

                  {matchDetailTab === "commentary" && (
                    <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                      {activeMatch.commentary && activeMatch.commentary.length > 0 ? (
                        activeMatch.commentary.map((item, idx) => (
                          <div
                            key={idx}
                            className="p-2.5 rounded-xl bg-[#0B0F17] border border-[#1F2937] flex items-start gap-3 text-xs"
                          >
                            <span className="font-mono font-bold text-[#F5B800] w-10 shrink-0 tabular-nums">
                              {item.minute}'
                            </span>
                            <p className="text-slate-200">{item.text}</p>
                          </div>
                        ))
                      ) : (
                        <p className="text-xs text-slate-400 py-3 text-center">
                          Waiting for live tactical commentary updates.
                        </p>
                      )}
                    </div>
                  )}

                  {matchDetailTab === "events" && (
                    <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                      {activeMatch.events && activeMatch.events.length > 0 ? (
                        activeMatch.events.map((ev, idx) => (
                          <div
                            key={idx}
                            className="p-2.5 rounded-xl bg-[#0B0F17] border border-[#1F2937] flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <span className="font-bold text-white">{ev.player}</span>
                              <span className="text-slate-400 ml-2">{ev.detail}</span>
                            </div>
                            <span className="font-mono font-bold text-[#F5B800] tabular-nums shrink-0">
                              {ev.minute}'
                            </span>
                          </div>
                        ))
                      ) : (
                        <p className="text-xs text-slate-400 py-3 text-center">
                          No match events recorded yet.
                        </p>
                      )}
                    </div>
                  )}

                  {matchDetailTab === "lineup" && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      {[
                        { title: activeMatch.homeTeam, xi: activeMatch.lineups?.home?.startingXI || [], formation: activeMatch.lineups?.home?.formation || "4-3-3" },
                        { title: activeMatch.awayTeam, xi: activeMatch.lineups?.away?.startingXI || [], formation: activeMatch.lineups?.away?.formation || "4-3-3" },
                      ].map((team) => (
                        <div key={team.title} className="bg-[#0B0F17] border border-[#1F2937] rounded-xl p-3 space-y-2">
                          <div className="flex items-center justify-between font-bold text-white">
                            <span className="truncate">{team.title}</span>
                            <span className="font-mono text-[10px] text-[#1A73E8]">{team.formation}</span>
                          </div>
                          {team.xi.length > 0 ? (
                            <div className="space-y-1 font-mono text-[11px] text-slate-300 max-h-40 overflow-y-auto">
                              {team.xi.map((p, i) => (
                                <div key={i} className="flex justify-between gap-2">
                                  <span className="truncate">#{p.number} {p.name}</span>
                                  <span className="text-slate-500">{p.position}</span>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="text-slate-500 text-[11px]">Squad sheets publish 15 minutes before kickoff.</p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>

          {/* STRONG ESPN LIVE EVENTS & SCOREBOARD DISPLAY */}
          <EspnLiveEventsBoard
            events={espnEvents.length > 0 ? espnEvents : matches.filter((m) => m.dataSource === "ESPN" || m.id.startsWith("espn"))}
            counts={espnCounts}
            leagues={espnLeagues}
            updatedAt={espnUpdatedAt}
            loading={espnLoading}
            activeMatchId={activeMatch?.id}
            subscribedMatchIds={subscribedMatchIds}
            onSelectEvent={(ev) => {
              handleSelectMatch(ev);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            onToggleSubscribe={handleToggleSubscribe}
            onRefresh={() => fetchEspnLiveEvents(true)}
            mode="compact"
          />
          </div>
        )}

        {/* ---------------- 2. TAB: SCORES & DATA TABLE ---------------- */}
        {activeTab === "scores" && (
          <div className="space-y-6">
            <GoogleAdUnit
              slotId="scores_in_feed"
              authToken={activeAuthToken}
              compact
              onAdEarned={handleAdEarned}
              onOpenRewards={() => setActiveTab("rewards")}
            />
            {/* STANDARD ESPN LIVE EVENTS BOARD ON SCORES HUB */}
            <EspnLiveEventsBoard
              events={espnEvents.length > 0 ? espnEvents : matches.filter((m) => m.dataSource === "ESPN" || m.id.startsWith("espn"))}
              counts={espnCounts}
              leagues={espnLeagues}
              updatedAt={espnUpdatedAt}
              loading={espnLoading}
              activeMatchId={activeMatch?.id}
              subscribedMatchIds={subscribedMatchIds}
              onSelectEvent={(ev) => {
                handleSelectMatch(ev);
                setActiveTab("stream");
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              onToggleSubscribe={handleToggleSubscribe}
              onRefresh={() => fetchEspnLiveEvents(true)}
              mode="full"
            />

            <div className="bg-brand-dark/40 border border-white/10 p-5 rounded-2xl flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono uppercase tracking-wider">
                  <span className="text-[#10b981] font-bold">
                    Multi-Provider Live Feed
                  </span>
                  <span className="text-white/25">·</span>
                  <span className="text-zinc-300">
                    Source: {activeDataSource}
                  </span>
                </div>
                <h3 className="text-xl sm:text-2xl font-bold font-display text-white">Unified Broadcast Feeds (ESPN + SportMonks v3 + RapidAPI)</h3>
                <p className="text-xs text-zinc-400">
                  Real-time live matches, scores, and direct broadcast streams exclusively from ESPN, SportMonks v3, and RapidAPI.
                </p>
                {Object.keys(providersStatus).length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1 text-[10px] font-mono">
                    {Object.entries(providersStatus).map(([k, info]) => (
                      <span
                        key={k}
                        title={info.mode}
                        className={`px-2 py-0.5 rounded border ${
                          info.active
                            ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/25"
                            : "bg-zinc-800/80 text-zinc-400 border-white/10"
                        }`}
                      >
                        {info.active ? "●" : "○"} {k === "sportmonks" ? "SPORTMONKS v3" : k.toUpperCase()}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <div className="flex flex-wrap bg-black/40 p-1 rounded-xl border border-white/5 font-mono text-[10px] sm:text-xs font-bold gap-1">
                  <button
                    id="btn-feed-all"
                    type="button"
                    onClick={() => selectApiFeed("all")}
                    className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${selectedApiFeed === "all" ? "bg-primary-blue text-white shadow-md shadow-primary-blue/20" : "text-zinc-400 hover:text-white hover:bg-white/5"}`}
                  >
                    🌐 All Live APIs
                  </button>
                  <button
                    id="btn-feed-espn"
                    type="button"
                    onClick={() => selectApiFeed("espn")}
                    className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${selectedApiFeed === "espn" ? "bg-primary-blue text-white shadow-md shadow-primary-blue/20" : "text-zinc-400 hover:text-white hover:bg-white/5"}`}
                  >
                    🔥 ESPN
                  </button>
                  <button
                    id="btn-feed-local"
                    type="button"
                    onClick={() => selectApiFeed("local")}
                    className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${selectedApiFeed === "local" ? "bg-primary-blue text-white shadow-md shadow-primary-blue/20" : "text-zinc-400 hover:text-white hover:bg-white/5"}`}
                  >
                    🚀 SportMonks v3
                  </button>
                  <button
                    id="btn-feed-rapidapi"
                    type="button"
                    onClick={() => selectApiFeed("api-football")}
                    className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${selectedApiFeed === "api-football" ? "bg-primary-blue text-white shadow-md shadow-primary-blue/20" : "text-zinc-400 hover:text-white hover:bg-white/5"}`}
                  >
                    ⚡ RapidAPI
                  </button>
                </div>
                <button
                  id="btn-scores-live-only"
                  type="button"
                  onClick={toggleLiveOnlyFeed}
                  className={`px-3 py-2 rounded-xl border font-mono text-[10px] sm:text-xs font-bold transition-all cursor-pointer ${
                    liveOnlyFeed
                      ? "bg-red-500/20 border-red-500/40 text-red-300"
                      : "bg-black/40 border-white/10 text-zinc-300 hover:text-white"
                  }`}
                >
                  {liveOnlyFeed ? "● Live Only" : "All Today"}
                </button>
              </div>
            </div>

            <div className="flex justify-between items-center sm:bg-white/5 sm:p-3 sm:rounded-xl">
              <div>
                <h4 className="text-sm font-bold font-sans">
                  {selectedApiFeed === "all"
                    ? "Unified ESPN + SportMonks v3 + RapidAPI Live Feed"
                    : selectedApiFeed === "espn"
                      ? "ESPN Live Scoreboard & Stream Feed"
                      : selectedApiFeed === "local"
                        ? "SportMonks v3 In-Play Telemetry"
                        : "RapidAPI Live Fixtures List"}
                </h4>
                <p className="text-[10px] text-zinc-500">
                  Showing {liveOnlyFeed ? "in-play live matches" : "live & today's matches"} from {selectedApiFeed === "all" ? activeDataSource : selectedApiFeed === "espn" ? `site.api.espn.com (${activeDataSource})` : selectedApiFeed === "local" ? `SportMonks v3 (${activeDataSource})` : `RapidAPI (${activeDataSource})`}
                </p>
              </div>
              <button 
                id="btn-scores-refresh"
                type="button"
                onClick={() => handleManualRefetch()} 
                className="bg-zinc-800 hover:bg-zinc-700 hover:text-white border border-white/10 px-4 py-2 rounded-xl text-xs font-bold font-mono text-zinc-300 flex items-center gap-2 transition-all shrink-0 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${apiLoading ? "animate-spin" : ""}`} /> 
                Refetch {selectedApiFeed === "all" ? "All 3 APIs" : selectedApiFeed === "espn" ? "ESPN" : selectedApiFeed === "local" ? "SportMonks v3" : "RapidAPI"}
              </button>
            </div>

            {matches.length === 0 ? (
              <div className="bg-brand-dark border border-white/10 rounded-2xl p-8 text-center space-y-3">
                <p className="text-sm font-semibold text-white">
                  {apiLoading
                    ? "Fetching matches from ESPN, SportMonks v3 & RapidAPI..."
                    : liveOnlyFeed
                      ? "No matches are currently live on this provider filter."
                      : "No matches returned from this provider right now."}
                </p>
                <div className="flex justify-center gap-3">
                  {liveOnlyFeed && (
                    <button
                      type="button"
                      onClick={toggleLiveOnlyFeed}
                      className="px-4 py-2 bg-primary-blue text-white rounded-xl text-xs font-bold cursor-pointer"
                    >
                      Show All Today&apos;s API Matches
                    </button>
                  )}
                  {selectedApiFeed !== "all" && (
                    <button
                      type="button"
                      onClick={() => selectApiFeed("all")}
                      className="px-4 py-2 bg-white/10 hover:bg-white/15 text-zinc-200 rounded-xl text-xs font-bold cursor-pointer"
                    >
                      Switch to All 3 APIs
                    </button>
                  )}
                </div>
              </div>
            ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {matches.map(m => (
                <div key={m.id} className="bg-brand-dark p-5 rounded-2xl border border-white/5 flex flex-col justify-between hover:border-white/15 transition-all relative">
                  <div>
                    <div className="flex justify-between text-[11px] font-mono text-zinc-400 mb-2 gap-2">
                      <span className="truncate">{m.league}</span>
                      {m.status === MatchStatus.LIVE ? (
                        <span className="bg-red-500/10 text-red-400 px-2 py-0.5 rounded font-bold uppercase animate-pulse shrink-0">Live {m.minute}'</span>
                      ) : (
                        <span className="bg-zinc-800 text-zinc-400 px-2 py-0.5 rounded uppercase shrink-0">{m.status}</span>
                      )}
                    </div>

                    <div className="space-y-3 pt-2">
                      <div className="flex justify-between items-center">
                        <div className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded-full bg-white/5 border border-white/10 flex items-center justify-center overflow-hidden shrink-0">
                            {m.homeLogo ? (
                              <img
                                src={m.homeLogo}
                                alt={m.homeTeam}
                                referrerPolicy="no-referrer"
                                className="w-5 h-5 object-contain rounded-full"
                                onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }}
                              />
                            ) : (
                              <span className="text-[9px] font-mono font-bold text-primary-blue">{m.homeTeam.slice(0, 2).toUpperCase()}</span>
                            )}
                          </div>
                          <span className="font-semibold text-sm">{m.homeTeam}</span>
                        </div>
                        <span className="font-mono text-base font-bold tabular-nums">{m.homeScore}</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <div className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded-full bg-white/5 border border-white/10 flex items-center justify-center overflow-hidden shrink-0">
                            {m.awayLogo ? (
                              <img
                                src={m.awayLogo}
                                alt={m.awayTeam}
                                referrerPolicy="no-referrer"
                                className="w-5 h-5 object-contain rounded-full"
                                onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }}
                              />
                            ) : (
                              <span className="text-[9px] font-mono font-bold text-emerald-400">{m.awayTeam.slice(0, 2).toUpperCase()}</span>
                            )}
                          </div>
                          <span className="font-semibold text-sm">{m.awayTeam}</span>
                        </div>
                        <span className="font-mono text-base font-bold tabular-nums">{m.awayScore}</span>
                      </div>
                    </div>
                  </div>

                  <div className="pt-4 mt-4 border-t border-white/5 flex justify-between items-center text-xs">
                    <div className="flex items-center gap-2">
                      <button 
                        onClick={(e) => handleToggleSubscribe(e, m.id)}
                        title={subscribedMatchIds.includes(m.id) ? "Mute Match Notifications" : "Alert Me For Goals!"}
                        className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                          subscribedMatchIds.includes(m.id) ? "bg-indigo-500/20 text-indigo-400 animate-pulse" : "bg-white/5 text-zinc-500 hover:text-white"
                        }`}
                      >
                        {subscribedMatchIds.includes(m.id) ? (
                          <svg className="w-3.5 h-3.5 fill-current animate-bounce" viewBox="0 0 24 24"><path d="M12 22c1.1 0 2-.9 2-2h-4c0 1.1.89 2 2 2zm6-6v-5c0-3.07-1.64-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.63 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z"/></svg>
                        ) : (
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"/></svg>
                        )}
                      </button>
                      <span className="text-zinc-400 font-mono text-[10px] max-w-28 truncate">
                        {m.dataSource || "API"} · {m.venue.split(",")[1] || m.venue}
                      </span>
                    </div>
                    <button 
                      onClick={() => {
                        handleSelectMatch(m);
                        setActiveTab("stream");
                      }}
                      className="text-primary-blue font-bold hover:underline flex items-center gap-0.5 cursor-pointer text-[11px]"
                    >
                      Connect Stream <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
            )}

            {apiLeagues.length > 0 && (
              <div className="space-y-6 pt-6 border-t border-white/5 animate-fade-in">
                {/* 1. Leagues Section */}
                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <div>
                      <h4 className="text-lg font-bold font-display flex items-center gap-2 text-white">
                        <svg className="w-5 h-5 text-primary-blue" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 18.75h-9m9 0a3 3 0 013 3h-15a3 3 0 013-3m9 0v-3.375c0-.621-.503-1.125-1.125-1.125h-5.25A1.125 1.125 0 007.875 15.375v3.375m9-10.125c.621 0 1.125-.504 1.125-1.125V3.375c0-.621-.504-1.125-1.125-1.125h-9C5.25 2.25 4.746 2.754 4.746 3.375v3.375c0 .621.504 1.125 1.125 1.125m9.75 3.375V11.25c0 .621-.504 1.125-1.125 1.125h-6.75A1.125 1.125 0 016.75 11.25V9m3.375-3h3.75" />
                        </svg>
                        Professional Leagues Table Standings
                      </h4>
                      <p className="text-xs text-zinc-400">Real-time multi-league standings synced from live soccer feeds.</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {apiLeagues.map((league, idx) => (
                      <div key={idx} className="bg-brand-dark p-5 rounded-2xl border border-white/5 space-y-3">
                        <div className="flex justify-between items-center border-b border-white/5 pb-2">
                          <h5 className="font-bold text-sm font-sans text-zinc-300">{league.leagueName}</h5>
                          <span className="text-[9px] font-mono text-zinc-500 uppercase">STANDINGS TABLE</span>
                        </div>

                        <div className="overflow-x-auto text-[11px] font-mono">
                          <table className="w-full text-left border-collapse">
                            <thead>
                              <tr className="text-zinc-500 border-b border-white/5">
                                <th className="py-2 w-8">Pos</th>
                                <th>Team Name</th>
                                <th className="text-center w-8">Pl</th>
                                <th className="text-center w-8">W</th>
                                <th className="text-center w-8">D</th>
                                <th className="text-center w-8">L</th>
                                <th className="text-center w-8">GD</th>
                                <th className="text-right w-10">Pts</th>
                              </tr>
                            </thead>
                            <tbody>
                              {league.teams?.map((t: any, teamIdx: number) => (
                                <tr key={teamIdx} className="border-b border-white/5 hover:bg-white/5">
                                  <td className="py-2.5 font-bold text-zinc-400">{t.position}</td>
                                  <td className="font-sans font-bold text-white text-xs">{t.teamName}</td>
                                  <td className="text-center">{t.played}</td>
                                  <td className="text-center text-emerald-400">{t.won}</td>
                                  <td className="text-center text-zinc-400">{t.drawn}</td>
                                  <td className="text-center text-red-400">{t.lost}</td>
                                  <td className={`text-center font-bold ${t.goalDifference >= 0 ? "text-emerald-500" : "text-rose-500"}`}>
                                    {t.goalDifference >= 0 ? `+${t.goalDifference}` : t.goalDifference}
                                  </td>
                                  <td className="text-right font-bold text-primary-blue">{t.points}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 2. Features Section */}
                <div className="space-y-4 pt-6 border-t border-white/5">
                  <div>
                    <h4 className="text-lg font-bold font-display flex items-center gap-2 text-white">
                      <svg className="w-5 h-5 text-amber-500" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M11.48 3.499c.125-.381.657-.381.783 0l2.122 6.529a.5.5 0 00.476.347h6.883c.404 0 .57.519.244.757l-5.568 4.045a.5.5 0 00-.175.54l2.122 6.529c.125.381-.31.698-.636.467l-5.568-4.045a.5.5 0 00-.575 0l-5.568 4.045c-.326.231-.76-.086-.636-.467l2.122-6.529a.5.5 0 00-.175-.54l-5.568-4.045c-.326-.238-.16-.757.244-.757h6.883a.5.5 0 00.476-.347l2.122-6.529z" />
                      </svg>
                      Featured Analysis & Highlight Previews
                    </h4>
                    <p className="text-xs text-zinc-400">Exclusive football features and strategic telemetry breakdown.</p>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {apiFeatures.map((feat, fIdx) => (
                      <div key={feat.id} className="bg-brand-dark p-4 rounded-xl border border-white/5 flex flex-col md:flex-row gap-4 items-center hover:border-white/10 transition-all">
                        <img 
                          src={feat.thumbnail} 
                          alt="" 
                          referrerPolicy="no-referrer"
                          className="w-full md:w-32 h-20 object-cover rounded-lg shrink-0 border border-white/5" 
                        />
                        <div className="space-y-1.5 flex-1">
                          <span className="text-[9px] uppercase font-mono tracking-wider font-extrabold text-amber-400 bg-amber-400/10 px-2 py-0.5 rounded-full">
                            {feat.category}
                          </span>
                          <h5 className="font-semibold text-xs text-white leading-snug">{feat.title}</h5>
                          <p className="text-[11px] text-zinc-400 line-clamp-2 leading-relaxed">{feat.description}</p>
                          <a 
                            href={feat.url} 
                            target="_blank" 
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[10px] text-primary-blue hover:underline font-bold transition-all"
                          >
                            Explore Editorial Broadcaster Feed 
                            <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 6H5.25A2.25 2.25 0 003 8.25v10.5A2.25 2.25 0 005.25 21h10.5A2.25 2.25 0 0018 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25" />
                            </svg>
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ---------------- 3. TAB: ADSMOVIEHUB STREAMING & DOWNLOAD ECOSYSTEM ---------------- */}
        {activeTab === "wc" && (
          <div className="space-y-4">
            <GoogleAdUnit
              slotId="moviehub_banner"
              authToken={activeAuthToken}
              compact
              onAdEarned={handleAdEarned}
              onOpenRewards={() => setActiveTab("rewards")}
            />
            <AdSMovieHub
              authToken={activeAuthToken}
              syncTrigger={walletSyncKey}
              onOpenVip={() => setActiveTab("vip")}
              onBack={() => setActiveTab("stream")}
              onRequireKycPopup={() => setKycPopupOpen(true)}
            />
          </div>
        )}

        {/* ---------------- 4. TAB: SOCCER BREAKING NEWS ---------------- */}
        {activeTab === "news" && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div>
                <h3 className="text-xl sm:text-2xl font-bold font-display">Breaking Football Newsroom</h3>
                <p className="text-xs text-zinc-400">Syncs directly with Reuters, ESPN and FIFA Feeds leveraging Gemini-powered summarizers.</p>
              </div>
            </div>

            <GoogleAdUnit
              slotId="news_in_article"
              authToken={activeAuthToken}
              onAdEarned={handleAdEarned}
              onOpenRewards={() => setActiveTab("rewards")}
            />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              
              {/* NEWS ARTICLES FEED */}
              <div className="lg:col-span-8 space-y-4">
                {news.map(art => (
                  <div 
                    key={art.id} 
                    className={`p-4 rounded-2xl border transition-all text-left flex flex-col md:flex-row gap-4 items-start cursor-pointer ${
                      selectedNews?.id === art.id ? "bg-white/5 border-primary-blue" : "bg-black/30 border-white/5 hover:border-white/10"
                    }`}
                    onClick={() => {
                      setSelectedNews(art);
                      void emitExpressEvent("CLICK", "news_story", art.id, art.title);
                    }}
                  >
                    {art.image ? (
                      <img
                        src={art.image}
                        alt={art.title}
                        referrerPolicy="no-referrer"
                        onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }}
                        className="w-full md:w-44 h-28 object-cover rounded-xl shrink-0 bg-slate-900"
                      />
                    ) : (
                      <div className="w-full md:w-44 h-28 rounded-xl shrink-0 bg-gradient-to-br from-[#0F172A] to-[#1E293B] border border-white/10 flex flex-col justify-between p-3">
                        <span className="text-[10px] font-mono font-bold uppercase text-primary-blue truncate">{art.category}</span>
                        <span className="text-[11px] font-bold text-slate-300 truncate">{art.source}</span>
                      </div>
                    )}
                    <div className="flex-1 space-y-1.5">
                      <div className="flex justify-between items-center text-[10px] font-mono">
                        <span className="text-primary-blue uppercase font-bold">{art.category}</span>
                        <span className="text-zinc-500 tabular-nums">{art.date}</span>
                      </div>
                      <h4 className="font-bold text-sm tracking-wide text-white">{art.title}</h4>
                      <p className="text-xs text-zinc-400 line-clamp-2">{art.description}</p>
                      
                      {/* AI GENERATED PORTION FOR NEWS */}
                      {newsSummaries[art.id] ? (
                        <div className="bg-indigo-950/20 border border-indigo-500/10 p-2 rounded text-[11px] text-indigo-300 leading-relaxed font-sans">
                          ✨ <b>AI Two-Sentence Summary</b>: {newsSummaries[art.id]}
                        </div>
                      ) : (
                        <button 
                          id={`btn-summarize-${art.id}`}
                          onClick={(e) => { e.stopPropagation(); handleSummarizeNews(art.id); }}
                          disabled={loadingSummaryId === art.id}
                          className="text-[10px] font-bold bg-white/5 hover:bg-white/10 text-indigo-400 border border-indigo-500/25 px-2.5 py-1 rounded transition-all mt-1 flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          {loadingSummaryId === art.id ? "Synthesizing Summary..." : "⚡ Quick AI Summary"}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* SINGLE EXPANDED ARTICLE SIDEBAR */}
              <div className="lg:col-span-4 select-none">
                {selectedNews ? (
                  <div className="bg-brand-dark p-5 rounded-2xl border border-white/5 space-y-4 shadow-xl">
                    {selectedNews.image ? (
                      <img
                        src={selectedNews.image}
                        alt={selectedNews.title}
                        referrerPolicy="no-referrer"
                        onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }}
                        className="w-full h-44 object-cover rounded-xl bg-slate-900"
                      />
                    ) : (
                      <div className="w-full h-28 rounded-xl bg-gradient-to-br from-[#0F172A] via-[#172554]/50 to-[#020617] border border-white/10 flex flex-col justify-between p-4">
                        <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-primary-blue">{selectedNews.category}</span>
                        <span className="text-xs font-semibold text-slate-300">{selectedNews.source}</span>
                      </div>
                    )}
                    <div className="space-y-2">
                      <div className="flex justify-between items-center text-[10px] font-mono text-zinc-400">
                        <span>Source: <b>{selectedNews.source}</b></span>
                        <span className="tabular-nums">{selectedNews.date}</span>
                      </div>
                      <h3 className="font-bold text-base tracking-wide text-white font-display">{selectedNews.title}</h3>
                      <p className="text-xs text-zinc-300 leading-relaxed pt-2" style={{ whiteSpace: "pre-line" }}>
                        {selectedNews.content}
                      </p>
                    </div>

                    <div className="pt-4 border-t border-white/5 text-center text-xs text-zinc-500">
                      AdSLiveTv News Portal and Copyright © 2026 Sports Media
                    </div>
                  </div>
                ) : (
                  <div className="bg-brand-dark p-5 rounded-xl text-center text-zinc-400">
                    <p>Select any news card to read the deep publication reporting</p>
                  </div>
                )}
              </div>

            </div>
          </div>
        )}

        {/* ---------------- 5. TAB: PREMIUM BILLING PACKAGES ---------------- */}
        {activeTab === "vip" && (
          <div className="space-y-6">
            <div className="text-center max-w-xl mx-auto space-y-2 pb-4">
              <span className="bg-teal-500/10 text-teal-300 border border-teal-500/30 px-3 py-1 text-xs tracking-widest uppercase rounded">
                MONETIZATION PORTFOLIO
              </span>
              <h3 className="text-2xl sm:text-3xl font-bold font-display">Premium Plans & VIP Ad-Free Telemetry</h3>
              <p className="text-xs sm:text-sm text-zinc-400">
                Support licensed digital infrastructure. Unlock Ultra HD pipelines, dynamic commentaries and live statistics tracking today.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              
              {/* PLAN 1: FREE */}
              <div className="bg-brand-dark p-6 rounded-2xl border border-white/5 flex flex-col justify-between hover:border-white/10 transition-all">
                <div className="space-y-4">
                  <span className="text-zinc-500 font-mono text-xs uppercase block">Basic Tier</span>
                  <h4 className="text-xl font-bold font-display">AdSLiveTv Guest Free</h4>
                  <div className="text-2xl font-bold font-mono text-white">$0 <span className="text-sm font-sans text-zinc-400 font-normal">/ month</span></div>
                  <p className="text-xs text-zinc-400">Standard community support providing fixture cards, general comments, and local charts.</p>
                  
                  <div className="border-t border-white/5 pt-4 space-y-2 text-xs text-zinc-300">
                    <p className="flex items-center gap-2"><span>✅</span> Fixture lists, timings & logs</p>
                    <p className="flex items-center gap-2 text-zinc-500"><span>❌</span> No Live Streaming Feeds</p>
                    <p className="flex items-center gap-2 text-zinc-500"><span>❌</span> No VIP AI Analyst tools</p>
                    <p className="flex items-center gap-2 text-zinc-500"><span>❌</span> Supported by dynamic Adsense ads</p>
                  </div>
                </div>
                
                <button 
                  disabled
                  className="w-full mt-6 py-2.5 bg-zinc-800 text-zinc-500 font-bold rounded-xl text-xs"
                >
                  Current Default Plan
                </button>
              </div>

              {/* PLAN 2: PREMIUM */}
              <div className="bg-gradient-to-br from-[#0c223c] to-brand-dark p-6 rounded-2xl border border-primary-blue/30 flex flex-col justify-between hover:border-primary-blue/40 transition-all ring-1 ring-primary-blue/20 relative">
                <span className="absolute -top-3 right-4 bg-primary-blue text-white px-2.5 py-0.5 rounded-full text-[9px] font-mono uppercase tracking-widest font-extrabold animate-bounce">RECOMMENDED</span>
                
                <div className="space-y-4">
                  <span className="text-primary-blue font-mono text-xs uppercase block">Pro Level</span>
                  <h4 className="text-xl font-bold font-display">AdSLiveTv Pro Premium</h4>
                  <div className="text-2xl font-bold font-mono text-white">$19.99 <span className="text-sm font-sans text-zinc-400 font-normal">/ month</span></div>
                  <p className="text-xs text-zinc-400">Ideal for football followers wanting uninterrupted low-latency streaming in HD.</p>
                  
                  <div className="border-t border-white/5 pt-4 space-y-2 text-xs text-zinc-300">
                    <p className="flex items-center gap-2"><span>✅</span> Licensed 720p HD streaming nodes</p>
                    <p className="flex items-center gap-2"><span>✅</span> Unlocked stream radar overlays</p>
                    <p className="flex items-center gap-2"><span>✅</span> Multi-language stereo audio feed</p>
                    <p className="flex items-center gap-2"><span>✅</span> Interactive fan voting & events</p>
                  </div>
                </div>

                <button 
                  id="btn-buy-premium"
                  onClick={() => triggerCheckout("Premium")}
                  className="w-full mt-6 py-2.5 bg-primary-blue hover:bg-primary-blue/90 text-white font-extrabold rounded-xl text-xs transition-transform hover:scale-103"
                >
                  Choose Premium Upgrade
                </button>
              </div>

              {/* PLAN 3: VIP */}
              <div className="bg-gradient-to-br from-[#281b3c] to-brand-dark p-6 rounded-2xl border border-purple-500/30 flex flex-col justify-between hover:border-purple-500/40 transition-all ring-1 ring-purple-500/10">
                <div className="space-y-4">
                  <span className="text-purple-400 font-mono text-xs uppercase block">Elite Sports Analytics</span>
                  <h4 className="text-xl font-bold font-display">AdSLiveTv Ultra VIP</h4>
                  <div className="text-2xl font-bold font-mono text-white">$49.99 <span className="text-sm font-sans text-zinc-400 font-normal">/ month</span></div>
                  <p className="text-xs text-zinc-400">The total stadium experience. Full 4K Ultra HD broadcasts, zero advertisements, and custom AI support.</p>
                  
                  <div className="border-t border-white/5 pt-4 space-y-2 text-xs text-zinc-300">
                    <p className="flex items-center gap-2"><span>✅</span> Dynamic 4K Ultra HD streams</p>
                    <p className="flex items-center gap-2"><span>✅</span> Unlimited model forecasting telemetry</p>
                    <p className="flex items-center gap-2"><span>✅</span> Full historical match video archives</p>
                    <p className="flex items-center gap-2"><span>✅</span> Direct WhatsApp / FCM news alerts</p>
                  </div>
                </div>

                <button 
                  id="btn-buy-vip"
                  onClick={() => triggerCheckout("VIP")}
                  className="w-full mt-6 py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-extrabold rounded-xl text-xs transition-all hover:scale-103 shadow-lg"
                >
                  Choose VIP Access
                </button>
              </div>

            </div>

            {/* AD BANNER SIMULATION (MONETIZATION REQUIREMENTS) */}
            <div className="bg-zinc-950 p-4 rounded-xl border border-white/5 text-center space-y-2">
              <span className="text-[9px] font-mono text-zinc-500 tracking-widest block uppercase">ADVERTISEMENT PREVIEW (ADSENSE / AD MANAGER)</span>
              <div className="py-2.5 text-zinc-400 text-xs sm:text-sm font-bold flex flex-wrap justify-center items-center gap-4">
                <span>⚽ Buy Official Football Merchandise on AdStore — Use code <b>ADSGEAR10</b></span>
                <span className="text-zinc-600">|</span>
                <span className="text-secondary-green hover:underline cursor-pointer">Explore VIP Ticket Partner Packages</span>
              </div>
            </div>

          </div>
        )}

        {/* ---------------- 6. TAB: ADSGAMON SPORTSBOOK & RETAIL ECOSYSTEM ---------------- */}
        {activeTab === "partners" && (
          <div className="space-y-6">
            <AdSGamOnHub
              onWatchLiveStream={() => setActiveTab("stream")}
              authToken={activeAuthToken}
              syncTrigger={walletSyncKey}
              onOpenMarketplace={() => navigateToPath("/marketplace")}
              onBack={() => setActiveTab("stream")}
              onRequireKycPopup={() => setKycPopupOpen(true)}
            />

            {affiliates.length > 0 && (
              <details className="bg-[#0F172A] rounded-2xl border border-white/10 p-4">
                <summary className="text-xs font-bold text-slate-300 cursor-pointer select-none">
                  Official Affiliate Partner Offers ({affiliates.length})
                </summary>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                  {affiliates.map((aff) => (
                    <div key={aff.id} className="bg-[#0A1128] p-4 rounded-xl border border-white/10 flex flex-col justify-between gap-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-white">{aff.name}</span>
                        <span className="font-mono text-xs font-bold text-yellow-400">{aff.promoCode}</span>
                      </div>
                      <p className="text-xs text-slate-400">{aff.bannerUrl}</p>
                      <button
                        id={`btn-partner-click-${aff.id}`}
                        onClick={() => handleClickAffiliate(aff.id, aff.targetUrl)}
                        className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-[#0A1128] rounded-lg font-bold text-xs w-fit"
                      >
                        Visit Partner
                      </button>
                    </div>
                  ))}
                </div>
              </details>
            )}
          </div>
        )}

        {/* ---------------- 7. TAB: ADSHEARMUSIC AUDIO & VIDEO STREAMING PLATFORM ---------------- */}
        {activeTab === "schedules" && (
          <div className="space-y-4">
            <GoogleAdUnit
              slotId="hearmusic_banner"
              authToken={activeAuthToken}
              compact
              onAdEarned={handleAdEarned}
              onOpenRewards={() => setActiveTab("rewards")}
            />
            <AdSHearMusicHub
              authToken={activeAuthToken}
              syncTrigger={walletSyncKey}
              onBack={() => setActiveTab("stream")}
              onRequireKycPopup={() => setKycPopupOpen(true)}
            />
          </div>
        )}

        {/* ---------------- 8. TAB: EARNINGS & REWARDS EXPRESS ---------------- */}
        {activeTab === "rewards" && (
          <RewardsExpressHub
            authToken={activeAuthToken}
            onBack={() => setActiveTab("stream")}
            onRequireAuth={() => {
              setAuthMode("login");
              setAuthError(null);
              setAuthModalOpen(true);
            }}
            onOpenSection={(sec) => setActiveTab(sec)}
          />
        )}

      </main>

      {/* FOOTER METRICS INFO */}
      <footer className="bg-[#111827] border-t border-[#1F2937] mt-auto py-8 px-4 text-xs text-slate-400">
        <div className="max-w-[1600px] mx-auto flex flex-col items-center gap-5 text-center">
          <div className="flex flex-col items-center gap-2">
            <BrandLogo variant="full" size="lg" onClick={() => setActiveTab("stream")} />
            <p className="text-[11px] text-slate-500">
              © {new Date().getFullYear()} AdSLiveTv · Live sports, cinema, music &amp; entertainment ecosystem on adslivetv.xyz.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-x-5 gap-y-2 text-xs font-semibold text-slate-400">
            <button type="button" className="hover:text-[#F5B800] cursor-pointer" onClick={() => setActiveTab("stream")}>Live Hub</button>
            <button type="button" className="hover:text-[#F5B800] cursor-pointer" onClick={() => setActiveTab("wc")}>AdSMovieHub</button>
            <button type="button" className="hover:text-[#F5B800] cursor-pointer" onClick={() => setActiveTab("schedules")}>AdSHearMusic</button>
            <button type="button" className="hover:text-[#F5B800] cursor-pointer" onClick={() => setActiveTab("rewards")}>Rewards</button>
            <a
              href="/marketplace"
              onClick={(e) => {
                e.preventDefault();
                navigateToPath("/marketplace");
              }}
              className="hover:text-[#F5B800]"
            >
              AdsCT Shop
            </a>
            <a
              href="/casino"
              onClick={(e) => {
                e.preventDefault();
                navigateToPath("/casino");
              }}
              className="hover:text-[#F5B800]"
            >
              Casino Arena
            </a>
          </div>
        </div>
      </footer>

      {/* STICKY 5-ITEM MOBILE BOTTOM NAVIGATION */}
      <MobileBottomNav
        activeTab={activeTab}
        onSelectTab={(tab) => setActiveTab(tab)}
        onOpenCasino={() => navigateToPath("/casino")}
        onOpenWallet={() => openWalletModal("DEPOSIT")}
      />

      {/* ---------------- REAL USER LOGIN / REGISTRATION MODAL ---------------- */}
      {authModalOpen && (
        <div id="auth-modal" className="fixed inset-0 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-[#111827] p-6 rounded-2xl border border-[#1F2937] w-full max-w-sm space-y-4">
            <div className="flex justify-end -mb-2">
              <button onClick={() => setAuthModalOpen(false)} className="text-slate-400 hover:text-white font-bold text-sm cursor-pointer">✕</button>
            </div>
            <div className="flex flex-col items-center gap-2 text-center">
              <BrandLogo variant="full" size="md" asLink={false} interactiveGlow={false} />
              <h4 className="font-bold text-base font-display text-white">
                {authMode === "login" ? "Sign In to Your Account" : "Create Your Account"}
              </h4>
            </div>

            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-black/40 border border-white/10 text-xs font-bold">
              <button
                type="button"
                onClick={() => {
                  setAuthMode("login");
                  setAuthError(null);
                }}
                className={`py-1.5 rounded-lg transition-colors ${
                  authMode === "login" ? "bg-primary-blue text-white" : "text-zinc-400 hover:text-white"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode("register");
                  setAuthError(null);
                }}
                className={`py-1.5 rounded-lg transition-colors ${
                  authMode === "register" ? "bg-primary-blue text-white" : "text-zinc-400 hover:text-white"
                }`}
              >
                Register
              </button>
            </div>

            {authError && (
              <div className="p-2.5 rounded-xl bg-red-500/15 border border-red-500/40 text-red-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{authError}</span>
              </div>
            )}
            
            <form onSubmit={handleAuthSubmit} className="space-y-3.5">
              {authMode === "register" && (
                <div className="space-y-1">
                  <label className="text-xs font-mono text-zinc-400">Full Name</label>
                  <input 
                    type="text" 
                    value={authName} 
                    required
                    onChange={(e) => setAuthName(e.target.value)}
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
                    placeholder="e.g. Adedolapo Sims"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label className="text-xs font-mono text-zinc-400">Email Address</label>
                <input 
                  type="email" 
                  value={authEmail} 
                  required
                  onChange={(e) => setAuthEmail(e.target.value)}
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
                  placeholder="player@adslivetv.xyz"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-mono text-zinc-400">Password</label>
                <input 
                  type="password" 
                  value={authPassword} 
                  required
                  minLength={6}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
                  placeholder="Minimum 6 characters"
                />
              </div>

              <button 
                type="submit"
                disabled={authSubmitting}
                className="w-full py-2.5 bg-primary-blue hover:bg-primary-blue/90 text-white text-xs font-bold rounded-xl transition-all disabled:opacity-60"
              >
                {authSubmitting
                  ? "Verifying..."
                  : authMode === "login"
                    ? "Sign In"
                    : "Create Account & Continue"}
              </button>

              <div className="text-[10px] text-zinc-500 text-center leading-relaxed">
                Secured session tokens remain strictly in memory with persistent AdSGamOn Wallet &amp; KYC sync.
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ---------------- MULTI-PROVIDER CHECKOUT & COUPON MODAL ---------------- */}
      {checkoutModalOpen && (
        <div id="checkout-modal" className="fixed inset-0 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-[#111827] p-6 rounded-2xl border border-[#1F2937] w-full max-w-md space-y-4">
            <div className="flex justify-between items-start pb-3 border-b border-[#1F2937] gap-3">
              <div className="space-y-1">
                <BrandLogo variant="horizontal" size="sm" asLink={false} interactiveGlow={false} />
                <h4 className="font-bold text-sm font-display text-white">Secure Checkout &amp; Confirmation</h4>
                <p className="text-[11px] text-slate-400">Synchronized upgrade for: <b className="text-[#F5B800]">{checkoutPlan}</b> Plan</p>
              </div>
              <button onClick={() => setCheckoutModalOpen(false)} className="text-slate-400 hover:text-white font-bold text-sm cursor-pointer">✕</button>
            </div>

            <div className="space-y-3 font-mono text-xs">
              {/* Total Summary */}
              <div className="p-3 bg-zinc-950 border rounded-xl border-white/5 flex justify-between items-center">
                <span>Total Amount:</span>
                <div className="text-right">
                  {validatedCouponDiscount > 0 && (
                    <span className="text-zinc-500 line-through mr-2 text-[11px]">
                      ${checkoutPlan === "VIP" ? "49.99" : "19.99"}
                    </span>
                  )}
                  <span className="font-bold text-emerald-400 text-sm">
                    ${((checkoutPlan === "VIP" ? 49.99 : 19.99) * (1 - validatedCouponDiscount / 100)).toFixed(2)}
                  </span>
                </div>
              </div>

              {/* Payment Provider Selector */}
              <div className="space-y-1.5">
                <label className="text-[10px] text-zinc-400">Select Payment Method</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: "stripe" as const, label: "💳 Stripe Card" },
                    { id: "paypal" as const, label: "🅿️ PayPal" },
                    { id: "crypto" as const, label: "🪙 Crypto USDT" }
                  ].map((pm) => (
                    <button
                      key={pm.id}
                      type="button"
                      onClick={() => setPaymentMethod(pm.id)}
                      className={`py-2 px-2 rounded-xl border text-[11px] font-sans font-bold transition-all cursor-pointer ${
                        paymentMethod === pm.id
                          ? "bg-primary-blue border-primary-blue text-white"
                          : "bg-black/40 border-white/10 text-zinc-400 hover:text-white"
                      }`}
                    >
                      {pm.label}
                    </button>
                  ))}
                </div>
              </div>

              {paymentMethod === "stripe" && (
                <>
                  <div className="space-y-1.5">
                    <label className="text-[10px] text-zinc-400">Cardholder Name</label>
                    <input 
                      type="text" 
                      value={currentUser.name}
                      disabled
                      className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-1.5 text-xs text-zinc-400"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-[10px] text-zinc-400">Stripe Test Card Number</label>
                    <input 
                      type="text" 
                      value={creditCardNumber} 
                      onChange={(e) => setCreditCardNumber(e.target.value)}
                      className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-1.5 text-xs"
                    />
                  </div>
                </>
              )}

              {paymentMethod === "paypal" && (
                <div className="p-3 bg-blue-950/30 border border-blue-500/20 rounded-xl text-[11px] font-sans text-blue-200">
                  Express PayPal Express Checkout session ready for <b>{currentUser.email || currentUser.name}</b>.
                </div>
              )}

              {paymentMethod === "crypto" && (
                <div className="p-3 bg-emerald-950/30 border border-emerald-500/20 rounded-xl text-[10px] space-y-1">
                  <span className="text-emerald-300 font-bold block">TRC-20 / ERC-20 Instant Deposit Node</span>
                  <code className="block bg-black/50 p-1.5 rounded text-zinc-300 select-all">0xAdSLiveTv2026Vault778899USDT</code>
                </div>
              )}

              {/* Coupon inputs */}
              <div className="space-y-1">
                <label className="text-[10px] text-zinc-400">Promotional Sealer Code (e.g. ADSRULE, VIP50, REFVIP30)</label>
                <div className="flex gap-2">
                  <input 
                    id="inp-checkout-coupon"
                    type="text" 
                    placeholder="Enter Coupon Code" 
                    value={couponCode} 
                    onChange={(e) => setCouponCode(e.target.value)}
                    className="flex-1 bg-black/40 border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white uppercase font-sans"
                  />
                  <button 
                    id="btn-apply-coupon"
                    type="button" 
                    onClick={handleApplyCoupon}
                    className="bg-zinc-800 hover:bg-zinc-700 text-white text-[11px] px-3 py-1 rounded-xl font-bold cursor-pointer"
                  >
                    Apply
                  </button>
                </div>
                {couponResult && (
                  <p className={`text-[10px] font-sans mt-1 ${validatedCouponDiscount > 0 ? "text-emerald-400" : "text-rose-400"}`}>
                    {couponResult}
                  </p>
                )}
              </div>

              <button 
                type="button"
                id="btn-confirm-checkout"
                disabled={checkoutProcessing}
                onClick={handleProcessCheckout}
                className="w-full py-3 bg-primary-blue hover:bg-primary-blue/95 text-white font-extrabold text-xs rounded-xl mt-4 flex items-center justify-center gap-2 cursor-pointer"
              >
                {checkoutProcessing ? (
                  <span className="animate-pulse">Authorizing payment with {paymentMethod.toUpperCase()}...</span>
                ) : (
                  <>🔑 Complete {paymentMethod.toUpperCase()} Checkout & Unlock VIP</>
                )}
              </button>

              <p className="text-[9px] text-zinc-500 text-center leading-relaxed font-sans mt-2">
                *Server-side coupon validation and checkout totals are verified dynamically against Administrator Sealer records.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- SLEEPMOOD & REFERRAL UNLOCK MODAL ---------------- */}
      {referralModalOpen && (
        <div id="referral-modal" className="fixed inset-0 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-brand-dark p-6 rounded-2xl border border-white/10 w-full max-w-lg space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center pb-3 border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30">
                  <Moon className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-bold text-base font-display text-white">SleepMood & Referral Unlock Hub</h4>
                  <p className="text-[11px] text-zinc-400">Unlock free live streaming by inviting friends or applying VIP promos</p>
                </div>
              </div>
              <button onClick={() => setReferralModalOpen(false)} className="text-zinc-400 hover:text-white font-bold text-sm cursor-pointer">✕</button>
            </div>

            {/* SleepMood Status Banner */}
            <div className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${
              sleepMood?.locked
                ? "bg-amber-500/10 border-amber-500/30 text-amber-200"
                : "bg-emerald-500/10 border-emerald-500/25 text-emerald-200"
            }`}>
              <div className="flex items-center justify-between font-mono text-[11px] font-bold">
                <span>{sleepMood?.locked ? "🔒 SLEEPMOOD GATING ACTIVE" : "✅ STREAM ACCESS ACTIVE"}</span>
                <span>Views: {sleepMood?.viewsUsed ?? 0}/{sleepMood?.viewsLimit ?? 2}</span>
              </div>
              <p className="text-[11px] text-zinc-300">
                {sleepMood?.locked
                  ? sleepMood.reason
                  : currentUser.subscriptionPlan !== "Free"
                  ? `Bypassed automatically via ${currentUser.subscriptionPlan} membership.`
                  : sleepMood?.referralUnlocked
                  ? "Unlocked for free via completed Referral Program milestone!"
                  : `Free accounts enjoy ${sleepMood?.viewsLimit ?? 2} stream views before SleepMood activates.`}
              </p>
              {sleepMood?.peakTrafficSchedule && (
                <p className="text-[10px] font-mono text-amber-300">⚡ Peak Schedule Active: {sleepMood.peakWindowLabel}</p>
              )}
            </div>

            {/* Unique Referral Link */}
            <div className="space-y-1.5">
              <label className="text-xs font-mono text-zinc-400">Your Unique Referral Invite Link</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  readOnly
                  value={referralStats?.referralLink || `${window.location.origin}/ref/${currentUser.id}`}
                  className="flex-1 bg-black/50 border border-white/10 rounded-xl px-3 py-2 text-xs font-mono text-zinc-200"
                />
                <button
                  type="button"
                  onClick={handleCopyReferralLink}
                  className="px-3.5 py-2 bg-primary-blue hover:bg-primary-blue/90 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {copiedRefLink ? "Copied!" : "Copy"}
                </button>
              </div>
            </div>

            {/* Referral Progress & Gamified Badges */}
            {referralStats && (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-2.5 text-center">
                  <div className="bg-black/40 border border-white/5 rounded-xl p-2.5">
                    <span className="text-[10px] font-mono text-zinc-400 block">Rank Badge</span>
                    <span className="text-xs font-bold text-amber-400 flex items-center justify-center gap-1 mt-0.5">
                      <Award className="w-3.5 h-3.5" />
                      {referralStats.rankBadge}
                    </span>
                  </div>
                  <div className="bg-black/40 border border-white/5 rounded-xl p-2.5">
                    <span className="text-[10px] font-mono text-zinc-400 block">Reward Points</span>
                    <span className="text-sm font-bold font-mono text-primary-blue">{referralStats.points} pts</span>
                  </div>
                  <div className="bg-black/40 border border-white/5 rounded-xl p-2.5">
                    <span className="text-[10px] font-mono text-zinc-400 block">Bonus VIP Days</span>
                    <span className="text-sm font-bold font-mono text-emerald-400">+{referralStats.bonusVipDays} days</span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-mono">
                    <span className="text-zinc-300">Free Unlock Progress ({referralStats.referralsCount}/{referralStats.requiredCount} referrals)</span>
                    <span className={referralStats.unlockedFreeAccess ? "text-emerald-400 font-bold" : "text-amber-400"}>
                      {referralStats.unlockedFreeAccess ? "UNLOCKED" : `${Math.max(0, referralStats.requiredCount - referralStats.referralsCount)} left`}
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-zinc-900 rounded-full overflow-hidden border border-white/5">
                    <div
                      className="h-full bg-gradient-to-r from-primary-blue to-emerald-400 transition-all duration-500"
                      style={{
                        width: `${Math.min(100, Math.round((referralStats.referralsCount / Math.max(1, referralStats.requiredCount)) * 100))}%`
                      }}
                    />
                  </div>
                </div>

                {/* Earned Referral Coupons */}
                {referralStats.rewardCoupons.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="text-[10px] font-mono uppercase text-zinc-400">Earned Exclusive Coupons</span>
                    <div className="flex flex-wrap gap-2">
                      {referralStats.rewardCoupons.map((c) => (
                        <button
                          key={c.code}
                          type="button"
                          onClick={() => {
                            setReferralModalOpen(false);
                            triggerCheckout("VIP");
                            setCouponCode(c.code);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-mono font-bold hover:bg-emerald-500/25 cursor-pointer"
                        >
                          🎟️ {c.code} ({c.discountPercent}% OFF) — Use Now
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Record / Test Friend Sign-up */}
                <form onSubmit={handleClaimReferral} className="bg-black/30 border border-white/5 rounded-xl p-3 space-y-2.5">
                  <span className="text-[10px] font-mono uppercase text-zinc-400 block">Claim Referral Sign-up Credit</span>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={refFriendName}
                      onChange={(e) => setRefFriendName(e.target.value)}
                      placeholder="Invited Friend Name"
                      required
                      className="flex-1 bg-black/50 border border-white/10 rounded-lg px-3 py-1.5 text-xs text-white"
                    />
                    <select
                      value={refFriendPlan}
                      onChange={(e) => setRefFriendPlan(e.target.value as "Free" | "Premium" | "VIP")}
                      className="bg-black/50 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-zinc-200"
                    >
                      <option value="Free">Free Sign-Up (+150 pts)</option>
                      <option value="Premium">Premium Upgrade (+VIP Days & Coupon)</option>
                      <option value="VIP">VIP Upgrade (+VIP Days & Coupon)</option>
                    </select>
                    <button
                      type="submit"
                      disabled={referralClaiming}
                      className="px-3.5 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-xs rounded-lg cursor-pointer disabled:opacity-50"
                    >
                      {referralClaiming ? "Claiming..." : "+ Credit"}
                    </button>
                  </div>
                </form>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-white/5">
              <button
                type="button"
                onClick={() => {
                  setReferralModalOpen(false);
                  setActiveTab("vip");
                }}
                className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs rounded-xl cursor-pointer"
              >
                Or Upgrade Plan Instantly
              </button>
            </div>
          </div>
        </div>
      )}

      {/* --- NEW OVERLAYS FOR INTEGRATIONS --- */}
      {/* 1. Success Notification Toast */}
      {successToast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[130] bg-indigo-600 border border-white/20 px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2 mb-4 animate-bounce text-xs font-sans font-bold text-white transition-all duration-300">
          <span>🔔</span> {successToast}
        </div>
      )}

      {/* 2. Full Screen High-Priority Dynamic Goal Alert Pop-up */}
      {goalAlert && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-md flex items-center justify-center p-4 z-50 animate-fade-in select-none">
          <div className="bg-gradient-to-br from-indigo-950 via-zinc-950 to-brand-dark p-6 rounded-2xl border border-indigo-500/20 max-w-sm w-full shadow-2xl space-y-4 text-center">
            <div className="w-12 h-12 bg-indigo-500/10 border border-indigo-500/30 rounded-full flex items-center justify-center mx-auto text-xl animate-bounce">
              ⚽
            </div>
            
            <div className="space-y-1">
              <span className="text-red-400 font-mono text-[9px] font-bold tracking-widest uppercase bg-red-500/10 px-2 py-0.5 rounded-full inline-block animate-pulse">GOAL ALERT DETECTED</span>
              <h4 className="text-base font-black text-white tracking-wide">{goalAlert.title}</h4>
              <p className="text-xs text-zinc-300 italic">"{goalAlert.subtitle}"</p>
            </div>

            <div className="bg-black/30 border border-white/5 p-4 rounded-xl space-y-2">
              <div className="flex justify-between items-center text-xs">
                <span className="font-bold text-zinc-400">{goalAlert.homeTeam}</span>
                <span className="font-mono text-zinc-400">{goalAlert.awayTeam}</span>
              </div>
              <div className="flex justify-between items-center text-2xl font-black font-mono text-white">
                <span>{goalAlert.homeScore}</span>
                <span className="text-zinc-500 text-lg font-normal">vs</span>
                <span>{goalAlert.awayScore}</span>
              </div>
              <p className="text-[10px] text-zinc-500 font-mono">Minute: {goalAlert.minute}'</p>
            </div>

            <div className="flex gap-2">
              <button 
                onClick={() => {
                  const m = matches.find(item => item.id === goalAlert.matchId);
                  if (m) handleSelectMatch(m);
                  setActiveTab("stream");
                  setGoalAlert(null);
                }}
                className="flex-1 py-2 bg-indigo-600 hover:bg-indigo-500 font-extrabold text-[11px] rounded-lg text-white transition-all cursor-pointer"
              >
                Jump to Live Stream 📺
              </button>
              <button 
                onClick={() => setGoalAlert(null)}
                className="py-2 px-4 bg-zinc-800 hover:bg-zinc-700 font-bold text-[11px] rounded-lg text-zinc-400 transition-all cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 3. Floating Picture-in-Picture mode */}
      {activeTab !== "stream" && activeMatch && isPlayoutActive && (
        <div className="fixed bottom-4 right-4 z-50 w-72 sm:w-80 bg-zinc-950/95 border border-white/10 rounded-xl overflow-hidden shadow-2xl flex flex-col transition-all duration-300">
          
          {/* Micro Custom Header */}
          <div className="bg-brand-dark px-3 py-2 border-b border-white/5 flex items-center justify-between text-[11px] font-mono select-none">
            <div className="flex items-center gap-1.5 max-w-[80%]">
              <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-ping inline-block"></span>
              <span className="text-zinc-400 shrink-0">PiP Player:</span>
              <span className="text-white font-bold truncate">{activeMatch.homeTeam} vs {activeMatch.awayTeam}</span>
            </div>
            <div className="flex items-center gap-2">
              <button 
                onClick={() => {
                  setActiveTab("stream");
                  setIsPlayoutActive(true);
                  playSubtleBeep();
                }}
                title="Maximize Player"
                className="text-zinc-400 hover:text-white transition-all cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
              <button 
                onClick={() => setIsPlayoutActive(false)}
                title="Stop PiP"
                className="text-zinc-400 hover:text-red-400 font-bold text-xs transition-all cursor-pointer"
              >
                ✕
              </button>
            </div>
          </div>
          
          {/* Miniature Canvas */}
          <div className="aspect-video relative bg-black flex flex-col justify-center items-center overflow-hidden">
            {sleepMood?.locked ? (
              <div className="text-center p-3 space-y-1.5 select-none">
                <span className="bg-amber-500/15 border border-amber-500/30 text-amber-300 px-2 py-0.5 rounded text-[9px] font-mono font-bold inline-block">
                  🌙 SLEEPMOOD ACTIVE
                </span>
                <p className="text-[10px] text-zinc-300 font-sans leading-tight">
                  Upgrade account or unlock free via referrals.
                </p>
                <div className="flex justify-center gap-1.5 pt-1">
                  <button
                    onClick={() => setActiveTab("vip")}
                    className="text-[9px] bg-amber-500 text-zinc-950 font-extrabold px-2 py-0.5 rounded cursor-pointer"
                  >
                    Upgrade
                  </button>
                  <button
                    onClick={() => {
                      fetchSleepMoodAndReferrals();
                      setReferralModalOpen(true);
                    }}
                    className="text-[9px] bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-bold px-2 py-0.5 rounded cursor-pointer"
                  >
                    Referrals
                  </button>
                </div>
              </div>
            ) : activeMatch.status === MatchStatus.FINISHED && activeMatch.highlightsUrl && /\.mp4(\?.*)?$/i.test(activeMatch.highlightsUrl) ? (
              <video
                className="w-full h-full object-cover"
                src={activeMatch.highlightsUrl}
                muted
                autoPlay
                playsInline
                loop
              />
            ) : (
              // Mini live HLS transponder status
              <div className="w-full h-full bg-gradient-to-br from-[#0A1128] via-[#0F172A] to-black flex flex-col items-center justify-center p-2 relative">
                <div className="text-center p-1 font-mono space-y-1">
                  <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
                  <p className="text-[10px] text-emerald-400 font-bold tracking-wider">
                    {activeMatch.hasDirectApiStream ? `${activeMatch.dataSource || "API"} DIRECT STREAM` : `${activeTransponder?.name || activeMatch.streamProvider} LIVE`}
                  </p>
                  <p className="text-[8px] text-zinc-400">{streamResolution} • HLS Adaptive</p>
                </div>
              </div>
            )}
          </div>
          
          {/* Micro Footer control */}
          <div className="bg-brand-dark px-3 py-1.5 flex items-center justify-between text-[10px] select-none text-zinc-400 font-sans border-t border-white/5">
            <span>{activeMatch.homeTeam} {activeMatch.homeScore} - {activeMatch.awayScore} {activeMatch.awayTeam}</span>
            <span className="font-mono text-zinc-500">{activeMatch.status === MatchStatus.LIVE ? `${activeMatch.minute}'` : activeMatch.status}</span>
          </div>
        </div>
      )}
      {/* --- END OVERLAYS --- */}

      {/* LOGIN-ONLY KYC POPUP (NEVER DISPLAYED INLINE ON HEADERS OR DASHBOARDS) */}
      <KycLoginPopup
        open={kycPopupOpen}
        onClose={() => setKycPopupOpen(false)}
        userId={currentUser.id !== "guest-id" ? currentUser.id : undefined}
        userName={currentUser.name}
        authToken={activeAuthToken}
        onVerifiedOrSubmitted={(updated) => {
          setCurrentUser((prev) => ({
            ...prev,
            kycStatus: updated.kycStatus as UserType["kycStatus"],
            subscriptionPlan:
              (updated.subscriptionPlan as UserType["subscriptionPlan"]) || prev.subscriptionPlan,
          }));
          setWalletSyncKey((k) => k + 1);
        }}
      />
      {/* UNIFIED ADSGAMON DUAL-WALLET, PAYSTACK CHECKOUT, WITHDRAWALS, 3 BONUS TRIGGERS, SPIN & AUDIT LEDGER */}
      <ConnectedWalletBonusModal
        open={walletModalOpen}
        onClose={() => setWalletModalOpen(false)}
        initialTab={walletModalTab}
        authToken={activeAuthToken}
        preloadWallet
        syncTrigger={walletSyncKey}
        onWalletDataChange={setSharedWalletData}
        onRefreshParent={() => setWalletSyncKey((k) => k + 1)}
        onNotify={(_type, msg) => {
          setSuccessToast(msg);
          setTimeout(() => setSuccessToast(null), 4500);
        }}
        onOpenKycModal={() => setKycPopupOpen(true)}
        autoHandlePaystackCallback={activeTab !== "partners" && activeTab !== "wc" && activeTab !== "schedules"}
        onPaystackCallbackDetected={() => {
          setWalletModalTab("DEPOSIT");
          setWalletModalOpen(true);
        }}
      />
      <LiveEarningsTickerBar
        toast={earningsToast}
        onDismiss={dismissEarningsToast}
        onOpenRewards={() => {
          dismissEarningsToast();
          setActiveTab("rewards");
        }}
      />
      <StickyAnchorAd
        authToken={activeAuthToken}
        onAdEarned={handleAdEarned}
        onOpenRewards={() => setActiveTab("rewards")}
      />
    </div>
  );
}
