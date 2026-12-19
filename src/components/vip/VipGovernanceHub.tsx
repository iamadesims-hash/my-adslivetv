import React, { useCallback, useEffect, useState } from "react";
import {
  Building2,
  CheckCircle2,
  Crown,
  ExternalLink,
  KeyRound,
  LayoutGrid,
  ShieldCheck,
  Sliders,
  Sparkles,
  Store,
  UserCheck,
  Wallet,
  Gift,
  Coins,
} from "lucide-react";
import type { User as AppUser } from "../../types";
import type {
  AdSGamOnUserProfile,
  AdSGamOnWallet,
  AgencyRecord,
  GovernanceConfig,
  RoleApplicationItem,
  RoleInstructionSection,
} from "../adsgamon/types";
import { formatNaira } from "../adsgamon/types";
import { navigateToPath } from "../../utils/navigation";
import { ConnectedWalletBonusModal } from "../adsgamon/ConnectedWalletBonusModal";
import type { WalletModalTab } from "../adsgamon/WalletBonusModal";

type RoleTrackKey = "ADMIN" | "AGENT_AGENCY" | "ADMINISTRATOR" | "MANAGER";

interface VipGovernanceHubProps {
  authToken?: string | null;
  currentUser?: AppUser;
  walletSyncKey?: number;
  onRequireAuth?: () => void;
  onRequireKycPopup?: () => void;
  onUserUpdated?: (patch: Partial<AppUser>) => void;
  onNotify?: (msg: string) => void;
}

interface BootstrapState {
  user: AdSGamOnUserProfile;
  wallet: AdSGamOnWallet;
  governanceConfig: GovernanceConfig;
  myApplications: RoleApplicationItem[];
  myAgencies: AgencyRecord[];
  totalAgenciesCount: number;
  instructions: Record<string, RoleInstructionSection>;
}

const ROLE_CARDS: {
  key: RoleTrackKey;
  title: string;
  targetRoleDefault: "ADMIN" | "AGENT" | "AGENCY" | "ADMINISTRATOR" | "MANAGER";
  summary: string;
  panelPath: string;
  panelLabel: string;
  accent: string;
}[] = [
  {
    key: "ADMIN",
    title: "Become An Admin",
    targetRoleDefault: "ADMIN",
    summary: "Moderate KYC, coupons, Marketplace sellers, financial payouts, and Sportsbook risk margins.",
    panelPath: "/admin",
    panelLabel: "Open Admin Panel",
    accent: "text-sky-300 border-sky-500/30 bg-sky-500/10",
  },
  {
    key: "AGENT_AGENCY",
    title: "Become An Agent / Create Agency",
    targetRoleDefault: "AGENCY",
    summary: "Launch an individual retail Agent desk or register a full branded Master Agency with AGT-NG code.",
    panelPath: "/operations/agent",
    panelLabel: "Open Agent & Agency Desk",
    accent: "text-emerald-300 border-emerald-500/30 bg-emerald-500/10",
  },
  {
    key: "ADMINISTRATOR",
    title: "Become An Administrator",
    targetRoleDefault: "ADMINISTRATOR",
    summary: "Control system-wide functional switches, approve roles, configure agency caps, and audit logs.",
    panelPath: "/administrator-panel",
    panelLabel: "Open Administrator Panel",
    accent: "text-amber-300 border-amber-500/30 bg-amber-500/10",
  },
  {
    key: "MANAGER",
    title: "Manager System & Control",
    targetRoleDefault: "MANAGER",
    summary: "Operate daily shift checklist, top up agency floats, pause sub-agents, and seal deals.",
    panelPath: "/manager-panel",
    panelLabel: "Open Manager Panel",
    accent: "text-indigo-300 border-indigo-500/30 bg-indigo-500/10",
  },
];

