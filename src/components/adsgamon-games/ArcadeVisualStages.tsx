import React, { useEffect, useRef, useState } from "react";
import { Bomb, Gem, Hand, ShieldCheck } from "lucide-react";
import { ARCADE_HD_ASSETS, GAME_BACKDROP_ASSETS, playGameSfx } from "./gameMediaAssets";
import { formatNaira } from "../adsgamon/types";
import { ActiveHiloSession, ActiveMinesSession, GameRoundRecord } from "./types";

/* -------------------------------------------------------------------------- */
/* 1. AVIATOR X CRASH — 60FPS SUPERSONIC TELEMETRY FLIGHT STAGE               */
/* -------------------------------------------------------------------------- */
interface AviatorCrashStageProps {
  flying: boolean;
  displayMult: number;
  targetMult: number;
  stake: number;
  outcome: GameRoundRecord | null;
}

export const AviatorCrashStage: React.FC<AviatorCrashStageProps> = ({
  flying,
  displayMult,
  targetMult,
  stake,
  outcome,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const progressRef = useRef(0);
  const particlesRef = useRef<{ x: number; y: number; vx: number; vy: number; life: number; color: string }[]>([]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(320, Math.floor(rect.width * dpr));
      canvas.height = Math.max(200, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const won = outcome ? Number(outcome.payout) > 0 : false;
    const crashed = Boolean(outcome && !won);

    if (flying) {
      progressRef.current = 0.08;
    } else if (outcome) {
      progressRef.current = Math.min(0.95, 0.25 + Math.log(Math.max(1.05, displayMult)) * 0.28);
      // Spawn burst particles on finish
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      const px = 42 + (w - 90) * progressRef.current;
      const py = h - 38 - Math.pow(progressRef.current, 1.45) * (h - 76);
      for (let i = 0; i < 28; i++) {
        const ang = (Math.PI * 2 * i) / 28;
        const spd = 1.5 + Math.random() * 4.5;
        particlesRef.current.push({
          x: px,
          y: py,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          life: 1,
          color: won ? "#34D399" : "#F87171",
        });
      }
    }

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;

      ctx.clearRect(0, 0, w, h);

      // Subtle tactical radar grid
      ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
      ctx.lineWidth = 1;
      for (let gx = 40; gx < w; gx += 64) {
        ctx.beginPath();
        ctx.moveTo(gx, 14);
        ctx.lineTo(gx, h - 24);
        ctx.stroke();
      }
      for (let gy = 28; gy < h - 24; gy += 44) {
        ctx.beginPath();
        ctx.moveTo(32, gy);
        ctx.lineTo(w - 16, gy);
        ctx.stroke();
      }

      if (flying) {
        progressRef.current = Math.min(0.92, progressRef.current + dt * 0.42);
      }

      const tMax = outcome || flying ? Math.max(0.08, progressRef.current) : 0.46;
      const startX = 36;
      const startY = h - 28;
      const spanW = w - 84;
      const spanH = h - 68;

      // Draw trajectory curve + glowing shaded area
      const steps = 40;
      const pts: { x: number; y: number }[] = [];
      for (let i = 0; i <= steps; i++) {
        const u = (i / steps) * tMax;
        pts.push({
          x: startX + spanW * u,
          y: startY - Math.pow(u, 1.45) * spanH,
        });
      }

      const areaGrad = ctx.createLinearGradient(0, 20, 0, startY);
      areaGrad.addColorStop(
        0,
        crashed ? "rgba(239, 68, 68, 0.35)" : won ? "rgba(16, 185, 129, 0.34)" : "rgba(250, 204, 21, 0.32)"
      );
      areaGrad.addColorStop(1, "rgba(10, 17, 40, 0.02)");

      ctx.beginPath();
      ctx.moveTo(pts[0].x, startY);
      pts.forEach((p) => ctx.lineTo(p.x, p.y));
      ctx.lineTo(pts[pts.length - 1].x, startY);
      ctx.closePath();
      ctx.fillStyle = areaGrad;
      ctx.fill();

      ctx.beginPath();
      pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.strokeStyle = crashed ? "#EF4444" : won ? "#34D399" : "#FACC15";
      ctx.lineWidth = 3.5;
      ctx.shadowBlur = 14;
      ctx.shadowColor = crashed ? "#EF4444" : "#FACC15";
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Jet sprite & afterburner particles at tip
      const tip = pts[pts.length - 1];
      const prevPt = pts[Math.max(0, pts.length - 3)];
      const angle = Math.atan2(tip.y - prevPt.y, tip.x - prevPt.x);

      if (flying) {
        particlesRef.current.push({
          x: tip.x - Math.cos(angle) * 14,
          y: tip.y - Math.sin(angle) * 14,
          vx: -Math.cos(angle) * (1.8 + Math.random() * 1.4) + (Math.random() - 0.5) * 0.7,
          vy: -Math.sin(angle) * (1.8 + Math.random() * 1.4) + (Math.random() - 0.5) * 0.7,
          life: 1,
          color: Math.random() > 0.4 ? "#FACC15" : "#FB923C",
        });
      }

      // Draw particles
      particlesRef.current = particlesRef.current.filter((p) => p.life > 0.04);
      for (const p of particlesRef.current) {
        p.x += p.vx;
        p.y += p.vy;
        p.life -= 0.032;
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.5 * p.life + 1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (!crashed) {
        ctx.save();
        ctx.translate(tip.x, tip.y);
        ctx.rotate(angle);
        // Supersonic delta-wing aircraft silhouette
        ctx.fillStyle = "#F8FAFC";
        ctx.beginPath();
        ctx.moveTo(20, 0);
        ctx.lineTo(-12, -9);
        ctx.lineTo(-7, -2);
        ctx.lineTo(-16, -6);
        ctx.lineTo(-14, 0);
        ctx.lineTo(-16, 6);
        ctx.lineTo(-7, 2);
        ctx.lineTo(-12, 9);
        ctx.closePath();
        ctx.fill();
        // Cockpit glass + Gold wing stripe
        ctx.fillStyle = "#38BDF8";
        ctx.beginPath();
        ctx.ellipse(5, 0, 5, 2.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#FACC15";
        ctx.fillRect(-10, -1.5, 11, 3);
        ctx.restore();
      }

      if (flying || particlesRef.current.length > 0) {
        rafId = requestAnimationFrame(render);
      }
    };

    rafId = requestAnimationFrame(render);
    window.addEventListener("resize", resize);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [flying, displayMult, outcome]);

  const won = outcome ? Number(outcome.payout) > 0 : false;
  const crashed = Boolean(outcome && !won);

  return (
    <div className="relative h-64 sm:h-72 rounded-2xl overflow-hidden border border-blue-900/70 bg-[#070C1D]">
      <img
        src={GAME_BACKDROP_ASSETS.aviatorSky}
        alt="Supersonic flight telemetry sky backdrop"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover opacity-55"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-[#050A18]/90 via-[#070C1D]/45 to-[#050A18]/65" />

      <canvas ref={canvasRef} className="relative z-10 w-full h-full block" />

      {/* CENTER TELEMETRY HUD */}
      <div className="absolute inset-0 z-20 pointer-events-none flex flex-col items-center justify-center px-4 text-center">
        <div
          className={`font-mono tabular-nums text-5xl sm:text-6xl font-black tracking-tight drop-shadow-[0_4px_20px_rgba(0,0,0,0.85)] ${
            flying
              ? "text-[#FACC15]"
              : won
              ? "text-emerald-400"
              : crashed
              ? "text-red-400"
              : "text-[#FACC15]"
          }`}
        >
          {displayMult.toFixed(2)}x
        </div>
        <div className="mt-2 px-3 py-1 rounded-lg bg-[#050A18]/80 border border-white/10 text-xs font-semibold text-slate-100">
          {flying
            ? `Climbing toward ${targetMult.toFixed(2)}x auto-cashout`
            : outcome
            ? won
              ? `Cashed ${formatNaira(outcome.payout)} before stall at ${displayMult.toFixed(2)}x`
              : `Jet stalled at ${displayMult.toFixed(2)}x · ${outcome.aiCommentary}`
            : `Ready for takeoff · Auto-Cashout ${targetMult.toFixed(2)}x (${formatNaira(stake * targetMult)})`}
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 2. DIAMOND MINES VAULT — PHOTOREALISTIC ARMORED VAULT MATRIX               */
/* -------------------------------------------------------------------------- */
interface DiamondMinesStageProps {
  session: ActiveMinesSession | null;
  revealedBombs: number[];
  busy: boolean;
  onRevealTile: (idx: number) => void;
}

export const DiamondMinesStage: React.FC<DiamondMinesStageProps> = ({
  session,
  revealedBombs,
  busy,
  onRevealTile,
}) => {
  const [vaultImgErr, setVaultImgErr] = useState(false);

  return (
    <div className="relative rounded-2xl overflow-hidden border border-yellow-400/35 p-3 sm:p-4 bg-[#070C1D]">
      {!vaultImgErr ? (
        <img
          src={ARCADE_HD_ASSETS.vaultMinesStage}
          alt="Armored diamond vault compartments with faceted gems"
          referrerPolicy="no-referrer"
          onError={() => setVaultImgErr(true)}
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
      ) : (
        <img
          src={GAME_BACKDROP_ASSETS.casinoFelt}
          alt="Luxury casino velvet table backdrop"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-40"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-br from-[#070C1D]/75 via-[#0A1128]/55 to-[#070C1D]/80" />

      <div className="relative z-10 grid grid-cols-5 gap-2 sm:gap-2.5 max-w-[440px] mx-auto">
        {Array.from({ length: 25 }, (_, idx) => {
          const isSafe = session?.revealedIndices.includes(idx);
          const isBomb = revealedBombs.includes(idx);
          return (
            <button
              key={idx}
              type="button"
              disabled={!session || isSafe || busy}
              onClick={() => onRevealTile(idx)}
              className={`aspect-square rounded-xl border flex flex-col items-center justify-center transition-all duration-200 cursor-pointer disabled:cursor-default relative overflow-hidden ${
                isBomb
                  ? "bg-gradient-to-br from-red-700/80 to-red-950/90 border-red-400 text-red-200 shadow-[0_0_20px_rgba(239,68,68,0.45)] scale-[0.98]"
                  : isSafe
                  ? "bg-gradient-to-br from-emerald-600/35 to-[#064E3B]/80 border-emerald-400 text-[#FACC15] shadow-[0_0_18px_rgba(52,211,153,0.4)]"
                  : session
                  ? "bg-gradient-to-br from-[#1E3A8A]/85 to-[#0F172A]/95 hover:from-[#2563EB] hover:to-[#1E3A8A] border-blue-500/50 hover:border-[#FACC15] text-blue-200 shadow-md active:scale-95"
                  : "bg-[#0F172A]/85 border-white/10 text-slate-500"
              }`}
            >
              {isBomb ? (
                <>
                  <Bomb className="w-6 h-6 text-red-300" />
                  <span className="text-[9px] font-mono font-bold text-red-200 mt-0.5">MINE</span>
                </>
              ) : isSafe ? (
                <>
                  <Gem className="w-6 h-6 text-[#FACC15] drop-shadow-[0_0_8px_rgba(250,204,21,0.85)]" />
                  <span className="text-[9px] font-mono font-bold text-emerald-300 mt-0.5">GEM</span>
                </>
              ) : (
                <div className="w-6 h-6 rounded-full border border-white/15 bg-white/5 flex items-center justify-center font-mono text-[10px]">
                  {idx + 1}
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 3. PLINKO TURBO DROP — 60FPS ANIMATED BALL PHYSICS PYRAMID                 */
/* -------------------------------------------------------------------------- */
interface PlinkoPhysicsStageProps {
  risk: "LOW" | "MEDIUM" | "HIGH";
  dropSeq: number;
  lastDrop: {
    slot: number;
    multiplier: number;
    pathDirs: number[];
    buckets: number[];
    round: GameRoundRecord;
  } | null;
  muted: boolean;
}

export const PlinkoPhysicsStage: React.FC<PlinkoPhysicsStageProps> = ({
  risk,
  dropSeq,
  lastDrop,
  muted,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [settledSlot, setSettledSlot] = useState<number | null>(null);

  const buckets =
    lastDrop?.buckets ||
    (risk === "LOW"
      ? [5.5, 2.2, 1.4, 1.1, 0.9, 1.1, 1.4, 2.2, 5.5]
      : risk === "MEDIUM"
      ? [12.0, 3.8, 1.8, 1.0, 0.5, 1.0, 1.8, 3.8, 12.0]
      : [28.0, 6.2, 2.1, 0.4, 0.2, 0.4, 2.1, 6.2, 28.0]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = 560;
    const height = 270;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const rows = 8;
    const pegSpacingX = 44;
    const pegSpacingY = 26;
    const topY = 30;
    const centerX = width / 2;

    const drawPegs = (activeRow = -1, hitX = -999, hitY = -999) => {
      ctx.clearRect(0, 0, width, height);
      for (let r = 0; r < rows; r++) {
        const pegsInRow = r + 2;
        const rowStartX = centerX - ((pegsInRow - 1) * pegSpacingX) / 2;
        const py = topY + r * pegSpacingY;
        for (let c = 0; c < pegsInRow; c++) {
          const px = rowStartX + c * pegSpacingX;
          const isHit = r === activeRow && Math.abs(px - hitX) < 16 && Math.abs(py - hitY) < 16;
          ctx.beginPath();
          ctx.arc(px, py, isHit ? 5.5 : 4, 0, Math.PI * 2);
          ctx.fillStyle = isHit ? "#FACC15" : "#E2E8F0";
          ctx.shadowBlur = isHit ? 12 : 4;
          ctx.shadowColor = isHit ? "#FACC15" : "rgba(56,189,248,0.5)";
          ctx.fill();
          ctx.shadowBlur = 0;
        }
      }
    };

    if (!lastDrop || dropSeq === 0) {
      setSettledSlot(null);
      drawPegs();
      return;
    }

    // Build bounce waypoints across 8 rows from pathDirs (0 = left, 1 = right)
    setSettledSlot(null);
    const waypoints: { x: number; y: number }[] = [{ x: centerX, y: 12 }];
    let rightCount = 0;
    for (let r = 0; r < rows; r++) {
      const dir = lastDrop.pathDirs[r] ?? 0;
      rightCount += dir;
      const colOffset = rightCount - (r + 1) / 2;
      waypoints.push({
        x: centerX + colOffset * pegSpacingX,
        y: topY + r * pegSpacingY + 14,
      });
    }
    const finalSlotX = centerX + (lastDrop.slot - 4) * pegSpacingX;
    waypoints.push({ x: finalSlotX, y: height - 10 });

    let step = 0;
    let subT = 0;
    let rafId = 0;
    const trail: { x: number; y: number }[] = [];

    const tick = () => {
      const from = waypoints[step];
      const to = waypoints[step + 1];
      if (!to) {
        drawPegs();
        setSettledSlot(lastDrop.slot);
        return;
      }

      subT += 0.22;
      if (subT >= 1) {
        step += 1;
        subT = 0;
        playGameSfx("tick", muted);
        rafId = requestAnimationFrame(tick);
        return;
      }

      // Parabolic bounce arc
      const bx = from.x + (to.x - from.x) * subT;
      const bounceLift = Math.sin(subT * Math.PI) * -9;
      const by = from.y + (to.y - from.y) * subT + bounceLift;

      trail.push({ x: bx, y: by });
      if (trail.length > 10) trail.shift();

      drawPegs(step, to.x, to.y - 14);

      // Motion ribbon
      trail.forEach((pt, idx) => {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 2 + (idx / trail.length) * 4, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(250, 204, 21, ${(idx + 1) / (trail.length * 2)})`;
        ctx.fill();
      });

      // Gold alloy sphere
      const ballGrad = ctx.createRadialGradient(bx - 2, by - 2, 1, bx, by, 8);
      ballGrad.addColorStop(0, "#FEF08A");
      ballGrad.addColorStop(0.55, "#FACC15");
      ballGrad.addColorStop(1, "#B45309");
      ctx.beginPath();
      ctx.arc(bx, by, 7.5, 0, Math.PI * 2);
      ctx.fillStyle = ballGrad;
      ctx.shadowBlur = 12;
      ctx.shadowColor = "#FACC15";
      ctx.fill();
      ctx.shadowBlur = 0;

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [dropSeq, lastDrop, muted]);

  return (
    <div className="relative rounded-2xl overflow-hidden border border-blue-900/70 p-4 space-y-3 bg-[#070C1D]">
      <img
        src={GAME_BACKDROP_ASSETS.casinoFelt}
        alt="Plinko luxury felt board"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover opacity-40"
      />
      <div className="relative z-10 flex justify-center">
        <canvas ref={canvasRef} className="w-full max-w-[560px] h-[250px] block" />
      </div>
      <div className="relative z-10 grid grid-cols-9 gap-1.5 max-w-[540px] mx-auto">
        {buckets.map((mult, idx) => {
          const hit = settledSlot === idx;
          return (
            <div
              key={idx}
              className={`py-2 rounded-lg text-center font-mono text-[11px] font-black border transition-transform ${
                hit
                  ? "bg-[#FACC15] text-[#0A1128] border-white scale-110 shadow-[0_0_16px_rgba(250,204,21,0.9)]"
                  : mult >= 5
                  ? "bg-amber-500/25 border-amber-400/50 text-amber-300"
                  : mult >= 1.4
                  ? "bg-[#1E3A8A]/75 border-blue-500/50 text-blue-100"
                  : "bg-[#0F172A]/90 border-blue-900/60 text-slate-300"
              }`}
            >
              {mult}x
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 4. AI HI-LO CARD ORACLE — LUXURY CASINO CARD TABLE                          */
/* -------------------------------------------------------------------------- */
interface HiLoCardStageProps {
  session: ActiveHiloSession | null;
  lastOutcome: GameRoundRecord | null;
}

const SUIT_ICONS = ["♠", "♥", "♦", "♣"] as const;

export const HiLoCardStage: React.FC<HiLoCardStageProps> = ({ session, lastOutcome }) => {
  const rankNum = session ? session.currentCard : 7;
  const suit = SUIT_ICONS[rankNum % SUIT_ICONS.length];
  const isRed = suit === "♥" || suit === "♦";
  const higherPct = session ? Math.round(((13 - session.currentCard) / 13) * 100) : 46;
  const lowerPct = session ? Math.round(((session.currentCard - 1) / 13) * 100) : 46;

  return (
    <div className="relative rounded-2xl overflow-hidden border border-yellow-400/30 p-5 bg-[#070C1D]">
      <img
        src={GAME_BACKDROP_ASSETS.casinoFelt}
        alt="Luxury Hi-Lo card felt table"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover opacity-55"
      />
      <div className="absolute inset-0 bg-gradient-to-r from-[#050A18]/85 via-[#070C1D]/60 to-[#050A18]/85" />

      <div className="relative z-10 flex flex-col sm:flex-row items-center justify-around gap-6">
        {/* Shoe Stack + Active Playing Card */}
        <div className="flex items-center gap-4">
          <div className="hidden sm:flex w-24 h-36 rounded-xl bg-gradient-to-br from-[#1E3A8A] to-[#0A1128] border-2 border-[#FACC15]/50 items-center justify-center shadow-xl">
            <span className="font-black text-xs text-[#FACC15] tracking-widest">SHOE</span>
          </div>

          <div className="w-36 h-48 rounded-2xl bg-white text-slate-900 shadow-[0_18px_40px_rgba(0,0,0,0.6)] border-2 border-yellow-300 p-3 flex flex-col justify-between transition-transform duration-200">
            <div className={`text-left font-mono font-black text-xl leading-none ${isRed ? "text-red-600" : "text-slate-900"}`}>
              {session ? session.currentLabel : "?"}
              <div className="text-base">{session ? suit : "★"}</div>
            </div>
            <div className={`text-center text-6xl leading-none ${isRed ? "text-red-600" : "text-slate-900"}`}>
              {session ? suit : "♠"}
            </div>
            <div className={`text-right font-mono font-black text-xl leading-none rotate-180 ${isRed ? "text-red-600" : "text-slate-900"}`}>
              {session ? session.currentLabel : "?"}
            </div>
          </div>
        </div>

        {/* Live Oracle Odds & Result Status */}
        <div className="w-full max-w-xs space-y-3 bg-[#0A1128]/85 border border-white/15 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="text-slate-300">Oracle Probability Gauge</span>
            <span className="font-mono text-[#FACC15]">
              {session ? `Streak ${session.streak}` : "Standby"}
            </span>
          </div>
          <div className="space-y-1.5 text-[11px] font-mono">
            <div className="flex justify-between text-emerald-300">
              <span>HIGHER WIN CHANCE</span>
              <span>{higherPct}%</span>
            </div>
            <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
              <div className="h-full bg-emerald-400 transition-all" style={{ width: `${higherPct}%` }} />
            </div>
            <div className="flex justify-between text-sky-300 pt-1">
              <span>LOWER WIN CHANCE</span>
              <span>{lowerPct}%</span>
            </div>
            <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
              <div className="h-full bg-sky-400 transition-all" style={{ width: `${lowerPct}%` }} />
            </div>
          </div>
          {lastOutcome && (
            <div className="text-[11px] text-slate-200 border-t border-white/10 pt-2">
              <strong className="text-[#FACC15]">{lastOutcome.outcome}:</strong> {lastOutcome.aiCommentary}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 5. PRECISION DICE SLIDER — TWO IVORY DICE & HUMAN FINGER TAP-TO-ROLL       */
/* -------------------------------------------------------------------------- */
interface PrecisionDiceStageProps {
  direction: "OVER" | "UNDER";
  threshold: number;
  rolling: boolean;
  lastRoll: { roll: number; multiplier: number; round: GameRoundRecord } | null;
  onTapToRoll?: () => void;
  canRoll?: boolean;
}

const ARCADE_DIE_PIPS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

export const PrecisionDiceStage: React.FC<PrecisionDiceStageProps> = ({
  direction,
  threshold,
  rolling,
  lastRoll,
  onTapToRoll,
  canRoll = false,
}) => {
  const [animNumber, setAnimNumber] = useState(50.0);
  const [bgErr, setBgErr] = useState(false);
  const [handErr, setHandErr] = useState(false);
  const [tapPress, setTapPress] = useState(false);

  useEffect(() => {
    if (!rolling) return;
    const id = setInterval(() => {
      setAnimNumber(Number((Math.random() * 99.99).toFixed(2)));
    }, 55);
    return () => clearInterval(id);
  }, [rolling]);

  const shownRoll = rolling ? animNumber : lastRoll ? lastRoll.roll : 50.0;
  const won = lastRoll ? Number(lastRoll.round.payout) > 0 : true;
  const diceA = (Math.floor(shownRoll) % 6) + 1;
  const diceB = (Math.floor(shownRoll * 1.7) % 6) + 1;

  const triggerFingerTap = () => {
    if (!onTapToRoll || !canRoll || rolling) return;
    setTapPress(true);
    setTimeout(() => setTapPress(false), 200);
    onTapToRoll();
  };

  return (
    <div className="relative rounded-2xl overflow-hidden border border-yellow-400/35 p-5 space-y-5 bg-[#070C1D]">
      {!bgErr ? (
        <img
          src={ARCADE_HD_ASSETS.diceHandAction}
          alt="Player hand rolling two carved ivory dice on green felt casino table"
          referrerPolicy="no-referrer"
          onError={() => setBgErr(true)}
          className="absolute inset-0 w-full h-full object-cover opacity-50"
        />
      ) : (
        <img
          src={GAME_BACKDROP_ASSETS.casinoFelt}
          alt="Precision dice table felt"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-45"
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-b from-[#050A18]/65 via-[#070C1D]/45 to-[#050A18]/85 pointer-events-none" />

      <div className="relative z-10 flex flex-wrap items-center justify-center gap-5 py-2">
        {/* Clickable Dual Ivory Dice + Finger Tap */}
        <div
          role={canRoll && onTapToRoll ? "button" : undefined}
          tabIndex={canRoll && onTapToRoll ? 0 : -1}
          onClick={triggerFingerTap}
          onKeyDown={(e) => {
            if ((e.key === "Enter" || e.key === " ") && canRoll && onTapToRoll) {
              e.preventDefault();
              triggerFingerTap();
            }
          }}
          className={`flex items-center gap-3.5 px-4 py-3 rounded-2xl bg-[#050A18]/80 border ${
            canRoll && onTapToRoll
              ? "border-[#FACC15] cursor-pointer hover:shadow-[0_0_24px_rgba(250,204,21,0.35)]"
              : "border-white/15"
          }`}
        >
          {[diceA, diceB].map((val, idx) => (
            <div
              key={idx}
              className={`w-16 h-16 rounded-2xl bg-gradient-to-br from-[#FFFDF7] to-[#E8DCC0] border-2 border-[#D4C3A3] p-2.5 grid grid-cols-3 grid-rows-3 gap-0.5 shadow-2xl transition-transform duration-150 ${
                rolling || tapPress ? "scale-95" : ""
              }`}
            >
              {Array.from({ length: 9 }, (_, cell) => (
                <div key={cell} className="flex items-center justify-center">
                  {(ARCADE_DIE_PIPS[val] || []).includes(cell) && (
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${
                        val === 1 || val === 6 ? "bg-[#991B1B]" : "bg-[#1C1917]"
                      }`}
                    />
                  )}
                </div>
              ))}
            </div>
          ))}

          {onTapToRoll && (
            <div
              className={`flex flex-col items-center transition-transform duration-150 ${
                tapPress ? "translate-y-1.5 scale-95" : ""
              }`}
            >
              {!handErr ? (
                <div className="w-12 h-12 rounded-full overflow-hidden border-2 border-[#FACC15] shadow-lg">
                  <img
                    src={ARCADE_HD_ASSETS.humanFingerTap}
                    alt="Tap ivory dice to roll"
                    referrerPolicy="no-referrer"
                    onError={() => setHandErr(true)}
                    className="w-full h-full object-cover"
                  />
                </div>
              ) : (
                <Hand className="w-6 h-6 text-[#FACC15]" />
              )}
              <span className="text-[10px] font-black text-[#FACC15] mt-1 whitespace-nowrap">
                {canRoll ? "TAP DICE" : "LOCK BET"}
              </span>
            </div>
          )}
        </div>

        <div className="text-left bg-[#050A18]/80 border border-white/15 rounded-2xl px-4 py-3">
          <div className="text-[11px] font-bold text-slate-300 uppercase">Live Roll Telemetry</div>
          <div
            className={`font-mono tabular-nums text-4xl font-black ${
              rolling ? "text-[#FACC15]" : won ? "text-emerald-400" : "text-red-400"
            }`}
          >
            {shownRoll.toFixed(2)}
          </div>
        </div>
      </div>

      {/* Interactive Probability Rail 0..100 */}
      <div className="relative z-10 bg-[#050A18]/90 border border-white/15 rounded-xl p-3 space-y-2">
        <div className="relative h-5 rounded-lg overflow-hidden bg-red-500/35 border border-white/10">
          {direction === "OVER" ? (
            <div
              className="absolute top-0 bottom-0 right-0 bg-emerald-500/60"
              style={{ left: `${threshold}%` }}
            />
          ) : (
            <div
              className="absolute top-0 bottom-0 left-0 bg-emerald-500/60"
              style={{ width: `${threshold}%` }}
            />
          )}
          <div
            className="absolute top-0 bottom-0 w-1.5 bg-[#FACC15] shadow-[0_0_12px_#FACC15] transition-all duration-300"
            style={{ left: `calc(${Math.min(99, Math.max(1, shownRoll))}% - 3px)` }}
          />
        </div>
        <div className="flex justify-between font-mono text-[11px] text-slate-300">
          <span>0.00</span>
          <span className="text-[#FACC15] font-bold">
            Target: {direction} {threshold.toFixed(2)}
          </span>
          <span>99.99</span>
        </div>
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 6. ADS GOLD #0 WHEEL — 60FPS ROTATING LUXURY ROULETTE WHEEL                */
/* -------------------------------------------------------------------------- */
interface GoldWheelStageProps {
  spinSeq: number;
  lastSpin: { slot: number; landed: string; round: GameRoundRecord } | null;
  muted: boolean;
}

export const GoldWheelStage: React.FC<GoldWheelStageProps> = ({ spinSeq, lastSpin, muted }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const angleRef = useRef<number>(-Math.PI / 2);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = 270;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const sectors = 10;
    const sectorAngle = (Math.PI * 2) / sectors;

    const drawWheel = (rot: number) => {
      ctx.clearRect(0, 0, size, size);
      const cx = size / 2;
      const cy = size / 2;
      const radius = 112;

      // Outer brass bezel
      ctx.beginPath();
      ctx.arc(cx, cy, radius + 12, 0, Math.PI * 2);
      ctx.fillStyle = "#1E293B";
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = "#FACC15";
      ctx.stroke();

      for (let i = 0; i < sectors; i++) {
        const a0 = rot + i * sectorAngle;
        const a1 = a0 + sectorAngle;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, radius, a0, a1);
        ctx.closePath();

        ctx.fillStyle = i === 0 ? "#F59E0B" : i % 2 === 0 ? "#1E3A8A" : "#FACC15";
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = "#0A1128";
        ctx.stroke();

        // Sector number text
        const mid = (a0 + a1) / 2;
        ctx.save();
        ctx.translate(cx + Math.cos(mid) * (radius * 0.72), cy + Math.sin(mid) * (radius * 0.72));
        ctx.rotate(mid + Math.PI / 2);
        ctx.fillStyle = i === 0 || i % 2 !== 0 ? "#0A1128" : "#FFFFFF";
        ctx.font = "900 14px monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(`#${i}`, 0, 0);
        ctx.restore();
      }

      // Inner hub
      ctx.beginPath();
      ctx.arc(cx, cy, 28, 0, Math.PI * 2);
      ctx.fillStyle = "#0A1128";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#FACC15";
      ctx.stroke();
      ctx.fillStyle = "#FACC15";
      ctx.font = "900 10px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("ADS #0", cx, cy);

      // Top pointer triangle at 12 o'clock (-PI/2)
      ctx.beginPath();
      ctx.moveTo(cx, 12);
      ctx.lineTo(cx - 9, 0);
      ctx.lineTo(cx + 9, 0);
      ctx.closePath();
      ctx.fillStyle = "#EF4444";
      ctx.fill();
    };

    if (!lastSpin || spinSeq === 0) {
      drawWheel(angleRef.current);
      return;
    }

    // Align target sector midpoint to -Math.PI / 2 (top)
    const targetSectorMid = (lastSpin.slot + 0.5) * sectorAngle;
    const baseTargetRot = -Math.PI / 2 - targetSectorMid;
    const startRot = angleRef.current;
    const fullSpins = Math.PI * 2 * 4;
    const deltaNormalized = ((baseTargetRot - startRot) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
    const endRot = startRot + fullSpins + deltaNormalized;

    const startTime = performance.now();
    const duration = 1150;
    let lastTickSector = -1;
    let rafId = 0;

    const animate = (now: number) => {
      const elapsed = Math.min(1, (now - startTime) / duration);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - elapsed, 3);
      const cur = startRot + (endRot - startRot) * eased;
      angleRef.current = cur;
      const curSector = Math.floor(Math.abs(cur) / sectorAngle);
      if (curSector !== lastTickSector && elapsed < 0.95) {
        lastTickSector = curSector;
        playGameSfx("wheel", muted);
      }
      drawWheel(cur);
      if (elapsed < 1) {
        rafId = requestAnimationFrame(animate);
      }
    };

    rafId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(rafId);
  }, [spinSeq, lastSpin, muted]);

  return (
    <div className="relative rounded-2xl overflow-hidden border border-yellow-400/30 p-4 flex flex-col sm:flex-row items-center justify-around gap-4 bg-[#070C1D]">
      <img
        src={GAME_BACKDROP_ASSETS.casinoFelt}
        alt="Gold Wheel Luxury Felt"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover opacity-45"
      />
      <div className="relative z-10">
        <canvas ref={canvasRef} className="w-[240px] h-[240px] sm:w-[270px] sm:h-[270px] block" />
      </div>
      <div className="relative z-10 max-w-xs space-y-2 bg-[#0A1128]/90 border border-white/15 rounded-xl p-4 text-xs">
        <div className="font-black text-[#FACC15] flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4" /> Wheel Payout Table
        </div>
        <div className="flex justify-between font-mono text-slate-200">
          <span>Odd Pockets (Yellow)</span>
          <strong className="text-[#FACC15]">1.92x</strong>
        </div>
        <div className="flex justify-between font-mono text-slate-200">
          <span>Even Pockets (Royal Blue)</span>
          <strong className="text-sky-300">1.92x</strong>
        </div>
        <div className="flex justify-between font-mono text-amber-300">
          <span>Pocket #0 (Gold Jackpot)</span>
          <strong>8.00x</strong>
        </div>
        {lastSpin && (
          <div className="pt-2 border-t border-white/10 text-slate-200">
            Result: <strong className="text-[#FACC15]">#{lastSpin.slot} ({lastSpin.landed})</strong> —{" "}
            {lastSpin.round.aiCommentary}
          </div>
        )}
      </div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 7. PENALTY SHOOTOUT PRO — STADIUM GOALKEEPER DIVE & CURVED BALL FLIGHT     */
/* -------------------------------------------------------------------------- */
interface PenaltyShootoutStageProps {
  busy: boolean;
  kickSeq: number;
  chosenZone: string | null;
  lastKick: { keeperDive: string; round: GameRoundRecord } | null;
  onKickZone: (zone: string) => void;
  disabled: boolean;
}

const ZONE_COORDS: Record<string, { xPct: number; yPct: number; label: string }> = {
  TOP_LEFT: { xPct: 20, yPct: 26, label: "Top Left" },
  CENTER: { xPct: 50, yPct: 22, label: "Top Center" },
  TOP_RIGHT: { xPct: 80, yPct: 26, label: "Top Right" },
  BOTTOM_LEFT: { xPct: 22, yPct: 72, label: "Low Left" },
  BOTTOM_RIGHT: { xPct: 78, yPct: 72, label: "Low Right" },
};

export const PenaltyShootoutStage: React.FC<PenaltyShootoutStageProps> = ({
  busy,
  chosenZone,
  lastKick,
  onKickZone,
  disabled,
}) => {
  const targetCoord = chosenZone ? ZONE_COORDS[chosenZone] : null;
  const keeperCoord = lastKick ? ZONE_COORDS[lastKick.keeperDive] : null;
  const won = lastKick ? Number(lastKick.round.payout) > 0 : false;

  return (
    <div className="relative rounded-2xl overflow-hidden border border-blue-900/70 bg-[#070C1D] p-4 sm:p-5 space-y-3">
      <img
        src={GAME_BACKDROP_ASSETS.footballStadium}
        alt="Night stadium penalty shootout"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover opacity-50"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-[#050A18]/90 via-[#050A18]/45 to-[#050A18]/75" />

      {/* GOALFRAME INTERACTIVE ARENA */}
      <div className="relative z-10 h-60 sm:h-64 max-w-xl mx-auto border-t-[6px] border-x-[6px] border-white/95 border-b-4 border-b-emerald-400/80 rounded-t-xl bg-black/35 backdrop-blur-[1px] overflow-hidden">
        {/* Net grid pattern */}
        <div
          className="absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              "linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)",
            backgroundSize: "22px 22px",
          }}
        />

        {/* Animated AI Goalkeeper Silhouette */}
        <div
          className="absolute w-14 h-20 -translate-x-1/2 -translate-y-1/2 transition-all duration-300 ease-out pointer-events-none flex flex-col items-center justify-center"
          style={{
            left: `${keeperCoord ? keeperCoord.xPct : 50}%`,
            top: `${keeperCoord ? keeperCoord.yPct : 58}%`,
            transform: `translate(-50%, -50%) rotate(${
              keeperCoord
                ? keeperCoord.xPct < 45
                  ? "-28deg"
                  : keeperCoord.xPct > 55
                  ? "28deg"
                  : "0deg"
                : "0deg"
            })`,
          }}
        >
          <div className="w-4 h-4 rounded-full bg-[#FACC15] border-2 border-[#0A1128]" />
          <div className="w-9 h-9 rounded-lg bg-[#1E3A8A] border-2 border-white flex items-center justify-center text-[9px] font-black text-[#FACC15] shadow-lg">
            GK
          </div>
        </div>

        {/* Ball Position After Strike */}
        {targetCoord && (
          <div
            className="absolute w-7 h-7 rounded-full bg-white border-2 border-[#0A1128] shadow-[0_0_16px_rgba(255,255,255,0.9)] -translate-x-1/2 -translate-y-1/2 transition-all duration-300 pointer-events-none flex items-center justify-center text-[10px]"
            style={{ left: `${targetCoord.xPct}%`, top: `${targetCoord.yPct}%` }}
          >
            ⚽
          </div>
        )}

        {/* Clickable 5-Zone Targets */}
        {Object.entries(ZONE_COORDS).map(([id, z]) => (
          <button
            key={id}
            type="button"
            disabled={disabled || busy}
            onClick={() => onKickZone(id)}
            style={{ left: `${z.xPct}%`, top: `${z.yPct}%` }}
            className={`absolute -translate-x-1/2 -translate-y-1/2 px-3 py-2 rounded-xl border text-[11px] font-black transition-all cursor-pointer disabled:opacity-50 ${
              chosenZone === id
                ? won
                  ? "bg-emerald-500 text-[#0A1128] border-white shadow-lg"
                  : "bg-red-500 text-white border-white shadow-lg"
                : "bg-[#0A1128]/75 hover:bg-[#FACC15] hover:text-[#0A1128] text-white border-yellow-400/50"
            }`}
          >
            {z.label}
          </button>
        ))}
      </div>

      {lastKick && (
        <div className="relative z-10 text-center text-xs text-slate-200 bg-[#050A18]/85 border border-white/10 rounded-xl px-3 py-2 max-w-xl mx-auto">
          <strong className={won ? "text-emerald-400" : "text-red-400"}>{lastKick.round.outcome}</strong> —{" "}
          {lastKick.round.aiCommentary}
        </div>
      )}
    </div>
  );
};
