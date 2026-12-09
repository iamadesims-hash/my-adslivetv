import fs from "node:fs";
import path from "node:path";

// Load .env from /www/wwwroot/adslivetv/.env if variables aren't already in process.env
const envFile = path.resolve(process.cwd(), ".env");
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const k = trimmed.slice(0, eqIdx).trim();
    const v = trimmed.slice(eqIdx + 1).trim();
    if (!process.env[k]) process.env[k] = v;
  }
}

const tokenId = process.env.MUX_TOKEN_ID;
const tokenSecret = process.env.MUX_TOKEN_SECRET;

if (!tokenId || !tokenSecret) {
  console.error("ERROR: Missing MUX_TOKEN_ID or MUX_TOKEN_SECRET in .env");
  process.exit(1);
}

const authHeader = "Basic " + Buffer.from(`${tokenId}:${tokenSecret}`).toString("base64");

const payload = {
  playback_policy: ["public"],
  new_asset_settings: {
    playback_policy: ["public"],
  },
  latency_mode: "low",
  reconnect_window: 60,
  passthrough: "AdSLiveTv Live Broadcast",
};

const res = await fetch("https://api.mux.com/video/v1/live-streams", {
  method: "POST",
  headers: {
    Authorization: authHeader,
    "Content-Type": "application/json",
  },
  body: JSON.stringify(payload),
});

const json = await res.json();

if (!res.ok) {
  console.error("Mux API Error:", res.status, JSON.stringify(json, null, 2));
  process.exit(1);
}

const stream = json.data;
const playbackId = stream.playback_ids?.[0]?.id || "";
const hlsUrl = playbackId ? `https://stream.mux.com/${playbackId}.m3u8` : "";

console.log("\n=== MUX LIVE STREAM CREATED ===");
console.log("Live Stream ID :", stream.id);
console.log("Status         :", stream.status);
console.log("RTMP Server    : rtmps://global-live.mux.com:443/app");
console.log("RTMP Legacy    : rtmp://global-live.mux.com:5222/app");
console.log("Stream Key     :", stream.stream_key);
console.log("Playback ID    :", playbackId);
console.log("HLS URL        :", hlsUrl);
console.log("===============================\n");
