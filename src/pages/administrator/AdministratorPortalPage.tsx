import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  BookOpen,
  Building2,
  CheckCircle2,
  Crown,
  ExternalLink,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  Sliders,
  Users,
  Wallet,
  XCircle,
} from "lucide-react";
import type {
  AdSGamOnCoupon,
  AdSGamOnUserProfile,
  AgencyRecord,
  DepositRequestItem,
  GovernanceConfig,
  GovernanceLogItem,
  RoleApplicationItem,
  RoleInstructionSection,
} from "../../components/adsgamon/types";
import { formatNaira } from "../../components/adsgamon/types";
import {
  FundMainWalletPanel,
  FundMainWalletPayload,
} from "../../components/adsgamon/FundMainWalletPanel";
import { navigateToPath } from "../../utils/navigation";

interface AdministratorPortalPageProps {
  authToken?: string | null;
  onNavigateHome: () => void;
}

type AdminTab = "FUND_WALLET" | "CONTROLS" | "ROLES" | "AGENCIES" | "INSTRUCTIONS";

interface AdministratorOverview {
  metrics: {
    totalUsers: number;
    proModeUsers: number;
    activeAgencies: number;
    totalAgencyFloat: number;
    pendingRoleApps: number;
    activeAdminsCount: number;
  };
  governanceConfig: GovernanceConfig;
  roleApplications: RoleApplicationItem[];
  agencies: AgencyRecord[];
  users: (AdSGamOnUserProfile & { wallet?: { mainBalance: number; bonusBalance?: number } })[];
  depositRequests?: DepositRequestItem[];
  coupons?: AdSGamOnCoupon[];
  governanceLogs: GovernanceLogItem[];
  instructions: Record<string, RoleInstructionSection>;
}

const SESSION_KEY = "adsgamon_exec_admin_token";

