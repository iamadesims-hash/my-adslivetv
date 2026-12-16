import React, { useState } from "react";
import {
  Wallet,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Webhook,
  Sliders,
  CreditCard,
  RefreshCw,
} from "lucide-react";
import {
  AdSGamOnUserProfile,
  AdSGamOnWallet,
  DepositRequestItem,
  KycSubmission,
  WebhookLogItem,
  WithdrawalRequestItem,
  formatNaira,
} from "../../components/adsgamon/types";

export interface AdminUserWithWallet extends AdSGamOnUserProfile {
  wallet: AdSGamOnWallet;
}

interface AdminFinanceAndKycProps {
  users: AdminUserWithWallet[];
  kycSubmissions: KycSubmission[];
  depositRequests: DepositRequestItem[];
  withdrawalRequests: WithdrawalRequestItem[];
  webhookLogs: WebhookLogItem[];
  onAdjustUserBalance: (payload: {
    userId: string;
    action: "ADD" | "REMOVE" | "SET";
    bucket: "MAIN" | "BONUS" | "ADSCOIN";
    amount: number;
    vipTier?: string;
    status?: string;
    kycStatus?: string;
    note?: string;
  }) => Promise<void>;
  onDecideKyc: (id: string, decision: "APPROVE" | "REJECT", adminNote: string) => Promise<void>;
  onCheckDepositPaystack: (id: string) => Promise<void>;
  onDecideDeposit: (
    id: string,
    decision: "APPROVE" | "REJECT",
    confirmManualOverride?: boolean
  ) => Promise<{ ok: boolean; requiresManualOverride?: boolean; error?: string } | void>;
  onDecideWithdrawal: (id: string, decision: "APPROVE" | "REJECT") => Promise<void>;
}

