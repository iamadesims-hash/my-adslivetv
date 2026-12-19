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
  Shield,
  Sliders,
  Sparkles,
  Unlock,
  Users,
  Wallet,
} from "lucide-react";
import { formatNaira } from "../../components/adsgamon/types";
import {
  CasinoAdminConfigRow,
  CasinoAdminOverviewPayload,
  CasinoCategoryId,
  CasinoDecisionControl,
  CasinoDecisionMode,
} from "../../components/adsgamon-casino/types";
import { NotificationCenter } from "../../components/NotificationCenter";
import { CasinoControlPanel } from "../admin/CasinoControlPanel";
import { CasinoCompliancePanel } from "../admin/CasinoCompliancePanel";
import { goBackPage, navigateToPath } from "../../utils/navigation";

export const CasinoAdminPortalPage: React.FC = () => {
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [passcodeInput, setPasscodeInput] = useState("");
  const [unlocking, setUnlocking] = useState(false);
  const [tab, setTab] = useState<
    "SLOT_CONTROL" | "COMPLIANCE" | "GAMES" | "TABLES" | "PLAYERS" | "LEDGER" | "LOGS"
  >("SLOT_CONTROL");
  const [overview, setOverview] = useState<CasinoAdminOverviewPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<CasinoCategoryId>("ALL");
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [draftEdits, setDraftEdits] = useState<Record<string, Partial<CasinoAdminConfigRow>>>({});
  const [decisionDrafts, setDecisionDrafts] = useState<Record<string, CasinoDecisionControl>>({});
  const [expandedDecisionGame, setExpandedDecisionGame] = useState<string | null>(null);
  const [bonusAmountByUser, setBonusAmountByUser] = useState<Record<string, number>>({});
  const [mainFundByUser, setMainFundByUser] = useState<Record<string, number>>({});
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
      notify("ok", "AdSGamOn Casino Hub Admin Controller unlocked.");
      await fetchOverview(json.token);
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Unlock failed");
    } finally {
      setUnlocking(false);
    }
  };

  const getDecisionDraft = (gameKey: string): CasinoDecisionControl =>
    decisionDrafts[gameKey] ||
    overview?.decisions?.[gameKey] || {
      mode: "FAIR_RNG",
      oneShotOnly: true,
      forcedMarketWin: null,
      forcedExactValue: null,
      marketOddsOverrides: {},
    };

  const patchDecisionDraft = (gameKey: string, patch: Partial<CasinoDecisionControl>) => {
    setDecisionDrafts((prev) => ({
      ...prev,
      [gameKey]: { ...getDecisionDraft(gameKey), ...patch },
    }));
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
          playDurationSec: patch.playDurationSec ?? cfg.playDurationSec ?? 240,
          waitDurationSec: patch.waitDurationSec ?? cfg.waitDurationSec ?? 300,
          roomMode: patch.roomMode ?? cfg.roomMode ?? "TIMED_3_5M",
          roundDurationSec: patch.playDurationSec ?? patch.roundDurationSec ?? cfg.roundDurationSec,
          aiBotsCount: patch.aiBotsCount ?? cfg.aiBotsCount,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update game settings");
      notify("ok", `Saved settings & timers for ${cfg.name}`);
      await fetchOverview();
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Save failed");
    } finally {
      setSavingKey(null);
    }
  };

  const handleSaveDecision = async (cfg: CasinoAdminConfigRow) => {
    const dec = getDecisionDraft(cfg.key);
    setSavingKey(`DEC_${cfg.key}`);
    try {
      const res = await fetch(`/api/adsgamon-casino/admin/games/${cfg.key}/decision`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify(dec),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save game decision");
      notify("ok", `Applied ${dec.mode} Decision & Odds Overrides on ${cfg.name}`);
      await fetchOverview();
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Decision update failed");
    } finally {
      setSavingKey(null);
    }
  };

  const handleBulkAction = async (
    action: "ENABLE_ALL" | "PAUSE_ALL" | "SET_TIMERS_3_5M" | "RESET_DEFAULTS"
  ) => {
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
    action: "PAUSE" | "RESUME" | "FORCE_SETTLE" | "START_NEXT_NOW" | "SKIP_WAIT" | "VOID_REFUND"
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

  const handleFundMainWallet = async (userId: string) => {
    const amount = Number(mainFundByUser[userId] || 5000);
    if (!Number.isFinite(amount) || amount < 100) {
      notify("err", "Minimum Main Wallet funding amount is ₦100.");
      return;
    }
    try {
      const res = await fetch("/api/adsgamon/admin/fund-main-wallet", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          userId,
          amount,
          gateway: "ADMIN_DESK",
          mode: "DIRECT_CREDIT",
          applyBonus: false,
          note: "Casino Admin Fund Main Wallet",
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Fund Main Wallet failed");
      notify("ok", json.message || `Funded ${formatNaira(amount)} to Main Wallet`);
      await fetchOverview();
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Fund Main Wallet failed");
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
            AdSGamOn Casino Hub Admin Controller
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
                Authenticate with your server administrator passcode to manage the 12 AdSGamOn
                Casino Hub slots, progressive jackpot, brand licensing &amp; compliance, and the 7
                live multiplayer casino tables.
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
              { id: "SLOT_CONTROL", label: "12 Slots & Jackpot", icon: Sparkles },
              { id: "COMPLIANCE", label: "Brand & Licensing", icon: Shield },
              { id: "GAMES", label: "7 Live Tables RTP", icon: Sliders },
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
                    onClick={() => handleBulkAction("SET_TIMERS_3_5M")}
                    className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-300 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Preset 4m Play / 5m Wait
                  </button>
                  <button
                    type="button"
                    onClick={() => handleBulkAction("ENABLE_ALL")}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Enable Visible
                  </button>
                  <button
                    type="button"
                    onClick={() => handleBulkAction("PAUSE_ALL")}
                    className="px-3 py-1.5 rounded-lg bg-red-600/80 hover:bg-red-600 text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Pause Visible
                  </button>
                  <button
                    type="button"
                    onClick={() => handleBulkAction("RESET_DEFAULTS")}
                    className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-bold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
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
                      <th className="p-3">Status &amp; Mode</th>
                      <th className="p-3">RTP %</th>
                      <th className="p-3">Min / Max Stake</th>
                      <th className="p-3">Play (180–300s)</th>
                      <th className="p-3">Wait (240–360s)</th>
                      <th className="p-3">AI Seats</th>
                      <th className="p-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {filteredConfigs.map((cfg) => {
                      const d = draftEdits[cfg.key] || {};
                      const dec = getDecisionDraft(cfg.key);
                      const isExpanded = expandedDecisionGame === cfg.key;
                      return (
                        <React.Fragment key={cfg.key}>
                          <tr className="hover:bg-white/[0.02]">
                            <td className="p-3">
                              <div className="font-black text-white">{cfg.name}</div>
                              <div className="text-[10px] text-slate-400">
                                {cfg.category} · Decision: <span className="text-yellow-300">{dec.mode}</span>
                              </div>
                            </td>
                            <td className="p-3 space-y-1">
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
                              <select
                                value={d.roomMode ?? cfg.roomMode ?? "TIMED_3_5M"}
                                onChange={(e) =>
                                  setDraftEdits((p) => ({
                                    ...p,
                                    [cfg.key]: { ...p[cfg.key], roomMode: e.target.value },
                                  }))
                                }
                                className="block w-36 bg-[#0A1128] border border-white/15 rounded px-1.5 py-1 text-[10px] text-white"
                              >
                                <option value="TIMED_3_5M">Timed 3–5m/4–6m</option>
                                <option value="OPEN_FREE_PLAY">Open Free Play</option>
                                <option value="ADMIN_DECISION_ROOM">Decision Room</option>
                                <option value="PAUSED_MAINTENANCE">Paused</option>
                              </select>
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
                                className="w-16 bg-[#0A1128] border border-white/15 rounded px-2 py-1 text-white tabular-nums"
                              />
                            </td>
                            <td className="p-3">
                              <div className="flex items-center gap-1">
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
                                  className="w-20 bg-[#0A1128] border border-white/15 rounded px-1.5 py-1 text-white tabular-nums"
                                />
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
                                  className="w-24 bg-[#0A1128] border border-white/15 rounded px-1.5 py-1 text-white tabular-nums"
                                />
                              </div>
                            </td>
                            <td className="p-3">
                              <input
                                type="number"
                                min={180}
                                max={300}
                                value={d.playDurationSec ?? cfg.playDurationSec ?? 240}
                                onChange={(e) =>
                                  setDraftEdits((p) => ({
                                    ...p,
                                    [cfg.key]: { ...p[cfg.key], playDurationSec: Number(e.target.value) },
                                  }))
                                }
                                className="w-16 bg-[#0A1128] border border-white/15 rounded px-2 py-1 text-white tabular-nums"
                              />
                            </td>
                            <td className="p-3">
                              <input
                                type="number"
                                min={240}
                                max={360}
                                value={d.waitDurationSec ?? cfg.waitDurationSec ?? 300}
                                onChange={(e) =>
                                  setDraftEdits((p) => ({
                                    ...p,
                                    [cfg.key]: { ...p[cfg.key], waitDurationSec: Number(e.target.value) },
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
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedDecisionGame(isExpanded ? null : cfg.key)
                                  }
                                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border whitespace-nowrap shrink-0 cursor-pointer ${
                                    isExpanded
                                      ? "bg-amber-400 text-[#0A1128] border-amber-300"
                                      : "bg-white/10 text-yellow-300 border-yellow-400/30 hover:bg-white/15"
                                  }`}
                                >
                                  {isExpanded ? "Hide Room" : "Decision & Odds"}
                                </button>
                                <button
                                  type="button"
                                  disabled={savingKey === cfg.key}
                                  onClick={() => handleSaveGameConfig(cfg)}
                                  className="px-3 py-1.5 rounded-lg bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-[11px] whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  {savingKey === cfg.key ? "Saving..." : "Apply"}
                                </button>
                              </div>
                            </td>
                          </tr>

                          {isExpanded && (
                            <tr className="bg-[#070C1D]">
                              <td colSpan={8} className="p-4 border-t border-yellow-400/25">
                                <div className="space-y-3">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="font-black text-yellow-400 text-xs">
                                      {cfg.name} — Decision Room, Forced Win &amp; Custom Market Odds
                                    </div>
                                    <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                                      <input
                                        type="checkbox"
                                        checked={dec.oneShotOnly}
                                        onChange={(e) =>
                                          patchDecisionDraft(cfg.key, { oneShotOnly: e.target.checked })
                                        }
                                        className="accent-yellow-400"
                                      />
                                      One-Shot Next Round Only
                                    </label>
                                  </div>

                                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                    <label className="space-y-1">
                                      <span className="text-[11px] text-slate-400 block">Decision Model</span>
                                      <select
                                        value={dec.mode}
                                        onChange={(e) =>
                                          patchDecisionDraft(cfg.key, {
                                            mode: e.target.value as CasinoDecisionMode,
                                          })
                                        }
                                        className="w-full bg-[#0A1128] border border-blue-900/60 rounded-lg px-2.5 py-1.5 text-white"
                                      >
                                        <option value="FAIR_RNG">FAIR_RNG (Provably Fair)</option>
                                        <option value="ADMIN_EXACT">ADMIN_EXACT (Force Selected Win)</option>
                                        <option value="FAVOR_PLAYER">FAVOR_PLAYER (Favor Human)</option>
                                        <option value="FAVOR_HOUSE">FAVOR_HOUSE (Favor House)</option>
                                      </select>
                                    </label>
                                    <label className="space-y-1">
                                      <span className="text-[11px] text-slate-400 block">Forced Winning Option</span>
                                      <select
                                        value={dec.forcedMarketWin || ""}
                                        onChange={(e) =>
                                          patchDecisionDraft(cfg.key, {
                                            forcedMarketWin: e.target.value || null,
                                          })
                                        }
                                        className="w-full bg-[#0A1128] border border-blue-900/60 rounded-lg px-2.5 py-1.5 text-white"
                                      >
                                        <option value="">Auto / Follow Mode</option>
                                        {cfg.markets.map((mk) => (
                                          <option key={mk.key} value={mk.key}>
                                            {mk.label} ({mk.key})
                                          </option>
                                        ))}
                                      </select>
                                    </label>
                                    <label className="space-y-1">
                                      <span className="text-[11px] text-slate-400 block">
                                        Exact Value (e.g. Crash 2.8, Pocket 17)
                                      </span>
                                      <input
                                        type="text"
                                        value={dec.forcedExactValue ?? ""}
                                        onChange={(e) =>
                                          patchDecisionDraft(cfg.key, {
                                            forcedExactValue: e.target.value === "" ? null : e.target.value,
                                          })
                                        }
                                        placeholder="Optional exact target"
                                        className="w-full bg-[#0A1128] border border-blue-900/60 rounded-lg px-2.5 py-1.5 font-mono text-white"
                                      />
                                    </label>
                                  </div>

                                  <div className="space-y-1.5">
                                    <div className="text-[11px] font-bold text-slate-300">
                                      Free Market Odds Multiplier Overrides (Leave blank for default {cfg.markets.length} options)
                                    </div>
                                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                                      {cfg.markets.map((mk) => {
                                        const overrideVal = dec.marketOddsOverrides?.[mk.key];
                                        return (
                                          <div
                                            key={mk.key}
                                            className="bg-[#0A1128] border border-white/10 rounded-lg p-2 space-y-1"
                                          >
                                            <div className="text-[10px] font-bold text-slate-200 truncate">
                                              {mk.label}
                                            </div>
                                            <div className="flex items-center justify-between gap-1">
                                              <span className="text-[10px] text-slate-400">{mk.oddsHint}</span>
                                              <input
                                                type="number"
                                                step={0.05}
                                                min={1.02}
                                                max={500}
                                                placeholder="Override x"
                                                value={overrideVal ?? ""}
                                                onChange={(e) => {
                                                  const nextMap = { ...(dec.marketOddsOverrides || {}) };
                                                  if (e.target.value === "") delete nextMap[mk.key];
                                                  else nextMap[mk.key] = Number(e.target.value);
                                                  patchDecisionDraft(cfg.key, {
                                                    marketOddsOverrides: nextMap,
                                                  });
                                                }}
                                                className="w-20 bg-[#070C1D] border border-yellow-400/30 rounded px-1.5 py-0.5 text-[11px] font-mono text-yellow-300 text-right tabular-nums"
                                              />
                                            </div>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>

                                  <div className="flex justify-end gap-2">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        patchDecisionDraft(cfg.key, {
                                          mode: "FAIR_RNG",
                                          oneShotOnly: true,
                                          forcedMarketWin: null,
                                          forcedExactValue: null,
                                          marketOddsOverrides: {},
                                        })
                                      }
                                      className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-bold cursor-pointer"
                                    >
                                      Reset Defaults
                                    </button>
                                    <button
                                      type="button"
                                      disabled={savingKey === `DEC_${cfg.key}`}
                                      onClick={() => handleSaveDecision(cfg)}
                                      className="px-4 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#0A1128] text-xs font-black cursor-pointer"
                                    >
                                      {savingKey === `DEC_${cfg.key}`
                                        ? "Applying..."
                                        : `Save ${cfg.name} Decision & Odds`}
                                    </button>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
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
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        Round #{t.roundNumber} · {t.phase} ({t.secondsRemaining}s) · Pot {formatNaira(t.totalPot)}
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
                      onClick={() => handleTableControl(t.id, "START_NEXT_NOW")}
                      className="px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-[11px] font-bold cursor-pointer"
                    >
                      Start Next Now
                    </button>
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

                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={100}
                        value={mainFundByUser[p.userId] ?? 5000}
                        onChange={(e) =>
                          setMainFundByUser((prev) => ({
                            ...prev,
                            [p.userId]: Number(e.target.value),
                          }))
                        }
                        className="w-24 bg-[#0A1128] border border-emerald-500/35 rounded-lg px-2 py-1.5 text-xs text-emerald-300 tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => handleFundMainWallet(p.userId)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#0A1128] text-xs font-black flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <Wallet className="w-3.5 h-3.5" />
                        Fund Main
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
          {/* TAB: 12-GAME SLOT HUB CONTROL PANEL */}
          {tab === "SLOT_CONTROL" && adminToken && (
            <CasinoControlPanel adminToken={adminToken} onNotify={notify} />
          )}

          {/* TAB: BRAND INTEGRITY, IP & LICENSING COMPLIANCE */}
          {tab === "COMPLIANCE" && adminToken && (
            <CasinoCompliancePanel adminToken={adminToken} onNotify={notify} />
          )}
        </main>
      )}
    </div>
  );
};
