import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  Building2,
  CheckSquare,
  ClipboardCheck,
  ExternalLink,
  KeyRound,
  RefreshCw,
  Sliders,
  Square,
  Store,
  Wallet,
} from "lucide-react";
import type {
  AdSGamOnCoupon,
  AdSGamOnUserProfile,
  AgencyRecord,
  AgencyRequest,
  AgentState,
  DepositRequestItem,
  GovernanceConfig,
  GovernanceLogItem,
  ManagerChecklistItem,
  RoleInstructionSection,
  SealedDeal,
  ShopState,
  WithdrawalRequestItem,
} from "../../components/adsgamon/types";
import { formatNaira } from "../../components/adsgamon/types";
import {
  FundMainWalletPanel,
  FundMainWalletPayload,
} from "../../components/adsgamon/FundMainWalletPanel";
import { navigateToPath } from "../../utils/navigation";

interface ManagerPortalPageProps {
  authToken?: string | null;
  onNavigateHome: () => void;
}

type ManagerTab = "FUND_WALLET" | "CONTROLS" | "AGENCIES" | "DEALS" | "CHECKLIST";

interface ManagerOverview {
  metrics: {
    activeAgencies: number;
    activeSubAgents: number;
    totalAgencyFloat: number;
    shopDrawerBalance: number;
    dailyTurnover: number;
    dailyShiftTarget: number;
    pendingWithdrawalsCount: number;
    pendingSellersCount: number;
    liveDealsCount: number;
  };
  governanceConfig: GovernanceConfig;
  agencies: AgencyRecord[];
  shop: ShopState;
  agent: AgentState;
  sealedDeals: SealedDeal[];
  agencyRequests: AgencyRequest[];
  withdrawalRequests: WithdrawalRequestItem[];
  users?: (AdSGamOnUserProfile & { wallet?: { mainBalance: number; bonusBalance?: number } })[];
  depositRequests?: DepositRequestItem[];
  coupons?: AdSGamOnCoupon[];
  managerChecklist: ManagerChecklistItem[];
  governanceLogs: GovernanceLogItem[];
  instructions: RoleInstructionSection;
}

const SESSION_KEY = "adsgamon_manager_panel_token";

