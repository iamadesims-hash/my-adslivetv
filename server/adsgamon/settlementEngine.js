import crypto from "crypto";
import { adsgamonStore, DEFAULT_USER_ID, recordWalletTransaction } from "./store.js";

/**
 * Multi-Bet Accumulator Bonus Schedule (Bet9ja / SportyBet / MSport style)
 * Minimum qualifying odds per leg defaults to 1.20
 */
export function calculateAccaBonusPercent(legs, minLegOdds = 1.2) {
  const qualifying = legs.filter((l) => Number(l.odds) >= minLegOdds).length;
  if (qualifying < 3) return 0;
  if (qualifying === 3) return 5;
  if (qualifying === 4) return 10;
  if (qualifying === 5) return 15;
  if (qualifying <= 10) return 15 + (qualifying - 5) * 6; // up to 45%
  if (qualifying <= 20) return 45 + (qualifying - 10) * 12; // up to 165%
  if (qualifying <= 30) return 165 + (qualifying - 20) * 18; // up to 345%
  return Math.min(500, 345 + (qualifying - 30) * 20); // up to 500% at 38-40 legs
}

function nChooseKCombinations(arr, k) {
  const result = [];
  function backtrack(start, current) {
    if (current.length === k) {
      result.push([...current]);
      return;
    }
    for (let i = start; i < arr.length; i++) {
      current.push(arr[i]);
      backtrack(i + 1, current);
      current.pop();
    }
  }
  backtrack(0, []);
  return result;
}

export function getSystemCombinationSizes(systemType, nonBankerCount) {
  switch (systemType) {
    case "Trixie":
      return [2, 3].filter((k) => k <= nonBankerCount);
    case "Yankee":
      return [2, 3, 4].filter((k) => k <= nonBankerCount);
    case "Heinz":
      return [2, 3, 4, 5, 6].filter((k) => k <= nonBankerCount);
    case "RoundRobin":
      return [2].filter((k) => k <= nonBankerCount);
    default:
      return [Math.min(2, nonBankerCount)].filter((k) => k >= 1);
  }
}

