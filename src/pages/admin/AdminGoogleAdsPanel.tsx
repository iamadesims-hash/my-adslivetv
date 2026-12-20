import React, { useCallback, useEffect, useState } from "react";
import {
  Cloud,
  DollarSign,
  ExternalLink,
  Eye,
  Loader2,
  Megaphone,
  MousePointerClick,
  Plus,
  RefreshCw,
  Save,
  ToggleLeft,
  ToggleRight,
} from "lucide-react";
import { useFirebase } from "../../lib/FirebaseContext";

interface AdminAdSlot {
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
  enabled: boolean;
  rpmEstimateUsd: number;
  rewardImpressionNgn: number;
  rewardClickNgn: number;
  impressions: number;
  viewables: number;
  clicks: number;
  rewardedCompletions: number;
  estimatedRevenueUsd: number;
  userPayoutsNgn: number;
}

interface AdminAdsOverview {
  config: {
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
    walletBucket: "BONUS" | "MAIN";
    usdToNgnRate: number;
    userRevenueSharePct: number;
    defaultImpressionNgn: number;
    defaultClickNgn: number;
    defaultRewardedNgn: number;
    dailyUserCapNgn: number;
    customAdsTxtLines: string;
  };
  kpis: {
    totalImpressions: number;
    totalViewables: number;
    viewablePct: number;
    totalClicks: number;
    ctrPct: number;
    rewardedCompletions: number;
    estimatedRevenueUsd: number;
    estimatedRevenueNgn: number;
    totalUserPayoutsNgn: number;
    netMarginNgn: number;
    totalCoinsIssued: number;
  };
  networkSplit: Record<string, { impressions: number; clicks: number; revenueUsd: number; payoutsNgn: number }>;
  slots: AdminAdSlot[];
  recentEvents: Array<{
    id: string;
    slotName: string;
    network: string;
    eventType: string;
    estimatedRevenueUsd: number;
    userShareNgn: number;
    credited: boolean;
    createdAt: string;
  }>;
  adminLogs: Array<{
    id: string;
    action: string;
    target: string;
    detail: string;
    createdAt: string;
  }>;
}

interface AdminGoogleAdsPanelProps {
  adminToken: string;
  onNotify: (type: "ok" | "err", msg: string) => void;
}

