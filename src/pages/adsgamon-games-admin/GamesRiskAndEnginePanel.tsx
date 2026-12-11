import React, { useState } from "react";
import {
  Sliders,
  Sparkles,
  RefreshCw,
  CheckCircle2,
  Lock,
  Power,
  Trophy,
} from "lucide-react";
import {
  GameConfigItem,
  VirtualConfigState,
  VirtualRoundPayload,
  VirtualSportType,
} from "../../components/adsgamon-games/types";
import { formatNaira } from "../../components/adsgamon/types";

interface GamesRiskAndEnginePanelProps {
  adminToken: string;
  aiGeminiLive: boolean;
  gameConfigs: GameConfigItem[];
  virtualConfig: VirtualConfigState;
  virtualRound: VirtualRoundPayload;
  onRefresh: () => Promise<void>;
  onNotify: (type: "ok" | "err", msg: string) => void;
}

export const GamesRiskAndEnginePanel: React.FC<GamesRiskAndEnginePanelProps> = ({
  adminToken,
  aiGeminiLive,
  gameConfigs,
  virtualConfig,
  virtualRound,
  onRefresh,
  onNotify,
}) => {
  const [editingGame, setEditingGame] = useState<Record<string, GameConfigItem>>({});
  const [vCfg, setVCfg] = useState<VirtualConfigState>(virtualConfig);
  const [forcedScores, setForcedScores] = useState<Record<string, { home: number; away: number }>>({});
  const [savingKey, setSavingKey] = useState<string | null>(null);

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

  const saveGameConfig = async (cfg: GameConfigItem) => {
    const draft = getDraftGame(cfg);
    setSavingKey(cfg.key);
    try {
      const res = await fetch(`/api/adsgamon-games/admin/games/${cfg.key}/config`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify(draft),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update game config");
      onNotify("ok", `${draft.name} updated (Edge ${draft.houseEdgePct}%, Max Payout ${formatNaira(draft.maxPayout)})`);
      await onRefresh();
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Save failed");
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
      onNotify("ok", `Virtual Sports calibration saved (Margin ${vCfg.marginPct}%, Timer ${vCfg.roundDurationSec}s)`);
      await onRefresh();
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Save failed");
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
      onNotify("ok", `Generated fresh AI Virtual Round #${json.virtualRound.roundNumber}`);
      await onRefresh();
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Regeneration failed");
    } finally {
      setSavingKey(null);
    }
  };

  const handleLockOutcome = async (fixtureId: string) => {
    const scores = forcedScores[fixtureId] || { home: 2, away: 1 };
    setSavingKey(fixtureId);
    try {
      const res = await fetch("/api/adsgamon-games/admin/virtuals/force-outcome", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          fixtureId,
          homeScore: scores.home,
          awayScore: scores.away,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Outcome lock failed");
      onNotify("ok", `Locked Official Admin Outcome (${scores.home}-${scores.away})`);
      await onRefresh();
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Outcome lock failed");
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. 7-GAME MONETIZATION & HOUSE EDGE CONTROLLER */}
      <section className="bg-[#0F172A] border border-blue-900/60 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-900/50 pb-3">
          <div>
            <h2 className="text-base font-black text-[#FACC15] flex items-center gap-2">
              <Sliders className="w-4 h-4" /> AI Crash &amp; Instant Games Monetization Controls
            </h2>
            <p className="text-xs text-slate-400">
              Pause/Resume games, calibrate House Edge %, Stake Limits, Max Payout Caps, and AdSCoins emission rates.
            </p>
          </div>
          <span className="text-[11px] font-mono px-2.5 py-1 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-400/30">
            {aiGeminiLive ? "Gemini AI Scouting Live" : "Deterministic Fair Mode"}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {gameConfigs.map((cfg) => {
            const draft = getDraftGame(cfg);
            return (
              <div
                key={cfg.key}
                className="bg-[#0A1128] border border-blue-900/60 rounded-xl p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-black text-white">{cfg.name}</div>
                    <div className="text-[10px] font-mono text-slate-400">KEY: {cfg.key} · {cfg.badge}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => updateDraftGame(cfg.key, { enabled: !draft.enabled }, cfg)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-black flex items-center gap-1 cursor-pointer ${
                      draft.enabled
                        ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/40"
                        : "bg-red-500/20 text-red-300 border border-red-400/40"
                    }`}
                  >
                    <Power className="w-3 h-3" />
                    {draft.enabled ? "ACTIVE" : "PAUSED"}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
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
                      className="w-full bg-[#070C1D] border border-blue-900/60 rounded-lg px-2.5 py-1.5 font-mono text-white"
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
                      className="w-full bg-[#070C1D] border border-blue-900/60 rounded-lg px-2.5 py-1.5 font-mono text-white"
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
                      className="w-full bg-[#070C1D] border border-blue-900/60 rounded-lg px-2.5 py-1.5 font-mono text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-slate-400 block">Max Stake (₦)</span>
                    <input
                      type="number"
                      min={100}
                      value={draft.maxStake}
                      onChange={(e) =>
                        updateDraftGame(cfg.key, { maxStake: Number(e.target.value) }, cfg)
                      }
                      className="w-full bg-[#070C1D] border border-blue-900/60 rounded-lg px-2.5 py-1.5 font-mono text-white"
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
                      className="w-full bg-[#070C1D] border border-blue-900/60 rounded-lg px-2.5 py-1.5 font-mono text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-slate-400 block">AdSCoins / ₦1k</span>
                    <input
                      type="number"
                      min={0}
                      value={draft.adscoinPer1000}
                      onChange={(e) =>
                        updateDraftGame(cfg.key, { adscoinPer1000: Number(e.target.value) }, cfg)
                      }
                      className="w-full bg-[#070C1D] border border-blue-900/60 rounded-lg px-2.5 py-1.5 font-mono text-white"
                    />
                  </label>
                </div>

                <button
                  type="button"
                  disabled={savingKey === cfg.key}
                  onClick={() => saveGameConfig(cfg)}
                  className="w-full py-2 rounded-lg bg-[#FACC15] hover:bg-yellow-300 disabled:opacity-50 text-[#0A1128] font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {savingKey === cfg.key ? "Saving..." : `Save ${cfg.key} Parameters`}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* 2. VIRTUAL SPORTS ENGINE CALIBRATION & LIVE OUTCOME OVERRIDE */}
      <section className="bg-[#0F172A] border border-blue-900/60 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-900/50 pb-3">
          <div>
            <h2 className="text-base font-black text-[#FACC15] flex items-center gap-2">
              <Trophy className="w-4 h-4" /> AI Virtual Sportsbook Control · Round #{virtualRound.roundNumber}
            </h2>
            <p className="text-xs text-slate-400">
              Enable/disable virtual leagues, control bookmaker overround, regenerate AI fixtures, or lock exact scores.
            </p>
          </div>
          <button
            type="button"
            disabled={savingKey === "REGEN"}
            onClick={handleRegenerateRound}
            className="px-3.5 py-2 rounded-xl bg-[#1E3A8A] hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#FACC15] ${savingKey === "REGEN" ? "animate-spin" : ""}`} />
            Regenerate AI Round Now
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-3 bg-[#0A1128] border border-blue-900/60 rounded-xl p-4 text-xs">
          <label className="space-y-1">
            <span className="text-[11px] text-slate-400 block">Round Timer (sec)</span>
            <input
              type="number"
              min={30}
              max={600}
              value={vCfg.roundDurationSec}
              onChange={(e) => setVCfg({ ...vCfg, roundDurationSec: Number(e.target.value) })}
              className="w-full bg-[#070C1D] border border-blue-900/60 rounded-lg px-2.5 py-1.5 font-mono text-white"
            />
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
              className="w-full bg-[#070C1D] border border-blue-900/60 rounded-lg px-2.5 py-1.5 font-mono text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-slate-400 block">Min Virtual Stake (₦)</span>
            <input
              type="number"
              min={10}
              value={vCfg.minStake}
              onChange={(e) => setVCfg({ ...vCfg, minStake: Number(e.target.value) })}
              className="w-full bg-[#070C1D] border border-blue-900/60 rounded-lg px-2.5 py-1.5 font-mono text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-slate-400 block">Max Virtual Stake (₦)</span>
            <input
              type="number"
              min={100}
              value={vCfg.maxStake}
              onChange={(e) => setVCfg({ ...vCfg, maxStake: Number(e.target.value) })}
              className="w-full bg-[#070C1D] border border-blue-900/60 rounded-lg px-2.5 py-1.5 font-mono text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-slate-400 block">Max Virtual Payout (₦)</span>
            <input
              type="number"
              min={5000}
              value={vCfg.maxPayout}
              onChange={(e) => setVCfg({ ...vCfg, maxPayout: Number(e.target.value) })}
              className="w-full bg-[#070C1D] border border-blue-900/60 rounded-lg px-2.5 py-1.5 font-mono text-white"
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
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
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
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border flex items-center gap-1 cursor-pointer ${
                vCfg.aiCommentaryEnabled
                  ? "bg-[#1E3A8A] text-[#FACC15] border-[#FACC15]/40"
                  : "bg-[#0A1128] text-slate-400 border-blue-900/60"
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              AI Commentary: {vCfg.aiCommentaryEnabled ? "ON" : "OFF"}
            </button>
          </div>

          <button
            type="button"
            disabled={savingKey === "VIRTUAL_CFG"}
            onClick={saveVirtualConfig}
            className="px-4 py-2 rounded-xl bg-[#FACC15] hover:bg-yellow-300 text-[#0A1128] font-black text-xs cursor-pointer"
          >
            {savingKey === "VIRTUAL_CFG" ? "Saving..." : "Save Virtual Engine Settings"}
          </button>
        </div>

        {/* ACTIVE FIXTURES OUTCOME LOCK */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
          {virtualRound.fixtures.map((fx) => {
            const val = forcedScores[fx.id] || {
              home: fx.forcedOutcome?.homeScore ?? 2,
              away: fx.forcedOutcome?.awayScore ?? 1,
            };
            return (
              <div
                key={fx.id}
                className="bg-[#0A1128] border border-blue-900/60 rounded-xl p-3 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-[10px] font-mono text-[#FACC15]">{fx.sport} · {fx.league}</div>
                  <div className="text-xs font-bold text-white truncate">
                    {fx.homeTeam} vs {fx.awayTeam}
                  </div>
                  {fx.forcedOutcome && (
                    <div className="text-[11px] text-emerald-400 font-mono">
                      Locked Score: {fx.forcedOutcome.homeScore} - {fx.forcedOutcome.awayScore}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <input
                    type="number"
                    min={0}
                    value={val.home}
                    onChange={(e) =>
                      setForcedScores((prev) => ({
                        ...prev,
                        [fx.id]: { ...val, home: Number(e.target.value) },
                      }))
                    }
                    className="w-12 bg-[#070C1D] border border-blue-900/60 rounded px-2 py-1 text-xs font-mono text-center text-white"
                  />
                  <span className="text-slate-400 font-bold">:</span>
                  <input
                    type="number"
                    min={0}
                    value={val.away}
                    onChange={(e) =>
                      setForcedScores((prev) => ({
                        ...prev,
                        [fx.id]: { ...val, away: Number(e.target.value) },
                      }))
                    }
                    className="w-12 bg-[#070C1D] border border-blue-900/60 rounded px-2 py-1 text-xs font-mono text-center text-white"
                  />
                  <button
                    type="button"
                    disabled={savingKey === fx.id}
                    onClick={() => handleLockOutcome(fx.id)}
                    className="px-2.5 py-1.5 rounded-lg bg-[#1E3A8A] hover:bg-blue-700 text-[#FACC15] text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Lock className="w-3 h-3" /> Lock
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
