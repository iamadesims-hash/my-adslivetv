import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Coins,
  Gift,
  Loader2,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet,
  Zap,
} from "lucide-react";
import type {
  ExpressActionType,
  ExpressAdminOverview,
  ExpressRateRule,
} from "../../components/earnings/types";

interface AdminEarningsExpressPanelProps {
  adminToken: string;
  onNotify: (type: "ok" | "err", msg: string) => void;
}

const ACTION_KEYS: ExpressActionType[] = [
  "CLICK",
  "VISIT",
  "WATCH_STREAM",
  "UPLOAD_EXPRESS",
  "DOWNLOAD_EXPRESS",
];

function formatNgn(val: number): string {
  return `₦${Number(val || 0).toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

export const AdminEarningsExpressPanel: React.FC<AdminEarningsExpressPanelProps> = ({
  adminToken,
  onNotify,
}) => {
  const [overview, setOverview] = useState<ExpressAdminOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [auditingUserId, setAuditingUserId] = useState<string | null>(null);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [dropAmounts, setDropAmounts] = useState<Record<string, string>>({});

  // Editable config draft
  const [enabledDraft, setEnabledDraft] = useState(true);
  const [walletBucketDraft, setWalletBucketDraft] = useState<"BONUS" | "MAIN">("BONUS");
  const [budgetDraft, setBudgetDraft] = useState("2500000");
  const [ratesDraft, setRatesDraft] = useState<Record<ExpressActionType, ExpressRateRule> | null>(
    null
  );

  const authHeaders = useCallback(
    () => ({
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    }),
    [adminToken]
  );

  const applyOverview = useCallback((json: ExpressAdminOverview) => {
    setOverview(json);
    setEnabledDraft(Boolean(json.config.enabled));
    setWalletBucketDraft(json.config.walletBucket === "MAIN" ? "MAIN" : "BONUS");
    setBudgetDraft(String(json.config.dailyGlobalBudgetNgn || 2500000));
    setRatesDraft(structuredClone(json.config.rates));
  }, []);

  const fetchOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/earnings/admin/overview", {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load Earnings Express overview.");
      applyOverview(json);
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Could not load overview.");
    } finally {
      setLoading(false);
    }
  }, [adminToken, applyOverview, onNotify]);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  const handleRateField = (
    actionType: ExpressActionType,
    field: "rewardNgn" | "rewardCoins" | "cooldownSec" | "dailyCap",
    value: string
  ) => {
    setRatesDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        [actionType]: {
          ...prev[actionType],
          [field]: Number(value),
        },
      };
    });
  };

  const handleSaveConfig = async () => {
    if (!ratesDraft) return;
    setSaving(true);
    try {
      const res = await fetch("/api/earnings/admin/config", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          enabled: enabledDraft,
          walletBucket: walletBucketDraft,
          dailyGlobalBudgetNgn: Number(budgetDraft) || 2500000,
          rates: ratesDraft,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save configuration.");
      applyOverview(json);
      onNotify("ok", "Earnings Express rates, budget & switches saved.");
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Config save failed.");
    } finally {
      setSaving(false);
    }
  };

  const handleUserAction = async (
    userId: string,
    action: "SUSPEND" | "UNSUSPEND" | "BONUS_DROP",
    amountNgn = 0
  ) => {
    setBusyUserId(userId);
    try {
      const res = await fetch(`/api/earnings/admin/users/${encodeURIComponent(userId)}/action`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          action,
          amountNgn,
          reason:
            action === "BONUS_DROP"
              ? "Admin Express Bonus Drop"
              : action === "SUSPEND"
              ? "Suspended via Admin Earnings Console"
              : "Restored via Admin Earnings Console",
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "User action failed.");
      applyOverview(json);
      if (action === "BONUS_DROP") {
        setDropAmounts((prev) => ({ ...prev, [userId]: "" }));
        onNotify("ok", `Dropped ${formatNgn(amountNgn)} bonus successfully.`);
      } else {
        onNotify("ok", action === "SUSPEND" ? "Earner suspended." : "Earner restored.");
      }
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Action failed.");
    } finally {
      setBusyUserId(null);
    }
  };

  const handleFraudAudit = async (userId: string) => {
    setAuditingUserId(userId);
    try {
      const res = await fetch(`/api/earnings/admin/ai/fraud-audit/${encodeURIComponent(userId)}`, {
        method: "POST",
        headers: authHeaders(),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "AI fraud audit failed.");
      if (json.overview) applyOverview(json.overview);
      onNotify(
        json.audit?.verdict === "HIGH_RISK" ? "err" : "ok",
        `Fraud Audit: ${json.audit?.riskScore}/100 (${json.audit?.verdict})`
      );
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Fraud audit failed.");
    } finally {
      setAuditingUserId(null);
    }
  };

  if (loading && !overview) {
    return (
      <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-12 text-center space-y-3">
        <Loader2 className="w-8 h-8 text-yellow-400 animate-spin mx-auto" />
        <p className="text-xs font-bold text-slate-300">Loading Earnings Express Admin Console...</p>
      </div>
    );
  }

  if (!overview || !ratesDraft) {
    return (
      <div className="bg-[#0F172A] border border-red-400/30 rounded-2xl p-8 text-center space-y-3">
        <p className="text-sm font-bold text-red-300">Could not load Earnings Express telemetry.</p>
        <button
          type="button"
          onClick={fetchOverview}
          className="px-4 py-2 rounded-xl bg-yellow-400 text-[#0A1128] text-xs font-black cursor-pointer"
        >
          Retry Sync
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-white flex items-center gap-2">
            <Zap className="w-5 h-5 text-emerald-400" />
            Earnings &amp; Rewards Express Control
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Isolated server-side rate matrix, daily budget caps, manual bonus drops, and AI fraud auditing ({overview.config.aiModel}).
          </p>
        </div>
        <button
          type="button"
          onClick={fetchOverview}
          disabled={loading}
          className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Sync Express
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-[#0F172A] border border-emerald-400/25 rounded-2xl p-4">
          <div className="text-[11px] font-bold text-slate-400 flex items-center justify-between">
            <span>Total Paid Out</span>
            <Wallet className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-xl font-black text-emerald-300 mt-1">
            {formatNgn(overview.kpis.totalDistributedNgn)}
          </div>
        </div>

        <div className="bg-[#0F172A] border border-yellow-400/25 rounded-2xl p-4">
          <div className="text-[11px] font-bold text-slate-400">Daily Budget Used</div>
          <div className="text-xl font-black text-yellow-300 mt-1">
            {overview.kpis.budgetUsedPct}%
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">
            {formatNgn(overview.kpis.dailyBudgetSpentNgn)} /{" "}
            {formatNgn(overview.kpis.dailyGlobalBudgetNgn)}
          </div>
        </div>

        <div className="bg-[#0F172A] border border-sky-400/25 rounded-2xl p-4">
          <div className="text-[11px] font-bold text-slate-400 flex items-center justify-between">
            <span>AdsCoins Issued</span>
            <Coins className="w-4 h-4 text-sky-400" />
          </div>
          <div className="text-xl font-black text-white mt-1">
            {overview.kpis.totalCoinsIssued.toLocaleString()}
          </div>
        </div>

        <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-4">
          <div className="text-[11px] font-bold text-slate-400 flex items-center justify-between">
            <span>Active Earners</span>
            <Users className="w-4 h-4 text-indigo-300" />
          </div>
          <div className="text-xl font-black text-white mt-1">{overview.kpis.activeEarners}</div>
          <div className="text-[10px] text-slate-400 mt-0.5">{overview.kpis.totalEvents} events</div>
        </div>

        <div className="bg-[#0F172A] border border-red-400/25 rounded-2xl p-4">
          <div className="text-[11px] font-bold text-slate-400 flex items-center justify-between">
            <span>Flagged Earners</span>
            <AlertTriangle className="w-4 h-4 text-red-400" />
          </div>
          <div className="text-xl font-black text-red-300 mt-1">{overview.kpis.flaggedEarners}</div>
        </div>
      </div>

      {/* Global Switches & Rate Matrix */}
      <section className="bg-[#0F172A] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setEnabledDraft((v) => !v)}
              className={`px-4 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 border cursor-pointer ${
                enabledDraft
                  ? "bg-emerald-500/15 border-emerald-400/40 text-emerald-300"
                  : "bg-red-500/15 border-red-400/40 text-red-300"
              }`}
            >
              {enabledDraft ? (
                <>
                  <PlayCircle className="w-4 h-4" /> System Enabled
                </>
              ) : (
                <>
                  <PauseCircle className="w-4 h-4" /> System Paused
                </>
              )}
            </button>

            <label className="flex items-center gap-2 text-xs text-slate-300">
              <span>Wallet Bucket:</span>
              <select
                value={walletBucketDraft}
                onChange={(e) => setWalletBucketDraft(e.target.value as "BONUS" | "MAIN")}
                className="bg-[#0A1128] border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none focus:border-yellow-400"
              >
                <option value="BONUS">BONUS Wallet</option>
                <option value="MAIN">MAIN Wallet</option>
              </select>
            </label>

            <label className="flex items-center gap-2 text-xs text-slate-300">
              <span>Daily Budget (₦):</span>
              <input
                type="number"
                value={budgetDraft}
                onChange={(e) => setBudgetDraft(e.target.value)}
                min={1000}
                className="w-32 bg-[#0A1128] border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none focus:border-yellow-400"
              />
            </label>
          </div>

          <button
            type="button"
            onClick={handleSaveConfig}
            disabled={saving}
            className="px-4 py-2 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Save Rates &amp; Settings
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="text-[10px] uppercase text-slate-400 border-b border-white/10">
                <th className="py-2 pr-3">Action</th>
                <th className="py-2 pr-3">Reward (₦)</th>
                <th className="py-2 pr-3">AdsCoins</th>
                <th className="py-2 pr-3">Cooldown (s)</th>
                <th className="py-2 pr-3">Daily Cap</th>
                <th className="py-2 text-right">Paid Stats</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {ACTION_KEYS.map((key) => {
                const rule = ratesDraft[key];
                const stat = overview.breakdown[key] || { count: 0, totalNgn: 0, totalCoins: 0 };
                if (!rule) return null;
                return (
                  <tr key={key}>
                    <td className="py-2.5 pr-3">
                      <div className="font-bold text-white">{rule.label}</div>
                      <div className="text-[10px] text-slate-500 font-mono">{key}</div>
                    </td>
                    <td className="py-2.5 pr-3">
                      <input
                        type="number"
                        value={rule.rewardNgn}
                        onChange={(e) => handleRateField(key, "rewardNgn", e.target.value)}
                        className="w-24 bg-[#0A1128] border border-white/15 rounded-lg px-2 py-1 text-white outline-none focus:border-yellow-400"
                      />
                    </td>
                    <td className="py-2.5 pr-3">
                      <input
                        type="number"
                        value={rule.rewardCoins}
                        onChange={(e) => handleRateField(key, "rewardCoins", e.target.value)}
                        className="w-24 bg-[#0A1128] border border-white/15 rounded-lg px-2 py-1 text-white outline-none focus:border-yellow-400"
                      />
                    </td>
                    <td className="py-2.5 pr-3">
                      <input
                        type="number"
                        value={rule.cooldownSec}
                        onChange={(e) => handleRateField(key, "cooldownSec", e.target.value)}
                        className="w-20 bg-[#0A1128] border border-white/15 rounded-lg px-2 py-1 text-white outline-none focus:border-yellow-400"
                      />
                    </td>
                    <td className="py-2.5 pr-3">
                      <input
                        type="number"
                        value={rule.dailyCap}
                        onChange={(e) => handleRateField(key, "dailyCap", e.target.value)}
                        className="w-20 bg-[#0A1128] border border-white/15 rounded-lg px-2 py-1 text-white outline-none focus:border-yellow-400"
                      />
                    </td>
                    <td className="py-2.5 text-right whitespace-nowrap">
                      <span className="font-black text-emerald-300">{formatNgn(stat.totalNgn)}</span>
                      <span className="text-slate-400 ml-1.5">({stat.count})</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Earners Table & AI Fraud Audit */}
      <section className="bg-[#0F172A] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-3">
        <h3 className="text-base font-black text-white flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-sky-400" />
          Earners, Risk Scores &amp; AI Fraud Audit
        </h3>
        {overview.earners.length === 0 ? (
          <p className="text-xs text-slate-400 py-6 text-center">No member earning profiles yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="text-[10px] uppercase text-slate-400 border-b border-white/10">
                  <th className="py-2 pr-3">Member</th>
                  <th className="py-2 pr-3">Today / Total</th>
                  <th className="py-2 pr-3">Tier &amp; Streak</th>
                  <th className="py-2 pr-3">Fraud Verdict</th>
                  <th className="py-2 pr-3">Bonus Drop</th>
                  <th className="py-2 text-right">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {overview.earners.map((u) => {
                  const badgeClass =
                    u.fraudVerdict === "HIGH_RISK"
                      ? "bg-red-500/20 text-red-300 border-red-400/40"
                      : u.fraudVerdict === "WATCHLIST"
                      ? "bg-amber-500/20 text-amber-300 border-amber-400/40"
                      : "bg-emerald-500/15 text-emerald-300 border-emerald-400/30";
                  return (
                    <tr key={u.userId}>
                      <td className="py-2.5 pr-3">
                        <div className="font-bold text-white">{u.displayName}</div>
                        <div className="text-[10px] text-slate-500 font-mono">{u.userId}</div>
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <div className="font-black text-emerald-300">{formatNgn(u.todayEarnedNgn)}</div>
                        <div className="text-[10px] text-slate-400">
                          Total {formatNgn(u.totalEarnedNgn)} · {u.totalCoins} XP
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <div className="text-white font-semibold">{u.tier}</div>
                        <div className="text-[10px] text-amber-300">{u.currentStreakDays}d streak</div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded border text-[10px] font-black ${badgeClass}`}>
                          {u.fraudVerdict} · {u.fraudScore}
                        </span>
                        {u.fraudReasons.length > 0 && (
                          <div className="text-[10px] text-slate-400 mt-0.5 max-w-[200px] truncate" title={u.fraudReasons.join(" | ")}>
                            {u.fraudReasons[0]}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            placeholder="₦"
                            value={dropAmounts[u.userId] || ""}
                            onChange={(e) =>
                              setDropAmounts((prev) => ({ ...prev, [u.userId]: e.target.value }))
                            }
                            className="w-20 bg-[#0A1128] border border-white/15 rounded-lg px-2 py-1 text-white outline-none focus:border-yellow-400"
                          />
                          <button
                            type="button"
                            disabled={busyUserId === u.userId || !(Number(dropAmounts[u.userId]) > 0)}
                            onClick={() =>
                              handleUserAction(u.userId, "BONUS_DROP", Number(dropAmounts[u.userId]))
                            }
                            className="p-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/30 text-emerald-300 cursor-pointer disabled:opacity-40"
                            title="Send Bonus Drop"
                          >
                            <Gift className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => handleFraudAudit(u.userId)}
                          disabled={auditingUserId === u.userId}
                          className="px-2.5 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/30 text-sky-200 text-[10px] font-black inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          {auditingUserId === u.userId ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Sparkles className="w-3 h-3" />
                          )}
                          AI Audit
                        </button>
                        <button
                          type="button"
                          disabled={busyUserId === u.userId}
                          onClick={() =>
                            handleUserAction(u.userId, u.suspended ? "UNSUSPEND" : "SUSPEND")
                          }
                          className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black inline-flex items-center gap-1 border cursor-pointer disabled:opacity-50 ${
                            u.suspended
                              ? "bg-emerald-500/20 border-emerald-400/30 text-emerald-300"
                              : "bg-red-500/20 border-red-400/30 text-red-300"
                          }`}
                        >
                          {u.suspended ? (
                            <>
                              <CheckCircle2 className="w-3 h-3" /> Restore
                            </>
                          ) : (
                            <>
                              <Ban className="w-3 h-3" /> Suspend
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Recent Events + Admin Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="bg-[#0F172A] border border-white/10 rounded-2xl p-4 space-y-3">
          <h3 className="text-sm font-black text-white">Recent Payout Events</h3>
          <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1 text-xs">
            {overview.recentEvents.slice(0, 20).map((ev) => (
              <div
                key={ev.id}
                className="bg-[#0A1128] border border-white/10 rounded-lg px-3 py-2 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-bold text-white truncate">
                    {ev.actionType} · {ev.playerName}
                  </div>
                  <div className="text-[10px] text-slate-400 truncate">{ev.label}</div>
                </div>
                <span className="font-black text-emerald-300 shrink-0">
                  +{formatNgn(ev.rewardNgn)}
                </span>
              </div>
            ))}
            {overview.recentEvents.length === 0 && (
              <p className="text-xs text-slate-500 py-4 text-center">No events recorded yet.</p>
            )}
          </div>
        </section>

        <section className="bg-[#0F172A] border border-white/10 rounded-2xl p-4 space-y-3">
          <h3 className="text-sm font-black text-white">Admin Audit Log</h3>
          <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1 text-xs">
            {overview.adminLogs.slice(0, 20).map((log) => (
              <div
                key={log.id}
                className="bg-[#0A1128] border border-white/10 rounded-lg px-3 py-2 space-y-0.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-yellow-300">{log.action}</span>
                  <span className="text-[10px] text-slate-500">
                    {new Date(log.createdAt).toLocaleString()}
                  </span>
                </div>
                <div className="text-[11px] text-slate-300">
                  {log.target} · {log.detail}
                </div>
              </div>
            ))}
            {overview.adminLogs.length === 0 && (
              <p className="text-xs text-slate-500 py-4 text-center">No admin actions yet.</p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
