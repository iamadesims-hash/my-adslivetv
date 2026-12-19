import { WebSocketServer } from "ws";
import { casinoHubStore, schedulePersistCasinoHub } from "./store.js";

let hubWss = null;
let jackpotTickTimer = null;

function broadcastJson(event, payload) {
  if (!hubWss) return;
  const message = JSON.stringify({ event, data: payload, ts: Date.now() });
  for (const client of hubWss.clients) {
    if (client.readyState === 1) {
      try {
        client.send(message);
      } catch {
        // Ignore broken client socket
      }
    }
  }
}

export function broadcastJackpotUpdate() {
  broadcastJson("jackpot:update", {
    currentAmount: Number(casinoHubStore.jackpot.currentAmount.toFixed(2)),
    currency: casinoHubStore.jackpot.currency,
    contributionPct: casinoHubStore.jackpot.contributionPct,
    lastWinnerName: casinoHubStore.jackpot.lastWinnerName,
    lastWinnerAmount: casinoHubStore.jackpot.lastWinnerAmount,
    updatedAt: casinoHubStore.jackpot.updatedAt,
  });
}

export function broadcastTickerWin(entry) {
  broadcastJson("ticker:win", entry);
}

export function broadcastGameStatus(internalId, patch) {
  broadcastJson("game:status", { internalId, ...patch });
}

export function attachCasinoHubWebSocket(server) {
  if (hubWss) return hubWss;
  hubWss = new WebSocketServer({ server, path: "/ws/casino-hub" });

  hubWss.on("connection", (ws) => {
    try {
      ws.send(
        JSON.stringify({
          event: "init",
          data: {
            jackpot: casinoHubStore.jackpot,
            bigWinTicker: casinoHubStore.bigWinTicker.slice(0, 12),
            marqueeText: casinoHubStore.marqueeText,
            globalBrandMode: casinoHubStore.globalBrandMode,
          },
          ts: Date.now(),
        })
      );
    } catch {
      // Ignore send error
    }

    ws.on("message", (raw) => {
      try {
        const msg = JSON.parse(String(raw));
        if (msg?.type === "PING") {
          ws.send(JSON.stringify({ event: "pong", ts: Date.now() }));
        }
      } catch {
        // Ignore malformed client message
      }
    });
  });

  // Gentle live progressive jackpot accrual ticker (server-authoritative)
  if (!jackpotTickTimer) {
    jackpotTickTimer = setInterval(() => {
      const increment = Number((Math.random() * 1450 + 350).toFixed(2));
      casinoHubStore.jackpot.currentAmount = Number(
        (casinoHubStore.jackpot.currentAmount + increment).toFixed(2)
      );
      casinoHubStore.jackpot.updatedAt = new Date().toISOString();
      schedulePersistCasinoHub();
      broadcastJackpotUpdate();
    }, 3500);
  }

  return hubWss;
}

export function closeCasinoHubWebSocket() {
  if (jackpotTickTimer) {
    clearInterval(jackpotTickTimer);
    jackpotTickTimer = null;
  }
  try {
    hubWss?.close();
  } catch {
    // Ignore close error
  }
  hubWss = null;
}
