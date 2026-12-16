import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  X,
  Wallet,
  Gift,
  Coins,
  ArrowDownLeft,
  ArrowUpRight,
  Sparkles,
  CheckCircle2,
  Ticket,
  ShieldCheck,
  RefreshCw,
  ExternalLink,
  Building2,
  CreditCard,
  Search,
} from "lucide-react";
import {
  AdSGamOnCoupon,
  AdSGamOnTransaction,
  AdSGamOnWallet,
  DepositRequestItem,
  PaystackBank,
  PaystackCheckoutSession,
  PaystackTransactionDetail,
  formatNaira,
} from "./types";

interface WalletBonusModalProps {
  open: boolean;
  onClose: () => void;
  wallet: AdSGamOnWallet;
  transactions: AdSGamOnTransaction[];
  depositRequests?: DepositRequestItem[];
  sandboxMode?: boolean;
  coupons: AdSGamOnCoupon[];
  referralCode: string;
  checkInStreak: number;
  userEmail?: string;
  onDeposit: (
    amount: number,
    gateway: string,
    couponCode?: string,
    reference?: string
  ) => Promise<{ ok?: boolean; pendingAdminApproval?: boolean; error?: string } | void>;
  onInitializePaystack?: (
    amount: number,
    email: string,
    couponCode?: string
  ) => Promise<PaystackCheckoutSession | null>;
  onVerifyPayment?: (
    gateway: string,
    reference: string,
    amount: number,
    couponCode?: string
  ) => Promise<{ ok: boolean; paystackDetails?: PaystackTransactionDetail | null; message?: string } | void>;
  onWithdraw: (amount: number, gateway: string, destination: string) => Promise<void>;
  onActivateBonus: (trigger: "COUPON" | "REFERRAL", code: string) => Promise<void>;
  onDailyCheckIn: () => Promise<{ label: string; bucket: string; amount: number } | null>;
  onRedeemCoins: (coins: number, targetBucket: "BONUS" | "MAIN") => Promise<void>;
  onOpenKycModal?: () => void;
  kycRequiredNotice?: boolean;
}

const GATEWAYS = [
  { id: "PAYSTACK", label: "Paystack Instant", desc: "Cards, Transfer & Bank" },
  { id: "FLUTTERWAVE", label: "Flutterwave Rave", desc: "NGN / Africa Gateways" },
  { id: "BANK_USSD", label: "Bank USSD (*737#/*901#)", desc: "Instant Local USSD" },
  { id: "USDT_TRC20", label: "USDT (TRC20 / BEP20)", desc: "Zero-Fee Crypto Rail" },
];