export const AdminFinanceAndKyc: React.FC<AdminFinanceAndKycProps> = ({
  users,
  kycSubmissions,
  depositRequests,
  withdrawalRequests,
  webhookLogs,
  onAdjustUserBalance,
  onDecideKyc,
  onCheckDepositPaystack,
  onDecideDeposit,
  onDecideWithdrawal,
}) => {
  const [selectedUserId, setSelectedUserId] = useState(users[0]?.id || "");
  const [action, setAction] = useState<"ADD" | "REMOVE" | "SET">("ADD");
  const [bucket, setBucket] = useState<"MAIN" | "BONUS" | "ADSCOIN">("MAIN");
  const [amount, setAmount] = useState("10000");
  const [vipTier, setVipTier] = useState("");
  const [accountStatus, setAccountStatus] = useState("");
  const [kycOverride, setKycOverride] = useState("");
  const [note, setNote] = useState("Admin Free Controller Adjustment");
  const [kycNotes, setKycNotes] = useState<Record<string, string>>({});
  const [checkingDepId, setCheckingDepId] = useState<string | null>(null);
  const [decidingDepId, setDecidingDepId] = useState<string | null>(null);
  const [manualOverrideDepId, setManualOverrideDepId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const activeUser = users.find((u) => u.id === selectedUserId) || users[0];

  const handleBalanceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeUser) return;
    setBusy(true);
    try {
      await onAdjustUserBalance({
        userId: activeUser.id,
        action,
        bucket,
        amount: Number(amount || 0),
        vipTier: vipTier || undefined,
        status: accountStatus || undefined,
        kycStatus: kycOverride || undefined,
        note: note.trim() || "Admin Free Balance Control",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* ADMIN FREE BALANCE & ACCOUNT CONTROLLER */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <form
          onSubmit={handleBalanceSubmit}
          className="lg:col-span-6 bg-[#0F172A] border border-yellow-400/30 rounded-2xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-black text-yellow-400 flex items-center gap-2">
              <Sliders className="w-4 h-4" />
              Admin Free Balance &amp; Membership Controller
            </h3>
            <span className="text-[10px] font-mono text-slate-400">ADD / REMOVE / SET</span>
          </div>

          <div className="text-xs">
            <label className="text-[11px] font-bold text-slate-300 block mb-1">
              Target Player / Creator Account
            </label>
            <select
              value={activeUser?.id || ""}
              onChange={(e) => setSelectedUserId(e.target.value)}
              className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2.5 text-white"
            >
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName} ({u.email}) — Cash {formatNaira(u.wallet.mainBalance)}
                </option>
              ))}
            </select>
          </div>

          {activeUser && (
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div className="bg-[#0A1128] border border-emerald-500/25 rounded-xl p-2.5">
                <span className="text-[10px] text-slate-400 block">Main Cash</span>
                <b className="font-mono text-emerald-400 tabular-nums">
                  {formatNaira(activeUser.wallet.mainBalance)}
                </b>
              </div>
              <div className="bg-[#0A1128] border border-yellow-400/25 rounded-xl p-2.5">
                <span className="text-[10px] text-slate-400 block">Bonus Wallet</span>
                <b className="font-mono text-yellow-400 tabular-nums">
                  {formatNaira(activeUser.wallet.bonusBalance)}
                </b>
              </div>
              <div className="bg-[#0A1128] border border-blue-400/25 rounded-xl p-2.5">
                <span className="text-[10px] text-slate-400 block">AdSCoins</span>
                <b className="font-mono text-blue-300 tabular-nums">
                  {activeUser.wallet.adscoinPoints.toLocaleString()} PTS
                </b>
              </div>
            </div>
          )}

          <div className="grid grid-cols-3 gap-2.5 text-xs">
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">Operation</label>
              <select
                value={action}
                onChange={(e) => setAction(e.target.value as typeof action)}
                className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-2.5 py-2 font-bold text-white"
              >
                <option value="ADD">ADD (+)</option>
                <option value="REMOVE">REMOVE (-)</option>
                <option value="SET">SET EXACT (=)</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">Wallet Bucket</label>
              <select
                value={bucket}
                onChange={(e) => setBucket(e.target.value as typeof bucket)}
                className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-2.5 py-2 font-bold text-white"
              >
                <option value="MAIN">MAIN CASH (₦)</option>
                <option value="BONUS">BONUS (₦)</option>
                <option value="ADSCOIN">ADSCOIN (PTS)</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">Amount</label>
              <input
                type="number"
                min={0}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-2.5 py-2 font-mono text-white tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-xs">
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">VIP Tier Override</label>
              <select
                value={vipTier}
                onChange={(e) => setVipTier(e.target.value)}
                className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-2.5 py-2 text-white"
              >
                <option value="">Keep Current</option>
                <option value="Free">Free</option>
                <option value="Bronze">Bronze</option>
                <option value="Silver">Silver</option>
                <option value="Gold">Gold</option>
                <option value="Premium">Premium</option>
                <option value="VIP">VIP 4K</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">Account Status</label>
              <select
                value={accountStatus}
                onChange={(e) => setAccountStatus(e.target.value)}
                className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-2.5 py-2 text-white"
              >
                <option value="">Keep Current</option>
                <option value="ACTIVE">ACTIVE</option>
                <option value="SUSPENDED">SUSPENDED</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">KYC Override</label>
              <select
                value={kycOverride}
                onChange={(e) => setKycOverride(e.target.value)}
                className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-2.5 py-2 text-white"
              >
                <option value="">Keep Current</option>
                <option value="VERIFIED">VERIFIED</option>
                <option value="PENDING_REVIEW">PENDING_REVIEW</option>
                <option value="REJECTED">REJECTED</option>
              </select>
            </div>
          </div>

          <div className="text-xs">
            <label className="text-[11px] text-slate-400 block mb-1">Audit Ledger Note</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-white"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-xs disabled:opacity-60"
          >
            {busy ? "Applying Update..." : "Apply Balance & Account Update"}
          </button>
        </form>

        {/* USER ACCOUNTS DIRECTORY */}
        <div className="lg:col-span-6 bg-[#0F172A] border border-white/10 rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-black text-white flex items-center gap-2">
            <Wallet className="w-4 h-4 text-emerald-400" />
            Player &amp; Creator Wallet Directory ({users.length})
          </h3>
          <div className="overflow-x-auto border border-white/10 rounded-xl max-h-[380px] overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0A1128] text-[10px] uppercase text-slate-400 sticky top-0">
                <tr>
                  <th className="p-2.5">Account</th>
                  <th className="p-2.5">Tier / KYC</th>
                  <th className="p-2.5 text-right">Cash</th>
                  <th className="p-2.5 text-right">Bonus</th>
                  <th className="p-2.5 text-right">Coins</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 font-mono tabular-nums">
                {users.map((u) => (
                  <tr
                    key={u.id}
                    onClick={() => setSelectedUserId(u.id)}
                    className={`cursor-pointer transition-colors ${
                      activeUser?.id === u.id ? "bg-yellow-400/10" : "hover:bg-white/5"
                    }`}
                  >
                    <td className="p-2.5 font-sans">
                      <div className="font-bold text-white">{u.fullName}</div>
                      <div className="text-[10px] text-slate-400">{u.email}</div>
                    </td>
                    <td className="p-2.5 font-sans">
                      <span className="px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-300 text-[10px] font-bold mr-1">
                        {u.vipTier}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          u.kycStatus === "VERIFIED"
                            ? "bg-emerald-500/20 text-emerald-300"
                            : u.kycStatus === "REJECTED"
                              ? "bg-red-500/20 text-red-300"
                              : "bg-yellow-400/15 text-yellow-300"
                        }`}
                      >
                        {u.kycStatus === "UNVERIFIED" ? "NOT_SUBMITTED" : u.kycStatus}
                      </span>
                    </td>
                    <td className="p-2.5 text-right text-emerald-400 font-bold">
                      {formatNaira(u.wallet.mainBalance)}
                    </td>
                    <td className="p-2.5 text-right text-yellow-300">
                      {formatNaira(u.wallet.bonusBalance)}
                    </td>
                    <td className="p-2.5 text-right text-blue-300">
                      {u.wallet.adscoinPoints}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* ROW 2: MAIN WALLET FUNDING APPROVAL QUEUE (PAYSTACK CHECKOUT -> ADMIN ACCEPT) */}
      <div className="bg-[#0F172A] border border-emerald-500/30 rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs sm:text-sm font-black text-emerald-300 flex items-center gap-2">
            <CreditCard className="w-4 h-4" />
            Main Wallet Funding &amp; Paystack Checkout Approval Queue (
            {depositRequests.filter((d) => d.status === "PENDING_APPROVAL" || d.status === "AWAITING_CHECKOUT").length} active / {depositRequests.length} total)
          </h3>
          <span className="text-[11px] text-slate-400">
            Accepting a funding request verifies Paystack status &amp; credits the player&apos;s Main Wallet (+ eligible bonus).
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 max-h-[380px] overflow-y-auto">
          {depositRequests.length === 0 ? (
            <p className="col-span-full text-xs text-slate-400 py-6 text-center">
              No Paystack / wallet funding requests submitted yet. Players must initialize Paystack checkout and submit Fund Main Wallet.
            </p>
          ) : (
            depositRequests.map((dep) => {
              const isActionable = dep.status === "PENDING_APPROVAL" || dep.status === "AWAITING_CHECKOUT";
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
                      Paystack: {dep.paystackStatus.toUpperCase()}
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
                    {dep.couponCode && (
                      <span className="px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 font-bold">
                        {dep.couponCode}
                      </span>
                    )}
                  </div>

                  <div className="text-[10px] font-mono text-slate-400 flex items-center justify-between gap-2">
                    <span className="truncate">Ref: {dep.reference}</span>
                    <span className="shrink-0">{new Date(dep.createdAt).toLocaleTimeString()}</span>
                  </div>

                  {dep.gateway === "PAYSTACK" && isActionable && (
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
                      className="w-full py-1.5 rounded-lg bg-blue-600/25 hover:bg-blue-600/40 border border-blue-400/30 text-blue-200 font-bold text-[11px] flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3 h-3 ${checkingDepId === dep.id ? "animate-spin" : ""}`} />
                      {checkingDepId === dep.id ? "Checking Paystack..." : "Verify Live Status on Paystack"}
                    </button>
                  )}

                  {isActionable ? (
                    <div className="space-y-2 pt-1">
                      {manualOverrideDepId === dep.id && (
                        <div className="bg-amber-500/15 border border-amber-400/40 rounded-lg p-2 space-y-1.5 text-[11px] text-amber-200">
                          <p className="font-bold">
                            Paystack status is &quot;{dep.paystackStatus}&quot; (not yet &quot;success&quot;). Accept &amp; credit anyway?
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
                              className="flex-1 py-1 rounded bg-amber-400 text-[#0A1128] font-black text-[10px]"
                            >
                              Confirm Manual Credit
                            </button>
                            <button
                              type="button"
                              onClick={() => setManualOverrideDepId(null)}
                              className="px-2.5 py-1 rounded bg-white/10 text-slate-200 font-bold text-[10px]"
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
                          className="flex-1 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#0A1128] font-black text-[11px] flex items-center justify-center gap-1 disabled:opacity-50"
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
                          className="flex-1 py-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-300 font-bold text-[11px] flex items-center justify-center gap-1 disabled:opacity-50"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Reject
                        </button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-[10px] text-slate-400 italic">
                      {dep.reviewedBy ? `Reviewed by ${dep.reviewedBy}` : dep.adminNote}
                    </p>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* ROW 3: KYC APPROVAL DESK + WITHDRAWAL APPROVALS + GATEWAY WEBHOOK LOGS */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* REAL-LIFE KYC COMPLIANCE DESK */}
        <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-4 space-y-3">
          <h3 className="text-xs font-black text-white flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-yellow-400" />
            Real-Life KYC Review Queue ({kycSubmissions.length})
          </h3>
          <div className="space-y-2.5 max-h-80 overflow-y-auto">
            {kycSubmissions.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">No KYC submissions yet.</p>
            ) : (
              kycSubmissions.map((kyc) => (
                <div
                  key={kyc.id}
                  className="bg-[#0A1128] border border-white/10 rounded-xl p-3 text-xs space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-white">{kyc.fullName}</span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                        kyc.status === "VERIFIED"
                          ? "bg-emerald-500/20 text-emerald-300"
                          : kyc.status === "REJECTED"
                            ? "bg-red-500/20 text-red-300"
                            : "bg-yellow-400/20 text-yellow-300"
                      }`}
                    >
                      {kyc.status}
                    </span>
                  </div>
                  <p className="text-[11px] font-mono text-slate-300">
                    {kyc.idType} · {kyc.idNumberMasked} · {kyc.country}
                  </p>
                  <p className="text-[10px] text-slate-400 truncate">
                    Doc: {kyc.documentRef} | Selfie: {kyc.selfieRef}
                  </p>
                  {kyc.status === "PENDING_REVIEW" ? (
                    <div className="space-y-2 pt-1">
                      <input
                        type="text"
                        value={kycNotes[kyc.id] || ""}
                        onChange={(e) =>
                          setKycNotes((prev) => ({ ...prev, [kyc.id]: e.target.value }))
                        }
                        placeholder="Reviewer note (optional)..."
                        className="w-full bg-[#0F172A] border border-white/10 rounded-lg px-2.5 py-1.5 text-[11px] text-white"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => onDecideKyc(kyc.id, "APPROVE", kycNotes[kyc.id] || "")}
                          className="flex-1 py-1.5 rounded-lg bg-emerald-500 text-[#0A1128] font-bold text-[11px] flex items-center justify-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => onDecideKyc(kyc.id, "REJECT", kycNotes[kyc.id] || "")}
                          className="flex-1 py-1.5 rounded-lg bg-red-500/20 text-red-300 font-bold text-[11px] flex items-center justify-center gap-1"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Reject
                        </button>
                      </div>
                    </div>
                  ) : (
                    kyc.adminNote && (
                      <p className="text-[10px] text-slate-400 italic">{kyc.adminNote}</p>
                    )
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* WITHDRAWAL APPROVAL QUEUE */}
        <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-4 space-y-3">
          <h3 className="text-xs font-black text-white">
            Withdrawal Approval Queue ({withdrawalRequests.length})
          </h3>
          <div className="space-y-2.5 max-h-80 overflow-y-auto">
            {withdrawalRequests.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">No withdrawal requests.</p>
            ) : (
              withdrawalRequests.map((wd) => (
                <div
                  key={wd.id}
                  className="bg-[#0A1128] border border-white/10 rounded-xl p-3 text-xs space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white">{wd.userName}</span>
                    <span className="font-mono font-bold text-yellow-400 tabular-nums">
                      {formatNaira(wd.amount)}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 truncate">
                    {wd.gateway} · {wd.destination}
                  </p>
                  {wd.status === "PENDING" ? (
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onDecideWithdrawal(wd.id, "APPROVE")}
                        className="flex-1 py-1.5 rounded bg-emerald-500 text-[#0A1128] font-bold text-[11px] flex items-center justify-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => onDecideWithdrawal(wd.id, "REJECT")}
                        className="flex-1 py-1.5 rounded bg-red-500/20 text-red-300 font-bold text-[11px] flex items-center justify-center gap-1"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Reject
                      </button>
                    </div>
                  ) : (
                    <span className="inline-block text-[11px] font-mono text-emerald-300">
                      {wd.status}
                    </span>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* LIVE PAYMENT WEBHOOK AUDIT LOG */}
        <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-4 space-y-3">
          <h3 className="text-xs font-black text-blue-300 flex items-center gap-1.5">
            <Webhook className="w-4 h-4" /> Paystack / Flutterwave Webhook Log
          </h3>
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {webhookLogs.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">
                No payment webhook events captured yet.
              </p>
            ) : (
              webhookLogs.map((log) => (
                <div
                  key={log.id}
                  className="bg-[#0A1128] border border-white/10 rounded-xl p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-yellow-300">{log.provider}</span>
                    <span className="font-mono font-bold text-emerald-400 tabular-nums">
                      {formatNaira(log.amount)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono">
                    <span className="truncate max-w-[160px]">{log.reference}</span>
                    <span>{log.status}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
