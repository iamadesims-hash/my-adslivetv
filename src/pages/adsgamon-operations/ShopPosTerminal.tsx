import React, { useState } from "react";
import {
  Printer,
  QrCode,
  CheckCircle2,
  Banknote,
  Calculator,
  Search,
  Trash2,
  Receipt,
  ShieldCheck,
} from "lucide-react";
import {
  AdSGamOnMatch,
  BetSlipLeg,
  BetTicket,
  ShopState,
  computeClientBetSummary,
  formatNaira,
} from "../../components/adsgamon/types";

interface ShopPosTerminalProps {
  shop: ShopState;
  matches: AdSGamOnMatch[];
  bets: BetTicket[];
  onLoadBookingCode: (code: string) => Promise<BetSlipLeg[] | null>;
  onIssueShopTicket: (legs: BetSlipLeg[], stake: number) => Promise<BetTicket | null>;
  onValidateTicket: (ticketCode: string) => Promise<BetTicket | null>;
  onPayoutTicket: (ticketCode: string) => Promise<void>;
  onReconcileShift: (countedCash: number) => Promise<void>;
}

const KEYPAD_MARKETS = [
  { label: "1", marketKey: "1X2", selectionKey: "1", name: "Home Win (1)" },
  { label: "X", marketKey: "1X2", selectionKey: "X", name: "Draw (X)" },
  { label: "2", marketKey: "1X2", selectionKey: "2", name: "Away Win (2)" },
  { label: "GG", marketKey: "GG_NG", selectionKey: "GG", name: "Both Score (GG)" },
  { label: "OV2.5", marketKey: "OU_2.5", selectionKey: "OVER_2.5", name: "Over 2.5 Goals" },
  { label: "UN2.5", marketKey: "OU_2.5", selectionKey: "UNDER_2.5", name: "Under 2.5 Goals" },
];

