import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Play,
  Download,
  Bookmark,
  BookmarkCheck,
  RefreshCw,
  Search,
  Sparkles,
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
  ShieldCheck,
  ArrowLeft,
  ChevronRight,
  SlidersHorizontal,
} from "lucide-react";
import { MovieHubBootstrap, MovieTitle, MovieTitleType } from "./types";
import { MovieCinemaPlayer } from "./MovieCinemaPlayer";
import { CINEMA_POSTER_ASSETS, resolveBackdropSrc, resolvePosterSrc } from "./posterAssets";
import { navigateToPath } from "../../utils/navigation";

interface AdSMovieHubProps {
  authToken?: string | null;
  userId?: string;
  onOpenVip?: () => void;
  onBack?: () => void;
}

type HubSection = "DISCOVER" | "DOWNLOADS" | "LIBRARY" | "CREATORS";

export const AdSMovieHub: React.FC<AdSMovieHubProps> = ({
  authToken,
  userId,
  onOpenVip,
  onBack,
}) => {
  const [data, setData] = useState<MovieHubBootstrap | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [section, setSection] = useState<HubSection>("DISCOVER");
  const [typeFilter, setTypeFilter] = useState<"ALL" | MovieTitleType>("ALL");
  const [genreFilter, setGenreFilter] = useState<string>("ALL");
  const [priceFilter, setPriceFilter] = useState<"ALL" | "FREE" | "PREMIUM">("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [heroIndex, setHeroIndex] = useState<number>(0);
  const [activePlayerTitle, setActivePlayerTitle] = useState<MovieTitle | null>(null);
  const [playerInitPos, setPlayerInitPos] = useState<number>(0);
  const [playerInitEpId, setPlayerInitEpId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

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
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Failed to load AdSMovieHub");
    } finally {
      setLoading(false);
    }
  }, [authToken, userId, notify]);

  useEffect(() => {
    fetchBootstrap();
  }, [fetchBootstrap]);

  const featuredList = useMemo(() => {
    if (!data) return [];
    const heroes = data.catalog.filter((t) => t.isFeaturedHero);
    return heroes.length > 0 ? heroes : data.catalog.slice(0, 3);
  }, [data]);

  useEffect(() => {
    if (featuredList.length < 2) return;
    const t = setInterval(() => {
      setHeroIndex((prev) => (prev + 1) % featuredList.length);
    }, 7000);
    return () => clearInterval(t);
  }, [featuredList.length]);

  const activeHero = featuredList[heroIndex % Math.max(1, featuredList.length)] || null;

  const allGenres = useMemo(() => {
    if (!data) return [];
    const set = new Set<string>();
    data.catalog.forEach((t) => t.genre.forEach((g) => set.add(g)));
    return Array.from(set).sort();
  }, [data]);

  const filteredCatalog = useMemo(() => {
    if (!data) return [];
    return data.catalog.filter((t) => {
      if (typeFilter !== "ALL" && t.type !== typeFilter) return false;
      if (genreFilter !== "ALL" && !t.genre.includes(genreFilter)) return false;
      if (priceFilter === "FREE" && t.priceTier !== "FREE" && t.priceTier !== "AVOD") return false;
      if (priceFilter === "PREMIUM" && (t.priceTier === "FREE" || t.priceTier === "AVOD")) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${t.title} ${t.tagline} ${t.genre.join(" ")} ${t.creatorName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, typeFilter, genreFilter, priceFilter, searchQuery]);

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

  const handleSyncRealtime = async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/moviehub/sync", {
        method: "POST",
        headers: apiHeaders(),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Sync failed");
      notify(
        "ok",
        `Live Feed Synced (${json.provider}): ${json.importedCount} new title(s) imported. Catalog: ${json.totalCatalog}`
      );
      await fetchBootstrap();
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Sync failed");
    } finally {
      setSyncing(false);
    }
  };

  const handleOpenPlayer = (title: MovieTitle, posSec = 0, epId: string | null = null) => {
    setPlayerInitPos(posSec);
    setPlayerInitEpId(epId);
    setActivePlayerTitle(title);
  };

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
          className={`fixed top-4 right-4 z-[95] px-4 py-3 rounded-xl shadow-2xl border text-xs font-bold flex items-center gap-2 max-w-sm ${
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

        {/* Wallet Summary & Live Sync */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="px-3 py-1.5 rounded-xl bg-[#0A1128] border border-yellow-400/30 flex items-center gap-3 text-xs">
            <div>
              <span className="text-slate-400 text-[10px] font-bold uppercase mr-1">Cash</span>
              <span className="font-black text-yellow-400 tabular-nums">
                ₦{data.wallet.mainBalance.toLocaleString()}
              </span>
            </div>
            <span className="text-slate-700">|</span>
            <div>
              <span className="text-slate-400 text-[10px] font-bold uppercase mr-1">Coins</span>
              <span className="font-black text-emerald-300 tabular-nums">
                {data.wallet.adscoinPoints.toLocaleString()}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSyncRealtime}
            disabled={syncing}
            className="px-3 py-1.5 rounded-xl bg-[#1E3A8A] hover:bg-blue-700 border border-yellow-400/40 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-yellow-400 ${syncing ? "animate-spin" : ""}`} />
            {syncing ? "Syncing Releases..." : "Sync New Releases"}
          </button>

          <button
            type="button"
            onClick={() => navigateToPath("/admin")}
            className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-yellow-300 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            Admin Studio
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
          {/* HERO PREMIERE SPOTLIGHT */}
          {activeHero && (
            <div className="relative rounded-2xl overflow-hidden border border-yellow-400/30 bg-[#0F172A] min-h-[340px] sm:min-h-[410px] flex items-end">
              <img
                src={resolveBackdropSrc(activeHero.backdropUrl, activeHero.backdropAsset, activeHero.posterAsset)}
                alt={activeHero.title}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = CINEMA_POSTER_ASSETS.orbital;
                }}
                className="absolute inset-0 w-full h-full object-cover opacity-55"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0A1128] via-[#0A1128]/70 to-transparent" />
              <div className="absolute inset-0 bg-gradient-to-r from-[#0A1128]/95 via-[#0A1128]/55 to-transparent" />

              <div className="relative z-10 p-5 sm:p-8 max-w-2xl space-y-3">
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                  <span className="text-yellow-400 uppercase tracking-wider font-black">
                    Featured Premiere
                  </span>
                  <span className="text-slate-500">·</span>
                  <span className="text-slate-200 tabular-nums">
                    {activeHero.releaseYear} · {activeHero.genre.slice(0, 2).join(" / ")} · {activeHero.qualityBadge} · IMDb {activeHero.imdbScore.toFixed(1)}
                  </span>
                </div>

                <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-white">
                  {activeHero.title}
                </h1>
                <p className="text-xs sm:text-sm text-slate-200 line-clamp-2 max-w-xl">
                  {activeHero.synopsis}
                </p>

                <div className="flex flex-wrap items-center gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => handleOpenPlayer(activeHero)}
                    className="px-5 py-2.5 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-xs sm:text-sm flex items-center gap-2 shadow-lg whitespace-nowrap"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    {activeHero.unlocked
                      ? "Stream Now"
                      : activeHero.priceTier === "VIP_ONLY"
                        ? `Watch Preview · VIP or Rent ₦${activeHero.effectiveRentNgn.toLocaleString()}`
                        : `Trailer & Unlock · ₦${activeHero.effectiveRentNgn.toLocaleString()}`}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleToggleWatchlist(activeHero.id)}
                    className="px-4 py-2.5 rounded-xl bg-[#0F172A]/90 hover:bg-[#1E3A8A] border border-white/20 text-white font-bold text-xs sm:text-sm flex items-center gap-1.5 whitespace-nowrap"
                  >
                    {data.watchlist.includes(activeHero.id) ? (
                      <BookmarkCheck className="w-4 h-4 text-yellow-400" />
                    ) : (
                      <Bookmark className="w-4 h-4 text-yellow-400" />
                    )}
                    {data.watchlist.includes(activeHero.id) ? "Saved to My List" : "My List"}
                  </button>

                  {featuredList.length > 1 && (
                    <div className="flex items-center gap-1.5 ml-auto">
                      {featuredList.map((f, idx) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setHeroIndex(idx)}
                          className={`h-1.5 rounded-full transition-all ${
                            idx === heroIndex ? "w-6 bg-yellow-400" : "w-2 bg-white/30 hover:bg-white/60"
                          }`}
                          aria-label={`Spotlight ${idx + 1}`}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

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
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search movies, series, genres, studios..."
                className="w-full bg-[#0A1128] border border-white/15 rounded-xl pl-9 pr-3 py-2 text-xs text-white outline-none focus:border-yellow-400"
              />
            </div>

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

          {/* CATALOG GRID (Strict zero-pill metadata discipline) */}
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
                    onClick={() => handleOpenPlayer(item)}
                    className="relative aspect-[3/4] w-full overflow-hidden bg-[#0A1128] text-left"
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
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
                      <span
                        className={`text-xs font-black tabular-nums ${
                          item.unlocked ? "text-emerald-400" : "text-yellow-400"
                        }`}
                      >
                        {item.unlocked
                          ? item.priceTier === "FREE" || item.priceTier === "AVOD"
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
                          className="px-2.5 py-1.5 rounded-lg bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-[11px] whitespace-nowrap"
                        >
                          {item.unlocked ? "Watch" : "Unlock"}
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
                      <a
                        href={dlUrl}
                        download
                        className="px-3 py-2 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-xs flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Save File
                      </a>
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

            <div className="bg-[#1E3A8A]/30 border border-yellow-400/30 rounded-xl p-4 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-black text-white flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-yellow-400" />
                  Studio Uploads, Pricing & Media Risk Suite
                </div>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  Upload movies & series episodes, configure TMDB/OMDb/YouTube keys, and manage piracy & refund controls in the isolated Admin Portal.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigateToPath("/admin")}
                className="px-3.5 py-2 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-xs flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                Open Admin
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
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
    </div>
  );
};
