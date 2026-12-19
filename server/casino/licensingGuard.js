/**
 * Backend Licensing, Jurisdiction & RGS Entitlement Guard.
 * Enforces that real-money wagers ("REAL") execute only on games that are:
 *  - Active (not kill-switched),
 *  - Backed by ORIGINAL provably-fair RNG audit metadata, OR
 *  - Backed by an active, non-expired LICENSED_RGS contract with allowed jurisdiction.
 * Demo/Fun-Play ("DEMO") runs isolated without touching real wallet balances.
 */
export function evaluateGameLicense({
  gameConfig,
  licenseRecord,
  mode = "DEMO",
  countryCode = "NG",
  globalBrandMode = "ORIGINAL",
  enforcement = process.env.CASINO_LICENSE_ENFORCEMENT || "strict",
}) {
  if (!gameConfig) {
    return { allowed: false, code: "GAME_NOT_FOUND", reason: "Game does not exist." };
  }

  const effectiveActive =
    gameConfig.isActive !== false &&
    licenseRecord?.isActive !== false &&
    licenseRecord?.killSwitch !== true;

  if (!effectiveActive) {
    return {
      allowed: false,
      code: "GAME_DISABLED",
      reason: `${gameConfig.displayTitle} is temporarily paused by studio administrators.`,
    };
  }

  // Demo mode stays isolated from real-money ledger
  if (String(mode).toUpperCase() === "DEMO") {
    return {
      allowed: true,
      mode: "DEMO",
      licensingMode: licenseRecord?.licensingMode || gameConfig.licensingMode || "ORIGINAL",
      studioBrand:
        globalBrandMode === "LICENSED_RGS"
          ? licenseRecord?.aggregatorCode || "Licensed RGS Partner"
          : gameConfig.studioBrand || "AdSGamOn Originals",
    };
  }

  const licensingMode = String(
    licenseRecord?.licensingMode || gameConfig.licensingMode || "ORIGINAL"
  ).toUpperCase();

  const allowlist = Array.isArray(licenseRecord?.jurisdictionAllowlist)
    ? licenseRecord.jurisdictionAllowlist
    : gameConfig.jurisdictionAllowlist || ["NG", "GLOBAL_DEMO"];

  const normalizedCountry = String(countryCode || "NG").toUpperCase();
  const jurisdictionAllowed =
    allowlist.includes("*") ||
    allowlist.includes("GLOBAL") ||
    allowlist.includes(normalizedCountry);

  if (enforcement !== "permissive" && !jurisdictionAllowed) {
    return {
      allowed: false,
      code: "JURISDICTION_BLOCKED",
      reason: `Real-money play for ${gameConfig.displayTitle} is not enabled for region ${normalizedCountry}. Use Demo Mode instead.`,
    };
  }

  if (licensingMode === "ORIGINAL") {
    const contractId = String(licenseRecord?.contractId || gameConfig.contractId || "").trim();
    if (!contractId) {
      return {
        allowed: false,
        code: "MISSING_RNG_AUDIT",
        reason: "Internal provably-fair audit reference missing for real-money play.",
      };
    }
    return {
      allowed: true,
      mode: "REAL",
      licensingMode: "ORIGINAL",
      contractId,
      studioBrand: "AdSGamOn Originals",
    };
  }

  if (licensingMode === "LICENSED_RGS") {
    const contractId = String(licenseRecord?.contractId || gameConfig.contractId || "").trim();
    const rgsUrl = String(process.env.CASINO_RGS_API_URL || "").trim();
    const rgsKey = String(process.env.CASINO_RGS_API_KEY || "").trim();
    const expiresAt = licenseRecord?.licenseExpiresAt || gameConfig.licenseExpiresAt || null;

    if (!contractId) {
      return {
        allowed: false,
        code: "RGS_CONTRACT_MISSING",
        reason: "Licensed RGS mode requires an active contractId.",
      };
    }
    if (expiresAt && Date.parse(expiresAt) <= Date.now()) {
      return {
        allowed: false,
        code: "RGS_LICENSE_EXPIRED",
        reason: `License contract ${contractId} has expired. Real-money play disabled.`,
      };
    }
    if (enforcement === "strict" && (!rgsUrl || !rgsKey)) {
      return {
        allowed: false,
        code: "RGS_CREDENTIALS_UNSET",
        reason:
          "Licensed RGS feed credentials (CASINO_RGS_API_URL / CASINO_RGS_API_KEY) are not configured on the server. Switch to Demo Mode or AdSGamOn Originals.",
      };
    }
    return {
      allowed: true,
      mode: "REAL",
      licensingMode: "LICENSED_RGS",
      contractId,
      studioBrand: licenseRecord?.aggregatorCode || "Licensed RGS Partner",
    };
  }

  return {
    allowed: false,
    code: "INVALID_LICENSE_MODE",
    reason: "Unsupported licensing mode configured for this game.",
  };
}
