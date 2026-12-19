import crypto from "crypto";

export const CASINO_CATEGORIES = [
  { id: "ALL", label: "All Live Tables (7)" },
  { id: "CARD_TABLES", label: "Card Tables (2)" },
  { id: "ROULETTE_WHEELS", label: "Roulette (1)" },
  { id: "DICE_SICBO", label: "Sic Bo (1)" },
  { id: "CRASH_RISK", label: "Crash & Mini (3)" },
];

const SUITS = ["S", "H", "D", "C"];
const RANKS = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"];

export const ROULETTE_RED_NUMBERS = new Set([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36,
]);

export const ROULETTE_WHEEL_ORDER = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24,
  16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26,
];

function cardValueBJ(rank) {
  if (rank === "A") return 11;
  if (["10", "J", "Q", "K"].includes(rank)) return 10;
  return Number(rank);
}

export function handTotalBJ(cards) {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    total += cardValueBJ(c.rank);
    if (c.rank === "A") aces += 1;
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }
  return total;
}

function cardValueBaccarat(rank) {
  if (["10", "J", "Q", "K"].includes(rank)) return 0;
  if (rank === "A") return 1;
  return Number(rank);
}

function rankStrength(rank) {
  return RANKS.indexOf(rank) + 2;
}

function makeSeededRng(seed) {
  let counter = 0;
  return () => {
    counter += 1;
    const hash = crypto
      .createHmac("sha256", String(seed))
      .update(`step:${counter}`)
      .digest();
    const num = hash.readUInt32BE(0);
    return num / 0x100000000;
  };
}

function drawShuffledDeck(rng) {
  const deck = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ rank, suit, label: `${rank}${suit}` });
    }
  }
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function evaluateThreeCardRank(cards) {
  const vals = cards.map((c) => rankStrength(c.rank)).sort((a, b) => b - a);
  const sameSuit = cards[0].suit === cards[1].suit && cards[1].suit === cards[2].suit;
  const isSeq =
    (vals[0] - 1 === vals[1] && vals[1] - 1 === vals[2]) ||
    (vals[0] === 14 && vals[1] === 3 && vals[2] === 2);
  const trips = vals[0] === vals[1] && vals[1] === vals[2];
  const pair = vals[0] === vals[1] || vals[1] === vals[2];
  let tier = 1;
  let label = "High Card";
  if (sameSuit && isSeq) {
    tier = 6;
    label = "Straight Flush";
  } else if (trips) {
    tier = 5;
    label = "Three of a Kind";
  } else if (isSeq) {
    tier = 4;
    label = "Straight";
  } else if (sameSuit) {
    tier = 3;
    label = "Flush";
  } else if (pair) {
    tier = 2;
    label = "Pair";
  }
  const score = tier * 1000000 + vals[0] * 10000 + vals[1] * 100 + vals[2];
  return { tier, label, score };
}

function evaluateHoldem5(cards) {
  // Simple crisp 5-card evaluator on 5 or 7 cards using best score
  const counts = {};
  const suits = {};
  for (const c of cards) {
    const v = rankStrength(c.rank);
    counts[v] = (counts[v] || 0) + 1;
    suits[c.suit] = (suits[c.suit] || 0) + 1;
  }
  const uniqueVals = Object.keys(counts)
    .map(Number)
    .sort((a, b) => b - a);
  const freqEntries = Object.entries(counts)
    .map(([v, c]) => [Number(v), c])
    .sort((a, b) => b[1] - a[1] || b[0] - a[0]);

  const hasFlush = Object.values(suits).some((c) => c >= 5);
  let straightHigh = 0;
  const setVals = new Set(uniqueVals);
  if (setVals.has(14)) setVals.add(1);
  for (let h = 14; h >= 5; h -= 1) {
    if (
      setVals.has(h) &&
      setVals.has(h - 1) &&
      setVals.has(h - 2) &&
      setVals.has(h - 3) &&
      setVals.has(h - 4)
    ) {
      straightHigh = h;
      break;
    }
  }

  let tier = 1;
  let label = "High Card";
  if (hasFlush && straightHigh > 0) {
    tier = 9;
    label = straightHigh === 14 ? "Royal Flush" : "Straight Flush";
  } else if (freqEntries[0][1] === 4) {
    tier = 8;
    label = "Four of a Kind";
  } else if (freqEntries[0][1] === 3 && freqEntries[1]?.[1] >= 2) {
    tier = 7;
    label = "Full House";
  } else if (hasFlush) {
    tier = 6;
    label = "Flush";
  } else if (straightHigh > 0) {
    tier = 5;
    label = "Straight";
  } else if (freqEntries[0][1] === 3) {
    tier = 4;
    label = "Three of a Kind";
  } else if (freqEntries[0][1] === 2 && freqEntries[1]?.[1] === 2) {
    tier = 3;
    label = "Two Pair";
  } else if (freqEntries[0][1] === 2) {
    tier = 2;
    label = "One Pair";
  }
  const score =
    tier * 1000000 +
    (freqEntries[0]?.[0] || 0) * 10000 +
    (freqEntries[1]?.[0] || 0) * 100 +
    (uniqueVals[0] || 0);
  return { tier, label, score };
}

const SLOT_SYMBOLS = [
  { id: "CROWN", label: "Gold Crown", mult3: 4, mult4: 14, mult5: 45 },
  { id: "DIAMOND", label: "Royal Diamond", mult3: 3, mult4: 10, mult5: 32 },
  { id: "RUBY", label: "Crimson Ruby", mult3: 2.5, mult4: 7, mult5: 20 },
  { id: "BAR", label: "Bullion Bar", mult3: 2, mult4: 5, mult5: 15 },
  { id: "CHALICE", label: "Emerald Chalice", mult3: 1.6, mult4: 4, mult5: 11 },
  { id: "ACE", label: "Golden Ace", mult3: 1.2, mult4: 3, mult5: 7 },
];

