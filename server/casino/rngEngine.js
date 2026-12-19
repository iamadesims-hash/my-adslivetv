import crypto from "crypto";

/**
 * Deterministic HMAC-SHA256 provably fair RNG stream.
 * Given identical serverSeed, clientSeed, and nonce, every spin outcome reproduces byte-for-byte.
 */
export function createProvablyFairStream({ serverSeed, clientSeed, nonce }) {
  let cursor = 0;

  const nextUint32 = () => {
    const hmac = crypto
      .createHmac("sha256", String(serverSeed))
      .update(`${String(clientSeed)}:${Number(nonce)}:${cursor}`)
      .digest();
    cursor += 1;
    return hmac.readUInt32BE(0);
  };

  const nextFloat = () => nextUint32() / 0x100000000;

  const pickWeighted = (items) => {
    const total = items.reduce((s, it) => s + Math.max(0, Number(it.weight || 0)), 0);
    if (total <= 0) return items[0];
    let target = nextFloat() * total;
    for (const item of items) {
      target -= Math.max(0, Number(item.weight || 0));
      if (target <= 0) return item;
    }
    return items[items.length - 1];
  };

  const digest = crypto
    .createHmac("sha256", String(serverSeed))
    .update(`${String(clientSeed)}:${Number(nonce)}`)
    .digest("hex");

  return { nextFloat, nextUint32, pickWeighted, digest };
}

export function generateServerSeed() {
  return crypto.randomBytes(32).toString("hex");
}

export function hashServerSeed(serverSeed) {
  return crypto.createHash("sha256").update(String(serverSeed)).digest("hex");
}

function getColumnRowCount(layout, colIndex) {
  if (Array.isArray(layout.rows)) return layout.rows[colIndex] || 3;
  return Number(layout.rows || 3);
}

function scoreThreeLine(symIds, symMap) {
  const nonWild = symIds.filter((s) => s !== "WILD");
  if (nonWild.length === 0) {
    const wild = symMap.get("WILD");
    return { win: true, symbol: "WILD", mult: Number(wild?.pay3 || 100) };
  }
  const target = nonWild[0];
  if (nonWild.every((s) => s === target)) {
    const info = symMap.get(target);
    const mult = Number(info?.pay3 || 0);
    return { win: mult > 0, symbol: target, mult };
  }
  return { win: false, symbol: null, mult: 0 };
}

/**
 * Computes exact provably fair outcome across all 12 slot archetypes.
 */
