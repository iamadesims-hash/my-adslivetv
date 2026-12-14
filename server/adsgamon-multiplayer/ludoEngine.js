import crypto from "crypto";

// 4-color clockwise perimeter geometry (52 squares: 0..51)
export const LUDO_COLORS = ["RED", "GREEN", "YELLOW", "BLUE"];
export const LUDO_START_OFFSETS = [0, 13, 26, 39];
export const LUDO_SAFE_TRACK_INDICES = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

export function resolveColorIndex(colorName, fallback = 0) {
  const clean = String(colorName || "").toUpperCase();
  const idx = LUDO_COLORS.indexOf(clean);
  return idx >= 0 ? idx : fallback % 4;
}

export function pickNextAvailableColorIndex(seats = []) {
  const used = new Set(seats.map((s) => Number(s.colorIndex ?? 0) % 4));
  for (let i = 0; i < 4; i++) {
    if (!used.has(i)) return i;
  }
  return seats.length % 4;
}

// Maps seat step (1..51) -> global perimeter index (0..51)
export function getGlobalTrackIndex(seatColorIndex, steps) {
  if (steps < 1 || steps > 51) return null;
  const offset = LUDO_START_OFFSETS[seatColorIndex % 4];
  return (offset + steps - 1) % 52;
}

export function initLudoState(seats, diceCount = 2) {
  const tokens = {};
  const captures = {};
  for (let i = 0; i < seats.length; i++) {
    tokens[i] = [0, 0, 0, 0];
    captures[i] = 0;
  }

  const count = Number(diceCount) === 1 ? 1 : 2;

  return {
    seatsCount: seats.length,
    diceCount: count,
    colors: seats.map((s, idx) => Number(s.colorIndex ?? idx % 4)),
    tokens, // seatIdx -> [0..57 x 4] (0=yard, 1..51=perimeter, 52..56=home stretch, 57=home crown)
    captures,
    turnSeatIdx: 0,
    phase: "ROLL", // ROLL | MOVE | FINISHED
    lastDice: null,
    dicePair: null, // [d1, d2] or [d1]
    remainingDice: [],
    isDoubleRoll: false,
    earnedBonusThisTurn: false,
    consecutiveSixes: 0,
    validTokenIndices: [],
    diceTokensMap: {}, // dieValue -> tokenIdx[]
    rollHistory: [],
    nextForcedDice: null,
    turnCount: 0,
    winnerSeatIdx: null,
    lastActionText: `Match live (${count === 2 ? "Two-Dice Real-Life Rules" : "Single-Die Classic"}). Tap dice to roll!`,
    turnDeadlineAt: Date.now() + 22000,
  };
}

function isTokenLegalForDie(pos, dieVal) {
  if (pos === 57) return false;
  if (pos === 0) return dieVal === 6;
  return pos + dieVal <= 57;
}

export function computeValidLudoTokensForDice(state, seatIdx, remainingDice = []) {
  const myTokens = state.tokens[seatIdx] || [];
  const uniqueDice = Array.from(new Set(remainingDice.map(Number))).filter((d) => d >= 1 && d <= 6);
  const diceTokensMap = {};
  const validSet = new Set();

  for (const d of uniqueDice) {
    const legalForDie = [];
    for (let t = 0; t < myTokens.length; t++) {
      if (isTokenLegalForDie(myTokens[t], d)) {
        legalForDie.push(t);
        validSet.add(t);
      }
    }
    if (legalForDie.length > 0) {
      diceTokensMap[d] = legalForDie;
    }
  }

  return {
    validTokenIndices: Array.from(validSet).sort((a, b) => a - b),
    diceTokensMap,
  };
}

function secureDieRoll() {
  return (parseInt(crypto.randomBytes(2).toString("hex"), 16) % 6) + 1;
}

function biasedDieRoll(favorDirection = 0) {
  const a = secureDieRoll();
  if (favorDirection === 0) return a;
  const b = secureDieRoll();
  return favorDirection > 0 ? Math.max(a, b) : Math.min(a, b);
}

