import React from "react";
import { Bell, Menu, Search } from "lucide-react";
import { BrandLogo } from "./BrandLogo";
import { navigateToPath } from "../utils/navigation";

export interface SiteHeaderProps {
  balanceNgn?: number;
  vipTier?: string;
  onOpenMenu?: () => void;
  onDepositClick?: () => void;
  onSearchClick?: () => void;
  onNotificationsClick?: () => void;
  onNavigate?: (href: string) => void;
}

const navLinks = [
  { label: "Live TV", href: "/live" },
  { label: "Sportsbook", href: "/sports" },
  { label: "Casino", href: "/casino" },
  { label: "Music", href: "/music" },
  { label: "Marketplace", href: "/marketplace" },
  { label: "Rewards", href: "/rewards" },
];

export const SiteHeader: React.FC<SiteHeaderProps> = ({
  balanceNgn = 0,
  vipTier = "VIP Gold",
  onOpenMenu,
  onDepositClick,
  onSearchClick,
  onNotificationsClick,
  onNavigate,
}) => {
  const formattedBalance = new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    minimumFractionDigits: 2,
  }).format(balanceNgn);

  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    e.preventDefault();
    if (onNavigate) {
      onNavigate(href);
    } else {
      navigateToPath(href);
    }
  };

  return (
    <header className="sticky top-0 z-40 w-full bg-[#0B0F17]/95 backdrop-blur border-b border-white/10">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-3 px-3 sm:px-5">
        {/* Left: Menu (tablet/mobile) + BrandLogo */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenMenu}
            aria-label="Open navigation menu"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-300 hover:bg-white/5 hover:text-white lg:hidden cursor-pointer"
          >
            <Menu className="h-5 w-5" />
          </button>

          {/* Mobile: compact icon + wordmark */}
          <div className="sm:hidden">
            <BrandLogo variant="horizontal" size="sm" blendOnDark />
          </div>

          {/* Tablet & Desktop: full horizontal logo */}
          <div className="hidden sm:block">
            <BrandLogo variant="horizontal" size="md" blendOnDark />
          </div>
        </div>

        {/* Center: Desktop module nav */}
        <nav aria-label="Main navigation" className="hidden xl:flex items-center gap-1">
          {navLinks.map((item) => (
            <a
              key={item.href}
              href={item.href}
              onClick={(e) => handleLinkClick(e, item.href)}
              className="rounded-lg px-3 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-white/5 hover:text-[#F5B800] whitespace-nowrap"
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Right: Search + VIP/Wallet pill + Deposit */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onSearchClick}
            aria-label="Search"
            className="hidden md:inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#111827] border border-white/10 text-slate-300 hover:text-white cursor-pointer"
          >
            <Search className="h-4 w-4" />
          </button>

          <div className="flex items-center gap-2 rounded-xl bg-[#111827] border border-white/10 px-2.5 py-1.5">
            <span className="hidden sm:inline rounded bg-[#F5B800]/15 px-1.5 py-0.5 text-[11px] font-semibold text-[#F5B800] whitespace-nowrap">
              {vipTier}
            </span>
            <span className="text-xs sm:text-sm font-bold text-white tabular-nums whitespace-nowrap">
              {formattedBalance}
            </span>
          </div>

          <button
            type="button"
            onClick={onDepositClick}
            className="rounded-xl bg-[#F5B800] px-3 sm:px-4 py-2 text-xs sm:text-sm font-bold text-[#0B0F17] transition hover:brightness-110 active:scale-[0.98] whitespace-nowrap cursor-pointer"
          >
            Deposit
          </button>

          <button
            type="button"
            onClick={onNotificationsClick}
            aria-label="Notifications"
            className="hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-300 hover:bg-white/5 hover:text-white cursor-pointer"
          >
            <Bell className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
};
