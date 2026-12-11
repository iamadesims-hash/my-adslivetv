import React, { useState } from "react";
import {
  CheckCircle2,
  Dices,
  FastForward,
  Lock,
  PauseCircle,
  PlayCircle,
  Power,
  Sliders,
  Undo2,
  Users,
} from "lucide-react";
import {
  LudoBoardState,
  MultiplayerConfigItem,
  MultiplayerTable,
} from "../../components/adsgamon-multiplayer/types";
import { formatNaira } from "../../components/adsgamon/types";

interface MultiplayerEngineControlsProps {
  adminToken: string;
  configs: MultiplayerConfigItem[];
  activeTables: MultiplayerTable[];
  onRefresh: () => Promise<void>;
  onNotify: (type: "ok" | "err", msg: string) => void;
}

export const MultiplayerEngineControls: React.FC<MultiplayerEngineControlsProps> = ({
  adminToken,
  configs,
  activeTables,
  onRefresh,
  onNotify,
}) => {
  const [drafts, setDrafts] = useState<Record<string, MultiplayerConfigItem>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [selectedWinnerSeat, setSelectedWinnerSeat] = useState<Record<string, number>>({});
  const [diceOverrides, setDiceOverrides] = useState<Record<string, { d1: number; d2: number }>>({});

  const authHeaders = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${adminToken}`,
  };

  const getDraft = (cfg: MultiplayerConfigItem) => drafts[cfg.key] || cfg;

  const patchDraft = (key: string, patch: Partial<MultiplayerConfigItem>, base: MultiplayerConfigItem) => {
    setDrafts((prev) => ({
      ...prev,
      [key]: { ...(prev[key] || base), ...patch },
    }));
  };

  const handleSaveConfig = async (cfg: MultiplayerConfigItem) => {
    const draft = getDraft(cfg);
    setBusyKey(cfg.key);
    try {
      const res = await fetch(`/api/adsgamon-multiplayer/admin/configs/${cfg.key}`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify(draft),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update config");
      onNotify(
        "ok",
        `Saved ${draft.name} (Rake ${draft.houseRakePct}%, Timer ${draft.turnTimerSec}s${
          cfg.key === "LUDO" ? `, ${draft.diceCount ?? 2} Dice` : ""
        })`
      );
      await onRefresh();
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Save failed");
    } finally {
      setBusyKey(null);
    }
  };

  const handleTogglePause = async (tbl: MultiplayerTable) => {
    setBusyKey(tbl.id);
    try {
      const res = await fetch(`/api/adsgamon-multiplayer/admin/tables/${tbl.id}/pause`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ paused: !tbl.pausedByAdmin }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Pause toggle failed");
      onNotify("ok", `${json.table?.pausedByAdmin ? "Paused" : "Resumed"} "${tbl.title}"`);
      await onRefresh();
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Pause failed");
    } finally {
      setBusyKey(null);
    }
  };

  const handleStepTurn = async (tbl: MultiplayerTable) => {
    setBusyKey(tbl.id);
    try {
      const res = await fetch(`/api/adsgamon-multiplayer/admin/tables/${tbl.id}/step-turn`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({}),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Step turn failed");
      onNotify("ok", `Advanced next turn on "${tbl.title}"`);
      await onRefresh();
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Step turn failed");
    } finally {
      setBusyKey(null);
    }
  };

  const handleOverrideDice = async (tbl: MultiplayerTable) => {
    const pair = diceOverrides[tbl.id] || { d1: 6, d2: 6 };
    setBusyKey(tbl.id);
    try {
      const res = await fetch(`/api/adsgamon-multiplayer/admin/tables/${tbl.id}/ludo/override-dice`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify(pair),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Dice override failed");
      onNotify("ok", `Next roll locked to [${pair.d1}, ${pair.d2}] on "${tbl.title}"`);
      await onRefresh();
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Dice override failed");
    } finally {
      setBusyKey(null);
    }
  };

  const handleForceWinner = async (tbl: MultiplayerTable) => {
    const seatIdx = selectedWinnerSeat[tbl.id] ?? 0;
    setBusyKey(tbl.id);
    try {
      const res = await fetch(`/api/adsgamon-multiplayer/admin/tables/${tbl.id}/force-winner`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ seatIdx }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Force settle failed");
      onNotify("ok", `Settled "${tbl.title}" awarding pot to Seat ${seatIdx + 1}.`);
      await onRefresh();
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Settle failed");
    } finally {
      setBusyKey(null);
    }
  };

  const handleVoidTable = async (tbl: MultiplayerTable) => {
    setBusyKey(tbl.id);
    try {
      const res = await fetch(`/api/adsgamon-multiplayer/admin/tables/${tbl.id}/void`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({}),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Void failed");
      onNotify("ok", `Voided "${tbl.title}" and refunded all seats + spectator bets.`);
      await onRefresh();
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Void failed");
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. LUDO & NINJA WHOT MONETIZATION + TWO-DICE ENGINE PARAMETERS */}
      <section className="bg-[#0F172A] border border-blue-900/60 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="border-b border-blue-900/50 pb-3">
          <h2 className="text-base font-black text-[#FACC15] flex items-center gap-2">
            <Sliders className="w-4 h-4" /> Ludo Royal &amp; Ninja Whot! Monetization &amp; Rules Controls
          </h2>
          <p className="text-xs text-slate-400">
            Configure two-dice vs single-die mode, house rake %, min/max buy-ins, turn timers, spectator margins, and AI seat fill.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {configs.map((cfg) => {
            const draft = getDraft(cfg);
            return (
              <div key={cfg.key} className="bg-[#0A1128] border border-blue-900/60 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-black text-white flex items-center gap-1.5">
                      <Dices className="w-4 h-4 text-[#FACC15]" /> {cfg.name}
                    </div>
                    <div className="text-[10px] font-mono text-slate-400">KEY: {cfg.key} · {cfg.badge}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => patchDraft(cfg.key, { enabled: !draft.enabled }, cfg)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-black flex items-center gap-1 cursor-pointer ${
                      draft.enabled
                        ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/40"
                        : "bg-red-500/20 text-red-300 border border-red-400/40"
                    }`}
                  >
                    <Power className="w-3 h-3" /> {draft.enabled ? "ACTIVE" : "PAUSED"}
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                  <label className="space-y-1">
                    <span className="text-[11px] text-slate-400 block">House Rake %</span>
                    <input
                      type="number"
                      step={0.5}
                      min={0.5}
                      max={25}
                      value={draft.houseRakePct}
                      onChange={(e) => patchDraft(cfg.key, { houseRakePct: Number(e.target.value) }, cfg)}
                      className="w-full bg-[#070C1D] border border-blue-900/60 rounded-lg px-2.5 py-1.5 font-mono text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-slate-400 block">Spec Margin %</span>
                    <input
                      type="number"
                      step={0.5}
                      min={1}
                      max={20}
                      value={draft.spectatorMarginPct}
                      onChange={(e) => patchDraft(cfg.key, { spectatorMarginPct: Number(e.target.value) }, cfg)}
                      className="w-full bg-[#070C1D] border border-blue-900/60 rounded-lg px-2.5 py-1.5 font-mono text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-slate-400 block">Turn Timer (s)</span>
                    <input
                      type="number"
                      min={10}
                      max={90}
                      value={draft.turnTimerSec}
                      onChange={(e) => patchDraft(cfg.key, { turnTimerSec: Number(e.target.value) }, cfg)}
                      className="w-full bg-[#070C1D] border border-blue-900/60 rounded-lg px-2.5 py-1.5 font-mono text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-slate-400 block">Min Buy-In (₦)</span>
                    <input
                      type="number"
                      min={50}
                      value={draft.minBuyIn}
                      onChange={(e) => patchDraft(cfg.key, { minBuyIn: Number(e.target.value) }, cfg)}
                      className="w-full bg-[#070C1D] border border-blue-900/60 rounded-lg px-2.5 py-1.5 font-mono text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-slate-400 block">Max Buy-In (₦)</span>
                    <input
                      type="number"
                      min={500}
                      value={draft.maxBuyIn}
                      onChange={(e) => patchDraft(cfg.key, { maxBuyIn: Number(e.target.value) }, cfg)}
                      className="w-full bg-[#070C1D] border border-blue-900/60 rounded-lg px-2.5 py-1.5 font-mono text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-slate-400 block">AdSCoins / ₦1k</span>
                    <input
                      type="number"
                      min={0}
                      value={draft.adscoinPer1000}
                      onChange={(e) => patchDraft(cfg.key, { adscoinPer1000: Number(e.target.value) }, cfg)}
                      className="w-full bg-[#070C1D] border border-blue-900/60 rounded-lg px-2.5 py-1.5 font-mono text-white"
                    />
                  </label>
                </div>

                {cfg.key === "LUDO" && (
                  <div className="flex items-center justify-between gap-2 bg-[#070C1D] border border-blue-900/50 rounded-lg p-2.5 text-xs">
                    <span className="text-slate-300 font-semibold">Ludo Dice Count</span>
                    <div className="flex gap-1.5">
                      {[1, 2].map((dc) => (
                        <button
                          key={dc}
                          type="button"
                          onClick={() => patchDraft(cfg.key, { diceCount: dc }, cfg)}
                          className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                            (draft.diceCount ?? 2) === dc
                              ? "bg-[#FACC15] text-[#0A1128]"
                              : "bg-[#0F172A] text-slate-300"
                          }`}
                        >
                          {dc === 2 ? "2 Dice (Real-Life)" : "1 Die Classic"}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.allowAiFill}
                    onChange={(e) => patchDraft(cfg.key, { allowAiFill: e.target.checked }, cfg)}
                    className="accent-[#FACC15]"
                  />
                  <span>Allow AI Challengers to fill open seats</span>
                </label>

                <button
                  type="button"
                  disabled={busyKey === cfg.key}
                  onClick={() => handleSaveConfig(cfg)}
                  className="w-full py-2 rounded-lg bg-[#FACC15] hover:bg-yellow-300 disabled:opacity-50 text-[#0A1128] font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {busyKey === cfg.key ? "Saving..." : `Save ${cfg.key} Config`}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* 2. LIVE MULTIPLAYER TABLES REFEREE & GAME PLAY CONSOLE */}
      <section className="bg-[#0F172A] border border-blue-900/60 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="border-b border-blue-900/50 pb-3">
          <h2 className="text-base font-black text-[#FACC15] flex items-center gap-2">
            <Users className="w-4 h-4" /> Live Multiplayer Tables Play Console ({activeTables.length})
          </h2>
          <p className="text-xs text-slate-400">
            Pause/resume matches, step turns manually, inject next two-dice roll [d1, d2], force winner settlement, or void &amp; refund bets.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          {activeTables.map((tbl) => {
            const isOpen = tbl.status === "WAITING" || tbl.status === "IN_PROGRESS";
            const ludoState = tbl.gameType === "LUDO" ? (tbl.state as LudoBoardState | null) : null;
            const overridePair = diceOverrides[tbl.id] || { d1: 6, d2: 6 };

            return (
              <div key={tbl.id} className="bg-[#0A1128] border border-blue-900/60 rounded-xl p-3.5 space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-black text-white flex items-center gap-2">
                      <span>{tbl.title}</span>
                      {tbl.pausedByAdmin && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-mono">
                          PAUSED
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] font-mono text-slate-400">
                      {tbl.gameType} · Pot {formatNaira(tbl.potTotal)} · {tbl.seats.length}/{tbl.maxPlayers} Seats
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                      isOpen ? "bg-emerald-500/20 text-emerald-300" : "bg-slate-700 text-slate-300"
                    }`}
                  >
                    {tbl.status}
                  </span>
                </div>

                <div className="flex flex-wrap gap-1">
                  {tbl.seats.map((s) => (
                    <span
                      key={s.userId + s.seatIdx}
                      className="px-2 py-0.5 rounded bg-[#0F172A] border border-blue-900/50 text-[10px] text-slate-200"
                    >
                      S{s.seatIdx + 1} ({s.color}): {s.name}
                    </span>
                  ))}
                </div>

                {ludoState && tbl.status === "IN_PROGRESS" && (
                  <div className="bg-[#070C1D] border border-blue-900/50 rounded-lg p-2.5 space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-mono">
                      <span className="text-slate-300">
                        Turn Seat {ludoState.turnSeatIdx + 1} · {ludoState.phase}
                      </span>
                      <span className="text-[#FACC15] font-bold">
                        Last Dice: [{(ludoState.dicePair || [ludoState.lastDice ?? "-"]).join(" + ")}]
                      </span>
                    </div>

                    {/* ADMIN NEXT DICE OVERRIDE CONSOLE */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-blue-900/40">
                      <span className="text-[10px] text-slate-400 font-bold">Admin Next Roll [d1, d2]:</span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={1}
                          max={6}
                          value={overridePair.d1}
                          onChange={(e) =>
                            setDiceOverrides((prev) => ({
                              ...prev,
                              [tbl.id]: { ...overridePair, d1: Math.max(1, Math.min(6, Number(e.target.value))) },
                            }))
                          }
                          className="w-11 bg-[#0F172A] border border-blue-900/60 rounded px-1.5 py-1 text-center font-mono text-white"
                        />
                        <input
                          type="number"
                          min={1}
                          max={6}
                          value={overridePair.d2}
                          onChange={(e) =>
                            setDiceOverrides((prev) => ({
                              ...prev,
                              [tbl.id]: { ...overridePair, d2: Math.max(1, Math.min(6, Number(e.target.value))) },
                            }))
                          }
                          className="w-11 bg-[#0F172A] border border-blue-900/60 rounded px-1.5 py-1 text-center font-mono text-white"
                        />
                        <button
                          type="button"
                          disabled={busyKey === tbl.id}
                          onClick={() => handleOverrideDice(tbl)}
                          className="px-2.5 py-1 rounded bg-[#1E3A8A] hover:bg-blue-700 text-[#FACC15] font-bold text-[11px] cursor-pointer"
                        >
                          Inject Dice
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {isOpen && (
                  <div className="space-y-2 pt-1 border-t border-blue-900/40">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busyKey === tbl.id}
                        onClick={() => handleTogglePause(tbl)}
                        className="px-2.5 py-1 rounded-lg bg-[#0F172A] hover:bg-[#1E3A8A] border border-blue-900/60 text-slate-200 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                      >
                        {tbl.pausedByAdmin ? (
                          <>
                            <PlayCircle className="w-3 h-3 text-emerald-400" /> Resume
                          </>
                        ) : (
                          <>
                            <PauseCircle className="w-3 h-3 text-amber-400" /> Pause
                          </>
                        )}
                      </button>

                      {tbl.status === "IN_PROGRESS" && (
                        <button
                          type="button"
                          disabled={busyKey === tbl.id}
                          onClick={() => handleStepTurn(tbl)}
                          className="px-2.5 py-1 rounded-lg bg-[#0F172A] hover:bg-[#1E3A8A] border border-blue-900/60 text-[#FACC15] font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                        >
                          <FastForward className="w-3 h-3" /> Step Turn
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <select
                          value={selectedWinnerSeat[tbl.id] ?? 0}
                          onChange={(e) =>
                            setSelectedWinnerSeat((prev) => ({ ...prev, [tbl.id]: Number(e.target.value) }))
                          }
                          className="bg-[#070C1D] border border-blue-900/60 rounded-lg px-2 py-1 text-[11px] text-white"
                        >
                          {tbl.seats.map((s) => (
                            <option key={s.seatIdx} value={s.seatIdx}>
                              Seat {s.seatIdx + 1}: {s.name}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={busyKey === tbl.id}
                          onClick={() => handleForceWinner(tbl)}
                          className="px-2.5 py-1 rounded-lg bg-[#1E3A8A] hover:bg-blue-700 text-[#FACC15] font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                        >
                          <Lock className="w-3 h-3" /> Settle
                        </button>
                      </div>
                      <button
                        type="button"
                        disabled={busyKey === tbl.id}
                        onClick={() => handleVoidTable(tbl)}
                        className="px-2.5 py-1 rounded-lg bg-red-500/20 hover:bg-red-500/30 border border-red-400/40 text-red-300 font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                      >
                        <Undo2 className="w-3 h-3" /> Void &amp; Refund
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
