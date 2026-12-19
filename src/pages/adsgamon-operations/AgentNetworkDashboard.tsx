import React, { useState } from "react";
import {
  Users,
  Wallet,
  Download,
  UserPlus,
  ArrowDownUp,
  TrendingUp,
  BadgePercent,
} from "lucide-react";
import { AgentState, formatNaira } from "../../components/adsgamon/types";

interface AgentNetworkDashboardProps {
  agent: AgentState;
  onFundAgent: (amount: number) => Promise<void>;
  onCustomerTx: (customerRef: string, type: "CASH_IN" | "CASH_OUT", amount: number) => Promise<void>;
  onAddSubAgent: (name: string, location: string) => Promise<void>;
}

export const AgentNetworkDashboard: React.FC<AgentNetworkDashboardProps> = ({
  agent,
  onFundAgent,
  onCustomerTx,
  onAddSubAgent,
}) => {
  const [fundAmount, setFundAmount] = useState("25000");
  const [customerRef, setCustomerRef] = useState("PLR-88241");
  const [customerType, setCustomerType] = useState<"CASH_IN" | "CASH_OUT">("CASH_IN");
  const [customerAmount, setCustomerAmount] = useState("5000");
  const [subName, setSubName] = useState("");
  const [subLocation, setSubLocation] = useState("");
  const [calcTurnover, setCalcTurnover] = useState("2500000");
  const [calcGgr, setCalcGgr] = useState("450000");
  const [busy, setBusy] = useState(false);

  const estGgrComm = Number(calcGgr || 0) * agent.commissionRate;
  const estTurnComm = Number(calcTurnover || 0) * agent.turnoverCommissionRate;

  return (
    <div className="space-y-5">
      {/* AGENT HEADER STATS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#0F172A] border border-yellow-400/30 rounded-xl p-3.5">
          <span className="text-[11px] font-medium text-yellow-400">Master Agent Float</span>
          <p className="text-lg font-bold text-white font-mono tabular-nums mt-0.5">
            {formatNaira(agent.walletBalance)}
          </p>
          <span className="text-[11px] text-slate-400 font-mono">
            {agent.agentCode} · {agent.tier}
          </span>
        </div>
        <div className="bg-[#0F172A] border border-emerald-500/30 rounded-xl p-3.5">
          <span className="text-[11px] font-medium text-emerald-400">Pending Commission</span>
          <p className="text-lg font-bold text-emerald-400 font-mono tabular-nums mt-0.5">
            {formatNaira(agent.pendingCommission)}
          </p>
          <span className="text-[11px] text-slate-400 font-mono">
            {(agent.commissionRate * 100).toFixed(0)}% GGR · {(agent.turnoverCommissionRate * 100).toFixed(1)}% Turnover
          </span>
        </div>
        <div className="bg-[#0F172A] border border-blue-500/30 rounded-xl p-3.5">
          <span className="text-[11px] font-medium text-blue-300">Network Turnover</span>
          <p className="text-lg font-bold text-white font-mono tabular-nums mt-0.5">
            {formatNaira(agent.turnoverTotal)}
          </p>
          <span className="text-[11px] text-slate-400 font-mono tabular-nums">
            GGR: {formatNaira(agent.ggrAccumulated)}
          </span>
        </div>
        <div className="bg-[#0F172A] border border-white/15 rounded-xl p-3.5 flex flex-col justify-between">
          <span className="text-[11px] font-medium text-slate-400">Agent Statement</span>
          <a
            href="/api/adsgamon/agent/statement.csv"
            download
            className="mt-2 py-2 px-3 rounded-lg bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-bold text-xs flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" /> Download CSV
          </a>
        </div>
      </div>

      {/* ACTION ROW */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Agent Float Top-Up & Calculator */}
        <div className="bg-[#0F172A] border border-white/10 rounded-xl p-4 space-y-4">
          <div className="space-y-2.5">
            <h4 className="text-xs font-bold text-yellow-400 flex items-center gap-1.5">
              <Wallet className="w-4 h-4" /> Fund Master Agent Wallet
            </h4>
            <div className="flex gap-2">
              <input
                type="number"
                min={1000}
                value={fundAmount}
                onChange={(e) => setFundAmount(e.target.value)}
                className="flex-1 bg-[#0A1128] border border-white/15 rounded-lg px-3 py-2 text-xs font-mono font-bold text-white tabular-nums"
              />
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await onFundAgent(Number(fundAmount || 0));
                  } finally {
                    setBusy(false);
                  }
                }}
                className="px-3.5 py-2 rounded-lg bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-bold text-xs whitespace-nowrap shrink-0"
              >
                Top Up
              </button>
            </div>
          </div>

          <div className="pt-3 border-t border-white/10 space-y-2.5">
            <h4 className="text-xs font-bold text-blue-300 flex items-center gap-1.5">
              <BadgePercent className="w-4 h-4" /> Commission Estimator
            </h4>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Monthly Turnover</label>
                <input
                  type="number"
                  value={calcTurnover}
                  onChange={(e) => setCalcTurnover(e.target.value)}
                  className="w-full bg-[#0A1128] border border-white/15 rounded-lg px-2 py-1.5 font-mono text-white tabular-nums"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Monthly GGR</label>
                <input
                  type="number"
                  value={calcGgr}
                  onChange={(e) => setCalcGgr(e.target.value)}
                  className="w-full bg-[#0A1128] border border-white/15 rounded-lg px-2 py-1.5 font-mono text-white tabular-nums"
                />
              </div>
            </div>
            <div className="bg-[#0A1128] border border-emerald-500/30 rounded-lg p-2.5 text-xs font-mono tabular-nums">
              <div className="flex justify-between text-slate-400">
                <span>GGR Share (20%)</span>
                <span className="text-white">{formatNaira(estGgrComm)}</span>
              </div>
              <div className="flex justify-between text-slate-400">
                <span>Turnover Bonus (1.5%)</span>
                <span className="text-white">{formatNaira(estTurnComm)}</span>
              </div>
              <div className="flex justify-between font-bold text-emerald-400 border-t border-white/10 mt-1 pt-1">
                <span>Est. Payout</span>
                <span>{formatNaira(estGgrComm + estTurnComm)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Customer Main Wallet Cash-In / Cash-Out */}
        <div className="bg-[#0F172A] border border-white/10 rounded-xl p-4 space-y-3">
          <h4 className="text-xs font-bold text-emerald-400 flex items-center gap-1.5">
            <ArrowDownUp className="w-4 h-4" /> Fund Customer Main Wallet (Cash-In / Out)
          </h4>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setCustomerType("CASH_IN")}
              className={`py-2 rounded-lg text-xs font-bold border whitespace-nowrap ${
                customerType === "CASH_IN"
                  ? "bg-emerald-500 text-[#0A1128] border-emerald-400"
                  : "bg-[#0A1128] text-slate-300 border-white/10"
              }`}
            >
              Fund Main (Cash-In)
            </button>
            <button
              type="button"
              onClick={() => setCustomerType("CASH_OUT")}
              className={`py-2 rounded-lg text-xs font-bold border whitespace-nowrap ${
                customerType === "CASH_OUT"
                  ? "bg-yellow-400 text-[#0A1128] border-yellow-400"
                  : "bg-[#0A1128] text-slate-300 border-white/10"
              }`}
            >
              Payout (Cash-Out)
            </button>
          </div>
          <div className="space-y-2 text-xs">
            <input
              type="text"
              value={customerRef}
              onChange={(e) => setCustomerRef(e.target.value)}
              placeholder="Player Email, User ID, or Walk-in Ref (e.g. PLR-88241)"
              className="w-full bg-[#0A1128] border border-white/15 rounded-lg px-3 py-2 font-mono text-white"
            />
            <input
              type="number"
              min={100}
              value={customerAmount}
              onChange={(e) => setCustomerAmount(e.target.value)}
              placeholder="Amount (NGN)"
              className="w-full bg-[#0A1128] border border-white/15 rounded-lg px-3 py-2 font-mono font-bold text-white tabular-nums"
            />
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await onCustomerTx(customerRef.trim(), customerType, Number(customerAmount || 0));
                } finally {
                  setBusy(false);
                }
              }}
              className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs cursor-pointer"
            >
              {customerType === "CASH_IN" ? "Fund Customer Main Wallet" : "Process Customer Withdrawal"}
            </button>
          </div>
          <div className="space-y-1.5 pt-2 border-t border-white/10 max-h-36 overflow-y-auto">
            {agent.customerLogs.slice(0, 5).map((log) => (
              <div
                key={log.id}
                className="flex items-center justify-between text-[11px] font-mono tabular-nums bg-[#0A1128] px-2.5 py-1.5 rounded-lg"
              >
                <span className="text-slate-300">{log.customerRef}</span>
                <span className={log.type === "CASH_IN" ? "text-emerald-400 font-bold" : "text-yellow-300 font-bold"}>
                  {log.type} · {formatNaira(log.amount)}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Sub-Agent Onboarding */}
        <div className="bg-[#0F172A] border border-white/10 rounded-xl p-4 space-y-3">
          <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
            <UserPlus className="w-4 h-4 text-yellow-400" /> Onboard Sub-Agent Shop
          </h4>
          <input
            type="text"
            value={subName}
            onChange={(e) => setSubName(e.target.value)}
            placeholder="Shop / Partner Name (e.g. Kano Central Kiosk)"
            className="w-full bg-[#0A1128] border border-white/15 rounded-lg px-3 py-2 text-xs text-white"
          />
          <input
            type="text"
            value={subLocation}
            onChange={(e) => setSubLocation(e.target.value)}
            placeholder="City / State (e.g. Kano)"
            className="w-full bg-[#0A1128] border border-white/15 rounded-lg px-3 py-2 text-xs text-white"
          />
          <button
            type="button"
            disabled={busy || !subName.trim() || !subLocation.trim()}
            onClick={async () => {
              setBusy(true);
              try {
                await onAddSubAgent(subName.trim(), subLocation.trim());
                setSubName("");
                setSubLocation("");
              } finally {
                setBusy(false);
              }
            }}
            className="w-full py-2.5 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-bold text-xs disabled:opacity-50"
          >
            Activate Sub-Agent Terminal
          </button>
        </div>
      </div>

      {/* SUB-AGENT PERFORMANCE TABLE */}
      <div className="bg-[#0F172A] border border-white/10 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
          <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
            <Users className="w-4 h-4 text-yellow-400" /> Sub-Agent Network ({agent.subAgents.length})
          </h4>
          <span className="text-[11px] text-emerald-400 font-semibold flex items-center gap-1">
            <TrendingUp className="w-3.5 h-3.5" /> Live GGR Tracking
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#0A1128] text-[11px] text-slate-400">
              <tr>
                <th className="p-3">Agent Code</th>
                <th className="p-3">Partner Name</th>
                <th className="p-3">City</th>
                <th className="p-3 text-right">Turnover</th>
                <th className="p-3 text-right">GGR</th>
                <th className="p-3 text-right">Commission</th>
                <th className="p-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 font-mono tabular-nums">
              {agent.subAgents.map((sub) => (
                <tr key={sub.id} className="hover:bg-white/5 h-10">
                  <td className="p-3 text-yellow-400 font-bold">{sub.code}</td>
                  <td className="p-3 text-white font-sans font-semibold">{sub.name}</td>
                  <td className="p-3 text-slate-300 font-sans">{sub.location}</td>
                  <td className="p-3 text-right text-slate-200">{formatNaira(sub.turnover)}</td>
                  <td className="p-3 text-right text-blue-300">{formatNaira(sub.ggr)}</td>
                  <td className="p-3 text-right text-emerald-400 font-bold">{formatNaira(sub.commissionEarned)}</td>
                  <td className="p-3 text-right font-sans font-semibold text-emerald-400">{sub.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