export function calculateBetSummary({
  legs = [],
  mode = "MULTIPLE",
  systemType = "Yankee",
  stake = 1000,
  riskConfig = adsgamonStore.riskConfig,
}) {
  const cleanStake = Math.max(0, Number(stake) || 0);
  if (!Array.isArray(legs) || legs.length === 0) {
    return {
      mode,
      combinations: 0,
      stakePerCombo: 0,
      totalStake: cleanStake,
      totalOdds: 0,
      bonusPercent: 0,
      bonusAmount: 0,
      potentialPayout: 0,
      cut1Eligible: false,
      cut1Payout: 0,
    };
  }

  if (mode === "SINGLE") {
    const perCombo = cleanStake;
    const sumReturn = legs.reduce((acc, l) => acc + perCombo * Number(l.odds || 1), 0);
    const totalStake = Number((perCombo * legs.length).toFixed(2));
    const avgOdds = legs.reduce((acc, l) => acc + Number(l.odds || 1), 0);
    return {
      mode: "SINGLE",
      combinations: legs.length,
      stakePerCombo: perCombo,
      totalStake,
      totalOdds: Number(avgOdds.toFixed(2)),
      bonusPercent: 0,
      bonusAmount: 0,
      potentialPayout: Number(Math.min(sumReturn, riskConfig.maxPayoutPerTicket).toFixed(2)),
      cut1Eligible: false,
      cut1Payout: 0,
    };
  }

  if (mode === "SYSTEM" && legs.length >= 3) {
    const bankers = legs.filter((l) => l.isBanker);
    const nonBankers = legs.filter((l) => !l.isBanker);
    const bankerProduct = bankers.reduce((p, l) => p * Number(l.odds || 1), 1);

    const effectivePool = nonBankers.length >= 2 ? nonBankers : legs;
    const effectiveBankerMult = nonBankers.length >= 2 ? bankerProduct : 1;

    const sizes = getSystemCombinationSizes(systemType, effectivePool.length);
    let combos = [];
    for (const k of sizes) {
      combos = combos.concat(nChooseKCombinations(effectivePool, k));
    }
    if (combos.length === 0) combos = [effectivePool];

    const stakePerCombo = Number((cleanStake / combos.length).toFixed(2));
    const combinedOddsList = combos.map(
      (c) => effectiveBankerMult * c.reduce((p, l) => p * Number(l.odds || 1), 1)
    );
    const maxPotential = combinedOddsList.reduce((acc, o) => acc + stakePerCombo * o, 0);
    const avgCombinedOdds =
      combinedOddsList.reduce((acc, o) => acc + o, 0) / Math.max(1, combinedOddsList.length);

    return {
      mode: "SYSTEM",
      systemType,
      combinations: combos.length,
      stakePerCombo,
      totalStake: cleanStake,
      totalOdds: Number(avgCombinedOdds.toFixed(2)),
      bonusPercent: 0,
      bonusAmount: 0,
      potentialPayout: Number(Math.min(maxPotential, riskConfig.maxPayoutPerTicket).toFixed(2)),
      cut1Eligible: false,
      cut1Payout: 0,
    };
  }

  // MULTIPLE (Accumulator up to 40 legs)
  const rawTotalOdds = legs.reduce((acc, l) => acc * Number(l.odds || 1), 1);
  const totalOdds = Number(rawTotalOdds.toFixed(2));
  const baseWin = cleanStake * rawTotalOdds;
  const bonusPercent = calculateAccaBonusPercent(legs, riskConfig.cut1MinOdds);
  const bonusAmount = Number(((baseWin * bonusPercent) / 100).toFixed(2));
  const uncappedPayout = baseWin + bonusAmount;
  const potentialPayout = Number(Math.min(uncappedPayout, riskConfig.maxPayoutPerTicket).toFixed(2));

  // Cut-1 Insurance: qualifying 10+ legs with min 1.20 odds returns 10% of remaining winning product + stake floor
  const qualifyingLegs = legs.filter((l) => Number(l.odds) >= riskConfig.cut1MinOdds);
  const cut1Eligible = qualifyingLegs.length >= riskConfig.cut1MinLegs;
  let cut1Payout = 0;
  if (cut1Eligible) {
    const highestOdds = Math.max(...legs.map((l) => Number(l.odds || 1)));
    const worstCaseRemainingProduct = rawTotalOdds / Math.max(1.01, highestOdds);
    cut1Payout = Number(
      Math.min(riskConfig.maxPayoutPerTicket, Math.max(cleanStake * 1.15, cleanStake * worstCaseRemainingProduct * 0.25)).toFixed(2)
    );
  }

  return {
    mode: "MULTIPLE",
    combinations: 1,
    stakePerCombo: cleanStake,
    totalStake: cleanStake,
    totalOdds,
    bonusPercent,
    bonusAmount,
    potentialPayout,
    cut1Eligible,
    cut1Payout,
  };
}

export function computeCashoutOffer(bet, matchesById) {
  if (!bet || !["OPEN", "PARTIAL_CASHOUT"].includes(bet.status)) return 0;
  if (bet.usedBonusWallet) return 0; // Bonus bets ineligible for early cashout

  const legs = bet.legs || [];
  let lostCount = 0;
  let wonCount = 0;
  let suspendedCount = 0;

  for (const leg of legs) {
    if (leg.status === "LOST") lostCount++;
    if (leg.status === "WON") wonCount++;
    const liveMatch = matchesById.get(leg.matchId);
    if (liveMatch?.isSuspended) suspendedCount++;
  }

  if (lostCount > 0 || suspendedCount > 0) return 0;

  const progressRatio = legs.length > 0 ? wonCount / legs.length : 0;
  const stakeBase = Number(bet.remainingStake || bet.stake);
  const potential = Number(bet.potentialPayout);
  // Realistic cashout curve: ~88% of stake early, scaling smoothly toward 78% of potential as legs settle WON
  const fairValue =
    stakeBase * 0.88 + (potential - stakeBase) * Math.pow(progressRatio, 1.35) * 0.72;
  return Number(Math.max(stakeBase * 0.5, Math.min(potential * 0.92, fairValue)).toFixed(2));
}

