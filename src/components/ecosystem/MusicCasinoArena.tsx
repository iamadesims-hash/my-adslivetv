import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  CircleDot,
  Dice5,
  Headphones,
  ListMusic,
  Pause,
  Play,
  ShieldCheck,
  Sparkles,
  Ticket,
  Trophy,
  Users,
  Zap,
} from "lucide-react";
import {
  CASINO_TILES,
  CREATOR_CARDS,
  FORMAT_NGN_COMPACT,
  INITIAL_CRASH_HISTORY,
  QUICK_PLAYLISTS,
  type CasinoTileItem,
} from "./types";

interface MusicCasinoArenaProps {
  onOpenMusicHub: () => void;
  onOpenCasino: () => void;
  onRedeemVoucher: (code: string) => void;
  walletBalanceNgn: number;
}

type CrashPhase = "BETTING" | "FLYING" | "CRASHED";

const WAVEFORM_BARS = [
  24, 42, 68, 52, 85, 62, 92, 48, 76, 88, 54, 70, 96, 64, 40, 78, 84, 58, 90,
  46, 72, 60, 86, 50, 74, 38, 66, 82, 56, 44, 62, 34,
];

function renderTileIcon(iconKey: CasinoTileItem["iconKey"], accent: CasinoTileItem["accent"]) {
  const color =
    accent === "gold"
      ? "text-[#F5B800]"
      : accent === "blue"
      ? "text-[#1A73E8]"
      : "text-emerald-400";
  const props = { className: `w-5 h-5 ${color}` };
  switch (iconKey) {
    case "roulette":
      return <CircleDot {...props} />;
    case "ludo":
      return <Dice5 {...props} />;
    case "whot":
      return <Sparkles {...props} />;
    case "penalty":
      return <Trophy {...props} />;
    case "slots":
      return <Zap {...props} />;
    case "mines":
    default:
      return <ShieldCheck {...props} />;
  }
}

