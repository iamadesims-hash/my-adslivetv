import React, { useEffect, useState } from "react";
import {
  CheckCircle2,
  Clock,
  Lock,
  Pause,
  Play,
  Power,
  RefreshCw,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trophy,
} from "lucide-react";
import {
  GameConfigItem,
  GameDecisionControl,
  GameDecisionMode,
  InstantRoomClockState,
  Top10LeagueMeta,
  VirtualConfigState,
  VirtualFixture,
  VirtualFixtureMarket,
  VirtualLiveArenaSnapshot,
  VirtualRoundPayload,
  VirtualSportType,
} from "../../components/adsgamon-games/types";
import { formatNaira } from "../../components/adsgamon/types";

interface GamesRiskAndEnginePanelProps {
  adminToken: string;
  aiGeminiLive: boolean;
  gameConfigs: GameConfigItem[];
  gameDecisions: Record<string, GameDecisionControl>;
  instantRoomStates: Record<string, InstantRoomClockState>;
  top10Leagues: Top10LeagueMeta[];
  virtualConfig: VirtualConfigState;
  virtualRound: VirtualRoundPayload;
  virtualLiveArena?: VirtualLiveArenaSnapshot;
  onRefresh: () => Promise<void>;
  onNotify: (type: "ok" | "err", msg: string) => void;
}

interface FixtureDraftState {
  homeTeamId?: string;
  awayTeamId?: string;
  homeScore: string;
  awayScore: string;
  winnerSide: "" | "HOME" | "AWAY" | "DRAW";
  gg: "" | "YES" | "NO";
  ov25: "" | "YES" | "NO";
  decisionMode: string;
  homeAttack: number;
  homeDefense: number;
  awayAttack: number;
  awayDefense: number;
  markets: VirtualFixtureMarket[];
}

