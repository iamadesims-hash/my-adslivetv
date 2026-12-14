import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  X,
  RefreshCw,
  Tv,
  Lock,
  Search,
  MapPin,
  Users,
  Activity,
  ListOrdered,
  MessageSquareText,
  ExternalLink,
  Shield,
} from "lucide-react";
import { AdSGamOnMatch, BetSlipLeg } from "./types";

interface MatchDetailModalProps {
  match: AdSGamOnMatch;
  selectedLegs: BetSlipLeg[];
  onToggleSelection: (leg: BetSlipLeg) => void;
  onWatchLiveStream: () => void;
  onClose: () => void;
}

type DetailTab = "MARKETS" | "EVENTS" | "STATS" | "LINEUPS" | "COMMENTARY";

function TeamCrest({ name, logo }: { name: string; logo?: string }) {
  const [broken, setBroken] = useState(false);
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] || "")
    .join("")
    .toUpperCase();

  if (logo && !broken) {
    return (
      <img
        src={logo}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setBroken(true)}
        className="w-11 h-11 rounded-xl object-contain bg-white/5 p-1 border border-blue-900/60 shrink-0"
      />
    );
  }
  return (
    <div className="w-11 h-11 rounded-xl bg-[#1E3A8A]/70 border border-blue-800 flex items-center justify-center font-black text-xs text-[#FACC15] shrink-0">
      {initials || "TM"}
    </div>
  );
}