function fmtNgn(v: number): string {
  return `₦${Number(v || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
}

export const AdminGoogleAdsPanel: React.FC<AdminGoogleAdsPanelProps> = ({
  adminToken,
  onNotify,
}) => {
  const [overview, setOverview] = useState<AdminAdsOverview | null>(null);
  const [cfg, setCfg] = useState<AdminAdsOverview["config"] | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [mirroring, setMirroring] = useState(false);
  const [busySlotId, setBusySlotId] = useState<string | null>(null);
  const [newSlotId, setNewSlotId] = useState("");
  const [newSlotName, setNewSlotName] = useState("");
  const { mirrorAdConfigToFirestore, firebaseUser, signInWithGoogle } = useFirebase();

  const headers = useCallback(
    () => ({
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    }),
    [adminToken]
  );

  const fetchOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/ads/admin/overview", {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load Ad Ops overview.");
      setOverview(json);
      setCfg(structuredClone(json.config));
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Failed to load Ad Ops.");
    } finally {
      setLoading(false);
    }
  }, [adminToken, onNotify]);

  useEffect(() => {
    void fetchOverview();
  }, [fetchOverview]);

  const handleSaveConfig = async () => {
    if (!cfg) return;
    setSaving(true);
    try {
      const res = await fetch("/api/ads/admin/config", {
        method: "POST",
        headers: headers(),
        body: JSON.stringify(cfg),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save Ad config.");
      setOverview(json);
      setCfg(structuredClone(json.config));
      onNotify("ok", "Google AdSense & Ad Manager settings saved. /ads.txt updated.");
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Save failed.");
    } finally {
      setSaving(false);
    }
  };

  const handleMirrorToFirebase = async () => {
    if (!cfg) return;
    if (!firebaseUser) {
      await signInWithGoogle();
      return;
    }
    setMirroring(true);
    try {
      await mirrorAdConfigToFirestore({
        configId: "global",
        adsenseEnabled: cfg.adsenseEnabled,
        adsensePublisherId: cfg.adsensePublisherId,
        autoAdsEnabled: cfg.autoAdsEnabled,
        gamEnabled: cfg.gamEnabled,
        gamNetworkCode: cfg.gamNetworkCode,
        anchorAdsEnabled: cfg.anchorAdsEnabled,
        vignetteAdsEnabled: cfg.vignetteAdsEnabled,
        rewardedAdsEnabled: cfg.rewardedAdsEnabled,
        usdToNgnRate: cfg.usdToNgnRate,
        userRevenueSharePct: cfg.userRevenueSharePct,
      });
      onNotify("ok", "Live Ad config mirrored to Cloud Firestore (/adConfig/global).");
    } catch (err) {
      onNotify(
        "err",
        err instanceof Error ? err.message : "Could not mirror config to Firestore (admin email required)."
      );
    } finally {
      setMirroring(false);
    }
  };

  const handleUpdateSlot = async (slot: Partial<AdminAdSlot> & { slotId: string }) => {
    setBusySlotId(slot.slotId);
    try {
      const res = await fetch("/api/ads/admin/slots", {
        method: "POST",
        headers: headers(),
        body: JSON.stringify(slot),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Slot update failed.");
      setOverview(json);
      onNotify("ok", `Updated slot '${slot.slotId}'.`);
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Slot update failed.");
    } finally {
      setBusySlotId(null);
    }
  };

  const handleAddSlot = async () => {
    if (!newSlotId.trim() || !newSlotName.trim()) return;
    await handleUpdateSlot({
      slotId: newSlotId.trim(),
      name: newSlotName.trim(),
      network: "HYBRID",
      format: "DISPLAY",
      placement: "Custom Placement",
      enabled: true,
      rpmEstimateUsd: 2.0,
      rewardImpressionNgn: 1.5,
      rewardClickNgn: 18,
    });
    setNewSlotId("");
    setNewSlotName("");
  };

  if (loading && !overview) {
    return (
      <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-12 text-center space-y-3">
        <Loader2 className="w-8 h-8 text-yellow-400 animate-spin mx-auto" />
        <p className="text-xs font-bold text-slate-300">Loading Google AdSense &amp; Ad Manager Ops...</p>
      </div>
    );
  }

  if (!overview || !cfg) {
    return (
      <div className="bg-[#0F172A] border border-red-400/30 rounded-2xl p-8 text-center space-y-3">
        <p className="text-sm font-bold text-red-300">Could not load Ad Ops overview.</p>
        <button
          type="button"
          onClick={fetchOverview}
          className="px-4 py-2 rounded-xl bg-yellow-400 text-[#0A1128] text-xs font-black cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-white flex items-center gap-2">
            <Megaphone className="w-5 h-5 text-yellow-400" />
            Google AdSense &amp; Ad Manager (Ad Ops)
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Isolated revenue control, Publisher ID / GAM Network Code, dynamic ads.txt, per-ad user payouts, and Cloud Firestore sync.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <a
            href="/ads.txt"
            target="_blank"
            rel="noreferrer"
            className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-sky-300 flex items-center gap-1"
          >
            /ads.txt <ExternalLink className="w-3 h-3" />
          </a>
          <button
            type="button"
            onClick={handleMirrorToFirebase}
            disabled={mirroring}
            className="px-3.5 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/35 text-sky-200 text-xs font-black flex items-center gap-1.5 cursor-pointer"
          >
            {mirroring ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Cloud className="w-3.5 h-3.5" />}
            {firebaseUser ? "Sync to Firestore" : "Connect Firebase Admin"}
          </button>
          <button
            type="button"
            onClick={fetchOverview}
            disabled={loading}
            className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-[#0F172A] border border-emerald-400/25 rounded-2xl p-4">
          <div className="text-[11px] font-bold text-slate-400 flex items-center justify-between">
            <span>Est. Ad Revenue</span>
            <DollarSign className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-xl font-black text-emerald-300 mt-1">
            ${overview.kpis.estimatedRevenueUsd.toFixed(4)}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">{fmtNgn(overview.kpis.estimatedRevenueNgn)}</div>
        </div>

        <div className="bg-[#0F172A] border border-yellow-400/25 rounded-2xl p-4">
          <div className="text-[11px] font-bold text-slate-400">Net Margin (NGN)</div>
          <div className={`text-xl font-black mt-1 ${overview.kpis.netMarginNgn >= 0 ? "text-yellow-300" : "text-red-300"}`}>
            {fmtNgn(overview.kpis.netMarginNgn)}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">Paid users: {fmtNgn(overview.kpis.totalUserPayoutsNgn)}</div>
        </div>

        <div className="bg-[#0F172A] border border-sky-400/25 rounded-2xl p-4">
          <div className="text-[11px] font-bold text-slate-400 flex items-center justify-between">
            <span>Impressions</span>
            <Eye className="w-4 h-4 text-sky-400" />
          </div>
          <div className="text-xl font-black text-white mt-1">{overview.kpis.totalImpressions.toLocaleString()}</div>
          <div className="text-[10px] text-sky-300 mt-0.5">Viewable: {overview.kpis.viewablePct}%</div>
        </div>

        <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-4">
          <div className="text-[11px] font-bold text-slate-400 flex items-center justify-between">
            <span>Clicks &amp; CTR</span>
            <MousePointerClick className="w-4 h-4 text-amber-300" />
          </div>
          <div className="text-xl font-black text-white mt-1">{overview.kpis.totalClicks.toLocaleString()}</div>
          <div className="text-[10px] text-amber-300 mt-0.5">CTR: {overview.kpis.ctrPct}%</div>
        </div>

        <div className="bg-[#0F172A] border border-purple-400/25 rounded-2xl p-4">
          <div className="text-[11px] font-bold text-slate-400">Rewarded Ads</div>
          <div className="text-xl font-black text-purple-300 mt-1">{overview.kpis.rewardedCompletions}</div>
          <div className="text-[10px] text-slate-400 mt-0.5">{overview.kpis.totalCoinsIssued} AdsCoins issued</div>
        </div>
      </div>

      {/* Global AdSense & GAM Configuration */}
      <section className="bg-[#0F172A] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-black text-white">Network Credentials &amp; Revenue Share Rules</h3>
          <button
            type="button"
            onClick={handleSaveConfig}
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Save Ad Network Config
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          <label className="space-y-1">
            <span className="text-slate-400 font-bold">AdSense Publisher ID (ca-pub-...)</span>
            <input
              type="text"
              value={cfg.adsensePublisherId}
              onChange={(e) => setCfg({ ...cfg, adsensePublisherId: e.target.value })}
              placeholder="ca-pub-1234567890123456"
              className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-white outline-none focus:border-yellow-400"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400 font-bold">Google Ad Manager Network Code</span>
            <input
              type="text"
              value={cfg.gamNetworkCode}
              onChange={(e) => setCfg({ ...cfg, gamNetworkCode: e.target.value })}
              placeholder="21800000000"
              className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-white outline-none focus:border-yellow-400"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400 font-bold">IMA VAST Pre-Roll Tag URL</span>
            <input
              type="text"
              value={cfg.gamImaVastTagUrl}
              onChange={(e) => setCfg({ ...cfg, gamImaVastTagUrl: e.target.value })}
              placeholder="https://pubads.g.doubleclick.net/gampad/ads?..."
              className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-white outline-none focus:border-yellow-400"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400 font-bold">User Revenue Share (%)</span>
            <input
              type="number"
              value={cfg.userRevenueSharePct}
              onChange={(e) => setCfg({ ...cfg, userRevenueSharePct: Number(e.target.value) })}
              min={0}
              max={95}
              className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-white outline-none focus:border-yellow-400"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400 font-bold">USD → NGN FX Rate</span>
            <input
              type="number"
              value={cfg.usdToNgnRate}
              onChange={(e) => setCfg({ ...cfg, usdToNgnRate: Number(e.target.value) })}
              min={100}
              className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-white outline-none focus:border-yellow-400"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400 font-bold">Daily User Ad Cap (₦)</span>
            <input
              type="number"
              value={cfg.dailyUserCapNgn}
              onChange={(e) => setCfg({ ...cfg, dailyUserCapNgn: Number(e.target.value) })}
              className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-white outline-none focus:border-yellow-400"
            />
          </label>
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          {(
            [
              ["adsenseEnabled", "AdSense Active"],
              ["gamEnabled", "GAM / GPT Active"],
              ["autoAdsEnabled", "Auto Ads"],
              ["anchorAdsEnabled", "Anchor Ads"],
              ["rewardedAdsEnabled", "Rewarded Ads"],
              ["userAdRewardsEnabled", "User Per-Ad Earnings"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setCfg({ ...cfg, [key]: !cfg[key] })}
              className={`px-3 py-1.5 rounded-xl font-bold border flex items-center gap-1.5 cursor-pointer ${
                cfg[key]
                  ? "bg-emerald-500/15 border-emerald-400/35 text-emerald-300"
                  : "bg-white/5 border-white/10 text-slate-400"
              }`}
            >
              {cfg[key] ? <ToggleRight className="w-4 h-4" /> : <ToggleLeft className="w-4 h-4" />}
              {label}
            </button>
          ))}
        </div>

        <label className="block space-y-1 text-xs">
          <span className="text-slate-400 font-bold">Extra ads.txt Authorized Sellers Lines (one per line)</span>
          <textarea
            rows={2}
            value={cfg.customAdsTxtLines}
            onChange={(e) => setCfg({ ...cfg, customAdsTxtLines: e.target.value })}
            placeholder="google.com, pub-0000000000000000, DIRECT, f08c47fec0942fa0"
            className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-white font-mono outline-none focus:border-yellow-400"
          />
        </label>
      </section>

      {/* Ad Slot Inventory */}
      <section className="bg-[#0F172A] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-black text-white">All Ad Placements ({overview.slots.length})</h3>
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              placeholder="new_slot_id"
              value={newSlotId}
              onChange={(e) => setNewSlotId(e.target.value)}
              className="w-32 bg-[#0A1128] border border-white/15 rounded-lg px-2 py-1.5 text-xs text-white outline-none focus:border-yellow-400"
            />
            <input
              type="text"
              placeholder="Slot Name"
              value={newSlotName}
              onChange={(e) => setNewSlotName(e.target.value)}
              className="w-36 bg-[#0A1128] border border-white/15 rounded-lg px-2 py-1.5 text-xs text-white outline-none focus:border-yellow-400"
            />
            <button
              type="button"
              onClick={handleAddSlot}
              className="px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/35 text-emerald-300 text-xs font-black flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="text-[10px] uppercase text-slate-400 border-b border-white/10">
                <th className="py-2 pr-3">Placement</th>
                <th className="py-2 pr-3">Network / Format</th>
                <th className="py-2 pr-3">Stats</th>
                <th className="py-2 pr-3">eCPM / Payouts</th>
                <th className="py-2 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {overview.slots.map((s) => (
                <tr key={s.slotId}>
                  <td className="py-2.5 pr-3">
                    <div className="font-bold text-white">{s.name}</div>
                    <div className="text-[10px] text-slate-500 font-mono">{s.slotId} · {s.placement}</div>
                  </td>
                  <td className="py-2.5 pr-3 whitespace-nowrap">
                    <span className="text-sky-300 font-bold">{s.network}</span>
                    <span className="text-slate-400 ml-1">· {s.format}</span>
                  </td>
                  <td className="py-2.5 pr-3 whitespace-nowrap text-slate-300">
                    {s.impressions} imp · {s.clicks} clk
                  </td>
                  <td className="py-2.5 pr-3 whitespace-nowrap">
                    <span className="text-emerald-300 font-bold">${s.rpmEstimateUsd} eCPM</span>
                    <span className="text-slate-400 ml-1.5">₦{s.rewardImpressionNgn}/₦{s.rewardClickNgn}</span>
                  </td>
                  <td className="py-2.5 text-right">
                    <button
                      type="button"
                      disabled={busySlotId === s.slotId}
                      onClick={() => handleUpdateSlot({ slotId: s.slotId, enabled: !s.enabled })}
                      className={`px-2.5 py-1 rounded-lg text-[10px] font-black border cursor-pointer ${
                        s.enabled
                          ? "bg-emerald-500/15 border-emerald-400/35 text-emerald-300"
                          : "bg-red-500/15 border-red-400/35 text-red-300"
                      }`}
                    >
                      {s.enabled ? "LIVE" : "PAUSED"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Recent Events + Audit Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="bg-[#0F172A] border border-white/10 rounded-2xl p-4 space-y-2.5">
          <h3 className="text-sm font-black text-white">Recent Ad Events</h3>
          <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1 text-xs">
            {overview.recentEvents.slice(0, 15).map((ev) => (
              <div key={ev.id} className="bg-[#0A1128] border border-white/10 rounded-lg px-3 py-1.5 flex items-center justify-between gap-2">
                <div className="truncate text-slate-200">
                  <span className="font-bold text-sky-300">{ev.network}</span> · {ev.slotName} ({ev.eventType})
                </div>
                <span className="font-bold text-emerald-300 shrink-0">
                  {ev.credited ? `+${fmtNgn(ev.userShareNgn)}` : `$${ev.estimatedRevenueUsd.toFixed(4)}`}
                </span>
              </div>
            ))}
            {overview.recentEvents.length === 0 && (
              <p className="text-xs text-slate-500 py-4 text-center">No ad impressions tracked yet.</p>
            )}
          </div>
        </section>

        <section className="bg-[#0F172A] border border-white/10 rounded-2xl p-4 space-y-2.5">
          <h3 className="text-sm font-black text-white">Ad Ops Audit Log</h3>
          <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1 text-xs">
            {overview.adminLogs.slice(0, 15).map((log) => (
              <div key={log.id} className="bg-[#0A1128] border border-white/10 rounded-lg px-3 py-1.5 space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-yellow-300">{log.action}</span>
                  <span className="text-[10px] text-slate-500">{new Date(log.createdAt).toLocaleString()}</span>
                </div>
                <div className="text-[11px] text-slate-300">{log.target} · {log.detail}</div>
              </div>
            ))}
            {overview.adminLogs.length === 0 && (
              <p className="text-xs text-slate-500 py-4 text-center">No Ad Ops changes yet.</p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
