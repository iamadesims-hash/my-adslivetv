import React, { useCallback, useEffect, useState } from "react";
import {
  Rocket,
  Gem,
  Disc3,
  Dices,
  Goal,
  Sparkles,
  ArrowUp,
  ArrowDown,
  ShieldCheck,
  Trophy,
  Coins,
  RefreshCw,
  AlertTriangle,
  CircleDot,
  Volume2,
  VolumeX,
  CheckCircle2,
  Play,
  Hand,
  Crown,
  Clock,
} from "lucide-react";
import { formatNaira } from "../adsgamon/types";
import { MultiplayerArenaHub } from "../adsgamon-multiplayer/MultiplayerArenaHub";
import { CasinoLobbyHub } from "../adsgamon-casino/CasinoLobbyHub";
import { playGameSfx } from "./gameMediaAssets";
import {
  AviatorCrashStage,
  DiamondMinesStage,
  GoldWheelStage,
  HiLoCardStage,
  PlinkoPhysicsStage,
  PrecisionDiceStage,
} from "./ArcadeVisualStages";
import {
  PenaltyKickTelemetry,
  PenaltyPlayMode,
  PenaltyShotType,
  RealLifePenaltyStage,
} from "./RealLifePenaltyStage";
import {
  ActiveHiloSession,
  ActiveMinesSession,
  ActivePenaltySession,
  GameConfigItem,
  GameRoundRecord,
  GamesBootstrapPayload,
} from "./types";

interface CrashAndCasinoArenaProps {
  authToken?: string | null;
  onWalletUpdated: () => Promise<void> | void;
  onNotify: (type: "ok" | "err", msg: string) => void;
}

type ArcadeGameKey =
  | "CRASH"
  | "MINES"
  | "PLINKO"
  | "HILO"
  | "DICE"
  | "WHEEL"
  | "PENALTY"
  | "LUDO"
  | "NINJA_WHOT"
  | "CASINO_36";

const GAME_TABS: {
  key: ArcadeGameKey;
  short: string;
  badgeOverride?: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { key: "CRASH", short: "Aviator Crash", icon: Rocket },
  { key: "MINES", short: "Diamond Mines", icon: Gem },
  { key: "PLINKO", short: "Plinko Drop", icon: CircleDot },
  { key: "HILO", short: "Hi-Lo Oracle", icon: Sparkles },
  { key: "DICE", short: "Precision Dice", icon: Dices },
  { key: "WHEEL", short: "Gold #0 Wheel", icon: Disc3 },
  { key: "PENALTY", short: "Penalty Pro", icon: Goal },
  { key: "LUDO", short: "Ludo Multiplayer", badgeOverride: "LIVE 2-4P", icon: Trophy },
  { key: "NINJA_WHOT", short: "Ninja Whot!", badgeOverride: "LIVE CARDS", icon: Sparkles },
  { key: "CASINO_36", short: "Live Casino", badgeOverride: "36 GAMES", icon: Crown },
];

const PRESET_STAKES = [100, 500, 1000, 2500, 5000, 10000];

