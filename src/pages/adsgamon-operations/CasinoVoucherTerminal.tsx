import React, { useCallback, useEffect, useState } from "react";
import { Check, Copy, RefreshCw, Ticket, Wallet } from "lucide-react";
import { formatNaira } from "../../components/adsgamon/types";

interface VoucherRecord {
  id: string;
  maskedPin: string;
  amountNgn: number;
  status: string;
  createdBy?: string;
  redeemedBy?: string | null;
  createdAt: string;
}

interface AgentVoucherSummary {
  referralCode: string;
  referralLink: string;
  commissionPct: number;
  totalTurnoverNgn: number;
  estCommissionNgn: number;
  recentVouchers: VoucherRecord[];
}

interface CasinoVoucherTerminalProps {
  authToken?: string | null;
  onNotify: (type: "ok" | "err", msg: string) => void;
}

export const CasinoVoucherTerminal: React.FC<CasinoVoucherTerminalProps> = ({
  authToken,
  onNotify,
}) => {
  const [summary, setSummary] = useState<AgentVoucherSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [amount, setAmount] = useState(5000);
  const [issuing, setIssuing] = useState(false);
  const [issuedPin, setIssuedPin] = useState<string | null>(null);
  const [redeemPin, setRedeemPin] = useState("");
  const [redeeming, setRedeeming] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const authHeaders = useCallback(
    () => ({
      "Content-Type": "application/json",
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    }),
    [authToken]
  );

  const loadSummary = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/casino/agent/summary", { headers: authHeaders() });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Sign in to load cashier voucher desk.");
      setSummary(json as AgentVoucherSummary);
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Failed to load voucher summary.");
    } finally {
      setLoading(false);
    }
  }, [authHeaders, onNotify]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  const handleIssueVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!Number.isFinite(amount) || amount < 100 || amount > 500000) {
      onNotify("err", "Enter a voucher amount between ₦100 and ₦500,000.");
      return;
    }
    setIssuing(true);
    try {
      const res = await fetch("/api/casino/agent/voucher", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ amountNgn: amount }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to generate voucher PIN.");
      setIssuedPin(json.pinCode);
      onNotify("ok", `Cash-in voucher ${json.voucher.maskedPin} issued (${formatNaira(amount)}).`);
      await loadSummary();
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Voucher issuance failed.");
    } finally {
      setIssuing(false);
    }
  };

  const handleRedeemVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!redeemPin.trim()) return;
    setRedeeming(true);
    try {
      const res = await fetch("/api/casino/agent/voucher/redeem", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ pinCode: redeemPin.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Voucher redemption failed.");
      setRedeemPin("");
      onNotify("ok", `Redeemed ${formatNaira(json.amountNgn)} successfully.`);
      await loadSummary();
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Redeem failed.");
    } finally {
      setRedeeming(false);
    }
  };

  const handleCopy = (key: string, value: string) => {
    void navigator.clipboard?.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-white flex items-center gap-2">
            <Ticket className="w-5 h-5 text-yellow-400" />
            Casino Shop Cashier Voucher Terminal
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Dedicated operator terminal for generating hashed cash-in voucher PINs, redeeming walk-in
            customer vouchers, and tracking Agent referral turnover commissions.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadSummary()}
          disabled={loading}
          className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-slate-200 flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          Sync Desk
        </button>
      </div>

      {/* AGENT TURNOVER & REFERRAL SUMMARY */}
      {summary && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-4 space-y-1.5">
            <div className="text-[10px] font-bold uppercase text-slate-400">Agent Referral Code</div>
            <div className="text-xl font-black text-yellow-400 font-mono">{summary.referralCode}</div>
            <button
              type="button"
              onClick={() => handleCopy("ref", summary.referralLink)}
              className="text-[11px] font-bold text-emerald-300 hover:text-emerald-200 inline-flex items-center gap-1 cursor-pointer"
            >
              {copiedKey === "ref" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedKey === "ref" ? "Referral link copied" : "Copy referral link"}
            </button>
          </div>
          <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-4">
            <div className="text-[10px] font-bold uppercase text-slate-400">Casino Turnover</div>
            <div className="text-2xl font-black text-white mt-1 tabular-nums">
              {formatNaira(summary.totalTurnoverNgn)}
            </div>
          </div>
          <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-4">
            <div className="text-[10px] font-bold uppercase text-slate-400">
              Est. Commission ({summary.commissionPct}%)
            </div>
            <div className="text-2xl font-black text-emerald-400 mt-1 tabular-nums">
              {formatNaira(summary.estCommissionNgn)}
            </div>
          </div>
        </div>
      )}

      {/* ISSUE & REDEEM FORMS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <form
          onSubmit={handleIssueVoucher}
          className="bg-[#0F172A] border border-yellow-400/25 rounded-2xl p-5 space-y-4"
        >
          <h3 className="text-sm font-black text-white">Issue Cash-In Voucher PIN</h3>
          <div>
            <label className="block text-[11px] font-bold text-slate-400 mb-1">
              Voucher Value (₦100 – ₦500,000)
            </label>
            <input
              type="number"
              min={100}
              max={500000}
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
              className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white font-mono tabular-nums outline-none focus:border-yellow-400"
            />
          </div>
          <button
            type="submit"
            disabled={issuing}
            className="w-full py-2.5 rounded-xl bg-yellow-400 hover:bg-yellow-300 disabled:opacity-50 text-[#0A1128] text-xs font-black cursor-pointer"
          >
            {issuing ? "Generating Hashed PIN..." : `Generate ${formatNaira(amount)} Voucher PIN`}
          </button>

          {issuedPin && (
            <div className="bg-emerald-950/60 border border-emerald-400/40 rounded-xl p-3 flex items-center justify-between gap-3">
              <div>
                <div className="text-[10px] font-bold uppercase text-emerald-300">
                  One-Time PIN (Print or Give to Customer Now)
                </div>
                <div className="text-base font-black font-mono text-white tracking-wider">
                  {issuedPin}
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleCopy("pin", issuedPin)}
                className="px-3 py-2 rounded-lg bg-emerald-500 text-slate-950 text-xs font-black inline-flex items-center gap-1 cursor-pointer"
              >
                {copiedKey === "pin" ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                Copy
              </button>
            </div>
          )}
        </form>

        <form
          onSubmit={handleRedeemVoucher}
          className="bg-[#0F172A] border border-white/10 rounded-2xl p-5 space-y-4"
        >
          <h3 className="text-sm font-black text-white flex items-center gap-2">
            <Wallet className="w-4 h-4 text-emerald-400" />
            Redeem Voucher PIN at Counter
          </h3>
          <div>
            <label className="block text-[11px] font-bold text-slate-400 mb-1">Voucher PIN</label>
            <input
              type="text"
              value={redeemPin}
              onChange={(e) => setRedeemPin(e.target.value)}
              placeholder="ADS-XXXX-XXXX"
              className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white font-mono uppercase outline-none focus:border-emerald-400"
            />
          </div>
          <button
            type="submit"
            disabled={redeeming}
            className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-black cursor-pointer"
          >
            {redeeming ? "Validating & Crediting..." : "Validate & Redeem PIN"}
          </button>
        </form>
      </div>

      {/* RECENT VOUCHERS LEDGER */}
      <div className="bg-[#0F172A] border border-white/10 rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-white/10">
          <h3 className="text-sm font-black text-white">Recent Issued Vouchers (Masked)</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#0A1128] text-[10px] uppercase text-slate-400">
              <tr>
                <th className="px-4 py-3">Masked PIN</th>
                <th className="px-3 py-3">Amount</th>
                <th className="px-3 py-3">Status</th>
                <th className="px-3 py-3">Issued By</th>
                <th className="px-4 py-3 text-right">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {!summary?.recentVouchers?.length ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                    No shop vouchers issued yet.
                  </td>
                </tr>
              ) : (
                summary.recentVouchers.map((v) => (
                  <tr key={v.id}>
                    <td className="px-4 py-3 font-mono font-bold text-white">{v.maskedPin}</td>
                    <td className="px-3 py-3 font-mono text-yellow-400 tabular-nums">
                      {formatNaira(v.amountNgn)}
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-black ${
                          v.status === "ACTIVE"
                            ? "bg-emerald-500/20 text-emerald-300"
                            : "bg-slate-700 text-slate-300"
                        }`}
                      >
                        {v.status}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-slate-300">{v.createdBy || "Operator"}</td>
                    <td className="px-4 py-3 text-right text-slate-400 font-mono text-[11px]">
                      {new Date(v.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
