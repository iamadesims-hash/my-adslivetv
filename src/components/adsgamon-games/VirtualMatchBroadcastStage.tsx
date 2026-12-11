import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  BarChart3,
  CheckCircle2,
  Eye,
  Flame,
  Shield,
  Sliders,
  Tv,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";
import { formatNaira } from "../adsgamon/types";
import { VSPORTS_HD_BROADCAST_ASSETS } from "./gameMediaAssets";
import {
  VirtualFixture,
  VirtualLiveActor,
  VirtualLiveArenaSnapshot,
  VirtualSportType,
} from "./types";

export interface SettledMatchFlash {
  fixtureId: string;
  matchName: string;
  sport: VirtualSportType;
  score: string;
  won: boolean;
  payout: number;
  stake: number;
  target: string;
  commentary: string;
  coinsEarned: number;
  timeline: { minute: number; text: string }[];
}

interface VirtualMatchBroadcastStageProps {
  fixture: VirtualFixture | null;
  liveArena: VirtualLiveArenaSnapshot | null;
  lastFlash: SettledMatchFlash | null;
  muted: boolean;
  onToggleMute: () => void;
  onTacticalCall?: (fixtureId: string, side: "HOME" | "AWAY", tactic: string) => Promise<void> | void;
}

const LIVE_HD_BY_SPORT: Record<VirtualSportType, string> = {
  FOOTBALL: VSPORTS_HD_BROADCAST_ASSETS.footballAction,
  BASKETBALL: VSPORTS_HD_BROADCAST_ASSETS.basketballAction,
  TENNIS: VSPORTS_HD_BROADCAST_ASSETS.tennisAction,
  MOTORSPORT: VSPORTS_HD_BROADCAST_ASSETS.f1RaceAction,
};

