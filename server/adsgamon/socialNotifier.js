import crypto from "crypto";
import { adsgamonStore, pushNotification } from "./store.js";

function isSafeWebhookUrl(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl || "").trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host === "0.0.0.0" ||
      host.endsWith(".local") ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      host.startsWith("169.254.") ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

async function postJsonWebhook(channel, rawUrl, payload) {
  const safeUrl = isSafeWebhookUrl(rawUrl);
  if (!safeUrl) {
    return { channel, status: "SKIPPED_UNCONFIGURED", detail: "Webhook URL not set or restricted" };
  }
  try {
    const res = await fetch(safeUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(4000),
    });
    return {
      channel,
      status: res.ok ? "SENT" : "HTTP_ERROR",
      detail: `HTTP ${res.status}`,
    };
  } catch (err) {
    return {
      channel,
      status: "FAILED",
      detail: err?.message || "Network timeout",
    };
  }
}

export async function dispatchSocialAlerts({
  eventType,
  title,
  message,
  category = "DEAL",
  metadata = {},
}) {
  // 1. Always publish to in-app live Notification Center
  pushNotification({
    category,
    title,
    message,
    severity: eventType.includes("REJECT") ? "warning" : "info",
    metadata,
  });

  const g = adsgamonStore.gatewayConfig || {};
  const textSummary = `🔔 [${eventType}] ${title}\n${message}`;
  const jobs = [];

  // Telegram Bot API
  if (g.TELEGRAM_BOT_TOKEN && g.TELEGRAM_CHAT_ID) {
    const tgUrl = `https://api.telegram.org/bot${encodeURIComponent(g.TELEGRAM_BOT_TOKEN)}/sendMessage`;
    jobs.push(
      postJsonWebhook("Telegram Bot", tgUrl, {
        chat_id: g.TELEGRAM_CHAT_ID,
        text: textSummary,
        disable_web_page_preview: true,
      })
    );
  } else {
    jobs.push(Promise.resolve({ channel: "Telegram Bot", status: "SKIPPED_UNCONFIGURED", detail: "Missing bot token or chat ID" }));
  }

  // WhatsApp, XSpace, TikTok, Facebook, Instagram webhook relays
  const webhookChannels = [
    ["WhatsApp", g.WHATSAPP_WEBHOOK_URL],
    ["XSpace", g.XSPACE_WEBHOOK_URL],
    ["TikTok", g.TIKTOK_WEBHOOK_URL],
    ["Facebook", g.FACEBOOK_WEBHOOK_URL],
    ["Instagram", g.INSTAGRAM_WEBHOOK_URL],
  ];

  for (const [channel, url] of webhookChannels) {
    jobs.push(
      postJsonWebhook(channel, url, {
        platform: "AdSLiveTv & AdSGamOn",
        eventType,
        title,
        message,
        metadata,
        timestamp: new Date().toISOString(),
      })
    );
  }

  const results = await Promise.all(jobs);
  const entry = {
    id: `soc_${crypto.randomBytes(4).toString("hex")}`,
    eventType,
    title,
    message,
    channels: results,
    results,
    createdAt: new Date().toISOString(),
  };

  adsgamonStore.socialDispatchLogs.unshift(entry);
  if (adsgamonStore.socialDispatchLogs.length > 60) {
    adsgamonStore.socialDispatchLogs = adsgamonStore.socialDispatchLogs.slice(0, 60);
  }
  return entry;
}