export const CASINO_GAMES = [
  // ======================== 1. CARD TABLES (8) ========================
  {
    key: "BLACKJACK_VIP",
    name: "Salon Privé Blackjack",
    category: "CARD_TABLES",
    family: "BLACKJACK",
    tagline: "Interactive Hit, Stand & Double against the live brass shoe",
    rulesSummary: "Beat dealer total without busting 21. Blackjack pays 3:2 (2.5x). Perfect Pair pays 11x.",
    backdropKey: "blackjack",
    rtpPct: 98.4,
    houseEdgePct: 1.6,
    minStake: 200,
    maxStake: 250000,
    roundDurationSec: 16,
    aiBotsCount: 3,
    maxSeats: 6,
    adscoinPer1000: 15,
    markets: [
      { key: "MAIN_HAND", label: "Main Hand (Hit/Stand)", shortLabel: "Main Hand", oddsHint: "2.0x / 2.5x" },
      { key: "PERFECT_PAIR", label: "Player Pair Bonus", shortLabel: "Pair 11x", oddsHint: "11.0x" },
      { key: "DEALER_BUST", label: "Dealer Bust Side Bet", shortLabel: "Dealer Bust", oddsHint: "3.2x" },
    ],
  },
  {
    key: "BACCARAT_SQUEEZE",
    name: "Royal Baccarat Squeeze",
    category: "CARD_TABLES",
    family: "BACCARAT",
    tagline: "Classic Macau Punto Banco with slow-reveal squeeze & pairs",
    rulesSummary: "Closest hand to 9 wins. Player 2x, Banker 1.95x, Tie 8x, Any Pair 11x.",
    backdropKey: "blackjack",
    rtpPct: 98.6,
    houseEdgePct: 1.4,
    minStake: 200,
    maxStake: 500000,
    roundDurationSec: 15,
    aiBotsCount: 4,
    maxSeats: 8,
    adscoinPer1000: 15,
    markets: [
      { key: "PLAYER", label: "Player (Punto)", shortLabel: "Player 2.0x", oddsHint: "2.0x" },
      { key: "BANKER", label: "Banker (Banco)", shortLabel: "Banker 1.95x", oddsHint: "1.95x" },
      { key: "TIE", label: "Tie Showdown", shortLabel: "Tie 8.0x", oddsHint: "8.0x" },
      { key: "PAIR", label: "Either Pair", shortLabel: "Pair 11.0x", oddsHint: "11.0x" },
    ],
  },
  {
    key: "THREE_CARD_POKER",
    name: "Vegas 3-Card Poker",
    category: "CARD_TABLES",
    family: "POKER_3",
    tagline: "Fast 3-card showdown vs Dealer Q-high qualifier",
    rulesSummary: "Higher 3-card poker rank wins. Ante pays 2x, Pair Plus pays up to 40x.",
    backdropKey: "blackjack",
    rtpPct: 97.2,
    houseEdgePct: 2.8,
    minStake: 200,
    maxStake: 150000,
    roundDurationSec: 15,
    aiBotsCount: 3,
    maxSeats: 6,
    adscoinPer1000: 16,
    markets: [
      { key: "ANTE_WIN", label: "Beat Dealer Hand", shortLabel: "Beat Dealer", oddsHint: "2.0x" },
      { key: "PAIR_PLUS", label: "Pair+ Bonus Hand", shortLabel: "Pair Plus", oddsHint: "3x - 40x" },
      { key: "DEALER_QUALIFY", label: "Dealer Queen+ High", shortLabel: "Dealer Q+", oddsHint: "1.85x" },
    ],
  },
  {
    key: "CARIBBEAN_STUD",
    name: "Caribbean Stud Royale",
    category: "CARD_TABLES",
    family: "POKER_5",
    tagline: "5-card studio showdown with progressive Flush & Straight tiers",
    rulesSummary: "5-card hand battles the dealer. Straight or better triggers bonus payouts up to 25x.",
    backdropKey: "salon",
    rtpPct: 96.8,
    houseEdgePct: 3.2,
    minStake: 200,
    maxStake: 200000,
    roundDurationSec: 16,
    aiBotsCount: 3,
    maxSeats: 6,
    adscoinPer1000: 18,
    markets: [
      { key: "PLAYER_WIN", label: "Player Beats Dealer", shortLabel: "Beat Dealer", oddsHint: "2.0x - 25x" },
      { key: "BONUS_PAIR_PLUS", label: "Two Pair+ Jackpot", shortLabel: "2-Pair+ Bonus", oddsHint: "4.5x" },
      { key: "DEALER_WIN", label: "House Defends", shortLabel: "Dealer Win", oddsHint: "1.92x" },
    ],
  },
  {
    key: "CASINO_HOLDEM",
    name: "Ultimate Texas Hold'em",
    category: "CARD_TABLES",
    family: "HOLDEM",
    tagline: "Multiplayer community Flop, Turn & River showdown against House",
    rulesSummary: "Best 5-card Texas Hold'em hand using 2 hole + 5 community cards wins.",
    backdropKey: "salon",
    rtpPct: 97.6,
    houseEdgePct: 2.4,
    minStake: 500,
    maxStake: 300000,
    roundDurationSec: 18,
    aiBotsCount: 4,
    maxSeats: 7,
    adscoinPer1000: 18,
    markets: [
      { key: "PLAYER_HOLDEM", label: "Table Beats Dealer", shortLabel: "Player 2.0x", oddsHint: "2.0x" },
      { key: "AA_BONUS", label: "Pair+ Trips Bonus", shortLabel: "Trips+ 6.5x", oddsHint: "6.5x" },
      { key: "SPLIT_OR_DEALER", label: "Dealer Wins Pot", shortLabel: "Dealer 1.95x", oddsHint: "1.95x" },
    ],
  },
  {
    key: "DRAGON_TIGER_LIVE",
    name: "Dragon Tiger Rapid",
    category: "CARD_TABLES",
    family: "DRAGON_TIGER",
    tagline: "Single-card Asian speed battle — highest rank claims the pot",
    rulesSummary: "Ace low, King high. Dragon/Tiger pays 2x, Tie pays 11x, Suited Tie pays 50x.",
    backdropKey: "blackjack",
    rtpPct: 97.9,
    houseEdgePct: 2.1,
    minStake: 100,
    maxStake: 300000,
    roundDurationSec: 12,
    aiBotsCount: 4,
    maxSeats: 8,
    adscoinPer1000: 14,
    markets: [
      { key: "DRAGON", label: "Dragon Wins", shortLabel: "Dragon 2.0x", oddsHint: "2.0x" },
      { key: "TIGER", label: "Tiger Wins", shortLabel: "Tiger 2.0x", oddsHint: "2.0x" },
      { key: "TIE", label: "Tie Rank", shortLabel: "Tie 11x", oddsHint: "11.0x" },
      { key: "SUITED_TIE", label: "Suited Tie", shortLabel: "Suited 50x", oddsHint: "50.0x" },
    ],
  },
  {
    key: "TEEN_PATTI_ROYALE",
    name: "Teen Patti Royal Flush",
    category: "CARD_TABLES",
    family: "POKER_3",
    tagline: "3-card South Asian classic showdown between Seat A and Seat B",
    rulesSummary: "Trail, Pure Sequence, Color & Pair battle across two live hands.",
    backdropKey: "blackjack",
    rtpPct: 97.1,
    houseEdgePct: 2.9,
    minStake: 200,
    maxStake: 150000,
    roundDurationSec: 14,
    aiBotsCount: 3,
    maxSeats: 6,
    adscoinPer1000: 15,
    markets: [
      { key: "ANTE_WIN", label: "Player A Wins", shortLabel: "Hand A 1.96x", oddsHint: "1.96x" },
      { key: "DEALER_QUALIFY", label: "Player B Wins", shortLabel: "Hand B 1.96x", oddsHint: "1.96x" },
      { key: "PAIR_PLUS", label: "Sequence / Trail", shortLabel: "Trail+ 12x", oddsHint: "12.0x" },
    ],
  },
  {
    key: "ANDAR_BAHAR_LIVE",
    name: "Andar Bahar Studio",
    category: "CARD_TABLES",
    family: "ANDAR_BAHAR",
    tagline: "Match the Joker rank on Andar (Inside) or Bahar (Outside)",
    rulesSummary: "Joker card dealt first; cards alternate Andar/Bahar until rank matches.",
    backdropKey: "salon",
    rtpPct: 97.5,
    houseEdgePct: 2.5,
    minStake: 100,
    maxStake: 200000,
    roundDurationSec: 14,
    aiBotsCount: 4,
    maxSeats: 8,
    adscoinPer1000: 15,
    markets: [
      { key: "ANDAR", label: "Andar (Left)", shortLabel: "Andar 1.92x", oddsHint: "1.92x" },
      { key: "BAHAR", label: "Bahar (Right)", shortLabel: "Bahar 1.98x", oddsHint: "1.98x" },
      { key: "FAST_MATCH", label: "Match Under 10 Cards", shortLabel: "Fast <10 2.6x", oddsHint: "2.6x" },
    ],
  },

  // ======================== 2. ROULETTE & WHEELS (7) ========================
  {
    key: "EUROPEAN_ROULETTE",
    name: "Monte Carlo Roulette",
    category: "ROULETTE_WHEELS",
    family: "ROULETTE",
    tagline: "Single-zero 37-pocket mahogany roulette with inside & outside bets",
    rulesSummary: "Single Zero (0-36). Red/Black/Even/Odd pay 2x. Dozens pay 3x. Straight Zero pays 36x.",
    backdropKey: "roulette",
    rtpPct: 97.3,
    houseEdgePct: 2.7,
    minStake: 100,
    maxStake: 350000,
    roundDurationSec: 15,
    aiBotsCount: 4,
    maxSeats: 8,
    adscoinPer1000: 16,
    markets: [
      { key: "RED", label: "Red Pockets", shortLabel: "Red 2.0x", oddsHint: "2.0x" },
      { key: "BLACK", label: "Black Pockets", shortLabel: "Black 2.0x", oddsHint: "2.0x" },
      { key: "EVEN", label: "Even (2-36)", shortLabel: "Even 2.0x", oddsHint: "2.0x" },
      { key: "ODD", label: "Odd (1-35)", shortLabel: "Odd 2.0x", oddsHint: "2.0x" },
      { key: "DOZEN_1", label: "1st Dozen (1-12)", shortLabel: "1st 12 (3x)", oddsHint: "3.0x" },
      { key: "DOZEN_2", label: "2nd Dozen (13-24)", shortLabel: "2nd 12 (3x)", oddsHint: "3.0x" },
      { key: "DOZEN_3", label: "3rd Dozen (25-36)", shortLabel: "3rd 12 (3x)", oddsHint: "3.0x" },
      { key: "ZERO", label: "Green Zero (0)", shortLabel: "Zero 36x", oddsHint: "36.0x" },
    ],
  },
  {
    key: "LIGHTNING_ROULETTE",
    name: "Lightning Multiplier Roulette",
    category: "ROULETTE_WHEELS",
    family: "LIGHTNING_ROULETTE",
    tagline: "Up to 5 random Lightning numbers electrified from 50x to 500x every spin",
    rulesSummary: "Electrified numbers boost Straight & Lightning Cluster payouts up to 500x!",
    backdropKey: "roulette",
    rtpPct: 97.1,
    houseEdgePct: 2.9,
    minStake: 200,
    maxStake: 250000,
    roundDurationSec: 16,
    aiBotsCount: 4,
    maxSeats: 8,
    adscoinPer1000: 18,
    markets: [
      { key: "RED", label: "Red", shortLabel: "Red 1.95x", oddsHint: "1.95x" },
      { key: "BLACK", label: "Black", shortLabel: "Black 1.95x", oddsHint: "1.95x" },
      { key: "LIGHTNING_HIT", label: "Ball Lands on Any Lightning #", shortLabel: "Lightning Hit", oddsHint: "9x - 50x" },
      { key: "DOZEN_1", label: "1st 12", shortLabel: "1-12 (2.9x)", oddsHint: "2.9x" },
      { key: "DOZEN_2", label: "2nd 12", shortLabel: "13-24 (2.9x)", oddsHint: "2.9x" },
      { key: "DOZEN_3", label: "3rd 12", shortLabel: "25-36 (2.9x)", oddsHint: "2.9x" },
      { key: "ZERO", label: "Green Zero (0)", shortLabel: "Zero 30x+", oddsHint: "30.0x+" },
    ],
  },
  {
    key: "AMERICAN_DOUBLE_ZERO",
    name: "Vegas 00 Double-Zero",
    category: "ROULETTE_WHEELS",
    family: "ROULETTE",
    tagline: "Las Vegas Strip 38-pocket classic roulette with Red, Black & 0/00",
    rulesSummary: "38 pockets including Green 0/00. High-speed outside & dozen coverage.",
    backdropKey: "roulette",
    rtpPct: 95.8,
    houseEdgePct: 4.2,
    minStake: 100,
    maxStake: 250000,
    roundDurationSec: 14,
    aiBotsCount: 3,
    maxSeats: 8,
    adscoinPer1000: 15,
    markets: [
      { key: "RED", label: "Red Pockets", shortLabel: "Red 2.0x", oddsHint: "2.0x" },
      { key: "BLACK", label: "Black Pockets", shortLabel: "Black 2.0x", oddsHint: "2.0x" },
      { key: "LOW_1_18", label: "Low (1-18)", shortLabel: "1-18 (2x)", oddsHint: "2.0x" },
      { key: "HIGH_19_36", label: "High (19-36)", shortLabel: "19-36 (2x)", oddsHint: "2.0x" },
      { key: "ZERO", label: "Green 0 / 00", shortLabel: "0/00 18x", oddsHint: "18.0x" },
    ],
  },
  {
    key: "FRENCH_LA_PARTAGE",
    name: "French La Partage VIP",
    category: "ROULETTE_WHEELS",
    family: "ROULETTE",
    tagline: "50% stake refund on Red/Black/Even/Odd whenever Zero (0) lands",
    rulesSummary: "Highest-RTP Roulette: Even-money bets get 50% cashback automatically on Zero.",
    backdropKey: "roulette",
    rtpPct: 98.65,
    houseEdgePct: 1.35,
    minStake: 500,
    maxStake: 500000,
    roundDurationSec: 16,
    aiBotsCount: 3,
    maxSeats: 6,
    adscoinPer1000: 14,
    markets: [
      { key: "RED", label: "Rouge (Red +50% on 0)", shortLabel: "Rouge 2x", oddsHint: "2.0x" },
      { key: "BLACK", label: "Noir (Black +50% on 0)", shortLabel: "Noir 2x", oddsHint: "2.0x" },
      { key: "EVEN", label: "Pair (Even +50% on 0)", shortLabel: "Pair 2x", oddsHint: "2.0x" },
      { key: "ODD", label: "Impair (Odd +50% on 0)", shortLabel: "Impair 2x", oddsHint: "2.0x" },
      { key: "ZERO", label: "Zero Straight", shortLabel: "Zero 36x", oddsHint: "36.0x" },
    ],
  },
  {
    key: "MEGA_MONEY_WHEEL",
    name: "Dream 54 Money Wheel",
    category: "ROULETTE_WHEELS",
    family: "WHEEL",
    tagline: "54-segment live studio wheel with 2x & 7x multiplier re-spins",
    rulesSummary: "Pick segments 1, 2, 5, 10, 20 or 40 Crown for massive instant multipliers.",
    backdropKey: "gameshow",
    rtpPct: 96.6,
    houseEdgePct: 3.4,
    minStake: 100,
    maxStake: 200000,
    roundDurationSec: 14,
    aiBotsCount: 4,
    maxSeats: 8,
    adscoinPer1000: 18,
    markets: [
      { key: "SEG_1", label: "Segment 1 (2x)", shortLabel: "1 (2x)", oddsHint: "2.0x" },
      { key: "SEG_2", label: "Segment 2 (3x)", shortLabel: "2 (3x)", oddsHint: "3.0x" },
      { key: "SEG_5", label: "Segment 5 (6x)", shortLabel: "5 (6x)", oddsHint: "6.0x" },
      { key: "SEG_10", label: "Segment 10 (11x)", shortLabel: "10 (11x)", oddsHint: "11.0x" },
      { key: "SEG_20", label: "Segment 20 (21x)", shortLabel: "20 (21x)", oddsHint: "21.0x" },
      { key: "SEG_40", label: "Crown 40 (41x)", shortLabel: "Crown 41x", oddsHint: "41.0x" },
    ],
  },
  {
    key: "SPIN_WIN_JACKPOT",
    name: "Golden Crown Wheel",
    category: "ROULETTE_WHEELS",
    family: "WHEEL",
    tagline: "High-volatility brass studio wheel with 50x Diamond Crown sector",
    rulesSummary: "Fast 14s studio spins across Bronze, Emerald, Ruby & Diamond Crown sectors.",
    backdropKey: "gameshow",
    rtpPct: 96.4,
    houseEdgePct: 3.6,
    minStake: 100,
    maxStake: 150000,
    roundDurationSec: 13,
    aiBotsCount: 3,
    maxSeats: 8,
    adscoinPer1000: 17,
    markets: [
      { key: "SEG_1", label: "Bronze 2x", shortLabel: "Bronze 2x", oddsHint: "2.0x" },
      { key: "SEG_2", label: "Emerald 3x", shortLabel: "Emerald 3x", oddsHint: "3.0x" },
      { key: "SEG_5", label: "Sapphire 6x", shortLabel: "Sapphire 6x", oddsHint: "6.0x" },
      { key: "SEG_10", label: "Ruby 12x", shortLabel: "Ruby 12x", oddsHint: "12.0x" },
      { key: "SEG_40", label: "Diamond Crown 45x", shortLabel: "Crown 45x", oddsHint: "45.0x" },
    ],
  },
  {
    key: "ROULETTE_RAPID_VIP",
    name: "12-Second Turbo Roulette",
    category: "ROULETTE_WHEELS",
    family: "ROULETTE",
    tagline: "Non-stop 12-second European spins for rapid multiplayer sessions",
    rulesSummary: "Classic European 0-36 rules on a turbo 12-second synchronized clock.",
    backdropKey: "roulette",
    rtpPct: 97.3,
    houseEdgePct: 2.7,
    minStake: 100,
    maxStake: 200000,
    roundDurationSec: 12,
    aiBotsCount: 4,
    maxSeats: 8,
    adscoinPer1000: 15,
    markets: [
      { key: "RED", label: "Red", shortLabel: "Red 2x", oddsHint: "2.0x" },
      { key: "BLACK", label: "Black", shortLabel: "Black 2x", oddsHint: "2.0x" },
      { key: "LOW_1_18", label: "1-18", shortLabel: "1-18 (2x)", oddsHint: "2.0x" },
      { key: "HIGH_19_36", label: "19-36", shortLabel: "19-36 (2x)", oddsHint: "2.0x" },
      { key: "DOZEN_2", label: "Middle Dozen", shortLabel: "13-24 (3x)", oddsHint: "3.0x" },
      { key: "ZERO", label: "Zero (0)", shortLabel: "Zero 36x", oddsHint: "36.0x" },
    ],
  },

  // ======================== 3. DICE & SIC BO (6) ========================
  {
    key: "CRAPS_LAS_VEGAS",
    name: "Las Vegas Craps Table",
    category: "DICE_SICBO",
    family: "DICE_CRAPS",
    tagline: "Dual-dice Vegas pit shooter with Pass Line, Field & Seven-Out",
    rulesSummary: "Roll 7 or 11 wins Pass Line; 2/3/12 wins Field/Craps; Hard Double pays 9x.",
    backdropKey: "sicbo",
    rtpPct: 98.1,
    houseEdgePct: 1.9,
    minStake: 200,
    maxStake: 250000,
    roundDurationSec: 14,
    aiBotsCount: 4,
    maxSeats: 8,
    adscoinPer1000: 16,
    markets: [
      { key: "PASS_HIGH", label: "High / Pass (7, 8, 9, 10, 11)", shortLabel: "Pass 7-11", oddsHint: "1.92x" },
      { key: "LOW_CRAPS", label: "Under 7 (2-6)", shortLabel: "Under 7", oddsHint: "2.35x" },
      { key: "FIELD", label: "Field (2,3,4,9,10,11,12)", shortLabel: "Field", oddsHint: "2.15x" },
      { key: "ANY_DOUBLE", label: "Hard Double (Pair)", shortLabel: "Hard Double", oddsHint: "5.8x" },
      { key: "BOXCARS_12", label: "Boxcars 12 / Snake Eyes 2", shortLabel: "2 or 12 (17x)", oddsHint: "17.0x" },
    ],
  },
  {
    key: "SIC_BO_DELUXE",
    name: "Macau Triple Sic Bo",
    category: "DICE_SICBO",
    family: "SIC_BO",
    tagline: "Glass crystal shaker with three crimson Macau dice & triple odds",
    rulesSummary: "Small (4-10) & Big (11-17) exclude triples. Any Triple pays 30x!",
    backdropKey: "sicbo",
    rtpPct: 97.2,
    houseEdgePct: 2.8,
    minStake: 100,
    maxStake: 300000,
    roundDurationSec: 14,
    aiBotsCount: 4,
    maxSeats: 8,
    adscoinPer1000: 17,
    markets: [
      { key: "SMALL", label: "Small (Sum 4-10)", shortLabel: "Small 2.0x", oddsHint: "2.0x" },
      { key: "BIG", label: "Big (Sum 11-17)", shortLabel: "Big 2.0x", oddsHint: "2.0x" },
      { key: "EVEN_SUM", label: "Even Total", shortLabel: "Even 2.0x", oddsHint: "2.0x" },
      { key: "ODD_SUM", label: "Odd Total", shortLabel: "Odd 2.0x", oddsHint: "2.0x" },
      { key: "DOUBLE_PRESENT", label: "Any Double", shortLabel: "Double 2.5x", oddsHint: "2.5x" },
      { key: "ANY_TRIPLE", label: "Any Triple", shortLabel: "Triple 30x", oddsHint: "30.0x" },
    ],
  },
  {
    key: "LIGHTNING_DICE_LIVE",
    name: "Triple Lightning Dice",
    category: "DICE_SICBO",
    family: "SIC_BO",
    tagline: "Three dice plunge through the crystal tower with random 100x+ lightning sums",
    rulesSummary: "Total sums 3-18 with randomized Lightning Boosts on select totals every round.",
    backdropKey: "sicbo",
    rtpPct: 96.9,
    houseEdgePct: 3.1,
    minStake: 100,
    maxStake: 200000,
    roundDurationSec: 14,
    aiBotsCount: 3,
    maxSeats: 8,
    adscoinPer1000: 18,
    markets: [
      { key: "SMALL", label: "Low Tower (3-10)", shortLabel: "Low 1.98x", oddsHint: "1.98x" },
      { key: "BIG", label: "High Tower (11-18)", shortLabel: "High 1.98x", oddsHint: "1.98x" },
      { key: "EXACT_10_OR_11", label: "Sweet Spot (10 or 11)", shortLabel: "10 or 11 (4.0x)", oddsHint: "4.0x" },
      { key: "ANY_TRIPLE", label: "Lightning Triple", shortLabel: "Triple 32x", oddsHint: "32.0x" },
    ],
  },
  {
    key: "HIGH_DICE_DUEL",
    name: "High-Low Dice Duel",
    category: "DICE_SICBO",
    family: "DICE_DUEL",
    tagline: "Blue Pit vs Gold House dual-dice battle with Tie jackpot",
    rulesSummary: "Back Blue, Gold, or Exact Tie (6x) across twin 6-sided crystal dice.",
    backdropKey: "sicbo",
    rtpPct: 97.6,
    houseEdgePct: 2.4,
    minStake: 100,
    maxStake: 250000,
    roundDurationSec: 12,
    aiBotsCount: 3,
    maxSeats: 6,
    adscoinPer1000: 15,
    markets: [
      { key: "BLUE_WIN", label: "Blue Die Higher", shortLabel: "Blue 2.25x", oddsHint: "2.25x" },
      { key: "GOLD_WIN", label: "Gold Die Higher", shortLabel: "Gold 2.25x", oddsHint: "2.25x" },
      { key: "TIE_DICE", label: "Exact Match Tie", shortLabel: "Tie 5.8x", oddsHint: "5.8x" },
    ],
  },
  {
    key: "FAN_TAN_ROYALE",
    name: "Macau Fan Tan Table",
    category: "DICE_SICBO",
    family: "FAN_TAN",
    tagline: "Traditional Asian porcelain bead table settled in groups of 4",
    rulesSummary: "Random bead pile is divided by 4; pick the final remainder: 1, 2, 3, or 4.",
    backdropKey: "salon",
    rtpPct: 97.4,
    houseEdgePct: 2.6,
    minStake: 100,
    maxStake: 150000,
    roundDurationSec: 14,
    aiBotsCount: 3,
    maxSeats: 8,
    adscoinPer1000: 16,
    markets: [
      { key: "FAN_1", label: "Remainder 1", shortLabel: "Fan 1 (3.85x)", oddsHint: "3.85x" },
      { key: "FAN_2", label: "Remainder 2", shortLabel: "Fan 2 (3.85x)", oddsHint: "3.85x" },
      { key: "FAN_3", label: "Remainder 3", shortLabel: "Fan 3 (3.85x)", oddsHint: "3.85x" },
      { key: "FAN_4", label: "Remainder 4", shortLabel: "Fan 4 (3.85x)", oddsHint: "3.85x" },
      { key: "ODD_FAN", label: "Odd (1 or 3)", shortLabel: "Odd 1.95x", oddsHint: "1.95x" },
      { key: "EVEN_FAN", label: "Even (2 or 4)", shortLabel: "Even 1.95x", oddsHint: "1.95x" },
    ],
  },
  {
    key: "COIN_FLIP_ARENA",
    name: "Royal Mint Coin Flip",
    category: "DICE_SICBO",
    family: "COIN_FLIP",
    tagline: "50/50 high-stakes gold sovereign coin flip with streak double-ups",
    rulesSummary: "Call Gold Crown (Heads) or Silver Shield (Tails) on every live studio toss.",
    backdropKey: "gameshow",
    rtpPct: 98.0,
    houseEdgePct: 2.0,
    minStake: 100,
    maxStake: 400000,
    roundDurationSec: 11,
    aiBotsCount: 4,
    maxSeats: 8,
    adscoinPer1000: 14,
    markets: [
      { key: "HEADS", label: "Gold Crown (Heads)", shortLabel: "Heads 1.96x", oddsHint: "1.96x" },
      { key: "TAILS", label: "Silver Shield (Tails)", shortLabel: "Tails 1.96x", oddsHint: "1.96x" },
    ],
  },

  // ======================== 4. CRASH & RISK ARENAS (7) ========================
  {
    key: "SKY_JET_CRASH",
    name: "Sky Jet Aviator Crash",
    category: "CRASH_RISK",
    family: "CRASH",
    tagline: "Live supersonic jet climbs exponentially — Cash Out live before stall",
    rulesSummary: "Lock stake during countdown, watch jet climb live, and tap Cash Out before crash point!",
    backdropKey: "salon",
    rtpPct: 97.2,
    houseEdgePct: 2.8,
    minStake: 100,
    maxStake: 300000,
    roundDurationSec: 10,
    aiBotsCount: 5,
    maxSeats: 10,
    adscoinPer1000: 16,
    markets: [
      { key: "AUTO_1_5X", label: "Safe Eject 1.50x+", shortLabel: "1.50x", oddsHint: "1.50x" },
      { key: "AUTO_2_0X", label: "Pro Eject 2.00x+", shortLabel: "2.00x", oddsHint: "2.00x" },
      { key: "AUTO_5_0X", label: "Moon Shot 5.00x+", shortLabel: "5.00x", oddsHint: "5.00x" },
      { key: "LIVE_MANUAL", label: "Manual Live Cashout", shortLabel: "Live Eject", oddsHint: "1.01x - 100x" },
    ],
  },
  {
    key: "GOLD_ROCKET_X",
    name: "Gold Rocket Dual Crash",
    category: "CRASH_RISK",
    family: "CRASH",
    tagline: "Orbital bullion rocket with high-altitude 25x+ multiplier surges",
    rulesSummary: "Ride the orbital telemetry curve with target presets or live manual eject.",
    backdropKey: "salon",
    rtpPct: 97.0,
    houseEdgePct: 3.0,
    minStake: 100,
    maxStake: 250000,
    roundDurationSec: 10,
    aiBotsCount: 5,
    maxSeats: 10,
    adscoinPer1000: 16,
    markets: [
      { key: "AUTO_1_5X", label: "Orbit 1.50x", shortLabel: "1.50x", oddsHint: "1.50x" },
      { key: "AUTO_2_0X", label: "Booster 2.00x", shortLabel: "2.00x", oddsHint: "2.00x" },
      { key: "AUTO_5_0X", label: "Hyper 5.00x", shortLabel: "5.00x", oddsHint: "5.00x" },
      { key: "LIVE_MANUAL", label: "Live Pilot Eject", shortLabel: "Manual Live", oddsHint: "1.01x - 100x" },
    ],
  },
  {
    key: "SPACE_LIMBO_LIVE",
    name: "Cosmic Limbo Arena",
    category: "CRASH_RISK",
    family: "CRASH",
    tagline: "Multiplayer instant multiplier shootout up to 100.00x",
    rulesSummary: "Pick your multiplier threshold (1.5x, 2x, 5x, or Live) and beat the target ceiling.",
    backdropKey: "gameshow",
    rtpPct: 97.4,
    houseEdgePct: 2.6,
    minStake: 100,
    maxStake: 200000,
    roundDurationSec: 11,
    aiBotsCount: 4,
    maxSeats: 8,
    adscoinPer1000: 15,
    markets: [
      { key: "AUTO_1_5X", label: "Clear 1.50x", shortLabel: "1.50x", oddsHint: "1.50x" },
      { key: "AUTO_2_0X", label: "Clear 2.00x", shortLabel: "2.00x", oddsHint: "2.00x" },
      { key: "AUTO_5_0X", label: "Clear 5.00x", shortLabel: "5.00x", oddsHint: "5.00x" },
      { key: "LIVE_MANUAL", label: "Live Climb", shortLabel: "Live Eject", oddsHint: "Up to 100x" },
    ],
  },
  {
    key: "VIP_MINES_ROYAL",
    name: "Diamond Vault Mines",
    category: "CRASH_RISK",
    family: "MINES_GRID",
    tagline: "Multiplayer 5x5 vault sweep — back safe zones or deep jewel streaks",
    rulesSummary: "Select risk depth across the 5x5 vault grid; avoid hidden bombs to multiply.",
    backdropKey: "slots",
    rtpPct: 97.5,
    houseEdgePct: 2.5,
    minStake: 100,
    maxStake: 200000,
    roundDurationSec: 13,
    aiBotsCount: 4,
    maxSeats: 8,
    adscoinPer1000: 16,
    markets: [
      { key: "SAFE_2_GEMS", label: "2 Safe Jewels", shortLabel: "2 Gems (1.45x)", oddsHint: "1.45x" },
      { key: "MED_4_GEMS", label: "4 Safe Jewels", shortLabel: "4 Gems (2.40x)", oddsHint: "2.40x" },
      { key: "DEEP_7_GEMS", label: "7 Safe Vault Run", shortLabel: "7 Gems (5.80x)", oddsHint: "5.80x" },
    ],
  },
  {
    key: "CASCADE_PLINKO_PRO",
    name: "High-Roller Plinko",
    category: "CRASH_RISK",
    family: "PLINKO_BUCKETS",
    tagline: "Multi-ball emerald peg drop aiming for outer 16x & 26x slots",
    rulesSummary: "Choose low steady center or outer high-risk wings before the multi-ball release.",
    backdropKey: "gameshow",
    rtpPct: 97.3,
    houseEdgePct: 2.7,
    minStake: 100,
    maxStake: 200000,
    roundDurationSec: 12,
    aiBotsCount: 4,
    maxSeats: 8,
    adscoinPer1000: 16,
    markets: [
      { key: "CENTER_STEADY", label: "Center Buckets", shortLabel: "Center 1.4x", oddsHint: "1.4x - 2.2x" },
      { key: "MID_WINGS", label: "Flank Slots (3x-5x)", shortLabel: "Flanks 4.2x", oddsHint: "4.2x" },
      { key: "EDGE_JACKPOT", label: "Outer Edge (16x)", shortLabel: "Edge 16x", oddsHint: "16.0x" },
    ],
  },
  {
    key: "TOWER_CLIMB_CASINO",
    name: "Dragon Tower Climb",
    category: "CRASH_RISK",
    family: "TOWER_CLIMB",
    tagline: "Ascend up to 8 guarded dragon floors for escalating multipliers",
    rulesSummary: "Choose target altitude floor (Floor 2, 4, or 6) before the tower reveal.",
    backdropKey: "salon",
    rtpPct: 97.1,
    houseEdgePct: 2.9,
    minStake: 100,
    maxStake: 150000,
    roundDurationSec: 13,
    aiBotsCount: 3,
    maxSeats: 6,
    adscoinPer1000: 16,
    markets: [
      { key: "FLOOR_2", label: "Reach Floor 2", shortLabel: "Floor 2 (1.85x)", oddsHint: "1.85x" },
      { key: "FLOOR_4", label: "Reach Floor 4", shortLabel: "Floor 4 (3.90x)", oddsHint: "3.90x" },
      { key: "FLOOR_6", label: "Summon Summit 6", shortLabel: "Floor 6 (9.50x)", oddsHint: "9.50x" },
    ],
  },
  {
    key: "KENO_BALL_80",
    name: "Royal 80-Ball Keno",
    category: "CRASH_RISK",
    family: "KENO",
    tagline: "20 golden numbered spheres drawn live from the 80-ball blower",
    rulesSummary: "Back High/Low ball sums, Odd/Even dominance, or Lucky Zone clusters.",
    backdropKey: "gameshow",
    rtpPct: 96.8,
    houseEdgePct: 3.2,
    minStake: 100,
    maxStake: 150000,
    roundDurationSec: 15,
    aiBotsCount: 4,
    maxSeats: 10,
    adscoinPer1000: 17,
    markets: [
      { key: "SUM_HIGH", label: "20-Ball Sum >= 811", shortLabel: "Sum High 1.95x", oddsHint: "1.95x" },
      { key: "SUM_LOW", label: "20-Ball Sum <= 810", shortLabel: "Sum Low 1.95x", oddsHint: "1.95x" },
      { key: "MORE_ODD", label: "Majority Odd Balls", shortLabel: "More Odd 2.1x", oddsHint: "2.1x" },
      { key: "LUCKY_FIRST_BALL_80", label: "Top Range 61-80 First", shortLabel: "Top Zone 3.8x", oddsHint: "3.8x" },
    ],
  },

  // ======================== 5. SLOTS, BINGO & GAME SHOWS (8) ========================
  {
    key: "PHARAOH_GOLD_SLOTS",
    name: "Pharaoh's Tomb 5x3 Slots",
    category: "SLOTS_SHOWS",
    family: "SLOT_5X3",
    tagline: "Shared 5-reel ancient gold cabinet with synchronized multiplayer spins",
    rulesSummary: "Match 3, 4, or 5 crowns, diamonds & rubies on center paylines up to 45x.",
    backdropKey: "slots",
    rtpPct: 96.5,
    houseEdgePct: 3.5,
    minStake: 100,
    maxStake: 200000,
    roundDurationSec: 12,
    aiBotsCount: 4,
    maxSeats: 8,
    adscoinPer1000: 18,
    markets: [
      { key: "SPIN_LINES", label: "25-Payline Spin", shortLabel: "Spin 25 Lines", oddsHint: "1.2x - 45x" },
      { key: "BONUS_SCATTER", label: "2+ Crown Scatters", shortLabel: "Scatter 4.5x", oddsHint: "4.5x" },
    ],
  },
  {
    key: "OLYMPUS_THUNDER_SLOTS",
    name: "Gates of Thunder Slots",
    category: "SLOTS_SHOWS",
    family: "SLOT_5X3",
    tagline: "Electrified 5x3 jewel reels with Zeus random multiplier bolts",
    rulesSummary: "Cascading 5-reel wins boosted by random 2x-10x lightning orbs.",
    backdropKey: "slots",
    rtpPct: 96.7,
    houseEdgePct: 3.3,
    minStake: 100,
    maxStake: 250000,
    roundDurationSec: 12,
    aiBotsCount: 4,
    maxSeats: 8,
    adscoinPer1000: 18,
    markets: [
      { key: "SPIN_LINES", label: "Thunder Reels Spin", shortLabel: "Spin Reels", oddsHint: "1.2x - 50x" },
      { key: "BONUS_SCATTER", label: "Lightning Orb Hit", shortLabel: "Orb Hit 4.8x", oddsHint: "4.8x" },
    ],
  },
  {
    key: "DIAMOND_HEIST_SLOTS",
    name: "Velvet Vault Jackpot",
    category: "SLOTS_SHOWS",
    family: "SLOT_5X3",
    tagline: "Luxury brushed-brass 5-reel heist slot with sapphire & bullion combos",
    rulesSummary: "Crack the vault on center & diagonal paylines or hit double scatter jewels.",
    backdropKey: "slots",
    rtpPct: 96.4,
    houseEdgePct: 3.6,
    minStake: 200,
    maxStake: 300000,
    roundDurationSec: 13,
    aiBotsCount: 4,
    maxSeats: 8,
    adscoinPer1000: 18,
    markets: [
      { key: "SPIN_LINES", label: "Vault Spin", shortLabel: "Vault Spin", oddsHint: "1.2x - 45x" },
      { key: "BONUS_SCATTER", label: "Safe Scatter", shortLabel: "Scatter 4.5x", oddsHint: "4.5x" },
    ],
  },
  {
    key: "SAFARI_KINGS_SLOTS",
    name: "Savannah Crown Megaways",
    category: "SLOTS_SHOWS",
    family: "SLOT_5X3",
    tagline: "Golden savannah progressive reels with live table leaderboard",
    rulesSummary: "Spin with table players simultaneously and share scatter bonus hits.",
    backdropKey: "slots",
    rtpPct: 96.6,
    houseEdgePct: 3.4,
    minStake: 100,
    maxStake: 200000,
    roundDurationSec: 12,
    aiBotsCount: 4,
    maxSeats: 8,
    adscoinPer1000: 18,
    markets: [
      { key: "SPIN_LINES", label: "Megaways Spin", shortLabel: "Spin Reels", oddsHint: "1.2x - 45x" },
      { key: "BONUS_SCATTER", label: "Golden Crown Scatter", shortLabel: "Scatter 4.5x", oddsHint: "4.5x" },
    ],
  },
  {
    key: "CRAZY_BONUS_SHOW",
    name: "Crazy Bonus Studio Show",
    category: "SLOTS_SHOWS",
    family: "GAME_SHOW",
    tagline: "Live broadcast wheel with 4 interactive studio bonus rounds",
    rulesSummary: "Bet numbers 1, 2, 5, 10 or Coin Flip / Cash Hunt / Crazy Time bonus sectors!",
    backdropKey: "gameshow",
    rtpPct: 96.8,
    houseEdgePct: 3.2,
    minStake: 100,
    maxStake: 250000,
    roundDurationSec: 15,
    aiBotsCount: 5,
    maxSeats: 10,
    adscoinPer1000: 20,
    markets: [
      { key: "NUM_1", label: "Number 1 (2x)", shortLabel: "1 (2x)", oddsHint: "2.0x" },
      { key: "NUM_2", label: "Number 2 (3x)", shortLabel: "2 (3x)", oddsHint: "3.0x" },
      { key: "NUM_5", label: "Number 5 (6x)", shortLabel: "5 (6x)", oddsHint: "6.0x" },
      { key: "BONUS_COIN", label: "Coin Flip Bonus", shortLabel: "Coin Flip 9x", oddsHint: "9.0x" },
      { key: "BONUS_CRAZY", label: "Grand Bonus Vault", shortLabel: "Grand 25x", oddsHint: "25.0x" },
    ],
  },
  {
    key: "DEAL_VAULT_SHOW",
    name: "Banker's Golden Briefcase",
    category: "SLOTS_SHOWS",
    family: "GAME_SHOW",
    tagline: "High-tension TV briefcase reveal — back Low, Mid, or Banker Gold Vault",
    rulesSummary: "Studio banker opens the winning briefcase tier each round up to 25x!",
    backdropKey: "gameshow",
    rtpPct: 96.9,
    houseEdgePct: 3.1,
    minStake: 200,
    maxStake: 250000,
    roundDurationSec: 14,
    aiBotsCount: 4,
    maxSeats: 8,
    adscoinPer1000: 18,
    markets: [
      { key: "NUM_1", label: "Silver Case (2x)", shortLabel: "Silver 2x", oddsHint: "2.0x" },
      { key: "NUM_2", label: "Emerald Case (3x)", shortLabel: "Emerald 3x", oddsHint: "3.0x" },
      { key: "NUM_5", label: "Ruby Case (6x)", shortLabel: "Ruby 6x", oddsHint: "6.0x" },
      { key: "BONUS_COIN", label: "Banker Offer (9x)", shortLabel: "Offer 9x", oddsHint: "9.0x" },
      { key: "BONUS_CRAZY", label: "Gold Vault (25x)", shortLabel: "Vault 25x", oddsHint: "25.0x" },
    ],
  },
  {
    key: "MEGA_BINGO_75",
    name: "Live 75-Ball Bingo Hall",
    category: "SLOTS_SHOWS",
    family: "BINGO",
    tagline: "Synchronized 75-ball bingo cage calling B-I-N-G-O columns live",
    rulesSummary: "Back which B-I-N-G-O letter dominates the 15-ball studio call or Lucky Star 75.",
    backdropKey: "gameshow",
    rtpPct: 96.9,
    houseEdgePct: 3.1,
    minStake: 100,
    maxStake: 150000,
    roundDurationSec: 15,
    aiBotsCount: 5,
    maxSeats: 10,
    adscoinPer1000: 17,
    markets: [
      { key: "COL_B", label: "B (1-15) Majority", shortLabel: "B (1-15)", oddsHint: "4.2x" },
      { key: "COL_I", label: "I (16-30) Majority", shortLabel: "I (16-30)", oddsHint: "4.2x" },
      { key: "COL_N", label: "N (31-45) Majority", shortLabel: "N (31-45)", oddsHint: "4.2x" },
      { key: "LOW_1_37", label: "Low Cage (1-37)", shortLabel: "Low 1.96x", oddsHint: "1.96x" },
      { key: "HIGH_38_75", label: "High Cage (38-75)", shortLabel: "High 1.96x", oddsHint: "1.96x" },
    ],
  },
  {
    key: "HI_LO_CARD_SHOW",
    name: "Studio Hi-Lo Card Streak",
    category: "SLOTS_SHOWS",
    family: "HI_LO_STUDIO",
    tagline: "Live studio deck flip — predict Higher, Lower, or Same Suit color",
    rulesSummary: "Predict next dealt card relative to the table anchor card!",
    backdropKey: "blackjack",
    rtpPct: 97.8,
    houseEdgePct: 2.2,
    minStake: 100,
    maxStake: 250000,
    roundDurationSec: 12,
    aiBotsCount: 4,
    maxSeats: 8,
    adscoinPer1000: 15,
    markets: [
      { key: "HIGHER", label: "Higher Card", shortLabel: "Higher", oddsHint: "1.65x - 3.8x" },
      { key: "LOWER", label: "Lower Card", shortLabel: "Lower", oddsHint: "1.65x - 3.8x" },
      { key: "RED_SUIT", label: "Red Card (♥/♦)", shortLabel: "Red 1.96x", oddsHint: "1.96x" },
      { key: "BLACK_SUIT", label: "Black Card (♠/♣)", shortLabel: "Black 1.96x", oddsHint: "1.96x" },
    ],
  },
];

