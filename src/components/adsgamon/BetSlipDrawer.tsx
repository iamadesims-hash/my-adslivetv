import React, { useState } from "react";
import {
  Trash2,
  ShieldCheck,
  Ticket,
  Sparkles,
  Copy,
  Check,
  QrCode,
  ArrowRightLeft,
  ChevronDown,
  ChevronUp,
  Coins,
  Zap,
} from "lucide-react";
import {
  BetMode,
  BetSlipLeg,
  BetTicket,
  BookingCodeRecord,
  SystemBetType,
  AdSGamOnWallet,
  computeClientBetSummary,
  formatNaira,
} from "./types";

interface BetSlipDrawerProps {
  legs: BetSlipLeg[];
  onRemoveLeg: (matchId: string, marketKey: string, selectionKey: string) => void;
  onToggleBanker: (matchId: string, marketKey: string, selectionKey: string) => void;
  onClearSlip: () => void;
  onPlaceBet: (params: {
    mode: BetMode;
    systemType: SystemBetType;
    stake: number;
    useBonusWallet: boolean;
    acceptOddsChanges: boolean;
  }) => Promise<void>;
  onGenerateBookingCode: (mode: BetMode) => Promise<BookingCodeRecord | null>;
  onLoadBookingCode: (code: string) => Promise<boolean>;
  wallet: AdSGamOnWallet;
  openBets: BetTicket[];
  onCashoutBet: (betId: string, fraction: number) => Promise<void>;
  editingTicket: BetTicket | null;
  onCancelEditTicket: () => void;
  onCommitEditTicket: () => Promise<void>;
  placing: boolean;
  mobileDrawerOpen: boolean;
  setMobileDrawerOpen: (open: boolean) => void;
}

