import React, { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  RefreshCw,
  Search,
  Wallet,
  XCircle,
} from "lucide-react";
import {
  AdSGamOnCoupon,
  DepositRequestItem,
  PaystackCheckoutSession,
  formatNaira,
} from "./types";

export interface FundableUserRow {
  id: string;
  fullName: string;
  email: string;
  vipTier?: string;
  wallet?: {
    mainBalance: number;
    bonusBalance?: number;
  };
}

export interface FundMainWalletPayload {
  userId: string;
  amount: number;
  gateway: string;
  mode: "DIRECT_CREDIT" | "PAYSTACK_CHECKOUT";
  couponCode?: string;
  reference?: string;
  email?: string;
  applyBonus?: boolean;
  note?: string;
}

interface FundMainWalletPanelProps {
  panelLabel: string;
  users: FundableUserRow[];
  depositRequests: DepositRequestItem[];
  coupons?: AdSGamOnCoupon[];
  onFundMainWallet: (payload: FundMainWalletPayload) => Promise<{
    ok: boolean;
    mode?: string;
    paystackSession?: PaystackCheckoutSession;
    error?: string;
  }>;
  onCheckDepositPaystack?: (id: string) => Promise<void>;
  onDecideDeposit?: (
    id: string,
    decision: "APPROVE" | "REJECT",
    confirmManualOverride?: boolean
  ) => Promise<{ ok: boolean; requiresManualOverride?: boolean; error?: string } | void>;
}

const DIRECT_GATEWAYS = [
  { id: "ADMIN_DESK", label: "Direct Credit (Desk)" },
  { id: "BANK_TRANSFER", label: "Bank Transfer / NIBSS" },
  { id: "PAYSTACK", label: "Paystack Verified" },
  { id: "FLUTTERWAVE", label: "Flutterwave" },
  { id: "USDT_TRC20", label: "USDT (TRC20)" },
];

