import React, { useState } from "react";
import {
  ShieldAlert,
  Lock,
  Unlock,
  Sliders,
  KeyRound,
  Ticket,
  CheckCircle2,
  XCircle,
  Zap,
  Gavel,
} from "lucide-react";
import {
  AdSGamOnCoupon,
  AdSGamOnMatch,
  GatewayMaskedStatus,
  RiskAlertItem,
  RiskConfigState,
  WithdrawalRequestItem,
  formatNaira,
} from "../../components/adsgamon/types";

interface AdminRiskPanelProps {
  adminToken: string | null;
  onUnlockAdmin: (passcode: string) => Promise<boolean>;
  riskConfig: RiskConfigState;
  riskAlerts: RiskAlertItem[];
  matches: AdSGamOnMatch[];
  coupons: AdSGamOnCoupon[];
  withdrawalRequests: WithdrawalRequestItem[];
  gateways: GatewayMaskedStatus;
  onUpdateRisk: (patch: Partial<RiskConfigState>) => Promise<void>;
  onControlMatch: (matchId: string, patch: { isSuspended?: boolean; isBoosted?: boolean }) => Promise<void>;
  onSettleMatch: (matchId: string, homeScore: number, awayScore: number) => Promise<void>;
  onCreateOrToggleCoupon: (payload: {
    code: string;
    discountType: string;
    value: number;
    rolloverMult: number;
  }) => Promise<void>;
  onSaveGateways: (payload: Record<string, string>) => Promise<void>;
  onDecideWithdrawal: (id: string, decision: "APPROVE" | "REJECT") => Promise<void>;
}

