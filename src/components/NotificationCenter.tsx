import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bell,
  X,
  Trophy,
  AlertTriangle,
  Newspaper,
  Wallet,
  Radio,
  Flag,
  Sparkles,
  CheckCheck,
} from "lucide-react";
import { AppNotificationItem } from "./adsgamon/types";

interface NotificationCenterProps {
  onSelectMatchId?: (matchId: string) => void;
  onNavigatePath?: (path: string) => void;
  compact?: boolean;
}

const FILTER_TABS = [
  { id: "ALL", label: "All" },
  { id: "GOAL", label: "Goals" },
  { id: "CARD", label: "Cards" },
  { id: "MATCH_START", label: "Kick-Off" },
  { id: "MATCH_END", label: "Full-Time" },
  { id: "NEWS", label: "News" },
  { id: "WALLET", label: "Wallet & Deals" },
];

export const NotificationCenter: React.FC<NotificationCenterProps> = ({
  onSelectMatchId,
  onNavigatePath,
  compact = false,
}) => {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AppNotificationItem[]>([]);
  const [filter, setFilter] = useState<string>("ALL");
  const [unreadCount, setUnreadCount] = useState(0);
  const [liveToast, setLiveToast] = useState<AppNotificationItem | null>(null);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const firstLoadRef = useRef(true);

  const fetchNotifications = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications/feed");
      if (!res.ok) return;
      const json = await res.json();
      const list: AppNotificationItem[] = Array.isArray(json.notifications) ? json.notifications : [];
      setItems(list);

      if (firstLoadRef.current) {
        list.forEach((n) => seenIdsRef.current.add(n.id));
        setUnreadCount(Math.min(list.length, 4));
        firstLoadRef.current = false;
        return;
      }

      const fresh = list.filter((n) => !seenIdsRef.current.has(n.id));
      if (fresh.length > 0) {
        fresh.forEach((n) => seenIdsRef.current.add(n.id));
        setUnreadCount((c) => c + fresh.length);
        setLiveToast(fresh[0]);
        setTimeout(() => {
          setLiveToast((prev) => (prev?.id === fresh[0].id ? null : prev));
        }, 6000);
      }
    } catch {
      // silent background polling
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
    const timer = setInterval(fetchNotifications, 9000);
    return () => clearInterval(timer);
  }, [fetchNotifications]);

  const filteredItems = useMemo(() => {
    if (filter === "ALL") return items;
    if (filter === "WALLET") {
      return items.filter((i) => ["WALLET", "PAYOUT", "DEAL", "KYC", "AGENCY"].includes(i.category));
    }
    return items.filter((i) => i.category === filter);
  }, [items, filter]);

  const renderIcon = (cat: string) => {
    switch (cat) {
      case "GOAL":
        return <Trophy className="w-4 h-4 text-emerald-400" />;
      case "CARD":
        return <AlertTriangle className="w-4 h-4 text-yellow-400" />;
      case "MATCH_START":
        return <Radio className="w-4 h-4 text-blue-400" />;
      case "MATCH_END":
        return <Flag className="w-4 h-4 text-emerald-300" />;
      case "NEWS":
        return <Newspaper className="w-4 h-4 text-sky-400" />;
      case "WALLET":
      case "PAYOUT":
      case "DEAL":
        return <Wallet className="w-4 h-4 text-yellow-400" />;
      default:
        return <Sparkles className="w-4 h-4 text-indigo-400" />;
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        id="btn-notification-center"
        onClick={() => {
          setOpen((v) => !v);
          setUnreadCount(0);
        }}
        className={`relative rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 text-slate-200 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
          compact ? "px-2.5 py-1.5 text-xs" : "px-3 py-1.5 text-xs font-semibold"
        }`}
        aria-label="Open Live Notifications"
      >
        <Bell className="w-4 h-4 text-yellow-400" />
        {!compact && <span className="hidden md:inline">Live Alerts</span>}
        {unreadCount > 0 && (
          <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-mono font-black flex items-center justify-center">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {/* INSTANT POP-IN TOAST FOR BRAND-NEW GOALS / CARDS / KICK-OFF / FULL-TIME */}
      {liveToast && !open && (
        <div
          onClick={() => {
            if (liveToast.matchId && onSelectMatchId) onSelectMatchId(liveToast.matchId);
            setLiveToast(null);
          }}
          className="fixed bottom-5 left-4 z-[85] max-w-sm bg-[#0F172A] border border-yellow-400/50 rounded-xl p-3.5 shadow-2xl flex items-start gap-3 cursor-pointer"
        >
          <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
            {renderIcon(liveToast.category)}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-mono font-bold uppercase text-yellow-400">
                {liveToast.category.replace("_", " ")}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setLiveToast(null);
                }}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-xs font-bold text-white truncate">{liveToast.title}</p>
            <p className="text-[11px] text-slate-300 line-clamp-2 mt-0.5">{liveToast.message}</p>
          </div>
        </div>
      )}

      {/* NOTIFICATION DRAWER */}
      {open && (
        <div className="fixed sm:absolute right-2 sm:right-0 top-16 sm:top-11 z-[80] w-[calc(100vw-1rem)] sm:w-[400px] bg-[#0A1128] border border-yellow-400/30 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[75vh]">
          <div className="bg-[#0F172A] px-4 py-3 border-b border-white/10 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-yellow-400" />
              <span className="text-xs font-black text-white">Live Match &amp; Platform Alerts</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setUnreadCount(0)}
                className="text-[11px] text-emerald-400 hover:text-emerald-300 flex items-center gap-1"
              >
                <CheckCheck className="w-3.5 h-3.5" /> Clear
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex overflow-x-auto gap-1 px-3 py-2 bg-[#0F172A]/60 border-b border-white/10 shrink-0">
            {FILTER_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilter(t.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors ${
                  filter === t.id
                    ? "bg-yellow-400 text-[#0A1128]"
                    : "bg-white/5 text-slate-300 hover:bg-white/10"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="overflow-y-auto divide-y divide-white/5 flex-1">
            {filteredItems.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                No notifications in this category yet.
              </div>
            ) : (
              filteredItems.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    if (n.matchId && onSelectMatchId) {
                      onSelectMatchId(n.matchId);
                      setOpen(false);
                    } else if (["DEAL", "AGENCY"].includes(n.category) && onNavigatePath) {
                      onNavigatePath("/marketplace");
                      setOpen(false);
                    }
                  }}
                  className="w-full text-left px-4 py-3 hover:bg-white/5 transition-colors flex items-start gap-3"
                >
                  <div className="w-8 h-8 rounded-lg bg-[#0F172A] border border-white/10 flex items-center justify-center shrink-0 mt-0.5">
                    {renderIcon(n.category)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-mono font-bold text-yellow-400 uppercase">
                        {n.category.replace("_", " ")}
                      </span>
                      <span className="text-[10px] font-mono text-slate-500 tabular-nums">
                        {new Date(n.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-white mt-0.5">{n.title}</p>
                    <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">{n.message}</p>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};
