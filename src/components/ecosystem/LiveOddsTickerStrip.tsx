import React from "react";
import { ArrowUpRight, Flame, ShieldCheck, Tag } from "lucide-react";
import type { Match } from "../../types";

interface LiveOddsTickerStripProps {
  matches: Match[];
  onUpgradeVip: () => void;
  onSelectMatch: (match: Match) => void;
}

export const LiveOddsTickerStrip: React.FC<LiveOddsTickerStripProps> = ({
  matches,
  onUpgradeVip,
  onSelectMatch,
}) => {
  const tickerMatches = matches.slice(0, 6);

  const items = [
    ...tickerMatches.map((m, idx) => ({
      id: m.id,
      match: m,
      label: `${m.homeTeam} ${m.homeScore}-${m.awayScore} ${m.awayTeam}`,
      odds: `1 ${(1.65 + (idx % 3) * 0.28).toFixed(2)}  X ${(3.2 + (idx % 2) * 0.35).toFixed(2)}  2 ${(2.45 + (idx % 4) * 0.4).toFixed(2)}`,
      tag: m.status === "LIVE" ? `${m.minute}'` : "PRE",
    })),
  ];

  const fallbackItems =
    items.length > 0
      ? items
      : [
          {
            id: "tk-1",
            match: null,
            label: "Real Madrid vs Man City",
            odds: "1 2.15  X 3.45  2 3.05",
            tag: "LIVE 68'",
          },
          {
            id: "tk-2",
            match: null,
            label: "Arsenal vs Liverpool",
            odds: "1 1.92  X 3.60  2 3.80",
            tag: "LIVE 42'",
          },
          {
            id: "tk-3",
            match: null,
            label: "Barcelona vs PSG",
            odds: "1 2.38  X 3.30  2 2.85",
            tag: "PRE",
          },
        ];

  const repeated = [...fallbackItems, ...fallbackItems];

  return (
    <div className="bg-[#111827] border-b border-[#1F2937] h-10 flex items-center overflow-hidden">
      {/* Left Pinned Promo Pill */}
      <button
        type="button"
        onClick={onUpgradeVip}
        className="h-full px-3 sm:px-4 bg-[#1A73E8] hover:bg-[#2563EB] text-white text-[11px] font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
      >
        <Tag className="w-3.5 h-3.5 text-[#F5B800]" />
        <span className="hidden sm:inline">20% OFF VIP · Code:</span>
        <span className="font-mono text-[#F5B800]">ADSRULE</span>
        <ArrowUpRight className="w-3.5 h-3.5 hidden md:inline" />
      </button>

      {/* Scrolling Odds & Jackpot Feed */}
      <div className="flex-1 overflow-hidden relative">
        <div className="ticker-track items-center gap-6 px-4">
          {repeated.map((item, i) => (
            <button
              key={`${item.id}-${i}`}
              type="button"
              onClick={() => item.match && onSelectMatch(item.match)}
              className="flex items-center gap-2.5 text-[11px] whitespace-nowrap shrink-0 text-slate-300 hover:text-white cursor-pointer transition-colors"
            >
              <span className="px-1.5 py-0.5 rounded bg-[#0B0F17] border border-[#1F2937] text-[#F5B800] font-mono font-bold text-[10px]">
                {item.tag}
              </span>
              <span className="font-semibold text-white">{item.label}</span>
              <span className="font-mono text-slate-400 tabular-nums">{item.odds}</span>
              <span className="text-[#1F2937]">|</span>
            </button>
          ))}
          <div className="flex items-center gap-2 text-[11px] whitespace-nowrap shrink-0 text-slate-300">
            <Flame className="w-3.5 h-3.5 text-[#F5B800]" />
            <span>Crash Arena Pool:</span>
            <span className="font-mono font-bold text-[#F5B800] tabular-nums">₦4,850,000</span>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] whitespace-nowrap shrink-0 text-slate-400">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>Provably Fair Verified</span>
          </div>
        </div>
      </div>
    </div>
  );
};
