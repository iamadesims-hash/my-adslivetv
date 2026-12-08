import React, { useCallback, useEffect, useState } from "react";
import {
  Store,
  Users,
  ShieldAlert,
  ArrowLeft,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import {
  AdSGamOnBootstrapPayload,
  RiskConfigState,
  formatNaira,
} from "../../components/adsgamon/types";
import { ShopPosTerminal } from "./ShopPosTerminal";
import { AgentNetworkDashboard } from "./AgentNetworkDashboard";
import { AdminRiskPanel } from "./AdminRiskPanel";

export type OperationsDeskSection = "SHOP" | "AGENT" | "ADMIN";

interface OperationsPortalPageProps {
  onNavigateHome: () => void;
  initialSection?: OperationsDeskSection;
}

const SECTION_LABELS: Record<OperationsDeskSection, string> = {
  SHOP: "Shop Mode POS",
  AGENT: "Agent Network",
  ADMIN: "Admin & Risk Desk",
};

export const OperationsPortalPage: React.FC<OperationsPortalPageProps> = ({
  onNavigateHome,
  initialSection = "SHOP",
}) => {
  const [section, setSection] = useState<OperationsDeskSection>(initialSection);
  const [data, setData] = useState<AdSGamOnBootstrapPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const notify = useCallback((type: "ok" | "err", msg: string) => {
    setToast({ type, msg });
    setTimeout(() => {
      setToast((prev) => (prev?.msg === msg ? null : prev));
    }, 4500);
  }, []);

  const fetchBootstrap = useCallback(
    async (manual = false) => {
      if (manual) setRefreshing(true);
      try {
        const res = await fetch("/api/adsgamon/bootstrap");
        if (!res.ok) throw new Error("Failed to load operations state");
        const json: AdSGamOnBootstrapPayload = await res.json();
        setData(json);
      } catch (err) {
        notify("err", err instanceof Error ? err.message : "Failed to connect to AdSGamOn server");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [notify]
  );

  useEffect(() => {
    fetchBootstrap();
    const timer = setInterval(() => {
      fetchBootstrap();
    }, 15000);
    return () => clearInterval(timer);
  }, [fetchBootstrap]);

  const adminHeaders = () => ({
    "Content-Type": "application/json",
    ...(adminToken ? { Authorization: `Bearer ${adminToken}` } : {}),
  });

  return (
    <div className="min-h-screen bg-[#0A1128] text-slate-100 flex flex-col">
      {/* TOAST FEEDBACK */}
      {toast && (
        <div
          className={`fixed top-4 right-4 z-[90] px-4 py-3 rounded-xl shadow-2xl border text-xs font-bold flex items-center gap-2 max-w-sm ${
            toast.type === "ok"
              ? "bg-emerald-950/95 border-emerald-400 text-emerald-200"
              : "bg-red-950/95 border-red-400 text-red-200"
          }`}
        >
          {toast.type === "ok" ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          )}
          <span>{toast.msg}</span>
        </div>
      )}

      {/* TOP BAR CONTRACT */}
      <header className="bg-[#0F172A] border-b border-yellow-400/20 px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sticky top-0 z-30">
        <div className="flex items-center gap-3 min-w-0">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onNavigateHome();
            }}
            className="text-lg font-black tracking-tight text-white whitespace-nowrap shrink-0"
          >
            AdS<span className="text-yellow-400">GamOn</span>
          </a>
          <span className="text-slate-600 hidden sm:inline">/</span>
          <span className="text-xs sm:text-sm font-medium text-slate-300 truncate">
            Operations / {SECTION_LABELS[section]}
          </span>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => fetchBootstrap(true)}
            disabled={refreshing}
            className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-slate-200 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
            Sync Desk
          </button>

          <button
            type="button"
            onClick={onNavigateHome}
            className="px-3.5 py-1.5 rounded-lg bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to AdSLiveTv
          </button>
        </div>
      </header>

      {/* BODY WORKSPACE: SIDEBAR + MAIN VIEWPORT */}
      <div className="flex-1 max-w-[1600px] w-full mx-auto flex flex-col lg:flex-row">
        {/* LEFT NAVIGATION SIDEBAR */}
        <aside className="lg:w-64 shrink-0 bg-[#0F172A]/60 border-b lg:border-b-0 lg:border-r border-white/10 p-3 sm:p-4">
          <nav className="flex lg:flex-col gap-1.5 overflow-x-auto">
            {[
              { id: "SHOP", label: "Shop Mode POS", desc: "Thermal tickets & drawer", icon: Store },
              { id: "AGENT", label: "Agent Network", desc: "Float, cash-in & sub-agents", icon: Users },
              { id: "ADMIN", label: "Admin & Risk Desk", desc: "Overround, limits & keys", icon: ShieldAlert },
            ].map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    const next = item.id as OperationsDeskSection;
                    setSection(next);
                    const sub = next === "SHOP" ? "shop" : next === "AGENT" ? "agent" : "admin";
                    window.history.replaceState({}, "", `/operations/${sub}`);
                  }}
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-left transition-all whitespace-nowrap shrink-0 ${
                    active
                      ? "bg-yellow-400 text-[#0A1128] font-bold shadow"
                      : "text-slate-300 hover:bg-white/5 hover:text-white"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold">{item.label}</div>
                    <div
                      className={`text-[10px] hidden lg:block ${
                        active ? "text-[#0A1128]/80 font-medium" : "text-slate-400"
                      }`}
                    >
                      {item.desc}
                    </div>
                  </div>
                </button>
              );
            })}
          </nav>

          {data && (
            <div className="hidden lg:block mt-6 pt-5 border-t border-white/10 space-y-2.5 text-xs">
              <div className="flex items-center justify-between text-slate-400">
                <span>Shop Drawer</span>
                <span className="font-mono font-bold text-emerald-400 tabular-nums">
                  {formatNaira(data.shop.drawerBalance)}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-400">
                <span>Agent Float</span>
                <span className="font-mono font-bold text-yellow-400 tabular-nums">
                  {formatNaira(data.agent.walletBalance)}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-400">
                <span>Overround</span>
                <span className="font-mono font-bold text-white tabular-nums">
                  {data.riskConfig.overroundPercent.toFixed(1)}%
                </span>
              </div>
            </div>
          )}
        </aside>

        {/* MAIN VIEWPORT */}
        <main className="flex-1 p-4 sm:p-6 min-w-0">
          {loading || !data ? (
            <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-12 text-center space-y-3">
              <div className="w-9 h-9 border-4 border-yellow-400 border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-xs font-bold text-yellow-400">
                Loading AdSGamOn Operations Workspace...
              </p>
            </div>
          ) : (
            <>
              {section === "SHOP" && (
                <ShopPosTerminal
                  shop={data.shop}
                  matches={data.matches}
                  bets={data.bets}
                  onLoadBookingCode={async (code) => {
                    const res = await fetch(`/api/adsgamon/booking-codes/${encodeURIComponent(code.toUpperCase())}`);
                    const json = await res.json();
                    if (!res.ok) {
                      notify("err", json.error || "Code not found");
                      return null;
                    }
                    notify("ok", `Loaded booking code ${json.bookingCode.code} to POS`);
                    return json.bookingCode.legs;
                  }}
                  onIssueShopTicket={async (shopLegs, stake) => {
                    const res = await fetch("/api/adsgamon/bets/place", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        shopId: data.shop.id,
                        legs: shopLegs,
                        mode: shopLegs.length > 1 ? "MULTIPLE" : "SINGLE",
                        stake,
                      }),
                    });
                    const json = await res.json();
                    if (!res.ok) {
                      notify("err", json.error || "POS ticket failed");
                      return null;
                    }
                    notify("ok", `Issued thermal ticket ${json.bet.ticketCode}`);
                    await fetchBootstrap();
                    return json.bet;
                  }}
                  onValidateTicket={async (ticketCode) => {
                    const res = await fetch("/api/adsgamon/shop/validate-ticket", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ ticketCode }),
                    });
                    const json = await res.json();
                    if (!res.ok) {
                      notify("err", json.error || "Ticket lookup failed");
                      return null;
                    }
                    return json.ticket;
                  }}
                  onPayoutTicket={async (ticketCode) => {
                    const res = await fetch("/api/adsgamon/shop/payout-ticket", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ ticketCode }),
                    });
                    const json = await res.json();
                    if (!res.ok) {
                      notify("err", json.error || "Payout failed");
                      return;
                    }
                    notify("ok", `Paid out ${formatNaira(json.payout)} from cash drawer`);
                    await fetchBootstrap();
                  }}
                  onReconcileShift={async (countedCash) => {
                    const res = await fetch("/api/adsgamon/shop/reconcile-shift", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ countedCash }),
                    });
                    const json = await res.json();
                    if (!res.ok) {
                      notify("err", json.error || "Shift reconciliation failed");
                      return;
                    }
                    notify("ok", `Shift closed. Variance: ${formatNaira(json.report.variance)}`);
                    await fetchBootstrap();
                  }}
                />
              )}

              {section === "AGENT" && (
                <AgentNetworkDashboard
                  agent={data.agent}
                  onFundAgent={async (amount) => {
                    const res = await fetch("/api/adsgamon/agent/fund", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ amount }),
                    });
                    const json = await res.json();
                    if (!res.ok) {
                      notify("err", json.error || "Agent top-up failed");
                      return;
                    }
                    notify("ok", `Master Agent float topped up by ${formatNaira(amount)}`);
                    await fetchBootstrap();
                  }}
                  onCustomerTx={async (customerRef, type, amount) => {
                    const res = await fetch("/api/adsgamon/agent/customer-tx", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ customerRef, type, amount }),
                    });
                    const json = await res.json();
                    if (!res.ok) {
                      notify("err", json.error || "Customer transaction failed");
                      return;
                    }
                    notify("ok", `${type} ${formatNaira(amount)} completed for ${customerRef}`);
                    await fetchBootstrap();
                  }}
                  onAddSubAgent={async (name, location) => {
                    const res = await fetch("/api/adsgamon/agent/sub-agents", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ name, location }),
                    });
                    const json = await res.json();
                    if (!res.ok) {
                      notify("err", json.error || "Sub-agent onboarding failed");
                      return;
                    }
                    notify("ok", `Sub-agent ${json.subAgent.code} activated`);
                    await fetchBootstrap();
                  }}
                />
              )}

              {section === "ADMIN" && (
                <AdminRiskPanel
                  adminToken={adminToken}
                  onUnlockAdmin={async (passcode) => {
                    const res = await fetch("/api/adsgamon/admin/unlock", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ passcode }),
                    });
                    const json = await res.json();
                    if (!res.ok) {
                      notify("err", json.error || "Invalid passcode");
                      return false;
                    }
                    setAdminToken(json.token);
                    notify("ok", "Admin Risk Desk unlocked in-memory");
                    return true;
                  }}
                  riskConfig={data.riskConfig}
                  riskAlerts={data.riskAlerts}
                  matches={data.matches}
                  coupons={data.coupons}
                  withdrawalRequests={data.withdrawalRequests}
                  gateways={data.gateways}
                  onUpdateRisk={async (patch: Partial<RiskConfigState>) => {
                    const res = await fetch("/api/adsgamon/admin/risk", {
                      method: "POST",
                      headers: adminHeaders(),
                      body: JSON.stringify(patch),
                    });
                    const json = await res.json();
                    if (!res.ok) {
                      notify("err", json.error || "Risk update failed");
                      return;
                    }
                    notify("ok", "Risk & Margin limits updated");
                    await fetchBootstrap();
                  }}
                  onControlMatch={async (matchId, patch) => {
                    const res = await fetch("/api/adsgamon/admin/match-control", {
                      method: "POST",
                      headers: adminHeaders(),
                      body: JSON.stringify({ matchId, ...patch }),
                    });
                    const json = await res.json();
                    if (!res.ok) {
                      notify("err", json.error || "Match control failed");
                      return;
                    }
                    notify("ok", "Fixture control updated");
                    await fetchBootstrap();
                  }}
                  onSettleMatch={async (matchId, homeScore, awayScore) => {
                    const res = await fetch("/api/adsgamon/admin/settle-match", {
                      method: "POST",
                      headers: adminHeaders(),
                      body: JSON.stringify({ matchId, homeScore, awayScore }),
                    });
                    const json = await res.json();
                    if (!res.ok) {
                      notify("err", json.error || "Settlement override failed");
                      return;
                    }
                    notify("ok", `Match settled! Auto-settled ${json.settledTickets} tickets.`);
                    await fetchBootstrap();
                  }}
                  onCreateOrToggleCoupon={async (payload) => {
                    const res = await fetch("/api/adsgamon/admin/coupons", {
                      method: "POST",
                      headers: adminHeaders(),
                      body: JSON.stringify(payload),
                    });
                    const json = await res.json();
                    if (!res.ok) {
                      notify("err", json.error || "Coupon update failed");
                      return;
                    }
                    notify("ok", `Coupon ${json.coupon.code} updated`);
                    await fetchBootstrap();
                  }}
                  onSaveGateways={async (payload) => {
                    const res = await fetch("/api/adsgamon/admin/gateways", {
                      method: "POST",
                      headers: adminHeaders(),
                      body: JSON.stringify(payload),
                    });
                    const json = await res.json();
                    if (!res.ok) {
                      notify("err", json.error || "Gateway key save failed");
                      return;
                    }
                    notify("ok", "Gateway API credentials updated securely");
                    await fetchBootstrap();
                  }}
                  onDecideWithdrawal={async (id, decision) => {
                    const res = await fetch(`/api/adsgamon/admin/withdrawals/${id}/decision`, {
                      method: "POST",
                      headers: adminHeaders(),
                      body: JSON.stringify({ decision }),
                    });
                    const json = await res.json();
                    if (!res.ok) {
                      notify("err", json.error || "Decision failed");
                      return;
                    }
                    notify("ok", `Withdrawal ${json.withdrawal.reference} marked ${json.withdrawal.status}`);
                    await fetchBootstrap();
                  }}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
};