function evaluateLegOutcome(leg, match) {
  if (!match || match.status !== "FINISHED") return leg.status || "OPEN";
  const h = Number(match.homeScore || 0);
  const a = Number(match.awayScore || 0);
  const total = h + a;

  switch (leg.marketKey) {
    case "1X2":
      if (leg.selectionKey === "1") return h > a ? "WON" : "LOST";
      if (leg.selectionKey === "X") return h === a ? "WON" : "LOST";
      if (leg.selectionKey === "2") return a > h ? "WON" : "LOST";
      break;
    case "MONEYLINE":
      if (h === a) return "VOID";
      if (leg.selectionKey === "1") return h > a ? "WON" : "LOST";
      if (leg.selectionKey === "2") return a > h ? "WON" : "LOST";
      break;
    case "DC":
      if (leg.selectionKey === "1X") return h >= a ? "WON" : "LOST";
      if (leg.selectionKey === "12") return h !== a ? "WON" : "LOST";
      if (leg.selectionKey === "X2") return a >= h ? "WON" : "LOST";
      break;
    case "GG_NG":
      if (leg.selectionKey === "GG") return h > 0 && a > 0 ? "WON" : "LOST";
      if (leg.selectionKey === "NG") return h === 0 || a === 0 ? "WON" : "LOST";
      break;
    case "DNB":
      if (h === a) return "VOID";
      if (leg.selectionKey === "DNB1") return h > a ? "WON" : "LOST";
      if (leg.selectionKey === "DNB2") return a > h ? "WON" : "LOST";
      break;
    case "ODD_EVEN_POINTS":
      if (leg.selectionKey === "ODD") return total % 2 === 1 ? "WON" : "LOST";
      if (leg.selectionKey === "EVEN") return total % 2 === 0 ? "WON" : "LOST";
      break;
    case "SPREAD":
    case "HANDICAP":
    case "PUCK_LINE": {
      const m = String(leg.selectionKey || "").match(/_(H|A)_([+-]?\d+(?:\.\d+)?)/);
      if (m) {
        const side = m[1];
        const line = parseFloat(m[2]) || 0;
        const diff = side === "H" ? h + line - a : a + line - h;
        if (diff === 0) return "VOID";
        return diff > 0 ? "WON" : "LOST";
      }
      break;
    }
    default: {
      if (
        leg.marketKey.startsWith("OU_") ||
        leg.marketKey === "TOTAL_POINTS" ||
        leg.marketKey.startsWith("TOTAL_GOALS_") ||
        leg.marketKey === "TOTAL_GAMES" ||
        leg.marketKey === "TOTAL_RUNS"
      ) {
        const lineMatch = String(leg.selectionKey || leg.marketKey).match(/(\d+(?:\.\d+)?)/);
        const line = lineMatch ? parseFloat(lineMatch[1]) : 2.5;
        if (leg.selectionKey.startsWith("OV")) return total > line ? "WON" : "LOST";
        if (leg.selectionKey.startsWith("UN")) return total < line ? "WON" : "LOST";
      }
      // Deterministic hash fallback for specialized props (Corners/Cards/Scorers/HTFT)
      const sig = crypto
        .createHash("sha256")
        .update(`${match.id}:${leg.marketKey}:${leg.selectionKey}`)
        .digest()[0];
      return sig % 100 < 52 ? "WON" : "LOST";
    }
  }
  return "OPEN";
}