export const VipGovernanceHub: React.FC<VipGovernanceHubProps> = ({
  authToken,
  currentUser,
  walletSyncKey = 0,
  onRequireAuth,
  onRequireKycPopup,
  onUserUpdated,
  onNotify,
}) => {
  const [data, setData] = useState<BootstrapState | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedTrack, setSelectedTrack] = useState<RoleTrackKey>("AGENT_AGENCY");
  const [agencyMode, setAgencyMode] = useState<"AGENT" | "AGENCY">("AGENCY");

  const [businessName, setBusinessName] = useState("");
  const [region, setRegion] = useState("Lagos, Nigeria");
  const [territory, setTerritory] = useState("West Africa Hub");
  const [phone, setPhone] = useState("");
  const [socialHandle, setSocialHandle] = useState("");
  const [experience, setExperience] = useState("");
  const [execPasscode, setExecPasscode] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [activatingPro, setActivatingPro] = useState(false);
  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [walletModalTab, setWalletModalTab] = useState<WalletModalTab>("DEPOSIT");
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const openWalletModal = useCallback((tab: WalletModalTab = "DEPOSIT") => {
    setWalletModalTab(tab);
    setWalletModalOpen(true);
  }, []);

  const authHeaders = useCallback((): Record<string, string> => {
    const h: Record<string, string> = { "Content-Type": "application/json" };
    if (authToken) h.Authorization = `Bearer ${authToken}`;
    return h;
  }, [authToken]);

  const loadBootstrap = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/vip-governance/bootstrap", {
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
      });
      if (!res.ok) throw new Error("Could not load VIP Governance data.");
      const json = (await res.json()) as BootstrapState;
      setData(json);
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Failed to load governance state.",
      });
    } finally {
      setLoading(false);
    }
  }, [authToken]);

  useEffect(() => {
    void loadBootstrap();
  }, [loadBootstrap, walletSyncKey]);

  const activeUser = data?.user;
  const wallet = data?.wallet;
  const gConfig = data?.governanceConfig;
  const hasProAccess = Boolean(
    activeUser?.isProMode ||
      activeUser?.vipTier === "VIP" ||
      activeUser?.subscriptionPlan === "VIP" ||
      currentUser?.isProMode ||
      currentUser?.subscriptionPlan === "VIP"
  );

  const activeCard = ROLE_CARDS.find((c) => c.key === selectedTrack) || ROLE_CARDS[0];
  const currentTargetRole: "ADMIN" | "AGENT" | "AGENCY" | "ADMINISTRATOR" | "MANAGER" =
    selectedTrack === "AGENT_AGENCY" ? agencyMode : activeCard.targetRoleDefault;

  const activeInstructions: RoleInstructionSection | undefined =
    data?.instructions?.[selectedTrack];

  const handleActivateProMode = async () => {
    setActivatingPro(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/vip-governance/pro-mode/activate", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({}),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Could not activate Pro Mode.");
      }
      setFeedback({
        type: "ok",
        text:
          json.chargedNgn > 0
            ? `Pro Mode & VIP Deals Access unlocked (${formatNaira(json.chargedNgn)} charged).`
            : "Pro Mode & VIP Deals Access activated free with VIP tier.",
      });
      onUserUpdated?.({
        subscriptionPlan: "VIP",
        vipTier: "VIP",
        isProMode: true,
        isSeller: true,
      });
      onNotify?.("Pro Mode & VIP Deals/Sellers Access is now live.");
      await loadBootstrap();
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Activation failed.",
      });
    } finally {
      setActivatingPro(false);
    }
  };

  const handleSubmitRoleApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/vip-governance/apply-role", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          targetRole: currentTargetRole,
          businessName,
          region,
          territory,
          phone,
          socialHandle,
          experience,
          passcode: execPasscode.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Application could not be processed.");
      }

      const approved = json.application?.status === "APPROVED";
      const agencyCode = json.agency?.code ? ` (${json.agency.code})` : "";
      const text = approved
        ? `${currentTargetRole} activated immediately${agencyCode}. Control panel unlocked.`
        : `${currentTargetRole} application submitted to Executive Administrator queue for approval.`;

      setFeedback({ type: "ok", text });
      onNotify?.(text);

      if (approved && json.user) {
        onUserUpdated?.({
          governanceRole: json.user.governanceRole,
          agencyId: json.user.agencyId,
          isProMode: Boolean(json.user.isProMode),
          isSeller: Boolean(json.user.isSeller),
          managedTerritory: json.user.managedTerritory,
        });
      }

      setBusinessName("");
      setExperience("");
      setExecPasscode("");
      await loadBootstrap();
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Submission failed.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 pt-2">
      {/* PRO MODE & VIP DEALS / SELLERS ACCESS CARD */}
      <section className="rounded-xl border border-emerald-500/25 bg-[#0d1421] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-white/10 pb-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[11px] font-semibold uppercase tracking-wider">
                <Crown className="w-3.5 h-3.5" />
                Pro Mode &amp; VIP Access
              </span>
              <span className="text-xs text-slate-400 tabular-nums">
                {hasProAccess ? "Unlocked on Account" : `Activation Fee: ${formatNaira(gConfig?.vipProActivationFeeNgn ?? 5000)} (Free for VIP)`}
              </span>
            </div>
            <h3 className="text-lg sm:text-xl font-bold text-white tracking-tight">
              Deals &amp; Sellers Pro Mode Gateway
            </h3>
            <p className="text-xs sm:text-sm text-slate-400 max-w-2xl">
              Open Deals &amp; Sellers in Pro Mode to receive automatic{" "}
              <span className="text-emerald-300 font-semibold tabular-nums">
                {gConfig?.vipDealDiscountPct ?? 15}% VIP Checkout Discount
              </span>
              , unlock VIP-exclusive bundles, and publish deals directly at an{" "}
              <span className="text-sky-300 font-semibold tabular-nums">
                {Math.round((gConfig?.proCreatorPayoutRate ?? 0.85) * 100)}% Creator Payout Share
              </span>
              .
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => openWalletModal("DEPOSIT")}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-xs whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <Wallet className="w-4 h-4" />
              Bonus / Deposit
            </button>
            <button
              type="button"
              onClick={() => openWalletModal("BONUSES")}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-300 font-bold text-xs whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <Gift className="w-4 h-4 text-yellow-400" />
              3 Bonuses &amp; Spin
            </button>
            {!hasProAccess && (
              <button
                type="button"
                onClick={handleActivateProMode}
                disabled={activatingPro}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs whitespace-nowrap shrink-0 disabled:opacity-60 transition-colors cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                {activatingPro
                  ? "Activating Pro Mode..."
                  : `Activate Pro Mode (${formatNaira(gConfig?.vipProActivationFeeNgn ?? 5000)})`}
              </button>
            )}
            <button
              type="button"
              onClick={() => navigateToPath("/marketplace")}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <Store className="w-4 h-4" />
              Open Deals &amp; Sellers (Pro Mode)
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-lg bg-slate-950/70 border border-white/10 p-3.5">
            <div className="text-[11px] text-slate-400">Account Governance Role</div>
            <div className="mt-1 text-sm font-bold text-white">
              {activeUser?.governanceRole || "PLAYER"}
            </div>
          </div>
          <div className="rounded-lg bg-slate-950/70 border border-white/10 p-3.5">
            <div className="text-[11px] text-slate-400">Pro Mode &amp; VIP Status</div>
            <div className={`mt-1 text-sm font-bold ${hasProAccess ? "text-emerald-400" : "text-amber-300"}`}>
              {hasProAccess ? "PRO VIP ACTIVE" : "STANDARD"}
            </div>
          </div>
          <div className="rounded-lg bg-slate-950/70 border border-emerald-500/30 p-3.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-400">Dual-Wallet Liquidity</span>
              <button
                type="button"
                onClick={() => openWalletModal("LOYALTY")}
                className="text-[10px] font-bold text-blue-300 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <Coins className="w-3 h-3" />
                {wallet ? `${wallet.adscoinPoints.toLocaleString()} PTS` : "Spin"}
              </button>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-sm font-bold text-white tabular-nums">
                {wallet ? formatNaira(wallet.mainBalance) : "—"}
              </span>
              {wallet && (
                <span className="text-[11px] font-bold text-yellow-400 tabular-nums">
                  +{formatNaira(wallet.bonusBalance)} Bonus
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => openWalletModal("DEPOSIT")}
                className="px-2 py-0.5 rounded bg-yellow-400/15 hover:bg-yellow-400/25 border border-yellow-400/40 text-yellow-300 text-[10px] font-bold cursor-pointer"
              >
                Paystack Deposit
              </button>
              <button
                type="button"
                onClick={() => openWalletModal("WITHDRAW")}
                className="px-2 py-0.5 rounded bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-300 text-[10px] font-bold cursor-pointer"
              >
                Withdraw
              </button>
            </div>
          </div>
          <div className="rounded-lg bg-slate-950/70 border border-white/10 p-3.5">
            <div className="text-[11px] text-slate-400">Active Agencies Network</div>
            <div className="mt-1 text-sm font-bold text-sky-300 tabular-nums">
              {data?.totalAgenciesCount ?? 0} Registered
            </div>
          </div>
        </div>
      </section>

      {/* ROLE TRACKS & CONTROL PANELS GRID */}
      <section className="rounded-xl border border-white/10 bg-[#0d1421] p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-white tracking-tight">
              VIP Leadership, Agency &amp; Control Panels
            </h3>
            <p className="text-xs text-slate-400">
              Select a leadership track below to read operating instructions, submit onboarding, or open its control panel directly.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!authToken && onRequireAuth && (
              <button
                type="button"
                onClick={onRequireAuth}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5 text-sky-300" />
                Sign In to Sync Account
              </button>
            )}
            <button
              type="button"
              onClick={() => navigateToPath("/administrator-panel")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-xs font-semibold text-amber-300 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Administrator Panel
            </button>
            <button
              type="button"
              onClick={() => navigateToPath("/manager-panel")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/30 text-xs font-semibold text-indigo-300 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sliders className="w-3.5 h-3.5" />
              Manager Panel
            </button>
          </div>
        </div>

        {/* 4 ROLE TRACK SELECTOR CARDS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
          {ROLE_CARDS.map((card) => {
            const active = selectedTrack === card.key;
            return (
              <div
                key={card.key}
                className={`rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
                  active
                    ? "border-sky-400/60 bg-slate-900"
                    : "border-white/10 bg-slate-950/60 hover:border-white/20"
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`px-2 py-0.5 rounded border text-[10px] font-bold uppercase tracking-wider ${card.accent}`}>
                      {card.key === "AGENT_AGENCY" ? "AGENT / AGENCY" : card.key}
                    </span>
                    {active && <CheckCircle2 className="w-4 h-4 text-sky-400 shrink-0" />}
                  </div>
                  <h4 className="text-sm font-bold text-white">{card.title}</h4>
                  <p className="text-xs text-slate-400 leading-relaxed">{card.summary}</p>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTrack(card.key);
                      setFeedback(null);
                    }}
                    className={`flex-1 py-1.5 px-2.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${
                      active
                        ? "bg-sky-500 text-slate-950"
                        : "bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10"
                    }`}
                  >
                    {active ? "Selected Track" : "Configure"}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateToPath(card.panelPath)}
                    className="py-1.5 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs font-semibold text-white whitespace-nowrap shrink-0 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ExternalLink className="w-3 h-3" />
                    Panel
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {feedback && (
          <div
            className={`rounded-lg border px-4 py-3 text-xs font-medium flex flex-wrap items-center justify-between gap-2 ${
              feedback.type === "ok"
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                : "border-rose-500/30 bg-rose-500/10 text-rose-300"
            }`}
          >
            <span>{feedback.text}</span>
            {feedback.type === "err" && (
              <button
                type="button"
                onClick={() => openWalletModal("DEPOSIT")}
                className="px-2.5 py-1 rounded bg-yellow-400 text-[#0A1128] font-black text-[11px] whitespace-nowrap cursor-pointer"
              >
                Open Paystack Deposit &amp; Bonuses
              </button>
            )}
          </div>
        )}

        {/* SPLIT: ONBOARDING FORM + FUNCTIONAL INSTRUCTIONS */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* LEFT: ONBOARDING / CREATION FORM */}
          <form
            onSubmit={handleSubmitRoleApplication}
            className="lg:col-span-7 rounded-xl border border-white/10 bg-slate-950/70 p-4 sm:p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div>
                <h4 className="text-sm font-bold text-white flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-sky-400" />
                  {activeCard.title} — Onboarding &amp; Provisioning
                </h4>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {selectedTrack === "AGENT_AGENCY"
                    ? "VIP & Pro accounts provision an AGT-NG agency code and initial float immediately."
                    : "Submit for Executive Administrator approval or enter your Executive Passcode for immediate activation."}
                </p>
              </div>

              {selectedTrack === "AGENT_AGENCY" && (
                <div className="inline-flex rounded-lg bg-slate-900 border border-white/10 p-0.5">
                  <button
                    type="button"
                    onClick={() => setAgencyMode("AGENT")}
                    className={`px-2.5 py-1 rounded text-[11px] font-bold whitespace-nowrap cursor-pointer ${
                      agencyMode === "AGENT" ? "bg-emerald-500 text-slate-950" : "text-slate-300"
                    }`}
                  >
                    Become An Agent
                  </button>
                  <button
                    type="button"
                    onClick={() => setAgencyMode("AGENCY")}
                    className={`px-2.5 py-1 rounded text-[11px] font-bold whitespace-nowrap cursor-pointer ${
                      agencyMode === "AGENCY" ? "bg-emerald-500 text-slate-950" : "text-slate-300"
                    }`}
                  >
                    Create Agency
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-300">
                  {selectedTrack === "AGENT_AGENCY"
                    ? agencyMode === "AGENCY"
                      ? "Agency Brand Name"
                      : "Agent Kiosk / Desk Name"
                    : `${currentTargetRole} Desk / Division Name`}
                </span>
                <input
                  type="text"
                  required
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder={
                    selectedTrack === "AGENT_AGENCY"
                      ? "e.g. Victoria Island Master Agency"
                      : `e.g. Lagos Risk & ${currentTargetRole} Desk`
                  }
                  className="w-full rounded-lg bg-slate-900 border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-400"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-300">City / Region</span>
                <input
                  type="text"
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  placeholder="Lagos, Nigeria"
                  className="w-full rounded-lg bg-slate-900 border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-400"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-300">Managed Territory / Zone</span>
                <input
                  type="text"
                  value={territory}
                  onChange={(e) => setTerritory(e.target.value)}
                  placeholder="e.g. West Africa / Abuja North"
                  className="w-full rounded-lg bg-slate-900 border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-400"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-300">Phone / WhatsApp Handle</span>
                <input
                  type="text"
                  value={phone || socialHandle}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    setSocialHandle(e.target.value);
                  }}
                  placeholder="+234 800... or @handle"
                  className="w-full rounded-lg bg-slate-900 border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-400"
                />
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-slate-300">
                Operational Plan, Liquidity Capacity &amp; Experience
              </span>
              <textarea
                required
                rows={3}
                value={experience}
                onChange={(e) => setExperience(e.target.value)}
                placeholder="Describe your retail network, shift management, or sportsbook governance plan..."
                className="w-full rounded-lg bg-slate-900 border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-400"
              />
            </label>

            {selectedTrack !== "AGENT_AGENCY" && (
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-300">
                  Executive Authorization Passcode (Optional — for instant self-activation)
                </span>
                <input
                  type="password"
                  value={execPasscode}
                  onChange={(e) => setExecPasscode(e.target.value)}
                  placeholder="Leave blank to submit into Executive Administrator approval queue"
                  className="w-full rounded-lg bg-slate-900 border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                />
              </label>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="text-[11px] text-slate-400 tabular-nums">
                {selectedTrack === "AGENT_AGENCY"
                  ? `Commission: ${gConfig?.agencyDefaultCommissionPct ?? 14}% · Max Daily Float: ${formatNaira(gConfig?.agentMaxDailyFloat ?? 5000000)}`
                  : "Audited in Governance Ledger & reviewed in /administrator-panel"}
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
              >
                <UserCheck className="w-4 h-4" />
                {submitting
                  ? "Submitting..."
                  : selectedTrack === "AGENT_AGENCY"
                    ? agencyMode === "AGENCY"
                      ? "Create Master Agency"
                      : "Activate Agent Account"
                    : `Submit ${currentTargetRole} Onboarding`}
              </button>
            </div>
          </form>

          {/* RIGHT: ROLE INSTRUCTIONS & CONTROL PANEL ACCESS */}
          <div className="lg:col-span-5 rounded-xl border border-white/10 bg-slate-950/70 p-4 sm:p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                <span className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                  <LayoutGrid className="w-3.5 h-3.5" />
                  Control &amp; Operating Instructions
                </span>
                <span className="text-[11px] text-slate-400 font-mono">
                  {activeCard.panelPath}
                </span>
              </div>

              {loading && !activeInstructions ? (
                <div className="text-xs text-slate-400 py-4">Loading instructions...</div>
              ) : (
                <>
                  <div>
                    <h5 className="text-sm font-bold text-white">
                      {activeInstructions?.title || activeCard.title}
                    </h5>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {activeInstructions?.subtitle || activeCard.summary}
                    </p>
                  </div>
                  <ol className="space-y-2 text-xs text-slate-300">
                    {(activeInstructions?.steps || []).map((step, idx) => (
                      <li
                        key={idx}
                        className="rounded-lg bg-slate-900/90 border border-white/10 px-3 py-2 leading-relaxed"
                      >
                        {step}
                      </li>
                    ))}
                  </ol>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => navigateToPath(activeCard.panelPath)}
              className="w-full py-2.5 px-4 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <span>{activeCard.panelLabel}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* MY OWNED AGENCIES & ROLE APPLICATION TRACKER */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-xl border border-white/10 bg-[#0d1421] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-bold text-white flex items-center gap-2">
              <Wallet className="w-4 h-4 text-emerald-400" />
              My Provisioned Agencies &amp; Desks
            </h4>
            <button
              type="button"
              onClick={() => navigateToPath("/operations/agent")}
              className="text-xs font-semibold text-emerald-300 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Manage in Agent Desk →
            </button>
          </div>

          {!data?.myAgencies?.length ? (
            <div className="rounded-lg border border-white/10 bg-slate-950/60 p-4 text-xs text-slate-400">
              No personal Agency provisioned yet. Select <strong className="text-white">Become An Agent / Create Agency</strong> above to generate an official <code className="text-emerald-300">AGT-NG-*</code> code.
            </div>
          ) : (
            <div className="space-y-2.5">
              {data.myAgencies.map((ag) => (
                <div
                  key={ag.id}
                  className="rounded-lg border border-white/10 bg-slate-950/70 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-emerald-300">{ag.code}</span>
                      <span className="text-xs font-bold text-white">{ag.name}</span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                      {ag.region} · {ag.tier} · Commission {ag.commissionPct}% · Max Daily {formatNaira(ag.maxDailyFloat)}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-bold text-white tabular-nums">
                      Float: {formatNaira(ag.floatBalance)}
                    </div>
                    <div className="text-[11px] font-semibold text-emerald-400">{ag.status}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-white/10 bg-[#0d1421] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-bold text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-amber-400" />
              My Role Applications &amp; Approvals
            </h4>
            <span className="text-[11px] text-slate-400 tabular-nums">
              {data?.myApplications?.length || 0} Total
            </span>
          </div>

          {!data?.myApplications?.length ? (
            <div className="rounded-lg border border-white/10 bg-slate-950/60 p-4 text-xs text-slate-400">
              No role applications submitted yet on this account.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
              {data.myApplications.map((app) => (
                <div
                  key={app.id}
                  className="rounded-lg border border-white/10 bg-slate-950/70 p-3 flex items-start justify-between gap-3"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-white">{app.targetRole}</span>
                      <span className="text-xs text-slate-300">· {app.businessName}</span>
                    </div>
                    <p className="text-[11px] text-slate-400">{app.reviewNote}</p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase whitespace-nowrap shrink-0 ${
                      app.status === "APPROVED"
                        ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                        : app.status === "REJECTED"
                          ? "bg-rose-500/15 text-rose-300 border border-rose-500/30"
                          : "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                    }`}
                  >
                    {app.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
      <ConnectedWalletBonusModal
        open={walletModalOpen}
        onClose={() => setWalletModalOpen(false)}
        initialTab={walletModalTab}
        authToken={authToken}
        syncTrigger={walletSyncKey}
        onRefreshParent={loadBootstrap}
        onOpenKycModal={onRequireKycPopup}
        onNotify={(type, msg) => {
          setFeedback({ type: type === "ok" ? "ok" : "err", text: msg });
          onNotify?.(msg);
        }}
      />
    </div>
  );
};