export const FundMainWalletPanel: React.FC<FundMainWalletPanelProps> = ({
  panelLabel,
  users,
  depositRequests,
  coupons = [],
  onFundMainWallet,
  onCheckDepositPaystack,
  onDecideDeposit,
}) => {
  const [userSearch, setUserSearch] = useState("");
  const [selectedUserId, setSelectedUserId] = useState(users[0]?.id || "");
  const [mode, setMode] = useState<"DIRECT_CREDIT" | "PAYSTACK_CHECKOUT">("DIRECT_CREDIT");
  const [gateway, setGateway] = useState("ADMIN_DESK");
  const [amount, setAmount] = useState("5000");
  const [couponCode, setCouponCode] = useState("");
  const [applyBonus, setApplyBonus] = useState(false);
  const [reference, setReference] = useState("");
  const [checkoutEmail, setCheckoutEmail] = useState("");
  const [note, setNote] = useState(`${panelLabel} Main Wallet Funding`);
  const [submitting, setSubmitting] = useState(false);
  const [createdSession, setCreatedSession] = useState<PaystackCheckoutSession | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [checkingDepId, setCheckingDepId] = useState<string | null>(null);
  const [decidingDepId, setDecidingDepId] = useState<string | null>(null);
  const [manualOverrideDepId, setManualOverrideDepId] = useState<string | null>(null);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.id.toLowerCase().includes(q)
    );
  }, [users, userSearch]);

  const activeUser = useMemo(
    () =>
      users.find((u) => u.id === selectedUserId) ||
      filteredUsers[0] ||
      users[0] ||
      null,
    [users, filteredUsers, selectedUserId]
  );

  useEffect(() => {
    if (!selectedUserId && users[0]?.id) {
      setSelectedUserId(users[0].id);
    }
  }, [users, selectedUserId]);

  useEffect(() => {
    if (activeUser?.email) {
      setCheckoutEmail(activeUser.email);
    }
  }, [activeUser?.id, activeUser?.email]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeUser) return;
    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount < 100) return;

    setSubmitting(true);
    setCreatedSession(null);
    try {
      const res = await onFundMainWallet({
        userId: activeUser.id,
        amount: numAmount,
        gateway: mode === "PAYSTACK_CHECKOUT" ? "PAYSTACK" : gateway,
        mode,
        couponCode: couponCode.trim() || undefined,
        reference: reference.trim() || undefined,
        email: checkoutEmail.trim() || activeUser.email,
        applyBonus,
        note: note.trim() || `${panelLabel} Main Wallet Funding`,
      });
      if (res.ok && res.paystackSession) {
        setCreatedSession(res.paystackSession);
      } else if (res.ok) {
        setReference("");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const activeQueueCount = depositRequests.filter(
    (d) => d.status === "PENDING_APPROVAL" || d.status === "AWAITING_CHECKOUT"
  ).length;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* LEFT: FUND MAIN WALLET FORM */}
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-5 bg-[#0F172A] border border-emerald-500/35 rounded-2xl p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-black text-emerald-400 flex items-center gap-2">
            <Wallet className="w-4 h-4" />
            Fund Main Wallet ({panelLabel})
          </h3>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-bold">
            PRIVILEGED DESK
          </span>
        </div>

        {/* USER PICKER + SEARCH */}
        <div className="space-y-2 text-xs">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={userSearch}
              onChange={(e) => setUserSearch(e.target.value)}
              placeholder="Search player by name, email, or user ID..."
              className="w-full bg-[#0A1128] border border-white/15 rounded-xl pl-8 pr-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none focus:border-emerald-400"
            />
          </div>
          <select
            value={activeUser?.id || ""}
            onChange={(e) => setSelectedUserId(e.target.value)}
            className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2.5 text-xs text-white outline-none focus:border-emerald-400"
          >
            {filteredUsers.length === 0 ? (
              <option value="">No matching player accounts</option>
            ) : (
              filteredUsers.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName} ({u.email}) — Main: {formatNaira(u.wallet?.mainBalance ?? 0)}
                </option>
              ))
            )}
          </select>
        </div>

        {activeUser && (
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="bg-[#0A1128] border border-emerald-500/25 rounded-xl p-2.5">
              <span className="text-[10px] text-slate-400 block">Current Main Cash</span>
              <b className="font-mono text-emerald-400 tabular-nums">
                {formatNaira(activeUser.wallet?.mainBalance ?? 0)}
              </b>
            </div>
            <div className="bg-[#0A1128] border border-yellow-400/25 rounded-xl p-2.5">
              <span className="text-[10px] text-slate-400 block">Current Bonus</span>
              <b className="font-mono text-yellow-400 tabular-nums">
                {formatNaira(activeUser.wallet?.bonusBalance ?? 0)}
              </b>
            </div>
          </div>
        )}

        {/* FUNDING MODE SWITCH */}
        <div className="grid grid-cols-2 gap-2 text-xs">
          <button
            type="button"
            onClick={() => setMode("DIRECT_CREDIT")}
            className={`py-2 px-2.5 rounded-xl font-bold border transition-all cursor-pointer ${
              mode === "DIRECT_CREDIT"
                ? "bg-emerald-500 text-[#0A1128] border-emerald-400"
                : "bg-[#0A1128] text-slate-300 border-white/10 hover:border-white/25"
            }`}
          >
            Direct Credit Now
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("PAYSTACK_CHECKOUT");
              setGateway("PAYSTACK");
            }}
            className={`py-2 px-2.5 rounded-xl font-bold border transition-all cursor-pointer ${
              mode === "PAYSTACK_CHECKOUT"
                ? "bg-yellow-400 text-[#0A1128] border-yellow-400"
                : "bg-[#0A1128] text-slate-300 border-white/10 hover:border-white/25"
            }`}
          >
            Paystack Checkout Link
          </button>
        </div>

        {/* AMOUNT & PRESETS */}
        <div className="space-y-1.5 text-xs">
          <label className="text-[11px] font-bold text-slate-300 block">
            Main Wallet Funding Amount (Min ₦100)
          </label>
          <input
            type="number"
            min={100}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2.5 text-sm font-mono font-bold text-white tabular-nums outline-none focus:border-emerald-400"
          />
          <div className="flex flex-wrap gap-1.5">
            {[1000, 2500, 5000, 10000, 25000, 50000].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setAmount(String(preset))}
                className="px-2 py-1 rounded-md bg-white/5 hover:bg-emerald-500 hover:text-[#0A1128] text-[11px] font-mono font-bold text-slate-300 transition-colors cursor-pointer"
              >
                ₦{preset.toLocaleString()}
              </button>
            ))}
          </div>
        </div>

        {mode === "DIRECT_CREDIT" ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">Funding Rail / Gateway</label>
              <select
                value={gateway}
                onChange={(e) => setGateway(e.target.value)}
                className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-2.5 py-2 font-bold text-white"
              >
                {DIRECT_GATEWAYS.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">
                Optional Reference (Auto if blank)
              </label>
              <input
                type="text"
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="e.g. PSK_... or Bank Ref"
                className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-2.5 py-2 font-mono text-white"
              />
            </div>
          </div>
        ) : (
          <div className="text-xs">
            <label className="text-[11px] text-slate-400 block mb-1">
              Customer Receipt Email (Paystack)
            </label>
            <input
              type="email"
              value={checkoutEmail}
              onChange={(e) => setCheckoutEmail(e.target.value)}
              placeholder="player@adsgamon.ng"
              className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-white"
            />
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <div>
            <label className="text-[11px] text-slate-400 block mb-1">Promo Coupon (Optional)</label>
            <input
              type="text"
              value={couponCode}
              onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
              placeholder={coupons[0]?.code || "ADSGAMON100"}
              className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-2.5 py-2 font-mono text-yellow-300"
            />
          </div>
          <div>
            <label className="text-[11px] text-slate-400 block mb-1">Audit Ledger Note</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-2.5 py-2 text-white"
            />
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={applyBonus}
            onChange={(e) => setApplyBonus(e.target.checked)}
            className="rounded border-white/20 bg-[#0A1128] accent-emerald-500"
          />
          Apply eligible Welcome Match / Coupon Bonus alongside Main Wallet credit
        </label>

        <button
          type="submit"
          disabled={submitting || !activeUser || Number(amount) < 100}
          className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#0A1128] font-black text-xs transition-all disabled:opacity-50 cursor-pointer"
        >
          {submitting
            ? "Processing Main Wallet Funding..."
            : mode === "PAYSTACK_CHECKOUT"
              ? `Create Paystack Checkout (${formatNaira(Number(amount || 0))})`
              : `Fund Main Wallet (${formatNaira(Number(amount || 0))})`}
        </button>

        {createdSession && (
          <div className="bg-[#0A1128] border border-emerald-400/40 rounded-xl p-3 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono font-bold text-emerald-300">
                Ref: {createdSession.reference}
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300">
                {createdSession.mode}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <a
                href={createdSession.authorizationUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-[11px]"
              >
                Open Paystack Checkout <ExternalLink className="w-3 h-3" />
              </a>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(createdSession.authorizationUrl);
                  setCopiedUrl(true);
                  setTimeout(() => setCopiedUrl(false), 2000);
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-white font-bold text-[11px] cursor-pointer"
              >
                <Copy className="w-3 h-3" />
                {copiedUrl ? "Copied URL" : "Copy Link"}
              </button>
            </div>
          </div>
        )}
      </form>

      {/* RIGHT: MAIN WALLET FUNDING & PAYSTACK APPROVAL QUEUE */}
      <div className="lg:col-span-7 bg-[#0F172A] border border-emerald-500/30 rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs sm:text-sm font-black text-emerald-300 flex items-center gap-2">
            <CreditCard className="w-4 h-4" />
            Main Wallet Funding &amp; Paystack Approval Queue ({activeQueueCount} active /{" "}
            {depositRequests.length} total)
          </h3>
          <span className="text-[11px] text-slate-400">
            Verify live Paystack status &amp; accept to credit Main Wallet
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[440px] overflow-y-auto pr-1">
          {depositRequests.length === 0 ? (
            <p className="col-span-full text-xs text-slate-400 py-8 text-center">
              No Main Wallet funding or Paystack checkout records yet.
            </p>
          ) : (
            depositRequests.map((dep) => {
              const isActionable =
                dep.status === "PENDING_APPROVAL" || dep.status === "AWAITING_CHECKOUT";
              const paidOnPaystack = dep.paystackStatus === "success";
              return (
                <div
                  key={dep.id}
                  className={`bg-[#0A1128] border rounded-xl p-3.5 text-xs space-y-2 ${
                    dep.status === "PENDING_APPROVAL"
                      ? "border-yellow-400/45"
                      : dep.status === "APPROVED"
                        ? "border-emerald-500/30"
                        : "border-white/10"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-white truncate">{dep.userName}</p>
                      <p className="text-[10px] text-slate-400 truncate">{dep.email}</p>
                    </div>
                    <span className="font-mono font-black text-sm text-emerald-400 tabular-nums shrink-0">
                      {formatNaira(dep.amount)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                    <span className="px-2 py-0.5 rounded bg-blue-500/20 text-blue-300 font-bold">
                      {dep.gateway}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded font-bold ${
                        paidOnPaystack
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-amber-500/20 text-amber-300"
                      }`}
                    >
                      {String(dep.paystackStatus || "ready").toUpperCase()}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded font-bold ${
                        dep.status === "APPROVED"
                          ? "bg-emerald-500/20 text-emerald-300"
                          : dep.status === "REJECTED"
                            ? "bg-red-500/20 text-red-300"
                            : dep.status === "PENDING_APPROVAL"
                              ? "bg-yellow-400/20 text-yellow-300"
                              : "bg-slate-700 text-slate-300"
                      }`}
                    >
                      {dep.status}
                    </span>
                  </div>

                  <div className="text-[10px] font-mono text-slate-400 flex items-center justify-between gap-2">
                    <span className="truncate">Ref: {dep.reference}</span>
                    <span className="shrink-0">{new Date(dep.createdAt).toLocaleTimeString()}</span>
                  </div>

                  {dep.gateway === "PAYSTACK" && isActionable && onCheckDepositPaystack && (
                    <button
                      type="button"
                      disabled={checkingDepId === dep.id}
                      onClick={async () => {
                        setCheckingDepId(dep.id);
                        try {
                          await onCheckDepositPaystack(dep.id);
                        } finally {
                          setCheckingDepId(null);
                        }
                      }}
                      className="w-full py-1.5 rounded-lg bg-blue-600/25 hover:bg-blue-600/40 border border-blue-400/30 text-blue-200 font-bold text-[11px] flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw
                        className={`w-3 h-3 ${checkingDepId === dep.id ? "animate-spin" : ""}`}
                      />
                      {checkingDepId === dep.id
                        ? "Checking Paystack..."
                        : "Verify Live Status on Paystack"}
                    </button>
                  )}

                  {isActionable && onDecideDeposit ? (
                    <div className="space-y-2 pt-1">
                      {manualOverrideDepId === dep.id && (
                        <div className="bg-amber-500/15 border border-amber-400/40 rounded-lg p-2 space-y-1.5 text-[11px] text-amber-200">
                          <p className="font-bold">
                            Paystack status is &quot;{dep.paystackStatus}&quot; (not yet &quot;success&quot;).
                            Accept &amp; credit anyway?
                          </p>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              disabled={decidingDepId === dep.id}
                              onClick={async () => {
                                setDecidingDepId(dep.id);
                                try {
                                  await onDecideDeposit(dep.id, "APPROVE", true);
                                  setManualOverrideDepId(null);
                                } finally {
                                  setDecidingDepId(null);
                                }
                              }}
                              className="flex-1 py-1 rounded bg-amber-400 text-[#0A1128] font-black text-[10px] cursor-pointer"
                            >
                              Confirm Manual Credit
                            </button>
                            <button
                              type="button"
                              onClick={() => setManualOverrideDepId(null)}
                              className="px-2.5 py-1 rounded bg-white/10 text-slate-200 font-bold text-[10px] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}

                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={decidingDepId === dep.id}
                          onClick={async () => {
                            setDecidingDepId(dep.id);
                            try {
                              const res = await onDecideDeposit(dep.id, "APPROVE", false);
                              if (res && res.requiresManualOverride) {
                                setManualOverrideDepId(dep.id);
                              }
                            } finally {
                              setDecidingDepId(null);
                            }
                          }}
                          className="flex-1 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#0A1128] font-black text-[11px] flex items-center justify-center gap-1 disabled:opacity-50 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Accept &amp; Credit
                        </button>
                        <button
                          type="button"
                          disabled={decidingDepId === dep.id}
                          onClick={async () => {
                            setDecidingDepId(dep.id);
                            try {
                              await onDecideDeposit(dep.id, "REJECT", false);
                              setManualOverrideDepId(null);
                            } finally {
                              setDecidingDepId(null);
                            }
                          }}
                          className="flex-1 py-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-300 font-bold text-[11px] flex items-center justify-center gap-1 disabled:opacity-50 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Reject
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-[10px] text-slate-400 italic truncate">
                      {dep.reviewedBy ? `Reviewed by ${dep.reviewedBy}` : dep.adminNote}
                    </p>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
