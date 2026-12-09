import React, { useEffect, useState } from "react";

export const UnifiedAppNavigator: React.FC = () => {
  /* AI_STUDIO_CLEAN_HIDE */
  return null;

  const [navHistory, setNavHistory] = useState<string[]>(["📺 AdSLiveTV Home"]);
  const [currentIndex, setCurrentIndex] = useState<number>(0);

  const dispatchSectionJump = (sectionId: string, label: string) => {
    window.dispatchEvent(new CustomEvent("adslivetv:navigate", { detail: { section: sectionId, label } }));
    setNavHistory((prev) => {
      const sliced = prev.slice(0, currentIndex + 1);
      if (sliced[sliced.length - 1] === label) return sliced;
      const next = [...sliced, label];
      setCurrentIndex(next.length - 1);
      return next;
    });
  };

  useEffect(() => {
    const onSectionChange = (e: Event) => {
      const custom = e as CustomEvent<{ label?: string }>;
      const label = custom.detail?.label;
      if (!label) return;
      setNavHistory((prev) => {
        if (prev[prev.length - 1] === label) return prev;
        const next = [...prev, label];
        setCurrentIndex(next.length - 1);
        return next;
      });
    };
    window.addEventListener("adslivetv:section-changed", onSectionChange);
    return () => window.removeEventListener("adslivetv:section-changed", onSectionChange);
  }, []);

  const handleGoBack = () => {
    if (currentIndex > 0) {
      const prevIdx = currentIndex - 1;
      const targetLabel = navHistory[prevIdx];
      setCurrentIndex(prevIdx);
      const map: Record<string, string> = {
        "📺 AdSLiveTV Home": "SPORTSBOOK",
        "⚽ Sportsbook": "SPORTSBOOK",
        "🏷️ Coupon Seals": "MARKETPLACE",
        "💬 VIP Forums": "FORUMS",
        "🎟️ My Bets": "MY_BETS",
        "💳 Wallet & KYC": "WALLET",
        "🚀 Instant Crash": "INSTANT",
        "🏢 Agency": "AGENCY",
      };
      const sec = map[targetLabel] || "SPORTSBOOK";
      window.dispatchEvent(new CustomEvent("adslivetv:navigate", { detail: { section: sec, label: targetLabel, fromHistory: true } }));
      if (targetLabel === "📺 AdSLiveTV Home") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    } else if (window.history.length > 1) {
      window.history.back();
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleGoForward = () => {
    if (currentIndex < navHistory.length - 1) {
      const nextIdx = currentIndex + 1;
      const targetLabel = navHistory[nextIdx];
      setCurrentIndex(nextIdx);
      const map: Record<string, string> = {
        "📺 AdSLiveTV Home": "SPORTSBOOK",
        "⚽ Sportsbook": "SPORTSBOOK",
        "🏷️ Coupon Seals": "MARKETPLACE",
        "💬 VIP Forums": "FORUMS",
        "🎟️ My Bets": "MY_BETS",
        "💳 Wallet & KYC": "WALLET",
        "🚀 Instant Crash": "INSTANT",
        "🏢 Agency": "AGENCY",
      };
      const sec = map[targetLabel] || "SPORTSBOOK";
      window.dispatchEvent(new CustomEvent("adslivetv:navigate", { detail: { section: sec, label: targetLabel, fromHistory: true } }));
    } else {
      window.history.forward();
    }
  };

  return (
    <div className="w-full px-3 py-1.5 bg-[#060B19] border-b border-white/10 text-xs text-white flex flex-wrap items-center justify-between gap-2 sticky top-0 z-30">
      <div className="flex items-center gap-1.5">
        <button
          onClick={handleGoBack}
          className="px-3 py-1 rounded-full bg-white/10 hover:bg-yellow-400 hover:text-[#0A1128] text-white font-black flex items-center gap-1 cursor-pointer transition"
        >
          ⬅️ Back
        </button>
        <button
          onClick={handleGoForward}
          disabled={currentIndex >= navHistory.length - 1}
          className="px-2.5 py-1 rounded-full bg-white/5 disabled:opacity-40 text-slate-300 font-bold cursor-pointer"
        >
          ➡️
        </button>
        <button
          onClick={() => {
            dispatchSectionJump("SPORTSBOOK", "📺 AdSLiveTV Home");
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          className="px-2.5 py-1 rounded-full bg-blue-600/30 border border-blue-400/40 text-blue-200 font-black cursor-pointer"
        >
          🏠 Home
        </button>
        <span className="hidden sm:inline text-[11px] text-slate-400 truncate max-w-[180px]">
          • {navHistory[currentIndex] || "📺 AdSLiveTV Home"}
        </span>
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto">
        {[
          { id: "SPORTSBOOK", label: "⚽ Sportsbook" },
          { id: "MY_BETS", label: "🎟️ My Bets" },
          { id: "WALLET", label: "💳 Wallet & KYC" },
          { id: "MARKETPLACE", label: "🏷️ Coupon Seals" },
          { id: "FORUMS", label: "💬 VIP Forums" },
        ].map((item) => (
          <button
            key={item.id}
            onClick={() => {
              dispatchSectionJump(item.id, item.label);
              const el = document.getElementById("adsgamon-hub-anchor");
              if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
            className="px-2.5 py-1 rounded-full bg-[#0B132B] hover:bg-yellow-400 hover:text-[#0A1128] border border-white/10 text-[11px] font-bold whitespace-nowrap cursor-pointer"
          >
            {item.label}
          </button>
        ))}
      </div>
    </div>
  );
};
