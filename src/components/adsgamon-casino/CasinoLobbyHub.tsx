import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Crown,
  Dices,
  Flame,
  Gamepad2,
  Play,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Sparkles,
  Trophy,
  Users,
  Wifi,
} from "lucide-react";
import { formatNaira } from "../adsgamon/types";
import { navigateToPath } from "../../utils/navigation";
import { CASINO_BACKDROPS } from "./casinoAssets";
import { CasinoGameDisplayConsole } from "./CasinoGameDisplayConsole";
import { CasinoLobby } from "../../pages/CasinoLobby";
import {
  CasinoBootstrapPayload,
  CasinoCategoryId,
  CasinoLiveTable,
  CasinoTableSummary,
} from "./types";

interface CasinoLobbyHubProps {
  authToken?: string | null;
  onWalletUpdated: () => Promise<void> | void;
  onNotify: (type: "ok" | "err", msg: string) => void;
}

export const CasinoLobbyHub: React.FC<CasinoLobbyHubProps> = ({
  authToken,
  onWalletUpdated,
  onNotify,
}) => {
  const [bootstrap, setBootstrap] = useState<CasinoBootstrapPayload | null>(null);
  const [tables, setTables] = useState<CasinoTableSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [wsConnected, setWsConnected] = useState(false);
  const [category, setCategory] = useState<CasinoCategoryId>("ALL");
  const [search, setSearch] = useState("");
  const [activeTable, setActiveTable] = useState<CasinoLiveTable | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [createGameKey, setCreateGameKey] = useState("EUROPEAN_ROULETTE");
  const [createLabel, setCreateLabel] = useState("");
  const [createMinStake, setCreateMinStake] = useState(500);
  const [creating, setCreating] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const activeTableIdRef = useRef<string | null>(null);

  useEffect(() => {
    activeTableIdRef.current = activeTable?.id || null;
  }, [activeTable?.id]);

  const headers = useMemo(
    () => ({
      "Content-Type": "application/json",
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    }),
    [authToken]
  );

  const fetchBootstrap = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/adsgamon-casino/bootstrap", { headers });
      if (!res.ok) throw new Error("Failed to load live multiplayer casino tables.");
      const json: CasinoBootstrapPayload = await res.json();
      setBootstrap(json);
      setTables(json.tables || []);
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Failed to load Casino Lounge");
    } finally {
      setLoading(false);
    }
  }, [headers, onNotify]);

  useEffect(() => {
    fetchBootstrap();
  }, [fetchBootstrap]);

  // Real-time WebSocket connection for synchronized 36-table ticks with auto-reconnect
  useEffect(() => {
    let closedByCleanup = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let pingTimer: ReturnType<typeof setInterval> | null = null;
    let retryDelayMs = 1500;

    const connect = () => {
      if (closedByCleanup) return;
      const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
      const tokenParam = authToken ? `?token=${encodeURIComponent(authToken)}` : "";
      const ws = new WebSocket(`${proto}//${window.location.host}/ws/adsgamon-casino${tokenParam}`);
      wsRef.current = ws;

      ws.onopen = () => {
        retryDelayMs = 1500;
        setWsConnected(true);
        if (activeTableIdRef.current) {
          ws.send(JSON.stringify({ type: "SUBSCRIBE_TABLE", tableId: activeTableIdRef.current }));
        }
        if (pingTimer) clearInterval(pingTimer);
        pingTimer = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            try {
              ws.send(JSON.stringify({ type: "PING" }));
            } catch {
              // ignore
            }
          }
        }, 25000);
      };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (msg.type === "PONG") return;
          if (msg.type === "CONNECTED" || msg.type === "LOBBY_UPDATE") {
            if (Array.isArray(msg.tables)) setTables(msg.tables);
          }
          if (
            (msg.type === "ROOM_STATE" ||
              msg.type === "ROUND_TICK" ||
              msg.type === "ROUND_SETTLED" ||
              msg.type === "CHAT_MESSAGE") &&
            msg.table
          ) {
            setActiveTable((prev) => (prev && prev.id === msg.table.id ? msg.table : prev));
          }
        } catch {
          // Ignore invalid WS messages
        }
      };

      ws.onerror = () => {
        setWsConnected(false);
      };

      ws.onclose = () => {
        setWsConnected(false);
        if (pingTimer) {
          clearInterval(pingTimer);
          pingTimer = null;
        }
        if (!closedByCleanup) {
          const delay = retryDelayMs;
          retryDelayMs = Math.min(12000, Math.round(retryDelayMs * 1.6));
          reconnectTimer = setTimeout(connect, delay);
        }
      };
    };

    connect();

    return () => {
      closedByCleanup = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (pingTimer) clearInterval(pingTimer);
      try {
        wsRef.current?.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    };
  }, [authToken]);

  const openTableConsole = async (tableId: string) => {
    try {
      const res = await fetch(`/api/adsgamon-casino/tables/${tableId}`, { headers });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Unable to open table console");
      setActiveTable(json.table);
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: "SUBSCRIBE_TABLE", tableId }));
      }
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Failed to join table");
    }
  };

  const handleCreateCustomTable = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await fetch("/api/adsgamon-casino/tables/create", {
        method: "POST",
        headers,
        body: JSON.stringify({
          gameKey: createGameKey,
          tableLabel: createLabel.trim() || undefined,
          minStake: createMinStake,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to host table");
      setShowCreateModal(false);
      setCreateLabel("");
      setActiveTable(json.table);
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: "SUBSCRIBE_TABLE", tableId: json.table.id }));
      }
      onNotify("ok", `Hosted custom live table: ${json.table.tableLabel}`);
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Failed to host table");
    } finally {
      setCreating(false);
    }
  };

  const filteredGames = useMemo(() => {
    if (!bootstrap?.games) return [];
    const q = search.trim().toLowerCase();
    return bootstrap.games.filter((g) => {
      if (category !== "ALL" && g.category !== category) return false;
      if (!q) return true;
      return (
        g.name.toLowerCase().includes(q) ||
        g.tagline.toLowerCase().includes(q) ||
        g.family.toLowerCase().includes(q)
      );
    });
  }, [bootstrap, category, search]);

  const tablesByGameKey = useMemo(() => {
    const map: Record<string, CasinoTableSummary> = {};
    for (const t of tables) {
      if (!map[t.gameKey] || t.humanSeatsCount > map[t.gameKey].humanSeatsCount) {
        map[t.gameKey] = t;
      }
    }
    return map;
  }, [tables]);

  if (activeTable) {
    return (
      <CasinoGameDisplayConsole
        table={activeTable}
        walletBalance={bootstrap?.wallet?.mainBalance || 0}
        authToken={authToken}
        onBackToLobby={() => {
          setActiveTable(null);
          fetchBootstrap();
        }}
        onTableUpdated={(next) => setActiveTable(next)}
        onWalletUpdated={async () => {
          await onWalletUpdated();
          const res = await fetch("/api/adsgamon-casino/bootstrap", { headers });
          if (res.ok) {
            const j: CasinoBootstrapPayload = await res.json();
            setBootstrap(j);
          }
        }}
        onNotify={onNotify}
      />
    );
  }

  const liveTablesSection = (
    <div className="space-y-5">
      {/* LIVE TABLES BANNER */}
      <div className="relative rounded-2xl overflow-hidden border border-yellow-400/35 bg-[#070B19] shadow-2xl">
        <img
          src={CASINO_BACKDROPS.salon}
          alt="AdSGamOn Live Multiplayer Casino Lounge"
          className="absolute inset-0 w-full h-full object-cover opacity-45"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#070B19]/95 via-[#070B19]/80 to-[#070B19]/50" />

        <div className="relative z-10 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs font-black uppercase tracking-widest text-yellow-400">
              <span className="flex items-center gap-1.5">
                <Crown className="w-4 h-4" />
                Live Multiplayer Tables &amp; Crash
              </span>
              <span
                className={`text-[10px] font-mono px-2 py-0.5 rounded flex items-center gap-1 tracking-normal ${
                  wsConnected
                    ? "bg-emerald-500/20 text-emerald-300"
                    : "bg-amber-500/20 text-amber-300"
                }`}
              >
                <Wifi className="w-3 h-3" />
                {wsConnected ? "LIVE SYNC" : "RECONNECTING..."}
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
              7 Flagship Real-Time Live Tables
            </h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              Synchronized live rooms across Blackjack VIP, Baccarat Squeeze, European Roulette,
              Macau Sic Bo, Sky Jet Crash, VIP Mines Royal &amp; Cascade Plinko Pro.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="px-4 py-2.5 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer shadow-lg"
            >
              <Plus className="w-4 h-4" />
              Host Private / VIP Table
            </button>
            <button
              type="button"
              onClick={() => navigateToPath("/casino-admin")}
              className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-yellow-400/35 text-yellow-300 font-bold text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Shield className="w-4 h-4" />
              Casino Admin Console
            </button>
          </div>
        </div>
      </div>

      {/* CATEGORY FILTER TABS & SEARCH */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0F172A] border border-white/10 rounded-2xl p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(bootstrap?.categories || [
            { id: "ALL", label: "All 7 Live Tables" },
            { id: "CARD_TABLES", label: "Card Tables (2)" },
            { id: "ROULETTE_WHEELS", label: "Roulette (1)" },
            { id: "DICE_SICBO", label: "Sic Bo (1)" },
            { id: "CRASH_RISK", label: "Crash & Risk (3)" },
          ]).map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id as CasinoCategoryId)}
                className={`px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? "bg-yellow-400 text-[#0A1128]"
                    : "bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white"
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-60">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search live tables..."
              className="w-full bg-[#0A1128] border border-white/15 rounded-xl pl-8 pr-3 py-2 text-xs text-white outline-none focus:border-yellow-400"
            />
          </div>
          <button
            type="button"
            onClick={fetchBootstrap}
            disabled={loading}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* 7-TABLE MULTIPLAYER CASINO GRID */}
      {loading && !bootstrap ? (
        <div className="py-12 text-center text-sm text-slate-400">
          Loading synchronized live casino tables...
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredGames.map((game) => {
            const live = tablesByGameKey[game.key];
            const backdrop = CASINO_BACKDROPS[game.backdropKey] || CASINO_BACKDROPS.salon;
            const tableId = live?.id || game.primaryTableId;

            return (
              <div
                key={game.key}
                className="group bg-[#0F172A] border border-white/10 hover:border-yellow-400/50 rounded-2xl overflow-hidden flex flex-col transition-all shadow-lg"
              >
                <div className="relative h-32 overflow-hidden bg-black">
                  <img
                    src={backdrop}
                    alt={game.name}
                    className="w-full h-full object-cover opacity-75 group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0F172A] via-[#0F172A]/20 to-transparent" />
                  <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
                    <span className="px-2 py-0.5 rounded bg-black/75 text-[10px] font-black text-yellow-400 tabular-nums">
                      RTP {game.rtpPct}%
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-black uppercase tabular-nums ${
                        !game.enabled
                          ? "bg-red-600 text-white"
                          : live?.phase === "BETTING"
                          ? "bg-emerald-500 text-slate-950"
                          : live?.phase === "SETTLED"
                          ? "bg-blue-500 text-white"
                          : "bg-amber-400 text-slate-950"
                      }`}
                    >
                      {!game.enabled
                        ? "Paused"
                        : live?.phase === "BETTING"
                        ? `Play ${Math.floor(live.secondsRemaining / 60)}:${String(live.secondsRemaining % 60).padStart(2, "0")}`
                        : live?.phase === "SETTLED"
                        ? `Wait ${Math.floor(live.secondsRemaining / 60)}:${String(live.secondsRemaining % 60).padStart(2, "0")}`
                        : "Live Spin"}
                    </span>
                  </div>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <div>
                    <h3 className="text-sm font-black text-white truncate">{game.name}</h3>
                    <p className="text-[11px] text-slate-400 mt-1 line-clamp-2">{game.tagline}</p>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-300 border-t border-white/10 pt-2.5 tabular-nums">
                    <span>Min {formatNaira(game.minStake)}</span>
                    <span className="flex items-center gap-1 text-emerald-400 font-bold">
                      <Users className="w-3.5 h-3.5" />
                      {live ? `${live.seatsCount}/${live.maxSeats}` : `3/${game.maxSeats}`}
                    </span>
                    <span className="font-bold text-yellow-400">
                      {live && live.totalPot > 0 ? formatNaira(live.totalPot) : `Max ${formatNaira(game.maxStake)}`}
                    </span>
                  </div>

                  <button
                    type="button"
                    disabled={!game.enabled || !tableId}
                    onClick={() => tableId && openTableConsole(tableId)}
                    className="w-full py-2.5 rounded-xl bg-yellow-400 hover:bg-yellow-300 disabled:opacity-40 text-[#0A1128] font-black text-xs flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    {game.enabled ? "Enter Live Console" : "Paused by Admin"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* LIVE ROUND SETTLEMENTS FEED */}
      {bootstrap?.recentLedger?.length ? (
        <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-4 space-y-3">
          <h3 className="text-xs font-black text-white uppercase tracking-wider flex items-center gap-1.5">
            <Trophy className="w-4 h-4 text-yellow-400" />
            Recent Multiplayer Casino Settlements
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {bootstrap.recentLedger.slice(0, 6).map((item) => (
              <div
                key={item.id}
                className="p-3 rounded-xl bg-[#0A1128] border border-white/10 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-black text-white truncate">{item.gameName}</div>
                  <div className="text-[11px] text-slate-400 truncate">{item.outcomeSummary}</div>
                </div>
                <div className="text-right shrink-0 tabular-nums">
                  <div className="font-black text-emerald-400">{formatNaira(item.totalPaid)}</div>
                  <div className="text-[10px] text-slate-500">Round #{item.roundNumber}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* HOST PRIVATE / CUSTOM TABLE MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#0F172A] border border-yellow-400/40 rounded-2xl p-6 max-w-md w-full space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-white">Host Custom Casino Table</h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="text-xs font-bold text-slate-400 hover:text-white cursor-pointer"
              >
                Close
              </button>
            </div>
            <form onSubmit={handleCreateCustomTable} className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">Select Live Table Game</label>
                <select
                  value={createGameKey}
                  onChange={(e) => setCreateGameKey(e.target.value)}
                  className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2.5 text-xs text-white outline-none"
                >
                  {(bootstrap?.games || []).map((g) => (
                    <option key={g.key} value={g.key}>
                      {g.name} (Min {formatNaira(g.minStake)})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">Table Name</label>
                <input
                  type="text"
                  value={createLabel}
                  onChange={(e) => setCreateLabel(e.target.value)}
                  placeholder="e.g. Lagos High-Roller Table"
                  className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2.5 text-xs text-white outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-300 mb-1">Minimum Stake (NGN)</label>
                <input
                  type="number"
                  min={100}
                  value={createMinStake}
                  onChange={(e) => setCreateMinStake(Number(e.target.value))}
                  className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2.5 text-xs text-white tabular-nums outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={creating}
                className="w-full py-3 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-xs cursor-pointer"
              >
                {creating ? "Launching Live Room..." : "Create & Open Live Table"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <CasinoLobby
      authToken={authToken}
      liveTablesSlot={liveTablesSection}
      onWalletUpdated={onWalletUpdated}
      onNotify={onNotify}
    />
  );
};
