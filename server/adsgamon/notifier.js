import crypto from "crypto";

export async function dispatchMultiChannelAlert(store, persistState, eventType, title, details, payload = {}) {
  const channels = store.socialChannels || {};
  const timestamp = new Date().toISOString();
  const formattedText = `⚡ [AdSGamOn ${eventType}] ${title}\n${details}\n🕒 ${timestamp}`;

  const results = [];

  for (const [key, cfg] of Object.entries(channels)) {
    if (!cfg || !cfg.enabled) continue;

    const entry = {
      id: `NTF-${crypto.randomBytes(3).toString("hex").toUpperCase()}`,
      channel: key,
      label: cfg.label || key,
      eventType,
      title,
      details,
      status: "QUEUED",
      httpStatus: null,
      createdAt: timestamp,
    };

    try {
      // Native Telegram Bot API support when botToken + chatId are configured
      if (key === "TELEGRAM" && cfg.botToken && cfg.chatId) {
        const tgUrl = `https://api.telegram.org/bot${cfg.botToken.trim()}/sendMessage`;
        const resp = await fetch(tgUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: cfg.chatId.trim(),
            text: formattedText,
            parse_mode: "HTML",
          }),
        });
        entry.httpStatus = resp.status;
        entry.status = resp.ok ? "DELIVERED" : `HTTP_${resp.status}`;
      } else if (cfg.webhookUrl && /^https?:\/\//i.test(cfg.webhookUrl.trim())) {
        // Universal JSON Webhook for X/Twitter Space, TikTok, WhatsApp Business/Cloud, Facebook Graph/Webhook, Instagram Graph/Webhook, or Make/Zapier/n8n
        const headers = { "Content-Type": "application/json" };
        if (cfg.secretToken) {
          headers["Authorization"] = `Bearer ${cfg.secretToken.trim()}`;
          headers["X-AdSGamOn-Signature"] = crypto
            .createHmac("sha256", cfg.secretToken.trim())
            .update(JSON.stringify({ eventType, title, details, timestamp }))
            .digest("hex");
        }
        const resp = await fetch(cfg.webhookUrl.trim(), {
          method: "POST",
          headers,
          body: JSON.stringify({
            platform: key,
            channelHandle: cfg.handle || "",
            eventType,
            title,
            details,
            text: formattedText,
            payload,
            timestamp,
          }),
        });
        entry.httpStatus = resp.status;
        entry.status = resp.ok ? "DELIVERED" : `HTTP_${resp.status}`;
      } else {
        // Recorded in live dispatch feed ready for webhook URL binding
        entry.status = "LOGGED_READY";
      }
    } catch (err) {
      entry.status = `ERROR: ${err.message}`;
    }

    store.notificationLogs.unshift(entry);
    results.push(entry);
  }

  if (store.notificationLogs.length > 200) {
    store.notificationLogs = store.notificationLogs.slice(0, 200);
  }
  persistState();
  return results;
}
