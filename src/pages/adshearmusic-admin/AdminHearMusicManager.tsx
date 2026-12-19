import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  CheckCircle2,
  Download,
  ExternalLink,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  Trash2,
  Users,
  XCircle,
} from "lucide-react";
import { formatNaira } from "../../components/adsgamon/types";
import { resolveMusicCoverSrc } from "../../components/adshearmusic/musicAssets";
import {
  HearMusicAdminOverview,
  MusicStudioConfig,
  formatCompactCount,
} from "../../components/adshearmusic/types";

interface AdminHearMusicManagerProps {
  adminToken: string;
  onNotify: (type: "ok" | "err", msg: string) => void;
}

type AdminTab = "OVERVIEW" | "MODERATION" | "CREATORS" | "APIS_GUIDE" | "POLICIES_LOGS";

const API_GUIDE_STEPS = [
  {
    name: "Zero-Key Live APIs (Active Automatically)",
    envVars: "No API key needed",
    statusHint: "LIVE BY DEFAULT",
    url: "",
    steps: [
      "Deezer Global Top Charts (api.deezer.com) — pulls trending chart tracks, covers & 30s audio previews automatically.",
      "Apple Music RSS Top Songs (NG & US) + iTunes Search — pulls regional top charts, HD artwork, audio previews & music video previews.",
      "Audius Open Audio Discovery — streams full-length independent creator tracks with zero key required.",
    ],
  },
  {
    name: "Spotify Web API (New Releases & Metadata)",
    envVars: "SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET",
    statusHint: "OPTIONAL KEY",
    url: "https://developer.spotify.com/dashboard",
    steps: [
      "Go to the Spotify Developer Dashboard and sign in with your Spotify account.",
      "Click Create App, enter 'AdSHearMusic' as the app name, set a Redirect URI (e.g. https://yourdomain.com/callback), and accept the terms.",
      "Open Settings inside your new app, copy the Client ID and reveal/copy the Client Secret.",
      "Paste them in the vault above (or set them in your server .env file) and click Force Live Sync.",
    ],
  },
  {
    name: "YouTube Data API v3 (Trending Music Videos)",
    envVars: "YOUTUBE_API_KEY",
    statusHint: "OPTIONAL KEY",
    url: "https://console.cloud.google.com/apis/library/youtube.googleapis.com",
    steps: [
      "Open Google Cloud Console and select or create a project for AdSHearMusic.",
      "Navigate to APIs & Services -> Library, search for 'YouTube Data API v3', and click Enable.",
      "Go to APIs & Services -> Credentials -> Create Credentials -> API Key.",
      "Restrict the key to 'YouTube Data API v3', then paste it into the vault above or .env.",
    ],
  },
  {
    name: "Last.fm API (Global Chart Playcounts)",
    envVars: "LASTFM_API_KEY",
    statusHint: "OPTIONAL KEY",
    url: "https://www.last.fm/api/account/create",
    steps: [
      "Sign in to Last.fm and visit the Create API Account page.",
      "Fill in Application Name ('AdSHearMusic') and submit the form.",
      "Copy the generated API Key and save it in the vault above (or LASTFM_API_KEY in .env).",
    ],
  },
  {
    name: "Deezer App ID & Audius App Name (Optional Branding)",
    envVars: "DEEZER_APP_ID, AUDIUS_APP_NAME",
    statusHint: "OPTIONAL",
    url: "https://developers.deezer.com/myapps",
    steps: [
      "Both Deezer Charts and Audius Discovery already work without credentials.",
      "Optionally register an app on Deezer Developers to record your DEEZER_APP_ID and customize AUDIUS_APP_NAME (defaults to 'AdSHearMusic').",
    ],
  },
];

