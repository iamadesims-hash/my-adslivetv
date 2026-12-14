import React, { useCallback, useEffect, useState } from "react";
import {
  Film,
  UploadCloud,
  ShieldAlert,
  KeyRound,
  RefreshCw,
  DollarSign,
  Plus,
  Trash2,
  Ban,
  CheckCircle2,
  AlertTriangle,
  Star,
} from "lucide-react";
import {
  MediaRiskConfig,
  MediaRiskFlag,
  MoviePurchase,
  MovieTitle,
  MovieTitleType,
  MoviePriceTier,
} from "../../components/adsmoviehub/types";

interface AdminMovieHubOverview {
  catalog: MovieTitle[];
  purchases: MoviePurchase[];
  downloadsCount: number;
  mediaRiskConfig: MediaRiskConfig;
  mediaRiskFlags: MediaRiskFlag[];
  credentials: {
    TMDB_API_KEY: { configured: boolean; masked: string };
    OMDB_API_KEY: { configured: boolean; masked: string };
    YOUTUBE_API_KEY: { configured: boolean; masked: string };
    CDN_DRM_SECRET: { configured: boolean; masked: string };
  };
  syncStatus: {
    lastSyncAt: string | null;
    lastProvider: string;
    importedCount: number;
  };
  metrics: {
    totalTitles: number;
    publishedTitles: number;
    totalRevenueNgn: number;
    totalCreatorPayoutNgn: number;
    openFlags: number;
  };
}

interface AdminMovieHubManagerProps {
  adminToken: string;
  onNotify: (type: "ok" | "err", msg: string) => void;
}

