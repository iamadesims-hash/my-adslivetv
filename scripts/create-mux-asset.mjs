import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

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
const inputUrl = process.argv[2] || "https://storage.googleapis.com/muxdemofiles/mux-video-intro.mp4";

if (!tokenId || !tokenSecret) {
  console.error("ERROR: Missing MUX_TOKEN_ID or MUX_TOKEN_SECRET in .env");
  process.exit(1);
}

const authHeader = "Basic " + Buffer.from(`${tokenId}:${tokenSecret}`).toString("base64");

const res = await fetch("https://api.mux.com/video/v1/assets", {
  method: "POST",
  headers: {
    Authorization: authHeader,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    input: [{ url: inputUrl }],
    playback_policy: ["public"],
    passthrough: "AdSLiveTv Broadcast Asset",
  }),
});

const json = await res.json();
if (!res.ok) {
  console.error("Mux Asset API Error:", res.status, JSON.stringify(json, null, 2));
  process.exit(1);
}

const asset = json.data;
const playbackId = asset.playback_ids?.[0]?.id || "";
const hlsUrl = `https://stream.mux.com/${playbackId}.m3u8`;

console.log("\n=== MUX VIDEO ASSET CREATED ===");
console.log("Asset ID    :", asset.id);
console.log("Status      :", asset.status);
console.log("Playback ID :", playbackId);
console.log("HLS URL     :", hlsUrl);
console.log("===============================\n");

if (playbackId && process.argv.includes("--apply")) {
  let envContent = fs.existsSync(envFile) ? fs.readFileSync(envFile, "utf8") : "";
  for (const key of ["MUX_PLAYBACK_ID", "VITE_MUX_PLAYBACK_ID"]) {
    const re = new RegExp(`^${key}=.*$`, "m");
    envContent = re.test(envContent)
      ? envContent.replace(re, `${key}=${playbackId}`)
      : envContent.trimEnd() + `\n${key}=${playbackId}\n`;
  }
  fs.writeFileSync(envFile, envContent, { mode: 0o600 });
  execSync("npx vite build --mode production && pm2 restart adslivetv --update-env && pm2 save --force", {
    stdio: "inherit",
  });
}