// Pruned 29 legacy games; keep 7 flagship live/table/crash games paired with the 12 new provably fair slots
export const KEPT_LIVE_GAME_KEYS = new Set([
  "BLACKJACK_VIP",
  "BACCARAT_SQUEEZE",
  "EUROPEAN_ROULETTE",
  "SIC_BO_DELUXE",
  "SKY_JET_CRASH",
  "VIP_MINES_ROYAL",
  "CASCADE_PLINKO_PRO",
]);

CASINO_GAMES.splice(0, CASINO_GAMES.length, ...CASINO_GAMES.filter((g) => KEPT_LIVE_GAME_KEYS.has(g.key)));

export const CASINO_GAMES_MAP = Object.fromEntries(CASINO_GAMES.map((g) => [g.key, g]));

export function prepareRoundStartState(game, seed) {
  const rng = makeSeededRng(seed);
  if (game.family === "BLACKJACK") {
    const deck = drawShuffledDeck(rng);
    const dealerCards = [deck.pop(), deck.pop()];
    const playerBaseCards = [deck.pop(), deck.pop()];
    return {
      deck,
      dealerCards,
      playerBaseCards,
      playerHandsByUser: {},
    };
  }
  if (game.family === "HI_LO_STUDIO") {
    const deck = drawShuffledDeck(rng);
    const anchorCard = deck.pop();
    return { anchorCard, nextCardPreviewSeed: seed };
  }
  if (game.family === "CRASH") {
    // Fair inverse crash distribution with configurable house edge
    const raw = rng();
    const edgeFactor = Math.max(0.92, Math.min(0.99, (game.rtpPct || 97) / 100));
    const crashPoint = raw < 0.035 ? 1.0 : Number(Math.max(1.05, Math.min(85, edgeFactor / (1 - raw))).toFixed(2));
    return { hiddenCrashPoint: crashPoint };
  }
  return {};
}

