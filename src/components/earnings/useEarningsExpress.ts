import { useCallback, useEffect, useRef, useState } from "react";
import type { ExpressActionType, ExpressCreditResult, ExpressFeedItem } from "./types";

export interface LiveRewardToast {
  id: string;
  actionType: string;
  label: string;
  rewardNgn: number;
  rewardCoins: number;
  multiplier: number;
  createdAt: number;
}

interface UseEarningsExpressOptions {
  authToken: string | null;
  isWatching?: boolean;
  watchLabel?: string;
}

function getWsUrl(path: string): string {
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}${path}`;
}

export function useEarningsExpress({
  authToken,
  isWatching = false,
  watchLabel = "Live Stream Playback",
}: UseEarningsExpressOptions) {
  const [lastToast, setLastToast] = useState<LiveRewardToast | null>(null);
  const [recentFeed, setRecentFeed] = useState<ExpressFeedItem[]>([]);
  const [wsConnected, setWsConnected] = useState(false);
  const tokenRef = useRef<string | null>(authToken);
  tokenRef.current = authToken;
  const visitSentRef = useRef<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const pushToast = useCallback((toast: LiveRewardToast) => {
    setLastToast(toast);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setLastToast((prev) => (prev?.id === toast.id ? null : prev));
    }, 4500);
  }, []);

  const emitExpressEvent = useCallback(
    async (
      actionType: ExpressActionType,
      source = "app",
      itemId = "",
      label = "",
      dedupKey = ""
    ): Promise<ExpressCreditResult | null> => {
      const tok = tokenRef.current;
      if (!tok) return null;
      try {
        const res = await fetch("/api/earnings/event", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${tok}`,
          },
          body: JSON.stringify({ actionType, source, itemId, label, dedupKey }),
        });
        if (!res.ok) return null;
        const data: ExpressCreditResult = await res.json();
        if (data.credited && Number(data.rewardNgn || 0) > 0) {
          pushToast({
            id: data.event?.id || `local_${Date.now()}`,
            actionType: data.actionType || actionType,
            label: data.label || label || actionType,
            rewardNgn: Number(data.rewardNgn || 0),
            rewardCoins: Number(data.rewardCoins || 0),
            multiplier: Number(data.multiplier || 1),
            createdAt: Date.now(),
          });
        }
        return data;
      } catch {
        return null;
      }
    },
    [pushToast]
  );

  // Connect live WebSocket ticker for real-time reward updates
  useEffect(() => {
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let disposed = false;

    const connect = () => {
      if (disposed) return;
      try {
        ws = new WebSocket(getWsUrl("/ws/earnings-express"));
        ws.onopen = () => {
          if (!disposed) setWsConnected(true);
        };
        ws.onmessage = (evt) => {
          if (disposed) return;
          try {
            const msg = JSON.parse(evt.data);
            if (msg.type === "init" && Array.isArray(msg.recentFeed)) {
              setRecentFeed(msg.recentFeed);
            } else if (msg.type === "earning:credited" && msg.event) {
              setRecentFeed((prev) => [msg.event, ...prev].slice(0, 18));
            } else if (msg.type === "ticker:reward" && msg.item) {
              setRecentFeed((prev) => [msg.item, ...prev].slice(0, 18));
            }
          } catch {
            // ignore malformed frame
          }
        };
        ws.onclose = () => {
          if (disposed) return;
          setWsConnected(false);
          reconnectTimer = window.setTimeout(connect, 5000);
        };
        ws.onerror = () => {
          ws?.close();
        };
      } catch {
        if (!disposed) {
          reconnectTimer = window.setTimeout(connect, 6000);
        }
      }
    };

    connect();
    return () => {
      disposed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      try {
        ws?.close();
      } catch {
        // ignore close error
      }
    };
  }, []);

  // Automatic verified VISIT ping once per signed-in session per day
  useEffect(() => {
    if (!authToken) {
      visitSentRef.current = null;
      return;
    }
    const dayKey = `${new Date().toISOString().slice(0, 10)}_${authToken.slice(-8)}`;
    if (visitSentRef.current === dayKey) return;
    visitSentRef.current = dayKey;
    const timer = window.setTimeout(() => {
      emitExpressEvent("VISIT", "site_session", dayKey, "Verified Site & App Visit", `visit_${dayKey}`);
    }, 3500);
    return () => window.clearTimeout(timer);
  }, [authToken, emitExpressEvent]);

  // Automatic 60s WATCH_STREAM heartbeat while viewing live video, movies, or music
  useEffect(() => {
    if (!authToken || !isWatching) return;
    const interval = window.setInterval(() => {
      const minuteSlot = Math.floor(Date.now() / 60000);
      emitExpressEvent(
        "WATCH_STREAM",
        "stream_heartbeat",
        String(minuteSlot),
        watchLabel,
        `watch_${minuteSlot}`
      );
    }, 60000);
    return () => window.clearInterval(interval);
  }, [authToken, isWatching, watchLabel, emitExpressEvent]);

  return {
    lastToast,
    dismissToast: useCallback(() => setLastToast(null), []),
    recentFeed,
    wsConnected,
    emitExpressEvent,
    pushToast,
  };
}
