import React, { useState } from "react";
import {
  Sliders,
  Gavel,
  ShieldAlert,
  KeyRound,
  Send,
  Zap,
  CheckCircle2,
} from "lucide-react";
import {
  AdSGamOnMatch,
  GatewayMaskedStatus,
  RiskAlertItem,
  RiskConfigState,
  SocialDispatchLogItem,
} from "../../components/adsgamon/types";

interface AdminSportsbookRiskProps {
  riskConfig: RiskConfigState;
  riskAlerts: RiskAlertItem[];
  matches: AdSGamOnMatch[];
  gateways: GatewayMaskedStatus;
  socialDispatchLogs: SocialDispatchLogItem[];
  onUpdateRisk: (patch: Partial<RiskConfigState>) => Promise<void>;
  onControlMatch: (matchId: string, patch: { isSuspended?: boolean; isBoosted?: boolean }) => Promise<void>;
  onSettleMatch: (matchId: string, homeScore: number, awayScore: number) => Promise<void>;
  onSaveGateways: (payload: Record<string, string>) => Promise<void>;
  onTestSocialWebhooks: () => Promise<void>;
}

export const AdminSportsbookRisk: React.FC<AdminSportsbookRiskProps> = ({
  riskConfig,
  riskAlerts,
  matches,
  gateways,
  socialDispatchLogs,
  onUpdateRisk,
  onControlMatch,
  onSettleMatch,
  onSaveGateways,
  onTestSocialWebhooks,
}) => {
  const [overround, setOverround] = useState(riskConfig.overroundPercent);
  const [maxStake, setMaxStake] = useState(String(riskConfig.maxStakePerBet));
  const [maxPayout, setMaxPayout] = useState(String(riskConfig.maxPayoutPerTicket));
  const [settleMatchId, setSettleMatchId] = useState(matches[0]?.id || "");
  const [homeScore, setHomeScore] = useState("2");
  const [awayScore, setAwayScore] = useState("1");
  const [gatewayDraft, setGatewayDraft] = useState<Record<string, string>>({});
  const [testingWebhooks, setTestingWebhooks] = useState(false);

  return (
    <div className="space-y-5">
      {/* ROW 1: RISK + SETTLEMENT + LIABILITY */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 bg-[#0F172A] border border-yellow-400/30 rounded-2xl p-4 space-y-3.5">
          <h3 className="text-xs font-black text-yellow-400 flex items-center gap-1.5">
            <Sliders className="w-4 h-4" /> Overround Margin &amp; Stake Limits
          </h3>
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
            className="w-full py-2.5 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-xs"
          >
            Apply Margin &amp; Limits
          </button>
        </div>

        {/* MANUAL SETTLEMENT & BOOST OVERRIDE */}
        <div className="lg:col-span-4 bg-[#0F172A] border border-white/10 rounded-2xl p-4 space-y-3">
          <h3 className="text-xs font-black text-white flex items-center gap-1.5">
            <Gavel className="w-4 h-4 text-yellow-400" /> Match Settlement &amp; Boost Override
          </h3>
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
              placeholder="Home"
              className="bg-[#0A1128] border border-white/15 rounded-lg px-2.5 py-2 text-xs font-mono text-white"
            />
            <input
              type="number"
              min={0}
              value={awayScore}
              onChange={(e) => setAwayScore(e.target.value)}
              placeholder="Away"
              className="bg-[#0A1128] border border-white/15 rounded-lg px-2.5 py-2 text-xs font-mono text-white"
            />
          </div>
          <button
            type="button"
            onClick={() => onSettleMatch(settleMatchId, Number(homeScore), Number(awayScore))}
            className="w-full py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#0A1128] font-black text-xs"
          >
            Force Settle Match &amp; Pay Winners
          </button>

          <div className="pt-2 border-t border-white/10 space-y-1.5 max-h-40 overflow-y-auto">
            {matches.slice(0, 5).map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between text-[11px] bg-[#0A1128] px-2.5 py-1.5 rounded-lg"
              >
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

        {/* EXPOSURE ALERTS */}
        <div className="lg:col-span-3 bg-[#0F172A] border border-red-500/30 rounded-2xl p-4 space-y-3">
          <h3 className="text-xs font-black text-red-400 flex items-center gap-1.5">
            <ShieldAlert className="w-4 h-4" /> Liability Exposure Alerts
          </h3>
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

      {/* ROW 2: GATEWAY CREDENTIALS + TELEGRAM/SOCIAL WEBHOOK MANAGER & DISPATCH LOG */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 bg-[#0F172A] border border-white/10 rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-black text-blue-300 flex items-center gap-1.5">
              <KeyRound className="w-4 h-4" /> Payment Keys &amp; Automated Social Bot Webhooks
            </h3>
            <button
              type="button"
              disabled={testingWebhooks}
              onClick={async () => {
                setTestingWebhooks(true);
                try {
                  await onTestSocialWebhooks();
                } finally {
                  setTestingWebhooks(false);
                }
              }}
              className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#0A1128] font-black text-[11px] flex items-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              {testingWebhooks ? "Dispatching..." : "Send Test Alert Dispatch"}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {(Object.keys(gateways) as (keyof GatewayMaskedStatus)[]).map((k) => {
              const item = gateways[k];
              if (!item) return null;
              return (
                <div key={k}>
                  <div className="flex justify-between text-[11px] text-slate-400 mb-0.5">
                    <span className="font-mono truncate">{k}</span>
                    <span className={item.configured ? "text-emerald-400" : "text-slate-500"}>
                      {item.configured ? item.masked : "Not Set"}
                    </span>
                  </div>
                  <input
                    type="password"
                    value={gatewayDraft[k] || ""}
                    onChange={(e) => setGatewayDraft((prev) => ({ ...prev, [k]: e.target.value }))}
                    placeholder={`Set ${k}...`}
                    className="w-full bg-[#0A1128] border border-white/15 rounded-lg px-2.5 py-1.5 text-xs font-mono text-white"
                  />
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={async () => {
              await onSaveGateways(gatewayDraft);
              setGatewayDraft({});
            }}
            className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-black text-xs"
          >
            Save Credentials &amp; Social Webhook URLs
          </button>
        </div>

        {/* SOCIAL DISPATCH LOGS */}
        <div className="lg:col-span-5 bg-[#0F172A] border border-white/10 rounded-2xl p-5 space-y-3">
          <h3 className="text-xs font-black text-white flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            Telegram, WhatsApp, XSpace, TikTok, FB &amp; IG Dispatch Log
          </h3>
          <div className="space-y-2 max-h-[380px] overflow-y-auto">
            {socialDispatchLogs.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">
                No automated social webhook dispatches yet. Trigger a test dispatch or submit a KYC/Agency/Withdrawal request.
              </p>
            ) : (
              socialDispatchLogs.map((log) => (
                <div
                  key={log.id}
                  className="bg-[#0A1128] border border-white/10 rounded-xl p-3 text-xs space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-yellow-400 text-[10px]">
                      {log.eventType}
                    </span>
                    <span className="text-[10px] font-mono text-slate-500">
                      {new Date(log.createdAt).toLocaleTimeString()}
                    </span>
                  </div>
                  <p className="font-bold text-white">{log.title}</p>
                  <p className="text-[11px] text-slate-300">{log.message}</p>
                  <div className="flex flex-wrap gap-1 pt-1">
                    {(log.channels || []).map((ch, idx) => (
                      <span
                        key={`${log.id}-${idx}`}
                        className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                          ch.status === "SENT"
                            ? "bg-emerald-500/20 text-emerald-300"
                            : ch.status === "FAILED"
                              ? "bg-red-500/20 text-red-300"
                              : "bg-slate-800 text-slate-400"
                        }`}
                      >
                        {ch.channel}:{ch.status}
                      </span>
                    ))}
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