export const WalletBonusModal: React.FC<WalletBonusModalProps> = ({
  open,
  onClose,
  wallet,
  transactions,
  depositRequests = [],
  sandboxMode = false,
  coupons,
  referralCode,
  checkInStreak,
  userEmail = "player@adsgamon.ng",
  onDeposit,
  onInitializePaystack,
  onVerifyPayment,
  onWithdraw,
  onActivateBonus,
  onDailyCheckIn,
  onRedeemCoins,
  onOpenKycModal,
  kycRequiredNotice = false,
}) => {
  const [tab, setTab] = useState<"DEPOSIT" | "WITHDRAW" | "BONUSES" | "LOYALTY" | "LEDGER">("DEPOSIT");
  const [amountInput, setAmountInput] = useState("5000");
  const [gateway, setGateway] = useState("PAYSTACK");
  const [depositCoupon, setDepositCoupon] = useState("");
  const [paystackEmail, setPaystackEmail] = useState(userEmail || "player@adsgamon.ng");
  const [paystackSession, setPaystackSession] = useState<PaystackCheckoutSession | null>(null);
  const [initializingPaystack, setInitializingPaystack] = useState(false);
  const [verifiedPaystackDetail, setVerifiedPaystackDetail] = useState<PaystackTransactionDetail | null>(null);
  const [paymentRefInput, setPaymentRefInput] = useState("");
  const [depositNotice, setDepositNotice] = useState<{ type: "ok" | "warn"; text: string } | null>(null);
  const [paystackBanks, setPaystackBanks] = useState<PaystackBank[]>([]);
  const [banksLoading, setBanksLoading] = useState(false);
  const [banksError, setBanksError] = useState<string | null>(null);
  const [bankSearch, setBankSearch] = useState("");
  const [selectedBankKey, setSelectedBankKey] = useState("");
  const [bankAccountNumber, setBankAccountNumber] = useState("");
  const [resolvedAccountName, setResolvedAccountName] = useState<string | null>(null);
  const [resolvingAccount, setResolvingAccount] = useState(false);
  const [accountResolveError, setAccountResolveError] = useState<string | null>(null);
  const lastLookupKeyRef = useRef<string>("");
  const [withdrawDest, setWithdrawDest] = useState("0123456789 · GTBank / FirstBank");
  const [promoCodeInput, setPromoCodeInput] = useState("ADSGAMON100");
  const [referralInput, setReferralInput] = useState("ADG-FRIEND");
  const [redeemTarget, setRedeemTarget] = useState<"BONUS" | "MAIN">("BONUS");
  const [redeemCoins, setRedeemCoins] = useState("500");
  const [wheelSpinning, setWheelSpinning] = useState(false);
  const [wheelPrize, setWheelPrize] = useState<{ label: string; bucket: string; amount: number } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const getBankKey = useCallback(
    (b: PaystackBank) => b.slug || `${b.code}::${b.name}`,
    []
  );

  const filteredBanks = useMemo(() => {
    const q = bankSearch.trim().toLowerCase();
    if (!q) return paystackBanks;
    return paystackBanks.filter(
      (b) => b.name.toLowerCase().includes(q) || b.code.toLowerCase().includes(q)
    );
  }, [paystackBanks, bankSearch]);

  const selectedBankObj = useMemo(() => {
    if (paystackBanks.length === 0) return null;
    return (
      paystackBanks.find((b) => getBankKey(b) === selectedBankKey) ||
      filteredBanks[0] ||
      paystackBanks[0]
    );
  }, [paystackBanks, filteredBanks, selectedBankKey, getBankKey]);

  const loadPaystackBanks = useCallback(
    async (forceRefresh = false) => {
      setBanksLoading(true);
      setBanksError(null);
      try {
        const res = await fetch(
          `/api/adsgamon/payments/paystack/banks${forceRefresh ? "?force=true" : ""}`
        );
        const json = await res.json();
        if (!res.ok && (!Array.isArray(json.banks) || json.banks.length === 0)) {
          setBanksError(json.error || "Failed to load Nigerian banks from Paystack.");
          return;
        }
        if (Array.isArray(json.banks) && json.banks.length > 0) {
          setPaystackBanks(json.banks);
          setSelectedBankKey((prev) => {
            if (prev && json.banks.some((b: PaystackBank) => getBankKey(b) === prev)) {
              return prev;
            }
            const preferred =
              json.banks.find((b: PaystackBank) => b.code === "058") ||
              json.banks.find((b: PaystackBank) => b.code === "044") ||
              json.banks[0];
            return preferred ? getBankKey(preferred) : "";
          });
        } else {
          setBanksError("No active Nigerian banks returned by Paystack.");
        }
      } catch {
        setBanksError("Network error connecting to Paystack bank directory.");
      } finally {
        setBanksLoading(false);
      }
    },
    [getBankKey]
  );

  const resolveBankAccount = useCallback(
    async (accountNum: string, bank: PaystackBank | null) => {
      if (!/^\d{10}$/.test(accountNum) || !bank?.code) return;
      const lookupKey = `${bank.code}:${accountNum}`;
      lastLookupKeyRef.current = lookupKey;
      setResolvingAccount(true);
      setAccountResolveError(null);
      try {
        const res = await fetch("/api/adsgamon/payments/paystack/resolve-account", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            accountNumber: accountNum,
            bankCode: bank.code,
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          setAccountResolveError(json.error || "Could not verify account");
          setResolvedAccountName(null);
        } else {
          const accName = json.accountName || "Verified Account";
          setResolvedAccountName(accName);
          setWithdrawDest(`${json.accountNumber} · ${accName} (${bank.name})`);
        }
      } catch {
        setAccountResolveError("Network error resolving Paystack bank account.");
      } finally {
        setResolvingAccount(false);
      }
    },
    []
  );

  useEffect(() => {
    if (userEmail && !paystackEmail) {
      setPaystackEmail(userEmail);
    }
  }, [userEmail, paystackEmail]);

  useEffect(() => {
    if (!open || paystackBanks.length > 0 || banksLoading) return;
    loadPaystackBanks(false);
  }, [open, paystackBanks.length, banksLoading, loadPaystackBanks]);

  useEffect(() => {
    if (filteredBanks.length === 0) return;
    const stillVisible = filteredBanks.some((b) => getBankKey(b) === selectedBankKey);
    if (!stillVisible) {
      setSelectedBankKey(getBankKey(filteredBanks[0]));
      setResolvedAccountName(null);
      setAccountResolveError(null);
    }
  }, [filteredBanks, selectedBankKey, getBankKey]);

  useEffect(() => {
    if (tab !== "WITHDRAW") return;
    if (bankAccountNumber.length !== 10 || !selectedBankObj?.code) return;
    const lookupKey = `${selectedBankObj.code}:${bankAccountNumber}`;
    if (lastLookupKeyRef.current === lookupKey) return;
    resolveBankAccount(bankAccountNumber, selectedBankObj);
  }, [tab, bankAccountNumber, selectedBankObj, resolveBankAccount]);

  if (!open) return null;

  const rolloverPct =
    wallet.rolloverTarget > 0
      ? Math.min(100, Math.round((wallet.rolloverProgress / wallet.rolloverTarget) * 100))
      : 0;

  const activeCheckoutRef = (paystackSession?.reference || paymentRefInput || "").trim();

  const handleDepositSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amountInput);
    if (!Number.isFinite(num) || num < 100) return;
    setDepositNotice(null);

    if (!sandboxMode && gateway === "PAYSTACK" && !activeCheckoutRef) {
      setDepositNotice({
        type: "warn",
        text: "Initialize Paystack Checkout in Step 1 first so your Paystack reference is attached before requesting Admin approval.",
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await onDeposit(num, gateway, depositCoupon.trim(), activeCheckoutRef);
      if (res && res.ok === false) {
        setDepositNotice({ type: "warn", text: res.error || "Could not submit funding request." });
      } else if (res && res.pendingAdminApproval) {
        setDepositNotice({
          type: "ok",
          text: `Funding request submitted (${activeCheckoutRef || gateway}). Admin will inspect Paystack checkout & accept to credit your Main Wallet.`,
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleWithdrawSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amountInput);
    if (!Number.isFinite(num) || num < 500 || !withdrawDest.trim()) return;
    setSubmitting(true);
    try {
      await onWithdraw(num, gateway, withdrawDest.trim());
    } finally {
      setSubmitting(false);
    }
  };

  const handleSpinWheel = async () => {
    setWheelSpinning(true);
    try {
      const prize = await onDailyCheckIn();
      setTimeout(() => {
        setWheelSpinning(false);
        if (prize) setWheelPrize(prize);
      }, 650);
    } catch {
      setWheelSpinning(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="bg-[#0A1128] border border-yellow-400/30 rounded-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        {/* HEADER */}
        <div className="bg-gradient-to-r from-[#0F172A] via-[#1E3A8A] to-[#0F172A] px-5 py-4 border-b border-yellow-400/20 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-yellow-400 text-[#0A1128] flex items-center justify-center font-black shadow">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black text-white tracking-tight">
                AdSGamOn Dual-Wallet &amp; Bonus Center
              </h3>
              <p className="text-[11px] text-blue-200/80">
                Paystack, Flutterwave, Bank USSD &amp; USDT TRC20/BEP20 · Double-Entry Audited Ledger
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors"
            aria-label="Close wallet modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* WALLET BALANCES STRIP */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 bg-[#0F172A] border-b border-white/10">
          <div className="bg-[#0A1128] border border-emerald-500/30 rounded-xl p-3">
            <span className="text-[10px] uppercase tracking-wider text-emerald-400 font-bold">
              Main Cash Balance
            </span>
            <p className="text-xl font-black text-white font-mono tabular-nums mt-0.5">
              {formatNaira(wallet.mainBalance)}
            </p>
            <span className="text-[10px] text-slate-400">Withdrawable &amp; Live Stakes</span>
          </div>

          <div className="bg-[#0A1128] border border-yellow-400/30 rounded-xl p-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase tracking-wider text-yellow-400 font-bold">
                Bonus Wallet
              </span>
              <span className="text-[10px] font-mono text-yellow-300">{rolloverPct}% Rollover</span>
            </div>
            <p className="text-xl font-black text-yellow-400 font-mono tabular-nums mt-0.5">
              {formatNaira(wallet.bonusBalance)}
            </p>
            <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden mt-1.5">
              <div
                className="h-full bg-yellow-400 transition-all"
                style={{ width: `${rolloverPct}%` }}
              />
            </div>
            <span className="text-[10px] text-slate-400 font-mono tabular-nums">
              {formatNaira(wallet.rolloverProgress)} / {formatNaira(wallet.rolloverTarget)} wagered (3.0+ odds)
            </span>
          </div>

          <div className="bg-[#0A1128] border border-blue-500/30 rounded-xl p-3">
            <span className="text-[10px] uppercase tracking-wider text-blue-300 font-bold">
              AdSCoin Loyalty
            </span>
            <p className="text-xl font-black text-blue-300 font-mono tabular-nums mt-0.5">
              {wallet.adscoinPoints.toLocaleString()} PTS
            </p>
            <span className="text-[10px] text-slate-400">
              Streak: {checkInStreak}d · Redeem to Cash/Bonus
            </span>
          </div>
        </div>

        {/* NAVIGATION TABS */}
        <div className="flex overflow-x-auto gap-1.5 px-4 py-2.5 bg-[#0A1128] border-b border-white/10 text-xs font-bold shrink-0">
          {[
            { id: "DEPOSIT", label: "Deposit Funds", icon: ArrowDownLeft },
            { id: "WITHDRAW", label: "Withdraw Cash", icon: ArrowUpRight },
            { id: "BONUSES", label: "3 Bonus Triggers", icon: Gift },
            { id: "LOYALTY", label: "Check-In Spin & Coins", icon: Coins },
            { id: "LEDGER", label: "Audit Ledger", icon: ShieldCheck },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as typeof tab)}
                className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all ${
                  active
                    ? "bg-yellow-400 text-[#0A1128] shadow"
                    : "bg-white/5 text-slate-300 hover:bg-white/10"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* BODY */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {tab === "DEPOSIT" && (
            <form onSubmit={handleDepositSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {GATEWAYS.map((gw) => (
                  <button
                    key={gw.id}
                    type="button"
                    onClick={() => setGateway(gw.id)}
                    className={`text-left p-3 rounded-xl border transition-all ${
                      gateway === gw.id
                        ? "bg-blue-900/50 border-yellow-400 text-white"
                        : "bg-[#0F172A] border-white/10 text-slate-300 hover:border-white/25"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold">{gw.label}</span>
                      {gateway === gw.id && <CheckCircle2 className="w-4 h-4 text-yellow-400" />}
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">{gw.desc}</p>
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-300 block mb-1">
                    Deposit Amount (NGN)
                  </label>
                  <input
                    type="number"
                    min={100}
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    className="w-full bg-[#0F172A] border border-white/15 rounded-xl px-3 py-2.5 text-sm font-mono font-bold text-white focus:border-yellow-400 outline-none"
                  />
                  <div className="flex gap-1.5 mt-2">
                    {[1000, 2500, 5000, 20000].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setAmountInput(String(preset))}
                        className="px-2 py-1 rounded-md bg-white/5 hover:bg-yellow-400 hover:text-[#0A1128] text-[11px] font-mono font-bold text-slate-300 transition-colors"
                      >
                        ₦{preset.toLocaleString()}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-300 block mb-1">
                    Optional Promo Coupon (e.g. ADSGAMON100)
                  </label>
                  <input
                    type="text"
                    value={depositCoupon}
                    onChange={(e) => setDepositCoupon(e.target.value.toUpperCase())}
                    placeholder="ADSGAMON100"
                    className="w-full bg-[#0F172A] border border-white/15 rounded-xl px-3 py-2.5 text-sm font-mono font-bold text-yellow-300 focus:border-yellow-400 outline-none"
                  />
                  <p className="text-[11px] text-emerald-400 mt-2">
                    Trigger 1: Funding ₦1,000+ unlocks 200% Welcome Match (or applied coupon).
                  </p>
                </div>
              </div>

              {gateway === "PAYSTACK" && onInitializePaystack && (
                <div className="bg-[#0F172A] border border-emerald-500/35 rounded-xl p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-emerald-300 flex items-center gap-1.5">
                      <CreditCard className="w-3.5 h-3.5" />
                      Step 1: Initialize Real-Life Paystack Checkout (Card, Transfer &amp; Bank)
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300">
                      {sandboxMode ? "SANDBOX TEST" : "REAL-LIFE MODE"}
                    </span>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="email"
                      value={paystackEmail}
                      onChange={(e) => setPaystackEmail(e.target.value)}
                      placeholder="Receipt Email (e.g. player@adsgamon.ng)"
                      className="flex-1 bg-[#0A1128] border border-white/15 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-emerald-400"
                    />
                    <button
                      type="button"
                      disabled={initializingPaystack || Number(amountInput) < 100}
                      onClick={async () => {
                        setDepositNotice(null);
                        setInitializingPaystack(true);
                        try {
                          const sess = await onInitializePaystack(
                            Number(amountInput || 0),
                            paystackEmail.trim() || "player@adsgamon.ng",
                            depositCoupon.trim()
                          );
                          if (sess) {
                            setPaystackSession(sess);
                            setPaymentRefInput(sess.reference);
                          }
                        } finally {
                          setInitializingPaystack(false);
                        }
                      }}
                      className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#0A1128] font-black text-xs whitespace-nowrap shrink-0 disabled:opacity-50"
                    >
                      {initializingPaystack ? "Connecting Paystack..." : "Initialize Paystack Checkout"}
                    </button>
                  </div>

                  {paystackSession && (
                    <div className="bg-[#0A1128] border border-emerald-400/35 rounded-lg p-3 space-y-2 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono font-bold text-emerald-300">
                          Ref: {paystackSession.reference}
                        </span>
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                          {paystackSession.mode} · Access: {paystackSession.accessCode}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] text-slate-300">
                          Pay on Paystack for <b>{formatNaira(paystackSession.amount)}</b> ({paystackSession.email}), then click <b>Fund Main Wallet</b> below.
                        </span>
                        <a
                          href={paystackSession.authorizationUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-[11px]"
                        >
                          Open Paystack Checkout Page <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {depositNotice && (
                <div
                  className={`rounded-xl px-3.5 py-2.5 text-xs font-bold border ${
                    depositNotice.type === "ok"
                      ? "bg-emerald-500/15 border-emerald-400/40 text-emerald-200"
                      : "bg-amber-500/15 border-amber-400/40 text-amber-200"
                  }`}
                >
                  {depositNotice.text}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-sm transition-all disabled:opacity-60"
              >
                {submitting
                  ? "Submitting Funding Request..."
                  : !sandboxMode
                    ? `Step 2: Fund Main Wallet (${formatNaira(Number(amountInput || 0))}) — Send to Admin`
                    : `Fund Main Wallet (${formatNaira(Number(amountInput || 0))})`}
              </button>

              {onVerifyPayment && (gateway === "PAYSTACK" || gateway === "FLUTTERWAVE") && (
                <div className="bg-[#0F172A] border border-blue-500/25 rounded-xl p-3.5 space-y-2.5">
                  <label className="text-[11px] font-bold text-blue-300 block">
                    Verify &amp; Fetch Live {gateway === "PAYSTACK" ? "Paystack" : "Flutterwave"} Transaction Details
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={paymentRefInput}
                      onChange={(e) => setPaymentRefInput(e.target.value)}
                      placeholder="Paste Gateway Reference (e.g. PSK_...)"
                      className="flex-1 bg-[#0A1128] border border-white/15 rounded-lg px-3 py-2 text-xs font-mono text-white outline-none focus:border-yellow-400"
                    />
                    <button
                      type="button"
                      disabled={submitting || !paymentRefInput.trim()}
                      onClick={async () => {
                        const num = Number(amountInput || 0);
                        setSubmitting(true);
                        try {
                          const result = await onVerifyPayment(
                            gateway,
                            paymentRefInput.trim(),
                            num,
                            depositCoupon.trim()
                          );
                          if (result && result.paystackDetails) {
                            setVerifiedPaystackDetail(result.paystackDetails);
                          }
                          if (result && result.message) {
                            setDepositNotice({ type: result.ok ? "ok" : "warn", text: result.message });
                          }
                        } finally {
                          setSubmitting(false);
                        }
                      }}
                      className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs whitespace-nowrap shrink-0 disabled:opacity-50"
                    >
                      Verify &amp; Fetch Details
                    </button>
                  </div>

                  {verifiedPaystackDetail && (
                    <div className="bg-[#0A1128] border border-blue-400/30 rounded-lg p-3 text-[11px] space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-white">
                          Paystack Ref: {verifiedPaystackDetail.reference}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded font-mono font-bold ${
                            verifiedPaystackDetail.status === "success"
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-yellow-400/20 text-yellow-300"
                          }`}
                        >
                          {verifiedPaystackDetail.status.toUpperCase()}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-slate-300 font-mono tabular-nums">
                        <div>Amount: <b className="text-white">{formatNaira(verifiedPaystackDetail.amountNgn)}</b></div>
                        <div>Channel: <b className="text-blue-300">{verifiedPaystackDetail.channel || "—"}</b></div>
                        <div>Fees: <b className="text-slate-200">{formatNaira(verifiedPaystackDetail.feesNgn)}</b></div>
                        <div>Bank/Card: <b className="text-white">{verifiedPaystackDetail.bank || verifiedPaystackDetail.brand || "—"} {verifiedPaystackDetail.last4 ? `••••${verifiedPaystackDetail.last4}` : ""}</b></div>
                        <div className="truncate">Customer: <b className="text-slate-200">{verifiedPaystackDetail.customerEmail || "—"}</b></div>
                        <div>Response: <b className="text-emerald-300">{verifiedPaystackDetail.gatewayResponse || "—"}</b></div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {depositRequests.length > 0 && (
                <div className="bg-[#0F172A] border border-white/10 rounded-xl p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-200">
                      Main Wallet Funding Requests ({depositRequests.length})
                    </span>
                    <span className="text-[10px] text-slate-400">
                      Admin acceptance required before balance credit
                    </span>
                  </div>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {depositRequests.slice(0, 8).map((dep) => (
                      <div
                        key={dep.id}
                        className="bg-[#0A1128] border border-white/10 rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                      >
                        <div className="min-w-0">
                          <span className="font-mono font-bold text-white">{dep.reference}</span>
                          <span className="ml-2 text-emerald-400 font-mono font-bold tabular-nums">
                            {formatNaira(dep.amount)}
                          </span>
                          <span className="ml-2 text-[10px] text-slate-400">
                            Paystack: {dep.paystackStatus}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded font-mono text-[10px] font-bold ${
                              dep.status === "APPROVED"
                                ? "bg-emerald-500/20 text-emerald-300"
                                : dep.status === "REJECTED"
                                  ? "bg-red-500/20 text-red-300"
                                  : dep.status === "PENDING_APPROVAL"
                                    ? "bg-yellow-400/20 text-yellow-300"
                                    : "bg-slate-700 text-slate-300"
                            }`}
                          >
                            {dep.status === "PENDING_APPROVAL" ? "AWAITING ADMIN" : dep.status}
                          </span>
                          {onVerifyPayment && dep.gateway === "PAYSTACK" && !dep.credited && dep.status !== "REJECTED" && (
                            <button
                              type="button"
                              onClick={async () => {
                                setPaymentRefInput(dep.reference);
                                const res = await onVerifyPayment("PAYSTACK", dep.reference, dep.amount, dep.couponCode);
                                if (res && "paystackDetails" in res && res.paystackDetails) {
                                  setVerifiedPaystackDetail(res.paystackDetails);
                                }
                              }}
                              className="px-2 py-0.5 rounded bg-blue-600/30 hover:bg-blue-600/50 text-blue-200 font-bold text-[10px]"
                            >
                              Check Paystack
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </form>
          )}

          {tab === "WITHDRAW" && (
            <form onSubmit={handleWithdrawSubmit} className="space-y-4">
              <div className="bg-[#0F172A] border border-white/10 rounded-xl p-3.5 text-xs text-slate-300">
                Available Withdrawable Cash:{" "}
                <span className="font-mono font-black text-emerald-400">
                  {formatNaira(wallet.mainBalance)}
                </span>{" "}
                · Instant bank payouts &amp; USDT settlements go to Risk Approval queue for high amounts.
              </div>

              <div className="bg-[#0F172A] border border-blue-500/25 rounded-xl p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-blue-300 flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5" /> Paystack Live Nigerian Bank Directory &amp; Account Lookup
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono text-slate-300">
                      {banksLoading
                        ? "Loading all Nigerian banks..."
                        : bankSearch.trim()
                          ? `${filteredBanks.length} of ${paystackBanks.length} banks`
                          : `${paystackBanks.length} Nigerian banks loaded`}
                    </span>
                    <button
                      type="button"
                      disabled={banksLoading}
                      onClick={() => loadPaystackBanks(true)}
                      className="px-2 py-1 rounded bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-bold text-blue-200 flex items-center gap-1 disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3 h-3 ${banksLoading ? "animate-spin" : ""}`} />
                      Refresh
                    </button>
                  </div>
                </div>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={bankSearch}
                    onChange={(e) => setBankSearch(e.target.value)}
                    placeholder="Search all Nigerian banks (e.g. Access, GTBank, OPay, PalmPay, Moniepoint, Kuda, Zenith, UBA)..."
                    className="w-full bg-[#0A1128] border border-white/15 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder:text-slate-500 outline-none focus:border-blue-400"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <select
                    value={selectedBankObj ? getBankKey(selectedBankObj) : ""}
                    onChange={(e) => {
                      setSelectedBankKey(e.target.value);
                      setResolvedAccountName(null);
                      setAccountResolveError(null);
                      lastLookupKeyRef.current = "";
                    }}
                    className="sm:col-span-5 bg-[#0A1128] border border-white/15 rounded-lg px-2.5 py-2 text-xs text-white outline-none focus:border-yellow-400"
                  >
                    {filteredBanks.length === 0 ? (
                      <option value="">
                        {banksLoading
                          ? "Loading Nigerian banks..."
                          : paystackBanks.length === 0
                            ? "No banks loaded — click Refresh"
                            : `No banks match "${bankSearch}"`}
                      </option>
                    ) : (
                      filteredBanks.map((b) => {
                        const bKey = getBankKey(b);
                        return (
                          <option key={bKey} value={bKey}>
                            {b.name} ({b.code})
                          </option>
                        );
                      })
                    )}
                  </select>
                  <input
                    type="text"
                    maxLength={10}
                    value={bankAccountNumber}
                    onChange={(e) => {
                      const digits = e.target.value.replace(/\D/g, "").slice(0, 10);
                      setBankAccountNumber(digits);
                      setResolvedAccountName(null);
                      setAccountResolveError(null);
                      if (digits.length < 10) lastLookupKeyRef.current = "";
                    }}
                    placeholder="10-Digit NUBAN Account"
                    className="sm:col-span-4 bg-[#0A1128] border border-white/15 rounded-lg px-2.5 py-2 text-xs font-mono text-white outline-none focus:border-yellow-400"
                  />
                  <button
                    type="button"
                    disabled={resolvingAccount || bankAccountNumber.length !== 10 || !selectedBankObj?.code}
                    onClick={() => resolveBankAccount(bankAccountNumber, selectedBankObj)}
                    className="sm:col-span-3 px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs disabled:opacity-50"
                  >
                    {resolvingAccount ? "Verifying..." : "Verify Account"}
                  </button>
                </div>
                {banksError && (
                  <p className="text-[11px] font-bold text-amber-300">{banksError}</p>
                )}
                {resolvedAccountName && (
                  <p className="text-[11px] font-bold text-emerald-400">
                    Verified Account Name: {resolvedAccountName}
                  </p>
                )}
                {accountResolveError && (
                  <p className="text-[11px] font-bold text-red-400">{accountResolveError}</p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-300 block mb-1">
                    Withdrawal Amount (Min ₦500)
                  </label>
                  <input
                    type="number"
                    min={500}
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    className="w-full bg-[#0F172A] border border-white/15 rounded-xl px-3 py-2.5 text-sm font-mono font-bold text-white focus:border-yellow-400 outline-none"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-300 block mb-1">
                    Bank Account / USDT TRC20 Address
                  </label>
                  <input
                    type="text"
                    value={withdrawDest}
                    onChange={(e) => setWithdrawDest(e.target.value)}
                    className="w-full bg-[#0F172A] border border-white/15 rounded-xl px-3 py-2.5 text-sm text-white focus:border-yellow-400 outline-none"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#0A1128] font-black text-sm transition-all disabled:opacity-60"
              >
                {submitting ? "Submitting Payout Request..." : "Request Instant Withdrawal"}
              </button>

              {kycRequiredNotice && onOpenKycModal && (
                <div className="bg-yellow-400/10 border border-yellow-400/40 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <span className="text-yellow-200">
                    Withdrawals above ₦50,000 require identity verification or Verification Token activation.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenKycModal();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-yellow-400 text-[#0A1128] font-black whitespace-nowrap shrink-0"
                  >
                    Verify Identity Now
                  </button>
                </div>
              )}
            </form>
          )}

          {tab === "BONUSES" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {/* Trigger 1 */}
                <div className="bg-[#0F172A] border border-yellow-400/30 rounded-xl p-4 flex flex-col justify-between space-y-3">
                  <div>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-yellow-400/20 text-yellow-300 font-bold">
                      TRIGGER 1 · FUNDING
                    </span>
                    <h4 className="text-sm font-black text-white mt-2">200% First Deposit Match</h4>
                    <p className="text-xs text-slate-400 mt-1">
                      Fund ₦1,000+ via Paystack, Flutterwave, USSD, or USDT to receive up to ₦100,000 Bonus.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab("DEPOSIT")}
                    className="w-full py-2 rounded-lg bg-yellow-400 text-[#0A1128] text-xs font-black"
                  >
                    Fund &amp; Claim 200%
                  </button>
                </div>

                {/* Trigger 2 */}
                <div className="bg-[#0F172A] border border-blue-400/30 rounded-xl p-4 flex flex-col justify-between space-y-3">
                  <div>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-blue-500/20 text-blue-300 font-bold">
                      TRIGGER 2 · REFERRAL
                    </span>
                    <h4 className="text-sm font-black text-white mt-2">Friend Referral Unlock</h4>
                    <p className="text-xs text-slate-400 mt-1">
                      Your code: <code className="text-yellow-300 font-mono">{referralCode}</code>. Enter a referral code for +₦3,500 &amp; +250 Coins.
                    </p>
                    <input
                      type="text"
                      value={referralInput}
                      onChange={(e) => setReferralInput(e.target.value.toUpperCase())}
                      className="w-full mt-2 bg-[#0A1128] border border-white/15 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={async () => {
                      setSubmitting(true);
                      try {
                        await onActivateBonus("REFERRAL", referralInput);
                      } finally {
                        setSubmitting(false);
                      }
                    }}
                    className="w-full py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-black"
                  >
                    Claim Referral Bonus
                  </button>
                </div>

                {/* Trigger 3 */}
                <div className="bg-[#0F172A] border border-emerald-400/30 rounded-xl p-4 flex flex-col justify-between space-y-3">
                  <div>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold">
                      TRIGGER 3 · PROMO COUPON
                    </span>
                    <h4 className="text-sm font-black text-white mt-2">Redeem Coupon Code</h4>
                    <p className="text-xs text-slate-400 mt-1">
                      Active codes: ADSGAMON100, ADSRULE, VIPFREEBET.
                    </p>
                    <input
                      type="text"
                      value={promoCodeInput}
                      onChange={(e) => setPromoCodeInput(e.target.value.toUpperCase())}
                      className="w-full mt-2 bg-[#0A1128] border border-white/15 rounded-lg px-2.5 py-1.5 text-xs font-mono text-yellow-300"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={async () => {
                      setSubmitting(true);
                      try {
                        await onActivateBonus("COUPON", promoCodeInput);
                      } finally {
                        setSubmitting(false);
                      }
                    }}
                    className="w-full py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#0A1128] text-xs font-black"
                  >
                    Apply Coupon
                  </button>
                </div>
              </div>

              <div className="bg-[#0F172A] border border-white/10 rounded-xl p-3">
                <h5 className="text-xs font-bold text-white mb-2 flex items-center gap-1.5">
                  <Ticket className="w-3.5 h-3.5 text-yellow-400" /> Live Promotional Coupons
                </h5>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {coupons.map((cp) => (
                    <button
                      key={cp.id}
                      type="button"
                      onClick={() => setPromoCodeInput(cp.code)}
                      className="text-left p-2.5 rounded-lg bg-[#0A1128] border border-white/10 hover:border-yellow-400/50 transition-colors"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-black text-xs text-yellow-400">{cp.code}</span>
                        <span className="text-[10px] text-emerald-400 font-bold">
                          {cp.discountType === "BONUS_MATCH" ? `${cp.value}%` : formatNaira(cp.value)}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-400 mt-1">
                        {cp.rolloverMult}x Rollover · Used {cp.usageCount}/{cp.maxUsage}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === "LOYALTY" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-[#0F172A] border border-yellow-400/30 rounded-xl p-4 space-y-3 text-center">
                <div
                  className={`w-24 h-24 mx-auto rounded-full border-4 border-yellow-400 bg-gradient-to-tr from-[#1E3A8A] via-yellow-500/20 to-[#0A1128] flex items-center justify-center shadow-lg ${
                    wheelSpinning ? "animate-spin" : ""
                  }`}
                >
                  <Sparkles className="w-9 h-9 text-yellow-400" />
                </div>
                <div>
                  <h4 className="text-sm font-black text-white">Daily Check-In Bonus Spin Wheel</h4>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Current Streak: <b className="text-yellow-400">{checkInStreak} days</b> · Win AdSCoins, Free Bets, or Cashback!
                  </p>
                </div>
                {wheelPrize && (
                  <div className="bg-emerald-500/15 border border-emerald-500/40 rounded-lg px-3 py-2 text-xs font-bold text-emerald-300">
                    Won: {wheelPrize.label}!
                  </div>
                )}
                <button
                  type="button"
                  disabled={wheelSpinning}
                  onClick={handleSpinWheel}
                  className="w-full py-2.5 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-xs flex items-center justify-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${wheelSpinning ? "animate-spin" : ""}`} />
                  {wheelSpinning ? "Spinning Wheel..." : "Spin Daily Reward Wheel"}
                </button>
              </div>

              <div className="bg-[#0F172A] border border-blue-400/30 rounded-xl p-4 space-y-3">
                <h4 className="text-sm font-black text-white">Redeem AdSCoin Loyalty Points</h4>
                <p className="text-xs text-slate-400">
                  Available: <b className="text-blue-300 font-mono">{wallet.adscoinPoints.toLocaleString()} PTS</b>. Convert to Bonus Credit (1.2x rate) or Main Cash (0.5x rate).
                </p>
                <div>
                  <label className="text-[11px] font-bold text-slate-300 block mb-1">Coins to Redeem (Min 100)</label>
                  <input
                    type="number"
                    min={100}
                    step={100}
                    value={redeemCoins}
                    onChange={(e) => setRedeemCoins(e.target.value)}
                    className="w-full bg-[#0A1128] border border-white/15 rounded-lg px-3 py-2 text-sm font-mono font-bold text-white"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRedeemTarget("BONUS")}
                    className={`py-2 rounded-lg text-xs font-bold border ${
                      redeemTarget === "BONUS"
                        ? "bg-yellow-400 text-[#0A1128] border-yellow-400"
                        : "bg-[#0A1128] text-slate-300 border-white/10"
                    }`}
                  >
                    Bonus ({formatNaira(Number(redeemCoins || 0) * 1.2)})
                  </button>
                  <button
                    type="button"
                    onClick={() => setRedeemTarget("MAIN")}
                    className={`py-2 rounded-lg text-xs font-bold border ${
                      redeemTarget === "MAIN"
                        ? "bg-emerald-500 text-[#0A1128] border-emerald-400"
                        : "bg-[#0A1128] text-slate-300 border-white/10"
                    }`}
                  >
                    Cash ({formatNaira(Number(redeemCoins || 0) * 0.5)})
                  </button>
                </div>
                <button
                  type="button"
                  disabled={submitting || wallet.adscoinPoints < Number(redeemCoins || 0)}
                  onClick={async () => {
                    setSubmitting(true);
                    try {
                      await onRedeemCoins(Number(redeemCoins), redeemTarget);
                    } finally {
                      setSubmitting(false);
                    }
                  }}
                  className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-black text-xs disabled:opacity-50"
                >
                  Convert Points Now
                </button>
              </div>
            </div>
          )}

          {tab === "LEDGER" && (
            <div className="overflow-x-auto border border-white/10 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#0F172A] text-[10px] uppercase text-slate-400">
                  <tr>
                    <th className="p-2.5">Ref</th>
                    <th className="p-2.5">Type</th>
                    <th className="p-2.5">Bucket</th>
                    <th className="p-2.5 text-right">Amount</th>
                    <th className="p-2.5 text-right">Balance After</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 font-mono tabular-nums">
                  {transactions.slice(0, 25).map((tx) => (
                    <tr key={tx.id} className="hover:bg-white/5">
                      <td className="p-2.5 text-slate-300">{tx.reference}</td>
                      <td className="p-2.5 text-white font-sans font-semibold">{tx.type}</td>
                      <td className="p-2.5 text-yellow-300">{tx.walletBucket}</td>
                      <td
                        className={`p-2.5 text-right font-bold ${
                          tx.direction === "CREDIT" ? "text-emerald-400" : "text-red-400"
                        }`}
                      >
                        {tx.direction === "CREDIT" ? "+" : "-"}
                        {tx.walletBucket === "ADSCOIN" ? `${tx.amount} PTS` : formatNaira(tx.amount)}
                      </td>
                      <td className="p-2.5 text-right text-slate-300">
                        {tx.walletBucket === "ADSCOIN" ? `${tx.balanceAfter} PTS` : formatNaira(tx.balanceAfter)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