function applyCasinoOddsOverrides(evaluations, activeBets, decisionControl) {
  const overrides = decisionControl?.marketOddsOverrides;
  if (!overrides || typeof overrides !== "object") return evaluations;
  const betMap = new Map(activeBets.map((b) => [b.id, b]));
  return evaluations.map((ev) => {
    if (!ev.won) return ev;
    const bet = betMap.get(ev.betId);
    if (!bet) return ev;
    const customMult = Number(overrides[bet.marketKey]);
    if (Number.isFinite(customMult) && customMult >= 1.01) {
      return { ...ev, multiplier: Number(Math.min(500, customMult).toFixed(2)) };
    }
    return ev;
  });
}

function chooseLiabilityTargetMarket(game, activeBets, preferLowLiability) {
  const humanBets = (activeBets || []).filter((b) => !b.isAi);
  const pool = humanBets.length > 0 ? humanBets : activeBets || [];
  const marketTotals = new Map((game.markets || []).map((m) => [m.key, 0]));
  for (const b of pool) {
    marketTotals.set(b.marketKey, (marketTotals.get(b.marketKey) || 0) + Number(b.stake || 0));
  }
  const sorted = [...marketTotals.entries()].sort((a, b) =>
    preferLowLiability ? a[1] - b[1] : b[1] - a[1]
  );
  return sorted[0]?.[0] || null;
}

