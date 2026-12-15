import React, { useMemo, useState } from "react";
import {
  Bell,
  BellRing,
  ChevronRight,
  Play,
  Radio,
  RefreshCw,
  Search,
  Tv,
  Video,
  X,
} from "lucide-react";
import { Match, MatchStatus } from "../types";

export interface EspnLeagueSummary {
  slug: string;
  name: string;
  sport: string;
  count: number;
  liveCount: number;
}

export interface EspnLiveEventsCounts {
  total: number;
  live: number;
  upcoming: number;
  finished: number;
  withDirectVideo: number;
}

interface EspnLiveEventsBoardProps {
  events: Match[];
  counts?: EspnLiveEventsCounts;
  leagues?: EspnLeagueSummary[];
  updatedAt?: string;
  loading?: boolean;
  activeMatchId?: string | null;
  subscribedMatchIds: string[];
  onSelectEvent: (match: Match, switchToStream?: boolean) => void;
  onToggleSubscribe: (e: React.MouseEvent, matchId: string) => void;
  onRefresh: () => void;
  mode?: "compact" | "full";
}

type StatusFilter = "ALL" | MatchStatus;

const TeamCrest: React.FC<{ logo?: string; name: string; accentClass: string }> = ({
  logo,
  name,
  accentClass,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (logo && !imgFailed) {
    return (
      <div className="w-7 h-7 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center overflow-hidden shrink-0">
        <img
          src={logo}
          alt={name}
          referrerPolicy="no-referrer"
          className="w-5 h-5 object-contain"
          onError={() => setImgFailed(true)}
        />
      </div>
    );
  }

  return (
    <div className="w-7 h-7 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
      <span className={`text-[10px] font-mono font-bold ${accentClass}`}>
        {name.slice(0, 3).toUpperCase()}
      </span>
    </div>
  );
};

export const EspnLiveEventsBoard: React.FC<EspnLiveEventsBoardProps> = ({
  events,
  counts,
  leagues = [],
  updatedAt,
  loading = false,
  activeMatchId,
  subscribedMatchIds,
  onSelectEvent,
  onToggleSubscribe,
  onRefresh,
  mode = "full",
}) => {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [sportFilter, setSportFilter] = useState<string>("ALL");
  const [leagueFilter, setLeagueFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const computedCounts = useMemo<EspnLiveEventsCounts>(() => {
    if (counts && counts.total > 0) return counts;
    return {
      total: events.length,
      live: events.filter((e) => e.status === MatchStatus.LIVE).length,
      upcoming: events.filter((e) => e.status === MatchStatus.UPCOMING).length,
      finished: events.filter((e) => e.status === MatchStatus.FINISHED).length,
      withDirectVideo: events.filter((e) => Boolean(e.hasDirectApiStream)).length,
    };
  }, [counts, events]);

  const availableSports = useMemo(() => {
    const set = new Set<string>();
    events.forEach((ev) => {
      if (ev.sportCategory) set.add(ev.sportCategory);
    });
    return ["ALL", ...Array.from(set)];
  }, [events]);

  const availableLeagues = useMemo(() => {
    if (leagues.length > 0) {
      return leagues.filter((lg) => sportFilter === "ALL" || lg.sport === sportFilter);
    }
    const map = new Map<string, EspnLeagueSummary>();
    events.forEach((ev) => {
      const key = (ev.espnLeagueSlug || ev.league).toLowerCase();
      const prev = map.get(key) || {
        slug: key,
        name: ev.league,
        sport: ev.sportCategory || "Football",
        count: 0,
        liveCount: 0,
      };
      prev.count += 1;
      if (ev.status === MatchStatus.LIVE) prev.liveCount += 1;
      map.set(key, prev);
    });
    return Array.from(map.values())
      .filter((lg) => sportFilter === "ALL" || lg.sport === sportFilter)
      .sort((a, b) => b.liveCount - a.liveCount || b.count - a.count);
  }, [leagues, events, sportFilter]);

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return events.filter((ev) => {
      if (statusFilter !== "ALL" && ev.status !== statusFilter) return false;
      if (sportFilter !== "ALL" && (ev.sportCategory || "Football") !== sportFilter) return false;
      if (
        leagueFilter !== "ALL" &&
        (ev.espnLeagueSlug || ev.league).toLowerCase() !== leagueFilter
      ) {
        return false;
      }
      if (q) {
        const haystack = [
          ev.homeTeam,
          ev.awayTeam,
          ev.league,
          ev.venue,
          ev.sportCategory,
          ...(ev.broadcastChannels || []),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [events, statusFilter, sportFilter, leagueFilter, searchQuery]);

  const visibleEvents =
    mode === "compact" ? filteredEvents.slice(0, 12) : filteredEvents;

  const formattedUpdated = useMemo(() => {
    if (!updatedAt) return "Live Sync";
    try {
      return new Date(updatedAt).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
    } catch {
      return "Live Sync";
    }
  }, [updatedAt]);

  const resetFilters = () => {
    setStatusFilter("ALL");
    setSportFilter("ALL");
    setLeagueFilter("ALL");
    setSearchQuery("");
  };

  return (
    <section
      id="espn-live-events-board"
      className="bg-[#070b17] border border-white/10 rounded-2xl overflow-hidden"
      aria-label="ESPN Live Events and Scoreboard"
    >
      {/* HEADER & ESPN SCOREBOARD METRICS */}
      <div className="px-4 sm:px-5 py-4 border-b border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-[#090f20]">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
            <span className="inline-flex items-center gap-1.5 font-bold text-red-400 uppercase tracking-wider">
              <Radio className="w-3.5 h-3.5" />
              ESPN API Scoreboard
            </span>
            <span className="text-white/20">·</span>
            <span className="text-zinc-300 tabular-nums">
              {computedCounts.total} Events
            </span>
            <span className="text-white/20">·</span>
            <span className="text-emerald-400 font-semibold tabular-nums">
              {computedCounts.live} Live Now
            </span>
            <span className="text-white/20 hidden sm:inline">·</span>
            <span className="text-zinc-400 hidden sm:inline tabular-nums">
              {computedCounts.upcoming} Upcoming
            </span>
            {computedCounts.withDirectVideo > 0 && (
              <>
                <span className="text-white/20 hidden md:inline">·</span>
                <span className="text-blue-400 hidden md:inline tabular-nums">
                  {computedCounts.withDirectVideo} Video Feeds
                </span>
              </>
            )}
          </div>
          <h3 className="text-lg sm:text-xl font-bold font-display text-white tracking-tight">
            ESPN Live Events &amp; Broadcast Schedule
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-mono text-zinc-400 tabular-nums">
            Synced {formattedUpdated}
          </span>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-mono font-bold text-zinc-200 flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-primary-blue ${loading ? "animate-spin" : ""}`} />
            {loading ? "Syncing ESPN..." : "Sync ESPN"}
          </button>
        </div>
      </div>

      {/* FILTER BAR: STATUS, SPORT, SEARCH & LEAGUES */}
      <div className="px-4 sm:px-5 py-3 border-b border-white/10 space-y-2.5 bg-[#060913]">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          {/* Status Filter Buttons */}
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
            {(
              [
                { id: "ALL", label: `All (${computedCounts.total})` },
                { id: MatchStatus.LIVE, label: `Live (${computedCounts.live})` },
                { id: MatchStatus.UPCOMING, label: `Upcoming (${computedCounts.upcoming})` },
                { id: MatchStatus.FINISHED, label: `Final (${computedCounts.finished})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-2.5 py-1.5 rounded-lg border transition-colors cursor-pointer tabular-nums ${
                  statusFilter === tab.id
                    ? tab.id === MatchStatus.LIVE
                      ? "bg-red-600 border-red-500 text-white font-bold"
                      : "bg-primary-blue border-primary-blue text-white font-bold"
                    : "bg-black/40 border-white/10 text-zinc-400 hover:text-white hover:border-white/20"
                }`}
              >
                {tab.label}
              </button>
            ))}

            {availableSports.length > 2 && (
              <select
                aria-label="Filter ESPN sport category"
                value={sportFilter}
                onChange={(e) => {
                  setSportFilter(e.target.value);
                  setLeagueFilter("ALL");
                }}
                className="ml-1 bg-black/50 border border-white/10 rounded-lg px-2.5 py-1.5 text-[11px] font-mono text-zinc-200 focus:outline-none focus:border-primary-blue cursor-pointer"
              >
                {availableSports.map((sp) => (
                  <option key={sp} value={sp}>
                    {sp === "ALL" ? "All Sports" : sp}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Search Input */}
          <div className="relative w-full md:w-64">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter teams, leagues, TV..."
              className="w-full bg-black/50 border border-white/10 rounded-lg pl-8 pr-7 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-primary-blue"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white cursor-pointer"
                title="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* League Tabs */}
        {availableLeagues.length > 1 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 text-[11px] font-sans scrollbar-none">
            <button
              type="button"
              onClick={() => setLeagueFilter("ALL")}
              className={`px-2.5 py-1 rounded-md border whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                leagueFilter === "ALL"
                  ? "bg-white/15 border-white/25 text-white font-semibold"
                  : "bg-transparent border-white/5 text-zinc-400 hover:text-white hover:border-white/15"
              }`}
            >
              All Competitions
            </button>
            {availableLeagues.slice(0, 14).map((lg) => (
              <button
                key={lg.slug}
                type="button"
                onClick={() => setLeagueFilter(lg.slug)}
                className={`px-2.5 py-1 rounded-md border whitespace-nowrap shrink-0 transition-colors cursor-pointer flex items-center gap-1.5 tabular-nums ${
                  leagueFilter === lg.slug
                    ? "bg-white/15 border-white/25 text-white font-semibold"
                    : "bg-transparent border-white/5 text-zinc-400 hover:text-white hover:border-white/15"
                }`}
              >
                <span>{lg.name}</span>
                <span className="text-[10px] font-mono text-zinc-500">
                  {lg.liveCount > 0 ? `${lg.liveCount} live` : lg.count}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* EVENTS GRID */}
      <div className="p-4 sm:p-5">
        {loading && events.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-36 rounded-xl border border-white/10 bg-[#0b1120] p-4 animate-pulse flex flex-col justify-between"
              >
                <div className="h-3 w-2/3 bg-white/10 rounded" />
                <div className="space-y-2">
                  <div className="h-4 w-full bg-white/10 rounded" />
                  <div className="h-4 w-full bg-white/10 rounded" />
                </div>
                <div className="h-3 w-1/2 bg-white/10 rounded" />
              </div>
            ))}
          </div>
        ) : visibleEvents.length === 0 ? (
          <div className="py-10 px-4 text-center border border-white/10 rounded-xl bg-[#0b1120] space-y-3">
            <p className="text-sm font-semibold text-white">
              No ESPN events match your current filters.
            </p>
            <p className="text-xs text-zinc-400">
              Try clearing your league or status filters, or sync fresh events from the ESPN Scoreboard API.
            </p>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={resetFilters}
                className="px-3.5 py-1.5 rounded-lg bg-primary-blue hover:bg-primary-blue/90 text-white text-xs font-bold cursor-pointer"
              >
                Reset Filters
              </button>
              <button
                type="button"
                onClick={onRefresh}
                className="px-3.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-200 text-xs font-bold cursor-pointer"
              >
                Sync ESPN Now
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {visibleEvents.map((ev) => {
              const isSelected = activeMatchId === ev.id;
              const isSubscribed = subscribedMatchIds.includes(ev.id);
              const isLive = ev.status === MatchStatus.LIVE;
              const isFinished = ev.status === MatchStatus.FINISHED;
              const latestGoal = ev.events?.find((item) => item.type === "GOAL");
              const statusLabel = isLive
                ? ev.statusDetail || `LIVE ${ev.minute ?? 45}'`
                : isFinished
                  ? ev.statusDetail || "FINAL"
                  : ev.statusDetail || `${ev.date} · ${ev.time}`;

              return (
                <article
                  key={ev.id}
                  onClick={() => onSelectEvent(ev, true)}
                  className={`rounded-xl border p-3.5 transition-colors cursor-pointer flex flex-col justify-between gap-3 ${
                    isSelected
                      ? "bg-primary-blue/10 border-primary-blue"
                      : "bg-[#0b1120] border-white/10 hover:border-white/25"
                  }`}
                >
                  {/* Card Metadata Row (Unboxed inline typography) */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase">
                      <span className="text-zinc-400 truncate">
                        {ev.league}
                        {ev.broadcastChannels && ev.broadcastChannels.length > 0
                          ? ` · ${ev.broadcastChannels.slice(0, 2).join("/")}`
                          : ""}
                      </span>
                      <span
                        className={`shrink-0 font-bold tabular-nums ${
                          isLive
                            ? "text-red-400"
                            : isFinished
                              ? "text-zinc-400"
                              : "text-blue-400"
                        }`}
                      >
                        {isLive ? `LIVE · ${statusLabel}` : statusLabel}
                      </span>
                    </div>

                    {/* Home Team Row */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <TeamCrest
                            logo={ev.homeLogo}
                            name={ev.homeTeam}
                            accentClass="text-blue-400"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-white truncate">
                              {ev.homeTeam}
                            </p>
                            {ev.homeRecord && (
                              <p className="text-[10px] font-mono text-zinc-500 tabular-nums">
                                {ev.homeRecord}
                              </p>
                            )}
                          </div>
                        </div>
                        <span className="text-lg font-mono font-bold text-white tabular-nums shrink-0">
                          {ev.status === MatchStatus.UPCOMING && ev.homeScore === 0
                            ? "-"
                            : ev.homeScore}
                        </span>
                      </div>

                      {/* Away Team Row */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <TeamCrest
                            logo={ev.awayLogo}
                            name={ev.awayTeam}
                            accentClass="text-emerald-400"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-white truncate">
                              {ev.awayTeam}
                            </p>
                            {ev.awayRecord && (
                              <p className="text-[10px] font-mono text-zinc-500 tabular-nums">
                                {ev.awayRecord}
                              </p>
                            )}
                          </div>
                        </div>
                        <span className="text-lg font-mono font-bold text-white tabular-nums shrink-0">
                          {ev.status === MatchStatus.UPCOMING && ev.awayScore === 0
                            ? "-"
                            : ev.awayScore}
                        </span>
                      </div>
                    </div>

                    {/* Event Highlight / Venue Line */}
                    <div className="text-[11px] text-zinc-400 truncate">
                      {latestGoal
                        ? `Goal ${latestGoal.minute}' · ${latestGoal.player}`
                        : ev.headline || ev.venue}
                    </div>
                  </div>

                  {/* Card Footer */}
                  <div className="pt-2.5 border-t border-white/10 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleSubscribe(e, ev.id);
                        }}
                        title={isSubscribed ? "Mute Match Alerts" : "Notify on Goals & Kickoff"}
                        className={`p-1.5 rounded-md border transition-colors cursor-pointer ${
                          isSubscribed
                            ? "bg-indigo-500/20 border-indigo-400/40 text-indigo-300"
                            : "bg-white/5 border-white/10 text-zinc-400 hover:text-white"
                        }`}
                      >
                        {isSubscribed ? (
                          <BellRing className="w-3.5 h-3.5" />
                        ) : (
                          <Bell className="w-3.5 h-3.5" />
                        )}
                      </button>

                      {ev.hasDirectApiStream && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-mono text-emerald-400 shrink-0">
                          <Video className="w-3 h-3" />
                          API Video
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectEvent(ev, true);
                      }}
                      className={`inline-flex items-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer shrink-0 ${
                        isSelected
                          ? "text-emerald-300"
                          : "text-blue-400 hover:text-blue-300"
                      }`}
                    >
                      {isSelected ? (
                        <>
                          <Tv className="w-3.5 h-3.5" />
                          <span>Playing on ESPN Direct Stream</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3 h-3" />
                          <span>Watch ESPN Direct Stream</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </>
                      )}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {mode === "compact" && filteredEvents.length > 12 && (
          <div className="mt-3 pt-3 border-t border-white/10 flex items-center justify-between text-xs text-zinc-400">
            <span className="font-mono tabular-nums">
              Showing 12 of {filteredEvents.length} ESPN live events
            </span>
            <span className="text-zinc-500">
              Use sport/league filters above or open Live Scores for the full ESPN scoreboard
            </span>
          </div>
        )}
      </div>
    </section>
  );
};