export const MusicCasinoArena: React.FC<MusicCasinoArenaProps> = ({
  onOpenMusicHub,
  onOpenCasino,
  onRedeemVoucher,
  walletBalanceNgn,
}) => {
  // Mobile segmented hub switcher
  const [mobileHub, setMobileHub] = useState<"casino" | "music">("casino");

  // Audio player state
  const [activeTrackIndex, setActiveTrackIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(32);

  // Crash Multiplier Stage state
  const [phase, setPhase] = useState<CrashPhase>("FLYING");
  const [multiplier, setMultiplier] = useState(1.84);
  const [crashTarget, setCrashTarget] = useState(3.45);
  const [history, setHistory] = useState<number[]>(INITIAL_CRASH_HISTORY);
  const [stake, setStake] = useState("1000");
  const [autoCashout, setAutoCashout] = useState("2.50");
  const [hasActiveBet, setHasActiveBet] = useState(false);
  const [cashedOutAt, setCashedOutAt] = useState<number | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const roundTickRef = useRef<number>(0);

  // Voucher redeem bar
  const [voucherInput, setVoucherInput] = useState("");
  const [voucherNotice, setVoucherNotice] = useState<string | null>(null);

  const activeTrack = CREATOR_CARDS[activeTrackIndex];

  // Progress timer for audio waveform player
  useEffect(() => {
    if (!isPlaying) return;
    const id = setInterval(() => {
      setProgress((prev) => (prev >= 100 ? 0 : prev + 1.2));
    }, 350);
    return () => clearInterval(id);
  }, [isPlaying]);

  // Smooth Crash Multiplier loop
  useEffect(() => {
    const id = setInterval(() => {
      if (phase === "FLYING") {
        roundTickRef.current += 1;
        setMultiplier((prev) => {
          const next = Number((prev + 0.03 + prev * 0.018).toFixed(2));
          const autoVal = parseFloat(autoCashout);
          if (hasActiveBet && !cashedOutAt && Number.isFinite(autoVal) && autoVal >= 1.1 && next >= autoVal) {
            setCashedOutAt(autoVal);
            setHasActiveBet(false);
            const stakeNum = Math.max(0, Number(stake) || 0);
            setStatusNote(`Auto-cashed at ${autoVal.toFixed(2)}x (+${FORMAT_NGN_COMPACT(stakeNum * autoVal)})`);
          }
          if (next >= crashTarget) {
            setPhase("CRASHED");
            setHasActiveBet(false);
            setHistory((h) => [next, ...h.slice(0, 7)]);
            return next;
          }
          return next;
        });
      } else if (phase === "CRASHED") {
        roundTickRef.current += 1;
        if (roundTickRef.current > 12) {
          roundTickRef.current = 0;
          setPhase("BETTING");
        }
      } else if (phase === "BETTING") {
        roundTickRef.current += 1;
        if (roundTickRef.current > 10) {
          roundTickRef.current = 0;
          setMultiplier(1.0);
          setCashedOutAt(null);
          setStatusNote(null);
          setCrashTarget(Number((1.45 + Math.random() * 4.8).toFixed(2)));
          setPhase("FLYING");
        }
      }
    }, 180);
    return () => clearInterval(id);
  }, [phase, crashTarget, autoCashout, hasActiveBet, cashedOutAt, stake]);

  // Build crisp SVG curve path from current multiplier
  const curvePath = useMemo(() => {
    const progressRatio = Math.min(1, Math.max(0.05, (multiplier - 1) / 5));
    const endX = 24 + progressRatio * 292;
    const endY = 128 - Math.pow(progressRatio, 1.35) * 102;
    const ctrlX = 24 + progressRatio * 180;
    const ctrlY = 128 - Math.pow(progressRatio, 2.2) * 32;
    return {
      line: `M 24 128 Q ${ctrlX} ${ctrlY} ${endX} ${endY}`,
      fill: `M 24 128 Q ${ctrlX} ${ctrlY} ${endX} ${endY} L ${endX} 128 Z`,
      endX,
      endY,
    };
  }, [multiplier]);

  const handleCrashPrimaryAction = () => {
    const stakeNum = Math.max(100, Number(stake) || 0);
    if (phase === "FLYING" && hasActiveBet && !cashedOutAt) {
      setCashedOutAt(multiplier);
      setHasActiveBet(false);
      setStatusNote(`Cashed out at ${multiplier.toFixed(2)}x (+${FORMAT_NGN_COMPACT(stakeNum * multiplier)})`);
      return;
    }
    setHasActiveBet(true);
    setCashedOutAt(null);
    setStatusNote(`Locked ${FORMAT_NGN_COMPACT(stakeNum)} for ${phase === "FLYING" ? "next round" : "this round"}`);
  };

  const handleVoucherSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = voucherInput.trim().toUpperCase();
    if (!cleaned) return;
    onRedeemVoucher(cleaned);
    setVoucherNotice(`Code "${cleaned}" applied to wallet check.`);
    setVoucherInput("");
    setTimeout(() => setVoucherNotice(null), 3500);
  };

  const primaryCtaLabel =
    phase === "FLYING" && hasActiveBet && !cashedOutAt
      ? `Cash Out ${FORMAT_NGN_COMPACT((Number(stake) || 0) * multiplier)}`
      : hasActiveBet
      ? "Bet Queued"
      : "Bet Next Round";

  const musicColumn = (
    <div className="space-y-4">
      {/* AdSHearMusic Waveform Player Card */}
      <div className="bg-[#111827] border border-[#1F2937] rounded-2xl p-4 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#1A73E8]/15 border border-[#1A73E8]/30 flex items-center justify-center shrink-0">
              <Headphones className="w-4 h-4 text-[#1A73E8]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold text-white truncate">
                AdSHearMusic Studio
              </h2>
              <p className="text-[11px] font-mono text-slate-400">
                Lossless Audio &amp; Creator Drops
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenMusicHub}
            className="text-xs font-bold text-[#F5B800] hover:text-[#FFCA28] whitespace-nowrap shrink-0 cursor-pointer"
          >
            See All
          </button>
        </div>

        {/* Active Featured Track */}
        <div className="bg-[#0B0F17] border border-[#1F2937] rounded-xl p-3.5 space-y-3">
          <div className="flex items-center gap-3">
            <img
              src={activeTrack.image}
              alt={activeTrack.name}
              className="w-14 h-14 rounded-xl object-cover shrink-0 border border-[#1F2937]"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-bold text-white truncate">
                  {activeTrack.trackTitle}
                </span>
                {activeTrack.verified && (
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#1A73E8] shrink-0" />
                )}
              </div>
              <p className="text-xs text-slate-400 truncate">
                {activeTrack.name} · {activeTrack.bpm} BPM
              </p>
              <p className="text-[11px] font-mono text-slate-500 tabular-nums mt-0.5">
                {activeTrack.listeners} monthly listeners
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              className="h-11 px-4 rounded-xl bg-[#F5B800] hover:bg-[#FFCA28] text-[#0B0F17] text-xs font-extrabold flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
            >
              {isPlaying ? (
                <>
                  <Pause className="w-4 h-4 fill-[#0B0F17]" />
                  <span className="hidden sm:inline">Pause</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-[#0B0F17]" />
                  <span className="hidden sm:inline">Listen Now</span>
                </>
              )}
            </button>
          </div>

          {/* Interactive Broadcast Gold Waveform Scrubber */}
          <div
            role="progressbar"
            aria-valuenow={Math.round(progress)}
            aria-valuemin={0}
            aria-valuemax={100}
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
              setProgress(ratio * 100);
            }}
            className="h-12 flex items-center justify-between gap-[3px] cursor-pointer px-1"
          >
            {WAVEFORM_BARS.map((height, idx) => {
              const pct = (idx / WAVEFORM_BARS.length) * 100;
              const filled = pct <= progress;
              return (
                <div
                  key={idx}
                  className={`flex-1 rounded-full transition-colors ${
                    filled ? "bg-[#F5B800]" : "bg-[#1F2937]"
                  }`}
                  style={{ height: `${height}%` }}
                />
              );
            })}
          </div>
        </div>

        {/* Verified Creator Cards (horizontal scroll on mobile, 2x2 grid on tablet/desktop) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
              Verified Creators
            </h3>
            <span className="text-[11px] font-mono text-slate-500">
              {CREATOR_CARDS.length} artists
            </span>
          </div>

          <div className="flex sm:grid sm:grid-cols-2 gap-2.5 overflow-x-auto no-scrollbar pb-1">
            {CREATOR_CARDS.map((creator, idx) => {
              const isCurrent = idx === activeTrackIndex;
              return (
                <button
                  key={creator.id}
                  type="button"
                  onClick={() => {
                    setActiveTrackIndex(idx);
                    setIsPlaying(true);
                    setProgress(12);
                  }}
                  className={`w-[210px] sm:w-auto shrink-0 p-2.5 rounded-xl border text-left flex items-center gap-2.5 transition-colors cursor-pointer ${
                    isCurrent
                      ? "bg-[#161F31] border-[#F5B800]/60"
                      : "bg-[#0B0F17] border-[#1F2937] hover:border-slate-600"
                  }`}
                >
                  <img
                    src={creator.image}
                    alt={creator.name}
                    className="w-11 h-11 rounded-lg object-cover shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1">
                      <span className="text-xs font-bold text-white truncate">
                        {creator.name}
                      </span>
                      {creator.verified && (
                        <CheckCircle2 className="w-3 h-3 text-[#1A73E8] shrink-0" />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 truncate">
                      {creator.trackTitle}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Quick Playlists */}
        <div className="space-y-2">
          <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
            <ListMusic className="w-3.5 h-3.5 text-[#F5B800]" />
            Quick Playlists
          </h3>
          <div className="space-y-2">
            {QUICK_PLAYLISTS.map((pl) => (
              <button
                key={pl.id}
                type="button"
                onClick={onOpenMusicHub}
                className="w-full p-2.5 rounded-xl bg-[#0B0F17] hover:bg-[#161F31] border border-[#1F2937] flex items-center justify-between gap-3 cursor-pointer transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={pl.image}
                    alt={pl.title}
                    className="w-10 h-10 rounded-lg object-cover shrink-0"
                  />
                  <div className="text-left min-w-0">
                    <div className="text-xs font-bold text-white truncate">
                      {pl.title}
                    </div>
                    <div className="text-[11px] font-mono text-slate-400 truncate">
                      {pl.mood} · {pl.trackCount} tracks · {pl.duration}
                    </div>
                  </div>
                </div>
                <Play className="w-4 h-4 text-[#F5B800] shrink-0" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );

  const casinoColumn = (
    <div className="space-y-4">
      {/* Crash Multiplier Stage */}
      <div className="bg-[#111827] border border-[#1F2937] rounded-2xl p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-[#F5B800]/15 border border-[#F5B800]/30 flex items-center justify-center shrink-0">
              <Zap className="w-4 h-4 text-[#F5B800]" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-white">
                AdSGamOn Casino Arena
              </h2>
              <p className="text-[11px] font-mono text-slate-400">
                Crash Multiplier Stage · Provably Fair
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenCasino}
            className="text-xs font-bold text-[#F5B800] hover:text-[#FFCA28] cursor-pointer"
          >
            Open Full Arena
          </button>
        </div>

        {/* Recent Multiplier History */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {history.map((val, idx) => (
            <span
              key={`${val}-${idx}`}
              className={`px-2 py-1 rounded-lg font-mono text-[11px] font-bold tabular-nums shrink-0 border ${
                val >= 3
                  ? "bg-[#F5B800]/15 border-[#F5B800]/40 text-[#F5B800]"
                  : val >= 2
                  ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
                  : "bg-[#0B0F17] border-[#1F2937] text-slate-400"
              }`}
            >
              {val.toFixed(2)}x
            </span>
          ))}
        </div>

        {/* Multiplier Curve Canvas */}
        <div className="relative rounded-xl bg-[#0B0F17] border border-[#1F2937] overflow-hidden h-[170px] flex items-center justify-center">
          <svg
            viewBox="0 0 340 150"
            className="w-full h-full"
            preserveAspectRatio="none"
          >
            <defs>
              <linearGradient id="crashGoldFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={phase === "CRASHED" ? "#EF4444" : "#F5B800"} stopOpacity="0.32" />
                <stop offset="100%" stopColor={phase === "CRASHED" ? "#EF4444" : "#F5B800"} stopOpacity="0" />
              </linearGradient>
            </defs>
            {/* Subtle horizontal reference lines */}
            {[36, 68, 100, 128].map((y) => (
              <line
                key={y}
                x1="16"
                y1={y}
                x2="324"
                y2={y}
                stroke="#1F2937"
                strokeDasharray="4 4"
              />
            ))}
            <path d={curvePath.fill} fill="url(#crashGoldFill)" />
            <path
              d={curvePath.line}
              fill="none"
              stroke={phase === "CRASHED" ? "#EF4444" : "#F5B800"}
              strokeWidth="3"
              strokeLinecap="round"
            />
            <circle
              cx={curvePath.endX}
              cy={curvePath.endY}
              r="5"
              fill={phase === "CRASHED" ? "#EF4444" : "#F5B800"}
            />
          </svg>

          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <span
              className={`text-4xl sm:text-5xl font-mono font-extrabold tabular-nums tracking-tight ${
                phase === "CRASHED"
                  ? "text-rose-400"
                  : phase === "BETTING"
                  ? "text-slate-300"
                  : "text-white"
              }`}
            >
              {phase === "BETTING" ? "NEXT..." : `${multiplier.toFixed(2)}x`}
            </span>
            <span className="text-[11px] font-mono uppercase tracking-wider mt-1 text-slate-400">
              {phase === "CRASHED"
                ? "Round Crashed"
                : phase === "BETTING"
                ? "Preparing Takeoff"
                : "Live Multiplier"}
            </span>
          </div>
        </div>

        {/* Stake + Auto Cashout + Primary CTA */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
          <div className="space-y-1">
            <label htmlFor="crash-stake" className="text-[11px] font-semibold text-slate-400">
              Stake (NGN)
            </label>
            <input
              id="crash-stake"
              type="number"
              min={100}
              value={stake}
              onChange={(e) => setStake(e.target.value)}
              className="w-full h-11 px-3 rounded-xl bg-[#0B0F17] border border-[#1F2937] font-mono text-sm font-bold text-white tabular-nums focus:outline-none focus:border-[#F5B800]"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="crash-auto" className="text-[11px] font-semibold text-slate-400">
              Auto Cashout (x)
            </label>
            <input
              id="crash-auto"
              type="number"
              min={1.1}
              step={0.1}
              value={autoCashout}
              onChange={(e) => setAutoCashout(e.target.value)}
              className="w-full h-11 px-3 rounded-xl bg-[#0B0F17] border border-[#1F2937] font-mono text-sm font-bold text-white tabular-nums focus:outline-none focus:border-[#F5B800]"
            />
          </div>
          <button
            type="button"
            onClick={handleCrashPrimaryAction}
            className="h-11 min-h-[44px] rounded-xl bg-[#F5B800] hover:bg-[#FFCA28] text-[#0B0F17] text-xs font-extrabold px-4 cursor-pointer transition-colors whitespace-nowrap"
          >
            {primaryCtaLabel}
          </button>
        </div>

        {statusNote && (
          <div className="text-[11px] font-semibold text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-3 py-2 flex items-center justify-between gap-2">
            <span className="truncate">{statusNote}</span>
            <span className="font-mono text-slate-400 tabular-nums shrink-0">
              Bal: {FORMAT_NGN_COMPACT(walletBalanceNgn)}
            </span>
          </div>
        )}
      </div>

      {/* Live Table Tiles & Games (2-col mobile, 3-col tablet/desktop) */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
            Live Table Tiles &amp; Games
          </h3>
          <span className="text-[11px] font-mono text-slate-500">
            Instant Entry
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
          {CASINO_TILES.map((tile) => (
            <button
              key={tile.id}
              type="button"
              onClick={onOpenCasino}
              className="bg-[#111827] hover:bg-[#161F31] border border-[#1F2937] hover:border-[#F5B800]/40 rounded-2xl p-3.5 text-left flex flex-col justify-between gap-3 transition-colors cursor-pointer min-h-[126px]"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="w-10 h-10 rounded-xl bg-[#0B0F17] border border-[#1F2937] flex items-center justify-center shrink-0">
                  {renderTileIcon(tile.iconKey, tile.accent)}
                </div>
                <span className="px-1.5 py-0.5 rounded bg-[#0B0F17] border border-[#1F2937] text-[10px] font-mono font-bold text-[#F5B800] tabular-nums">
                  {FORMAT_NGN_COMPACT(tile.entryNgn)}
                </span>
              </div>

              <div className="space-y-1">
                <h4 className="text-xs sm:text-sm font-bold text-white truncate">
                  {tile.name}
                </h4>
                <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                  <span className="truncate">{tile.category}</span>
                  <span className="inline-flex items-center gap-1 tabular-nums shrink-0">
                    <Users className="w-3 h-3 text-emerald-400" />
                    {tile.playersOnline}
                  </span>
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Inline Voucher Redeem Bar (above bottom nav) */}
      <form
        onSubmit={handleVoucherSubmit}
        className="bg-[#111827] border border-[#1F2937] rounded-2xl p-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
      >
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <Ticket className="w-4 h-4 text-[#F5B800] shrink-0" />
          <input
            type="text"
            value={voucherInput}
            onChange={(e) => setVoucherInput(e.target.value)}
            placeholder="Enter AdsCT voucher PIN (e.g. ADS5000GOLD)"
            className="flex-1 min-w-0 h-11 px-3 rounded-xl bg-[#0B0F17] border border-[#1F2937] text-xs font-mono text-white placeholder-slate-500 uppercase focus:outline-none focus:border-[#F5B800]"
          />
        </div>
        <button
          type="submit"
          className="h-11 min-h-[44px] px-5 rounded-xl bg-[#1A73E8] hover:bg-[#2563EB] text-white text-xs font-extrabold whitespace-nowrap cursor-pointer transition-colors"
        >
          Redeem Voucher
        </button>
      </form>
      {voucherNotice && (
        <p className="text-[11px] font-semibold text-emerald-400 px-1">
          {voucherNotice}
        </p>
      )}
    </div>
  );

  return (
    <section className="space-y-4">
      {/* Mobile Segmented Switcher (Casino Arena / AdSHearMusic) */}
      <div className="lg:hidden grid grid-cols-2 gap-1 p-1 rounded-2xl bg-[#111827] border border-[#1F2937]">
        <button
          type="button"
          onClick={() => setMobileHub("casino")}
          className={`h-11 min-h-[44px] rounded-xl text-xs font-extrabold transition-colors cursor-pointer ${
            mobileHub === "casino"
              ? "bg-[#F5B800] text-[#0B0F17]"
              : "text-slate-300"
          }`}
        >
          Casino Arena
        </button>
        <button
          type="button"
          onClick={() => setMobileHub("music")}
          className={`h-11 min-h-[44px] rounded-xl text-xs font-extrabold transition-colors cursor-pointer ${
            mobileHub === "music"
              ? "bg-[#F5B800] text-[#0B0F17]"
              : "text-slate-300"
          }`}
        >
          AdSHearMusic
        </button>
      </div>

      {/* Responsive Split Workspace: stacked on mobile/tablet, 12-col split on desktop */}
      <div className="hidden lg:grid lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-5">{musicColumn}</div>
        <div className="lg:col-span-7">{casinoColumn}</div>
      </div>

      {/* Tablet: Music above Casino cleanly stacked */}
      <div className="hidden md:block lg:hidden space-y-5">
        {musicColumn}
        {casinoColumn}
      </div>

      {/* Mobile: Segmented view */}
      <div className="md:hidden">
        {mobileHub === "casino" ? casinoColumn : musicColumn}
      </div>

      {/* Persistent Bottom Mini-Player (docked cleanly above mobile bottom nav) */}
      <div className="fixed bottom-16 lg:bottom-0 left-0 right-0 z-30 bg-[#111827]/95 backdrop-blur-md border-t border-[#1F2937] px-3 sm:px-5 h-14 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src={activeTrack.image}
            alt={activeTrack.name}
            className="w-9 h-9 rounded-lg object-cover shrink-0 border border-[#1F2937]"
          />
          <div className="min-w-0">
            <div className="text-xs font-bold text-white truncate">
              {activeTrack.trackTitle}
            </div>
            <div className="text-[10px] text-slate-400 truncate">
              {activeTrack.name}
            </div>
          </div>
        </div>

        {/* Thin Gold Progress Rail (tablet/desktop) */}
        <div className="hidden sm:flex flex-1 max-w-md items-center gap-2">
          <div className="flex-1 h-1.5 rounded-full bg-[#0B0F17] overflow-hidden border border-[#1F2937]">
            <div
              className="h-full bg-[#F5B800] transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
          <span className="text-[10px] font-mono text-slate-400 tabular-nums shrink-0">
            {activeTrack.duration}
          </span>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <span className="hidden lg:inline-flex items-center gap-1.5 text-[11px] font-mono text-slate-400">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            Provably Fair · Online
          </span>
          <button
            type="button"
            aria-label={isPlaying ? "Pause music" : "Play music"}
            onClick={() => setIsPlaying((p) => !p)}
            className="w-10 h-10 min-w-[40px] rounded-xl bg-[#F5B800] hover:bg-[#FFCA28] text-[#0B0F17] flex items-center justify-center cursor-pointer transition-colors"
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 fill-[#0B0F17]" />
            ) : (
              <Play className="w-4 h-4 fill-[#0B0F17]" />
            )}
          </button>
        </div>
      </div>
    </section>
  );
};
