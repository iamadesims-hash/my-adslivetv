#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");

const SCAN_TARGETS = [
  "src/components/casino",
  "src/pages/CasinoLobby.tsx",
  "src/pages/admin/CasinoControlPanel.tsx",
  "src/pages/admin/CasinoCompliancePanel.tsx",
  "server/casino",
];

// Disallowed third-party provider brand strings / badge literals (trademark hardening)
const FORBIDDEN_PATTERNS = [
  { label: "Disallowed studio name (PG Soft)", regex: /\bPG\s*Soft\b/i },
  { label: "Disallowed studio token (PGSOFT)", regex: /\bPGSOFT\b/i },
  { label: "Disallowed studio name (WG Gaming)", regex: /\bWG\s*Gaming\b/i },
  { label: "Disallowed studio token (WGGAMING)", regex: /\bWGGAMING\b/i },
  { label: "Disallowed JSX badge (>PG<)", regex: />\s*["']?PG["']?\s*</ },
  { label: "Disallowed JSX badge (>WG<)", regex: />\s*["']?WG["']?\s*</ },
  { label: "Disallowed badge literal (providerBadge: 'PG')", regex: /providerBadge\s*[:=]\s*["']PG["']/i },
  { label: "Disallowed badge literal (providerBadge: 'WG')", regex: /providerBadge\s*[:=]\s*["']WG["']/i },
];

const violations = [];

function walk(relPath) {
  const full = path.join(ROOT, relPath);
  if (!fs.existsSync(full)) return;
  const stat = fs.statSync(full);
  if (stat.isDirectory()) {
    for (const entry of fs.readdirSync(full)) {
      if (entry === "data" || entry === "node_modules") continue;
      walk(path.join(relPath, entry));
    }
    return;
  }
  if (!/\.(js|mjs|ts|tsx|jsx|json)$/i.test(relPath)) return;

  const content = fs.readFileSync(full, "utf8");
  const lines = content.split(/\r?\n/);

  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx];
    for (const rule of FORBIDDEN_PATTERNS) {
      if (rule.regex.test(line)) {
        violations.push(`${relPath}:${idx + 1} — ${rule.label}`);
      }
    }
    // Enforce zero unapproved external raster/image URLs inside original SVG art
    if (
      relPath.endsWith("OriginalGameArt.tsx") &&
      /https?:\/\/(?!www\.w3\.org\/)/i.test(line)
    ) {
      violations.push(`${relPath}:${idx + 1} — External URL not allowed in OriginalGameArt.tsx`);
    }
  }
}

for (const target of SCAN_TARGETS) {
  walk(target);
}

// Validate every game in server/casino/gameConfigs.js carries contractId & jurisdictionAllowlist
const { CASINO_SLOT_GAMES } = await import(
  path.join(ROOT, "server/casino/gameConfigs.js")
);
for (const game of CASINO_SLOT_GAMES) {
  if (!game.contractId || !String(game.contractId).trim()) {
    violations.push(`server/casino/gameConfigs.js — ${game.internalId} missing contractId`);
  }
  if (!Array.isArray(game.jurisdictionAllowlist) || game.jurisdictionAllowlist.length === 0) {
    violations.push(
      `server/casino/gameConfigs.js — ${game.internalId} missing jurisdictionAllowlist`
    );
  }
  if (["PG", "WG"].includes(String(game.providerBadge || "").toUpperCase())) {
    violations.push(
      `server/casino/gameConfigs.js — ${game.internalId} uses disallowed providerBadge "${game.providerBadge}"`
    );
  }
}

if (violations.length > 0) {
  console.error("[IP Check FAILED] Trademark / asset compliance violations detected:");
  for (const v of violations) {
    console.error(`  - ${v}`);
  }
  process.exit(1);
}

console.log(
  `[IP Check PASSED] ${CASINO_SLOT_GAMES.length} AdSGamOn Casino Hub titles verified: zero disallowed provider badges, zero external raster art URLs, all contract IDs & jurisdiction allowlists present.`
);
