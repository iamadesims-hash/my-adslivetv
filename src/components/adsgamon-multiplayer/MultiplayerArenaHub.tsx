import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bot,
  Crown,
  Dices,
  Flame,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Wifi,
} from "lucide-react";
import { formatNaira } from "../adsgamon/types";
import { playGameSfx } from "../adsgamon-games/gameMediaAssets";
import { LudoBoardStage } from "./LudoBoardStage";
import { NinjaWhotStage } from "./NinjaWhotStage";
import {
  MultiplayerBootstrapPayload,
  MultiplayerGameType,
  MultiplayerTable,
  WhotShapeType,
} from "./types";

interface MultiplayerArenaHubProps {
  authToken?: string | null;
  initialGameFilter?: MultiplayerGameType;
  onWalletUpdated: () => Promise<void> | void;
  onNotify: (type: "ok" | "err", msg: string) => void;
}

export const MultiplayerArenaHub: React.FC<MultiplayerArenaHubProps> = ({
  authToken,
  initialGameFilter,
  onWalletUpdated,
  onNotify,
}) => {
  const [payload, setPayload] = useState<MultiplayerBootstrapPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [wsConnected, setWsConnected] = useState(false);
  const [activeTableId, setActiveTableId] = useState<string | null>(null);
  const [liveTable, setLiveTable] = useState<MultiplayerTable | null>(null);
  const [gameFilter, setGameFilter] = useState<"ALL" | MultiplayerGameType>(
    initialGameFilter || "ALL"
  );

  // Create Table Controls (Pick Color -> Set Bet -> Place Bet -> Start Game)
  const [createType, setCreateType] = useState<MultiplayerGameType>(initialGameFilter || "LUDO");
  const [preferredColor, setPreferredColor] = useState<"RED" | "GREEN" | "YELLOW" | "BLUE">("RED");
  const [createBuyIn, setCreateBuyIn] = useState<number>(500);
  const [createPlayers, setCreatePlayers] = useState<number>(2);
  const [creating, setCreating] = useState(false);

  // Action + Betting Controls
  const [busy, setBusy] = useState(false);
  const [specStake, setSpecStake] = useState<number>(500);
  const [chatText, setChatText] = useState("");
  const [muted, setMuted] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const wsRef = useRef<WebSocket | null>(null);
  const activeTableIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (initialGameFilter) {
      setGameFilter(initialGameFilter);
      setCreateType(initialGameFilter);
      if (payload?.tables?.length) {
        const currentMatches = liveTable?.gameType === initialGameFilter;
        if (!currentMatches) {
          const nextMatch =
            payload.tables.find(
              (t) => t.gameType === initialGameFilter && t.status === "IN_PROGRESS"
            ) ||
            payload.tables.find(
              (t) => t.gameType === initialGameFilter && t.status === "WAITING"
            ) ||
            payload.tables.find((t) => t.gameType === initialGameFilter) ||
            null;
          if (nextMatch) {
            activeTableIdRef.current = nextMatch.id;
            setActiveTableId(nextMatch.id);
            setLiveTable(nextMatch);
            if (wsRef.current?.readyState === WebSocket.OPEN) {
              wsRef.current.send(
                JSON.stringify({
                  type: "SUBSCRIBE_TABLE",
                  tableId: nextMatch.id,
                  token: authToken || undefined,
                })
              );
            }
          }
        }
      }
    }
  }, [initialGameFilter, payload, liveTable?.gameType, authToken]);

  const authHeaders = useCallback(
    () => ({
      "Content-Type": "application/json",
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    }),
    [authToken]
  );

  const loadBootstrap = useCallback(async () => {
    try {
      const res = await fetch("/api/adsgamon-multiplayer/bootstrap", {
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
      });
      if (!res.ok) throw new Error("Failed to load Multiplayer Ludo & Whot Arena");
      const json: MultiplayerBootstrapPayload = await res.json();
      setPayload(json);

      // Select initial visible table matching current filter
      const preferred =
        json.tables.find(
          (t) =>
            t.id === activeTableIdRef.current &&
            (!initialGameFilter || t.gameType === initialGameFilter)
        ) ||
        json.tables.find(
          (t) =>
            (!initialGameFilter || t.gameType === initialGameFilter) &&
            t.status === "IN_PROGRESS"
        ) ||
        json.tables.find((t) => (initialGameFilter ? t.gameType === initialGameFilter : true)) ||
        json.tables[0] ||
        null;

      if (preferred) {
        activeTableIdRef.current = preferred.id;
        setActiveTableId(preferred.id);
        setLiveTable(preferred);
      }
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Multiplayer load error");
    } finally {
      setLoading(false);
    }
  }, [authToken, initialGameFilter, onNotify]);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  // Real-time WebSocket subscription with exponential backoff auto-reconnect & heartbeat
  useEffect(() => {
    let closedByCleanup = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let pingTimer: ReturnType<typeof setInterval> | null = null;
    let retryDelayMs = 1500;

    const connect = () => {
      if (closedByCleanup) return;
      const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
      const params = new URLSearchParams();
      if (authToken) params.set("token", authToken);
      if (activeTableIdRef.current) params.set("tableId", activeTableIdRef.current);

      const ws = new WebSocket(`${proto}//${window.location.host}/ws/adsgamon-multiplayer?${params.toString()}`);
      wsRef.current = ws;

      ws.onopen = () => {
        retryDelayMs = 1500;
        setWsConnected(true);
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
          const msg = JSON.parse(String(evt.data));
          if (msg.type === "PONG") return;
          if (msg.type === "CONNECTED" || msg.type === "LOBBY_UPDATE") {
            setPayload((prev) =>
              prev
                ? {
                    ...prev,
                    tables: Array.isArray(msg.tables) ? msg.tables : prev.tables,
                    roomClocks: msg.roomClocks || prev.roomClocks,
                  }
                : prev
            );
          }
          if (msg.type === "ROOM_STATE" && msg.table) {
            const incoming: MultiplayerTable = msg.table;
            if (!activeTableIdRef.current || incoming.id === activeTableIdRef.current) {
              setLiveTable((prev) => {
                // Play crisp audio cues when match settles on screen
                if (prev?.status === "IN_PROGRESS" && incoming.status === "SETTLED") {
                  const weWon = incoming.mySeatIdx >= 0 && incoming.winnerInfo?.seatIdx === incoming.mySeatIdx;
                  playGameSfx(weWon ? "win" : "whistle", muted);
                  onWalletUpdated();
                  loadBootstrap();
                }
                return incoming;
              });
            }
          }
        } catch {
          // ignore malformed socket message
        }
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

      ws.onerror = () => {
        setWsConnected(false);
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
  }, [authToken, muted, onWalletUpdated, loadBootstrap]);

  const selectTable = (tbl: MultiplayerTable) => {
    activeTableIdRef.current = tbl.id;
    setActiveTableId(tbl.id);
    setLiveTable(tbl);
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: "SUBSCRIBE_TABLE",
          tableId: tbl.id,
          token: authToken || undefined,
        })
      );
    }
  };

  const handleCreateTable = async (launchWithAiNow = false) => {
    setCreating(true);
    playGameSfx("bet", muted);
    try {
      const res = await fetch("/api/adsgamon-multiplayer/tables/create", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          gameType: createType,
          buyIn: createBuyIn,
          maxPlayers: createPlayers,
          preferredColor,
          startWithAiNow: launchWithAiNow,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Unable to place bet & open table");
      selectTable(json.table);
      onNotify(
        "ok",
        launchWithAiNow
          ? `${createType === "LUDO" ? "Ludo Royal" : "Ninja Whot"} match started (${preferredColor} · ${formatNaira(createBuyIn)})!`
          : `Bet locked (${preferredColor} · ${formatNaira(createBuyIn)}). Click Start Game to play!`
      );
      await loadBootstrap();
      await onWalletUpdated();
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Table creation failed");
    } finally {
      setCreating(false);
    }
  };

  const handleJoinTable = async (tableId: string) => {
    setBusy(true);
    playGameSfx("bet", muted);
    try {
      const res = await fetch(`/api/adsgamon-multiplayer/tables/${tableId}/join`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({}),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not join table");
      selectTable(json.table);
      onNotify("ok", "Joined table seat! Match ready.");
      await loadBootstrap();
      await onWalletUpdated();
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Join error");
    } finally {
      setBusy(false);
    }
  };

  const handleStartWithAi = async (tableId: string) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/adsgamon-multiplayer/tables/${tableId}/start-ai`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({}),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to fill AI seats");
      setLiveTable(json.table);
      playGameSfx("whistle", muted);
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "AI start failed");
    } finally {
      setBusy(false);
    }
  };

  const handleRollLudo = async () => {
    if (!liveTable) return;
    setBusy(true);
    playGameSfx("tick", muted);
    try {
      const res = await fetch(`/api/adsgamon-multiplayer/tables/${liveTable.id}/ludo/roll`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({}),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Roll rejected");
      setLiveTable(json.table);
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Dice roll error");
    } finally {
      setBusy(false);
    }
  };

  const handleMoveLudo = async (tokenIdx: number, dieValue?: number) => {
    if (!liveTable) return;
    setBusy(true);
    playGameSfx("kick", muted);
    try {
      const res = await fetch(`/api/adsgamon-multiplayer/tables/${liveTable.id}/ludo/move`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          tokenIdx,
          ...(dieValue !== undefined ? { dieValue } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Move rejected");
      setLiveTable(json.table);
      if (json.capturedOpponent) playGameSfx("crash", muted);
      if (json.winnerSeatIdx !== null) {
        playGameSfx("win", muted);
        await onWalletUpdated();
        await loadBootstrap();
      }
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Token move error");
    } finally {
      setBusy(false);
    }
  };

  const handlePlayWhot = async (cardId: string, demandedShape?: WhotShapeType) => {
    if (!liveTable) return;
    setBusy(true);
    playGameSfx("card", muted);
    try {
      const res = await fetch(`/api/adsgamon-multiplayer/tables/${liveTable.id}/whot/play`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ cardId, demandedShape }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Card play rejected");
      setLiveTable(json.table);
      if (json.won) {
        playGameSfx("win", muted);
        await onWalletUpdated();
        await loadBootstrap();
      }
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Card play error");
    } finally {
      setBusy(false);
    }
  };

  const handleDrawWhot = async () => {
    if (!liveTable) return;
    setBusy(true);
    playGameSfx("tick", muted);
    try {
      const res = await fetch(`/api/adsgamon-multiplayer/tables/${liveTable.id}/whot/draw`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({}),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Market draw failed");
      setLiveTable(json.table);
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Draw error");
    } finally {
      setBusy(false);
    }
  };

  const handlePlaceSpectatorBet = async (seatIdx: number, pickName: string, odds: number) => {
    if (!liveTable) return;
    setBusy(true);
    playGameSfx("bet", muted);
    try {
      const res = await fetch(`/api/adsgamon-multiplayer/tables/${liveTable.id}/spectator-bet`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ seatIdx, stake: specStake }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Bet placement failed");
      onNotify("ok", `Backed ${pickName} @ ${odds}x for ${formatNaira(specStake)}!`);
      await loadBootstrap();
      await onWalletUpdated();
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Spectator bet failed");
    } finally {
      setBusy(false);
    }
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim() || !liveTable) return;
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: "CHAT",
          tableId: liveTable.id,
          text: chatText.trim(),
        })
      );
      setChatText("");
    }
  };

  const visibleTables = useMemo(() => {
    if (!payload) return [];
    return payload.tables.filter((t) => gameFilter === "ALL" || t.gameType === gameFilter);
  }, [payload, gameFilter]);

  if (loading || !payload) {
    return (
      <div className="bg-[#0A1128] border border-blue-900/60 rounded-2xl p-10 text-center space-y-3">
        <div className="w-8 h-8 border-4 border-[#FACC15] border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-xs font-bold text-[#FACC15]">CONNECTING REAL-TIME WEBSOCKET ARENA...</p>
      </div>
    );
  }

  const activeCfg = payload.configs[createType];

  const activeClock = payload.roomClocks?.[createType];
  const clockRem = activeClock
    ? activeClock.phase === "PAUSED"
      ? Math.max(0, Math.round(activeClock.remainingSec || 0))
      : Math.max(0, Math.ceil((activeClock.phaseEndsAt - nowMs) / 1000))
    : 0;
  const clockLabel = !activeClock
    ? "PLAYING 4:00"
    : activeClock.phase === "PAUSED"
      ? "PAUSED BY ADMIN"
      : activeClock.phase === "WAITING"
        ? `WAIT FOR NEXT ROUND · ${Math.floor(clockRem / 60)}:${String(clockRem % 60).padStart(2, "0")}`
        : `PLAY WINDOW OPEN · ${Math.floor(clockRem / 60)}:${String(clockRem % 60).padStart(2, "0")}`;

  return (
    <div className="space-y-4">
      <div className="bg-gradient-to-r from-[#0F172A] via-[#1E3A8A]/75 to-[#0F172A] border border-yellow-400/35 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-black text-[#FACC15]">
              Real-Time Multiplayer Ludo Royal &amp; Ninja Whot! Arena
            </h3>
            <span
              className={`text-[10px] font-mono px-2 py-0.5 rounded flex items-center gap-1 ${
                wsConnected
                  ? "bg-emerald-500/20 text-emerald-300"
                  : "bg-amber-500/20 text-amber-300"
              }`}
            >
              <Wifi className="w-3 h-3" />
              {wsConnected ? "LIVE WEBSOCKET" : "RECONNECTING..."}
            </span>
            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-yellow-400/15 text-yellow-300 tabular-nums">
              {createType}: {clockLabel}
            </span>
          </div>
          <p className="text-xs text-blue-100/80">
            Play live 2–4P Cash Tables with real human challengers or AI masters — plus live Spectator Winner Betting at dynamic AI odds.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="bg-[#070C1D] border border-blue-900/60 px-3 py-1.5 rounded-xl text-xs font-mono">
            <span className="text-slate-400">Cash:</span>{" "}
            <strong className="text-emerald-400">{formatNaira(payload.wallet.mainBalance)}</strong>
          </div>
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4 text-[#FACC15]" />}
          </button>
          <button
            type="button"
            onClick={loadBootstrap}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-[#FACC15] cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 4-STEP REAL-TIME BET & PLAY LAUNCH CONSOLE */}
      <div className="bg-[#0A1128] border border-yellow-400/35 rounded-2xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-900/50 pb-2.5">
          <div>
            <h4 className="text-xs font-black text-[#FACC15] uppercase tracking-wider">
              Pre-Game Bet &amp; Launch Flow
            </h4>
            <p className="text-[11px] text-slate-400">
              Pick Color &amp; Mode &rarr; Set Bet Amount &rarr; Place Bet &rarr; Start Game
            </p>
          </div>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setCreateType("LUDO")}
              className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer ${
                createType === "LUDO" ? "bg-[#FACC15] text-[#0A1128]" : "bg-[#0F172A] text-slate-300 border border-blue-900/60"
              }`}
            >
              <Dices className="w-3.5 h-3.5" /> Ludo (2 Dice)
            </button>
            <button
              type="button"
              onClick={() => setCreateType("NINJA_WHOT")}
              className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer ${
                createType === "NINJA_WHOT" ? "bg-[#FACC15] text-[#0A1128]" : "bg-[#0F172A] text-slate-300 border border-blue-900/60"
              }`}
            >
              <Flame className="w-3.5 h-3.5" /> Ninja Whot!
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
          {/* 1. PICK PLAYER COLOR & SEATS */}
          <div className="lg:col-span-4 space-y-1.5">
            <label className="text-[11px] font-bold text-slate-300 block">
              1. Pick Color / House &amp; Table Size
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "RED", label: "Red", dot: "bg-red-500" },
                  { id: "GREEN", label: "Green", dot: "bg-emerald-500" },
                  { id: "YELLOW", label: "Yellow", dot: "bg-yellow-400" },
                  { id: "BLUE", label: "Blue", dot: "bg-blue-500" },
                ] as const
              ).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setPreferredColor(c.id)}
                  className={`px-2.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 border cursor-pointer ${
                    preferredColor === c.id
                      ? "bg-[#1E3A8A] border-[#FACC15] text-white shadow"
                      : "bg-[#0F172A] border-blue-900/60 text-slate-300 hover:text-white"
                  }`}
                >
                  <span className={`w-2.5 h-2.5 rounded-full ${c.dot}`} aria-hidden="true" />
                  {c.label}
                </button>
              ))}
              <div className="flex gap-1 ml-auto">
                {[2, 3, 4].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setCreatePlayers(n)}
                    className={`px-2 py-2 rounded-lg text-xs font-mono font-bold cursor-pointer ${
                      createPlayers === n ? "bg-[#FACC15] text-[#0A1128]" : "bg-[#0F172A] text-slate-300"
                    }`}
                  >
                    {n}P
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* 2. SET BET AMOUNT */}
          <div className="lg:col-span-4 space-y-1.5">
            <label className="text-[11px] font-bold text-slate-300 block">
              2. Set Bet Amount (₦) · Est. Pot {formatNaira(createBuyIn * createPlayers)}
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                type="number"
                min={activeCfg?.minBuyIn || 100}
                max={activeCfg?.maxBuyIn || 500000}
                value={createBuyIn}
                onChange={(e) => setCreateBuyIn(Math.max(50, Number(e.target.value)))}
                className="w-24 bg-[#070C1D] border border-[#FACC15]/60 rounded-lg px-2.5 py-2 text-xs font-mono font-black text-[#FACC15]"
              />
              {[200, 500, 1000, 2500, 5000].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setCreateBuyIn(amt)}
                  className={`px-2 py-2 rounded-lg text-[11px] font-mono font-bold cursor-pointer ${
                    createBuyIn === amt ? "bg-[#1E3A8A] border border-[#FACC15] text-[#FACC15]" : "bg-[#0F172A] text-slate-300"
                  }`}
                >
                  ₦{amt.toLocaleString()}
                </button>
              ))}
            </div>
          </div>

          {/* 3. PLACE BET & 4. START GAME */}
          <div className="lg:col-span-4 flex flex-wrap sm:flex-nowrap gap-2">
            <button
              type="button"
              disabled={creating || !activeCfg?.enabled || payload.user.isBannedFromMultiplayer}
              onClick={() => handleCreateTable(false)}
              className="flex-1 px-3 py-2.5 rounded-xl bg-[#1E3A8A] hover:bg-blue-700 border border-[#FACC15]/70 disabled:opacity-50 text-white font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4 text-[#FACC15]" />
              {creating ? "Locking..." : "3. Place Bet"}
            </button>

            {liveTable?.status === "WAITING" ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => handleStartWithAi(liveTable.id)}
                className="flex-1 px-3 py-2.5 rounded-xl bg-[#FACC15] hover:bg-yellow-300 disabled:opacity-50 text-[#0A1128] font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Bot className="w-4 h-4" />
                4. Start Game Now
              </button>
            ) : (
              <button
                type="button"
                disabled={creating || !activeCfg?.enabled || payload.user.isBannedFromMultiplayer}
                onClick={() => handleCreateTable(true)}
                className="flex-1 px-3 py-2.5 rounded-xl bg-[#FACC15] hover:bg-yellow-300 disabled:opacity-50 text-[#0A1128] font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Bot className="w-4 h-4" />
                4. Bet &amp; Start
              </button>
            )}
          </div>
        </div>
      </div>

      {/* MAIN LIVE STAGE + SPECTATOR BETTING & LOBBY SIDEBAR */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div className="xl:col-span-8 bg-[#0A1128] border border-blue-900/60 rounded-2xl p-4 space-y-4">
          {!liveTable ? (
            <div className="py-16 text-center text-xs text-slate-400">
              Select a live table or pick your color &amp; place bet above!
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-900/50 pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-[#1E3A8A] text-[#FACC15] text-[10px] font-black">
                      {liveTable.gameType === "LUDO" ? "LUDO ROYAL · 2 DICE" : "NINJA WHOT!"}
                    </span>
                    <h4 className="text-sm sm:text-base font-black text-white">{liveTable.title}</h4>
                  </div>
                  <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                    Buy-In: <b className="text-white">{formatNaira(liveTable.buyIn)}</b> · Total Pot:{" "}
                    <b className="text-emerald-400">{formatNaira(liveTable.potTotal)}</b> · House Rake:{" "}
                    <b>{liveTable.houseRakePct}%</b>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {liveTable.status === "WAITING" && liveTable.mySeatIdx < 0 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleJoinTable(liveTable.id)}
                      className="px-3 py-1.5 rounded-xl bg-[#FACC15] hover:bg-yellow-300 text-[#0A1128] font-black text-xs cursor-pointer"
                    >
                      Join Seat ({formatNaira(liveTable.buyIn)})
                    </button>
                  )}
                  {liveTable.status === "WAITING" && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleStartWithAi(liveTable.id)}
                      className="px-3 py-1.5 rounded-xl bg-[#1E3A8A] hover:bg-blue-700 text-[#FACC15] font-bold text-xs flex items-center gap-1 cursor-pointer"
                    >
                      <Bot className="w-3.5 h-3.5" /> Start Game Now
                    </button>
                  )}
                </div>
              </div>

              {liveTable.status === "WAITING" ? (
                <div className="py-8 px-4 text-center space-y-4 bg-[#070C1D] border border-yellow-400/35 rounded-2xl">
                  <Users className="w-8 h-8 text-[#FACC15] mx-auto" />
                  <div className="text-sm font-black text-white">
                    Bet Locked! Ready to Start ({liveTable.seats.length}/{liveTable.maxPlayers} Seated · Pot {formatNaira(liveTable.potTotal)})
                  </div>
                  <div className="flex flex-wrap justify-center gap-2">
                    {liveTable.seats.map((s) => (
                      <span
                        key={s.userId + s.seatIdx}
                        className="px-3 py-1 rounded-lg bg-[#0F172A] border border-blue-900/60 text-xs font-bold text-white"
                      >
                        {s.color} · {s.name}
                      </span>
                    ))}
                  </div>
                  <p className="text-xs text-slate-400 max-w-md mx-auto">
                    Other live players can click &quot;Join Seat&quot; on this room, or click below to launch immediately against AI challengers.
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleStartWithAi(liveTable.id)}
                    className="px-6 py-2.5 rounded-xl bg-[#FACC15] hover:bg-yellow-300 text-[#0A1128] font-black text-xs inline-flex items-center gap-2 cursor-pointer"
                  >
                    <Bot className="w-4 h-4" /> Start Game Now w/ Challengers
                  </button>
                </div>
              ) : liveTable.gameType === "LUDO" ? (
                <LudoBoardStage
                  table={liveTable}
                  busy={busy}
                  onRollDice={handleRollLudo}
                  onMoveToken={handleMoveLudo}
                />
              ) : (
                <NinjaWhotStage
                  table={liveTable}
                  busy={busy}
                  onPlayCard={handlePlayWhot}
                  onDrawMarket={handleDrawWhot}
                />
              )}

              {/* LIVE TABLE CHAT */}
              <div className="bg-[#070C1D] border border-blue-900/50 rounded-xl p-3 space-y-2">
                <div className="text-[11px] font-bold text-slate-300 flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5 text-[#FACC15]" /> Real-Time Table Feed &amp; Chat
                </div>
                <div className="max-h-24 overflow-y-auto space-y-1 text-[11px]">
                  {liveTable.chat.map((c) => (
                    <div key={c.id} className="text-slate-300">
                      <span className="font-bold text-[#FACC15] mr-1.5">{c.sender}:</span>
                      <span>{c.text}</span>
                    </div>
                  ))}
                </div>
                <form onSubmit={handleSendChat} className="flex gap-2">
                  <input
                    type="text"
                    value={chatText}
                    onChange={(e) => setChatText(e.target.value)}
                    placeholder="Send live message to table..."
                    className="flex-1 bg-[#0F172A] border border-blue-900/60 rounded-lg px-3 py-1.5 text-xs text-white outline-none focus:border-[#FACC15]"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg bg-[#1E3A8A] hover:bg-blue-700 text-[#FACC15] text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" /> Send
                  </button>
                </form>
              </div>
            </>
          )}
        </div>

        {/* RIGHT SIDEBAR: LIVE SPECTATOR ODDS BETTING + OPEN TABLES */}
        <aside className="xl:col-span-4 space-y-4">
          {/* LIVE SPECTATOR BETTING SLIP */}
          {liveTable && (
            <div className="bg-[#0A1128] border border-yellow-400/35 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-blue-900/50 pb-2">
                <h4 className="text-xs font-black text-[#FACC15] flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4" /> Live Winner Betting (AI Odds)
                </h4>
                <span className="text-[10px] font-mono text-emerald-400">REAL-TIME ODDS</span>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-slate-400">Bet Stake (₦):</span>
                <div className="flex items-center gap-1">
                  {[200, 500, 1000, 2500].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setSpecStake(amt)}
                      className={`px-2 py-1 rounded text-[10px] font-mono font-bold cursor-pointer ${
                        specStake === amt ? "bg-[#FACC15] text-[#0A1128]" : "bg-[#0F172A] text-slate-300"
                      }`}
                    >
                      ₦{amt}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                {liveTable.spectatorMarkets.map((mk) => (
                  <button
                    key={`${liveTable.id}_mk_${mk.seatIdx}`}
                    type="button"
                    disabled={
                      busy ||
                      (liveTable.status !== "WAITING" && liveTable.status !== "IN_PROGRESS") ||
                      payload.user.isBannedFromMultiplayer
                    }
                    onClick={() => handlePlaceSpectatorBet(mk.seatIdx, mk.name, mk.odds)}
                    className="w-full bg-[#0F172A] hover:bg-[#1E3A8A] border border-blue-900/60 hover:border-[#FACC15] rounded-xl p-2.5 flex items-center justify-between text-xs transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <div className="text-left min-w-0">
                      <div className="font-bold text-white truncate">{mk.name}</div>
                      <div className="text-[10px] text-slate-400 font-mono">
                        Win Prob: {mk.winProbPct}% · {mk.color}
                      </div>
                    </div>
                    <div className="text-right shrink-0 ml-2">
                      <div className="px-2.5 py-1 rounded-lg bg-[#FACC15] text-[#0A1128] font-mono font-black text-xs">
                        {mk.odds.toFixed(2)}x
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* LOBBY TABLE SWITCHER */}
          <div className="bg-[#0A1128] border border-blue-900/60 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-black text-white flex items-center gap-1.5">
                <Crown className="w-4 h-4 text-[#FACC15]" /> Live Rooms ({visibleTables.length})
              </h4>
              <div className="flex gap-1">
                {(["ALL", "LUDO", "NINJA_WHOT"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setGameFilter(f)}
                    className={`px-2 py-1 rounded text-[10px] font-bold cursor-pointer ${
                      gameFilter === f ? "bg-[#FACC15] text-[#0A1128]" : "bg-[#0F172A] text-slate-400"
                    }`}
                  >
                    {f === "NINJA_WHOT" ? "WHOT" : f}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2 max-h-[280px] overflow-y-auto pr-1">
              {visibleTables.map((t) => {
                const selected = liveTable?.id === t.id;
                return (
                  <div
                    key={t.id}
                    onClick={() => selectTable(t)}
                    className={`p-3 rounded-xl border cursor-pointer transition-all text-xs space-y-1 ${
                      selected
                        ? "bg-[#1E3A8A]/60 border-[#FACC15]"
                        : "bg-[#0F172A] border-blue-900/50 hover:border-blue-500"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-black text-white truncate">{t.title}</span>
                      <span
                        className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded ${
                          t.status === "IN_PROGRESS"
                            ? "bg-emerald-500/20 text-emerald-300"
                            : t.status === "WAITING"
                            ? "bg-amber-500/20 text-amber-300"
                            : "bg-slate-700 text-slate-300"
                        }`}
                      >
                        {t.status}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                      <span>
                        {t.gameType === "LUDO" ? "Ludo" : "Ninja Whot"} · {t.seats.length}/{t.maxPlayers}P
                      </span>
                      <span className="text-[#FACC15] font-bold">Pot {formatNaira(t.potTotal)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* MY SPECTATOR BETS */}
          {payload.mySpectatorBets.length > 0 && (
            <div className="bg-[#0A1128] border border-blue-900/60 rounded-2xl p-4 space-y-2">
              <h4 className="text-xs font-black text-[#FACC15] flex items-center gap-1.5">
                <Trophy className="w-4 h-4" /> My Live Multiplayer Bets
              </h4>
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {payload.mySpectatorBets.slice(0, 8).map((b) => (
                  <div
                    key={b.id}
                    className="bg-[#0F172A] border border-blue-900/50 rounded-lg p-2 text-[11px] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-white truncate">{b.pickLabel}</div>
                      <div className="text-[10px] text-slate-400 font-mono">
                        {formatNaira(b.stake)} @ {b.odds}x
                      </div>
                    </div>
                    <span
                      className={`font-mono font-black shrink-0 ${
                        b.status === "WON"
                          ? "text-emerald-400"
                          : b.status === "LOST"
                          ? "text-red-400"
                          : "text-amber-300"
                      }`}
                    >
                      {b.status === "WON" ? `+${formatNaira(b.payout)}` : b.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* MULTIPLAYER MATCH SETTLEMENT LEDGER */}
      <div className="bg-[#0A1128] border border-blue-900/60 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-black text-[#FACC15] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4" /> Settled Ludo &amp; Ninja Whot Matches Ledger
          </h4>
          <span className="text-[11px] text-slate-400">{payload.recentMatches.length} recent matches</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="text-slate-400 border-b border-blue-900/60">
              <tr>
                <th className="py-2 pr-3">Game</th>
                <th className="py-2 pr-3">Champion</th>
                <th className="py-2 pr-3 text-right">Pot</th>
                <th className="py-2 pr-3 text-right">Rake</th>
                <th className="py-2 pr-3 text-right">Net Payout</th>
                <th className="py-2">SHA-256 Proof</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-blue-900/40 font-mono tabular-nums">
              {payload.recentMatches.slice(0, 12).map((m) => (
                <tr key={m.id}>
                  <td className="py-2 pr-3 font-sans font-bold text-white">{m.gameName}</td>
                  <td className="py-2 pr-3 font-sans text-emerald-300">{m.winnerName}</td>
                  <td className="py-2 pr-3 text-right text-slate-300">{formatNaira(m.potTotal)}</td>
                  <td className="py-2 pr-3 text-right text-slate-400">{formatNaira(m.houseRake)}</td>
                  <td className="py-2 pr-3 text-right font-bold text-[#FACC15]">
                    {formatNaira(m.winnerPayout)}
                  </td>
                  <td className="py-2 text-[10px] text-slate-400 truncate max-w-[160px]">{m.provableHash}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