export const BetSlipDrawer: React.FC<BetSlipDrawerProps> = ({
  legs,
  onRemoveLeg,
  onToggleBanker,
  onClearSlip,
  onPlaceBet,
  onGenerateBookingCode,
  onLoadBookingCode,
  wallet,
  openBets,
  onCashoutBet,
  editingTicket,
  onCancelEditTicket,
  onCommitEditTicket,
  placing,
  mobileDrawerOpen,
  setMobileDrawerOpen,
}) => {
  const [rightTab, setRightTab] = useState<"SLIP" | "CASHOUT">("SLIP");
  const [mode, setMode] = useState<BetMode>("MULTIPLE");
  const [systemType, setSystemType] = useState<SystemBetType>("Yankee");
  const [stakeInput, setStakeInput] = useState<string>("1000");
  const [useBonusWallet, setUseBonusWallet] = useState(false);
  const [acceptOddsChanges, setAcceptOddsChanges] = useState(true);
  const [bookingCodeInput, setBookingCodeInput] = useState("");
  const [generatedCode, setGeneratedCode] = useState<BookingCodeRecord | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [cashoutFractions, setCashoutFractions] = useState<Record<string, number>>({});

  const numericStake = Math.max(0, Number(stakeInput) || 0);
  const summary = computeClientBetSummary({
    legs,
    mode,
    systemType,
    stake: numericStake,
  });

  const handleBookCode = async () => {
    const rec = await onGenerateBookingCode(mode);
    if (rec) setGeneratedCode(rec);
  };

  const handleCopyCode = (code: string) => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const slipContent = (
    <div className="flex flex-col h-full bg-[#0A1128] text-white border border-blue-900/60 rounded-xl overflow-hidden">
      {/* TOP MODE HEADER */}
      <div className="bg-[#0F172A] border-b border-blue-900/60 p-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 bg-[#070C1D] p-1 rounded-lg border border-blue-900/50">
          <button
            type="button"
            onClick={() => setRightTab("SLIP")}
            className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              rightTab === "SLIP"
                ? "bg-[#FACC15] text-[#0A1128]"
                : "text-slate-300 hover:text-white"
            }`}
          >
            BetSlip ({legs.length})
          </button>
          <button
            type="button"
            onClick={() => setRightTab("CASHOUT")}
            className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              rightTab === "CASHOUT"
                ? "bg-[#FACC15] text-[#0A1128]"
                : "text-slate-300 hover:text-white"
            }`}
          >
            Cashout ({openBets.filter((b) => b.cashoutValue > 0).length})
          </button>
        </div>

        {legs.length > 0 && rightTab === "SLIP" && (
          <button
            type="button"
            onClick={onClearSlip}
            className="p-1.5 text-slate-400 hover:text-red-400 rounded-md hover:bg-white/5 transition-colors cursor-pointer"
            title="Clear all selections"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>

      {rightTab === "SLIP" ? (
        <div className="flex-1 flex flex-col justify-between overflow-y-auto">
          <div className="p-3 space-y-3">
            {/* EDIT BET BANNER */}
            {editingTicket && (
              <div className="bg-blue-950/90 border border-[#FACC15]/50 rounded-lg p-2.5 flex items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-bold text-[#FACC15]">Editing Ticket {editingTicket.ticketCode}</div>
                  <div className="text-slate-300">Add, swap, or remove legs below</div>
                </div>
                <button
                  type="button"
                  onClick={onCancelEditTicket}
                  className="px-2.5 py-1 bg-white/10 hover:bg-white/20 rounded text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}

            {/* BOOKING CODE LOADER */}
            <div className="bg-[#0F172A] border border-blue-900/50 rounded-lg p-2.5 space-y-2">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-300">
                <span className="flex items-center gap-1.5">
                  <QrCode className="w-3.5 h-3.5 text-[#FACC15]" />
                  Load Booking Code
                </span>
                <button
                  type="button"
                  onClick={() => setBookingCodeInput("ADG-8492X")}
                  className="text-[#FACC15] hover:underline font-mono cursor-pointer"
                >
                  Try ADG-8492X
                </button>
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={bookingCodeInput}
                  onChange={(e) => setBookingCodeInput(e.target.value.toUpperCase())}
                  placeholder="Enter code (e.g. ADG-8492X)"
                  className="flex-1 min-w-0 bg-[#070C1D] border border-blue-900/60 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-[#FACC15]"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!bookingCodeInput.trim()) return;
                    const ok = await onLoadBookingCode(bookingCodeInput.trim());
                    if (ok) setBookingCodeInput("");
                  }}
                  className="px-3 py-1.5 bg-[#1E3A8A] hover:bg-blue-700 text-white text-xs font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Load
                </button>
              </div>
            </div>

            {/* BET TYPE SWITCHER */}
            {legs.length > 0 && (
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-1 bg-[#070C1D] p-1 rounded-lg border border-blue-900/50 text-xs">
                  {(["SINGLE", "MULTIPLE", "SYSTEM"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMode(m)}
                      className={`py-1.5 rounded-md font-bold transition-colors whitespace-nowrap cursor-pointer ${
                        mode === m
                          ? "bg-[#1E3A8A] text-[#FACC15]"
                          : "text-slate-400 hover:text-white"
                      }`}
                    >
                      {m === "SINGLE" ? "Singles" : m === "MULTIPLE" ? "Multiple" : "System"}
                    </button>
                  ))}
                </div>

                {mode === "SYSTEM" && (
                  <div className="grid grid-cols-4 gap-1">
                    {(["Trixie", "Yankee", "Heinz", "RoundRobin"] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setSystemType(st)}
                        className={`py-1 px-1.5 rounded text-[11px] font-semibold border transition-colors cursor-pointer ${
                          systemType === st
                            ? "bg-[#FACC15] text-[#0A1128] border-[#FACC15]"
                            : "bg-[#0F172A] text-slate-300 border-blue-900/50 hover:border-blue-600"
                        }`}
                      >
                        {st === "RoundRobin" ? "R.Robin" : st}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* SELECTIONS LIST */}
            {legs.length === 0 ? (
              <div className="py-10 text-center space-y-2 border border-dashed border-blue-900/60 rounded-xl bg-[#0F172A]/40 px-4">
                <Ticket className="w-8 h-8 text-[#FACC15] mx-auto opacity-80" />
                <p className="text-sm font-bold text-white">Your BetSlip is empty</p>
                <p className="text-xs text-slate-400">
                  Tap any odds button in Live In-Play or Pre-Match markets, or load a booking code above.
                </p>
              </div>
            ) : (
              <div className="space-y-2 max-h-[280px] overflow-y-auto pr-1">
                {legs.map((leg) => (
                  <div
                    key={`${leg.matchId}-${leg.marketKey}-${leg.selectionKey}`}
                    className="bg-[#0F172A] border border-blue-900/60 rounded-lg p-2.5 space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#FACC15] truncate">{leg.selectionName}</p>
                        <p className="text-[11px] text-slate-300 truncate">{leg.matchName}</p>
                        <p className="text-[10px] text-slate-400">
                          {leg.marketKey} · {leg.league}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {mode === "SYSTEM" && (
                          <button
                            type="button"
                            onClick={() => onToggleBanker(leg.matchId, leg.marketKey, leg.selectionKey)}
                            className={`w-6 h-6 rounded text-[11px] font-black border transition-colors cursor-pointer ${
                              leg.isBanker
                                ? "bg-[#FACC15] text-[#0A1128] border-[#FACC15]"
                                : "bg-[#070C1D] text-slate-400 border-blue-900/60 hover:text-white"
                            }`}
                            title="Toggle Banker (B)"
                          >
                            B
                          </button>
                        )}
                        <span className="font-mono tabular-nums text-xs font-extrabold text-emerald-400 bg-emerald-500/10 border border-emerald-500/25 px-2 py-0.5 rounded">
                          {leg.odds.toFixed(2)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onRemoveLeg(leg.matchId, leg.marketKey, leg.selectionKey)}
                          className="p-1 text-slate-400 hover:text-red-400 cursor-pointer"
                          aria-label="Remove selection"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* ACCA BONUS & CUT-1 INSURANCE BAR */}
            {legs.length > 0 && mode === "MULTIPLE" && (
              <div className="bg-[#0F172A] border border-blue-900/50 rounded-lg p-2.5 space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-300 flex items-center gap-1 font-medium">
                    <Sparkles className="w-3.5 h-3.5 text-[#FACC15]" />
                    Acca Boost ({legs.filter((l) => l.odds >= 1.2).length} legs ≥ 1.20)
                  </span>
                  <span className="font-mono font-bold text-[#FACC15]">+{summary.bonusPercent}%</span>
                </div>
                <div className="w-full h-1.5 bg-[#070C1D] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#FACC15] transition-all"
                    style={{ width: `${Math.min(100, (legs.length / 30) * 100)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className={summary.cut1Eligible ? "text-emerald-400 font-semibold" : "text-slate-400"}>
                    <ShieldCheck className="w-3.5 h-3.5 inline mr-1" />
                    {summary.cut1Eligible
                      ? `Cut-1 Active: ${formatNaira(summary.cut1Payout)} if 1 misses`
                      : `Add ${Math.max(0, 10 - legs.filter((l) => l.odds >= 1.2).length)} more (≥1.20) for Cut-1`}
                  </span>
                </div>
              </div>
            )}

            {/* GENERATED BOOKING CODE DISPLAY */}
            {generatedCode && (
              <div className="bg-[#1E3A8A]/40 border border-[#FACC15]/60 rounded-lg p-2.5 flex items-center justify-between gap-2 text-xs">
                <div>
                  <span className="text-[10px] text-slate-300 block">Shareable Booking Code</span>
                  <span className="font-mono font-black text-base text-[#FACC15] tracking-wider">
                    {generatedCode.code}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyCode(generatedCode.code)}
                  className="px-2.5 py-1.5 bg-[#FACC15] text-[#0A1128] font-bold rounded-md flex items-center gap-1 cursor-pointer"
                >
                  {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedCode ? "Copied" : "Copy"}
                </button>
              </div>
            )}
          </div>

          {/* STAKE & PLACEMENT FOOTER */}
          {legs.length > 0 && (
            <div className="bg-[#0F172A] border-t border-blue-900/60 p-3 space-y-3">
              {/* WALLET BUCKET + ACCEPT ODDS TOGGLES */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() => setUseBonusWallet((prev) => !prev)}
                  className={`px-2.5 py-1 rounded-md border font-semibold flex items-center gap-1 cursor-pointer ${
                    useBonusWallet
                      ? "bg-[#FACC15]/15 border-[#FACC15] text-[#FACC15]"
                      : "bg-[#070C1D] border-blue-900/60 text-slate-300"
                  }`}
                >
                  <Coins className="w-3 h-3" />
                  {useBonusWallet
                    ? `Bonus (${formatNaira(wallet.bonusBalance)})`
                    : `Cash (${formatNaira(wallet.mainBalance)})`}
                </button>

                <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={acceptOddsChanges}
                    onChange={(e) => setAcceptOddsChanges(e.target.checked)}
                    className="accent-[#FACC15]"
                  />
                  Accept odds shifts
                </label>
              </div>

              {/* STAKE INPUT & QUICK CHIPS */}
              <div className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono text-[#FACC15]">
                      ₦
                    </span>
                    <input
                      type="number"
                      min={50}
                      value={stakeInput}
                      onChange={(e) => setStakeInput(e.target.value)}
                      className="w-full bg-[#070C1D] border border-blue-900/60 rounded-lg pl-7 pr-3 py-2 text-sm font-mono tabular-nums font-bold text-white focus:outline-none focus:border-[#FACC15]"
                      aria-label="Stake amount"
                    />
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <span className="text-[10px] text-slate-400 block">Total Odds</span>
                    <span className="text-sm font-black text-[#FACC15]">{summary.totalOdds.toFixed(2)}</span>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-1.5 text-xs font-mono">
                  {[200, 500, 1000, 5000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setStakeInput(String(amt))}
                      className="py-1 bg-[#070C1D] hover:bg-[#1E3A8A] border border-blue-900/50 rounded text-slate-200 font-semibold transition-colors cursor-pointer"
                    >
                      ₦{amt.toLocaleString()}
                    </button>
                  ))}
                </div>
              </div>

              {/* TOTALS SUMMARY */}
              <div className="space-y-1 text-xs border-t border-blue-900/50 pt-2">
                <div className="flex justify-between text-slate-300">
                  <span>Total Stake ({summary.combinations} bet{summary.combinations > 1 ? "s" : ""})</span>
                  <span className="font-mono tabular-nums font-bold text-white">
                    {formatNaira(summary.totalStake)}
                  </span>
                </div>
                {summary.bonusAmount > 0 && (
                  <div className="flex justify-between text-emerald-400">
                    <span>Multi-Bet Bonus ({summary.bonusPercent}%)</span>
                    <span className="font-mono tabular-nums font-bold">
                      +{formatNaira(summary.bonusAmount)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between items-baseline pt-1">
                  <span className="font-bold text-white">Potential Payout</span>
                  <span className="font-mono tabular-nums text-base font-black text-[#FACC15]">
                    {formatNaira(summary.potentialPayout)}
                  </span>
                </div>
              </div>

              {/* PRIMARY ACTIONS */}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleBookCode}
                  className="px-3 py-2.5 bg-[#1E3A8A] hover:bg-blue-700 text-white text-xs font-bold rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  title="Generate Booking Code"
                >
                  Book Bet
                </button>
                {editingTicket ? (
                  <button
                    type="button"
                    disabled={placing}
                    onClick={onCommitEditTicket}
                    className="flex-1 py-2.5 bg-[#FACC15] hover:bg-[#EAB308] disabled:opacity-50 text-[#0A1128] text-xs font-black rounded-xl transition-colors cursor-pointer"
                  >
                    {placing ? "Updating..." : "Save Edited Ticket"}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={placing || numericStake < 50}
                    onClick={() =>
                      onPlaceBet({
                        mode,
                        systemType,
                        stake: numericStake,
                        useBonusWallet,
                        acceptOddsChanges,
                      })
                    }
                    className="flex-1 py-2.5 bg-[#FACC15] hover:bg-[#EAB308] disabled:opacity-50 text-[#0A1128] text-xs font-black rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Zap className="w-4 h-4 fill-[#0A1128]" />
                    {placing ? "Placing Bet..." : `Place Bet · ${formatNaira(summary.totalStake)}`}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* LIVE CASHOUT TRACKER TAB */
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          {openBets.filter((b) => b.cashoutValue > 0).length === 0 ? (
            <div className="py-10 text-center space-y-2 border border-dashed border-blue-900/60 rounded-xl px-4">
              <ArrowRightLeft className="w-7 h-7 text-[#FACC15] mx-auto opacity-80" />
              <p className="text-sm font-bold text-white">No Active Cashouts</p>
              <p className="text-xs text-slate-400">
                Open cash-wallet tickets eligible for Full or Partial Cashout appear here automatically.
              </p>
            </div>
          ) : (
            openBets
              .filter((b) => b.cashoutValue > 0)
              .map((bet) => {
                const frac = cashoutFractions[bet.id] ?? 1;
                const partialOffer = Number((bet.cashoutValue * frac).toFixed(2));
                return (
                  <div
                    key={bet.id}
                    className="bg-[#0F172A] border border-blue-900/60 rounded-xl p-3 space-y-2.5"
                  >
                    <div className="flex justify-between items-center text-xs">
                      <span className="font-mono font-bold text-[#FACC15]">{bet.ticketCode}</span>
                      <span className="text-slate-400">
                        {bet.legs.length} legs · Stake {formatNaira(bet.remainingStake)}
                      </span>
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] text-slate-300">
                        <span>Cashout Slider ({Math.round(frac * 100)}%)</span>
                        <span className="font-mono font-bold text-emerald-400">
                          {formatNaira(partialOffer)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.1}
                        max={1}
                        step={0.1}
                        value={frac}
                        onChange={(e) =>
                          setCashoutFractions((prev) => ({
                            ...prev,
                            [bet.id]: parseFloat(e.target.value),
                          }))
                        }
                        className="w-full accent-[#FACC15] cursor-pointer"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => onCashoutBet(bet.id, frac)}
                      className="w-full py-2 bg-emerald-500 hover:bg-emerald-400 text-[#0A1128] font-black text-xs rounded-lg transition-colors cursor-pointer"
                    >
                      {frac >= 0.99 ? "Full Cashout" : `Partial Cashout (${Math.round(frac * 100)}%)`} ·{" "}
                      {formatNaira(partialOffer)}
                    </button>
                  </div>
                );
              })
          )}
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* DESKTOP STICKY RIGHT COLUMN */}
      <div className="hidden lg:block sticky top-4 h-[calc(100vh-8rem)]">{slipContent}</div>

      {/* MOBILE FLOATING COLLAPSIBLE BETSLIP BAR & DRAWER */}
      <div className="lg:hidden">
        {!mobileDrawerOpen ? (
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            className="fixed bottom-16 right-3 z-40 bg-[#FACC15] text-[#0A1128] border-2 border-[#0A1128] shadow-xl rounded-full px-4 py-2.5 flex items-center gap-2 font-black text-xs cursor-pointer"
          >
            <Ticket className="w-4 h-4" />
            <span>BetSlip ({legs.length})</span>
            {legs.length > 0 && (
              <span className="font-mono bg-[#0A1128] text-[#FACC15] px-1.5 py-0.5 rounded">
                {summary.totalOdds.toFixed(2)}x
              </span>
            )}
            <ChevronUp className="w-4 h-4" />
          </button>
        ) : (
          <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex flex-col justify-end">
            <div className="h-[82vh] bg-[#0A1128] rounded-t-2xl border-t-2 border-[#FACC15] flex flex-col overflow-hidden">
              <div className="flex items-center justify-between px-4 py-2.5 bg-[#0F172A] border-b border-blue-900/60">
                <span className="text-xs font-black text-[#FACC15]">AdSGamOn Mobile BetSlip</span>
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  className="px-3 py-1 bg-white/10 text-white rounded-md text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  Close <ChevronDown className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 overflow-hidden p-2">{slipContent}</div>
            </div>
          </div>
        )}
      </div>
    </>
  );
};
