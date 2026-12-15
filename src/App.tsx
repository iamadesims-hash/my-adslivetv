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
  ShoppingBag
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
import { VipGovernanceHub } from "./components/vip/VipGovernanceHub";
import { NotificationCenter } from "./components/NotificationCenter";
import { KycLoginPopup } from "./components/KycLoginPopup";
import { goBackPage, hasPreviousAppRoute, navigateToPath } from "./utils/navigation";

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
  const [activeTab, setActiveTab] = useState<"stream" | "scores" | "wc" | "news" | "vip" | "partners" | "schedules">("stream");
  const [matchDetailTab, setMatchDetailTab] = useState<"stats" | "lineup" | "commentary" | "events">("commentary");
  const [selectedNews, setSelectedNews] = useState<NewsArticle | null>(null);
  const [loadingSummaryId, setLoadingSummaryId] = useState<string | null>(null);
  const [newsSummaries, setNewsSummaries] = useState<Record<string, string>>({});

  // Real-time Live Soccer TV Schedules Search Grounded States
  const [schedulesSearchQuery, setSchedulesSearchQuery] = useState("");
  const [schedulesResult, setSchedulesResult] = useState("");
  const [schedulesChunks, setSchedulesChunks] = useState<{ web: { uri: string; title: string } }[]>([]);
  const [schedulesLoading, setSchedulesLoading] = useState(false);
  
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

  // Subscription Checkout Simulation State
  const [checkoutModalOpen, setCheckoutModalOpen] = useState(false);
  const [checkoutPlan, setCheckoutPlan] = useState<"Premium" | "VIP" | null>(null);
  const [couponCode, setCouponCode] = useState("");
  const [couponResult, setCouponResult] = useState<string | null>(null);
  const [validatedCouponDiscount, setValidatedCouponDiscount] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState<"stripe" | "paypal" | "crypto">("stripe");
  const [creditCardNumber, setCreditCardNumber] = useState("4242 4242 4242 4242");
  const [checkoutProcessing, setCheckoutProcessing] = useState(false);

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

  const fetchSoccerSchedules = async (searchQuery?: string) => {
    setSchedulesLoading(true);
    try {
      const res = await fetch("/api/ai/schedules-grounded", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: searchQuery || "" })
      });
      if (res.ok) {
        const data = await res.json();
        setSchedulesResult(data.text || "");
        setSchedulesChunks(data.chunks || []);
      } else {
        setSchedulesResult("Failed to download Google Grounded schedule streams. Please retry shortly.");
      }
    } catch (err: any) {
      console.error(err);
      setSchedulesResult("Failed to download livesoccer live guide schedules: " + err.message);
    } finally {
      setSchedulesLoading(false);
    }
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

  // AUTO FEED STREAMING SCHEDULES ON TAB ACTIVE
  useEffect(() => {
    if (activeTab === "schedules" && !schedulesResult) {
      fetchSoccerSchedules();
    }
  }, [activeTab]);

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
    <div className="min-h-screen bg-brand-bg text-white font-sans selection:bg-primary-blue selection:text-white flex flex-col">
      
      {/* GLOBAL DISPATCH / FCM BROADCAST PUSH BANNERS */}
      {activeBroadcast && dismissedBroadcastId !== activeBroadcast.id && (
        <div className={`py-2.5 px-4 sm:px-6 flex items-center justify-between gap-4 text-xs font-display transition-all ${
          activeBroadcast.type === 'danger' 
            ? 'bg-rose-600 text-white' 
            : activeBroadcast.type === 'warning'
            ? 'bg-amber-500 text-zinc-950 font-bold'
            : 'bg-primary-blue text-white'
        }`}>
          <div className="flex items-center gap-3">
            <span className="text-sm animate-bounce">📡</span>
            <div className="inline-flex items-center gap-2 flex-wrap text-xs">
              <span className={`px-2 py-0.5 rounded text-[9px] font-mono uppercase font-bold tracking-widest ${
                activeBroadcast.type === 'warning' ? 'bg-black/10 text-black' : 'bg-black/40 text-white'
              }`}>
                {activeBroadcast.type === 'danger' ? 'Emergency' : activeBroadcast.type === 'warning' ? 'Alert Update' : 'Broadcast'}
              </span>
              <span className="font-bold underline">{activeBroadcast.title}</span> – <span>{activeBroadcast.message}</span>
            </div>
          </div>
          <button 
            onClick={() => setDismissedBroadcastId(activeBroadcast.id)} 
            className="text-base font-bold font-mono px-2 leading-none hover:opacity-75 transition-opacity"
            title="Acknowledge & Hide Broadcast Bulletin"
          >
            ×
          </button>
        </div>
      )}

      {/* BRAND HEADER BAR */}
      <header className="sticky top-0 z-40 bg-brand-dark/95 backdrop-blur-md border-b border-white/5 py-3.5 px-4 sm:px-6 flex items-center justify-between gap-2 transition-all">
        <div className="flex items-center gap-2.5">
          {(activeTab !== "stream" || hasPreviousAppRoute()) && (
            <button
              type="button"
              id="btn-header-back"
              onClick={() => {
                if (activeTab !== "stream") setActiveTab("stream");
                else goBackPage("/");
              }}
              className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-zinc-200 flex items-center gap-1 whitespace-nowrap shrink-0"
              title="Go Back"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-yellow-400" />
              <span className="hidden sm:inline">Back</span>
            </button>
          )}
          <div className="bg-primary-blue hover:bg-primary-blue/80 text-white p-2 rounded-lg flex items-center justify-center transition-all cursor-pointer" onClick={() => setActiveTab("stream")}>
            <Tv className="w-6 h-6 animate-pulse" />
          </div>
          <div>
            <span className="text-xl sm:text-2xl font-bold font-display tracking-tight bg-gradient-to-r from-primary-blue to-secondary-green bg-clip-text text-transparent">
              AdSLiveTv
            </span>
            <div className="flex items-center gap-1.5 text-[10px] text-zinc-400 font-mono">
              <span className="w-2 h-2 rounded-full bg-secondary-green animate-ping inline-block"></span>
              LIVE HUB BROADCAST
            </div>
          </div>
        </div>

        {/* RESPONSIVE HORIZONTAL NAVIGATION RAILS */}
        <nav className="hidden xl:flex items-center gap-1 text-sm font-medium">
          <button 
            id="nav-tab-stream"
            onClick={() => { setActiveTab("stream"); refreshMatches(false); }}
            className={`px-3 py-2 rounded-lg transition-all whitespace-nowrap shrink-0 ${activeTab === "stream" ? "bg-white/10 text-white font-semibold" : "text-zinc-400 hover:text-white hover:bg-white/5"}`}
          >
            📺 Matches
          </button>
          <button 
            id="nav-tab-scores"
            onClick={() => { setActiveTab("scores"); refreshMatches(false); }}
            className={`px-3 py-2 rounded-lg transition-all whitespace-nowrap shrink-0 ${activeTab === "scores" ? "bg-white/10 text-white font-semibold" : "text-zinc-400 hover:text-white hover:bg-white/5"}`}
          >
            📋 Live Scores
          </button>
          <button 
            id="nav-tab-wc"
            onClick={() => setActiveTab("wc")}
            className={`px-3 py-2 rounded-lg transition-all whitespace-nowrap shrink-0 ${activeTab === "wc" ? "bg-yellow-400 text-[#0A1128] font-black shadow" : "text-yellow-300/90 hover:text-yellow-300 hover:bg-yellow-400/10"}`}
          >
            🎬 AdSMovieHub
          </button>
          <button 
            id="nav-tab-news"
            onClick={() => setActiveTab("news")}
            className={`px-3 py-2 rounded-lg transition-all whitespace-nowrap shrink-0 ${activeTab === "news" ? "bg-white/10 text-white font-semibold" : "text-zinc-400 hover:text-white hover:bg-white/5"}`}
          >
            🗞️ News
          </button>
          <button 
            id="nav-tab-schedules"
            onClick={() => setActiveTab("schedules")}
            className={`px-3 py-2 rounded-lg transition-all whitespace-nowrap shrink-0 ${activeTab === "schedules" ? "bg-white/10 text-white font-semibold text-secondary-green border-b-2 border-secondary-green" : "text-zinc-400 hover:text-white hover:bg-white/5"}`}
          >
            📡 Schedules
          </button>
          <button 
            id="nav-tab-vip"
            onClick={() => setActiveTab("vip")}
            className={`px-3 py-2 rounded-lg transition-all whitespace-nowrap shrink-0 ${activeTab === "vip" ? "bg-gradient-to-r from-teal-500 to-indigo-500 text-white font-semibold" : "text-zinc-400 hover:text-white hover:bg-white/5"}`}
          >
            ✨ VIP
          </button>
          <button 
            id="nav-tab-partners"
            onClick={() => setActiveTab("partners")}
            className={`px-3 py-2 rounded-lg transition-all whitespace-nowrap shrink-0 ${activeTab === "partners" ? "bg-yellow-400 text-[#0A1128] font-black shadow" : "text-yellow-300/90 hover:text-yellow-300 hover:bg-yellow-400/10"}`}
          >
            🎯 AdSGamOn
          </button>
          <button
            id="nav-tab-marketplace"
            type="button"
            onClick={() => navigateToPath("/marketplace")}
            className="px-3 py-2 rounded-lg transition-all whitespace-nowrap shrink-0 text-emerald-300 hover:text-white hover:bg-emerald-500/15 flex items-center gap-1"
          >
            <ShoppingBag className="w-3.5 h-3.5" /> Deals &amp; Sellers
          </button>
        </nav>

        {/* PROFILE, LIVE NOTIFICATIONS & SLEEPMOOD STATE */}
        <div className="flex items-center gap-2">
          <NotificationCenter
            onSelectMatchId={(mid) => {
              const found = matches.find((m) => m.id === mid);
              if (found) setActiveMatch(found);
              setActiveTab("stream");
            }}
            onNavigatePath={navigateToPath}
          />

          <button
            id="btn-sleepmood-pill"
            type="button"
            onClick={() => {
              fetchSleepMoodAndReferrals();
              setReferralModalOpen(true);
            }}
            className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] font-mono font-bold border transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
              sleepMood?.locked
                ? "bg-amber-500/15 border-amber-500/40 text-amber-300 animate-pulse"
                : "bg-white/5 border-white/10 text-zinc-300 hover:text-white hover:bg-white/10"
            }`}
            title="Open SleepMood & Referral Unlock Center"
          >
            <Moon className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden md:inline">
              {sleepMood?.locked
                ? "SleepMood Locked"
                : currentUser.subscriptionPlan === "Free"
                ? `Free: ${sleepMood?.viewsUsed ?? 0}/${sleepMood?.viewsLimit ?? 2}`
                : "Referrals & Rewards"}
            </span>
          </button>

          {currentUser.role !== "Guest" ? (
            <div className="flex items-center gap-2">
              <div className="hidden sm:block text-right">
                <p className="text-xs font-semibold text-white">{currentUser.name}</p>
                <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full inline-block ${
                  currentUser.subscriptionPlan === "VIP" ? "bg-amber-500/10 text-amber-400 border border-amber-500/20" :
                  currentUser.subscriptionPlan === "Premium" ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20" :
                  "bg-zinc-500/15 text-zinc-400"
                }`}>
                  {currentUser.subscriptionPlan.toUpperCase()} MEMBER
                </span>
              </div>
              <button 
                id="btn-logout"
                onClick={handleLogout}
                className="text-xs text-zinc-400 hover:text-red-400 border border-white/10 hover:border-red-500/20 rounded-lg px-2.5 py-1.5 transition-all bg-zinc-900 whitespace-nowrap shrink-0"
              >
                Logout
              </button>
            </div>
          ) : (
            <button 
              id="btn-login-trigger"
              onClick={() => {
                setAuthError(null);
                setAuthModalOpen(true);
              }}
              className="px-3.5 py-1.5 bg-primary-blue hover:bg-primary-blue/80 text-white rounded-lg text-xs sm:text-sm font-semibold transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <User className="w-4 h-4" /> Sign In
            </button>
          )}
        </div>
      </header>

      {/* MOBILE SCROLLABLE TAB NAVIGATION */}
      <div className="xl:hidden flex overflow-x-auto gap-1.5 p-2 bg-brand-dark/50 border-b border-white/5 text-xs text-nowrap scrollbar-none">
        <button id="mob-tab-stream" onClick={() => setActiveTab("stream")} className={`px-3 py-1.5 rounded-md whitespace-nowrap shrink-0 ${activeTab === "stream" ? "bg-white/15 text-white" : "text-zinc-400"}`}>📺 Matches</button>
        <button id="mob-tab-scores" onClick={() => setActiveTab("scores")} className={`px-3 py-1.5 rounded-md whitespace-nowrap shrink-0 ${activeTab === "scores" ? "bg-white/15 text-white" : "text-zinc-400"}`}>📋 Scores</button>
        <button id="mob-tab-wc" onClick={() => setActiveTab("wc")} className={`px-3 py-1.5 rounded-md whitespace-nowrap shrink-0 ${activeTab === "wc" ? "bg-yellow-400 text-[#0A1128] font-black" : "text-yellow-300"}`}>🎬 AdSMovieHub</button>
        <button id="mob-tab-news" onClick={() => setActiveTab("news")} className={`px-3 py-1.5 rounded-md whitespace-nowrap shrink-0 ${activeTab === "news" ? "bg-white/15 text-white" : "text-zinc-400"}`}>🗞️ News</button>
        <button id="mob-tab-schedules" onClick={() => setActiveTab("schedules")} className={`px-3 py-1.5 rounded-md whitespace-nowrap shrink-0 ${activeTab === "schedules" ? "bg-white/15 text-secondary-green border border-secondary-green/20" : "text-zinc-400"}`}>📡 Schedules</button>
        <button id="mob-tab-vip" onClick={() => setActiveTab("vip")} className={`px-3 py-1.5 rounded-md whitespace-nowrap shrink-0 bg-gradient-to-r from-teal-500/10 to-indigo-500/10 text-white border border-teal-500/20`}>✨ VIP Plan</button>
        <button id="mob-tab-partners" onClick={() => setActiveTab("partners")} className={`px-3 py-1.5 rounded-md whitespace-nowrap shrink-0 ${activeTab === "partners" ? "bg-yellow-400 text-[#0A1128] font-black" : "text-yellow-300"}`}>🎯 AdSGamOn</button>
        <button id="mob-tab-marketplace" onClick={() => navigateToPath("/marketplace")} className="px-3 py-1.5 rounded-md whitespace-nowrap shrink-0 text-emerald-300 bg-emerald-500/10 border border-emerald-500/20">🛍️ Deals &amp; Sellers</button>
      </div>

      {/* MAIN CONTAINER */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto p-3 sm:p-5 flex flex-col gap-6">

        {/* HERO REALtime NOTIFICATION TICKS OR PROMO banner */}
        <div className="bg-gradient-to-r from-primary-blue/30 via-brand-dark to-secondary-green/20 rounded-xl p-4 border border-white/5 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="bg-primary-blue px-2 py-0.5 rounded-full text-[10px] font-mono tracking-widest text-white shrink-0 animate-bounce">
              EXCLUSIVE CODE
            </span>
            <p className="text-xs sm:text-sm text-zinc-300">
              ⚡ Save <span className="text-secondary-green font-bold text-sm">20% off Premium or VIP upgrades</span>. Type promotional coupon <code className="bg-black/40 px-2 py-1 hover:text-white rounded text-white font-mono">ADSRULE</code> during VIP checkouts!
            </p>
          </div>
          <button 
            id="hero-vip-upgrade"
            onClick={() => setActiveTab("vip")}
            className="text-xs bg-white text-brand-dark hover:bg-zinc-200 font-bold px-3 py-1.5 rounded-lg transition-transform hover:scale-105 whitespace-nowrap"
          >
            Upgrade Instantly
          </button>
        </div>

        {/* ---------------- 1. TAB: LIVE STREAMING HUB ---------------- */}
        {activeTab === "stream" && (
          <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            
            {/* MATCH LIVE BROADCAST PLAYER SCREEN (ESPN DIRECT STREAM ALWAYS FIRST & FIXED) */}
            <div className="lg:col-span-8 flex flex-col gap-4">
              {(() => {
                const displayMatch = activeMatch || DEFAULT_ESPN_MATCH;
                return (
                  <div className="bg-zinc-950/90 rounded-2xl border border-white/10 overflow-hidden shadow-2xl relative">
                    {/* PLAYER HEADER STATS BAR */}
                    <div className="bg-[#070b17] px-4 py-3 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 text-xs sm:text-sm">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <span className={`font-mono font-bold uppercase tracking-wider text-xs ${displayMatch.status === MatchStatus.LIVE ? "text-red-400" : "text-emerald-400"}`}>
                          {displayMatch.status === MatchStatus.LIVE ? "ESPN DIRECT STREAM · LIVE" : displayMatch.status === MatchStatus.UPCOMING ? "ESPN DIRECT STREAM · PRE-MATCH" : "ESPN DIRECT STREAM · REPLAY"}
                        </span>
                        <span className="text-white/25">·</span>
                        <span className="text-xs font-mono text-zinc-300">
                          {displayMatch.league}
                        </span>
                        {displayMatch.broadcastChannels && displayMatch.broadcastChannels.length > 0 && (
                          <>
                            <span className="hidden md:inline text-white/25">·</span>
                            <span className="hidden md:inline text-[11px] font-mono text-blue-300">
                              TV: {displayMatch.broadcastChannels.slice(0, 2).join(" / ")}
                            </span>
                          </>
                        )}
                      </div>
                      <div className="flex items-center gap-2 sm:gap-3 text-xs text-zinc-400">
                        <span className="hidden sm:inline">🎙️ Audio: <b className="text-white">{streamAudioLang}</b></span>
                        <LiveSpectatorCount />
                        <button 
                          id="toggle-pip-mode"
                          onClick={() => {
                            setIsPlayoutActive(!isPlayoutActive);
                            playSubtleBeep();
                          }}
                          className={`text-[10px] font-mono font-bold px-2.5 py-1 rounded-md border transition-colors cursor-pointer flex items-center gap-1 ${isPlayoutActive ? "bg-secondary-green/15 text-secondary-green border-secondary-green/35" : "bg-white/5 text-zinc-400 border-white/10 hover:text-white hover:bg-white/10"}`}
                          title={isPlayoutActive ? "PiP is active when you navigate away" : "PiP is disabled when you navigate away"}
                        >
                          📱 {isPlayoutActive ? "PiP: Active" : "PiP: Off"}
                        </button>
                      </div>
                    </div>

                    {/* FIXED FIRST DISPLAY: ESPN DIRECT STREAM */}
                    <div className="bg-black relative flex flex-col overflow-hidden">
                      {/* Floating Reaction Emojis HUD Display */}
                      <div className="absolute inset-0 pointer-events-none z-20">
                        {floatingReactions.map(fr => (
                          <div 
                            key={fr.id} 
                            className="absolute text-3xl animate-bounce"
                            style={{ 
                              left: `${fr.x}%`, 
                              bottom: `${fr.y}%`, 
                              transition: "all 2s ease-out",
                              transform: "translateY(-150px)",
                              opacity: 0,
                            }}
                          >
                            {fr.symbol}
                          </div>
                        ))}
                      </div>

                      <HlsVideoPlayer
                        match={displayMatch}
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
                      />
                    </div>

                    {/* SCORE TICKER & TEAM GRAPHICS Overlay Bar */}
                    <div className="bg-brand-dark/95 border-t border-white/5 p-4 flex flex-col md:flex-row items-center justify-between gap-4">
                      <div className="flex items-center gap-4 w-full md:w-auto justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 bg-white/5 border border-white/10 rounded-full flex items-center justify-center overflow-hidden">
                            {displayMatch.homeLogo ? (
                              <img
                                src={displayMatch.homeLogo}
                                alt={displayMatch.homeTeam}
                                referrerPolicy="no-referrer"
                                className="w-8 h-8 object-contain rounded-full"
                                onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }}
                              />
                            ) : (
                              <span className="text-[11px] font-mono font-bold text-primary-blue">
                                {displayMatch.homeTeam.slice(0, 3).toUpperCase()}
                              </span>
                            )}
                          </div>
                          <span className="font-bold sm:text-base text-sm">{displayMatch.homeTeam}</span>
                        </div>
                        
                        <div className="bg-black/60 px-4 py-1.5 rounded-xl border border-white/10 text-center font-mono">
                          <span className="text-xl font-bold tracking-wider text-white tabular-nums">
                            {displayMatch.homeScore} - {displayMatch.awayScore}
                          </span>
                          {displayMatch.status === MatchStatus.LIVE ? (
                            <div className="text-[10px] font-bold text-emerald-400 uppercase animate-pulse tabular-nums">
                              {displayMatch.minute}' MIN
                            </div>
                          ) : (
                            <div className="text-[10px] font-bold text-zinc-400 uppercase">
                              {displayMatch.status}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-3">
                          <span className="font-bold sm:text-base text-sm">{displayMatch.awayTeam}</span>
                          <div className="w-10 h-10 bg-white/5 border border-white/10 rounded-full flex items-center justify-center overflow-hidden">
                            {displayMatch.awayLogo ? (
                              <img
                                src={displayMatch.awayLogo}
                                alt={displayMatch.awayTeam}
                                referrerPolicy="no-referrer"
                                className="w-8 h-8 object-contain rounded-full"
                                onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }}
                              />
                            ) : (
                              <span className="text-[11px] font-mono font-bold text-emerald-400">
                                {displayMatch.awayTeam.slice(0, 3).toUpperCase()}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 w-full md:w-auto justify-end">
                        <button 
                          id="stream-heart-reaction"
                          onClick={() => triggerReaction("❤️")}
                          className="p-2 hover:bg-white/10 rounded-lg text-rose-500 transition-all text-sm"
                          title="React Heart"
                        >
                          ❤️ Love
                        </button>
                        <button 
                          id="stream-fire-reaction"
                          onClick={() => triggerReaction("🔥")}
                          className="p-2 hover:bg-white/10 rounded-lg text-amber-500 transition-all text-sm"
                          title="React Fire"
                        >
                          🔥 Fire
                        </button>
                        <button 
                          id="stream-clap-reaction"
                          onClick={() => triggerReaction("👏")}
                          className="p-2 hover:bg-white/10 rounded-lg text-blue-400 transition-all text-sm"
                          title="React Clap"
                        >
                          👏 Clap
                        </button>
                        <button 
                          id="stream-surprise-reaction"
                          onClick={() => triggerReaction("😮")}
                          className="p-2 hover:bg-white/10 rounded-lg text-yellow-500 transition-all text-sm"
                          title="React Mindblown"
                        >
                          😮 Omg
                        </button>
                      </div>
                    </div>

                    {/* UPCOMING MATCH PRE-SHOW INFO & KICKOFF ALERT BAR (BELOW ESPN DIRECT PLAYER) */}
                    {displayMatch.status === MatchStatus.UPCOMING && (
                      <div className="bg-[#080d1c] border-t border-white/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-zinc-300">
                          <span className="text-indigo-300 font-bold uppercase">Upcoming Kick-Off:</span>
                          <span>📍 {displayMatch.venue}</span>
                          <span>⏰ {displayMatch.date} at {displayMatch.time}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={(e) => handleToggleSubscribe(e, displayMatch.id)}
                            className="px-3.5 py-1.5 bg-primary-blue hover:bg-primary-blue/90 text-white font-bold text-xs rounded-lg cursor-pointer"
                          >
                            {subscribedMatchIds.includes(displayMatch.id) ? "🔔 Kickoff Alert Active" : "🔔 Notify Me at Kickoff"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setActiveTab("vip")}
                            className="px-3.5 py-1.5 bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-300 font-bold text-xs rounded-lg cursor-pointer"
                          >
                            Unlock Live DVR Nodes
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* DYNAMIC MATCH CENTER CONFIGURATOR (STATS / TIMELINE / COMMENTARY) */}
              {activeMatch && (
                <div className="bg-brand-dark border border-white/5 rounded-2xl overflow-hidden shadow-md">
                  
                  {/* TAB SWITCHER */}
                  <div className="flex border-b border-white/5 bg-black/40">
                    <button 
                      id="match-tab-commentary"
                      onClick={() => setMatchDetailTab("commentary")}
                      className={`flex-1 py-3 text-xs sm:text-sm font-bold tracking-wide transition-all ${matchDetailTab === "commentary" ? "border-b-2 border-primary-blue text-white bg-white/5" : "text-zinc-400 hover:text-white"}`}
                    >
                      🗣️ Real-time Commentary
                    </button>
                    <button 
                      id="match-tab-events"
                      onClick={() => setMatchDetailTab("events")}
                      className={`flex-1 py-3 text-xs sm:text-sm font-bold tracking-wide transition-all ${matchDetailTab === "events" ? "border-b-2 border-primary-blue text-white bg-white/5" : "text-zinc-400 hover:text-white"}`}
                    >
                      📈 Pitch Events Timeline
                    </button>
                    <button 
                      id="match-tab-stats"
                      onClick={() => setMatchDetailTab("stats")}
                      className={`flex-1 py-3 text-xs sm:text-sm font-bold tracking-wide transition-all ${matchDetailTab === "stats" ? "border-b-2 border-primary-blue text-white bg-white/5" : "text-zinc-400 hover:text-white"}`}
                    >
                      🏟️ Match Statistics
                    </button>
                    <button 
                      id="match-tab-lineup"
                      onClick={() => setMatchDetailTab("lineup")}
                      className={`flex-1 py-3 text-xs sm:text-sm font-bold tracking-wide transition-all ${matchDetailTab === "lineup" ? "border-b-2 border-primary-blue text-white bg-white/5" : "text-zinc-400 hover:text-white"}`}
                    >
                      🛡️ Lineups
                    </button>
                  </div>

                  <div className="p-4 sm:p-5">
                    {/* A. DESIGN STATS TAB */}
                    {matchDetailTab === "stats" && (
                      <div className="space-y-4">
                        <div className="grid grid-cols-2 text-xs font-mono text-zinc-400 uppercase tracking-widest border-b border-white/5 pb-2">
                          <div>{activeMatch.homeTeam} (HOME)</div>
                          <div className="text-right">{activeMatch.awayTeam} (AWAY)</div>
                        </div>

                        {/* Possession Row Bar */}
                        <div className="space-y-1.5">
                          <div className="flex justify-between text-xs font-mono">
                            <span>{activeMatch.stats.possession.home}%</span>
                            <span className="text-zinc-400">Tactical Possession</span>
                            <span>{activeMatch.stats.possession.away}%</span>
                          </div>
                          <div className="h-2.5 bg-zinc-800 rounded-full flex overflow-hidden">
                            <div className="bg-primary-blue transition-all duration-550" style={{ width: `${activeMatch.stats.possession.home}%` }}></div>
                            <div className="bg-secondary-green transition-all duration-550" style={{ width: `${activeMatch.stats.possession.away}%` }}></div>
                          </div>
                        </div>

                        {/* Expected Goals (xG) Row Bar */}
                        <div className="space-y-1.5 pt-1">
                          <div className="flex justify-between text-xs font-mono">
                            <span>{activeMatch.stats.xG.home.toFixed(2)}</span>
                            <span className="text-zinc-400">Expected Goals (xG) Value</span>
                            <span>{activeMatch.stats.xG.away.toFixed(2)}</span>
                          </div>
                          <div className="h-2.5 bg-zinc-800 rounded-full flex overflow-hidden">
                            <div className="bg-blue-500 transition-all duration-550" style={{ width: `${(activeMatch.stats.xG.home / (activeMatch.stats.xG.home + activeMatch.stats.xG.away || 1)) * 100}%` }}></div>
                            <div className="bg-emerald-400 transition-all duration-550" style={{ width: `${(activeMatch.stats.xG.away / (activeMatch.stats.xG.home + activeMatch.stats.xG.away || 1)) * 100}%` }}></div>
                          </div>
                        </div>

                        {/* Traditional Grid Counters */}
                        <div className="grid grid-cols-3 gap-3 pt-3">
                          <div className="bg-black/40 border border-white/5 p-3 rounded-xl text-center">
                            <span className="text-lg font-bold text-white block">{activeMatch.stats.shots.home} / {activeMatch.stats.shots.away}</span>
                            <span className="text-[10px] uppercase font-mono text-zinc-400">Total Shots</span>
                          </div>
                          <div className="bg-black/40 border border-white/5 p-3 rounded-xl text-center">
                            <span className="text-lg font-bold text-white block">{activeMatch.stats.shotsOnTarget.home} / {activeMatch.stats.shotsOnTarget.away}</span>
                            <span className="text-[10px] uppercase font-mono text-zinc-400 font-bold text-secondary-green">Shots On Target</span>
                          </div>
                          <div className="bg-black/40 border border-white/5 p-3 rounded-xl text-center">
                            <span className="text-lg font-bold text-white block">{activeMatch.stats.corners.home} / {activeMatch.stats.corners.away}</span>
                            <span className="text-[10px] uppercase font-mono text-zinc-400 font-semibold text-primary-blue">Corners Taken</span>
                          </div>
                          <div className="bg-black/40 border border-white/5 p-3 rounded-xl text-center">
                            <span className="text-lg font-bold text-warning block">{activeMatch.stats.yellowCards.home} / {activeMatch.stats.yellowCards.away}</span>
                            <span className="text-[10px] uppercase font-mono text-zinc-400">Yellow Cards</span>
                          </div>
                          <div className="bg-black/40 border border-white/5 p-3 rounded-xl text-center">
                            <span className="text-lg font-bold text-red-500 block">{activeMatch.stats.redCards.home} / {activeMatch.stats.redCards.away}</span>
                            <span className="text-[10px] uppercase font-mono text-zinc-400">Red Cards</span>
                          </div>
                          <div className="bg-black/40 border border-white/5 p-3 rounded-xl text-center">
                            <span className="text-lg font-bold text-white block">{activeMatch.stats.fouls.home} / {activeMatch.stats.fouls.away}</span>
                            <span className="text-[10px] uppercase font-mono text-zinc-400 font-semibold text-yellow-500">Fouls</span>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* B. DESIGN LINEUP TAB */}
                    {matchDetailTab === "lineup" && (
                      <div className="space-y-6">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                          
                          {/* Home Lineup Column */}
                          <div className="bg-black/30 p-4 rounded-xl border border-white/5 space-y-3">
                            <div className="flex justify-between items-center border-b border-white/5 pb-2">
                              <h4 className="font-bold text-primary-blue">{activeMatch.homeTeam} Starting XI</h4>
                              <span className="text-xs font-mono font-bold bg-zinc-800 text-zinc-300 px-2 py-0.5 rounded-full">{activeMatch.lineups?.home?.formation || "4-3-3"} Formation</span>
                            </div>
                            
                            {activeMatch.lineups?.home?.startingXI && activeMatch.lineups.home.startingXI.length > 0 ? (
                              <div className="space-y-1 text-sm font-mono">
                                {activeMatch.lineups.home.startingXI.map((player, idx) => (
                                  <div key={idx} className="flex justify-between py-1 border-b border-white/5 items-center hover:bg-white/5 px-2 rounded">
                                    <div className="flex gap-2.5 items-center">
                                      <span className="text-zinc-500 font-bold w-4 text-right">{player.number}</span>
                                      <span className="bg-zinc-800 text-[10px] px-1 text-zinc-400 rounded uppercase">{player.position}</span>
                                      <span className="text-zinc-200">{player.name}</span>
                                    </div>
                                    <span className="text-xs bg-emerald-500/10 text-emerald-400 px-1.5 rounded">{player.rating || "6.5"}</span>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <div className="text-xs text-zinc-500 text-center py-4">Squad rosters not released yet. Check in 15 minutes before match!</div>
                            )}
                          </div>

                          {/* Away Lineup Column */}
                          <div className="bg-black/30 p-4 rounded-xl border border-white/5 space-y-3">
                            <div className="flex justify-between items-center border-b border-white/5 pb-2">
                              <h4 className="font-bold text-secondary-green">{activeMatch.awayTeam} Starting XI</h4>
                              <span className="text-xs font-mono font-bold bg-zinc-800 text-zinc-300 px-2 py-0.5 rounded-full">{activeMatch.lineups?.away?.formation || "4-3-3"} Formation</span>
                            </div>
                            
                            {activeMatch.lineups?.away?.startingXI && activeMatch.lineups.away.startingXI.length > 0 ? (
                              <div className="space-y-1 text-sm font-mono">
                                {activeMatch.lineups.away.startingXI.map((player, idx) => (
                                  <div key={idx} className="flex justify-between py-1 border-b border-white/5 items-center hover:bg-white/5 px-2 rounded">
                                    <div className="flex gap-2.5 items-center">
                                      <span className="text-zinc-500 font-bold w-4 text-right">{player.number}</span>
                                      <span className="bg-zinc-800 text-[10px] px-1 text-zinc-400 rounded uppercase">{player.position}</span>
                                      <span className="text-zinc-200">{player.name}</span>
                                    </div>
                                    <span className="text-xs bg-emerald-500/10 text-emerald-400 px-1.5 rounded">{player.rating || "6.5"}</span>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <div className="text-xs text-zinc-500 text-center py-4">Squad rosters not released yet. Check in 15 minutes before match!</div>
                            )}
                          </div>
                        </div>

                        {/* Interactive Football Pitch Radar Preview */}
                        <div className="bg-emerald-950/20 border border-emerald-500/15 rounded-xl p-4 flex flex-col items-center justify-center text-center space-y-2">
                          <span className="inline-block bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 font-mono text-[10px] px-2 py-0.5 rounded">
                            TACTICAL GRAPHICS ENGINE ACTIVE
                          </span>
                          <p className="text-xs text-zinc-400 max-w-md">
                            Visual 2D radar pitch represents high block zones automatically tracking in OPTA. Enjoy premium sports coverage analytics directly.
                          </p>
                        </div>
                      </div>
                    )}

                    {/* C. DESIGN COMMENTARY TAB */}
                    {matchDetailTab === "commentary" && (
                      <div className="space-y-3">
                        <div className="flex justify-between items-center font-mono text-xs text-zinc-400 border-b border-white/5 pb-2">
                          <span>🔴 CONSTANT COMMENTARY REFRESH ACTIVE (10s)</span>
                          <span className="text-primary-blue">AdSLiveTv Commentary Staff</span>
                        </div>

                        <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                          {activeMatch.commentary && activeMatch.commentary.length > 0 ? (
                            activeMatch.commentary.map((item, idx) => (
                              <div key={idx} className={`p-3 rounded-xl border border-white/5 transition-all text-sm font-sans flex items-start gap-3 ${
                                item.type === "GOAL" ? "bg-gradient-to-r from-emerald-500/10 to-transparent border-l-4 border-l-emerald-400" :
                                item.type === "CARD" ? "bg-gradient-to-r from-amber-500/10 to-transparent border-l-4 border-l-amber-400" :
                                item.type === "VAR" ? "bg-gradient-to-r from-indigo-500/10 to-transparent border-l-4 border-l-indigo-400" :
                                "bg-black/30"
                              }`}>
                                <div className="font-mono text-zinc-400 text-xs text-right w-10 shrink-0 font-bold">
                                  {item.minute}' min
                                </div>
                                <div className="text-xs space-y-0.5">
                                  <p className="text-zinc-200">
                                    {item.text}
                                  </p>
                                </div>
                              </div>
                            ))
                          ) : (
                            <div className="text-center py-8 text-zinc-500 font-mono text-xs">Waiting for tactical developments... Pre-match coverage commencing.</div>
                          )}
                        </div>
                      </div>
                    )}

                    {/* D. DESIGN EVENTS TIMELINE */}
                    {matchDetailTab === "events" && (
                      <div className="space-y-4">
                        <div className="h-1 bg-zinc-800 rounded-full my-6 relative flex justify-between items-center px-4">
                          <span className="absolute left-0 text-[10px] font-mono font-bold text-zinc-400">Match kick-off</span>
                          <span className="absolute right-0 text-[10px] font-mono font-bold text-zinc-400">Full Time / Active</span>
                        </div>

                        <div className="space-y-3">
                          {activeMatch.events && activeMatch.events.length > 0 ? (
                            activeMatch.events.map((ev, index) => (
                              <div key={index} className="flex justify-between items-center p-3.5 bg-black/40 border border-white/5 rounded-xl text-sm hover:border-white/10 transition-all font-mono">
                                <div className="flex items-center gap-3">
                                  <span className={`h-8 w-8 rounded-full flex items-center justify-center font-bold text-xs ${
                                    ev.type === "GOAL" ? "bg-emerald-500 text-black" :
                                    ev.type === "YELLOW_CARD" ? "bg-yellow-400 text-black" :
                                    ev.type === "RED_CARD" ? "bg-red-600 text-white" :
                                    "bg-zinc-800 text-zinc-300"
                                  }`}>
                                    {ev.type === "GOAL" ? "⚽" :
                                     ev.type === "YELLOW_CARD" ? "🟨" :
                                     ev.type === "RED_CARD" ? "🟥" : "🔄"}
                                  </span>
                                  <div>
                                    <p className="font-sans font-bold text-white text-xs">{ev.player}</p>
                                    <p className="text-[10px] text-zinc-400">{ev.detail}</p>
                                  </div>
                                </div>
                                <div className="text-right shrink-0">
                                  <span className="text-xs bg-zinc-800 border border-white/5 px-2.5 py-1 rounded text-zinc-300 font-bold">{ev.minute}' MIN</span>
                                  <p className="text-[9px] uppercase tracking-widest text-zinc-500 mt-1">{ev.team === "home" ? "Home Squad" : "Away Squad"}</p>
                                </div>
                              </div>
                            ))
                          ) : (
                            <div className="text-xs text-zinc-500 py-6 text-center font-mono">No card, substitution, or goal events recorded. Live simulation updates incoming.</div>
                          )}
                        </div>
                      </div>
                    )}

                  </div>

                </div>
              )}

              {/* INTERACTIVE FAN OPINION POLL */}
              {activeMatch && (
                <div className="bg-gradient-to-br from-brand-dark to-[#091024] p-5 rounded-2xl border border-white/5 space-y-4">
                  <div className="flex justify-between items-center">
                    <h4 className="font-bold text-lg font-display text-white">AdSLiveTv Fan Opinion Poll</h4>
                    <span className="text-[10px] font-mono bg-indigo-500/10 text-indigo-400 px-2 py-0.5 rounded">COMMUNITY VOICE</span>
                  </div>
                  <p className="text-xs text-zinc-400">
                    Cast your prediction vote for the final score prediction. Registered communities decide who holds the global soccer leverage.
                  </p>

                  <div className="grid grid-cols-3 gap-3">
                    <button 
                      id="btn-vote-home"
                      onClick={() => handleVotePoll("home")}
                      className={`p-3.5 rounded-xl border text-center font-bold text-xs sm:text-sm tracking-wider uppercase transition-all ${
                        pollVotes[activeMatch.id]?.userVoted === "home" ? "bg-primary-blue border-primary-blue text-white" : "bg-black/40 border-white/5 hover:border-white/10"
                      }`}
                    >
                      {activeMatch.homeTeam} Wins
                    </button>
                    <button 
                      id="btn-vote-draw"
                      onClick={() => handleVotePoll("draw")}
                      className={`p-3.5 rounded-xl border text-center font-bold text-xs sm:text-sm tracking-wider uppercase transition-all ${
                        pollVotes[activeMatch.id]?.userVoted === "draw" ? "bg-primary-blue border-primary-blue text-white" : "bg-black/40 border-white/5 hover:border-white/10"
                      }`}
                    >
                      Draw Match
                    </button>
                    <button 
                      id="btn-vote-away"
                      onClick={() => handleVotePoll("away")}
                      className={`p-3.5 rounded-xl border text-center font-bold text-xs sm:text-sm tracking-wider uppercase transition-all ${
                        pollVotes[activeMatch.id]?.userVoted === "away" ? "bg-primary-blue border-primary-blue text-white" : "bg-black/40 border-white/5 hover:border-white/10"
                      }`}
                    >
                      {activeMatch.awayTeam} Wins
                    </button>
                  </div>

                  {pollVotes[activeMatch.id] && (
                    <div className="space-y-2 pt-2 text-xs font-mono">
                      <div className="flex justify-between text-zinc-400">
                        <span>Konsensus Results:</span>
                        <span>{(pollVotes[activeMatch.id].homeVotes + pollVotes[activeMatch.id].drawVotes + pollVotes[activeMatch.id].awayVotes).toLocaleString()} total votes cast</span>
                      </div>
                      <div className="h-4 rounded-lg bg-zinc-950 flex overflow-hidden border border-white/5 text-[9px] font-bold text-center">
                        <div className="bg-blue-600 flex items-center justify-center transition-all py-1" style={{ width: `${(pollVotes[activeMatch.id].homeVotes / (pollVotes[activeMatch.id].homeVotes + pollVotes[activeMatch.id].drawVotes + pollVotes[activeMatch.id].awayVotes || 1)) * 100}%` }}>
                          H: {Math.round((pollVotes[activeMatch.id].homeVotes / (pollVotes[activeMatch.id].homeVotes + pollVotes[activeMatch.id].drawVotes + pollVotes[activeMatch.id].awayVotes || 1)) * 100)}%
                        </div>
                        <div className="bg-zinc-700 flex items-center justify-center transition-all py-1 border-x border-white/10" style={{ width: `${(pollVotes[activeMatch.id].drawVotes / (pollVotes[activeMatch.id].homeVotes + pollVotes[activeMatch.id].drawVotes + pollVotes[activeMatch.id].awayVotes || 1)) * 100}%` }}>
                          D: {Math.round((pollVotes[activeMatch.id].drawVotes / (pollVotes[activeMatch.id].homeVotes + pollVotes[activeMatch.id].drawVotes + pollVotes[activeMatch.id].awayVotes || 1)) * 100)}%
                        </div>
                        <div className="bg-emerald-600 flex items-center justify-center transition-all py-1" style={{ width: `${(pollVotes[activeMatch.id].awayVotes / (pollVotes[activeMatch.id].homeVotes + pollVotes[activeMatch.id].drawVotes + pollVotes[activeMatch.id].awayVotes || 1)) * 100}%` }}>
                          A: {Math.round((pollVotes[activeMatch.id].awayVotes / (pollVotes[activeMatch.id].homeVotes + pollVotes[activeMatch.id].drawVotes + pollVotes[activeMatch.id].awayVotes || 1)) * 100)}%
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

            </div>

            {/* RIGHT SIDEBAR: CHAT + OTHER LIVE FIXTURES LIST */}
            <div className="lg:col-span-4 flex flex-col gap-5">
              
              {/* GEMINI CHAT ANALYST PUNDIT */}
              <div className="bg-[#0b1329] border border-white/5 rounded-2xl flex flex-col overflow-hidden max-h-[500px] shadow-lg">
                <div className="bg-brand-dark p-4 flex items-center justify-between border-b border-white/5">
                  <div className="flex items-center gap-2">
                    <div className="bg-indigo-500/10 p-1.5 rounded-lg border border-indigo-500/20">
                      <Sparkles className="w-4.5 h-4.5 text-indigo-400 animate-pulse" />
                    </div>
                    <div>
                      <h4 className="font-bold text-sm tracking-wide">Gemini Pundit Core AI</h4>
                      <p className="text-[10px] text-zinc-400">Match Predictions & Form Coach</p>
                    </div>
                  </div>
                  <button 
                    id="btn-gemini-tactics"
                    onClick={handleGetPrediction}
                    disabled={generatingPrediction || !activeMatch}
                    className="text-[10px] font-bold bg-indigo-600 hover:bg-indigo-500 text-white px-2.5 py-1 rounded transition-all flex items-center gap-1 shrink-0 disabled:opacity-55"
                  >
                    {generatingPrediction ? "Calculating..." : "🔍 Predict Match"}
                  </button>
                </div>

                {/* Chat window body */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3 max-h-72 text-xs">
                  {chatMessages.map(msg => (
                    <div key={msg.id} className={`flex flex-col ${msg.sender === "user" ? "items-end" : "items-start"}`}>
                      <div className={`p-2 rounded-xl max-w-[85%] leading-relaxed ${
                        msg.sender === "user" ? "bg-primary-blue text-white" : "bg-zinc-900 border border-white/5 text-zinc-200"
                      }`} style={{ whiteSpace: "pre-line" }}>
                        {msg.text}
                      </div>
                      <span className="text-[9px] text-zinc-500 mt-1.5 font-mono px-1">{msg.timestamp}</span>
                    </div>
                  ))}
                  {loadingChat && (
                    <div className="flex items-center gap-2 text-zinc-400 font-mono text-[10px] p-2 bg-black/20 rounded-lg">
                      <div className="animate-spin rounded-full h-3.5 w-3.5 border-t-2 border-indigo-400"></div>
                      <span>Connecting Gemini soccer models...</span>
                    </div>
                  )}
                </div>

                {/* Chat direct submit */}
                <form onSubmit={handleSendChat} className="p-3 bg-brand-dark/60 border-t border-white/5 flex gap-2">
                  <input 
                    type="text"
                    value={inputMessage}
                    onChange={e => setInputMessage(e.target.value)}
                    placeholder="Ask Gemini: 'Predict madrid match'..."
                    className="flex-1 bg-black/40 border border-white/5 rounded-xl px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-indigo-500 transition-all"
                  />
                  <button type="submit" className="bg-indigo-600 hover:bg-indigo-500 text-white p-2 rounded-xl transition-all">
                    <Send className="w-4.5 h-4.5" />
                  </button>
                </form>
              </div>

              {/* LIVE CHAT FOR STREAM SPECTATORS */}
              {activeMatch && activeMatch.status === MatchStatus.LIVE && (
                <div className="bg-brand-dark border border-white/5 rounded-2xl flex flex-col overflow-hidden max-h-[350px]">
                  <div className="bg-zinc-950 p-3 flex justify-between items-center border-b border-white/5">
                    <span className="text-xs font-bold tracking-wider uppercase text-zinc-400">💬 Broadcast Chat Feed</span>
                    <span className="text-[9px] font-mono text-emerald-400">ONLINE SPECTATORS</span>
                  </div>

                  <div className="flex-1 overflow-y-auto p-3 space-y-2.5 max-h-48 text-xs font-sans">
                    {mockChats.map(item => (
                      <div key={item.id} className="p-2 rounded-lg bg-white/5 border border-white/5">
                        <div className="flex justify-between items-center mb-0.5">
                          <span className="font-bold text-[10.5px] text-indigo-400">{item.user}</span>
                          <span className={`text-[8px] px-1 rounded uppercase font-bold font-mono ${
                            item.sub === "VIP" ? "bg-amber-500/15 text-amber-300" :
                            item.sub === "Premium" ? "bg-emerald-500/15 text-emerald-300" :
                            "bg-zinc-800 text-zinc-400"
                          }`}>{item.sub}</span>
                        </div>
                        <p className="text-zinc-300">{item.text}</p>
                      </div>
                    ))}
                  </div>

                  <form onSubmit={handleSendMockChat} className="p-2 border-t border-white/5 bg-black/30 flex gap-2">
                    <input 
                      type="text"
                      value={newChatInput}
                      onChange={e => setNewChatInput(e.target.value)}
                      placeholder="Comment something live..."
                      className="flex-1 bg-black/40 border border-white/5 rounded-lg px-2.5 py-1.5 text-xs text-zinc-300"
                    />
                    <button type="submit" className="bg-primary-blue text-white px-3 py-1 rounded-lg text-xs font-semibold">
                      Send
                    </button>
                  </form>
                </div>
              )}

              {/* OTHER FIXTURES MONITORING CORE GRID */}
              <div className="bg-gradient-to-b from-brand-dark to-[#040817] p-4 rounded-xl border border-white/5 space-y-3">
                <div className="flex justify-between items-center gap-2">
                  <div className="flex items-center gap-2">
                    <h4 className="font-bold text-sm tracking-wide text-white font-display">🗓️ Live Match Feed</h4>
                    <span className="text-[9px] font-mono px-1.5 py-0.5 rounded font-bold uppercase bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                      {activeDataSource}
                    </span>
                  </div>
                  <button type="button" className="text-[10px] text-primary-blue underline cursor-pointer" onClick={() => handleManualRefetch()}>
                    {apiLoading ? "Syncing..." : "Refresh"}
                  </button>
                </div>

                {/* Quick API Source & Live-Only Controls */}
                <div className="flex flex-wrap items-center justify-between gap-1.5 bg-black/30 p-1.5 rounded-lg border border-white/5 text-[10px] font-mono">
                  <div className="flex flex-wrap gap-1">
                    {([
                      { id: "all", label: "All 3 APIs" },
                      { id: "espn", label: "ESPN" },
                      { id: "local", label: "SportMonks v3" },
                      { id: "api-football", label: "RapidAPI" },
                    ] as const).map((src) => (
                      <button
                        key={src.id}
                        type="button"
                        onClick={() => selectApiFeed(src.id)}
                        className={`px-2 py-1 rounded transition-all cursor-pointer ${
                          selectedApiFeed === src.id
                            ? "bg-primary-blue text-white font-bold"
                            : "text-zinc-400 hover:text-white hover:bg-white/5"
                        }`}
                      >
                        {src.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={toggleLiveOnlyFeed}
                    className={`px-2 py-1 rounded border transition-all cursor-pointer ${
                      liveOnlyFeed
                        ? "bg-red-500/20 text-red-300 border-red-500/40 font-bold"
                        : "bg-white/5 text-zinc-400 border-white/10 hover:text-white"
                    }`}
                  >
                    {liveOnlyFeed ? "● Live Only" : "All Today"}
                  </button>
                </div>

                <div className="space-y-3 max-h-[620px] overflow-y-auto pr-1">
                  {matches.length === 0 ? (
                    <div className="p-4 rounded-xl bg-black/40 border border-white/5 text-center text-xs text-zinc-400 space-y-2">
                      <p>
                        {apiLoading
                          ? "Fetching live events..."
                          : "No matching live events returned right now."}
                      </p>
                      {liveOnlyFeed && (
                        <button
                          type="button"
                          onClick={toggleLiveOnlyFeed}
                          className="text-primary-blue underline text-[11px] font-bold cursor-pointer"
                        >
                          Switch to All Today&apos;s Fixtures
                        </button>
                      )}
                    </div>
                  ) : (
                    matches.map((item) => (
                      <div 
                        key={item.id}
                        onClick={() => handleSelectMatch(item)}
                        className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                          activeMatch?.id === item.id ? "bg-primary-blue/10 border-primary-blue" : "bg-black/40 border-white/5 hover:border-white/10"
                        }`}
                      >
                        <div className="flex justify-between items-center text-[10px] font-mono mb-2 text-zinc-400 uppercase gap-2">
                          <span className="truncate">{item.league}</span>
                          {item.status === MatchStatus.LIVE ? (
                            <span className="text-red-400 bg-red-400/10 px-1.5 rounded flex items-center gap-1 font-bold animate-pulse shrink-0">
                              <span className="w-1.5 h-1.5 rounded-full bg-red-500"></span> LIVE {item.minute}'
                            </span>
                          ) : (
                            <span className="shrink-0">{item.date} · {item.time}</span>
                          )}
                        </div>

                        <div className="flex justify-between font-bold text-xs">
                          <span>{item.homeTeam}</span>
                          <span className="font-mono text-zinc-300">{item.homeScore}</span>
                        </div>
                        <div className="flex justify-between font-bold text-xs mt-1">
                          <span>{item.awayTeam}</span>
                          <span className="font-mono text-zinc-300">{item.awayScore}</span>
                        </div>

                        <div className="pt-2 mt-2 border-t border-white/5 flex justify-between items-center">
                          <span className="text-[10px] text-zinc-500 truncate max-w-[150px]">{item.dataSource || "API"} · {item.venue.split(",")[0]}</span>
                          <div className="flex items-center gap-1.5">
                            <button 
                              onClick={(e) => handleToggleSubscribe(e, item.id)}
                              title={subscribedMatchIds.includes(item.id) ? "Unsubscribe Alerts" : "Alert Me For Goals!"}
                              className={`p-1 rounded transition-all cursor-pointer ${
                                subscribedMatchIds.includes(item.id) ? "bg-indigo-500/20 text-indigo-400" : "bg-white/5 text-zinc-500 hover:text-white hover:bg-white/10"
                              }`}
                            >
                              {subscribedMatchIds.includes(item.id) ? (
                                <svg className="w-3 h-3 fill-current animate-bounce" viewBox="0 0 24 24"><path d="M12 22c1.1 0 2-.9 2-2h-4c0 1.1.89 2 2 2zm6-6v-5c0-3.07-1.64-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.63 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z"/></svg>
                              ) : (
                                <svg className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"/></svg>
                              )}
                            </button>
                            <span className="text-[10px] text-primary-blue bg-white/5 px-1.5 py-0.5 rounded font-bold uppercase tracking-wider">{item.streamProvider}</span>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

            </div>

          </div>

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
          <AdSMovieHub
            authToken={activeAuthToken}
            onOpenVip={() => setActiveTab("vip")}
            onBack={() => setActiveTab("stream")}
          />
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

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              
              {/* NEWS ARTICLES FEED */}
              <div className="lg:col-span-8 space-y-4">
                {news.map(art => (
                  <div 
                    key={art.id} 
                    className={`p-4 rounded-2xl border transition-all text-left flex flex-col md:flex-row gap-4 items-start cursor-pointer ${
                      selectedNews?.id === art.id ? "bg-white/5 border-primary-blue" : "bg-black/30 border-white/5 hover:border-white/10"
                    }`}
                    onClick={() => setSelectedNews(art)}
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

            <VipGovernanceHub
              authToken={activeAuthToken}
              currentUser={currentUser}
              onRequireAuth={() => {
                setAuthError(null);
                setAuthModalOpen(true);
              }}
              onUserUpdated={(patch) => setCurrentUser((prev) => ({ ...prev, ...patch }))}
              onNotify={(msg) => {
                setSuccessToast(msg);
                setTimeout(() => setSuccessToast(null), 5000);
              }}
            />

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

        {/* ---------------- 7. TAB: LIVE SOCCER TV &STREAM SCHEDULES (SEARCH GROUNDING) ---------------- */}
        {activeTab === "schedules" && (
          <div className="space-y-6">
            
            {/* HERO INTRODUCTION PANEL */}
            <div className="bg-gradient-to-br from-[#10192e] to-brand-dark p-6 rounded-2xl border border-primary-blue/20 flex flex-col md:flex-row md:items-center justify-between gap-6 shadow-2xl">
              <div className="space-y-2 max-w-2xl">
                <span className="text-secondary-green font-mono text-[10px] px-2.5 py-1 bg-secondary-green/10 border border-secondary-green/20 rounded-full font-bold inline-flex items-center gap-1.5 uppercase tracking-wider">
                  <span className="w-1.5 h-1.5 rounded-full bg-secondary-green animate-ping"></span>
                  Grounded live search feeds
                </span>
                <h3 className="text-xl sm:text-2xl font-bold font-display tracking-tight text-white flex items-center gap-2">
                  📡 Live Soccer Broadcasts & TV Guides
                </h3>
                <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
                  Real-time direct schedules from <span className="text-white hover:underline cursor-pointer">LiveSoccerTV.com</span> & top global providers. Simply query any league, match, or channel. Powered by <b>Gemini Search Grounding</b>.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                <span className="text-[10px] font-mono bg-white/5 text-zinc-400 border border-white/10 px-2 py-1 rounded">
                  FuboTV, ESPN+, beIN
                </span>
                <span className="text-[10px] font-mono bg-white/5 text-zinc-400 border border-white/10 px-2 py-1 rounded">
                  UK BBC/ITVX, SBS Demand
                </span>
                <span className="text-[10px] font-mono bg-white/5 text-zinc-400 border border-white/10 px-2 py-1 rounded">
                  Tubi, Pluto, FIFA+
                </span>
              </div>
            </div>

            {/* QUICK PRE-FILTERS CAROUSEL */}
            <div className="space-y-2">
              <h4 className="text-xs font-mono text-zinc-400 uppercase tracking-wider">⚡ QUICK PLATFORM PRE-FILTERS:</h4>
              <div className="flex flex-wrap gap-2.5">
                {[
                  { name: "LiveSoccerTV", icon: "🌐", query: "Main live football match schedules playing today globally from LiveSoccerTV.com" },
                  { name: "FuboTV Streams", icon: "🖥️", query: "Matches broadcasting on FuboTV FS1 beIN Sports today and free trial guides" },
                  { name: "ESPN+ / Peacock", icon: "⚽", query: "Premier League on Peacock and La Liga/Bundesliga on ESPN+ schedules today" },
                  { name: "Paramount+", icon: "🏆", query: "UEFA Champions League and Serie A schedules on Paramount+ streams" },
                  { name: "DAZN global", icon: "🌍", query: "DAZN global soccer league live streams schedules for today" },
                  { name: "Tubi & Pluto TV (Free)", icon: "🆓", query: "Free legal live soccer matches and highlights on Tubi and Pluto TV" },
                  { name: "BBC iPlayer / ITVX", icon: "🇬🇧", query: "ITVX and BBC iPlayer UK free soccer streams and match highlights schedules" },
                  { name: "SBS on Demand (AU)", icon: "🇦🇺", query: "SBS on Demand Australia free legal football streams schedules today" },
                  { name: "FIFA+ Originals", icon: "➕", query: "Free live matches, highlights, and documentaries playing on FIFA+ stream portal" },
                  { name: "VPN Access Guide", icon: "🔒", query: "vpnoverview.com recommended sports VPN tips for geo-restricted broadcasting nodes" }
                ].map((item, idx) => (
                  <button
                    key={idx}
                    id={`btn-schedule-filter-${idx}`}
                    onClick={() => {
                      setSchedulesSearchQuery(item.query);
                      fetchSoccerSchedules(item.query);
                    }}
                    className="px-3 py-1.5 bg-black/40 hover:bg-neutral-800 text-zinc-300 hover:text-white rounded-xl text-xs border border-white/5 hover:border-white/15 transition-all flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>{item.icon}</span> {item.name}
                  </button>
                ))}
              </div>
            </div>

            {/* SEARCH AND CONTROL ROW */}
            <div className="bg-brand-dark p-4 rounded-2xl border border-white/5 flex flex-col sm:flex-row gap-3 shadow-lg">
              <input
                id="inp-schedule-search"
                type="text"
                placeholder="Search live fixtures (e.g. 'Premier League today', 'World Cup FOX FS1', 'BBC iPlayer free matches')..."
                value={schedulesSearchQuery}
                aria-label="Search schedules"
                onChange={(e) => setSchedulesSearchQuery(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") fetchSoccerSchedules(schedulesSearchQuery); }}
                className="flex-1 bg-black/40 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-secondary-green transition-all placeholder:text-zinc-500 font-sans"
              />
              <button
                id="btn-schedule-submit"
                onClick={() => fetchSoccerSchedules(schedulesSearchQuery)}
                disabled={schedulesLoading}
                className="bg-primary-blue hover:bg-primary-blue/90 text-white font-bold px-6 py-2.5 rounded-xl text-xs transition-all tracking-wider font-mono hover:scale-102 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shrink-0"
              >
                {schedulesLoading ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                    Synthesizing...
                  </>
                ) : (
                  <>🔍 Search Live Guides</>
                )}
              </button>
            </div>

            {/* RESULTS SCREEN */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              
              {/* PRIMARY GENERATED RESULT AND SUMMARY CARD */}
              <div className="lg:col-span-8 bg-brand-dark rounded-2xl border border-white/5 p-5 md:p-6 shadow-xl space-y-4">
                <div className="flex justify-between items-center border-b border-white/5 pb-3">
                  <h4 className="text-sm font-mono font-bold uppercase tracking-wider text-secondary-green flex items-center gap-1.5">
                    📢 REAL-TIME STREAM PREVIEW RESULTS
                  </h4>
                  {schedulesLoading && (
                    <span className="text-[10px] font-mono bg-secondary-green/10 text-secondary-green px-2 py-0.5 rounded animate-pulse font-bold">
                      GROUNDING ACTIVE
                    </span>
                  )}
                </div>

                {schedulesLoading ? (
                  <div className="space-y-4 py-4 select-none">
                    <div className="flex items-center gap-3 bg-white/5 p-3 rounded-xl border border-white/5 text-xs text-zinc-400 font-mono">
                      <span className="w-2.5 h-2.5 rounded-full bg-secondary-green animate-ping shrink-0" />
                      <div>
                        <p className="font-bold text-white uppercase tracking-wider">Connecting with livesoccertv.com indices...</p>
                        <p className="text-[10px] text-zinc-500">Retrieving real-time official broadcasters & satellite channels feeds.</p>
                      </div>
                    </div>
                    
                    <div className="space-y-2.5 animate-pulse">
                      <div className="h-4 bg-white/10 rounded-full w-3/4"></div>
                      <div className="h-3.5 bg-white/5 rounded-full w-5/6"></div>
                      <div className="h-3.5 bg-white/5 rounded-full w-full"></div>
                      <div className="h-3.5 bg-white/5 rounded-full w-4/5"></div>
                      <div className="h-4 bg-white/10 rounded-full w-1/2 mt-6"></div>
                      <div className="h-3.5 bg-white/5 rounded-full w-11/12"></div>
                      <div className="h-3.5 bg-white/5 rounded-full w-5/6"></div>
                    </div>
                  </div>
                ) : schedulesResult ? (
                  <div className="prose prose-invert max-w-none">
                    {(() => {
                      const lines = schedulesResult.split("\n");
                      return (
                        <div className="space-y-4 text-zinc-300 font-sans text-xs sm:text-sm leading-relaxed text-left">
                          {lines.map((line, idx) => {
                            if (line.startsWith("### ")) {
                              return (
                                <h4 key={idx} className="text-sm font-bold text-white font-display border-b border-white/5 pb-1.5 mt-6 flex items-center gap-2">
                                  ⚽ {line.substring(4)}
                                </h4>
                              );
                            }
                            if (line.startsWith("## ")) {
                              return (
                                <h4 key={idx} className="text-base font-bold text-secondary-green font-display border-b border-white/10 pb-2 mt-8 flex items-center gap-2">
                                  📡 {line.substring(3)}
                                </h4>
                              );
                            }
                            if (line.startsWith("* ") || line.startsWith("- ")) {
                              const content = line.substring(2);
                              const parts = content.split("**");
                              return (
                                <div key={idx} className="flex items-start gap-2 pl-3 py-1 bg-black/10 rounded-lg hover:bg-black/20 transition-all border border-white/[0.02] my-1">
                                  <span className="text-primary-blue mt-1 shrink-0">•</span>
                                  <p className="flex-1">
                                    {parts.map((p, pIdx) => (pIdx % 2 === 1 ? <strong key={pIdx} className="text-white font-semibold">{p}</strong> : p))}
                                  </p>
                                </div>
                              );
                            }
                            if (line.trim() === "") return <div key={idx} className="h-2" />;
                            
                            const parts = line.split("**");
                            return (
                              <p key={idx} className="py-0.5">
                                {parts.map((p, pIdx) => (pIdx % 2 === 1 ? <strong key={pIdx} className="text-white font-semibold">{p}</strong> : p))}
                              </p>
                            );
                          })}
                        </div>
                      );
                    })()}
                  </div>
                ) : (
                  <div className="text-center py-12 text-zinc-500 space-y-3">
                    <span className="text-4xl block font-sans">📺</span>
                    <p className="text-sm">Click any Platform Pre-filter above or write a search term to load schedule details in real-time!</p>
                  </div>
                )}
              </div>

              {/* CITATION SOURCES AND SECURITY COMPLIANCE SIDEBAR */}
              <div className="lg:col-span-4 space-y-5 select-none">
                
                {/* DYNAMIC GROUNDED WEB REFRESH CITATIONS */}
                <div className="bg-brand-dark p-4 rounded-2xl border border-white/10 space-y-3 shadow-xl text-left">
                  <h5 className="text-xs font-mono font-bold text-white uppercase tracking-wider border-b border-white/5 pb-2">
                    🔗 Grounded Verification Sources
                  </h5>
                  
                  {schedulesChunks.length > 0 ? (
                    <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1 scrollbar-thin">
                      {schedulesChunks.map((chunk, cIdx) => (
                        <a
                          key={cIdx}
                          href={chunk.web.uri}
                          target="_blank"
                          rel="noreferrer"
                          className="block p-2 text-left bg-black/30 border border-white/5 hover:border-primary-blue/30 rounded-xl transition-all group cursor-pointer"
                        >
                          <p className="text-[11px] font-bold text-zinc-300 group-hover:text-primary-blue truncate">{chunk.web.title}</p>
                          <p className="text-[9px] text-zinc-500 truncate mt-0.5 font-mono">{chunk.web.uri}</p>
                        </a>
                      ))}
                    </div>
                  ) : (
                    <div className="py-6 text-center text-[11px] text-zinc-500">
                      No active citations loaded. Search schedules to verify against live indices.
                    </div>
                  )}
                </div>

                {/* ADSLIVETV STREAM SECURITY COMPLIANCE RULES PANEL */}
                <div className="bg-brand-dark p-5 rounded-2xl border border-white/5 space-y-3 text-left shadow-lg text-xs leading-relaxed text-zinc-300">
                  <h5 className="text-xs font-mono font-bold text-white uppercase tracking-wider flex items-center gap-1 border-b border-white/5 pb-2">
                    🛡️ LEGAL BROADCAST POLICY
                  </h5>
                  <p className="text-[11px] text-zinc-400">
                    AdSLiveTv strictly catalogs and indexes <b>official copyrighted TV schedules</b>. We do not host, link to, or encourage unauthorized, rogue streaming mirrors.
                  </p>
                  <p className="text-[11px] text-zinc-400">
                    All linked sites (such as FuboTV, Peacock, Paramount+, and DAZN) constitute fully registered streaming partners obeying national and domestic distribution codes.
                  </p>
                  <div className="bg-teal-950/20 border border-teal-500/20 p-2.5 rounded text-[10px] text-teal-400 font-mono">
                    💡 <b>Tip</b>: Accessing free regional sites like UK's BBC iPlayer when travelling is secure via high-speed geo-unblocking as documented on vpnoverview.com.
                  </div>
                </div>

              </div>

            </div>

          </div>
        )}

      </main>

      {/* FOOTER METRICS INFO */}
      <footer className="bg-brand-dark border-t border-white/5 mt-auto py-8 px-4 text-center text-xs text-zinc-400">
        <div className="max-w-[1600px] mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="text-left space-y-1">
            <span className="text-base font-bold text-white font-display">AdSLiveTv Sports Broadcast Corp</span>
            <p className="text-[11px] text-zinc-500">Complying with copyright, feed distribution, and standard streaming credentials rules.</p>
          </div>
          <div className="flex flex-wrap justify-center gap-4 text-[11px] font-mono text-zinc-500">
            <span className="hover:text-white cursor-pointer" onClick={() => setActiveTab("stream")}>Interactive Streaming Feed</span>
            <span>•</span>
            <span className="hover:text-yellow-400 cursor-pointer" onClick={() => setActiveTab("wc")}>🎬 AdSMovieHub</span>
            <span>•</span>
            <a
              href="/marketplace"
              onClick={(e) => {
                e.preventDefault();
                navigateToPath("/marketplace");
              }}
              className="hover:text-emerald-300 text-emerald-400/90 inline-flex items-center gap-1"
            >
              🛍️ Deals &amp; Sellers
            </a>
            <span>•</span>
            <a
              href="/operations"
              onClick={(e) => {
                e.preventDefault();
                navigateToPath("/operations");
              }}
              className="hover:text-yellow-400 text-yellow-400/80 inline-flex items-center gap-1"
            >
              🏪 Operations Portal (POS · Agent)
            </a>
            <span>•</span>
            <a
              href="/admin"
              onClick={(e) => {
                e.preventDefault();
                navigateToPath("/admin");
              }}
              className="hover:text-white inline-flex items-center gap-1"
            >
              🛡️ Admin Control Center
            </a>
          </div>
        </div>
      </footer>

      {/* ---------------- REAL USER LOGIN / REGISTRATION MODAL ---------------- */}
      {authModalOpen && (
        <div id="auth-modal" className="fixed inset-0 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-brand-dark p-6 rounded-2xl border border-white/10 w-full max-w-sm space-y-4">
            <div className="flex justify-between items-center">
              <h4 className="font-bold text-lg font-display">
                {authMode === "login" ? "Sign In to AdSLiveTv" : "Create AdSLiveTv Account"}
              </h4>
              <button onClick={() => setAuthModalOpen(false)} className="text-zinc-400 hover:text-white font-bold text-sm">✕</button>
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
          <div className="bg-brand-dark p-6 rounded-2xl border border-white/10 w-full max-w-md space-y-4">
            <div className="flex justify-between items-center pb-2 border-b border-white/5">
              <div>
                <h4 className="font-bold text-base font-display">AdSLiveTv Secure Checkout</h4>
                <p className="text-[11px] text-zinc-400">Synchronized upgrade for: <b>{checkoutPlan}</b> Plan</p>
              </div>
              <button onClick={() => setCheckoutModalOpen(false)} className="text-zinc-400 hover:text-white font-bold text-sm cursor-pointer">✕</button>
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
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-indigo-600 border border-white/20 px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2 mb-4 animate-bounce text-xs font-sans font-bold text-white transition-all duration-300">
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
        }}
      />
    </div>
  );
}