export const AdminRiskPanel: React.FC<AdminRiskPanelProps> = ({
  adminToken,
  onUnlockAdmin,
  riskConfig,
  riskAlerts,
  matches,
  coupons,
  withdrawalRequests,
  gateways,
  onUpdateRisk,
  onControlMatch,
  onSettleMatch,
  onCreateOrToggleCoupon,
  onSaveGateways,
  onDecideWithdrawal,
}) => {
  const [passcodeInput, setPasscodeInput] = useState("");
  const [overround, setOverround] = useState(riskConfig.overroundPercent);
  const [maxStake, setMaxStake] = useState(String(riskConfig.maxStakePerBet));
  const [maxPayout, setMaxPayout] = useState(String(riskConfig.maxPayoutPerTicket));
  const [settleMatchId, setSettleMatchId] = useState(matches[0]?.id || "");
  const [homeScore, setHomeScore] = useState("2");
  const [awayScore, setAwayScore] = useState("1");
  const [newCouponCode, setNewCouponCode] = useState("");
  const [newCouponValue, setNewCouponValue] = useState("3000");
  const [gatewayDraft, setGatewayDraft] = useState<Record<string, string>>({});
  const [unlocking, setUnlocking] = useState(false);

  if (!adminToken) {
    return (
      <div className="bg-[#0F172A] border border-yellow-400/40 rounded-2xl p-6 max-w-md mx-auto my-8 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-yellow-400 text-[#0A1128] mx-auto flex items-center justify-center">
          <Lock className="w-6 h-6" />
        </div>
        <div>
          <h4 className="text-base font-bold text-white">AdSGamOn Admin &amp; Risk Desk</h4>
          <p className="text-xs text-slate-400 mt-1">
            Enter your server administrator passcode to unlock odds margin tuning, liability alerts, gateway keys, and match settlement overrides. Session tokens stay strictly in memory.
          </p>
        </div>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!passcodeInput.trim()) return;
            setUnlocking(true);
            try {
              const ok = await onUnlockAdmin(passcodeInput.trim());
              if (ok) setPasscodeInput("");
            } finally {
              setUnlocking(false);
            }
          }}
          className="space-y-3"
        >
          <input
            type="password"
            value={passcodeInput}
            onChange={(e) => setPasscodeInput(e.target.value)}
            placeholder="Enter Admin Passcode"
            className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white text-center font-mono outline-none focus:border-yellow-400"
          />
          <button
            type="submit"
            disabled={unlocking}
            className="w-full py-2.5 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-bold text-xs flex items-center justify-center gap-1.5"
          >
            <Unlock className="w-4 h-4" />
            {unlocking ? "Verifying Session..." : "Unlock Risk & Admin Workspace"}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* ROW 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Margin & Risk Controls */}
        <div className="lg:col-span-5 bg-[#0F172A] border border-yellow-400/30 rounded-xl p-4 space-y-3.5">
          <h4 className="text-xs font-bold text-yellow-400 flex items-center gap-1.5">
            <Sliders className="w-4 h-4" /> Overround Margin &amp; Stake Limits
          </h4>
          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="text-slate-300">Bookmaker Margin (Overround)</span>
              <b className="font-mono text-yellow-400 tabular-nums">{overround.toFixed(1)}%</b>
            </div>
            <input
              type="range"
              min={3}
              max={10}
              step={0.5}
              value={overround}
              onChange={(e) => setOverround(Number(e.target.value))}
              className="w-full accent-yellow-400"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">Max Stake / Ticket</label>
              <input
                type="number"
                value={maxStake}
                onChange={(e) => setMaxStake(e.target.value)}
                className="w-full bg-[#0A1128] border border-white/15 rounded-lg px-2.5 py-2 font-mono text-white tabular-nums"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">Max Payout / Ticket</label>
              <input
                type="number"
                value={maxPayout}
                onChange={(e) => setMaxPayout(e.target.value)}
                className="w-full bg-[#0A1128] border border-white/15 rounded-lg px-2.5 py-2 font-mono text-white tabular-nums"
              />
            </div>
          </div>
          <div className="flex items-center justify-between text-xs bg-[#0A1128] rounded-lg px-3 py-2 border border-white/10">
            <span className="text-slate-300">Auto-Suspend on Goal / VAR</span>
            <button
              type="button"
              onClick={() => onUpdateRisk({ autoSuspendOnGoal: !riskConfig.autoSuspendOnGoal })}
              className={`px-2.5 py-1 rounded font-bold text-[11px] ${
                riskConfig.autoSuspendOnGoal ? "bg-emerald-500 text-[#0A1128]" : "bg-slate-700 text-slate-300"
              }`}
            >
              {riskConfig.autoSuspendOnGoal ? "Enabled" : "Disabled"}
            </button>
          </div>
          <div className="flex items-center justify-between text-xs bg-[#0A1128] rounded-lg px-3 py-2 border border-white/10">
            <span className="text-slate-300">Gateway Mode</span>
            <button
              type="button"
              onClick={() => onUpdateRisk({ sandboxMode: !riskConfig.sandboxMode })}
              className={`px-2.5 py-1 rounded font-bold text-[11px] ${
                riskConfig.sandboxMode ? "bg-yellow-400 text-[#0A1128]" : "bg-emerald-500 text-[#0A1128]"
              }`}
            >
              {riskConfig.sandboxMode ? "Sandbox" : "Production"}
            </button>
          </div>
          <button
            type="button"
            onClick={() =>
              onUpdateRisk({
                overroundPercent: overround,
                maxStakePerBet: Number(maxStake),
                maxPayoutPerTicket: Number(maxPayout),
              })
            }
            className="w-full py-2.5 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-bold text-xs"
          >
            Apply Margin &amp; Limits
          </button>
        </div>

        {/* Manual Score Settlement & Market Suspend */}
        <div className="lg:col-span-4 bg-[#0F172A] border border-white/10 rounded-xl p-4 space-y-3">
          <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
            <Gavel className="w-4 h-4 text-yellow-400" /> Match Settlement &amp; Boost Override
          </h4>
          <select
            value={settleMatchId}
            onChange={(e) => setSettleMatchId(e.target.value)}
            className="w-full bg-[#0A1128] border border-white/15 rounded-lg px-2.5 py-2 text-xs text-white"
          >
            {matches.slice(0, 12).map((m) => (
              <option key={m.id} value={m.id}>
                {m.homeTeam} vs {m.awayTeam} ({m.status})
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              min={0}
              value={homeScore}
              onChange={(e) => setHomeScore(e.target.value)}
              placeholder="Home Score"
              className="bg-[#0A1128] border border-white/15 rounded-lg px-2.5 py-2 text-xs font-mono text-white"
            />
            <input
              type="number"
              min={0}
              value={awayScore}
              onChange={(e) => setAwayScore(e.target.value)}
              placeholder="Away Score"
              className="bg-[#0A1128] border border-white/15 rounded-lg px-2.5 py-2 text-xs font-mono text-white"
            />
          </div>
          <button
            type="button"
            onClick={() => onSettleMatch(settleMatchId, Number(homeScore), Number(awayScore))}
            className="w-full py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#0A1128] font-bold text-xs"
          >
            Force Settle Match &amp; Pay Winners
          </button>

          <div className="pt-2 border-t border-white/10 space-y-1.5 max-h-40 overflow-y-auto">
            {matches.slice(0, 5).map((m) => (
              <div key={m.id} className="flex items-center justify-between text-[11px] bg-[#0A1128] px-2.5 py-1.5 rounded-lg">
                <span className="truncate text-slate-200 max-w-[140px]">
                  {m.homeTeam} vs {m.awayTeam}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onControlMatch(m.id, { isBoosted: !m.isBoosted })}
                    className={`px-2 py-0.5 rounded font-bold ${
                      m.isBoosted ? "bg-yellow-400 text-[#0A1128]" : "bg-white/10 text-slate-300"
                    }`}
                  >
                    <Zap className="w-3 h-3 inline" /> Boost
                  </button>
                  <button
                    type="button"
                    onClick={() => onControlMatch(m.id, { isSuspended: !m.isSuspended })}
                    className={`px-2 py-0.5 rounded font-bold ${
                      m.isSuspended ? "bg-red-500 text-white" : "bg-white/10 text-slate-300"
                    }`}
                  >
                    {m.isSuspended ? "Resume" : "Suspend"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Real-Time Risk & Exposure Feed */}
        <div className="lg:col-span-3 bg-[#0F172A] border border-red-500/30 rounded-xl p-4 space-y-3">
          <h4 className="text-xs font-bold text-red-400 flex items-center gap-1.5">
            <ShieldAlert className="w-4 h-4" /> Liability Exposure Alerts
          </h4>
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {riskAlerts.map((al) => (
              <div
                key={al.id}
                className="bg-[#0A1128] border border-white/10 rounded-lg p-2.5 text-xs space-y-1"
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span
                    className={`font-bold ${
                      al.severity === "HIGH" ? "text-red-400" : "text-yellow-300"
                    }`}
                  >
                    {al.severity}
                  </span>
                  <span className="text-slate-500 font-mono tabular-nums">
                    {new Date(al.createdAt).toLocaleTimeString()}
                  </span>
                </div>
                <p className="font-bold text-white">{al.title}</p>
                <p className="text-[11px] text-slate-400">{al.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ROW 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Withdrawal Approvals */}
        <div className="bg-[#0F172A] border border-white/10 rounded-xl p-4 space-y-3">
          <h4 className="text-xs font-bold text-white">Withdrawal Approval Queue</h4>
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {withdrawalRequests.map((wd) => (
              <div key={wd.id} className="bg-[#0A1128] border border-white/10 rounded-lg p-3 text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-white">{wd.userName}</span>
                  <span className="font-mono font-bold text-yellow-400 tabular-nums">{formatNaira(wd.amount)}</span>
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
                  <span className="inline-block text-[11px] font-mono text-slate-300">
                    {wd.status}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Coupon Manager */}
        <div className="bg-[#0F172A] border border-white/10 rounded-xl p-4 space-y-3">
          <h4 className="text-xs font-bold text-yellow-400 flex items-center gap-1.5">
            <Ticket className="w-4 h-4" /> Promo Coupon &amp; Rollover Rules
          </h4>
          <div className="flex gap-2">
            <input
              type="text"
              value={newCouponCode}
              onChange={(e) => setNewCouponCode(e.target.value.toUpperCase())}
              placeholder="NEWCODE25"
              className="flex-1 bg-[#0A1128] border border-white/15 rounded-lg px-2.5 py-2 text-xs font-mono text-white"
            />
            <input
              type="number"
              value={newCouponValue}
              onChange={(e) => setNewCouponValue(e.target.value)}
              className="w-24 bg-[#0A1128] border border-white/15 rounded-lg px-2.5 py-2 text-xs font-mono text-white tabular-nums"
            />
            <button
              type="button"
              onClick={async () => {
                if (!newCouponCode.trim()) return;
                await onCreateOrToggleCoupon({
                  code: newCouponCode.trim(),
                  discountType: "FREE_BET",
                  value: Number(newCouponValue || 2500),
                  rolloverMult: 3,
                });
                setNewCouponCode("");
              }}
              className="px-3 py-2 rounded-lg bg-yellow-400 text-[#0A1128] font-bold text-xs"
            >
              Add
            </button>
          </div>
          <div className="space-y-1.5 max-h-48 overflow-y-auto">
            {coupons.map((cp) => (
              <div key={cp.id} className="flex items-center justify-between bg-[#0A1128] px-3 py-2 rounded-lg text-xs">
                <div>
                  <span className="font-mono font-bold text-yellow-300">{cp.code}</span>
                  <span className="text-[11px] text-slate-400 ml-2 font-mono tabular-nums">
                    {cp.discountType === "BONUS_MATCH" ? `${cp.value}%` : formatNaira(cp.value)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onCreateOrToggleCoupon({
                      code: cp.code,
                      discountType: cp.discountType,
                      value: cp.value,
                      rolloverMult: cp.rolloverMult,
                    })
                  }
                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                    cp.active ? "bg-emerald-500/20 text-emerald-300" : "bg-red-500/20 text-red-300"
                  }`}
                >
                  {cp.active ? "Active" : "Paused"}
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Masked Gateway Keys Manager */}
        <div className="bg-[#0F172A] border border-white/10 rounded-xl p-4 space-y-3">
          <h4 className="text-xs font-bold text-blue-300 flex items-center gap-1.5">
            <KeyRound className="w-4 h-4" /> Sports API &amp; Payment Keys
          </h4>
          <div className="space-y-2 text-xs">
            {(Object.keys(gateways) as (keyof GatewayMaskedStatus)[]).map((k) => (
              <div key={k}>
                <div className="flex justify-between text-[11px] text-slate-400 mb-0.5">
                  <span className="font-mono">{k}</span>
                  <span className={gateways[k].configured ? "text-emerald-400" : "text-slate-500"}>
                    {gateways[k].configured ? gateways[k].masked : "Not Set"}
                  </span>
                </div>
                <input
                  type="password"
                  value={gatewayDraft[k] || ""}
                  onChange={(e) => setGatewayDraft((prev) => ({ ...prev, [k]: e.target.value }))}
                  placeholder={`Update ${k}...`}
                  className="w-full bg-[#0A1128] border border-white/15 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white"
                />
              </div>
            ))}
            <button
              type="button"
              onClick={async () => {
                await onSaveGateways(gatewayDraft);
                setGatewayDraft({});
              }}
              className="w-full py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs"
            >
              Save Gateway Keys
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
