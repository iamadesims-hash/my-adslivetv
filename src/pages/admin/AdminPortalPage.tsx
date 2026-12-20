import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  ShieldAlert,
  Lock,
  Unlock,
  RefreshCw,
  Wallet,
  Tag,
  Sliders,
  CheckCircle2,
  AlertCircle,
  Crown,
  Film,
  Headphones,
  Zap,
  Megaphone,
} from "lucide-react";
import {
  AdSGamOnCoupon,
  AdSGamOnMatch,
  AgencyRequest,
  DealOrder,
  DepositRequestItem,
  GatewayMaskedStatus,
  KycSubmission,
  LeaderboardEntry,
  PaystackAdminInfo,
  PaystackTransactionDetail,
  RiskAlertItem,
  RiskConfigState,
  SealedDeal,
  SocialDispatchLogItem,
  WebhookLogItem,
  WithdrawalRequestItem,
} from "../../components/adsgamon/types";
import { NotificationCenter } from "../../components/NotificationCenter";
import { goBackPage, navigateToPath } from "../../utils/navigation";
import { AdminFinanceAndKyc, AdminUserWithWallet } from "./AdminFinanceAndKyc";
import { AdminCouponsAndSellers } from "./AdminCouponsAndSellers";
import { AdminSportsbookRisk } from "./AdminSportsbookRisk";
import { AdminMovieHubManager } from "../adsmoviehub-admin/AdminMovieHubManager";
import { AdminHearMusicManager } from "../adshearmusic-admin/AdminHearMusicManager";
import { AdminEarningsExpressPanel } from "./AdminEarningsExpressPanel";
import { AdminGoogleAdsPanel } from "./AdminGoogleAdsPanel";
import { VipGovernanceHub } from "../../components/vip/VipGovernanceHub";

interface AdminOverviewPayload {
  users: AdminUserWithWallet[];
  kycSubmissions: KycSubmission[];
  depositRequests: DepositRequestItem[];
  withdrawalRequests: WithdrawalRequestItem[];
  agencyRequests: AgencyRequest[];
  sealedDeals: SealedDeal[];
  dealOrders: DealOrder[];
  coupons: AdSGamOnCoupon[];
  riskConfig: RiskConfigState;
  riskAlerts: RiskAlertItem[];
  gateways: GatewayMaskedStatus;
  webhookLogs: WebhookLogItem[];
  socialDispatchLogs: SocialDispatchLogItem[];
  creatorLeaderboard: LeaderboardEntry[];
  matches: AdSGamOnMatch[];
}

