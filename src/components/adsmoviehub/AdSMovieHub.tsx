import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Play,
  Download,
  Bookmark,
  BookmarkCheck,
  RefreshCw,
  Search,
  Film,
  Tv,
  HardDriveDownload,
  Library,
  Trophy,
  Star,
  Clock,
  Lock,
  CheckCircle2,
  AlertCircle,
  Trash2,
  ArrowLeft,
  SlidersHorizontal,
  Wallet,
  Gift,
} from "lucide-react";
import { MovieDirectStreamChannel, MovieHubBootstrap, MovieTitle, MovieTitleType } from "./types";
import { MovieCinemaPlayer } from "./MovieCinemaPlayer";
import { MovieDirectStreamPlayer } from "./MovieDirectStreamPlayer";
import { CINEMA_POSTER_ASSETS, resolvePosterSrc } from "./posterAssets";
import { ConnectedWalletBonusModal } from "../adsgamon/ConnectedWalletBonusModal";
import type { WalletModalTab } from "../adsgamon/WalletBonusModal";

interface AdSMovieHubProps {
  authToken?: string | null;
  userId?: string;
  syncTrigger?: number;
  onOpenVip?: () => void;
  onBack?: () => void;
  onRequireKycPopup?: () => void;
}

type HubSection = "DISCOVER" | "DOWNLOADS" | "LIBRARY" | "CREATORS";
type SourceFilter =
  | "ALL"
  | "FULL_MOVIES"
  | "ARCHIVE_ORG"
  | "YOUTUBE_FULL"
  | "TMDB"
  | "ITUNES"
  | "TVMAZE"
  | "OMDB"
  | "STUDIO_ORIGINAL";

