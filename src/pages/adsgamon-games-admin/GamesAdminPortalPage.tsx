import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  Gamepad2,
  Lock,
  Unlock,
  RefreshCw,
  Sliders,
  Users,
  ReceiptText,
  History,
  CheckCircle2,
  AlertCircle,
  LayoutDashboard,
} from "lucide-react";
import { GamesAdminOverviewPayload } from "../../components/adsgamon-games/types";
import { formatNaira } from "../../components/adsgamon/types";
import { NotificationCenter } from "../../components/NotificationCenter";
import { goBackPage, navigateToPath } from "../../utils/navigation";
import { GamesRiskAndEnginePanel } from "./GamesRiskAndEnginePanel";
import { PlayersAndBetsManager } from "./PlayersAndBetsManager";

export const GamesAdminPortalPage: React.FC = () => {
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [passcodeInput, setPasscodeInput] = useState("");
  const [unlocking, setUnlocking] = useState(false);
  const [tab, setTab] = useState<"ENGINE" | "PLAYERS" | "LEDGER" | "LOGS">("ENGINE");
  const [overview, setOverview] = useState<GamesAdminOverviewPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const notify = useCallback((type: "ok" | "err", msg: string) => {
    setToast({ type, msg });
    setTimeout(() => {
      setToast((prev) => (prev?.msg === msg ? null : prev));
    }, 4500);
  }, []);

  const fetchOverview = useCallback(
    async (tokenOverride?: string) => {
      const tok = tokenOverride || adminToken;
      if (!tok) return;
      setLoading(true);
      try {
        const res = await fetch("/api/adsgamon-games/admin/overview", {
          headers: { Authorization: `Bearer ${tok}` },
        });
        if (!res.ok) {
          if (res.status === 401) {
            setAdminToken(null);
            throw new Error("Admin session expired. Please unlock again.");
          }
          throw new Error("Failed to load Games Admin overview");
        }
        const json: GamesAdminOverviewPayload = await res.json();
        setOverview(json);
      } catch (err) {
        notify("err", err instanceof Error ? err.message : "Failed to fetch games overview");
      } finally {
        setLoading(false);
      }
    },
    [adminToken, notify]
  );

  useEffect(() => {
    if (adminToken) {
      fetchOverview();
    }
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
      notify("ok", "AdSGamOn Games & Virtuals Admin Portal unlocked in memory.");
      await fetchOverview(json.token);
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Unlock failed");
    } finally {
      setUnlocking(false);
    }
  };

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
            <Gamepad2 className="w-4 h-4 shrink-0" />
            Isolated AI Games, Virtuals &amp; Players Admin
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <NotificationCenter compact onNavigatePath={navigateToPath} />
          <button
            type="button"
            onClick={() => navigateToPath("/casino-admin")}
            className="px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-xs font-bold text-emerald-300 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Casino (36) Admin
          </button>
          <button
            type="button"
            onClick={() => navigateToPath("/multiplayer-admin")}
            className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-yellow-400/30 text-xs font-bold text-yellow-300 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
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
              Sync Engine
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
              <h1 className="text-lg font-black text-white">Isolated Games &amp; Players Admin</h1>
              <p className="text-xs text-slate-400 mt-1">
                Authorize with your server administrator passcode to manage Crash/Casino house edge, AI Virtual Sports outcomes, player stake caps/bans, and round settlement ledgers.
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
                {unlocking ? "Authorizing..." : "Unlock Games Admin Console"}
              </button>
            </form>
          </div>
        </main>
      ) : (
        <div className="flex-1 max-w-[1600px] w-full mx-auto flex flex-col lg:flex-row">
          <aside className="lg:w-64 shrink-0 bg-[#0F172A]/60 border-b lg:border-b-0 lg:border-r border-white/10 p-3 sm:p-4">
            <nav className="flex lg:flex-col gap-1.5 overflow-x-auto">
              {[
                { id: "ENGINE", label: "Games & Virtuals Engine", desc: "Edge, limits & outcomes", icon: Sliders },
                { id: "PLAYERS", label: "Players & Live Sessions", desc: "Caps, rewards & bans", icon: Users },
                { id: "LEDGER", label: "Games Played Ledger", desc: "Rounds, hashes & voids", icon: ReceiptText },
                { id: "LOGS", label: "Admin Audit Logs", desc: "Operator action trail", icon: History },
              ].map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id as typeof tab)}
                    className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-left transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? "bg-yellow-400 text-[#0A1128] font-bold shadow"
                        : "text-slate-300 hover:bg-white/5 hover:text-white"
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold">{item.label}</div>
                      <div className={`text-[10px] hidden lg:block ${active ? "text-[#0A1128]/80" : "text-slate-400"}`}>
                        {item.desc}
                      </div>
                    </div>
                  </button>
                );
              })}
            </nav>

            <div className="hidden lg:block mt-6 pt-4 border-t border-white/10">
              <button
                type="button"
                onClick={() => {
                  setAdminToken(null);
                  setOverview(null);
                }}
                className="w-full py-2 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-300 text-xs font-bold cursor-pointer"
              >
                Lock Games Studio
              </button>
            </div>
          </aside>

          <main className="flex-1 p-4 sm:p-6 min-w-0 space-y-5">
            {!overview ? (
              <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-12 text-center space-y-3">
                <div className="w-9 h-9 border-4 border-yellow-400 border-t-transparent rounded-full animate-spin mx-auto" />
                <p className="text-xs font-bold text-yellow-400">Loading AI Games Telemetry...</p>
              </div>
            ) : (
              <>
                {/* KPI TELEMETRY STRIP */}
                <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                  {[
                    { label: "Total Wagered", val: formatNaira(overview.metrics.totalWagered), cls: "text-white" },
                    { label: "Total Payouts", val: formatNaira(overview.metrics.totalPayout), cls: "text-blue-300" },
                    {
                      label: "House GGR",
                      val: formatNaira(overview.metrics.houseGgr),
                      cls: overview.metrics.houseGgr >= 0 ? "text-emerald-400" : "text-red-400",
                    },
                    { label: "Virtual Volume", val: formatNaira(overview.metrics.virtualWagered), cls: "text-[#FACC15]" },
                    {
                      label: "Active Sessions / Rounds",
                      val: `${overview.metrics.activeSessionsCount} / ${overview.metrics.totalRounds}`,
                      cls: "text-emerald-300",
                    },
                  ].map((k) => (
                    <div key={k.label} className="bg-[#0F172A] border border-blue-900/60 rounded-xl p-3">
                      <div className="text-[11px] text-slate-400">{k.label}</div>
                      <div className={`font-mono text-sm sm:text-base font-black mt-0.5 ${k.cls}`}>{k.val}</div>
                    </div>
                  ))}
                </div>

                {tab === "ENGINE" && (
                  <GamesRiskAndEnginePanel
                    adminToken={adminToken}
                    aiGeminiLive={overview.aiGeminiLive}
                    gameConfigs={overview.gameConfigs}
                    gameDecisions={overview.gameDecisions || {}}
                    instantRoomStates={overview.instantRoomStates || {}}
                    top10Leagues={overview.top10Leagues || []}
                    virtualConfig={overview.virtualConfig}
                    virtualRound={overview.virtualRound}
                    virtualLiveArena={overview.virtualLiveArena}
                    onRefresh={fetchOverview}
                    onNotify={notify}
                  />
                )}

                {tab === "PLAYERS" && (
                  <PlayersAndBetsManager
                    mode="PLAYERS"
                    adminToken={adminToken}
                    players={overview.players}
                    recentRounds={overview.recentRounds}
                    activeSessions={overview.activeSessions}
                    onRefresh={fetchOverview}
                    onNotify={notify}
                  />
                )}

                {tab === "LEDGER" && (
                  <PlayersAndBetsManager
                    mode="LEDGER"
                    adminToken={adminToken}
                    players={overview.players}
                    recentRounds={overview.recentRounds}
                    activeSessions={overview.activeSessions}
                    onRefresh={fetchOverview}
                    onNotify={notify}
                  />
                )}

                {tab === "LOGS" && (
                  <div className="bg-[#0F172A] border border-blue-900/60 rounded-2xl p-4 space-y-3">
                    <h2 className="text-base font-black text-[#FACC15]">Games Admin Action Trail</h2>
                    {overview.adminLogs.length === 0 ? (
                      <p className="text-xs text-slate-400">No configuration or player adjustments logged yet.</p>
                    ) : (
                      <div className="space-y-2">
                        {overview.adminLogs.map((l) => (
                          <div
                            key={l.id}
                            className="bg-[#0A1128] border border-blue-900/50 rounded-xl px-3.5 py-2.5 text-xs flex justify-between gap-4"
                          >
                            <span className="text-slate-200">{l.action}</span>
                            <span className="font-mono text-[11px] text-slate-400 shrink-0">
                              {new Date(l.createdAt).toLocaleString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </main>
        </div>
      )}
    </div>
  );
};
