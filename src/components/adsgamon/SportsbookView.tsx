import React, { useEffect, useMemo, useState } from "react";
import {
  Lock,
  TrendingUp,
  TrendingDown,
  Tv,
  Search,
  Trophy,
  Gamepad2,
  Timer,
  Flame,
  Edit3,
  RotateCcw,
  CheckCircle2,
  Sparkles,
  ChevronRight,
  RefreshCw,
} from "lucide-react";
import {
  AdSGamOnMatch,
  AdSGamOnTransaction,
  BetSlipLeg,
  BetTicket,
  InstantGameRound,
  JackpotPool,
  PlayerVertical,
  VirtualRoundState,
  formatNaira,
} from "./types";

interface SportsbookViewProps {
  vertical: PlayerVertical;
  onChangeVertical: (v: PlayerVertical) => void;
  matches: AdSGamOnMatch[];
  selectedLegs: BetSlipLeg[];
  onToggleSelection: (leg: BetSlipLeg) => void;
  onSyncMatches: () => Promise<void>;
  syncingMatches: boolean;
  onWatchLiveStream: () => void;
  virtuals: VirtualRoundState;
  onPlayVirtualBet: (matchId: string, pick: string, odds: number, stake: number) => Promise<void>;
  instantGamesHistory: InstantGameRound[];
  onPlayCrash: (stake: number, autoCashout: number) => Promise<{ crashPoint: number; won: boolean; payout: number } | null>;
  onPlaySpin: (stake: number, pickColor: string) => Promise<InstantGameRound | null>;
  onPlayPenalty: (stake: number, zone: string) => Promise<InstantGameRound | null>;
  jackpotPools: JackpotPool[];
  jackpotEntries: { id: string; poolName: string; entryFee: number; picksCount: number; status: string; createdAt: string }[];
  onSubmitJackpot: (poolId: string, picks: Record<string, "1" | "X" | "2">) => Promise<void>;
  bets: BetTicket[];
  transactions: AdSGamOnTransaction[];
  onCashoutBet: (betId: string, fraction: number) => Promise<void>;
  onRebetTicket: (ticket: BetTicket) => void;
  onStartEditTicket: (ticket: BetTicket) => void;
}

const SPORTS_LIST = [
  "All Sports",
  "Football",
  "Basketball",
  "Tennis",
  "Table Tennis",
  "eFootball",
  "Ice Hockey",
  "Cricket",
];