export function rollLudoDiceServer(state, seatIdx, turnTimerSec = 22, options = {}) {
  if (state.phase !== "ROLL") {
    throw new Error("Dice already rolled for this turn. Select a valid pawn.");
  }
  if (state.turnSeatIdx !== seatIdx) {
    throw new Error("Not your turn.");
  }

  const count = Number(state.diceCount) === 1 ? 1 : 2;
  const decisionModel = options?.decisionModel || null;
  const forcedFromModel =
    Array.isArray(decisionModel?.nextForcedDice) && decisionModel.nextForcedDice.length > 0
      ? decisionModel.nextForcedDice
      : null;
  const forcedList =
    Array.isArray(state.nextForcedDice) && state.nextForcedDice.length > 0
      ? state.nextForcedDice
      : forcedFromModel;

  let dicePair;
  if (forcedList) {
    dicePair = forcedList
      .slice(0, count)
      .map((n) => Math.max(1, Math.min(6, Math.round(Number(n) || 1))));
    if (count === 2 && dicePair.length === 1) dicePair.push(secureDieRoll());
    state.nextForcedDice = null;
    if (decisionModel) decisionModel.nextForcedDice = null;
  } else if (
    decisionModel?.mode === "ADMIN_BIAS_SEAT" &&
    decisionModel.favoredSeatIdx !== null &&
    decisionModel.favoredSeatIdx !== undefined
  ) {
    const isFavored = Number(decisionModel.favoredSeatIdx) === Number(seatIdx);
    if (isFavored) {
      const tokens = state.tokens[seatIdx] || [0, 0, 0, 0];
      const allInYard = tokens.every((t) => t === 0);
      if (allInYard) {
        dicePair = count === 2 ? [6, biasedDieRoll(1)] : [6];
      } else {
        dicePair = count === 2 ? [biasedDieRoll(1), biasedDieRoll(1)] : [biasedDieRoll(1)];
      }
    } else {
      dicePair = count === 2 ? [biasedDieRoll(-1), biasedDieRoll(-1)] : [biasedDieRoll(-1)];
    }
  } else {
    dicePair = count === 2 ? [secureDieRoll(), secureDieRoll()] : [secureDieRoll()];
  }

  const total = dicePair.reduce((a, b) => a + b, 0);
  const isDouble = count === 2 ? dicePair[0] === dicePair[1] : dicePair[0] === 6;
  const hasSix = dicePair.includes(6);

  state.dicePair = dicePair;
  state.lastDice = dicePair[0];
  state.remainingDice = [...dicePair];
  state.isDoubleRoll = isDouble;
  state.earnedBonusThisTurn = isDouble || (count === 2 && dicePair[0] === 6 && dicePair[1] === 6);
  state.turnCount += 1;

  if (!Array.isArray(state.rollHistory)) state.rollHistory = [];
  state.rollHistory.unshift({
    seatIdx,
    dicePair: [...dicePair],
    total,
    isDouble,
    createdAt: new Date().toISOString(),
  });
  if (state.rollHistory.length > 10) state.rollHistory = state.rollHistory.slice(0, 10);

  // Triple-Double / Triple-6 foul check
  if (isDouble || (count === 1 && hasSix)) {
    state.consecutiveSixes = (state.consecutiveSixes || 0) + 1;
    if (state.consecutiveSixes >= 3) {
      state.consecutiveSixes = 0;
      state.remainingDice = [];
      state.validTokenIndices = [];
      state.diceTokensMap = {};
      state.earnedBonusThisTurn = false;
      state.turnSeatIdx = (state.turnSeatIdx + 1) % state.seatsCount;
      state.phase = "ROLL";
      state.turnDeadlineAt = Date.now() + turnTimerSec * 1000;
      state.lastActionText = `Three consecutive ${count === 2 ? "doubles" : "6s"} foul! Dice pass to Seat ${state.turnSeatIdx + 1}.`;
      return { dice: total, dicePair, forfeited: true, validTokens: [], autoAdvanced: true };
    }
  } else {
    state.consecutiveSixes = 0;
  }

  const { validTokenIndices, diceTokensMap } = computeValidLudoTokensForDice(
    state,
    seatIdx,
    state.remainingDice
  );
  state.validTokenIndices = validTokenIndices;
  state.diceTokensMap = diceTokensMap;

  if (validTokenIndices.length === 0) {
    state.remainingDice = [];
    state.earnedBonusThisTurn = false;
    state.turnSeatIdx = (state.turnSeatIdx + 1) % state.seatsCount;
    state.phase = "ROLL";
    state.turnDeadlineAt = Date.now() + turnTimerSec * 1000;
    state.lastActionText = `Seat ${seatIdx + 1} rolled [${dicePair.join(" + ")}] with no legal moves. Passing dice.`;
    return { dice: total, dicePair, forfeited: false, validTokens: [], autoAdvanced: true };
  }

  state.phase = "MOVE";
  state.turnDeadlineAt = Date.now() + turnTimerSec * 1000;
  state.lastActionText =
    count === 2
      ? `Seat ${seatIdx + 1} rolled [${dicePair[0]} & ${dicePair[1]}]${isDouble ? " DOUBLE!" : ""} — pick die & move pawn.`
      : `Seat ${seatIdx + 1} rolled ${dicePair[0]}! Select highlighted pawn.`;
  return { dice: total, dicePair, forfeited: false, validTokens: validTokenIndices, autoAdvanced: false };
}

