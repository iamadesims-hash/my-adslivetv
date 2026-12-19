import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  Flame,
  Megaphone,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldAlert,
  TrendingUp,
  Trophy,
  Wallet,
} from "lucide-react";
import { formatNaira } from "../../components/adsgamon/types";
import type { CasinoAdminOverviewData } from "../../components/casino/types";

interface CasinoControlPanelProps {
  adminToken: string;
  onNotify: (type: "ok" | "err", msg: string) => void;
}

interface GameDraft {
  rtpPct: number;
  volatility: "LOW" | "MEDIUM" | "HIGH";
  minBet: number;
  maxBet: number;
  isHot: boolean;
  isActive: boolean;
}

export const CasinoControlPanel: React.FC<CasinoControlPanelProps> = ({
  adminToken,
  onNotify,
}) => {
  const [data, setData] = useState<CasinoAdminOverviewData | null>(null);
  const [loading, setLoading] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [gameDrafts, setGameDrafts] = useState<Record<string, GameDraft>>({});

  // Jackpot draft
  const [contributionPct, setContributionPct] = useState(0.5);
  const [seedAmount, setSeedAmount] = useState(9152905397);
  const [winnerName, setWinnerName] = useState("VIP_Winner");

  // Marquee & promo draft
  const [marqueeText, setMarqueeText] = useState("");
  const [promoTitle, setPromoTitle] = useState("");
  const [promoSubtitle, setPromoSubtitle] = useState("");
  const [promoCtaLabel, setPromoCtaLabel] = useState("");
  const [promoActive, setPromoActive] = useState(true);

  // Manual wallet adjustment draft
  const [adjustUserId, setAdjustUserId] = useState("");
  const [adjustDelta, setAdjustDelta] = useState("");
  const [adjustReason, setAdjustReason] = useState("Manual casino balance adjustment");
  const [adjusting, setAdjusting] = useState(false);

  const authHeaders = useCallback(
    () => ({
      "Content-Type": "application/json",
      Authorization: `Bearer ${adminToken}`,
    }),
    [adminToken]
  );

  const hydrateDrafts = useCallback((overview: CasinoAdminOverviewData) => {
    const drafts: Record<string, GameDraft> = {};
    for (const g of overview.gameStats) {
      drafts[g.internalId] = {
        rtpPct: g.rtpPct,
        volatility: g.volatility,
        minBet: g.minBet,
        maxBet: g.maxBet,
        isHot: g.isHot,
        isActive: g.isActive,
      };
    }
    setGameDrafts(drafts);
    setContributionPct(overview.jackpot.contributionPct);
    setSeedAmount(overview.jackpot.seedAmount);
    setMarqueeText(overview.marqueeText);
    setPromoTitle(overview.promoBanner.title);
    setPromoSubtitle(overview.promoBanner.subtitle);
    setPromoCtaLabel(overview.promoBanner.ctaLabel);
    setPromoActive(overview.promoBanner.active);
    if (overview.players.length > 0) {
      setAdjustUserId((prev) => prev || overview.players[0].id);
    }
  }, []);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/casino/admin/overview", {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to load Casino Hub overview.");
      setData(json as CasinoAdminOverviewData);
      hydrateDrafts(json as CasinoAdminOverviewData);
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Failed to load overview.");
    } finally {
      setLoading(false);
    }
  }, [adminToken, hydrateDrafts, onNotify]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const postSettings = async (payload: Record<string, unknown>, key: string, okMsg: string) => {
    setSavingId(key);
    try {
      const res = await fetch("/api/casino/admin/settings", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Update failed.");
      setData(json as CasinoAdminOverviewData);
      hydrateDrafts(json as CasinoAdminOverviewData);
      onNotify("ok", okMsg);
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Update failed.");
    } finally {
      setSavingId(null);
    }
  };

  const handleSaveGame = (internalId: string, title: string) => {
    const draft = gameDrafts[internalId];
    if (!draft) return;
    void postSettings(
      {
        gamePatch: {
          internalId,
          rtpPct: Number(draft.rtpPct),
          volatility: draft.volatility,
          minBet: Number(draft.minBet),
          maxBet: Number(draft.maxBet),
          isHot: draft.isHot,
          isActive: draft.isActive,
        },
      },
      internalId,
      `Saved RTP & limits for ${title}.`
    );
  };

  const handleAdjustWallet = async (e: React.FormEvent) => {
    e.preventDefault();
    const delta = Number(adjustDelta);
    if (!adjustUserId || !Number.isFinite(delta) || delta === 0) {
      onNotify("err", "Select a player and enter a non-zero NGN amount.");
      return;
    }
    setAdjusting(true);
    try {
      const res = await fetch("/api/casino/admin/adjust-wallet", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          userId: adjustUserId,
          deltaNgn: delta,
          reason: adjustReason.trim() || "Manual casino adjustment",
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Wallet adjustment failed.");
      setData(json as CasinoAdminOverviewData);
      hydrateDrafts(json as CasinoAdminOverviewData);
      setAdjustDelta("");
      onNotify("ok", `Wallet adjusted by ${delta > 0 ? "+" : ""}${formatNaira(delta)}.`);
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Adjustment failed.");
    } finally {
      setAdjusting(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="py-12 text-center text-sm text-slate-400">
        Loading 12-Game Slot Hub Analytics &amp; Controls...
      </div>
    );
  }

  if (!data) return null;

  const maxWagered = Math.max(1, ...data.gameStats.map((g) => g.wagered));

  return (
    <div className="space-y-6">
      {/* HEADER + REFRESH */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-white flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-yellow-400" />
            12-Slot Hub GGR, Jackpot &amp; Promo Controller
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Live RTP calibration, volatility modes, jackpot pool controls, marquee ticker, and risk desk.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadOverview()}
          disabled={loading}
          className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-slate-200 flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh Hub Data
        </button>
      </div>

      {/* KPI STRIP */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-4">
          <div className="text-[10px] font-bold text-slate-400 uppercase">Total Wagered</div>
          <div className="text-lg font-black text-white mt-1 tabular-nums">
            {formatNaira(data.kpis.totalWagered)}
          </div>
        </div>
        <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-4">
          <div className="text-[10px] font-bold text-slate-400 uppercase">Total Payouts</div>
          <div className="text-lg font-black text-sky-400 mt-1 tabular-nums">
            {formatNaira(data.kpis.totalPayouts)}
          </div>
        </div>
        <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-4">
          <div className="text-[10px] font-bold text-slate-400 uppercase">Gross GGR</div>
          <div
            className={`text-lg font-black mt-1 tabular-nums ${
              data.kpis.ggr >= 0 ? "text-emerald-400" : "text-rose-400"
            }`}
          >
            {formatNaira(data.kpis.ggr)}
          </div>
        </div>
        <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-4">
          <div className="text-[10px] font-bold text-slate-400 uppercase">Net Profit</div>
          <div
            className={`text-lg font-black mt-1 tabular-nums ${
              data.kpis.netProfit >= 0 ? "text-yellow-400" : "text-rose-400"
            }`}
          >
            {formatNaira(data.kpis.netProfit)}
          </div>
        </div>
        <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-4">
          <div className="text-[10px] font-bold text-slate-400 uppercase">Real / Demo Spins</div>
          <div className="text-lg font-black text-white mt-1 tabular-nums">
            {data.kpis.totalRealSpins} / {data.kpis.totalDemoSpins}
          </div>
        </div>
        <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-4">
          <div className="text-[10px] font-bold text-slate-400 uppercase">Active Titles</div>
          <div className="text-lg font-black text-emerald-400 mt-1 tabular-nums">
            {data.kpis.activeGames} / {data.kpis.totalGames}
          </div>
        </div>
      </div>

      {/* VOLUME CHART BY GAME */}
      <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-black uppercase tracking-wider text-yellow-400 flex items-center gap-1.5">
            <BarChart3 className="w-4 h-4" />
            Handle &amp; GGR by Slot Title
          </h3>
          <span className="text-[11px] text-slate-400">Real-money wagered volume (NGN)</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {data.gameStats.map((g) => {
            const pct = Math.min(100, Math.round((g.wagered / maxWagered) * 100));
            return (
              <div key={g.internalId} className="bg-[#0A1128] border border-white/5 rounded-xl p-3 space-y-1.5">
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="font-bold text-white truncate">{g.displayTitle}</span>
                  <span className="font-mono text-[11px] text-slate-300 tabular-nums">
                    {formatNaira(g.wagered)}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-blue-500 to-yellow-400"
                    style={{ width: `${g.wagered > 0 ? Math.max(4, pct) : 0}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[10px] text-slate-400 tabular-nums">
                  <span>{g.spinsCount} spins</span>
                  <span className={g.ggr >= 0 ? "text-emerald-400 font-bold" : "text-rose-400 font-bold"}>
                    GGR {formatNaira(g.ggr)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* PER-GAME RTP, VOLATILITY & LIMITS TABLE */}
      <div className="bg-[#0F172A] border border-white/10 rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-white/10 flex items-center justify-between">
          <h3 className="text-sm font-black text-white">Per-Game RTP, Volatility &amp; Limits</h3>
          <span className="text-[11px] text-slate-400">RTP clamped server-side (88%–98.5%)</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#0A1128] text-[10px] uppercase text-slate-400">
              <tr>
                <th className="px-4 py-3">Game</th>
                <th className="px-3 py-3">RTP %</th>
                <th className="px-3 py-3">Volatility</th>
                <th className="px-3 py-3">Min Bet</th>
                <th className="px-3 py-3">Max Bet</th>
                <th className="px-3 py-3 text-center">HOT</th>
                <th className="px-3 py-3 text-center">Active</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {data.gameStats.map((g) => {
                const draft = gameDrafts[g.internalId] || {
                  rtpPct: g.rtpPct,
                  volatility: g.volatility,
                  minBet: g.minBet,
                  maxBet: g.maxBet,
                  isHot: g.isHot,
                  isActive: g.isActive,
                };
                const patchDraft = (patch: Partial<GameDraft>) =>
                  setGameDrafts((prev) => ({
                    ...prev,
                    [g.internalId]: { ...draft, ...patch },
                  }));
                return (
                  <tr key={g.internalId} className="hover:bg-white/[0.02]">
                    <td className="px-4 py-3">
                      <div className="font-bold text-white">{g.displayTitle}</div>
                      <div className="text-[10px] text-slate-400 font-mono">
                        {g.internalId} · {g.providerBadge}
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <input
                        type="number"
                        step="0.1"
                        min={88}
                        max={98.5}
                        value={draft.rtpPct}
                        onChange={(e) => patchDraft({ rtpPct: Number(e.target.value) })}
                        className="w-20 bg-[#0A1128] border border-white/15 rounded-lg px-2 py-1.5 text-yellow-300 font-mono tabular-nums outline-none focus:border-yellow-400"
                      />
                    </td>
                    <td className="px-3 py-3">
                      <select
                        value={draft.volatility}
                        onChange={(e) =>
                          patchDraft({
                            volatility: e.target.value as "LOW" | "MEDIUM" | "HIGH",
                          })
                        }
                        className="bg-[#0A1128] border border-white/15 rounded-lg px-2 py-1.5 text-slate-100 outline-none"
                      >
                        <option value="LOW">LOW</option>
                        <option value="MEDIUM">MEDIUM</option>
                        <option value="HIGH">HIGH</option>
                      </select>
                    </td>
                    <td className="px-3 py-3">
                      <input
                        type="number"
                        min={10}
                        value={draft.minBet}
                        onChange={(e) => patchDraft({ minBet: Number(e.target.value) })}
                        className="w-24 bg-[#0A1128] border border-white/15 rounded-lg px-2 py-1.5 text-white font-mono tabular-nums outline-none"
                      />
                    </td>
                    <td className="px-3 py-3">
                      <input
                        type="number"
                        min={100}
                        value={draft.maxBet}
                        onChange={(e) => patchDraft({ maxBet: Number(e.target.value) })}
                        className="w-28 bg-[#0A1128] border border-white/15 rounded-lg px-2 py-1.5 text-white font-mono tabular-nums outline-none"
                      />
                    </td>
                    <td className="px-3 py-3 text-center">
                      <button
                        type="button"
                        onClick={() => patchDraft({ isHot: !draft.isHot })}
                        className={`p-1.5 rounded-lg cursor-pointer transition-colors ${
                          draft.isHot
                            ? "bg-orange-500/20 text-orange-400 border border-orange-500/40"
                            : "bg-white/5 text-slate-500 border border-white/10"
                        }`}
                        title="Toggle HOT badge"
                      >
                        <Flame className="w-3.5 h-3.5" />
                      </button>
                    </td>
                    <td className="px-3 py-3 text-center">
                      <button
                        type="button"
                        onClick={() => patchDraft({ isActive: !draft.isActive })}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-black cursor-pointer ${
                          draft.isActive
                            ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                            : "bg-rose-500/20 text-rose-300 border border-rose-500/40"
                        }`}
                      >
                        {draft.isActive ? "ON" : "OFF"}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        disabled={savingId === g.internalId}
                        onClick={() => handleSaveGame(g.internalId, g.displayTitle)}
                        className="px-3 py-1.5 rounded-lg bg-yellow-400 hover:bg-yellow-300 disabled:opacity-50 text-[#0A1128] font-black text-[11px] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" />
                        {savingId === g.internalId ? "Saving..." : "Save"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* JACKPOT POOL + MARQUEE & PROMO BANNER */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-[#0F172A] border border-yellow-400/25 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-white flex items-center gap-2">
              <Trophy className="w-4 h-4 text-yellow-400" />
              Progressive Jackpot Pool
            </h3>
            <span className="text-xs font-black text-yellow-400 tabular-nums">
              {formatNaira(data.jackpot.currentAmount)}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-[11px] font-bold text-slate-400 mb-1">
                Contribution per Spin (%)
              </label>
              <input
                type="number"
                step="0.1"
                min={0.1}
                max={5}
                value={contributionPct}
                onChange={(e) => setContributionPct(Number(e.target.value))}
                className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-white font-mono outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-400 mb-1">
                Reset Seed Value (NGN)
              </label>
              <input
                type="number"
                min={100000}
                value={seedAmount}
                onChange={(e) => setSeedAmount(Number(e.target.value))}
                className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-white font-mono outline-none"
              />
            </div>
          </div>
          <div className="text-[11px] text-slate-400">
            Last Triggered: <span className="text-slate-200 font-bold">{data.jackpot.lastWinnerName}</span>{" "}
            ({formatNaira(data.jackpot.lastWinnerAmount)})
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={savingId === "JACKPOT_SAVE"}
              onClick={() =>
                void postSettings(
                  { jackpot: { contributionPct, seedAmount } },
                  "JACKPOT_SAVE",
                  "Jackpot contribution & seed updated."
                )
              }
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-black text-xs cursor-pointer"
            >
              Save Jackpot Config
            </button>
            <div className="flex items-center gap-1.5 flex-1 min-w-[200px]">
              <input
                type="text"
                value={winnerName}
                onChange={(e) => setWinnerName(e.target.value)}
                placeholder="Winner alias"
                className="flex-1 bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-xs text-white outline-none"
              />
              <button
                type="button"
                disabled={savingId === "JACKPOT_RESET"}
                onClick={() =>
                  void postSettings(
                    { jackpot: { action: "TRIGGER_RESET", winnerName, seedAmount } },
                    "JACKPOT_RESET",
                    "Jackpot pool triggered & reset to seed value."
                  )
                }
                className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs flex items-center gap-1 whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Trigger &amp; Reset
              </button>
            </div>
          </div>
        </div>

        <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-black text-white flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-sky-400" />
            Marquee Ticker &amp; Promo Banner
          </h3>
          <div>
            <label className="block text-[11px] font-bold text-slate-400 mb-1">
              Live Marquee Text
            </label>
            <textarea
              rows={2}
              value={marqueeText}
              onChange={(e) => setMarqueeText(e.target.value)}
              className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-xs text-white outline-none resize-none"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              value={promoTitle}
              onChange={(e) => setPromoTitle(e.target.value)}
              placeholder="Promo headline"
              className="bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-xs text-white outline-none"
            />
            <input
              type="text"
              value={promoCtaLabel}
              onChange={(e) => setPromoCtaLabel(e.target.value)}
              placeholder="CTA label"
              className="bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-xs text-white outline-none"
            />
          </div>
          <input
            type="text"
            value={promoSubtitle}
            onChange={(e) => setPromoSubtitle(e.target.value)}
            placeholder="Promo subtitle"
            className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-xs text-white outline-none"
          />
          <div className="flex items-center justify-between pt-1">
            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={promoActive}
                onChange={(e) => setPromoActive(e.target.checked)}
                className="accent-yellow-400"
              />
              Show promo modal / highlight
            </label>
            <button
              type="button"
              disabled={savingId === "PROMO_SAVE"}
              onClick={() =>
                void postSettings(
                  {
                    marqueeText,
                    promoBanner: {
                      title: promoTitle,
                      subtitle: promoSubtitle,
                      ctaLabel: promoCtaLabel,
                      active: promoActive,
                    },
                  },
                  "PROMO_SAVE",
                  "Marquee ticker and promo banner updated."
                )
              }
              className="px-4 py-2 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-xs cursor-pointer"
            >
              Publish Announcements
            </button>
          </div>
        </div>
      </div>

      {/* MANUAL WALLET ADJUSTMENT & RISK ALERTS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <form
          onSubmit={handleAdjustWallet}
          className="bg-[#0F172A] border border-white/10 rounded-2xl p-5 space-y-3"
        >
          <h3 className="text-sm font-black text-white flex items-center gap-2">
            <Wallet className="w-4 h-4 text-emerald-400" />
            Manual Player Wallet Adjustment (Audited)
          </h3>
          <div>
            <label className="block text-[11px] font-bold text-slate-400 mb-1">Player Account</label>
            <select
              value={adjustUserId}
              onChange={(e) => setAdjustUserId(e.target.value)}
              className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-xs text-white outline-none"
            >
              {data.players.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.fullName} ({p.email}) — {formatNaira(p.wallet.mainBalance)}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold text-slate-400 mb-1">
                Delta NGN (+/-)
              </label>
              <input
                type="number"
                value={adjustDelta}
                onChange={(e) => setAdjustDelta(e.target.value)}
                placeholder="e.g. 5000 or -2000"
                className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-xs text-white font-mono outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-400 mb-1">Audit Reason</label>
              <input
                type="text"
                value={adjustReason}
                onChange={(e) => setAdjustReason(e.target.value)}
                className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-xs text-white outline-none"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={adjusting}
            className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-black text-xs cursor-pointer"
          >
            {adjusting ? "Posting Ledger Entry..." : "Apply Audited Adjustment"}
          </button>
        </form>

        <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-black text-white flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-rose-400" />
            Player Risk Monitor ({data.riskAlerts.length})
          </h3>
          <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
            {data.riskAlerts.length === 0 ? (
              <div className="text-xs text-slate-400 py-6 text-center">
                No suspicious patterns or high-payout alerts flagged yet.
              </div>
            ) : (
              data.riskAlerts.map((alert) => (
                <div
                  key={alert.id}
                  className="bg-[#0A1128] border border-rose-500/25 rounded-xl p-3 flex items-start justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-white flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      {alert.playerName} · {alert.gameTitle}
                    </div>
                    <div className="text-[11px] text-slate-300 mt-0.5">{alert.detail}</div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-black shrink-0 ${
                      alert.severity === "HIGH"
                        ? "bg-rose-500/20 text-rose-300"
                        : "bg-amber-500/20 text-amber-300"
                    }`}
                  >
                    {alert.severity}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* RECENT ADMIN LOGS */}
      <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-5 space-y-3">
        <h3 className="text-sm font-black text-white">Casino Hub Admin Action Log</h3>
        <div className="max-h-60 overflow-y-auto space-y-1.5 text-xs pr-1">
          {data.adminLogs.length === 0 ? (
            <div className="text-slate-400 py-4 text-center">No admin changes recorded yet.</div>
          ) : (
            data.adminLogs.slice(0, 30).map((log) => (
              <div
                key={log.id}
                className="bg-[#0A1128] border border-white/5 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <span className="font-black text-yellow-400 mr-2">{log.action}</span>
                  <span className="text-white font-semibold mr-2">{log.target}</span>
                  <span className="text-slate-400">{log.detail}</span>
                </div>
                <span className="text-[10px] text-slate-500 font-mono whitespace-nowrap">
                  {log.actor} · {new Date(log.createdAt).toLocaleString()}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