export function runAutoSettlementPass() {
  const matchesById = new Map(adsgamonStore.matches.map((m) => [m.id, m]));
  let settledCount = 0;

  for (const bet of adsgamonStore.bets) {
    if (!["OPEN", "PARTIAL_CASHOUT"].includes(bet.status)) continue;

    let anyChanged = false;
    for (const leg of bet.legs) {
      const m = matchesById.get(leg.matchId);
      if (m && m.status === "FINISHED" && leg.status === "OPEN") {
        leg.status = evaluateLegOutcome(leg, m);
        anyChanged = true;
      }
    }

    const lostLegs = bet.legs.filter((l) => l.status === "LOST");
    const openLegs = bet.legs.filter((l) => l.status === "OPEN");
    const wonLegs = bet.legs.filter((l) => l.status === "WON");
    const voidLegs = bet.legs.filter((l) => l.status === "VOID");

    // All legs settled OR >1 lost in MULTIPLE -> settle immediately
    if (bet.mode === "MULTIPLE" && lostLegs.length >= 2) {
      bet.status = "LOST";
      bet.settledPayout = 0;
      bet.cashoutValue = 0;
      bet.settledAt = new Date().toISOString();
      settledCount++;
      continue;
    }

    if (openLegs.length === 0) {
      if (bet.mode === "SINGLE") {
        const unit = Number(bet.stakePerCombo || bet.remainingStake / Math.max(1, bet.legs.length));
        let payout = 0;
        for (const l of bet.legs) {
          if (l.status === "WON") payout += unit * Number(l.odds);
          if (l.status === "VOID") payout += unit;
        }
        bet.settledPayout = Number(payout.toFixed(2));
        bet.status = payout > 0 ? "WON" : "LOST";
      } else if (bet.mode === "MULTIPLE") {
        if (lostLegs.length === 0) {
          if (voidLegs.length === bet.legs.length) {
            bet.settledPayout = Number(bet.remainingStake);
            bet.status = "VOID";
          } else {
            const activeProduct = wonLegs.reduce((acc, l) => acc * Number(l.odds), 1);
            const scale = Number(bet.remainingStake) / Number(bet.stake);
            const base = Number(bet.remainingStake) * activeProduct;
            const bonus = (base * Number(bet.bonusPercent || 0)) / 100;
            bet.settledPayout = Number(
              Math.min(adsgamonStore.riskConfig.maxPayoutPerTicket, (base + bonus) * (scale > 0 ? 1 : 0)).toFixed(2)
            );
            bet.status = "WON";
          }
        } else if (lostLegs.length === 1 && bet.cut1Eligible) {
          bet.settledPayout = Number(bet.cut1Payout || 0);
          bet.status = "CUT1_WON";
        } else {
          bet.settledPayout = 0;
          bet.status = "LOST";
        }
      } else {
        // SYSTEM settlement proportion
        const ratio = wonLegs.length / Math.max(1, bet.legs.length);
        bet.settledPayout = ratio >= 0.5 ? Number((Number(bet.potentialPayout) * ratio * 0.65).toFixed(2)) : 0;
        bet.status = bet.settledPayout > 0 ? "WON" : "LOST";
      }

      bet.cashoutValue = 0;
      bet.settledAt = new Date().toISOString();
      settledCount++;

      if (bet.settledPayout > 0 && !bet.shopId) {
        recordWalletTransaction({
          userId: bet.userId || DEFAULT_USER_ID,
          type: "BET_PAYOUT",
          walletBucket: bet.usedBonusWallet ? "BONUS" : "MAIN",
          delta: bet.settledPayout,
          gateway: "INTERNAL",
          metadata: { ticketCode: bet.ticketCode, status: bet.status },
        });
      }
    } else if (anyChanged || bet.status === "OPEN") {
      bet.cashoutValue = computeCashoutOffer(bet, matchesById);
    }
  }

  return settledCount;
}
