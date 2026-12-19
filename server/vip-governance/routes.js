import express from "express";
import crypto from "crypto";
import {
  adsgamonStore,
  DEFAULT_USER_ID,
  getWallet,
  persistNow,
  pushNotification,
  recordWalletTransaction,
  resolveAuthSession,
  resolveVerifiedActorUser,
  timingSafeEqualSecret,
} from "../adsgamon/store.js";
import { dispatchSocialAlerts } from "../adsgamon/socialNotifier.js";
import {
  checkDepositPaystackStatusById,
  decideDepositRequestById,
  executePrivilegedFundMainWallet,
} from "../adsgamon/walletFundingService.js";

const ROLE_INSTRUCTIONS = {
  ADMIN: {
    title: "Admin Panel Control & Moderation Instructions",
    subtitle: "Financial Adjustments, KYC Compliance, Deals Release & Sportsbook Risk",
    panelPath: "/admin",
    steps: [
      "1. Activate VIP Pro or submit Become An Admin application inside the VIP Plan.",
      "2. Once approved by Executive Administrator (or unlocked with Admin Passcode), open /admin.",
      "3. Use Finance & KYC to verify user documents, review payout requests, and credit promotional balances.",
      "4. Use Coupons, Deals & Sellers to release, approve, or seal marketplace coupon bundles and seller accounts.",
      "5. Use Sportsbook Risk & AdSMovieHub to calibrate betting margins, live fixtures, and streaming assets.",
    ],
  },
  AGENT_AGENCY: {
    title: "Agent Network & Master Agency Operating Instructions",
    subtitle: "Create Your Own Agency Brand, Manage Float & Onboard Sub-Agents",
    panelPath: "/operations/agent",
    steps: [
      "1. Choose 'Become An Agent' (individual kiosk operator) or 'Create Agency' (full branded Master Agency).",
      "2. VIP & Pro Mode members receive instant Agency provisioning with an official AGT-NG code and initial float ledger.",
      "3. Open /operations/agent to fund your agency float, process customer Cash-In / Cash-Out tickets, and add Sub-Agents.",
      "4. Earn 14% GGR Agency commission (or 2.5% turnover rebate) with live CSV financial statements.",
      "5. Escalate daily shift reconciliations and float top-up requests to the Operations Manager Panel (/manager-panel).",
    ],
  },
  ADMINISTRATOR: {
    title: "Executive Administrator Governance & System Control Instructions",
    subtitle: "Platform-Wide Switches, Role Promotion, Risk Ceilings & Executive Audit",
    panelPath: "/administrator-panel",
    steps: [
      "1. Open Executive Administrator Panel (/administrator-panel) using your authorized Administrator session or Passcode.",
      "2. System & Functional Controls: Toggle global Pro Mode Marketplace, VIP Instant Deal Publishing, Shop POS, and Agent Cash-In pipelines.",
      "3. Role & Team Approvals: Review Become An Admin, Become A Manager, Become An Administrator, and Agency applications; approve or revoke seats immediately.",
      "4. Direct User Governance: Promote any verified account between PLAYER, AGENT, AGENCY_OWNER, MANAGER, ADMIN, or ADMINISTRATOR.",
      "5. Agency Network Control: Calibrate commission percentages, raise or cap daily float ceilings, and audit every action in the Governance Ledger.",
    ],
  },
  MANAGER: {
    title: "Manager System & Operational Control Instructions",
    subtitle: "Shift Supervision, Agency Float Top-Ups, Deal QA & Payout Triage",
    panelPath: "/manager-panel",
    steps: [
      "1. Open the Manager Panel (/manager-panel) at the start of every operational shift.",
      "2. Complete the live Shift Checklist (POS Drawer Audit, Daily Float Limits, Deal QA, Pending Payouts).",
      "3. Supervise active Agencies & Sub-Agents: top up liquidity float balances and pause/activate terminals in real time.",
      "4. Control Deals & Sellers storefront quality: approve incoming seller requests or seal expired coupons.",
      "5. Toggle Shop POS / Agent Cash-In / VIP Pro Deal Publishing operational gates and adjust the Daily Shift Target.",
    ],
  },
  PRO_DEALS: {
    title: "Pro Mode & VIP Access for Deals & Sellers",
    subtitle: "15% VIP Checkout Discount, 85% Pro Seller Payout Share & Direct Deal Publishing",
    panelPath: "/marketplace",
    steps: [
      "1. Activate VIP Plan or enable Pro Mode inside VIP Plan or directly on the Deals & Sellers header.",
      "2. Pro Mode & VIP members automatically receive a 15% discount on Marketplace deals and unlock VIP-exclusive packs.",
      "3. Open the 'Pro Seller Studio' tab inside /marketplace to publish new Sealed Coupon Deals or Tipster Packs immediately.",
      "4. Earn an elevated 85% creator payout share on every buyer checkout (versus 75% standard rate).",
    ],
  },
};

