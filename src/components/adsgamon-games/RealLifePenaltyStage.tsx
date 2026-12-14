import React, { useEffect, useMemo, useRef, useState } from "react";
import { Award, Shield, Target, Trophy, User, Zap } from "lucide-react";
import { GAME_BACKDROP_ASSETS, PENALTY_HD_ASSETS, playGameSfx } from "./gameMediaAssets";
import { ActivePenaltySession, GameRoundRecord } from "./types";

export type PenaltyPlayMode = "SINGLE" | "SERIES_5";
export type PenaltyShotType = "STANDARD" | "CURLED" | "POWER" | "PANENKA";

export interface PenaltyKickTelemetry {
  zone: string;
  shotType: PenaltyShotType;
  powerPct: number;
  keeperDive: string;
  resultKind: "GOAL" | "SAVED" | "MISSED";
  ballSpeedKmh: number;
  round?: GameRoundRecord | null;
  payout?: number;
  commentary?: string;
}

interface RealLifePenaltyStageProps {
  playMode: PenaltyPlayMode;
  onChangePlayMode: (mode: PenaltyPlayMode) => void;
  shotType: PenaltyShotType;
  onChangeShotType: (type: PenaltyShotType) => void;
  powerPct: number;
  onChangePowerPct: (val: number) => void;
  stake: number;
  betTicketLocked: boolean;
  roomBlocked: boolean;
  busy: boolean;
  muted: boolean;
  kickSeq: number;
  chosenZone: string | null;
  lastKick: PenaltyKickTelemetry | null;
  activeSeries: ActivePenaltySession | null;
  strikerName: string;
  strikerClub: string;
  keeperName: string;
  keeperClub: string;
  keeperSkillPct: number;
  baseMult: number;
  topCornerMult: number;
  panenkaMult: number;
  seriesLadder: number[];
  onKickZone: (zone: string) => void;
  onStartSeries: () => void;
  onCashoutSeries: () => void;
}

const GOAL_ZONES: {
  id: string;
  label: string;
  gridCol: number;
  gridRow: number;
  xNorm: number;
  yNorm: number;
  isTopCorner: boolean;
}[] = [
  { id: "TOP_LEFT", label: "Top Left", gridCol: 0, gridRow: 0, xNorm: 0.25, yNorm: 0.26, isTopCorner: true },
  { id: "TOP_CENTER", label: "Top Center", gridCol: 1, gridRow: 0, xNorm: 0.5, yNorm: 0.23, isTopCorner: false },
  { id: "TOP_RIGHT", label: "Top Right", gridCol: 2, gridRow: 0, xNorm: 0.75, yNorm: 0.26, isTopCorner: true },
  { id: "BOTTOM_LEFT", label: "Low Left", gridCol: 0, gridRow: 1, xNorm: 0.26, yNorm: 0.74, isTopCorner: false },
  { id: "BOTTOM_CENTER", label: "Low Center", gridCol: 1, gridRow: 1, xNorm: 0.5, yNorm: 0.74, isTopCorner: false },
  { id: "BOTTOM_RIGHT", label: "Low Right", gridCol: 2, gridRow: 1, xNorm: 0.74, yNorm: 0.74, isTopCorner: false },
];

function zoneNormalizedCoord(zone: string | null | undefined): { xNorm: number; yNorm: number } {
  const z = String(zone || "TOP_CENTER").toUpperCase();
  if (z === "CENTER") return { xNorm: 0.5, yNorm: 0.72 };
  const found = GOAL_ZONES.find((g) => g.id === z);
  return found ? { xNorm: found.xNorm, yNorm: found.yNorm } : { xNorm: 0.5, yNorm: 0.45 };
}

function zonesMatch(a: string | null | undefined, b: string | null | undefined): boolean {
  const u1 = String(a || "").toUpperCase();
  const u2 = String(b || "").toUpperCase();
  if (u1 === u2) return true;
  return (u1 === "CENTER" || u1 === "BOTTOM_CENTER") && (u2 === "CENTER" || u2 === "BOTTOM_CENTER");
}

