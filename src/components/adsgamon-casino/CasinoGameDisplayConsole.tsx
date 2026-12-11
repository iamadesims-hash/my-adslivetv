import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Coins,
  Crown,
  Dices,
  Flame,
  Hand,
  MessageSquare,
  RefreshCw,
  Rocket,
  Send,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";
import { formatNaira } from "../adsgamon/types";
import { CASINO_BACKDROPS, playCasinoSfx } from "./casinoAssets";
import { CasinoCard, CasinoLiveTable } from "./types";

interface CasinoGameDisplayConsoleProps {
  table: CasinoLiveTable;
  walletBalance: number;
  authToken?: string | null;
  onBackToLobby: () => void;
  onTableUpdated: (nextTable: CasinoLiveTable) => void;
  onWalletUpdated: () => Promise<void> | void;
  onNotify: (type: "ok" | "err", msg: string) => void;
}

const CHIP_DENOMINATIONS = [
  { value: 100, bg: "bg-slate-700 border-slate-300 text-white" },
  { value: 500, bg: "bg-emerald-700 border-emerald-300 text-white" },
  { value: 1000, bg: "bg-blue-700 border-blue-300 text-white" },
  { value: 2500, bg: "bg-purple-700 border-purple-300 text-white" },
  { value: 5000, bg: "bg-red-700 border-red-300 text-white" },
  { value: 10000, bg: "bg-amber-500 border-yellow-200 text-[#0A1128]" },
];

const SUIT_GLYPHS: Record<string, { char: string; red: boolean }> = {
  S: { char: "♠", red: false },
  H: { char: "♥", red: true },
  D: { char: "♦", red: true },
  C: { char: "♣", red: false },
};

const SLOT_VISUALS: Record<string, { glyph: string; label: string; color: string }> = {
  CROWN: { glyph: "♛", label: "CROWN", color: "text-yellow-300 bg-yellow-500/20 border-yellow-400/60" },
  DIAMOND: { glyph: "◆", label: "DIAMOND", color: "text-cyan-300 bg-cyan-500/20 border-cyan-400/60" },
  RUBY: { glyph: "♦", label: "RUBY", color: "text-rose-300 bg-rose-500/20 border-rose-400/60" },
  BAR: { glyph: "▤", label: "BULLION", color: "text-amber-300 bg-amber-500/20 border-amber-400/60" },
  CHALICE: { glyph: "🏆", label: "CHALICE", color: "text-emerald-300 bg-emerald-500/20 border-emerald-400/60" },
  ACE: { glyph: "A", label: "ACE", color: "text-white bg-white/10 border-white/30" },
};

function PlayingCardView({ card, hidden = false }: { card?: CasinoCard; hidden?: boolean }) {
  if (hidden || !card) {
    return (
      <div className="w-14 h-20 sm:w-16 sm:h-24 rounded-lg border-2 border-amber-300/60 bg-gradient-to-br from-red-900 via-red-950 to-slate-950 shadow-xl flex items-center justify-center">
        <div className="w-9 h-14 rounded border border-amber-300/40 bg-red-900/60 flex items-center justify-center text-amber-300 font-black text-xs">
          VIP
        </div>
      </div>
    );
  }
  const suitInfo = SUIT_GLYPHS[card.suit] || SUIT_GLYPHS.S;
  return (
    <div className="w-14 h-20 sm:w-16 sm:h-24 rounded-lg border border-slate-300 bg-white shadow-xl p-1.5 flex flex-col justify-between select-none">
      <div className={`text-xs font-black leading-none ${suitInfo.red ? "text-red-600" : "text-slate-900"}`}>
        {card.rank}
        <span className="ml-0.5">{suitInfo.char}</span>
      </div>
      <div className={`text-2xl text-center leading-none ${suitInfo.red ? "text-red-600" : "text-slate-900"}`}>
        {suitInfo.char}
      </div>
      <div className={`text-[10px] font-black leading-none text-right rotate-180 ${suitInfo.red ? "text-red-600" : "text-slate-900"}`}>
        {card.rank}
        <span>{suitInfo.char}</span>
      </div>
    </div>
  );
}

function DieFaceView({ val, tone = "ruby" }: { val: number; tone?: "ruby" | "blue" | "gold" }) {
  const pipsMap: Record<number, number[]> = {
    1: [4],
    2: [0, 8],
    3: [0, 4, 8],
    4: [0, 2, 6, 8],
    5: [0, 2, 4, 6, 8],
    6: [0, 2, 3, 5, 6, 8],
  };
  const active = new Set(pipsMap[val] || pipsMap[1]);
  const bg =
    tone === "blue"
      ? "bg-gradient-to-br from-blue-600 to-blue-900 border-blue-300"
      : tone === "gold"
      ? "bg-gradient-to-br from-amber-400 to-amber-700 border-yellow-200"
      : "bg-gradient-to-br from-red-600 to-red-900 border-red-300";

  return (
    <div className={`w-14 h-14 sm:w-16 sm:h-16 rounded-xl border-2 ${bg} shadow-2xl p-2 grid grid-cols-3 grid-rows-3 gap-1`}>
      {Array.from({ length: 9 }, (_, idx) => (
        <span
          key={idx}
          className={`w-2.5 h-2.5 rounded-full self-center justify-self-center ${
            active.has(idx)
              ? tone === "gold"
                ? "bg-slate-950"
                : "bg-white shadow"
              : "bg-transparent"
          }`}
        />
      ))}
    </div>
  );
}

