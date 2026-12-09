import React, { useEffect, useRef, useState } from "react";

export interface LiveAlertItem {
  id: string;
  category: "GOAL" | "CARD" | "KICKOFF" | "ENDED" | "NEWS" | "ODDS_WALLET";
  badge: string;
  title: string;
  detail: string;
  league?: string;
  score?: string;
  time: string;
  unread?: boolean;
}

/* AI_STUDIO_HIDE_BAR */
export const EnhancedLiveNotifications: React.FC = () => {
  /* AI_STUDIO_CLEAN_HIDE */
  return null;

  const [alerts, setAlerts] = useState<LiveAlertItem[]>([
    {
      id: "init-news-1",
      category: "NEWS",
      badge: "📰 BREAKING NEWS",
      title: "Champions League & Europa League Live Multi-Feed Active",
      detail: "Real-time goal alerts, red/yellow card tracking, and instant Cut-1 auto-settlement enabled.",
      league: "UEFA / Global",
      time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      unread: true,
    },
    {
      id: "init-odds-1",
      category: "ODDS_WALLET",
      badge: "🔥 ODDS & WALLET",
      title: "350% Multi-Bet Acca Boost + Paystack/Flutterwave Instant Webhooks Live",
      detail: "Qualifying 3+ selections earn up to 350% bonus; VIP 4K passes unlock zero-fee payouts.",
      league: "AdSGamOn",
      time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      unread: false,
    },
  ]);

  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);
  const [activeFilter, setActiveFilter] = useState<string>("ALL");
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [bannerAlert, setBannerAlert] = useState<LiveAlertItem | null>(null);
  const prevSnapshotRef = useRef<Record<string, any>>({});

  const playStadiumChime = () => {
    if (!soundEnabled) return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(660, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(990, ctx.currentTime + 0.16);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.26);
    } catch {}
  };

  const pushAlert = (item: LiveAlertItem) => {
    setAlerts((prev) => [item, ...prev].slice(0, 60));
    setBannerAlert(item);
    playStadiumChime();
    if ("Notification" in window && Notification.permission === "granted") {
      try {
        new Notification(`${item.badge} — ${item.title}`, { body: item.detail });
      } catch {}
    }
  };

  useEffect(() => {
    let mounted = true;

    const pollLiveEvents = async () => {
      try {
        const res = await fetch("/api/adsgamon/markets");
        const data = await res.json();
        if (!mounted || !data.ok || !Array.isArray(data.events)) return;

        const nowTime = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
        const prevMap = prevSnapshotRef.current;
        const isFirstRun = Object.keys(prevMap).length === 0;

        for (const ev of data.events) {
          const id = String(ev.id);
          const prev = prevMap[id];
          const curStatus = String(ev.status || "").toUpperCase();
          const curHome = Number(ev.homeScore ?? 0);
          const curAway = Number(ev.awayScore ?? 0);

          if (isFirstRun) {
            if (curStatus === "LIVE") {
              setAlerts((old) =>
                old.length >= 8 || old.some((a) => a.id === `seed-${id}`)
                  ? old
                  : [
                      {
                        id: `seed-${id}`,
                        category: "KICKOFF" as const,
                        badge: "🔴 IN-PLAY LIVE",
                        title: `${ev.homeTeam} ${curHome} - ${curAway} ${ev.awayTeam}`,
                        detail: `${ev.league} • ${ev.minute || "Live Action"} — Live odds & instant cashout open.`,
                        league: ev.league,
                        score: `${curHome}-${curAway}`,
                        time: nowTime,
                        unread: false,
                      },
                      ...old,
                    ].slice(0, 60)
              );
            }
          } else if (prev) {
            if (curHome > prev.homeScore || curAway > prev.awayScore) {
              const scorerSide = curHome > prev.homeScore ? ev.homeTeam : ev.awayTeam;
              pushAlert({
                id: `goal-${id}-${curHome}-${curAway}-${Date.now()}`,
                category: "GOAL",
                badge: "⚽ GOAL ALERT!",
                title: `GOAL! ${scorerSide} scores (${ev.homeTeam} ${curHome} - ${curAway} ${ev.awayTeam})`,
                detail: `${ev.league} • ${ev.minute || "LIVE"} — Live markets updated!`,
                league: ev.league,
                score: `${curHome}-${curAway}`,
                time: nowTime,
                unread: true,
              });
            }

            if (prev.status !== "LIVE" && curStatus === "LIVE") {
              pushAlert({
                id: `ko-${id}-${Date.now()}`,
                category: "KICKOFF" as const,
                badge: "📣 MATCH KICK-OFF",
                title: `Kick-Off: ${ev.homeTeam} vs ${ev.awayTeam}`,
                detail: `${ev.league} has just kicked off! Watch live & place In-Play bets.`,
                league: ev.league,
                score: `${curHome}-${curAway}`,
                time: nowTime,
                unread: true,
              });
            }

            if (prev.status !== "FT" && (curStatus === "FT" || curStatus === "FINAL" || curStatus === "FINISHED")) {
              pushAlert({
                id: `ft-${id}-${Date.now()}`,
                category: "ENDED",
                badge: "🏁 MATCH ENDED (FT)",
                title: `Full Time: ${ev.homeTeam} ${curHome} - ${curAway} ${ev.awayTeam}`,
                detail: `${ev.league} concluded. Auto-settlement engine verifying winning slips.`,
                league: ev.league,
                score: `${curHome}-${curAway}`,
                time: nowTime,
                unread: true,
              });
            }

            if (curStatus === "LIVE" && ev.minute && String(ev.minute).includes("45") && !prev.htAlerted) {
              ev._htAlerted = true;
              pushAlert({
                id: `card-${id}-${Date.now()}`,
                category: "CARD",
                badge: "🟨 CARD & HT REPORT",
                title: `Half-Time & Booking Report: ${ev.homeTeam} vs ${ev.awayTeam}`,
                detail: `${ev.league} (${ev.minute}) — Tactical card & corner markets open for 2nd Half.`,
                league: ev.league,
                score: `${curHome}-${curAway}`,
                time: nowTime,
                unread: true,
              });
            }
          }

          prevMap[id] = {
            status: curStatus,
            homeScore: curHome,
            awayScore: curAway,
            htAlerted: prev?.htAlerted || ev._htAlerted || false,
          };
        }
      } catch {}
    };

    pollLiveEvents();
    const timer = setInterval(pollLiveEvents, 18000);
    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, [soundEnabled]);

  const requestPushPermission = async () => {
    if ("Notification" in window && Notification.permission !== "granted") {
      await Notification.requestPermission();
    }
    setSoundEnabled((s) => !s);
  };

  const unreadCount = alerts.filter((a) => a.unread).length;
  const filteredAlerts =
    activeFilter === "ALL" ? alerts : alerts.filter((a) => a.category === activeFilter);
  const latest = bannerAlert || alerts[0];

  return (
    <div className="w-full bg-gradient-to-r from-[#091229] via-[#101D3D] to-[#091229] border-b border-yellow-400/35 text-xs text-white relative z-40">
      <div className="px-3 py-1.5 flex items-center justify-between gap-2">
        <button
          onClick={() => {
            setDrawerOpen((o) => !o);
            setAlerts((prev) => prev.map((a) => ({ ...a, unread: false })));
          }}
          className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
        >
          <span className="shrink-0 px-2 py-0.5 rounded-full bg-yellow-400 text-[#0A1128] font-black text-[10px] flex items-center gap-1">
            🔔 LIVE ALERTS
            {unreadCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-red-600 text-white text-[9px]">{unreadCount}</span>
            )}
          </span>
          {latest && (
            <div className="truncate flex items-center gap-1.5">
              <span className="font-black text-emerald-300 shrink-0">{latest.badge}</span>
              <span className="text-slate-100 font-semibold truncate">{latest.title}</span>
            </div>
          )}
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={requestPushPermission}
            className={`px-2 py-1 rounded-full text-[10px] font-black cursor-pointer ${
              soundEnabled
                ? "bg-emerald-500/20 border border-emerald-400/40 text-emerald-300"
                : "bg-white/10 text-slate-400"
            }`}
          >
            {soundEnabled ? "🔊 Chime ON" : "🔇 Muted"}
          </button>
          <button
            onClick={() => {
              setDrawerOpen((o) => !o);
              setAlerts((prev) => prev.map((a) => ({ ...a, unread: false })));
            }}
            className="px-2.5 py-1 rounded-full bg-yellow-400/20 border border-yellow-400/40 text-yellow-300 font-black text-[10px] cursor-pointer"
          >
            {drawerOpen ? "▲ Hide Feed" : "▼ All Events"}
          </button>
        </div>
      </div>

      {drawerOpen && (
        <div className="p-3 bg-[#070D1F] border-t border-yellow-400/30 space-y-2.5 shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: "ALL", label: "⚡ All Alerts" },
                { id: "GOAL", label: "⚽ Goals" },
                { id: "CARD", label: "🟨 Cards & VAR" },
                { id: "KICKOFF", label: "📣 Kick-Offs" },
                { id: "ENDED", label: "🏁 Match Ended (FT)" },
                { id: "NEWS", label: "📰 Breaking News" },
                { id: "ODDS_WALLET", label: "💰 Odds & Wallet" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-black cursor-pointer ${
                    activeFilter === tab.id
                      ? "bg-yellow-400 text-[#0A1128]"
                      : "bg-[#0B132B] border border-white/10 text-slate-300"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <button
              onClick={() => setAlerts([])}
              className="text-[11px] text-slate-400 hover:text-white underline cursor-pointer"
            >
              Clear Feed
            </button>
          </div>

          <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
            {filteredAlerts.length === 0 ? (
              <div className="p-4 text-center text-slate-400">
                No notifications in this category yet. Live match updates stream automatically.
              </div>
            ) : (
              filteredAlerts.map((item) => (
                <div
                  key={item.id}
                  className="p-2.5 rounded-xl bg-[#0B132B] border border-white/10 flex items-start justify-between gap-2"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded bg-yellow-400/20 text-yellow-300 font-black text-[10px]">
                        {item.badge}
                      </span>
                      {item.league && (
                        <span className="text-[10px] font-bold text-blue-300">{item.league}</span>
                      )}
                      <span className="text-[10px] text-slate-400">• {item.time}</span>
                    </div>
                    <div className="font-black text-white text-xs">{item.title}</div>
                    <div className="text-[11px] text-slate-300">{item.detail}</div>
                  </div>
                  {item.score && (
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 font-mono font-black">
                      {item.score}
                    </span>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};

