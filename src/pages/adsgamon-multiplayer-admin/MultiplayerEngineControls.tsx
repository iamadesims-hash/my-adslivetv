import React, { useState } from "react";
import {
  CheckCircle2,
  Clock,
  Dices,
  FastForward,
  Lock,
  PauseCircle,
  PlayCircle,
  Power,
  ShieldCheck,
  Sliders,
  Undo2,
  Users,
} from "lucide-react";
import {
  LudoBoardState,
  MpRoomClockState,
  MpTableDecisionModel,
  MultiplayerConfigItem,
  MultiplayerGameType,
  MultiplayerTable,
} from "../../components/adsgamon-multiplayer/types";
import { formatNaira } from "../../components/adsgamon/types";

interface MultiplayerEngineControlsProps {
  adminToken: string;
  configs: MultiplayerConfigItem[];
  roomClocks?: Record<MultiplayerGameType, MpRoomClockState>;
  activeTables: MultiplayerTable[];
  onRefresh: () => Promise<void>;
  onNotify: (type: "ok" | "err", msg: string) => void;
}

function formatClock(sec?: number): string {
  const s = Math.max(0, Math.floor(sec || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export const MultiplayerEngineControls: React.FC<MultiplayerEngineControlsProps> = ({
  adminToken,
  configs,
  roomClocks,
  activeTables,
  onRefresh,
  onNotify,
}) => {
  const [drafts, setDrafts] = useState<Record<string, MultiplayerConfigItem>>({});
  const [decisionDrafts, setDecisionDrafts] = useState<Record<string, MpTableDecisionModel>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [selectedWinnerSeat, setSelectedWinnerSeat] = useState<Record<string, number>>({});
  const [diceOverrides, setDiceOverrides] = useState<Record<string, { d1: number; d2: number }>>({});
  const [whotCardOverrides, setWhotCardOverrides] = useState<
    Record<string, { shape: string; number: number }>
  >({});

  const authHeaders = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${adminToken}`,
  };

  const getDraft = (cfg: MultiplayerConfigItem) => drafts[cfg.key] || cfg;

  const patchDraft = (
    key: string,
    patch: Partial<MultiplayerConfigItem>,
    base: MultiplayerConfigItem
  ) => {
    setDrafts((prev) => ({
      ...prev,
      [key]: { ...(prev[key] || base), ...patch },
    }));
  };

  const getTableDecisionDraft = (tbl: MultiplayerTable): MpTableDecisionModel =>
    decisionDrafts[tbl.id] ||
    tbl.decisionModel || {
      mode: "FAIR_PLAY",
      favoredSeatIdx: null,
      spectatorOddsOverrides: {},
      nextForcedDice: null,
      nextWhotCard: null,
    };

  const patchTableDecisionDraft = (
    tbl: MultiplayerTable,
    patch: Partial<MpTableDecisionModel>
  ) => {
    setDecisionDrafts((prev) => ({
      ...prev,
      [tbl.id]: { ...getTableDecisionDraft(tbl), ...patch },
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
        `Saved ${draft.name} (Play ${draft.playDurationSec ?? 240}s · Wait ${draft.waitDurationSec ?? 300}s · Rake ${draft.houseRakePct}%)`
      );
      await onRefresh();
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Save failed");
    } finally {
      setBusyKey(null);
    }
  };

  const handleRoomPhaseControl = async (gameKey: MultiplayerGameType, action: string) => {
    setBusyKey(`CLOCK_${gameKey}`);
    try {
      const res = await fetch(`/api/adsgamon-multiplayer/admin/room-control/${gameKey}`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ action }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Room control failed");
      onNotify("ok", `${gameKey} room clock -> ${action}`);
      await onRefresh();
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Room control failed");
    } finally {
      setBusyKey(null);
    }
  };

  const handleApplyTableDecision = async (tbl: MultiplayerTable, instantSettle = false) => {
    const dm = getTableDecisionDraft(tbl);
    setBusyKey(`DEC_${tbl.id}`);
    try {
      const bodyPayload: Record<string, unknown> = {
        mode: dm.mode,
        favoredSeatIdx: dm.favoredSeatIdx,
        spectatorOddsOverrides: dm.spectatorOddsOverrides,
        instantSettle,
      };
      if (tbl.gameType === "NINJA_WHOT" && whotCardOverrides[tbl.id]?.shape) {
        bodyPayload.nextWhotCard = whotCardOverrides[tbl.id];
      }
      const res = await fetch(`/api/adsgamon-multiplayer/admin/tables/${tbl.id}/decision`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify(bodyPayload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Decision update failed");
      onNotify(
        "ok",
        instantSettle
          ? `Settled "${tbl.title}" cleanly via Admin Decision Room`
          : `Saved Decision Model & Spectator Odds for "${tbl.title}"`
      );
      await onRefresh();
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Decision save failed");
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
      <section className="bg-[#0F172A] border border-blue-900/60 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="border-b border-blue-900/50 pb-3">
          <h2 className="text-base font-black text-[#FACC15] flex items-center gap-2">
            <Sliders className="w-4 h-4" /> Ludo Royal &amp; Ninja Whot! Room Clocks (3–5m / 4–6m) &amp; Rules
          </h2>
          <p className="text-xs text-slate-400">
            Configure play windows (180–300s), wait windows (240–360s), room mode, house rake %, turn timers, and spectator margins.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {configs.map((cfg) => {
            const draft = getDraft(cfg);
            const clock = roomClocks?.[cfg.key];
            return (
              <div key={cfg.key} className="bg-[#0A1128] border border-blue-900/60 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-black text-white flex items-center gap-1.5">
                      <Dices className="w-4 h-4 text-[#FACC15]" /> {cfg.name}
                    </div>
                    <div className="text-[11px] font-mono text-slate-400">
                      {cfg.key} · {cfg.badge} · Clock:{" "}
                      <span className={clock?.phase === "WAITING" ? "text-amber-300" : clock?.phase === "PAUSED" ? "text-red-400" : "text-emerald-400"}>
                        {clock ? `${clock.phase} (${formatClock(clock.remainingSec)})` : "PLAYING"}
                      </span>
                    </div>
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

                <div className="flex flex-wrap items-center justify-between gap-2 bg-[#070C1D] border border-blue-900/50 rounded-lg p-2 text-[11px]">
                  <div className="flex items-center gap-1 text-slate-300 font-bold tabular-nums">
                    <Clock className="w-3.5 h-3.5 text-yellow-400" />
                    Play {draft.playDurationSec ?? 240}s / Wait {draft.waitDurationSec ?? 300}s
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        patchDraft(
                          cfg.key,
                          { playDurationSec: 240, waitDurationSec: 300, roomMode: "TIMED_3_5M" },
                          cfg
                        )
                      }
                      className="px-2 py-1 rounded bg-white/10 hover:bg-white/15 text-yellow-300 font-bold cursor-pointer"
                    >
                      4m / 5m Preset
                    </button>
                    <button
                      type="button"
                      disabled={busyKey === `CLOCK_${cfg.key}`}
                      onClick={() => handleRoomPhaseControl(cfg.key, "START_PLAY_NOW")}
                      className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer"
                    >
                      Open Play
                    </button>
                    <button
                      type="button"
                      disabled={busyKey === `CLOCK_${cfg.key}`}
                      onClick={() => handleRoomPhaseControl(cfg.key, "ENTER_WAIT_NOW")}
                      className="px-2 py-1 rounded bg-amber-600 hover:bg-amber-500 text-white font-bold cursor-pointer"
                    >
                      Enter Wait
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                  <label className="space-y-1">
                    <span className="text-[11px] text-slate-400 block">Play Time (180–300s)</span>
                    <input
                      type="number"
                      min={180}
                      max={300}
                      value={draft.playDurationSec ?? 240}
                      onChange={(e) => patchDraft(cfg.key, { playDurationSec: Number(e.target.value) }, cfg)}
                      className="w-full bg-[#070C1D] border border-blue-900/60 rounded-lg px-2.5 py-1.5 font-mono text-white tabular-nums"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-slate-400 block">Wait Time (240–360s)</span>
                    <input
                      type="number"
                      min={240}
                      max={360}
                      value={draft.waitDurationSec ?? 300}
                      onChange={(e) => patchDraft(cfg.key, { waitDurationSec: Number(e.target.value) }, cfg)}
                      className="w-full bg-[#070C1D] border border-blue-900/60 rounded-lg px-2.5 py-1.5 font-mono text-white tabular-nums"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-slate-400 block">Room Mode</span>
                    <select
                      value={draft.roomMode || "TIMED_3_5M"}
                      onChange={(e) => patchDraft(cfg.key, { roomMode: e.target.value }, cfg)}
                      className="w-full bg-[#070C1D] border border-blue-900/60 rounded-lg px-2 py-1.5 text-white"
                    >
                      <option value="TIMED_3_5M">Timed 3–5m / 4–6m</option>
                      <option value="OPEN_FREE_PLAY">Open Free Play</option>
                      <option value="ADMIN_DECISION_ROOM">Decision Room</option>
                      <option value="PAUSED_MAINTENANCE">Paused</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-slate-400 block">House Rake %</span>
                    <input
                      type="number"
                      step={0.5}
                      min={0.5}
                      max={25}
                      value={draft.houseRakePct}
                      onChange={(e) => patchDraft(cfg.key, { houseRakePct: Number(e.target.value) }, cfg)}
                      className="w-full bg-[#070C1D] border border-blue-900/60 rounded-lg px-2.5 py-1.5 font-mono text-white tabular-nums"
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
                      className="w-full bg-[#070C1D] border border-blue-900/60 rounded-lg px-2.5 py-1.5 font-mono text-white tabular-nums"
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
                      className="w-full bg-[#070C1D] border border-blue-900/60 rounded-lg px-2.5 py-1.5 font-mono text-white tabular-nums"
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
                  {busyKey === cfg.key ? "Saving..." : `Save ${cfg.key} Config & Timers`}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      <section className="bg-[#0F172A] border border-blue-900/60 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="border-b border-blue-900/50 pb-3">
          <h2 className="text-base font-black text-[#FACC15] flex items-center gap-2">
            <Users className="w-4 h-4" /> Live Multiplayer Tables — Free Decision Model &amp; Odds Console ({activeTables.length})
          </h2>
          <p className="text-xs text-slate-400">
            Set Decision Model (Fair Play, Favor Winning Seat, Instant Result), customize spectator odds for any seat, inject Ludo dice or Ninja Whot cards, pause, settle, or void.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          {activeTables.map((tbl) => {
            const isOpen = tbl.status === "WAITING" || tbl.status === "IN_PROGRESS";
            const ludoState = tbl.gameType === "LUDO" ? (tbl.state as LudoBoardState | null) : null;
            const overridePair = diceOverrides[tbl.id] || { d1: 6, d2: 6 };
            const dm = getTableDecisionDraft(tbl);
            const whotCard = whotCardOverrides[tbl.id] || { shape: "CIRCLE", number: 14 };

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
                      {tbl.gameType} · Pot {formatNaira(tbl.potTotal)} · {tbl.seats.length}/{tbl.maxPlayers} Seats · Decision:{" "}
                      <span className="text-yellow-300">{dm.mode}</span>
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

                {isOpen && (
                  <div className="bg-[#070C1D] border border-yellow-400/30 rounded-lg p-2.5 space-y-2">
                    <div className="font-black text-yellow-400 text-[11px] flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Table Decision Model &amp; Spectator Odds Overrides
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <label className="space-y-1">
                        <span className="text-[10px] text-slate-400 block">Decision Mode</span>
                        <select
                          value={dm.mode}
                          onChange={(e) =>
                            patchTableDecisionDraft(tbl, {
                              mode: e.target.value as MpTableDecisionModel["mode"],
                            })
                          }
                          className="w-full bg-[#0A1128] border border-blue-900/60 rounded px-2 py-1 text-white"
                        >
                          <option value="FAIR_PLAY">FAIR_PLAY (Standard RNG)</option>
                          <option value="ADMIN_BIAS_SEAT">ADMIN_BIAS_SEAT (Favor Seat)</option>
                          <option value="ADMIN_INSTANT_RESULT">ADMIN_INSTANT_RESULT (Instant Win)</option>
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="text-[10px] text-slate-400 block">Favored Seat</span>
                        <select
                          value={dm.favoredSeatIdx ?? ""}
                          onChange={(e) =>
                            patchTableDecisionDraft(tbl, {
                              favoredSeatIdx: e.target.value === "" ? null : Number(e.target.value),
                            })
                          }
                          className="w-full bg-[#0A1128] border border-blue-900/60 rounded px-2 py-1 text-white"
                        >
                          <option value="">None</option>
                          {tbl.seats.map((s) => (
                            <option key={s.seatIdx} value={s.seatIdx}>
                              Seat {s.seatIdx + 1}: {s.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                      {tbl.seats.map((s) => {
                        const market = tbl.spectatorMarkets?.find((m) => m.seatIdx === s.seatIdx);
                        const ov = dm.spectatorOddsOverrides?.[s.seatIdx];
                        return (
                          <div key={s.seatIdx} className="bg-[#0A1128] border border-white/10 rounded p-1.5 space-y-0.5">
                            <div className="text-[10px] text-slate-300 truncate">S{s.seatIdx + 1} Odds</div>
                            <input
                              type="number"
                              step={0.05}
                              min={1.05}
                              max={50}
                              placeholder={market ? `${market.odds}x` : "Auto"}
                              value={ov ?? ""}
                              onChange={(e) => {
                                const nextMap = { ...(dm.spectatorOddsOverrides || {}) };
                                if (e.target.value === "") delete nextMap[s.seatIdx];
                                else nextMap[s.seatIdx] = Number(e.target.value);
                                patchTableDecisionDraft(tbl, { spectatorOddsOverrides: nextMap });
                              }}
                              className="w-full bg-[#070C1D] border border-yellow-400/30 rounded px-1.5 py-0.5 font-mono text-yellow-300 tabular-nums"
                            />
                          </div>
                        );
                      })}
                    </div>

                    {tbl.gameType === "NINJA_WHOT" && (
                      <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-blue-900/40">
                        <span className="text-[10px] text-slate-400 font-bold">Next Market Draw Card:</span>
                        <select
                          value={whotCard.shape}
                          onChange={(e) =>
                            setWhotCardOverrides((p) => ({
                              ...p,
                              [tbl.id]: { ...whotCard, shape: e.target.value },
                            }))
                          }
                          className="bg-[#0A1128] border border-blue-900/60 rounded px-2 py-1 text-[11px] text-white"
                        >
                          {["CIRCLE", "TRIANGLE", "CROSS", "SQUARE", "STAR", "WHOT"].map((sh) => (
                            <option key={sh} value={sh}>
                              {sh}
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min={1}
                          max={20}
                          value={whotCard.number}
                          onChange={(e) =>
                            setWhotCardOverrides((p) => ({
                              ...p,
                              [tbl.id]: { ...whotCard, number: Number(e.target.value) },
                            }))
                          }
                          className="w-14 bg-[#0A1128] border border-blue-900/60 rounded px-1.5 py-1 text-center font-mono text-white"
                        />
                      </div>
                    )}

                    <div className="flex flex-wrap justify-end gap-1.5">
                      <button
                        type="button"
                        disabled={busyKey === `DEC_${tbl.id}`}
                        onClick={() => handleApplyTableDecision(tbl, false)}
                        className="px-3 py-1 rounded bg-emerald-500 hover:bg-emerald-400 text-[#0A1128] font-black text-[11px] cursor-pointer"
                      >
                        Apply Decision &amp; Odds
                      </button>
                      <button
                        type="button"
                        disabled={busyKey === `DEC_${tbl.id}`}
                        onClick={() => handleApplyTableDecision(tbl, true)}
                        className="px-3 py-1 rounded bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-[11px] cursor-pointer"
                      >
                        Instant Result (Favored)
                      </button>
                    </div>
                  </div>
                )}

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
