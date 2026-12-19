import React, { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Globe,
  Power,
  RefreshCw,
  Save,
  ShieldCheck,
} from "lucide-react";
import type { CasinoAdminOverviewData } from "../../components/casino/types";

interface CasinoCompliancePanelProps {
  adminToken: string;
  onNotify: (type: "ok" | "err", msg: string) => void;
}

interface LicenseDraft {
  licensingMode: "ORIGINAL" | "LICENSED_RGS";
  aggregatorCode: string;
  contractId: string;
  licenseExpiresAt: string;
  jurisdictionAllowlistText: string;
  killSwitch: boolean;
}

export const CasinoCompliancePanel: React.FC<CasinoCompliancePanelProps> = ({
  adminToken,
  onNotify,
}) => {
  const [data, setData] = useState<CasinoAdminOverviewData | null>(null);
  const [loading, setLoading] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, LicenseDraft>>({});

  const authHeaders = useCallback(
    () => ({
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    }),
    [adminToken]
  );

  const hydrate = useCallback((overview: CasinoAdminOverviewData) => {
    const next: Record<string, LicenseDraft> = {};
    for (const g of overview.gameStats) {
      next[g.internalId] = {
        licensingMode: g.license?.licensingMode || "ORIGINAL",
        aggregatorCode: g.license?.aggregatorCode || "",
        contractId: g.license?.contractId || "",
        licenseExpiresAt: g.license?.licenseExpiresAt
          ? g.license.licenseExpiresAt.slice(0, 10)
          : "",
        jurisdictionAllowlistText: Array.isArray(g.license?.jurisdictionAllowlist)
          ? g.license.jurisdictionAllowlist.join(", ")
          : "NG",
        killSwitch: Boolean(g.license?.killSwitch),
      };
    }
    setDrafts(next);
  }, []);

  const loadCompliance = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/casino/admin/overview", {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load compliance overview.");
      setData(json as CasinoAdminOverviewData);
      hydrate(json as CasinoAdminOverviewData);
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Load failed.");
    } finally {
      setLoading(false);
    }
  }, [adminToken, hydrate, onNotify]);

  useEffect(() => {
    void loadCompliance();
  }, [loadCompliance]);

  const postCompliance = async (payload: Record<string, unknown>, key: string, msg: string) => {
    setSavingId(key);
    try {
      const res = await fetch("/api/casino/admin/compliance", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Compliance update failed.");
      setData(json as CasinoAdminOverviewData);
      hydrate(json as CasinoAdminOverviewData);
      onNotify("ok", msg);
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Compliance update failed.");
    } finally {
      setSavingId(null);
    }
  };

  const handleSaveLicense = (internalId: string, title: string, overrideKill?: boolean) => {
    const d = drafts[internalId];
    if (!d) return;
    const allowlist = d.jurisdictionAllowlistText
      .split(",")
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    void postCompliance(
      {
        licensePatch: {
          gameInternalId: internalId,
          licensingMode: d.licensingMode,
          aggregatorCode: d.aggregatorCode,
          contractId: d.contractId,
          licenseExpiresAt: d.licenseExpiresAt || null,
          jurisdictionAllowlist: allowlist.length > 0 ? allowlist : ["NG"],
          killSwitch: overrideKill !== undefined ? overrideKill : d.killSwitch,
        },
      },
      internalId,
      overrideKill !== undefined
        ? `${title} ${overrideKill ? "disabled via kill-switch" : "restored to active"}.`
        : `Updated licensing & jurisdiction rules for ${title}.`
    );
  };

  const handleExportAudit = async () => {
    setExporting(true);
    try {
      const res = await fetch("/api/casino/admin/audit-export", {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (!res.ok) throw new Error("Failed to export compliance audit JSON.");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `adsgamon-casino-compliance-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onNotify("ok", "Compliance audit report exported.");
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Export failed.");
    } finally {
      setExporting(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="py-12 text-center text-sm text-slate-400">
        Loading Brand, IP &amp; Licensing Controls...
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="space-y-6">
      {/* HEADER */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-white flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            Brand Integrity, IP &amp; Licensing Compliance Console
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Switch between AdSGamOn Originals and Licensed Aggregator feeds, manage contract IDs,
            enforce jurisdiction allowlists, and trigger instant kill-switches.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExportAudit()}
            className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {exporting ? "Exporting..." : "Export Audit JSON"}
          </button>
          <button
            type="button"
            onClick={() => void loadCompliance()}
            disabled={loading}
            className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-slate-200 flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* LEGAL DISCLAIMER BANNER */}
      <div className="bg-amber-500/10 border border-amber-400/30 rounded-2xl p-4 flex items-start gap-3 text-xs text-amber-100">
        <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <span className="font-black text-amber-300">Engineering Guidance Notice:</span> This console
          provides technical brand-safety, jurisdiction-gating, and RGS entitlement controls for{" "}
          <span className="font-mono">bet.adslivetv.xyz</span>. It does not constitute legal advice.
          Consult a licensed gaming attorney and applicable regulators before activating real-money
          wagering in any jurisdiction.
        </p>
      </div>

      {/* GLOBAL BRAND & ENV STATUS CARDS */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-5 space-y-3">
          <div className="text-[11px] font-bold uppercase text-slate-400">Global Brand Mode</div>
          <div className="flex gap-2">
            {(["ORIGINAL", "LICENSED_RGS"] as const).map((mode) => {
              const active = data.globalBrandMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  disabled={savingId === "GLOBAL_MODE"}
                  onClick={() =>
                    void postCompliance(
                      { globalBrandMode: mode },
                      "GLOBAL_MODE",
                      `Switched global brand mode to ${
                        mode === "ORIGINAL" ? "AdSGamOn Originals" : "Licensed Aggregator (RGS)"
                      }.`
                    )
                  }
                  className={`flex-1 py-2.5 rounded-xl text-xs font-black cursor-pointer transition-colors ${
                    active
                      ? "bg-yellow-400 text-[#0A1128]"
                      : "bg-[#0A1128] text-slate-300 border border-white/10 hover:bg-white/5"
                  }`}
                >
                  {mode === "ORIGINAL" ? "AdSGamOn Originals" : "Licensed RGS"}
                </button>
              );
            })}
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-300 pt-1 cursor-pointer">
            <input
              type="checkbox"
              checked={data.showOriginalEditionBadge}
              onChange={(e) =>
                void postCompliance(
                  { showOriginalEditionBadge: e.target.checked },
                  "BADGE_TOGGLE",
                  "Updated Original Edition badge visibility."
                )
              }
              className="accent-yellow-400"
            />
            Display &ldquo;Original Edition&rdquo; badge on game cards
          </label>
        </div>

        <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-5 space-y-2">
          <div className="text-[11px] font-bold uppercase text-slate-400">Enforcement Policy</div>
          <div className="text-xl font-black text-emerald-400 uppercase flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5" />
            {data.kpis.enforcementMode}
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Controlled via <span className="font-mono text-slate-300">CASINO_LICENSE_ENFORCEMENT</span>.
            All real-money spins pass server-side license, expiry, and region checks before debiting.
          </p>
        </div>

        <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-5 space-y-2">
          <div className="text-[11px] font-bold uppercase text-slate-400">External RGS Feed</div>
          <div
            className={`text-xl font-black flex items-center gap-2 ${
              data.kpis.rgsConfigured ? "text-emerald-400" : "text-amber-300"
            }`}
          >
            <Globe className="w-5 h-5" />
            {data.kpis.rgsConfigured ? "Connected (Server Env)" : "Not Configured"}
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Set <span className="font-mono text-slate-300">CASINO_RGS_API_URL</span> and{" "}
            <span className="font-mono text-slate-300">CASINO_RGS_API_KEY</span> in your server{" "}
            <span className="font-mono">.env</span> to unlock licensed third-party RGS titles.
          </p>
        </div>
      </div>

      {/* PER-GAME LICENSE & JURISDICTION MATRIX */}
      <div className="bg-[#0F172A] border border-white/10 rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-white/10">
          <h3 className="text-sm font-black text-white">
            Per-Game Entitlement, Contract ID &amp; Jurisdiction Allowlist
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#0A1128] text-[10px] uppercase text-slate-400">
              <tr>
                <th className="px-4 py-3">Title &amp; Badge</th>
                <th className="px-3 py-3">Mode</th>
                <th className="px-3 py-3">Aggregator Code</th>
                <th className="px-3 py-3">Contract / Audit Ref</th>
                <th className="px-3 py-3">Expiry</th>
                <th className="px-3 py-3">Regions (ISO)</th>
                <th className="px-3 py-3 text-center">Kill-Switch</th>
                <th className="px-4 py-3 text-right">Save</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {data.gameStats.map((g) => {
                const d = drafts[g.internalId] || {
                  licensingMode: "ORIGINAL" as const,
                  aggregatorCode: "",
                  contractId: "",
                  licenseExpiresAt: "",
                  jurisdictionAllowlistText: "NG",
                  killSwitch: false,
                };
                const patch = (p: Partial<LicenseDraft>) =>
                  setDrafts((prev) => ({ ...prev, [g.internalId]: { ...d, ...p } }));

                return (
                  <tr
                    key={g.internalId}
                    className={d.killSwitch ? "bg-rose-950/20" : "hover:bg-white/[0.02]"}
                  >
                    <td className="px-4 py-3">
                      <div className="font-bold text-white">{g.displayTitle}</div>
                      <div className="text-[10px] text-slate-400">
                        {g.studioBrand} · <span className="font-mono">{g.providerBadge}</span>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <select
                        value={d.licensingMode}
                        onChange={(e) =>
                          patch({
                            licensingMode: e.target.value as "ORIGINAL" | "LICENSED_RGS",
                          })
                        }
                        className="bg-[#0A1128] border border-white/15 rounded-lg px-2 py-1.5 text-slate-100 outline-none"
                      >
                        <option value="ORIGINAL">ORIGINAL</option>
                        <option value="LICENSED_RGS">LICENSED_RGS</option>
                      </select>
                    </td>
                    <td className="px-3 py-3">
                      <input
                        type="text"
                        value={d.aggregatorCode}
                        onChange={(e) => patch({ aggregatorCode: e.target.value })}
                        placeholder="e.g. ADS_INHOUSE"
                        className="w-32 bg-[#0A1128] border border-white/15 rounded-lg px-2 py-1.5 text-white font-mono outline-none"
                      />
                    </td>
                    <td className="px-3 py-3">
                      <input
                        type="text"
                        value={d.contractId}
                        onChange={(e) => patch({ contractId: e.target.value })}
                        placeholder="RNG-CERT-..."
                        className="w-36 bg-[#0A1128] border border-white/15 rounded-lg px-2 py-1.5 text-white font-mono outline-none"
                      />
                    </td>
                    <td className="px-3 py-3">
                      <input
                        type="date"
                        value={d.licenseExpiresAt}
                        onChange={(e) => patch({ licenseExpiresAt: e.target.value })}
                        className="bg-[#0A1128] border border-white/15 rounded-lg px-2 py-1.5 text-white font-mono outline-none"
                      />
                    </td>
                    <td className="px-3 py-3">
                      <input
                        type="text"
                        value={d.jurisdictionAllowlistText}
                        onChange={(e) => patch({ jurisdictionAllowlistText: e.target.value })}
                        placeholder="NG, GH, KE"
                        className="w-28 bg-[#0A1128] border border-white/15 rounded-lg px-2 py-1.5 text-white font-mono uppercase outline-none"
                      />
                    </td>
                    <td className="px-3 py-3 text-center">
                      <button
                        type="button"
                        disabled={savingId === g.internalId}
                        onClick={() =>
                          handleSaveLicense(g.internalId, g.displayTitle, !d.killSwitch)
                        }
                        className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black inline-flex items-center gap-1 cursor-pointer ${
                          d.killSwitch
                            ? "bg-rose-600 text-white"
                            : "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                        }`}
                      >
                        <Power className="w-3 h-3" />
                        {d.killSwitch ? "KILLED" : "LIVE"}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        disabled={savingId === g.internalId}
                        onClick={() => handleSaveLicense(g.internalId, g.displayTitle)}
                        className="px-3 py-1.5 rounded-lg bg-yellow-400 hover:bg-yellow-300 disabled:opacity-50 text-[#0A1128] font-black text-[11px] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" />
                        Save
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* BRAND AUDIT LOG */}
      <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-5 space-y-3">
        <h3 className="text-sm font-black text-white">Brand &amp; Licensing Audit Trail</h3>
        <div className="max-h-60 overflow-y-auto space-y-1.5 text-xs pr-1">
          {data.brandAuditLogs.length === 0 ? (
            <div className="text-slate-400 py-4 text-center">No compliance changes logged yet.</div>
          ) : (
            data.brandAuditLogs.slice(0, 30).map((entry) => (
              <div
                key={entry.id}
                className="bg-[#0A1128] border border-white/5 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <span className="font-black text-emerald-400 mr-2">{entry.change}</span>
                  <span className="text-white font-semibold mr-2">{entry.gameId}</span>
                </div>
                <span className="text-[10px] text-slate-500 font-mono">
                  {entry.actor} · {new Date(entry.createdAt).toLocaleString()}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