export function evaluateSlotSpin({
  game,
  betAmount,
  serverSeed,
  clientSeed,
  nonce,
  rtpOverridePct = null,
  extraBet = false,
}) {
  const effectiveRtp = Math.max(88, Math.min(99, Number(rtpOverridePct ?? game.rtpPct ?? 96.8)));
  const rtpFactor = effectiveRtp / Number(game.rtpPct || 96.8);
  const effectiveStake = extraBet && game.extraBetEnabled ? betAmount * 1.5 : betAmount;
  const rng = createProvablyFairStream({ serverSeed, clientSeed, nonce });
  const symMap = new Map(game.symbols.map((s) => [s.id, s]));

  let grid = []; // array of columns, each column is array of symbol IDs
  let topRow = [];
  let specialResult = null;
  let winLines = [];
  let cascades = [];
  let featureTriggered = null;
  let freeSpinsAwarded = 0;
  let multiplier = 1;
  let rawMult = 0;

  // Populate initial grid
  for (let c = 0; c < game.layout.cols; c += 1) {
    const rows = getColumnRowCount(game.layout, c);
    const col = [];
    for (let r = 0; r < rows; r += 1) {
      col.push(rng.pickWeighted(game.symbols).id);
    }
    grid.push(col);
  }

  if (game.layout.topRowCols > 0) {
    for (let t = 0; t < game.layout.topRowCols; t += 1) {
      topRow.push(rng.pickWeighted(game.symbols).id);
    }
  }

  // ---- MECHANIC 1: Crazy777 (3 reels + 1 special mult/respin/wheel reel) ----
  if (game.mechanicType === "REEL_3_PLUS_MULT") {
    const row = [grid[0][0], grid[1][0], grid[2][0]];
    const picked = rng.pickWeighted(game.specialReel);
    specialResult = picked;
    multiplier = picked.mult > 0 ? picked.mult : 1;

    const line = scoreThreeLine(row, symMap);
    if (line.win) {
      rawMult = line.mult / 20;
      winLines.push({ lineIndex: 0, symbol: line.symbol, baseMult: rawMult });
    } else if (row.every((s) => s.includes("7"))) {
      rawMult = 2.5;
      winLines.push({ lineIndex: 0, symbol: "MIXED_7", baseMult: 2.5 });
    }

    if (picked.id === "WHEEL") {
      featureTriggered = "LUCKY_WHEEL";
      const wheelMults = [5, 8, 12, 20, 50, 100];
      const wMult = wheelMults[Math.floor(rng.nextFloat() * wheelMults.length)];
      multiplier = wMult;
      rawMult = Math.max(rawMult, 1);
    } else if (picked.id === "RESPIN") {
      featureTriggered = "BONUS_RESPIN";
      rawMult = Math.max(rawMult, 0.8 + rng.nextFloat() * 3.5);
    }
  }

  // ---- MECHANIC 2: Money Coming (3-reel cash-number builder + 4th wheel) ----
  else if (game.mechanicType === "CASH_NUMBER_3_PLUS_WHEEL") {
    const d1 = symMap.get(grid[0][0]);
    const d2 = symMap.get(grid[1][0]);
    const d3 = symMap.get(grid[2][0]);
    const picked = rng.pickWeighted(game.specialReel);
    specialResult = picked;

    const str = [d1, d2, d3]
      .filter((d) => d && d.numVal >= 0)
      .map((d) => d.label)
      .join("");
    const numValue = Number(str || 0);
    if (numValue > 0) {
      rawMult = Math.min(200, numValue / 10);
      winLines.push({ lineIndex: 0, symbol: str, baseMult: rawMult });
    }
    if (picked.mult > 0) {
      multiplier = picked.mult;
    } else if (picked.id === "WHEEL") {
      featureTriggered = "LUCKY_WHEEL";
      const wheelChoices = [5, 10, 15, 25, 50];
      multiplier = wheelChoices[Math.floor(rng.nextFloat() * wheelChoices.length)];
      rawMult = Math.max(rawMult, 1);
    } else if (picked.id === "RESPIN") {
      featureTriggered = "BONUS_RESPIN";
      rawMult = Math.max(rawMult, 1.2 + rng.nextFloat() * 2.5);
    }
  }

  // ---- MECHANIC 3: Fortune Gems / Fortune Dragon (3x3 + 4th multiplier reel) ----
  else if (game.mechanicType === "REEL_3X3_PLUS_MULT") {
    const pool = extraBet
      ? game.specialReel.map((s) => ({ ...s, weight: s.mult >= 5 ? s.weight * 2 : s.weight }))
      : game.specialReel;
    specialResult = rng.pickWeighted(pool);
    multiplier = specialResult.mult || 1;

    const lines = [
      [grid[0][0], grid[1][0], grid[2][0]],
      [grid[0][1], grid[1][1], grid[2][1]],
      [grid[0][2], grid[1][2], grid[2][2]],
      [grid[0][0], grid[1][1], grid[2][2]],
      [grid[0][2], grid[1][1], grid[2][0]],
    ];
    lines.forEach((ln, idx) => {
      const sc = scoreThreeLine(ln, symMap);
      if (sc.win) {
        const lineMult = sc.mult / 10;
        rawMult += lineMult;
        winLines.push({ lineIndex: idx, symbol: sc.symbol, baseMult: lineMult });
      }
    });

    if (game.internalId === "fortune_dragon" && rng.nextFloat() < 0.055) {
      featureTriggered = "DRAGON_SPINS";
      freeSpinsAwarded = 8;
      rawMult = Math.max(rawMult, 3.5);
    }
  }

  // ---- MECHANIC 4: 3-4-3 Layout (Fortune Rabbit / Ox / Snake) ----
  else if (
    game.mechanicType === "REEL_3_4_3_PRIZE" ||
    game.mechanicType === "REEL_3_4_3_SYNC" ||
    game.mechanicType === "REEL_3_4_3_SERPENT"
  ) {
    // Random signature feature trigger
    if (game.mechanicType === "REEL_3_4_3_SYNC" && rng.nextFloat() < 0.09) {
      featureTriggered = "OX_SYNC_RESPIN";
      grid[2] = [...grid[0]];
    } else if (game.mechanicType === "REEL_3_4_3_SERPENT" && rng.nextFloat() < 0.085) {
      featureTriggered = "SERPENT_EXPANDING_WILD";
      grid[1] = ["WILD", "WILD", "WILD", "WILD"];
    } else if (game.mechanicType === "REEL_3_4_3_PRIZE" && rng.nextFloat() < 0.065) {
      featureTriggered = "RABBIT_FORTUNE_SPINS";
      freeSpinsAwarded = 8;
      rawMult += 4.5;
    }

    const lines = [
      [grid[0][0], grid[1][0], grid[2][0]],
      [grid[0][1], grid[1][1], grid[2][1]],
      [grid[0][2], grid[1][2], grid[2][2]],
      [grid[0][0], grid[1][1], grid[2][2]],
      [grid[0][2], grid[1][1], grid[2][0]],
      [grid[0][0], grid[1][2], grid[2][1]],
      [grid[0][1], grid[1][2], grid[2][1]],
      [grid[0][1], grid[1][3], grid[2][1]],
      [grid[0][2], grid[1][3], grid[2][2]],
      [grid[0][0], grid[1][0], grid[2][1]],
    ];
    lines.forEach((ln, idx) => {
      const sc = scoreThreeLine(ln, symMap);
      if (sc.win) {
        const lineMult = sc.mult / 20;
        rawMult += lineMult;
        winLines.push({ lineIndex: idx, symbol: sc.symbol, baseMult: lineMult });
      }
    });

    if (game.mechanicType === "REEL_3_4_3_PRIZE") {
      const prizeCount = grid.flat().filter((s) => s === "PRIZE").length;
      if (prizeCount >= 4) {
        rawMult += prizeCount * 1.1;
        winLines.push({ lineIndex: 99, symbol: "PRIZE", baseMult: prizeCount * 1.1 });
      }
    }

    const firstSym = grid[0][0];
    if (grid.flat().every((s) => s === firstSym || s === "WILD")) {
      multiplier = 10;
      featureTriggered = featureTriggered || "FULL_BOARD_10X";
    }
  }

  // ---- MECHANIC 5: 3x3 Feature Slots (Fortune Mouse / Horse / Tiger) ----
  else if (
    game.mechanicType === "STICKY_WILD_3X3" ||
    game.mechanicType === "STREAK_WILD_3X3" ||
    game.mechanicType === "FULL_SCREEN_3X3"
  ) {
    if (game.mechanicType === "STICKY_WILD_3X3" && rng.nextFloat() < 0.085) {
      featureTriggered = "STICKY_WILD_CENTER";
      grid[1] = ["WILD", "WILD", "WILD"];
    } else if (game.mechanicType === "FULL_SCREEN_3X3" && rng.nextFloat() < 0.075) {
      const lucky = game.symbols[1 + Math.floor(rng.nextFloat() * Math.min(4, game.symbols.length - 1))].id;
      featureTriggered = "TIGER_FULL_FEATURE";
      grid = [
        [lucky, lucky, lucky],
        [lucky, lucky, lucky],
        [lucky, lucky, lucky],
      ];
      multiplier = 10;
    } else if (game.mechanicType === "STREAK_WILD_3X3") {
      const wilds = grid.flat().filter((s) => s === "WILD").length;
      if (wilds >= 2) {
        featureTriggered = "HORSESHOE_WILD_STREAK";
        multiplier = Math.min(8, wilds * 2);
      }
    }

    const lines = [
      [grid[0][0], grid[1][0], grid[2][0]],
      [grid[0][1], grid[1][1], grid[2][1]],
      [grid[0][2], grid[1][2], grid[2][2]],
      [grid[0][0], grid[1][1], grid[2][2]],
      [grid[0][2], grid[1][1], grid[2][0]],
    ];
    lines.forEach((ln, idx) => {
      const sc = scoreThreeLine(ln, symMap);
      if (sc.win) {
        const lineMult = sc.mult / 20;
        rawMult += lineMult;
        winLines.push({ lineIndex: idx, symbol: sc.symbol, baseMult: lineMult });
      }
    });
  }

  // ---- MECHANIC 6: Cascading Ways (Mahjong Ways 5x4 & Treasures of Aztec 6x5+top) ----
  else if (
    game.mechanicType === "CASCADE_5X4" ||
    game.mechanicType === "CASCADE_6X5_TOP"
  ) {
    let cascadeMult = 1;
    let activeGrid = grid.map((c) => [...c]);

    for (let step = 0; step < 5; step += 1) {
      const col0Set = new Set(activeGrid[0].filter((s) => s !== "WILD"));
      let matchedAny = false;
      let stepBase = 0;
      const hitSymbols = [];

      for (const sym of col0Set) {
        let ways = 1;
        let streak = 0;
        for (let c = 0; c < activeGrid.length; c += 1) {
          const hits = activeGrid[c].filter((s) => s === sym || s === "WILD").length;
          const topHits =
            c >= 1 && c <= 4 && topRow[c - 1]
              ? topRow[c - 1] === sym || topRow[c - 1] === "WILD"
                ? 1
                : 0
              : 0;
          const colTotal = hits + topHits;
          if (colTotal > 0) {
            ways *= colTotal;
            streak += 1;
          } else {
            break;
          }
        }
        if (streak >= 3) {
          matchedAny = true;
          const info = symMap.get(sym);
          const winVal = (Number(info?.pay3 || 2) * ways * (streak >= 5 ? 2.2 : streak >= 4 ? 1.4 : 1)) / 24;
          stepBase += winVal;
          hitSymbols.push(sym);
        }
      }

      if (!matchedAny) break;
      const stepMult = step === 0 ? 1 : step === 1 ? 2 : step === 2 ? 3 : 5;
      cascadeMult = Math.max(cascadeMult, stepMult);
      cascades.push({
        step: step + 1,
        multiplier: stepMult,
        symbols: hitSymbols,
        payoutMult: Number((stepBase * stepMult).toFixed(2)),
      });
      rawMult += stepBase * stepMult;

      // Drop fresh replacement tiles for next cascade step
      activeGrid = activeGrid.map((col) =>
        col.map((sym) => (hitSymbols.includes(sym) ? rng.pickWeighted(game.symbols).id : sym))
      );
    }

    multiplier = cascadeMult;
    if (cascades.length >= 2) {
      featureTriggered = game.mechanicType === "CASCADE_5X4" ? "GOLD_TILE_CASCADE" : "AZTEC_MULTIPLIER_WAVE";
    }
    if (cascades.length >= 4) {
      freeSpinsAwarded = 8;
    }
  }

  // Apply RTP tuning factor & cap to game maxWinMult
  const totalMultiplierRaw = rawMult * multiplier * rtpFactor;
  const cappedMultiplier = Number(
    Math.max(0, Math.min(game.maxWinMult, totalMultiplierRaw)).toFixed(2)
  );
  const payout = Number((effectiveStake * cappedMultiplier).toFixed(2));
  const isBigWin = cappedMultiplier >= 10;
  const isTickerWin = cappedMultiplier >= 50;

  return {
    internalId: game.internalId,
    displayTitle: game.displayTitle,
    grid,
    topRow,
    specialResult,
    winLines,
    cascades,
    featureTriggered,
    freeSpinsAwarded,
    multiplier,
    totalMultiplier: cappedMultiplier,
    betAmount: Number(betAmount.toFixed(2)),
    effectiveStake: Number(effectiveStake.toFixed(2)),
    payout,
    netProfit: Number((payout - effectiveStake).toFixed(2)),
    isBigWin,
    isTickerWin,
    provablyFair: {
      serverSeedHash: hashServerSeed(serverSeed),
      clientSeed: String(clientSeed),
      nonce: Number(nonce),
      hmacDigest: rng.digest,
    },
  };
}

export function verifySpinResult({ game, betAmount, serverSeed, clientSeed, nonce, rtpPct, extraBet }) {
  return evaluateSlotSpin({
    game,
    betAmount,
    serverSeed,
    clientSeed,
    nonce,
    rtpOverridePct: rtpPct,
    extraBet,
  });
}
