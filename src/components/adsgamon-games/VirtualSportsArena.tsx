import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  Clock,
  MessageSquare,
  Radio,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Trophy,
  Tv,
  Users,
} from "lucide-react";
import { formatNaira } from "../adsgamon/types";
import { playGameSfx } from "./gameMediaAssets";
import {
  SettledMatchFlash,
  VirtualMatchBroadcastStage,
} from "./VirtualMatchBroadcastStage";
import {
  GamesBootstrapPayload,
  VirtualFixture,
  VirtualLiveArenaSnapshot,
  VirtualSportType,
} from "./types";

interface VirtualSportsArenaProps {
  authToken?: string | null;
  onWalletUpdated: () => Promise<void> | void;
  onNotify: (type: "ok" | "err", msg: string) => void;
}

const PRESET_STAKES = [200, 500, 1500, 5000, 15000];

export const VirtualSportsArena: React.FC<VirtualSportsArenaProps> = ({
  authToken,
  onWalletUpdated,
  onNotify,
}) => {
  const [payload, setPayload] = useState<GamesBootstrapPayload | null>(null);
  const [liveArena, setLiveArena] = useState<VirtualLiveArenaSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [wsConnected, setWsConnected] = useState(false);
  const [sportTab, setSportTab] = useState<"ALL" | VirtualSportType>("ALL");
  const [leagueFilter, setLeagueFilter] = useState<string>("ALL");
  const [betMode, setBetMode] = useState<"LIVE_MULTIPLAYER" | "INSTANT_SIM">("LIVE_MULTIPLAYER");
  const [stake, setStake] = useState<number>(500);
  const [bettingFixtureId, setBettingFixtureId] = useState<string | null>(null);
  const [backingTicketId, setBackingTicketId] = useState<string | null>(null);
  const [advancing, setAdvancing] = useState(false);
  const [scoutResults, setScoutResults] = useState<Record<string, { provider: string; insight: string }>>({});
  const [scoutingId, setScoutingId] = useState<string | null>(null);
  const [lastFlash, setLastFlash] = useState<SettledMatchFlash | null>(null);
  const [watchedFixtureId, setWatchedFixtureId] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [railTab, setRailTab] = useState<"BETS" | "EVENTS" | "CHAT" | "TOP">("BETS");
  const [chatInput, setChatInput] = useState("");
  const [sendingChat, setSendingChat] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const userIdRef = useRef<string | null>(null);

  const authHeaders = useCallback(
    () => ({
      "Content-Type": "application/json",
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    }),
    [authToken]
  );

  const loadData = useCallback(async () => {
    try {
      const res = await fetch("/api/adsgamon-games/bootstrap", {
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
      });
      if (!res.ok) throw new Error("Failed to load Virtual Sports AI Engine");
      const json: GamesBootstrapPayload = await res.json();
      setPayload(json);
      userIdRef.current = json.user.id;
      if (json.virtualLiveArena) {
        setLiveArena(json.virtualLiveArena);
      }
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Virtuals load error");
    } finally {
      setLoading(false);
    }
  }, [authToken, onNotify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Real-Time WebSocket connection to /ws/adsgamon-virtuals with exponential backoff & keepalive
  useEffect(() => {
    let closedByUser = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let pingTimer: ReturnType<typeof setInterval> | null = null;
    let retryDelayMs = 1500;

    const connect = () => {
      if (closedByUser) return;
      const proto = window.location.protocol === "https:" ? "wss" : "ws";
      const q = authToken ? `?token=${encodeURIComponent(authToken)}` : "";
      const ws = new WebSocket(`${proto}://${window.location.host}/ws/adsgamon-virtuals${q}`);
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
          const msg = JSON.parse(evt.data);
          if (msg.type === "PONG") return;
          if (msg.type === "VIRTUAL_SYNC" && msg.snapshot) {
            setLiveArena(msg.snapshot);
            if (msg.snapshot.phase === "PREMATCH") {
              loadData();
            }
          } else if (msg.type === "VIRTUAL_TICK") {
            setLiveArena((prev) =>
              prev
                ? {
                    ...prev,
                    phase: msg.phase ?? prev.phase,
                    secondsRemaining: msg.secondsRemaining ?? prev.secondsRemaining,
                    progressPct: msg.progressPct ?? prev.progressPct,
                    liveScores: msg.liveScores ?? prev.liveScores,
                    liveStatsByFixture: msg.liveStatsByFixture ?? prev.liveStatsByFixture,
                    tacticsByFixture: msg.tacticsByFixture ?? prev.tacticsByFixture,
                    actorsByFixture: msg.actorsByFixture ?? prev.actorsByFixture,
                    ballByFixture: msg.ballByFixture ?? prev.ballByFixture,
                    activeEventBanner: msg.activeEventBanner ?? prev.activeEventBanner,
                    eventFeeds: msg.eventFeeds ?? prev.eventFeeds,
                    liveTickets: msg.liveTickets ?? prev.liveTickets,
                  }
                : prev
            );
          } else if (msg.type === "VIRTUAL_TACTIC") {
            setLiveArena((prev) =>
              prev
                ? {
                    ...prev,
                    tacticsByFixture: msg.tacticsByFixture ?? prev.tacticsByFixture,
                    activeEventBanner:
                      msg.fixtureId && msg.banner
                        ? {
                            ...prev.activeEventBanner,
                            [msg.fixtureId]: msg.banner,
                          }
                        : prev.activeEventBanner,
                    eventFeeds:
                      msg.eventFeeds ??
                      (msg.fixtureId && msg.event
                        ? {
                            ...prev.eventFeeds,
                            [msg.fixtureId]: [
                              msg.event,
                              ...(prev.eventFeeds?.[msg.fixtureId] || []),
                            ].slice(0, 20),
                          }
                        : prev.eventFeeds),
                  }
                : prev
            );
          } else if (msg.type === "VIRTUAL_EVENT") {
            if (msg.sport === "FOOTBALL") playGameSfx("goal", mutedRef.current);
            else if (msg.sport === "MOTORSPORT") playGameSfx("engine", mutedRef.current);
            else playGameSfx("buzzer", mutedRef.current);
          } else if (msg.type === "VIRTUAL_BET_PLACED") {
            setLiveArena((prev) =>
              prev ? { ...prev, liveTickets: msg.liveTickets ?? prev.liveTickets } : prev
            );
          } else if (msg.type === "VIRTUAL_CHAT") {
            setLiveArena((prev) =>
              prev ? { ...prev, arenaChat: msg.arenaChat ?? prev.arenaChat } : prev
            );
          } else if (msg.type === "VIRTUAL_SETTLED" && msg.snapshot) {
            setLiveArena(msg.snapshot);
            const uid = userIdRef.current;
            const myWins = (msg.snapshot.liveTickets || []).filter(
              (t: { userId: string; isAi: boolean; status: string }) =>
                !t.isAi && (!uid || t.userId === uid) && t.status === "WON"
            );
            if (myWins.length > 0) {
              playGameSfx("win", mutedRef.current);
              const totalWon = myWins.reduce((s: number, t: { payout: number }) => s + Number(t.payout || 0), 0);
              onNotify("ok", `LIVE MATCHDAY WON ${formatNaira(totalWon)}!`);
            }
            loadData();
            onWalletUpdated();
          }
        } catch {
          // Ignore malformed WS message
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
        if (!closedByUser) {
          const delay = retryDelayMs;
          retryDelayMs = Math.min(12000, Math.round(retryDelayMs * 1.6));
          reconnectTimer = setTimeout(connect, delay);
        }
      };
    };

    connect();

    return () => {
      closedByUser = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (pingTimer) clearInterval(pingTimer);
      try {
        wsRef.current?.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    };
  }, [authToken, loadData, onNotify, onWalletUpdated]);

  const handleAdvanceRound = async (overrideLeagueCode?: string) => {
    setAdvancing(true);
    const chosenLeague = overrideLeagueCode || leagueFilter || "ALL";
    try {
      const res = await fetch("/api/adsgamon-games/virtuals/advance-round", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ leagueCode: chosenLeague }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Unable to advance round");
      setScoutResults({});
      setLastFlash(null);
      await loadData();
      onNotify(
        "ok",
        chosenLeague === "ALL"
          ? `Top 10 Leagues Matchday #${json.virtualRound.roundNumber} kicked off!`
          : `${chosenLeague} Matchday #${json.virtualRound.roundNumber} kicked off!`
      );
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Round generation failed");
    } finally {
      setAdvancing(false);
    }
  };

  const handleTacticalCall = async (
    fixtureId: string,
    side: "HOME" | "AWAY",
    tactic: string
  ) => {
    try {
      const res = await fetch("/api/adsgamon-games/virtuals/tactical-call", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ fixtureId, side, tactic }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Tactical call rejected");
      setLiveArena((prev) =>
        prev
          ? {
              ...prev,
              tacticsByFixture: {
                ...(prev.tacticsByFixture || {}),
                [fixtureId]: json.tactics,
              },
              activeEventBanner: json.banner
                ? {
                    ...(prev.activeEventBanner || {}),
                    [fixtureId]: json.banner,
                  }
                : prev.activeEventBanner,
              eventFeeds: json.event
                ? {
                    ...(prev.eventFeeds || {}),
                    [fixtureId]: [
                      json.event,
                      ...(prev.eventFeeds?.[fixtureId] || []),
                    ].slice(0, 20),
                  }
                : prev.eventFeeds,
            }
          : prev
      );
      playGameSfx("whistle", mutedRef.current);
      onNotify("ok", `${side} Tactical Play: ${tactic.replace(/_/g, " ")}`);
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Tactical adjustment failed");
    }
  };

  const handlePlaceBet = async (fixture: VirtualFixture, pickCode: string) => {
    setWatchedFixtureId(fixture.id);
    setBettingFixtureId(`${fixture.id}:${pickCode}`);
    playGameSfx("whistle", muted);

    try {
      if (betMode === "LIVE_MULTIPLAYER") {
        const res = await fetch("/api/adsgamon-games/virtuals/live-ticket", {
          method: "POST",
          headers: authHeaders(),
          body: JSON.stringify({ matchId: fixture.id, pick: pickCode, stake }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Live multiplayer bet rejected");
        onNotify(
          "ok",
          `Locked Live Ticket: ${json.ticket.matchLabel} · ${json.ticket.pickLabel} (${formatNaira(json.ticket.stake)})`
        );
        await onWalletUpdated();
        await loadData();
      } else {
        const res = await fetch("/api/adsgamon-games/virtuals/bet", {
          method: "POST",
          headers: authHeaders(),
          body: JSON.stringify({ matchId: fixture.id, pick: pickCode, stake }),
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Virtual bet rejected");
        const s = json.settled;
        setLastFlash({
          fixtureId: fixture.id,
          matchName: `${fixture.homeTeam} vs ${fixture.awayTeam}`,
          sport: fixture.sport,
          score: s.score,
          won: s.won,
          payout: s.payout,
          stake: s.stake,
          target: s.target,
          commentary: s.aiCommentary,
          coinsEarned: s.coinsEarned,
          timeline: s.timeline || [],
        });
        playGameSfx(s.won ? "win" : "crash", muted);
        onNotify(
          s.won ? "ok" : "err",
          s.won
            ? `INSTANT SIM WIN ${formatNaira(s.payout)} (${s.score})`
            : `Instant Sim FT ${s.score} — ${s.target} missed`
        );
        await loadData();
        await onWalletUpdated();
      }
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Bet placement failed");
    } finally {
      setBettingFixtureId(null);
    }
  };

  const handleBackPlayerTicket = async (ticketId: string) => {
    setBackingTicketId(ticketId);
    playGameSfx("bet", muted);
    try {
      const res = await fetch("/api/adsgamon-games/virtuals/spectate-player", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ targetTicketId: ticketId, stake }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Unable to back ticket");
      onNotify(
        "ok",
        `Backed ${json.specBet.targetUserName} on ${json.specBet.matchLabel} (${formatNaira(json.specBet.stake)})`
      );
      await onWalletUpdated();
      await loadData();
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Spectator back failed");
    } finally {
      setBackingTicketId(null);
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = chatInput.trim();
    if (!clean) return;
    setSendingChat(true);
    try {
      const res = await fetch("/api/adsgamon-games/virtuals/chat", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ text: clean, fixtureId: watchedFixture?.id }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || "Unable to post message");
      }
      setChatInput("");
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Chat failed");
    } finally {
      setSendingChat(false);
    }
  };

  const handleScoutFixture = async (fixtureId: string) => {
    setScoutingId(fixtureId);
    try {
      const res = await fetch("/api/adsgamon-games/ai/scout", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ fixtureId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "AI scout unavailable");
      setScoutResults((prev) => ({
        ...prev,
        [fixtureId]: { provider: json.provider, insight: json.insight },
      }));
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "AI analysis failed");
    } finally {
      setScoutingId(null);
    }
  };

  const top10Leagues = useMemo(() => payload?.top10Leagues || [], [payload]);

  const fixtures = useMemo(() => {
    const all = payload?.virtualRound.fixtures || [];
    return all.filter((f) => {
      const sportMatch = sportTab === "ALL" || f.sport === sportTab;
      const leagueMatch = leagueFilter === "ALL" || f.leagueCode === leagueFilter;
      return sportMatch && leagueMatch;
    });
  }, [payload, sportTab, leagueFilter]);

  const watchedFixture = useMemo(() => {
    const all = payload?.virtualRound.fixtures || [];
    return all.find((f) => f.id === watchedFixtureId) || fixtures[0] || all[0] || null;
  }, [payload, fixtures, watchedFixtureId]);

  const watchedEvents = useMemo(() => {
    if (!watchedFixture || !liveArena) return [];
    return liveArena.eventFeeds?.[watchedFixture.id] || [];
  }, [watchedFixture, liveArena]);

  if (loading || !payload) {
    return (
      <div className="bg-[#0B1020] border border-slate-800 rounded-2xl p-8 text-center text-slate-400 font-bold">
        Loading Real-Time AI Virtual Sports Broadcast Console...
      </div>
    );
  }

  const fmtClock = (sec?: number) => {
    const s = Math.max(0, Math.floor(sec || 0));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  };

  const phaseText = liveArena?.paused
    ? `ROOM PAUSED · ${fmtClock(liveArena.secondsRemaining)}`
    : liveArena?.phase === "LIVE_EVENT"
      ? `LIVE PLAY (4–5M) · ${fmtClock(liveArena.secondsRemaining)} (${Math.round(liveArena.progressPct)}%)`
      : liveArena?.phase === "FULL_TIME"
        ? `FULL TIME · NEXT ROUND IN ${fmtClock(liveArena.secondsRemaining)}`
        : `WAIT FOR NEXT ROUND (5–7M) · KICKOFF ${fmtClock(liveArena?.secondsRemaining)}`;

  return (
    <div className="space-y-4">
      <div className="bg-[#0B1020] border border-slate-800 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-black px-2.5 py-0.5 rounded bg-sky-500/20 text-sky-300 uppercase tracking-wider">
              AI Matchday #{payload.virtualRound.roundNumber}
            </span>
            <span
              className={`text-[11px] font-black px-2.5 py-0.5 rounded flex items-center gap-1 tabular-nums ${
                wsConnected
                  ? "bg-emerald-500/15 text-emerald-300"
                  : "bg-amber-500/15 text-amber-300"
              }`}
            >
              <Radio className="w-3 h-3" />
              {wsConnected ? "WS Live Sync" : "Reconnecting..."}
            </span>
            <span className="text-[11px] font-black px-2.5 py-0.5 rounded bg-amber-400/15 text-amber-300 flex items-center gap-1 tabular-nums">
              <Clock className="w-3 h-3" />
              {phaseText}
            </span>
          </div>
          <h2 className="text-lg sm:text-xl font-black text-white mt-1.5">
            Real-Time AI Virtual Sports Arena &amp; Animated Broadcast Console
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Live articulated athletes, real-time multiplayer wagering, spectator backing, and calibrated Admin odds.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="bg-[#070B16] border border-slate-800 rounded-xl p-1 flex items-center gap-1">
            <button
              type="button"
              onClick={() => setBetMode("LIVE_MULTIPLAYER")}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-black whitespace-nowrap shrink-0 transition ${
                betMode === "LIVE_MULTIPLAYER"
                  ? "bg-amber-400 text-[#0A1128]"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              Live Multiplayer
            </button>
            <button
              type="button"
              onClick={() => setBetMode("INSTANT_SIM")}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-black whitespace-nowrap shrink-0 transition ${
                betMode === "INSTANT_SIM"
                  ? "bg-sky-500 text-white"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              Instant Sim
            </button>
          </div>

          <button
            type="button"
            onClick={() => handleAdvanceRound()}
            disabled={advancing}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#0A1128] text-xs font-black whitespace-nowrap shrink-0 transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${advancing ? "animate-spin" : ""}`} />
            {leagueFilter === "ALL" ? "New Top-10 Round" : `Play ${leagueFilter} Round`}
          </button>
        </div>
      </div>

      {/* Sport Tabs & Quick Stake Selector */}
      <div className="bg-[#090E1B] border border-slate-800 rounded-2xl p-3 space-y-2.5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(["ALL", "FOOTBALL", "BASKETBALL", "TENNIS", "MOTORSPORT"] as const).map((tab) => {
              const active = sportTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    setSportTab(tab);
                    if (tab !== "ALL") {
                      const activeLeagueObj = top10Leagues.find((l) => l.code === leagueFilter);
                      if (activeLeagueObj && activeLeagueObj.sport !== tab) {
                        setLeagueFilter("ALL");
                      }
                    }
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-black whitespace-nowrap shrink-0 transition ${
                    active
                      ? "bg-sky-500 text-white"
                      : "bg-[#0F172A] text-slate-300 hover:text-white border border-slate-800"
                  }`}
                >
                  {tab === "ALL" ? "All Sports" : tab}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-black text-slate-400 uppercase mr-1">Stake:</span>
            {PRESET_STAKES.map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => setStake(amt)}
                className={`px-2.5 py-1 rounded-lg text-xs font-black tabular-nums whitespace-nowrap shrink-0 ${
                  stake === amt
                    ? "bg-amber-400 text-[#0A1128]"
                    : "bg-[#0F172A] text-slate-300 border border-slate-800 hover:border-slate-600"
                }`}
              >
                ₦{amt.toLocaleString()}
              </button>
            ))}
            <input
              type="number"
              min={payload.virtualConfig.minStake}
              max={payload.virtualConfig.maxStake}
              value={stake}
              onChange={(e) => setStake(Math.max(50, Number(e.target.value) || 50))}
              className="w-24 bg-[#060913] border border-slate-700 rounded-lg px-2.5 py-1 text-xs font-black text-white tabular-nums focus:outline-none focus:border-amber-400"
            />
          </div>
        </div>

        {/* Top 10 Professional Leagues Selector Bar */}
        {top10Leagues.length > 0 && (
          <div className="pt-2 border-t border-slate-800/80 flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setLeagueFilter("ALL")}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black whitespace-nowrap shrink-0 border transition ${
                leagueFilter === "ALL"
                  ? "bg-amber-400 text-[#0A1128] border-amber-300"
                  : "bg-[#060913] text-slate-300 border-slate-800 hover:border-slate-600"
              }`}
            >
              All 10 Pro Leagues ({payload.virtualRound.fixtures.length})
            </button>
            {top10Leagues.map((lg) => {
              const count = payload.virtualRound.fixtures.filter((f) => f.leagueCode === lg.code).length;
              const active = leagueFilter === lg.code;
              return (
                <button
                  key={lg.code}
                  type="button"
                  onClick={() => {
                    setLeagueFilter(lg.code);
                    setSportTab("ALL");
                    const firstInLg = payload.virtualRound.fixtures.find((f) => f.leagueCode === lg.code);
                    if (firstInLg) setWatchedFixtureId(firstInLg.id);
                  }}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black whitespace-nowrap shrink-0 border flex items-center gap-1.5 transition ${
                    active
                      ? "bg-sky-500 text-white border-sky-400"
                      : "bg-[#060913] text-slate-300 border-slate-800 hover:border-slate-600"
                  }`}
                >
                  <span>{lg.short}</span>
                  <span className={`text-[9px] font-bold ${active ? "text-sky-100" : "text-slate-400"}`}>
                    {lg.country} · {count}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Hyper-Realistic HD Animated Players Broadcast Stage */}
      <VirtualMatchBroadcastStage
        fixture={watchedFixture}
        liveArena={liveArena}
        lastFlash={lastFlash}
        muted={muted}
        onToggleMute={() => setMuted((m) => !m)}
        onTacticalCall={handleTacticalCall}
      />

      {/* Main Split: Matchday Fixtures (8 Cols) + Multiplayer Social Rail (4 Cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div className="xl:col-span-8 space-y-3">
          {fixtures.length === 0 ? (
            <div className="bg-[#0B1020] border border-slate-800 rounded-2xl p-6 text-center space-y-3">
              <p className="text-sm font-bold text-slate-300">
                No fixtures currently filtered for {leagueFilter}. Launch an instant round for this league!
              </p>
              <button
                type="button"
                onClick={() => handleAdvanceRound(leagueFilter)}
                disabled={advancing}
                className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#0A1128] text-xs font-black whitespace-nowrap"
              >
                Generate {leagueFilter} Fixtures Now
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
              {fixtures.map((f) => {
                const scout = scoutResults[f.id];
                const isWatched = watchedFixture?.id === f.id;
                const liveScore = liveArena?.liveScores?.[f.id];

            return (
              <div
                key={f.id}
                className={`bg-[#0B1020] rounded-2xl p-4 flex flex-col justify-between gap-3 border transition ${
                  isWatched ? "border-sky-500/70" : "border-slate-800"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] font-black uppercase tracking-wider text-sky-300">
                        {f.leagueShort || f.league}
                      </span>
                      {f.country && (
                        <span className="text-[10px] font-bold text-amber-300/90">
                          {f.country}
                        </span>
                      )}
                      <span className="text-[10px] font-bold text-slate-400 truncate">
                        · {f.venue}
                      </span>
                    </div>
                    <h3 className="text-sm font-black text-white mt-0.5 truncate">
                      {f.homeTeam} vs {f.awayTeam}
                    </h3>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {liveScore && (
                      <span className="text-xs font-black px-2 py-1 rounded bg-[#060913] border border-slate-700 text-amber-300 tabular-nums">
                        {liveScore.display}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => setWatchedFixtureId(f.id)}
                      className={`text-[10px] font-black px-2 py-1 rounded-lg border whitespace-nowrap shrink-0 flex items-center gap-1 ${
                        isWatched
                          ? "bg-sky-500 text-white border-sky-400"
                          : "bg-slate-900 text-slate-300 border-slate-700 hover:border-sky-500"
                      }`}
                    >
                      <Tv className="w-3 h-3" />
                      {isWatched ? "Watching" : "Watch"}
                    </button>
                  </div>
                </div>

                {/* Squad Ratings, Club Kit Badges & Coaches */}
                <div className="bg-[#070B16] border border-slate-800/80 rounded-xl p-2.5 text-[11px] space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/30"
                        style={{ backgroundColor: f.homeKit?.primary || "#FACC15" }}
                      />
                      <span className="font-extrabold text-amber-300 truncate">
                        {f.homeShort} · {(f.homeStars || []).slice(0, 2).join(", ")}
                      </span>
                    </div>
                    <span className="text-slate-400 font-bold tabular-nums shrink-0">
                      ATK {f.homeRating.attack} · FORM {f.homeRating.form}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/30"
                        style={{ backgroundColor: f.awayKit?.primary || "#38BDF8" }}
                      />
                      <span className="font-extrabold text-sky-300 truncate">
                        {f.awayShort} · {(f.awayStars || []).slice(0, 2).join(", ")}
                      </span>
                    </div>
                    <span className="text-slate-400 font-bold tabular-nums shrink-0">
                      ATK {f.awayRating.attack} · FORM {f.awayRating.form}
                    </span>
                  </div>
                  {(f.homeCoach || f.awayCoach) && (
                    <div className="text-[10px] text-slate-400 flex items-center justify-between gap-2 pt-0.5">
                      <span className="truncate">
                        {f.homeCoach || ""} {f.homeFormation ? `(${f.homeFormation})` : ""}
                      </span>
                      <span className="truncate text-right">
                        {f.awayCoach || ""} {f.awayFormation ? `(${f.awayFormation})` : ""}
                      </span>
                    </div>
                  )}
                  <p className="text-[10px] text-slate-400 pt-1 border-t border-slate-800/80">
                    {scout ? `${scout.provider}: ${scout.insight}` : f.aiScoutNote}
                  </p>
                </div>

                {/* Betting Markets */}
                <div className="grid grid-cols-3 gap-1.5">
                  {f.markets.map((m) => {
                    const busy = bettingFixtureId === `${f.id}:${m.code}`;
                    return (
                      <button
                        key={m.code}
                        type="button"
                        disabled={Boolean(bettingFixtureId)}
                        onClick={() => handlePlaceBet(f, m.code)}
                        className="bg-[#0F172A] hover:bg-amber-400 hover:text-[#0A1128] border border-slate-800 rounded-xl px-2 py-2 flex flex-col items-center justify-center gap-0.5 transition disabled:opacity-50"
                      >
                        <span className="text-[10px] font-bold opacity-85 truncate max-w-full">
                          {m.label}
                        </span>
                        <span className="text-xs font-black tabular-nums">
                          {busy ? "..." : `${m.odds.toFixed(2)}x`}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-800/70">
                  <span className="text-[10px] font-bold text-slate-400 flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                    {betMode === "LIVE_MULTIPLAYER"
                      ? `Live Ticket settles at FT (${formatNaira(stake)})`
                      : `Instant Quick-Sim (${formatNaira(stake)})`}
                  </span>
                  <button
                    type="button"
                    disabled={scoutingId === f.id}
                    onClick={() => handleScoutFixture(f.id)}
                    className="flex items-center gap-1 text-[11px] font-black text-sky-300 hover:text-sky-200 whitespace-nowrap shrink-0"
                  >
                    <Sparkles className="w-3 h-3" />
                    {scoutingId === f.id ? "Scouting..." : "AI Scout"}
                  </button>
                </div>
              </div>
            );
          })}
            </div>
          )}
        </div>

        {/* Multiplayer Rail */}
        <div className="xl:col-span-4 bg-[#0B1020] border border-slate-800 rounded-2xl overflow-hidden flex flex-col">
          <div className="grid grid-cols-4 border-b border-slate-800 bg-[#070B16]">
            {[
              { id: "BETS" as const, label: "Live Bets", icon: Users },
              { id: "EVENTS" as const, label: "Play-by-Play", icon: Activity },
              { id: "TOP" as const, label: "Winners", icon: Trophy },
              { id: "CHAT" as const, label: "Chat", icon: MessageSquare },
            ].map((t) => {
              const Icon = t.icon;
              const active = railTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setRailTab(t.id)}
                  className={`py-2.5 px-1 text-[11px] font-black flex items-center justify-center gap-1 border-b-2 transition whitespace-nowrap ${
                    active
                      ? "border-amber-400 text-amber-300 bg-[#0E1528]"
                      : "border-transparent text-slate-400 hover:text-white"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  {t.label}
                </button>
              );
            })}
          </div>

          <div className="p-3.5 space-y-2.5 max-h-[540px] overflow-y-auto">
            {railTab === "BETS" && (
              <>
                {(liveArena?.liveTickets || []).length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-6">
                    No live tickets placed yet for Round #{payload.virtualRound.roundNumber}.
                  </p>
                ) : (
                  (liveArena?.liveTickets || []).map((t) => (
                    <div
                      key={t.id}
                      className="bg-[#070B16] border border-slate-800 rounded-xl p-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-black text-white truncate">{t.userName}</span>
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-800 text-amber-300">
                            {t.vipTier}
                          </span>
                        </div>
                        <div className="text-[11px] text-sky-300 font-bold truncate">
                          {t.matchLabel} · {t.pickLabel} ({t.odds.toFixed(2)}x)
                        </div>
                        <div className="text-[10px] text-slate-400 tabular-nums">
                          Stake {formatNaira(t.stake)} ·{" "}
                          {t.status === "WON"
                            ? `Won ${formatNaira(t.payout)}`
                            : t.status === "LOST"
                              ? "Settled Lost"
                              : `Win ${formatNaira(t.potentialPayout)}`}
                        </div>
                      </div>
                      {t.status === "OPEN" ? (
                        <button
                          type="button"
                          disabled={backingTicketId === t.id}
                          onClick={() => handleBackPlayerTicket(t.id)}
                          className="text-[10px] font-black px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500 text-emerald-300 hover:text-white border border-emerald-500/40 whitespace-nowrap shrink-0 transition"
                        >
                          {backingTicketId === t.id ? "..." : "Back Player"}
                        </button>
                      ) : (
                        <span
                          className={`text-[10px] font-black px-2 py-1 rounded whitespace-nowrap shrink-0 ${
                            t.status === "WON"
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-slate-800 text-slate-400"
                          }`}
                        >
                          {t.status}
                        </span>
                      )}
                    </div>
                  ))
                )}
              </>
            )}

            {railTab === "EVENTS" && (
              <>
                {watchedEvents.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-6">
                    Waiting for live match events...
                  </p>
                ) : (
                  watchedEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className="bg-[#070B16] border border-slate-800 rounded-xl p-2.5 flex items-start gap-2.5"
                    >
                      <span className="text-[10px] font-black px-2 py-0.5 rounded bg-amber-400/20 text-amber-300 tabular-nums shrink-0">
                        {ev.minute > 0 ? `${ev.minute}'` : "PRE"}
                      </span>
                      <div className="min-w-0">
                        <div className="text-[10px] font-black uppercase text-sky-300">{ev.kind}</div>
                        <p className="text-xs text-slate-200">{ev.text}</p>
                      </div>
                    </div>
                  ))
                )}
              </>
            )}

            {railTab === "TOP" && (
              <>
                {(liveArena?.multiplayerLeaderboard || []).length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-6">
                    Leaderboard updates after Full Time settlement.
                  </p>
                ) : (
                  (liveArena?.multiplayerLeaderboard || []).map((row, idx) => (
                    <div
                      key={row.id}
                      className="bg-[#070B16] border border-slate-800 rounded-xl p-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-5 h-5 rounded-full bg-amber-400/20 text-amber-300 text-[10px] font-black flex items-center justify-center shrink-0 tabular-nums">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-black text-white truncate">{row.userName}</div>
                          <div className="text-[10px] text-slate-400 truncate">
                            {row.matchLabel} · {row.pickLabel}
                          </div>
                        </div>
                      </div>
                      <span className="text-xs font-black text-emerald-300 tabular-nums shrink-0">
                        +{formatNaira(row.payout)}
                      </span>
                    </div>
                  ))
                )}
              </>
            )}

            {railTab === "CHAT" && (
              <div className="flex flex-col gap-2.5">
                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {(liveArena?.arenaChat || []).length === 0 ? (
                    <p className="text-xs text-slate-400 text-center py-4">
                      Say hello to other players in the stadium!
                    </p>
                  ) : (
                    (liveArena?.arenaChat || []).map((m) => (
                      <div key={m.id} className="bg-[#070B16] border border-slate-800 rounded-xl p-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-black text-amber-300">{m.userName}</span>
                          <span className="text-[9px] text-slate-500 font-bold">{m.vipTier}</span>
                        </div>
                        <p className="text-xs text-slate-200 mt-0.5">{m.text}</p>
                      </div>
                    ))
                  )}
                </div>

                <form onSubmit={handleSendChat} className="flex items-center gap-1.5 pt-1">
                  <input
                    type="text"
                    maxLength={180}
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Cheer or share pick..."
                    className="flex-1 bg-[#060913] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="submit"
                    disabled={sendingChat || !chatInput.trim()}
                    className="p-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#0A1128] font-black disabled:opacity-50 shrink-0"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Previous Round Results Footer */}
      {payload.virtualRound.lastResults.length > 0 && (
        <div className="bg-[#0B1020] border border-slate-800 rounded-2xl p-4">
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-400 mb-2.5">
            Previous Matchday Official Results
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {payload.virtualRound.lastResults.slice(0, 4).map((res) => (
              <div
                key={res.id}
                className="bg-[#070B16] border border-slate-800 rounded-xl p-2.5 space-y-1"
              >
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span className="font-black text-sky-300">{res.sport}</span>
                  <span className="font-black text-emerald-300 tabular-nums">{res.scoreDisplay}</span>
                </div>
                <div className="text-xs font-bold text-white truncate">
                  {res.homeTeam} vs {res.awayTeam}
                </div>
                <p className="text-[10px] text-slate-400 line-clamp-2">{res.aiSummary}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
