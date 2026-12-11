import React, { useEffect, useMemo, useState } from "react";
import {
  Camera,
  Check,
  Crown,
  Dices,
  Eye,
  EyeOff,
  Hand,
  PauseCircle,
  Shield,
  Star,
  Trophy,
} from "lucide-react";
import { LudoBoardState, MultiplayerTable } from "./types";
import { formatNaira } from "../adsgamon/types";
import { LUDO_HD_ASSETS } from "../adsgamon-games/gameMediaAssets";

interface LudoBoardStageProps {
  table: MultiplayerTable;
  busy: boolean;
  onRollDice: () => void;
  onMoveToken: (tokenIdx: number, dieValue?: number) => void;
}

type LudoDisplayTheme = "REAL_LIFE" | "ROYAL_VIP";

const COLOR_ORDER = ["RED", "GREEN", "YELLOW", "BLUE"];

// Clockwise 52-square outer perimeter track (row, col in 0..14)
const PERIMETER_COORDS: [number, number][] = [
  // 0..4: Red start arm moving right on row 6
  [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
  // 5..10: Top arm left col moving up (col 6, row 5..0)
  [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
  // 11..12: Top bridge
  [0, 7], [0, 8],
  // 13..17: Top arm right col moving down (Green start at 13)
  [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  // 18..23: Right arm top row moving right (row 6, col 9..14)
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
  // 24..25: Right bridge
  [7, 14], [8, 14],
  // 26..30: Right arm bottom row moving left (Yellow start at 26)
  [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
  // 31..36: Bottom arm right col moving down (col 8, row 9..14)
  [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
  // 37..38: Bottom bridge
  [14, 7], [14, 6],
  // 39..43: Bottom arm left col moving up (Blue start at 39)
  [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
  // 44..49: Left arm bottom row moving left (row 8, col 5..0)
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
  // 50..51: Left bridge back to Red start
  [7, 0], [6, 0],
];

const HOME_STRETS_BY_COLOR: Record<number, [number, number][]> = {
  0: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]], // RED
  1: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]], // GREEN
  2: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]], // YELLOW
  3: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]], // BLUE
};

const YARD_SLOTS_BY_COLOR: Record<number, [number, number][]> = {
  0: [[1.7, 1.7], [1.7, 3.3], [3.3, 1.7], [3.3, 3.3]], // RED (top-left)
  1: [[1.7, 10.7], [1.7, 12.3], [3.3, 10.7], [3.3, 12.3]], // GREEN (top-right)
  2: [[10.7, 10.7], [10.7, 12.3], [12.3, 10.7], [12.3, 12.3]], // YELLOW (bottom-right)
  3: [[10.7, 1.7], [10.7, 3.3], [12.3, 1.7], [12.3, 3.3]], // BLUE (bottom-left)
};

const CROWN_GOAL_POS: Record<number, [number, number]> = {
  0: [7, 6.2],
  1: [6.2, 7],
  2: [7, 7.8],
  3: [7.8, 7],
};

const SAFE_TRACK = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
const START_OFFSETS = [0, 13, 26, 39];

const REAL_COLOR_HEX: Record<
  number,
  { fill: string; dark: string; light: string; stroke: string; dot: string; label: string }
> = {
  0: { fill: "#C9242E", dark: "#7F1219", light: "#F87171", stroke: "#FEE2E2", dot: "bg-[#C9242E]", label: "Crimson Red" },
  1: { fill: "#15803D", dark: "#0C4D24", light: "#4ADE80", stroke: "#DCFCE7", dot: "bg-[#15803D]", label: "Forest Green" },
  2: { fill: "#EAB308", dark: "#9A6704", light: "#FEF08A", stroke: "#FEF9C3", dot: "bg-[#EAB308]", label: "Imperial Gold" },
  3: { fill: "#1D4ED8", dark: "#112D82", light: "#60A5FA", stroke: "#DBEAFE", dot: "bg-[#1D4ED8]", label: "Royal Blue" },
};

const VIP_COLOR_HEX: Record<
  number,
  { fill: string; dark: string; light: string; stroke: string; dot: string; label: string }
> = {
  0: { fill: "#EF4444", dark: "#991B1B", light: "#FCA5A5", stroke: "#FEE2E2", dot: "bg-red-500", label: "Red House" },
  1: { fill: "#10B981", dark: "#065F46", light: "#6EE7B7", stroke: "#D1FAE5", dot: "bg-emerald-500", label: "Emerald House" },
  2: { fill: "#FACC15", dark: "#A16207", light: "#FEF08A", stroke: "#FEF9C3", dot: "bg-yellow-400", label: "Gold House" },
  3: { fill: "#3B82F6", dark: "#1E40AF", light: "#93C5FD", stroke: "#DBEAFE", dot: "bg-blue-500", label: "Sapphire House" },
};