export const CrashAndCasinoArena: React.FC<CrashAndCasinoArenaProps> = ({
  authToken,
  onWalletUpdated,
  onNotify,
}) => {
  const [payload, setPayload] = useState<GamesBootstrapPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeGame, setActiveGame] = useState<ArcadeGameKey>("CRASH");
  const [playerColor, setPlayerColor] = useState<"RED" | "GREEN" | "YELLOW" | "BLUE">("YELLOW");
  const [stake, setStake] = useState<number>(500);
  const [betTicketLocked, setBetTicketLocked] = useState<boolean>(false);
  const [busy, setBusy] = useState(false);

  // Aviator Crash state
  const [crashTarget, setCrashTarget] = useState<number>(2.0);
  const [crashFlightMult, setCrashFlightMult] = useState<number>(1.0);
  const [crashFlying, setCrashFlying] = useState(false);
  const [crashOutcome, setCrashOutcome] = useState<GameRoundRecord | null>(null);

  // Diamond Mines 5x5 state
  const [minesCount, setMinesCount] = useState<number>(3);
  const [minesSession, setMinesSession] = useState<ActiveMinesSession | null>(null);
  const [revealedBombs, setRevealedBombs] = useState<number[]>([]);
  const [minesLastOutcome, setMinesLastOutcome] = useState<GameRoundRecord | null>(null);

  // Plinko state
  const [plinkoRisk, setPlinkoRisk] = useState<"LOW" | "MEDIUM" | "HIGH">("MEDIUM");
  const [plinkoDropSeq, setPlinkoDropSeq] = useState(0);
  const [plinkoLast, setPlinkoLast] = useState<{
    slot: number;
    multiplier: number;
    pathDirs: number[];
    buckets: number[];
    round: GameRoundRecord;
  } | null>(null);

  // Hi-Lo Oracle state
  const [hiloSession, setHiloSession] = useState<ActiveHiloSession | null>(null);
  const [hiloLastOutcome, setHiloLastOutcome] = useState<GameRoundRecord | null>(null);

  // Dice state
  const [diceChance, setDiceChance] = useState<number>(50);
  const [diceDir, setDiceDir] = useState<"OVER" | "UNDER">("OVER");
  const [diceRolling, setDiceRolling] = useState(false);
  const [diceLast, setDiceLast] = useState<{ roll: number; multiplier: number; round: GameRoundRecord } | null>(null);

  // Wheel state
  const [wheelSpinSeq, setWheelSpinSeq] = useState(0);
  const [wheelLast, setWheelLast] = useState<{ slot: number; landed: string; round: GameRoundRecord } | null>(null);

  // Penalty Pro real-life state
  const [penaltyPlayMode, setPenaltyPlayMode] = useState<PenaltyPlayMode>("SINGLE");
  const [penaltyShotType, setPenaltyShotType] = useState<PenaltyShotType>("CURLED");
  const [penaltyPower, setPenaltyPower] = useState<number>(78);
  const [penaltySeries, setPenaltySeries] = useState<ActivePenaltySession | null>(null);
  const [penaltyKickSeq, setPenaltyKickSeq] = useState(0);
  const [penaltyZone, setPenaltyZone] = useState<string | null>(null);
  const [penaltyLast, setPenaltyLast] = useState<PenaltyKickTelemetry | null>(null);

  // Audio feedback toggle
  const [muted, setMuted] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const authHeaders = useCallback(
    () => ({
      "Content-Type": "application/json",
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    }),
    [authToken]
  );

  const loadBootstrap = useCallback(async () => {
    try {
      const res = await fetch("/api/adsgamon-games/bootstrap", {
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
      });
      if (!res.ok) throw new Error("Failed to load AI Games Engine");
      const json: GamesBootstrapPayload = await res.json();
      setPayload(json);
      if (json.activeMines) setMinesSession(json.activeMines);
      if (json.activeHilo) setHiloSession(json.activeHilo);
      setPenaltySeries(json.activePenalty || null);
      if (json.activePenalty) setPenaltyPlayMode("SERIES_5");
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Failed to load games hub");
    } finally {
      setLoading(false);
    }
  }, [authToken, onNotify]);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  const currentCfg: GameConfigItem | undefined = payload?.gameConfigs?.[activeGame];

  const handlePlaceBetTicket = () => {
    if (payload?.user?.isBannedFromGames) {
      onNotify("err", "Gaming access is paused by Administrator.");
      return;
    }
    if (stake < (currentCfg?.minStake || 50)) {
      onNotify("err", `Minimum bet is ${formatNaira(currentCfg?.minStake || 50)}`);
      return;
    }
    playGameSfx("bet", muted);
    setBetTicketLocked(true);
    onNotify("ok", `Bet ticket placed (${playerColor} · ${formatNaira(stake)}). Press Start Game to play!`);
  };

  const handlePlayCrash = async () => {
    setBusy(true);
    setCrashFlying(true);
    setCrashFlightMult(1.0);
    setCrashOutcome(null);
    playGameSfx("bet", muted);

    const animTimer = setInterval(() => {
      setCrashFlightMult((prev) => Number(Math.min(crashTarget, prev + 0.14).toFixed(2)));
    }, 65);

    try {
      const res = await fetch("/api/adsgamon-games/games/crash/play", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ stake, autoCashout: crashTarget }),
      });
      const json = await res.json();
      clearInterval(animTimer);
      setCrashFlying(false);

      if (!res.ok) {
        onNotify("err", json.error || "Crash launch failed");
        return;
      }
      setCrashFlightMult(json.crashPoint);
      setCrashOutcome(json.round);
      const won = Number(json.round.payout) > 0;
      playGameSfx(won ? "win" : "crash", muted);
      onNotify(
        won ? "ok" : "err",
        won
          ? `Aviator cleared ${crashTarget.toFixed(2)}x! Won ${formatNaira(json.round.payout)} (+${json.coinsEarned} AdSCoins)`
          : `Plane flew away at ${json.crashPoint.toFixed(2)}x`
      );
      await loadBootstrap();
      await onWalletUpdated();
    } catch {
      clearInterval(animTimer);
      setCrashFlying(false);
      onNotify("err", "Network error launching Crash round");
    } finally {
      setBusy(false);
    }
  };

  const handleStartMines = async () => {
    setBusy(true);
    setRevealedBombs([]);
    setMinesLastOutcome(null);
    playGameSfx("bet", muted);
    try {
      const res = await fetch("/api/adsgamon-games/games/mines/start", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ stake, minesCount }),
      });
      const json = await res.json();
      if (!res.ok) {
        onNotify("err", json.error || "Could not start Mines board");
        return;
      }
      setMinesSession(json.session);
      await onWalletUpdated();
    } finally {
      setBusy(false);
    }
  };

  const handleRevealTile = async (tileIndex: number) => {
    if (!minesSession || busy) return;
    if (minesSession.revealedIndices.includes(tileIndex)) return;
    setBusy(true);
    try {
      const res = await fetch("/api/adsgamon-games/games/mines/reveal", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ tileIndex }),
      });
      const json = await res.json();
      if (!res.ok) {
        onNotify("err", json.error || "Reveal error");
        return;
      }
      if (json.busted) {
        setRevealedBombs(json.bombIndices || []);
        setMinesSession(null);
        setMinesLastOutcome(json.round);
        playGameSfx("crash", muted);
        onNotify("err", `Boom! Hit a hidden mine at tile #${tileIndex + 1}`);
        await loadBootstrap();
        await onWalletUpdated();
        return;
      }
      if (json.autoCashedOut) {
        setRevealedBombs(json.bombIndices || []);
        setMinesSession(null);
        setMinesLastOutcome(json.round);
        playGameSfx("win", muted);
        onNotify("ok", `Vault Full Clear! Won ${formatNaira(json.round.payout)}!`);
        await loadBootstrap();
        await onWalletUpdated();
        return;
      }
      playGameSfx("tick", muted);
      setMinesSession(json.session);
    } finally {
      setBusy(false);
    }
  };

  const handleCashoutMines = async () => {
    if (!minesSession || busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/adsgamon-games/games/mines/cashout", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({}),
      });
      const json = await res.json();
      if (!res.ok) {
        onNotify("err", json.error || "Cashout failed");
        return;
      }
      setRevealedBombs(json.bombIndices || []);
      setMinesSession(null);
      setMinesLastOutcome(json.round);
      playGameSfx("win", muted);
      onNotify("ok", `Vault Cashed Out ${formatNaira(json.round.payout)} (+${json.coinsEarned} AdSCoins)`);
      await loadBootstrap();
      await onWalletUpdated();
    } finally {
      setBusy(false);
    }
  };

  const handleDropPlinko = async () => {
    setBusy(true);
    playGameSfx("bet", muted);
    try {
      const res = await fetch("/api/adsgamon-games/games/plinko/drop", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ stake, risk: plinkoRisk }),
      });
      const json = await res.json();
      if (!res.ok) {
        onNotify("err", json.error || "Plinko drop failed");
        return;
      }
      setPlinkoLast({
        slot: json.slot,
        multiplier: json.multiplier,
        pathDirs: json.pathDirs,
        buckets: json.buckets,
        round: json.round,
      });
      setPlinkoDropSeq((n) => n + 1);
      onNotify(
        json.multiplier >= 1 ? "ok" : "err",
        `Plinko landed in ${json.multiplier}x slot · Payout ${formatNaira(json.round.payout)}`
      );
      await loadBootstrap();
      await onWalletUpdated();
    } finally {
      setBusy(false);
    }
  };

  const handleStartHilo = async () => {
    setBusy(true);
    setHiloLastOutcome(null);
    playGameSfx("card", muted);
    try {
      const res = await fetch("/api/adsgamon-games/games/hilo/start", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ stake }),
      });
      const json = await res.json();
      if (!res.ok) {
        onNotify("err", json.error || "Could not start Hi-Lo round");
        return;
      }
      setHiloSession(json.session);
      await onWalletUpdated();
    } finally {
      setBusy(false);
    }
  };

  const handleGuessHilo = async (choice: "HIGHER" | "LOWER") => {
    if (!hiloSession || busy) return;
    setBusy(true);
    playGameSfx("card", muted);
    try {
      const res = await fetch("/api/adsgamon-games/games/hilo/guess", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ choice }),
      });
      const json = await res.json();
      if (!res.ok) {
        onNotify("err", json.error || "Hi-Lo guess error");
        return;
      }
      if (json.busted) {
        setHiloSession(null);
        setHiloLastOutcome(json.round);
        playGameSfx("crash", muted);
        onNotify("err", `Card Oracle drew ${json.nextLabel} — Streak ended`);
        await loadBootstrap();
        await onWalletUpdated();
        return;
      }
      setHiloSession(json.session);
      onNotify("ok", `Correct! Card ${json.nextLabel} (${json.session.currentMultiplier}x)`);
    } finally {
      setBusy(false);
    }
  };

  const handleCashoutHilo = async () => {
    if (!hiloSession || busy) return;
    setBusy(true);
    try {
      const res = await fetch("/api/adsgamon-games/games/hilo/cashout", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({}),
      });
      const json = await res.json();
      if (!res.ok) {
        onNotify("err", json.error || "Cashout error");
        return;
      }
      setHiloSession(null);
      setHiloLastOutcome(json.round);
      playGameSfx("win", muted);
      onNotify("ok", `Hi-Lo Cashed Out ${formatNaira(json.round.payout)}!`);
      await loadBootstrap();
      await onWalletUpdated();
    } finally {
      setBusy(false);
    }
  };

  const handleRollDice = async () => {
    setBusy(true);
    setDiceRolling(true);
    playGameSfx("bet", muted);
    try {
      const res = await fetch("/api/adsgamon-games/games/dice/roll", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ stake, winChance: diceChance, direction: diceDir }),
      });
      const json = await res.json();
      setDiceRolling(false);
      if (!res.ok) {
        onNotify("err", json.error || "Dice roll failed");
        return;
      }
      setDiceLast({ roll: json.roll, multiplier: json.multiplier, round: json.round });
      const won = Number(json.round.payout) > 0;
      playGameSfx(won ? "win" : "crash", muted);
      onNotify(
        won ? "ok" : "err",
        won ? `Rolled ${json.roll.toFixed(2)} — Won ${formatNaira(json.round.payout)}!` : `Rolled ${json.roll.toFixed(2)} — Missed target`
      );
      await loadBootstrap();
      await onWalletUpdated();
    } finally {
      setDiceRolling(false);
      setBusy(false);
    }
  };

  const handlePlayWheel = async (pickColor: "YELLOW" | "BLUE" | "GOLD") => {
    setBusy(true);
    playGameSfx("bet", muted);
    try {
      const res = await fetch("/api/adsgamon-games/games/spin/play", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ stake, pickColor }),
      });
      const json = await res.json();
      if (!res.ok) {
        onNotify("err", json.error || "Wheel spin failed");
        return;
      }
      setWheelLast({ slot: json.slot, landed: json.landed, round: json.round });
      setWheelSpinSeq((n) => n + 1);
      const won = Number(json.round.payout) > 0;
      setTimeout(() => playGameSfx(won ? "win" : "tick", muted), 900);
      onNotify(
        won ? "ok" : "err",
        won ? `Wheel landed ${json.landed} #${json.slot}! Won ${formatNaira(json.round.payout)}` : `Landed on ${json.landed} #${json.slot}`
      );
      await loadBootstrap();
      await onWalletUpdated();
    } finally {
      setBusy(false);
    }
  };

  const handleStartPenaltySeries = async () => {
    setBusy(true);
    playGameSfx("whistle", muted);
    try {
      const res = await fetch("/api/adsgamon-games/games/penalty/series/start", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ stake }),
      });
      const json = await res.json();
      if (!res.ok) {
        onNotify("err", json.error || "Could not start 5-Kick Shootout");
        return;
      }
      setPenaltySeries(json.session);
      setPenaltyLast(null);
      setPenaltyZone(null);
      onNotify("ok", "5-Kick Shootout started! Step up to the spot and pick any goal corner.");
      await loadBootstrap();
      await onWalletUpdated();
    } finally {
      setBusy(false);
    }
  };

  const handleCashoutPenaltySeries = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/adsgamon-games/games/penalty/series/cashout", {
        method: "POST",
        headers: authHeaders(),
      });
      const json = await res.json();
      if (!res.ok) {
        onNotify("err", json.error || "Shootout cashout failed");
        return;
      }
      playGameSfx("win", muted);
      setPenaltySeries(null);
      onNotify("ok", `Shootout Cashed Out! Won ${formatNaira(json.round.payout)}`);
      await loadBootstrap();
      await onWalletUpdated();
    } finally {
      setBusy(false);
    }
  };

  const handlePlayPenalty = async (zone: string) => {
    setBusy(true);
    setPenaltyZone(zone);
    playGameSfx("kick", muted);
    try {
      if (penaltyPlayMode === "SERIES_5" && penaltySeries) {
        const res = await fetch("/api/adsgamon-games/games/penalty/series/shoot", {
          method: "POST",
          headers: authHeaders(),
          body: JSON.stringify({ zone, shotType: penaltyShotType, powerPct: penaltyPower }),
        });
        const json = await res.json();
        if (!res.ok) {
          onNotify("err", json.error || "Shootout kick failed");
          return;
        }
        const k = json.kick;
        setPenaltyLast({
          zone: k.zone,
          shotType: k.shotType,
          powerPct: k.powerPct,
          keeperDive: k.keeperDive,
          resultKind: k.resultKind,
          ballSpeedKmh: k.ballSpeedKmh,
          round: json.round || null,
          payout: json.round ? Number(json.round.payout || 0) : undefined,
          commentary: json.round?.aiCommentary || (k.resultKind === "GOAL" ? `Scored Kick ${k.kickNumber}/5 at ${k.ballSpeedKmh} km/h!` : undefined),
        });
        setPenaltyKickSeq((n) => n + 1);
        if (json.ended) {
          setPenaltySeries(null);
          const won = Boolean(json.trophyWin);
          onNotify(
            won ? "ok" : "err",
            won
              ? `5/5 SHOOTOUT CHAMPION! Won ${formatNaira(json.round.payout)}`
              : `${k.resultKind === "MISSED" ? "Over the crossbar" : `Saved at ${k.keeperDive}`} on Kick ${k.kickNumber}/5`
          );
        } else {
          setPenaltySeries(json.session);
          onNotify("ok", `GOAL ${json.session.goalsScored}/5! Next kick ${json.session.nextMultiplier}x`);
        }
        await loadBootstrap();
        await onWalletUpdated();
        return;
      }

      const res = await fetch("/api/adsgamon-games/games/penalty/play", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          stake,
          zone,
          shotType: penaltyShotType,
          powerPct: penaltyPower,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        onNotify("err", json.error || "Penalty kick failed");
        return;
      }
      setPenaltyLast({
        zone,
        shotType: json.shotType || penaltyShotType,
        powerPct: json.powerPct || penaltyPower,
        keeperDive: json.keeperDive,
        resultKind: json.resultKind || (Number(json.round.payout) > 0 ? "GOAL" : "SAVED"),
        ballSpeedKmh: json.ballSpeedKmh || 104,
        round: json.round,
        payout: Number(json.round.payout || 0),
        commentary: json.round.aiCommentary,
      });
      setPenaltyKickSeq((n) => n + 1);
      const won = Number(json.round.payout) > 0;
      onNotify(
        won ? "ok" : "err",
        won
          ? `GOAL (${json.ballSpeedKmh || 104} km/h)! Won ${formatNaira(json.round.payout)}`
          : json.resultKind === "MISSED"
          ? "Shot flew over the crossbar!"
          : `Saved at ${json.keeperDive}`
      );
      await loadBootstrap();
      await onWalletUpdated();
    } finally {
      setBusy(false);
    }
  };

  if (loading || !payload) {
    return (
      <div className="bg-[#0A1128] border border-blue-900/60 rounded-2xl p-10 text-center space-y-3">
        <div className="w-8 h-8 border-4 border-[#FACC15] border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-xs font-bold text-[#FACC15]">INITIALIZING 7-GAME AI CASINO ENGINE...</p>
      </div>
    );
  }

  const diceThreshold = diceDir === "OVER" ? 100 - diceChance : diceChance;
  const diceCfgEdge = payload.gameConfigs.DICE?.houseEdgePct ?? 3;
  const diceEstMult = Number((((100 - diceCfgEdge) / diceChance)).toFixed(2));
  const activeDecision = payload.gameDecisions?.[activeGame];
  const wheelColorMult = Number(payload.gameDecisions?.WHEEL?.wheelColorMult ?? 1.92);
  const wheelGoldMult = Number(payload.gameDecisions?.WHEEL?.wheelGoldMult ?? 8.0);
  const penaltyDec = payload.gameDecisions?.PENALTY;
  const penaltyGoalMult = Number(penaltyDec?.penaltyGoalMult ?? 1.24);
  const penaltyTopCornerMult = Number(penaltyDec?.penaltyTopCornerMult ?? 1.45);
  const penaltyPanenkaMult = Number(penaltyDec?.penaltyPanenkaMult ?? 1.65);
  const penaltyKeeperSkillPct = Number(penaltyDec?.penaltyKeeperSkillPct ?? 22);
  const penaltySeriesLadder = penaltyDec?.penaltySeriesLadder || [1.24, 1.58, 2.08, 2.85, 4.1];
  const penaltyStrikerName = penaltyDec?.strikerName || "K. Mbappé #9";
  const penaltyStrikerClub = penaltyDec?.strikerClub || "AdS Royal FC";
  const penaltyKeeperName = penaltyDec?.keeperName || "E. Martínez #1";
  const penaltyKeeperClub = penaltyDec?.keeperClub || "Iron Wall XI";
  const roomClock = payload.instantRoomStates?.[activeGame];
  const clockRemSec = roomClock
    ? roomClock.phase === "PAUSED"
      ? Math.max(0, Math.round(roomClock.remainingSec || 0))
      : Math.max(0, Math.ceil((roomClock.phaseEndsAt - nowMs) / 1000))
    : 0;
  const isRoomBlocked = Boolean(roomClock && (roomClock.phase === "WAITING" || roomClock.phase === "PAUSED"));
  const fmtClock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;

  return (
    <div className="space-y-4">
      {/* BANNED OR MAX STAKE WARNING BANNER */}
      {payload.user.isBannedFromGames && (
        <div className="bg-red-950/80 border border-red-400/50 rounded-xl p-4 flex items-center gap-3 text-xs text-red-200">
          <AlertTriangle className="w-5 h-5 text-red-400 shrink-0" />
          <div>
            <div className="font-black">Gaming Access Restricted by Administrator</div>
            <p className="text-red-300/90">Your account is currently paused from wagering on Crash &amp; Arcade titles.</p>
          </div>
        </div>
      )}

      {/* TOP ARCADE HEADER & WALLET/AI BADGE */}
      <div className="bg-gradient-to-r from-[#0F172A] via-[#1E3A8A]/70 to-[#0F172A] border border-yellow-400/30 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-black text-[#FACC15]">
              AdSGamOn AI Crash &amp; Money Games Suite
            </h3>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
              {payload.aiGeminiLive ? "Gemini AI Active" : "Provably Fair SHA-256"}
            </span>
          </div>
          <p className="text-xs text-blue-100/80">
            7 Real-Money Instant Games · Live AdSCoins Rewards · Admin Risk Calibrated RTP
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="bg-[#070C1D] border border-blue-900/60 px-3 py-1.5 rounded-xl text-xs font-mono">
            <span className="text-slate-400">Cash:</span>{" "}
            <strong className="text-emerald-400">{formatNaira(payload.wallet.mainBalance)}</strong>
          </div>
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 cursor-pointer"
            title={muted ? "Unmute Game Audio" : "Mute Game Audio"}
          >
            {muted ? <VolumeX className="w-4 h-4 text-slate-400" /> : <Volume2 className="w-4 h-4 text-[#FACC15]" />}
          </button>
          <button
            type="button"
            onClick={loadBootstrap}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-[#FACC15] cursor-pointer"
            title="Refresh Games State"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 9-GAME SELECTOR STRIP (7 INSTANT + 2 REAL-TIME MULTIPLAYER) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9 gap-2">
        {GAME_TABS.map((g) => {
          const Icon = g.icon;
          const cfg = payload.gameConfigs[g.key];
          const active = activeGame === g.key;
          const statusLabel = g.badgeOverride || (cfg?.enabled ? cfg.badge : "PAUSED");
          const isEnabled = Boolean(g.badgeOverride) || Boolean(cfg?.enabled);
          return (
            <button
              key={g.key}
              type="button"
              onClick={() => setActiveGame(g.key)}
              className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-1.5 ${
                active
                  ? "bg-[#FACC15] text-[#0A1128] border-[#FACC15] shadow-lg"
                  : "bg-[#0A1128] text-slate-200 border-blue-900/60 hover:border-blue-500"
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <Icon className={`w-4 h-4 shrink-0 ${active ? "text-[#0A1128]" : "text-[#FACC15]"}`} />
                <span
                  className={`text-[9px] font-mono font-bold truncate ${
                    !isEnabled
                      ? "text-red-500"
                      : active
                      ? "text-[#0A1128]/80"
                      : "text-emerald-400"
                  }`}
                >
                  {statusLabel}
                </span>
              </div>
              <div className="text-xs font-black truncate">{g.short}</div>
            </button>
          );
        })}
      </div>

      {activeGame === "CASINO_36" ? (
        <CasinoLobbyHub
          authToken={authToken}
          onWalletUpdated={onWalletUpdated}
          onNotify={onNotify}
        />
      ) : (activeGame === "LUDO" || activeGame === "NINJA_WHOT") ? (
        <MultiplayerArenaHub
          authToken={authToken}
          initialGameFilter={activeGame}
          onWalletUpdated={onWalletUpdated}
          onNotify={onNotify}
        />
      ) : (
        <>

      {roomClock && (
        <div
          className={`rounded-2xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${
            roomClock.phase === "PAUSED"
              ? "bg-red-950/60 border-red-400/50 text-red-100"
              : roomClock.phase === "WAITING"
              ? "bg-amber-950/60 border-amber-400/50 text-amber-100"
              : "bg-[#0A1128] border-emerald-400/40 text-emerald-100"
          }`}
        >
          <div className="flex items-center gap-2.5 text-xs">
            <Clock className="w-4 h-4 text-[#FACC15] shrink-0" />
            <span className="font-black uppercase tracking-wide">
              {roomClock.phase === "PAUSED"
                ? `${currentCfg?.name || activeGame} Paused by Admin`
                : roomClock.phase === "WAITING"
                ? `Next ${currentCfg?.name || activeGame} Round Opens In`
                : `${currentCfg?.name || activeGame} Play Window Open`}
            </span>
            <span className="font-mono font-black text-sm text-[#FACC15] tabular-nums bg-[#070C1D] border border-blue-900/60 px-2.5 py-0.5 rounded-md">
              {fmtClock(clockRemSec)}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-slate-300 tabular-nums">
            <span>
              Play: <b className="text-white">{fmtClock(roomClock.playDurationSec || 240)}</b>
            </span>
            <span>
              Wait: <b className="text-white">{fmtClock(roomClock.waitDurationSec || 300)}</b>
            </span>
            {activeDecision && (
              <span>
                Decision: <b className="text-[#FACC15]">{activeDecision.mode}</b>
              </span>
            )}
          </div>
        </div>
      )}

      {/* 4-STEP REAL-TIME PRE-GAME LAUNCH BAR (PICK COLOR -> SET BET -> PLACE BET -> START GAME) */}
      <div className="bg-[#0A1128] border border-yellow-400/35 rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-900/50 pb-2">
          <div className="text-xs font-black text-[#FACC15]">
            1. Pick Color &rarr; 2. Set Bet Amount &rarr; 3. Place Bet &rarr; 4. Start Game
          </div>
          {currentCfg && (
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-slate-400 tabular-nums">
              <span>Min: <b className="text-white">{formatNaira(currentCfg.minStake)}</b></span>
              <span>Max: <b className="text-white">{formatNaira(payload.user.customMaxStake ? Math.min(currentCfg.maxStake, payload.user.customMaxStake) : currentCfg.maxStake)}</b></span>
              <span>Max Win: <b className="text-emerald-400">{formatNaira(currentCfg.maxPayout)}</b></span>
              <span className="text-[#FACC15] flex items-center gap-1">
                <Coins className="w-3.5 h-3.5" /> +{currentCfg.adscoinPer1000}/₦1k
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Step 1: Pick Player Color */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-300 mr-1">1. Color:</span>
            {(
              [
                { id: "RED", label: "Red", dot: "bg-red-500" },
                { id: "GREEN", label: "Green", dot: "bg-emerald-500" },
                { id: "YELLOW", label: "Gold", dot: "bg-yellow-400" },
                { id: "BLUE", label: "Blue", dot: "bg-blue-500" },
              ] as const
            ).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setPlayerColor(c.id);
                  setBetTicketLocked(false);
                }}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 border cursor-pointer ${
                  playerColor === c.id
                    ? "bg-[#1E3A8A] border-[#FACC15] text-white"
                    : "bg-[#0F172A] border-blue-900/60 text-slate-300 hover:text-white"
                }`}
              >
                <span className={`w-2.5 h-2.5 rounded-full ${c.dot}`} aria-hidden="true" />
                {c.label}
              </button>
            ))}
          </div>

          {/* Step 2: Set Bet Amount */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold text-slate-300">2. Bet (₦):</span>
            <input
              type="number"
              min={currentCfg?.minStake || 50}
              max={currentCfg?.maxStake || 500000}
              value={stake}
              onChange={(e) => {
                setStake(Math.max(10, Number(e.target.value)));
                setBetTicketLocked(false);
              }}
              className="w-28 bg-[#070C1D] border border-yellow-400/50 rounded-lg px-3 py-1.5 font-mono font-black text-sm text-[#FACC15]"
            />
            <div className="flex flex-wrap gap-1">
              {PRESET_STAKES.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => {
                    setStake(amt);
                    setBetTicketLocked(false);
                  }}
                  className={`px-2.5 py-1.5 rounded-md text-[11px] font-mono font-bold border cursor-pointer ${
                    stake === amt
                      ? "bg-[#1E3A8A] border-[#FACC15] text-[#FACC15]"
                      : "bg-[#0F172A] border-blue-900/50 text-slate-300 hover:text-white"
                  }`}
                >
                  ₦{amt.toLocaleString()}
                </button>
              ))}
            </div>
          </div>

          {/* Step 3: Place Bet Ticket */}
          <div className="flex items-center gap-2">
            {!betTicketLocked ? (
              <button
                type="button"
                disabled={!currentCfg?.enabled || payload.user.isBannedFromGames || isRoomBlocked}
                onClick={handlePlaceBetTicket}
                className="px-4 py-2 rounded-xl bg-[#FACC15] hover:bg-yellow-300 disabled:opacity-50 text-[#0A1128] font-black text-xs flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Hand className="w-4 h-4" />{" "}
                {isRoomBlocked
                  ? `Wait (${fmtClock(clockRemSec)})`
                  : `3. Place Bet (${formatNaira(stake)})`}
              </button>
            ) : (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/50 text-xs font-bold text-emerald-300">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  Bet Placed ({playerColor} · {formatNaira(stake)})
                </span>
                <button
                  type="button"
                  onClick={() => setBetTicketLocked(false)}
                  className="ml-1 underline text-[11px] text-slate-200 hover:text-white cursor-pointer"
                >
                  Edit
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* MAIN GAME STAGE + LIVE SIDEBAR */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <div className="xl:col-span-8 bg-[#0A1128] border border-blue-900/60 rounded-2xl p-4 sm:p-5 space-y-4">
          {currentCfg && !currentCfg.enabled && (
            <div className="bg-amber-950/60 border border-amber-400/50 rounded-xl p-3 text-xs text-amber-200 font-bold">
              {currentCfg.name} is temporarily paused by Administrator for maintenance/risk calibration.
            </div>
          )}

          {/* 1. AVIATOR X CRASH */}
          {activeGame === "CRASH" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-base font-black text-[#FACC15]">Aviator X Multiplier Crash</h4>
                  <p className="text-xs text-slate-400">Supersonic flight trajectory — clear your target multiplier before stall!</p>
                </div>
                <span className="text-xs font-mono text-emerald-400 flex items-center gap-1">
                  <ShieldCheck className="w-4 h-4" /> Max {currentCfg?.maxMultiplier ?? 100}x
                </span>
              </div>

              <AviatorCrashStage
                flying={crashFlying}
                displayMult={crashFlightMult}
                targetMult={crashTarget}
                stake={stake}
                outcome={crashOutcome}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div className="space-y-1.5">
                  <label className="text-xs text-slate-300 font-bold block">Auto-Cashout Multiplier (x)</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      step={0.1}
                      min={1.05}
                      max={currentCfg?.maxMultiplier ?? 100}
                      value={crashTarget}
                      onChange={(e) => setCrashTarget(Math.max(1.05, Number(e.target.value)))}
                      className="w-28 bg-[#070C1D] border border-blue-900/60 rounded-lg px-3 py-2 font-mono font-bold text-white text-sm"
                    />
                    <div className="flex flex-wrap gap-1">
                      {[1.5, 2.0, 3.0, 5.0, 10.0].map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setCrashTarget(m)}
                          className={`px-2 py-1.5 rounded-lg text-xs font-mono font-bold cursor-pointer ${
                            crashTarget === m ? "bg-[#FACC15] text-[#0A1128]" : "bg-[#0F172A] text-slate-300"
                          }`}
                        >
                          {m}x
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={busy || !betTicketLocked || !currentCfg?.enabled || payload.user.isBannedFromGames || isRoomBlocked}
                  onClick={handlePlayCrash}
                  className="py-3 px-4 rounded-xl bg-[#FACC15] hover:bg-yellow-300 disabled:opacity-50 text-[#0A1128] font-black text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Play className="w-4 h-4" />
                  {isRoomBlocked
                    ? `Next Round In ${fmtClock(clockRemSec)}`
                    : betTicketLocked
                    ? `4. Start Flight (${formatNaira(stake)} → ${crashTarget.toFixed(2)}x)`
                    : "3. Place Bet Above to Start"}
                </button>
              </div>
            </div>
          )}

          {/* 2. DIAMOND MINES VAULT 5x5 */}
          {activeGame === "MINES" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-base font-black text-[#FACC15]">Diamond Mines Vault (5×5)</h4>
                  <p className="text-xs text-slate-400">Uncover crystalline gems inside the armored vault without detonating mines.</p>
                </div>
                {minesSession && (
                  <div className="bg-emerald-500/15 border border-emerald-400/40 px-3 py-1.5 rounded-xl text-xs font-mono">
                    <span className="text-emerald-300">Live: </span>
                    <strong className="text-[#FACC15]">{minesSession.currentMultiplier}x</strong>
                    <span className="text-slate-300 ml-2">Next: {minesSession.nextMultiplier}x</span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                <div className="md:col-span-5 space-y-3 bg-[#070C1D] border border-blue-900/60 rounded-xl p-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-300 block">Mines on Board ({minesCount})</label>
                    <div className="grid grid-cols-4 gap-1.5">
                      {[1, 3, 5, 10].map((m) => (
                        <button
                          key={m}
                          type="button"
                          disabled={Boolean(minesSession)}
                          onClick={() => setMinesCount(m)}
                          className={`py-2 rounded-lg text-xs font-mono font-bold border cursor-pointer disabled:opacity-50 ${
                            minesCount === m
                              ? "bg-[#FACC15] text-[#0A1128] border-[#FACC15]"
                              : "bg-[#0F172A] text-slate-300 border-blue-900/60"
                          }`}
                        >
                          {m} 💣
                        </button>
                      ))}
                    </div>
                  </div>

                  {!minesSession ? (
                    <button
                      type="button"
                      disabled={busy || !betTicketLocked || !currentCfg?.enabled || payload.user.isBannedFromGames || isRoomBlocked}
                      onClick={handleStartMines}
                      className="w-full py-3 rounded-xl bg-[#FACC15] hover:bg-yellow-300 disabled:opacity-50 text-[#0A1128] font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      {isRoomBlocked
                        ? `Next Round In ${fmtClock(clockRemSec)}`
                        : betTicketLocked
                        ? `4. Start Vault Game (${formatNaira(stake)})`
                        : "3. Place Bet Above to Start"}
                    </button>
                  ) : (
                    <div className="space-y-2">
                      <div className="bg-[#0F172A] rounded-xl p-3 text-xs font-mono space-y-1">
                        <div className="flex justify-between">
                          <span className="text-slate-400">Gems Found</span>
                          <span className="text-emerald-400 font-bold">{minesSession.revealedIndices.length}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Cashout Value</span>
                          <span className="text-[#FACC15] font-black">{formatNaira(minesSession.potentialPayout)}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={busy || minesSession.revealedIndices.length === 0}
                        onClick={handleCashoutMines}
                        className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#0A1128] font-black text-xs cursor-pointer"
                      >
                        Cashout {formatNaira(minesSession.potentialPayout)}
                      </button>
                    </div>
                  )}

                  {minesLastOutcome && (
                    <div
                      className={`p-3 rounded-xl border text-xs ${
                        Number(minesLastOutcome.payout) > 0
                          ? "bg-emerald-950/60 border-emerald-400/40 text-emerald-200"
                          : "bg-red-950/60 border-red-400/40 text-red-200"
                      }`}
                    >
                      <div className="font-bold">{minesLastOutcome.outcome}</div>
                      <div className="text-[11px] opacity-85 mt-0.5">{minesLastOutcome.aiCommentary}</div>
                    </div>
                  )}
                </div>

                <div className="md:col-span-7">
                  <DiamondMinesStage
                    session={minesSession}
                    revealedBombs={revealedBombs}
                    busy={busy}
                    onRevealTile={handleRevealTile}
                  />
                </div>
              </div>
            </div>
          )}

          {/* 3. PLINKO TURBO DROP */}
          {activeGame === "PLINKO" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-base font-black text-[#FACC15]">Plinko Turbo Drop (8-Row Physics Pyramid)</h4>
                  <p className="text-xs text-slate-400">Watch the brass ball ricochet through 8 peg tiers into live multiplier chutes.</p>
                </div>
                <div className="flex gap-1.5">
                  {(["LOW", "MEDIUM", "HIGH"] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setPlinkoRisk(r)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        plinkoRisk === r ? "bg-[#FACC15] text-[#0A1128]" : "bg-[#0F172A] text-slate-300 border border-blue-900/60"
                      }`}
                    >
                      {r} RISK
                    </button>
                  ))}
                </div>
              </div>

              <PlinkoPhysicsStage
                risk={plinkoRisk}
                dropSeq={plinkoDropSeq}
                lastDrop={plinkoLast}
                muted={muted}
              />

              <button
                type="button"
                disabled={busy || !betTicketLocked || !currentCfg?.enabled || payload.user.isBannedFromGames || isRoomBlocked}
                onClick={handleDropPlinko}
                className="w-full py-3 rounded-xl bg-[#FACC15] hover:bg-yellow-300 disabled:opacity-50 text-[#0A1128] font-black text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4" />
                {isRoomBlocked
                  ? `Next Round In ${fmtClock(clockRemSec)}`
                  : betTicketLocked
                  ? `4. Start Plinko Drop (${formatNaira(stake)} · ${plinkoRisk})`
                  : "3. Place Bet Above to Start"}
              </button>
            </div>
          )}

          {/* 4. AI HI-LO CARD ORACLE */}
          {activeGame === "HILO" && (
            <div className="space-y-4">
              <div>
                <h4 className="text-base font-black text-[#FACC15]">AI Hi-Lo Card Oracle</h4>
                <p className="text-xs text-slate-400">Predict whether the next dealt card (A = 1 .. K = 13) is Higher or Lower.</p>
              </div>

              <HiLoCardStage session={hiloSession} lastOutcome={hiloLastOutcome} />

              <div className="space-y-3">
                {!hiloSession ? (
                  <button
                    type="button"
                    disabled={busy || !betTicketLocked || !currentCfg?.enabled || payload.user.isBannedFromGames || isRoomBlocked}
                    onClick={handleStartHilo}
                    className="w-full py-3.5 rounded-xl bg-[#FACC15] hover:bg-yellow-300 disabled:opacity-50 text-[#0A1128] font-black text-sm flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Play className="w-4 h-4" />
                    {isRoomBlocked
                      ? `Next Round In ${fmtClock(clockRemSec)}`
                      : betTicketLocked
                      ? `4. Start & Deal Card (${formatNaira(stake)})`
                      : "3. Place Bet Above to Start"}
                  </button>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <button
                      type="button"
                      disabled={busy || hiloSession.currentCard >= 13}
                      onClick={() => handleGuessHilo("HIGHER")}
                      className="py-3 rounded-xl bg-[#1E3A8A] hover:bg-blue-700 disabled:opacity-40 text-white font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <ArrowUp className="w-4 h-4 text-[#FACC15]" /> Higher (&gt; {hiloSession.currentLabel})
                    </button>
                    <button
                      type="button"
                      disabled={busy || hiloSession.currentCard <= 1}
                      onClick={() => handleGuessHilo("LOWER")}
                      className="py-3 rounded-xl bg-[#1E3A8A] hover:bg-blue-700 disabled:opacity-40 text-white font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <ArrowDown className="w-4 h-4 text-[#FACC15]" /> Lower (&lt; {hiloSession.currentLabel})
                    </button>
                    <button
                      type="button"
                      disabled={busy || hiloSession.streak === 0}
                      onClick={handleCashoutHilo}
                      className="py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-[#0A1128] font-black text-xs cursor-pointer"
                    >
                      Cashout {formatNaira(hiloSession.potentialPayout)}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 5. PRECISION DICE SLIDER */}
          {activeGame === "DICE" && (
            <div className="space-y-4">
              <div>
                <h4 className="text-base font-black text-[#FACC15]">Precision Dice Slider (0.00 – 99.99)</h4>
                <p className="text-xs text-slate-400">Dual-cube telemetry roll with adjustable Over/Under probability band.</p>
              </div>

              <PrecisionDiceStage
                direction={diceDir}
                threshold={diceThreshold}
                rolling={diceRolling}
                lastRoll={diceLast}
                onTapToRoll={handleRollDice}
                canRoll={!busy && betTicketLocked && Boolean(currentCfg?.enabled) && !payload.user.isBannedFromGames && !isRoomBlocked}
              />

              <div className="bg-[#070C1D] border border-blue-900/60 rounded-2xl p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex gap-2">
                    {(["OVER", "UNDER"] as const).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setDiceDir(d)}
                        className={`px-4 py-2 rounded-lg text-xs font-black cursor-pointer ${
                          diceDir === d ? "bg-[#FACC15] text-[#0A1128]" : "bg-[#0F172A] text-slate-300"
                        }`}
                      >
                        Roll {d} {diceThreshold.toFixed(2)}
                      </button>
                    ))}
                  </div>
                  <div className="font-mono text-sm">
                    Win Chance: <strong className="text-[#FACC15]">{diceChance}%</strong> · Payout:{" "}
                    <strong className="text-emerald-400">{diceEstMult}x</strong>
                  </div>
                </div>

                <input
                  type="range"
                  min={5}
                  max={95}
                  value={diceChance}
                  onChange={(e) => setDiceChance(Number(e.target.value))}
                  className="w-full accent-[#FACC15] cursor-pointer"
                />

                <button
                  type="button"
                  disabled={busy || !betTicketLocked || !currentCfg?.enabled || payload.user.isBannedFromGames || isRoomBlocked}
                  onClick={handleRollDice}
                  className="w-full py-3 rounded-xl bg-[#FACC15] hover:bg-yellow-300 disabled:opacity-50 text-[#0A1128] font-black text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Hand className="w-4 h-4" />
                  {isRoomBlocked
                    ? `Next Round In ${fmtClock(clockRemSec)}`
                    : betTicketLocked
                    ? `4. Tap & Roll Two Dice (${formatNaira(stake)} → ${formatNaira(stake * diceEstMult)})`
                    : "3. Place Bet Above to Roll Dice"}
                </button>
              </div>
            </div>
          )}

          {/* 6. ADS GOLD #0 WHEEL */}
          {activeGame === "WHEEL" && (
            <div className="space-y-4">
              <div>
                <h4 className="text-base font-black text-[#FACC15]">AdS Gold #0 Luxury Wheel</h4>
                <p className="text-xs text-slate-400">
                  High-inertia 10-pocket roulette wheel — Yellow ({wheelColorMult}x), Blue ({wheelColorMult}x), or Gold #0 ({wheelGoldMult}x).
                </p>
              </div>

              <GoldWheelStage spinSeq={wheelSpinSeq} lastSpin={wheelLast} muted={muted} />

              <div className="grid grid-cols-3 gap-3">
                <button
                  type="button"
                  disabled={busy || !betTicketLocked || !currentCfg?.enabled || payload.user.isBannedFromGames || isRoomBlocked}
                  onClick={() => handlePlayWheel("YELLOW")}
                  className="py-3.5 rounded-xl bg-[#FACC15] hover:bg-yellow-300 disabled:opacity-50 text-[#0A1128] font-black text-xs cursor-pointer tabular-nums"
                >
                  4. Spin Yellow ({wheelColorMult}x)
                </button>
                <button
                  type="button"
                  disabled={busy || !betTicketLocked || !currentCfg?.enabled || payload.user.isBannedFromGames || isRoomBlocked}
                  onClick={() => handlePlayWheel("BLUE")}
                  className="py-3.5 rounded-xl bg-[#1E3A8A] hover:bg-blue-700 disabled:opacity-50 text-white font-black text-xs cursor-pointer tabular-nums"
                >
                  4. Spin Blue ({wheelColorMult}x)
                </button>
                <button
                  type="button"
                  disabled={busy || !betTicketLocked || !currentCfg?.enabled || payload.user.isBannedFromGames || isRoomBlocked}
                  onClick={() => handlePlayWheel("GOLD")}
                  className="py-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-[#0A1128] font-black text-xs cursor-pointer tabular-nums"
                >
                  4. Spin Gold #0 ({wheelGoldMult}x)
                </button>
              </div>
            </div>
          )}

          {/* 7. PENALTY SHOOTOUT PRO — REAL-LIFE HD STADIUM DUEL */}
          {activeGame === "PENALTY" && (
            <div className="space-y-4">
              <div>
                <h4 className="text-base font-black text-[#FACC15]">
                  Penalty Shootout Pro — Real-Life Stadium Duel
                </h4>
                <p className="text-xs text-slate-400">
                  {isRoomBlocked
                    ? `Next round opens in ${fmtClock(clockRemSec)} — wait for the timer or ask Admin to start.`
                    : penaltyPlayMode === "SERIES_5"
                    ? penaltySeries
                      ? `Kick ${penaltySeries.currentKick}/5: pick your target corner, technique & power, or Cash Out.`
                      : "Place Bet above, then click Start 5-Kick Series to climb the 5-goal multiplier ladder."
                    : betTicketLocked
                    ? "Step 4: Select shot style & power, then tap any goal target corner to strike!"
                    : "Complete Steps 1–3 (Place Bet) above, then choose Shot Style and aim at any goal corner."}
                </p>
              </div>

              <RealLifePenaltyStage
                playMode={penaltyPlayMode}
                onChangePlayMode={setPenaltyPlayMode}
                shotType={penaltyShotType}
                onChangeShotType={setPenaltyShotType}
                powerPct={penaltyPower}
                onChangePowerPct={setPenaltyPower}
                stake={stake}
                betTicketLocked={betTicketLocked && Boolean(currentCfg?.enabled) && !payload.user.isBannedFromGames}
                roomBlocked={isRoomBlocked}
                busy={busy}
                muted={muted}
                kickSeq={penaltyKickSeq}
                chosenZone={penaltyZone}
                lastKick={penaltyLast}
                activeSeries={penaltySeries}
                strikerName={penaltyStrikerName}
                strikerClub={penaltyStrikerClub}
                keeperName={penaltyKeeperName}
                keeperClub={penaltyKeeperClub}
                keeperSkillPct={penaltyKeeperSkillPct}
                baseMult={penaltyGoalMult}
                topCornerMult={penaltyTopCornerMult}
                panenkaMult={penaltyPanenkaMult}
                seriesLadder={penaltySeriesLadder}
                onKickZone={handlePlayPenalty}
                onStartSeries={handleStartPenaltySeries}
                onCashoutSeries={handleCashoutPenaltySeries}
              />
            </div>
          )}
        </div>

        {/* LIVE TOP WINNERS SIDEBAR */}
        <aside className="xl:col-span-4 bg-[#0A1128] border border-blue-900/60 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-blue-900/50 pb-2">
            <h4 className="text-xs font-black text-[#FACC15] flex items-center gap-1.5">
              <Trophy className="w-4 h-4" /> Live Cashout Winners Feed
            </h4>
            <span className="text-[10px] font-mono text-emerald-400">REAL-TIME</span>
          </div>

          {payload.topWinners.length === 0 ? (
            <p className="text-xs text-slate-400 py-4 text-center">Play any AI game to claim the top board!</p>
          ) : (
            <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
              {payload.topWinners.map((w) => (
                <div
                  key={w.id}
                  className="bg-[#0F172A] border border-blue-900/50 rounded-xl p-2.5 flex items-center justify-between text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-white truncate">{w.userName}</div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {w.gameName} · <span className="font-mono text-[#FACC15]">{w.multiplier}x</span>
                    </div>
                  </div>
                  <div className="text-right font-mono shrink-0 ml-2">
                    <div className="font-black text-emerald-400">{formatNaira(w.payout)}</div>
                    <div className="text-[10px] text-slate-400">Bet {formatNaira(w.stake)}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>

      {/* PROVABLY FAIR ROUND VERIFICATION LEDGER */}
      <div className="bg-[#0A1128] border border-blue-900/60 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-black text-[#FACC15] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4" /> My Games &amp; Provably Fair SHA-256 Ledger
          </h4>
          <span className="text-[11px] text-slate-400">{payload.myRecentRounds.length} recent rounds</span>
        </div>

        {payload.myRecentRounds.length === 0 ? (
          <p className="text-xs text-slate-400">Play any Crash, Mines, Plinko, Hi-Lo, Dice, Wheel, or Virtual Sports round to inspect cryptographic hashes.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-slate-400 border-b border-blue-900/60">
                <tr>
                  <th className="py-2 pr-3">Game / Match</th>
                  <th className="py-2 pr-3">Target</th>
                  <th className="py-2 pr-3">Outcome</th>
                  <th className="py-2 pr-3 text-right">Stake</th>
                  <th className="py-2 pr-3 text-right">Payout</th>
                  <th className="py-2">SHA-256 Seed Hash</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-blue-900/40 font-mono tabular-nums">
                {payload.myRecentRounds.slice(0, 15).map((r) => (
                  <tr key={r.id}>
                    <td className="py-2 pr-3 font-sans font-semibold text-white">{r.gameName}</td>
                    <td className="py-2 pr-3 text-slate-300">{r.target}</td>
                    <td
                      className={`py-2 pr-3 font-bold ${
                        r.status === "VOIDED"
                          ? "text-amber-400"
                          : r.payout > 0
                          ? "text-emerald-400"
                          : "text-red-400"
                      }`}
                    >
                      {r.status === "VOIDED" ? "VOIDED" : r.outcome}
                    </td>
                    <td className="py-2 pr-3 text-right text-slate-300">{formatNaira(r.stake)}</td>
                    <td className="py-2 pr-3 text-right font-bold text-[#FACC15]">{formatNaira(r.payout)}</td>
                    <td className="py-2 text-[11px] text-slate-400 truncate max-w-[200px]">{r.provableHash}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
        </>
      )}
    </div>
  );
};
