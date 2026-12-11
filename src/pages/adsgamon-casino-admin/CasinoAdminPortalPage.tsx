import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Ban,
  CheckCircle2,
  Coins,
  Crown,
  History,
  LayoutDashboard,
  Lock,
  Pause,
  Play,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  Search,
  Sliders,
  Unlock,
  Users,
} from "lucide-react";
import { formatNaira } from "../../components/adsgamon/types";
import {
  CasinoAdminConfigRow,
  CasinoAdminOverviewPayload,
  CasinoCategoryId,
} from "../../components/adsgamon-casino/types";
import { NotificationCenter } from "../../components/NotificationCenter";
import { goBackPage, navigateToPath } from "../../utils/navigation";

export const CasinoAdminPortalPage: React.FC = () => {
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [passcodeInput, setPasscodeInput] = useState("");
  const [unlocking, setUnlocking] = useState(false);
  const [tab, setTab] = useState<"GAMES" | "TABLES" | "PLAYERS" | "LEDGER" | "LOGS">("GAMES");
  const [overview, setOverview] = useState<CasinoAdminOverviewPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<CasinoCategoryId>("ALL");
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [draftEdits, setDraftEdits] = useState<Record<string, Partial<CasinoAdminConfigRow>>>({});
  const [bonusAmountByUser, setBonusAmountByUser] = useState<Record<string, number>>({});
  const [toast, setToast] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const notify = useCallback((type: "ok" | "err", msg: string) => {
    setToast({ type, msg });
    setTimeout(() => {
      setToast((prev) => (prev?.msg === msg ? null : prev));
    }, 4500);
  }, []);

  const authHeaders = useCallback(
    (tok?: string | null) => ({
      "Content-Type": "application/json",
      Authorization: `Bearer ${tok ?? adminToken ?? ""}`,
    }),
    [adminToken]
  );

  const fetchOverview = useCallback(
    async (tokenOverride?: string) => {
      const tok = tokenOverride || adminToken;
      if (!tok) return;
      setLoading(true);
      try {
        const res = await fetch("/api/adsgamon-casino/admin/overview", {
          headers: { Authorization: `Bearer ${tok}` },
        });
        if (!res.ok) {
          if (res.status === 401) {
            setAdminToken(null);
            throw new Error("Admin session expired. Please unlock again.");
          }
          throw new Error("Failed to load Multiplayer Casino Admin overview.");
        }
        const json: CasinoAdminOverviewPayload = await res.json();
        setOverview(json);
      } catch (err) {
        notify("err", err instanceof Error ? err.message : "Failed to fetch overview");
      } finally {
        setLoading(false);
      }
    },
    [adminToken, notify]
  );

  useEffect(() => {
    if (adminToken) fetchOverview();
  }, [adminToken, fetchOverview]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passcodeInput.trim()) return;
    setUnlocking(true);
    try {
      const res = await fetch("/api/adsgamon/admin/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passcode: passcodeInput.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Invalid administrator passcode");
      setAdminToken(json.token);
      setPasscodeInput("");
      notify("ok", "36-Game Multiplayer Casino Admin Controller unlocked.");
      await fetchOverview(json.token);
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Unlock failed");
    } finally {
      setUnlocking(false);
    }
  };

  const handleSaveGameConfig = async (cfg: CasinoAdminConfigRow, override?: Partial<CasinoAdminConfigRow>) => {
    const patch = { ...(draftEdits[cfg.key] || {}), ...(override || {}) };
    setSavingKey(cfg.key);
    try {
      const res = await fetch(`/api/adsgamon-casino/admin/games/${cfg.key}/config`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          enabled: patch.enabled ?? cfg.enabled,
          rtpPct: patch.rtpPct ?? cfg.rtpPct,
          minStake: patch.minStake ?? cfg.minStake,
          maxStake: patch.maxStake ?? cfg.maxStake,
          roundDurationSec: patch.roundDurationSec ?? cfg.roundDurationSec,
          aiBotsCount: patch.aiBotsCount ?? cfg.aiBotsCount,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update game settings");
      notify("ok", `Saved settings for ${cfg.name}`);
      await fetchOverview();
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Save failed");
    } finally {
      setSavingKey(null);
    }
  };

  const handleBulkAction = async (action: "ENABLE_ALL" | "PAUSE_ALL" | "RESET_DEFAULTS") => {
    try {
      const res = await fetch("/api/adsgamon-casino/admin/games/bulk-control", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ action, category: categoryFilter }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Bulk action failed");
      notify("ok", `Applied ${action} cleanly.`);
      await fetchOverview();
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Bulk operation failed");
    }
  };

  const handleTableControl = async (
    tableId: string,
    action: "PAUSE" | "RESUME" | "FORCE_SETTLE" | "VOID_REFUND"
  ) => {
    try {
      const res = await fetch(`/api/adsgamon-casino/admin/tables/${tableId}/control`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ action }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Table control failed");
      notify("ok", `Table action '${action}' executed.`);
      await fetchOverview();
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Action failed");
    }
  };

  const handlePlayerControl = async (
    userId: string,
    patch: { isBannedFromCasino?: boolean; customMaxStake?: number | null; vipCashbackPct?: number }
  ) => {
    try {
      const res = await fetch(`/api/adsgamon-casino/admin/players/${userId}/control`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify(patch),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Player control update failed");
      notify("ok", `Updated casino limits for ${userId}`);
      await fetchOverview();
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Player update failed");
    }
  };

  const handleCreditVipDrop = async (userId: string) => {
    const amount = Number(bonusAmountByUser[userId] || 2500);
    try {
      const res = await fetch(`/api/adsgamon-casino/admin/players/${userId}/bonus`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ amount }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "VIP drop failed");
      notify("ok", `Credited ${formatNaira(amount)} to ${userId}`);
      await fetchOverview();
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Bonus drop failed");
    }
  };

  const filteredConfigs = useMemo(() => {
    if (!overview?.configs) return [];
    const q = search.trim().toLowerCase();
    return overview.configs.filter((c) => {
      if (categoryFilter !== "ALL" && c.category !== categoryFilter) return false;
      if (!q) return true;
      return c.name.toLowerCase().includes(q) || c.key.toLowerCase().includes(q);
    });
  }, [overview, categoryFilter, search]);

  return (
    <div className="min-h-screen bg-[#0A1128] text-slate-100 flex flex-col">
      {toast && (
        <div
          className={`fixed top-4 right-4 z-[90] px-4 py-3 rounded-xl shadow-2xl border text-xs font-bold flex items-center gap-2 max-w-sm ${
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

      {/* HEADER */}
      <header className="bg-[#0F172A] border-b border-yellow-400/25 px-4 sm:px-6 h-16 flex items-center justify-between gap-3 sticky top-0 z-30">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => goBackPage("/")}
            className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-slate-200 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-yellow-400" />
            Back
          </button>
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigateToPath("/");
            }}
            className="text-base sm:text-lg font-black tracking-tight text-white whitespace-nowrap shrink-0"
          >
            AdS<span className="text-yellow-400">GamOn</span>
          </a>
          <span className="text-slate-600 hidden sm:inline">/</span>
          <span className="text-xs sm:text-sm font-bold text-yellow-400 flex items-center gap-1.5 truncate">
            <Crown className="w-4 h-4 shrink-0" />
            36-Game Multiplayer Casino Admin Controller
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <NotificationCenter compact onNavigatePath={navigateToPath} />
          <button
            type="button"
            onClick={() => navigateToPath("/games-admin")}
            className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Games Admin
          </button>
          <button
            type="button"
            onClick={() => navigateToPath("/multiplayer-admin")}
            className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Ludo/Whot Admin
          </button>
          <button
            type="button"
            onClick={() => navigateToPath("/admin")}
            className="px-3 py-1.5 rounded-lg bg-[#1E3A8A] hover:bg-blue-700 border border-yellow-400/30 text-xs font-bold text-white flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LayoutDashboard className="w-3.5 h-3.5 text-yellow-400" />
            Master Admin
          </button>
          {adminToken && (
            <button
              type="button"
              onClick={() => fetchOverview()}
              disabled={loading}
              className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-slate-200 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              Sync
            </button>
          )}
        </div>
      </header>

      {!adminToken ? (
        <main className="flex-1 flex items-center justify-center p-4">
          <div className="bg-[#0F172A] border border-yellow-400/40 rounded-2xl p-6 sm:p-8 max-w-md w-full text-center space-y-4 shadow-2xl">
            <div className="w-14 h-14 rounded-2xl bg-yellow-400 text-[#0A1128] mx-auto flex items-center justify-center shadow">
              <Lock className="w-7 h-7" />
            </div>
            <div>
              <h1 className="text-lg font-black text-white">Multiplayer Casino Admin Control</h1>
              <p className="text-xs text-slate-400 mt-1">
                Authenticate with your server administrator passcode to calibrate all 36 AI
                Multiplayer Casino games, force-settle or void live tables, and manage player limits.
              </p>
            </div>
            <form onSubmit={handleUnlock} className="space-y-3">
              <input
                type="password"
                value={passcodeInput}
                onChange={(e) => setPasscodeInput(e.target.value)}
                placeholder="Enter Admin Passcode"
                className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white text-center font-mono outline-none focus:border-yellow-400"
              />
              <button
                type="submit"
                disabled={unlocking}
                className="w-full py-3 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Unlock className="w-4 h-4" />
                {unlocking ? "Authorizing..." : "Unlock Casino Controller"}
              </button>
            </form>
          </div>
        </main>
      ) : (
        <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
          {/* KPI SUMMARY STRIP */}
          {overview && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-4">
                <div className="text-[11px] font-bold text-slate-400 uppercase">Active Games</div>
                <div className="text-2xl font-black text-white mt-1 tabular-nums">
                  {overview.metrics.enabledGames} / {overview.metrics.totalGames}
                </div>
              </div>
              <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-4">
                <div className="text-[11px] font-bold text-slate-400 uppercase">Live Tables Open</div>
                <div className="text-2xl font-black text-emerald-400 mt-1 tabular-nums">
                  {overview.metrics.activeTables}
                </div>
              </div>
              <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-4">
                <div className="text-[11px] font-bold text-slate-400 uppercase">Casino Volume</div>
                <div className="text-2xl font-black text-yellow-400 mt-1 tabular-nums">
                  {formatNaira(overview.metrics.totalVolume)}
                </div>
              </div>
              <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-4">
                <div className="text-[11px] font-bold text-slate-400 uppercase">House Net GGR</div>
                <div className="text-2xl font-black text-white mt-1 tabular-nums">
                  {formatNaira(overview.metrics.houseNetProfit)}
                </div>
              </div>
            </div>
          )}

          {/* TAB NAV */}
          <div className="flex flex-wrap gap-2 bg-[#0F172A] border border-white/10 p-2 rounded-2xl">
            {[
              { id: "GAMES", label: "36-Game RTP & Stakes", icon: Sliders },
              { id: "TABLES", label: `Live Tables (${overview?.liveTables.length || 0})`, icon: Play },
              { id: "PLAYERS", label: `Players & Risk (${overview?.players.length || 0})`, icon: Users },
              { id: "LEDGER", label: "Round Ledger", icon: ReceiptText },
              { id: "LOGS", label: "Audit Trail", icon: History },
            ].map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id as typeof tab)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? "bg-yellow-400 text-[#0A1128]" : "text-slate-300 hover:bg-white/5"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </button>
              );
            })}
          </div>

          {/* TAB 1: 36-GAME RTP & ENGINE CALIBRATION */}
          {tab === "GAMES" && overview && (
            <div className="space-y-4">
              <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  {overview.categories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategoryFilter(cat.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        categoryFilter === cat.id
                          ? "bg-yellow-400 text-[#0A1128]"
                          : "bg-white/5 text-slate-300 hover:bg-white/10"
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Filter games..."
                      className="bg-[#0A1128] border border-white/15 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleBulkAction("ENABLE_ALL")}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                  >
                    Enable Visible
                  </button>
                  <button
                    type="button"
                    onClick={() => handleBulkAction("PAUSE_ALL")}
                    className="px-3 py-1.5 rounded-lg bg-red-600/80 hover:bg-red-600 text-white text-xs font-bold cursor-pointer"
                  >
                    Pause Visible
                  </button>
                  <button
                    type="button"
                    onClick={() => handleBulkAction("RESET_DEFAULTS")}
                    className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Factory Defaults
                  </button>
                </div>
              </div>

              <div className="bg-[#0F172A] border border-white/10 rounded-2xl overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-[11px] uppercase text-slate-400">
                      <th className="p-3">Game (36)</th>
                      <th className="p-3">Status</th>
                      <th className="p-3">RTP %</th>
                      <th className="p-3">Min Stake</th>
                      <th className="p-3">Max Stake</th>
                      <th className="p-3">Timer (s)</th>
                      <th className="p-3">AI Seats</th>
                      <th className="p-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {filteredConfigs.map((cfg) => {
                      const d = draftEdits[cfg.key] || {};
                      return (
                        <tr key={cfg.key} className="hover:bg-white/[0.02]">
                          <td className="p-3">
                            <div className="font-black text-white">{cfg.name}</div>
                            <div className="text-[10px] text-slate-400">{cfg.category}</div>
                          </td>
                          <td className="p-3">
                            <button
                              type="button"
                              onClick={() => handleSaveGameConfig(cfg, { enabled: !cfg.enabled })}
                              className={`px-2.5 py-1 rounded-md text-[11px] font-black cursor-pointer ${
                                cfg.enabled
                                  ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                                  : "bg-red-500/20 text-red-300 border border-red-500/40"
                              }`}
                            >
                              {cfg.enabled ? "LIVE" : "PAUSED"}
                            </button>
                          </td>
                          <td className="p-3">
                            <input
                              type="number"
                              step="0.1"
                              min={80}
                              max={99.5}
                              value={d.rtpPct ?? cfg.rtpPct}
                              onChange={(e) =>
                                setDraftEdits((p) => ({
                                  ...p,
                                  [cfg.key]: { ...p[cfg.key], rtpPct: Number(e.target.value) },
                                }))
                              }
                              className="w-20 bg-[#0A1128] border border-white/15 rounded px-2 py-1 text-white tabular-nums"
                            />
                          </td>
                          <td className="p-3">
                            <input
                              type="number"
                              step="50"
                              min={50}
                              value={d.minStake ?? cfg.minStake}
                              onChange={(e) =>
                                setDraftEdits((p) => ({
                                  ...p,
                                  [cfg.key]: { ...p[cfg.key], minStake: Number(e.target.value) },
                                }))
                              }
                              className="w-24 bg-[#0A1128] border border-white/15 rounded px-2 py-1 text-white tabular-nums"
                            />
                          </td>
                          <td className="p-3">
                            <input
                              type="number"
                              step="1000"
                              min={500}
                              value={d.maxStake ?? cfg.maxStake}
                              onChange={(e) =>
                                setDraftEdits((p) => ({
                                  ...p,
                                  [cfg.key]: { ...p[cfg.key], maxStake: Number(e.target.value) },
                                }))
                              }
                              className="w-28 bg-[#0A1128] border border-white/15 rounded px-2 py-1 text-white tabular-nums"
                            />
                          </td>
                          <td className="p-3">
                            <input
                              type="number"
                              min={6}
                              max={60}
                              value={d.roundDurationSec ?? cfg.roundDurationSec}
                              onChange={(e) =>
                                setDraftEdits((p) => ({
                                  ...p,
                                  [cfg.key]: { ...p[cfg.key], roundDurationSec: Number(e.target.value) },
                                }))
                              }
                              className="w-16 bg-[#0A1128] border border-white/15 rounded px-2 py-1 text-white tabular-nums"
                            />
                          </td>
                          <td className="p-3">
                            <input
                              type="number"
                              min={0}
                              max={6}
                              value={d.aiBotsCount ?? cfg.aiBotsCount}
                              onChange={(e) =>
                                setDraftEdits((p) => ({
                                  ...p,
                                  [cfg.key]: { ...p[cfg.key], aiBotsCount: Number(e.target.value) },
                                }))
                              }
                              className="w-14 bg-[#0A1128] border border-white/15 rounded px-2 py-1 text-white tabular-nums"
                            />
                          </td>
                          <td className="p-3 text-right">
                            <button
                              type="button"
                              disabled={savingKey === cfg.key}
                              onClick={() => handleSaveGameConfig(cfg)}
                              className="px-3 py-1.5 rounded-lg bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-[11px] cursor-pointer"
                            >
                              {savingKey === cfg.key ? "Saving..." : "Apply"}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 2: LIVE TABLES & FORCE SETTLE / VOID CONTROLS */}
          {tab === "TABLES" && overview && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {overview.liveTables.map((t) => (
                <div
                  key={t.id}
                  className="bg-[#0F172A] border border-white/10 rounded-2xl p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-black text-white truncate">{t.tableLabel}</div>
                      <div className="text-[11px] text-slate-400">
                        Round #{t.roundNumber} · {t.phase} · Pot {formatNaira(t.totalPot)}
                      </div>
                    </div>
                    <span className="text-[11px] font-bold text-yellow-400 tabular-nums shrink-0">
                      {t.seatsCount}/{t.maxSeats}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {t.phase === "PAUSED" ? (
                      <button
                        type="button"
                        onClick={() => handleTableControl(t.id, "RESUME")}
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Play className="w-3 h-3" />
                        Resume
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleTableControl(t.id, "PAUSE")}
                        className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Pause className="w-3 h-3" />
                        Pause
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleTableControl(t.id, "FORCE_SETTLE")}
                      className="px-2.5 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-600 text-white text-[11px] font-bold cursor-pointer"
                    >
                      Force Settle
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTableControl(t.id, "VOID_REFUND")}
                      className="px-2.5 py-1.5 rounded-lg bg-red-600/80 hover:bg-red-600 text-white text-[11px] font-bold cursor-pointer"
                    >
                      Void &amp; Refund
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* TAB 3: PLAYERS & BANKROLL RISK */}
          {tab === "PLAYERS" && overview && (
            <div className="space-y-3">
              {overview.players.map((p) => (
                <div
                  key={p.userId}
                  className="bg-[#0F172A] border border-white/10 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div>
                    <div className="text-sm font-black text-white">
                      {p.fullName}{" "}
                      <span className="text-xs font-bold text-yellow-400 ml-1">({p.vipTier})</span>
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5 tabular-nums">
                      Balance: {formatNaira(p.mainBalance)} · Bets: {p.betsCount} · Staked:{" "}
                      {formatNaira(p.totalStaked)} · Won: {formatNaira(p.totalWon)} · Net GGR:{" "}
                      {formatNaira(p.netGgrContribution)}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        handlePlayerControl(p.userId, { isBannedFromCasino: !p.isBannedFromCasino })
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer ${
                        p.isBannedFromCasino
                          ? "bg-emerald-600 text-white"
                          : "bg-red-600/80 text-white"
                      }`}
                    >
                      <Ban className="w-3.5 h-3.5" />
                      {p.isBannedFromCasino ? "Unban Player" : "Restrict Casino"}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        handlePlayerControl(p.userId, {
                          vipCashbackPct: p.vipCashbackPct >= 5 ? 0 : 5,
                        })
                      }
                      className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-bold text-slate-200 cursor-pointer"
                    >
                      Cashback: {p.vipCashbackPct}%
                    </button>

                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={500}
                        value={bonusAmountByUser[p.userId] ?? 2500}
                        onChange={(e) =>
                          setBonusAmountByUser((prev) => ({
                            ...prev,
                            [p.userId]: Number(e.target.value),
                          }))
                        }
                        className="w-24 bg-[#0A1128] border border-white/15 rounded-lg px-2 py-1.5 text-xs text-white tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => handleCreditVipDrop(p.userId)}
                        className="px-3 py-1.5 rounded-lg bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] text-xs font-black flex items-center gap-1 cursor-pointer"
                      >
                        <Coins className="w-3.5 h-3.5" />
                        VIP Drop
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* TAB 4: SETTLEMENT LEDGER */}
          {tab === "LEDGER" && overview && (
            <div className="bg-[#0F172A] border border-white/10 rounded-2xl overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-[11px] uppercase text-slate-400">
                    <th className="p-3">Game</th>
                    <th className="p-3">Round</th>
                    <th className="p-3">Outcome</th>
                    <th className="p-3">Staked</th>
                    <th className="p-3">Paid</th>
                    <th className="p-3">House Net</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 tabular-nums">
                  {overview.roundLedger.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-6 text-center text-slate-500">
                        No casino rounds settled yet — open a live table to see live settlements!
                      </td>
                    </tr>
                  ) : (
                    overview.roundLedger.map((r) => (
                      <tr key={r.id}>
                        <td className="p-3 font-bold text-white">{r.gameName}</td>
                        <td className="p-3 text-slate-300">#{r.roundNumber}</td>
                        <td className="p-3 text-slate-300">{r.outcomeSummary}</td>
                        <td className="p-3 text-slate-200">{formatNaira(r.totalStaked)}</td>
                        <td className="p-3 text-emerald-400 font-bold">{formatNaira(r.totalPaid)}</td>
                        <td className="p-3 font-black text-yellow-400">{formatNaira(r.houseNet)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {/* TAB 5: AUDIT TRAIL */}
          {tab === "LOGS" && overview && (
            <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-4 space-y-2">
              {overview.adminLogs.map((l) => (
                <div
                  key={l.id}
                  className="p-3 rounded-xl bg-[#0A1128] border border-white/5 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <span className="font-black text-yellow-400 mr-2">[{l.actor}]</span>
                    <span className="text-slate-200">{l.action}</span>
                  </div>
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    {new Date(l.createdAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </main>
      )}
    </div>
  );
};
