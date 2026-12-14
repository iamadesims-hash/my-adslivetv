import React, { useMemo, useState } from "react";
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
  Crown,
  BarChart3,
} from "lucide-react";
import {
  AdSGamOnMatch,
  AdSGamOnTransaction,
  BetSlipLeg,
  BetTicket,
  JackpotPool,
  PlayerVertical,
  SportsbookProvidersStatus,
  formatNaira,
} from "./types";
import { MatchDetailModal } from "./MatchDetailModal";
import { VirtualSportsArena } from "../adsgamon-games/VirtualSportsArena";
import { CrashAndCasinoArena } from "../adsgamon-games/CrashAndCasinoArena";
import { CasinoLobbyHub } from "../adsgamon-casino/CasinoLobbyHub";

interface SportsbookViewProps {
  vertical: PlayerVertical;
  onChangeVertical: (v: PlayerVertical) => void;
  matches: AdSGamOnMatch[];
  selectedLegs: BetSlipLeg[];
  onToggleSelection: (leg: BetSlipLeg) => void;
  onSyncMatches: () => Promise<void>;
  syncingMatches: boolean;
  onWatchLiveStream: () => void;
  authToken?: string | null;
  onWalletUpdated: () => Promise<void> | void;
  onNotify: (type: "ok" | "err", msg: string) => void;
  jackpotPools: JackpotPool[];
  jackpotEntries: { id: string; poolName: string; entryFee: number; picksCount: number; status: string; createdAt: string }[];
  onSubmitJackpot: (poolId: string, picks: Record<string, "1" | "X" | "2">) => Promise<void>;
  bets: BetTicket[];
  transactions: AdSGamOnTransaction[];
  onCashoutBet: (betId: string, fraction: number) => Promise<void>;
  onRebetTicket: (ticket: BetTicket) => void;
  onStartEditTicket: (ticket: BetTicket) => void;
  providersStatus?: SportsbookProvidersStatus;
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
  authToken,
  onWalletUpdated,
  onNotify,
  jackpotPools,
  jackpotEntries,
  onSubmitJackpot,
  bets,
  transactions,
  onCashoutBet,
  onRebetTicket,
  onStartEditTicket,
  providersStatus,
}) => {
  const [sportFilter, setSportFilter] = useState("All Sports");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "LIVE" | "UPCOMING">("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedMatchId, setExpandedMatchId] = useState<string | null>(null);
  const [detailMatch, setDetailMatch] = useState<AdSGamOnMatch | null>(null);
  const [marketCategory, setMarketCategory] = useState<"ALL" | "MAIN" | "GOALS" | "PROPS">("ALL");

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

  return (
    <div className="space-y-4">
      {/* VERTICAL GAME HUB NAVIGATION */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0F172A] border border-blue-900/60 p-2 rounded-xl">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "SPORTSBOOK", label: "Sportsbook", icon: Flame },
            { id: "VIRTUALS", label: "Virtual Sports", icon: Timer },
            { id: "INSTANT_GAMES", label: "Crash & Games", icon: Gamepad2 },
            { id: "CASINO", label: "Live Casino (36)", icon: Crown },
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
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                {providersStatus ? (
                  [
                    providersStatus.espn,
                    providersStatus.sportmonks,
                    providersStatus.rapidapi,
                    providersStatus.oddsApi,
                    providersStatus.openligadb,
                  ].map((p, idx) => (
                    <React.Fragment key={p.label}>
                      {idx > 0 && <span aria-hidden="true">·</span>}
                      <span className={p.active ? "text-emerald-400 font-semibold" : "text-slate-500"}>
                        {p.label}
                        {p.count > 0 ? ` (${p.count})` : ""}
                      </span>
                    </React.Fragment>
                  ))
                ) : (
                  <span>ESPN · SportMonks · RapidAPI · TheOddsAPI Live Feed</span>
                )}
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
                  const primaryMarket =
                    match.markets.find((mk) => mk.marketKey === "1X2" || mk.marketKey === "MONEYLINE") ||
                    match.markets[0];
                  const secondaryMarket =
                    match.markets.find(
                      (mk) =>
                        mk.marketKey === "OU_2.5" ||
                        mk.marketKey === "TOTAL_POINTS" ||
                        mk.marketKey.startsWith("TOTAL_GOALS_") ||
                        mk.marketKey === "TOTAL_GAMES" ||
                        mk.marketKey === "TOTAL_RUNS"
                    ) || match.markets.find((mk) => mk.marketKey === "SPREAD");
                  const isExpanded = expandedMatchId === match.id;
                  const primaryCols =
                    primaryMarket?.selections?.length === 2 ? "grid-cols-2 min-w-[140px]" : "grid-cols-3 min-w-[205px]";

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
                              {match.status === "LIVE"
                                ? `LIVE ${match.statusDetail || `${match.minute}'`}`
                                : match.status === "FINISHED"
                                  ? "Full Time"
                                  : new Date(match.kickoffAt).toLocaleTimeString([], {
                                      hour: "2-digit",
                                      minute: "2-digit",
                                    })}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">
                              {match.sport} / {match.league}
                            </span>
                            {match.broadcastChannels && match.broadcastChannels.length > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-blue-300 truncate max-w-[180px]">
                                  {match.broadcastChannels[0]}
                                </span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span className="text-slate-500">{match.provider}</span>
                            {match.isBoosted && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-[#FACC15] font-bold">Odds Boosted</span>
                              </>
                            )}
                            {match.isSuspended && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-amber-400 font-bold flex items-center gap-1">
                                  <Lock className="w-3 h-3" /> Market Suspended
                                </span>
                              </>
                            )}
                          </div>

                          <div
                            onClick={() => setDetailMatch(match)}
                            className="flex items-center justify-between gap-4 cursor-pointer group"
                            title="Open Match Detail, Stats, Lineups & All Markets"
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex items-center gap-2">
                                {match.homeLogo && (
                                  <img
                                    src={match.homeLogo}
                                    alt={match.homeTeam}
                                    referrerPolicy="no-referrer"
                                    onError={(e) => {
                                      e.currentTarget.style.display = "none";
                                    }}
                                    className="w-4 h-4 rounded-sm object-contain shrink-0"
                                  />
                                )}
                                <span className="text-sm font-bold text-white group-hover:text-[#FACC15] transition-colors truncate">
                                  {match.homeTeam}
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                {match.awayLogo && (
                                  <img
                                    src={match.awayLogo}
                                    alt={match.awayTeam}
                                    referrerPolicy="no-referrer"
                                    onError={(e) => {
                                      e.currentTarget.style.display = "none";
                                    }}
                                    className="w-4 h-4 rounded-sm object-contain shrink-0"
                                  />
                                )}
                                <span className="text-sm font-bold text-slate-200 group-hover:text-[#FACC15] transition-colors truncate">
                                  {match.awayTeam}
                                </span>
                              </div>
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

                        {/* PRIMARY QUICK ODDS BUTTONS (SPORT-ACCURATE WINNER + TOTALS) */}
                        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
                          {primaryMarket && (
                            <div className={`grid gap-1.5 ${primaryCols}`}>
                              {primaryMarket.selections.map((sel) => {
                                const picked = isLegSelected(match.id, primaryMarket.marketKey, sel.key);
                                const locked = match.isSuspended || primaryMarket.suspended;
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
                                        marketKey: primaryMarket.marketKey,
                                        selectionKey: sel.key,
                                        selectionName: `${sel.label} (${primaryMarket.marketKey})`,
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
                          )}

                          {/* SECONDARY TOTALS / SPREAD QUICK PAIR */}
                          {secondaryMarket && (
                            <div className="grid grid-cols-2 gap-1.5 min-w-[138px]">
                              {secondaryMarket.selections.slice(0, 2).map((sel) => {
                                const picked = isLegSelected(match.id, secondaryMarket.marketKey, sel.key);
                                const locked = match.isSuspended || secondaryMarket.suspended;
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
                                        marketKey: secondaryMarket.marketKey,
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
                                    <div className={`text-[10px] truncate ${picked ? "text-[#0A1128]/80" : "text-slate-400"}`}>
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
                            onClick={() => setDetailMatch(match)}
                            title="Open Match Detail, Lineups, Stats & Bookmaker Odds"
                            className="min-h-[44px] px-2.5 py-1.5 rounded-lg border bg-[#0F172A] hover:bg-[#1E3A8A] border-blue-900/60 text-slate-200 hover:text-[#FACC15] text-xs font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer"
                          >
                            <BarChart3 className="w-3.5 h-3.5 text-[#FACC15]" />
                            <span className="hidden sm:inline">Detail</span>
                          </button>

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
                                { id: "MAIN", label: "Winner · Handicap · Halves" },
                                { id: "GOALS", label: "Totals · BTTS · Exact Scores" },
                                { id: "PROPS", label: "Props · Margins · Specials" },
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
                            <div className="flex items-center gap-3">
                              <button
                                type="button"
                                onClick={() => setDetailMatch(match)}
                                className="text-xs font-bold text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
                              >
                                <BarChart3 className="w-3.5 h-3.5" /> Full Match Detail &amp; Stats
                              </button>
                              <button
                                type="button"
                                onClick={onWatchLiveStream}
                                className="text-xs font-bold text-[#FACC15] hover:underline flex items-center gap-1 cursor-pointer"
                              >
                                <Tv className="w-3.5 h-3.5" /> Live Stream
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {match.markets
                              .filter((mk) => {
                                if (marketCategory === "ALL") return true;
                                if (marketCategory === "MAIN")
                                  return [
                                    "1X2",
                                    "MONEYLINE",
                                    "DC",
                                    "DNB",
                                    "HANDICAP",
                                    "SPREAD",
                                    "PUCK_LINE",
                                    "HANDICAP_SETS",
                                    "FIRST_HALF_1X2",
                                    "HALF_1_WINNER",
                                    "SET_1_WINNER",
                                    "PERIOD_1_WINNER",
                                  ].includes(mk.marketKey);
                                if (marketCategory === "GOALS")
                                  return (
                                    mk.marketKey.startsWith("OU_") ||
                                    mk.marketKey.startsWith("TOTAL_") ||
                                    ["GG_NG", "CORRECT_SCORE", "CORRECT_SET_SCORE", "ODD_EVEN_POINTS"].includes(mk.marketKey)
                                  );
                                return [
                                  "HT_FT",
                                  "SCORER",
                                  "CORNERS",
                                  "CARDS",
                                  "WIN_MARGIN",
                                  "HIGHEST_POWERPLAY",
                                  "TOP_BATSMAN_TEAM",
                                ].includes(mk.marketKey);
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
                                            {locked ? "Locked" : sel.odds.toFixed(2)}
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

      {detailMatch && (
        <MatchDetailModal
          match={detailMatch}
          selectedLegs={selectedLegs}
          onToggleSelection={onToggleSelection}
          onWatchLiveStream={onWatchLiveStream}
          onClose={() => setDetailMatch(null)}
        />
      )}

      {/* ---------------- VERTICAL 2: AI VIRTUAL SPORTS ARENA ---------------- */}
      {vertical === "VIRTUALS" && (
        <VirtualSportsArena
          authToken={authToken}
          onWalletUpdated={onWalletUpdated}
          onNotify={onNotify}
        />
      )}

      {/* ---------------- VERTICAL 3: AI CRASH & MONEY GAMES ARCADE ---------------- */}
      {vertical === "INSTANT_GAMES" && (
        <CrashAndCasinoArena
          authToken={authToken}
          onWalletUpdated={onWalletUpdated}
          onNotify={onNotify}
        />
      )}

      {/* ---------------- VERTICAL 3B: 36-GAME AI MULTIPLAYER CASINO ---------------- */}
      {vertical === "CASINO" && (
        <CasinoLobbyHub
          authToken={authToken}
          onWalletUpdated={onWalletUpdated}
          onNotify={onNotify}
        />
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