function formatNairaCompact(v: number): string {
  return `₦${Number(v || 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
}

export const RealLifePenaltyStage: React.FC<RealLifePenaltyStageProps> = ({
  playMode,
  onChangePlayMode,
  shotType,
  onChangeShotType,
  powerPct,
  onChangePowerPct,
  stake,
  betTicketLocked,
  roomBlocked,
  busy,
  muted,
  kickSeq,
  chosenZone,
  lastKick,
  activeSeries,
  strikerName,
  strikerClub,
  keeperName,
  keeperClub,
  keeperSkillPct,
  baseMult,
  topCornerMult,
  panenkaMult,
  seriesLadder,
  onKickZone,
  onStartSeries,
  onCashoutSeries,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animRef = useRef<number | null>(null);

  const [pitchImgErr, setPitchImgErr] = useState(false);
  const [strikerImgErr, setStrikerImgErr] = useState(false);
  const [keeperImgErr, setKeeperImgErr] = useState(false);
  const [replayImgErr, setReplayImgErr] = useState(false);
  const [showReplay, setShowReplay] = useState(false);

  const effectiveLadder = useMemo(
    () => (Array.isArray(seriesLadder) && seriesLadder.length === 5 ? seriesLadder : [1.24, 1.58, 2.08, 2.85, 4.1]),
    [seriesLadder]
  );

  // Compute multiplier preview per zone
  const getZoneMultiplier = (zoneId: string, isTopCorner: boolean): number => {
    if (playMode === "SERIES_5") {
      if (activeSeries) return activeSeries.nextMultiplier;
      return effectiveLadder[0];
    }
    if (shotType === "PANENKA") return panenkaMult;
    if (isTopCorner && (shotType === "CURLED" || shotType === "POWER")) return topCornerMult;
    if (shotType === "CURLED" || shotType === "POWER") return Number(Math.max(baseMult, baseMult * 1.08).toFixed(2));
    return baseMult;
  };

  // Trigger replay inset ~850ms after kick animation lands
  useEffect(() => {
    if (kickSeq === 0 || !lastKick) {
      setShowReplay(false);
      return;
    }
    setShowReplay(false);
    setReplayImgErr(false);
    const impactTimer = window.setTimeout(() => {
      if (lastKick.resultKind === "GOAL") {
        playGameSfx("goal", muted);
      } else {
        playGameSfx("save", muted);
      }
      setShowReplay(true);
    }, 880);
    return () => window.clearTimeout(impactTimer);
  }, [kickSeq, lastKick, muted]);

  // 60FPS Stadium Pitch + Real-Life Striker + Diving Goalkeeper + Ball Flight Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const kickStartAt = performance.now();
    const isKicking = kickSeq > 0 && Boolean(lastKick);

    const drawFrame = (now: number) => {
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(320, rect.width || 680);
      const height = Math.max(240, rect.height || 340);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      // Perspective geometry
      const goalW = Math.min(width * 0.72, 430);
      const goalH = Math.min(height * 0.44, 148);
      const goalLeft = (width - goalW) / 2;
      const goalRight = goalLeft + goalW;
      const goalTop = height * 0.13;
      const goalBottom = goalTop + goalH;

      const spotX = width * 0.5;
      const spotY = height * 0.84;

      const elapsed = isKicking ? now - kickStartAt : 0;
      const runT = isKicking ? Math.min(1, elapsed / 440) : 0;
      const flightT = isKicking ? Math.min(1, Math.max(0, (elapsed - 440) / 440)) : 0;
      const postT = isKicking ? Math.min(1, Math.max(0, (elapsed - 880) / 800)) : 0;

      // 1. Pitch 18-yard box & penalty spot lines
      ctx.save();
      ctx.strokeStyle = "rgba(255,255,255,0.28)";
      ctx.lineWidth = 2;
      // Goal line
      ctx.beginPath();
      ctx.moveTo(width * 0.05, goalBottom);
      ctx.lineTo(width * 0.95, goalBottom);
      ctx.stroke();

      // Perspective 6-yard & 18-yard lines
      ctx.beginPath();
      ctx.moveTo(goalLeft - width * 0.08, goalBottom);
      ctx.lineTo(goalLeft - width * 0.22, height * 0.96);
      ctx.moveTo(goalRight + width * 0.08, goalBottom);
      ctx.lineTo(goalRight + width * 0.22, height * 0.96);
      ctx.stroke();

      // Penalty spot circle
      ctx.fillStyle = "rgba(255,255,255,0.72)";
      ctx.beginPath();
      ctx.ellipse(spotX, spotY, 8, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 2. Goal Net (ripples on GOAL impact)
      const netRipple =
        isKicking && lastKick?.resultKind === "GOAL" && postT > 0
          ? Math.sin(postT * Math.PI * 5) * (1 - postT) * 10
          : 0;
      const targetPt = zoneNormalizedCoord(lastKick?.zone || chosenZone);
      const ballDestX = goalLeft + targetPt.xNorm * goalW;
      const ballDestY =
        lastKick?.resultKind === "MISSED"
          ? goalTop - 22
          : goalTop + targetPt.yNorm * goalH;

      ctx.save();
      // Back depth net
      const backInset = 18;
      ctx.fillStyle = "rgba(5, 10, 24, 0.42)";
      ctx.beginPath();
      ctx.moveTo(goalLeft, goalTop);
      ctx.lineTo(goalRight, goalTop);
      ctx.lineTo(goalRight, goalBottom);
      ctx.lineTo(goalLeft, goalBottom);
      ctx.closePath();
      ctx.fill();

      // Net diamond grid
      ctx.strokeStyle = "rgba(226, 232, 240, 0.24)";
      ctx.lineWidth = 1;
      const cols = 18;
      const rows = 8;
      for (let c = 0; c <= cols; c++) {
        const x = goalLeft + (goalW * c) / cols;
        const distFromImpact = Math.max(0, 1 - Math.abs(x - ballDestX) / 90);
        const shiftX = netRipple * distFromImpact * 0.6;
        ctx.beginPath();
        ctx.moveTo(x, goalTop);
        ctx.quadraticCurveTo(x + shiftX, (goalTop + goalBottom) / 2, x + (c - cols / 2) * 0.35, goalBottom - backInset * 0.2);
        ctx.stroke();
      }
      for (let r = 0; r <= rows; r++) {
        const y = goalTop + (goalH * r) / rows;
        const distFromImpact = Math.max(0, 1 - Math.abs(y - ballDestY) / 70);
        const shiftY = netRipple * distFromImpact;
        ctx.beginPath();
        ctx.moveTo(goalLeft, y);
        ctx.quadraticCurveTo(width / 2, y + shiftY, goalRight, y);
        ctx.stroke();
      }

      // Goal frame posts & crossbar
      ctx.strokeStyle = "#F8FAFC";
      ctx.lineWidth = 6;
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(goalLeft, goalBottom);
      ctx.lineTo(goalLeft, goalTop);
      ctx.lineTo(goalRight, goalTop);
      ctx.lineTo(goalRight, goalBottom);
      ctx.stroke();
      ctx.restore();

      // 3. Articulated Real-Life Goalkeeper Sprite
      const idleSway = !isKicking ? Math.sin(now * 0.004) * 9 : 0;
      const divePt = zoneNormalizedCoord(lastKick?.keeperDive);
      const diveEase = 1 - Math.pow(1 - flightT, 2.2);
      const gkHomeX = width * 0.5 + idleSway;
      const gkHomeY = goalBottom - 36;
      const gkTargetX = goalLeft + divePt.xNorm * goalW;
      const gkTargetY = goalTop + divePt.yNorm * goalH;
      const gkX = isKicking ? gkHomeX + (gkTargetX - gkHomeX) * diveEase : gkHomeX;
      const gkY = isKicking ? gkHomeY + (gkTargetY - gkHomeY) * diveEase : gkHomeY;
      const diveDx = gkTargetX - width * 0.5;
      const gkTilt = isKicking ? Math.max(-1.05, Math.min(1.05, (diveDx / (goalW * 0.38)) * diveEase * 0.92)) : 0;

      ctx.save();
      ctx.translate(gkX, gkY);
      // Ground shadow under keeper
      ctx.fillStyle = "rgba(0,0,0,0.45)";
      ctx.beginPath();
      ctx.ellipse(0, 34 - diveEase * 10, 22, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(gkTilt);
      // Legs & shorts
      ctx.strokeStyle = "#0F172A";
      ctx.lineWidth = 6.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-7, 10);
      ctx.lineTo(-12 - diveEase * 6, 30);
      ctx.moveTo(7, 10);
      ctx.lineTo(12 + diveEase * 6, 30);
      ctx.stroke();
      // Boots
      ctx.fillStyle = "#FACC15";
      ctx.fillRect(-16 - diveEase * 6, 28, 8, 4.5);
      ctx.fillRect(8 + diveEase * 6, 28, 8, 4.5);

      // Emerald & gold padded GK jersey torso
      ctx.fillStyle = "#10B981";
      ctx.strokeStyle = "#064E3B";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-13, -16, 26, 27, 6);
      ctx.fill();
      ctx.stroke();

      // Gold chest trim + number 1
      ctx.fillStyle = "#FACC15";
      ctx.font = "bold 10px monospace";
      ctx.textAlign = "center";
      ctx.fillText("1", 0, 1);

      // Head & hair
      ctx.fillStyle = "#E5B58B";
      ctx.beginPath();
      ctx.arc(0, -24, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#1E1B18";
      ctx.beginPath();
      ctx.arc(0, -26.5, 7.5, Math.PI, Math.PI * 2);
      ctx.fill();

      // Outstretched arms & padded gloves
      const reach = isKicking ? 28 + diveEase * 12 : 20;
      const armLift = isKicking ? -20 - diveEase * 8 : -2;
      ctx.strokeStyle = "#10B981";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-11, -11);
      ctx.lineTo(-reach, armLift);
      ctx.moveTo(11, -11);
      ctx.lineTo(reach, armLift);
      ctx.stroke();

      // Gloves
      ctx.fillStyle = "#FACC15";
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(-reach, armLift, 5.8, 0, Math.PI * 2);
      ctx.arc(reach, armLift, 5.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // 4. Ball flight trajectory + ground shadow
      let ballX = spotX;
      let ballY = spotY;
      let ballScale = 1.0;

      if (isKicking && elapsed >= 440) {
        const easeF = 1 - Math.pow(1 - flightT, 1.7);
        const curveSign = ballDestX < spotX ? -1 : ballDestX > spotX ? 1 : 0;
        const curveAmount =
          lastKick?.shotType === "CURLED" ? 28 * Math.sin(flightT * Math.PI) * -curveSign : 0;
        const panenkaArc = lastKick?.shotType === "PANENKA" ? -42 * Math.sin(flightT * Math.PI) : -14 * Math.sin(flightT * Math.PI);

        ballX = spotX + (ballDestX - spotX) * easeF + curveAmount;
        ballY = spotY + (ballDestY - spotY) * easeF + panenkaArc;
        ballScale = 1 - easeF * 0.42;

        // If SAVED, parry ball slightly sideways after impact
        if (lastKick?.resultKind === "SAVED" && postT > 0) {
          const bounceSign = ballDestX <= width / 2 ? -1 : 1;
          ballX += bounceSign * postT * 42;
          ballY += postT * 26;
        }
      }

      // Ball shadow on grass
      ctx.save();
      ctx.fillStyle = "rgba(0,0,0,0.45)";
      const shadowY = isKicking && elapsed >= 440 ? spotY + (goalBottom - spotY) * Math.min(1, flightT) : spotY + 4;
      ctx.beginPath();
      ctx.ellipse(ballX, shadowY, 10 * ballScale, 3.8 * ballScale, 0, 0, Math.PI * 2);
      ctx.fill();

      // Soccer ball body
      const bR = 9.5 * ballScale;
      const grad = ctx.createRadialGradient(ballX - bR * 0.3, ballY - bR * 0.3, 1, ballX, ballY, bR);
      grad.addColorStop(0, "#FFFFFF");
      grad.addColorStop(0.75, "#E2E8F0");
      grad.addColorStop(1, "#64748B");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(ballX, ballY, bR, 0, Math.PI * 2);
      ctx.fill();

      // Rotating pentagon seam
      ctx.strokeStyle = "#0F172A";
      ctx.lineWidth = Math.max(1, 1.4 * ballScale);
      const spinAngle = isKicking ? elapsed * 0.015 : 0;
      ctx.beginPath();
      ctx.arc(ballX + Math.cos(spinAngle) * bR * 0.25, ballY + Math.sin(spinAngle) * bR * 0.25, bR * 0.34, 0, Math.PI * 2);
      ctx.stroke();

      // Impact flash ring on GOAL or SAVE
      if (isKicking && postT > 0 && postT < 0.65) {
        const ringAlpha = 1 - postT / 0.65;
        ctx.strokeStyle =
          lastKick?.resultKind === "GOAL"
            ? `rgba(16, 185, 129, ${ringAlpha})`
            : lastKick?.resultKind === "SAVED"
            ? `rgba(250, 204, 21, ${ringAlpha})`
            : `rgba(239, 68, 68, ${ringAlpha})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(ballX, ballY, 12 + postT * 52, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      // 5. Articulated Real-Life Striker Player (Behind Penalty Spot, foreground)
      const strikerStartX = spotX - 42;
      const strikerStartY = height * 0.94;
      const strikerPlantX = spotX - 18;
      const strikerPlantY = spotY + 12;

      const stridePhase = isKicking ? runT * Math.PI * 3 : Math.sin(now * 0.0025) * 0.2;
      const sx = isKicking ? strikerStartX + (strikerPlantX - strikerStartX) * runT : strikerStartX;
      const sy = isKicking ? strikerStartY + (strikerPlantY - strikerStartY) * runT : strikerStartY;
      const kickSwing = isKicking && runT > 0.72 ? Math.sin(((runT - 0.72) / 0.28) * Math.PI) : 0;
      const celebrateLift = isKicking && lastKick?.resultKind === "GOAL" && postT > 0.1 ? Math.sin(postT * Math.PI * 2) * 4 : 0;

      ctx.save();
      ctx.translate(sx, sy - celebrateLift);

      // Striker shadow
      ctx.fillStyle = "rgba(0,0,0,0.48)";
      ctx.beginPath();
      ctx.ellipse(0, 14, 18, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Running / planting legs
      ctx.lineCap = "round";
      ctx.lineWidth = 6.5;
      // Planted left leg
      ctx.strokeStyle = "#1E3A8A";
      ctx.beginPath();
      ctx.moveTo(-5, -8);
      ctx.lineTo(-9 + Math.sin(stridePhase) * 6, 12);
      ctx.stroke();
      // Striking right leg
      ctx.beginPath();
      ctx.moveTo(5, -8);
      ctx.lineTo(10 + kickSwing * 14, 10 - kickSwing * 12);
      ctx.stroke();

      // Striker Royal Blue & Gold Jersey Torso
      ctx.fillStyle = "#1D4ED8";
      ctx.strokeStyle = "#FACC15";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(-13, -34, 26, 27, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#FACC15";
      ctx.font = "bold 10px monospace";
      ctx.textAlign = "center";
      ctx.fillText("9", 0, -17);

      // Head
      ctx.fillStyle = "#8D5524";
      ctx.beginPath();
      ctx.arc(0, -42, 7.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#0F172A";
      ctx.beginPath();
      ctx.arc(0, -44.5, 7.2, Math.PI, Math.PI * 2);
      ctx.fill();

      // Arms (celebrate if goal)
      const armUp = isKicking && lastKick?.resultKind === "GOAL" && postT > 0.1 ? -28 : -16;
      ctx.strokeStyle = "#1D4ED8";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-12, -30);
      ctx.lineTo(-22, armUp);
      ctx.moveTo(12, -30);
      ctx.lineTo(22, armUp);
      ctx.stroke();

      // Turf grass spray particles at strike moment
      if (isKicking && elapsed >= 420 && elapsed <= 760) {
        const p = (elapsed - 420) / 340;
        ctx.fillStyle = "rgba(134, 239, 172, 0.85)";
        for (let i = 0; i < 6; i++) {
          const ang = -Math.PI * 0.85 + i * 0.34;
          ctx.beginPath();
          ctx.arc(12 + Math.cos(ang) * p * 22, 8 + Math.sin(ang) * p * 18, 2.2 * (1 - p * 0.5), 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      if (!isKicking || elapsed < 1900) {
        animRef.current = requestAnimationFrame(drawFrame);
      }
    };

    animRef.current = requestAnimationFrame(drawFrame);
    return () => {
      if (animRef.current !== null) cancelAnimationFrame(animRef.current);
    };
  }, [kickSeq, lastKick, chosenZone]);

  const canTakeKick =
    !busy &&
    !roomBlocked &&
    (playMode === "SINGLE" ? betTicketLocked : Boolean(activeSeries));

  const shotStyles: { id: PenaltyShotType; label: string; sub: string }[] = [
    { id: "STANDARD", label: "Standard", sub: `${baseMult}x Base` },
    { id: "CURLED", label: "Curled Whip", sub: `Top Bin ${topCornerMult}x` },
    { id: "POWER", label: "Power Rocket", sub: `120+ km/h` },
    { id: "PANENKA", label: "Panenka Chip", sub: `${panenkaMult}x Bold` },
  ];

  const isGoal = lastKick?.resultKind === "GOAL";

  return (
    <div className="space-y-3">
      {/* BROADCAST MATCHUP HEADER WITH REAL-LIFE HD PORTRAITS */}
      <div className="bg-[#070C1D] border border-blue-900/70 rounded-2xl p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        {/* Striker Card */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-14 h-16 rounded-xl overflow-hidden border-2 border-[#FACC15]/80 bg-[#0F172A] shrink-0 flex items-center justify-center">
            {!strikerImgErr ? (
              <img
                src={PENALTY_HD_ASSETS.strikerPlayer}
                alt={strikerName}
                referrerPolicy="no-referrer"
                onError={() => setStrikerImgErr(true)}
                className="w-full h-full object-cover object-top"
              />
            ) : (
              <User className="w-6 h-6 text-[#FACC15]" />
            )}
          </div>
          <div className="min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#FACC15]">
              Striker · {strikerClub}
            </div>
            <div className="text-sm font-black text-white truncate">{strikerName}</div>
            <div className="text-[11px] text-slate-300 tabular-nums">
              {shotType} · Power {powerPct}%
            </div>
          </div>
        </div>

        {/* Center Live Match Score / 5-Kick Shootout Tracker */}
        <div className="flex flex-col items-center justify-center px-3 py-1.5 rounded-xl bg-[#0B142E] border border-blue-800/60">
          {playMode === "SERIES_5" ? (
            <>
              <div className="text-[10px] font-black text-[#FACC15] uppercase tracking-wider mb-1">
                5-Kick Shootout Series ·{" "}
                <span className="tabular-nums text-white">
                  {activeSeries ? `${activeSeries.goalsScored}/5 (${activeSeries.currentMultiplier}x)` : `Up to ${effectiveLadder[4]}x`}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {effectiveLadder.map((mult, idx) => {
                  const rec = activeSeries?.kicks[idx];
                  const isCurrent = activeSeries && !rec && activeSeries.currentKick === idx + 1;
                  return (
                    <div
                      key={idx}
                      className={`px-2 py-0.5 rounded text-[10px] font-mono font-black tabular-nums border ${
                        rec?.resultKind === "GOAL"
                          ? "bg-emerald-500/25 border-emerald-400 text-emerald-300"
                          : rec
                          ? "bg-red-500/25 border-red-400 text-red-300"
                          : isCurrent
                          ? "bg-[#FACC15] border-[#FACC15] text-[#0A1128]"
                          : "bg-[#070C1D] border-white/15 text-slate-400"
                      }`}
                    >
                      {rec?.resultKind === "GOAL" ? "G" : rec ? "X" : `${mult}x`}
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="text-center">
              <div className="text-[10px] font-black text-[#FACC15] uppercase tracking-wider">
                Real-Life Spot Kick Duel
              </div>
              <div className="text-xs font-mono font-bold text-slate-200 tabular-nums">
                Base {baseMult}x · Top Corner {topCornerMult}x · Panenka {panenkaMult}x
              </div>
            </div>
          )}
        </div>

        {/* Goalkeeper Card */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="min-w-0 text-right">
            <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
              Goalkeeper · {keeperClub}
            </div>
            <div className="text-sm font-black text-white truncate">{keeperName}</div>
            <div className="text-[11px] text-slate-300 tabular-nums">
              Reflex Save Rate {keeperSkillPct}%
            </div>
          </div>
          <div className="w-14 h-16 rounded-xl overflow-hidden border-2 border-emerald-400/80 bg-[#0F172A] shrink-0 flex items-center justify-center">
            {!keeperImgErr ? (
              <img
                src={PENALTY_HD_ASSETS.goalkeeper}
                alt={keeperName}
                referrerPolicy="no-referrer"
                onError={() => setKeeperImgErr(true)}
                className="w-full h-full object-cover object-top"
              />
            ) : (
              <Shield className="w-6 h-6 text-emerald-400" />
            )}
          </div>
        </div>
      </div>

      {/* PLAY MODE & 5-KICK SHOOTOUT SESSION BAR */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#070C1D] border border-blue-900/60 rounded-xl p-2.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={Boolean(activeSeries)}
            onClick={() => onChangePlayMode("SINGLE")}
            className={`px-3 py-1.5 rounded-lg text-xs font-black whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
              playMode === "SINGLE"
                ? "bg-[#FACC15] text-[#0A1128]"
                : "bg-[#0F172A] text-slate-300 border border-blue-900/50 hover:text-white"
            }`}
          >
            Single Spot Kick
          </button>
          <button
            type="button"
            onClick={() => onChangePlayMode("SERIES_5")}
            className={`px-3 py-1.5 rounded-lg text-xs font-black whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
              playMode === "SERIES_5"
                ? "bg-[#FACC15] text-[#0A1128]"
                : "bg-[#0F172A] text-slate-300 border border-blue-900/50 hover:text-white"
            }`}
          >
            <Trophy className="w-3.5 h-3.5" /> 5-Kick Shootout Series
          </button>
        </div>

        {playMode === "SERIES_5" && (
          <div className="flex flex-wrap items-center gap-2">
            {!activeSeries ? (
              <button
                type="button"
                disabled={busy || roomBlocked || !betTicketLocked}
                onClick={onStartSeries}
                className="px-4 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#0A1128] font-black text-xs whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
              >
                {betTicketLocked ? `Start 5-Kick Series (${formatNairaCompact(stake)})` : "Place Bet Above First"}
              </button>
            ) : (
              <>
                <span className="text-xs font-mono text-emerald-300 tabular-nums">
                  Pot: <b>{formatNairaCompact(activeSeries.potentialPayout)}</b>
                </span>
                {activeSeries.goalsScored >= 1 && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={onCashoutSeries}
                    className="px-4 py-1.5 rounded-lg bg-[#FACC15] hover:bg-yellow-300 disabled:opacity-50 text-[#0A1128] font-black text-xs whitespace-nowrap shrink-0 cursor-pointer tabular-nums"
                  >
                    Cash Out {formatNairaCompact(activeSeries.potentialPayout)} ({activeSeries.currentMultiplier}x)
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>

      {/* MAIN HD STADIUM PITCH + INTERACTIVE 6-ZONE GOAL + 60FPS CANVAS */}
      <div className="relative rounded-2xl overflow-hidden border border-blue-900/70 bg-[#050A18] min-h-[340px] sm:min-h-[380px]">
        {!pitchImgErr ? (
          <img
            src={PENALTY_HD_ASSETS.stadiumPitch}
            alt="Floodlit championship soccer stadium penalty box"
            referrerPolicy="no-referrer"
            onError={() => setPitchImgErr(true)}
            className="absolute inset-0 w-full h-full object-cover opacity-55"
          />
        ) : (
          <img
            src={GAME_BACKDROP_ASSETS.footballStadium}
            alt="Championship stadium"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-45"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#050A18]/85 via-[#050A18]/25 to-[#050A18]/75 pointer-events-none" />

        {/* Live Telemetry Overlay */}
        <div className="relative z-20 flex flex-wrap items-center justify-between gap-2 px-4 pt-3 text-[11px] font-mono text-slate-200 tabular-nums pointer-events-none">
          <span>
            TARGET: <b className="text-[#FACC15]">{chosenZone ? chosenZone.replace(/_/g, " ") : "PICK CORNER"}</b>
          </span>
          {lastKick && (
            <span>
              SPEED: <b className="text-emerald-300">{lastKick.ballSpeedKmh} km/h</b> · KEEPER DIVE:{" "}
              <b className="text-white">{lastKick.keeperDive.replace(/_/g, " ")}</b>
            </span>
          )}
        </div>

        {/* Interactive 6-Zone Target Grid Aligned Over the Goal */}
        <div className="relative z-20 mx-auto mt-3" style={{ width: "min(72%, 430px)", height: "148px" }}>
          <div className="grid grid-cols-3 grid-rows-2 gap-1.5 w-full h-full p-2">
            {GOAL_ZONES.map((z) => {
              const mult = getZoneMultiplier(z.id, z.isTopCorner);
              const isChosen = zonesMatch(chosenZone, z.id);
              const isKeeperHere = lastKick && zonesMatch(lastKick.keeperDive, z.id);
              return (
                <button
                  key={z.id}
                  type="button"
                  disabled={!canTakeKick}
                  onClick={() => onKickZone(z.id)}
                  className={`min-h-[44px] rounded-xl border flex flex-col items-center justify-center px-1.5 py-1 transition-all cursor-pointer disabled:cursor-not-allowed backdrop-blur-[2px] ${
                    isChosen && lastKick
                      ? lastKick.resultKind === "GOAL"
                        ? "bg-emerald-500/80 border-white text-[#0A1128] shadow-lg"
                        : "bg-red-500/80 border-white text-white shadow-lg"
                      : canTakeKick
                      ? "bg-[#070C1D]/65 hover:bg-[#FACC15]/90 hover:text-[#0A1128] text-white border-[#FACC15]/55 hover:border-white"
                      : "bg-[#070C1D]/45 text-slate-300/80 border-white/20 opacity-75"
                  }`}
                >
                  <span className="text-[10px] font-black leading-tight whitespace-nowrap flex items-center gap-1">
                    <Target className="w-3 h-3 shrink-0" />
                    {z.label}
                  </span>
                  <span className="text-[11px] font-mono font-bold tabular-nums opacity-95">
                    {mult}x{isKeeperHere ? " · GK" : ""}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 60FPS Canvas Layer (Striker, Goalkeeper, Net Ripple, Spinning Ball) */}
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full pointer-events-none z-10"
        />

        {/* Bottom Prompt inside Pitch when waiting for bet/start */}
        {!canTakeKick && (
          <div className="relative z-20 mt-28 pb-3 text-center pointer-events-none">
            <span className="inline-block bg-[#070C1D]/90 border border-yellow-400/50 rounded-lg px-3 py-1.5 text-xs font-bold text-[#FACC15]">
              {roomBlocked
                ? "Round paused or waiting for next kickoff window"
                : playMode === "SERIES_5" && !activeSeries
                ? "Place Bet above, then click Start 5-Kick Series to step up to the spot"
                : !betTicketLocked
                ? "Complete Steps 1–3 (Place Bet) above, then click any corner inside the goal"
                : "Resolving spot kick..."}
            </span>
          </div>
        )}
      </div>

      {/* SHOT TECHNIQUE & REAL-TIME POWER BAR */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 bg-[#070C1D] border border-blue-900/60 rounded-xl p-3">
        <div className="md:col-span-7 space-y-1.5">
          <div className="text-[11px] font-bold text-slate-300 uppercase tracking-wider">
            Shot Technique
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {shotStyles.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => onChangeShotType(st.id)}
                className={`p-2 rounded-lg border text-left transition-all cursor-pointer ${
                  shotType === st.id
                    ? "bg-[#1E3A8A] border-[#FACC15] text-white"
                    : "bg-[#0F172A] border-blue-900/60 text-slate-300 hover:text-white"
                }`}
              >
                <div className="text-xs font-black whitespace-nowrap">{st.label}</div>
                <div className="text-[10px] font-mono text-[#FACC15] tabular-nums">{st.sub}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="md:col-span-5 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-bold">
            <span className="text-slate-300 uppercase tracking-wider flex items-center gap-1">
              <Zap className="w-3.5 h-3.5 text-[#FACC15]" /> Strike Power
            </span>
            <span
              className={`font-mono tabular-nums ${
                powerPct >= 95 ? "text-amber-400" : "text-emerald-400"
              }`}
            >
              {powerPct}% {powerPct >= 95 ? "· High Crossbar Risk" : "· Sweet Spot"}
            </span>
          </div>
          <input
            type="range"
            min={35}
            max={100}
            value={powerPct}
            onChange={(e) => onChangePowerPct(Number(e.target.value))}
            className="w-full accent-[#FACC15] cursor-pointer"
          />
          <div className="flex justify-between text-[10px] font-mono text-slate-400 tabular-nums">
            <span>35% Finesse</span>
            <span>75% Pro Whip</span>
            <span>100% Max Blast</span>
          </div>
        </div>
      </div>

      {/* HD POST-KICK ACTION REPLAY CARD */}
      {lastKick && showReplay && (
        <div
          className={`rounded-2xl overflow-hidden border p-3 sm:p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center ${
            isGoal
              ? "bg-emerald-950/60 border-emerald-400/60"
              : "bg-red-950/50 border-red-400/50"
          }`}
        >
          <div className="sm:col-span-4 h-28 rounded-xl overflow-hidden border border-white/15 bg-[#050A18] flex items-center justify-center">
            {!replayImgErr ? (
              <img
                src={isGoal ? PENALTY_HD_ASSETS.goalCelebration : PENALTY_HD_ASSETS.keeperSave}
                alt={isGoal ? "Penalty goal celebration replay" : "Goalkeeper penalty save replay"}
                referrerPolicy="no-referrer"
                onError={() => setReplayImgErr(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <Award className={`w-8 h-8 ${isGoal ? "text-emerald-400" : "text-red-400"}`} />
            )}
          </div>

          <div className="sm:col-span-8 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span
                className={`text-sm font-black uppercase ${
                  isGoal ? "text-emerald-300" : "text-red-300"
                }`}
              >
                {lastKick.resultKind === "GOAL"
                  ? "GOAL! BACK OF THE NET"
                  : lastKick.resultKind === "MISSED"
                  ? "MISSED! OVER THE BAR"
                  : `SAVED BY ${keeperName.toUpperCase()}`}
              </span>
              {typeof lastKick.payout === "number" && lastKick.payout > 0 && (
                <span className="font-mono font-black text-sm text-[#FACC15] tabular-nums">
                  +{formatNairaCompact(lastKick.payout)}
                </span>
              )}
            </div>
            <div className="text-xs font-mono text-slate-200 tabular-nums">
              Shot: {lastKick.shotType} ({lastKick.ballSpeedKmh} km/h · {lastKick.powerPct}% Power) · Target:{" "}
              {lastKick.zone.replace(/_/g, " ")} · Keeper Dive: {lastKick.keeperDive.replace(/_/g, " ")}
            </div>
            {lastKick.commentary && (
              <p className="text-xs text-slate-300 leading-relaxed">{lastKick.commentary}</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