const DICE_DOTS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

function resolveSeatColorIndex(
  st: LudoBoardState | null,
  seatIdx: number,
  seatColorName?: string,
  explicitColorIdx?: number
): number {
  if (st?.colors && typeof st.colors[seatIdx] === "number") {
    return st.colors[seatIdx] % 4;
  }
  if (typeof explicitColorIdx === "number") return explicitColorIdx % 4;
  const idx = COLOR_ORDER.indexOf(String(seatColorName || "").toUpperCase());
  return idx >= 0 ? idx : seatIdx % 4;
}

function resolveTokenBoardCoords(colorIndex: number, steps: number, tokenIdx: number): [number, number] {
  if (steps === 0) {
    return YARD_SLOTS_BY_COLOR[colorIndex % 4][tokenIdx % 4];
  }
  if (steps >= 1 && steps <= 51) {
    const globalIdx = (START_OFFSETS[colorIndex % 4] + steps - 1) % 52;
    return PERIMETER_COORDS[globalIdx];
  }
  if (steps >= 52 && steps <= 56) {
    return HOME_STRETS_BY_COLOR[colorIndex % 4][steps - 52];
  }
  return CROWN_GOAL_POS[colorIndex % 4];
}

function starPolygonPoints(cx: number, cy: number, outerR: number, innerR: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push(`${(cx + r * Math.cos(angle)).toFixed(3)},${(cy + r * Math.sin(angle)).toFixed(3)}`);
  }
  return pts.join(" ");
}

