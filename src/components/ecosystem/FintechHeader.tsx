import React, { useState } from "react";
import {
  ArrowLeft,
  Bell,
  Crown,
  Film,
  Headphones,
  Menu,
  Newspaper,
  Radio,
  Search,
  ShoppingBag,
  Trophy,
  Tv,
  User,
  Wallet,
  X,
  Zap,
  Dice5,
  LogOut,
} from "lucide-react";
import { NotificationCenter } from "../NotificationCenter";
import { formatNaira, type AdSGamOnBootstrapPayload } from "../adsgamon/types";
import type { User as UserType } from "../../types";
import type { AppTab } from "./types";

interface FintechHeaderProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  onNavigatePath: (path: string) => void;
  onBack: () => void;
  canGoBack: boolean;
  walletData: AdSGamOnBootstrapPayload | null;
  onOpenDeposit: () => void;
  onOpenWalletTab: (tab: "DEPOSIT" | "WITHDRAW" | "BONUSES") => void;
  currentUser: UserType;
  onOpenAuth: () => void;
  onLogout: () => void;
  onSelectMatchId: (matchId: string) => void;
  onRefreshMatches: () => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
}

const PRIMARY_TABS: { id: AppTab; label: string; shortLabel: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "stream", label: "Live Hub", shortLabel: "Live", icon: Tv },
  { id: "scores", label: "Scores", shortLabel: "Scores", icon: Radio },
  { id: "partners", label: "Sportsbook", shortLabel: "Sports", icon: Trophy },
  { id: "wc", label: "MovieHub", shortLabel: "Movies", icon: Film },
  { id: "schedules", label: "HearMusic", shortLabel: "Music", icon: Headphones },
  { id: "news", label: "News", shortLabel: "News", icon: Newspaper },
  { id: "rewards", label: "Rewards", shortLabel: "Earn", icon: Zap },
];