export function createVipGovernanceRouter({ adminSessionToken, adminPassword }) {
  const router = express.Router();
  // In-memory issued panel tokens mapped to { role, userId, name, issuedAt }
  const panelSessions = new Map();

  function logGovernance(actor, role, action) {
    adsgamonStore.governanceLogs = adsgamonStore.governanceLogs || [];
    adsgamonStore.governanceLogs.unshift({
      id: `gov_${crypto.randomBytes(4).toString("hex")}`,
      actor: String(actor || "SYSTEM"),
      role: String(role || "ADMINISTRATOR"),
      action: String(action || ""),
      createdAt: new Date().toISOString(),
    });
    if (adsgamonStore.governanceLogs.length > 200) {
      adsgamonStore.governanceLogs = adsgamonStore.governanceLogs.slice(0, 200);
    }
  }

  function sanitizeUser(u) {
    if (!u) return null;
    const { passwordHash: _pw, ...safe } = u;
    return safe;
  }

  function resolveUser(req, res = null) {
    return resolveVerifiedActorUser(req, res);
  }

  function resolveAuthorizedActor(req, allowedRoles) {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ")
      ? authHeader.slice(7).trim()
      : String(req.headers["x-admin-token"] || req.headers["x-panel-token"] || "").trim();

    if (!token) return null;

    // 1. Master server admin token (timing-safe)
    if (adminSessionToken && timingSafeEqualSecret(token, adminSessionToken)) {
      return { userId: DEFAULT_USER_ID, name: "Executive Administrator", role: "ADMINISTRATOR" };
    }

    // 2. Panel session token issued via /panel-unlock
    if (panelSessions.has(token)) {
      const sess = panelSessions.get(token);
      if (allowedRoles.includes(sess.role)) {
        return sess;
      }
    }

    // 3. Authenticated user session whose server-verified governanceRole is authorized
    const session = resolveAuthSession(token);
    if (session) {
      const u = session.user;
      const gRole = String(u.governanceRole || u.role || "").toUpperCase();
      if (allowedRoles.includes(gRole)) {
        return { userId: u.id, name: u.fullName, role: gRole };
      }
    }

    return null;
  }

  function requireAdministrator(req, res, next) {
    const actor = resolveAuthorizedActor(req, ["ADMINISTRATOR", "ADMIN"]);
    if (!actor || (actor.role !== "ADMINISTRATOR" && actor.role !== "ADMIN")) {
      return res.status(401).json({ error: "Executive Administrator authorization required." });
    }
    req.govActor = actor;
    next();
  }

  function requireExecutiveStrict(req, res, next) {
    const actor = resolveAuthorizedActor(req, ["ADMINISTRATOR"]);
    if (!actor) {
      return res.status(401).json({ error: "Administrator governance token required." });
    }
    req.govActor = actor;
    next();
  }

  function requireManagerOrAdmin(req, res, next) {
    const actor = resolveAuthorizedActor(req, ["ADMINISTRATOR", "ADMIN", "MANAGER"]);
    if (!actor) {
      return res.status(401).json({ error: "Manager or Administrator authorization required." });
    }
    req.govActor = actor;
    next();
  }

  function provisionAgencyForUser(user, { businessName, region, socialHandle, isAgencyOwner }) {
    adsgamonStore.agencies = adsgamonStore.agencies || [];
    const existing = adsgamonStore.agencies.find((a) => a.ownerUserId === user.id);
    if (existing) {
      if (businessName) existing.name = businessName;
      if (region) existing.region = region;
      if (socialHandle) existing.socialHandle = socialHandle;
      existing.status = "ACTIVE";
      user.agencyId = existing.id;
      return existing;
    }

    const codeNum = Math.floor(1000 + Math.random() * 8999);
    const created = {
      id: `agy_${crypto.randomBytes(4).toString("hex")}`,
      code: `AGT-NG-${codeNum}`,
      name: businessName || `${user.fullName} Agency`,
      ownerUserId: user.id,
      ownerName: user.fullName,
      region: region || "Lagos, Nigeria",
      tier: isAgencyOwner ? "MASTER_AGENCY" : "AGENT_DESK",
      commissionPct: Number(adsgamonStore.governanceConfig?.agencyDefaultCommissionPct || 14),
      floatBalance: isAgencyOwner ? 500000 : 150000,
      maxDailyFloat: Number(adsgamonStore.governanceConfig?.agentMaxDailyFloat || 5000000),
      subAgentsCount: isAgencyOwner ? 1 : 0,
      turnoverTotal: 0,
      status: "ACTIVE",
      socialHandle: socialHandle || "",
      createdAt: new Date().toISOString(),
    };
    adsgamonStore.agencies.unshift(created);
    user.agencyId = created.id;

    // Also reflect in sub-agents list when individual agent activates
    if (!isAgencyOwner && adsgamonStore.agent?.subAgents) {
      adsgamonStore.agent.subAgents.unshift({
        id: `sub_${crypto.randomBytes(3).toString("hex")}`,
        code: created.code,
        name: created.name,
        location: created.region,
        turnover: 0,
        ggr: 0,
        status: "ACTIVE",
        commissionEarned: 0,
      });
    }
    return created;
  }

  // ------------------------------------------------------------------
  // 1. BOOTSTRAP VIP PLAN GOVERNANCE & ROLE PROGRESSION STATE
  // ------------------------------------------------------------------
  router.get("/bootstrap", (req, res) => {
    const user = resolveUser(req, res);
    if (!user) return;
    const wallet = getWallet(user.id);
    const gConfig = adsgamonStore.governanceConfig || {};
    const myApps = (adsgamonStore.roleApplications || []).filter((a) => a.userId === user.id);
    const myAgencies = (adsgamonStore.agencies || []).filter((a) => a.ownerUserId === user.id);

    res.json({
      user: sanitizeUser(user),
      wallet,
      governanceConfig: gConfig,
      myApplications: myApps,
      myAgencies,
      totalAgenciesCount: (adsgamonStore.agencies || []).length,
      instructions: ROLE_INSTRUCTIONS,
    });
  });

  // ------------------------------------------------------------------
  // 2. PANEL AUTHENTICATION (PASSCODE OR APPROVED SERVER ROLE SESSION)
  // ------------------------------------------------------------------
  router.post("/panel-unlock", (req, res) => {
    const { passcode = "", panelType = "ADMINISTRATOR" } = req.body || {};
    const user = resolveUser(req, res);
    if (!user) return;
    const targetPanel = String(panelType || "ADMINISTRATOR").toUpperCase();

    // Option A: Valid server Administrator passcode (timing-safe)
    if (passcode && timingSafeEqualSecret(passcode, adminPassword)) {
      const token = `gov_tok_${crypto.randomBytes(20).toString("hex")}`;
      const grantedRole =
        targetPanel === "MANAGER" ? "MANAGER" : targetPanel === "ADMIN" ? "ADMIN" : "ADMINISTRATOR";
      panelSessions.set(token, {
        userId: user.id,
        name: user.fullName || "Executive Admin",
        role: grantedRole,
        issuedAt: new Date().toISOString(),
      });
      logGovernance(user.fullName || "System Admin", grantedRole, `Unlocked ${targetPanel} control panel`);
      persistNow();
      return res.json({
        success: true,
        token,
        role: grantedRole,
        user: sanitizeUser(user),
      });
    }

    // Option B: Authenticated Bearer session whose server-verified governanceRole qualifies
    const authHeader = req.headers.authorization || "";
    const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
    const session = bearer ? resolveAuthSession(bearer) : null;
    if (session) {
      const authUser = session.user;
      const gRole = String(authUser?.governanceRole || authUser?.role || "").toUpperCase();
      const allowed =
        targetPanel === "MANAGER"
          ? ["MANAGER", "ADMIN", "ADMINISTRATOR"].includes(gRole)
          : targetPanel === "ADMIN"
            ? ["ADMIN", "ADMINISTRATOR"].includes(gRole)
            : gRole === "ADMINISTRATOR";
      if (allowed) {
        const token = `gov_tok_${crypto.randomBytes(20).toString("hex")}`;
        panelSessions.set(token, {
          userId: authUser.id,
          name: authUser.fullName,
          role: gRole,
          issuedAt: new Date().toISOString(),
        });
        logGovernance(authUser.fullName, gRole, `Opened ${targetPanel} panel via verified account role`);
        persistNow();
        return res.json({
          success: true,
          token,
          role: gRole,
          user: sanitizeUser(authUser),
        });
      }
    }

    return res.status(401).json({
      error: "Invalid passcode or account role not yet approved for this control panel.",
    });
  });

  // ------------------------------------------------------------------
  // 3. ACTIVATE PRO MODE & VIP DEALS ACCESS
  // ------------------------------------------------------------------
  router.post("/pro-mode/activate", (req, res) => {
    const user = resolveUser(req, res);
    if (!user) return;
    const gConfig = adsgamonStore.governanceConfig || {};
    const fee = Number(gConfig.vipProActivationFeeNgn ?? 5000);
    const alreadyVip =
      String(user.subscriptionPlan || "").toUpperCase() === "VIP" ||
      String(user.vipTier || "").toUpperCase() === "VIP" ||
      Boolean(user.isProMode);

    try {
      if (!alreadyVip && fee > 0) {
        recordWalletTransaction({
          userId: user.id,
          type: "MARKETPLACE_BUY",
          walletBucket: "MAIN",
          delta: -fee,
          gateway: "VIP_PRO_UPGRADE",
          metadata: { upgrade: "PRO_MODE_VIP_DEALS" },
        });
      }

      user.isProMode = true;
      user.isSeller = true;
      if (!user.sellerTier) user.sellerTier = "PRO_CREATOR";
      if (String(user.vipTier || "").toUpperCase() !== "VIP") {
        user.vipTier = "VIP";
      }
      if (String(user.subscriptionPlan || "").toUpperCase() !== "VIP") {
        user.subscriptionPlan = "VIP";
      }

      logGovernance(
        user.fullName,
        user.governanceRole || "PLAYER",
        `Activated Pro Mode & VIP Deals/Sellers access (${alreadyVip ? "VIP Included" : `₦${fee}`})`
      );
      pushNotification({
        category: "DEAL",
        title: `Pro Mode & VIP Deals Unlocked: ${user.fullName}`,
        message: "15% VIP Deal discount, 85% Pro Seller payout share, and Direct Deal Studio now active.",
        severity: "success",
      });
      persistNow();

      res.json({
        success: true,
        chargedNgn: alreadyVip ? 0 : fee,
        user: sanitizeUser(user),
        wallet: getWallet(user.id),
      });
    } catch (err) {
      res.status(400).json({ error: err.message || "Could not activate Pro Mode." });
    }
  });

  // ------------------------------------------------------------------
  // 4. VIP ROLE APPLICATIONS: ADMIN, AGENT, CREATE AGENCY, ADMINISTRATOR, MANAGER
  // ------------------------------------------------------------------
  router.post("/apply-role", (req, res) => {
    const user = resolveUser(req, res);
    if (!user) return;
    const {
      targetRole = "AGENT",
      businessName = "",
      region = "Lagos, Nigeria",
      territory = "",
      phone = user.phone || "",
      socialHandle = "",
      experience = "",
      passcode = "",
    } = req.body || {};

    const cleanRole = String(targetRole || "AGENT").toUpperCase();
    const validRoles = ["ADMIN", "AGENT", "AGENCY", "MANAGER", "ADMINISTRATOR"];
    if (!validRoles.includes(cleanRole)) {
      return res.status(400).json({ error: `Unsupported target role '${cleanRole}'.` });
    }
    if (!businessName.trim() || businessName.trim().length < 2) {
      return res.status(400).json({ error: "Enter a Brand, Agency, Department, or Desk Name." });
    }
    if (!experience.trim() || experience.trim().length < 6) {
      return res.status(400).json({ error: "Provide brief operational background or governance plan." });
    }

    const gConfig = adsgamonStore.governanceConfig || {};
    const isVipOrPro =
      Boolean(user.isProMode) ||
      String(user.vipTier || "").toUpperCase() === "VIP" ||
      String(user.subscriptionPlan || "").toUpperCase() === "VIP";

    const hasExecAuth =
      Boolean(resolveAuthorizedActor(req, ["ADMINISTRATOR", "ADMIN"])) ||
      (Boolean(passcode) && timingSafeEqualSecret(passcode, adminPassword));

    // VIP & Pro members automatically provision Agent / Create Agency; Admin/Manager/Administrator require Executive authorization or approval queue
    const autoApproveAgentOrAgency =
      (cleanRole === "AGENT" || cleanRole === "AGENCY") &&
      (Boolean(gConfig.autoApproveVipAgencies) || isVipOrPro);
    const shouldApproveNow = hasExecAuth || autoApproveAgentOrAgency;

    const appItem = {
      id: `rol_${crypto.randomBytes(4).toString("hex")}`,
      userId: user.id,
      applicantName: user.fullName,
      email: user.email,
      targetRole: cleanRole,
      businessName: businessName.trim().slice(0, 80),
      region: region.trim().slice(0, 60) || "Nigeria",
      territory: territory.trim().slice(0, 60) || region.trim() || "National",
      phone: String(phone || "").trim().slice(0, 30),
      socialHandle: socialHandle.trim().slice(0, 50),
      experience: experience.trim().slice(0, 500),
      status: shouldApproveNow ? "APPROVED" : "PENDING",
      reviewedBy: shouldApproveNow ? (hasExecAuth ? "EXECUTIVE_PASSCODE" : "VIP_AUTO_PROVISION") : null,
      reviewNote: shouldApproveNow
        ? cleanRole === "AGENCY" || cleanRole === "AGENT"
          ? "Provisioned via VIP Agency Onboarding"
          : "Authorized via Executive Credentials"
        : "Queued in Executive Administrator Panel for final role sign-off",
      createdAt: new Date().toISOString(),
      reviewedAt: shouldApproveNow ? new Date().toISOString() : null,
    };

    adsgamonStore.roleApplications = adsgamonStore.roleApplications || [];
    adsgamonStore.roleApplications.unshift(appItem);

    let createdAgency = null;
    if (shouldApproveNow) {
      if (cleanRole === "AGENCY" || cleanRole === "AGENT") {
        user.role = "AGENT";
        user.governanceRole = cleanRole === "AGENCY" ? "AGENCY_OWNER" : "AGENT";
        user.isSeller = true;
        if (cleanRole === "AGENCY") user.sellerTier = "ELITE_AGENCY";
        user.managedTerritory = appItem.territory;
        createdAgency = provisionAgencyForUser(user, {
          businessName: appItem.businessName,
          region: appItem.region,
          socialHandle: appItem.socialHandle,
          isAgencyOwner: cleanRole === "AGENCY",
        });
      } else {
        user.governanceRole = cleanRole;
        user.role = cleanRole === "MANAGER" ? "MANAGER" : "ADMIN";
        user.isProMode = true;
        user.managedTerritory = appItem.territory;
      }
    }

    logGovernance(
      user.fullName,
      user.governanceRole || "PLAYER",
      `${shouldApproveNow ? "Provisioned" : "Submitted"} ${cleanRole} onboarding: ${appItem.businessName}`
    );

    pushNotification({
      category: "AGENCY",
      title: `${cleanRole} ${shouldApproveNow ? "Activated" : "Application Submitted"}`,
      message: `${user.fullName} — ${appItem.businessName} (${appItem.region})`,
      severity: shouldApproveNow ? "success" : "info",
    });

    dispatchSocialAlerts({
      eventType: `ROLE_${cleanRole}`,
      category: "AGENCY",
      title: `VIP Governance: ${cleanRole} (${appItem.status})`,
      message: `${user.fullName} · ${appItem.businessName} (${appItem.region})`,
      metadata: { applicationId: appItem.id, targetRole: cleanRole },
    }).catch(() => {});

    persistNow();

    res.json({
      success: true,
      application: appItem,
      agency: createdAgency,
      user: sanitizeUser(user),
      wallet: getWallet(user.id),
    });
  });

  // ------------------------------------------------------------------
  // 5. PRO MODE DIRECT DEAL PUBLISHING INSIDE DEALS & SELLERS
  // ------------------------------------------------------------------
  router.post("/marketplace/publish-pro-deal", (req, res) => {
    const user = resolveUser(req, res);
    if (!user) return;
    const gConfig = adsgamonStore.governanceConfig || {};
    if (!gConfig.proModeMarketplaceEnabled) {
      return res.status(403).json({ error: "Pro Mode Marketplace publishing is temporarily paused by Administrator." });
    }

    const canPublish =
      Boolean(user.isProMode) ||
      String(user.vipTier || "").toUpperCase() === "VIP" ||
      String(user.subscriptionPlan || "").toUpperCase() === "VIP" ||
      Boolean(user.isSeller);

    if (!canPublish) {
      return res.status(403).json({
        error: "Activate VIP Plan or Pro Mode to publish Pro Deals directly to Deals & Sellers.",
      });
    }

    const {
      title = "",
      description = "",
      category = "SEALED_COUPON",
      priceNgn = 2500,
      discountPercent = 20,
      couponCode = "",
      totalSlots = 100,
    } = req.body || {};

    if (!title.trim() || title.trim().length < 4) {
      return res.status(400).json({ error: "Deal title must be at least 4 characters." });
    }

    const numPrice = Number(priceNgn);
    const numDiscount = Number(discountPercent);
    const numSlots = Number(totalSlots);
    if (!Number.isFinite(numPrice) || numPrice < 200 || numPrice > 500000) {
      return res.status(400).json({ error: "Deal price must be between ₦200 and ₦500,000." });
    }

    const cleanCode =
      String(couponCode || "")
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9_-]/g, "") || `PRO-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;

    const isInstant = Boolean(gConfig.vipSellerInstantPublish) && Boolean(user.isProMode || user.vipTier === "VIP");
    const payoutRate = user.isProMode || user.vipTier === "VIP" ? Number(gConfig.proCreatorPayoutRate || 0.85) : 0.75;

    const deal = {
      id: `deal_${crypto.randomBytes(4).toString("hex")}`,
      sellerId: user.id,
      sellerName: `${user.fullName}${user.isProMode ? " (VIP Pro)" : ""}`,
      title: title.trim().slice(0, 90),
      description:
        description.trim().slice(0, 320) ||
        "Verified VIP Pro Seller exclusive coupon & sportsbook strategy package.",
      category: String(category || "SEALED_COUPON").toUpperCase(),
      priceNgn: Number(numPrice.toFixed(2)),
      discountPercent: Math.max(0, Math.min(85, Number.isFinite(numDiscount) ? numDiscount : 15)),
      couponCode: cleanCode,
      totalSlots: Math.max(5, Math.min(5000, Number.isFinite(numSlots) ? Math.round(numSlots) : 100)),
      soldCount: 0,
      payoutRate,
      sealed: false,
      approved: isInstant,
      proExclusive: Boolean(user.isProMode),
      rating: 5.0,
      createdAt: new Date().toISOString(),
    };

    adsgamonStore.sealedDeals.unshift(deal);
    logGovernance(
      user.fullName,
      user.governanceRole || "PRO_SELLER",
      `Published Pro Deal "${deal.title}" (₦${deal.priceNgn}, ${Math.round(payoutRate * 100)}% payout)`
    );
    pushNotification({
      category: "DEAL",
      title: `New Pro Seller Deal: ${deal.title}`,
      message: `${user.fullName} published a deal at ₦${deal.priceNgn.toLocaleString()} (${isInstant ? "Live Immediately" : "Pending QA"}).`,
      severity: "success",
    });
    persistNow();

    res.json({ success: true, deal });
  });

  // ------------------------------------------------------------------
  // 6. EXECUTIVE ADMINISTRATOR PANEL API (/administrator/*)
  // ------------------------------------------------------------------
  router.get("/administrator/overview", requireExecutiveStrict, (_req, res) => {
    const users = Object.values(adsgamonStore.users).map((u) => ({
      ...sanitizeUser(u),
      wallet: getWallet(u.id),
    }));
    const agencies = adsgamonStore.agencies || [];
    const roleApps = adsgamonStore.roleApplications || [];
    const totalAgencyFloat = agencies.reduce((acc, a) => acc + Number(a.floatBalance || 0), 0);

    res.json({
      metrics: {
        totalUsers: users.length,
        proModeUsers: users.filter((u) => u.isProMode || u.vipTier === "VIP").length,
        activeAgencies: agencies.filter((a) => a.status === "ACTIVE").length,
        totalAgencyFloat: Number(totalAgencyFloat.toFixed(2)),
        pendingRoleApps: roleApps.filter((r) => r.status === "PENDING").length,
        activeAdminsCount: users.filter((u) =>
          ["ADMIN", "ADMINISTRATOR", "MANAGER"].includes(String(u.governanceRole || "").toUpperCase())
        ).length,
      },
      governanceConfig: adsgamonStore.governanceConfig,
      roleApplications: roleApps,
      agencies,
      users,
      sealedDeals: adsgamonStore.sealedDeals,
      depositRequests: (adsgamonStore.depositRequests || []).slice(0, 80),
      coupons: adsgamonStore.coupons || [],
      riskConfig: adsgamonStore.riskConfig,
      governanceLogs: (adsgamonStore.governanceLogs || []).slice(0, 80),
      instructions: ROLE_INSTRUCTIONS,
    });
  });

  router.post("/administrator/wallet/fund", requireExecutiveStrict, async (req, res) => {
    const {
      userId = DEFAULT_USER_ID,
      amount = 0,
      gateway = "ADMIN_DESK",
      mode = "DIRECT_CREDIT",
      couponCode = "",
      reference = "",
      email = "",
      applyBonus = false,
      note = "",
    } = req.body || {};

    try {
      const result = await executePrivilegedFundMainWallet({
        req,
        actorLabel: `${req.govActor.name} (ADMINISTRATOR)`,
        userId,
        amount,
        gateway,
        mode,
        couponCode,
        reference,
        email,
        applyBonus,
        note,
      });
      logGovernance(
        req.govActor.name,
        "ADMINISTRATOR",
        result.mode === "PAYSTACK_CHECKOUT"
          ? `Initialized Paystack Checkout ₦${Number(amount).toLocaleString()} for ${result.user?.fullName}`
          : `Funded Main Wallet +₦${Number(amount).toLocaleString()} for ${result.user?.fullName} via ${gateway}`
      );
      persistNow();
      return res.json(result);
    } catch (err) {
      return res.status(err.statusCode || 400).json({
        error: err?.message || "Administrator Main Wallet funding failed.",
      });
    }
  });

  router.post("/administrator/deposits/:id/check-paystack", requireExecutiveStrict, async (req, res) => {
    try {
      const result = await checkDepositPaystackStatusById(req.params.id);
      return res.json(result);
    } catch (err) {
      return res.status(err.statusCode || 502).json({
        error: err?.message || "Paystack status check failed.",
      });
    }
  });

  router.post("/administrator/deposits/:id/decision", requireExecutiveStrict, async (req, res) => {
    try {
      const result = await decideDepositRequestById({
        depositId: req.params.id,
        decision: req.body?.decision === "REJECT" ? "REJECT" : "APPROVE",
        adminNote: String(req.body?.adminNote || ""),
        confirmManualOverride: Boolean(req.body?.confirmManualOverride),
        actorLabel: `${req.govActor.name} (ADMINISTRATOR)`,
      });
      logGovernance(
        req.govActor.name,
        "ADMINISTRATOR",
        `${result.depositRequest.status} Main Wallet deposit ${result.depositRequest.reference} (₦${result.depositRequest.amount.toLocaleString()})`
      );
      persistNow();
      return res.json(result);
    } catch (err) {
      return res.status(err.statusCode || 400).json({
        error: err?.message || "Deposit decision failed.",
        ...(err.requiresManualOverride ? { requiresManualOverride: true } : {}),
        ...(err.depositRequest ? { paystackStatus: err.depositRequest.paystackStatus, depositRequest: err.depositRequest } : {}),
      });
    }
  });

  router.post("/administrator/config", requireExecutiveStrict, (req, res) => {
    const cfg = adsgamonStore.governanceConfig;
    const body = req.body || {};

    if (body.proModeMarketplaceEnabled !== undefined) {
      cfg.proModeMarketplaceEnabled = Boolean(body.proModeMarketplaceEnabled);
    }
    if (body.vipSellerInstantPublish !== undefined) {
      cfg.vipSellerInstantPublish = Boolean(body.vipSellerInstantPublish);
    }
    if (body.autoApproveVipAgencies !== undefined) {
      cfg.autoApproveVipAgencies = Boolean(body.autoApproveVipAgencies);
    }
    if (body.shopPosEnabled !== undefined) {
      cfg.shopPosEnabled = Boolean(body.shopPosEnabled);
    }
    if (body.agentCashInEnabled !== undefined) {
      cfg.agentCashInEnabled = Boolean(body.agentCashInEnabled);
    }
    if (body.vipDealDiscountPct !== undefined) {
      cfg.vipDealDiscountPct = Math.min(60, Math.max(0, Number(body.vipDealDiscountPct)));
    }
    if (body.proCreatorPayoutRate !== undefined) {
      const rate = Number(body.proCreatorPayoutRate);
      cfg.proCreatorPayoutRate = Math.min(0.95, Math.max(0.5, rate > 1 ? rate / 100 : rate));
    }
    if (body.agencyDefaultCommissionPct !== undefined) {
      cfg.agencyDefaultCommissionPct = Math.min(35, Math.max(2, Number(body.agencyDefaultCommissionPct)));
    }
    if (body.agentMaxDailyFloat !== undefined) {
      cfg.agentMaxDailyFloat = Math.max(50000, Number(body.agentMaxDailyFloat));
    }
    if (body.dailyShiftTargetNgn !== undefined) {
      cfg.dailyShiftTargetNgn = Math.max(100000, Number(body.dailyShiftTargetNgn));
    }
    if (body.vipProActivationFeeNgn !== undefined) {
      cfg.vipProActivationFeeNgn = Math.max(0, Number(body.vipProActivationFeeNgn));
    }
    if (typeof body.platformPolicyBanner === "string") {
      cfg.platformPolicyBanner = body.platformPolicyBanner.trim().slice(0, 180);
    }

    logGovernance(
      req.govActor.name,
      "ADMINISTRATOR",
      `Updated Global Functional Controls (VIP Discount=${cfg.vipDealDiscountPct}%, ProPayout=${Math.round(cfg.proCreatorPayoutRate * 100)}%, AutoAgency=${cfg.autoApproveVipAgencies})`
    );
    persistNow();
    res.json({ success: true, governanceConfig: cfg });
  });

  router.post("/administrator/roles/:id/decision", requireExecutiveStrict, (req, res) => {
    const appItem = (adsgamonStore.roleApplications || []).find((r) => r.id === req.params.id);
    if (!appItem) return res.status(404).json({ error: "Role application not found." });

    const decision = String(req.body?.decision || "APPROVE").toUpperCase() === "REJECT" ? "REJECTED" : "APPROVED";
    const reviewNote = String(req.body?.reviewNote || "").trim();

    appItem.status = decision;
    appItem.reviewedBy = req.govActor.name;
    appItem.reviewNote = reviewNote || (decision === "APPROVED" ? "Approved by Executive Administrator" : "Declined by Administrator");
    appItem.reviewedAt = new Date().toISOString();

    const targetUser = adsgamonStore.users[appItem.userId];
    let agency = null;
    if (targetUser && decision === "APPROVED") {
      if (appItem.targetRole === "AGENCY" || appItem.targetRole === "AGENT") {
        targetUser.role = "AGENT";
        targetUser.governanceRole = appItem.targetRole === "AGENCY" ? "AGENCY_OWNER" : "AGENT";
        targetUser.isSeller = true;
        if (appItem.targetRole === "AGENCY") targetUser.sellerTier = "ELITE_AGENCY";
        targetUser.managedTerritory = appItem.territory || appItem.region;
        agency = provisionAgencyForUser(targetUser, {
          businessName: appItem.businessName,
          region: appItem.region,
          socialHandle: appItem.socialHandle,
          isAgencyOwner: appItem.targetRole === "AGENCY",
        });
      } else {
        targetUser.governanceRole = appItem.targetRole;
        targetUser.role = appItem.targetRole === "MANAGER" ? "MANAGER" : "ADMIN";
        targetUser.isProMode = true;
        targetUser.managedTerritory = appItem.territory || appItem.region;
      }
    }

    logGovernance(
      req.govActor.name,
      "ADMINISTRATOR",
      `${decision} ${appItem.targetRole} role for ${appItem.applicantName} (${appItem.businessName})`
    );
    pushNotification({
      category: "AGENCY",
      title: `Role ${decision}: ${appItem.applicantName} (${appItem.targetRole})`,
      message: appItem.reviewNote,
      severity: decision === "APPROVED" ? "success" : "warning",
    });
    persistNow();

    res.json({
      success: true,
      application: appItem,
      agency,
      user: sanitizeUser(targetUser),
    });
  });

  router.post("/administrator/users/:userId/role", requireExecutiveStrict, (req, res) => {
    const targetUser = adsgamonStore.users[req.params.userId];
    if (!targetUser) return res.status(404).json({ error: "User not found." });

    const { governanceRole, isProMode, vipTier, managedTerritory } = req.body || {};
    const validGovRoles = ["PLAYER", "AGENT", "AGENCY_OWNER", "MANAGER", "ADMIN", "ADMINISTRATOR"];
    if (governanceRole) {
      const cleanGov = String(governanceRole).toUpperCase();
      if (!validGovRoles.includes(cleanGov)) {
        return res.status(400).json({ error: "Invalid governance role." });
      }
      targetUser.governanceRole = cleanGov;
      targetUser.role =
        cleanGov === "AGENT" || cleanGov === "AGENCY_OWNER"
          ? "AGENT"
          : cleanGov === "MANAGER"
            ? "MANAGER"
            : cleanGov === "ADMIN" || cleanGov === "ADMINISTRATOR"
              ? "ADMIN"
              : "PLAYER";
      if (cleanGov === "AGENCY_OWNER" || cleanGov === "AGENT") {
        provisionAgencyForUser(targetUser, {
          businessName: `${targetUser.fullName} Agency`,
          region: targetUser.managedTerritory || "Nigeria",
          isAgencyOwner: cleanGov === "AGENCY_OWNER",
        });
      }
    }
    if (typeof isProMode === "boolean") {
      targetUser.isProMode = isProMode;
      if (isProMode) targetUser.isSeller = true;
    }
    if (vipTier) {
      targetUser.vipTier = String(vipTier);
      targetUser.subscriptionPlan = String(vipTier);
    }
    if (typeof managedTerritory === "string") {
      targetUser.managedTerritory = managedTerritory.trim().slice(0, 60);
    }

    logGovernance(
      req.govActor.name,
      "ADMINISTRATOR",
      `Set ${targetUser.fullName} -> Role=${targetUser.governanceRole}, ProMode=${Boolean(targetUser.isProMode)}, Tier=${targetUser.vipTier}`
    );
    persistNow();
    res.json({ success: true, user: sanitizeUser(targetUser) });
  });

  router.post("/administrator/agencies/:id/control", requireExecutiveStrict, (req, res) => {
    const agency = (adsgamonStore.agencies || []).find((a) => a.id === req.params.id);
    if (!agency) return res.status(404).json({ error: "Agency not found." });

    const { status, commissionPct, maxDailyFloat, floatTopUp } = req.body || {};
    if (status === "ACTIVE" || status === "PAUSED" || status === "SUSPENDED") {
      agency.status = status;
    }
    if (commissionPct !== undefined) {
      agency.commissionPct = Math.min(35, Math.max(2, Number(commissionPct)));
    }
    if (maxDailyFloat !== undefined) {
      agency.maxDailyFloat = Math.max(50000, Number(maxDailyFloat));
    }
    const topUpNum = Number(floatTopUp || 0);
    if (Number.isFinite(topUpNum) && topUpNum !== 0) {
      agency.floatBalance = Math.max(0, Number((agency.floatBalance + topUpNum).toFixed(2)));
    }

    logGovernance(
      req.govActor.name,
      "ADMINISTRATOR",
      `Updated Agency ${agency.code} (${agency.name}) — Status=${agency.status}, Comm=${agency.commissionPct}%, Float=₦${agency.floatBalance.toLocaleString()}`
    );
    persistNow();
    res.json({ success: true, agency });
  });

  // ------------------------------------------------------------------
  // 7. OPERATIONS MANAGER PANEL API (/manager/*)
  // ------------------------------------------------------------------
  router.get("/manager/overview", requireManagerOrAdmin, (_req, res) => {
    const agencies = adsgamonStore.agencies || [];
    const subAgents = adsgamonStore.agent?.subAgents || [];
    const pendingWithdrawals = adsgamonStore.withdrawalRequests.filter((w) => w.status === "PENDING");
    const pendingSellers = adsgamonStore.agencyRequests.filter((r) => r.status === "PENDING");

    res.json({
      metrics: {
        activeAgencies: agencies.filter((a) => a.status === "ACTIVE").length,
        activeSubAgents: subAgents.filter((s) => s.status === "ACTIVE").length,
        totalAgencyFloat: agencies.reduce((sum, a) => sum + Number(a.floatBalance || 0), 0),
        shopDrawerBalance: Number(adsgamonStore.shop?.drawerBalance || 0),
        dailyTurnover: Number(adsgamonStore.agent?.turnoverTotal || 0),
        dailyShiftTarget: Number(adsgamonStore.governanceConfig?.dailyShiftTargetNgn || 1500000),
        pendingWithdrawalsCount: pendingWithdrawals.length,
        pendingSellersCount: pendingSellers.length,
        liveDealsCount: adsgamonStore.sealedDeals.filter((d) => d.approved && !d.sealed).length,
      },
      governanceConfig: adsgamonStore.governanceConfig,
      agencies,
      shop: adsgamonStore.shop,
      agent: adsgamonStore.agent,
      sealedDeals: adsgamonStore.sealedDeals,
      agencyRequests: adsgamonStore.agencyRequests,
      withdrawalRequests: adsgamonStore.withdrawalRequests.slice(0, 30),
      users: Object.values(adsgamonStore.users || {}).map((u) => ({
        ...sanitizeUser(u),
        wallet: getWallet(u.id),
      })),
      depositRequests: (adsgamonStore.depositRequests || []).slice(0, 80),
      coupons: adsgamonStore.coupons || [],
      managerChecklist: adsgamonStore.managerChecklist || [],
      governanceLogs: (adsgamonStore.governanceLogs || []).slice(0, 40),
      instructions: ROLE_INSTRUCTIONS.MANAGER,
    });
  });

  router.post("/manager/wallet/fund", requireManagerOrAdmin, async (req, res) => {
    const {
      userId = DEFAULT_USER_ID,
      amount = 0,
      gateway = "MANAGER_DESK",
      mode = "DIRECT_CREDIT",
      couponCode = "",
      reference = "",
      email = "",
      applyBonus = false,
      note = "",
    } = req.body || {};

    try {
      const result = await executePrivilegedFundMainWallet({
        req,
        actorLabel: `${req.govActor.name} (${req.govActor.role})`,
        userId,
        amount,
        gateway,
        mode,
        couponCode,
        reference,
        email,
        applyBonus,
        note,
      });
      logGovernance(
        req.govActor.name,
        req.govActor.role,
        result.mode === "PAYSTACK_CHECKOUT"
          ? `Manager initialized Paystack Checkout ₦${Number(amount).toLocaleString()} for ${result.user?.fullName}`
          : `Manager funded Main Wallet +₦${Number(amount).toLocaleString()} for ${result.user?.fullName} via ${gateway}`
      );
      persistNow();
      return res.json(result);
    } catch (err) {
      return res.status(err.statusCode || 400).json({
        error: err?.message || "Manager Main Wallet funding failed.",
      });
    }
  });

  router.post("/manager/deposits/:id/check-paystack", requireManagerOrAdmin, async (req, res) => {
    try {
      const result = await checkDepositPaystackStatusById(req.params.id);
      return res.json(result);
    } catch (err) {
      return res.status(err.statusCode || 502).json({
        error: err?.message || "Paystack status check failed.",
      });
    }
  });

  router.post("/manager/deposits/:id/decision", requireManagerOrAdmin, async (req, res) => {
    try {
      const result = await decideDepositRequestById({
        depositId: req.params.id,
        decision: req.body?.decision === "REJECT" ? "REJECT" : "APPROVE",
        adminNote: String(req.body?.adminNote || ""),
        confirmManualOverride: Boolean(req.body?.confirmManualOverride),
        actorLabel: `${req.govActor.name} (${req.govActor.role})`,
      });
      logGovernance(
        req.govActor.name,
        req.govActor.role,
        `${result.depositRequest.status} Main Wallet deposit ${result.depositRequest.reference} (₦${result.depositRequest.amount.toLocaleString()})`
      );
      persistNow();
      return res.json(result);
    } catch (err) {
      return res.status(err.statusCode || 400).json({
        error: err?.message || "Deposit decision failed.",
        ...(err.requiresManualOverride ? { requiresManualOverride: true } : {}),
        ...(err.depositRequest ? { paystackStatus: err.depositRequest.paystackStatus, depositRequest: err.depositRequest } : {}),
      });
    }
  });

  router.post("/manager/controls", requireManagerOrAdmin, (req, res) => {
    const cfg = adsgamonStore.governanceConfig;
    const { shopPosEnabled, agentCashInEnabled, vipSellerInstantPublish, agentMaxDailyFloat, dailyShiftTargetNgn } =
      req.body || {};

    if (shopPosEnabled !== undefined) cfg.shopPosEnabled = Boolean(shopPosEnabled);
    if (agentCashInEnabled !== undefined) cfg.agentCashInEnabled = Boolean(agentCashInEnabled);
    if (vipSellerInstantPublish !== undefined) cfg.vipSellerInstantPublish = Boolean(vipSellerInstantPublish);
    if (agentMaxDailyFloat !== undefined) {
      cfg.agentMaxDailyFloat = Math.max(50000, Number(agentMaxDailyFloat));
    }
    if (dailyShiftTargetNgn !== undefined) {
      cfg.dailyShiftTargetNgn = Math.max(100000, Number(dailyShiftTargetNgn));
    }

    logGovernance(
      req.govActor.name,
      req.govActor.role,
      `Manager Controls updated (ShopPOS=${cfg.shopPosEnabled}, AgentCashIn=${cfg.agentCashInEnabled}, InstantProDeals=${cfg.vipSellerInstantPublish})`
    );
    persistNow();
    res.json({ success: true, governanceConfig: cfg });
  });

  router.post("/manager/agencies/:id/topup", requireManagerOrAdmin, (req, res) => {
    const agency = (adsgamonStore.agencies || []).find((a) => a.id === req.params.id);
    if (!agency) return res.status(404).json({ error: "Agency not found." });

    const amount = Number(req.body?.amount || 0);
    if (!Number.isFinite(amount) || amount < 1000 || amount > 10000000) {
      return res.status(400).json({ error: "Float top-up must be between ₦1,000 and ₦10,000,000." });
    }
    agency.floatBalance = Number((agency.floatBalance + amount).toFixed(2));
    if (agency.id === "agy_master_01" && adsgamonStore.agent) {
      adsgamonStore.agent.walletBalance = Number((adsgamonStore.agent.walletBalance + amount).toFixed(2));
    }

    logGovernance(
      req.govActor.name,
      req.govActor.role,
      `Topped up Agency ${agency.code} float by ₦${amount.toLocaleString()}`
    );
    persistNow();
    res.json({ success: true, agency });
  });

  router.post("/manager/sub-agents/:code/toggle", requireManagerOrAdmin, (req, res) => {
    const sub = (adsgamonStore.agent?.subAgents || []).find((s) => s.code === req.params.code);
    if (!sub) return res.status(404).json({ error: "Sub-agent terminal not found." });
    sub.status = sub.status === "ACTIVE" ? "PAUSED" : "ACTIVE";
    logGovernance(req.govActor.name, req.govActor.role, `Toggled Sub-Agent ${sub.code} -> ${sub.status}`);
    persistNow();
    res.json({ success: true, subAgent: sub });
  });

  router.post("/manager/deals/:dealId/toggle", requireManagerOrAdmin, (req, res) => {
    const deal = adsgamonStore.sealedDeals.find((d) => d.id === req.params.dealId);
    if (!deal) return res.status(404).json({ error: "Deal not found." });
    const mode = String(req.body?.mode || "SEAL").toUpperCase();
    if (mode === "APPROVE") deal.approved = !deal.approved;
    else deal.sealed = !deal.sealed;
    logGovernance(
      req.govActor.name,
      req.govActor.role,
      `Manager ${mode === "APPROVE" ? "toggled approval" : "toggled seal"} on Deal "${deal.title}"`
    );
    persistNow();
    res.json({ success: true, deal });
  });

  router.post("/manager/sellers/:id/decision", requireManagerOrAdmin, (req, res) => {
    const agReq = adsgamonStore.agencyRequests.find((a) => a.id === req.params.id);
    if (!agReq) return res.status(404).json({ error: "Seller/Agency application not found." });
    const decision = String(req.body?.decision || "APPROVE").toUpperCase() === "REJECT" ? "REJECTED" : "APPROVED";
    agReq.status = decision;
    agReq.reviewedAt = new Date().toISOString();
    const u = adsgamonStore.users[agReq.userId];
    if (u && decision === "APPROVED") {
      u.isSeller = true;
      u.sellerTier = agReq.channelType === "AGENCY" ? "ELITE_AGENCY" : "VERIFIED_SELLER";
    }
    logGovernance(req.govActor.name, req.govActor.role, `Manager marked Seller ${agReq.businessName} -> ${decision}`);
    persistNow();
    res.json({ success: true, request: agReq });
  });

  router.post("/manager/checklist/:itemId/toggle", requireManagerOrAdmin, (req, res) => {
    const item = (adsgamonStore.managerChecklist || []).find((c) => c.id === req.params.itemId);
    if (!item) return res.status(404).json({ error: "Checklist item not found." });
    item.completed = !item.completed;
    item.updatedBy = req.govActor.name;
    item.updatedAt = new Date().toISOString();
    persistNow();
    res.json({ success: true, item, managerChecklist: adsgamonStore.managerChecklist });
  });

  // Keep requireAdministrator reference active for shared admin routes if needed
  void requireAdministrator;

  return router;
}
