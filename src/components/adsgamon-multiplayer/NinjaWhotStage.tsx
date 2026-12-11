import React, { useState } from "react";
import {
  AlertTriangle,
  Camera,
  Eye,
  EyeOff,
  Flame,
  Layers,
  Shield,
  Sparkles,
  Swords,
  Trophy,
} from "lucide-react";
import { MultiplayerTable, WhotCard, WhotGameState, WhotShapeType } from "./types";
import { formatNaira } from "../adsgamon/types";
import { WHOT_HD_ASSETS } from "../adsgamon-games/gameMediaAssets";

interface NinjaWhotStageProps {
  table: MultiplayerTable;
  busy: boolean;
  onPlayCard: (cardId: string, demandedShape?: WhotShapeType) => void;
  onDrawMarket: () => void;
}

type WhotDisplayTheme = "NINJA" | "REAL_LIFE";

const SHAPE_LIST: WhotShapeType[] = ["CIRCLE", "TRIANGLE", "CROSS", "SQUARE", "STAR"];

const NINJA_SHAPE_STYLE: Record<WhotShapeType, { color: string; label: string }> = {
  CIRCLE: { color: "#DC2626", label: "Circle" },
  TRIANGLE: { color: "#059669", label: "Triangle" },
  CROSS: { color: "#2563EB", label: "Cross" },
  SQUARE: { color: "#D97706", label: "Square" },
  STAR: { color: "#7C3AED", label: "Star" },
  WHOT: { color: "#0F172A", label: "Whot!" },
};

const CLASSIC_WHOT_INK = "#8B1D24";

const WhotShapeSvg: React.FC<{
  shape: WhotShapeType;
  size?: number;
  classicInk?: boolean;
}> = ({ shape, size = 34, classicInk = false }) => {
  const color = classicInk ? CLASSIC_WHOT_INK : NINJA_SHAPE_STYLE[shape]?.color || "#0A1128";

  if (shape === "CIRCLE") {
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
        <circle cx="20" cy="20" r="14" fill={color} />
      </svg>
    );
  }
  if (shape === "TRIANGLE") {
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
        <polygon points="20,5 35,33 5,33" fill={color} />
      </svg>
    );
  }
  if (shape === "CROSS") {
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
        <rect x="14.5" y="4.5" width="11" height="31" rx="2" fill={color} />
        <rect x="4.5" y="14.5" width="31" height="11" rx="2" fill={color} />
      </svg>
    );
  }
  if (shape === "SQUARE") {
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
        <rect x="6.5" y="6.5" width="27" height="27" rx="3" fill={color} />
      </svg>
    );
  }
  if (shape === "STAR") {
    return (
      <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
        <polygon
          points="20,3.5 24.8,14.2 36.5,15.4 27.4,23.2 30.1,35 20,28.8 9.9,35 12.6,23.2 3.5,15.4 15.2,14.2"
          fill={color}
        />
      </svg>
    );
  }
  return (
    <div
      className={`font-black tracking-tight px-2 py-1 rounded border select-none ${
        classicInk
          ? "text-[11px] bg-[#8B1D24] text-[#FCF8EF] border-[#8B1D24]"
          : "text-[11px] bg-[#0A1128] text-[#FACC15] border-[#FACC15]"
      }`}
    >
      Whot!
    </div>
  );
};

function isCardPlayableClient(st: WhotGameState | null, card: WhotCard): boolean {
  if (!st || st.phase !== "PLAYING") return false;
  if (st.pendingPickCount > 0) {
    return st.pendingPickType === 2 && card.number === 2;
  }
  if (card.shape === "WHOT" || card.number === 20) return true;
  return card.shape === st.activeShape || card.number === st.activeNumber;
}

function getSpecialTag(num: number, shape: WhotShapeType): string {
  if (num === 1) return "Hold On";
  if (num === 2) return "Pick 2";
  if (num === 5) return "Pick 3";
  if (num === 8) return "Suspend";
  if (num === 14) return "Market";
  if (num === 20 || shape === "WHOT") return "Wild 20";
  return NINJA_SHAPE_STYLE[shape]?.label || shape;
}