function resolveCasinoRoundCore({ game, config, seed, activeBets = [], preState = {} }) {
  const rng = makeSeededRng(`${seed}:settle`);
  const edgeMult = Math.max(0.9, Math.min(1.02, (Number(config?.rtpPct ?? game.rtpPct) || 97) / 97.2));

  let outcome = { summary: "Settled" };
  const evaluations = [];

  if (game.family === "BLACKJACK") {
    const deck = [...(preState.deck || drawShuffledDeck(rng))];
    const dealerCards = [...(preState.dealerCards || [deck.pop(), deck.pop()])];
    while (handTotalBJ(dealerCards) < 17 && deck.length > 0) {
      dealerCards.push(deck.pop());
    }
    const dealerTotal = handTotalBJ(dealerCards);
    const dealerBust = dealerTotal > 21;
    const basePlayerCards = preState.playerBaseCards || [deck.pop(), deck.pop()];
    const basePlayerTotal = handTotalBJ(basePlayerCards);
    const baseIsPair = basePlayerCards[0].rank === basePlayerCards[1].rank;

    outcome = {
      type: "BLACKJACK",
      dealerCards,
      dealerTotal,
      dealerBust,
      basePlayerCards,
      basePlayerTotal,
      baseIsPair,
      summary: `Dealer ${dealerBust ? "BUST (" + dealerTotal + ")" : dealerTotal} vs Table ${basePlayerTotal}`,
    };

    for (const bet of activeBets) {
      let mult = 0;
      const customHand = preState.playerHandsByUser?.[bet.userId];
      const cards = customHand?.cards || basePlayerCards;
      const pTotal = handTotalBJ(cards);
      const betStakeMult = customHand?.doubled ? 2 : 1;

      if (bet.marketKey === "MAIN_HAND") {
        if (pTotal > 21) {
          mult = 0;
        } else if (cards.length === 2 && pTotal === 21 && dealerTotal !== 21) {
          mult = Number((2.5 * edgeMult).toFixed(2));
        } else if (dealerBust || pTotal > dealerTotal) {
          mult = Number((2.0 * edgeMult * betStakeMult).toFixed(2));
        } else if (pTotal === dealerTotal) {
          mult = 1.0 * betStakeMult; // Push refund
        }
      } else if (bet.marketKey === "PERFECT_PAIR") {
        if (cards[0].rank === cards[1].rank) {
          mult = cards[0].suit === cards[1].suit ? 18.0 : 11.0;
        }
      } else if (bet.marketKey === "DEALER_BUST") {
        if (dealerBust) mult = Number((3.2 * edgeMult).toFixed(2));
      }
      evaluations.push({ betId: bet.id, won: mult > 0, multiplier: mult });
    }
  } else if (game.family === "BACCARAT") {
    const deck = drawShuffledDeck(rng);
    const playerCards = [deck.pop(), deck.pop()];
    const bankerCards = [deck.pop(), deck.pop()];
    let pVal = (cardValueBaccarat(playerCards[0].rank) + cardValueBaccarat(playerCards[1].rank)) % 10;
    let bVal = (cardValueBaccarat(bankerCards[0].rank) + cardValueBaccarat(bankerCards[1].rank)) % 10;
    if (pVal < 8 && bVal < 8) {
      let pThird = null;
      if (pVal <= 5) {
        const c3 = deck.pop();
        playerCards.push(c3);
        pThird = cardValueBaccarat(c3.rank);
        pVal = (pVal + pThird) % 10;
      }
      if (pThird === null) {
        if (bVal <= 5) {
          const c3 = deck.pop();
          bankerCards.push(c3);
          bVal = (bVal + cardValueBaccarat(c3.rank)) % 10;
        }
      } else if (
        bVal <= 2 ||
        (bVal === 3 && pThird !== 8) ||
        (bVal === 4 && pThird >= 2 && pThird <= 7) ||
        (bVal === 5 && pThird >= 4 && pThird <= 7) ||
        (bVal === 6 && (pThird === 6 || pThird === 7))
      ) {
        const c3 = deck.pop();
        bankerCards.push(c3);
        bVal = (bVal + cardValueBaccarat(c3.rank)) % 10;
      }
    }
    const winner = pVal > bVal ? "PLAYER" : bVal > pVal ? "BANKER" : "TIE";
    const anyPair =
      playerCards[0].rank === playerCards[1].rank || bankerCards[0].rank === bankerCards[1].rank;

    outcome = {
      type: "BACCARAT",
      playerCards,
      bankerCards,
      playerScore: pVal,
      bankerScore: bVal,
      winner,
      anyPair,
      summary: `${winner} (${pVal} vs ${bVal})`,
    };

    for (const bet of activeBets) {
      let mult = 0;
      if (bet.marketKey === "PLAYER") mult = winner === "PLAYER" ? 2.0 : winner === "TIE" ? 1.0 : 0;
      if (bet.marketKey === "BANKER") mult = winner === "BANKER" ? 1.95 : winner === "TIE" ? 1.0 : 0;
      if (bet.marketKey === "TIE" && winner === "TIE") mult = 8.0;
      if (bet.marketKey === "PAIR" && anyPair) mult = 11.0;
      evaluations.push({ betId: bet.id, won: mult > 0, multiplier: mult });
    }
  } else if (game.family === "POKER_3") {
    const deck = drawShuffledDeck(rng);
    const playerCards = [deck.pop(), deck.pop(), deck.pop()];
    const dealerCards = [deck.pop(), deck.pop(), deck.pop()];
    const pEval = evaluateThreeCardRank(playerCards);
    const dEval = evaluateThreeCardRank(dealerCards);
    const dealerQualifies = dEval.tier >= 2 || rankStrength(dealerCards[0].rank) >= 12 || rankStrength(dealerCards[1].rank) >= 12 || rankStrength(dealerCards[2].rank) >= 12;
    const playerBeatsDealer = pEval.score > dEval.score;

    outcome = {
      type: "POKER_3",
      playerCards,
      dealerCards,
      playerRank: pEval.label,
      dealerRank: dEval.label,
      dealerQualifies,
      winner: playerBeatsDealer ? "PLAYER" : pEval.score === dEval.score ? "TIE" : "DEALER",
      summary: `${pEval.label} vs ${dEval.label}`,
    };

    for (const bet of activeBets) {
      let mult = 0;
      if (bet.marketKey === "ANTE_WIN") {
        if (playerBeatsDealer) mult = Number((1.98 * edgeMult).toFixed(2));
        else if (pEval.score === dEval.score) mult = 1.0;
      } else if (bet.marketKey === "PAIR_PLUS") {
        if (pEval.tier === 6) mult = 40;
        else if (pEval.tier === 5) mult = 25;
        else if (pEval.tier === 4) mult = 6;
        else if (pEval.tier === 3) mult = 3.5;
        else if (pEval.tier === 2) mult = 2.0;
      } else if (bet.marketKey === "DEALER_QUALIFY" && !playerBeatsDealer) {
        mult = 1.94;
      }
      evaluations.push({ betId: bet.id, won: mult > 0, multiplier: mult });
    }
  } else if (game.family === "POKER_5" || game.family === "HOLDEM") {
    const deck = drawShuffledDeck(rng);
    const communityCards = game.family === "HOLDEM" ? [deck.pop(), deck.pop(), deck.pop(), deck.pop(), deck.pop()] : [];
    const pHole = game.family === "HOLDEM" ? [deck.pop(), deck.pop()] : [deck.pop(), deck.pop(), deck.pop(), deck.pop(), deck.pop()];
    const dHole = game.family === "HOLDEM" ? [deck.pop(), deck.pop()] : [deck.pop(), deck.pop(), deck.pop(), deck.pop(), deck.pop()];
    const pEval = evaluateHoldem5([...pHole, ...communityCards]);
    const dEval = evaluateHoldem5([...dHole, ...communityCards]);
    const winner = pEval.score > dEval.score ? "PLAYER" : pEval.score < dEval.score ? "DEALER" : "TIE";

    outcome = {
      type: "HOLDEM",
      playerCards: pHole,
      dealerCards: dHole,
      communityCards,
      playerRank: pEval.label,
      dealerRank: dEval.label,
      winner,
      summary: `${pEval.label} vs ${dEval.label}`,
    };

    for (const bet of activeBets) {
      let mult = 0;
      if (bet.marketKey === "PLAYER_WIN" || bet.marketKey === "PLAYER_HOLDEM") {
        if (winner === "PLAYER") mult = pEval.tier >= 5 ? Number((pEval.tier * 0.85).toFixed(2)) : 2.0;
        else if (winner === "TIE") mult = 1.0;
      } else if (bet.marketKey === "BONUS_PAIR_PLUS" || bet.marketKey === "AA_BONUS") {
        if (pEval.tier >= 4) mult = 6.5;
        else if (pEval.tier === 3) mult = 3.2;
      } else if (bet.marketKey === "DEALER_WIN" || bet.marketKey === "SPLIT_OR_DEALER") {
        if (winner === "DEALER") mult = 1.95;
      }
      evaluations.push({ betId: bet.id, won: mult > 0, multiplier: mult });
    }
  } else if (game.family === "DRAGON_TIGER") {
    const deck = drawShuffledDeck(rng);
    const dragonCard = deck.pop();
    const tigerCard = deck.pop();
    const dStr = rankStrength(dragonCard.rank);
    const tStr = rankStrength(tigerCard.rank);
    const winner = dStr > tStr ? "DRAGON" : tStr > dStr ? "TIGER" : "TIE";
    const suitedTie = winner === "TIE" && dragonCard.suit === tigerCard.suit;

    outcome = {
      type: "DRAGON_TIGER",
      dragonCard,
      tigerCard,
      winner,
      suitedTie,
      summary: `${dragonCard.label} vs ${tigerCard.label} -> ${winner}`,
    };

    for (const bet of activeBets) {
      let mult = 0;
      if (bet.marketKey === "DRAGON") mult = winner === "DRAGON" ? 2.0 : winner === "TIE" ? 0.5 : 0;
      if (bet.marketKey === "TIGER") mult = winner === "TIGER" ? 2.0 : winner === "TIE" ? 0.5 : 0;
      if (bet.marketKey === "TIE" && winner === "TIE") mult = 11.0;
      if (bet.marketKey === "SUITED_TIE" && suitedTie) mult = 50.0;
      evaluations.push({ betId: bet.id, won: mult > 0, multiplier: mult });
    }
  } else if (game.family === "ANDAR_BAHAR") {
    const deck = drawShuffledDeck(rng);
    const joker = deck.pop();
    const dealt = [];
    let side = "ANDAR";
    let matchedSide = "ANDAR";
    while (deck.length > 0) {
      const card = deck.pop();
      dealt.push({ ...card, side });
      if (card.rank === joker.rank) {
        matchedSide = side;
        break;
      }
      side = side === "ANDAR" ? "BAHAR" : "ANDAR";
    }
    outcome = {
      type: "ANDAR_BAHAR",
      jokerCard: joker,
      cardsDealtCount: dealt.length,
      tailCards: dealt.slice(-6),
      winner: matchedSide,
      summary: `Joker ${joker.label} matched on ${matchedSide} (${dealt.length} cards)`,
    };
    for (const bet of activeBets) {
      let mult = 0;
      if (bet.marketKey === "ANDAR" && matchedSide === "ANDAR") mult = 1.92;
      if (bet.marketKey === "BAHAR" && matchedSide === "BAHAR") mult = 1.98;
      if (bet.marketKey === "FAST_MATCH" && dealt.length <= 10) mult = 2.6;
      evaluations.push({ betId: bet.id, won: mult > 0, multiplier: mult });
    }
  } else if (game.family === "ROULETTE" || game.family === "LIGHTNING_ROULETTE") {
    const hasDoubleZero = game.key === "AMERICAN_DOUBLE_ZERO";
    const totalPockets = hasDoubleZero ? 38 : 37;
    const rawPocket = Math.floor(rng() * totalPockets);
    const pocket = rawPocket === 37 ? "00" : rawPocket;
    const numVal = pocket === "00" ? 0 : Number(pocket);
    const color = pocket === 0 || pocket === "00" ? "GREEN" : ROULETTE_RED_NUMBERS.has(numVal) ? "RED" : "BLACK";

    let lightningNumbers = [];
    if (game.family === "LIGHTNING_ROULETTE") {
      const count = 2 + Math.floor(rng() * 3);
      const multChoices = [50, 100, 150, 200, 300, 500];
      const used = new Set();
      while (lightningNumbers.length < count) {
        const n = Math.floor(rng() * 37);
        if (!used.has(n)) {
          used.add(n);
          lightningNumbers.push({
            number: n,
            multiplier: multChoices[Math.floor(rng() * multChoices.length)],
          });
        }
      }
    }

    const hitLightning = lightningNumbers.find((l) => l.number === numVal);
    outcome = {
      type: "ROULETTE",
      pocket: String(pocket),
      number: numVal,
      color,
      lightningNumbers,
      hitLightning: hitLightning || null,
      summary: `${pocket} ${color}${hitLightning ? ` ⚡ ${hitLightning.multiplier}x` : ""}`,
    };

    const isLaPartage = game.key === "FRENCH_LA_PARTAGE";
    for (const bet of activeBets) {
      let mult = 0;
      const isZero = pocket === 0 || pocket === "00";
      if (bet.marketKey === "RED") mult = color === "RED" ? 2.0 : isZero && isLaPartage ? 0.5 : 0;
      if (bet.marketKey === "BLACK") mult = color === "BLACK" ? 2.0 : isZero && isLaPartage ? 0.5 : 0;
      if (bet.marketKey === "EVEN") mult = !isZero && numVal % 2 === 0 ? 2.0 : isZero && isLaPartage ? 0.5 : 0;
      if (bet.marketKey === "ODD") mult = !isZero && numVal % 2 === 1 ? 2.0 : isZero && isLaPartage ? 0.5 : 0;
      if (bet.marketKey === "LOW_1_18") mult = numVal >= 1 && numVal <= 18 ? 2.0 : 0;
      if (bet.marketKey === "HIGH_19_36") mult = numVal >= 19 && numVal <= 36 ? 2.0 : 0;
      if (bet.marketKey === "DOZEN_1") mult = numVal >= 1 && numVal <= 12 ? 3.0 : 0;
      if (bet.marketKey === "DOZEN_2") mult = numVal >= 13 && numVal <= 24 ? 3.0 : 0;
      if (bet.marketKey === "DOZEN_3") mult = numVal >= 25 && numVal <= 36 ? 3.0 : 0;
      if (bet.marketKey === "ZERO" && isZero) {
        mult = hitLightning ? hitLightning.multiplier : hasDoubleZero ? 18.0 : 36.0;
      }
      if (bet.marketKey === "LIGHTNING_HIT" && hitLightning) {
        mult = Number(Math.min(60, Math.max(9, hitLightning.multiplier / 10)).toFixed(1));
      }
      evaluations.push({ betId: bet.id, won: mult > 0, multiplier: mult });
    }
  } else if (game.family === "WHEEL") {
    const wheelPool = [
      "SEG_1", "SEG_1", "SEG_1", "SEG_1", "SEG_1", "SEG_1", "SEG_1", "SEG_1",
      "SEG_2", "SEG_2", "SEG_2", "SEG_2", "SEG_2", "SEG_2",
      "SEG_5", "SEG_5", "SEG_5",
      "SEG_10", "SEG_10",
      "SEG_20",
      "SEG_40",
    ];
    const landed = wheelPool[Math.floor(rng() * wheelPool.length)];
    const multMap = {
      SEG_1: 2.0,
      SEG_2: 3.0,
      SEG_5: 6.0,
      SEG_10: 11.5,
      SEG_20: 21.0,
      SEG_40: game.key === "SPIN_WIN_JACKPOT" ? 45.0 : 41.0,
    };
    outcome = {
      type: "WHEEL",
      sector: landed,
      sectorLabel: landed.replace("SEG_", "") + " Crown",
      multiplierAwarded: multMap[landed] || 2.0,
      summary: `Wheel hit ${landed.replace("SEG_", "")} (${multMap[landed]}x)`,
    };
    for (const bet of activeBets) {
      const won = bet.marketKey === landed;
      evaluations.push({ betId: bet.id, won, multiplier: won ? multMap[landed] : 0 });
    }
  } else if (game.family === "DICE_CRAPS") {
    const d1 = 1 + Math.floor(rng() * 6);
    const d2 = 1 + Math.floor(rng() * 6);
    const sum = d1 + d2;
    const isDouble = d1 === d2;
    outcome = {
      type: "DICE",
      dice: [d1, d2],
      sum,
      isDouble,
      summary: `Dice [${d1} + ${d2}] = ${sum}${isDouble ? " (HARD)" : ""}`,
    };
    for (const bet of activeBets) {
      let mult = 0;
      if (bet.marketKey === "PASS_HIGH" && sum >= 7 && sum <= 11) mult = 1.92;
      if (bet.marketKey === "LOW_CRAPS" && sum >= 2 && sum <= 6) mult = 2.35;
      if (bet.marketKey === "FIELD" && [2, 3, 4, 9, 10, 11, 12].includes(sum)) mult = sum === 2 || sum === 12 ? 3.0 : 2.15;
      if (bet.marketKey === "ANY_DOUBLE" && isDouble) mult = 5.8;
      if (bet.marketKey === "BOXCARS_12" && (sum === 2 || sum === 12)) mult = 17.0;
      evaluations.push({ betId: bet.id, won: mult > 0, multiplier: mult });
    }
  } else if (game.family === "SIC_BO") {
    const dice = [1 + Math.floor(rng() * 6), 1 + Math.floor(rng() * 6), 1 + Math.floor(rng() * 6)];
    const sum = dice[0] + dice[1] + dice[2];
    const isTriple = dice[0] === dice[1] && dice[1] === dice[2];
    const hasDouble = dice[0] === dice[1] || dice[1] === dice[2] || dice[0] === dice[2];
    outcome = {
      type: "DICE",
      dice,
      sum,
      isTriple,
      hasDouble,
      summary: `[${dice.join(" · ")}] Total ${sum}${isTriple ? " TRIPLE!" : ""}`,
    };
    for (const bet of activeBets) {
      let mult = 0;
      if (bet.marketKey === "SMALL" && !isTriple && sum >= 4 && sum <= 10) mult = 2.0;
      if (bet.marketKey === "BIG" && !isTriple && sum >= 11 && sum <= 17) mult = 2.0;
      if (bet.marketKey === "EVEN_SUM" && !isTriple && sum % 2 === 0) mult = 2.0;
      if (bet.marketKey === "ODD_SUM" && !isTriple && sum % 2 === 1) mult = 2.0;
      if (bet.marketKey === "DOUBLE_PRESENT" && hasDouble) mult = 2.5;
      if (bet.marketKey === "EXACT_10_OR_11" && (sum === 10 || sum === 11)) mult = 4.0;
      if (bet.marketKey === "ANY_TRIPLE" && isTriple) mult = 30.0;
      evaluations.push({ betId: bet.id, won: mult > 0, multiplier: mult });
    }
  } else if (game.family === "DICE_DUEL") {
    const blue = 1 + Math.floor(rng() * 6);
    const gold = 1 + Math.floor(rng() * 6);
    const winner = blue > gold ? "BLUE_WIN" : gold > blue ? "GOLD_WIN" : "TIE_DICE";
    outcome = {
      type: "DICE",
      dice: [blue, gold],
      blue,
      gold,
      winner,
      summary: `Blue ${blue} vs Gold ${gold}`,
    };
    for (const bet of activeBets) {
      let mult = 0;
      if (bet.marketKey === winner) mult = winner === "TIE_DICE" ? 5.8 : 2.25;
      evaluations.push({ betId: bet.id, won: mult > 0, multiplier: mult });
    }
  } else if (game.family === "FAN_TAN") {
    const beads = 18 + Math.floor(rng() * 44);
    const rem = beads % 4 === 0 ? 4 : beads % 4;
    outcome = {
      type: "FAN_TAN",
      beads,
      remainder: rem,
      summary: `${beads} Beads -> Fan Tan ${rem}`,
    };
    for (const bet of activeBets) {
      let mult = 0;
      if (bet.marketKey === `FAN_${rem}`) mult = 3.85;
      if (bet.marketKey === "ODD_FAN" && (rem === 1 || rem === 3)) mult = 1.95;
      if (bet.marketKey === "EVEN_FAN" && (rem === 2 || rem === 4)) mult = 1.95;
      evaluations.push({ betId: bet.id, won: mult > 0, multiplier: mult });
    }
  } else if (game.family === "COIN_FLIP") {
    const side = rng() < 0.5 ? "HEADS" : "TAILS";
    outcome = {
      type: "COIN_FLIP",
      side,
      summary: side === "HEADS" ? "Gold Crown (HEADS)" : "Silver Shield (TAILS)",
    };
    for (const bet of activeBets) {
      const won = bet.marketKey === side;
      evaluations.push({ betId: bet.id, won, multiplier: won ? 1.96 : 0 });
    }
  } else if (game.family === "CRASH") {
    const crashPoint = Number(preState.hiddenCrashPoint || 2.14);
    outcome = {
      type: "CRASH",
      crashPoint,
      summary: `Flew & Crashed @ ${crashPoint.toFixed(2)}x`,
    };
    for (const bet of activeBets) {
      let mult = 0;
      if (bet.cashedOutMult && bet.cashedOutMult <= crashPoint) {
        mult = Number(bet.cashedOutMult);
      } else if (bet.marketKey === "AUTO_1_5X" && crashPoint >= 1.5) mult = 1.5;
      else if (bet.marketKey === "AUTO_2_0X" && crashPoint >= 2.0) mult = 2.0;
      else if (bet.marketKey === "AUTO_5_0X" && crashPoint >= 5.0) mult = 5.0;
      else if (bet.marketKey === "LIVE_MANUAL" && !bet.cashedOutMult && crashPoint >= 1.75) {
        // Fallback auto-eject if player didn't manually eject and didn't crash early
        mult = 0;
      }
      evaluations.push({ betId: bet.id, won: mult > 0, multiplier: mult });
    }
  } else if (game.family === "MINES_GRID") {
    const cells = Array.from({ length: 25 }, (_, i) => i);
    for (let i = cells.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      [cells[i], cells[j]] = [cells[j], cells[i]];
    }
    const bombs = cells.slice(0, 5);
    const safeRevealCount = rng() < 0.72 ? 2 : 0;
    const deepRevealCount = safeRevealCount === 0 ? 0 : rng() < 0.55 ? 4 : 2;
    const ultraRevealCount = deepRevealCount < 4 ? deepRevealCount : rng() < 0.38 ? 7 : 4;
    outcome = {
      type: "MINES_GRID",
      bombs,
      gemsRevealed: ultraRevealCount,
      summary: `Vault cleared ${ultraRevealCount} jewels (${bombs.length} bombs hidden)`,
    };
    for (const bet of activeBets) {
      let mult = 0;
      if (bet.marketKey === "SAFE_2_GEMS" && ultraRevealCount >= 2) mult = 1.45;
      if (bet.marketKey === "MED_4_GEMS" && ultraRevealCount >= 4) mult = 2.4;
      if (bet.marketKey === "DEEP_7_GEMS" && ultraRevealCount >= 7) mult = 5.8;
      evaluations.push({ betId: bet.id, won: mult > 0, multiplier: mult });
    }
  } else if (game.family === "PLINKO_BUCKETS") {
    const roll = rng();
    let zone = "CENTER_STEADY";
    let slotMult = 1.4;
    if (roll > 0.91) {
      zone = "EDGE_JACKPOT";
      slotMult = 16.0;
    } else if (roll > 0.66) {
      zone = "MID_WINGS";
      slotMult = 4.2;
    } else if (roll < 0.18) {
      zone = "MISS";
      slotMult = 0.5;
    }
    outcome = {
      type: "PLINKO",
      zone,
      slotMult,
      summary: `Plinko landed in ${zone.replace("_", " ")} (${slotMult}x)`,
    };
    for (const bet of activeBets) {
      let mult = 0;
      if (bet.marketKey === zone) mult = slotMult;
      else if (bet.marketKey === "CENTER_STEADY" && zone === "MID_WINGS") mult = 1.3;
      evaluations.push({ betId: bet.id, won: mult > 0, multiplier: mult });
    }
  } else if (game.family === "TOWER_CLIMB") {
    const clearedFloors = rng() < 0.58 ? (rng() < 0.52 ? (rng() < 0.36 ? 6 : 4) : 2) : 1;
    outcome = {
      type: "TOWER",
      clearedFloors,
      summary: `Climbed to Dragon Floor ${clearedFloors}`,
    };
    for (const bet of activeBets) {
      let mult = 0;
      if (bet.marketKey === "FLOOR_2" && clearedFloors >= 2) mult = 1.85;
      if (bet.marketKey === "FLOOR_4" && clearedFloors >= 4) mult = 3.9;
      if (bet.marketKey === "FLOOR_6" && clearedFloors >= 6) mult = 9.5;
      evaluations.push({ betId: bet.id, won: mult > 0, multiplier: mult });
    }
  } else if (game.family === "KENO") {
    const pool = Array.from({ length: 80 }, (_, i) => i + 1);
    for (let i = pool.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const drawn = pool.slice(0, 20).sort((a, b) => a - b);
    const totalSum = drawn.reduce((s, n) => s + n, 0);
    const oddCount = drawn.filter((n) => n % 2 === 1).length;
    const firstBall = drawn[0];
    outcome = {
      type: "KENO",
      drawn,
      totalSum,
      oddCount,
      firstBall,
      summary: `20 Balls Sum ${totalSum} · ${oddCount} Odd`,
    };
    for (const bet of activeBets) {
      let mult = 0;
      if (bet.marketKey === "SUM_HIGH" && totalSum >= 811) mult = 1.95;
      if (bet.marketKey === "SUM_LOW" && totalSum <= 810) mult = 1.95;
      if (bet.marketKey === "MORE_ODD" && oddCount >= 11) mult = 2.1;
      if (bet.marketKey === "LUCKY_FIRST_BALL_80" && drawn[drawn.length - 1] >= 75 && firstBall >= 4) mult = 3.8;
      evaluations.push({ betId: bet.id, won: mult > 0, multiplier: mult });
    }
  } else if (game.family === "SLOT_5X3") {
    // 5x3 symbol grid
    const reels = Array.from({ length: 3 }, () =>
      Array.from({ length: 5 }, () => SLOT_SYMBOLS[Math.floor(rng() * SLOT_SYMBOLS.length)].id)
    );
    const centerRow = reels[1];
    let run = 1;
    for (let c = 1; c < 5; c += 1) {
      if (centerRow[c] === centerRow[0]) run += 1;
      else break;
    }
    // Check diagonal/any 3 match for exciting slot frequency
    const counts = {};
    for (const sym of centerRow) counts[sym] = (counts[sym] || 0) + 1;
    const bestSymEntry = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
    const bestSymObj = SLOT_SYMBOLS.find((s) => s.id === bestSymEntry[0]) || SLOT_SYMBOLS[5];
    const bestCount = bestSymEntry[1];
    let spinMult = 0;
    if (run >= 3) {
      const sObj = SLOT_SYMBOLS.find((s) => s.id === centerRow[0]) || SLOT_SYMBOLS[5];
      spinMult = run === 5 ? sObj.mult5 : run === 4 ? sObj.mult4 : sObj.mult3;
    } else if (bestCount >= 3) {
      spinMult = Number((bestSymObj.mult3 * 0.8).toFixed(2));
    }
    const crownScatters = reels.flat().filter((id) => id === "CROWN").length;
    outcome = {
      type: "SLOT_5X3",
      reels,
      centerRow,
      spinMult,
      crownScatters,
      summary: spinMult > 0 ? `Reel Win ${spinMult}x (${bestSymObj.label})` : `Reels Spun · ${crownScatters} Scatters`,
    };
    for (const bet of activeBets) {
      let mult = 0;
      if (bet.marketKey === "SPIN_LINES") mult = spinMult;
      if (bet.marketKey === "BONUS_SCATTER" && crownScatters >= 3) mult = 4.5;
      evaluations.push({ betId: bet.id, won: mult > 0, multiplier: mult });
    }
  } else if (game.family === "GAME_SHOW") {
    const sectors = [
      "NUM_1", "NUM_1", "NUM_1", "NUM_1", "NUM_1", "NUM_1", "NUM_1",
      "NUM_2", "NUM_2", "NUM_2", "NUM_2", "NUM_2",
      "NUM_5", "NUM_5", "NUM_5",
      "BONUS_COIN", "BONUS_COIN",
      "BONUS_CRAZY",
    ];
    const landed = sectors[Math.floor(rng() * sectors.length)];
    const mults = { NUM_1: 2.0, NUM_2: 3.0, NUM_5: 6.0, BONUS_COIN: 9.0, BONUS_CRAZY: 25.0 };
    outcome = {
      type: "GAME_SHOW",
      landed,
      multiplier: mults[landed] || 2.0,
      summary: `Studio Show Hit ${landed.replace("NUM_", "#").replace("BONUS_", "")} (${mults[landed]}x)`,
    };
    for (const bet of activeBets) {
      const won = bet.marketKey === landed;
      evaluations.push({ betId: bet.id, won, multiplier: won ? mults[landed] : 0 });
    }
  } else if (game.family === "BINGO") {
    const pool = Array.from({ length: 75 }, (_, i) => i + 1);
    for (let i = pool.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const calls = pool.slice(0, 15);
    const counts = {
      B: calls.filter((n) => n <= 15).length,
      I: calls.filter((n) => n >= 16 && n <= 30).length,
      N: calls.filter((n) => n >= 31 && n <= 45).length,
      G: calls.filter((n) => n >= 46 && n <= 60).length,
      O: calls.filter((n) => n >= 61).length,
    };
    const topLetter = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
    const lowCount = calls.filter((n) => n <= 37).length;
    outcome = {
      type: "BINGO",
      calls,
      counts,
      topLetter,
      lowCount,
      summary: `Top Bingo Letter: ${topLetter} (${counts[topLetter]} calls)`,
    };
    for (const bet of activeBets) {
      let mult = 0;
      if (bet.marketKey === `COL_${topLetter}`) mult = 4.2;
      if (bet.marketKey === "LOW_1_37" && lowCount >= 8) mult = 1.96;
      if (bet.marketKey === "HIGH_38_75" && lowCount <= 7) mult = 1.96;
      evaluations.push({ betId: bet.id, won: mult > 0, multiplier: mult });
    }
  } else if (game.family === "HI_LO_STUDIO") {
    const deck = drawShuffledDeck(rng);
    const anchor = preState.anchorCard || deck.pop();
    const drawn = deck.pop();
    const aRank = rankStrength(anchor.rank);
    const dRank = rankStrength(drawn.rank);
    const isRed = drawn.suit === "H" || drawn.suit === "D";
    outcome = {
      type: "HI_LO_STUDIO",
      anchorCard: anchor,
      drawnCard: drawn,
      isHigher: dRank > aRank,
      isLower: dRank < aRank,
      isRed,
      summary: `${anchor.label} -> ${drawn.label} (${dRank > aRank ? "HIGHER" : dRank < aRank ? "LOWER" : "TIE"})`,
    };
    for (const bet of activeBets) {
      let mult = 0;
      if (bet.marketKey === "HIGHER" && dRank > aRank) mult = 1.92;
      if (bet.marketKey === "LOWER" && dRank < aRank) mult = 1.92;
      if (bet.marketKey === "RED_SUIT" && isRed) mult = 1.96;
      if (bet.marketKey === "BLACK_SUIT" && !isRed) mult = 1.96;
      evaluations.push({ betId: bet.id, won: mult > 0, multiplier: mult });
    }
  }

  return { outcome, evaluations };
}

export function resolveCasinoRound({ game, config, seed, activeBets = [], preState = {}, decisionControl = null }) {
  const decMode = String(decisionControl?.mode || "FAIR_RNG").toUpperCase();
  const exactVal = decisionControl?.forcedExactValue;
  let targetMarket = decisionControl?.forcedMarketWin || null;

  if (decMode === "FAVOR_HOUSE" && !targetMarket) {
    targetMarket = chooseLiabilityTargetMarket(game, activeBets, true);
  } else if (decMode === "FAVOR_PLAYER" && !targetMarket) {
    targetMarket = chooseLiabilityTargetMarket(game, activeBets, false);
  }

  // Handle exact CRASH override cleanly
  if (game.family === "CRASH" && decMode !== "FAIR_RNG") {
    let forcedCrash = preState.hiddenCrashPoint || 2.0;
    if (exactVal !== null && exactVal !== undefined && Number.isFinite(Number(exactVal))) {
      forcedCrash = Number(Math.max(1.0, Math.min(100, Number(exactVal))).toFixed(2));
    } else if (targetMarket === "AUTO_5_0X") {
      forcedCrash = 5.35;
    } else if (targetMarket === "AUTO_2_0X") {
      forcedCrash = 2.35;
    } else if (targetMarket === "AUTO_1_5X") {
      forcedCrash = 1.68;
    } else if (decMode === "FAVOR_HOUSE") {
      forcedCrash = 1.04;
    } else if (decMode === "FAVOR_PLAYER") {
      forcedCrash = 3.25;
    }
    const core = resolveCasinoRoundCore({
      game,
      config,
      seed,
      activeBets,
      preState: { ...preState, hiddenCrashPoint: forcedCrash },
    });
    return {
      outcome: { ...core.outcome, decisionApplied: decMode },
      evaluations: applyCasinoOddsOverrides(core.evaluations, activeBets, decisionControl),
    };
  }

  // Handle FAIR_RNG directly
  if (decMode === "FAIR_RNG" && !targetMarket && (exactVal === null || exactVal === undefined || exactVal === "")) {
    const core = resolveCasinoRoundCore({ game, config, seed, activeBets, preState });
    return {
      outcome: core.outcome,
      evaluations: applyCasinoOddsOverrides(core.evaluations, activeBets, decisionControl),
    };
  }

  // Direct deterministic candidate search (up to 160 seeds) so cards/dice/roulette pockets are 100% genuine & authentic
  for (let attempt = 0; attempt < 160; attempt += 1) {
    const candSeed = attempt === 0 ? seed : `${seed}:adm:${attempt}`;
    const probePreState = game.family === "BLACKJACK" ? {} : preState;
    const probe = resolveCasinoRoundCore({
      game,
      config,
      seed: candSeed,
      activeBets: targetMarket
        ? [...activeBets, { id: "__adm_probe__", marketKey: targetMarket, stake: 100, userId: "__adm__" }]
        : activeBets,
      preState: probePreState,
    });
    const probeHit = targetMarket ? probe.evaluations.find((e) => e.betId === "__adm_probe__")?.won : true;
    const exactHit =
      exactVal === null || exactVal === undefined || String(exactVal).trim() === ""
        ? true
        : (game.family === "ROULETTE" || game.family === "LIGHTNING_ROULETTE")
          ? String(probe.outcome.pocket).toUpperCase() === String(exactVal).trim().toUpperCase()
          : game.family === "COIN_FLIP"
            ? String(probe.outcome.side).toUpperCase() === String(exactVal).trim().toUpperCase()
            : (game.family === "DICE_CRAPS" || game.family === "SIC_BO")
              ? Number(probe.outcome.sum) === Number(exactVal)
              : true;

    if (probeHit && exactHit) {
      const cleanEvals = probe.evaluations.filter((e) => e.betId !== "__adm_probe__");
      return {
        outcome: { ...probe.outcome, decisionApplied: targetMarket || decMode },
        evaluations: applyCasinoOddsOverrides(cleanEvals, activeBets, decisionControl),
      };
    }
  }

  // Guaranteed fallback if ultra-rare market wasn't sampled in 160 tries
  const fallback = resolveCasinoRoundCore({ game, config, seed, activeBets, preState });
  if (targetMarket) {
    fallback.evaluations = fallback.evaluations.map((ev, idx) => {
      const bet = activeBets[idx];
      if (!bet) return ev;
      if (bet.marketKey === targetMarket) {
        const mkt = (game.markets || []).find((m) => m.key === targetMarket);
        const parsedOdds = parseFloat(String(mkt?.oddsHint || "2.0").replace(/[^0-9.]/g, "")) || 2.0;
        return { ...ev, won: true, multiplier: parsedOdds };
      }
      return ev;
    });
    fallback.outcome.summary = `${fallback.outcome.summary} (Admin Decision: ${targetMarket})`;
  }
  return {
    outcome: { ...fallback.outcome, decisionApplied: targetMarket || decMode },
    evaluations: applyCasinoOddsOverrides(fallback.evaluations, activeBets, decisionControl),
  };
}