function drawArticulatedAthlete(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  actor: VirtualLiveActor,
  phase: number,
  sport: VirtualSportType
) {
  const speed = Math.hypot(actor.vx || 0, actor.vy || 0);
  const stride = Math.sin(phase * 10 + actor.num) * Math.min(1, 0.35 + speed * 0.14);
  const isHero =
    actor.hasBall ||
    actor.action === "SHOOT" ||
    actor.action === "CELEBRATE" ||
    actor.action === "SHOOT_3PT";

  ctx.save();
  ctx.translate(x, y);

  ctx.beginPath();
  ctx.ellipse(0, 12, 8, 3.2, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(0, 0, 0, 0.48)";
  ctx.fill();

  if (isHero) {
    ctx.beginPath();
    ctx.arc(0, 2, 16, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(250, 204, 21, 0.9)";
    ctx.lineWidth = 1.9;
    ctx.stroke();
  }

  ctx.strokeStyle = actor.palette?.accent || "#0F172A";
  ctx.lineWidth = 2.6;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-2.5, 4);
  ctx.lineTo(-3.5 - stride * 4.2, 11.5);
  ctx.moveTo(2.5, 4);
  ctx.lineTo(3.5 + stride * 4.2, 11.5);
  ctx.stroke();

  ctx.beginPath();
  ctx.roundRect(-6.5, -6, 13, 11, 3.5);
  ctx.fillStyle = actor.palette?.primary || "#FACC15";
  ctx.fill();
  ctx.strokeStyle = actor.palette?.secondary || "#0F172A";
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.strokeStyle = actor.palette?.secondary || "#FFFFFF";
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.moveTo(-6.5, -3.5);
  ctx.lineTo(-9.5, 1 + stride * 3);
  ctx.moveTo(6.5, -3.5);
  if (sport === "TENNIS" && actor.action === "FOREHAND_STRIKE") {
    ctx.lineTo(12, -8);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(14.5, -10.5, 3.4, 4.6, 0.4, 0, Math.PI * 2);
    ctx.strokeStyle = "#E2E8F0";
    ctx.lineWidth = 1.3;
    ctx.stroke();
  } else {
    ctx.lineTo(9.5, 1 - stride * 3);
    ctx.stroke();
  }

  const skinTone = actor.num % 3 === 0 ? "#8D5524" : actor.num % 2 === 0 ? "#D2996C" : "#F1C27D";
  ctx.beginPath();
  ctx.arc(0, -10, 4.1, 0, Math.PI * 2);
  ctx.fillStyle = skinTone;
  ctx.fill();
  ctx.strokeStyle = "rgba(15, 23, 42, 0.85)";
  ctx.lineWidth = 1;
  ctx.stroke();

  const lightPrimary =
    actor.palette?.primary === "#F8FAFC" ||
    actor.palette?.primary === "#FFFFFF" ||
    actor.palette?.primary === "#FACC15";
  ctx.fillStyle = lightPrimary ? "#0F172A" : "#FFFFFF";
  ctx.font = "900 7.5px ui-sans-serif, system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(actor.num), 0, -0.2);

  const tagText = `${actor.name}`;
  ctx.font = "700 8px ui-sans-serif, system-ui, sans-serif";
  const tw = ctx.measureText(tagText).width + 8;
  ctx.fillStyle = "rgba(8, 12, 24, 0.84)";
  ctx.beginPath();
  ctx.roundRect(-tw / 2, 13.5, tw, 11, 3);
  ctx.fill();
  ctx.fillStyle = isHero ? "#FACC15" : "#E2E8F0";
  ctx.fillText(tagText, 0, 19.2);

  ctx.restore();
}

function drawF1Car(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  angle: number,
  actor: VirtualLiveActor,
  phase: number
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);

  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.beginPath();
  ctx.roundRect(-16, -7, 32, 16, 4);
  ctx.fill();

  if (actor.drs) {
    for (let s = 0; s < 5; s++) {
      const sx = -18 - ((phase * 60 + s * 7) % 18);
      const sy = Math.sin(phase * 30 + s) * 3.5;
      ctx.fillStyle = s % 2 === 0 ? "#FACC15" : "#FB923C";
      ctx.fillRect(sx, sy, 4, 1.4);
    }
  }

  ctx.fillStyle = "#0F172A";
  ctx.fillRect(-12, -8.5, 7, 3);
  ctx.fillRect(-12, 5.5, 7, 3);
  ctx.fillRect(6, -8, 6.5, 2.8);
  ctx.fillRect(6, 5.2, 6.5, 2.8);

  ctx.beginPath();
  ctx.moveTo(-14, -4.5);
  ctx.lineTo(13, -3.5);
  ctx.lineTo(17, 0);
  ctx.lineTo(13, 3.5);
  ctx.lineTo(-14, 4.5);
  ctx.closePath();
  ctx.fillStyle = actor.palette?.primary || "#EF4444";
  ctx.fill();
  ctx.strokeStyle = actor.palette?.secondary || "#FACC15";
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, 2.8, 0, Math.PI * 2);
  ctx.fillStyle = actor.palette?.secondary || "#FFFFFF";
  ctx.fill();

  ctx.restore();

  ctx.save();
  ctx.font = "800 8.5px ui-sans-serif, system-ui, sans-serif";
  const label = `${actor.pos} · #${actor.num} ${actor.name}${actor.drs ? " DRS" : ""}`;
  const lw = ctx.measureText(label).width + 10;
  ctx.fillStyle = "rgba(8, 12, 24, 0.88)";
  ctx.beginPath();
  ctx.roundRect(cx - lw / 2, cy - 24, lw, 13, 3);
  ctx.fill();
  ctx.strokeStyle = actor.palette?.primary || "#38BDF8";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = actor.drs ? "#FACC15" : "#F8FAFC";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, cx, cy - 17.5);
  ctx.restore();
}

interface StatBarProps {
  label: string;
  homeVal: string | number;
  awayVal: string | number;
  homePct: number;
}

const StatComparisonBar: React.FC<StatBarProps> = ({ label, homeVal, awayVal, homePct }) => {
  const clamped = Math.min(92, Math.max(8, homePct));
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px] font-black tabular-nums">
        <span className="text-amber-300">{homeVal}</span>
        <span className="text-[10px] uppercase tracking-wider text-slate-400">{label}</span>
        <span className="text-sky-300">{awayVal}</span>
      </div>
      <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden flex">
        <div className="h-full bg-amber-400 transition-all duration-300" style={{ width: `${clamped}%` }} />
        <div className="h-full bg-sky-400 flex-1 transition-all duration-300" />
      </div>
    </div>
  );
};