function selectDieForToken(remainingDice, oldPos, preferredDieValue) {
  if (preferredDieValue !== undefined && preferredDieValue !== null) {
    const req = Number(preferredDieValue);
    const idx = remainingDice.indexOf(req);
    if (idx >= 0 && isTokenLegalForDie(oldPos, req)) {
      return { idx, dieVal: req };
    }
  }
  if (oldPos === 0) {
    const sixIdx = remainingDice.indexOf(6);
    if (sixIdx >= 0) return { idx: sixIdx, dieVal: 6 };
  }
  // Prefer exact crown 57 if available, otherwise highest legal die
  let bestIdx = -1;
  let bestVal = -1;
  for (let i = 0; i < remainingDice.length; i++) {
    const d = remainingDice[i];
    if (!isTokenLegalForDie(oldPos, d)) continue;
    if (oldPos > 0 && oldPos + d === 57) return { idx: i, dieVal: d };
    if (d > bestVal) {
      bestVal = d;
      bestIdx = i;
    }
  }
  return bestIdx >= 0 ? { idx: bestIdx, dieVal: bestVal } : null;
}

export function moveLudoTokenServer(
  state,
  seatIdx,
  tokenIdx,
  turnTimerSec = 22,
  preferredDieValue = null
) {
  if (state.phase !== "MOVE") {
    throw new Error("Tap the dice to roll before moving a pawn.");
  }
  if (state.turnSeatIdx !== seatIdx) {
    throw new Error("Not your turn.");
  }

  const remaining = Array.isArray(state.remainingDice) && state.remainingDice.length > 0
    ? [...state.remainingDice]
    : state.lastDice
      ? [Number(state.lastDice)]
      : [];

  const myTokens = state.tokens[seatIdx];
  if (!myTokens || tokenIdx < 0 || tokenIdx >= myTokens.length) {
    throw new Error("Invalid pawn index.");
  }

  const oldPos = myTokens[tokenIdx];
  const chosenDie = selectDieForToken(remaining, oldPos, preferredDieValue);
  if (!chosenDie) {
    throw new Error("Selected pawn cannot legally move with remaining dice.");
  }

  const usedDie = chosenDie.dieVal;
  remaining.splice(chosenDie.idx, 1);
  state.remainingDice = remaining;

  const newPos = oldPos === 0 ? 1 : oldPos + usedDie;
  myTokens[tokenIdx] = newPos;

  let capturedOpponent = false;
  let reachedHome = newPos === 57;

  // Check captures on perimeter (steps 1..51) if not on a Safe Star square
  if (newPos >= 1 && newPos <= 51) {
    const myColorIdx = state.colors[seatIdx];
    const landedGlobal = getGlobalTrackIndex(myColorIdx, newPos);
    if (landedGlobal !== null && !LUDO_SAFE_TRACK_INDICES.has(landedGlobal)) {
      for (let otherSeat = 0; otherSeat < state.seatsCount; otherSeat++) {
        if (otherSeat === seatIdx) continue;
        const otherColorIdx = state.colors[otherSeat];
        const otherTokens = state.tokens[otherSeat];
        for (let ot = 0; ot < otherTokens.length; ot++) {
          const opPos = otherTokens[ot];
          if (opPos >= 1 && opPos <= 51) {
            const otherGlobal = getGlobalTrackIndex(otherColorIdx, opPos);
            if (otherGlobal === landedGlobal) {
              otherTokens[ot] = 0;
              state.captures[seatIdx] = (state.captures[seatIdx] || 0) + 1;
              capturedOpponent = true;
              state.earnedBonusThisTurn = true;
            }
          }
        }
      }
    }
  }

  if (reachedHome) {
    state.earnedBonusThisTurn = true;
  }

  // Check victory: all 4 tokens crowned at 57
  if (myTokens.every((p) => p === 57)) {
    state.winnerSeatIdx = seatIdx;
    state.phase = "FINISHED";
    state.remainingDice = [];
    state.validTokenIndices = [];
    state.diceTokensMap = {};
    state.lastActionText = `ROYAL CROWN! Seat ${seatIdx + 1} brought all 4 pawns Home!`;
    return {
      usedDie,
      newPos,
      capturedOpponent,
      reachedHome,
      remainingDice: [],
      winnerSeatIdx: seatIdx,
    };
  }

  // Check if remaining dice still have legal moves for this seat
  if (state.remainingDice.length > 0) {
    const nextMoves = computeValidLudoTokensForDice(state, seatIdx, state.remainingDice);
    if (nextMoves.validTokenIndices.length > 0) {
      state.validTokenIndices = nextMoves.validTokenIndices;
      state.diceTokensMap = nextMoves.diceTokensMap;
      state.phase = "MOVE";
      state.turnDeadlineAt = Date.now() + turnTimerSec * 1000;
      state.lastActionText = capturedOpponent
        ? `CAPTURE! Seat ${seatIdx + 1} knocked opponent out with [${usedDie}] — play remaining [${state.remainingDice.join(", ")}].`
        : `Seat ${seatIdx + 1} moved Pawn #${tokenIdx + 1} (+${usedDie}) — play remaining [${state.remainingDice.join(", ")}].`;
      return {
        usedDie,
        newPos,
        capturedOpponent,
        reachedHome,
        remainingDice: [...state.remainingDice],
        winnerSeatIdx: null,
      };
    }
  }

  // Turn dice completed (or unplayable remaining die cleared)
  state.remainingDice = [];
  state.validTokenIndices = [];
  state.diceTokensMap = {};

  if (state.earnedBonusThisTurn) {
    state.earnedBonusThisTurn = false;
    state.phase = "ROLL";
    state.turnDeadlineAt = Date.now() + turnTimerSec * 1000;
    state.lastActionText = capturedOpponent
      ? `CAPTURE BONUS! Seat ${seatIdx + 1} gets a free roll!`
      : reachedHome
        ? `PAWN CROWNED! Seat ${seatIdx + 1} gets a bonus roll!`
        : `DOUBLE BONUS! Seat ${seatIdx + 1} rolls again!`;
  } else {
    state.consecutiveSixes = 0;
    state.earnedBonusThisTurn = false;
    state.turnSeatIdx = (state.turnSeatIdx + 1) % state.seatsCount;
    state.phase = "ROLL";
    state.turnDeadlineAt = Date.now() + turnTimerSec * 1000;
    state.lastActionText = `Seat ${seatIdx + 1} completed move (+${usedDie}). Seat ${state.turnSeatIdx + 1}'s turn to roll.`;
  }

  return {
    usedDie,
    newPos,
    capturedOpponent,
    reachedHome,
    remainingDice: [],
    winnerSeatIdx: null,
  };
}