export const LudoBoardStage: React.FC<LudoBoardStageProps> = ({
  table,
  busy,
  onRollDice,
  onMoveToken,
}) => {
  const st = table.state as LudoBoardState | null;
  const mySeatIdx = table.mySeatIdx;
  const paused = Boolean(table.pausedByAdmin);
  const isMyTurn = Boolean(
    !paused && st && st.phase !== "FINISHED" && mySeatIdx >= 0 && st.turnSeatIdx === mySeatIdx
  );

  const [displayTheme, setDisplayTheme] = useState<LudoDisplayTheme>("REAL_LIFE");
  const [showPhotoShowcase, setShowPhotoShowcase] = useState<boolean>(true);
  const [selectedDieVal, setSelectedDieVal] = useState<number | null>(null);
  const [fingerTapAnim, setFingerTapAnim] = useState<boolean>(false);

  const [bgFailed, setBgFailed] = useState<boolean>(false);
  const [diceBgFailed, setDiceBgFailed] = useState<boolean>(false);
  const [handImgFailed, setHandImgFailed] = useState<boolean>(false);
  const [photoFailed, setPhotoFailed] = useState<boolean>(false);

  const isRealLife = displayTheme === "REAL_LIFE";
  const paletteMap = isRealLife ? REAL_COLOR_HEX : VIP_COLOR_HEX;
  const tableBackdropSrc = isRealLife ? LUDO_HD_ASSETS.mahoganyTable : LUDO_HD_ASSETS.royalArena;

  const diceCount = st?.diceCount ?? 2;
  const dicePair: number[] = useMemo(() => {
    if (Array.isArray(st?.dicePair) && st.dicePair.length > 0) {
      return st.dicePair;
    }
    const fallbackDie = st?.lastDice ?? 6;
    return diceCount === 2 ? [fallbackDie, 6] : [fallbackDie];
  }, [st?.dicePair, st?.lastDice, diceCount]);

  const remainingDice: number[] = useMemo(() => {
    if (Array.isArray(st?.remainingDice)) return st.remainingDice;
    return st?.lastDice ? [st.lastDice] : [];
  }, [st?.remainingDice, st?.lastDice]);

  // Clear selectedDieVal automatically if no longer present in remainingDice
  useEffect(() => {
    if (selectedDieVal !== null && !remainingDice.includes(selectedDieVal)) {
      setSelectedDieVal(null);
    }
  }, [remainingDice, selectedDieVal]);

  // Mark which dice positions in dicePair have already been spent vs still remaining
  const dieUsedFlags = useMemo(() => {
    const pool = [...remainingDice];
    return dicePair.map((d) => {
      const foundAt = pool.indexOf(d);
      if (foundAt >= 0) {
        pool.splice(foundAt, 1);
        return false; // still unspent
      }
      return st?.phase === "MOVE"; // already spent this turn
    });
  }, [dicePair, remainingDice, st?.phase]);

  const activeValidTokens: number[] = useMemo(() => {
    if (!st || st.phase !== "MOVE") return [];
    if (selectedDieVal !== null && st.diceTokensMap?.[selectedDieVal]) {
      return st.diceTokensMap[selectedDieVal];
    }
    return st.validTokenIndices || [];
  }, [st, selectedDieVal]);

  // Trigger tactile finger press animation then roll
  const handleFingerTapRoll = () => {
    if (!isMyTurn || st?.phase !== "ROLL" || busy || paused) return;
    setFingerTapAnim(true);
    setTimeout(() => setFingerTapAnim(false), 220);
    onRollDice();
  };

  // Build stacked token rendering offsets so overlapping pawns never hide each other
  const placedTokens: {
    seatIdx: number;
    tokenIdx: number;
    colorIdx: number;
    row: number;
    col: number;
    playable: boolean;
    steps: number;
  }[] = [];

  if (st) {
    const cellGroups = new Map<string, number>();
    table.seats.forEach((seat, sIdx) => {
      const toks = st.tokens?.[sIdx] || [0, 0, 0, 0];
      const colorIdx = resolveSeatColorIndex(st, sIdx, seat.color, seat.colorIndex);
      toks.forEach((steps, tIdx) => {
        const [r, c] = resolveTokenBoardCoords(colorIdx, steps, tIdx);
        const key = `${r.toFixed(1)},${c.toFixed(1)}`;
        const stackNum = cellGroups.get(key) || 0;
        cellGroups.set(key, stackNum + 1);
        const offsetAngle = stackNum * 1.4;
        const offsetMag = stackNum > 0 && steps > 0 ? 0.16 : 0;
        placedTokens.push({
          seatIdx: sIdx,
          tokenIdx: tIdx,
          colorIdx,
          row: r + Math.sin(offsetAngle) * offsetMag,
          col: c + Math.cos(offsetAngle) * offsetMag,
          playable:
            isMyTurn &&
            sIdx === mySeatIdx &&
            st.phase === "MOVE" &&
            activeValidTokens.includes(tIdx),
          steps,
        });
      });
    });
  }

  const activeSeat = st && st.turnSeatIdx >= 0 ? table.seats[st.turnSeatIdx] : null;
  const rollHistory = st?.rollHistory || [];

  return (
    <div className="space-y-4">
      {/* ADMIN PAUSE BANNER */}
      {paused && (
        <div className="bg-amber-950/80 border border-amber-400/60 rounded-xl px-4 py-2.5 flex items-center gap-2.5 text-xs text-amber-200 font-bold">
          <PauseCircle className="w-4 h-4 text-[#FACC15] shrink-0" />
          <span>Table temporarily paused by Administrator Referee — dice &amp; timers frozen.</span>
        </div>
      )}

      {/* DISPLAY THEME & VIEW CONTROLS */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#070C1D] border border-blue-900/60 rounded-xl px-4 py-3">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
          <span className="font-bold text-white">
            {isRealLife ? "Real-Life HD Two-Dice Mahogany Board" : "Ludo Royal VIP Two-Dice Arena"}
          </span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span className="tabular-nums text-slate-400">
            {diceCount} Ivory Dice · {table.seats.length} Players · Turn #{st?.turnCount || 0}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-1 bg-[#0F172A] border border-blue-900/60 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setDisplayTheme("REAL_LIFE");
                setBgFailed(false);
              }}
              className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                isRealLife ? "bg-[#FACC15] text-[#0A1128]" : "text-slate-300 hover:text-white"
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              Real-Life HD Board
            </button>
            <button
              type="button"
              onClick={() => {
                setDisplayTheme("ROYAL_VIP");
                setBgFailed(false);
              }}
              className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                !isRealLife ? "bg-[#FACC15] text-[#0A1128]" : "text-slate-300 hover:text-white"
              }`}
            >
              <Crown className="w-3.5 h-3.5" />
              Royal VIP Arena
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowPhotoShowcase((v) => !v)}
            className="px-3 py-2 rounded-lg bg-[#0F172A] hover:bg-[#1E3A8A] border border-blue-900/60 text-xs font-semibold text-slate-200 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            {showPhotoShowcase ? (
              <EyeOff className="w-3.5 h-3.5 text-[#FACC15]" />
            ) : (
              <Eye className="w-3.5 h-3.5 text-[#FACC15]" />
            )}
            {showPhotoShowcase ? "Hide HD Rules" : "Show HD Rules"}
          </button>
        </div>
      </div>

      {/* SEATS & COLOR HOUSE HEADERS */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {table.seats.map((s, idx) => {
          const activeTurn = st?.turnSeatIdx === idx && st?.phase !== "FINISHED";
          const colorIdx = resolveSeatColorIndex(st, idx, s.color, s.colorIndex);
          const colorStyle = paletteMap[colorIdx];
          const finishedCount = (st?.tokens?.[idx] || []).filter((p) => p === 57).length;
          return (
            <div
              key={s.userId + idx}
              className={`rounded-xl px-3 py-2.5 border transition-transform duration-150 ${
                activeTurn
                  ? "bg-[#1E3A8A]/85 border-[#FACC15] shadow-[0_0_18px_rgba(250,204,21,0.3)] -translate-y-0.5"
                  : "bg-[#070C1D] border-blue-900/60"
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1.5 font-bold text-slate-200 truncate">
                  <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${colorStyle.dot}`} aria-hidden="true" />
                  <span className="truncate">{colorStyle.label}</span>
                </span>
                <span className="font-mono tabular-nums text-slate-200 shrink-0 flex items-center gap-1">
                  {finishedCount}/4 <Crown className="w-3 h-3 text-[#FACC15]" />
                </span>
              </div>
              <div className="text-xs font-bold text-white truncate mt-1">
                {s.name} {idx === mySeatIdx ? "(You)" : ""}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-400 mt-0.5 flex items-center justify-between">
                <span>
                  Captures: <b className="text-emerald-400">{st?.captures?.[idx] || 0}</b>
                </span>
                {activeTurn && st && !paused && <span className="text-[#FACC15] font-bold">{st.secondsToAct}s</span>}
              </div>
            </div>
          );
        })}
      </div>

      {/* MAIN HD PHOTOREALISTIC BOARD + DUAL DICE & AI HUMAN FINGER TAP STAGE */}
      <div className="relative rounded-2xl overflow-hidden border border-amber-900/50 p-4 sm:p-5 shadow-2xl">
        {!bgFailed ? (
          <img
            src={tableBackdropSrc}
            alt={isRealLife ? "Polished mahogany Ludo table surface" : "Royal midnight gold Ludo arena surface"}
            referrerPolicy="no-referrer"
            onError={() => setBgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none"
          />
        ) : (
          <div
            className={`absolute inset-0 pointer-events-none ${
              isRealLife
                ? "bg-[radial-gradient(circle_at_center,#78350f_0%,#451a03_70%,#1c0a00_100%)]"
                : "bg-[radial-gradient(circle_at_center,#1e3a8a_0%,#0a1128_70%,#050814_100%)]"
            }`}
          />
        )}
        <div
          className={`absolute inset-0 pointer-events-none ${
            isRealLife
              ? "bg-gradient-to-b from-black/45 via-black/15 to-black/65"
              : "bg-gradient-to-b from-[#050814]/60 via-[#0A1128]/25 to-[#050814]/75"
          }`}
        />

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          {/* LEFT: 15x15 TACTILE PHYSICAL LUDO BOARD */}
          <div className="lg:col-span-7 flex flex-col items-center">
            <div
              className={`w-full max-w-[490px] rounded-2xl p-2.5 sm:p-3.5 shadow-[0_24px_48px_rgba(0,0,0,0.7)] border-2 ${
                isRealLife
                  ? "bg-gradient-to-br from-[#6B3A1E] via-[#4A2511] to-[#361909] border-[#B4783F]/75"
                  : "bg-gradient-to-br from-[#0F172A] via-[#0A1128] to-[#050814] border-[#FACC15]/70"
              }`}
            >
              <svg
                viewBox="0 0 15 15"
                className={`w-full rounded-xl overflow-hidden shadow-inner ${
                  isRealLife ? "bg-[#FAF6EC]" : "bg-[#0F172A]"
                }`}
                role="img"
                aria-label="Interactive Ludo Royal 15x15 game board"
              >
                <defs>
                  <filter id="pawnShadow" x="-30%" y="-30%" width="160%" height="160%">
                    <feDropShadow dx="0.06" dy="0.12" stdDeviation="0.09" floodColor="#000000" floodOpacity="0.48" />
                  </filter>
                </defs>

                {PERIMETER_COORDS.map(([r, c], idx) => {
                  let fill = isRealLife ? "#FCF9F0" : "#E2E8F0";
                  if (idx === 0) fill = paletteMap[0].fill;
                  else if (idx === 13) fill = paletteMap[1].fill;
                  else if (idx === 26) fill = paletteMap[2].fill;
                  else if (idx === 39) fill = paletteMap[3].fill;
                  else if (SAFE_TRACK.has(idx)) fill = isRealLife ? "#EFE6D2" : "#CBD5E1";

                  const isColoredStart = idx === 0 || idx === 13 || idx === 26 || idx === 39;

                  return (
                    <g key={`p_${idx}`}>
                      <rect
                        x={c}
                        y={r}
                        width={1}
                        height={1}
                        fill={fill}
                        stroke={isRealLife ? "#C5B495" : "#475569"}
                        strokeWidth={0.045}
                      />
                      {SAFE_TRACK.has(idx) && (
                        <polygon
                          points={starPolygonPoints(c + 0.5, r + 0.5, 0.32, 0.14)}
                          fill={isColoredStart ? "#FFFFFF" : isRealLife ? "#854D0E" : "#0F172A"}
                          fillOpacity={isColoredStart ? 0.92 : 0.42}
                        />
                      )}
                    </g>
                  );
                })}

                {[0, 1, 2, 3].map((colorIdx) =>
                  HOME_STRETS_BY_COLOR[colorIdx].map(([r, c], step) => (
                    <rect
                      key={`hs_${colorIdx}_${step}`}
                      x={c}
                      y={r}
                      width={1}
                      height={1}
                      fill={paletteMap[colorIdx].fill}
                      fillOpacity={0.9}
                      stroke={isRealLife ? "#FAF6EC" : "#0F172A"}
                      strokeWidth={0.055}
                    />
                  ))
                )}

                {[
                  { colorIdx: 0, x: 0, y: 0 },
                  { colorIdx: 1, x: 9, y: 0 },
                  { colorIdx: 2, x: 9, y: 9 },
                  { colorIdx: 3, x: 0, y: 9 },
                ].map((yard) => (
                  <g key={`yard_${yard.colorIdx}`}>
                    <rect
                      x={yard.x}
                      y={yard.y}
                      width={6}
                      height={6}
                      fill={paletteMap[yard.colorIdx].fill}
                      stroke={isRealLife ? "#4A2511" : "#050814"}
                      strokeWidth={0.08}
                    />
                    <rect
                      x={yard.x + 0.85}
                      y={yard.y + 0.85}
                      width={4.3}
                      height={4.3}
                      rx={0.55}
                      fill={isRealLife ? "#FAF6EC" : "#070C1D"}
                      stroke={isRealLife ? "#D6C8AC" : paletteMap[yard.colorIdx].stroke}
                      strokeWidth={0.06}
                    />
                    {YARD_SLOTS_BY_COLOR[yard.colorIdx].map(([yr, yc], si) => (
                      <circle
                        key={`ys_${si}`}
                        cx={yc + 0.5}
                        cy={yr + 0.5}
                        r={0.46}
                        fill={isRealLife ? "#EFE6D2" : "#1E293B"}
                        stroke={paletteMap[yard.colorIdx].fill}
                        strokeWidth={0.1}
                      />
                    ))}
                  </g>
                ))}

                <polygon
                  points="6,6 9,6 7.5,7.5"
                  fill={paletteMap[1].fill}
                  stroke={isRealLife ? "#4A2511" : "#050814"}
                  strokeWidth={0.06}
                />
                <polygon
                  points="9,6 9,9 7.5,7.5"
                  fill={paletteMap[2].fill}
                  stroke={isRealLife ? "#4A2511" : "#050814"}
                  strokeWidth={0.06}
                />
                <polygon
                  points="6,9 9,9 7.5,7.5"
                  fill={paletteMap[3].fill}
                  stroke={isRealLife ? "#4A2511" : "#050814"}
                  strokeWidth={0.06}
                />
                <polygon
                  points="6,6 6,9 7.5,7.5"
                  fill={paletteMap[0].fill}
                  stroke={isRealLife ? "#4A2511" : "#050814"}
                  strokeWidth={0.06}
                />
                <circle
                  cx={7.5}
                  cy={7.5}
                  r={0.56}
                  fill={isRealLife ? "#FAF6EC" : "#0A1128"}
                  stroke="#FACC15"
                  strokeWidth={0.09}
                />
                <polygon points={starPolygonPoints(7.5, 7.5, 0.34, 0.15)} fill="#FACC15" />

                {placedTokens.map((tok) => {
                  const colInfo = paletteMap[tok.colorIdx % 4];
                  const cx = tok.col + 0.5;
                  const cy = tok.row + 0.5;
                  return (
                    <g
                      key={`tok_${tok.seatIdx}_${tok.tokenIdx}`}
                      onClick={() =>
                        tok.playable && !busy && onMoveToken(tok.tokenIdx, selectedDieVal ?? undefined)
                      }
                      style={{ cursor: tok.playable ? "pointer" : "default" }}
                      filter="url(#pawnShadow)"
                    >
                      {tok.playable && (
                        <circle
                          cx={cx}
                          cy={cy}
                          r={0.52}
                          fill="#FACC15"
                          fillOpacity={0.25}
                          stroke="#FACC15"
                          strokeWidth={0.11}
                        />
                      )}
                      <circle
                        cx={cx}
                        cy={cy + 0.04}
                        r={0.37}
                        fill={colInfo.dark}
                        stroke={tok.playable ? "#FACC15" : "#0F172A"}
                        strokeWidth={tok.playable ? 0.08 : 0.05}
                      />
                      <circle
                        cx={cx}
                        cy={cy}
                        r={0.31}
                        fill={colInfo.fill}
                        stroke={colInfo.stroke}
                        strokeWidth={0.04}
                      />
                      <circle cx={cx - 0.09} cy={cy - 0.1} r={0.11} fill={colInfo.light} fillOpacity={0.75} />
                      <circle cx={cx} cy={cy} r={0.11} fill="#FFFFFF" fillOpacity={0.9} />
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>

          {/* RIGHT: HYPER-REALISTIC DUAL DICE TRAY + AI HUMAN FINGER TAP-TO-ROLL */}
          <div className="lg:col-span-5 space-y-3">
            {table.winnerInfo ? (
              <div className="bg-[#070C1D]/95 border border-emerald-400/60 rounded-2xl p-5 space-y-2.5 text-center shadow-2xl backdrop-blur-sm">
                <Trophy className="w-9 h-9 text-[#FACC15] mx-auto" />
                <div className="text-base font-black text-white">
                  {table.winnerInfo.name} Crowned Champion!
                </div>
                <div className="text-2xl font-mono font-black tabular-nums text-emerald-400">
                  +{formatNaira(table.winnerInfo.winnerPayout)}
                </div>
                <p className="text-xs text-slate-300 tabular-nums">
                  Pot {formatNaira(table.winnerInfo.potTotal)} · Rake {formatNaira(table.winnerInfo.houseRake)}
                </p>
              </div>
            ) : (
              <div className="relative rounded-2xl overflow-hidden bg-[#070C1D]/92 border border-white/15 p-4 space-y-3.5 shadow-2xl backdrop-blur-sm">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-200 flex items-center gap-1.5">
                    <Dices className="w-4 h-4 text-[#FACC15]" />
                    {diceCount === 2 ? "Two Ivory Dice Tray" : "Single Ivory Die"}
                    {st?.isDoubleRoll && (
                      <span className="text-[#FACC15] font-black ml-1">DOUBLE!</span>
                    )}
                  </span>
                  <span className="font-mono tabular-nums text-[#FACC15]">
                    {activeSeat ? activeSeat.name : `Turn #${st?.turnCount || 0}`}
                  </span>
                </div>

                {/* INTERACTIVE TWO-DICE STAGE WITH AI HYPER-REALISTIC HUMAN FINGER TAP */}
                <div
                  role={isMyTurn && st?.phase === "ROLL" ? "button" : undefined}
                  tabIndex={isMyTurn && st?.phase === "ROLL" ? 0 : -1}
                  onClick={isMyTurn && st?.phase === "ROLL" ? handleFingerTapRoll : undefined}
                  onKeyDown={(e) => {
                    if ((e.key === "Enter" || e.key === " ") && isMyTurn && st?.phase === "ROLL") {
                      e.preventDefault();
                      handleFingerTapRoll();
                    }
                  }}
                  aria-label={isMyTurn && st?.phase === "ROLL" ? "Tap dice with hand to roll two dice" : "Ludo dual dice tray"}
                  className={`relative rounded-xl overflow-hidden border h-40 flex items-center justify-center gap-3.5 px-4 transition-all ${
                    isMyTurn && st?.phase === "ROLL"
                      ? "border-[#FACC15] cursor-pointer hover:shadow-[0_0_24px_rgba(250,204,21,0.35)]"
                      : "border-white/15"
                  }`}
                >
                  {!diceBgFailed ? (
                    <img
                      src={isRealLife ? LUDO_HD_ASSETS.twoIvoryDiceBoard : LUDO_HD_ASSETS.carvedDiceCloseup}
                      alt="Two carved cream ivory dice resting inside a velvet mahogany tray"
                      referrerPolicy="no-referrer"
                      onError={() => setDiceBgFailed(true)}
                      className="absolute inset-0 w-full h-full object-cover opacity-55 pointer-events-none"
                    />
                  ) : (
                    <div className="absolute inset-0 bg-gradient-to-br from-[#291709] to-[#0A1128]" />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-black/60 pointer-events-none" />

                  {/* TWO TACTILE CARVED DICE */}
                  <div className="relative z-10 flex items-center gap-3">
                    {dicePair.map((dieVal, idx) => {
                      const isSpent = dieUsedFlags[idx];
                      const isSelectedDie =
                        st?.phase === "MOVE" && !isSpent && selectedDieVal === dieVal;
                      const canSelectDie =
                        isMyTurn && st?.phase === "MOVE" && !isSpent && Boolean(st.diceTokensMap?.[dieVal]?.length);

                      return (
                        <button
                          key={`die_${idx}`}
                          type="button"
                          disabled={!canSelectDie && !(isMyTurn && st?.phase === "ROLL")}
                          onClick={(e) => {
                            if (isMyTurn && st?.phase === "ROLL") {
                              e.stopPropagation();
                              handleFingerTapRoll();
                              return;
                            }
                            if (canSelectDie) {
                              e.stopPropagation();
                              setSelectedDieVal((prev) => (prev === dieVal ? null : dieVal));
                            }
                          }}
                          title={
                            isMyTurn && st?.phase === "ROLL"
                              ? "Tap to roll two dice"
                              : canSelectDie
                              ? `Tap to spend die [${dieVal}]`
                              : isSpent
                              ? `Die [${dieVal}] already played`
                              : `Die ${idx + 1}: ${dieVal}`
                          }
                          className={`relative w-16 h-16 sm:w-[70px] sm:h-[70px] rounded-2xl p-2.5 grid grid-cols-3 grid-rows-3 gap-0.5 shadow-[0_14px_26px_rgba(0,0,0,0.7)] transition-transform duration-150 ${
                            isRealLife
                              ? "bg-gradient-to-br from-[#FFFDF7] to-[#E8DCC0] border-2"
                              : "bg-gradient-to-br from-[#FACC15] to-amber-500 border-2"
                          } ${
                            isSelectedDie
                              ? "border-emerald-400 ring-2 ring-emerald-400 scale-105"
                              : isSpent
                              ? "border-slate-500 opacity-40 scale-95"
                              : canSelectDie || (isMyTurn && st?.phase === "ROLL")
                              ? "border-[#FACC15] cursor-pointer hover:scale-105"
                              : "border-[#D4C3A3]"
                          } ${fingerTapAnim || busy ? "scale-95" : ""}`}
                        >
                          {Array.from({ length: 9 }, (_, cell) => (
                            <div key={cell} className="flex items-center justify-center">
                              {(DICE_DOTS[dieVal] || []).includes(cell) && (
                                <span
                                  className={`w-2.5 h-2.5 rounded-full shadow-inner ${
                                    isRealLife
                                      ? dieVal === 1 || dieVal === 6
                                        ? "bg-[#991B1B]"
                                        : "bg-[#1C1917]"
                                      : "bg-[#0A1128]"
                                  }`}
                                />
                              )}
                            </div>
                          ))}
                          {isSpent && (
                            <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-emerald-500 text-[#0A1128] flex items-center justify-center shadow">
                              <Check className="w-3 h-3 stroke-[3]" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* AI-GENERATED HYPER-REALISTIC HUMAN FINGER TAP OVERLAY */}
                  {isMyTurn && st?.phase === "ROLL" && !handImgFailed && (
                    <div
                      className={`relative z-20 flex flex-col items-center pointer-events-none transition-transform duration-150 ${
                        fingerTapAnim ? "translate-y-2 scale-95" : "translate-y-0"
                      }`}
                    >
                      <div className="w-16 h-16 rounded-full overflow-hidden border-2 border-[#FACC15] shadow-[0_8px_22px_rgba(0,0,0,0.8)]">
                        <img
                          src={LUDO_HD_ASSETS.humanFingerTap}
                          alt="Human hand index finger tapping two cream ivory dice"
                          referrerPolicy="no-referrer"
                          onError={() => setHandImgFailed(true)}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <span className="mt-1 px-2 py-0.5 rounded bg-[#0A1128]/90 border border-[#FACC15]/70 text-[10px] font-black text-[#FACC15] whitespace-nowrap">
                        TAP TO ROLL
                      </span>
                    </div>
                  )}
                </div>

                {/* REMAINING DICE / MOVE FILTER INDICATOR */}
                {st?.phase === "MOVE" && remainingDice.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-[#0F172A] border border-blue-900/50 rounded-lg px-3 py-1.5 text-[11px]">
                    <span className="text-slate-300 font-semibold">
                      Remaining Dice:{" "}
                      <b className="font-mono text-[#FACC15]">{remainingDice.join(" + ")}</b>
                    </span>
                    <span className="text-slate-400">
                      {selectedDieVal !== null
                        ? `Spending [${selectedDieVal}]`
                        : "Tap a die to filter moves"}
                    </span>
                  </div>
                )}

                <div className="bg-[#0F172A]/90 border border-white/10 rounded-xl p-2.5 text-xs text-slate-200 min-h-[42px]">
                  {st?.lastActionText || "Waiting for table kick-off..."}
                </div>

                {mySeatIdx >= 0 ? (
                  <div className="space-y-2">
                    <button
                      type="button"
                      disabled={!isMyTurn || st?.phase !== "ROLL" || busy}
                      onClick={handleFingerTapRoll}
                      className="w-full py-3 px-4 rounded-xl bg-[#FACC15] hover:bg-yellow-300 disabled:opacity-45 text-[#0A1128] font-black text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap"
                    >
                      <Hand className="w-4 h-4 shrink-0" />
                      <span className="truncate">
                        {paused
                          ? "Table Paused by Admin"
                          : isMyTurn
                          ? st?.phase === "ROLL"
                            ? `Tap & Roll ${diceCount} Dice`
                            : `Move Highlighted Pawn (${remainingDice.join(", ")})`
                          : `Waiting for ${table.seats[st?.turnSeatIdx || 0]?.name || "opponent"}`}
                      </span>
                    </button>

                    {isMyTurn && st?.phase === "MOVE" && activeValidTokens.length > 0 && (
                      <div className="grid grid-cols-2 gap-2">
                        {activeValidTokens.map((tIdx) => {
                          const myPos = st?.tokens?.[mySeatIdx]?.[tIdx] ?? 0;
                          const matchingDie =
                            selectedDieVal !== null
                              ? selectedDieVal
                              : remainingDice.find((d) =>
                                  myPos === 0 ? d === 6 : myPos + d <= 57
                                );
                          return (
                            <button
                              key={tIdx}
                              type="button"
                              disabled={busy}
                              onClick={() => onMoveToken(tIdx, matchingDie)}
                              className="py-2 px-3 rounded-lg bg-[#1E3A8A] hover:bg-blue-700 border border-[#FACC15]/60 text-xs font-bold text-[#FACC15] cursor-pointer whitespace-nowrap font-mono tabular-nums"
                            >
                              Pawn #{tIdx + 1} {matchingDie ? `(+${matchingDie})` : ""}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-center text-xs text-slate-200 bg-[#0F172A]/90 border border-blue-900/60 rounded-xl p-3">
                    <Shield className="w-3.5 h-3.5 inline mr-1.5 text-[#FACC15]" />
                    Spectator View — place live winner bets on the slip to the right.
                  </div>
                )}

                {/* LIVE ROLL HISTORY FEED */}
                {rollHistory.length > 0 && (
                  <div className="pt-2 border-t border-white/10">
                    <div className="text-[10px] font-bold text-slate-400 uppercase mb-1.5">
                      Recent Two-Dice Rolls
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {rollHistory.slice(0, 6).map((rh, i) => (
                        <span
                          key={rh.createdAt + i}
                          className={`px-2 py-0.5 rounded text-[10px] font-mono tabular-nums border ${
                            rh.isDouble
                              ? "bg-[#FACC15]/15 border-[#FACC15]/60 text-[#FACC15] font-bold"
                              : "bg-[#0F172A] border-blue-900/60 text-slate-300"
                          }`}
                        >
                          S{rh.seatIdx + 1}: [{rh.dicePair.join("+")}]={rh.total}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* HYPER-REALISTIC TWO-DICE REAL-LIFE SCENE & COMPLETE LUDO RULES */}
      {showPhotoShowcase && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch bg-[#070C1D] border border-blue-900/60 rounded-2xl overflow-hidden">
          <div className="lg:col-span-6 relative min-h-[220px] overflow-hidden bg-[#0F172A]">
            {!photoFailed ? (
              <img
                src={LUDO_HD_ASSETS.reallifeGameplayScene}
                alt="Real-life Nigerian wooden Ludo game played around a walnut table"
                referrerPolicy="no-referrer"
                onError={() => setPhotoFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full min-h-[220px] bg-gradient-to-br from-amber-950 via-[#0A1128] to-emerald-950 flex flex-col items-center justify-center p-6 text-center">
                <Star className="w-8 h-8 text-[#FACC15] mb-2" />
                <div className="text-sm font-bold text-white">Real-Life Ludo Two-Dice Table</div>
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent pointer-events-none" />
            <div className="absolute bottom-3 left-4 right-4 text-white">
              <div className="text-xs text-[#FACC15] font-bold">
                Authentic Two-Dice Wooden Ludo Board &amp; Finger-Tap Play
              </div>
              <div className="text-sm font-black mt-0.5">
                Pick Color · Set Bet · Place Bet · Tap &amp; Roll Two Ivory Dice
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 p-4 sm:p-5 flex flex-col justify-between gap-3">
            <div className="space-y-1">
              <h5 className="text-sm font-black text-white">
                Official Two-Dice Real-Life Ludo Rules
              </h5>
              <p className="text-xs text-slate-400">
                Both ivory dice roll together. Spend them across two separate pawns or chain both on one pawn to overtake opponents fast.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs text-slate-200">
              <div>
                <span className="font-black text-[#FACC15] tabular-nums mr-1.5">6</span>
                Roll any 6 to bring pawn out
              </div>
              <div>
                <span className="font-black text-[#FACC15] mr-1.5">2×</span>
                Doubles or captures grant bonus roll
              </div>
              <div>
                <span className="font-black text-[#FACC15] mr-1.5">★</span>
                8 star tiles shield pawns from kicks
              </div>
              <div>
                <span className="font-black text-[#FACC15] tabular-nums mr-1.5">3×</span>
                Three consecutive doubles forfeit turn
              </div>
            </div>

            <div className="pt-2 border-t border-blue-900/50 text-[11px] text-slate-400 flex items-center justify-between gap-2 tabular-nums">
              <span>Server-Verified Dual-Die RNG</span>
              <span className="text-emerald-400 font-semibold">Live Pot {formatNaira(table.potTotal)}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