const CardBackArt: React.FC<{
  theme: WhotDisplayTheme;
  className?: string;
}> = ({ theme, className = "" }) => {
  const [failed, setFailed] = useState(false);
  const src = theme === "REAL_LIFE" ? WHOT_HD_ASSETS.cardBackClassic : WHOT_HD_ASSETS.cardBackNinja;

  if (failed) {
    return (
      <div
        className={`w-full h-full flex items-center justify-center rounded-xl ${
          theme === "REAL_LIFE"
            ? "bg-gradient-to-br from-[#6B121A] to-[#3B080D] border border-amber-200/50 text-amber-100"
            : "bg-gradient-to-br from-[#0F172A] to-[#050814] border border-[#FACC15]/60 text-[#FACC15]"
        } ${className}`}
      >
        <span className="font-black text-[10px] tracking-widest">WHOT</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={theme === "REAL_LIFE" ? "Classic Whot Card Back" : "Ninja Whot Card Back"}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`w-full h-full object-cover ${className}`}
    />
  );
};

const PhysicalWhotCardFace: React.FC<{
  card: WhotCard;
  theme: WhotDisplayTheme;
  size?: "md" | "lg";
}> = ({ card, theme, size = "md" }) => {
  const isClassic = theme === "REAL_LIFE";
  const inkColor = isClassic ? CLASSIC_WHOT_INK : NINJA_SHAPE_STYLE[card.shape]?.color || "#0A1128";
  const isLarge = size === "lg";
  const dimClasses = isLarge ? "w-28 h-40 p-2.5 rounded-2xl" : "w-20 h-28 sm:w-22 sm:h-32 p-2 rounded-xl";

  return (
    <div
      className={`${dimClasses} flex flex-col justify-between select-none relative overflow-hidden ${
        isClassic
          ? "bg-gradient-to-br from-[#FFFDF7] via-[#FBF5E8] to-[#F1E8D3] border border-[#D8CBB1] shadow-[0_10px_24px_rgba(0,0,0,0.52),inset_0_1px_0_rgba(255,255,255,0.9)]"
          : "bg-gradient-to-br from-[#FFFFFF] via-[#F8FAFC] to-[#E2E8F0] border border-slate-300 shadow-[0_12px_26px_rgba(0,0,0,0.58),inset_0_1px_0_rgba(255,255,255,0.95)]"
      }`}
    >
      {/* Top Index */}
      <div className="flex items-start justify-between leading-none" style={{ color: inkColor }}>
        <div className="flex flex-col items-center">
          <span className={`font-black tabular-nums ${isLarge ? "text-base" : "text-xs"}`}>
            {card.number}
          </span>
          {card.shape !== "WHOT" && (
            <div className="mt-0.5">
              <WhotShapeSvg shape={card.shape} size={isLarge ? 11 : 9} classicInk={isClassic} />
            </div>
          )}
        </div>
        <span className="text-[9px] font-bold tracking-tight opacity-75">
          {getSpecialTag(card.number, card.shape)}
        </span>
      </div>

      {/* Center Pip */}
      <div className="flex items-center justify-center my-auto">
        <WhotShapeSvg shape={card.shape} size={isLarge ? 50 : 34} classicInk={isClassic} />
      </div>

      {/* Bottom Inverted Index */}
      <div
        className="flex items-start justify-between leading-none rotate-180"
        style={{ color: inkColor }}
      >
        <div className="flex flex-col items-center">
          <span className={`font-black tabular-nums ${isLarge ? "text-base" : "text-xs"}`}>
            {card.number}
          </span>
          {card.shape !== "WHOT" && (
            <div className="mt-0.5">
              <WhotShapeSvg shape={card.shape} size={isLarge ? 11 : 9} classicInk={isClassic} />
            </div>
          )}
        </div>
        <span className="text-[9px] font-bold tracking-tight opacity-70">
          {isClassic ? "Whot!" : "Ninja"}
        </span>
      </div>
    </div>
  );
};