export const AdminPortalPage: React.FC = () => {
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [passcodeInput, setPasscodeInput] = useState("");
  const [unlocking, setUnlocking] = useState(false);
  const [tab, setTab] = useState<"FINANCE" | "COUPONS" | "RISK" | "MOVIES" | "MUSIC" | "EARNINGS" | "ADS_OPS" | "GOVERNANCE">("FINANCE");
  const [overview, setOverview] = useState<AdminOverviewPayload | null>(null);
  const [paystackInfo, setPaystackInfo] = useState<PaystackAdminInfo | null>(null);
  const [paystackLoading, setPaystackLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const notify = useCallback((type: "ok" | "err", msg: string) => {
    setToast({ type, msg });
    setTimeout(() => {
      setToast((prev) => (prev?.msg === msg ? null : prev));
    }, 4500);
  }, []);

  const adminHeaders = useCallback(
    () => ({
      "Content-Type": "application/json",
      ...(adminToken ? { Authorization: `Bearer ${adminToken}` } : {}),
    }),
    [adminToken]
  );

  const fetchPaystackInfo = useCallback(
    async (tokenOverride?: string) => {
      const tok = tokenOverride || adminToken;
      if (!tok) return;
      setPaystackLoading(true);
      try {
        const res = await fetch("/api/adsgamon/admin/paystack/info", {
          headers: { Authorization: `Bearer ${tok}` },
        });
        const json = await res.json();
        if (res.ok) {
          setPaystackInfo(json);
        }
      } catch {
        // Handled cleanly via error field if needed
      } finally {
        setPaystackLoading(false);
      }
    },
    [adminToken]
  );

  const fetchOverview = useCallback(
    async (tokenOverride?: string) => {
      const tok = tokenOverride || adminToken;
      if (!tok) return;
      setLoading(true);
      try {
        const res = await fetch("/api/adsgamon/admin/overview", {
          headers: { Authorization: `Bearer ${tok}` },
        });
        if (!res.ok) {
          if (res.status === 401) {
            setAdminToken(null);
            throw new Error("Admin session expired. Please unlock again.");
          }
          throw new Error("Failed to load Admin overview");
        }
        const json: AdminOverviewPayload = await res.json();
        setOverview(json);
        fetchPaystackInfo(tok);
      } catch (err) {
        notify("err", err instanceof Error ? err.message : "Failed to fetch overview");
      } finally {
        setLoading(false);
      }
    },
    [adminToken, fetchPaystackInfo, notify]
  );

  useEffect(() => {
    if (adminToken) {
      fetchOverview();
    }
  }, [adminToken, fetchOverview]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passcodeInput.trim()) return;
    setUnlocking(true);
    try {
      const res = await fetch("/api/adsgamon/admin/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passcode: passcodeInput.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Invalid administrator passcode");
      setAdminToken(json.token);
      setPasscodeInput("");
      notify("ok", "Admin Control Center unlocked in memory.");
      await fetchOverview(json.token);
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Unlock failed");
    } finally {
      setUnlocking(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0A1128] text-slate-100 flex flex-col">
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

      {/* HEADER */}
      <header className="bg-[#0F172A] border-b border-yellow-400/20 px-4 sm:px-6 h-16 flex items-center justify-between gap-3 sticky top-0 z-30">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => goBackPage("/")}
            className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-slate-200 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-yellow-400" />
            Back
          </button>
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigateToPath("/");
            }}
            className="text-base sm:text-lg font-black tracking-tight text-white whitespace-nowrap shrink-0"
          >
            AdS<span className="text-yellow-400">LiveTv</span>
          </a>
          <span className="text-slate-600 hidden sm:inline">/</span>
          <span className="text-xs sm:text-sm font-bold text-yellow-400 flex items-center gap-1.5 truncate">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            Standalone Admin Control Suite
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <NotificationCenter compact onNavigatePath={navigateToPath} />
          <button
            type="button"
            onClick={() => navigateToPath("/administrator-panel")}
            className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-xs font-bold text-amber-300 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Administrator
          </button>
          <button
            type="button"
            onClick={() => navigateToPath("/manager-panel")}
            className="px-2.5 py-1.5 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/30 text-xs font-bold text-indigo-300 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Manager
          </button>
          <button
            type="button"
            onClick={() => navigateToPath("/games-admin")}
            className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Games Admin
          </button>
          <button
            type="button"
            onClick={() => navigateToPath("/casino-admin")}
            className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-xs font-bold text-emerald-300 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Casino (36) Admin
          </button>
          <button
            type="button"
            onClick={() => navigateToPath("/multiplayer-admin")}
            className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-yellow-400/30 text-xs font-bold text-yellow-300 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Ludo/Whot Admin
          </button>
          {adminToken && (
            <button
              type="button"
              onClick={() => fetchOverview()}
              disabled={loading}
              className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-slate-200 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              Sync Admin
            </button>
          )}
        </div>
      </header>

      {!adminToken ? (
        <main className="flex-1 flex items-center justify-center p-4">
          <div className="bg-[#0F172A] border border-yellow-400/40 rounded-2xl p-6 sm:p-8 max-w-md w-full text-center space-y-4 shadow-2xl">
            <div className="w-14 h-14 rounded-2xl bg-yellow-400 text-[#0A1128] mx-auto flex items-center justify-center shadow">
              <Lock className="w-7 h-7" />
            </div>
            <div>
              <h1 className="text-lg font-black text-white">Isolated Admin Control Center</h1>
              <p className="text-xs text-slate-400 mt-1">
                Authorize with your server administrator token to access Balance Controls, KYC Approvals, Withdrawals, Coupon Deal Releasing, Sportsbook Risk, and Social Bot Webhooks. Tokens stay strictly in React memory.
              </p>
            </div>
            <form onSubmit={handleUnlock} className="space-y-3">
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
                className="w-full py-3 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-xs flex items-center justify-center gap-1.5"
              >
                <Unlock className="w-4 h-4" />
                {unlocking ? "Authorizing..." : "Unlock Admin Control Suite"}
              </button>
            </form>
          </div>
        </main>
      ) : (
        <div className="flex-1 max-w-[1600px] w-full mx-auto flex flex-col lg:flex-row">
          <aside className="lg:w-64 shrink-0 bg-[#0F172A]/60 border-b lg:border-b-0 lg:border-r border-white/10 p-3 sm:p-4">
            <nav className="flex lg:flex-col gap-1.5 overflow-x-auto">
              {[
                {
                  id: "FINANCE",
                  label: "Finance, Balance & KYC",
                  desc: "Free balance, KYC & payouts",
                  icon: Wallet,
                },
                {
                  id: "COUPONS",
                  label: "Coupons, Deals & Sellers",
                  desc: "Release/seal deals & agencies",
                  icon: Tag,
                },
                {
                  id: "RISK",
                  label: "Sportsbook Risk & Webhooks",
                  desc: "Margins, settle & social bots",
                  icon: Sliders,
                },
                {
                  id: "MOVIES",
                  label: "AdSMovieHub & Media Risk",
                  desc: "Uploads, purchases, DRM & APIs",
                  icon: Film,
                },
                {
                  id: "MUSIC",
                  label: "AdSHearMusic & Studio",
                  desc: "Tracks, creators, APIs & policies",
                  icon: Headphones,
                },
                {
                  id: "EARNINGS",
                  label: "Rewards & AI Express",
                  desc: "Click/watch rates, budget & fraud AI",
                  icon: Zap,
                },
                {
                  id: "ADS_OPS",
                  label: "Google AdSense & GAM",
                  desc: "Slots, ads.txt, eCPM & Firebase sync",
                  icon: Megaphone,
                },
                {
                  id: "GOVERNANCE",
                  label: "VIP Governance & Roles",
                  desc: "Admin, agency & manager onboarding",
                  icon: Crown,
                },
              ].map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id as typeof tab)}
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

            <div className="hidden lg:block mt-6 pt-4 border-t border-white/10 space-y-2">
              <div className="text-[10px] font-black uppercase tracking-wider text-slate-500 px-1 pb-1">
                Isolated Backend Portals
              </div>
              <button
                type="button"
                onClick={() => navigateToPath("/casino-admin")}
                className="w-full py-2 px-3 rounded-lg bg-yellow-400/15 hover:bg-yellow-400/25 border border-yellow-400/30 text-yellow-300 text-xs font-bold text-left cursor-pointer"
              >
                Casino Hub &amp; Compliance Admin →
              </button>
              <button
                type="button"
                onClick={() => navigateToPath("/games-admin")}
                className="w-full py-2 px-3 rounded-lg bg-[#1E3A8A] hover:bg-blue-700 border border-yellow-400/30 text-yellow-400 text-xs font-bold text-left cursor-pointer"
              >
                AI Games &amp; Players Admin →
              </button>
              <button
                type="button"
                onClick={() => navigateToPath("/multiplayer-admin")}
                className="w-full py-2 px-3 rounded-lg bg-blue-500/15 hover:bg-blue-500/25 border border-blue-400/30 text-blue-200 text-xs font-bold text-left cursor-pointer"
              >
                Multiplayer Ludo/Whot Admin →
              </button>
              <button
                type="button"
                onClick={() => navigateToPath("/moviehub-admin")}
                className="w-full py-2 px-3 rounded-lg bg-purple-500/15 hover:bg-purple-500/25 border border-purple-400/30 text-purple-200 text-xs font-bold text-left cursor-pointer"
              >
                AdSMovieHub Studio Admin →
              </button>
              <button
                type="button"
                onClick={() => navigateToPath("/hearmusic-admin")}
                className="w-full py-2 px-3 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 text-emerald-300 text-xs font-bold text-left cursor-pointer"
              >
                AdSHearMusic Admin Portal →
              </button>
              <button
                type="button"
                onClick={() => navigateToPath("/administrator-panel")}
                className="w-full py-2 px-3 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 text-amber-300 text-xs font-bold text-left cursor-pointer"
              >
                Executive Administrator Panel →
              </button>
              <button
                type="button"
                onClick={() => navigateToPath("/manager-panel")}
                className="w-full py-2 px-3 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-400/30 text-indigo-200 text-xs font-bold text-left cursor-pointer"
              >
                Manager Operations Panel →
              </button>
              <button
                type="button"
                onClick={() => navigateToPath("/operations")}
                className="w-full py-2 px-3 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 text-xs font-bold text-left cursor-pointer"
              >
                Shop POS &amp; Voucher Desk →
              </button>
              <button
                type="button"
                onClick={() => {
                  setAdminToken(null);
                  setOverview(null);
                }}
                className="w-full py-2 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-300 text-xs font-bold"
              >
                Lock Admin Session
              </button>
            </div>
          </aside>

          <main className="flex-1 p-4 sm:p-6 min-w-0">
            {!overview ? (
              <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-12 text-center space-y-3">
                <div className="w-9 h-9 border-4 border-yellow-400 border-t-transparent rounded-full animate-spin mx-auto" />
                <p className="text-xs font-bold text-yellow-400">Loading Admin Overview...</p>
              </div>
            ) : (
              <>
                {tab === "FINANCE" && (
                  <AdminFinanceAndKyc
                    users={overview.users}
                    kycSubmissions={overview.kycSubmissions}
                    depositRequests={overview.depositRequests || []}
                    withdrawalRequests={overview.withdrawalRequests}
                    webhookLogs={overview.webhookLogs}
                    coupons={overview.coupons || []}
                    onFundMainWallet={async (payload) => {
                      const res = await fetch("/api/adsgamon/admin/fund-main-wallet", {
                        method: "POST",
                        headers: adminHeaders(),
                        body: JSON.stringify(payload),
                      });
                      const json = await res.json();
                      if (!res.ok) {
                        notify("err", json.error || "Fund Main Wallet failed");
                        return { ok: false, error: json.error || "Fund Main Wallet failed" };
                      }
                      notify("ok", json.message || "Main Wallet funding processed.");
                      await fetchOverview();
                      return {
                        ok: true,
                        mode: json.mode,
                        paystackSession: json.paystackSession,
                      };
                    }}
                    onAdjustUserBalance={async (payload) => {
                      const res = await fetch(`/api/adsgamon/admin/users/${payload.userId}/balance`, {
                        method: "POST",
                        headers: adminHeaders(),
                        body: JSON.stringify(payload),
                      });
                      const json = await res.json();
                      if (!res.ok) {
                        notify("err", json.error || "Balance adjustment failed");
                        return;
                      }
                      notify("ok", `Updated ${json.user.fullName}'s account & balance`);
                      await fetchOverview();
                    }}
                    onDecideKyc={async (id, decision, adminNote) => {
                      const res = await fetch(`/api/adsgamon/admin/kyc/${id}/decision`, {
                        method: "POST",
                        headers: adminHeaders(),
                        body: JSON.stringify({ decision, adminNote }),
                      });
                      const json = await res.json();
                      if (!res.ok) {
                        notify("err", json.error || "KYC decision failed");
                        return;
                      }
                      notify("ok", `KYC marked ${json.submission.status}`);
                      await fetchOverview();
                    }}
                    onCheckDepositPaystack={async (id) => {
                      const res = await fetch(`/api/adsgamon/admin/deposits/${id}/check-paystack`, {
                        method: "POST",
                        headers: adminHeaders(),
                      });
                      const json = await res.json();
                      if (!res.ok) {
                        notify("err", json.error || "Paystack check failed");
                        await fetchOverview();
                        return;
                      }
                      notify(
                        "ok",
                        `Paystack status for ${json.depositRequest.reference}: ${String(
                          json.depositRequest.paystackStatus || "checked"
                        ).toUpperCase()}`
                      );
                      await fetchOverview();
                    }}
                    onDecideDeposit={async (id, decision, confirmManualOverride = false) => {
                      const res = await fetch(`/api/adsgamon/admin/deposits/${id}/decision`, {
                        method: "POST",
                        headers: adminHeaders(),
                        body: JSON.stringify({ decision, confirmManualOverride }),
                      });
                      const json = await res.json();
                      if (!res.ok) {
                        notify("err", json.error || "Deposit decision failed");
                        await fetchOverview();
                        return {
                          ok: false,
                          requiresManualOverride: Boolean(json.requiresManualOverride),
                          error: json.error || "Deposit decision failed",
                        };
                      }
                      notify(
                        "ok",
                        decision === "APPROVE"
                          ? `Approved ${json.depositRequest.reference}! Main Wallet credited.`
                          : `Rejected funding request ${json.depositRequest.reference}.`
                      );
                      await fetchOverview();
                      return { ok: true };
                    }}
                    onDecideWithdrawal={async (id, decision) => {
                      const res = await fetch(`/api/adsgamon/admin/withdrawals/${id}/decision`, {
                        method: "POST",
                        headers: adminHeaders(),
                        body: JSON.stringify({ decision }),
                      });
                      const json = await res.json();
                      if (!res.ok) {
                        notify("err", json.error || "Withdrawal decision failed");
                        return;
                      }
                      notify("ok", `Withdrawal ${json.withdrawal.reference} marked ${json.withdrawal.status}`);
                      await fetchOverview();
                    }}
                  />
                )}

                {tab === "COUPONS" && (
                  <AdminCouponsAndSellers
                    agencyRequests={overview.agencyRequests}
                    sealedDeals={overview.sealedDeals}
                    dealOrders={overview.dealOrders}
                    coupons={overview.coupons}
                    leaderboard={overview.creatorLeaderboard}
                    onDecideSeller={async (id, decision) => {
                      const res = await fetch(`/api/adsgamon/admin/sellers/${id}/decision`, {
                        method: "POST",
                        headers: adminHeaders(),
                        body: JSON.stringify({ decision }),
                      });
                      const json = await res.json();
                      if (!res.ok) {
                        notify("err", json.error || "Seller decision failed");
                        return;
                      }
                      notify("ok", `Seller/Agency marked ${json.request.status}`);
                      await fetchOverview();
                    }}
                    onManageDeal={async (payload) => {
                      const res = await fetch("/api/adsgamon/admin/deals", {
                        method: "POST",
                        headers: adminHeaders(),
                        body: JSON.stringify(payload),
                      });
                      const json = await res.json();
                      if (!res.ok) {
                        notify("err", json.error || "Deal update failed");
                        return;
                      }
                      notify("ok", `Deal '${json.deal.title}' updated`);
                      await fetchOverview();
                    }}
                    onManageCoupon={async (payload) => {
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
                      await fetchOverview();
                    }}
                  />
                )}

                {tab === "RISK" && (
                  <AdminSportsbookRisk
                    riskConfig={overview.riskConfig}
                    riskAlerts={overview.riskAlerts}
                    matches={overview.matches}
                    gateways={overview.gateways}
                    socialDispatchLogs={overview.socialDispatchLogs}
                    paystackInfo={paystackInfo}
                    paystackLoading={paystackLoading}
                    onRefreshPaystackInfo={async () => {
                      await fetchPaystackInfo();
                      notify("ok", "Live Paystack details synced.");
                    }}
                    onLookupPaystackRef={async (reference): Promise<PaystackTransactionDetail | null> => {
                      const res = await fetch("/api/adsgamon/admin/paystack/verify", {
                        method: "POST",
                        headers: adminHeaders(),
                        body: JSON.stringify({ reference }),
                      });
                      const json = await res.json();
                      if (!res.ok) {
                        notify("err", json.error || "Paystack lookup failed");
                        return null;
                      }
                      notify("ok", `Paystack Ref ${reference}: ${json.rawStatus || "fetched"}`);
                      return json.details || null;
                    }}
                    onUpdateRisk={async (patch) => {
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
                      notify("ok", "Risk & Margin limits saved");
                      await fetchOverview();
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
                      notify("ok", "Match odds/suspension updated");
                      await fetchOverview();
                    }}
                    onSettleMatch={async (matchId, homeScore, awayScore) => {
                      const res = await fetch("/api/adsgamon/admin/settle-match", {
                        method: "POST",
                        headers: adminHeaders(),
                        body: JSON.stringify({ matchId, homeScore, awayScore }),
                      });
                      const json = await res.json();
                      if (!res.ok) {
                        notify("err", json.error || "Settlement failed");
                        return;
                      }
                      notify("ok", `Match settled! Processed ${json.settledTickets} ticket(s).`);
                      await fetchOverview();
                    }}
                    onSaveGateways={async (payload) => {
                      const res = await fetch("/api/adsgamon/admin/gateways", {
                        method: "POST",
                        headers: adminHeaders(),
                        body: JSON.stringify(payload),
                      });
                      const json = await res.json();
                      if (!res.ok) {
                        notify("err", json.error || "Credential save failed");
                        return;
                      }
                      notify("ok", "API keys & social webhook URLs updated");
                      await fetchOverview();
                    }}
                    onTestSocialWebhooks={async () => {
                      const res = await fetch("/api/adsgamon/admin/webhooks/test", {
                        method: "POST",
                        headers: adminHeaders(),
                      });
                      const json = await res.json();
                      if (!res.ok) {
                        notify("err", json.error || "Webhook dispatch failed");
                        return;
                      }
                      notify("ok", "Test alert dispatched across configured Telegram & Social Webhooks");
                      await fetchOverview();
                    }}
                  />
                )}

                {tab === "MOVIES" && adminToken && (
                  <AdminMovieHubManager adminToken={adminToken} onNotify={notify} />
                )}

                {tab === "MUSIC" && adminToken && (
                  <AdminHearMusicManager adminToken={adminToken} onNotify={notify} />
                )}

                {tab === "EARNINGS" && adminToken && (
                  <AdminEarningsExpressPanel adminToken={adminToken} onNotify={notify} />
                )}

                {tab === "ADS_OPS" && adminToken && (
                  <AdminGoogleAdsPanel adminToken={adminToken} onNotify={notify} />
                )}

                {tab === "GOVERNANCE" && adminToken && (
                  <VipGovernanceHub
                    authToken={adminToken}
                    onNotify={(msg) => notify("ok", msg)}
                  />
                )}
              </>
            )}
          </main>
        </div>
      )}
    </div>
  );
};