export function chooseBestAiLudoMove(state, seatIdx, favoredSeatIdx = null) {
  const remaining = Array.isArray(state.remainingDice) && state.remainingDice.length > 0
    ? state.remainingDice
    : state.lastDice
      ? [Number(state.lastDice)]
      : [];
  const myTokens = state.tokens[seatIdx] || [];
  const myColorIdx = state.colors[seatIdx] ?? 0;

  let bestMove = null;
  let bestScore = -999;

  for (const dieVal of Array.from(new Set(remaining))) {
    for (let tIdx = 0; tIdx < myTokens.length; tIdx++) {
      const pos = myTokens[tIdx];
      if (!isTokenLegalForDie(pos, dieVal)) continue;

      const nextPos = pos === 0 ? 1 : pos + dieVal;
      let score = nextPos * 0.4;

      if (nextPos === 57) score += 220;
      if (pos === 0 && dieVal === 6) score += 85;
      if (nextPos >= 52 && pos < 52) score += 65;

      if (nextPos >= 1 && nextPos <= 51) {
        const landedGlobal = getGlobalTrackIndex(myColorIdx, nextPos);
        if (landedGlobal !== null && LUDO_SAFE_TRACK_INDICES.has(landedGlobal)) {
          score += 35;
        } else if (landedGlobal !== null) {
          for (let otherSeat = 0; otherSeat < state.seatsCount; otherSeat++) {
            if (otherSeat === seatIdx) continue;
            const otherColorIdx = state.colors[otherSeat];
            for (const opPos of state.tokens[otherSeat]) {
              if (opPos >= 1 && opPos <= 51 && getGlobalTrackIndex(otherColorIdx, opPos) === landedGlobal) {
                if (favoredSeatIdx !== null && Number(favoredSeatIdx) === otherSeat) {
                  score -= 180;
                } else {
                  score += 150;
                }
              }
            }
          }
        }
      }

      if (score > bestScore) {
        bestScore = score;
        bestMove = { tokenIdx: tIdx, dieValue: dieVal };
      }
    }
  }
  return bestMove;
}

export function chooseBestAiLudoToken(state, seatIdx) {
  const best = chooseBestAiLudoMove(state, seatIdx);
  return best ? best.tokenIdx : null;
}

export function computeLudoWinProbabilities(state) {
  const scores = [];
  let sum = 0;
  for (let i = 0; i < state.seatsCount; i++) {
    const toks = state.tokens[i] || [0, 0, 0, 0];
    const progress = toks.reduce((acc, p) => acc + p + (p === 57 ? 20 : p > 0 ? 5 : 0), 0);
    const weight = Math.max(18, 25 + progress * 0.9 + (state.captures[i] || 0) * 12);
    scores.push(weight);
    sum += weight;
  }
  return scores.map((w) => Number((w / Math.max(1, sum)).toFixed(4)));
}
