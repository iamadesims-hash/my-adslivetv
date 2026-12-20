import { WebSocketServer } from "ws";
import { buildLeaderboard, earningsStore } from "./store.js";

let wssInstance = null;

export function attachEarningsExpressWebSocket(server) {
  if (wssInstance) return wssInstance;
  wssInstance = new WebSocketServer({ server, path: "/ws/earnings-express" });

  wssInstance.on("connection", (ws) => {
    try {
      ws.send(
        JSON.stringify({
          type: "init",
          enabled: earningsStore.config.enabled,
          recentFeed: earningsStore.recentFeed.slice(0, 15),
          leaderboard: buildLeaderboard(10),
          totalDistributedNgn: earningsStore.totalDistributedNgn,
          totalCoinsIssued: earningsStore.totalCoinsIssued,
        })
      );
    } catch {
      // ignore send errors on closed socket
    }
  });

  return wssInstance;
}

export function broadcastEarningsEvent(payload) {
  if (!wssInstance) return;
  const serialized = JSON.stringify(payload);
  for (const client of wssInstance.clients) {
    if (client.readyState === 1) {
      try {
        client.send(serialized);
      } catch {
        // ignore broken socket
      }
    }
  }
}

export function closeEarningsExpressWebSocket() {
  if (wssInstance) {
    try {
      wssInstance.close();
    } catch {
      // ignore
    }
    wssInstance = null;
  }
}