export const ManagerPortalPage: React.FC<ManagerPortalPageProps> = ({
  authToken,
  onNavigateHome,
}) => {
  const [panelToken, setPanelToken] = useState<string>(() => {
    try {
      return sessionStorage.getItem(SESSION_KEY) || "";
    } catch {
      return "";
    }
  });
  const [passcode, setPasscode] = useState("");
  const [unlocking, setUnlocking] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);

  const [tab, setTab] = useState<ManagerTab>("CONTROLS");
  const [overview, setOverview] = useState<ManagerOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [shiftTargetDraft, setShiftTargetDraft] = useState("1500000");
  const [maxFloatDraft, setMaxFloatDraft] = useState("5000000");
  const [topUpMap, setTopUpMap] = useState<Record<string, string>>({});

  const showToast = (type: "ok" | "err", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 5000);
  };

  const fetchOverview = useCallback(async (tok: string) => {
    if (!tok) return;
    setLoading(true);
    try {
      const res = await fetch("/api/vip-governance/manager/overview", {
        headers: { Authorization: `Bearer ${tok}` },
      });
      if (res.status === 401) {
        sessionStorage.removeItem(SESSION_KEY);
        setPanelToken("");
        setOverview(null);
        return;
      }
      if (!res.ok) throw new Error("Failed to load Manager dashboard.");
      const data = (await res.json()) as ManagerOverview;
      setOverview(data);
      setShiftTargetDraft(String(data.governanceConfig.dailyShiftTargetNgn || 1500000));
      setMaxFloatDraft(String(data.governanceConfig.agentMaxDailyFloat || 5000000));
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Refresh failed.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (panelToken) {
      void fetchOverview(panelToken);
    }
  }, [panelToken, fetchOverview]);

  const handleUnlock = async (useSessionOnly: boolean) => {
    setUnlocking(true);
    setUnlockError(null);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch("/api/vip-governance/panel-unlock", {
        method: "POST",
        headers,
        body: JSON.stringify({
          panelType: "MANAGER",
          passcode: useSessionOnly ? "" : passcode,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.token) {
        throw new Error(data.error || "Authorization denied.");
      }
      sessionStorage.setItem(SESSION_KEY, data.token);
      setPanelToken(data.token);
      setPasscode("");
    } catch (err) {
      setUnlockError(err instanceof Error ? err.message : "Could not unlock Manager panel.");
    } finally {
      setUnlocking(false);
    }
  };

  const handleUpdateControls = async (patch: Partial<GovernanceConfig>) => {
    if (!panelToken) return;
    setSaving(true);
    try {
      const res = await fetch("/api/vip-governance/manager/controls", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${panelToken}`,
        },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not update operational switches.");
      showToast("ok", "Manager operational controls updated.");
      await fetchOverview(panelToken);
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Control update failed.");
    } finally {
      setSaving(false);
    }
  };

  const handleAgencyTopUp = async (agency: AgencyRecord) => {
    const amount = Number(topUpMap[agency.id] || 0);
    if (!amount || amount < 1000) {
      showToast("err", "Enter top-up amount (minimum ₦1,000).");
      return;
    }
    try {
      const res = await fetch(`/api/vip-governance/manager/agencies/${agency.id}/topup`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${panelToken}`,
        },
        body: JSON.stringify({ amount }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Top-up failed.");
      showToast("ok", `Credited ${formatNaira(amount)} float to ${agency.code}.`);
      setTopUpMap((prev) => ({ ...prev, [agency.id]: "" }));
      await fetchOverview(panelToken);
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Top-up failed.");
    }
  };

  const handleToggleSubAgent = async (code: string) => {
    try {
      const res = await fetch(`/api/vip-governance/manager/sub-agents/${code}/toggle`, {
        method: "POST",
        headers: { Authorization: `Bearer ${panelToken}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Toggle failed.");
      showToast("ok", `Sub-agent ${code} set to ${data.subAgent.status}.`);
      await fetchOverview(panelToken);
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Toggle failed.");
    }
  };

  const handleDealToggle = async (dealId: string, mode: "SEAL" | "APPROVE") => {
    try {
      const res = await fetch(`/api/vip-governance/manager/deals/${dealId}/toggle`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${panelToken}`,
        },
        body: JSON.stringify({ mode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Deal action failed.");
      showToast("ok", `Deal "${data.deal.title}" updated.`);
      await fetchOverview(panelToken);
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Action failed.");
    }
  };

  const handleSellerDecision = async (id: string, decision: "APPROVE" | "REJECT") => {
    try {
      const res = await fetch(`/api/vip-governance/manager/sellers/${id}/decision`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${panelToken}`,
        },
        body: JSON.stringify({ decision }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Seller review failed.");
      showToast("ok", `Seller application ${data.request.status}.`);
      await fetchOverview(panelToken);
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Review failed.");
    }
  };

  const handleChecklistToggle = async (itemId: string) => {
    try {
      const res = await fetch(`/api/vip-governance/manager/checklist/${itemId}/toggle`, {
        method: "POST",
        headers: { Authorization: `Bearer ${panelToken}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Checklist update failed.");
      await fetchOverview(panelToken);
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Update failed.");
    }
  };

  const handleFundMainWallet = async (payload: FundMainWalletPayload) => {
    if (!panelToken) return { ok: false, error: "Manager session locked." };
    try {
      const res = await fetch("/api/vip-governance/manager/wallet/fund", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${panelToken}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error || "Fund Main Wallet failed.";
        showToast("err", msg);
        return { ok: false, error: msg };
      }
      showToast("ok", data.message || "Main Wallet funding processed.");
      await fetchOverview(panelToken);
      return {
        ok: true,
        mode: data.mode,
        paystackSession: data.paystackSession,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Fund Main Wallet failed.";
      showToast("err", msg);
      return { ok: false, error: msg };
    }
  };

  const handleCheckDepositPaystack = async (id: string) => {
    if (!panelToken) return;
    try {
      const res = await fetch(`/api/vip-governance/manager/deposits/${id}/check-paystack`, {
        method: "POST",
        headers: { Authorization: `Bearer ${panelToken}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Paystack status check failed.");
      showToast(
        "ok",
        `Paystack status for ${data.depositRequest.reference}: ${String(
          data.depositRequest.paystackStatus || "checked"
        ).toUpperCase()}`
      );
      await fetchOverview(panelToken);
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Paystack check failed.");
      await fetchOverview(panelToken);
    }
  };

  const handleDecideDeposit = async (
    id: string,
    decision: "APPROVE" | "REJECT",
    confirmManualOverride = false
  ) => {
    if (!panelToken) return { ok: false, error: "Manager session locked." };
    try {
      const res = await fetch(`/api/vip-governance/manager/deposits/${id}/decision`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${panelToken}`,
        },
        body: JSON.stringify({ decision, confirmManualOverride }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast("err", data.error || "Funding decision failed.");
        await fetchOverview(panelToken);
        return {
          ok: false,
          requiresManualOverride: Boolean(data.requiresManualOverride),
          error: data.error || "Funding decision failed.",
        };
      }
      showToast(
        "ok",
        decision === "APPROVE"
          ? `Approved ${data.depositRequest.reference}! Main Wallet credited.`
          : `Rejected request ${data.depositRequest.reference}.`
      );
      await fetchOverview(panelToken);
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Funding decision failed.";
      showToast("err", msg);
      return { ok: false, error: msg };
    }
  };

  if (!panelToken) {
    return (
      <div className="min-h-screen bg-[#070b14] text-slate-100 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-xl border border-white/10 bg-[#0d1421] p-6 space-y-5">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={onNavigateHome}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Site
            </button>
            <span className="text-[11px] font-mono text-indigo-300 uppercase">Operations Desk</span>
          </div>

          <div className="space-y-1.5">
            <div className="w-10 h-10 rounded-lg bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-300">
              <Sliders className="w-5 h-5" />
            </div>
            <h1 className="text-xl font-bold text-white tracking-tight">
              Operations Manager Control Panel
            </h1>
            <p className="text-xs text-slate-400">
              Authenticate with your Manager/Admin account session or authorized passcode to supervise agencies, shop drawers, and deals.
            </p>
          </div>

          {unlockError && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {unlockError}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleUnlock(false);
            }}
            className="space-y-3"
          >
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-300">Operations Passcode</span>
              <input
                type="password"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="Enter manager or admin passcode"
                className="w-full rounded-lg bg-slate-950 border border-white/15 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-400"
              />
            </label>
            <button
              type="submit"
              disabled={unlocking || !passcode.trim()}
              className="w-full py-2.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white font-bold text-xs disabled:opacity-60 cursor-pointer"
            >
              {unlocking ? "Verifying..." : "Open Manager Control Panel"}
            </button>
          </form>

          {authToken && (
            <button
              type="button"
              onClick={() => void handleUnlock(true)}
              disabled={unlocking}
              className="w-full py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-slate-200 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5 text-indigo-300" />
              Unlock with Signed-In Manager Session
            </button>
          )}
        </div>
      </div>
    );
  }

  const m = overview?.metrics;
  const gCfg = overview?.governanceConfig;

  return (
    <div className="min-h-screen bg-[#070b14] text-slate-100">
      <header className="border-b border-white/10 bg-[#0b111e] sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onNavigateHome}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Main Site
            </button>
            <div>
              <h1 className="text-base sm:text-lg font-bold text-white tracking-tight flex items-center gap-2">
                <Sliders className="w-4 h-4 text-indigo-400" />
                Manager System &amp; Shift Control
              </h1>
              <p className="text-[11px] text-slate-400">
                Shop POS Gates, Agency Liquidity, Deals QA &amp; Daily Shift Checklist
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => navigateToPath("/operations/shop")}
              className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              Shop POS
            </button>
            <button
              type="button"
              onClick={() => navigateToPath("/operations/agent")}
              className="px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-xs font-semibold text-emerald-300 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Agent Portal
            </button>
            <button
              type="button"
              onClick={() => navigateToPath("/administrator-panel")}
              className="px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-xs font-semibold text-amber-300 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Administrator Panel
            </button>
            <button
              type="button"
              onClick={() => void fetchOverview(panelToken)}
              disabled={loading}
              className="p-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 cursor-pointer"
              title="Refresh"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {toast && (
          <div
            className={`rounded-lg border px-4 py-3 text-xs font-semibold ${
              toast.type === "ok"
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                : "border-rose-500/30 bg-rose-500/10 text-rose-300"
            }`}
          >
            {toast.text}
          </div>
        )}

        {/* KPI BAR */}
        <section className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="rounded-xl border border-white/10 bg-[#0d1421] p-4">
            <div className="text-[11px] text-slate-400">Active Agencies / Sub-Agents</div>
            <div className="mt-1 text-xl font-bold text-emerald-400 tabular-nums">
              {m ? `${m.activeAgencies} / ${m.activeSubAgents}` : "—"}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#0d1421] p-4">
            <div className="text-[11px] text-slate-400">Total Agency Float</div>
            <div className="mt-1 text-xl font-bold text-white tabular-nums">
              {m ? formatNaira(m.totalAgencyFloat) : "—"}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#0d1421] p-4">
            <div className="text-[11px] text-slate-400">Shop Drawer Cash</div>
            <div className="mt-1 text-xl font-bold text-sky-300 tabular-nums">
              {m ? formatNaira(m.shopDrawerBalance) : "—"}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#0d1421] p-4">
            <div className="text-[11px] text-slate-400">Pending Sellers / Payouts</div>
            <div className="mt-1 text-xl font-bold text-amber-300 tabular-nums">
              {m ? `${m.pendingSellersCount} / ${m.pendingWithdrawalsCount}` : "—"}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#0d1421] p-4">
            <div className="text-[11px] text-slate-400">Daily Shift Target</div>
            <div className="mt-1 text-xl font-bold text-indigo-300 tabular-nums">
              {m ? formatNaira(m.dailyShiftTarget) : "—"}
            </div>
          </div>
        </section>

        {/* TABS */}
        <nav className="flex flex-wrap gap-2 border-b border-white/10 pb-3">
          {(
            [
              { id: "CONTROLS", label: "Operational Control Panel", icon: Sliders },
              { id: "FUND_WALLET", label: "Fund Main Wallet", icon: Wallet },
              { id: "AGENCIES", label: "Agencies & Sub-Agent Terminals", icon: Building2 },
              { id: "DEALS", label: "Deals, Sellers & Payout Queue", icon: Store },
              { id: "CHECKLIST", label: "Shift Checklist & Instructions", icon: ClipboardCheck },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${
                  active
                    ? "bg-indigo-500 text-white"
                    : "bg-[#0d1421] text-slate-300 border border-white/10 hover:border-white/20"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* FUND MAIN WALLET TAB */}
        {tab === "FUND_WALLET" && (
          <FundMainWalletPanel
            panelLabel="Operations Manager"
            users={overview?.users || []}
            depositRequests={overview?.depositRequests || []}
            coupons={overview?.coupons || []}
            onFundMainWallet={handleFundMainWallet}
            onCheckDepositPaystack={handleCheckDepositPaystack}
            onDecideDeposit={handleDecideDeposit}
          />
        )}

        {/* TAB 1: OPERATIONAL CONTROLS */}
        {tab === "CONTROLS" && gCfg && (
          <section className="rounded-xl border border-white/10 bg-[#0d1421] p-5 sm:p-6 space-y-5">
            <div>
              <h2 className="text-base font-bold text-white">Live Operational Gates</h2>
              <p className="text-xs text-slate-400">
                Toggle Shop POS, Agent Cash-In, and VIP Pro Deal Publishing directly during active shifts.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {(
                [
                  {
                    key: "shopPosEnabled",
                    title: "Shop POS Terminal Desk",
                    desc: "Controls retail ticket lookup & counter cash payout.",
                  },
                  {
                    key: "agentCashInEnabled",
                    title: "Agent Cash-In Processing",
                    desc: "Controls agent wallet funding and player cash-in/out.",
                  },
                  {
                    key: "vipSellerInstantPublish",
                    title: "VIP Instant Deal Publish",
                    desc: "Controls instant release vs. manual QA hold for VIP Pro deals.",
                  },
                ] as const
              ).map((sw) => {
                const enabled = Boolean(gCfg[sw.key]);
                return (
                  <div
                    key={sw.key}
                    className="rounded-lg border border-white/10 bg-slate-950/70 p-4 flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="text-xs font-bold text-white">{sw.title}</div>
                      <p className="text-[11px] text-slate-400">{sw.desc}</p>
                    </div>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleUpdateControls({ [sw.key]: !enabled })}
                      className={`px-3 py-1 rounded text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                        enabled
                          ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                          : "bg-rose-500/15 text-rose-300 border border-rose-500/30"
                      }`}
                    >
                      {enabled ? "LIVE" : "PAUSED"}
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-white/10">
              <div className="flex items-end gap-2">
                <label className="flex-1 space-y-1">
                  <span className="text-xs font-semibold text-slate-300">Daily Shift Turnover Target (₦)</span>
                  <input
                    type="number"
                    value={shiftTargetDraft}
                    onChange={(e) => setShiftTargetDraft(e.target.value)}
                    className="w-full rounded-lg bg-slate-950 border border-white/15 px-3 py-2 text-xs text-white tabular-nums"
                  />
                </label>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    void handleUpdateControls({ dailyShiftTargetNgn: Number(shiftTargetDraft) })
                  }
                  className="px-4 py-2 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white font-bold text-xs whitespace-nowrap cursor-pointer"
                >
                  Apply Target
                </button>
              </div>

              <div className="flex items-end gap-2">
                <label className="flex-1 space-y-1">
                  <span className="text-xs font-semibold text-slate-300">Agent Max Daily Float Cap (₦)</span>
                  <input
                    type="number"
                    value={maxFloatDraft}
                    onChange={(e) => setMaxFloatDraft(e.target.value)}
                    className="w-full rounded-lg bg-slate-950 border border-white/15 px-3 py-2 text-xs text-white tabular-nums"
                  />
                </label>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    void handleUpdateControls({ agentMaxDailyFloat: Number(maxFloatDraft) })
                  }
                  className="px-4 py-2 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-white font-bold text-xs whitespace-nowrap cursor-pointer"
                >
                  Apply Cap
                </button>
              </div>
            </div>
          </section>
        )}

        {/* TAB 2: AGENCIES & SUB-AGENT TERMINALS */}
        {tab === "AGENCIES" && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 rounded-xl border border-white/10 bg-[#0d1421] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-emerald-400" />
                  Agency Float Top-Up &amp; Balances
                </h2>
                <button
                  type="button"
                  onClick={() => navigateToPath("/operations/agent")}
                  className="text-xs font-semibold text-emerald-300 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  Agent Desk <ExternalLink className="w-3 h-3" />
                </button>
              </div>
              <div className="space-y-2.5">
                {(overview?.agencies || []).map((ag) => (
                  <div
                    key={ag.id}
                    className="rounded-lg border border-white/10 bg-slate-950/70 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-emerald-300">{ag.code}</span>
                        <span className="text-xs font-bold text-white">{ag.name}</span>
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                        {ag.region} · Float: <strong className="text-white">{formatNaira(ag.floatBalance)}</strong> · Comm {ag.commissionPct}%
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <input
                        type="number"
                        placeholder="Top-up ₦"
                        value={topUpMap[ag.id] || ""}
                        onChange={(e) => setTopUpMap((p) => ({ ...p, [ag.id]: e.target.value }))}
                        className="w-28 rounded-lg bg-slate-900 border border-white/15 px-2.5 py-1.5 text-xs text-white tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => void handleAgencyTopUp(ag)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs whitespace-nowrap cursor-pointer"
                      >
                        Top Up
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 rounded-xl border border-white/10 bg-[#0d1421] p-5 space-y-3">
              <h2 className="text-base font-bold text-white">Sub-Agent Terminals</h2>
              <div className="space-y-2.5">
                {(overview?.agent?.subAgents || []).map((sub) => (
                  <div
                    key={sub.code}
                    className="rounded-lg border border-white/10 bg-slate-950/70 p-3 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-mono text-xs font-bold text-white">
                        {sub.code} · {sub.name}
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        {sub.location} · Turnover {formatNaira(sub.turnover)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleToggleSubAgent(sub.code)}
                      className={`px-3 py-1 rounded text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                        sub.status === "ACTIVE"
                          ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                          : "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                      }`}
                    >
                      {sub.status}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* TAB 3: DEALS, SELLERS & PAYOUT QUEUE */}
        {tab === "DEALS" && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 rounded-xl border border-white/10 bg-[#0d1421] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-white">Marketplace Deals QA &amp; Seal Controls</h2>
                <button
                  type="button"
                  onClick={() => navigateToPath("/marketplace")}
                  className="text-xs font-semibold text-emerald-300 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  Deals &amp; Sellers <ExternalLink className="w-3 h-3" />
                </button>
              </div>
              <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
                {(overview?.sealedDeals || []).map((deal) => (
                  <div
                    key={deal.id}
                    className="rounded-lg border border-white/10 bg-slate-950/70 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                  >
                    <div>
                      <div className="text-xs font-bold text-white">{deal.title}</div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        {deal.sellerName} · {formatNaira(deal.priceNgn)} · Code: {deal.couponCode} · Sold {deal.soldCount}/{deal.totalSlots}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleDealToggle(deal.id, "APPROVE")}
                        className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer ${
                          deal.approved
                            ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                            : "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                        }`}
                      >
                        {deal.approved ? "Approved" : "Approve"}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDealToggle(deal.id, "SEAL")}
                        className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer ${
                          deal.sealed
                            ? "bg-rose-500/20 text-rose-300 border border-rose-500/30"
                            : "bg-white/10 text-slate-200 border border-white/15"
                        }`}
                      >
                        {deal.sealed ? "Sealed" : "Seal"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-5 space-y-5">
              <div className="rounded-xl border border-white/10 bg-[#0d1421] p-5 space-y-3">
                <h2 className="text-base font-bold text-white">Seller &amp; Agency Partner Queue</h2>
                <div className="space-y-2.5">
                  {(overview?.agencyRequests || []).map((req) => (
                    <div
                      key={req.id}
                      className="rounded-lg border border-white/10 bg-slate-950/70 p-3 flex items-start justify-between gap-3"
                    >
                      <div>
                        <div className="text-xs font-bold text-white">{req.businessName}</div>
                        <div className="text-[11px] text-slate-400">
                          {req.applicantName} · {req.channelType} · {req.region}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {req.status === "PENDING" ? (
                          <>
                            <button
                              type="button"
                              onClick={() => void handleSellerDecision(req.id, "APPROVE")}
                              className="px-2.5 py-1 rounded bg-emerald-500 text-slate-950 font-bold text-[11px] cursor-pointer"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleSellerDecision(req.id, "REJECT")}
                              className="px-2.5 py-1 rounded bg-rose-500/20 text-rose-300 font-bold text-[11px] cursor-pointer"
                            >
                              Reject
                            </button>
                          </>
                        ) : (
                          <span className="text-[11px] font-bold text-emerald-300">{req.status}</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#0d1421] p-5 space-y-3">
                <h2 className="text-base font-bold text-white">Recent Payout Queue</h2>
                <div className="space-y-2">
                  {(overview?.withdrawalRequests || []).slice(0, 6).map((w) => (
                    <div
                      key={w.id}
                      className="rounded-lg border border-white/10 bg-slate-950/70 p-3 flex items-center justify-between text-xs"
                    >
                      <div>
                        <div className="font-bold text-white tabular-nums">{formatNaira(w.amount)}</div>
                        <div className="text-[11px] text-slate-400">{w.gateway} · {w.destination}</div>
                      </div>
                      <span className="text-[11px] font-bold text-amber-300">{w.status}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* TAB 4: SHIFT CHECKLIST & INSTRUCTIONS */}
        {tab === "CHECKLIST" && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-6 rounded-xl border border-white/10 bg-[#0d1421] p-5 space-y-3">
              <h2 className="text-base font-bold text-white">Interactive Daily Shift Checklist</h2>
              <div className="space-y-2.5">
                {(overview?.managerChecklist || []).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void handleChecklistToggle(item.id)}
                    className="w-full text-left rounded-lg border border-white/10 bg-slate-950/70 hover:border-indigo-400/40 p-3.5 flex items-start gap-3 cursor-pointer"
                  >
                    {item.completed ? (
                      <CheckSquare className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                    ) : (
                      <Square className="w-4 h-4 text-slate-500 mt-0.5 shrink-0" />
                    )}
                    <div className="flex-1">
                      <div
                        className={`text-xs font-bold ${
                          item.completed ? "text-emerald-300 line-through" : "text-white"
                        }`}
                      >
                        {item.label}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        Area: {item.area}
                        {item.updatedBy ? ` · Checked by ${item.updatedBy}` : ""}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-6 rounded-xl border border-white/10 bg-[#0d1421] p-5 space-y-4">
              <h2 className="text-base font-bold text-white">
                {overview?.instructions?.title || "Manager Operating Instructions"}
              </h2>
              <p className="text-xs text-slate-400">{overview?.instructions?.subtitle}</p>
              <ol className="space-y-2 text-xs text-slate-300">
                {(overview?.instructions?.steps || []).map((step, i) => (
                  <li key={i} className="rounded-lg border border-white/10 bg-slate-950/70 px-3 py-2">
                    {step}
                  </li>
                ))}
              </ol>

              <div className="pt-2 border-t border-white/10 space-y-2">
                <h3 className="text-xs font-bold text-slate-300 uppercase">Recent Governance Events</h3>
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {(overview?.governanceLogs || []).slice(0, 8).map((log) => (
                    <div key={log.id} className="text-[11px] text-slate-400">
                      <span className="text-white font-semibold">{log.actor}:</span> {log.action}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
};
