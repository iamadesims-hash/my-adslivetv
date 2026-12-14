import crypto from "crypto";

export const WHOT_SHAPES = ["CIRCLE", "TRIANGLE", "CROSS", "SQUARE", "STAR"];

const SHAPE_NUMBERS = {
  CIRCLE: [1, 2, 3, 4, 5, 7, 8, 10, 11, 12, 13, 14],
  TRIANGLE: [1, 2, 3, 4, 5, 7, 8, 10, 11, 12, 13, 14],
  CROSS: [1, 2, 3, 5, 7, 10, 11, 13, 14],
  SQUARE: [1, 2, 3, 5, 7, 10, 11, 13, 14],
  STAR: [1, 2, 3, 4, 5, 7, 8],
};

function createShuffledWhotDeck() {
  const deck = [];
  let seq = 1;
  for (const shape of WHOT_SHAPES) {
    for (const num of SHAPE_NUMBERS[shape]) {
      deck.push({ id: `w_${seq++}_${shape}_${num}`, shape, number: num });
    }
  }
  for (let w = 0; w < 5; w++) {
    deck.push({ id: `w_${seq++}_WHOT_20`, shape: "WHOT", number: 20 });
  }
  // Fisher-Yates using crypto randomness
  for (let i = deck.length - 1; i > 0; i--) {
    const j = parseInt(crypto.randomBytes(2).toString("hex"), 16) % (i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function initWhotState(seats) {
  const deck = createShuffledWhotDeck();
  const hands = {};
  const ninjaCombos = {};
  for (let i = 0; i < seats.length; i++) {
    hands[i] = deck.splice(0, 6);
    ninjaCombos[i] = 0;
  }

  // Flip first non-special starter card (prefer non-20, non-action if possible)
  let starterIdx = deck.findIndex((c) => c.shape !== "WHOT" && ![1, 2, 5, 8, 14].includes(c.number));
  if (starterIdx < 0) starterIdx = 0;
  const [starter] = deck.splice(starterIdx, 1);

  return {
    seatsCount: seats.length,
    deck,
    discardPile: [starter],
    hands,
    ninjaCombos,
    activeShape: starter.shape === "WHOT" ? "CIRCLE" : starter.shape,
    activeNumber: starter.number,
    pendingPickCount: 0, // From Pick 2 (2) or Pick 3 (5)
    pendingPickType: null, // 2 or 5
    turnSeatIdx: 0,
    turnCount: 0,
    winnerSeatIdx: null,
    phase: "PLAYING", // PLAYING | FINISHED
    lastCardBanner: null,
    lastActionText: `Cards dealt! Open card is ${starter.shape} ${starter.number}. Seat 1 starts.`,
    turnDeadlineAt: Date.now() + 22000,
  };
}

function recycleDiscardIntoDeckIfNeeded(state) {
  if (state.deck.length > 0) return;
  if (state.discardPile.length <= 1) {
    // Emergency fresh deck supplement if extreme marathon game
    const extra = createShuffledWhotDeck().slice(0, 20);
    state.deck.push(...extra);
    return;
  }
  const topCard = state.discardPile[state.discardPile.length - 1];
  const recycled = state.discardPile.slice(0, -1);
  for (let i = recycled.length - 1; i > 0; i--) {
    const j = parseInt(crypto.randomBytes(2).toString("hex"), 16) % (i + 1);
    [recycled[i], recycled[j]] = [recycled[j], recycled[i]];
  }
  state.discardPile = [topCard];
  state.deck = recycled;
}

export function isCardPlayableOnWhot(state, card) {
  // If under Pick-2 or Pick-3 attack, player can ONLY defend by stacking matching 2 or 5
  if (state.pendingPickCount > 0) {
    return state.pendingPickType === 2 && card.number === 2;
  }
  if (card.shape === "WHOT" || card.number === 20) return true;
  return card.shape === state.activeShape || card.number === state.activeNumber;
}

export function playWhotCardServer(state, seatIdx, cardId, demandedShape = "CIRCLE", turnTimerSec = 22) {
  if (state.phase !== "PLAYING") throw new Error("Match already finished.");
  if (state.turnSeatIdx !== seatIdx) throw new Error("Not your turn.");

  const hand = state.hands[seatIdx] || [];
  const cardIdx = hand.findIndex((c) => c.id === cardId);
  if (cardIdx < 0) throw new Error("Card not found in your hand.");
  const card = hand[cardIdx];

  if (!isCardPlayableOnWhot(state, card)) {
    throw new Error(
      state.pendingPickCount > 0
        ? `Defend with a Pick-2 or draw ${state.pendingPickCount} cards from Market.`
        : `Invalid card! Match ${state.activeShape} or ${state.activeNumber} (or play WHOT 20).`
    );
  }

  hand.splice(cardIdx, 1);
  state.discardPile.push(card);
  state.turnCount += 1;

  // Check instant Checkmate win if hand is now empty!
  if (hand.length === 0) {
    state.phase = "FINISHED";
    state.winnerSeatIdx = seatIdx;
    state.activeShape = card.shape === "WHOT" ? demandedShape : card.shape;
    state.activeNumber = card.number;
    state.lastActionText = `CHECK UP! Seat ${seatIdx + 1} emptied hand with ${card.shape} ${card.number}!`;
    return {
      won: true,
      winnerSeatIdx: seatIdx,
      playedCard: card,
    };
  }

  // Track last-card warning
  if (hand.length === 1) {
    state.lastCardBanner = `Seat ${seatIdx + 1} calls LAST CARD!`;
  } else if (state.lastCardBanner && state.lastCardBanner.includes(`Seat ${seatIdx + 1}`)) {
    state.lastCardBanner = null;
  }

  // Determine active shape & number
  if (card.shape === "WHOT" || card.number === 20) {
    const cleanShape = WHOT_SHAPES.includes(String(demandedShape).toUpperCase())
      ? String(demandedShape).toUpperCase()
      : "CIRCLE";
    state.activeShape = cleanShape;
    state.activeNumber = 20;
    state.ninjaCombos[seatIdx] = (state.ninjaCombos[seatIdx] || 0) + 1;
    state.turnSeatIdx = (state.turnSeatIdx + 1) % state.seatsCount;
    state.turnDeadlineAt = Date.now() + turnTimerSec * 1000;
    state.lastActionText = `NINJA WHOT 20! Seat ${seatIdx + 1} demands ${cleanShape}!`;
    return { won: false, playedCard: card, special: "WHOT_20" };
  }

  state.activeShape = card.shape;
  state.activeNumber = card.number;

  // Special Nigerian / Ninja Whot action rules
  if (card.number === 1) {
    // HOLD ON: current player keeps turn
    state.ninjaCombos[seatIdx] = (state.ninjaCombos[seatIdx] || 0) + 1;
    state.turnDeadlineAt = Date.now() + turnTimerSec * 1000;
    state.lastActionText = `HOLD ON (1)! Seat ${seatIdx + 1} plays again!`;
  } else if (card.number === 2) {
    // PICK TWO: stack onto next player
    state.pendingPickCount += 2;
    state.pendingPickType = 2;
    state.ninjaCombos[seatIdx] = (state.ninjaCombos[seatIdx] || 0) + 1;
    state.turnSeatIdx = (state.turnSeatIdx + 1) % state.seatsCount;
    state.turnDeadlineAt = Date.now() + turnTimerSec * 1000;
    state.lastActionText = `PICK TWO (${card.shape} 2)! Seat ${state.turnSeatIdx + 1} faces +${state.pendingPickCount} cards!`;
  } else if (card.number === 5) {
    // PICK THREE
    state.pendingPickCount += 3;
    state.pendingPickType = 5;
    state.ninjaCombos[seatIdx] = (state.ninjaCombos[seatIdx] || 0) + 1;
    state.turnSeatIdx = (state.turnSeatIdx + 1) % state.seatsCount;
    state.turnDeadlineAt = Date.now() + turnTimerSec * 1000;
    state.lastActionText = `PICK THREE (${card.shape} 5)! Seat ${state.turnSeatIdx + 1} must draw 3!`;
  } else if (card.number === 8) {
    // SUSPENSION: skip next player
    const skippedSeat = (state.turnSeatIdx + 1) % state.seatsCount;
    state.turnSeatIdx = (state.turnSeatIdx + 2) % state.seatsCount;
    state.ninjaCombos[seatIdx] = (state.ninjaCombos[seatIdx] || 0) + 1;
    state.turnDeadlineAt = Date.now() + turnTimerSec * 1000;
    state.lastActionText = `SUSPENSION (8)! Skipped Seat ${skippedSeat + 1}!`;
  } else if (card.number === 14) {
    // GENERAL MARKET: every other seat draws 1 card; current seat keeps turn!
    for (let s = 0; s < state.seatsCount; s++) {
      if (s === seatIdx) continue;
      recycleDiscardIntoDeckIfNeeded(state);
      const drawn = state.deck.pop();
      if (drawn) state.hands[s].push(drawn);
    }
    state.ninjaCombos[seatIdx] = (state.ninjaCombos[seatIdx] || 0) + 1;
    state.turnDeadlineAt = Date.now() + turnTimerSec * 1000;
    state.lastActionText = `GENERAL MARKET (14)! All opponents draw 1 card. Seat ${seatIdx + 1} keeps turn!`;
  } else {
    state.turnSeatIdx = (state.turnSeatIdx + 1) % state.seatsCount;
    state.turnDeadlineAt = Date.now() + turnTimerSec * 1000;
    state.lastActionText = `Seat ${seatIdx + 1} played ${card.shape} ${card.number}.`;
  }

  return { won: false, playedCard: card };
}

export function drawWhotMarketServer(state, seatIdx, turnTimerSec = 22, options = {}) {
  if (state.phase !== "PLAYING") throw new Error("Match already finished.");
  if (state.turnSeatIdx !== seatIdx) throw new Error("Not your turn.");

  const decisionModel = options?.decisionModel || null;
  const count = state.pendingPickCount > 0 ? state.pendingPickCount : 1;
  const drawnCards = [];
  for (let i = 0; i < count; i++) {
    recycleDiscardIntoDeckIfNeeded(state);
    let c = null;

    if (i === 0 && decisionModel?.nextWhotCard?.shape && decisionModel?.nextWhotCard?.number) {
      const reqShape = String(decisionModel.nextWhotCard.shape).toUpperCase();
      const reqNum = Number(decisionModel.nextWhotCard.number);
      const existingIdx = state.deck.findIndex((card) => card.shape === reqShape && card.number === reqNum);
      if (existingIdx >= 0) {
        [c] = state.deck.splice(existingIdx, 1);
      } else {
        c = {
          id: `w_adm_${Date.now().toString(36)}_${reqShape}_${reqNum}`,
          shape: reqShape === "WHOT" ? "WHOT" : reqShape,
          number: reqShape === "WHOT" ? 20 : reqNum,
        };
      }
      decisionModel.nextWhotCard = null;
    } else if (
      i === 0 &&
      decisionModel?.mode === "ADMIN_BIAS_SEAT" &&
      decisionModel.favoredSeatIdx !== null &&
      decisionModel.favoredSeatIdx !== undefined &&
      state.deck.length > 0
    ) {
      const isFavored = Number(decisionModel.favoredSeatIdx) === Number(seatIdx);
      if (isFavored) {
        const idxPlayable = state.deck.findIndex((card) => isCardPlayableOnWhot(state, card));
        if (idxPlayable >= 0) [c] = state.deck.splice(idxPlayable, 1);
      } else {
        const idxNonPlayable = state.deck.findIndex((card) => !isCardPlayableOnWhot(state, card));
        if (idxNonPlayable >= 0) [c] = state.deck.splice(idxNonPlayable, 1);
      }
    }

    if (!c) c = state.deck.pop();
    if (c) {
      state.hands[seatIdx].push(c);
      drawnCards.push(c);
    }
  }

  state.turnCount += 1;
  const hadPenalty = state.pendingPickCount > 0;
  state.pendingPickCount = 0;
  state.pendingPickType = null;
  state.turnSeatIdx = (state.turnSeatIdx + 1) % state.seatsCount;
  state.turnDeadlineAt = Date.now() + turnTimerSec * 1000;
  state.lastActionText = hadPenalty
    ? `Seat ${seatIdx + 1} absorbed +${count} penalty cards from Market.`
    : `Seat ${seatIdx + 1} drew 1 card from Market.`;

  return { drawnCount: drawnCards.length };
}

export function chooseBestAiWhotAction(state, seatIdx, favoredSeatIdx = null) {
  const hand = state.hands[seatIdx] || [];
  const playable = hand.filter((c) => isCardPlayableOnWhot(state, c));
  if (playable.length === 0) {
    return { action: "DRAW" };
  }

  const nextSeat = (seatIdx + 1) % state.seatsCount;
  const penalizesFavored =
    favoredSeatIdx !== null &&
    Number(favoredSeatIdx) !== Number(seatIdx) &&
    Number(favoredSeatIdx) === nextSeat;

  // Prefer finishing/action cards: 14 (Gen Market), 1 (Hold On), 8 (Suspension), 5 (Pick 3), 2 (Pick 2), normal, save 20 for last
  const priority = (c) => {
    if (hand.length === 1) return 999;
    if (penalizesFavored && [2, 5, 8, 14].includes(c.number)) return 15;
    if (c.number === 14) return 100;
    if (c.number === 1) return 95;
    if (c.number === 8) return 90;
    if (c.number === 5) return 85;
    if (c.number === 2) return 80;
    if (c.shape === "WHOT" || c.number === 20) return 10;
    return 50 + c.number;
  };
  playable.sort((a, b) => priority(b) - priority(a));
  const picked = playable[0];

  // If playing WHOT 20, choose the shape AI holds most of
  const counts = {};
  for (const s of WHOT_SHAPES) counts[s] = 0;
  for (const c of hand) {
    if (c.id !== picked.id && counts[c.shape] !== undefined) counts[c.shape] += 1;
  }
  const bestShape = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || "CIRCLE";

  return {
    action: "PLAY",
    cardId: picked.id,
    demandedShape: bestShape,
  };
}

export function computeWhotWinProbabilities(state) {
  const weights = [];
  let sum = 0;
  for (let i = 0; i < state.seatsCount; i++) {
    const count = (state.hands[i] || []).length;
    // Fewer cards => higher probability of winning
    const weight = Math.max(10, Math.pow(Math.max(1, 14 - count), 1.75) + (state.ninjaCombos[i] || 0) * 6);
    weights.push(weight);
    sum += weight;
  }
  return weights.map((w) => Number((w / Math.max(1, sum)).toFixed(4)));
}