export const FintechHeader: React.FC<FintechHeaderProps> = ({
  activeTab,
  onSelectTab,
  onNavigatePath,
  onBack,
  canGoBack,
  walletData,
  onOpenDeposit,
  onOpenWalletTab,
  currentUser,
  onOpenAuth,
  onLogout,
  onSelectMatchId,
  onRefreshMatches,
  searchQuery,
  onSearchChange,
}) => {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const mainBalance = walletData?.wallet?.mainBalance ?? 0;
  const formattedBalance = walletData ? formatNaira(mainBalance) : "₦0";
  const vipLabel =
    currentUser.subscriptionPlan === "VIP"
      ? "VIP Gold"
      : currentUser.subscriptionPlan === "Premium"
      ? "VIP Premium"
      : "VIP";

  const handleNavClick = (tab: AppTab) => {
    onSelectTab(tab);
    if (tab === "stream" || tab === "scores") {
      onRefreshMatches();
    }
    setDrawerOpen(false);
  };

  return (
    <>
      <header className="sticky top-0 z-40 bg-[#0B0F17]/95 backdrop-blur-md border-b border-[#1F2937] h-16 px-3 sm:px-5 lg:px-6 flex items-center justify-between gap-2 sm:gap-3">
        {/* LEFT: Drawer Trigger (Mobile/Tablet), Back Button, Brand Mark */}
        <div className="flex items-center gap-2 min-w-0 shrink-0">
          <button
            type="button"
            aria-label="Open navigation menu"
            onClick={() => setDrawerOpen(true)}
            className="xl:hidden w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl bg-[#111827] hover:bg-[#161F31] border border-[#1F2937] flex items-center justify-center text-slate-200 cursor-pointer shrink-0 transition-colors"
          >
            <Menu className="w-5 h-5" />
          </button>

          {canGoBack && (
            <button
              type="button"
              id="btn-header-back"
              onClick={onBack}
              className="hidden sm:inline-flex items-center justify-center gap-1 h-9 px-2.5 rounded-lg bg-[#111827] hover:bg-[#161F31] border border-[#1F2937] text-xs font-semibold text-slate-200 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              title="Go Back"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#F5B800]" />
              <span className="hidden lg:inline">Back</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => handleNavClick("stream")}
            className="flex items-center gap-2.5 text-left cursor-pointer shrink-0 focus:outline-none"
          >
            <div className="w-9 h-9 rounded-xl bg-[#1A73E8] border border-blue-400/30 flex items-center justify-center shrink-0">
              <Tv className="w-5 h-5 text-white" />
            </div>
            <div className="flex flex-col leading-none">
              <span className="text-lg sm:text-xl font-extrabold font-display tracking-tight text-white whitespace-nowrap">
                AdS<span className="text-[#F5B800]">Live</span>Tv
              </span>
              <span className="hidden sm:block text-[10px] font-mono text-slate-400 tracking-wide mt-0.5 whitespace-nowrap">
                adslivetv.xyz
              </span>
            </div>
          </button>
        </div>

        {/* CENTER: Tablet single-row concise tabs (768-1279px) */}
        <nav
          aria-label="Primary sections"
          className="hidden md:flex xl:hidden items-center gap-1 overflow-x-auto no-scrollbar min-w-0 mx-1"
        >
          {PRIMARY_TABS.slice(0, 5).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleNavClick(tab.id)}
                className={`h-9 px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? "bg-[#F5B800] text-[#0B0F17] font-bold"
                    : "text-slate-300 hover:text-white hover:bg-[#111827]"
                }`}
              >
                {tab.shortLabel}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => onNavigatePath("/casino")}
            className="h-9 px-3 rounded-lg text-xs font-semibold text-slate-300 hover:text-white hover:bg-[#111827] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            Casino
          </button>
        </nav>

        {/* CENTER: Desktop full navigation rail (1280px+) */}
        <nav
          aria-label="Desktop navigation"
          className="hidden xl:flex items-center gap-1 min-w-0"
        >
          {PRIMARY_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                id={`nav-tab-${tab.id}`}
                type="button"
                onClick={() => handleNavClick(tab.id)}
                className={`h-9 px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer border ${
                  active
                    ? "bg-[#F5B800] text-[#0B0F17] border-[#F5B800] font-bold"
                    : "border-transparent text-slate-300 hover:text-white hover:bg-[#111827] hover:border-[#1F2937]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
          <button
            id="nav-tab-casino"
            type="button"
            onClick={() => onNavigatePath("/casino")}
            className="h-9 px-3 rounded-lg text-xs font-semibold text-slate-300 hover:text-white hover:bg-[#111827] border border-transparent hover:border-[#1F2937] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            Casino
          </button>
          <button
            id="nav-tab-marketplace"
            type="button"
            onClick={() => onNavigatePath("/marketplace")}
            className="h-9 px-3 rounded-lg text-xs font-semibold text-slate-300 hover:text-white hover:bg-[#111827] border border-transparent hover:border-[#1F2937] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            AdsCT Shop
          </button>
        </nav>

        {/* RIGHT: Persistent VIP + NGN Balance + Deposit CTA + Notifications + Profile */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* VIP Gold / Premium Pill */}
          <button
            type="button"
            id="btn-header-vip"
            onClick={() => handleNavClick("vip")}
            className="hidden sm:inline-flex items-center gap-1.5 h-9 px-2.5 rounded-full bg-[#111827] hover:bg-[#161F31] border border-[#F5B800]/40 text-[11px] font-bold text-[#F5B800] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            title="Manage VIP Membership"
          >
            <Crown className="w-3.5 h-3.5 shrink-0" />
            <span>{vipLabel}</span>
          </button>

          {/* Wallet Balance Pill (truncated cleanly on 360px mobile) */}
          <button
            id="btn-header-wallet"
            type="button"
            onClick={() => onOpenWalletTab("DEPOSIT")}
            className="inline-flex items-center gap-1.5 h-10 sm:h-9 min-h-[40px] sm:min-h-0 px-2.5 sm:px-3 rounded-xl bg-[#111827] hover:bg-[#161F31] border border-[#1F2937] text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors max-w-[126px] sm:max-w-none"
            title="Wallet Balance"
          >
            <Wallet className="w-3.5 h-3.5 text-[#1A73E8] shrink-0" />
            <span className="font-mono font-bold text-white tabular-nums truncate">
              {formattedBalance}
            </span>
          </button>

          {/* Broadcast Gold Primary Deposit CTA */}
          <button
            id="btn-header-deposit"
            type="button"
            onClick={onOpenDeposit}
            className="inline-flex items-center justify-center h-10 sm:h-9 min-h-[40px] sm:min-h-0 px-3 sm:px-3.5 rounded-xl bg-[#F5B800] hover:bg-[#FFCA28] text-[#0B0F17] text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            Deposit
          </button>

          {/* Notifications (tablet/desktop inline, mobile inside drawer) */}
          <div className="hidden sm:flex items-center shrink-0">
            <NotificationCenter
              onSelectMatchId={onSelectMatchId}
              onNavigatePath={onNavigatePath}
            />
          </div>

          {/* Profile Avatar / Sign In */}
          {currentUser.role !== "Guest" ? (
            <div className="hidden md:flex items-center gap-1.5 shrink-0">
              <div
                className="w-9 h-9 rounded-full bg-[#111827] border border-[#1F2937] flex items-center justify-center text-xs font-bold text-[#F5B800] shrink-0"
                title={currentUser.name}
              >
                {currentUser.name.slice(0, 2).toUpperCase()}
              </div>
              <button
                id="btn-logout"
                type="button"
                onClick={onLogout}
                aria-label="Sign out"
                title="Sign out"
                className="hidden xl:inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[#111827] hover:bg-[#161F31] border border-[#1F2937] text-slate-400 hover:text-rose-400 cursor-pointer transition-colors"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              id="btn-login-trigger"
              type="button"
              onClick={onOpenAuth}
              className="hidden md:inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-[#111827] hover:bg-[#161F31] border border-[#1F2937] text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <User className="w-3.5 h-3.5 text-[#1A73E8]" />
              <span>Sign In</span>
            </button>
          )}
        </div>
      </header>

      {/* MOBILE / TABLET SLIDE-OUT DRAWER (Search + Full Navigation, zero admin links) */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex xl:hidden">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-10 w-[85vw] max-w-xs h-full bg-[#0B0F17] border-r border-[#1F2937] flex flex-col overflow-hidden">
            <div className="h-16 px-4 border-b border-[#1F2937] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-[#1A73E8] flex items-center justify-center">
                  <Tv className="w-4 h-4 text-white" />
                </div>
                <span className="text-lg font-extrabold font-display text-white">
                  AdS<span className="text-[#F5B800]">Live</span>Tv
                </span>
              </div>
              <button
                type="button"
                aria-label="Close menu"
                onClick={() => setDrawerOpen(false)}
                className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-xl bg-[#111827] border border-[#1F2937] flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-5">
              {/* Search inside drawer */}
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder="Search matches, music, shop..."
                  className="w-full h-11 pl-9 pr-3 rounded-xl bg-[#111827] border border-[#1F2937] text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#F5B800]"
                />
              </div>

              {/* Wallet Summary Card */}
              <div className="bg-[#111827] border border-[#1F2937] rounded-2xl p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-400">
                    Wallet Balance
                  </span>
                  <span className="text-[11px] font-bold text-[#F5B800] flex items-center gap-1">
                    <Crown className="w-3 h-3" /> {vipLabel}
                  </span>
                </div>
                <div className="text-xl font-mono font-extrabold text-white tabular-nums">
                  {formattedBalance}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      onOpenDeposit();
                    }}
                    className="h-11 rounded-xl bg-[#F5B800] text-[#0B0F17] text-xs font-extrabold cursor-pointer"
                  >
                    Deposit
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      onOpenWalletTab("WITHDRAW");
                    }}
                    className="h-11 rounded-xl bg-[#0B0F17] border border-[#1F2937] text-slate-200 text-xs font-bold cursor-pointer"
                  >
                    Cashout
                  </button>
                </div>
              </div>

              {/* Module Links */}
              <div className="space-y-1">
                <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider px-2 pb-1">
                  Broadcast &amp; Hubs
                </p>
                {PRIMARY_TABS.map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => handleNavClick(tab.id)}
                      className={`w-full h-11 px-3 rounded-xl flex items-center gap-3 text-sm font-semibold transition-colors cursor-pointer ${
                        active
                          ? "bg-[#F5B800] text-[#0B0F17] font-bold"
                          : "text-slate-200 hover:bg-[#111827]"
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    onNavigatePath("/casino");
                  }}
                  className="w-full h-11 px-3 rounded-xl flex items-center gap-3 text-sm font-semibold text-slate-200 hover:bg-[#111827] cursor-pointer"
                >
                  <Dice5 className="w-4 h-4 text-[#F5B800] shrink-0" />
                  <span>Casino Arena</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    onNavigatePath("/marketplace");
                  }}
                  className="w-full h-11 px-3 rounded-xl flex items-center gap-3 text-sm font-semibold text-slate-200 hover:bg-[#111827] cursor-pointer"
                >
                  <ShoppingBag className="w-4 h-4 text-[#1A73E8] shrink-0" />
                  <span>AdsCT Marketplace</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleNavClick("vip")}
                  className="w-full h-11 px-3 rounded-xl flex items-center gap-3 text-sm font-semibold text-slate-200 hover:bg-[#111827] cursor-pointer"
                >
                  <Crown className="w-4 h-4 text-[#F5B800] shrink-0" />
                  <span>VIP Membership</span>
                </button>
              </div>

              {/* Alerts row for mobile */}
              <div className="sm:hidden pt-1 flex items-center justify-between px-2 py-2 rounded-xl bg-[#111827] border border-[#1F2937]">
                <span className="text-xs font-semibold text-slate-300 flex items-center gap-2">
                  <Bell className="w-4 h-4 text-[#1A73E8]" /> Alerts
                </span>
                <NotificationCenter
                  onSelectMatchId={(id) => {
                    setDrawerOpen(false);
                    onSelectMatchId(id);
                  }}
                  onNavigatePath={(p) => {
                    setDrawerOpen(false);
                    onNavigatePath(p);
                  }}
                />
              </div>
            </div>

            <div className="p-4 border-t border-[#1F2937] shrink-0">
              {currentUser.role !== "Guest" ? (
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    onLogout();
                  }}
                  className="w-full h-11 rounded-xl bg-[#111827] border border-[#1F2937] text-rose-400 text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" /> Sign Out ({currentUser.name})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    onOpenAuth();
                  }}
                  className="w-full h-11 rounded-xl bg-[#1A73E8] text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <User className="w-4 h-4" /> Sign In / Register
                </button>
              )}
            </div>
          </aside>
        </div>
      )}
    </>
  );
};
