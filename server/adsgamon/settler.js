export function evaluateLegOutcome(leg, match) {
  if (!match) return "PENDING";
  const st = String(match.status || "").toUpperCase();
  const isFinished = st === "FT" || st === "FINAL" || st === "FINISHED" || st === "AET" || st === "PEN";
  if (!isFinished) return "PENDING";

  const h = Number(match.homeScore ?? 0);
  const a = Number(match.awayScore ?? 0);
  const total = h + a;
  const sel = String(leg.selection || "").trim();
  const mkt = String(leg.market || "").trim();

  if (mkt === "1X2") {
    if (sel === "1") return h > a ? "WON" : "LOST";
    if (sel === "X") return h === a ? "WON" : "LOST";
    if (sel === "2") return a > h ? "WON" : "LOST";
  }
  if (mkt === "DC") {
    if (sel === "1X") return h >= a ? "WON" : "LOST";
    if (sel === "12") return h !== a ? "WON" : "LOST";
    if (sel === "X2") return a >= h ? "WON" : "LOST";
  }
  if (mkt === "BTTS") {
    const bothScored = h > 0 && a > 0;
    if (sel === "GG") return bothScored ? "WON" : "LOST";
    if (sel === "NG") return !bothScored ? "WON" : "LOST";
  }
  if (mkt === "OU15") return sel.startsWith("Over") ? (total > 1.5 ? "WON" : "LOST") : (total < 1.5 ? "WON" : "LOST");
  if (mkt === "OU25") return sel.startsWith("Over") ? (total > 2.5 ? "WON" : "LOST") : (total < 2.5 ? "WON" : "LOST");
  if (mkt === "OU35") return sel.startsWith("Over") ? (total > 3.5 ? "WON" : "LOST") : (total < 3.5 ? "WON" : "LOST");
  if (mkt === "DNB") {
    if (h === a) return "VOID";
    if (sel === "DNB 1") return h > a ? "WON" : "LOST";
    if (sel === "DNB 2") return a > h ? "WON" : "LOST";
  }
  if (mkt === "CORRECT_SCORE") {
    return sel === `${h}-${a}` ? "WON" : "LOST";
  }
  if (mkt === "HANDICAP") {
    if (sel.includes("Home -1.5")) return h - 1.5 > a ? "WON" : "LOST";
    if (sel.includes("Away +1.5")) return a + 1.5 > h ? "WON" : "LOST";
  }
  return "WON";
}

export async function runAutomatedSettlement(store, getLiveMatchesAsync, getWallet, recordLedger, persistState) {
  const rawMatches = typeof getLiveMatchesAsync === "function" ? await getLiveMatchesAsync() : [];
  const matchMap = new Map(rawMatches.map((m) => [String(m.id), m]));

  let settledCount = 0;
  let totalPaidOut = 0;

  for (const ticket of store.tickets.values()) {
    if (ticket.status !== "OPEN") continue;

    let wonLegs = 0;
    let lostLegs = 0;
    let pendingLegs = 0;
    let effectiveOdds = 1;

    for (const leg of ticket.legs || []) {
      const m = matchMap.get(String(leg.eventId));
      const res = leg.result && leg.result !== "PENDING" ? leg.result : evaluateLegOutcome(leg, m);
      leg.result = res;

      if (res === "WON") {
        wonLegs += 1;
        effectiveOdds *= Number(leg.odds || 1);
      } else if (res === "VOID") {
        // Void leg settles at 1.00x
        wonLegs += 1;
      } else if (res === "LOST") {
        lostLegs += 1;
      } else {
        pendingLegs += 1;
      }
    }

    const totalLegs = (ticket.legs || []).length;

    // Update live dynamic Cashout Offer while ticket is still in play
    if (pendingLegs > 0 && lostLegs === 0) {
      const progressRatio = totalLegs > 0 ? wonLegs / totalLegs : 0;
      ticket.cashoutValue = Number((ticket.stake * (0.85 + progressRatio * 0.65)).toFixed(2));
      continue;
    }

    // Immediate loss if >1 leg lost, or 1 leg lost on a <10 leg ticket
    if (lostLegs > 1 || (lostLegs === 1 && totalLegs < 10)) {
      ticket.status = "LOST";
      ticket.cashoutValue = 0;
      ticket.settledAt = new Date().toISOString();
      settledCount += 1;

      // Credit Agency GGR Commission (30%-35% of lost stake) if agent exists
      const topAgent = store.subAgents?.[0];
      if (topAgent) {
        const ggrGain = ticket.stake;
        const comm = Number((ggrGain * Number(topAgent.commissionRate || 0.3)).toFixed(2));
        topAgent.turnover = Number((topAgent.turnover + ticket.stake).toFixed(2));
        topAgent.ggr = Number((topAgent.ggr + ggrGain).toFixed(2));
        topAgent.earned = Number((topAgent.earned + comm).toFixed(2));
      }
      continue;
    }

    // All legs resolved!
    if (pendingLegs === 0) {
      const w = getWallet(ticket.userId);
      if (lostLegs === 0) {
        const grossWin = Number((ticket.stake * effectiveOdds).toFixed(2));
        const bonusWin = Number(((grossWin * Number(ticket.bonusPct || 0)) / 100).toFixed(2));
        const payout = Math.min(store.config.maxPayout, Number((grossWin + bonusWin).toFixed(2)));
        const before = w.cash;
        w.cash = Number((w.cash + payout).toFixed(2));
        ticket.status = "WON";
        ticket.settledPayout = payout;
        ticket.cashoutValue = 0;
        ticket.settledAt = new Date().toISOString();
        recordLedger(ticket.userId, "AUTO_BET_WON", "CASH", payout, before, w.cash, ticket.ticketId, `Auto-settled ${wonLegs}/${totalLegs} legs`);
        settledCount += 1;
        totalPaidOut += payout;
      } else if (lostLegs === 1 && totalLegs >= 10) {
        // Cut-1 Insurance Payout (25% of potential payout)
        const cut1Payout = Number((ticket.potentialPayout * 0.25).toFixed(2));
        const before = w.cash;
        w.cash = Number((w.cash + cut1Payout).toFixed(2));
        ticket.status = "CUT1_PAID";
        ticket.settledPayout = cut1Payout;
        ticket.cashoutValue = 0;
        ticket.settledAt = new Date().toISOString();
        recordLedger(ticket.userId, "AUTO_CUT1_INSURANCE", "CASH", cut1Payout, before, w.cash, ticket.ticketId, "Cut-1 10+ Leg Insurance Auto-Payout");
        settledCount += 1;
        totalPaidOut += cut1Payout;
      }
    }
  }

  if (settledCount > 0) {
    persistState();
  }
  return { settledCount, totalPaidOut, checkedAt: new Date().toISOString() };
}
