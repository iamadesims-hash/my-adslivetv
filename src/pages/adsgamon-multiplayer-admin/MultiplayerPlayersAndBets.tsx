import React, { useMemo, useState } from "react";
import { Ban, Gift, Search, ShieldCheck, Undo2, Users, Wallet } from "lucide-react";
import {
  MpPlayerStatsRow,
  MultiplayerMatchLedgerRow,
  SpectatorBetRecord,
} from "../../components/adsgamon-multiplayer/types";
import { formatNaira } from "../../components/adsgamon/types";

interface MultiplayerPlayersAndBetsProps {
  mode: "PLAYERS" | "BETS";
  adminToken: string;
  players: MpPlayerStatsRow[];
  spectatorBets: SpectatorBetRecord[];
  matchLedger: MultiplayerMatchLedgerRow[];
  onRefresh: () => Promise<void>;
  onNotify: (type: "ok" | "err", msg: string) => void;
}

export const MultiplayerPlayersAndBets: React.FC<MultiplayerPlayersAndBetsProps> = ({
  mode,
  adminToken,
  players,
  spectatorBets,
  matchLedger,
  onRefresh,
  onNotify,
}) => {
  const [search, setSearch] = useState("");
  const [capInputs, setCapInputs] = useState<Record<string, string>>({});
  const [rakeDiscInputs, setRakeDiscInputs] = useState<Record<string, string>>({});
  const [bonusInputs, setBonusInputs] = useState<Record<string, string>>({});
  const [mainFundInputs, setMainFundInputs] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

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

  const handleToggleBan = async (p: MpPlayerStatsRow) => {
    setBusyId(p.userId);
    try {
      const res = await fetch(`/api/adsgamon-multiplayer/admin/players/${p.userId}/control`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ isBannedFromMultiplayer: !p.isBannedFromMultiplayer }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Update failed");
      onNotify(
        "ok",
        p.isBannedFromMultiplayer
          ? `Restored Ludo/Whot access for ${p.fullName}`
          : `Restricted Ludo/Whot access for ${p.fullName}`
      );
      await onRefresh();
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Failed");
    } finally {
      setBusyId(null);
    }
  };

  const handleApplyControls = async (p: MpPlayerStatsRow) => {
    const capRaw = capInputs[p.userId];
    const discRaw = rakeDiscInputs[p.userId];
    const bonusNum = Number(bonusInputs[p.userId] || 0);

    setBusyId(p.userId);
    try {
      const res = await fetch(`/api/adsgamon-multiplayer/admin/players/${p.userId}/control`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          customMaxStake:
            capRaw === undefined ? p.customMaxStake : capRaw.trim() === "" ? null : Number(capRaw),
          vipRakeDiscountPct:
            discRaw === undefined ? p.vipRakeDiscountPct : Number(discRaw || 0),
          creditBonusAmount: bonusNum > 0 ? bonusNum : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Save failed");
      onNotify("ok", `Updated controls for ${p.fullName}`);
      setBonusInputs((prev) => ({ ...prev, [p.userId]: "" }));
      await onRefresh();
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Save failed");
    } finally {
      setBusyId(null);
    }
  };

  const handleFundMainWallet = async (p: MpPlayerStatsRow) => {
    const amount = Number(mainFundInputs[p.userId] || 0);
    if (!Number.isFinite(amount) || amount < 100) {
      onNotify("err", "Enter Main Wallet amount (minimum ₦100).");
      return;
    }
    setBusyId(p.userId);
    try {
      const res = await fetch("/api/adsgamon/admin/fund-main-wallet", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          userId: p.userId,
          amount,
          gateway: "ADMIN_DESK",
          mode: "DIRECT_CREDIT",
          applyBonus: false,
          note: "Multiplayer Admin Fund Main Wallet",
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Fund Main Wallet failed");
      onNotify("ok", json.message || `Funded ${p.fullName}'s Main Wallet (${formatNaira(amount)})`);
      setMainFundInputs((prev) => ({ ...prev, [p.userId]: "" }));
      await onRefresh();
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Fund Main Wallet failed");
    } finally {
      setBusyId(null);
    }
  };

  const handleVoidSpectatorBet = async (bet: SpectatorBetRecord) => {
    setBusyId(bet.id);
    try {
      const res = await fetch(`/api/adsgamon-multiplayer/admin/spectator-bets/${bet.id}/void`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({}),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Void failed");
      onNotify("ok", `Voided spectator bet ${bet.id} (${bet.userName})`);
      await onRefresh();
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Void failed");
    } finally {
      setBusyId(null);
    }
  };

  if (mode === "PLAYERS") {
    return (
      <div className="bg-[#0F172A] border border-blue-900/60 rounded-2xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-black text-[#FACC15] flex items-center gap-2">
              <Users className="w-4 h-4" /> Ludo &amp; Ninja Whot Players Governance
            </h2>
            <p className="text-xs text-slate-400">
              Manage player buy-in caps, VIP rake discounts, bonus rewards, and ban/unban restrictions.
            </p>
          </div>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search player..."
              className="bg-[#0A1128] border border-blue-900/60 rounded-xl pl-9 pr-3 py-2 text-xs text-white w-60"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="text-slate-400 border-b border-blue-900/60">
              <tr>
                <th className="py-2 pr-3">Player</th>
                <th className="py-2 pr-3 text-right">Ludo / Whot / Wins</th>
                <th className="py-2 pr-3 text-right">Spec Bets</th>
                <th className="py-2 pr-3 text-right">Net P/L</th>
                <th className="py-2 pr-3">Max Buy-In (₦)</th>
                <th className="py-2 pr-3">Rake Disc (%)</th>
                <th className="py-2 pr-3">Bonus (₦)</th>
                <th className="py-2 pr-3">Fund Main (₦)</th>
                <th className="py-2 text-right">Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-blue-900/40">
              {filteredPlayers.map((p) => (
                <tr key={p.userId}>
                  <td className="py-3 pr-3">
                    <div className="font-bold text-white">{p.fullName}</div>
                    <div className="text-[11px] text-slate-400">{p.email}</div>
                  </td>
                  <td className="py-3 pr-3 text-right font-mono">
                    {p.ludoPlayed} / {p.whotPlayed} / <b className="text-emerald-400">{p.matchesWon}W</b>
                  </td>
                  <td className="py-3 pr-3 text-right font-mono">{p.spectatorBetsCount}</td>
                  <td
                    className={`py-3 pr-3 text-right font-mono font-bold ${
                      p.netPlayerProfit >= 0 ? "text-emerald-400" : "text-red-400"
                    }`}
                  >
                    {formatNaira(p.netPlayerProfit)}
                  </td>
                  <td className="py-3 pr-3">
                    <input
                      type="number"
                      placeholder="Default"
                      value={capInputs[p.userId] !== undefined ? capInputs[p.userId] : p.customMaxStake ?? ""}
                      onChange={(e) => setCapInputs((prev) => ({ ...prev, [p.userId]: e.target.value }))}
                      className="w-24 bg-[#0A1128] border border-blue-900/60 rounded px-2 py-1 text-xs font-mono text-white"
                    />
                  </td>
                  <td className="py-3 pr-3">
                    <input
                      type="number"
                      min={0}
                      max={5}
                      step={0.5}
                      value={rakeDiscInputs[p.userId] !== undefined ? rakeDiscInputs[p.userId] : p.vipRakeDiscountPct}
                      onChange={(e) => setRakeDiscInputs((prev) => ({ ...prev, [p.userId]: e.target.value }))}
                      className="w-16 bg-[#0A1128] border border-blue-900/60 rounded px-2 py-1 text-xs font-mono text-white"
                    />
                  </td>
                  <td className="py-3 pr-3">
                    <input
                      type="number"
                      placeholder="0"
                      value={bonusInputs[p.userId] || ""}
                      onChange={(e) => setBonusInputs((prev) => ({ ...prev, [p.userId]: e.target.value }))}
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
                        onChange={(e) => setMainFundInputs((prev) => ({ ...prev, [p.userId]: e.target.value }))}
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
                        onClick={() => handleApplyControls(p)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#FACC15] text-[#0A1128] font-black text-[11px] flex items-center gap-1 cursor-pointer"
                      >
                        <Gift className="w-3 h-3" /> Save
                      </button>
                      <button
                        type="button"
                        disabled={busyId === p.userId}
                        onClick={() => handleToggleBan(p)}
                        className={`px-2.5 py-1.5 rounded-lg font-bold text-[11px] flex items-center gap-1 cursor-pointer ${
                          p.isBannedFromMultiplayer
                            ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/40"
                            : "bg-red-500/20 text-red-300 border border-red-400/40"
                        }`}
                      >
                        {p.isBannedFromMultiplayer ? (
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
    );
  }

  // BETS & MATCH LEDGER MODE
  return (
    <div className="space-y-6">
      <section className="bg-[#0F172A] border border-blue-900/60 rounded-2xl p-4 space-y-3">
        <h2 className="text-base font-black text-[#FACC15]">Live &amp; Settled Spectator Betting Ledger ({spectatorBets.length})</h2>
        {spectatorBets.length === 0 ? (
          <p className="text-xs text-slate-400 py-4 text-center">No spectator bets placed on Ludo or Ninja Whot tables yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-slate-400 border-b border-blue-900/60">
                <tr>
                  <th className="py-2 pr-3">Bettor</th>
                  <th className="py-2 pr-3">Room / Pick</th>
                  <th className="py-2 pr-3 text-right">Stake</th>
                  <th className="py-2 pr-3 text-right">Odds</th>
                  <th className="py-2 pr-3 text-right">Payout</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-blue-900/40 font-mono tabular-nums">
                {spectatorBets.map((b) => (
                  <tr key={b.id}>
                    <td className="py-2 pr-3 font-sans font-bold text-white">{b.userName}</td>
                    <td className="py-2 pr-3 font-sans text-slate-300">
                      {b.tableTitle} → <b className="text-[#FACC15]">{b.pickLabel}</b>
                    </td>
                    <td className="py-2 pr-3 text-right">{formatNaira(b.stake)}</td>
                    <td className="py-2 pr-3 text-right">{b.odds}x</td>
                    <td className="py-2 pr-3 text-right text-emerald-400 font-bold">{formatNaira(b.payout)}</td>
                    <td className="py-2 pr-3">{b.status}</td>
                    <td className="py-2 text-right">
                      {b.status !== "VOIDED" && (
                        <button
                          type="button"
                          disabled={busyId === b.id}
                          onClick={() => handleVoidSpectatorBet(b)}
                          className="px-2 py-1 rounded bg-red-500/20 text-red-300 border border-red-400/40 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Undo2 className="w-3 h-3" /> Void
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="bg-[#0F172A] border border-blue-900/60 rounded-2xl p-4 space-y-3">
        <h2 className="text-base font-black text-[#FACC15]">Completed Ludo &amp; Ninja Whot Matches ({matchLedger.length})</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="text-slate-400 border-b border-blue-900/60">
              <tr>
                <th className="py-2 pr-3">Title / Game</th>
                <th className="py-2 pr-3">Winner</th>
                <th className="py-2 pr-3 text-right">Pot</th>
                <th className="py-2 pr-3 text-right">House Rake</th>
                <th className="py-2 pr-3 text-right">Winner Payout</th>
                <th className="py-2">SHA-256 Proof</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-blue-900/40 font-mono tabular-nums">
              {matchLedger.map((m) => (
                <tr key={m.id}>
                  <td className="py-2 pr-3 font-sans font-bold text-white">{m.gameName}</td>
                  <td className="py-2 pr-3 font-sans text-emerald-300">{m.winnerName}</td>
                  <td className="py-2 pr-3 text-right">{formatNaira(m.potTotal)}</td>
                  <td className="py-2 pr-3 text-right text-slate-300">{formatNaira(m.houseRake)}</td>
                  <td className="py-2 pr-3 text-right text-[#FACC15] font-bold">{formatNaira(m.winnerPayout)}</td>
                  <td className="py-2 text-[10px] text-slate-400 truncate max-w-[160px]">{m.provableHash}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