export const AdminMovieHubManager: React.FC<AdminMovieHubManagerProps> = ({
  adminToken,
  onNotify,
}) => {
  const [overview, setOverview] = useState<AdminMovieHubOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [subTab, setSubTab] = useState<"UPLOAD" | "PURCHASES" | "RISK_APIS">("UPLOAD");

  // Upload Studio State
  const [title, setTitle] = useState("");
  const [type, setType] = useState<MovieTitleType>("MOVIE");
  const [genre, setGenre] = useState("Action,Thriller");
  const [releaseYear, setReleaseYear] = useState(2026);
  const [runtimeMinutes, setRuntimeMinutes] = useState(118);
  const [qualityBadge, setQualityBadge] = useState("4K UHD");
  const [priceTier, setPriceTier] = useState<MoviePriceTier>("RENT_BUY");
  const [rentPriceNgn, setRentPriceNgn] = useState(1500);
  const [buyPriceNgn, setBuyPriceNgn] = useState(4200);
  const [posterAsset, setPosterAsset] = useState("lagos");
  const [posterUrl, setPosterUrl] = useState("");
  const [streamUrl, setStreamUrl] = useState("https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8");
  const [trailerUrl, setTrailerUrl] = useState("https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4");
  const [synopsis, setSynopsis] = useState("");
  const [isFeaturedHero, setIsFeaturedHero] = useState(false);

  // Episode Adder State
  const [epParentId, setEpParentId] = useState("");
  const [epSeason, setEpSeason] = useState(1);
  const [epNum, setEpNum] = useState(2);
  const [epTitle, setEpTitle] = useState("");
  const [epStreamUrl, setEpStreamUrl] = useState("https://stream.mux.com/VZtzUzGRv02OhRnZCxcNg49OilvolTqdnFLEqBsTwaxU.m3u8");

  // Risk & API Credential Form State
  const [riskForm, setRiskForm] = useState<MediaRiskConfig | null>(null);
  const [tmdbKey, setTmdbKey] = useState("");
  const [omdbKey, setOmdbKey] = useState("");
  const [youtubeKey, setYoutubeKey] = useState("");
  const [drmSecret, setDrmSecret] = useState("");
  const [syncing, setSyncing] = useState(false);

  const authHeaders = useCallback(
    () => ({
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    }),
    [adminToken]
  );

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/moviehub/admin/overview", {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const json: AdminMovieHubOverview = await res.json();
      if (!res.ok) throw new Error((json as unknown as { error?: string }).error || "Failed to load MovieHub admin");
      setOverview(json);
      setRiskForm(json.mediaRiskConfig);
      if (!epParentId) {
        const firstSeries = json.catalog.find((c) => c.type === "SERIES");
        if (firstSeries) setEpParentId(firstSeries.id);
      }
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Failed to load AdSMovieHub Admin");
    } finally {
      setLoading(false);
    }
  }, [adminToken, onNotify, epParentId]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleUploadTitle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const res = await fetch("/api/moviehub/admin/titles", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({
        title,
        type,
        genre,
        releaseYear,
        runtimeMinutes,
        qualityBadge,
        priceTier,
        rentPriceNgn,
        buyPriceNgn,
        posterAsset,
        posterUrl,
        streamUrl,
        trailerUrl,
        synopsis,
        isFeaturedHero,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      onNotify("err", json.error || "Upload failed");
      return;
    }
    onNotify("ok", `Uploaded '${json.title.title}' (${json.title.type}) to AdSMovieHub`);
    setTitle("");
    setSynopsis("");
    setPosterUrl("");
    await loadOverview();
  };

  const handleAddEpisode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!epParentId || !epTitle.trim()) return;
    const res = await fetch(`/api/moviehub/admin/titles/${epParentId}`, {
      method: "PATCH",
      headers: authHeaders(),
      body: JSON.stringify({
        newEpisode: {
          seasonNumber: epSeason,
          episodeNumber: epNum,
          title: epTitle,
          streamUrl: epStreamUrl,
        },
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      onNotify("err", json.error || "Failed to add episode");
      return;
    }
    onNotify("ok", `Added episode '${epTitle}' to ${json.title.title}`);
    setEpTitle("");
    setEpNum((n) => n + 1);
    await loadOverview();
  };

  const handlePatchTitle = async (id: string, patch: Record<string, unknown>) => {
    const res = await fetch(`/api/moviehub/admin/titles/${id}`, {
      method: "PATCH",
      headers: authHeaders(),
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      onNotify("ok", "Title catalog settings updated.");
      await loadOverview();
    }
  };

  const handleDeleteTitle = async (id: string) => {
    const res = await fetch(`/api/moviehub/admin/titles/${id}`, {
      method: "DELETE",
      headers: authHeaders(),
    });
    if (res.ok) {
      onNotify("ok", "Title removed from AdSMovieHub.");
      await loadOverview();
    }
  };

  const handlePurchaseDecision = async (id: string, action: "REFUND" | "REVOKE") => {
    const res = await fetch(`/api/moviehub/admin/purchases/${id}/decision`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ action }),
    });
    const json = await res.json();
    if (!res.ok) {
      onNotify("err", json.error || "Decision failed");
      return;
    }
    onNotify("ok", `Purchase ${id} marked ${json.purchase.status}`);
    await loadOverview();
  };

  const handleSaveRisk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!riskForm) return;
    const res = await fetch("/api/moviehub/admin/risk", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify(riskForm),
    });
    if (res.ok) {
      onNotify("ok", "Media DRM & Anti-Piracy Risk policy updated.");
      await loadOverview();
    }
  };

  const handleResolveFlag = async (id: string, status: "RESOLVED" | "TAKEDOWN_APPLIED" | "DISMISSED") => {
    const res = await fetch(`/api/moviehub/admin/flags/${id}/resolve`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      onNotify("ok", `Risk flag updated: ${status}`);
      await loadOverview();
    }
  };

  const handleSaveCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/moviehub/admin/gateways", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({
        TMDB_API_KEY: tmdbKey,
        OMDB_API_KEY: omdbKey,
        YOUTUBE_API_KEY: youtubeKey,
        CDN_DRM_SECRET: drmSecret,
      }),
    });
    if (res.ok) {
      onNotify("ok", "Movie API credentials encrypted & stored cleanly.");
      setTmdbKey("");
      setOmdbKey("");
      setYoutubeKey("");
      setDrmSecret("");
      await loadOverview();
    }
  };

  const handleForceSync = async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/moviehub/admin/sync", {
        method: "POST",
        headers: authHeaders(),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Sync failed");
      onNotify("ok", `Admin Sync (${json.provider}): ${json.importedCount} new title(s) imported.`);
      await loadOverview();
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Sync failed");
    } finally {
      setSyncing(false);
    }
  };

  if (loading || !overview) {
    return (
      <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-10 text-center text-xs font-bold text-yellow-400">
        Loading AdSMovieHub Admin & Risk Studio...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* KPI Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          { label: "Total Catalog", value: overview.metrics.totalTitles, sub: `${overview.metrics.publishedTitles} Live`, color: "text-white" },
          { label: "Store Revenue", value: `₦${overview.metrics.totalRevenueNgn.toLocaleString()}`, sub: "Rent & Buy Gross", color: "text-yellow-400" },
          { label: "Creator Share", value: `₦${overview.metrics.totalCreatorPayoutNgn.toLocaleString()}`, sub: `${overview.mediaRiskConfig.creatorRevenueSharePct}% Royalty`, color: "text-emerald-400" },
          { label: "Offline Vaults", value: overview.downloadsCount, sub: "DRM Packages", color: "text-sky-300" },
          { label: "Open Risk Flags", value: overview.metrics.openFlags, sub: "DMCA / Fraud", color: overview.metrics.openFlags > 0 ? "text-red-400" : "text-emerald-400" },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-[#0F172A] border border-white/10 rounded-2xl p-3.5">
            <div className="text-[10px] font-bold uppercase text-slate-400">{kpi.label}</div>
            <div className={`text-lg font-black tabular-nums mt-1 ${kpi.color}`}>{kpi.value}</div>
            <div className="text-[10px] text-slate-400 mt-0.5">{kpi.sub}</div>
          </div>
        ))}
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: "UPLOAD" as const, label: "Uploads & Catalog Manager", icon: UploadCloud },
          { id: "PURCHASES" as const, label: `Purchases & Refunds (${overview.purchases.length})`, icon: DollarSign },
          { id: "RISK_APIS" as const, label: `Media Risk, DMCA & API Keys`, icon: ShieldAlert },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
                subTab === t.id
                  ? "bg-yellow-400 text-[#0A1128] font-black"
                  : "bg-[#0F172A] text-slate-300 border border-white/10 hover:text-white"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: UPLOAD STUDIO & CATALOG MANAGEMENT */}
      {subTab === "UPLOAD" && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          {/* Upload Movie / Series Form */}
          <div className="xl:col-span-5 space-y-4">
            <form onSubmit={handleUploadTitle} className="bg-[#0F172A] border border-yellow-400/25 rounded-2xl p-4 space-y-3">
              <div className="text-xs font-black text-yellow-400 uppercase tracking-wider flex items-center gap-1.5">
                <Film className="w-4 h-4" />
                Upload New Movie, Series, or Documentary
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Title (e.g. Lagos Midnight)"
                  className="col-span-2 bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-white outline-none focus:border-yellow-400"
                />
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as MovieTitleType)}
                  className="bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-white outline-none"
                >
                  <option value="MOVIE">Movie</option>
                  <option value="SERIES">Series</option>
                  <option value="DOCUMENTARY">Documentary</option>
                  <option value="SHORTS">Shorts</option>
                </select>
                <select
                  value={priceTier}
                  onChange={(e) => setPriceTier(e.target.value as MoviePriceTier)}
                  className="bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-white outline-none"
                >
                  <option value="RENT_BUY">Rent / Buy Storefront</option>
                  <option value="VIP_ONLY">VIP Exclusive</option>
                  <option value="AVOD">Ad-Supported (AVOD)</option>
                  <option value="FREE">Free Access</option>
                </select>
                <input
                  type="text"
                  value={genre}
                  onChange={(e) => setGenre(e.target.value)}
                  placeholder="Genres (Action,Drama)"
                  className="bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-white outline-none"
                />
                <select
                  value={qualityBadge}
                  onChange={(e) => setQualityBadge(e.target.value)}
                  className="bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-white outline-none"
                >
                  <option value="4K UHD">4K UHD</option>
                  <option value="1080p HD">1080p HD</option>
                  <option value="720p">720p</option>
                </select>
                <input
                  type="number"
                  value={rentPriceNgn}
                  onChange={(e) => setRentPriceNgn(Number(e.target.value))}
                  placeholder="Rent NGN"
                  className="bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-white outline-none tabular-nums"
                />
                <input
                  type="number"
                  value={buyPriceNgn}
                  onChange={(e) => setBuyPriceNgn(Number(e.target.value))}
                  placeholder="Buy NGN"
                  className="bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-white outline-none tabular-nums"
                />
                <input
                  type="number"
                  value={releaseYear}
                  onChange={(e) => setReleaseYear(Number(e.target.value))}
                  placeholder="Year"
                  className="bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-white outline-none tabular-nums"
                />
                <input
                  type="number"
                  value={runtimeMinutes}
                  onChange={(e) => setRuntimeMinutes(Number(e.target.value))}
                  placeholder="Runtime (min)"
                  className="bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-white outline-none tabular-nums"
                />
                <select
                  value={posterAsset}
                  onChange={(e) => setPosterAsset(e.target.value)}
                  className="bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-white outline-none"
                >
                  <option value="lagos">Poster Theme: Lagos Action</option>
                  <option value="orbital">Poster Theme: Sci-Fi Orbital</option>
                  <option value="crown">Poster Theme: Royal Crown</option>
                  <option value="meridian">Poster Theme: Blue Meridian</option>
                  <option value="vault">Poster Theme: Heist Vault</option>
                  <option value="stadium">Poster Theme: Stadium Doc</option>
                </select>
                <input
                  type="url"
                  value={posterUrl}
                  onChange={(e) => setPosterUrl(e.target.value)}
                  placeholder="Custom Poster URL (https://...)"
                  className="bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-white outline-none"
                />
                <input
                  type="url"
                  required
                  value={streamUrl}
                  onChange={(e) => setStreamUrl(e.target.value)}
                  placeholder="Primary HLS/MP4 Stream URL"
                  className="col-span-2 bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-white outline-none font-mono text-[11px]"
                />
                <input
                  type="url"
                  value={trailerUrl}
                  onChange={(e) => setTrailerUrl(e.target.value)}
                  placeholder="Trailer MP4 Preview URL"
                  className="col-span-2 bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-white outline-none font-mono text-[11px]"
                />
                <textarea
                  rows={2}
                  value={synopsis}
                  onChange={(e) => setSynopsis(e.target.value)}
                  placeholder="Plot synopsis..."
                  className="col-span-2 bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-white outline-none"
                />
                <label className="col-span-2 flex items-center gap-2 text-slate-300 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isFeaturedHero}
                    onChange={(e) => setIsFeaturedHero(e.target.checked)}
                    className="accent-yellow-400"
                  />
                  Pin as Hero Premiere Spotlight + Broadcast Social Release Webhook
                </label>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-xs flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                Publish to AdSMovieHub
              </button>
            </form>

            {/* Add Episode to Existing Series */}
            <form onSubmit={handleAddEpisode} className="bg-[#0F172A] border border-white/10 rounded-2xl p-4 space-y-2.5 text-xs">
              <div className="font-black text-white uppercase tracking-wider">Add Episode to Series</div>
              <select
                value={epParentId}
                onChange={(e) => setEpParentId(e.target.value)}
                className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-white outline-none"
              >
                {overview.catalog
                  .filter((c) => c.type === "SERIES" || c.type === "DOCUMENTARY")
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title} ({s.episodes?.length || 0} eps)
                    </option>
                  ))}
              </select>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  value={epSeason}
                  onChange={(e) => setEpSeason(Number(e.target.value))}
                  placeholder="Season"
                  className="bg-[#0A1128] border border-white/15 rounded-xl px-2.5 py-2 text-white outline-none"
                />
                <input
                  type="number"
                  value={epNum}
                  onChange={(e) => setEpNum(Number(e.target.value))}
                  placeholder="Ep #"
                  className="bg-[#0A1128] border border-white/15 rounded-xl px-2.5 py-2 text-white outline-none"
                />
                <input
                  type="text"
                  value={epTitle}
                  onChange={(e) => setEpTitle(e.target.value)}
                  placeholder="Episode Title"
                  className="bg-[#0A1128] border border-white/15 rounded-xl px-2.5 py-2 text-white outline-none"
                />
              </div>
              <input
                type="url"
                value={epStreamUrl}
                onChange={(e) => setEpStreamUrl(e.target.value)}
                placeholder="Episode HLS/MP4 URL"
                className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-white outline-none font-mono text-[11px]"
              />
              <button
                type="submit"
                className="w-full py-2 rounded-xl bg-[#1E3A8A] hover:bg-blue-700 text-white font-bold text-xs"
              >
                Append Episode
              </button>
            </form>
          </div>

          {/* Live Catalog Table */}
          <div className="xl:col-span-7 bg-[#0F172A] border border-white/10 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs font-black text-white uppercase tracking-wider">
                Live Movie & Series Catalog ({overview.catalog.length})
              </div>
              <button
                type="button"
                onClick={handleForceSync}
                disabled={syncing}
                className="px-3 py-1.5 rounded-lg bg-[#1E3A8A] text-white text-xs font-bold flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-yellow-400 ${syncing ? "animate-spin" : ""}`} />
                Force API Sync
              </button>
            </div>

            <div className="space-y-2 max-h-[620px] overflow-y-auto pr-1">
              {overview.catalog.map((item) => (
                <div
                  key={item.id}
                  className="bg-[#0A1128] border border-white/10 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-black text-white truncate">{item.title}</span>
                      <span className="text-[10px] font-bold text-yellow-400">{item.type}</span>
                      <span
                        className={`text-[10px] font-bold ${
                          item.status === "PUBLISHED" ? "text-emerald-400" : "text-red-400"
                        }`}
                      >
                        {item.status}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                      Tier: {item.priceTier} · Rent ₦{item.rentPriceNgn.toLocaleString()} / Buy ₦{item.buyPriceNgn.toLocaleString()} · {item.viewsCount.toLocaleString()} views · {item.sourceProvider}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handlePatchTitle(item.id, { isFeaturedHero: !item.isFeaturedHero })}
                      className={`p-1.5 rounded-lg border ${
                        item.isFeaturedHero
                          ? "bg-yellow-400/20 border-yellow-400 text-yellow-300"
                          : "bg-white/5 border-white/10 text-slate-400"
                      }`}
                      title="Toggle Featured Hero"
                    >
                      <Star className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handlePatchTitle(item.id, {
                          status: item.status === "PUBLISHED" ? "SUSPENDED" : "PUBLISHED",
                        })
                      }
                      className={`px-2 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1 ${
                        item.status === "PUBLISHED"
                          ? "bg-amber-500/15 border-amber-400/30 text-amber-300"
                          : "bg-emerald-500/15 border-emerald-400/30 text-emerald-300"
                      }`}
                    >
                      <Ban className="w-3 h-3" />
                      {item.status === "PUBLISHED" ? "Suspend" : "Publish"}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteTitle(item.id)}
                      className="p-1.5 rounded-lg bg-red-500/15 border border-red-400/30 text-red-300 hover:bg-red-500/25"
                      title="Delete title"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PURCHASES & REFUNDS LEDGER */}
      {subTab === "PURCHASES" && (
        <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-4 space-y-3">
          <div className="text-xs font-black text-yellow-400 uppercase tracking-wider">
            Premium Rentals & Permanent Storefront Purchases
          </div>
          <div className="space-y-2">
            {overview.purchases.map((p) => (
              <div
                key={p.id}
                className="bg-[#0A1128] border border-white/10 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-black text-white">
                    {p.titleName} <span className="text-yellow-400">({p.purchaseType})</span>
                  </div>
                  <div className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                    Buyer: {p.userName || p.userId} · Paid ₦{p.amountPaidNgn.toLocaleString()} · Creator Share ₦{p.creatorPayoutNgn.toLocaleString()} · Status:{" "}
                    <span className={p.status === "ACTIVE" ? "text-emerald-400 font-bold" : "text-red-400 font-bold"}>
                      {p.status}
                    </span>
                  </div>
                </div>
                {p.status === "ACTIVE" && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handlePurchaseDecision(p.id, "REFUND")}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 font-bold"
                    >
                      Refund Wallet
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePurchaseDecision(p.id, "REVOKE")}
                      className="px-2.5 py-1.5 rounded-lg bg-red-500/15 border border-red-400/40 text-red-300 font-bold"
                    >
                      Revoke Access
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: MEDIA RISK, ANTI-PIRACY, DMCA FLAGS & REAL-TIME MOVIE API KEYS */}
      {subTab === "RISK_APIS" && riskForm && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Anti-Piracy & DRM Risk Policy */}
          <form onSubmit={handleSaveRisk} className="bg-[#0F172A] border border-yellow-400/25 rounded-2xl p-4 space-y-3 text-xs">
            <div className="font-black text-yellow-400 uppercase tracking-wider flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4" />
              Anti-Piracy, DRM & Fraud Spend Risk Controls
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-[11px] text-slate-300 font-semibold">Max Concurrent Streams</span>
                <input
                  type="number"
                  value={riskForm.maxConcurrentStreams}
                  onChange={(e) => setRiskForm({ ...riskForm, maxConcurrentStreams: Number(e.target.value) })}
                  className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-white outline-none tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-slate-300 font-semibold">Max Offline Downloads / User</span>
                <input
                  type="number"
                  value={riskForm.maxDownloadsPerUser}
                  onChange={(e) => setRiskForm({ ...riskForm, maxDownloadsPerUser: Number(e.target.value) })}
                  className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-white outline-none tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-slate-300 font-semibold">Default Creator Revenue %</span>
                <input
                  type="number"
                  value={riskForm.creatorRevenueSharePct}
                  onChange={(e) => setRiskForm({ ...riskForm, creatorRevenueSharePct: Number(e.target.value) })}
                  className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-white outline-none tabular-nums"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-slate-300 font-semibold">24h Fraud Spend Limit (₦)</span>
                <input
                  type="number"
                  value={riskForm.autoLockFraudSpendLimit}
                  onChange={(e) => setRiskForm({ ...riskForm, autoLockFraudSpendLimit: Number(e.target.value) })}
                  className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-white outline-none tabular-nums"
                />
              </label>
            </div>

            <div className="space-y-2 pt-1">
              <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={riskForm.enforceDrmTokens}
                  onChange={(e) => setRiskForm({ ...riskForm, enforceDrmTokens: e.target.checked })}
                  className="accent-yellow-400"
                />
                Enforce HMAC DRM License Tokens on Offline Packages
              </label>
              <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={riskForm.antiPiracyWatermark}
                  onChange={(e) => setRiskForm({ ...riskForm, antiPiracyWatermark: e.target.checked })}
                  className="accent-yellow-400"
                />
                Render Dynamic Viewer Anti-Piracy Watermark in Cinema Player
              </label>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-xs"
            >
              Save Media Risk Controls
            </button>
          </form>

          {/* Real-Time Movie API Keys */}
          <form onSubmit={handleSaveCredentials} className="bg-[#0F172A] border border-white/10 rounded-2xl p-4 space-y-3 text-xs">
            <div className="font-black text-white uppercase tracking-wider flex items-center gap-1.5">
              <KeyRound className="w-4 h-4 text-yellow-400" />
              Real-Time Movie & Video API Keys (Server-Only)
            </div>
            <p className="text-[11px] text-slate-400">
              TVMaze & Apple iTunes feeds sync out-of-the-box. Add TMDB, OMDb, or YouTube Data keys below to expand real-time premiere feeds.
            </p>

            {[
              { label: "TMDB_API_KEY", state: tmdbKey, setter: setTmdbKey, meta: overview.credentials.TMDB_API_KEY },
              { label: "OMDB_API_KEY", state: omdbKey, setter: setOmdbKey, meta: overview.credentials.OMDB_API_KEY },
              { label: "YOUTUBE_API_KEY", state: youtubeKey, setter: setYoutubeKey, meta: overview.credentials.YOUTUBE_API_KEY },
              { label: "CDN_DRM_SECRET", state: drmSecret, setter: setDrmSecret, meta: overview.credentials.CDN_DRM_SECRET },
            ].map((field) => (
              <div key={field.label} className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-mono text-slate-300">{field.label}</span>
                  <span className={field.meta.configured ? "text-emerald-400 font-bold" : "text-slate-500"}>
                    {field.meta.configured ? `Saved (${field.meta.masked})` : "Not Set"}
                  </span>
                </div>
                <input
                  type="password"
                  value={field.state}
                  onChange={(e) => field.setter(e.target.value)}
                  placeholder={`Enter new ${field.label} (leave blank to keep)`}
                  className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-white outline-none focus:border-yellow-400 font-mono text-[11px]"
                />
              </div>
            ))}

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#1E3A8A] hover:bg-blue-700 text-white font-black text-xs"
            >
              Update Server API Keys
            </button>
          </form>

          {/* DMCA & Fraud Flag Moderation Queue */}
          <div className="lg:col-span-2 bg-[#0F172A] border border-white/10 rounded-2xl p-4 space-y-3">
            <div className="text-xs font-black text-white uppercase tracking-wider flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-yellow-400" />
              DMCA Takedowns, Piracy & Fraud Moderation Queue ({overview.mediaRiskFlags.length})
            </div>
            <div className="space-y-2">
              {overview.mediaRiskFlags.map((flg) => (
                <div
                  key={flg.id}
                  className="bg-[#0A1128] border border-white/10 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-black text-white">{flg.titleName}</span>
                      <span className="text-[10px] font-bold text-red-400">{flg.reason}</span>
                      <span className="text-[10px] text-slate-400">{flg.status}</span>
                    </div>
                    <p className="text-[11px] text-slate-300 mt-0.5">{flg.detail} · By {flg.reporterName}</p>
                  </div>

                  {flg.status === "OPEN" && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleResolveFlag(flg.id, "TAKEDOWN_APPLIED")}
                        className="px-2.5 py-1.5 rounded-lg bg-red-500/20 border border-red-400/40 text-red-300 font-bold"
                      >
                        DMCA Takedown
                      </button>
                      <button
                        type="button"
                        onClick={() => handleResolveFlag(flg.id, "RESOLVED")}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 font-bold flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        Resolve
                      </button>
                      <button
                        type="button"
                        onClick={() => handleResolveFlag(flg.id, "DISMISSED")}
                        className="px-2.5 py-1.5 rounded-lg bg-white/5 border border-white/10 text-slate-300 font-bold"
                      >
                        Dismiss
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