export const VirtualMatchBroadcastStage: React.FC<VirtualMatchBroadcastStageProps> = ({
  fixture,
  liveArena,
  lastFlash,
  muted,
  onToggleMute,
  onTacticalCall,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [displayMode, setDisplayMode] = useState<"BROADCAST" | "TACTICAL" | "MATCH_CENTER">("BROADCAST");
  const [coachSide, setCoachSide] = useState<"HOME" | "AWAY">("HOME");
  const [callingTactic, setCallingTactic] = useState<string | null>(null);
  const smoothPositionsRef = useRef<Record<string, { x: number; y: number }>>({});

  const arenaDataRef = useRef({
    fixture,
    liveArena,
    displayMode,
  });
  arenaDataRef.current = { fixture, liveArena, displayMode };

  const activeBanner = useMemo(() => {
    if (!fixture || !liveArena) return null;
    return liveArena.activeEventBanner?.[fixture.id] || null;
  }, [fixture, liveArena]);

  const activeScore = useMemo(() => {
    if (!fixture) return null;
    return (
      liveArena?.liveScores?.[fixture.id] || {
        home: 0,
        away: 0,
        display: fixture.sport === "MOTORSPORT" ? "GRID" : "0 - 0",
        clock: liveArena?.phase === "PREMATCH" ? "PRE" : "LIVE",
      }
    );
  }, [fixture, liveArena]);

  const activeStats = useMemo(() => {
    if (!fixture || !liveArena?.liveStatsByFixture) return null;
    return liveArena.liveStatsByFixture[fixture.id] || null;
  }, [fixture, liveArena]);

  const activeTactics = useMemo(() => {
    if (!fixture || !liveArena?.tacticsByFixture) return null;
    return liveArena.tacticsByFixture[fixture.id] || null;
  }, [fixture, liveArena]);

  const currentActors = useMemo(() => {
    if (!fixture) return [];
    return liveArena?.actorsByFixture?.[fixture.id] || [];
  }, [fixture, liveArena]);

  const backdropImage = useMemo(() => {
    if (!fixture) return VSPORTS_HD_BROADCAST_ASSETS.stadiumTunnel;
    if (activeBanner?.kind === "GOAL" || liveArena?.phase === "FULL_TIME") {
      return VSPORTS_HD_BROADCAST_ASSETS.goalCelebration;
    }
    if (liveArena?.phase === "PREMATCH") {
      return VSPORTS_HD_BROADCAST_ASSETS.stadiumTunnel;
    }
    return LIVE_HD_BY_SPORT[fixture.sport];
  }, [fixture, activeBanner, liveArena?.phase]);

  useEffect(() => {
    if (displayMode === "MATCH_CENTER") return;
    const canvas = canvasRef.current;
    if (!canvas || !fixture) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(420, Math.floor(rect.width * dpr));
      canvas.height = Math.max(260, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    let rafId = 0;
    const startMs = performance.now();

    const getSmoothCoord = (key: string, targetX: number, targetY: number, lerp = 0.16) => {
      const prev = smoothPositionsRef.current[key];
      if (!prev) {
        smoothPositionsRef.current[key] = { x: targetX, y: targetY };
        return smoothPositionsRef.current[key];
      }
      prev.x += (targetX - prev.x) * lerp;
      prev.y += (targetY - prev.y) * lerp;
      return prev;
    };

    const renderFrame = (nowMs: number) => {
      const t = (nowMs - startMs) / 1000;
      const { fixture: fx, liveArena: la, displayMode: mode } = arenaDataRef.current;
      if (!fx) return;

      const rect = canvas.getBoundingClientRect();
      const w = rect.width || 680;
      const h = rect.height || 340;
      ctx.clearRect(0, 0, w, h);

      const opacityOverlay = mode === "TACTICAL" ? 0.88 : 0.42;
      const actors: VirtualLiveActor[] = la?.actorsByFixture?.[fx.id] || [];
      const ball = la?.ballByFixture?.[fx.id] || { x: 50, y: 50, speedKmh: 0, arcHeight: 0 };

      if (fx.sport === "FOOTBALL") {
        const padX = 28;
        const padY = 26;
        const pw = w - padX * 2;
        const ph = h - padY * 2;

        const stripeCount = 10;
        for (let s = 0; s < stripeCount; s++) {
          ctx.fillStyle =
            s % 2 === 0
              ? `rgba(6, 78, 59, ${opacityOverlay})`
              : `rgba(4, 120, 87, ${opacityOverlay * 0.82})`;
          ctx.fillRect(padX + (pw / stripeCount) * s, padY, pw / stripeCount, ph);
        }

        ctx.strokeStyle = "rgba(255, 255, 255, 0.56)";
        ctx.lineWidth = 1.6;
        ctx.strokeRect(padX, padY, pw, ph);
        ctx.beginPath();
        ctx.moveTo(w / 2, padY);
        ctx.lineTo(w / 2, padY + ph);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(w / 2, h / 2, Math.min(pw, ph) * 0.16, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeRect(padX, h / 2 - ph * 0.27, pw * 0.14, ph * 0.54);
        ctx.strokeRect(padX + pw - pw * 0.14, h / 2 - ph * 0.27, pw * 0.14, ph * 0.54);

        const positioned = actors.map((a) => {
          const sx = padX + (a.x / 100) * pw;
          const sy = padY + (a.y / 100) * ph;
          const sm = getSmoothCoord(a.id, sx, sy, 0.18);
          return { actor: a, px: sm.x, py: sm.y };
        });
        positioned.sort((a, b) => a.py - b.py);
        for (const p of positioned) {
          drawArticulatedAthlete(ctx, p.px, p.py, p.actor, t, "FOOTBALL");
        }

        const bx = padX + (ball.x / 100) * pw;
        const by = padY + (ball.y / 100) * ph;
        const smBall = getSmoothCoord(`ball_${fx.id}`, bx, by, 0.26);
        ctx.beginPath();
        ctx.ellipse(smBall.x, smBall.y + 4, 4.8, 2, 0, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(0,0,0,0.45)";
        ctx.fill();
        ctx.beginPath();
        ctx.arc(smBall.x, smBall.y - (ball.arcHeight || 0) * 0.6, 5.4, 0, Math.PI * 2);
        ctx.fillStyle = "#FFFFFF";
        ctx.fill();
        ctx.strokeStyle = "#0F172A";
        ctx.lineWidth = 1.4;
        ctx.stroke();
      } else if (fx.sport === "BASKETBALL") {
        const padX = 32;
        const padY = 26;
        const pw = w - padX * 2;
        const ph = h - padY * 2;

        ctx.fillStyle = `rgba(120, 62, 22, ${opacityOverlay})`;
        ctx.beginPath();
        ctx.roundRect(padX, padY, pw, ph, 10);
        ctx.fill();

        ctx.strokeStyle = "rgba(253, 224, 71, 0.58)";
        ctx.lineWidth = 1.8;
        ctx.strokeRect(padX, padY, pw, ph);
        ctx.beginPath();
        ctx.moveTo(w / 2, padY);
        ctx.lineTo(w / 2, padY + ph);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(w / 2, h / 2, ph * 0.17, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeRect(padX, h / 2 - ph * 0.2, pw * 0.16, ph * 0.4);
        ctx.strokeRect(padX + pw - pw * 0.16, h / 2 - ph * 0.2, pw * 0.16, ph * 0.4);
        ctx.beginPath();
        ctx.arc(padX + 14, h / 2, 7, 0, Math.PI * 2);
        ctx.arc(padX + pw - 14, h / 2, 7, 0, Math.PI * 2);
        ctx.strokeStyle = "#FB923C";
        ctx.lineWidth = 2.4;
        ctx.stroke();

        const positioned = actors.map((a) => {
          const sx = padX + (a.x / 100) * pw;
          const sy = padY + (a.y / 100) * ph;
          const sm = getSmoothCoord(a.id, sx, sy, 0.2);
          return { actor: a, px: sm.x, py: sm.y };
        });
        positioned.sort((a, b) => a.py - b.py);
        for (const p of positioned) {
          drawArticulatedAthlete(ctx, p.px, p.py, p.actor, t, "BASKETBALL");
        }

        const bx = padX + (ball.x / 100) * pw;
        const by = padY + (ball.y / 100) * ph;
        const smBall = getSmoothCoord(`ball_${fx.id}`, bx, by, 0.28);
        ctx.beginPath();
        ctx.arc(smBall.x, smBall.y - (ball.arcHeight || 0) * 0.7, 6.2, 0, Math.PI * 2);
        ctx.fillStyle = "#F97316";
        ctx.fill();
        ctx.strokeStyle = "#0F172A";
        ctx.lineWidth = 1.4;
        ctx.stroke();
      } else if (fx.sport === "TENNIS") {
        const padX = 44;
        const padY = 30;
        const pw = w - padX * 2;
        const ph = h - padY * 2;

        ctx.fillStyle = `rgba(12, 74, 110, ${opacityOverlay})`;
        ctx.fillRect(padX, padY, pw, ph);
        ctx.strokeStyle = "rgba(255, 255, 255, 0.75)";
        ctx.lineWidth = 1.8;
        ctx.strokeRect(padX, padY, pw, ph);
        ctx.strokeRect(padX, padY + ph * 0.14, pw, ph * 0.72);
        ctx.strokeRect(padX + pw * 0.22, padY + ph * 0.14, pw * 0.56, ph * 0.72);
        ctx.beginPath();
        ctx.moveTo(padX + pw * 0.22, h / 2);
        ctx.lineTo(padX + pw * 0.78, h / 2);
        ctx.stroke();

        ctx.strokeStyle = "#F8FAFC";
        ctx.lineWidth = 3;
        ctx.setLineDash([5, 3]);
        ctx.beginPath();
        ctx.moveTo(w / 2, padY - 6);
        ctx.lineTo(w / 2, padY + ph + 6);
        ctx.stroke();
        ctx.setLineDash([]);

        for (const a of actors) {
          const sx = padX + (a.x / 100) * pw;
          const sy = padY + (a.y / 100) * ph;
          const sm = getSmoothCoord(a.id, sx, sy, 0.22);
          drawArticulatedAthlete(ctx, sm.x, sm.y, a, t, "TENNIS");
        }

        const bx = padX + (ball.x / 100) * pw;
        const by = padY + (ball.y / 100) * ph;
        const smBall = getSmoothCoord(`ball_${fx.id}`, bx, by, 0.32);
        ctx.beginPath();
        ctx.arc(smBall.x, smBall.y - (ball.arcHeight || 0) * 0.55, 5.2, 0, Math.PI * 2);
        ctx.fillStyle = "#BEF264";
        ctx.shadowColor = "#BEF264";
        ctx.shadowBlur = 10;
        ctx.fill();
        ctx.shadowBlur = 0;
      } else {
        const cx = w / 2;
        const cy = h / 2 + 4;
        const rx = w * 0.37;
        const ry = h * 0.31;

        const trackPt = (prog: number, laneShift = 0) => {
          const ang = prog * Math.PI * 2 - Math.PI / 2;
          const wave = Math.sin(ang * 2) * 16;
          return {
            x: cx + Math.cos(ang) * (rx + wave + laneShift),
            y: cy + Math.sin(ang) * (ry + laneShift * 0.7),
            angle: ang + Math.PI / 2,
          };
        };

        ctx.beginPath();
        for (let s = 0; s <= 80; s++) {
          const pt = trackPt(s / 80);
          if (s === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.closePath();
        ctx.strokeStyle = `rgba(15, 23, 42, ${mode === "TACTICAL" ? 0.94 : 0.76})`;
        ctx.lineWidth = 38;
        ctx.stroke();

        ctx.strokeStyle = "rgba(239, 68, 68, 0.55)";
        ctx.lineWidth = 2.5;
        ctx.setLineDash([10, 10]);
        ctx.stroke();
        ctx.setLineDash([]);

        const sf = trackPt(0);
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(sf.x - 2, sf.y - 18, 4, 36);

        actors.forEach((a, idx) => {
          const laneShift = (a.y - 0.5) * 26;
          const prog = la?.phase === "LIVE_EVENT" ? a.x : (0.98 - idx * 0.03 + 1) % 1;
          const target = trackPt(prog, laneShift);
          const sm = getSmoothCoord(a.id, target.x, target.y, 0.25);
          drawF1Car(ctx, sm.x, sm.y, target.angle, a, t);
        });
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    window.addEventListener("resize", resize);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [fixture, displayMode]);

  if (!fixture) return null;

  const triggerTactic = async (tactic: string) => {
    if (!onTacticalCall) return;
    setCallingTactic(tactic);
    try {
      await onTacticalCall(fixture.id, coachSide, tactic);
    } finally {
      setCallingTactic(null);
    }
  };

  const phaseLabel =
    liveArena?.phase === "LIVE_EVENT"
      ? "LIVE EVENT"
      : liveArena?.phase === "FULL_TIME"
        ? "FULL TIME"
        : "PRE-MATCH";

  const homeColor = fixture.homeKit?.primary || "#FACC15";
  const awayColor = fixture.awayKit?.primary || "#38BDF8";

  return (
    <div className="bg-[#080C17] border border-slate-800 rounded-2xl overflow-hidden shadow-2xl">
      {/* Modern TV Broadcast Scorebug Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-[#060913] border-b border-slate-800">
        <div className="flex items-center gap-2 min-w-0">
          <Tv className="w-4 h-4 text-sky-400 shrink-0" />
          <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 border border-sky-500/30 whitespace-nowrap">
            {fixture.leagueShort || fixture.league}
          </span>
          <span className="text-[11px] font-black uppercase tracking-wider text-emerald-300 whitespace-nowrap">
            {phaseLabel}
          </span>
          <span className="text-xs font-bold text-slate-300 truncate">
            {fixture.venue}
          </span>
        </div>

        {/* Authentic Broadcast Scorebug */}
        <div className="flex items-center gap-2 bg-[#0D1528] border border-slate-700/80 rounded-xl px-3 py-1 tabular-nums">
          <span
            className="w-2.5 h-2.5 rounded-full border border-white/40 shrink-0"
            style={{ backgroundColor: homeColor }}
          />
          <span className="text-xs font-black text-white">{fixture.homeShort}</span>
          <span className="text-sm font-black text-amber-300 px-2.5 py-0.5 rounded bg-slate-950 border border-slate-700">
            {activeScore?.display || "0 - 0"}
          </span>
          <span className="text-xs font-black text-white">{fixture.awayShort}</span>
          <span
            className="w-2.5 h-2.5 rounded-full border border-white/40 shrink-0"
            style={{ backgroundColor: awayColor }}
          />
          <span className="text-[11px] font-black text-emerald-400 ml-1">
            {activeScore?.clock}
          </span>
        </div>

        {/* Modern 3-Mode Display Switcher */}
        <div className="flex items-center gap-1.5">
          {[
            { id: "BROADCAST" as const, label: "TV Broadcast", icon: Eye },
            { id: "TACTICAL" as const, label: "Tactical Cam", icon: Sliders },
            { id: "MATCH_CENTER" as const, label: "Live Stats", icon: BarChart3 },
          ].map((m) => {
            const Icon = m.icon;
            const active = displayMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setDisplayMode(m.id)}
                className={`flex items-center gap-1 text-[11px] font-black px-2.5 py-1 rounded-lg border whitespace-nowrap shrink-0 transition ${
                  active
                    ? "bg-amber-400 text-[#0A1128] border-amber-300"
                    : "bg-slate-900 hover:bg-slate-800 text-slate-200 border-slate-700"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {m.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? "Unmute Stadium Audio" : "Mute Stadium Audio"}
            className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300"
          >
            {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5 text-emerald-400" />}
          </button>
        </div>
      </div>

      {/* Main HD Stage OR Modern Opta Live Stats Match Center */}
      <div className="relative h-72 sm:h-80 w-full bg-[#050811]">
        <img
          src={backdropImage}
          alt={`${fixture.homeTeam} vs ${fixture.awayTeam} HD live event stage`}
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-55 transition-opacity duration-500"
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              "radial-gradient(circle at 50% 45%, rgba(8, 12, 24, 0.22) 0%, rgba(5, 8, 16, 0.90) 100%)",
          }}
        />

        {displayMode === "MATCH_CENTER" ? (
          <div className="relative z-10 h-full p-4 overflow-y-auto flex flex-col justify-between gap-3 bg-[#060B18]/80 backdrop-blur-sm">
            <div className="grid grid-cols-3 items-center gap-2 border-b border-slate-800 pb-2.5">
              <div>
                <div className="text-xs font-black text-amber-300">{fixture.homeTeam}</div>
                <div className="text-[10px] text-slate-400">
                  {fixture.homeCoach || "Head Coach"} · {activeTactics?.HOME || fixture.homeFormation}
                </div>
              </div>
              <div className="text-center">
                <div className="text-lg font-black text-white tabular-nums">{activeScore?.display}</div>
                <div className="text-[10px] font-black text-emerald-400">{activeScore?.clock}</div>
              </div>
              <div className="text-right">
                <div className="text-xs font-black text-sky-300">{fixture.awayTeam}</div>
                <div className="text-[10px] text-slate-400">
                  {fixture.awayCoach || "Head Coach"} · {activeTactics?.AWAY || fixture.awayFormation}
                </div>
              </div>
            </div>

            {activeStats && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5">
                {fixture.sport === "FOOTBALL" && (
                  <>
                    <StatComparisonBar
                      label="Possession"
                      homeVal={`${activeStats.possessionHome}%`}
                      awayVal={`${activeStats.possessionAway}%`}
                      homePct={activeStats.possessionHome}
                    />
                    <StatComparisonBar
                      label="Expected Goals (xG)"
                      homeVal={activeStats.xgHome}
                      awayVal={activeStats.xgAway}
                      homePct={(activeStats.xgHome / Math.max(0.1, activeStats.xgHome + activeStats.xgAway)) * 100}
                    />
                    <StatComparisonBar
                      label="Total Shots"
                      homeVal={activeStats.shotsHome}
                      awayVal={activeStats.shotsAway}
                      homePct={(activeStats.shotsHome / Math.max(1, activeStats.shotsHome + activeStats.shotsAway)) * 100}
                    />
                    <StatComparisonBar
                      label="On Target"
                      homeVal={activeStats.onTargetHome}
                      awayVal={activeStats.onTargetAway}
                      homePct={(activeStats.onTargetHome / Math.max(1, activeStats.onTargetHome + activeStats.onTargetAway)) * 100}
                    />
                    <StatComparisonBar
                      label="Corners"
                      homeVal={activeStats.cornersHome}
                      awayVal={activeStats.cornersAway}
                      homePct={(activeStats.cornersHome / Math.max(1, activeStats.cornersHome + activeStats.cornersAway)) * 100}
                    />
                    <StatComparisonBar
                      label="Yellow Cards"
                      homeVal={activeStats.yellowHome}
                      awayVal={activeStats.yellowAway}
                      homePct={50}
                    />
                  </>
                )}
                {fixture.sport === "BASKETBALL" && (
                  <>
                    <StatComparisonBar
                      label="Field Goal %"
                      homeVal={`${activeStats.fgPctHome}%`}
                      awayVal={`${activeStats.fgPctAway}%`}
                      homePct={activeStats.fgPctHome}
                    />
                    <StatComparisonBar
                      label="3-Pointers Made"
                      homeVal={activeStats.threePtHome}
                      awayVal={activeStats.threePtAway}
                      homePct={(activeStats.threePtHome / Math.max(1, activeStats.threePtHome + activeStats.threePtAway)) * 100}
                    />
                    <StatComparisonBar
                      label="Rebounds"
                      homeVal={activeStats.rebHome}
                      awayVal={activeStats.rebAway}
                      homePct={(activeStats.rebHome / Math.max(1, activeStats.rebHome + activeStats.rebAway)) * 100}
                    />
                  </>
                )}
                {fixture.sport === "TENNIS" && (
                  <>
                    <StatComparisonBar
                      label="Aces"
                      homeVal={activeStats.acesHome}
                      awayVal={activeStats.acesAway}
                      homePct={(activeStats.acesHome / Math.max(1, activeStats.acesHome + activeStats.acesAway)) * 100}
                    />
                    <StatComparisonBar
                      label="1st Serve %"
                      homeVal={`${activeStats.firstServeHome}%`}
                      awayVal={`${activeStats.firstServeAway}%`}
                      homePct={activeStats.firstServeHome}
                    />
                  </>
                )}
                {fixture.sport === "MOTORSPORT" && (
                  <>
                    <StatComparisonBar
                      label="Top Speed (km/h)"
                      homeVal={`${activeStats.speedHome} km/h`}
                      awayVal={`${activeStats.speedAway} km/h`}
                      homePct={52}
                    />
                    <StatComparisonBar
                      label="Tyre Grip Life"
                      homeVal={`${activeStats.tyreWearHome}%`}
                      awayVal={`${activeStats.tyreWearAway}%`}
                      homePct={activeStats.tyreWearHome}
                    />
                  </>
                )}
              </div>
            )}

            <div className="text-[11px] text-slate-300 bg-[#0B1224] border border-slate-800 rounded-xl px-3 py-2 flex items-center justify-between gap-2">
              <span className="truncate">{fixture.aiScoutNote}</span>
              <span className="text-[10px] font-black text-amber-300 shrink-0 tabular-nums">
                Momentum {activeStats?.momentum ?? 0}
              </span>
            </div>
          </div>
        ) : (
          <canvas ref={canvasRef} className="relative z-10 w-full h-full block" />
        )}

        {/* Top Corner Telemetry Chips */}
        {displayMode !== "MATCH_CENTER" && (
          <div className="absolute top-2.5 left-3 right-3 z-20 flex items-center justify-between gap-3 pointer-events-none">
            <div className="bg-black/70 backdrop-blur-sm border border-slate-700/80 rounded-lg px-2.5 py-1 text-[10px] font-bold text-slate-200 tabular-nums">
              {liveArena?.phase === "LIVE_EVENT"
                ? `Live Clock ${Math.round(liveArena.progressPct)}%`
                : liveArena?.phase === "FULL_TIME"
                  ? `Next Kickoff in ${liveArena.secondsRemaining}s`
                  : `Kickoff in ${liveArena?.secondsRemaining ?? "--"}s`}
              {activeStats && fixture.sport === "FOOTBALL"
                ? ` · Poss ${activeStats.possessionHome}%-${activeStats.possessionAway}% · xG ${activeStats.xgHome}-${activeStats.xgAway}`
                : ""}
            </div>
            {liveArena?.ballByFixture?.[fixture.id]?.speedKmh ? (
              <div className="bg-black/70 backdrop-blur-sm border border-amber-500/40 rounded-lg px-2.5 py-1 text-[10px] font-extrabold text-amber-300 tabular-nums">
                {fixture.sport === "MOTORSPORT" ? "Speed" : "Velocity"}: {liveArena.ballByFixture[fixture.id].speedKmh} km/h
              </div>
            ) : null}
          </div>
        )}

        {/* Live Action Event Banner */}
        {activeBanner && (
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 max-w-[92%] bg-[#090F1E]/95 border border-amber-400/70 rounded-xl px-4 py-2 shadow-xl flex items-center gap-2">
            <Zap className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="text-xs sm:text-sm font-black text-white tracking-wide whitespace-nowrap">
              {activeBanner.label}
            </span>
          </div>
        )}

        {lastFlash && lastFlash.fixtureId === fixture.id && liveArena?.phase !== "LIVE_EVENT" && (
          <div className="absolute bottom-3 left-3 right-3 z-20 bg-[#070B16]/95 border border-slate-700 rounded-xl p-3 backdrop-blur-md">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className={`w-4 h-4 ${lastFlash.won ? "text-emerald-400" : "text-rose-400"}`} />
                <span className="text-xs font-black text-white">
                  Instant Sim: {lastFlash.matchName} · {lastFlash.score}
                </span>
              </div>
              <span
                className={`text-xs font-black tabular-nums ${
                  lastFlash.won ? "text-emerald-300" : "text-rose-300"
                }`}
              >
                {lastFlash.won ? `+${formatNaira(lastFlash.payout)}` : `Missed (${lastFlash.target})`}
              </span>
            </div>
            <p className="text-[11px] text-slate-300 mt-1">{lastFlash.commentary}</p>
          </div>
        )}
      </div>

      {/* Interactive Real-Life Play Mode Coaching & Momentum Bar */}
      <div className="px-4 py-2.5 bg-[#0A1020] border-t border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-black uppercase tracking-wider text-amber-300">
            Play Mode Tactics:
          </span>
          <div className="inline-flex rounded-lg bg-[#060913] border border-slate-800 p-0.5">
            <button
              type="button"
              onClick={() => setCoachSide("HOME")}
              className={`px-2 py-0.5 text-[10px] font-black rounded transition ${
                coachSide === "HOME" ? "bg-amber-400 text-[#0A1128]" : "text-slate-300"
              }`}
            >
              {fixture.homeShort}
            </button>
            <button
              type="button"
              onClick={() => setCoachSide("AWAY")}
              className={`px-2 py-0.5 text-[10px] font-black rounded transition ${
                coachSide === "AWAY" ? "bg-sky-500 text-white" : "text-slate-300"
              }`}
            >
              {fixture.awayShort}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "HIGH_PRESS", label: "High Press", icon: Flame },
            { id: "COUNTER_SURGE", label: "Counter Surge", icon: Activity },
            { id: "LOCKDOWN", label: "Lockdown", icon: Shield },
            { id: "CLUTCH_PLAY", label: "Clutch Star Play", icon: Zap },
          ].map((btn) => {
            const Icon = btn.icon;
            const currentStance = activeTactics?.[coachSide];
            const isSelected = currentStance === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                disabled={callingTactic !== null}
                onClick={() => triggerTactic(btn.id)}
                className={`flex items-center gap-1 text-[10px] font-black px-2.5 py-1 rounded-lg border whitespace-nowrap shrink-0 transition ${
                  isSelected
                    ? "bg-emerald-500/20 text-emerald-300 border-emerald-400"
                    : "bg-[#060913] hover:bg-slate-800 text-slate-200 border-slate-700"
                }`}
              >
                <Icon className="w-3 h-3" />
                {callingTactic === btn.id ? "..." : btn.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Field Athletes Stamina & Form Strip */}
      <div className="px-4 py-2.5 bg-[#090E1B] border-t border-slate-800/80">
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
            Live Starting Lineup · Real-Time Form &amp; Stamina
          </span>
          <span className="text-[10px] font-bold text-slate-400">{fixture.conditions}</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-1.5">
          {currentActors.slice(0, 7).map((actor) => (
            <div
              key={actor.id}
              className="bg-[#0E1629] border border-slate-800 rounded-lg px-2 py-1.5 flex flex-col gap-0.5"
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] font-black text-white truncate">
                  #{actor.num} {actor.name}
                </span>
                <span className="text-[9px] font-bold text-amber-300 tabular-nums">{actor.rating}</span>
              </div>
              <div className="flex items-center justify-between gap-1 text-[9px]">
                <span className="text-sky-300 font-bold truncate">{actor.action}</span>
                <span className="text-slate-400 tabular-nums">{actor.stamina}%</span>
              </div>
              <div className="h-1 w-full bg-slate-800 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    actor.hasBall ? "bg-amber-400" : actor.side === "HOME" ? "bg-emerald-400" : "bg-sky-400"
                  }`}
                  style={{ width: `${Math.max(15, Math.min(100, actor.stamina))}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