export const AdministratorPortalPage: React.FC<AdministratorPortalPageProps> = ({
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

  const [tab, setTab] = useState<AdminTab>("CONTROLS");
  const [overview, setOverview] = useState<AdministratorOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Editable global config draft
  const [cfgDraft, setCfgDraft] = useState<GovernanceConfig | null>(null);
  const [topUpAmounts, setTopUpAmounts] = useState<Record<string, string>>({});

  const showToast = (type: "ok" | "err", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 5000);
  };

  const fetchOverview = useCallback(async (tok: string) => {
    if (!tok) return;
    setLoading(true);
    try {
      const res = await fetch("/api/vip-governance/administrator/overview", {
        headers: { Authorization: `Bearer ${tok}` },
      });
      if (res.status === 401) {
        sessionStorage.removeItem(SESSION_KEY);
        setPanelToken("");
        setOverview(null);
        return;
      }
      if (!res.ok) throw new Error("Failed to load Administrator overview.");
      const data = (await res.json()) as AdministratorOverview;
      setOverview(data);
      setCfgDraft(data.governanceConfig);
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
          panelType: "ADMINISTRATOR",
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
      setUnlockError(err instanceof Error ? err.message : "Could not unlock Administrator panel.");
    } finally {
      setUnlocking(false);
    }
  };

  const handleSaveConfig = async () => {
    if (!cfgDraft || !panelToken) return;
    setSaving(true);
    try {
      const res = await fetch("/api/vip-governance/administrator/config", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${panelToken}`,
        },
        body: JSON.stringify(cfgDraft),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not update configuration.");
      showToast("ok", "Global Functional Controls saved and persisted across all nodes.");
      await fetchOverview(panelToken);
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Save failed.");
    } finally {
      setSaving(false);
    }
  };

  const handleRoleDecision = async (id: string, decision: "APPROVE" | "REJECT") => {
    if (!panelToken) return;
    try {
      const res = await fetch(`/api/vip-governance/administrator/roles/${id}/decision`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${panelToken}`,
        },
        body: JSON.stringify({ decision }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Decision failed.");
      showToast("ok", `Role application marked ${data.application.status}.`);
      await fetchOverview(panelToken);
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Could not process decision.");
    }
  };

  const handleUserRoleUpdate = async (
    userId: string,
    patch: { governanceRole?: string; isProMode?: boolean; vipTier?: string }
  ) => {
    if (!panelToken) return;
    try {
      const res = await fetch(`/api/vip-governance/administrator/users/${userId}/role`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${panelToken}`,
        },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "User governance update failed.");
      showToast("ok", `Updated ${data.user.fullName} governance & Pro access.`);
      await fetchOverview(panelToken);
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Update failed.");
    }
  };

  const handleAgencyControl = async (
    agency: AgencyRecord,
    patch: { status?: string; floatTopUp?: number; commissionPct?: number }
  ) => {
    if (!panelToken) return;
    try {
      const res = await fetch(`/api/vip-governance/administrator/agencies/${agency.id}/control`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${panelToken}`,
        },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Agency control update failed.");
      showToast("ok", `Updated agency ${agency.code} (${data.agency.status}).`);
      setTopUpAmounts((prev) => ({ ...prev, [agency.id]: "" }));
      await fetchOverview(panelToken);
    } catch (err) {
      showToast("err", err instanceof Error ? err.message : "Agency update failed.");
    }
  };

  const handleFundMainWallet = async (payload: FundMainWalletPayload) => {
    if (!panelToken) return { ok: false, error: "Administrator session locked." };
    try {
      const res = await fetch("/api/vip-governance/administrator/wallet/fund", {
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
      const res = await fetch(`/api/vip-governance/administrator/deposits/${id}/check-paystack`, {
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
    if (!panelToken) return { ok: false, error: "Administrator session locked." };
    try {
      const res = await fetch(`/api/vip-governance/administrator/deposits/${id}/decision`, {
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
            <span className="text-[11px] font-mono text-amber-300 uppercase">Executive Auth</span>
          </div>

          <div className="space-y-1.5">
            <div className="w-10 h-10 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-300">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h1 className="text-xl font-bold text-white tracking-tight">
              Executive Administrator Panel
            </h1>
            <p className="text-xs text-slate-400">
              Authenticate with your Executive Passcode or verified Administrator account session to access platform-wide controls.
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
              <span className="text-xs font-semibold text-slate-300">Administrator Passcode</span>
              <input
                type="password"
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="Enter executive passcode"
                className="w-full rounded-lg bg-slate-950 border border-white/15 px-3 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400"
              />
            </label>
            <button
              type="submit"
              disabled={unlocking || !passcode.trim()}
              className="w-full py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs disabled:opacity-60 cursor-pointer"
            >
              {unlocking ? "Verifying Credentials..." : "Unlock Administrator Panel"}
            </button>
          </form>

          {authToken && (
            <button
              type="button"
              onClick={() => void handleUnlock(true)}
              disabled={unlocking}
              className="w-full py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-slate-200 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5 text-sky-300" />
              Unlock with Signed-In Administrator Account
            </button>
          )}
        </div>
      </div>
    );
  }

  const m = overview?.metrics;

  return (
    <div className="min-h-screen bg-[#070b14] text-slate-100">
      {/* HEADER */}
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
                <ShieldCheck className="w-4 h-4 text-amber-400" />
                Executive Administrator System
              </h1>
              <p className="text-[11px] text-slate-400">
                Global Controls, Role Governance, Agency Oversight &amp; Audit Ledger
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => navigateToPath("/manager-panel")}
              className="px-3 py-1.5 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/30 text-xs font-semibold text-indigo-300 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Manager Panel
            </button>
            <button
              type="button"
              onClick={() => navigateToPath("/admin")}
              className="px-3 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-xs font-semibold text-sky-300 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Admin Panel
            </button>
            <button
              type="button"
              onClick={() => navigateToPath("/marketplace")}
              className="px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-xs font-semibold text-emerald-300 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Deals &amp; Sellers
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

        {/* KPI ROW */}
        <section className="grid grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="rounded-xl border border-white/10 bg-[#0d1421] p-4">
            <div className="text-[11px] text-slate-400">Total Accounts</div>
            <div className="mt-1 text-xl font-bold text-white tabular-nums">{m?.totalUsers ?? "—"}</div>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#0d1421] p-4">
            <div className="text-[11px] text-slate-400">VIP &amp; Pro Accounts</div>
            <div className="mt-1 text-xl font-bold text-emerald-400 tabular-nums">{m?.proModeUsers ?? "—"}</div>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#0d1421] p-4">
            <div className="text-[11px] text-slate-400">Active Agencies</div>
            <div className="mt-1 text-xl font-bold text-sky-300 tabular-nums">{m?.activeAgencies ?? "—"}</div>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#0d1421] p-4">
            <div className="text-[11px] text-slate-400">Total Agency Float</div>
            <div className="mt-1 text-xl font-bold text-white tabular-nums">
              {m ? formatNaira(m.totalAgencyFloat) : "—"}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#0d1421] p-4">
            <div className="text-[11px] text-slate-400">Pending Role Requests</div>
            <div className="mt-1 text-xl font-bold text-amber-300 tabular-nums">{m?.pendingRoleApps ?? "—"}</div>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#0d1421] p-4">
            <div className="text-[11px] text-slate-400">Leadership Roster</div>
            <div className="mt-1 text-xl font-bold text-indigo-300 tabular-nums">{m?.activeAdminsCount ?? "—"}</div>
          </div>
        </section>

        {/* TAB NAV */}
        <nav className="flex flex-wrap gap-2 border-b border-white/10 pb-3">
          {(
            [
              { id: "CONTROLS", label: "System & Functional Controls", icon: Sliders },
              { id: "FUND_WALLET", label: "Fund Main Wallet", icon: Wallet },
              { id: "ROLES", label: "Role Approvals & Team Roster", icon: Users },
              { id: "AGENCIES", label: "Agencies & Network Control", icon: Building2 },
              { id: "INSTRUCTIONS", label: "Instructions & Governance Ledger", icon: BookOpen },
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
                    ? "bg-amber-500 text-slate-950"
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
            panelLabel="Executive Administrator"
            users={overview?.users || []}
            depositRequests={overview?.depositRequests || []}
            coupons={overview?.coupons || []}
            onFundMainWallet={handleFundMainWallet}
            onCheckDepositPaystack={handleCheckDepositPaystack}
            onDecideDeposit={handleDecideDeposit}
          />
        )}

        {/* TAB 1: SYSTEM & FUNCTIONAL CONTROLS */}
        {tab === "CONTROLS" && cfgDraft && (
          <section className="rounded-xl border border-white/10 bg-[#0d1421] p-5 sm:p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-white">Platform Functional Switches &amp; Economics</h2>
                <p className="text-xs text-slate-400">
                  Changes apply immediately across VIP Plan, Deals &amp; Sellers, Shop POS, and Agent Cash-In endpoints.
                </p>
              </div>
              <button
                type="button"
                onClick={handleSaveConfig}
                disabled={saving}
                className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
              >
                {saving ? "Saving Controls..." : "Save Functional Controls"}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {(
                [
                  {
                    key: "proModeMarketplaceEnabled",
                    title: "Pro Mode Marketplace Publishing",
                    desc: "Allow VIP & Pro sellers to publish bundles into Deals & Sellers.",
                  },
                  {
                    key: "vipSellerInstantPublish",
                    title: "VIP Instant Deal Publish",
                    desc: "Skip moderation hold for verified VIP Pro Deal submissions.",
                  },
                  {
                    key: "autoApproveVipAgencies",
                    title: "Auto-Provision VIP Agencies",
                    desc: "Issue AGT-NG codes immediately on VIP Create Agency submission.",
                  },
                  {
                    key: "shopPosEnabled",
                    title: "Retail Shop POS Terminals",
                    desc: "Enable retail thermal ticket validation and cash payout desks.",
                  },
                  {
                    key: "agentCashInEnabled",
                    title: "Agent Cash-In / Cash-Out Network",
                    desc: "Allow active Agencies and Agents to process customer wallet funding.",
                  },
                ] as const
              ).map((sw) => {
                const enabled = Boolean(cfgDraft[sw.key]);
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
                      onClick={() =>
                        setCfgDraft((prev) => (prev ? { ...prev, [sw.key]: !enabled } : prev))
                      }
                      className={`px-3 py-1 rounded text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                        enabled
                          ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                          : "bg-rose-500/15 text-rose-300 border border-rose-500/30"
                      }`}
                    >
                      {enabled ? "ENABLED" : "PAUSED"}
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2 border-t border-white/10">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-300">VIP Deal Discount (%)</span>
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={cfgDraft.vipDealDiscountPct}
                  onChange={(e) =>
                    setCfgDraft((p) => (p ? { ...p, vipDealDiscountPct: Number(e.target.value) } : p))
                  }
                  className="w-full rounded-lg bg-slate-950 border border-white/15 px-3 py-2 text-xs text-white tabular-nums"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-300">Pro Creator Payout Share (%)</span>
                <input
                  type="number"
                  min={50}
                  max={95}
                  value={Math.round(cfgDraft.proCreatorPayoutRate * 100)}
                  onChange={(e) =>
                    setCfgDraft((p) =>
                      p ? { ...p, proCreatorPayoutRate: Number(e.target.value) / 100 } : p
                    )
                  }
                  className="w-full rounded-lg bg-slate-950 border border-white/15 px-3 py-2 text-xs text-white tabular-nums"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-300">Default Agency Commission (%)</span>
                <input
                  type="number"
                  min={2}
                  max={35}
                  value={cfgDraft.agencyDefaultCommissionPct}
                  onChange={(e) =>
                    setCfgDraft((p) =>
                      p ? { ...p, agencyDefaultCommissionPct: Number(e.target.value) } : p
                    )
                  }
                  className="w-full rounded-lg bg-slate-950 border border-white/15 px-3 py-2 text-xs text-white tabular-nums"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-300">VIP Pro Activation Fee (₦)</span>
                <input
                  type="number"
                  min={0}
                  value={cfgDraft.vipProActivationFeeNgn}
                  onChange={(e) =>
                    setCfgDraft((p) =>
                      p ? { ...p, vipProActivationFeeNgn: Number(e.target.value) } : p
                    )
                  }
                  className="w-full rounded-lg bg-slate-950 border border-white/15 px-3 py-2 text-xs text-white tabular-nums"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-300">Max Agent Daily Float (₦)</span>
                <input
                  type="number"
                  min={50000}
                  step={50000}
                  value={cfgDraft.agentMaxDailyFloat}
                  onChange={(e) =>
                    setCfgDraft((p) => (p ? { ...p, agentMaxDailyFloat: Number(e.target.value) } : p))
                  }
                  className="w-full rounded-lg bg-slate-950 border border-white/15 px-3 py-2 text-xs text-white tabular-nums"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-300">Manager Daily Shift Target (₦)</span>
                <input
                  type="number"
                  min={100000}
                  step={50000}
                  value={cfgDraft.dailyShiftTargetNgn}
                  onChange={(e) =>
                    setCfgDraft((p) => (p ? { ...p, dailyShiftTargetNgn: Number(e.target.value) } : p))
                  }
                  className="w-full rounded-lg bg-slate-950 border border-white/15 px-3 py-2 text-xs text-white tabular-nums"
                />
              </label>
            </div>
          </section>
        )}

        {/* TAB 2: ROLE APPROVALS & TEAM ROSTER */}
        {tab === "ROLES" && (
          <section className="space-y-6">
            <div className="rounded-xl border border-white/10 bg-[#0d1421] p-5 space-y-4">
              <h2 className="text-base font-bold text-white">
                Pending &amp; Processed Leadership Applications
              </h2>
              <div className="space-y-2.5">
                {(overview?.roleApplications || []).map((app) => (
                  <div
                    key={app.id}
                    className="rounded-lg border border-white/10 bg-slate-950/70 p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-amber-300 uppercase">
                          {app.targetRole}
                        </span>
                        <span className="text-sm font-bold text-white">{app.businessName}</span>
                        <span className="text-xs text-slate-400">
                          by {app.applicantName} ({app.email})
                        </span>
                      </div>
                      <p className="text-xs text-slate-300">{app.experience}</p>
                      <div className="text-[11px] text-slate-400">
                        Region: {app.region} · Territory: {app.territory} · {app.reviewNote}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`px-2.5 py-1 rounded text-[11px] font-bold uppercase ${
                          app.status === "APPROVED"
                            ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                            : app.status === "REJECTED"
                              ? "bg-rose-500/15 text-rose-300 border border-rose-500/30"
                              : "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                        }`}
                      >
                        {app.status}
                      </span>
                      {app.status === "PENDING" && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleRoleDecision(app.id, "APPROVE")}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleRoleDecision(app.id, "REJECT")}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-300 font-bold text-xs cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Decline
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#0d1421] p-5 space-y-4 overflow-x-auto">
              <h2 className="text-base font-bold text-white">Direct User Role &amp; VIP Pro Assignment</h2>
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-slate-400">
                  <tr>
                    <th className="py-2 pr-4">Account</th>
                    <th className="py-2 pr-4">Wallet</th>
                    <th className="py-2 pr-4">VIP / Pro Access</th>
                    <th className="py-2 pr-4">Governance Role</th>
                    <th className="py-2">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {(overview?.users || []).map((u) => (
                    <tr key={u.id}>
                      <td className="py-3 pr-4">
                        <div className="font-bold text-white">{u.fullName}</div>
                        <div className="text-[11px] text-slate-400">{u.email}</div>
                      </td>
                      <td className="py-3 pr-4 tabular-nums font-semibold text-white">
                        {formatNaira(u.wallet?.mainBalance || 0)}
                      </td>
                      <td className="py-3 pr-4">
                        <button
                          type="button"
                          onClick={() =>
                            void handleUserRoleUpdate(u.id, {
                              isProMode: !u.isProMode,
                              vipTier: !u.isProMode ? "VIP" : u.vipTier,
                            })
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer ${
                            u.isProMode
                              ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                              : "bg-white/5 text-slate-300 border border-white/10"
                          }`}
                        >
                          <Crown className="w-3 h-3" />
                          {u.isProMode ? "PRO VIP" : "Enable Pro"}
                        </button>
                      </td>
                      <td className="py-3 pr-4">
                        <select
                          value={u.governanceRole || "PLAYER"}
                          onChange={(e) =>
                            void handleUserRoleUpdate(u.id, { governanceRole: e.target.value })
                          }
                          className="rounded-lg bg-slate-950 border border-white/15 px-2.5 py-1.5 text-xs text-white"
                        >
                          <option value="PLAYER">PLAYER</option>
                          <option value="AGENT">AGENT</option>
                          <option value="AGENCY_OWNER">AGENCY_OWNER</option>
                          <option value="MANAGER">MANAGER</option>
                          <option value="ADMIN">ADMIN</option>
                          <option value="ADMINISTRATOR">ADMINISTRATOR</option>
                        </select>
                      </td>
                      <td className="py-3 text-[11px] text-slate-400">
                        {u.managedTerritory || "Global"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* TAB 3: AGENCIES & NETWORK OVERSIGHT */}
        {tab === "AGENCIES" && (
          <section className="rounded-xl border border-white/10 bg-[#0d1421] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-white">Registered Agencies &amp; Agent Desks</h2>
              <button
                type="button"
                onClick={() => navigateToPath("/operations/agent")}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300 hover:underline cursor-pointer"
              >
                Open Retail Agent Portal
                <ExternalLink className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="space-y-3">
              {(overview?.agencies || []).map((ag) => (
                <div
                  key={ag.id}
                  className="rounded-lg border border-white/10 bg-slate-950/70 p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-emerald-300">{ag.code}</span>
                      <span className="text-sm font-bold text-white">{ag.name}</span>
                      <span className="text-[11px] text-slate-400">({ag.tier})</span>
                    </div>
                    <div className="text-xs text-slate-300 tabular-nums">
                      Owner: {ag.ownerName} · {ag.region} · Float:{" "}
                      <strong className="text-white">{formatNaira(ag.floatBalance)}</strong> · Comm:{" "}
                      <strong className="text-sky-300">{ag.commissionPct}%</strong>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <input
                      type="number"
                      placeholder="Top-up ₦"
                      value={topUpAmounts[ag.id] || ""}
                      onChange={(e) =>
                        setTopUpAmounts((prev) => ({ ...prev, [ag.id]: e.target.value }))
                      }
                      className="w-28 rounded-lg bg-slate-900 border border-white/15 px-2.5 py-1.5 text-xs text-white tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const val = Number(topUpAmounts[ag.id] || 0);
                        if (val >= 1000) void handleAgencyControl(ag, { floatTopUp: val });
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs whitespace-nowrap cursor-pointer"
                    >
                      Credit Float
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleAgencyControl(ag, {
                          status: ag.status === "ACTIVE" ? "PAUSED" : "ACTIVE",
                        })
                      }
                      className={`px-3 py-1.5 rounded-lg border text-xs font-bold whitespace-nowrap cursor-pointer ${
                        ag.status === "ACTIVE"
                          ? "bg-amber-500/15 border-amber-500/30 text-amber-300"
                          : "bg-emerald-500/15 border-emerald-500/30 text-emerald-300"
                      }`}
                    >
                      {ag.status === "ACTIVE" ? "Pause Agency" : "Activate Agency"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* TAB 4: INSTRUCTIONS & GOVERNANCE AUDIT LEDGER */}
        {tab === "INSTRUCTIONS" && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-6 rounded-xl border border-white/10 bg-[#0d1421] p-5 space-y-4">
              <h2 className="text-base font-bold text-white">
                Administrator, Manager, Admin &amp; Agency Instructions
              </h2>
              <div className="space-y-4">
                {Object.entries(overview?.instructions || {}).map(([key, sec]) => (
                  <div
                    key={key}
                    className="rounded-lg border border-white/10 bg-slate-950/70 p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-amber-300">{sec.title}</h3>
                      <button
                        type="button"
                        onClick={() => navigateToPath(sec.panelPath)}
                        className="text-[11px] font-semibold text-sky-300 hover:underline cursor-pointer"
                      >
                        {sec.panelPath}
                      </button>
                    </div>
                    <p className="text-xs text-slate-400">{sec.subtitle}</p>
                    <ul className="space-y-1.5 text-xs text-slate-300">
                      {sec.steps.map((s, idx) => (
                        <li key={idx}>{s}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-6 rounded-xl border border-white/10 bg-[#0d1421] p-5 space-y-4">
              <h2 className="text-base font-bold text-white">Executive Governance Audit Ledger</h2>
              <div className="space-y-2 max-h-[640px] overflow-y-auto pr-1">
                {(overview?.governanceLogs || []).map((log) => (
                  <div
                    key={log.id}
                    className="rounded-lg border border-white/10 bg-slate-950/70 p-3 flex items-start justify-between gap-3"
                  >
                    <div className="space-y-0.5">
                      <div className="text-xs font-bold text-white">
                        {log.actor}{" "}
                        <span className="text-[11px] font-normal text-amber-300">({log.role})</span>
                      </div>
                      <div className="text-xs text-slate-300">{log.action}</div>
                    </div>
                    <span className="text-[11px] text-slate-500 font-mono whitespace-nowrap shrink-0">
                      {new Date(log.createdAt).toLocaleTimeString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
};