export const AdminHearMusicManager: React.FC<AdminHearMusicManagerProps> = ({
  adminToken,
  onNotify,
}) => {
  const [tab, setTab] = useState<AdminTab>("OVERVIEW");
  const [overview, setOverview] = useState<HearMusicAdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  // Moderation filters
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [trackQuery, setTrackQuery] = useState("");

  // API credential form (never pre-populated with raw secret values)
  const [keyDrafts, setKeyDrafts] = useState<Record<string, string>>({});
  const [savingKeys, setSavingKeys] = useState(false);

  // Studio config draft
  const [configDraft, setConfigDraft] = useState<MusicStudioConfig | null>(null);
  const [savingConfig, setSavingConfig] = useState(false);

  // Creator split edits
  const [splitEdits, setSplitEdits] = useState<Record<string, number>>({});

  const authHeaders = useMemo(
    () => ({
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    }),
    [adminToken]
  );

  const fetchOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/hearmusic/admin/overview", {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Unable to load AdSHearMusic admin data.");
      setOverview(json);
      setConfigDraft(json.studioConfig);
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Failed to load admin console.");
    } finally {
      setLoading(false);
    }
  }, [adminToken, onNotify]);

  useEffect(() => {
    void fetchOverview();
  }, [fetchOverview]);

  const handleForceSync = async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/hearmusic/admin/sync", {
        method: "POST",
        headers: authHeaders,
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Sync failed.");
      setOverview(json);
      setConfigDraft(json.studioConfig);
      onNotify(
        "ok",
        `Live sync complete — ${json.syncResult?.addedCount ?? 0} new track(s) added (${json.kpis?.publishedTracks ?? 0} published).`
      );
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Sync failed.");
    } finally {
      setSyncing(false);
    }
  };

  const handleExportBackup = async () => {
    try {
      const res = await fetch("/api/hearmusic/admin/export", {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (!res.ok) throw new Error("Export failed.");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `adshearmusic-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onNotify("ok", "Downloaded AdSHearMusic JSON backup.");
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Export failed.");
    }
  };

  const handleModerate = async (
    trackId: string,
    action: "PUBLISH" | "REJECT" | "ARCHIVE" | "FEATURE" | "UNFEATURE" | "DELETE",
    extra?: Record<string, unknown>
  ) => {
    try {
      const res = await fetch(`/api/hearmusic/admin/tracks/${encodeURIComponent(trackId)}/moderate`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ action, ...(extra || {}) }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Moderation failed.");
      setOverview(json);
      onNotify("ok", `Track action "${action}" applied.`);
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Moderation failed.");
    }
  };

  const handleCreatorStatus = async (
    creatorId: string,
    verificationStatus: "VERIFIED" | "PENDING" | "SUSPENDED"
  ) => {
    try {
      const royaltySplitPct = splitEdits[creatorId];
      const res = await fetch(`/api/hearmusic/admin/creators/${encodeURIComponent(creatorId)}/status`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          verificationStatus,
          ...(royaltySplitPct !== undefined ? { royaltySplitPct } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Update failed.");
      setOverview(json);
      onNotify("ok", `Creator updated to ${verificationStatus}.`);
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Update failed.");
    }
  };

  const handleSaveApiKeys = async (clearKeys: string[] = []) => {
    setSavingKeys(true);
    try {
      const res = await fetch("/api/hearmusic/admin/apis", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ credentials: keyDrafts, clearKeys }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Unable to save API settings.");
      setKeyDrafts({});
      setOverview((prev) => (prev ? { ...prev, apiStatus: json.apiStatus } : prev));
      onNotify(
        "ok",
        clearKeys.length > 0 ? "Cleared selected API credential." : "Saved server-side API credentials."
      );
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Save failed.");
    } finally {
      setSavingKeys(false);
    }
  };

  const handleSaveConfig = async () => {
    if (!configDraft) return;
    setSavingConfig(true);
    try {
      const res = await fetch("/api/hearmusic/admin/config", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify(configDraft),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Unable to save studio policies.");
      setOverview(json);
      setConfigDraft(json.studioConfig);
      onNotify("ok", "Studio & backend policies updated.");
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Save failed.");
    } finally {
      setSavingConfig(false);
    }
  };

  const filteredTracks = useMemo(() => {
    if (!overview) return [];
    const q = trackQuery.trim().toLowerCase();
    return overview.tracks.filter((t) => {
      const st = t.status || "PUBLISHED";
      const matchStatus = statusFilter === "ALL" || st === statusFilter;
      const matchQ =
        !q ||
        t.title.toLowerCase().includes(q) ||
        t.artistName.toLowerCase().includes(q) ||
        (t.sourceProvider || "").toLowerCase().includes(q);
      return matchStatus && matchQ;
    });
  }, [overview, statusFilter, trackQuery]);

  if (loading && !overview) {
    return (
      <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-10 text-center text-sm text-slate-400">
        Loading AdSHearMusic Studio & Backend Console...
      </div>
    );
  }

  if (!overview) return null;

  return (
    <div className="space-y-5">
      {/* Header Controls */}
      <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-yellow-400">
            AdSHearMusic Studio & Backend Control
          </p>
          <h2 className="text-xl font-black text-white mt-0.5">
            Catalog Moderation, Creator Accounts, Live APIs & Policies
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Last sync:{" "}
            {overview.syncStatus.lastSyncAt
              ? new Date(overview.syncStatus.lastSyncAt).toLocaleString()
              : "Pending"}{" "}
            · {overview.syncStatus.lastProvider}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={syncing}
            onClick={() => void handleForceSync()}
            className="px-4 py-2 rounded-xl bg-yellow-400 hover:bg-yellow-300 disabled:opacity-50 text-[#0A1128] text-xs font-black flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
            {syncing ? "Syncing Feeds..." : "Force Live Sync"}
          </button>
          <button
            type="button"
            onClick={() => void handleExportBackup()}
            className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-slate-200 flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" />
            Export Backup
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto bg-[#0F172A] border border-white/10 p-1 rounded-xl w-fit max-w-full">
        {(
          [
            { id: "OVERVIEW", label: "Overview", icon: Activity },
            {
              id: "MODERATION",
              label: `Moderation (${overview.kpis.pendingReview} pending)`,
              icon: ShieldCheck,
            },
            { id: "CREATORS", label: `Creators (${overview.kpis.totalCreators})`, icon: Users },
            { id: "APIS_GUIDE", label: "APIs & Setup Guide", icon: KeyRound },
            { id: "POLICIES_LOGS", label: "Policies & Logs", icon: SlidersHorizontal },
          ] as { id: AdminTab; label: string; icon: React.FC<{ className?: string }> }[]
        ).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-black flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                tab === item.id
                  ? "bg-yellow-400 text-[#0A1128]"
                  : "text-slate-300 hover:text-white hover:bg-white/5"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: OVERVIEW */}
      {tab === "OVERVIEW" && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: "Published Tracks", value: overview.kpis.publishedTracks, tone: "text-emerald-400" },
              { label: "Pending Review", value: overview.kpis.pendingReview, tone: "text-yellow-400" },
              { label: "Total Streams", value: formatCompactCount(overview.kpis.totalPlays), tone: "text-white" },
              { label: "Creator Accounts", value: overview.kpis.totalCreators, tone: "text-white" },
              { label: "Tips Revenue", value: formatNaira(overview.kpis.tipsRevenueNgn), tone: "text-emerald-400" },
              { label: "Master Unlocks", value: formatNaira(overview.kpis.unlocksRevenueNgn), tone: "text-yellow-400" },
              { label: "Offline Downloads", value: overview.kpis.downloadsCount, tone: "text-white" },
              { label: "Playlists", value: overview.kpis.totalPlaylists, tone: "text-white" },
            ].map((k) => (
              <div key={k.label} className="bg-[#0F172A] border border-white/10 rounded-xl p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{k.label}</p>
                <p className={`text-2xl font-black mt-1 tabular-nums ${k.tone}`}>{k.value}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-black text-white">Creator Roster by Role</h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {(["ARTIST", "MANAGER", "SONGWRITER", "DJ"] as const).map((r) => (
                  <div key={r} className="p-3 rounded-xl bg-[#0A1128] border border-white/10">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{r}</p>
                    <p className="text-xl font-black text-yellow-400 mt-1 tabular-nums">
                      {overview.kpis.creatorCountByRole?.[r] ?? 0}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-black text-white">Real-Time Feed Health</h3>
              <div className="space-y-2">
                {(overview.syncStatus.providerReport || []).length === 0 ? (
                  <p className="text-xs text-slate-400">
                    Click Force Live Sync to probe all 7 music providers.
                  </p>
                ) : (
                  (overview.syncStatus.providerReport || []).map((p) => (
                    <div
                      key={p.name}
                      className="flex items-center justify-between gap-3 py-1.5 border-b border-white/5 last:border-0 text-xs"
                    >
                      <span className="text-slate-200 font-semibold">{p.name}</span>
                      <span
                        className={`font-bold tabular-nums ${
                          p.status === "LIVE"
                            ? "text-emerald-400"
                            : p.status === "NEEDS_API_KEY"
                              ? "text-slate-400"
                              : "text-yellow-400"
                        }`}
                      >
                        {p.status} {p.fetchedCount > 0 ? `(${p.fetchedCount})` : ""}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CATALOG MODERATION */}
      {tab === "MODERATION" && (
        <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              value={trackQuery}
              onChange={(e) => setTrackQuery(e.target.value)}
              placeholder="Search track, artist, or provider..."
              className="px-3.5 py-2 rounded-xl bg-[#0A1128] border border-white/10 text-xs text-white w-full sm:w-72"
            />
            <div className="flex flex-wrap items-center gap-1 bg-[#0A1128] p-1 rounded-xl border border-white/10">
              {["ALL", "PENDING_REVIEW", "PUBLISHED", "DRAFT", "REJECTED", "ARCHIVED"].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatusFilter(s)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                    statusFilter === s ? "bg-yellow-400 text-[#0A1128]" : "text-slate-300 hover:text-white"
                  }`}
                >
                  {s.replace("_", " ")}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 max-h-[560px] overflow-y-auto pr-1">
            {filteredTracks.length === 0 ? (
              <p className="py-10 text-center text-xs text-slate-400">No tracks match this filter.</p>
            ) : (
              filteredTracks.map((t) => {
                const status = t.status || "PUBLISHED";
                return (
                  <div
                    key={t.id}
                    className="p-3 rounded-xl bg-[#0A1128] border border-white/10 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <img
                        src={resolveMusicCoverSrc(t.coverUrl, t.coverAsset)}
                        alt={t.title}
                        className="w-11 h-11 rounded-lg object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-white truncate">
                          {t.title}
                          {t.isFeaturedHero && (
                            <Star className="w-3.5 h-3.5 text-yellow-400 fill-yellow-400 inline ml-1.5" />
                          )}
                        </p>
                        <p className="text-xs text-slate-400 truncate">
                          {t.artistName} · {t.sourceProvider} · {t.mediaType} ·{" "}
                          <span
                            className={`font-bold ${
                              status === "PUBLISHED"
                                ? "text-emerald-400"
                                : status === "PENDING_REVIEW"
                                  ? "text-yellow-400"
                                  : status === "REJECTED"
                                    ? "text-rose-400"
                                    : "text-slate-400"
                            }`}
                          >
                            {status.replace("_", " ")}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {status !== "PUBLISHED" && (
                        <button
                          type="button"
                          onClick={() => void handleModerate(t.id, "PUBLISH")}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-500 text-[#0A1128] text-[11px] font-black cursor-pointer flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3 h-3" /> Publish
                        </button>
                      )}
                      {status !== "REJECTED" && (
                        <button
                          type="button"
                          onClick={() => void handleModerate(t.id, "REJECT")}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-500/20 text-rose-300 text-[11px] font-bold cursor-pointer flex items-center gap-1"
                        >
                          <XCircle className="w-3 h-3" /> Reject
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          void handleModerate(t.id, t.isFeaturedHero ? "UNFEATURE" : "FEATURE")
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-yellow-300 text-[11px] font-bold cursor-pointer"
                      >
                        {t.isFeaturedHero ? "Unfeature" : "Feature"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void handleModerate(t.id, "PUBLISH", {
                            priceTier: t.priceTier === "PREMIUM" ? "FREE" : "PREMIUM",
                            unlockPriceNgn: t.priceTier === "PREMIUM" ? 0 : 350,
                          })
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 text-[11px] font-bold cursor-pointer"
                      >
                        {t.priceTier === "PREMIUM" ? "Make Free" : "Set ₦350"}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleModerate(t.id, "DELETE")}
                        className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 cursor-pointer"
                        title="Delete"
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
      )}

      {/* TAB 3: CREATORS & ROLES */}
      {tab === "CREATORS" && (
        <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-5 space-y-4">
          <h3 className="text-base font-black text-white">
            Creator Accounts (Artists, Managers, Songwriters & DJs)
          </h3>
          {overview.creators.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-400">
              No creator studio accounts registered yet. Creators can sign up inside AdSHearMusic -&gt; Creator Studio.
            </p>
          ) : (
            <div className="space-y-3">
              {overview.creators.map((c) => (
                <div
                  key={c.id}
                  className="p-4 rounded-xl bg-[#0A1128] border border-white/10 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-sm font-black text-white">
                      {c.stageName}{" "}
                      <span className="text-xs font-bold text-yellow-400 ml-1">{c.role}</span>
                    </p>
                    <p className="text-xs text-slate-400">
                      {c.fullName} · {c.email} · {c.country}
                    </p>
                    <p className="text-xs text-slate-300 tabular-nums">
                      {c.tracksCount ?? 0} track(s) · {formatCompactCount(c.totalPlays ?? 0)} plays · Est.{" "}
                      {formatNaira(c.estEarningsNgn ?? 0)} ·{" "}
                      <span
                        className={`font-bold ${
                          c.verificationStatus === "VERIFIED"
                            ? "text-emerald-400"
                            : c.verificationStatus === "SUSPENDED"
                              ? "text-rose-400"
                              : "text-yellow-400"
                        }`}
                      >
                        {c.verificationStatus}
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <label className="text-[11px] text-slate-400 flex items-center gap-1">
                      Split %
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={splitEdits[c.id] ?? c.royaltySplitPct}
                        onChange={(e) =>
                          setSplitEdits((prev) => ({ ...prev, [c.id]: Number(e.target.value) }))
                        }
                        className="w-16 px-2 py-1 rounded-lg bg-[#0F172A] border border-white/10 text-xs text-white tabular-nums"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => void handleCreatorStatus(c.id, "VERIFIED")}
                      className="px-3 py-1.5 rounded-lg bg-emerald-500 text-[#0A1128] text-xs font-black cursor-pointer"
                    >
                      Verify
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCreatorStatus(c.id, "PENDING")}
                      className="px-3 py-1.5 rounded-lg bg-white/10 text-slate-200 text-xs font-bold cursor-pointer"
                    >
                      Pending
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCreatorStatus(c.id, "SUSPENDED")}
                      className="px-3 py-1.5 rounded-lg bg-rose-500/20 text-rose-300 text-xs font-bold cursor-pointer"
                    >
                      Suspend
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: APIS & STEP-BY-STEP SETUP GUIDE */}
      {tab === "APIS_GUIDE" && (
        <div className="space-y-5">
          <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-black text-white">Server-Side Music API Credentials</h3>
                <p className="text-xs text-slate-400">
                  Values are stored strictly on the backend and never exposed unmasked. Environment variables (.env) always take priority.
                </p>
              </div>
              <button
                type="button"
                disabled={savingKeys}
                onClick={() => void handleSaveApiKeys([])}
                className="px-4 py-2 rounded-xl bg-yellow-400 hover:bg-yellow-300 disabled:opacity-50 text-[#0A1128] text-xs font-black cursor-pointer"
              >
                {savingKeys ? "Saving..." : "Save Credentials"}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {overview.apiStatus.map((item) => (
                <div key={item.key} className="p-4 rounded-xl bg-[#0A1128] border border-white/10 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">{item.label}</span>
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider ${
                        item.configured ? "text-emerald-400" : "text-slate-400"
                      }`}
                    >
                      {item.configured ? `${item.source} · ${item.maskedValue}` : "NOT SET"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="password"
                      value={keyDrafts[item.key] || ""}
                      onChange={(e) =>
                        setKeyDrafts((prev) => ({ ...prev, [item.key]: e.target.value }))
                      }
                      placeholder={`Enter new ${item.key}...`}
                      className="flex-1 px-3 py-2 rounded-lg bg-[#0F172A] border border-white/10 text-xs font-mono text-white"
                    />
                    {item.source === "ADMIN_PANEL" && (
                      <button
                        type="button"
                        onClick={() => void handleSaveApiKeys([item.key])}
                        className="px-2.5 py-2 rounded-lg bg-rose-500/15 text-rose-300 text-[11px] font-bold cursor-pointer"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Step-by-Step Guide */}
          <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-5 space-y-4">
            <h3 className="text-base font-black text-white">
              Step-by-Step Guide to Get All Real-Time Music APIs
            </h3>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {API_GUIDE_STEPS.map((guide) => (
                <div key={guide.name} className="p-4 rounded-xl bg-[#0A1128] border border-white/10 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-black text-white">{guide.name}</p>
                      <p className="text-[11px] font-mono text-yellow-400 mt-0.5">{guide.envVars}</p>
                    </div>
                    {guide.url && (
                      <a
                        href={guide.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] font-bold text-emerald-400 hover:text-emerald-300 flex items-center gap-1 shrink-0"
                      >
                        Portal <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                  <ol className="list-decimal list-inside space-y-1.5 text-xs text-slate-300 leading-relaxed">
                    {guide.steps.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ol>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: BACKEND POLICIES & AUDIT LOGS */}
      {tab === "POLICIES_LOGS" && configDraft && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-5 space-y-4">
            <h3 className="text-base font-black text-white">Studio & Backend Policies</h3>

            <div className="space-y-3 text-xs text-slate-200">
              {(
                [
                  ["autoApproveVerifiedCreators", "Auto-publish uploads from verified creators"],
                  ["allowCreatorDirectUpload", "Allow creators to upload new audio/video files"],
                  ["allowFreeDownloads", "Allow free listeners to queue offline downloads"],
                  ["maintenanceMode", "Maintenance mode (pause new listening sessions)"],
                ] as [keyof MusicStudioConfig, string][]
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#0A1128] border border-white/10 cursor-pointer"
                >
                  <span>{label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(configDraft[key])}
                    onChange={(e) =>
                      setConfigDraft((prev) => (prev ? { ...prev, [key]: e.target.checked } : prev))
                    }
                    className="accent-yellow-400 w-4 h-4"
                  />
                </label>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs text-slate-300 space-y-1 block">
                <span>Max Upload Size (MB)</span>
                <input
                  type="number"
                  min={5}
                  max={50}
                  value={configDraft.maxUploadMb}
                  onChange={(e) =>
                    setConfigDraft((prev) =>
                      prev ? { ...prev, maxUploadMb: Number(e.target.value) } : prev
                    )
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#0A1128] border border-white/10 text-sm text-white tabular-nums"
                />
              </label>
              <label className="text-xs text-slate-300 space-y-1 block">
                <span>Platform Royalty Fee (%)</span>
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={configDraft.platformFeePct}
                  onChange={(e) =>
                    setConfigDraft((prev) =>
                      prev ? { ...prev, platformFeePct: Number(e.target.value) } : prev
                    )
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#0A1128] border border-white/10 text-sm text-white tabular-nums"
                />
              </label>
              <label className="text-xs text-slate-300 space-y-1 block">
                <span>Artist Tip Fee (%)</span>
                <input
                  type="number"
                  min={0}
                  max={40}
                  value={configDraft.tipFeePct}
                  onChange={(e) =>
                    setConfigDraft((prev) =>
                      prev ? { ...prev, tipFeePct: Number(e.target.value) } : prev
                    )
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#0A1128] border border-white/10 text-sm text-white tabular-nums"
                />
              </label>
              <label className="text-xs text-slate-300 space-y-1 block">
                <span>Auto-Sync Interval (min)</span>
                <input
                  type="number"
                  min={5}
                  max={120}
                  value={configDraft.syncIntervalMinutes}
                  onChange={(e) =>
                    setConfigDraft((prev) =>
                      prev ? { ...prev, syncIntervalMinutes: Number(e.target.value) } : prev
                    )
                  }
                  className="w-full px-3 py-2 rounded-xl bg-[#0A1128] border border-white/10 text-sm text-white tabular-nums"
                />
              </label>
            </div>

            <button
              type="button"
              disabled={savingConfig}
              onClick={() => void handleSaveConfig()}
              className="px-5 py-2.5 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] text-xs font-black cursor-pointer disabled:opacity-50"
            >
              {savingConfig ? "Saving..." : "Save Backend Policies"}
            </button>
          </div>

          <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-5 space-y-3">
            <h3 className="text-base font-black text-white">Administrative Audit Log</h3>
            <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
              {overview.auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="p-3 rounded-xl bg-[#0A1128] border border-white/10 text-xs space-y-0.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-yellow-400">{log.action}</span>
                    <span className="text-[10px] text-slate-500 tabular-nums">
                      {new Date(log.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-slate-200">
                    {log.actor} ({log.role}) · {log.target}
                  </p>
                  {log.detail && <p className="text-[11px] text-slate-400">{log.detail}</p>}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