export const MatchDetailModal: React.FC<MatchDetailModalProps> = ({
  match,
  selectedLegs,
  onToggleSelection,
  onWatchLiveStream,
  onClose,
}) => {
  const [detail, setDetail] = useState<AdSGamOnMatch>(match);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<DetailTab>("MARKETS");
  const [marketSearch, setMarketSearch] = useState("");
  const [marketGroup, setMarketGroup] = useState<"ALL" | "MAIN" | "TOTALS" | "PROPS">("ALL");

  const loadDetail = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/adsgamon/matches/${encodeURIComponent(match.id)}`);
      if (res.ok) {
        const json = await res.json();
        if (json?.match) {
          setDetail(json.match);
        }
      }
    } catch {
      // keep existing match state
    } finally {
      setLoading(false);
    }
  }, [match.id]);

  useEffect(() => {
    setDetail(match);
    loadDetail();
    if (match.status === "LIVE") {
      const iv = setInterval(loadDetail, 15000);
      return () => clearInterval(iv);
    }
  }, [match, loadDetail]);

  const isLegSelected = (marketKey: string, selectionKey: string) =>
    selectedLegs.some(
      (l) => l.matchId === detail.id && l.marketKey === marketKey && l.selectionKey === selectionKey
    );

  const filteredMarkets = useMemo(() => {
    return (detail.markets || []).filter((mk) => {
      if (marketGroup === "MAIN") {
        if (
          ![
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
          ].includes(mk.marketKey)
        ) {
          return false;
        }
      } else if (marketGroup === "TOTALS") {
        if (
          !mk.marketKey.startsWith("OU_") &&
          !mk.marketKey.startsWith("TOTAL_") &&
          !["GG_NG", "CORRECT_SCORE", "CORRECT_SET_SCORE", "ODD_EVEN_POINTS"].includes(mk.marketKey)
        ) {
          return false;
        }
      } else if (marketGroup === "PROPS") {
        if (
          !["HT_FT", "SCORER", "CORNERS", "CARDS", "WIN_MARGIN", "HIGHEST_POWERPLAY", "TOP_BATSMAN_TEAM"].includes(
            mk.marketKey
          )
        ) {
          return false;
        }
      }

      if (marketSearch.trim()) {
        const q = marketSearch.toLowerCase();
        return (
          mk.label.toLowerCase().includes(q) ||
          mk.selections.some((s) => s.label.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [detail.markets, marketGroup, marketSearch]);

  const wp = detail.winProbability;

  return (
    <div className="fixed inset-0 z-[80] bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="bg-[#0A1128] border border-blue-900/80 rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl text-white">
        {/* TOP HEADER */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-[#0F172A] border-b border-blue-900/60">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300 min-w-0">
            <span className="font-bold text-[#FACC15]">{detail.sport}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate font-semibold text-white">{detail.league}</span>
            <span aria-hidden="true">·</span>
            <span className="text-slate-400">{detail.provider}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={loadDetail}
              disabled={loading}
              className="px-2.5 py-1.5 rounded-lg bg-[#070C1D] hover:bg-white/10 border border-blue-900/60 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#FACC15] ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={onWatchLiveStream}
              className="px-2.5 py-1.5 rounded-lg bg-[#1E3A8A] hover:bg-blue-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Tv className="w-3.5 h-3.5 text-[#FACC15]" />
              Live Stream
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close match detail"
              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* BODY SCROLL AREA */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* SCOREBOARD HERO */}
          <div className="bg-[#0F172A] border border-blue-900/60 rounded-xl p-4 space-y-4">
            <div className="grid grid-cols-3 items-center gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <TeamCrest name={detail.homeTeam} logo={detail.homeLogo} />
                <div className="min-w-0">
                  <div className="text-sm sm:text-base font-extrabold text-white truncate">
                    {detail.homeTeam}
                  </div>
                  <div className="text-[11px] text-slate-400">Home</div>
                </div>
              </div>

              <div className="text-center space-y-1">
                <div
                  className={`text-[11px] font-bold ${
                    detail.status === "LIVE" ? "text-red-400" : "text-slate-300"
                  }`}
                >
                  {detail.status === "LIVE"
                    ? `LIVE ${detail.statusDetail || `${detail.minute}'`}`
                    : detail.status === "FINISHED"
                      ? "Full Time"
                      : new Date(detail.kickoffAt).toLocaleString([], {
                          month: "short",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                </div>
                <div className="font-mono tabular-nums text-2xl sm:text-3xl font-black text-[#FACC15]">
                  {detail.status === "UPCOMING" ? "vs" : `${detail.homeScore} - ${detail.awayScore}`}
                </div>
                {detail.isSuspended && (
                  <div className="text-[11px] font-bold text-amber-400 flex items-center justify-center gap-1">
                    <Lock className="w-3 h-3" /> Markets Suspended
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-3 min-w-0 text-right">
                <div className="min-w-0">
                  <div className="text-sm sm:text-base font-extrabold text-white truncate">
                    {detail.awayTeam}
                  </div>
                  <div className="text-[11px] text-slate-400">Away</div>
                </div>
                <TeamCrest name={detail.awayTeam} logo={detail.awayLogo} />
              </div>
            </div>

            {/* METADATA STRIP (UNBOXED WITH SEPARATORS) */}
            <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-slate-400 border-t border-blue-900/50 pt-3">
              {detail.venue && (
                <>
                  <span className="flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    {detail.venue}
                  </span>
                  <span aria-hidden="true">·</span>
                </>
              )}
              {detail.broadcastChannels && detail.broadcastChannels.length > 0 && (
                <>
                  <span>TV: {detail.broadcastChannels.join(", ")}</span>
                  <span aria-hidden="true">·</span>
                </>
              )}
              {detail.referee && (
                <>
                  <span>Ref: {detail.referee}</span>
                  <span aria-hidden="true">·</span>
                </>
              )}
              {detail.attendance ? (
                <span className="font-mono tabular-nums">
                  Att: {detail.attendance.toLocaleString()}
                </span>
              ) : (
                <span>{detail.markets.length} Betting Markets</span>
              )}
              {detail.highlightsUrl && (
                <>
                  <span aria-hidden="true">·</span>
                  <a
                    href={detail.highlightsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[#FACC15] hover:underline font-semibold inline-flex items-center gap-1"
                  >
                    Watch Highlights <ExternalLink className="w-3 h-3" />
                  </a>
                </>
              )}
            </div>

            {/* WIN PROBABILITY SPLIT BAR */}
            {wp && (
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-300">
                  <span>
                    {detail.homeTeam} {wp.home}%
                  </span>
                  {wp.draw > 0 && <span className="text-slate-400">Draw {wp.draw}%</span>}
                  <span>
                    {detail.awayTeam} {wp.away}%
                  </span>
                </div>
                <div className="h-2 rounded-full overflow-hidden flex bg-[#070C1D]">
                  <div className="bg-emerald-500 h-full" style={{ width: `${wp.home}%` }} />
                  {wp.draw > 0 && (
                    <div className="bg-slate-500 h-full" style={{ width: `${wp.draw}%` }} />
                  )}
                  <div className="bg-blue-500 h-full" style={{ width: `${wp.away}%` }} />
                </div>
              </div>
            )}
          </div>

          {/* BOOKMAKER ODDS COMPARISON (IF MULTIPLE / LIVE PROVIDER PRICING AVAILABLE) */}
          {detail.bookmakerOdds && detail.bookmakerOdds.length > 0 && (
            <div className="bg-[#0F172A] border border-blue-900/60 rounded-xl p-3 space-y-2">
              <div className="text-xs font-bold text-[#FACC15]">API Sportsbook Odds Comparison</div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="text-slate-400 border-b border-blue-900/50">
                    <tr>
                      <th className="py-1.5 pr-3">Provider / Bookmaker</th>
                      <th className="py-1.5 px-3 text-right">Home (1)</th>
                      <th className="py-1.5 px-3 text-right">Draw (X)</th>
                      <th className="py-1.5 pl-3 text-right">Away (2)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-blue-900/30 font-mono tabular-nums">
                    {detail.bookmakerOdds.map((bm, i) => (
                      <tr key={i}>
                        <td className="py-1.5 pr-3 font-sans font-semibold text-slate-200">{bm.bookmaker}</td>
                        <td className="py-1.5 px-3 text-right text-emerald-400 font-bold">{bm.homeOdds.toFixed(2)}</td>
                        <td className="py-1.5 px-3 text-right text-slate-300">
                          {bm.drawOdds ? bm.drawOdds.toFixed(2) : "-"}
                        </td>
                        <td className="py-1.5 pl-3 text-right text-blue-300 font-bold">{bm.awayOdds.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* DETAIL NAVIGATION TABS */}
          <div className="flex flex-wrap items-center gap-1.5 bg-[#0F172A] border border-blue-900/60 p-1.5 rounded-xl">
            {[
              { id: "MARKETS", label: `Markets (${detail.markets.length})`, icon: Shield },
              { id: "EVENTS", label: `Timeline (${detail.events?.length || 0})`, icon: ListOrdered },
              { id: "STATS", label: `Stats (${detail.stats?.length || 0})`, icon: Activity },
              { id: "LINEUPS", label: "Lineups", icon: Users },
              { id: "COMMENTARY", label: "Commentary", icon: MessageSquareText },
            ].map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id as DetailTab)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                    active ? "bg-[#FACC15] text-[#0A1128]" : "text-slate-300 hover:bg-white/5 hover:text-white"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>

          {/* TAB 1: ALL MARKETS & BETSLIP PICKER */}
          {tab === "MARKETS" && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5 text-xs">
                  {[
                    { id: "ALL", label: "All Markets" },
                    { id: "MAIN", label: "Winner · Handicap · Periods" },
                    { id: "TOTALS", label: "Totals · BTTS · Scores" },
                    { id: "PROPS", label: "Props · Specials" },
                  ].map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setMarketGroup(g.id as "ALL" | "MAIN" | "TOTALS" | "PROPS")}
                      className={`px-2.5 py-1.5 rounded-lg font-semibold cursor-pointer ${
                        marketGroup === g.id
                          ? "bg-[#1E3A8A] text-[#FACC15]"
                          : "bg-[#0F172A] text-slate-300 hover:text-white"
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
                <div className="relative w-full sm:w-56">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={marketSearch}
                    onChange={(e) => setMarketSearch(e.target.value)}
                    placeholder="Filter markets..."
                    className="w-full bg-[#0F172A] border border-blue-900/60 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#FACC15]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredMarkets.map((mk) => (
                  <div
                    key={mk.marketKey}
                    className="bg-[#0F172A] border border-blue-900/60 rounded-xl p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs font-bold text-slate-200">
                      <span>{mk.label}</span>
                      {(detail.isSuspended || mk.suspended) && (
                        <span className="text-amber-400 flex items-center gap-1">
                          <Lock className="w-3 h-3" /> Locked
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                      {mk.selections.map((sel) => {
                        const picked = isLegSelected(mk.marketKey, sel.key);
                        const locked = detail.isSuspended || mk.suspended;
                        return (
                          <button
                            key={sel.key}
                            type="button"
                            disabled={locked}
                            onClick={() =>
                              onToggleSelection({
                                matchId: detail.id,
                                matchName: `${detail.homeTeam} vs ${detail.awayTeam}`,
                                league: detail.league,
                                marketKey: mk.marketKey,
                                selectionKey: sel.key,
                                selectionName: `${sel.label} (${mk.marketKey})`,
                                odds: sel.odds,
                                isBanker: false,
                              })
                            }
                            className={`min-h-[40px] px-2.5 py-2 rounded-lg border text-xs flex items-center justify-between gap-1.5 transition-colors cursor-pointer disabled:opacity-50 ${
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

          {/* TAB 2: TIMELINE & KEY EVENTS */}
          {tab === "EVENTS" && (
            <div className="bg-[#0F172A] border border-blue-900/60 rounded-xl p-4 space-y-2.5">
              {(!detail.events || detail.events.length === 0) ? (
                <p className="text-xs text-slate-400 text-center py-6">
                  No key events logged yet. Kick-off events will appear here as soon as play begins.
                </p>
              ) : (
                detail.events.map((ev, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-3 py-2 border-b border-blue-900/40 last:border-b-0 text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono tabular-nums font-bold text-[#FACC15] w-10 shrink-0">
                        {ev.minute}&apos;
                      </span>
                      <span className="text-slate-100 truncate">{ev.text}</span>
                    </div>
                    <span className="text-[11px] font-mono text-slate-400 shrink-0">{ev.type}</span>
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB 3: MATCH STATS */}
          {tab === "STATS" && (
            <div className="bg-[#0F172A] border border-blue-900/60 rounded-xl p-4 space-y-3">
              {(!detail.stats || detail.stats.length === 0) ? (
                <p className="text-xs text-slate-400 text-center py-6">
                  Detailed boxscore stats will populate once live telemetry arrives from the provider.
                </p>
              ) : (
                detail.stats.map((st, idx) => (
                  <div key={idx} className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                      <span className="font-bold text-emerald-400">{st.home}</span>
                      <span className="font-sans text-slate-300 font-semibold">{st.label}</span>
                      <span className="font-bold text-blue-300">{st.away}</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#070C1D] overflow-hidden flex">
                      <div className="bg-emerald-500/80 h-full w-1/2" />
                      <div className="bg-blue-500/80 h-full w-1/2" />
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB 4: LINEUPS */}
          {tab === "LINEUPS" && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {detail.lineups ? (
                [
                  { side: "Home", team: detail.homeTeam, lineup: detail.lineups.home },
                  { side: "Away", team: detail.awayTeam, lineup: detail.lineups.away },
                ].map((col) => (
                  <div
                    key={col.side}
                    className="bg-[#0F172A] border border-blue-900/60 rounded-xl p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between border-b border-blue-900/50 pb-2">
                      <div className="text-xs font-bold text-white">{col.team}</div>
                      {col.lineup.formation && (
                        <span className="font-mono text-xs text-[#FACC15]">{col.lineup.formation}</span>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-semibold text-slate-400">Starting Lineup</div>
                      {col.lineup.starters.length === 0 ? (
                        <div className="text-xs text-slate-400">Starting XI pending release.</div>
                      ) : (
                        col.lineup.starters.map((p, i) => (
                          <div key={i} className="flex items-center justify-between text-xs text-slate-200">
                            <span>
                              <span className="font-mono text-[#FACC15] mr-2">#{p.number}</span>
                              {p.name}
                            </span>
                            <span className="text-[11px] text-slate-400">{p.position}</span>
                          </div>
                        ))
                      )}
                    </div>
                    {col.lineup.subs.length > 0 && (
                      <div className="space-y-1 border-t border-blue-900/50 pt-2">
                        <div className="text-[11px] font-semibold text-slate-400">Substitutes</div>
                        <div className="text-xs text-slate-300">
                          {col.lineup.subs.map((p) => `#${p.number} ${p.name}`).join(" · ")}
                        </div>
                      </div>
                    )}
                  </div>
                ))
              ) : (
                <div className="md:col-span-2 bg-[#0F172A] border border-blue-900/60 rounded-xl p-6 text-center text-xs text-slate-400">
                  Official lineups are released ~60 minutes before kick-off when available from the feed.
                </div>
              )}
            </div>
          )}

          {/* TAB 5: PLAY-BY-PLAY COMMENTARY */}
          {tab === "COMMENTARY" && (
            <div className="bg-[#0F172A] border border-blue-900/60 rounded-xl p-4 space-y-2.5">
              {(detail.commentary || []).map((c, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-3 text-xs py-2 border-b border-blue-900/40 last:border-b-0"
                >
                  <span className="font-mono tabular-nums font-bold text-[#FACC15] w-10 shrink-0">
                    {c.minute}&apos;
                  </span>
                  <div className="text-slate-200">{c.text}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