export const NinjaWhotStage: React.FC<NinjaWhotStageProps> = ({
  table,
  busy,
  onPlayCard,
  onDrawMarket,
}) => {
  const st = table.state as WhotGameState | null;
  const mySeatIdx = table.mySeatIdx;
  const isMyTurn = Boolean(st && st.phase === "PLAYING" && mySeatIdx >= 0 && st.turnSeatIdx === mySeatIdx);
  const [whotPickerCardId, setWhotPickerCardId] = useState<string | null>(null);
  const [displayTheme, setDisplayTheme] = useState<WhotDisplayTheme>("REAL_LIFE");
  const [showPhotoShowcase, setShowPhotoShowcase] = useState<boolean>(true);
  const [bgFailed, setBgFailed] = useState<boolean>(false);
  const [photoFailed, setPhotoFailed] = useState<boolean>(false);

  const handleCardClick = (card: WhotCard) => {
    if (!isMyTurn || busy) return;
    if (!isCardPlayableClient(st, card)) return;
    if (card.shape === "WHOT" || card.number === 20) {
      setWhotPickerCardId(card.id);
      return;
    }
    onPlayCard(card.id);
  };

  const opponentSeats = table.seats
    .map((s, idx) => ({ seat: s, idx }))
    .filter(({ idx }) => idx !== mySeatIdx);

  const activeSeat = st && st.turnSeatIdx >= 0 ? table.seats[st.turnSeatIdx] : null;
  const isRealLife = displayTheme === "REAL_LIFE";
  const tableBackdropSrc = isRealLife ? WHOT_HD_ASSETS.reallifeTableFelt : WHOT_HD_ASSETS.ninjaDojoArena;

  return (
    <div className="space-y-4">
      {/* DISPLAY MODE & VIEW CONTROLS */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#070C1D] border border-blue-900/60 rounded-xl px-4 py-3">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
          <span className="font-bold text-white">
            {isRealLife ? "Real-Life HD Card Table" : "Ninja Whot Dojo Arena"}
          </span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span className="tabular-nums text-slate-400">
            {table.seats.length} Seats · {st?.deckCount ?? 0} Market Cards Left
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
                isRealLife
                  ? "bg-[#FACC15] text-[#0A1128]"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              Real-Life HD Table
            </button>
            <button
              type="button"
              onClick={() => {
                setDisplayTheme("NINJA");
                setBgFailed(false);
              }}
              className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                !isRealLife
                  ? "bg-[#FACC15] text-[#0A1128]"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              <Swords className="w-3.5 h-3.5" />
              Ninja Whot Arena
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowPhotoShowcase((v) => !v)}
            className="px-3 py-2 rounded-lg bg-[#0F172A] hover:bg-[#1E3A8A] border border-blue-900/60 text-xs font-semibold text-slate-200 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            {showPhotoShowcase ? <EyeOff className="w-3.5 h-3.5 text-[#FACC15]" /> : <Eye className="w-3.5 h-3.5 text-[#FACC15]" />}
            {showPhotoShowcase ? "Hide HD Table Photo" : "Show HD Table Photo"}
          </button>
        </div>
      </div>

      {/* MAIN HD PLAYABLE TABLETOP */}
      <div
        className={`relative rounded-2xl overflow-hidden border min-h-[470px] p-4 sm:p-6 flex flex-col justify-between gap-5 ${
          isRealLife ? "border-amber-900/60 shadow-2xl" : "border-yellow-400/35 shadow-2xl"
        }`}
      >
        {/* HD Photographic Surface + Safe Fallback */}
        {!bgFailed ? (
          <img
            src={tableBackdropSrc}
            alt={isRealLife ? "Real-life emerald felt and mahogany Whot table" : "Ninja Whot dark obsidian dojo table"}
            referrerPolicy="no-referrer"
            onError={() => setBgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover pointer-events-none select-none"
          />
        ) : (
          <div
            className={`absolute inset-0 pointer-events-none ${
              isRealLife
                ? "bg-[radial-gradient(circle_at_center,#14532d_0%,#052e16_65%,#2c160c_100%)]"
                : "bg-[radial-gradient(circle_at_center,#1e293b_0%,#0a1128_70%,#050814_100%)]"
            }`}
          />
        )}

        {/* Measured Contrast Scrim keeping natural felt & table richness visible */}
        <div
          className={`absolute inset-0 pointer-events-none ${
            isRealLife
              ? "bg-gradient-to-b from-black/55 via-black/20 to-black/75"
              : "bg-gradient-to-b from-[#050814]/75 via-[#0A1128]/35 to-[#050814]/85"
          }`}
        />

        {/* OPPONENTS AROUND TOP EDGE OF THE TABLE */}
        <div className="relative z-10 flex flex-wrap items-start justify-center gap-4">
          {opponentSeats.map(({ seat, idx }) => {
            const cardsLeft = st?.seatCardCounts?.[idx] ?? 6;
            const activeTurn = st?.turnSeatIdx === idx && st?.phase === "PLAYING";
            const combos = st?.ninjaCombos?.[idx] || 0;
            const visibleFanCount = Math.min(6, Math.max(1, cardsLeft));

            return (
              <div
                key={seat.userId + idx}
                className={`min-w-[180px] rounded-xl px-3.5 py-2.5 border backdrop-blur-sm transition-transform duration-150 ${
                  activeTurn
                    ? "bg-[#0A1128]/90 border-[#FACC15] shadow-[0_0_20px_rgba(250,204,21,0.35)] -translate-y-0.5"
                    : "bg-[#070C1D]/80 border-white/15"
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">{seat.name}</div>
                    <div className="text-[11px] text-slate-300 tabular-nums mt-0.5 flex items-center gap-1.5">
                      <span>Seat {idx + 1}</span>
                      <span aria-hidden="true">·</span>
                      <span className={cardsLeft <= 1 ? "text-red-400 font-bold" : "text-slate-200 font-semibold"}>
                        {cardsLeft} {cardsLeft === 1 ? "card (Last Card)" : "cards"}
                      </span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    {activeTurn && st ? (
                      <div className="text-xs font-mono font-black tabular-nums text-[#FACC15]">
                        {st.secondsToAct}s
                      </div>
                    ) : (
                      <div className="text-[11px] font-mono tabular-nums text-emerald-400 flex items-center justify-end gap-1">
                        <Flame className="w-3 h-3" /> {combos}
                      </div>
                    )}
                  </div>
                </div>

                {/* Tactile Fanned Opponent Card Backs */}
                <div className="flex items-center justify-center pt-2.5 pb-0.5">
                  <div className="flex items-center justify-center pl-2">
                    {Array.from({ length: visibleFanCount }).map((_, cIdx) => {
                      const angle = (cIdx - (visibleFanCount - 1) / 2) * 7;
                      return (
                        <div
                          key={cIdx}
                          style={{ transform: `rotate(${angle}deg)` }}
                          className="-ml-3 w-8 h-11 rounded-[5px] overflow-hidden border border-white/75 shadow-md bg-[#111827] shrink-0"
                        >
                          <CardBackArt theme={displayTheme} />
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* LIVE GAMEPLAY COMMENTARY & ACTION CALLOUT BAR */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#070C1D]/85 border border-white/15 backdrop-blur-sm text-xs">
          <div className="flex items-center gap-2 text-slate-100">
            <span className="font-semibold">{st?.lastActionText || "Table dealt and ready to play."}</span>
            {activeSeat && st?.phase === "PLAYING" && (
              <>
                <span aria-hidden="true" className="text-slate-500">·</span>
                <span className="text-[#FACC15] font-bold">
                  Turn: {st.turnSeatIdx === mySeatIdx ? "Your Move" : activeSeat.name}
                </span>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
            {st?.lastCardBanner && (
              <span className="text-red-300 flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5" />
                {st.lastCardBanner}
              </span>
            )}
            {st && st.pendingPickCount > 0 && (
              <span className="text-amber-300 flex items-center gap-1 tabular-nums">
                <AlertTriangle className="w-3.5 h-3.5" />
                Pick +{st.pendingPickCount} Active
              </span>
            )}
          </div>
        </div>

        {/* CENTER FELT: 3D MARKET PILE + STACKED OPEN DISCARD */}
        {table.winnerInfo ? (
          <div className="relative z-10 bg-[#070C1D]/92 border border-emerald-400/60 rounded-2xl p-6 text-center space-y-2.5 max-w-md mx-auto shadow-2xl backdrop-blur-sm">
            <Trophy className="w-9 h-9 text-[#FACC15] mx-auto" />
            <div className="text-lg font-black text-white">
              {table.winnerInfo.name} Called Check Up!
            </div>
            <div className="text-2xl font-mono font-black tabular-nums text-emerald-400">
              +{formatNaira(table.winnerInfo.winnerPayout)}
            </div>
            <div className="text-xs text-slate-300 tabular-nums">
              Total Pot {formatNaira(table.winnerInfo.potTotal)} · House Rake {formatNaira(table.winnerInfo.houseRake)}
            </div>
          </div>
        ) : (
          <div className="relative z-10 flex flex-wrap items-center justify-center gap-8 sm:gap-14 py-3">
            {/* 3D STACKED MARKET DRAW DECK */}
            <div className="flex flex-col items-center gap-2.5">
              <button
                type="button"
                disabled={!isMyTurn || busy}
                onClick={onDrawMarket}
                className={`group relative w-28 h-40 rounded-2xl transition-transform duration-150 cursor-pointer disabled:opacity-65 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-[#FACC15] ${
                  isMyTurn ? "hover:-translate-y-1.5" : ""
                }`}
                aria-label={st && st.pendingPickCount > 0 ? `Draw ${st.pendingPickCount} cards from Market` : "Draw 1 card from Market"}
              >
                {/* Stacked Deck Thickness Layers */}
                <div className="absolute inset-0 translate-x-1.5 translate-y-1.5 rounded-2xl bg-[#E5DFD2] border border-black/25 shadow-lg" />
                <div className="absolute inset-0 translate-x-0.5 translate-y-0.5 rounded-2xl bg-[#F3EFE6] border border-black/25" />

                {/* Top HD Card Back Surface */}
                <div
                  className={`relative w-full h-full rounded-2xl overflow-hidden border-2 shadow-2xl ${
                    isMyTurn
                      ? "border-[#FACC15] shadow-[0_0_24px_rgba(250,204,21,0.38)]"
                      : "border-white/70"
                  }`}
                >
                  <CardBackArt theme={displayTheme} />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/65 to-transparent px-2.5 py-2 text-center">
                    <div className="text-[11px] font-black text-white flex items-center justify-center gap-1">
                      <Layers className="w-3.5 h-3.5 text-[#FACC15]" />
                      {st && st.pendingPickCount > 0 ? `Draw +${st.pendingPickCount}` : "Market"}
                    </div>
                  </div>
                </div>
              </button>

              <div className="text-xs font-medium text-slate-200 tabular-nums">
                {st?.deckCount ?? 0} cards in deck
              </div>
            </div>

            {/* ACTIVE OPEN DISCARD STACK */}
            {st?.topDiscard && (
              <div className="flex flex-col items-center gap-2.5">
                <div className="relative">
                  {/* Under-cards giving real stacked-deck physics */}
                  {st.discardCount > 2 && (
                    <div
                      className="absolute inset-0 rounded-2xl bg-[#EFE9DA] border border-black/20 shadow-md -rotate-6 -translate-x-1"
                      aria-hidden="true"
                    />
                  )}
                  {st.discardCount > 1 && (
                    <div
                      className="absolute inset-0 rounded-2xl bg-[#F7F2E7] border border-black/20 shadow-md rotate-3 translate-x-1"
                      aria-hidden="true"
                    />
                  )}

                  {/* Active Open Face Card */}
                  <div className="relative transition-transform duration-150">
                    <PhysicalWhotCardFace card={st.topDiscard} theme={displayTheme} size="lg" />
                  </div>
                </div>

                {/* Unboxed Clean Active Suit Callout */}
                <div className="flex items-center gap-2 text-xs text-slate-100 bg-[#070C1D]/85 border border-white/15 px-3 py-1.5 rounded-lg">
                  <WhotShapeSvg shape={st.activeShape} size={15} classicInk={false} />
                  <span className="text-slate-300">Active Suit:</span>
                  <strong className="text-[#FACC15]">{NINJA_SHAPE_STYLE[st.activeShape]?.label || st.activeShape}</strong>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                  <span className="tabular-nums text-slate-300">{st.discardCount} played</span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* PLAYER INTERACTIVE HAND AT BOTTOM OF TABLE */}
        <div className="relative z-10 pt-2 border-t border-white/10">
          {mySeatIdx >= 0 && st && st.phase === "PLAYING" ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-white font-bold">
                  <Sparkles className="w-4 h-4 text-[#FACC15]" />
                  <span>Your Hand ({st.myHand.length} cards)</span>
                  {mySeatIdx >= 0 && (
                    <>
                      <span aria-hidden="true" className="text-slate-500">·</span>
                      <span className="text-slate-300 font-medium tabular-nums">
                        Seat {mySeatIdx + 1} · {st.secondsToAct}s left
                      </span>
                    </>
                  )}
                </div>
                <span className="text-[11px] text-slate-300">
                  {isMyTurn
                    ? st.pendingPickCount > 0
                      ? "Defend with a 2 (Pick Two) or tap Market to draw!"
                      : "Your turn — tap any highlighted card to play onto the pile."
                    : "Waiting for opponent move..."}
                </span>
              </div>

              <div className="flex flex-wrap gap-2.5 justify-center pt-1">
                {st.myHand.map((card, idx) => {
                  const playable = isMyTurn && isCardPlayableClient(st, card);
                  const fanAngle =
                    st.myHand.length <= 8 ? (idx - (st.myHand.length - 1) / 2) * 1.4 : 0;

                  return (
                    <button
                      key={card.id}
                      type="button"
                      disabled={!playable || busy}
                      onClick={() => handleCardClick(card)}
                      style={{ transform: playable ? undefined : `rotate(${fanAngle}deg)` }}
                      className={`group rounded-xl transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-[#FACC15] ${
                        playable
                          ? "ring-2 ring-[#FACC15] shadow-[0_0_22px_rgba(250,204,21,0.5)] hover:-translate-y-3 cursor-pointer"
                          : "opacity-65 hover:opacity-80 cursor-not-allowed"
                      }`}
                      title={
                        playable
                          ? `Play ${card.number} ${card.shape}`
                          : "Does not match active suit or number"
                      }
                    >
                      <PhysicalWhotCardFace card={card} theme={displayTheme} size="md" />
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="text-center text-xs text-slate-200 bg-[#070C1D]/85 border border-white/15 rounded-xl p-3">
              <Shield className="w-4 h-4 inline mr-1.5 text-[#FACC15]" />
              Player hands stay encrypted on the server — follow live card counts, Market pile, and Winner Odds on the right.
            </div>
          )}
        </div>

        {/* WHOT 20 WILD SUIT SELECTOR MODAL */}
        {whotPickerCardId && (
          <div className="fixed inset-0 z-[100] bg-black/75 flex items-center justify-center p-4">
            <div className="bg-[#0F172A] border border-[#FACC15] rounded-2xl p-5 max-w-sm w-full space-y-4 shadow-2xl">
              <div className="text-center space-y-1">
                <h4 className="text-sm font-black text-[#FACC15]">
                  Whot! 20 Wild Card
                </h4>
                <p className="text-xs text-slate-300">Select the next demanded suit shape</p>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                {SHAPE_LIST.map((sh) => (
                  <button
                    key={sh}
                    type="button"
                    onClick={() => {
                      const cid = whotPickerCardId;
                      setWhotPickerCardId(null);
                      onPlayCard(cid, sh);
                    }}
                    className="bg-[#FCF8EF] hover:bg-yellow-100 text-[#0A1128] rounded-xl p-3 flex flex-col items-center gap-1.5 font-bold text-xs cursor-pointer transition-colors"
                  >
                    <WhotShapeSvg shape={sh} size={28} classicInk={isRealLife} />
                    <span>{NINJA_SHAPE_STYLE[sh].label}</span>
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setWhotPickerCardId(null)}
                className="w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-slate-200 cursor-pointer transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>

      {/* HYPER-REALISTIC REAL-LIFE WHOT HD SCENE SHOWCASE & RULES STRIP */}
      {showPhotoShowcase && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch bg-[#070C1D] border border-blue-900/60 rounded-2xl overflow-hidden">
          <div className="lg:col-span-7 relative min-h-[220px] overflow-hidden bg-[#0F172A]">
            {!photoFailed ? (
              <img
                src={WHOT_HD_ASSETS.reallifeGameplayScene}
                alt="Real-life Nigerian Whot card game played around an emerald and walnut table"
                referrerPolicy="no-referrer"
                onError={() => setPhotoFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full min-h-[220px] bg-gradient-to-br from-emerald-950 via-[#0A1128] to-amber-950 flex flex-col items-center justify-center p-6 text-center">
                <Layers className="w-8 h-8 text-[#FACC15] mb-2" />
                <div className="text-sm font-bold text-white">Real-Life Nigerian Whot Table</div>
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent pointer-events-none" />
            <div className="absolute bottom-3 left-4 right-4 text-white">
              <div className="text-xs text-[#FACC15] font-bold">
                Authentic Parlour &amp; Championship Table Realism
              </div>
              <div className="text-sm font-black mt-0.5">
                Real-Life Linen Cards · Physical Stack Depth · Instant Check-Up Pot Settlement
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 p-4 sm:p-5 flex flex-col justify-between gap-3">
            <div className="space-y-1.5">
              <h5 className="text-sm font-black text-white">
                Official Ninja &amp; Classic Whot Action Cards
              </h5>
              <p className="text-xs text-slate-400">
                Match the open suit or number on the pile. Switch anytime between Real-Life HD Felt and Ninja Dojo themes above.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs text-slate-200">
              <div>
                <span className="font-black text-[#FACC15] tabular-nums mr-1.5">1</span>
                Hold On (Play again)
              </div>
              <div>
                <span className="font-black text-[#FACC15] tabular-nums mr-1.5">2</span>
                Pick Two (Stackable)
              </div>
              <div>
                <span className="font-black text-[#FACC15] tabular-nums mr-1.5">5</span>
                Pick Three (Penalty)
              </div>
              <div>
                <span className="font-black text-[#FACC15] tabular-nums mr-1.5">8</span>
                Suspension (Skip next)
              </div>
              <div>
                <span className="font-black text-[#FACC15] tabular-nums mr-1.5">14</span>
                General Market (+1 all)
              </div>
              <div>
                <span className="font-black text-[#FACC15] tabular-nums mr-1.5">20</span>
                Whot! Wild Suit Call
              </div>
            </div>

            <div className="pt-2 border-t border-blue-900/50 text-[11px] text-slate-400 flex items-center justify-between gap-2 tabular-nums">
              <span>54-Card Official Whot Deck</span>
              <span className="text-emerald-400 font-semibold">Live Pot {formatNaira(table.potTotal)}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
