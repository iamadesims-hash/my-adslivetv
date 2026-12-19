import React, { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import {
  ArrowLeft,
  BookOpen,
  History,
  Info,
  Minus,
  Plus,
  RefreshCw,
  ShieldCheck,
  Volume2,
  VolumeX,
  X,
  Zap,
} from "lucide-react";
import { formatNaira } from "../adsgamon/types";
import {
  CasinoProvablyFairMeta,
  CasinoSlotGame,
  CasinoSpinHistoryItem,
  CasinoSpinOutcome,
} from "./types";

interface SlotEngineProps {
  game: CasinoSlotGame;
  authToken?: string | null;
  walletBalance: number;
  initialProvablyFair?: CasinoProvablyFairMeta | null;
  onWalletUpdated: () => Promise<void> | void;
  onClose: () => void;
  onNotify: (type: "ok" | "err", msg: string) => void;
}

const SYMBOL_GLYPHS: Record<string, { short: string; color: string; bg: string }> = {
  WILD: { short: "WILD", color: "#0A1128", bg: "linear-gradient(135deg,#FDE047,#F59E0B)" },
  TRIPLE7: { short: "777", color: "#FEF08A", bg: "linear-gradient(135deg,#991B1B,#EF4444)" },
  RED7: { short: "7", color: "#FEE2E2", bg: "linear-gradient(135deg,#7F1D1D,#DC2626)" },
  GOLD7: { short: "7", color: "#0A1128", bg: "linear-gradient(135deg,#FDE047,#CA8A04)" },
  BLUE7: { short: "7", color: "#E0F2FE", bg: "linear-gradient(135deg,#1E3A8A,#2563EB)" },
  BAR2: { short: "BAR²", color: "#FEF08A", bg: "#1E293B" },
  BAR1: { short: "BAR", color: "#CBD5E1", bg: "#0F172A" },
  BLANK: { short: "✦", color: "#64748B", bg: "#0B122A" },
  INGOT: { short: "GOLD", color: "#0A1128", bg: "linear-gradient(135deg,#FACC15,#D97706)" },
  BAG: { short: "BAG", color: "#FEF08A", bg: "#7C2D12" },
  ENVELOPE: { short: "PKT", color: "#FEF08A", bg: "#B91C1C" },
  FIREWORK: { short: "BOOM", color: "#FED7AA", bg: "#9A3412" },
  LANTERN: { short: "COIN", color: "#0A1128", bg: "#FBBF24" },
  CARROT: { short: "JADE", color: "#D1FAE5", bg: "#065F46" },
  PRIZE: { short: "CASH", color: "#052E16", bg: "linear-gradient(135deg,#4ADE80,#22C55E)" },
  RUBY: { short: "RUBY", color: "#FFE4E6", bg: "linear-gradient(135deg,#BE123C,#F43F5E)" },
  SAPPHIRE: { short: "BLUE", color: "#E0F2FE", bg: "linear-gradient(135deg,#0369A1,#38BDF8)" },
  EMERALD: { short: "JADE", color: "#D1FAE5", bg: "linear-gradient(135deg,#047857,#34D399)" },
  GOLD_MASK: { short: "MASK", color: "#0A1128", bg: "linear-gradient(135deg,#FDE047,#EA580C)" },
  RED_MASK: { short: "IDOL", color: "#FFE4E6", bg: "#9F1239" },
  PURPLE_IDOL: { short: "RELIC", color: "#F3E8FF", bg: "#581C87" },
  SERPENT: { short: "SNAKE", color: "#D1FAE5", bg: "#065F46" },
  EAGLE: { short: "GLYPH", color: "#E0F2FE", bg: "#0C4A6E" },
  GREEN_DRAGON: { short: "DRG", color: "#D1FAE5", bg: "#065F46" },
  RED_DRAGON: { short: "CRT", color: "#FFE4E6", bg: "#991B1B" },
  WHITE_DRAGON: { short: "IVR", color: "#0F172A", bg: "#F8FAFC" },
  BAMBOO8: { short: "B-8", color: "#A7F3D0", bg: "#064E3B" },
  DOTS5: { short: "D-5", color: "#FDE68A", bg: "#1E293B" },
  CHAR2: { short: "R-2", color: "#BFDBFE", bg: "#1E3A8A" },
  DOTS2: { short: "P-2", color: "#E2E8F0", bg: "#334155" },
  SHOE: { short: "SHOE", color: "#0A1128", bg: "linear-gradient(135deg,#E2E8F0,#38BDF8)" },
  SADDLE: { short: "CREST", color: "#FEF08A", bg: "#1E3A8A" },
  TROPHY: { short: "CUP", color: "#0A1128", bg: "#FACC15" },
  BELL: { short: "BELL", color: "#FEF08A", bg: "#92400E" },
  CLOVER: { short: "LEAF", color: "#D1FAE5", bg: "#047857" },
  COIN: { short: "COIN", color: "#0A1128", bg: "#FACC15" },
  AMULET: { short: "JADE", color: "#D1FAE5", bg: "#065F46" },
  POUCH: { short: "BAG", color: "#FEF08A", bg: "#9A3412" },
  ORANGE: { short: "CITR", color: "#431407", bg: "#FB923C" },
  CHEST: { short: "BOX", color: "#FEF08A", bg: "#78350F" },
  ORCHID: { short: "EMBL", color: "#FEF08A", bg: "#581C87" },
  PEACH: { short: "ORNG", color: "#431407", bg: "#FDBA74" },
  NUT: { short: "SEED", color: "#FEF08A", bg: "#713F12" },
  KNOT: { short: "SILK", color: "#FFE4E6", bg: "#881337" },
  CROWN: { short: "CRWN", color: "#0A1128", bg: "#FACC15" },
  GEM: { short: "GEM", color: "#D1FAE5", bg: "#059669" },
  DISC: { short: "DISC", color: "#A7F3D0", bg: "#064E3B" },
  MICRO: { short: "CHRM", color: "#FEF08A", bg: "#365314" },
  LEAF: { short: "LEAF", color: "#BBF7D0", bg: "#14532D" },
  NUM10: { short: "10", color: "#052E16", bg: "#4ADE80" },
  NUM5: { short: "5", color: "#0A1128", bg: "#FACC15" },
  NUM2: { short: "2", color: "#E0F2FE", bg: "#1D4ED8" },
  NUM1: { short: "1", color: "#FFFFFF", bg: "#0F766E" },
  NUM0: { short: "0", color: "#E2E8F0", bg: "#1E293B" },
  NUM00: { short: "00", color: "#FEF08A", bg: "#334155" },
  EMPTY: { short: "—", color: "#475569", bg: "#0B122A" },
  ACE: { short: "A", color: "#FDE047", bg: "#1E293B" },
  KING: { short: "K", color: "#38BDF8", bg: "#1E293B" },
  QUEEN: { short: "Q", color: "#F472B6", bg: "#1E293B" },
  JACK: { short: "J", color: "#34D399", bg: "#1E293B" },
};

function makeInitialGrid(game: CasinoSlotGame): string[][] {
  const cols: string[][] = [];
  for (let c = 0; c < game.layout.cols; c += 1) {
    const rCount = Array.isArray(game.layout.rows) ? game.layout.rows[c] || 3 : game.layout.rows;
    const col: string[] = [];
    for (let r = 0; r < rCount; r += 1) {
      col.push(game.symbols[(c + r) % game.symbols.length].id);
    }
    cols.push(col);
  }
  return cols;
}

export const SlotEngine: React.FC<SlotEngineProps> = ({
  game,
  authToken,
  walletBalance,
  initialProvablyFair,
  onWalletUpdated,
  onClose,
  onNotify,
}) => {
  const [mode, setMode] = useState<"DEMO" | "REAL">("DEMO");
  const [demoBalance, setDemoBalance] = useState(500000);
  const [betAmount, setBetAmount] = useState(Math.max(game.minBet, 100));
  const [extraBet, setExtraBet] = useState(false);
  const [turbo, setTurbo] = useState(false);
  const [muted, setMuted] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [grid, setGrid] = useState<string[][]>(() => makeInitialGrid(game));
  const [topRow, setTopRow] = useState<string[]>(() =>
    game.layout.topRowCols > 0
      ? Array.from({ length: game.layout.topRowCols }, (_, i) => game.symbols[i % game.symbols.length].id)
      : []
  );
  const [lastOutcome, setLastOutcome] = useState<CasinoSpinOutcome | null>(null);
  const [pfMeta, setPfMeta] = useState<CasinoProvablyFairMeta | null>(initialProvablyFair || null);
  const [clientSeed, setClientSeed] = useState(initialProvablyFair?.clientSeed || `player_${game.internalId}`);

  // Autoplay
  const [autoRemaining, setAutoRemaining] = useState(0);
  const [stopOnWin, setStopOnWin] = useState<number>(0);
  const [stopOnLoss, setStopOnLoss] = useState<number>(0);
  const sessionStartBalRef = useRef<number>(demoBalance);
  const autoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Modals
  const [activeModal, setActiveModal] = useState<null | "PAYTABLE" | "HISTORY" | "FAIRNESS" | "LICENSE">(null);
  const [historyItems, setHistoryItems] = useState<CasinoSpinHistoryItem[]>([]);
  const [verifySeed, setVerifySeed] = useState("");
  const [verifyResult, setVerifyResult] = useState<string | null>(null);

  const playTone = useCallback(
    (freq: number, dur = 0.1, type: OscillatorType = "triangle") => {
      if (muted) return;
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.value = freq;
        gain.gain.value = 0.06;
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + dur);
      } catch {
        // Ignore audio context restriction
      }
    },
    [muted]
  );

  const fetchHistory = useCallback(async () => {
    try {
      const res = await fetch("/api/casino/history?limit=25", {
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
      });
      if (res.ok) {
        const json = await res.json();
        setHistoryItems(json.items || []);
      }
    } catch {
      // ignore
    }
  }, [authToken]);

  const executeSpin = useCallback(async () => {
    if (spinning) return;
    if (!game.isActive) {
      onNotify("err", `${game.displayTitle} is temporarily paused.`);
      setAutoRemaining(0);
      return;
    }
    const effectiveStake = extraBet && game.extraBetEnabled ? betAmount * 1.5 : betAmount;
    if (mode === "DEMO" && demoBalance < effectiveStake) {
      onNotify("err", "Demo balance empty — topped up ₦500,000 Fun Play credits.");
      setDemoBalance(500000);
      return;
    }

    setSpinning(true);
    playTone(220, 0.08, "sawtooth");

    const idempotencyKey = `sp_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    try {
      const res = await fetch("/api/casino/spin", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Idempotency-Key": idempotencyKey,
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          gameInternalId: game.internalId,
          betAmount,
          mode,
          extraBet,
          clientSeed,
          idempotencyKey,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setAutoRemaining(0);
        throw new Error(json.error || "Spin failed.");
      }

      const waitMs = turbo ? 180 : 520;
      await new Promise((r) => setTimeout(r, waitMs));

      const outcome: CasinoSpinOutcome = json.outcome;
      setGrid(outcome.grid);
      setTopRow(outcome.topRow || []);
      setLastOutcome(outcome);
      setPfMeta(outcome.provablyFair);

      if (mode === "DEMO") {
        setDemoBalance((prev) => Number((prev - outcome.effectiveStake + outcome.payout).toFixed(2)));
      } else {
        await onWalletUpdated();
      }

      if (outcome.isBigWin) {
        playTone(660, 0.25, "triangle");
        setTimeout(() => playTone(880, 0.28, "triangle"), 110);
      } else if (outcome.payout > 0) {
        playTone(520, 0.14, "sine");
      }

      // Stop conditions for autoplay
      const currentBal = mode === "DEMO" ? demoBalance - outcome.effectiveStake + outcome.payout : walletBalance;
      const delta = currentBal - sessionStartBalRef.current;
      if (stopOnWin > 0 && delta >= stopOnWin) {
        setAutoRemaining(0);
        onNotify("ok", `Autoplay stopped: reached +₦${stopOnWin.toLocaleString()} win limit.`);
      } else if (stopOnLoss > 0 && delta <= -stopOnLoss) {
        setAutoRemaining(0);
        onNotify("err", `Autoplay stopped: reached -₦${stopOnLoss.toLocaleString()} loss limit.`);
      }
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Spin error.");
      setAutoRemaining(0);
    } finally {
      setSpinning(false);
    }
  }, [
    authToken,
    betAmount,
    clientSeed,
    demoBalance,
    extraBet,
    game,
    mode,
    onNotify,
    onWalletUpdated,
    playTone,
    spinning,
    stopOnLoss,
    stopOnWin,
    turbo,
    walletBalance,
  ]);

  useEffect(() => {
    if (autoRemaining > 0 && !spinning) {
      autoTimerRef.current = setTimeout(() => {
        setAutoRemaining((n) => Math.max(0, n - 1));
        void executeSpin();
      }, turbo ? 240 : 680);
    }
    return () => {
      if (autoTimerRef.current) clearTimeout(autoTimerRef.current);
    };
  }, [autoRemaining, spinning, executeSpin, turbo]);

  const startAutoplay = (count: number) => {
    sessionStartBalRef.current = mode === "DEMO" ? demoBalance : walletBalance;
    setAutoRemaining(count);
  };

  const handleRotateSeed = async () => {
    if (!authToken) {
      onNotify("err", "Sign in to rotate your server seed.");
      return;
    }
    try {
      const res = await fetch("/api/casino/seed/rotate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ clientSeed }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Unable to rotate seed.");
      setVerifySeed(json.revealedServerSeed || "");
      setPfMeta({
        serverSeedHash: json.newServerSeedHash,
        clientSeed: json.clientSeed,
        nonce: json.nonce,
        prevServerSeed: json.revealedServerSeed,
        prevServerSeedHash: json.revealedServerSeedHash,
      });
      onNotify("ok", "Previous server seed revealed! Verify any past spin below.");
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Seed rotation failed.");
    }
  };

  const handleVerifySpin = async () => {
    if (!verifySeed.trim()) return;
    try {
      const res = await fetch("/api/casino/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gameInternalId: game.internalId,
          betAmount,
          serverSeed: verifySeed.trim(),
          clientSeed,
          nonce: pfMeta?.nonce || 1,
          extraBet,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Verification failed.");
      setVerifyResult(
        `Verified Digest: ${json.verified.provablyFair.hmacDigest.slice(0, 20)}… · Multiplier: ${json.verified.totalMultiplier}x · Payout: ₦${json.verified.payout.toLocaleString()}`
      );
    } catch (err) {
      setVerifyResult(err instanceof Error ? err.message : "Unable to verify.");
    }
  };

  const activeBalance = mode === "DEMO" ? demoBalance : walletBalance;
  const effectiveStake = extraBet && game.extraBetEnabled ? betAmount * 1.5 : betAmount;

  return (
    <div className="fixed inset-0 z-[95] bg-[#050A1A]/95 backdrop-blur-md flex flex-col overflow-y-auto">
      {/* Top Bar */}
      <header className="bg-[#0B132B] border-b border-yellow-400/25 px-4 py-3 flex flex-wrap items-center justify-between gap-3 sticky top-0 z-20">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => {
              setAutoRemaining(0);
              onClose();
            }}
            className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-slate-200 flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-yellow-400" />
            Lobby
          </button>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-black text-white truncate">
              {game.displayTitle}
              <span className="text-[10px] font-bold text-yellow-400 ml-2 uppercase">
                {game.studioBrand}
              </span>
            </h2>
            <p className="text-[11px] text-slate-400 truncate">
              RTP {game.rtpPct}% · {game.volatility} · Max {game.maxWinMult.toLocaleString()}x
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Demo / Real Switch */}
          <div className="flex bg-[#070D1F] border border-white/10 rounded-lg p-0.5 text-[11px] font-black">
            <button
              type="button"
              onClick={() => {
                setAutoRemaining(0);
                setMode("DEMO");
              }}
              className={`px-3 py-1 rounded-md cursor-pointer ${
                mode === "DEMO" ? "bg-sky-500 text-[#050A1A]" : "text-slate-400"
              }`}
            >
              Demo Fun
            </button>
            <button
              type="button"
              onClick={() => {
                setAutoRemaining(0);
                setMode("REAL");
              }}
              className={`px-3 py-1 rounded-md cursor-pointer ${
                mode === "REAL" ? "bg-yellow-400 text-[#0A1128]" : "text-slate-400"
              }`}
            >
              Real Money
            </button>
          </div>

          <div className="px-3 py-1.5 rounded-lg bg-[#070D1F] border border-yellow-400/35 text-xs font-mono font-black text-yellow-400 tabular-nums">
            {mode === "DEMO" ? `DEMO ${formatNaira(activeBalance)}` : formatNaira(activeBalance)}
          </div>

          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-slate-200 cursor-pointer"
            title={muted ? "Unmute Sound" : "Mute Sound"}
          >
            {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
          </button>
        </div>
      </header>

      {/* Main Cabinet Stage */}
      <main className="flex-1 max-w-5xl w-full mx-auto p-4 sm:p-6 flex flex-col gap-4 justify-center">
        {/* Top Win/Feature Banner */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveModal("PAYTABLE")}
              className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-200 font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 text-yellow-400" /> Rules &amp; Paytable
            </button>
            <button
              type="button"
              onClick={() => {
                void fetchHistory();
                setActiveModal("HISTORY");
              }}
              className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-200 font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <History className="w-3.5 h-3.5 text-sky-400" /> History
            </button>
            <button
              type="button"
              onClick={() => setActiveModal("FAIRNESS")}
              className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-200 font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> Provably Fair
            </button>
            <button
              type="button"
              onClick={() => setActiveModal("LICENSE")}
              className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-200 font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Info className="w-3.5 h-3.5 text-slate-300" /> Studio Info
            </button>
          </div>

          {lastOutcome?.featureTriggered && (
            <span className="text-xs font-black text-yellow-400 uppercase tracking-wider">
              Feature Hit: {lastOutcome.featureTriggered.replace(/_/g, " ")}
              {lastOutcome.freeSpinsAwarded > 0 ? ` (+${lastOutcome.freeSpinsAwarded} Free Spins)` : ""}
            </span>
          )}
        </div>

        {/* Reel Frame */}
        <div
          className="rounded-3xl p-4 sm:p-6 border-2 shadow-2xl relative overflow-hidden"
          style={{
            borderColor: game.theme.primary,
            background: `linear-gradient(160deg, ${game.theme.surface} 0%, #070D1F 100%)`,
          }}
        >
          {/* Aztec extra top horizontal reel */}
          {topRow.length > 0 && (
            <div className="flex justify-center gap-2 mb-3">
              {topRow.map((sym, idx) => {
                const st = SYMBOL_GLYPHS[sym] || { short: sym.slice(0, 4), color: "#FFF", bg: "#1E293B" };
                return (
                  <motion.div
                    key={`top-${idx}-${spinning ? "s" : "i"}`}
                    animate={spinning ? { x: [0, -10, 10, 0] } : { x: 0 }}
                    transition={{ duration: turbo ? 0.16 : 0.35 }}
                    className="w-16 h-10 sm:w-20 sm:h-11 rounded-xl border border-yellow-400/50 flex items-center justify-center text-xs font-black shadow"
                    style={{ background: st.bg, color: st.color }}
                  >
                    {st.short}
                  </motion.div>
                );
              })}
            </div>
          )}

          {/* Main Grid + Optional 4th Special Multiplier Reel */}
          <div className="flex items-center justify-center gap-2 sm:gap-3">
            <div className="flex items-center justify-center gap-1.5 sm:gap-2.5 flex-1">
              {grid.map((col, ci) => (
                <motion.div
                  key={`col-${ci}`}
                  animate={spinning ? { y: [0, -16, 12, 0] } : { y: 0 }}
                  transition={{
                    duration: turbo ? 0.18 : 0.42,
                    delay: turbo ? ci * 0.02 : ci * 0.05,
                  }}
                  className="flex flex-col gap-1.5 sm:gap-2 flex-1 max-w-[116px]"
                >
                  {col.map((sym, ri) => {
                    const st = SYMBOL_GLYPHS[sym] || { short: sym.slice(0, 4), color: "#FFF", bg: "#1E293B" };
                    const isWild = sym === "WILD";
                    return (
                      <div
                        key={`cell-${ci}-${ri}`}
                        className={`rounded-2xl border flex items-center justify-center font-black tracking-tight shadow-lg select-none ${
                          col.length >= 5
                            ? "h-12 sm:h-14 text-[11px] sm:text-xs"
                            : col.length === 4
                              ? "h-14 sm:h-16 text-xs sm:text-sm"
                              : "h-16 sm:h-24 text-sm sm:text-lg"
                        } ${isWild ? "border-yellow-300 ring-2 ring-yellow-400/60" : "border-white/15"}`}
                        style={{ background: st.bg, color: st.color }}
                      >
                        {st.short}
                      </div>
                    );
                  })}
                </motion.div>
              ))}
            </div>

            {game.layout.specialCol && (
              <motion.div
                animate={spinning ? { scale: [1, 1.06, 0.96, 1] } : { scale: 1 }}
                transition={{ duration: turbo ? 0.18 : 0.45 }}
                className="w-20 sm:w-28 h-28 sm:h-40 rounded-2xl border-2 border-yellow-400 bg-[#050A1A] flex flex-col items-center justify-center text-center p-2 shadow-xl shrink-0"
              >
                <span className="text-[10px] font-bold uppercase text-yellow-400/80">
                  {game.internalId === "money_coming" ? "Wheel" : "Mult Reel"}
                </span>
                <span className="text-xl sm:text-2xl font-black text-yellow-400 mt-1 tabular-nums">
                  {lastOutcome?.specialResult?.label || "1x"}
                </span>
              </motion.div>
            )}
          </div>

          {/* Payout Readout Strip */}
          <div className="mt-5 pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[11px] text-slate-400 uppercase font-semibold">Last Spin Result</p>
              {lastOutcome ? (
                <p
                  className={`text-xl sm:text-2xl font-black tabular-nums ${
                    lastOutcome.payout > 0 ? "text-yellow-400" : "text-slate-400"
                  }`}
                >
                  {lastOutcome.payout > 0
                    ? `WIN ${formatNaira(lastOutcome.payout)} (${lastOutcome.totalMultiplier}x)`
                    : "No Win — Spin Again"}
                </p>
              ) : (
                <p className="text-sm font-bold text-slate-300">Ready — Tap Spin to launch round</p>
              )}
            </div>

            {lastOutcome?.cascades && lastOutcome.cascades.length > 0 && (
              <div className="text-xs font-bold text-emerald-400 tabular-nums">
                {lastOutcome.cascades.length} cascade wave(s) · Peak {lastOutcome.multiplier}x
              </div>
            )}
          </div>
        </div>

        {/* Bet & Spin Controls */}
        <div className="bg-[#0B132B] border border-white/10 rounded-2xl p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* Bet Adjuster */}
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setBetAmount(game.minBet)}
                className="px-2.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-[11px] font-bold text-slate-200 cursor-pointer"
              >
                Min
              </button>
              <button
                type="button"
                onClick={() => setBetAmount((b) => Math.max(game.minBet, Math.round(b / 2)))}
                className="px-2.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-[11px] font-bold text-slate-200 cursor-pointer"
              >
                1/2
              </button>
              <div className="flex items-center bg-[#070D1F] border border-white/15 rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setBetAmount((b) => Math.max(game.minBet, b - 50))}
                  className="p-2.5 text-slate-300 hover:bg-white/5 cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="px-4 text-sm font-black text-white font-mono tabular-nums min-w-[96px] text-center">
                  {formatNaira(betAmount)}
                </span>
                <button
                  type="button"
                  onClick={() => setBetAmount((b) => Math.min(game.maxBet, b + 50))}
                  className="p-2.5 text-slate-300 hover:bg-white/5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => setBetAmount((b) => Math.min(game.maxBet, b * 2))}
                className="px-2.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-[11px] font-bold text-slate-200 cursor-pointer"
              >
                2x
              </button>
              <button
                type="button"
                onClick={() => setBetAmount(Math.min(game.maxBet, 10000))}
                className="px-2.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-[11px] font-bold text-slate-200 cursor-pointer"
              >
                Max
              </button>
            </div>

            {/* Extra Bet + Turbo + SPIN */}
            <div className="flex items-center gap-2.5 flex-wrap">
              {game.extraBetEnabled && (
                <button
                  type="button"
                  onClick={() => setExtraBet((e) => !e)}
                  className={`px-3 py-2 rounded-xl text-xs font-black border cursor-pointer ${
                    extraBet
                      ? "bg-emerald-500/20 border-emerald-400 text-emerald-300"
                      : "bg-white/5 border-white/10 text-slate-300"
                  }`}
                >
                  Extra Bet (+50%)
                </button>
              )}

              <button
                type="button"
                onClick={() => setTurbo((t) => !t)}
                className={`px-3 py-2 rounded-xl text-xs font-black border flex items-center gap-1 cursor-pointer ${
                  turbo
                    ? "bg-sky-500/20 border-sky-400 text-sky-300"
                    : "bg-white/5 border-white/10 text-slate-300"
                }`}
              >
                <Zap className="w-3.5 h-3.5" /> Turbo
              </button>

              <button
                type="button"
                disabled={spinning}
                onClick={() => void executeSpin()}
                className="px-8 py-3 rounded-2xl bg-gradient-to-r from-yellow-400 to-amber-500 hover:from-yellow-300 hover:to-amber-400 disabled:opacity-60 text-[#0A1128] font-black text-sm tracking-wide shadow-lg cursor-pointer"
              >
                {spinning
                  ? "SPINNING..."
                  : autoRemaining > 0
                    ? `AUTO (${autoRemaining})`
                    : `SPIN ${formatNaira(effectiveStake)}`}
              </button>
            </div>
          </div>

          {/* Autoplay Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/10 text-xs">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-slate-400 font-semibold mr-1">Autoplay:</span>
              {[10, 25, 50, 100].map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => startAutoplay(cnt)}
                  className="px-3 py-1 rounded-lg bg-white/5 hover:bg-yellow-400/20 hover:text-yellow-300 text-slate-200 font-bold cursor-pointer tabular-nums"
                >
                  {cnt}
                </button>
              ))}
              {autoRemaining > 0 && (
                <button
                  type="button"
                  onClick={() => setAutoRemaining(0)}
                  className="px-3 py-1 rounded-lg bg-rose-500/20 text-rose-300 font-black cursor-pointer"
                >
                  Stop Auto
                </button>
              )}
            </div>

            <div className="flex items-center gap-3 text-[11px] text-slate-400">
              <label className="flex items-center gap-1">
                Stop +₦
                <input
                  type="number"
                  min={0}
                  value={stopOnWin}
                  onChange={(e) => setStopOnWin(Number(e.target.value) || 0)}
                  className="w-20 px-2 py-1 rounded bg-[#070D1F] border border-white/10 text-white tabular-nums"
                />
              </label>
              <label className="flex items-center gap-1">
                Stop -₦
                <input
                  type="number"
                  min={0}
                  value={stopOnLoss}
                  onChange={(e) => setStopOnLoss(Number(e.target.value) || 0)}
                  className="w-20 px-2 py-1 rounded bg-[#070D1F] border border-white/10 text-white tabular-nums"
                />
              </label>
            </div>
          </div>
        </div>
      </main>

      {/* MODALS */}
      {activeModal && (
        <div className="fixed inset-0 z-[105] bg-black/75 flex items-center justify-center p-4">
          <div className="bg-[#0B132B] border border-yellow-400/35 rounded-2xl max-w-lg w-full max-h-[82vh] overflow-y-auto p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="text-base font-black text-white">
                {activeModal === "PAYTABLE"
                  ? `${game.displayTitle} — Rules & Paytable`
                  : activeModal === "HISTORY"
                    ? "Recent Spin History"
                    : activeModal === "FAIRNESS"
                      ? "Provably Fair Seed Verifier"
                      : "Studio & Licensing Info"}
              </h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="p-1.5 rounded-lg bg-white/5 text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {activeModal === "PAYTABLE" && (
              <div className="space-y-3 text-xs text-slate-300">
                <p className="leading-relaxed">{game.rules}</p>
                <div className="grid grid-cols-2 gap-2">
                  {game.symbols.map((s) => (
                    <div
                      key={s.id}
                      className="p-2.5 rounded-xl bg-[#070D1F] border border-white/10 flex items-center justify-between"
                    >
                      <span className="font-bold text-white">{s.label}</span>
                      <span className="text-yellow-400 font-mono tabular-nums">
                        {s.pay3 ? `${s.pay3}x base` : s.numVal !== undefined ? `Digit ${s.label}` : "Bonus"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeModal === "HISTORY" && (
              <div className="space-y-2 text-xs">
                {historyItems.length === 0 ? (
                  <p className="text-slate-400 py-6 text-center">No spins recorded yet.</p>
                ) : (
                  historyItems.map((h) => (
                    <div
                      key={h.id}
                      className="p-2.5 rounded-xl bg-[#070D1F] border border-white/10 flex items-center justify-between gap-2 tabular-nums"
                    >
                      <div>
                        <p className="font-bold text-white">
                          {h.gameTitle} <span className="text-[10px] text-slate-400">({h.mode})</span>
                        </p>
                        <p className="text-[10px] text-slate-500">
                          Nonce #{h.provablyFair.nonce} · {h.totalMultiplier}x
                        </p>
                      </div>
                      <span className={h.payout > 0 ? "text-emerald-400 font-black" : "text-slate-400"}>
                        {h.payout > 0 ? `+${formatNaira(h.payout)}` : `-${formatNaira(h.effectiveStake)}`}
                      </span>
                    </div>
                  ))
                )}
              </div>
            )}

            {activeModal === "FAIRNESS" && (
              <div className="space-y-3 text-xs text-slate-300">
                <p>
                  Every spin uses deterministic HMAC-SHA256 (<code className="text-yellow-400">serverSeed + clientSeed + nonce</code>).
                </p>
                <div className="p-3 rounded-xl bg-[#070D1F] border border-white/10 font-mono break-all space-y-1">
                  <p className="text-slate-400">Server Seed Hash:</p>
                  <p className="text-emerald-400">{pfMeta?.serverSeedHash || "Generated on first spin"}</p>
                  <p className="text-slate-400 pt-1">Nonce: {pfMeta?.nonce ?? 0}</p>
                </div>
                <label className="block space-y-1">
                  <span>Client Seed</span>
                  <input
                    value={clientSeed}
                    onChange={(e) => setClientSeed(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#070D1F] border border-white/10 text-white font-mono"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => void handleRotateSeed()}
                  className="px-3.5 py-2 rounded-lg bg-yellow-400 text-[#0A1128] font-black flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Rotate &amp; Reveal Server Seed
                </button>
                <div className="pt-2 border-t border-white/10 space-y-2">
                  <input
                    value={verifySeed}
                    onChange={(e) => setVerifySeed(e.target.value)}
                    placeholder="Paste revealed serverSeed to verify..."
                    className="w-full px-3 py-2 rounded-lg bg-[#070D1F] border border-white/10 text-white font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => void handleVerifySpin()}
                    className="px-3.5 py-1.5 rounded-lg bg-emerald-500 text-[#0A1128] font-black cursor-pointer"
                  >
                    Verify Spin Outcome
                  </button>
                  {verifyResult && <p className="text-emerald-300 font-mono text-[11px]">{verifyResult}</p>}
                </div>
              </div>
            )}

            {activeModal === "LICENSE" && (
              <div className="space-y-2.5 text-xs text-slate-300">
                <p>
                  <span className="text-slate-400">Studio Attribution:</span>{" "}
                  <strong className="text-yellow-400">{game.studioBrand}</strong>
                </p>
                <p>
                  <span className="text-slate-400">Licensing Mode:</span> {game.licensingMode}
                </p>
                <p>
                  <span className="text-slate-400">Contract / Audit Ref:</span>{" "}
                  <span className="font-mono text-white">{game.contractId}</span>
                </p>
                <p>
                  <span className="text-slate-400">Allowed Jurisdictions:</span>{" "}
                  {game.jurisdictionAllowlist.join(", ")}
                </p>
                <p className="text-[11px] text-slate-400 pt-2 border-t border-white/10">
                  18+ Responsible Gaming. All mathematical configurations are trademark-safe original editions. Technical guidance only—have a licensed gaming attorney review jurisdictional terms prior to commercial launch.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