export const CasinoGameDisplayConsole: React.FC<CasinoGameDisplayConsoleProps> = ({
  table,
  walletBalance,
  authToken,
  onBackToLobby,
  onTableUpdated,
  onWalletUpdated,
  onNotify,
}) => {
  const [selectedMarket, setSelectedMarket] = useState<string>(table.markets?.[0]?.key || "");
  const [chipAmount, setChipAmount] = useState<number>(Math.max(table.minStake || 100, 500));
  const [placingBet, setPlacingBet] = useState(false);
  const [acting, setActing] = useState(false);
  const [muted, setMuted] = useState(false);
  const [chatText, setChatText] = useState("");
  const [sendingChat, setSendingChat] = useState(false);
  const [spectateTargetId, setSpectateTargetId] = useState<string>("");
  const [spectateStake, setSpectateStake] = useState<number>(500);
  const [wheelAngle, setWheelAngle] = useState<number>(0);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const lastSoundPhaseRef = useRef<string>("");

  useEffect(() => {
    if (table.markets?.length && !table.markets.some((m) => m.key === selectedMarket)) {
      setSelectedMarket(table.markets[0].key);
    }
  }, [table.gameKey, table.markets, selectedMarket]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 200);
    return () => window.clearInterval(id);
  }, []);

  // Rotate wheel visually during resolving phase
  useEffect(() => {
    if (table.phase === "RESOLVING" && (table.family === "ROULETTE" || table.family === "LIGHTNING_ROULETTE" || table.family === "WHEEL" || table.family === "GAME_SHOW")) {
      setWheelAngle((prev) => prev + 1080 + Math.floor(Math.random() * 240));
    }
  }, [table.phase, table.roundNumber, table.family]);

  // Play crisp audio cue on phase shifts
  useEffect(() => {
    const key = `${table.roundNumber}:${table.phase}`;
    if (lastSoundPhaseRef.current === key) return;
    lastSoundPhaseRef.current = key;
    if (table.phase === "RESOLVING") {
      playCasinoSfx(table.family.includes("ROULETTE") || table.family === "WHEEL" ? "spin" : "deal", muted);
    } else if (table.phase === "SETTLED") {
      const wonAny = table.myBets?.some((b) => b.status === "WON");
      if (wonAny) {
        playCasinoSfx("win", muted);
        onWalletUpdated();
      } else if (table.myBets?.length) {
        playCasinoSfx("loss", muted);
      }
    }
  }, [table.phase, table.roundNumber, table.family, table.myBets, muted, onWalletUpdated]);

  const secondsLeft = Math.max(0, Math.ceil((table.phaseEndsAt - nowMs) / 1000));
  const timerPct = useMemo(() => {
    if (table.phase !== "BETTING") return table.phase === "RESOLVING" ? 100 : 0;
    const total = Math.max(1, table.roundDurationSec || 14);
    return Math.min(100, Math.max(0, (secondsLeft / total) * 100));
  }, [table.phase, table.roundDurationSec, secondsLeft]);

  const headers = useMemo(
    () => ({
      "Content-Type": "application/json",
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    }),
    [authToken]
  );

  const handlePlaceBet = async (overrideMarket?: string) => {
    const marketKey = overrideMarket || selectedMarket;
    if (!marketKey) return;
    setPlacingBet(true);
    try {
      const res = await fetch(`/api/adsgamon-casino/tables/${table.id}/bet`, {
        method: "POST",
        headers,
        body: JSON.stringify({ marketKey, stake: chipAmount }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Unable to place casino chip.");
      playCasinoSfx("chip", muted);
      if (json.table) onTableUpdated(json.table);
      await onWalletUpdated();
      onNotify("ok", `Placed ${formatNaira(chipAmount)} on ${json.bet?.marketLabel || marketKey}`);
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Bet failed");
    } finally {
      setPlacingBet(false);
    }
  };

  const handleTableAction = async (action: string) => {
    setActing(true);
    try {
      const res = await fetch(`/api/adsgamon-casino/tables/${table.id}/action`, {
        method: "POST",
        headers,
        body: JSON.stringify({ action }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Action unavailable");
      playCasinoSfx(action === "CASHOUT" ? "win" : "deal", muted);
      if (json.table) onTableUpdated(json.table);
      await onWalletUpdated();
      if (action === "CASHOUT" && json.cashedOutMult) {
        onNotify("ok", `Cashed out live at ${json.cashedOutMult}x!`);
      }
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Action failed");
    } finally {
      setActing(false);
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    setSendingChat(true);
    try {
      const res = await fetch(`/api/adsgamon-casino/tables/${table.id}/chat`, {
        method: "POST",
        headers,
        body: JSON.stringify({ text: chatText.trim() }),
      });
      if (res.ok) setChatText("");
    } finally {
      setSendingChat(false);
    }
  };

  const handleSpectateSeat = async () => {
    const target = spectateTargetId || table.seats[0]?.userId;
    if (!target) return;
    try {
      const res = await fetch(`/api/adsgamon-casino/tables/${table.id}/spectate-bet`, {
        method: "POST",
        headers,
        body: JSON.stringify({ backedUserId: target, stake: spectateStake }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Unable to back player seat.");
      await onWalletUpdated();
      onNotify("ok", `Backed ${json.spectatorBet.backedName} @ ${json.spectatorBet.odds}x`);
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Spectator bet failed");
    }
  };

  const backdropSrc = CASINO_BACKDROPS[table.backdropKey] || CASINO_BACKDROPS.salon;
  const myTotalStaked = (table.myBets || []).reduce((s, b) => s + Number(b.stake || 0), 0);
  const myTotalWon = (table.myBets || []).reduce((s, b) => s + Number(b.payout || 0), 0);
  const myOpenCrashBet = (table.myBets || []).some((b) => !b.cashedOutMult && b.status === "ACTIVE");

  return (
    <div className="space-y-4">
      {/* TOP CONSOLE CONTROL BAR */}
      <div className="bg-[#0F172A] border border-yellow-400/25 rounded-2xl p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackToLobby}
            className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-bold text-slate-200 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-yellow-400" />
            All 36 Games
          </button>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-black text-white truncate">{table.gameName}</h2>
            <p className="text-[11px] text-slate-400 truncate">
              {table.tableLabel} · Round #{table.roundNumber} · RTP {table.rtpPct}%
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="text-right">
            <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Cash Wallet</div>
            <div className="text-sm font-black text-yellow-400 tabular-nums">{formatNaira(walletBalance)}</div>
          </div>
          <div className="text-right hidden sm:block">
            <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Live Pot</div>
            <div className="text-sm font-black text-emerald-400 tabular-nums">{formatNaira(table.totalPot)}</div>
          </div>
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? "Unmute table audio" : "Mute table audio"}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-yellow-400" />}
          </button>
        </div>
      </div>

      {/* MAIN SPLIT: HYPER-REALISTIC GAMEPLAY STAGE + LIVE CHAT & BETS RAIL */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-8 space-y-4">
          {/* HD CASINO GAMEPLAY DISPLAY STAGE */}
          <div className="relative rounded-2xl overflow-hidden border border-yellow-400/35 bg-[#070B19] shadow-2xl">
            <img
              src={backdropSrc}
              alt={table.gameName}
              className="absolute inset-0 w-full h-full object-cover opacity-40"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-[#070B19]/85 via-[#070B19]/65 to-[#070B19]/95" />

            <div className="relative z-10 p-4 sm:p-6 space-y-5">
              {/* ROUND STATE & COUNTDOWN BAR */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2.5 py-1 rounded-md text-[11px] font-black uppercase tracking-wider ${
                      table.phase === "BETTING"
                        ? "bg-emerald-500 text-slate-950"
                        : table.phase === "RESOLVING"
                        ? "bg-amber-400 text-slate-950"
                        : table.phase === "PAUSED"
                        ? "bg-red-600 text-white"
                        : "bg-blue-500 text-white"
                    }`}
                  >
                    {table.phase === "BETTING"
                      ? `Betting Open · ${secondsLeft}s`
                      : table.phase === "RESOLVING"
                      ? table.family === "CRASH"
                        ? "Live Flight Climbing"
                        : "Dealer Dealing / Spinning..."
                      : table.phase === "PAUSED"
                      ? "Table Paused by Admin"
                      : "Round Settled"}
                  </span>
                  <span className="text-xs font-bold text-slate-300 tabular-nums">
                    {table.seatsCount}/{table.maxSeats} Seated
                  </span>
                </div>
                <div className="text-[11px] font-mono text-slate-400 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  Seed {table.roundSeedHash.slice(0, 10)}...
                </div>
              </div>

              <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className={`h-full transition-all duration-200 ${
                    table.phase === "BETTING"
                      ? "bg-emerald-400"
                      : table.phase === "RESOLVING"
                      ? "bg-yellow-400"
                      : "bg-blue-400"
                  }`}
                  style={{ width: `${timerPct}%` }}
                />
              </div>

              {/* ---------------- FAMILY-SPECIFIC LIVE STAGE VISUALS ---------------- */}
              <div className="min-h-[250px] flex flex-col items-center justify-center rounded-2xl border border-white/15 bg-black/45 backdrop-blur-sm p-4 sm:p-6">
                {/* 1. BLACKJACK LIVE SHOE */}
                {table.family === "BLACKJACK" && (
                  <div className="w-full space-y-5">
                    <div className="flex flex-col sm:flex-row items-center justify-around gap-6">
                      <div className="text-center space-y-2">
                        <div className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                          House Dealer {table.lastOutcome?.dealerTotal ? `(${table.lastOutcome.dealerTotal})` : ""}
                        </div>
                        <div className="flex items-center justify-center gap-2">
                          {table.phase === "SETTLED" && table.lastOutcome?.dealerCards ? (
                            table.lastOutcome.dealerCards.map((c, idx) => <PlayingCardView key={idx} card={c} />)
                          ) : (
                            <>
                              <PlayingCardView card={table.preState?.dealerUpCards?.[0]} />
                              <PlayingCardView hidden />
                            </>
                          )}
                        </div>
                      </div>

                      <div className="text-center space-y-2">
                        <div className="text-[11px] font-black uppercase tracking-wider text-yellow-400">
                          Your Hand ({table.preState?.playerTotal ?? table.lastOutcome?.basePlayerTotal ?? "?"})
                        </div>
                        <div className="flex items-center justify-center gap-2 flex-wrap">
                          {(table.preState?.playerCards || table.lastOutcome?.basePlayerCards || []).map((c, idx) => (
                            <PlayingCardView key={idx} card={c} />
                          ))}
                        </div>
                      </div>
                    </div>

                    {(table.phase === "BETTING" || table.phase === "RESOLVING") &&
                      (table.myBets || []).some((b) => b.marketKey === "MAIN_HAND") && (
                        <div className="flex items-center justify-center gap-2 pt-2">
                          <button
                            type="button"
                            disabled={acting || table.preState?.stood}
                            onClick={() => handleTableAction("HIT")}
                            className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-black text-xs whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Hit (+Card)
                          </button>
                          <button
                            type="button"
                            disabled={acting || table.preState?.stood}
                            onClick={() => handleTableAction("STAND")}
                            className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-white disabled:opacity-40 text-slate-950 font-black text-xs whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Stand
                          </button>
                          <button
                            type="button"
                            disabled={acting || table.preState?.stood || table.preState?.doubled}
                            onClick={() => handleTableAction("DOUBLE")}
                            className="px-4 py-2 rounded-xl bg-yellow-400 hover:bg-yellow-300 disabled:opacity-40 text-[#0A1128] font-black text-xs whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            Double Down (2x)
                          </button>
                        </div>
                      )}
                  </div>
                )}

                {/* 2. BACCARAT / POKER / HOLDEM / DRAGON TIGER / ANDAR BAHAR / HI-LO */}
                {["BACCARAT", "POKER_3", "POKER_5", "HOLDEM", "DRAGON_TIGER", "ANDAR_BAHAR", "HI_LO_STUDIO"].includes(
                  table.family
                ) && (
                  <div className="w-full space-y-4 text-center">
                    {table.family === "HI_LO_STUDIO" && (
                      <div className="flex items-center justify-center gap-6">
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-bold text-slate-400 uppercase">Anchor Card</div>
                          <PlayingCardView card={table.preState?.anchorCard || table.lastOutcome?.anchorCard} />
                        </div>
                        <div className="text-yellow-400 font-black text-lg">→</div>
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-bold text-yellow-400 uppercase">Next Drawn</div>
                          <PlayingCardView
                            hidden={table.phase !== "SETTLED"}
                            card={table.lastOutcome?.drawnCard}
                          />
                        </div>
                      </div>
                    )}

                    {table.family === "DRAGON_TIGER" && (
                      <div className="flex items-center justify-center gap-8">
                        <div className="space-y-2">
                          <div className="text-xs font-black text-red-400 uppercase">Dragon</div>
                          <PlayingCardView hidden={table.phase !== "SETTLED"} card={table.lastOutcome?.dragonCard} />
                        </div>
                        <div className="text-xl font-black text-yellow-400">VS</div>
                        <div className="space-y-2">
                          <div className="text-xs font-black text-amber-300 uppercase">Tiger</div>
                          <PlayingCardView hidden={table.phase !== "SETTLED"} card={table.lastOutcome?.tigerCard} />
                        </div>
                      </div>
                    )}

                    {table.family === "ANDAR_BAHAR" && (
                      <div className="flex flex-wrap items-center justify-center gap-5">
                        <div className="space-y-1.5">
                          <div className="text-xs font-black text-yellow-400 uppercase">Joker</div>
                          <PlayingCardView hidden={table.phase !== "SETTLED"} card={table.lastOutcome?.jokerCard} />
                        </div>
                        <div className="space-y-1.5">
                          <div className="text-xs font-bold text-slate-300 uppercase">
                            Matched Sequence ({table.lastOutcome?.cardsDealtCount || 0} Cards)
                          </div>
                          <div className="flex items-center gap-1.5">
                            {(table.lastOutcome?.tailCards || []).slice(-4).map((c, idx) => (
                              <PlayingCardView key={idx} card={c} />
                            ))}
                            {!table.lastOutcome?.tailCards?.length && <PlayingCardView hidden />}
                          </div>
                        </div>
                      </div>
                    )}

                    {["BACCARAT", "POKER_3", "POKER_5", "HOLDEM"].includes(table.family) && (
                      <div className="space-y-4">
                        {table.lastOutcome?.communityCards?.length ? (
                          <div className="space-y-1.5">
                            <div className="text-[11px] font-bold text-emerald-300 uppercase">Community Board</div>
                            <div className="flex items-center justify-center gap-1.5 flex-wrap">
                              {table.lastOutcome.communityCards.map((c, idx) => (
                                <PlayingCardView key={idx} card={c} />
                              ))}
                            </div>
                          </div>
                        ) : null}
                        <div className="flex flex-wrap items-center justify-around gap-6">
                          <div className="space-y-1.5">
                            <div className="text-xs font-black text-blue-300 uppercase">
                              {table.family === "BACCARAT"
                                ? `Player (${table.lastOutcome?.playerScore ?? "-"})`
                                : `Player ${table.lastOutcome?.playerRank ? `· ${table.lastOutcome.playerRank}` : ""}`}
                            </div>
                            <div className="flex items-center justify-center gap-1.5">
                              {table.phase === "SETTLED" && table.lastOutcome?.playerCards ? (
                                table.lastOutcome.playerCards.map((c, idx) => <PlayingCardView key={idx} card={c} />)
                              ) : (
                                <>
                                  <PlayingCardView hidden />
                                  <PlayingCardView hidden />
                                </>
                              )}
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <div className="text-xs font-black text-rose-300 uppercase">
                              {table.family === "BACCARAT"
                                ? `Banker (${table.lastOutcome?.bankerScore ?? "-"})`
                                : `House ${table.lastOutcome?.dealerRank ? `· ${table.lastOutcome.dealerRank}` : ""}`}
                            </div>
                            <div className="flex items-center justify-center gap-1.5">
                              {table.phase === "SETTLED" && (table.lastOutcome?.bankerCards || table.lastOutcome?.dealerCards) ? (
                                (table.lastOutcome.bankerCards || table.lastOutcome.dealerCards || []).map((c, idx) => (
                                  <PlayingCardView key={idx} card={c} />
                                ))
                              ) : (
                                <>
                                  <PlayingCardView hidden />
                                  <PlayingCardView hidden />
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* 3. ROULETTE & SPINNING WHEELS */}
                {["ROULETTE", "LIGHTNING_ROULETTE", "WHEEL", "GAME_SHOW"].includes(table.family) && (
                  <div className="flex flex-col sm:flex-row items-center justify-center gap-6 w-full">
                    <div className="relative w-44 h-44 sm:w-48 sm:h-48 shrink-0 flex items-center justify-center">
                      <div
                        className="w-full h-full rounded-full border-8 border-amber-600/80 shadow-2xl transition-transform duration-[2400ms] ease-out flex items-center justify-center"
                        style={{
                          transform: `rotate(${wheelAngle}deg)`,
                          background:
                            "conic-gradient(#065f46 0deg 15deg, #991b1b 15deg 45deg, #0f172a 45deg 75deg, #991b1b 75deg 105deg, #0f172a 105deg 135deg, #991b1b 135deg 165deg, #0f172a 165deg 195deg, #991b1b 195deg 225deg, #0f172a 225deg 255deg, #991b1b 255deg 285deg, #0f172a 285deg 315deg, #991b1b 315deg 345deg, #065f46 345deg 360deg)",
                        }}
                      >
                        <div className="w-24 h-24 rounded-full bg-gradient-to-br from-amber-300 via-amber-500 to-amber-800 border-4 border-amber-200 flex items-center justify-center shadow-inner">
                          <span className="text-xs font-black text-[#0A1128] text-center px-1">
                            {table.phase === "SETTLED"
                              ? table.lastOutcome?.pocket || table.lastOutcome?.sectorLabel || "WIN"
                              : "SPIN"}
                          </span>
                        </div>
                      </div>
                      <div className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-0 h-0 border-l-[8px] border-r-[8px] border-t-[14px] border-l-transparent border-r-transparent border-t-yellow-300" />
                    </div>

                    <div className="space-y-3 text-center sm:text-left max-w-xs">
                      <div className="text-xs font-black uppercase tracking-wider text-yellow-400">
                        {table.phase === "SETTLED" ? "Winning Result" : "Live Studio Wheel"}
                      </div>
                      <div className="text-2xl font-black text-white">
                        {table.lastOutcome?.summary || "Spinning Next Round..."}
                      </div>
                      {table.lastOutcome?.lightningNumbers?.length ? (
                        <div className="flex flex-wrap gap-1.5 justify-center sm:justify-start">
                          {table.lastOutcome.lightningNumbers.map((ln) => (
                            <span
                              key={ln.number}
                              className="px-2 py-1 rounded bg-yellow-400/20 border border-yellow-400/60 text-yellow-300 text-xs font-black tabular-nums"
                            >
                              <Zap className="w-3 h-3 inline mr-0.5" />#{ln.number} {ln.multiplier}x
                            </span>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </div>
                )}

                {/* 4. DICE, CRAPS, SIC BO, FAN TAN & COIN FLIP */}
                {["DICE_CRAPS", "SIC_BO", "DICE_DUEL", "FAN_TAN", "COIN_FLIP"].includes(table.family) && (
                  <div className="text-center space-y-4">
                    {table.family === "COIN_FLIP" ? (
                      <div className="flex flex-col items-center gap-3">
                        <div
                          className={`w-28 h-28 rounded-full border-4 flex items-center justify-center shadow-2xl transition-transform duration-700 ${
                            table.phase === "RESOLVING" ? "animate-spin" : ""
                          } ${
                            table.lastOutcome?.side === "TAILS"
                              ? "bg-gradient-to-br from-slate-200 to-slate-500 border-white text-slate-950"
                              : "bg-gradient-to-br from-yellow-300 to-amber-600 border-yellow-100 text-[#0A1128]"
                          }`}
                        >
                          <div className="text-center">
                            <Crown className="w-8 h-8 mx-auto" />
                            <span className="text-xs font-black uppercase">
                              {table.lastOutcome?.side || "COIN"}
                            </span>
                          </div>
                        </div>
                        <div className="text-base font-black text-white">
                          {table.lastOutcome?.summary || "Place Heads or Tails chip"}
                        </div>
                      </div>
                    ) : table.family === "FAN_TAN" ? (
                      <div className="space-y-3">
                        <div className="flex items-center justify-center gap-3">
                          {[1, 2, 3, 4].map((num) => (
                            <div
                              key={num}
                              className={`w-14 h-14 rounded-full border-2 flex items-center justify-center text-xl font-black tabular-nums ${
                                table.lastOutcome?.remainder === num
                                  ? "bg-yellow-400 border-yellow-200 text-[#0A1128] scale-110 shadow-xl"
                                  : "bg-white/10 border-white/20 text-white"
                              }`}
                            >
                              {num}
                            </div>
                          ))}
                        </div>
                        <div className="text-sm font-black text-white">
                          {table.lastOutcome?.summary || "Macau Porcelain Bead Remainder Ready"}
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="flex items-center justify-center gap-4">
                          {(table.lastOutcome?.dice || (table.family === "SIC_BO" ? [6, 3, 5] : [6, 5])).map(
                            (d, idx) => (
                              <DieFaceView
                                key={idx}
                                val={d}
                                tone={
                                  table.family === "DICE_DUEL"
                                    ? idx === 0
                                      ? "blue"
                                      : "gold"
                                    : "ruby"
                                }
                              />
                            )
                          )}
                        </div>
                        <div className="text-base font-black text-white">
                          {table.lastOutcome?.summary || "Crystal Shaker Ready — Lock Your Chips"}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* 5. CRASH / MINES / PLINKO / TOWER / KENO */}
                {["CRASH", "MINES_GRID", "PLINKO_BUCKETS", "TOWER_CLIMB", "KENO"].includes(table.family) && (
                  <div className="w-full space-y-4 text-center">
                    {table.family === "CRASH" && (
                      <div className="space-y-4">
                        <div className="flex items-center justify-center gap-3">
                          <Rocket
                            className={`w-9 h-9 ${
                              table.phase === "RESOLVING"
                                ? "text-yellow-400 -rotate-12 transition-transform"
                                : table.phase === "SETTLED"
                                ? "text-red-400"
                                : "text-emerald-400"
                            }`}
                          />
                          <div
                            className={`text-4xl sm:text-5xl font-black tabular-nums ${
                              table.phase === "SETTLED" ? "text-red-400" : "text-yellow-300"
                            }`}
                          >
                            {Number(
                              table.phase === "BETTING"
                                ? 1.0
                                : table.lastOutcome?.crashPoint && table.phase === "SETTLED"
                                ? table.lastOutcome.crashPoint
                                : table.currentMultiplier || 1.0
                            ).toFixed(2)}
                            x
                          </div>
                        </div>
                        {table.phase === "RESOLVING" && myOpenCrashBet && (
                          <button
                            type="button"
                            disabled={acting}
                            onClick={() => handleTableAction("CASHOUT")}
                            className="px-6 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm shadow-xl cursor-pointer whitespace-nowrap shrink-0"
                          >
                            EJECT &amp; CASH OUT NOW ({Number(table.currentMultiplier || 1).toFixed(2)}x)
                          </button>
                        )}
                      </div>
                    )}

                    {table.family === "MINES_GRID" && (
                      <div className="space-y-2">
                        <div className="grid grid-cols-5 gap-1.5 max-w-[260px] mx-auto">
                          {Array.from({ length: 25 }, (_, cell) => {
                            const isBomb = table.phase === "SETTLED" && table.lastOutcome?.bombs?.includes(cell);
                            const isGem =
                              table.phase === "SETTLED" &&
                              !isBomb &&
                              cell < (table.lastOutcome?.gemsRevealed || 0) + (table.lastOutcome?.bombs?.length || 0);
                            return (
                              <div
                                key={cell}
                                className={`h-10 rounded-lg border flex items-center justify-center text-xs font-black ${
                                  isBomb
                                    ? "bg-red-600/80 border-red-300 text-white"
                                    : isGem
                                    ? "bg-emerald-500/80 border-emerald-200 text-slate-950"
                                    : "bg-white/10 border-white/15 text-slate-300"
                                }`}
                              >
                                {isBomb ? "💣" : isGem ? "💎" : "•"}
                              </div>
                            );
                          })}
                        </div>
                        <div className="text-xs font-bold text-slate-200">
                          {table.lastOutcome?.summary || "Select Jewel Depth (2, 4, or 7 Safe Gems)"}
                        </div>
                      </div>
                    )}

                    {table.family === "KENO" && (
                      <div className="space-y-3">
                        <div className="flex flex-wrap justify-center gap-1.5 max-w-md mx-auto">
                          {(table.lastOutcome?.drawn || [7, 14, 21, 33, 42, 55, 64, 72, 79, 80]).map((ball) => (
                            <span
                              key={ball}
                              className="w-8 h-8 rounded-full bg-gradient-to-b from-yellow-300 to-amber-600 text-[#0A1128] font-black text-xs flex items-center justify-center shadow tabular-nums"
                            >
                              {ball}
                            </span>
                          ))}
                        </div>
                        <div className="text-xs font-bold text-slate-200">
                          {table.lastOutcome?.summary || "80-Ball Blower Ready"}
                        </div>
                      </div>
                    )}

                    {(table.family === "PLINKO_BUCKETS" || table.family === "TOWER_CLIMB") && (
                      <div className="space-y-3">
                        <div className="flex items-center justify-center gap-2 flex-wrap">
                          {(table.family === "PLINKO_BUCKETS"
                            ? ["16x", "4.2x", "1.4x", "4.2x", "16x"]
                            : ["F1", "F2 (1.85x)", "F4 (3.9x)", "F6 (9.5x)"]
                          ).map((lbl, idx) => (
                            <div
                              key={idx}
                              className="px-3 py-2 rounded-lg bg-white/10 border border-yellow-400/40 text-xs font-black text-yellow-300"
                            >
                              {lbl}
                            </div>
                          ))}
                        </div>
                        <div className="text-base font-black text-white">
                          {table.lastOutcome?.summary || "Place your chips on the multiplier zone"}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* 6. 5x3 SLOTS & 75-BALL BINGO */}
                {table.family === "SLOT_5X3" && (
                  <div className="w-full space-y-3">
                    <div className="grid grid-cols-5 gap-2 max-w-md mx-auto">
                      {(table.lastOutcome?.reels || [
                        ["BAR", "CROWN", "RUBY", "DIAMOND", "ACE"],
                        ["CROWN", "CROWN", "CROWN", "DIAMOND", "BAR"],
                        ["ACE", "CHALICE", "DIAMOND", "RUBY", "CROWN"],
                      ]).map((row, rIdx) =>
                        row.map((symId, cIdx) => {
                          const sym = SLOT_VISUALS[symId] || SLOT_VISUALS.ACE;
                          return (
                            <div
                              key={`${rIdx}-${cIdx}`}
                              className={`h-14 sm:h-16 rounded-xl border-2 flex flex-col items-center justify-center ${
                                rIdx === 1 ? "ring-2 ring-yellow-400/70 " : ""
                              }${sym.color} ${table.phase === "RESOLVING" ? "animate-bounce" : ""}`}
                            >
                              <span className="text-xl leading-none">{sym.glyph}</span>
                              <span className="text-[8px] font-black tracking-wider mt-1">{sym.label}</span>
                            </div>
                          );
                        })
                      )}
                    </div>
                    <div className="text-center text-sm font-black text-yellow-300">
                      {table.lastOutcome?.summary || "25-Payline Multiplayer Cabinet Ready"}
                    </div>
                  </div>
                )}

                {table.family === "BINGO" && (
                  <div className="w-full space-y-3 text-center">
                    <div className="grid grid-cols-5 gap-2 max-w-sm mx-auto">
                      {["B", "I", "N", "G", "O"].map((ltr) => (
                        <div
                          key={ltr}
                          className={`py-2 rounded-xl border font-black ${
                            table.lastOutcome?.topLetter === ltr
                              ? "bg-yellow-400 text-[#0A1128] border-yellow-200"
                              : "bg-white/10 text-white border-white/20"
                          }`}
                        >
                          <div className="text-base">{ltr}</div>
                          <div className="text-[10px] opacity-80 tabular-nums">
                            {table.lastOutcome?.counts?.[ltr] ?? "-"} calls
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="text-xs font-bold text-slate-200">
                      {table.lastOutcome?.summary || "75-Ball Bingo Cage Ready"}
                    </div>
                  </div>
                )}

                {/* MY SETTLED PAYOUT CALLOUT */}
                {table.phase === "SETTLED" && (table.myBets || []).length > 0 && (
                  <div
                    className={`mt-4 px-4 py-2 rounded-xl border text-xs font-black flex items-center gap-2 ${
                      myTotalWon > 0
                        ? "bg-emerald-500/20 border-emerald-400 text-emerald-200"
                        : "bg-slate-900/90 border-white/15 text-slate-300"
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    {myTotalWon > 0
                      ? `You won ${formatNaira(myTotalWon)} on ${formatNaira(myTotalStaked)} staked!`
                      : `Round complete (${formatNaira(myTotalStaked)} staked) — Next round opens shortly!`}
                  </div>
                )}
              </div>

              {/* SEATED MULTIPLAYER AVATAR STRIP */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2">
                {table.seats.map((seat) => {
                  const seatBet = table.bets
                    .filter((b) => b.userId === seat.userId)
                    .reduce((s, b) => s + Number(b.stake || 0), 0);
                  return (
                    <div
                      key={seat.userId}
                      className={`p-2 rounded-xl border text-xs ${
                        !seat.isAi
                          ? "bg-yellow-400/10 border-yellow-400/50"
                          : "bg-black/40 border-white/10"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-full bg-[#1E3A8A] text-white font-black text-[10px] flex items-center justify-center shrink-0">
                          {seat.avatarCode}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-white truncate text-[11px]">{seat.name}</div>
                          <div className="text-[10px] text-slate-400 tabular-nums">
                            {seatBet > 0 ? `Bet ${formatNaira(seatBet)}` : "Waiting"}
                          </div>
                        </div>
                      </div>
                      {seat.lastWin > 0 && (
                        <div className="mt-1 text-[10px] font-black text-emerald-400 tabular-nums">
                          Won {formatNaira(seat.lastWin)}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* IN-BUILT BETTING FELT MAT & CHIP SELECTOR */}
          <div className="bg-[#0F172A] border border-yellow-400/25 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-black text-white">Place Live Table Chips</h3>
                <p className="text-[11px] text-slate-400">{table.rulesSummary}</p>
              </div>
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-300 tabular-nums">
                <span>Min {formatNaira(table.minStake)}</span>
                <span>·</span>
                <span>Max {formatNaira(table.maxStake)}</span>
              </div>
            </div>

            {/* CHIP DENOMINATIONS */}
            <div className="flex flex-wrap items-center gap-2">
              {CHIP_DENOMINATIONS.map((c) => {
                const active = chipAmount === c.value;
                return (
                  <button
                    key={c.value}
                    type="button"
                    onClick={() => {
                      setChipAmount(c.value);
                      playCasinoSfx("chip", muted);
                    }}
                    className={`w-14 h-14 rounded-full border-4 font-black text-[11px] tabular-nums shadow-lg transition-transform cursor-pointer flex items-center justify-center ${
                      c.bg
                    } ${active ? "scale-110 ring-2 ring-yellow-300" : "opacity-85 hover:opacity-100"}`}
                  >
                    ₦{c.value >= 1000 ? `${c.value / 1000}K` : c.value}
                  </button>
                );
              })}

              <div className="flex items-center gap-1.5 ml-auto">
                <button
                  type="button"
                  onClick={() => setChipAmount((v) => Math.min(table.maxStake, Math.max(table.minStake, v * 2)))}
                  className="px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-slate-200 cursor-pointer"
                >
                  2x
                </button>
                <input
                  type="number"
                  min={table.minStake}
                  max={table.maxStake}
                  value={chipAmount}
                  onChange={(e) => setChipAmount(Math.max(0, Number(e.target.value)))}
                  className="w-28 bg-[#0A1128] border border-white/15 rounded-lg px-2.5 py-2 text-xs font-black text-white tabular-nums outline-none focus:border-yellow-400"
                />
              </div>
            </div>

            {/* CLICKABLE FELT BETTING MARKETS */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
              {table.markets.map((m) => {
                const selected = selectedMarket === m.key;
                const myMarketStake = (table.myBets || [])
                  .filter((b) => b.marketKey === m.key)
                  .reduce((s, b) => s + Number(b.stake || 0), 0);

                return (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setSelectedMarket(m.key)}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      selected
                        ? "bg-emerald-950/70 border-yellow-400 shadow-lg"
                        : "bg-[#0A1128] border-white/10 hover:border-white/30"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-black text-white truncate">{m.shortLabel}</span>
                      <span className="text-[11px] font-black text-yellow-400 tabular-nums shrink-0">
                        {m.oddsHint}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400 mt-1 truncate">{m.label}</div>
                    {myMarketStake > 0 && (
                      <div className="mt-1.5 text-[10px] font-black text-emerald-400 tabular-nums">
                        Your Chip: {formatNaira(myMarketStake)}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="text-xs text-slate-300">
                Selected:{" "}
                <strong className="text-yellow-400">
                  {table.markets.find((m) => m.key === selectedMarket)?.label || selectedMarket}
                </strong>{" "}
                · Stake <strong className="text-white tabular-nums">{formatNaira(chipAmount)}</strong>
              </div>
              <button
                type="button"
                disabled={placingBet || table.phase !== "BETTING"}
                onClick={() => handlePlaceBet()}
                className="px-6 py-3 rounded-xl bg-yellow-400 hover:bg-yellow-300 disabled:opacity-45 text-[#0A1128] font-black text-xs flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer shadow-lg"
              >
                <Coins className="w-4 h-4" />
                {placingBet
                  ? "Placing Chip..."
                  : table.phase === "BETTING"
                  ? `Place ${formatNaira(chipAmount)} Real Bet`
                  : "Waiting Next Round..."}
              </button>
            </div>
          </div>

          {/* BEAD ROAD / RECENT 14 OUTCOMES */}
          <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-white uppercase tracking-wider">
                Live Table Outcome History
              </span>
              <span className="text-[11px] text-slate-400">Provably Fair SHA-256 Seed</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {table.recentOutcomes.length === 0 ? (
                <span className="text-xs text-slate-500">First round settling shortly...</span>
              ) : (
                table.recentOutcomes.map((ro) => (
                  <div
                    key={ro.roundNumber}
                    className="px-2.5 py-1 rounded-lg bg-[#0A1128] border border-white/10 text-[11px] font-bold text-slate-200 tabular-nums"
                  >
                    <span className="text-slate-500 mr-1">#{ro.roundNumber}</span>
                    {ro.summary}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* RIGHT RAIL: LIVE MULTIPLAYER ACTION FEED + SPECTATOR BACKING + TABLE CHAT */}
        <div className="xl:col-span-4 space-y-4">
          {/* LIVE TABLE WAGERS */}
          <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-black text-white uppercase tracking-wider flex items-center gap-1.5">
                <Users className="w-4 h-4 text-yellow-400" />
                Live Table Bets ({table.bets.length})
              </h3>
              <span className="text-xs font-black text-emerald-400 tabular-nums">{formatNaira(table.totalPot)}</span>
            </div>

            <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
              {table.bets.length === 0 ? (
                <div className="text-xs text-slate-500 py-4 text-center">
                  Chips opening — AI &amp; human players wagering live...
                </div>
              ) : (
                [...table.bets].reverse().map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#0A1128] border border-white/5 text-[11px]"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-white truncate">
                        {b.playerName}{" "}
                        {b.isAi && <span className="text-[9px] text-slate-400">[AI]</span>}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">{b.marketLabel}</div>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <div className="font-bold text-slate-200">{formatNaira(b.stake)}</div>
                      {b.status === "WON" && (
                        <div className="text-[10px] font-black text-emerald-400">
                          +{formatNaira(b.payout)}
                        </div>
                      )}
                      {b.cashedOutMult && b.status === "ACTIVE" && (
                        <div className="text-[10px] font-black text-yellow-400">
                          @{b.cashedOutMult}x
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* SPECTATOR SEAT BACKING */}
          <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-4 space-y-3">
            <h3 className="text-xs font-black text-white uppercase tracking-wider flex items-center gap-1.5">
              <Trophy className="w-4 h-4 text-yellow-400" />
              Back Top Seated Player
            </h3>
            <p className="text-[11px] text-slate-400">
              Back which seated player earns the highest payout this round.
            </p>
            <div className="flex gap-2">
              <select
                value={spectateTargetId || table.seats[0]?.userId || ""}
                onChange={(e) => setSpectateTargetId(e.target.value)}
                className="flex-1 bg-[#0A1128] border border-white/15 rounded-lg px-2.5 py-2 text-xs text-white outline-none"
              >
                {table.seats.map((s) => (
                  <option key={s.userId} value={s.userId}>
                    {s.name}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={100}
                max={100000}
                value={spectateStake}
                onChange={(e) => setSpectateStake(Number(e.target.value))}
                className="w-24 bg-[#0A1128] border border-white/15 rounded-lg px-2 py-2 text-xs text-white tabular-nums outline-none"
              />
            </div>
            <button
              type="button"
              disabled={table.phase !== "BETTING"}
              onClick={handleSpectateSeat}
              className="w-full py-2 rounded-xl bg-[#1E3A8A] hover:bg-blue-700 disabled:opacity-45 text-white text-xs font-bold cursor-pointer"
            >
              Back Selected Seat
            </button>
          </div>

          {/* LIVE MULTIPLAYER CHAT */}
          <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-4 space-y-3">
            <h3 className="text-xs font-black text-white uppercase tracking-wider flex items-center gap-1.5">
              <MessageSquare className="w-4 h-4 text-yellow-400" />
              Table Chat
            </h3>
            <div className="max-h-48 overflow-y-auto space-y-2 pr-1">
              {table.chat.map((c) => (
                <div key={c.id} className="text-xs">
                  <span className={`font-black mr-1.5 ${c.isAi ? "text-yellow-400" : "text-emerald-400"}`}>
                    {c.name}:
                  </span>
                  <span className="text-slate-300">{c.text}</span>
                </div>
              ))}
            </div>
            <form onSubmit={handleSendChat} className="flex gap-2">
              <input
                type="text"
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder="Message table..."
                className="flex-1 bg-[#0A1128] border border-white/15 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-yellow-400"
              />
              <button
                type="submit"
                disabled={sendingChat}
                className="px-3 py-2 rounded-lg bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-xs cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