export const SportsbookView: React.FC<SportsbookViewProps> = ({
  vertical,
  onChangeVertical,
  matches,
  selectedLegs,
  onToggleSelection,
  onSyncMatches,
  syncingMatches,
  onWatchLiveStream,
  virtuals,
  onPlayVirtualBet,
  instantGamesHistory,
  onPlayCrash,
  onPlaySpin,
  onPlayPenalty,
  jackpotPools,
  jackpotEntries,
  onSubmitJackpot,
  bets,
  transactions,
  onCashoutBet,
  onRebetTicket,
  onStartEditTicket,
}) => {
  const [sportFilter, setSportFilter] = useState("All Sports");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "LIVE" | "UPCOMING">("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedMatchId, setExpandedMatchId] = useState<string | null>(null);
  const [marketCategory, setMarketCategory] = useState<"ALL" | "MAIN" | "GOALS" | "PROPS">("ALL");

  // Virtual countdown tick
  const [virtualCountdown, setVirtualCountdown] = useState(virtuals.secondsRemaining);
  const [virtualStake, setVirtualStake] = useState(500);
  useEffect(() => {
    setVirtualCountdown(virtuals.secondsRemaining);
    const id = setInterval(() => {
      setVirtualCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [virtuals.roundNumber, virtuals.secondsRemaining]);

  // Crash / Spin / Penalty state
  const [crashStake, setCrashStake] = useState(500);
  const [crashTarget, setCrashTarget] = useState(2.0);
  const [crashDisplayMult, setCrashDisplayMult] = useState<number | null>(null);
  const [crashResultText, setCrashResultText] = useState<string>("");
  const [spinStake, setSpinStake] = useState(200);
  const [penaltyStake, setPenaltyStake] = useState(300);

  // Jackpot state
  const [activePoolIdx, setActivePoolIdx] = useState(0);
  const [jackpotPicks, setJackpotPicks] = useState<Record<string, "1" | "X" | "2">>({});

  // My Bets filter
  const [myBetsTab, setMyBetsTab] = useState<"OPEN" | "SETTLED" | "LEDGER">("OPEN");

  const filteredMatches = useMemo(() => {
    return matches.filter((m) => {
      if (sportFilter !== "All Sports" && m.sport !== sportFilter) return false;
      if (statusFilter !== "ALL" && m.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (
          !m.homeTeam.toLowerCase().includes(q) &&
          !m.awayTeam.toLowerCase().includes(q) &&
          !m.league.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [matches, sportFilter, statusFilter, searchQuery]);

  const isLegSelected = (matchId: string, marketKey: string, selectionKey: string) =>
    selectedLegs.some(
      (l) => l.matchId === matchId && l.marketKey === marketKey && l.selectionKey === selectionKey
    );

  const leaguesSummary = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const m of matches) {
      counts[m.league] = (counts[m.league] || 0) + 1;
    }
    return Object.entries(counts).slice(0, 8);
  }, [matches]);

  const activePool = jackpotPools[activePoolIdx] || jackpotPools[0];

  const handleLaunchCrash = async () => {
    setCrashResultText("");
    setCrashDisplayMult(1.0);
    const res = await onPlayCrash(crashStake, crashTarget);
    if (!res) {
      setCrashDisplayMult(null);
      return;
    }
    setCrashDisplayMult(res.crashPoint);
    setCrashResultText(
      res.won
        ? `Cashed out at ${crashTarget.toFixed(2)}x! Won ${formatNaira(res.payout)} (Crash @ ${res.crashPoint}x)`
        : `Flew away at ${res.crashPoint}x before ${crashTarget.toFixed(2)}x target.`
    );
  };

  return (
    <div className="space-y-4">
      {/* VERTICAL GAME HUB NAVIGATION */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0F172A] border border-blue-900/60 p-2 rounded-xl">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "SPORTSBOOK", label: "Sportsbook", icon: Flame },
            { id: "VIRTUALS", label: "Virtual Sports", icon: Timer },
            { id: "INSTANT_GAMES", label: "Crash & Games", icon: Gamepad2 },
            { id: "JACKPOT", label: "Super Jackpot", icon: Trophy },
            { id: "MY_BETS", label: `My Bets (${bets.length})`, icon: CheckCircle2 },
          ].map((item) => {
            const Icon = item.icon;
            const active = vertical === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeVertical(item.id as PlayerVertical)}
                className={`px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? "bg-[#FACC15] text-[#0A1128]"
                    : "text-slate-300 hover:bg-white/5 hover:text-white"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onWatchLiveStream}
            className="px-3 py-1.5 bg-[#1E3A8A] hover:bg-blue-700 text-white text-xs font-bold rounded-lg flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Tv className="w-3.5 h-3.5 text-[#FACC15]" />
            Live Stream Hook
          </button>
          <button
            type="button"
            disabled={syncingMatches}
            onClick={onSyncMatches}
            className="px-3 py-1.5 bg-[#070C1D] hover:bg-white/10 border border-blue-900/60 text-slate-200 text-xs font-semibold rounded-lg flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#FACC15] ${syncingMatches ? "animate-spin" : ""}`} />
            Sync Odds
          </button>
        </div>
      </div>

      {/* ---------------- VERTICAL 1: LIVE IN-PLAY & PRE-MATCH SPORTSBOOK ---------------- */}
      {vertical === "SPORTSBOOK" && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          {/* LEFT SIDEBAR: SPORTS & QUICK LEAGUE FILTERS */}
          <aside className="xl:col-span-3 bg-[#0A1128] border border-blue-900/60 rounded-xl p-3 space-y-4">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search team or league..."
                className="w-full bg-[#070C1D] border border-blue-900/60 rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#FACC15]"
              />
            </div>

            <div className="space-y-1">
              <div className="text-xs font-bold text-[#FACC15] px-2 pb-1">Sports Verticals</div>
              <div className="flex xl:flex-col overflow-x-auto gap-1 pb-1 xl:pb-0">
                {SPORTS_LIST.map((sp) => {
                  const count = sp === "All Sports" ? matches.length : matches.filter((m) => m.sport === sp).length;
                  const active = sportFilter === sp;
                  return (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => setSportFilter(sp)}
                      className={`px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-between gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        active
                          ? "bg-[#1E3A8A] text-[#FACC15]"
                          : "text-slate-300 hover:bg-white/5 hover:text-white"
                      }`}
                    >
                      <span>{sp}</span>
                      <span className="font-mono tabular-nums text-[11px] opacity-80">{count}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="hidden xl:block space-y-1.5 border-t border-blue-900/50 pt-3">
              <div className="text-xs font-bold text-slate-300 px-2">Top Competitions</div>
              {leaguesSummary.map(([league, cnt]) => (
                <button
                  key={league}
                  type="button"
                  onClick={() => setSearchQuery(league)}
                  className="w-full px-2 py-1.5 rounded hover:bg-white/5 text-left text-xs text-slate-300 flex items-center justify-between cursor-pointer"
                >
                  <span className="truncate">{league}</span>
                  <span className="font-mono text-[11px] text-[#FACC15]">{cnt}</span>
                </button>
              ))}
            </div>
          </aside>

          {/* CENTER MATRIX: LIVE IN-PLAY + PRE-MATCH ODDS */}
          <div className="xl:col-span-9 space-y-3">
            {/* IN-PLAY / PRE-MATCH FILTER STRIP */}
            <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0A1128] border border-blue-900/60 px-3 py-2.5 rounded-xl">
              <div className="flex items-center gap-1.5">
                {[
                  { id: "ALL", label: `All Events (${matches.length})` },
                  { id: "LIVE", label: `Live In-Play (${matches.filter((m) => m.status === "LIVE").length})` },
                  { id: "UPCOMING", label: `Pre-Match (${matches.filter((m) => m.status === "UPCOMING").length})` },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStatusFilter(f.id as "ALL" | "LIVE" | "UPCOMING")}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      statusFilter === f.id
                        ? "bg-[#FACC15] text-[#0A1128]"
                        : "bg-[#0F172A] text-slate-300 hover:text-white"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <div className="text-[11px] text-slate-400">
                ESPN · Sportmonks · TheOddsAPI Live Feed
              </div>
            </div>

            {/* ODDS MATRIX LIST */}
            {filteredMatches.length === 0 ? (
              <div className="bg-[#0A1128] border border-blue-900/60 rounded-xl p-10 text-center space-y-2">
                <p className="text-sm font-bold text-white">No fixtures match your filter</p>
                <button
                  type="button"
                  onClick={() => {
                    setSportFilter("All Sports");
                    setStatusFilter("ALL");
                    setSearchQuery("");
                  }}
                  className="px-4 py-2 bg-[#FACC15] text-[#0A1128] font-bold text-xs rounded-lg cursor-pointer"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredMatches.map((match) => {
                  const m1x2 = match.markets.find((mk) => mk.marketKey === "1X2");
                  const mOu25 = match.markets.find((mk) => mk.marketKey === "OU_2.5");
                  const isExpanded = expandedMatchId === match.id;

                  return (
                    <div
                      key={match.id}
                      className="bg-[#0A1128] border border-blue-900/60 rounded-xl overflow-hidden transition-colors hover:border-[#FACC15]/50"
                    >
                      <div className="p-3 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        {/* MATCH HEADER & SCORE */}
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                            <span className={match.status === "LIVE" ? "text-red-400 font-bold" : "text-slate-300"}>
                              {match.status === "LIVE" ? `LIVE ${match.minute}'` : "Upcoming"}
                            </span>
                            <span>·</span>
                            <span className="truncate">{match.sport} / {match.league}</span>
                            {match.isBoosted && (
                              <>
                                <span>·</span>
                                <span className="text-[#FACC15] font-bold">Odds Boosted</span>
                              </>
                            )}
                            {match.isSuspended && (
                              <>
                                <span>·</span>
                                <span className="text-amber-400 font-bold flex items-center gap-1">
                                  <Lock className="w-3 h-3" /> Market Suspended
                                </span>
                              </>
                            )}
                          </div>

                          <div className="flex items-center justify-between gap-4">
                            <div className="min-w-0 space-y-0.5">
                              <div className="text-sm font-bold text-white truncate">{match.homeTeam}</div>
                              <div className="text-sm font-bold text-slate-200 truncate">{match.awayTeam}</div>
                            </div>
                            <div className="font-mono tabular-nums text-right shrink-0 pr-2">
                              <div className="text-sm font-black text-[#FACC15]">
                                {match.status === "LIVE" || match.status === "FINISHED" ? match.homeScore : "-"}
                              </div>
                              <div className="text-sm font-black text-[#FACC15]">
                                {match.status === "LIVE" || match.status === "FINISHED" ? match.awayScore : "-"}
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* PRIMARY QUICK ODDS BUTTONS (1 X 2 + O/U 2.5) */}
                        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
                          <div className="grid grid-cols-3 gap-1.5 min-w-[205px]">
                            {(m1x2?.selections || []).map((sel) => {
                              const picked = isLegSelected(match.id, "1X2", sel.key);
                              const locked = match.isSuspended || m1x2?.suspended;
                              return (
                                <button
                                  key={sel.key}
                                  type="button"
                                  disabled={locked}
                                  onClick={() =>
                                    onToggleSelection({
                                      matchId: match.id,
                                      matchName: `${match.homeTeam} vs ${match.awayTeam}`,
                                      league: match.league,
                                      marketKey: "1X2",
                                      selectionKey: sel.key,
                                      selectionName: `${sel.label} (1X2)`,
                                      odds: sel.odds,
                                      isBanker: false,
                                    })
                                  }
                                  className={`min-h-[44px] px-2.5 py-1.5 rounded-lg border text-center transition-all cursor-pointer disabled:opacity-50 ${
                                    picked
                                      ? "bg-[#FACC15] text-[#0A1128] border-[#FACC15] font-black"
                                      : "bg-[#0F172A] hover:bg-[#1E3A8A] border-blue-900/60 text-white"
                                  }`}
                                >
                                  <div className={`text-[10px] ${picked ? "text-[#0A1128]/80" : "text-slate-400"}`}>
                                    {sel.shortLabel}
                                  </div>
                                  <div className="font-mono tabular-nums text-xs font-bold flex items-center justify-center gap-0.5">
                                    {locked ? (
                                      <Lock className="w-3 h-3 text-amber-400" />
                                    ) : (
                                      <>
                                        <span>{sel.odds.toFixed(2)}</span>
                                        {sel.trend === "up" && !picked && (
                                          <TrendingUp className="w-3 h-3 text-emerald-400" />
                                        )}
                                        {sel.trend === "down" && !picked && (
                                          <TrendingDown className="w-3 h-3 text-red-400" />
                                        )}
                                      </>
                                    )}
                                  </div>
                                </button>
                              );
                            })}
                          </div>

                          {/* OVER / UNDER 2.5 QUICK PAIR */}
                          {mOu25 && (
                            <div className="grid grid-cols-2 gap-1.5 min-w-[130px]">
                              {mOu25.selections.map((sel) => {
                                const picked = isLegSelected(match.id, "OU_2.5", sel.key);
                                const locked = match.isSuspended || mOu25.suspended;
                                return (
                                  <button
                                    key={sel.key}
                                    type="button"
                                    disabled={locked}
                                    onClick={() =>
                                      onToggleSelection({
                                        matchId: match.id,
                                        matchName: `${match.homeTeam} vs ${match.awayTeam}`,
                                        league: match.league,
                                        marketKey: "OU_2.5",
                                        selectionKey: sel.key,
                                        selectionName: sel.label,
                                        odds: sel.odds,
                                        isBanker: false,
                                      })
                                    }
                                    className={`min-h-[44px] px-2 py-1.5 rounded-lg border text-center transition-all cursor-pointer disabled:opacity-50 ${
                                      picked
                                        ? "bg-[#FACC15] text-[#0A1128] border-[#FACC15] font-black"
                                        : "bg-[#0F172A] hover:bg-[#1E3A8A] border-blue-900/60 text-white"
                                    }`}
                                  >
                                    <div className={`text-[10px] ${picked ? "text-[#0A1128]/80" : "text-slate-400"}`}>
                                      {sel.shortLabel}
                                    </div>
                                    <div className="font-mono tabular-nums text-xs font-bold">
                                      {locked ? <Lock className="w-3 h-3 mx-auto text-amber-400" /> : sel.odds.toFixed(2)}
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          <button
                            type="button"
                            onClick={() => setExpandedMatchId(isExpanded ? null : match.id)}
                            className={`min-h-[44px] px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer ${
                              isExpanded
                                ? "bg-[#1E3A8A] border-[#FACC15] text-[#FACC15]"
                                : "bg-[#0F172A] border-blue-900/60 text-slate-200 hover:border-blue-500"
                            }`}
                          >
                            <span>+{match.markets.length}</span>
                            <ChevronRight className={`w-3.5 h-3.5 transition-transform ${isExpanded ? "rotate-90" : ""}`} />
                          </button>
                        </div>
                      </div>

                      {/* EXPANDED PRO MARKETS DRAWER */}
                      {isExpanded && (
                        <div className="bg-[#070C1D] border-t border-blue-900/60 p-4 space-y-4">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap gap-1.5 text-xs">
                              {[
                                { id: "ALL", label: "All Markets" },
                                { id: "MAIN", label: "1X2 · DC · DNB · Handicap" },
                                { id: "GOALS", label: "O/U 0.5–5.5 · GG/NG · Correct Score" },
                                { id: "PROPS", label: "HT/FT · Scorers · Corners · Cards" },
                              ].map((cat) => (
                                <button
                                  key={cat.id}
                                  type="button"
                                  onClick={() => setMarketCategory(cat.id as "ALL" | "MAIN" | "GOALS" | "PROPS")}
                                  className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                                    marketCategory === cat.id
                                      ? "bg-[#FACC15] text-[#0A1128]"
                                      : "bg-[#0F172A] text-slate-300 hover:text-white"
                                  }`}
                                >
                                  {cat.label}
                                </button>
                              ))}
                            </div>
                            <button
                              type="button"
                              onClick={onWatchLiveStream}
                              className="text-xs font-bold text-[#FACC15] hover:underline flex items-center gap-1 cursor-pointer"
                            >
                              <Tv className="w-3.5 h-3.5" /> Open Live Match Stream
                            </button>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {match.markets
                              .filter((mk) => {
                                if (marketCategory === "ALL") return true;
                                if (marketCategory === "MAIN") return ["1X2", "DC", "DNB", "HANDICAP"].includes(mk.marketKey);
                                if (marketCategory === "GOALS") return mk.marketKey.startsWith("OU_") || ["GG_NG", "CORRECT_SCORE"].includes(mk.marketKey);
                                return ["HT_FT", "SCORER", "CORNERS", "CARDS"].includes(mk.marketKey);
                              })
                              .map((mk) => (
                                <div
                                  key={mk.marketKey}
                                  className="bg-[#0F172A] border border-blue-900/50 rounded-lg p-3 space-y-2"
                                >
                                  <div className="flex justify-between items-center text-xs font-bold text-slate-200">
                                    <span>{mk.label}</span>
                                    {(match.isSuspended || mk.suspended) && (
                                      <span className="text-amber-400 flex items-center gap-1">
                                        <Lock className="w-3 h-3" /> Locked
                                      </span>
                                    )}
                                  </div>
                                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                                    {mk.selections.map((sel) => {
                                      const picked = isLegSelected(match.id, mk.marketKey, sel.key);
                                      const locked = match.isSuspended || mk.suspended;
                                      return (
                                        <button
                                          key={sel.key}
                                          type="button"
                                          disabled={locked}
                                          onClick={() =>
                                            onToggleSelection({
                                              matchId: match.id,
                                              matchName: `${match.homeTeam} vs ${match.awayTeam}`,
                                              league: match.league,
                                              marketKey: mk.marketKey,
                                              selectionKey: sel.key,
                                              selectionName: `${sel.label} (${mk.marketKey})`,
                                              odds: sel.odds,
                                              isBanker: false,
                                            })
                                          }
                                          className={`px-2.5 py-2 rounded-md border text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:opacity-50 ${
                                            picked
                                              ? "bg-[#FACC15] text-[#0A1128] border-[#FACC15] font-black"
                                              : "bg-[#070C1D] hover:bg-[#1E3A8A] border-blue-900/60 text-slate-200"
                                          }`}
                                        >
                                          <span className="truncate">{sel.shortLabel}</span>
                                          <span className="font-mono tabular-nums font-bold shrink-0">
                                            {locked ? "🔒" : sel.odds.toFixed(2)}
                                          </span>
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ---------------- VERTICAL 2: VIRTUAL SPORTS ENGINE ---------------- */}
      {vertical === "VIRTUALS" && (
        <div className="space-y-4">
          <div className="bg-[#0A1128] border border-blue-900/60 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-lg font-extrabold text-[#FACC15]">
                Virtual Football & SRL Instant Engine · Round #{virtuals.roundNumber}
              </h3>
              <p className="text-xs text-slate-300">
                3-minute scheduled rounds with instant RNG match settlement into Main Cash Balance.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="bg-[#0F172A] border border-[#FACC15]/50 px-4 py-2 rounded-xl text-center">
                <div className="text-[10px] text-slate-400">Next Kickoff</div>
                <div className="font-mono tabular-nums text-lg font-black text-[#FACC15]">
                  {Math.floor(virtualCountdown / 60)}:{String(virtualCountdown % 60).padStart(2, "0")}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-slate-300">Stake ₦</span>
                <input
                  type="number"
                  min={50}
                  value={virtualStake}
                  onChange={(e) => setVirtualStake(Math.max(50, Number(e.target.value)))}
                  className="w-24 bg-[#070C1D] border border-blue-900/60 rounded-lg px-2.5 py-2 text-xs font-mono font-bold text-white"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {virtuals.matches.map((vm) => (
              <div
                key={vm.id}
                className="bg-[#0A1128] border border-blue-900/60 rounded-xl p-4 space-y-3"
              >
                <div className="flex justify-between items-center text-xs text-slate-400">
                  <span>{vm.league}</span>
                  <span className="font-mono text-[#FACC15]">Instant Settlement</span>
                </div>
                <div className="text-sm font-bold text-white">
                  {vm.homeTeam} vs {vm.awayTeam}
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {[
                    { code: "1", label: "1", odds: vm.odds1 },
                    { code: "X", label: "X", odds: vm.oddsX },
                    { code: "2", label: "2", odds: vm.odds2 },
                    { code: "OV2.5", label: "Ov2.5", odds: vm.oddsOv25 },
                    { code: "GG", label: "GG", odds: vm.oddsGG },
                  ].map((opt) => (
                    <button
                      key={opt.code}
                      type="button"
                      onClick={() => onPlayVirtualBet(vm.id, opt.code, opt.odds, virtualStake)}
                      className="py-2 px-1 bg-[#0F172A] hover:bg-[#FACC15] hover:text-[#0A1128] border border-blue-900/60 rounded-lg text-center transition-colors cursor-pointer group"
                    >
                      <div className="text-[10px] text-slate-400 group-hover:text-[#0A1128]/80">{opt.label}</div>
                      <div className="font-mono tabular-nums text-xs font-bold">{opt.odds.toFixed(2)}</div>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {virtuals.lastResults.length > 0 && (
            <div className="bg-[#0A1128] border border-blue-900/60 rounded-xl p-4 space-y-2">
              <div className="text-xs font-bold text-[#FACC15]">Previous Virtual Round Results</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                {virtuals.lastResults.map((r) => (
                  <div key={r.id} className="bg-[#0F172A] border border-blue-900/40 rounded-lg p-2.5 text-xs flex justify-between items-center">
                    <span className="truncate text-slate-200">{r.homeTeam} vs {r.awayTeam}</span>
                    <span className="font-mono font-bold text-emerald-400 shrink-0 ml-2">
                      {r.homeScore} - {r.awayScore}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ---------------- VERTICAL 3: CRASH & INSTANT GAMES HUB ---------------- */}
      {vertical === "INSTANT_GAMES" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* 1. AVIATOR CRASH */}
            <div className="bg-[#0A1128] border border-blue-900/60 rounded-xl p-4 space-y-4 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <h4 className="text-base font-extrabold text-[#FACC15]">Aviator Multiplier Crash</h4>
                  <span className="text-[11px] font-mono text-emerald-400">Provably Fair SHA-256</span>
                </div>
                <div className="h-32 bg-[#070C1D] border border-blue-900/60 rounded-xl flex flex-col items-center justify-center p-4 text-center">
                  <div className="font-mono tabular-nums text-3xl font-black text-[#FACC15]">
                    {crashDisplayMult !== null ? `${crashDisplayMult.toFixed(2)}x` : "READY"}
                  </div>
                  <p className="text-xs text-slate-300 mt-1">
                    {crashResultText || "Set stake & auto-cashout multiplier to launch"}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <label className="text-slate-400 block mb-1">Stake (₦)</label>
                    <input
                      type="number"
                      min={50}
                      value={crashStake}
                      onChange={(e) => setCrashStake(Math.max(50, Number(e.target.value)))}
                      className="w-full bg-[#070C1D] border border-blue-900/60 rounded-lg px-3 py-2 font-mono font-bold text-white"
                    />
                  </div>
                  <div>
                    <label className="text-slate-400 block mb-1">Auto-Cashout (x)</label>
                    <input
                      type="number"
                      step={0.1}
                      min={1.05}
                      value={crashTarget}
                      onChange={(e) => setCrashTarget(Math.max(1.05, Number(e.target.value)))}
                      className="w-full bg-[#070C1D] border border-blue-900/60 rounded-lg px-3 py-2 font-mono font-bold text-white"
                    />
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleLaunchCrash}
                className="w-full py-2.5 bg-[#FACC15] hover:bg-[#EAB308] text-[#0A1128] font-black text-xs rounded-xl cursor-pointer"
              >
                Launch Round ({formatNaira(crashStake)} → {crashTarget.toFixed(2)}x)
              </button>
            </div>

            {/* 2. COLOR & NUMBER SPIN */}
            <div className="bg-[#0A1128] border border-blue-900/60 rounded-xl p-4 space-y-4 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <h4 className="text-base font-extrabold text-white">AdS Color & Number Spin</h4>
                  <span className="text-[11px] font-mono text-[#FACC15]">Up to 8.0x</span>
                </div>
                <p className="text-xs text-slate-300">
                  Pick Championship Yellow (1.92x), Royal Blue (1.92x), or Gold #0 Jackpot (8.0x).
                </p>
                <div className="text-xs">
                  <label className="text-slate-400 block mb-1">Spin Stake (₦)</label>
                  <input
                    type="number"
                    min={50}
                    value={spinStake}
                    onChange={(e) => setSpinStake(Math.max(50, Number(e.target.value)))}
                    className="w-full bg-[#070C1D] border border-blue-900/60 rounded-lg px-3 py-2 font-mono font-bold text-white"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => onPlaySpin(spinStake, "YELLOW")}
                  className="py-2.5 bg-[#FACC15] text-[#0A1128] font-black text-xs rounded-xl cursor-pointer"
                >
                  Yellow 1.92x
                </button>
                <button
                  type="button"
                  onClick={() => onPlaySpin(spinStake, "BLUE")}
                  className="py-2.5 bg-[#1E3A8A] text-white font-black text-xs rounded-xl cursor-pointer"
                >
                  Blue 1.92x
                </button>
                <button
                  type="button"
                  onClick={() => onPlaySpin(spinStake, "GOLD")}
                  className="py-2.5 bg-amber-500 text-[#0A1128] font-black text-xs rounded-xl cursor-pointer"
                >
                  Gold 8.0x
                </button>
              </div>
            </div>

            {/* 3. PENALTY SHOOTOUT */}
            <div className="bg-[#0A1128] border border-blue-900/60 rounded-xl p-4 space-y-4 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <h4 className="text-base font-extrabold text-white">Penalty Shootout 1.24x</h4>
                  <span className="text-[11px] font-mono text-emerald-400">80% Win Zone</span>
                </div>
                <p className="text-xs text-slate-300">
                  Choose where to strike against the AI keeper. Beat the dive to win instant cash.
                </p>
                <div className="text-xs">
                  <label className="text-slate-400 block mb-1">Kick Stake (₦)</label>
                  <input
                    type="number"
                    min={50}
                    value={penaltyStake}
                    onChange={(e) => setPenaltyStake(Math.max(50, Number(e.target.value)))}
                    className="w-full bg-[#070C1D] border border-blue-900/60 rounded-lg px-3 py-2 font-mono font-bold text-white"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                {[
                  { id: "TOP_LEFT", label: "Top Left" },
                  { id: "CENTER", label: "Top Center" },
                  { id: "TOP_RIGHT", label: "Top Right" },
                  { id: "BOTTOM_LEFT", label: "Low Left" },
                  { id: "BOTTOM_RIGHT", label: "Low Right" },
                ].map((z) => (
                  <button
                    key={z.id}
                    type="button"
                    onClick={() => onPlayPenalty(penaltyStake, z.id)}
                    className="py-2 px-2 bg-[#0F172A] hover:bg-[#FACC15] hover:text-[#0A1128] border border-blue-900/60 rounded-lg font-bold transition-colors cursor-pointer"
                  >
                    {z.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* PROVABLY FAIR HASH LOG */}
          <div className="bg-[#0A1128] border border-blue-900/60 rounded-xl p-4 space-y-3">
            <h4 className="text-sm font-bold text-[#FACC15]">Provably Fair Round Verification Ledger</h4>
            {instantGamesHistory.length === 0 ? (
              <p className="text-xs text-slate-400">Play any instant round above to inspect its SHA-256 verification hash.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-slate-400 border-b border-blue-900/60">
                    <tr>
                      <th className="py-2 pr-3">Game</th>
                      <th className="py-2 pr-3">Target</th>
                      <th className="py-2 pr-3">Outcome</th>
                      <th className="py-2 pr-3 text-right">Payout</th>
                      <th className="py-2">SHA-256 Seed Hash</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-blue-900/40 font-mono tabular-nums">
                    {instantGamesHistory.slice(0, 10).map((g) => (
                      <tr key={g.id}>
                        <td className="py-2 pr-3 font-sans font-semibold text-white">{g.game}</td>
                        <td className="py-2 pr-3 text-slate-300">{g.target}</td>
                        <td className={`py-2 pr-3 font-bold ${g.won ? "text-emerald-400" : "text-red-400"}`}>
                          {g.outcome}
                        </td>
                        <td className="py-2 pr-3 text-right font-bold text-[#FACC15]">
                          {formatNaira(g.payout)}
                        </td>
                        <td className="py-2 text-[11px] text-slate-400 truncate max-w-[220px]">
                          {g.provableHash}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ---------------- VERTICAL 4: SUPER JACKPOT & WEEKLY 1X2 POOLS ---------------- */}
      {vertical === "JACKPOT" && activePool && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {jackpotPools.map((p, idx) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setActivePoolIdx(idx);
                  setJackpotPicks({});
                }}
                className={`px-4 py-2.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                  activePoolIdx === idx
                    ? "bg-[#FACC15] text-[#0A1128] border-[#FACC15]"
                    : "bg-[#0A1128] text-slate-200 border-blue-900/60 hover:border-blue-500"
                }`}
              >
                {p.name} · {formatNaira(p.prizePool)}
              </button>
            ))}
          </div>

          <div className="bg-[#0A1128] border border-blue-900/60 rounded-xl p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-blue-900/50 pb-3">
              <div>
                <h3 className="text-lg font-extrabold text-[#FACC15]">{activePool.name}</h3>
                <p className="text-xs text-slate-300">
                  Prize: {formatNaira(activePool.prizePool)} · 11/12 Consolation: {formatNaira(activePool.consolation11)} · 10/12 Consolation: {formatNaira(activePool.consolation10)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const next: Record<string, "1" | "X" | "2"> = {};
                    const opts: ("1" | "X" | "2")[] = ["1", "X", "2"];
                    activePool.fixtures.forEach((f) => {
                      next[f.id] = opts[Math.floor(Math.random() * 3)];
                    });
                    setJackpotPicks(next);
                  }}
                  className="px-3 py-2 bg-[#1E3A8A] hover:bg-blue-700 text-white text-xs font-bold rounded-lg flex items-center gap-1 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#FACC15]" /> Auto-Pick All
                </button>
                <button
                  type="button"
                  onClick={() => onSubmitJackpot(activePool.id, jackpotPicks)}
                  className="px-4 py-2 bg-[#FACC15] hover:bg-[#EAB308] text-[#0A1128] text-xs font-black rounded-lg cursor-pointer"
                >
                  Submit Ticket ({formatNaira(activePool.entryFee)})
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {activePool.fixtures.map((f, idx) => {
                const chosen = jackpotPicks[f.id];
                return (
                  <div
                    key={f.id}
                    className="bg-[#0F172A] border border-blue-900/50 rounded-lg p-3 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] text-slate-400">
                        #{idx + 1} · {f.league}
                      </div>
                      <div className="text-xs font-bold text-white truncate">
                        {f.home} vs {f.away}
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-1 shrink-0">
                      {(["1", "X", "2"] as const).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setJackpotPicks((prev) => ({ ...prev, [f.id]: opt }))}
                          className={`w-10 py-1.5 rounded text-xs font-mono font-bold border cursor-pointer ${
                            chosen === opt
                              ? "bg-[#FACC15] text-[#0A1128] border-[#FACC15]"
                              : "bg-[#070C1D] text-slate-300 border-blue-900/60 hover:text-white"
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            {jackpotEntries.length > 0 && (
              <div className="border-t border-blue-900/50 pt-3 space-y-1.5">
                <div className="text-xs font-bold text-slate-300">Recent Pool Entries</div>
                {jackpotEntries.slice(0, 4).map((e) => (
                  <div key={e.id} className="text-xs flex justify-between text-slate-300 bg-[#0F172A] px-3 py-2 rounded-lg">
                    <span>{e.poolName} ({e.picksCount} picks)</span>
                    <span className="font-mono text-[#FACC15]">{formatNaira(e.entryFee)} · {e.status}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ---------------- VERTICAL 5: MY BETS & TRANSACTION LEDGER ---------------- */}
      {vertical === "MY_BETS" && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 bg-[#0A1128] border border-blue-900/60 p-2 rounded-xl w-fit">
            {[
              { id: "OPEN", label: `Open (${bets.filter((b) => ["OPEN", "PARTIAL_CASHOUT"].includes(b.status)).length})` },
              { id: "SETTLED", label: `Settled (${bets.filter((b) => !["OPEN", "PARTIAL_CASHOUT"].includes(b.status)).length})` },
              { id: "LEDGER", label: `Transaction Ledger (${transactions.length})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setMyBetsTab(t.id as "OPEN" | "SETTLED" | "LEDGER")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  myBetsTab === t.id ? "bg-[#FACC15] text-[#0A1128]" : "text-slate-300 hover:text-white"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {myBetsTab !== "LEDGER" ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {bets
                .filter((b) =>
                  myBetsTab === "OPEN"
                    ? ["OPEN", "PARTIAL_CASHOUT"].includes(b.status)
                    : !["OPEN", "PARTIAL_CASHOUT"].includes(b.status)
                )
                .map((ticket) => (
                  <div
                    key={ticket.id}
                    className="bg-[#0A1128] border border-blue-900/60 rounded-xl p-4 space-y-3"
                  >
                    <div className="flex justify-between items-center border-b border-blue-900/50 pb-2">
                      <div>
                        <span className="font-mono font-bold text-sm text-[#FACC15]">{ticket.ticketCode}</span>
                        <span className="text-xs text-slate-400 ml-2">
                          {ticket.mode} · {ticket.legs.length} legs
                        </span>
                      </div>
                      <span
                        className={`text-xs font-mono font-bold ${
                          ticket.status === "WON" || ticket.status === "CUT1_WON"
                            ? "text-emerald-400"
                            : ticket.status === "LOST"
                              ? "text-red-400"
                              : "text-[#FACC15]"
                        }`}
                      >
                        {ticket.status}
                      </span>
                    </div>

                    <div className="space-y-1.5 text-xs">
                      {ticket.legs.map((l, i) => (
                        <div key={i} className="flex justify-between items-center text-slate-200">
                          <span className="truncate pr-2">
                            {l.selectionName} — <span className="text-slate-400">{l.matchName}</span>
                          </span>
                          <span className="font-mono tabular-nums text-emerald-400 shrink-0">
                            {l.odds.toFixed(2)} ({l.status || "OPEN"})
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="bg-[#0F172A] rounded-lg p-2.5 flex justify-between items-center text-xs font-mono tabular-nums">
                      <div>
                        <div className="text-slate-400">Stake: {formatNaira(ticket.stake)}</div>
                        <div className="text-[#FACC15] font-bold">
                          Potential: {formatNaira(ticket.potentialPayout)}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-slate-400">Odds: {ticket.totalOdds}x</div>
                        {ticket.settledPayout > 0 && (
                          <div className="text-emerald-400 font-bold">
                            Paid: {formatNaira(ticket.settledPayout)}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onRebetTicket(ticket)}
                        className="px-3 py-1.5 bg-[#1E3A8A] hover:bg-blue-700 text-white text-xs font-bold rounded-lg flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Rebet
                      </button>
                      {ticket.status === "OPEN" && (
                        <button
                          type="button"
                          onClick={() => onStartEditTicket(ticket)}
                          className="px-3 py-1.5 bg-[#0F172A] hover:bg-white/10 border border-blue-900/60 text-white text-xs font-bold rounded-lg flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-[#FACC15]" /> Edit Bet
                        </button>
                      )}
                      {ticket.cashoutValue > 0 && (
                        <button
                          type="button"
                          onClick={() => onCashoutBet(ticket.id, 1)}
                          className="ml-auto px-3 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-[#0A1128] text-xs font-black rounded-lg cursor-pointer"
                        >
                          Cashout {formatNaira(ticket.cashoutValue)}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
            </div>
          ) : (
            <div className="bg-[#0A1128] border border-blue-900/60 rounded-xl p-4 overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="text-slate-400 border-b border-blue-900/60">
                  <tr>
                    <th className="py-2 pr-3">Reference</th>
                    <th className="py-2 pr-3">Type</th>
                    <th className="py-2 pr-3">Wallet</th>
                    <th className="py-2 pr-3">Gateway</th>
                    <th className="py-2 pr-3 text-right">Amount</th>
                    <th className="py-2 text-right">Balance After</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-blue-900/40 font-mono tabular-nums">
                  {transactions.map((tx) => (
                    <tr key={tx.id}>
                      <td className="py-2 pr-3 text-[#FACC15]">{tx.reference}</td>
                      <td className="py-2 pr-3 font-sans text-white">{tx.type}</td>
                      <td className="py-2 pr-3 text-slate-300">{tx.walletBucket}</td>
                      <td className="py-2 pr-3 text-slate-400">{tx.gateway}</td>
                      <td
                        className={`py-2 pr-3 text-right font-bold ${
                          tx.direction === "DEBIT" ? "text-red-400" : "text-emerald-400"
                        }`}
                      >
                        {tx.direction === "DEBIT" ? "-" : "+"}
                        {tx.walletBucket === "ADSCOIN" ? `${tx.amount} pts` : formatNaira(tx.amount)}
                      </td>
                      <td className="py-2 text-right text-slate-200">
                        {tx.walletBucket === "ADSCOIN" ? `${tx.balanceAfter} pts` : formatNaira(tx.balanceAfter)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