export const ShopPosTerminal: React.FC<ShopPosTerminalProps> = ({
  shop,
  matches,
  bets,
  onLoadBookingCode,
  onIssueShopTicket,
  onValidateTicket,
  onPayoutTicket,
  onReconcileShift,
}) => {
  const [bookingCodeInput, setBookingCodeInput] = useState("ADG-8492X");
  const [posLegs, setPosLegs] = useState<BetSlipLeg[]>([]);
  const [stakeInput, setStakeInput] = useState("1000");
  const [matchIndexInput, setMatchIndexInput] = useState("1");
  const [validateCodeInput, setValidateCodeInput] = useState("");
  const [validatedTicket, setValidatedTicket] = useState<BetTicket | null>(null);
  const [printedTicket, setPrintedTicket] = useState<BetTicket | null>(null);
  const [countedCashInput, setCountedCashInput] = useState(String(shop.drawerBalance));
  const [busy, setBusy] = useState(false);

  const activeMatches = matches.filter((m) => !m.isSuspended && m.status !== "FINISHED").slice(0, 18);
  const quote = computeClientBetSummary({
    legs: posLegs,
    mode: posLegs.length > 1 ? "MULTIPLE" : "SINGLE",
    systemType: "Yankee",
    stake: Number(stakeInput || 0),
  });

  const handleLoadCode = async () => {
    if (!bookingCodeInput.trim()) return;
    setBusy(true);
    try {
      const loaded = await onLoadBookingCode(bookingCodeInput.trim());
      if (loaded) setPosLegs(loaded);
    } finally {
      setBusy(false);
    }
  };

  const handleQuickKeypadPick = (marketDef: (typeof KEYPAD_MARKETS)[number]) => {
    const idx = Math.max(0, Math.min(activeMatches.length - 1, Number(matchIndexInput || 1) - 1));
    const match = activeMatches[idx];
    if (!match) return;
    const market = match.markets.find((mk) => mk.marketKey === marketDef.marketKey);
    const sel = market?.selections.find((s) => s.key === marketDef.selectionKey) || market?.selections[0];
    if (!sel) return;

    const newLeg: BetSlipLeg = {
      matchId: match.id,
      matchName: `${match.homeTeam} vs ${match.awayTeam}`,
      league: match.league,
      marketKey: marketDef.marketKey,
      selectionKey: sel.key,
      selectionName: sel.label,
      odds: sel.odds,
      isBanker: false,
    };

    setPosLegs((prev) => {
      const filtered = prev.filter((l) => l.matchId !== match.id);
      return [...filtered, newLeg];
    });
  };

  const handleAcceptCashAndIssue = async () => {
    const stake = Number(stakeInput || 0);
    if (posLegs.length === 0 || stake < 50) return;
    setBusy(true);
    try {
      const issued = await onIssueShopTicket(posLegs, stake);
      if (issued) {
        setPrintedTicket(issued);
        setPosLegs([]);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* SHOP HEADER KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#0F172A] border border-yellow-400/30 rounded-xl p-3.5">
          <span className="text-[11px] font-medium text-yellow-400">Shop Terminal</span>
          <p className="text-sm font-bold text-white mt-0.5 truncate">{shop.name}</p>
          <span className="text-[11px] text-slate-400 font-mono">
            {shop.shopCode} · {shop.cashierName}
          </span>
        </div>
        <div className="bg-[#0F172A] border border-emerald-500/30 rounded-xl p-3.5">
          <span className="text-[11px] font-medium text-emerald-400">Cash Drawer</span>
          <p className="text-lg font-bold text-emerald-400 font-mono tabular-nums mt-0.5">
            {formatNaira(shop.drawerBalance)}
          </p>
          <span className="text-[11px] text-slate-400 font-mono tabular-nums">
            Cash-In: {formatNaira(shop.cashInTotal)}
          </span>
        </div>
        <div className="bg-[#0F172A] border border-blue-500/30 rounded-xl p-3.5">
          <span className="text-[11px] font-medium text-blue-300">Tickets Issued</span>
          <p className="text-lg font-bold text-white font-mono tabular-nums mt-0.5">
            {shop.ticketsIssued}
          </p>
          <span className="text-[11px] text-slate-400">80mm Thermal POS</span>
        </div>
        <div className="bg-[#0F172A] border border-red-500/30 rounded-xl p-3.5">
          <span className="text-[11px] font-medium text-red-400">Counter Payouts</span>
          <p className="text-lg font-bold text-white font-mono tabular-nums mt-0.5">
            {formatNaira(shop.payoutsTotal)}
          </p>
          <span className="text-[11px] text-slate-400 font-mono tabular-nums">
            Float: {formatNaira(shop.openingFloat)}
          </span>
        </div>
      </div>

      {/* POS 2-COLUMN WORKBENCH */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* LEFT: QUICK BOOKING LOAD + NUMERIC KEYPAD + FIXTURE INDEX */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-[#0F172A] border border-white/10 rounded-xl p-4 space-y-3">
            <h4 className="text-xs font-bold text-yellow-400 flex items-center gap-1.5">
              <QrCode className="w-4 h-4" /> Quick-Load Customer Booking Code
            </h4>
            <div className="flex gap-2">
              <input
                type="text"
                value={bookingCodeInput}
                onChange={(e) => setBookingCodeInput(e.target.value.toUpperCase())}
                placeholder="Enter Booking Code (e.g. ADG-8492X)"
                className="flex-1 bg-[#0A1128] border border-white/15 rounded-lg px-3 py-2 text-xs font-mono font-bold text-yellow-300 outline-none focus:border-yellow-400"
              />
              <button
                type="button"
                disabled={busy}
                onClick={handleLoadCode}
                className="px-4 py-2 rounded-lg bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-bold text-xs whitespace-nowrap shrink-0"
              >
                Load Code
              </button>
            </div>
          </div>

          <div className="bg-[#0F172A] border border-white/10 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                <Calculator className="w-4 h-4 text-yellow-400" /> Rapid Cashier Keypad
              </h4>
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-400">Event #</span>
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, activeMatches.length)}
                  value={matchIndexInput}
                  onChange={(e) => setMatchIndexInput(e.target.value)}
                  className="w-16 bg-[#0A1128] border border-yellow-400/40 rounded-lg px-2 py-1 font-mono font-bold text-yellow-300 text-center"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
              {KEYPAD_MARKETS.map((km) => (
                <button
                  key={km.label}
                  type="button"
                  onClick={() => handleQuickKeypadPick(km)}
                  className="py-2.5 rounded-lg bg-[#1E3A8A]/70 hover:bg-yellow-400 hover:text-[#0A1128] border border-blue-400/30 text-white font-mono font-bold text-xs transition-all whitespace-nowrap shrink-0"
                  title={km.name}
                >
                  {km.label}
                </button>
              ))}
            </div>

            <div className="max-h-56 overflow-y-auto divide-y divide-white/5 border border-white/10 rounded-lg">
              {activeMatches.map((m, i) => (
                <div
                  key={m.id}
                  onClick={() => setMatchIndexInput(String(i + 1))}
                  className={`px-3 py-2 flex items-center justify-between text-xs cursor-pointer transition-colors ${
                    Number(matchIndexInput) === i + 1 ? "bg-yellow-400/15" : "hover:bg-white/5"
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-6 h-5 rounded bg-yellow-400 text-[#0A1128] font-mono font-bold text-[11px] flex items-center justify-center shrink-0">
                      {i + 1}
                    </span>
                    <span className="font-semibold text-white truncate">
                      {m.homeTeam} vs {m.awayTeam}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-slate-400 shrink-0">{m.league}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-[#0F172A] border border-white/10 rounded-xl p-4 space-y-3">
              <h4 className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
                <Search className="w-4 h-4" /> Ticket Validator &amp; Cash Payout
              </h4>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={validateCodeInput}
                  onChange={(e) => setValidateCodeInput(e.target.value.toUpperCase())}
                  placeholder="ADG-TKT-66192"
                  className="flex-1 bg-[#0A1128] border border-white/15 rounded-lg px-2.5 py-2 text-xs font-mono text-white"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!validateCodeInput.trim()) return;
                    const t = await onValidateTicket(validateCodeInput.trim());
                    setValidatedTicket(t);
                  }}
                  className="px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold whitespace-nowrap shrink-0"
                >
                  Verify
                </button>
              </div>
              {bets[1] && (
                <button
                  type="button"
                  onClick={() => setValidateCodeInput(bets[1].ticketCode)}
                  className="text-[11px] text-yellow-400 underline font-mono"
                >
                  Sample won ticket: {bets[1].ticketCode}
                </button>
              )}
              {validatedTicket && (
                <div className="bg-[#0A1128] border border-white/15 rounded-lg p-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-white">{validatedTicket.ticketCode}</span>
                    <span className="font-mono text-[11px] text-emerald-300 font-bold">
                      {validatedTicket.status}
                    </span>
                  </div>
                  <p className="text-slate-300 font-mono tabular-nums">
                    Stake: {formatNaira(validatedTicket.stake)} · Return:{" "}
                    <b className="text-emerald-400">
                      {formatNaira(validatedTicket.settledPayout || validatedTicket.potentialPayout)}
                    </b>
                  </p>
                  {["WON", "CUT1_WON"].includes(validatedTicket.status) && !validatedTicket.shopPaidOut && (
                    <button
                      type="button"
                      onClick={async () => {
                        await onPayoutTicket(validatedTicket.ticketCode);
                        const refreshed = await onValidateTicket(validatedTicket.ticketCode);
                        setValidatedTicket(refreshed);
                      }}
                      className="w-full py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#0A1128] font-bold text-xs"
                    >
                      Pay Out Cash ({formatNaira(validatedTicket.settledPayout)})
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="bg-[#0F172A] border border-white/10 rounded-xl p-4 space-y-3">
              <h4 className="text-xs font-bold text-yellow-400 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" /> End-of-Shift Cash Reconciliation
              </h4>
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">
                  Counted Cash (Expected {formatNaira(shop.drawerBalance)})
                </label>
                <input
                  type="number"
                  value={countedCashInput}
                  onChange={(e) => setCountedCashInput(e.target.value)}
                  className="w-full bg-[#0A1128] border border-white/15 rounded-lg px-3 py-2 text-xs font-mono font-bold text-white"
                />
              </div>
              <button
                type="button"
                onClick={() => onReconcileShift(Number(countedCashInput || 0))}
                className="w-full py-2 rounded-lg bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-bold text-xs"
              >
                Close &amp; Reconcile Shift
              </button>
              {shop.reconciliations[0] && (
                <div className="text-[11px] font-mono tabular-nums text-slate-300 bg-[#0A1128] rounded-lg p-2 border border-white/10">
                  Last Variance:{" "}
                  <b className={shop.reconciliations[0].variance === 0 ? "text-emerald-400" : "text-yellow-300"}>
                    {formatNaira(shop.reconciliations[0].variance)}
                  </b>{" "}
                  · {shop.reconciliations[0].ticketsIssued} tickets
                </div>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT: POS COUNTER TICKET CART & PRINTABLE THERMAL PREVIEW */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-[#0F172A] border border-yellow-400/50 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-white flex items-center gap-1.5">
                <Receipt className="w-4 h-4 text-yellow-400" /> POS Counter Slip ({posLegs.length})
              </h4>
              {posLegs.length > 0 && (
                <button
                  type="button"
                  onClick={() => setPosLegs([])}
                  className="text-xs text-red-400 hover:text-red-300 flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Clear
                </button>
              )}
            </div>

            {posLegs.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400 border border-dashed border-white/15 rounded-xl">
                Load a Booking Code or select an Event # and keypad pick to build a retail ticket.
              </div>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {posLegs.map((leg) => (
                  <div
                    key={`${leg.matchId}-${leg.marketKey}-${leg.selectionKey}`}
                    className="bg-[#0A1128] border border-white/10 rounded-lg p-2.5 flex items-center justify-between text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-white truncate">{leg.selectionName}</p>
                      <p className="text-[11px] text-slate-400 truncate">{leg.matchName}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono font-bold text-yellow-400 tabular-nums">{leg.odds.toFixed(2)}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setPosLegs((prev) => prev.filter((item) => item.matchId !== leg.matchId))
                        }
                        className="text-slate-500 hover:text-red-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-2 border-t border-white/10 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400">Cash Stake (NGN)</span>
                <input
                  type="number"
                  min={50}
                  value={stakeInput}
                  onChange={(e) => setStakeInput(e.target.value)}
                  className="w-32 bg-[#0A1128] border border-yellow-400/40 rounded-lg px-2.5 py-1.5 text-right font-mono font-bold text-white tabular-nums"
                />
              </div>
              <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                <span className="text-slate-400">Total Odds / Acca Bonus</span>
                <span className="text-yellow-400 font-bold">
                  {quote.totalOdds.toFixed(2)}x (+{quote.bonusPercent}%)
                </span>
              </div>
              <div className="flex items-center justify-between text-sm font-bold">
                <span className="text-white">Max Payout</span>
                <span className="text-emerald-400 font-mono tabular-nums">
                  {formatNaira(quote.potentialPayout)}
                </span>
              </div>
              <button
                type="button"
                disabled={busy || posLegs.length === 0}
                onClick={handleAcceptCashAndIssue}
                className="w-full py-3 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-bold text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Banknote className="w-4 h-4" /> Accept Cash &amp; Print Thermal Ticket
              </button>
            </div>
          </div>

          {printedTicket && (
            <div className="bg-white text-[#0A1128] rounded-xl p-4 shadow-xl font-mono text-xs space-y-2 border-2 border-yellow-400">
              <div className="flex items-center justify-between border-b border-dashed border-slate-400 pb-2">
                <div>
                  <p className="font-black text-sm">ADSGAMON RETAIL POS</p>
                  <p className="text-[10px] text-slate-600">{shop.name} · {shop.shopCode}</p>
                </div>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-2.5 py-1 rounded bg-[#0A1128] text-yellow-400 font-sans font-bold text-[11px] flex items-center gap-1"
                >
                  <Printer className="w-3.5 h-3.5" /> Print
                </button>
              </div>
              <div className="flex justify-between text-[11px]">
                <span>TICKET: <b>{printedTicket.ticketCode}</b></span>
                <span>{new Date(printedTicket.createdAt).toLocaleTimeString()}</span>
              </div>
              <div className="border-y border-dashed border-slate-400 py-2 space-y-1">
                {printedTicket.legs.map((l, idx) => (
                  <div key={idx} className="flex justify-between gap-2 text-[11px]">
                    <span className="truncate">{l.matchName} ({l.selectionName})</span>
                    <b>{l.odds.toFixed(2)}</b>
                  </div>
                ))}
              </div>
              <div className="flex justify-between tabular-nums">
                <span>Cash Paid:</span>
                <b>{formatNaira(printedTicket.stake)}</b>
              </div>
              <div className="flex justify-between text-sm font-black tabular-nums">
                <span>POTENTIAL WIN:</span>
                <span>{formatNaira(printedTicket.potentialPayout)}</span>
              </div>
              <div className="pt-2 flex items-center justify-between gap-3 border-t border-dashed border-slate-400">
                <svg
                  width="64"
                  height="64"
                  viewBox="0 0 21 21"
                  aria-label="Ticket QR code"
                  className="border border-slate-300 p-0.5 bg-white shrink-0"
                >
                  {Array.from({ length: 21 * 21 }).map((_, idx) => {
                    const r = Math.floor(idx / 21);
                    const c = idx % 21;
                    const inTopLeft = r < 7 && c < 7;
                    const inTopRight = r < 7 && c >= 14;
                    const inBottomLeft = r >= 14 && c < 7;
                    const isFinder = (inTopLeft || inTopRight || inBottomLeft) && (
                      (r % 14 === 0 || r % 14 === 6 || c % 14 === 0 || c % 14 === 6) ||
                      ((r % 14 >= 2 && r % 14 <= 4) && (c % 14 >= 2 && c % 14 <= 4))
                    );
                    const charCode = printedTicket.ticketCode.charCodeAt(idx % printedTicket.ticketCode.length) || 42;
                    const filled = inTopLeft || inTopRight || inBottomLeft
                      ? isFinder
                      : ((charCode + r * 7 + c * 13) % 3 === 0);
                    return filled ? <rect key={idx} x={c} y={r} width={1} height={1} fill="#0A1128" /> : null;
                  })}
                </svg>
                <div className="flex-1 flex flex-col items-center">
                  <svg width="160" height="32" viewBox="0 0 160 32" aria-label="Ticket barcode">
                    {Array.from({ length: 26 }).map((_, idx) => (
                      <rect
                        key={idx}
                        x={idx * 6}
                        y={0}
                        width={idx % 3 === 0 ? 4 : 2}
                        height={32}
                        fill="#0A1128"
                      />
                    ))}
                  </svg>
                  <span className="text-[10px] tracking-widest mt-1">{printedTicket.ticketCode}</span>
                </div>
              </div>
              <div className="flex items-center justify-center gap-1 text-[10px] text-emerald-700 font-bold">
                <CheckCircle2 className="w-3 h-3" /> Validated Official QR Receipt
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
