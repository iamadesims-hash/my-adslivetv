import React, { useMemo, useState } from "react";
import {
  Users,
  Search,
  Ban,
  ShieldCheck,
  Gift,
  Undo2,
  Activity,
  Wallet,
} from "lucide-react";
import { GameRoundRecord, PlayerGameStatsRow } from "../../components/adsgamon-games/types";
import { formatNaira } from "../../components/adsgamon/types";

interface PlayersAndBetsManagerProps {
  mode: "PLAYERS" | "LEDGER";
  adminToken: string;
  players: PlayerGameStatsRow[];
  recentRounds: GameRoundRecord[];
  activeSessions: {
    sessionId: string;
    userId: string;
    game: string;
    stake: number;
    currentMultiplier: number;
    progress: string;
    createdAt: string;
  }[];
  onRefresh: () => Promise<void>;
  onNotify: (type: "ok" | "err", msg: string) => void;
}

export const PlayersAndBetsManager: React.FC<PlayersAndBetsManagerProps> = ({
  mode,
  adminToken,
  players,
  recentRounds,
  activeSessions,
  onRefresh,
  onNotify,
}) => {
  const [search, setSearch] = useState("");
  const [maxStakeInputs, setMaxStakeInputs] = useState<Record<string, string>>({});
  const [bonusInputs, setBonusInputs] = useState<Record<string, string>>({});
  const [mainFundInputs, setMainFundInputs] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<"ALL" | "GAME" | "VIRTUAL">("ALL");

  const authHeaders = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${adminToken}`,
  };

  const filteredPlayers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return players;
    return players.filter(
      (p) =>
        p.fullName.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q) ||
        p.userId.toLowerCase().includes(q)
    );
  }, [players, search]);

  const filteredRounds = useMemo(() => {
    return recentRounds.filter((r) => {
      if (categoryFilter !== "ALL" && r.category !== categoryFilter) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        r.userName.toLowerCase().includes(q) ||
        r.gameName.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q)
      );
    });
  }, [recentRounds, categoryFilter, search]);

  const handleToggleBan = async (player: PlayerGameStatsRow) => {
    setBusyId(player.userId);
    try {
      const res = await fetch(`/api/adsgamon-games/admin/players/${player.userId}/control`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ isBannedFromGames: !player.isBannedFromGames }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Action failed");
      onNotify(
        "ok",
        player.isBannedFromGames
          ? `Restored gaming privileges for ${player.fullName}`
          : `Restricted gaming privileges for ${player.fullName}`
      );
      await onRefresh();
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Failed to update player");
    } finally {
      setBusyId(null);
    }
  };

  const handleApplyStakeCapAndBonus = async (player: PlayerGameStatsRow) => {
    const capRaw = maxStakeInputs[player.userId];
    const bonusRaw = bonusInputs[player.userId];
    const capVal =
      capRaw === undefined
        ? player.customMaxStake
        : capRaw.trim() === ""
        ? null
        : Number(capRaw);
    const bonusNum = Number(bonusRaw || 0);

    setBusyId(player.userId);
    try {
      const res = await fetch(`/api/adsgamon-games/admin/players/${player.userId}/control`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          customMaxStake: capVal,
          creditBonusAmount: bonusNum > 0 ? bonusNum : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Update failed");
      onNotify(
        "ok",
        `Saved controls for ${player.fullName}${bonusNum > 0 ? ` (+${formatNaira(bonusNum)} bonus)` : ""}`
      );
      setBonusInputs((prev) => ({ ...prev, [player.userId]: "" }));
      await onRefresh();
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Update failed");
    } finally {
      setBusyId(null);
    }
  };

  const handleFundMainWallet = async (player: PlayerGameStatsRow) => {
    const amount = Number(mainFundInputs[player.userId] || 0);
    if (!Number.isFinite(amount) || amount < 100) {
      onNotify("err", "Enter Main Wallet amount (minimum ₦100).");
      return;
    }
    setBusyId(player.userId);
    try {
      const res = await fetch("/api/adsgamon/admin/fund-main-wallet", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          userId: player.userId,
          amount,
          gateway: "ADMIN_DESK",
          mode: "DIRECT_CREDIT",
          applyBonus: false,
          note: "Games Admin Fund Main Wallet",
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Fund Main Wallet failed");
      onNotify("ok", json.message || `Funded ${player.fullName}'s Main Wallet (${formatNaira(amount)})`);
      setMainFundInputs((prev) => ({ ...prev, [player.userId]: "" }));
      await onRefresh();
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Fund Main Wallet failed");
    } finally {
      setBusyId(null);
    }
  };

  const handleVoidRound = async (round: GameRoundRecord) => {
    setBusyId(round.id);
    try {
      const res = await fetch(`/api/adsgamon-games/admin/rounds/${round.id}/void`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({}),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Void failed");
      onNotify("ok", `Voided round ${round.id} and adjusted ${round.userName}'s wallet.`);
      await onRefresh();
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Void failed");
    } finally {
      setBusyId(null);
    }
  };

  if (mode === "PLAYERS") {
    return (
      <div className="space-y-4">
        {/* ACTIVE LIVE SESSIONS */}
        {activeSessions.length > 0 && (
          <div className="bg-[#0F172A] border border-yellow-400/30 rounded-2xl p-4 space-y-2">
            <div className="text-xs font-black text-[#FACC15] flex items-center gap-1.5">
              <Activity className="w-4 h-4" /> Active Unsettled Mines / Hi-Lo Boards ({activeSessions.length})
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              {activeSessions.map((s) => (
                <div
                  key={s.sessionId}
                  className="bg-[#0A1128] border border-blue-900/60 rounded-xl p-3 text-xs flex justify-between items-center"
                >
                  <div>
                    <div className="font-bold text-white">{s.game} · {s.progress}</div>
                    <div className="text-[11px] font-mono text-slate-400">{s.userId}</div>
                  </div>
                  <div className="text-right font-mono">
                    <div className="text-[#FACC15] font-bold">{s.currentMultiplier}x</div>
                    <div className="text-[11px] text-slate-300">{formatNaira(s.stake)}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* PLAYER GOVERNANCE TABLE */}
        <div className="bg-[#0F172A] border border-blue-900/60 rounded-2xl p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-black text-[#FACC15] flex items-center gap-2">
                <Users className="w-4 h-4" /> Game Players Risk, Limits &amp; Rewards System
              </h2>
              <p className="text-xs text-slate-400">
                Inspect player GGR, win rate, custom max-stake caps, instant rewards, and gaming ban switches.
              </p>
            </div>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search player name or email..."
                className="bg-[#0A1128] border border-blue-900/60 rounded-xl pl-9 pr-3 py-2 text-xs text-white w-64"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-slate-400 border-b border-blue-900/60">
                <tr>
                  <th className="py-2.5 pr-3">Player</th>
                  <th className="py-2.5 pr-3 text-right">Games / Virt</th>
                  <th className="py-2.5 pr-3 text-right">Win %</th>
                  <th className="py-2.5 pr-3 text-right">Wagered</th>
                  <th className="py-2.5 pr-3 text-right">House GGR</th>
                  <th className="py-2.5 pr-3">Max Cap (₦)</th>
                  <th className="py-2.5 pr-3">Credit Bonus (₦)</th>
                  <th className="py-2.5 pr-3">Fund Main (₦)</th>
                  <th className="py-2.5 text-right">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-blue-900/40">
                {filteredPlayers.map((p) => (
                  <tr key={p.userId}>
                    <td className="py-3 pr-3">
                      <div className="font-bold text-white">{p.fullName}</div>
                      <div className="text-[11px] text-slate-400">
                        {p.email} · <span className="text-[#FACC15]">{p.vipTier}</span>
                      </div>
                    </td>
                    <td className="py-3 pr-3 text-right font-mono">
                      {p.gamesPlayed} / {p.virtualsPlayed}
                    </td>
                    <td className="py-3 pr-3 text-right font-mono text-slate-200">{p.winRatePct}%</td>
                    <td className="py-3 pr-3 text-right font-mono">{formatNaira(p.totalWagered)}</td>
                    <td
                      className={`py-3 pr-3 text-right font-mono font-bold ${
                        p.houseGgr >= 0 ? "text-emerald-400" : "text-red-400"
                      }`}
                    >
                      {formatNaira(p.houseGgr)}
                    </td>
                    <td className="py-3 pr-3">
                      <input
                        type="number"
                        placeholder="Default"
                        value={
                          maxStakeInputs[p.userId] !== undefined
                            ? maxStakeInputs[p.userId]
                            : p.customMaxStake ?? ""
                        }
                        onChange={(e) =>
                          setMaxStakeInputs((prev) => ({ ...prev, [p.userId]: e.target.value }))
                        }
                        className="w-24 bg-[#0A1128] border border-blue-900/60 rounded px-2 py-1 text-xs font-mono text-white"
                      />
                    </td>
                    <td className="py-3 pr-3">
                      <input
                        type="number"
                        placeholder="0"
                        value={bonusInputs[p.userId] || ""}
                        onChange={(e) =>
                          setBonusInputs((prev) => ({ ...prev, [p.userId]: e.target.value }))
                        }
                        className="w-24 bg-[#0A1128] border border-blue-900/60 rounded px-2 py-1 text-xs font-mono text-white"
                      />
                    </td>
                    <td className="py-3 pr-3">
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={100}
                          placeholder="5000"
                          value={mainFundInputs[p.userId] || ""}
                          onChange={(e) =>
                            setMainFundInputs((prev) => ({ ...prev, [p.userId]: e.target.value }))
                          }
                          className="w-24 bg-[#0A1128] border border-emerald-500/35 rounded px-2 py-1 text-xs font-mono text-emerald-300"
                        />
                        <button
                          type="button"
                          disabled={busyId === p.userId}
                          onClick={() => handleFundMainWallet(p)}
                          className="px-2 py-1 rounded bg-emerald-500 hover:bg-emerald-400 text-[#0A1128] font-black text-[11px] flex items-center gap-1 whitespace-nowrap cursor-pointer"
                        >
                          <Wallet className="w-3 h-3" /> Fund Main
                        </button>
                      </div>
                    </td>
                    <td className="py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={busyId === p.userId}
                          onClick={() => handleApplyStakeCapAndBonus(p)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#FACC15] hover:bg-yellow-300 text-[#0A1128] font-black text-[11px] flex items-center gap-1 cursor-pointer"
                        >
                          <Gift className="w-3 h-3" /> Apply
                        </button>
                        <button
                          type="button"
                          disabled={busyId === p.userId}
                          onClick={() => handleToggleBan(p)}
                          className={`px-2.5 py-1.5 rounded-lg font-bold text-[11px] flex items-center gap-1 cursor-pointer ${
                            p.isBannedFromGames
                              ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/40"
                              : "bg-red-500/20 text-red-300 border border-red-400/40"
                          }`}
                        >
                          {p.isBannedFromGames ? (
                            <>
                              <ShieldCheck className="w-3 h-3" /> Unban
                            </>
                          ) : (
                            <>
                              <Ban className="w-3 h-3" /> Ban
                            </>
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // LEDGER MODE
  return (
    <div className="bg-[#0F172A] border border-blue-900/60 rounded-2xl p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-black text-[#FACC15]">
            Games Played &amp; Virtual Sports Settlement Ledger
          </h2>
          <p className="text-xs text-slate-400">
            Audit every bet placed across Crash, Mines, Plinko, Hi-Lo, Dice, Wheel, Penalty, and Virtual Sports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(["ALL", "GAME", "VIRTUAL"] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                categoryFilter === cat ? "bg-[#FACC15] text-[#0A1128]" : "bg-[#0A1128] text-slate-300"
              }`}
            >
              {cat}
            </button>
          ))}
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter player or round ID..."
            className="bg-[#0A1128] border border-blue-900/60 rounded-lg px-3 py-1.5 text-xs text-white w-48"
          />
        </div>
      </div>

      {filteredRounds.length === 0 ? (
        <p className="text-xs text-slate-400 py-6 text-center">No rounds recorded yet matching this filter.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="text-slate-400 border-b border-blue-900/60">
              <tr>
                <th className="py-2 pr-3">Player</th>
                <th className="py-2 pr-3">Title / Fixture</th>
                <th className="py-2 pr-3">Target</th>
                <th className="py-2 pr-3">Outcome</th>
                <th className="py-2 pr-3 text-right">Stake</th>
                <th className="py-2 pr-3 text-right">Payout</th>
                <th className="py-2 pr-3">SHA-256</th>
                <th className="py-2 text-right">Admin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-blue-900/40 font-mono tabular-nums">
              {filteredRounds.map((r) => (
                <tr key={r.id}>
                  <td className="py-2.5 pr-3 font-sans">
                    <div className="font-bold text-white">{r.userName}</div>
                    <div className="text-[10px] text-slate-400">{r.category} · {r.sport}</div>
                  </td>
                  <td className="py-2.5 pr-3 font-sans text-slate-200">{r.gameName}</td>
                  <td className="py-2.5 pr-3 text-slate-300">{r.target}</td>
                  <td
                    className={`py-2.5 pr-3 font-bold ${
                      r.status === "VOIDED"
                        ? "text-amber-400"
                        : r.payout > 0
                        ? "text-emerald-400"
                        : "text-red-400"
                    }`}
                  >
                    {r.status === "VOIDED" ? "VOIDED" : r.outcome}
                  </td>
                  <td className="py-2.5 pr-3 text-right">{formatNaira(r.stake)}</td>
                  <td className="py-2.5 pr-3 text-right font-bold text-[#FACC15]">{formatNaira(r.payout)}</td>
                  <td className="py-2.5 pr-3 text-[10px] text-slate-400 truncate max-w-[130px]">{r.provableHash}</td>
                  <td className="py-2.5 text-right">
                    {r.status !== "VOIDED" ? (
                      <button
                        type="button"
                        disabled={busyId === r.id}
                        onClick={() => handleVoidRound(r)}
                        className="px-2.5 py-1 rounded bg-red-500/20 hover:bg-red-500/30 border border-red-400/40 text-red-300 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Undo2 className="w-3 h-3" /> Void
                      </button>
                    ) : (
                      <span className="text-[11px] text-amber-400 font-bold">Voided</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