export const AdSMovieHub: React.FC<AdSMovieHubProps> = ({
  authToken,
  userId,
  syncTrigger = 0,
  onOpenVip,
  onBack,
  onRequireKycPopup,
}) => {
  const [data, setData] = useState<MovieHubBootstrap | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [section, setSection] = useState<HubSection>("DISCOVER");
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("ALL");
  const [eventFilter, setEventFilter] = useState<string>("ALL");
  const [typeFilter, setTypeFilter] = useState<"ALL" | MovieTitleType>("ALL");
  const [genreFilter, setGenreFilter] = useState<string>("ALL");
  const [priceFilter, setPriceFilter] = useState<"ALL" | "FREE" | "PREMIUM">("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [searchingExternal, setSearchingExternal] = useState<boolean>(false);
  const [activeChannelId, setActiveChannelId] = useState<string>("ALL");
  const [directStreamTitleId, setDirectStreamTitleId] = useState<string | null>(null);
  const [activePlayerTitle, setActivePlayerTitle] = useState<MovieTitle | null>(null);
  const [playerInitPos, setPlayerInitPos] = useState<number>(0);
  const [playerInitEpId, setPlayerInitEpId] = useState<string | null>(null);
  const [walletModalOpen, setWalletModalOpen] = useState<boolean>(false);
  const [walletModalTab, setWalletModalTab] = useState<WalletModalTab>("DEPOSIT");
  const [toast, setToast] = useState<{ type: "ok" | "err"; msg: string } | null>(null);
  const autoSyncedOnceRef = React.useRef<boolean>(false);

  const openWalletModal = useCallback((tab: WalletModalTab = "DEPOSIT") => {
    setWalletModalTab(tab);
    setWalletModalOpen(true);
  }, []);

  const notify = useCallback((type: "ok" | "err", msg: string) => {
    setToast({ type, msg });
    setTimeout(() => {
      setToast((prev) => (prev?.msg === msg ? null : prev));
    }, 4500);
  }, []);

  const apiHeaders = useCallback(
    () => ({
      "Content-Type": "application/json",
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    }),
    [authToken]
  );

  const fetchBootstrap = useCallback(async () => {
    try {
      const qs = userId ? `?userId=${encodeURIComponent(userId)}` : "";
      const res = await fetch(`/api/moviehub/bootstrap${qs}`, {
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
      });
      if (!res.ok) throw new Error("Failed to load AdSMovieHub catalog");
      const json: MovieHubBootstrap = await res.json();
      setData(json);
      setActivePlayerTitle((prev) =>
        prev ? json.catalog.find((t) => t.id === prev.id) || prev : null
      );

      const apiCount = json.catalog.filter((t) => t.sourceProvider !== "STUDIO_ORIGINAL").length;
      const hasFullMovies = json.catalog.some(
        (t) => t.isFullMovie || t.sourceProvider === "ARCHIVE_ORG" || t.sourceProvider === "YOUTUBE_FULL"
      );
      const hasEvents = Array.isArray(json.liveEvents) && json.liveEvents.length > 0;
      if ((apiCount < 4 || !hasFullMovies || !hasEvents) && !autoSyncedOnceRef.current) {
        autoSyncedOnceRef.current = true;
        fetch("/api/moviehub/sync", {
          method: "POST",
          headers: apiHeaders(),
          body: JSON.stringify({ force: true }),
        })
          .then((r) =>
            r.ok
              ? fetch(`/api/moviehub/bootstrap${qs}`, {
                  headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
                })
              : null
          )
          .then((r) => (r && r.ok ? r.json() : null))
          .then((fresh: MovieHubBootstrap | null) => {
            if (fresh) setData(fresh);
          })
          .catch(() => {});
      }
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Failed to load AdSMovieHub");
    } finally {
      setLoading(false);
    }
  }, [apiHeaders, authToken, userId, notify]);

  useEffect(() => {
    fetchBootstrap();
  }, [fetchBootstrap]);

  useEffect(() => {
    if (syncTrigger > 0) {
      void fetchBootstrap();
    }
  }, [syncTrigger, fetchBootstrap]);

  const directChannels = useMemo<MovieDirectStreamChannel[]>(() => {
    if (!data) return [];
    if (Array.isArray(data.directChannels) && data.directChannels.length > 0) {
      return data.directChannels;
    }
    const defs = [
      { id: "ALL", apiCode: "ALL_LIVE_APIS", name: "All Live Cinema APIs", shortName: "All Channels", description: "Continuous 24/7 Multi-API Cinema Stream", quality: "4K / 1080p" },
      { id: "ARCHIVE_ORG", apiCode: "ARCHIVE_ORG_FULL_MOVIES", name: "Archive Full Movies", shortName: "Full Movies", description: "Complete feature films streaming end-to-end", quality: "1080p Full Film" },
      { id: "TMDB", apiCode: "TMDB", name: "TMDB Box Office Live", shortName: "TMDB Premieres", description: "Now playing premieres & series", quality: "4K UHD" },
      { id: "ITUNES", apiCode: "ITUNES_TOP_CHARTS", name: "iTunes Top Charts", shortName: "iTunes Charts", description: "Apple Top Movies chart releases", quality: "1080p Direct" },
      { id: "TVMAZE", apiCode: "TVMAZE_LIVE", name: "TVMaze Live TV", shortName: "TVMaze Live", description: "Live airing television broadcasts", quality: "1080p HD" },
      { id: "OMDB", apiCode: "OMDB", name: "OMDb Verified Cinema", shortName: "OMDb Classics", description: "IMDb-verified cinema classics", quality: "4K / HD" },
    ];
    return defs.map((ch) => {
      const list = data.catalog.filter((t) => {
        const p = String(t.sourceProvider || "").toUpperCase();
        if (ch.id === "ALL") return p !== "STUDIO_ORIGINAL";
        if (ch.id === "ARCHIVE_ORG") return Boolean(t.isFullMovie || p.includes("ARCHIVE_ORG") || p.includes("YOUTUBE_FULL"));
        return p.includes(ch.id);
      });
      const fallback = list.length > 0 ? list : data.catalog.slice(0, 8);
      return {
        ...ch,
        status: list.length > 0 ? "ON AIR" : "STANDBY",
        count: list.length,
        titleIds: fallback.slice(0, 18).map((item) => item.id),
        nowPlayingTitleId: fallback[0]?.id || null,
      };
    });
  }, [data]);

  const allGenres = useMemo(() => {
    if (!data) return [];
    const set = new Set<string>();
    data.catalog.forEach((t) => t.genre.forEach((g) => set.add(g)));
    return Array.from(set).sort();
  }, [data]);

  const providerCounts = useMemo(() => {
    if (!data) {
      return {
        ALL: 0,
        FULL_MOVIES: 0,
        ARCHIVE_ORG: 0,
        YOUTUBE_FULL: 0,
        TMDB: 0,
        ITUNES: 0,
        TVMAZE: 0,
        OMDB: 0,
        STUDIO_ORIGINAL: 0,
      };
    }
    const counts = {
      ALL: data.catalog.length,
      FULL_MOVIES: 0,
      ARCHIVE_ORG: 0,
      YOUTUBE_FULL: 0,
      TMDB: 0,
      ITUNES: 0,
      TVMAZE: 0,
      OMDB: 0,
      STUDIO_ORIGINAL: 0,
    };
    for (const item of data.catalog) {
      const p = String(item.sourceProvider || "").toUpperCase();
      if (item.isFullMovie || p === "ARCHIVE_ORG" || p === "YOUTUBE_FULL") counts.FULL_MOVIES += 1;
      if (p === "STUDIO_ORIGINAL") counts.STUDIO_ORIGINAL += 1;
      if (p.includes("ARCHIVE_ORG")) counts.ARCHIVE_ORG += 1;
      if (p.includes("YOUTUBE_FULL")) counts.YOUTUBE_FULL += 1;
      if (p.includes("TMDB")) counts.TMDB += 1;
      if (p.includes("ITUNES")) counts.ITUNES += 1;
      if (p.includes("TVMAZE")) counts.TVMAZE += 1;
      if (p.includes("OMDB")) counts.OMDB += 1;
    }
    return counts;
  }, [data]);

  const apiFullMovies = useMemo(() => {
    if (!data) return [];
    return data.catalog
      .filter((t) => t.isFullMovie || t.sourceProvider === "ARCHIVE_ORG" || t.sourceProvider === "YOUTUBE_FULL")
      .slice(0, 14);
  }, [data]);

  const apiNowPlayingMovies = useMemo(() => {
    if (!data) return [];
    return data.catalog
      .filter(
        (t) =>
          t.sourceProvider !== "STUDIO_ORIGINAL" &&
          t.type === "MOVIE" &&
          !t.isFullMovie &&
          t.sourceProvider !== "ARCHIVE_ORG" &&
          t.sourceProvider !== "YOUTUBE_FULL"
      )
      .slice(0, 10);
  }, [data]);

  const apiTrendingSeries = useMemo(() => {
    if (!data) return [];
    return data.catalog
      .filter((t) => t.sourceProvider !== "STUDIO_ORIGINAL" && t.type === "SERIES")
      .slice(0, 10);
  }, [data]);

  const filteredCatalog = useMemo(() => {
    if (!data) return [];
    return data.catalog.filter((t) => {
      if (sourceFilter !== "ALL") {
        const prov = String(t.sourceProvider || "").toUpperCase();
        if (sourceFilter === "FULL_MOVIES") {
          if (!t.isFullMovie && prov !== "ARCHIVE_ORG" && prov !== "YOUTUBE_FULL") return false;
        } else if (sourceFilter === "STUDIO_ORIGINAL") {
          if (prov !== "STUDIO_ORIGINAL") return false;
        } else if (!prov.includes(sourceFilter)) {
          return false;
        }
      }
      if (typeFilter !== "ALL" && t.type !== typeFilter) return false;
      if (genreFilter !== "ALL" && !t.genre.includes(genreFilter)) return false;
      if (priceFilter === "FREE" && t.priceTier !== "FREE" && t.priceTier !== "AVOD") return false;
      if (priceFilter === "PREMIUM" && (t.priceTier === "FREE" || t.priceTier === "AVOD")) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${t.title} ${t.tagline} ${t.genre.join(" ")} ${t.creatorName} ${t.sourceProvider}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, sourceFilter, typeFilter, genreFilter, priceFilter, searchQuery]);

  const continueWatchingItems = useMemo(() => {
    if (!data) return [];
    return data.continueWatching
      .map((wp) => {
        const title = data.catalog.find((t) => t.id === wp.titleId);
        return title ? { wp, title } : null;
      })
      .filter((x): x is { wp: typeof data.continueWatching[number]; title: MovieTitle } => x !== null);
  }, [data]);

  const totalStorageMb = useMemo(() => {
    if (!data) return 0;
    return data.downloads.reduce((acc, d) => acc + Number(d.fileSizeMb || 0), 0);
  }, [data]);

  const filteredLiveEvents = useMemo(() => {
    const evts = data?.liveEvents || [];
    if (eventFilter === "ALL") return evts;
    return evts.filter((e) => e.eventType === eventFilter || (eventFilter === "TV_AIRING_TODAY" && e.eventType === "TV_ON_AIR"));
  }, [data?.liveEvents, eventFilter]);

  const handleSyncRealtime = async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/moviehub/sync", {
        method: "POST",
        headers: apiHeaders(),
        body: JSON.stringify({ force: true }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Sync failed");
      notify(
        "ok",
        `Live API Synced (${json.provider}): ${json.liveEventsCount ?? 0} live events · ${json.totalCatalog} titles active.`
      );
      await fetchBootstrap();
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Sync failed");
    } finally {
      setSyncing(false);
    }
  };

  const handleExternalSearch = async () => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      notify("err", "Type at least 2 characters to search global movie & series APIs.");
      return;
    }
    setSearchingExternal(true);
    try {
      const qs = new URLSearchParams({ q, ...(userId ? { userId } : {}) });
      const res = await fetch(`/api/moviehub/search-external?${qs.toString()}`, {
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Global search failed");
      const providers = Array.isArray(json.providersUsed) && json.providersUsed.length > 0
        ? json.providersUsed.join(" + ")
        : "Global APIs";
      notify("ok", `Found ${json.results?.length || 0} matching title(s) via ${providers}.`);
      await fetchBootstrap();
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Global API search failed");
    } finally {
      setSearchingExternal(false);
    }
  };

  const handleOpenPlayer = (title: MovieTitle, posSec = 0, epId: string | null = null) => {
    setDirectStreamTitleId(title.id);
    setPlayerInitPos(posSec);
    setPlayerInitEpId(epId);
    setActivePlayerTitle(title);
  };

  const handlePlayInDirectStream = useCallback((title: MovieTitle) => {
    setDirectStreamTitleId(title.id);
    const prov = String(title.sourceProvider || "").toUpperCase();
    if (title.isFullMovie || prov.includes("ARCHIVE_ORG") || prov.includes("YOUTUBE_FULL")) {
      setActiveChannelId("ARCHIVE_ORG");
    } else if (prov.includes("TVMAZE")) {
      setActiveChannelId("TVMAZE");
    } else if (prov.includes("ITUNES")) {
      setActiveChannelId("ITUNES");
    } else if (prov.includes("OMDB")) {
      setActiveChannelId("OMDB");
    } else if (prov.includes("TMDB")) {
      setActiveChannelId("TMDB");
    } else {
      setActiveChannelId("ALL");
    }
    const el = document.getElementById("adsmoviehub-direct-stream");
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  const handleSelectDirectChannel = useCallback(
    (channelId: string) => {
      setActiveChannelId(channelId);
      const ch = directChannels.find((c) => c.id === channelId);
      if (ch?.nowPlayingTitleId) {
        setDirectStreamTitleId(ch.nowPlayingTitleId);
      }
      if (channelId === "ALL") {
        setSourceFilter("ALL");
      } else if (channelId === "ARCHIVE_ORG") {
        setSourceFilter("FULL_MOVIES");
      } else if (channelId === "TMDB" || channelId === "ITUNES" || channelId === "TVMAZE" || channelId === "OMDB") {
        setSourceFilter(channelId);
      }
    },
    [directChannels]
  );

  const handlePurchase = async (
    titleId: string,
    purchaseType: "RENT" | "BUY",
    paymentBucket: "MAIN" | "BONUS" | "ADSCOIN"
  ) => {
    const res = await fetch("/api/moviehub/purchase", {
      method: "POST",
      headers: apiHeaders(),
      body: JSON.stringify({ titleId, purchaseType, paymentBucket, userId }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify("err", json.error || "Purchase failed");
      return;
    }
    notify(
      "ok",
      `${purchaseType === "BUY" ? "Owned permanently" : "48h Rental unlocked"}: ${json.purchase.titleName}`
    );
    await fetchBootstrap();
  };

  const handleQueueDownload = async (
    titleId: string,
    episodeId: string | null,
    quality: string
  ) => {
    const res = await fetch("/api/moviehub/download/queue", {
      method: "POST",
      headers: apiHeaders(),
      body: JSON.stringify({ titleId, episodeId, quality, userId }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify("err", json.error || "Download blocked");
      return;
    }
    notify("ok", `Saved to MovieBox Offline Hub: ${json.download.titleName} (${json.download.quality})`);
    await fetchBootstrap();
  };

  const handleDeleteDownload = async (id: string) => {
    const qs = userId ? `?userId=${encodeURIComponent(userId)}` : "";
    const res = await fetch(`/api/moviehub/download/${id}${qs}`, {
      method: "DELETE",
      headers: apiHeaders(),
    });
    if (res.ok) {
      notify("ok", "Offline package removed from device storage.");
      await fetchBootstrap();
    }
  };

  const handleSaveDownloadManifest = async (dl: { id: string; titleName: string }) => {
    try {
      const qs = userId ? `?userId=${encodeURIComponent(userId)}` : "";
      const res = await fetch(`/api/moviehub/download/${dl.id}/manifest${qs}`, {
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Unable to export offline package");
      }
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const safeName = dl.titleName.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || "moviehub_package";
      const anchor = document.createElement("a");
      anchor.href = objUrl;
      anchor.download = `${safeName}.adsmoviehub.json`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      setTimeout(() => URL.revokeObjectURL(objUrl), 2500);
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Offline package export failed");
    }
  };

  const handleToggleWatchlist = async (titleId: string) => {
    const res = await fetch("/api/moviehub/watchlist/toggle", {
      method: "POST",
      headers: apiHeaders(),
      body: JSON.stringify({ titleId, userId }),
    });
    const json = await res.json();
    if (res.ok) {
      notify("ok", json.added ? "Added to My List" : "Removed from My List");
      await fetchBootstrap();
    }
  };

  const handleReact = async (titleId: string, reaction: "LIKE" | "DISLIKE") => {
    const res = await fetch(`/api/moviehub/titles/${titleId}/react`, {
      method: "POST",
      headers: apiHeaders(),
      body: JSON.stringify({ reaction, userId }),
    });
    if (res.ok) await fetchBootstrap();
  };

  const handleSaveProgress = useCallback(
    (titleId: string, episodeId: string | null, positionSec: number, durationSec: number, isNewPlay: boolean) => {
      fetch("/api/moviehub/progress", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({ titleId, episodeId, positionSec, durationSec, isNewPlay, userId }),
      }).catch(() => {});
    },
    [authToken, userId]
  );

  const handlePostComment = async (
    titleId: string,
    text: string,
    timestampSec: number,
    isWatchParty: boolean
  ) => {
    const res = await fetch(`/api/moviehub/titles/${titleId}/comment`, {
      method: "POST",
      headers: apiHeaders(),
      body: JSON.stringify({ text, timestampSec, isWatchParty, userId }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify("err", json.error || "Failed to post");
      return;
    }
    notify("ok", "Comment posted to Watch Party feed.");
    await fetchBootstrap();
  };

  const handleSendTip = async (
    titleId: string,
    amountNgn: number,
    message: string,
    timestampSec: number
  ) => {
    const res = await fetch(`/api/moviehub/titles/${titleId}/tip`, {
      method: "POST",
      headers: apiHeaders(),
      body: JSON.stringify({ amountNgn, message, timestampSec, userId }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify("err", json.error || "Tip failed");
      return;
    }
    notify("ok", `SuperChat Tip of ₦${amountNgn.toLocaleString()} credited to creator!`);
    await fetchBootstrap();
  };

  const handleReportTitle = async (titleId: string, reason: string, detail: string) => {
    const res = await fetch(`/api/moviehub/titles/${titleId}/report`, {
      method: "POST",
      headers: apiHeaders(),
      body: JSON.stringify({ reason, detail, userId }),
    });
    if (res.ok) {
      notify("ok", "Flag submitted to Admin Media & Risk Control queue.");
    }
  };

  if (loading || !data) {
    return (
      <div className="min-h-[60vh] bg-[#0A1128] border border-yellow-400/20 rounded-2xl p-12 flex flex-col items-center justify-center gap-3">
        <div className="w-10 h-10 border-4 border-yellow-400 border-t-transparent rounded-full animate-spin" />
        <p className="text-xs font-black text-yellow-400 tracking-wider uppercase">
          Loading AdSMovieHub Cinema Ecosystem...
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 text-slate-100">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed top-4 right-4 z-[130] px-4 py-3 rounded-xl shadow-2xl border text-xs font-bold flex items-center gap-2 max-w-sm ${
            toast.type === "ok"
              ? "bg-emerald-950/95 border-emerald-400 text-emerald-200"
              : "bg-red-950/95 border-red-400 text-red-200"
          }`}
        >
          {toast.type === "ok" ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          )}
          <span>{toast.msg}</span>
        </div>
      )}

      {/* Cinema Header Bar */}
      <div className="bg-[#0F172A] border border-yellow-400/25 rounded-2xl p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-slate-200 flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-yellow-400" />
              Live TV
            </button>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-lg sm:text-xl font-black tracking-tight text-white">
                AdS<span className="text-yellow-400">MovieHub</span>
              </span>
              <span className="text-[11px] font-bold text-sky-300 hidden sm:inline">
                4K Cinema · Series · MovieBox Offline · Retail Store
              </span>
            </div>
          </div>
        </div>

        {/* Wallet, Bonus & Live Sync */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => openWalletModal("DEPOSIT")}
            className="px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 flex items-center gap-2.5 text-xs font-mono whitespace-nowrap shrink-0 cursor-pointer"
            title="Open Dual-Wallet & Audit Ledger"
          >
            <Wallet className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="font-black text-white tabular-nums">
              ₦{data.wallet.mainBalance.toLocaleString()}
            </span>
            <span className="text-yellow-400 font-bold hidden sm:inline tabular-nums">
              | Bonus ₦{data.wallet.bonusBalance.toLocaleString()}
            </span>
            <span className="text-blue-300 font-bold hidden md:inline tabular-nums">
              | {data.wallet.adscoinPoints.toLocaleString()} PTS
            </span>
          </button>

          <button
            type="button"
            onClick={() => openWalletModal("DEPOSIT")}
            className="px-3 py-1.5 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Gift className="w-3.5 h-3.5" />
            Bonus / Deposit
          </button>

          <button
            type="button"
            onClick={() => openWalletModal("BONUSES")}
            className="px-3 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-300 font-bold text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Trophy className="w-3.5 h-3.5 text-yellow-400" />
            <span className="hidden sm:inline">3 Bonuses &amp; Spin</span>
            <span className="sm:hidden">Bonuses</span>
          </button>

          <button
            type="button"
            onClick={handleSyncRealtime}
            disabled={syncing}
            className="px-3 py-1.5 rounded-xl bg-[#1E3A8A] hover:bg-blue-700 border border-yellow-400/40 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-yellow-400 ${syncing ? "animate-spin" : ""}`} />
            {syncing ? "Syncing Releases..." : "Sync New Releases"}
          </button>
        </div>
      </div>

      {/* Sub-Navigation Switcher */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {[
          { id: "DISCOVER" as const, label: "Browse & Premieres", icon: Film },
          { id: "DOWNLOADS" as const, label: `MovieBox Downloads (${data.downloads.length})`, icon: HardDriveDownload },
          { id: "LIBRARY" as const, label: `My Library & Watchlist (${data.purchases.length + data.watchlist.length})`, icon: Library },
          { id: "CREATORS" as const, label: "Creator Revenue & API Sync", icon: Trophy },
        ].map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all whitespace-nowrap shrink-0 ${
                active
                  ? "bg-yellow-400 text-[#0A1128] shadow font-black"
                  : "bg-[#0F172A] text-slate-300 hover:text-white border border-white/10"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* ============================================================
          SECTION 1: DISCOVER & STREAMING CATALOG
      ============================================================ */}
      {section === "DISCOVER" && (
        <div className="space-y-6">
          {/* FIXED FULL-TIME DIRECT STREAM PLAYER (5-API CINEMA BROADCAST) */}
          <MovieDirectStreamPlayer
            catalog={data.catalog}
            channels={directChannels}
            activeChannelId={activeChannelId}
            onSelectChannel={handleSelectDirectChannel}
            selectedTitleId={directStreamTitleId}
            onSelectTitle={(title) => setDirectStreamTitleId(title.id)}
            watchlistIds={data.watchlist}
            onToggleWatchlist={handleToggleWatchlist}
            onOpenFullTheater={(title) => handleOpenPlayer(title)}
            onSaveProgress={handleSaveProgress}
            onSyncApis={handleSyncRealtime}
            syncing={syncing}
          />

          {/* CONTINUE WATCHING ROW */}
          {continueWatchingItems.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
                  <Clock className="w-4 h-4 text-yellow-400" />
                  Continue Watching
                </h2>
                <span className="text-[11px] text-slate-400">Synced across sessions</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {continueWatchingItems.slice(0, 3).map(({ wp, title }) => {
                  const pct = Math.min(100, Math.max(4, Math.round((wp.positionSec / Math.max(1, wp.durationSec)) * 100)));
                  return (
                    <button
                      key={`${wp.titleId}:${wp.episodeId || "main"}`}
                      type="button"
                      onClick={() => handleOpenPlayer(title, wp.positionSec, wp.episodeId)}
                      className="bg-[#0F172A] hover:bg-[#1E3A8A]/40 border border-white/10 hover:border-yellow-400/50 rounded-xl p-3 flex items-center gap-3 text-left transition-all"
                    >
                      <img
                        src={resolvePosterSrc(title.posterUrl, title.posterAsset)}
                        alt={title.title}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).src = CINEMA_POSTER_ASSETS.lagos;
                        }}
                        className="w-14 h-20 object-cover rounded-lg shrink-0"
                      />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="text-xs font-black text-white truncate">{title.title}</div>
                        <div className="text-[11px] text-slate-400 tabular-nums">
                          Resume at {Math.floor(wp.positionSec / 60)}m {wp.positionSec % 60}s · {pct}%
                        </div>
                        <div className="h-1.5 bg-[#0A1128] rounded-full overflow-hidden">
                          <div className="h-full bg-yellow-400" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                      <Play className="w-4 h-4 text-yellow-400 shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* SEARCH & CATALOG FILTERS */}
          <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-3.5 flex flex-wrap items-center gap-2.5">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleExternalSearch();
              }}
              className="flex items-center gap-2 flex-1 min-w-[240px]"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search movies, series, genres, or global APIs..."
                  className="w-full bg-[#0A1128] border border-white/15 rounded-xl pl-9 pr-3 py-2 text-xs text-white outline-none focus:border-yellow-400"
                />
              </div>
              {searchQuery.trim().length >= 2 && (
                <button
                  type="submit"
                  disabled={searchingExternal}
                  className="px-3 py-2 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-xs whitespace-nowrap shrink-0"
                >
                  {searchingExternal ? "Searching..." : "Search APIs"}
                </button>
              )}
            </form>

            <div className="flex items-center gap-1.5 overflow-x-auto">
              {(["ALL", "MOVIE", "SERIES", "DOCUMENTARY"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={`px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 ${
                    typeFilter === t
                      ? "bg-[#1E3A8A] text-yellow-300 border border-yellow-400/40"
                      : "bg-[#0A1128] text-slate-300 border border-white/10 hover:text-white"
                  }`}
                >
                  {t === "ALL" ? "All Titles" : t === "MOVIE" ? "Movies" : t === "SERIES" ? "Series" : "Docs"}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-3.5 h-3.5 text-yellow-400 hidden sm:block" />
              <select
                value={genreFilter}
                onChange={(e) => setGenreFilter(e.target.value)}
                className="bg-[#0A1128] border border-white/15 rounded-xl px-2.5 py-2 text-xs font-bold text-slate-200 outline-none"
              >
                <option value="ALL">All Genres</option>
                {allGenres.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>

              <select
                value={priceFilter}
                onChange={(e) => setPriceFilter(e.target.value as typeof priceFilter)}
                className="bg-[#0A1128] border border-white/15 rounded-xl px-2.5 py-2 text-xs font-bold text-slate-200 outline-none"
              >
                <option value="ALL">All Pricing</option>
                <option value="FREE">Free & Ad-Supported</option>
                <option value="PREMIUM">Premium & VIP Store</option>
              </select>
            </div>
          </div>

          {/* API PROVIDER FILTER BAR */}
          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0F172A]/80 border border-white/10 rounded-2xl px-3.5 py-2.5">
            <div className="flex items-center gap-1.5 overflow-x-auto">
              {(
                [
                  { id: "ALL", label: `All Feeds (${providerCounts.ALL})` },
                  { id: "FULL_MOVIES", label: `Full Movies (${providerCounts.FULL_MOVIES})` },
                  { id: "ARCHIVE_ORG", label: `Archive Cinema (${providerCounts.ARCHIVE_ORG})` },
                  { id: "YOUTUBE_FULL", label: `Full HD Streams (${providerCounts.YOUTUBE_FULL})` },
                  { id: "TMDB", label: `TMDB (${providerCounts.TMDB})` },
                  { id: "ITUNES", label: `iTunes (${providerCounts.ITUNES})` },
                  { id: "TVMAZE", label: `TVMaze (${providerCounts.TVMAZE})` },
                  { id: "OMDB", label: `OMDb (${providerCounts.OMDB})` },
                  { id: "STUDIO_ORIGINAL", label: `Originals (${providerCounts.STUDIO_ORIGINAL})` },
                ] as const
              ).map((src) => (
                <button
                  key={src.id}
                  type="button"
                  onClick={() => setSourceFilter(src.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-all ${
                    sourceFilter === src.id
                      ? "bg-yellow-400 text-[#0A1128] font-black shadow"
                      : "bg-[#0A1128] text-slate-300 border border-white/10 hover:text-white"
                  }`}
                >
                  {src.label}
                </button>
              ))}
            </div>
            <span className="text-[11px] font-mono text-emerald-300 tabular-nums">
              Direct Stream Ready · {directChannels.filter((c) => c.id !== "ALL" && c.count > 0).length} Live Channels
            </span>
          </div>

          {/* LIVE REAL-TIME API EVENTS & PREMIERES SCHEDULE */}
          {(data.liveEvents?.length || 0) > 0 && (
            <div className="bg-[#0F172A] border border-yellow-400/25 rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-black text-white uppercase tracking-wider">
                    Real-Time Cinema Releases &amp; TV Airing Events ({filteredLiveEvents.length})
                  </h2>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Click any live release to stream immediately in AdSMovieHub Direct Stream.
                  </p>
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto">
                  {[
                    { id: "ALL", label: "All Events" },
                    { id: "FULL_MOVIE_FREE", label: "Full Movies" },
                    { id: "NOW_PLAYING", label: "In Theaters" },
                    { id: "TV_AIRING_TODAY", label: "TV Airing Today" },
                    { id: "UPCOMING_PREMIERE", label: "Upcoming" },
                    { id: "ITUNES_CHART", label: "iTunes Charts" },
                  ].map((evTab) => (
                    <button
                      key={evTab.id}
                      type="button"
                      onClick={() => setEventFilter(evTab.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 transition-all ${
                        eventFilter === evTab.id
                          ? "bg-yellow-400 text-[#0A1128] font-black"
                          : "bg-[#0A1128] text-slate-300 border border-white/10 hover:text-white"
                      }`}
                    >
                      {evTab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex gap-3 overflow-x-auto pb-1">
                {filteredLiveEvents.slice(0, 14).map((evt) => {
                  const matched = data.catalog.find((t) => t.id === evt.titleId);
                  return (
                    <button
                      key={evt.id}
                      type="button"
                      onClick={() => matched && handlePlayInDirectStream(matched)}
                      disabled={!matched}
                      className="w-64 shrink-0 bg-[#0A1128] hover:bg-[#1E3A8A]/40 border border-white/10 hover:border-yellow-400/60 rounded-xl p-2.5 flex items-center gap-3 text-left transition-all cursor-pointer"
                    >
                      <img
                        src={resolvePosterSrc(evt.posterUrl, matched?.posterAsset)}
                        alt={evt.title}
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).src = CINEMA_POSTER_ASSETS.lagos;
                        }}
                        className="w-12 h-16 object-cover rounded-lg shrink-0"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-1 text-[10px] font-black">
                          <span className="text-yellow-400 truncate">{evt.sourceProvider}</span>
                          <span className="text-emerald-300 tabular-nums shrink-0">{evt.eventTime}</span>
                        </div>
                        <div className="text-xs font-black text-white truncate">{evt.title}</div>
                        <div className="text-[10px] text-slate-300 truncate">{evt.eventLabel}</div>
                        <div className="text-[10px] text-slate-400 flex items-center justify-between">
                          <span className="truncate">{evt.venueOrNetwork}</span>
                          {evt.hasTrailer && <span className="text-sky-300 font-bold shrink-0">Trailer</span>}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* FEATURED LIVE API SHELVES (When browsing All Discover without active filters) */}
          {sourceFilter === "ALL" &&
            typeFilter === "ALL" &&
            genreFilter === "ALL" &&
            priceFilter === "ALL" &&
            !searchQuery.trim() && (
              <div className="space-y-6">
                {apiFullMovies.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
                        <Film className="w-4 h-4 text-emerald-400" />
                        Watch Complete Full-Length Movies (Free · Direct Streams)
                      </h2>
                      <button
                        type="button"
                        onClick={() => setSourceFilter("FULL_MOVIES")}
                        className="text-xs font-bold text-emerald-400 hover:underline"
                      >
                        View All Full Movies ({providerCounts.FULL_MOVIES})
                      </button>
                    </div>
                    <div className="flex gap-3.5 overflow-x-auto pb-2">
                      {apiFullMovies.map((item) => {
                        const fallbackPoster = CINEMA_POSTER_ASSETS[item.posterAsset] || CINEMA_POSTER_ASSETS.vault;
                        return (
                          <button
                            key={`shelf-full-${item.id}`}
                            type="button"
                            onClick={() => handlePlayInDirectStream(item)}
                            className="w-40 sm:w-44 shrink-0 bg-[#0F172A] border border-emerald-400/25 hover:border-emerald-400 rounded-xl overflow-hidden text-left transition-all group cursor-pointer"
                          >
                            <div className="relative aspect-[3/4] bg-[#0A1128] overflow-hidden">
                              <img
                                src={resolvePosterSrc(item.posterUrl, item.posterAsset)}
                                alt={item.title}
                                referrerPolicy="no-referrer"
                                onError={(e) => {
                                  (e.currentTarget as HTMLImageElement).src = fallbackPoster;
                                }}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-[#0A1128] via-transparent to-black/35" />
                              <div className="absolute top-2 left-2 right-2 flex items-center justify-between text-[10px] font-black">
                                <span className="px-1.5 py-0.5 rounded bg-emerald-600/90 text-white">
                                  FULL FILM
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-black/75 text-white tabular-nums">
                                  {item.runtimeMinutes}m
                                </span>
                              </div>
                            </div>
                            <div className="p-2.5 space-y-1">
                              <div className="text-xs font-black text-white line-clamp-1">{item.title}</div>
                              <div className="text-[10px] text-emerald-300 line-clamp-1">
                                {item.releaseYear} · Free Full Stream
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {apiNowPlayingMovies.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
                        <Film className="w-4 h-4 text-yellow-400" />
                        Now Playing & Trending Movies (TMDB · iTunes · OMDb)
                      </h2>
                      <button
                        type="button"
                        onClick={() => setSourceFilter("TMDB")}
                        className="text-xs font-bold text-yellow-400 hover:underline"
                      >
                        Filter TMDB Movies
                      </button>
                    </div>
                    <div className="flex gap-3.5 overflow-x-auto pb-2">
                      {apiNowPlayingMovies.map((item) => {
                        const fallbackPoster = CINEMA_POSTER_ASSETS[item.posterAsset] || CINEMA_POSTER_ASSETS.lagos;
                        return (
                          <button
                            key={`shelf-m-${item.id}`}
                            type="button"
                            onClick={() => handlePlayInDirectStream(item)}
                            className="w-40 sm:w-44 shrink-0 bg-[#0F172A] border border-white/10 hover:border-yellow-400/60 rounded-xl overflow-hidden text-left transition-all group cursor-pointer"
                          >
                            <div className="relative aspect-[3/4] bg-[#0A1128] overflow-hidden">
                              <img
                                src={resolvePosterSrc(item.posterUrl, item.posterAsset)}
                                alt={item.title}
                                referrerPolicy="no-referrer"
                                onError={(e) => {
                                  (e.currentTarget as HTMLImageElement).src = fallbackPoster;
                                }}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-[#0A1128] via-transparent to-black/35" />
                              <div className="absolute top-2 left-2 right-2 flex items-center justify-between text-[10px] font-black">
                                <span className="px-1.5 py-0.5 rounded bg-black/75 text-yellow-400">
                                  {item.sourceProvider}
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-black/75 text-white tabular-nums">
                                  ★ {item.imdbScore.toFixed(1)}
                                </span>
                              </div>
                            </div>
                            <div className="p-2.5 space-y-1">
                              <div className="text-xs font-black text-white line-clamp-1">{item.title}</div>
                              <div className="text-[10px] text-slate-400 line-clamp-1">
                                {item.releaseYear} · {item.genre[0] || "Cinema"}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {apiTrendingSeries.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-2">
                        <Tv className="w-4 h-4 text-sky-400" />
                        Live TV & Streaming Series (TVMaze · TMDB)
                      </h2>
                      <button
                        type="button"
                        onClick={() => setSourceFilter("TVMAZE")}
                        className="text-xs font-bold text-sky-300 hover:underline"
                      >
                        Filter TVMaze Series
                      </button>
                    </div>
                    <div className="flex gap-3.5 overflow-x-auto pb-2">
                      {apiTrendingSeries.map((item) => {
                        const fallbackPoster = CINEMA_POSTER_ASSETS[item.posterAsset] || CINEMA_POSTER_ASSETS.meridian;
                        return (
                          <button
                            key={`shelf-s-${item.id}`}
                            type="button"
                            onClick={() => handlePlayInDirectStream(item)}
                            className="w-40 sm:w-44 shrink-0 bg-[#0F172A] border border-white/10 hover:border-sky-400/60 rounded-xl overflow-hidden text-left transition-all group cursor-pointer"
                          >
                            <div className="relative aspect-[3/4] bg-[#0A1128] overflow-hidden">
                              <img
                                src={resolvePosterSrc(item.posterUrl, item.posterAsset)}
                                alt={item.title}
                                referrerPolicy="no-referrer"
                                onError={(e) => {
                                  (e.currentTarget as HTMLImageElement).src = fallbackPoster;
                                }}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-[#0A1128] via-transparent to-black/35" />
                              <div className="absolute top-2 left-2 right-2 flex items-center justify-between text-[10px] font-black">
                                <span className="px-1.5 py-0.5 rounded bg-black/75 text-sky-300">
                                  {item.sourceProvider}
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-black/75 text-white tabular-nums">
                                  ★ {item.imdbScore.toFixed(1)}
                                </span>
                              </div>
                            </div>
                            <div className="p-2.5 space-y-1">
                              <div className="text-xs font-black text-white line-clamp-1">{item.title}</div>
                              <div className="text-[10px] text-slate-400 line-clamp-1">
                                {item.episodeCount || 1} Ep · {item.genre[0] || "Drama"}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

          {/* CATALOG GRID (Strict zero-pill metadata discipline) */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black text-white uppercase tracking-wider">
                Full Cinema & Series Catalog ({filteredCatalog.length})
              </h2>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
            {filteredCatalog.map((item) => {
              const fallbackPoster = CINEMA_POSTER_ASSETS[item.posterAsset] || CINEMA_POSTER_ASSETS.lagos;
              const isSaved = data.watchlist.includes(item.id);
              return (
                <div
                  key={item.id}
                  className="bg-[#0F172A] border border-white/10 hover:border-yellow-400/50 rounded-2xl overflow-hidden flex flex-col transition-all group"
                >
                  <button
                    type="button"
                    onClick={() => handlePlayInDirectStream(item)}
                    className="relative aspect-[3/4] w-full overflow-hidden bg-[#0A1128] text-left cursor-pointer"
                  >
                    <img
                      src={resolvePosterSrc(item.posterUrl, item.posterAsset)}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).src = fallbackPoster;
                      }}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0A1128] via-transparent to-black/35" />

                    {/* Single clean status indicator */}
                    <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 text-[10px] font-black">
                      <span className="px-2 py-0.5 rounded bg-black/70 text-yellow-400 backdrop-blur-sm">
                        {item.qualityBadge}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-black/70 text-white tabular-nums flex items-center gap-1">
                        <Star className="w-3 h-3 text-yellow-400 fill-yellow-400" />
                        {item.imdbScore.toFixed(1)}
                      </span>
                    </div>

                    <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between">
                      <span className="text-[11px] font-black text-white flex items-center gap-1">
                        {item.unlocked ? (
                          <Play className="w-3.5 h-3.5 text-yellow-400 fill-yellow-400" />
                        ) : (
                          <Lock className="w-3.5 h-3.5 text-yellow-400" />
                        )}
                        {item.type === "SERIES" ? `${item.episodeCount || 1} Ep` : `${item.runtimeMinutes}m`}
                      </span>
                      <span className="text-[11px] font-bold text-slate-300 tabular-nums">
                        {item.releaseYear}
                      </span>
                    </div>
                  </button>

                  <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                    <div>
                      <h3 className="text-xs sm:text-sm font-black text-white line-clamp-1">
                        {item.title}
                      </h3>
                      <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">
                        {item.genre.slice(0, 2).join(" · ")} · {item.sourceProvider === "STUDIO_ORIGINAL" ? "Original" : item.sourceProvider}
                        {item.eventDate ? ` · ${item.eventDate}` : ""}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
                      <span
                        className={`text-xs font-black tabular-nums ${
                          item.unlocked ? "text-emerald-400" : "text-yellow-400"
                        }`}
                      >
                        {item.unlocked
                          ? item.isFullMovie
                            ? `Full Movie (${item.runtimeMinutes}m)`
                            : item.priceTier === "FREE" || item.priceTier === "AVOD"
                              ? "Free Stream"
                              : "Unlocked"
                          : `Rent ₦${item.effectiveRentNgn.toLocaleString()}`}
                      </span>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleToggleWatchlist(item.id)}
                          className="p-1.5 rounded-lg bg-[#0A1128] hover:bg-white/10 text-slate-300"
                          title={isSaved ? "Remove from Watchlist" : "Add to Watchlist"}
                        >
                          {isSaved ? (
                            <BookmarkCheck className="w-3.5 h-3.5 text-yellow-400" />
                          ) : (
                            <Bookmark className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenPlayer(item)}
                          className="px-2.5 py-1.5 rounded-lg bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-[11px] whitespace-nowrap cursor-pointer"
                        >
                          {item.isFullMovie ? "Theater" : item.unlocked ? "Theater" : "Unlock"}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {filteredCatalog.length === 0 && (
            <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-10 text-center space-y-2">
              <p className="text-sm font-black text-white">No matching titles found</p>
              <p className="text-xs text-slate-400">Try clearing filters or click Sync New Releases above.</p>
            </div>
          )}
          </div>
        </div>
      )}

      {/* ============================================================
          SECTION 2: MOVIEBOX OFFLINE DOWNLOAD MANAGER
      ============================================================ */}
      {section === "DOWNLOADS" && (
        <div className="space-y-4">
          <div className="bg-[#0F172A] border border-yellow-400/25 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-black text-white flex items-center gap-2">
                <HardDriveDownload className="w-5 h-5 text-yellow-400" />
                MovieBox Offline Download Vault
              </h2>
              <p className="text-xs text-slate-300 mt-1">
                Download unlocked movies & series packages with DRM-verified licenses and multi-language captions.
              </p>
            </div>
            <div className="bg-[#0A1128] border border-white/10 rounded-xl px-4 py-2.5 text-xs space-y-1">
              <div className="text-slate-400">
                Slots Used: <span className="font-black text-white tabular-nums">{data.downloads.length} / {data.publicRiskPolicy.maxDownloadsPerUser}</span>
              </div>
              <div className="text-slate-400">
                Packaged Size: <span className="font-black text-yellow-400 tabular-nums">{(totalStorageMb / 1024).toFixed(2)} GB</span>
              </div>
            </div>
          </div>

          {data.downloads.length === 0 ? (
            <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-10 text-center space-y-3">
              <p className="text-sm font-bold text-slate-300">Your Offline Download Vault is empty.</p>
              <button
                type="button"
                onClick={() => setSection("DISCOVER")}
                className="px-4 py-2 rounded-xl bg-yellow-400 text-[#0A1128] font-black text-xs"
              >
                Browse Movies to Download
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {data.downloads.map((dl) => {
                const dlUrl = `/api/moviehub/download/${dl.id}/manifest${userId ? `?userId=${encodeURIComponent(userId)}` : ""}`;
                return (
                  <div
                    key={dl.id}
                    className="bg-[#0F172A] border border-white/10 rounded-2xl p-4 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="text-sm font-black text-white truncate">{dl.titleName}</div>
                      <div className="text-xs text-slate-300 tabular-nums">
                        {dl.quality} · {dl.fileSizeMb} MB · <span className="text-emerald-400 font-bold">{dl.status}</span>
                      </div>
                      <div className="text-[10px] font-mono text-slate-400 truncate">
                        License: {dl.licenseToken}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleSaveDownloadManifest(dl)}
                        className="px-3 py-2 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-xs flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Save File
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteDownload(dl.id)}
                        className="p-2 rounded-xl bg-white/5 hover:bg-red-500/20 text-slate-300 hover:text-red-300 border border-white/10"
                        title="Delete offline copy"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ============================================================
          SECTION 3: MY LIBRARY, RENTALS & WATCHLIST
      ============================================================ */}
      {section === "LIBRARY" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-3">
            <h2 className="text-sm font-black text-yellow-400 uppercase tracking-wider">
              Purchased & Rented Storefront Passes ({data.purchases.length})
            </h2>
            <div className="space-y-2.5">
              {data.purchases.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">No rentals or permanent purchases yet.</p>
              ) : (
                data.purchases.map((p) => {
                  const matchedTitle = data.catalog.find((t) => t.id === p.titleId);
                  return (
                    <div
                      key={p.id}
                      className="bg-[#0A1128] border border-white/10 rounded-xl p-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-black text-white truncate">{p.titleName}</div>
                        <div className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                          {p.purchaseType === "BUY" ? "Permanent Ownership" : "48h Rental"} · Paid ₦{p.amountPaidNgn.toLocaleString()} · {p.status}
                        </div>
                      </div>
                      {matchedTitle && p.status === "ACTIVE" && (
                        <button
                          type="button"
                          onClick={() => handleOpenPlayer(matchedTitle)}
                          className="px-3 py-1.5 rounded-lg bg-yellow-400 text-[#0A1128] font-black text-xs flex items-center gap-1 shrink-0"
                        >
                          <Play className="w-3 h-3 fill-current" />
                          Play
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-3">
            <h2 className="text-sm font-black text-yellow-400 uppercase tracking-wider">
              Saved Watchlist ({data.watchlist.length})
            </h2>
            <div className="space-y-2.5">
              {data.watchlist.length === 0 ? (
                <p className="text-xs text-slate-400 py-6 text-center">Save titles to My List to find them quickly here.</p>
              ) : (
                data.watchlist.map((id) => {
                  const title = data.catalog.find((t) => t.id === id);
                  if (!title) return null;
                  return (
                    <div
                      key={id}
                      className="bg-[#0A1128] border border-white/10 rounded-xl p-3 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={resolvePosterSrc(title.posterUrl, title.posterAsset)}
                          alt={title.title}
                          referrerPolicy="no-referrer"
                          className="w-10 h-14 object-cover rounded-lg shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-black text-white truncate">{title.title}</div>
                          <div className="text-[11px] text-slate-400">
                            {title.type} · {title.qualityBadge}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleOpenPlayer(title)}
                          className="px-3 py-1.5 rounded-lg bg-[#1E3A8A] text-white font-bold text-xs"
                        >
                          Open
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleWatchlist(title.id)}
                          className="p-1.5 rounded-lg bg-white/5 text-slate-400 hover:text-red-300"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================
          SECTION 4: CREATOR REVENUE SHARE & REAL-TIME API TELEMETRY
      ============================================================ */}
      {section === "CREATORS" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-[#0F172A] border border-yellow-400/25 rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black text-yellow-400 uppercase tracking-wider flex items-center gap-1.5">
                <Trophy className="w-4 h-4" />
                Top Studio & Creator Payouts (70% Share)
              </h2>
              <span className="text-[11px] text-slate-400">Unified Wallet Ledger</span>
            </div>
            <div className="space-y-2">
              {data.creatorLeaderboard.map((c) => (
                <div
                  key={c.userId}
                  className="bg-[#0A1128] border border-white/10 rounded-xl px-3.5 py-2.5 flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="w-6 h-6 rounded-lg bg-yellow-400 text-[#0A1128] font-black flex items-center justify-center tabular-nums">
                      #{c.rank}
                    </span>
                    <div>
                      <div className="font-black text-white">{c.fullName}</div>
                      <div className="text-[10px] text-slate-400">{c.sellerTier} · {c.totalSales} Ticket Sales</div>
                    </div>
                  </div>
                  <div className="text-right font-black text-emerald-400 tabular-nums">
                    ₦{c.creatorEarnings.toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black text-white uppercase tracking-wider flex items-center gap-1.5">
                <Tv className="w-4 h-4 text-yellow-400" />
                Real-Time Feed & DRM Safeguards
              </h2>
              <button
                type="button"
                onClick={handleSyncRealtime}
                disabled={syncing}
                className="text-xs font-bold text-yellow-400 hover:underline flex items-center gap-1"
              >
                <RefreshCw className={`w-3 h-3 ${syncing ? "animate-spin" : ""}`} />
                Sync Now
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="bg-[#0A1128] border border-white/10 rounded-xl p-3">
                <div className="text-[10px] text-slate-400 uppercase font-bold">Active Provider Feed</div>
                <div className="font-black text-white mt-1 truncate">{data.syncStatus.lastProvider}</div>
              </div>
              <div className="bg-[#0A1128] border border-white/10 rounded-xl p-3">
                <div className="text-[10px] text-slate-400 uppercase font-bold">Concurrent Streams Cap</div>
                <div className="font-black text-yellow-400 mt-1 tabular-nums">
                  {data.publicRiskPolicy.maxConcurrentStreams} Devices · {data.publicRiskPolicy.enforceDrmTokens ? "DRM On" : "Open"}
                </div>
              </div>
            </div>

            <div className="bg-[#1E3A8A]/25 border border-white/10 rounded-xl p-4 space-y-1.5">
              <div className="text-xs font-black text-white">
                Creator & Studio Royalty Program (70% Share)
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                Verified film studios and creators earn 70% on every 48-hour rental, permanent purchase, and live Watch Party SuperChat tip settled directly to their AdSGamOn wallet.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* HYBRID CINEMA PLAYER MODAL */}
      {activePlayerTitle && (
        <MovieCinemaPlayer
          title={activePlayerTitle}
          initialEpisodeId={playerInitEpId}
          initialPositionSec={playerInitPos}
          comments={data.comments}
          inWatchlist={data.watchlist.includes(activePlayerTitle.id)}
          userEmail={data.user.email}
          antiPiracyWatermark={data.publicRiskPolicy.antiPiracyWatermark}
          wallet={data.wallet}
          isVip={data.user.isVip}
          onClose={() => {
            setActivePlayerTitle(null);
            fetchBootstrap();
          }}
          onOpenVip={() => {
            setActivePlayerTitle(null);
            onOpenVip?.();
          }}
          onOpenWallet={openWalletModal}
          onPurchase={handlePurchase}
          onQueueDownload={handleQueueDownload}
          onToggleWatchlist={handleToggleWatchlist}
          onReact={handleReact}
          onSaveProgress={handleSaveProgress}
          onPostComment={handlePostComment}
          onSendTip={handleSendTip}
          onReportTitle={handleReportTitle}
        />
      )}

      {/* DUAL-WALLET, PAYSTACK CHECKOUT, WITHDRAWALS, 3 BONUS TRIGGERS, SPIN WHEEL & AUDIT LEDGER */}
      <ConnectedWalletBonusModal
        open={walletModalOpen}
        onClose={() => setWalletModalOpen(false)}
        initialTab={walletModalTab}
        authToken={authToken}
        syncTrigger={syncTrigger}
        onRefreshParent={fetchBootstrap}
        onNotify={notify}
        onOpenKycModal={onRequireKycPopup}
        autoHandlePaystackCallback
        onPaystackCallbackDetected={() => {
          setWalletModalTab("DEPOSIT");
          setWalletModalOpen(true);
        }}
      />
    </div>
  );
};
