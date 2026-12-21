import React from "react";
import { Dice5, Headphones, Home, Trophy, Wallet } from "lucide-react";
import type { AppTab } from "./types";

interface MobileBottomNavProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  onOpenCasino: () => void;
  onOpenWallet: () => void;
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  activeTab,
  onSelectTab,
  onOpenCasino,
  onOpenWallet,
}) => {
  const items = [
    {
      id: "home",
      label: "Home",
      icon: Home,
      active: activeTab === "stream" || activeTab === "scores",
      onClick: () => onSelectTab("stream"),
    },
    {
      id: "sports",
      label: "Sports",
      icon: Trophy,
      active: activeTab === "partners",
      onClick: () => onSelectTab("partners"),
    },
    {
      id: "casino",
      label: "Casino",
      icon: Dice5,
      active: false,
      onClick: onOpenCasino,
    },
    {
      id: "music",
      label: "Music",
      icon: Headphones,
      active: activeTab === "schedules",
      onClick: () => onSelectTab("schedules"),
    },
    {
      id: "wallet",
      label: "Wallet",
      icon: Wallet,
      active: false,
      onClick: onOpenWallet,
    },
  ];

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#0B0F17]/95 backdrop-blur-md border-t border-[#1F2937] pb-safe"
    >
      <div className="grid grid-cols-5 h-16 px-1">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              id={`mob-bottom-${item.id}`}
              onClick={item.onClick}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-1 rounded-xl transition-colors cursor-pointer ${
                item.active
                  ? "text-[#F5B800]"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Icon className="w-5 h-5 shrink-0" />
              <span className="text-[11px] font-semibold leading-none whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