function formatClock(sec?: number): string {
  const s = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, "0")}`;
}

export const GamesRiskAndEnginePanel: React.FC<GamesRiskAndEnginePanelProps> = ({
  adminToken,
  aiGeminiLive,
  gameConfigs,
  gameDecisions,
  instantRoomStates,
  top10Leagues,
  virtualConfig,
  virtualRound,
  virtualLiveArena,
  onRefresh,
  onNotify,
}) => {
  const [editingGame, setEditingGame] = useState<Record<string, GameConfigItem>>({});
  const [decisionDrafts, setDecisionDrafts] = useState<Record<string, GameDecisionControl>>({});
  const [vCfg, setVCfg] = useState<VirtualConfigState>(virtualConfig);
  const [fixtureDrafts, setFixtureDrafts] = useState<Record<string, FixtureDraftState>>({});
  const [expandedFixtureId, setExpandedFixtureId] = useState<string | null>(null);
  const [expandedGameDecision, setExpandedGameDecision] = useState<string | null>("CRASH");
  const [savingKey, setSavingKey] = useState<string | null>(null);

  useEffect(() => {
    setVCfg(virtualConfig);
  }, [virtualConfig]);

  const authHeaders = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${adminToken}`,
  };

  const getDraftGame = (cfg: GameConfigItem): GameConfigItem => editingGame[cfg.key] || cfg;

  const updateDraftGame = (key: string, patch: Partial<GameConfigItem>, base: GameConfigItem) => {
    setEditingGame((prev) => ({
      ...prev,
      [key]: { ...(prev[key] || base), ...patch },
    }));
  };

  const getDraftDecision = (key: string): GameDecisionControl =>
    decisionDrafts[key] ||
    gameDecisions[key] || {
      mode: "FAIR_RNG",
      oneShotOnly: true,
    };

  const updateDraftDecision = (key: string, patch: Partial<GameDecisionControl>) => {
    setDecisionDrafts((prev) => ({
      ...prev,
      [key]: { ...getDraftDecision(key), ...patch },
    }));
  };

  const getFixtureDraft = (fx: VirtualFixture): FixtureDraftState => {
    if (fixtureDrafts[fx.id]) return fixtureDrafts[fx.id];
    const fo = fx.forcedOutcome;
    return {
      homeScore: fo?.homeScore !== undefined && fo?.homeScore !== null ? String(fo.homeScore) : "",
      awayScore: fo?.awayScore !== undefined && fo?.awayScore !== null ? String(fo.awayScore) : "",
      winnerSide: (fo?.winnerSide as FixtureDraftState["winnerSide"]) || "",
      gg: fo?.gg === true ? "YES" : fo?.gg === false ? "NO" : "",
      ov25: fo?.ov25 === true ? "YES" : fo?.ov25 === false ? "NO" : "",
      decisionMode: fx.decisionMode || virtualConfig.decisionMode || "FAIR_AI",
      homeAttack: fx.homeRating?.attack ?? 82,
      homeDefense: fx.homeRating?.defense ?? 80,
      awayAttack: fx.awayRating?.attack ?? 80,
      awayDefense: fx.awayRating?.defense ?? 79,
      markets: (fx.markets || []).map((m) => ({ ...m })),
    };
  };

  const patchFixtureDraft = (fx: VirtualFixture, patch: Partial<FixtureDraftState>) => {
    setFixtureDrafts((prev) => ({
      ...prev,
      [fx.id]: { ...getFixtureDraft(fx), ...patch },
    }));
  };

  const saveGameConfig = async (cfg: GameConfigItem, overridePatch?: Partial<GameConfigItem>) => {
    const draft = { ...getDraftGame(cfg), ...(overridePatch || {}) };
    setSavingKey(cfg.key);
    try {
      const res = await fetch(`/api/adsgamon-games/admin/games/${cfg.key}/config`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify(draft),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update game config");
      onNotify(
        "ok",
        `${draft.name} updated (Play ${draft.playDurationSec ?? 240}s · Wait ${draft.waitDurationSec ?? 300}s · Edge ${draft.houseEdgePct}%)`
      );
      await onRefresh();
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Save failed");
    } finally {
      setSavingKey(null);
    }
  };

  const saveGameDecision = async (key: string) => {
    const dec = getDraftDecision(key);
    setSavingKey(`DEC_${key}`);
    try {
      const res = await fetch(`/api/adsgamon-games/admin/games/${key}/decision`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify(dec),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to apply decision model");
      onNotify("ok", `${key} Decision Model applied (${dec.mode}${dec.oneShotOnly ? " · One-Shot" : ""})`);
      await onRefresh();
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Decision save failed");
    } finally {
      setSavingKey(null);
    }
  };

  const handleInstantPhaseControl = async (key: string, action: string) => {
    setSavingKey(`ROOM_${key}`);
    try {
      const res = await fetch(`/api/adsgamon-games/admin/games/${key}/config`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ phaseAction: action }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Room phase update failed");
      onNotify("ok", `${key} room switched -> ${action}`);
      await onRefresh();
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Room phase update failed");
    } finally {
      setSavingKey(null);
    }
  };

  const saveVirtualConfig = async () => {
    setSavingKey("VIRTUAL_CFG");
    try {
      const res = await fetch("/api/adsgamon-games/admin/virtuals/config", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify(vCfg),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update virtual config");
      onNotify(
        "ok",
        `Virtual Sports saved (Play ${vCfg.playDurationSec ?? 270}s · Wait ${vCfg.waitDurationSec ?? 360}s · Mode ${vCfg.decisionMode ?? "FAIR_AI"})`
      );
      await onRefresh();
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Save failed");
    } finally {
      setSavingKey(null);
    }
  };

  const handleVirtualPhaseControl = async (action: string) => {
    setSavingKey(`VPHASE_${action}`);
    try {
      const res = await fetch("/api/adsgamon-games/admin/virtuals/phase-control", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ action }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Virtual phase control failed");
      onNotify("ok", `Virtual Arena phase action executed: ${action}`);
      await onRefresh();
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Phase control failed");
    } finally {
      setSavingKey(null);
    }
  };

  const handleRegenerateRound = async () => {
    setSavingKey("REGEN");
    try {
      const res = await fetch("/api/adsgamon-games/admin/virtuals/regenerate", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({}),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Regeneration failed");
      setFixtureDrafts({});
      onNotify("ok", `Generated fresh AI Virtual Round #${json.virtualRound.roundNumber}`);
      await onRefresh();
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Regeneration failed");
    } finally {
      setSavingKey(null);
    }
  };

  const handleApplyFixtureControl = async (fx: VirtualFixture, clearForced = false) => {
    const draft = getFixtureDraft(fx);
    setSavingKey(fx.id);
    try {
      const marketOdds: Record<string, { odds: number; label: string }> = {};
      for (const m of draft.markets) {
        marketOdds[m.code] = { odds: Number(m.odds), label: m.label };
      }

      const payloadBody: Record<string, unknown> = {
        fixtureId: fx.id,
        decisionMode: clearForced ? "FAIR_AI" : draft.decisionMode,
        homeRatings: { attack: draft.homeAttack, defense: draft.homeDefense },
        awayRatings: { attack: draft.awayAttack, defense: draft.awayDefense },
        marketOdds,
      };
      if (draft.homeTeamId) payloadBody.homeTeamId = draft.homeTeamId;
      if (draft.awayTeamId) payloadBody.awayTeamId = draft.awayTeamId;

      if (clearForced) {
        payloadBody.clearForced = true;
      } else {
        const hasScores = draft.homeScore !== "" && draft.awayScore !== "";
        payloadBody.forcedOutcome = {
          ...(hasScores ? { homeScore: Number(draft.homeScore), awayScore: Number(draft.awayScore) } : {}),
          ...(draft.winnerSide ? { winnerSide: draft.winnerSide } : {}),
          ...(draft.gg ? { gg: draft.gg === "YES" } : {}),
          ...(draft.ov25 ? { ov25: draft.ov25 === "YES" } : {}),
        };
      }

      const res = await fetch("/api/adsgamon-games/admin/virtuals/fixture-control", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify(payloadBody),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Fixture update failed");
      setFixtureDrafts((prev) => {
        const next = { ...prev };
        delete next[fx.id];
        return next;
      });
      onNotify("ok", `Updated ${fx.homeTeam} vs ${fx.awayTeam} odds & outcome control.`);
      await onRefresh();
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Fixture update failed");
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <div className="space-y-6">
      <section className="bg-[#0F172A] border border-blue-900/60 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-900/50 pb-3">
          <div>
            <h2 className="text-base font-black text-[#FACC15] flex items-center gap-2">
              <Sliders className="w-4 h-4" /> Crash &amp; Instant Games — Decision Room, Timers (3–5m / 4–6m) &amp; Multipliers
            </h2>
            <p className="text-xs text-slate-400">
              Control active play duration (180–300s), wait duration (240–360s), room mode, house edge, multipliers, and forced/biased round decisions.
            </p>
          </div>
          <span className="text-[11px] font-mono px-2.5 py-1 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-400/30">
            {aiGeminiLive ? "AI Decision Studio Live" : "Server Authoritative Engine"}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {gameConfigs.map((cfg) => {
            const draft = getDraftGame(cfg);
            const dec = getDraftDecision(cfg.key);
            const clock = instantRoomStates[cfg.key];
            const showDecision = expandedGameDecision === cfg.key;

            return (
              <div
                key={cfg.key}
                className="bg-[#0A1128] border border-blue-900/60 rounded-xl p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-black text-white">{cfg.name}</div>
                    <div className="text-[11px] font-mono text-slate-400">
                      {cfg.key} · {cfg.badge} · Room:{" "}
                      <span className={clock?.phase === "WAITING" ? "text-amber-300" : clock?.phase === "PAUSED" ? "text-red-400" : "text-emerald-400"}>
                        {clock ? `${clock.phase} (${formatClock(clock.remainingSec)})` : "PLAYING"}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => updateDraftGame(cfg.key, { enabled: !draft.enabled }, cfg)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-black flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ${
                        draft.enabled
                          ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/40"
                          : "bg-red-500/20 text-red-300 border border-red-400/40"
                      }`}
                    >
                      <Power className="w-3 h-3" />
                      {draft.enabled ? "ACTIVE" : "PAUSED"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpandedGameDecision(showDecision ? null : cfg.key)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-black border whitespace-nowrap shrink-0 cursor-pointer ${
                        dec.mode !== "FAIR_RNG"
                          ? "bg-amber-400 text-[#0A1128] border-amber-300"
                          : "bg-[#070C1D] text-yellow-300 border-yellow-400/30 hover:border-yellow-400"
                      }`}
                    >
                      Decision: {dec.mode}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 bg-[#070C1D] border border-blue-900/50 rounded-lg p-2 text-[11px]">
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-yellow-400" />
                    <span className="text-slate-300 font-bold tabular-nums">
                      Play {draft.playDurationSec ?? 240}s / Wait {draft.waitDurationSec ?? 300}s
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        updateDraftGame(
                          cfg.key,
                          { playDurationSec: 240, waitDurationSec: 300, roomMode: "TIMED_3_5M" },
                          cfg
                        )
                      }
                      className="px-2 py-1 rounded bg-white/10 hover:bg-white/15 text-yellow-300 font-bold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      4m / 5m Preset
                    </button>
                    <button
                      type="button"
                      disabled={savingKey === `ROOM_${cfg.key}`}
                      onClick={() => handleInstantPhaseControl(cfg.key, "START_PLAY_NOW")}
                      className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-bold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Open Play
                    </button>
                    <button
                      type="button"
                      disabled={savingKey === `ROOM_${cfg.key}`}
                      onClick={() => handleInstantPhaseControl(cfg.key, "ENTER_WAIT_NOW")}
                      className="px-2 py-1 rounded bg-amber-600 hover:bg-amber-500 text-white font-bold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Start Wait
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <label className="space-y-1">
                    <span className="text-[11px] text-slate-400 block">Play Time (180–300s)</span>
                    <input
                      type="number"
                      min={180}
                      max={300}
                      value={draft.playDurationSec ?? 240}
                      onChange={(e) =>
                        updateDraftGame(cfg.key, { playDurationSec: Number(e.target.value) }, cfg)
                      }
                      className="w-full bg-[#070C1D] border border-blue-900/60 rounded-lg px-2 py-1.5 font-mono text-white tabular-nums"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-slate-400 block">Wait Time (240–360s)</span>
                    <input
                      type="number"
                      min={240}
                      max={360}
                      value={draft.waitDurationSec ?? 300}
                      onChange={(e) =>
                        updateDraftGame(cfg.key, { waitDurationSec: Number(e.target.value) }, cfg)
                      }
                      className="w-full bg-[#070C1D] border border-blue-900/60 rounded-lg px-2 py-1.5 font-mono text-white tabular-nums"
                    />
                  </label>
                  <label className="space-y-1 col-span-2">
                    <span className="text-[11px] text-slate-400 block">Room Mode</span>
                    <select
                      value={draft.roomMode || "TIMED_3_5M"}
                      onChange={(e) =>
                        updateDraftGame(cfg.key, { roomMode: e.target.value }, cfg)
                      }
                      className="w-full bg-[#070C1D] border border-blue-900/60 rounded-lg px-2 py-1.5 text-white"
                    >
                      <option value="TIMED_3_5M">Timed 3–5m Play / 4–6m Wait</option>
                      <option value="OPEN_FREE_PLAY">Open Continuous Play</option>
                      <option value="ADMIN_DECISION_ROOM">Admin Decision Room</option>
                      <option value="PAUSED_MAINTENANCE">Paused Maintenance</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-slate-400 block">House Edge %</span>
                    <input
                      type="number"
                      step={0.5}
                      min={0.5}
                      max={25}
                      value={draft.houseEdgePct}
                      onChange={(e) =>
                        updateDraftGame(cfg.key, { houseEdgePct: Number(e.target.value) }, cfg)
                      }
                      className="w-full bg-[#070C1D] border border-blue-900/60 rounded-lg px-2 py-1.5 font-mono text-white tabular-nums"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-slate-400 block">Max Mult (x)</span>
                    <input
                      type="number"
                      step={0.5}
                      min={1.2}
                      value={draft.maxMultiplier}
                      onChange={(e) =>
                        updateDraftGame(cfg.key, { maxMultiplier: Number(e.target.value) }, cfg)
                      }
                      className="w-full bg-[#070C1D] border border-blue-900/60 rounded-lg px-2 py-1.5 font-mono text-white tabular-nums"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-slate-400 block">Min Stake (₦)</span>
                    <input
                      type="number"
                      min={10}
                      value={draft.minStake}
                      onChange={(e) =>
                        updateDraftGame(cfg.key, { minStake: Number(e.target.value) }, cfg)
                      }
                      className="w-full bg-[#070C1D] border border-blue-900/60 rounded-lg px-2 py-1.5 font-mono text-white tabular-nums"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-slate-400 block">Max Payout (₦)</span>
                    <input
                      type="number"
                      min={1000}
                      value={draft.maxPayout}
                      onChange={(e) =>
                        updateDraftGame(cfg.key, { maxPayout: Number(e.target.value) }, cfg)
                      }
                      className="w-full bg-[#070C1D] border border-blue-900/60 rounded-lg px-2 py-1.5 font-mono text-white tabular-nums"
                    />
                  </label>
                </div>

                {showDecision && (
                  <div className="bg-[#070C1D] border border-yellow-400/35 rounded-xl p-3 space-y-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-black text-yellow-400 flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        {cfg.key} Free Decision Room &amp; Odds Control
                      </span>
                      <label className="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={dec.oneShotOnly}
                          onChange={(e) =>
                            updateDraftDecision(cfg.key, { oneShotOnly: e.target.checked })
                          }
                          className="accent-yellow-400"
                        />
                        One-Shot Next Round
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <label className="space-y-1">
                        <span className="text-[11px] text-slate-400 block">Decision Mode</span>
                        <select
                          value={dec.mode}
                          onChange={(e) =>
                            updateDraftDecision(cfg.key, {
                              mode: e.target.value as GameDecisionMode,
                            })
                          }
                          className="w-full bg-[#0A1128] border border-blue-900/60 rounded-lg px-2 py-1.5 text-white"
                        >
                          <option value="FAIR_RNG">FAIR_RNG (Provably Fair)</option>
                          <option value="ADMIN_EXACT">ADMIN_EXACT (Force Outcome)</option>
                          <option value="FAVOR_PLAYER">FAVOR_PLAYER (Player Wins)</option>
                          <option value="FAVOR_HOUSE">FAVOR_HOUSE (House Wins)</option>
                        </select>
                      </label>

                      {cfg.key === "CRASH" && (
                        <label className="space-y-1">
                          <span className="text-[11px] text-slate-400 block">Forced Crash Point (x)</span>
                          <input
                            type="number"
                            step={0.05}
                            min={1.0}
                            value={dec.crashPoint ?? ""}
                            placeholder="e.g. 2.50"
                            onChange={(e) =>
                              updateDraftDecision(cfg.key, {
                                crashPoint: e.target.value === "" ? null : Number(e.target.value),
                              })
                            }
                            className="w-full bg-[#0A1128] border border-blue-900/60 rounded-lg px-2 py-1.5 font-mono text-white tabular-nums"
                          />
                        </label>
                      )}

                      {cfg.key === "DICE" && (
                        <label className="space-y-1">
                          <span className="text-[11px] text-slate-400 block">Forced Roll (0–99.99)</span>
                          <input
                            type="number"
                            step={0.1}
                            min={0}
                            max={99.99}
                            value={dec.diceRoll ?? ""}
                            placeholder="e.g. 77.50"
                            onChange={(e) =>
                              updateDraftDecision(cfg.key, {
                                diceRoll: e.target.value === "" ? null : Number(e.target.value),
                              })
                            }
                            className="w-full bg-[#0A1128] border border-blue-900/60 rounded-lg px-2 py-1.5 font-mono text-white tabular-nums"
                          />
                        </label>
                      )}

                      {cfg.key === "HILO" && (
                        <label className="space-y-1">
                          <span className="text-[11px] text-slate-400 block">Next Card (1=A .. 13=K)</span>
                          <input
                            type="number"
                            min={1}
                            max={13}
                            value={dec.hiloNextCard ?? ""}
                            placeholder="e.g. 12"
                            onChange={(e) =>
                              updateDraftDecision(cfg.key, {
                                hiloNextCard: e.target.value === "" ? null : Number(e.target.value),
                              })
                            }
                            className="w-full bg-[#0A1128] border border-blue-900/60 rounded-lg px-2 py-1.5 font-mono text-white tabular-nums"
                          />
                        </label>
                      )}

                      {cfg.key === "MINES" && (
                        <div className="space-y-1">
                          <span className="text-[11px] text-slate-400 block">Mines Trap / Safe Clicks</span>
                          <div className="flex items-center gap-2">
                            <label className="flex items-center gap-1 text-[11px] text-red-300 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(dec.minesForceTrap)}
                                onChange={(e) =>
                                  updateDraftDecision(cfg.key, { minesForceTrap: e.target.checked })
                                }
                              />
                              Trap Next
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={24}
                              value={dec.minesSafeClicks ?? 0}
                              onChange={(e) =>
                                updateDraftDecision(cfg.key, { minesSafeClicks: Number(e.target.value) })
                              }
                              className="w-16 bg-[#0A1128] border border-blue-900/60 rounded px-2 py-1 font-mono text-white tabular-nums"
                            />
                          </div>
                        </div>
                      )}

                      {cfg.key === "WHEEL" && (
                        <>
                          <label className="space-y-1">
                            <span className="text-[11px] text-slate-400 block">Forced Color</span>
                            <select
                              value={dec.wheelLanded || ""}
                              onChange={(e) =>
                                updateDraftDecision(cfg.key, {
                                  wheelLanded: (e.target.value || null) as GameDecisionControl["wheelLanded"],
                                })
                              }
                              className="w-full bg-[#0A1128] border border-blue-900/60 rounded-lg px-2 py-1.5 text-white"
                            >
                              <option value="">Auto</option>
                              <option value="YELLOW">YELLOW</option>
                              <option value="BLUE">BLUE</option>
                              <option value="GOLD">GOLD (#0 Jackpot)</option>
                            </select>
                          </label>
                          <div className="grid grid-cols-2 gap-1.5 sm:col-span-2">
                            <label className="space-y-1">
                              <span className="text-[10px] text-slate-400 block">Color Mult (x)</span>
                              <input
                                type="number"
                                step={0.1}
                                min={1.1}
                                value={dec.wheelColorMult ?? 1.9}
                                onChange={(e) =>
                                  updateDraftDecision(cfg.key, { wheelColorMult: Number(e.target.value) })
                                }
                                className="w-full bg-[#0A1128] border border-blue-900/60 rounded px-2 py-1 font-mono text-white tabular-nums"
                              />
                            </label>
                            <label className="space-y-1">
                              <span className="text-[10px] text-slate-400 block">Gold #0 Mult (x)</span>
                              <input
                                type="number"
                                step={0.5}
                                min={2}
                                value={dec.wheelGoldMult ?? 14}
                                onChange={(e) =>
                                  updateDraftDecision(cfg.key, { wheelGoldMult: Number(e.target.value) })
                                }
                                className="w-full bg-[#0A1128] border border-blue-900/60 rounded px-2 py-1 font-mono text-white tabular-nums"
                              />
                            </label>
                          </div>
                        </>
                      )}

                      {cfg.key === "PENALTY" && (
                        <>
                          <label className="space-y-1">
                            <span className="text-[11px] text-slate-400 block">Forced Match Result</span>
                            <select
                              value={dec.penaltyForcedResult || "AUTO"}
                              onChange={(e) =>
                                updateDraftDecision(cfg.key, {
                                  penaltyForcedResult: e.target.value as
                                    | "AUTO"
                                    | "FORCE_GOAL"
                                    | "FORCE_SAVE"
                                    | "FORCE_MISS",
                                })
                              }
                              className="w-full bg-[#0A1128] border border-blue-900/60 rounded-lg px-2 py-1.5 text-white"
                            >
                              <option value="AUTO">Auto (Use Dive / RNG)</option>
                              <option value="FORCE_GOAL">Force GOAL</option>
                              <option value="FORCE_SAVE">Force KEEPER SAVE</option>
                              <option value="FORCE_MISS">Force MISS (Over Bar)</option>
                            </select>
                          </label>
                          <label className="space-y-1">
                            <span className="text-[11px] text-slate-400 block">Keeper Dive Zone</span>
                            <select
                              value={dec.penaltyKeeperDive || ""}
                              onChange={(e) =>
                                updateDraftDecision(cfg.key, { penaltyKeeperDive: e.target.value || null })
                              }
                              className="w-full bg-[#0A1128] border border-blue-900/60 rounded-lg px-2 py-1.5 text-white"
                            >
                              <option value="">Auto</option>
                              <option value="TOP_LEFT">TOP_LEFT</option>
                              <option value="TOP_CENTER">TOP_CENTER</option>
                              <option value="TOP_RIGHT">TOP_RIGHT</option>
                              <option value="BOTTOM_LEFT">BOTTOM_LEFT</option>
                              <option value="CENTER">CENTER / LOW_CENTER</option>
                              <option value="BOTTOM_RIGHT">BOTTOM_RIGHT</option>
                            </select>
                          </label>
                          <label className="space-y-1">
                            <span className="text-[11px] text-slate-400 block">Keeper Skill (%)</span>
                            <input
                              type="number"
                              min={5}
                              max={85}
                              value={dec.penaltyKeeperSkillPct ?? 22}
                              onChange={(e) =>
                                updateDraftDecision(cfg.key, {
                                  penaltyKeeperSkillPct: Number(e.target.value),
                                })
                              }
                              className="w-full bg-[#0A1128] border border-blue-900/60 rounded px-2 py-1 font-mono text-white tabular-nums"
                            />
                          </label>

                          <label className="space-y-1">
                            <span className="text-[11px] text-slate-400 block">Base Goal Mult (x)</span>
                            <input
                              type="number"
                              step={0.05}
                              min={1.05}
                              value={dec.penaltyGoalMult ?? 1.24}
                              onChange={(e) =>
                                updateDraftDecision(cfg.key, { penaltyGoalMult: Number(e.target.value) })
                              }
                              className="w-full bg-[#0A1128] border border-blue-900/60 rounded px-2 py-1 font-mono text-white tabular-nums"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="text-[11px] text-slate-400 block">Top Corner Mult (x)</span>
                            <input
                              type="number"
                              step={0.05}
                              min={1.05}
                              value={dec.penaltyTopCornerMult ?? 1.45}
                              onChange={(e) =>
                                updateDraftDecision(cfg.key, {
                                  penaltyTopCornerMult: Number(e.target.value),
                                })
                              }
                              className="w-full bg-[#0A1128] border border-blue-900/60 rounded px-2 py-1 font-mono text-white tabular-nums"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="text-[11px] text-slate-400 block">Panenka Chip Mult (x)</span>
                            <input
                              type="number"
                              step={0.05}
                              min={1.05}
                              value={dec.penaltyPanenkaMult ?? 1.65}
                              onChange={(e) =>
                                updateDraftDecision(cfg.key, {
                                  penaltyPanenkaMult: Number(e.target.value),
                                })
                              }
                              className="w-full bg-[#0A1128] border border-blue-900/60 rounded px-2 py-1 font-mono text-white tabular-nums"
                            />
                          </label>

                          <label className="space-y-1 sm:col-span-3">
                            <span className="text-[10px] text-slate-400 block">
                              5-Kick Shootout Ladder (5 comma multipliers)
                            </span>
                            <input
                              type="text"
                              value={(dec.penaltySeriesLadder || [1.24, 1.58, 2.08, 2.85, 4.1]).join(", ")}
                              onChange={(e) => {
                                const nums = e.target.value
                                  .split(",")
                                  .map((v) => Number(v.trim()))
                                  .filter((n) => Number.isFinite(n) && n >= 1.05);
                                if (nums.length === 5) {
                                  updateDraftDecision(cfg.key, { penaltySeriesLadder: nums });
                                }
                              }}
                              className="w-full bg-[#0A1128] border border-blue-900/60 rounded px-2 py-1 font-mono text-[11px] text-white"
                            />
                          </label>

                          <label className="space-y-1">
                            <span className="text-[10px] text-slate-400 block">Striker Name</span>
                            <input
                              type="text"
                              value={dec.strikerName ?? "K. Mbappé #9"}
                              onChange={(e) =>
                                updateDraftDecision(cfg.key, { strikerName: e.target.value })
                              }
                              className="w-full bg-[#0A1128] border border-blue-900/60 rounded px-2 py-1 text-white"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="text-[10px] text-slate-400 block">Striker Club</span>
                            <input
                              type="text"
                              value={dec.strikerClub ?? "AdS Royal FC"}
                              onChange={(e) =>
                                updateDraftDecision(cfg.key, { strikerClub: e.target.value })
                              }
                              className="w-full bg-[#0A1128] border border-blue-900/60 rounded px-2 py-1 text-white"
                            />
                          </label>
                          <label className="space-y-1">
                            <span className="text-[10px] text-slate-400 block">Keeper Name</span>
                            <input
                              type="text"
                              value={dec.keeperName ?? "E. Martínez #1"}
                              onChange={(e) =>
                                updateDraftDecision(cfg.key, { keeperName: e.target.value })
                              }
                              className="w-full bg-[#0A1128] border border-blue-900/60 rounded px-2 py-1 text-white"
                            />
                          </label>
                          <label className="space-y-1 sm:col-span-3">
                            <span className="text-[10px] text-slate-400 block">Goalkeeper Club</span>
                            <input
                              type="text"
                              value={dec.keeperClub ?? "Iron Wall XI"}
                              onChange={(e) =>
                                updateDraftDecision(cfg.key, { keeperClub: e.target.value })
                              }
                              className="w-full bg-[#0A1128] border border-blue-900/60 rounded px-2 py-1 text-white"
                            />
                          </label>
                        </>
                      )}

                      {cfg.key === "PLINKO" && (
                        <>
                          <label className="space-y-1">
                            <span className="text-[11px] text-slate-400 block">Exact Bucket Slot (0–8)</span>
                            <input
                              type="number"
                              min={0}
                              max={8}
                              value={dec.plinkoSlot ?? ""}
                              placeholder="0..8"
                              onChange={(e) =>
                                updateDraftDecision(cfg.key, {
                                  plinkoSlot: e.target.value === "" ? null : Number(e.target.value),
                                })
                              }
                              className="w-full bg-[#0A1128] border border-blue-900/60 rounded px-2 py-1 font-mono text-white tabular-nums"
                            />
                          </label>
                          <label className="space-y-1 sm:col-span-2">
                            <span className="text-[10px] text-slate-400 block">
                              MEDIUM Buckets (9 comma values)
                            </span>
                            <input
                              type="text"
                              value={(dec.plinkoBuckets?.MEDIUM || [8, 3, 1.4, 0.7, 0.4, 0.7, 1.4, 3, 8]).join(", ")}
                              onChange={(e) => {
                                const nums = e.target.value
                                  .split(",")
                                  .map((v) => Number(v.trim()))
                                  .filter((n) => Number.isFinite(n) && n >= 0);
                                if (nums.length === 9) {
                                  updateDraftDecision(cfg.key, {
                                    plinkoBuckets: {
                                      LOW: dec.plinkoBuckets?.LOW || [2.8, 1.6, 1.2, 0.9, 0.7, 0.9, 1.2, 1.6, 2.8],
                                      MEDIUM: nums,
                                      HIGH: dec.plinkoBuckets?.HIGH || [22, 6, 1.8, 0.4, 0.2, 0.4, 1.8, 6, 22],
                                    },
                                  });
                                }
                              }}
                              className="w-full bg-[#0A1128] border border-blue-900/60 rounded px-2 py-1 font-mono text-[11px] text-white"
                            />
                          </label>
                        </>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={savingKey === `DEC_${cfg.key}`}
                      onClick={() => saveGameDecision(cfg.key)}
                      className="w-full py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#0A1128] font-black text-xs cursor-pointer"
                    >
                      {savingKey === `DEC_${cfg.key}` ? "Applying..." : `Apply ${cfg.key} Decision & Multipliers`}
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  disabled={savingKey === cfg.key}
                  onClick={() => saveGameConfig(cfg)}
                  className="w-full py-2 rounded-lg bg-[#FACC15] hover:bg-yellow-300 disabled:opacity-50 text-[#0A1128] font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {savingKey === cfg.key ? "Saving..." : `Save ${cfg.key} Parameters & Timers`}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      <section className="bg-[#0F172A] border border-blue-900/60 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-900/50 pb-3">
          <div>
            <h2 className="text-base font-black text-[#FACC15] flex items-center gap-2">
              <Trophy className="w-4 h-4" /> AI Virtual Sportsbook Decision Room · Round #{virtualRound.roundNumber}
            </h2>
            <p className="text-xs text-slate-400">
              Live Phase:{" "}
              <strong className="text-white">
                {virtualLiveArena?.phase || "LIVE"} ({formatClock(virtualLiveArena?.secondsRemaining ?? virtualRound.secondsRemaining)})
              </strong>{" "}
              · Play 4–5m (240–300s) / Wait 5–7m (300–420s), swap Pro League clubs, edit all odds &amp; lock exact scores.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={savingKey === "VPHASE_START_LIVE_NOW"}
              onClick={() => handleVirtualPhaseControl("START_LIVE_NOW")}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" /> Start Live Now
            </button>
            <button
              type="button"
              disabled={savingKey === "VPHASE_ENTER_WAIT_NOW"}
              onClick={() => handleVirtualPhaseControl("ENTER_WAIT_NOW")}
              className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Enter 5–7m Wait
            </button>
            <button
              type="button"
              disabled={savingKey === "VPHASE_SETTLE_NOW"}
              onClick={() => handleVirtualPhaseControl("SETTLE_NOW")}
              className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Settle Round
            </button>
            <button
              type="button"
              onClick={() =>
                handleVirtualPhaseControl(virtualLiveArena?.paused ? "RESUME" : "PAUSE")
              }
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-bold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Pause className="w-3.5 h-3.5 text-amber-300" />
              {virtualLiveArena?.paused ? "Resume" : "Pause"}
            </button>
            <button
              type="button"
              disabled={savingKey === "REGEN"}
              onClick={handleRegenerateRound}
              className="px-3 py-1.5 rounded-lg bg-[#1E3A8A] hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#FACC15] ${savingKey === "REGEN" ? "animate-spin" : ""}`} />
              Regenerate Round
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-[#0A1128] border border-blue-900/60 rounded-xl p-4 text-xs">
          <label className="space-y-1">
            <span className="text-[11px] text-slate-400 block">Play Time (240–300s · 4–5m)</span>
            <input
              type="number"
              min={240}
              max={300}
              value={vCfg.playDurationSec ?? 270}
              onChange={(e) =>
                setVCfg({
                  ...vCfg,
                  playDurationSec: Number(e.target.value),
                  roundDurationSec: Number(e.target.value),
                })
              }
              className="w-full bg-[#070C1D] border border-blue-900/60 rounded-lg px-2.5 py-1.5 font-mono text-white tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-slate-400 block">Wait Time (300–420s · 5–7m)</span>
            <input
              type="number"
              min={300}
              max={420}
              value={vCfg.waitDurationSec ?? 360}
              onChange={(e) => setVCfg({ ...vCfg, waitDurationSec: Number(e.target.value) })}
              className="w-full bg-[#070C1D] border border-blue-900/60 rounded-lg px-2.5 py-1.5 font-mono text-white tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-slate-400 block">Virtual Decision Mode</span>
            <select
              value={vCfg.decisionMode || "FAIR_AI"}
              onChange={(e) => setVCfg({ ...vCfg, decisionMode: e.target.value })}
              className="w-full bg-[#070C1D] border border-blue-900/60 rounded-lg px-2.5 py-1.5 text-white"
            >
              <option value="FAIR_AI">FAIR_AI (Balanced)</option>
              <option value="ADMIN_LOCKED">ADMIN_LOCKED (Exact Outcomes)</option>
              <option value="FAVOR_HOME">FAVOR_HOME (Home Advantage)</option>
              <option value="FAVOR_AWAY">FAVOR_AWAY (Away Advantage)</option>
              <option value="FAVOR_HOUSE">FAVOR_HOUSE (House Profit)</option>
              <option value="FAVOR_PLAYER">FAVOR_PLAYER (Popular Sides)</option>
              <option value="HIGH_SCORING">HIGH_SCORING (Over / GG)</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-slate-400 block">Virtual Room Mode</span>
            <select
              value={vCfg.roomMode || "LIVE_BROADCAST"}
              onChange={(e) => setVCfg({ ...vCfg, roomMode: e.target.value })}
              className="w-full bg-[#070C1D] border border-blue-900/60 rounded-lg px-2.5 py-1.5 text-white"
            >
              <option value="LIVE_BROADCAST">LIVE_BROADCAST (4–5m Live / 5–7m Wait)</option>
              <option value="ADMIN_DECISION_ROOM">ADMIN_DECISION_ROOM</option>
              <option value="VIP_HIGH_LIMITS">VIP_HIGH_LIMITS</option>
              <option value="PAUSED_MAINTENANCE">PAUSED_MAINTENANCE</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-slate-400 block">Virtual Margin (%)</span>
            <input
              type="number"
              step={0.5}
              min={1}
              max={20}
              value={vCfg.marginPct}
              onChange={(e) => setVCfg({ ...vCfg, marginPct: Number(e.target.value) })}
              className="w-full bg-[#070C1D] border border-blue-900/60 rounded-lg px-2.5 py-1.5 font-mono text-white tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-slate-400 block">Min Virtual Stake (₦)</span>
            <input
              type="number"
              min={10}
              value={vCfg.minStake}
              onChange={(e) => setVCfg({ ...vCfg, minStake: Number(e.target.value) })}
              className="w-full bg-[#070C1D] border border-blue-900/60 rounded-lg px-2.5 py-1.5 font-mono text-white tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-slate-400 block">Max Virtual Stake (₦)</span>
            <input
              type="number"
              min={100}
              value={vCfg.maxStake}
              onChange={(e) => setVCfg({ ...vCfg, maxStake: Number(e.target.value) })}
              className="w-full bg-[#070C1D] border border-blue-900/60 rounded-lg px-2.5 py-1.5 font-mono text-white tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-slate-400 block">Max Virtual Payout (₦)</span>
            <input
              type="number"
              min={5000}
              value={vCfg.maxPayout}
              onChange={(e) => setVCfg({ ...vCfg, maxPayout: Number(e.target.value) })}
              className="w-full bg-[#070C1D] border border-blue-900/60 rounded-lg px-2.5 py-1.5 font-mono text-white tabular-nums"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {(["FOOTBALL", "BASKETBALL", "TENNIS", "MOTORSPORT"] as VirtualSportType[]).map((sp) => {
              const on = vCfg.sportsEnabled[sp] !== false;
              return (
                <button
                  key={sp}
                  type="button"
                  onClick={() =>
                    setVCfg({
                      ...vCfg,
                      sportsEnabled: { ...vCfg.sportsEnabled, [sp]: !on },
                    })
                  }
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border whitespace-nowrap shrink-0 cursor-pointer ${
                    on
                      ? "bg-emerald-500/20 text-emerald-300 border-emerald-400/40"
                      : "bg-red-500/20 text-red-300 border-red-400/40"
                  }`}
                >
                  {sp}: {on ? "ON" : "PAUSED"}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setVCfg({ ...vCfg, aiCommentaryEnabled: !vCfg.aiCommentaryEnabled })}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ${
                vCfg.aiCommentaryEnabled
                  ? "bg-[#1E3A8A] text-[#FACC15] border-[#FACC15]/40"
                  : "bg-[#0A1128] text-slate-400 border-blue-900/60"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              AI Commentary: {vCfg.aiCommentaryEnabled ? "ON" : "OFF"}
            </button>
            <button
              type="button"
              onClick={() =>
                setVCfg({
                  ...vCfg,
                  playDurationSec: 270,
                  waitDurationSec: 360,
                  roundDurationSec: 270,
                  roomMode: "LIVE_BROADCAST",
                })
              }
              className="px-3 py-1.5 rounded-lg text-xs font-bold bg-white/10 hover:bg-white/15 text-yellow-300 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Preset 4.5m / 6m
            </button>
          </div>

          <button
            type="button"
            disabled={savingKey === "VIRTUAL_CFG"}
            onClick={saveVirtualConfig}
            className="px-4 py-2 rounded-xl bg-[#FACC15] hover:bg-yellow-300 text-[#0A1128] font-black text-xs whitespace-nowrap shrink-0 cursor-pointer"
          >
            {savingKey === "VIRTUAL_CFG" ? "Saving..." : "Save Virtual Engine Settings"}
          </button>
        </div>

        <div className="space-y-2.5 pt-2">
          <div className="text-xs font-black text-slate-300 uppercase tracking-wider">
            Fixture Free Control (Swap Clubs, Edit All Market Odds &amp; Lock Goals/Scores)
          </div>
          {virtualRound.fixtures.map((fx) => {
            const draft = getFixtureDraft(fx);
            const isOpen = expandedFixtureId === fx.id;
            const leagueTeams = top10Leagues
              .filter((lg) => lg.sport === fx.sport)
              .flatMap((lg) => lg.teams || []);

            return (
              <div
                key={fx.id}
                className="bg-[#0A1128] border border-blue-900/60 rounded-xl p-3.5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[11px] font-mono text-[#FACC15]">
                      {fx.sport} · {fx.league} · Mode: {fx.decisionMode || "FAIR_AI"}
                    </div>
                    <div className="text-sm font-black text-white">
                      {fx.homeTeam} vs {fx.awayTeam}
                    </div>
                    {fx.forcedOutcome && (
                      <div className="text-[11px] text-emerald-400 font-mono">
                        Active Lock:{" "}
                        {fx.forcedOutcome.homeScore !== undefined && fx.forcedOutcome.homeScore !== null
                          ? `${fx.forcedOutcome.homeScore}-${fx.forcedOutcome.awayScore}`
                          : "Dynamic"}
                        {fx.forcedOutcome.winnerSide ? ` · Winner: ${fx.forcedOutcome.winnerSide}` : ""}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <input
                      type="number"
                      min={0}
                      placeholder="H"
                      value={draft.homeScore}
                      onChange={(e) => patchFixtureDraft(fx, { homeScore: e.target.value })}
                      className="w-12 bg-[#070C1D] border border-blue-900/60 rounded px-2 py-1 text-xs font-mono text-center text-white tabular-nums"
                    />
                    <span className="text-slate-400 font-bold">:</span>
                    <input
                      type="number"
                      min={0}
                      placeholder="A"
                      value={draft.awayScore}
                      onChange={(e) => patchFixtureDraft(fx, { awayScore: e.target.value })}
                      className="w-12 bg-[#070C1D] border border-blue-900/60 rounded px-2 py-1 text-xs font-mono text-center text-white tabular-nums"
                    />
                    <button
                      type="button"
                      disabled={savingKey === fx.id}
                      onClick={() => handleApplyFixtureControl(fx)}
                      className="px-3 py-1.5 rounded-lg bg-[#1E3A8A] hover:bg-blue-700 text-[#FACC15] text-[11px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Lock className="w-3 h-3" /> Apply Control
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpandedFixtureId(isOpen ? null : fx.id)}
                      className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {isOpen ? "Hide Options" : "Edit Teams & All Odds"}
                    </button>
                  </div>
                </div>

                {isOpen && (
                  <div className="bg-[#070C1D] border border-blue-900/50 rounded-xl p-3 space-y-3 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                      {leagueTeams.length > 0 && (
                        <>
                          <label className="space-y-1">
                            <span className="text-[11px] text-slate-400 block">Swap Home Team</span>
                            <select
                              value={draft.homeTeamId || ""}
                              onChange={(e) => patchFixtureDraft(fx, { homeTeamId: e.target.value })}
                              className="w-full bg-[#0A1128] border border-blue-900/60 rounded px-2 py-1.5 text-white"
                            >
                              <option value="">Keep: {fx.homeTeam}</option>
                              {leagueTeams.map((tm) => (
                                <option key={tm.id} value={tm.id}>
                                  {tm.name} ({tm.short})
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="space-y-1">
                            <span className="text-[11px] text-slate-400 block">Swap Away Team</span>
                            <select
                              value={draft.awayTeamId || ""}
                              onChange={(e) => patchFixtureDraft(fx, { awayTeamId: e.target.value })}
                              className="w-full bg-[#0A1128] border border-blue-900/60 rounded px-2 py-1.5 text-white"
                            >
                              <option value="">Keep: {fx.awayTeam}</option>
                              {leagueTeams.map((tm) => (
                                <option key={tm.id} value={tm.id}>
                                  {tm.name} ({tm.short})
                                </option>
                              ))}
                            </select>
                          </label>
                        </>
                      )}

                      <label className="space-y-1">
                        <span className="text-[11px] text-slate-400 block">Winner / Outcome Lock</span>
                        <select
                          value={draft.winnerSide}
                          onChange={(e) =>
                            patchFixtureDraft(fx, {
                              winnerSide: e.target.value as FixtureDraftState["winnerSide"],
                            })
                          }
                          className="w-full bg-[#0A1128] border border-blue-900/60 rounded px-2 py-1.5 text-white"
                        >
                          <option value="">Auto / Follow Exact Score</option>
                          <option value="HOME">Force {fx.homeShort} Win</option>
                          {fx.sport === "FOOTBALL" && <option value="DRAW">Force Draw (X)</option>}
                          <option value="AWAY">Force {fx.awayShort} Win</option>
                        </select>
                      </label>

                      <label className="space-y-1">
                        <span className="text-[11px] text-slate-400 block">Fixture Decision Mode</span>
                        <select
                          value={draft.decisionMode}
                          onChange={(e) => patchFixtureDraft(fx, { decisionMode: e.target.value })}
                          className="w-full bg-[#0A1128] border border-blue-900/60 rounded px-2 py-1.5 text-white"
                        >
                          <option value="FAIR_AI">FAIR_AI</option>
                          <option value="ADMIN_LOCKED">ADMIN_LOCKED</option>
                          <option value="FAVOR_HOME">FAVOR_HOME</option>
                          <option value="FAVOR_AWAY">FAVOR_AWAY</option>
                          <option value="FAVOR_HOUSE">FAVOR_HOUSE</option>
                          <option value="FAVOR_PLAYER">FAVOR_PLAYER</option>
                          <option value="HIGH_SCORING">HIGH_SCORING</option>
                        </select>
                      </label>

                      {fx.sport === "FOOTBALL" && (
                        <>
                          <label className="space-y-1">
                            <span className="text-[11px] text-slate-400 block">BTTS / Goal-Goal</span>
                            <select
                              value={draft.gg}
                              onChange={(e) =>
                                patchFixtureDraft(fx, { gg: e.target.value as FixtureDraftState["gg"] })
                              }
                              className="w-full bg-[#0A1128] border border-blue-900/60 rounded px-2 py-1.5 text-white"
                            >
                              <option value="">Auto</option>
                              <option value="YES">Force Both Score (GG)</option>
                              <option value="NO">Force Clean Sheet (NG)</option>
                            </select>
                          </label>
                          <label className="space-y-1">
                            <span className="text-[11px] text-slate-400 block">Over / Under 2.5</span>
                            <select
                              value={draft.ov25}
                              onChange={(e) =>
                                patchFixtureDraft(fx, { ov25: e.target.value as FixtureDraftState["ov25"] })
                              }
                              className="w-full bg-[#0A1128] border border-blue-900/60 rounded px-2 py-1.5 text-white"
                            >
                              <option value="">Auto</option>
                              <option value="YES">Force Over 2.5 Goals</option>
                              <option value="NO">Force Under 2.5 Goals</option>
                            </select>
                          </label>
                        </>
                      )}

                      <label className="space-y-1">
                        <span className="text-[11px] text-slate-400 block">{fx.homeShort} Attack / Def</span>
                        <div className="flex gap-1">
                          <input
                            type="number"
                            min={40}
                            max={99}
                            value={draft.homeAttack}
                            onChange={(e) => patchFixtureDraft(fx, { homeAttack: Number(e.target.value) })}
                            className="w-1/2 bg-[#0A1128] border border-blue-900/60 rounded px-2 py-1 font-mono text-white tabular-nums"
                          />
                          <input
                            type="number"
                            min={40}
                            max={99}
                            value={draft.homeDefense}
                            onChange={(e) => patchFixtureDraft(fx, { homeDefense: Number(e.target.value) })}
                            className="w-1/2 bg-[#0A1128] border border-blue-900/60 rounded px-2 py-1 font-mono text-white tabular-nums"
                          />
                        </div>
                      </label>
                      <label className="space-y-1">
                        <span className="text-[11px] text-slate-400 block">{fx.awayShort} Attack / Def</span>
                        <div className="flex gap-1">
                          <input
                            type="number"
                            min={40}
                            max={99}
                            value={draft.awayAttack}
                            onChange={(e) => patchFixtureDraft(fx, { awayAttack: Number(e.target.value) })}
                            className="w-1/2 bg-[#0A1128] border border-blue-900/60 rounded px-2 py-1 font-mono text-white tabular-nums"
                          />
                          <input
                            type="number"
                            min={40}
                            max={99}
                            value={draft.awayDefense}
                            onChange={(e) => patchFixtureDraft(fx, { awayDefense: Number(e.target.value) })}
                            className="w-1/2 bg-[#0A1128] border border-blue-900/60 rounded px-2 py-1 font-mono text-white tabular-nums"
                          />
                        </div>
                      </label>
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-[11px] font-bold text-yellow-400">
                        Edit All Betting Option Odds &amp; Labels ({draft.markets.length} markets)
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                        {draft.markets.map((mk, mIdx) => (
                          <div
                            key={mk.code}
                            className="bg-[#0A1128] border border-blue-900/60 rounded-lg p-2 space-y-1"
                          >
                            <input
                              type="text"
                              value={mk.label}
                              onChange={(e) => {
                                const nextM = draft.markets.map((x, idx) =>
                                  idx === mIdx ? { ...x, label: e.target.value } : x
                                );
                                patchFixtureDraft(fx, { markets: nextM });
                              }}
                              className="w-full bg-[#070C1D] border border-white/10 rounded px-1.5 py-1 text-[10px] text-slate-200"
                            />
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[10px] font-mono text-slate-400">{mk.code}</span>
                              <input
                                type="number"
                                step={0.05}
                                min={1.05}
                                max={50}
                                value={mk.odds}
                                onChange={(e) => {
                                  const nextM = draft.markets.map((x, idx) =>
                                    idx === mIdx ? { ...x, odds: Number(e.target.value) } : x
                                  );
                                  patchFixtureDraft(fx, { markets: nextM });
                                }}
                                className="w-16 bg-[#070C1D] border border-yellow-400/30 rounded px-1.5 py-0.5 text-xs font-mono text-yellow-300 text-right tabular-nums"
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        disabled={savingKey === fx.id}
                        onClick={() => handleApplyFixtureControl(fx, true)}
                        className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-bold cursor-pointer"
                      >
                        Reset to Fair AI
                      </button>
                      <button
                        type="button"
                        disabled={savingKey === fx.id}
                        onClick={() => handleApplyFixtureControl(fx)}
                        className="px-4 py-1.5 rounded-lg bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] text-xs font-black cursor-pointer"
                      >
                        {savingKey === fx.id ? "Applying..." : "Save Teams, Odds & Decisions"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
