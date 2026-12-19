import crypto from "crypto";
import {
  adsgamonStore,
  DEFAULT_USER_ID,
  getWallet,
  persistNow,
  pushNotification,
  recordWalletTransaction,
} from "./store.js";
import { dispatchSocialAlerts } from "./socialNotifier.js";

export function getPaystackCredentials() {
  const secretKey = String(
    adsgamonStore.gatewayConfig.PAYSTACK_SECRET_KEY || process.env.PAYSTACK_SECRET_KEY || ""
  ).trim();
  const publicKey = String(
    adsgamonStore.gatewayConfig.PAYSTACK_PUBLIC_KEY || process.env.PAYSTACK_PUBLIC_KEY || ""
  ).trim();
  const mode = secretKey.startsWith("sk_live_")
    ? "LIVE"
    : secretKey.startsWith("sk_test_")
      ? "TEST"
      : secretKey
        ? "CONFIGURED"
        : "UNCONFIGURED";
  return { secretKey, publicKey, mode };
}

export async function paystackApiRequest(apiPath, options = {}) {
  const { secretKey } = getPaystackCredentials();
  if (!secretKey) {
    const err = new Error("PAYSTACK_SECRET_KEY is not configured.");
    err.statusCode = 400;
    throw err;
  }
  const cleanPath = apiPath.startsWith("/") ? apiPath : `/${apiPath}`;
  const res = await fetch(`https://api.paystack.co${cleanPath}`, {
    method: options.method || "GET",
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/json",
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
    signal: AbortSignal.timeout(6500),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json?.status === false) {
    const err = new Error(json?.message || `Paystack API error (${res.status})`);
    err.statusCode = res.status >= 400 && res.status < 600 ? res.status : 502;
    err.payload = json;
    throw err;
  }
  return json;
}

export function formatPaystackTxDetail(txData) {
  if (!txData || typeof txData !== "object") return null;
  return {
    id: txData.id ?? null,
    reference: txData.reference || "",
    status: txData.status || "unknown",
    amountNgn: Number(((txData.amount || 0) / 100).toFixed(2)),
    feesNgn: Number(((txData.fees || 0) / 100).toFixed(2)),
    currency: txData.currency || "NGN",
    channel: txData.channel || "",
    gatewayResponse: txData.gateway_response || "",
    paidAt: txData.paid_at || null,
    createdAt: txData.created_at || null,
    customerEmail: txData.customer?.email || "",
    customerCode: txData.customer?.customer_code || "",
    bank: txData.authorization?.bank || "",
    cardType: txData.authorization?.card_type || "",
    last4: txData.authorization?.last4 || "",
    brand: txData.authorization?.brand || "",
    domain: txData.domain || "",
  };
}

export function resolveSafeCallbackBase(req) {
  const fallbackBase = (process.env.APP_URL || "https://app.adslivetv.xyz").replace(/\/+$/, "");
  const rawOrigin = String(req?.headers?.origin || "").trim().replace(/\/+$/, "");
  let candidate = rawOrigin;
  if (!candidate && req?.headers?.referer) {
    try {
      const parsedRef = new URL(String(req.headers.referer));
      candidate = `${parsedRef.protocol}//${parsedRef.host}`;
    } catch {
      candidate = "";
    }
  }
  if (candidate) {
    try {
      const parsed = new URL(candidate);
      const host = parsed.hostname.toLowerCase();
      const isTrustedHost =
        host === "adslivetv.xyz" ||
        host.endsWith(".adslivetv.xyz") ||
        host.endsWith(".run.app") ||
        host === "localhost" ||
        host === "127.0.0.1";
      if ((parsed.protocol === "https:" || host === "localhost" || host === "127.0.0.1") && isTrustedHost) {
        return `${parsed.protocol}//${parsed.host}`;
      }
    } catch {
      // Fallback safely
    }
  }
  return fallbackBase;
}

export function applyDepositAndBonus({
  userId,
  amount,
  gateway,
  couponCode = "",
  applyWelcomeBonus = true,
  metadata = {},
}) {
  const { wallet, tx } = recordWalletTransaction({
    userId,
    type: "DEPOSIT",
    walletBucket: "MAIN",
    delta: amount,
    gateway,
    metadata: { channel: gateway, couponApplied: couponCode || null, ...metadata },
  });

  let bonusGranted = 0;
  const cleanCode = String(couponCode || "").trim().toUpperCase();
  if (cleanCode) {
    const cp = adsgamonStore.coupons.find((c) => c.code === cleanCode && c.active && !c.sealed);
    if (cp && amount >= cp.minDeposit && cp.usageCount < cp.maxUsage) {
      bonusGranted =
        cp.discountType === "BONUS_MATCH"
          ? Math.min(150000, Number(((amount * cp.value) / 100).toFixed(2)))
          : Number(cp.value);
      cp.usageCount += 1;
      recordWalletTransaction({
        userId,
        type: "BONUS_CREDIT",
        walletBucket: "BONUS",
        delta: bonusGranted,
        gateway: "INTERNAL",
        metadata: { trigger: "FUND_AND_COUPON", coupon: cp.code },
      });
      wallet.rolloverTarget += bonusGranted * cp.rolloverMult;
      wallet.welcomeBonusStatus = "ACTIVE_ROLLOVER";
    }
  } else if (applyWelcomeBonus && wallet.welcomeBonusStatus === "ELIGIBLE" && amount >= 1000) {
    bonusGranted = Math.min(100000, amount * 2);
    recordWalletTransaction({
      userId,
      type: "BONUS_CREDIT",
      walletBucket: "BONUS",
      delta: bonusGranted,
      gateway: "INTERNAL",
      metadata: { trigger: "ACTIVATE_BY_FUNDING_200PCT" },
    });
    wallet.rolloverTarget += bonusGranted * 5;
    wallet.welcomeBonusStatus = "ACTIVE_ROLLOVER";
  }
  return { wallet, tx, bonusGranted };
}

export async function initializePaystackCheckoutForUser({
  req,
  user,
  amount,
  email = "",
  couponCode = "",
  initiatedBy = null,
}) {
  adsgamonStore.depositRequests = adsgamonStore.depositRequests || [];
  const numAmount = Number(amount);
  if (!Number.isFinite(numAmount) || numAmount < 100 || numAmount > 50000000) {
    const err = new Error("Paystack checkout amount must be between ₦100 and ₦50,000,000.");
    err.statusCode = 400;
    throw err;
  }

  const rawEmail = String(email || user.email || "").trim();
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail) ? rawEmail : "player@adsgamon.ng";
  const cleanCoupon = String(couponCode || "").trim().toUpperCase();
  const { secretKey, publicKey, mode } = getPaystackCredentials();
  if (!secretKey) {
    const err = new Error(
      "PAYSTACK_SECRET_KEY is not configured. Configure your live Paystack key in Admin Gateways."
    );
    err.statusCode = 400;
    throw err;
  }

  const reference = `PSK_${Date.now()}_${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
  const callbackBase = resolveSafeCallbackBase(req);
  const callbackUrl = `${callbackBase}/adsgamon?paystack_ref=${encodeURIComponent(reference)}`;

  const json = await paystackApiRequest("/transaction/initialize", {
    method: "POST",
    body: {
      email: validEmail,
      amount: Math.round(numAmount * 100),
      reference,
      currency: "NGN",
      callback_url: callbackUrl,
      channels: ["card", "bank", "ussd", "qr", "mobile_money", "bank_transfer"],
      metadata: {
        userId: user.id,
        userName: user.fullName || "AdSGamOn Player",
        couponCode: cleanCoupon || undefined,
        initiatedBy: initiatedBy || user.fullName || "PLAYER",
        platform: "AdSLiveTv-AdSGamOn",
      },
    },
  });

  const resData = json.data || {};
  const finalRef = resData.reference || reference;
  const nowIso = new Date().toISOString();

  const depReq = {
    id: `dep_${crypto.randomBytes(4).toString("hex")}`,
    reference: finalRef,
    accessCode: resData.access_code || "",
    authorizationUrl: resData.authorization_url || "",
    userId: user.id,
    userName: user.fullName || "AdSGamOn Player",
    email: validEmail,
    amount: numAmount,
    gateway: "PAYSTACK",
    couponCode: cleanCoupon,
    mode,
    paystackStatus: "initialized",
    paystackDetails: null,
    submittedForApproval: Boolean(initiatedBy),
    status: initiatedBy ? "PENDING_APPROVAL" : "AWAITING_CHECKOUT",
    credited: false,
    adminNote: initiatedBy ? `Checkout initialized by ${initiatedBy}` : "",
    reviewedBy: null,
    reviewedAt: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  adsgamonStore.depositRequests.unshift(depReq);
  if (adsgamonStore.depositRequests.length > 150) {
    adsgamonStore.depositRequests = adsgamonStore.depositRequests.slice(0, 150);
  }

  adsgamonStore.webhookLogs.unshift({
    id: `whk_${crypto.randomBytes(4).toString("hex")}`,
    provider: "PAYSTACK",
    event: initiatedBy ? "admin.charge.initialize" : "charge.initialize",
    reference: finalRef,
    amount: numAmount,
    status: "INITIALIZED",
    createdAt: nowIso,
  });
  persistNow();

  return {
    success: true,
    reference: finalRef,
    accessCode: resData.access_code || "",
    authorizationUrl: resData.authorization_url || "",
    callbackUrl,
    publicKey,
    amount: numAmount,
    currency: "NGN",
    mode,
    email: validEmail,
    depositRequest: depReq,
  };
}

export async function executePrivilegedFundMainWallet({
  req,
  actorLabel,
  userId,
  amount,
  gateway = "ADMIN_DESK",
  mode = "DIRECT_CREDIT",
  couponCode = "",
  reference = "",
  email = "",
  applyBonus = false,
  note = "",
}) {
  adsgamonStore.depositRequests = adsgamonStore.depositRequests || [];
  const targetUser = adsgamonStore.users[userId];
  if (!targetUser) {
    const err = new Error("Target player account not found.");
    err.statusCode = 404;
    throw err;
  }

  const numAmount = Number(amount);
  if (!Number.isFinite(numAmount) || numAmount < 100 || numAmount > 50000000) {
    const err = new Error("Main Wallet funding amount must be between ₦100 and ₦50,000,000.");
    err.statusCode = 400;
    throw err;
  }

  const cleanGateway = String(gateway || "ADMIN_DESK").trim().toUpperCase();
  const cleanMode = String(mode || "DIRECT_CREDIT").trim().toUpperCase();
  const cleanCoupon = String(couponCode || "").trim().toUpperCase();
  const cleanNote = String(note || "").trim() || `Funded via ${actorLabel}`;

  if (cleanMode === "PAYSTACK_CHECKOUT" || (cleanGateway === "PAYSTACK" && cleanMode !== "DIRECT_CREDIT")) {
    const paystackSession = await initializePaystackCheckoutForUser({
      req,
      user: targetUser,
      amount: numAmount,
      email: email || targetUser.email,
      couponCode: cleanCoupon,
      initiatedBy: actorLabel,
    });
    pushNotification({
      category: "WALLET",
      title: `Admin Paystack Checkout Created: ₦${numAmount.toLocaleString()}`,
      message: `${actorLabel} initialized Paystack checkout (${paystackSession.reference}) for ${targetUser.fullName}.`,
      severity: "info",
    });
    persistNow();
    return {
      success: true,
      mode: "PAYSTACK_CHECKOUT",
      paystackSession,
      depositRequest: paystackSession.depositRequest,
      wallet: getWallet(targetUser.id),
      bonusGranted: 0,
      user: targetUser,
    };
  }

  const cleanRef =
    String(reference || "").trim() ||
    `FND_${Date.now()}_${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
  const nowIso = new Date().toISOString();

  let wallet;
  let tx;
  let bonusGranted = 0;

  if (applyBonus || cleanCoupon) {
    const resBonus = applyDepositAndBonus({
      userId: targetUser.id,
      amount: numAmount,
      gateway: cleanGateway,
      couponCode: cleanCoupon,
      applyWelcomeBonus: Boolean(applyBonus),
      metadata: {
        gatewayRef: cleanRef,
        fundedBy: actorLabel,
        note: cleanNote,
      },
    });
    wallet = resBonus.wallet;
    tx = resBonus.tx;
    bonusGranted = resBonus.bonusGranted;
  } else {
    const resDirect = recordWalletTransaction({
      userId: targetUser.id,
      type: "DEPOSIT",
      walletBucket: "MAIN",
      delta: numAmount,
      gateway: cleanGateway,
      metadata: {
        gatewayRef: cleanRef,
        fundedBy: actorLabel,
        note: cleanNote,
      },
    });
    wallet = resDirect.wallet;
    tx = resDirect.tx;
  }

  const depReq = {
    id: `dep_${crypto.randomBytes(4).toString("hex")}`,
    reference: cleanRef,
    accessCode: "",
    authorizationUrl: "",
    userId: targetUser.id,
    userName: targetUser.fullName || "AdSGamOn Player",
    email: targetUser.email || "player@adsgamon.ng",
    amount: numAmount,
    gateway: cleanGateway,
    couponCode: cleanCoupon,
    mode: "LIVE",
    paystackStatus: cleanGateway === "PAYSTACK" ? "verified_admin" : "admin_funded",
    paystackDetails: null,
    submittedForApproval: true,
    status: "APPROVED",
    credited: true,
    adminNote: cleanNote,
    reviewedBy: actorLabel,
    reviewedAt: nowIso,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  adsgamonStore.depositRequests.unshift(depReq);
  if (adsgamonStore.depositRequests.length > 150) {
    adsgamonStore.depositRequests = adsgamonStore.depositRequests.slice(0, 150);
  }

  adsgamonStore.webhookLogs.unshift({
    id: `whk_${crypto.randomBytes(4).toString("hex")}`,
    provider: cleanGateway,
    event: "admin.wallet.fund",
    reference: cleanRef,
    amount: numAmount,
    status: "CREDITED_BY_ADMIN",
    createdAt: nowIso,
  });

  pushNotification({
    category: "WALLET",
    title: `Main Wallet Funded: ₦${numAmount.toLocaleString()}`,
    message: `${actorLabel} funded ${targetUser.fullName}'s Main Wallet via ${cleanGateway}${bonusGranted > 0 ? ` (+₦${bonusGranted.toLocaleString()} bonus)` : ""}.`,
    severity: "success",
  });
  persistNow();

  dispatchSocialAlerts({
    eventType: "ADMIN_FUND_MAIN_WALLET",
    category: "WALLET",
    title: `Main Wallet Funded: ₦${numAmount.toLocaleString()}`,
    message: `${actorLabel} credited ${targetUser.fullName} (${cleanRef}) via ${cleanGateway}.`,
    metadata: { userId: targetUser.id, reference: cleanRef, amount: numAmount, fundedBy: actorLabel },
  }).catch(() => {});

  return {
    success: true,
    mode: "DIRECT_CREDIT",
    bonusGranted,
    wallet,
    tx,
    depositRequest: depReq,
    user: targetUser,
  };
}

export async function checkDepositPaystackStatusById(depositId) {
  adsgamonStore.depositRequests = adsgamonStore.depositRequests || [];
  const dep = adsgamonStore.depositRequests.find((d) => d.id === depositId);
  if (!dep) {
    const err = new Error("Deposit funding request not found.");
    err.statusCode = 404;
    throw err;
  }

  if (dep.gateway !== "PAYSTACK") {
    return { success: true, depositRequest: dep, paystackDetails: dep.paystackDetails || null };
  }

  const json = await paystackApiRequest(`/transaction/verify/${encodeURIComponent(dep.reference)}`);
  const txData = json?.data;
  if (txData) {
    dep.paystackStatus = String(txData.status || dep.paystackStatus || "unknown");
    dep.paystackDetails = formatPaystackTxDetail(txData);
    if (txData.status === "success" && Number(txData.amount || 0) > 0 && !dep.credited) {
      dep.amount = Number((Number(txData.amount) / 100).toFixed(2));
    }
    dep.updatedAt = new Date().toISOString();
    persistNow();
  }
  return {
    success: true,
    depositRequest: dep,
    paystackDetails: dep.paystackDetails || null,
  };
}

export async function decideDepositRequestById({
  depositId,
  decision = "APPROVE",
  adminNote = "",
  confirmManualOverride = false,
  actorLabel = "ADMIN",
}) {
  adsgamonStore.depositRequests = adsgamonStore.depositRequests || [];
  const dep = adsgamonStore.depositRequests.find((d) => d.id === depositId);
  if (!dep) {
    const err = new Error("Main wallet funding request not found.");
    err.statusCode = 404;
    throw err;
  }

  const cleanDecision = decision === "REJECT" ? "REJECTED" : "APPROVED";
  if (dep.status === "APPROVED" || dep.credited) {
    const err = new Error("Funding request already approved and credited.");
    err.statusCode = 400;
    throw err;
  }
  if (dep.status === "REJECTED") {
    const err = new Error("Funding request already rejected.");
    err.statusCode = 400;
    throw err;
  }

  const nowIso = new Date().toISOString();
  if (cleanDecision === "REJECTED") {
    dep.status = "REJECTED";
    dep.adminNote = String(adminNote || "").trim() || `Rejected by ${actorLabel}`;
    dep.reviewedBy = actorLabel;
    dep.reviewedAt = nowIso;
    dep.updatedAt = nowIso;

    pushNotification({
      category: "WALLET",
      title: `Main Wallet Funding Rejected: ₦${dep.amount.toLocaleString()}`,
      message: `${dep.userName} (${dep.reference}) marked REJECTED by ${actorLabel}.`,
      severity: "warning",
    });
    persistNow();

    return {
      success: true,
      depositRequest: dep,
      wallet: getWallet(dep.userId || DEFAULT_USER_ID),
    };
  }

  if (dep.gateway === "PAYSTACK" && !adsgamonStore.riskConfig.sandboxMode) {
    const { secretKey } = getPaystackCredentials();
    if (secretKey) {
      try {
        const json = await paystackApiRequest(`/transaction/verify/${encodeURIComponent(dep.reference)}`);
        const txData = json?.data;
        if (txData) {
          dep.paystackStatus = String(txData.status || dep.paystackStatus || "unknown");
          dep.paystackDetails = formatPaystackTxDetail(txData);
          if (txData.status === "success" && Number(txData.amount || 0) > 0) {
            dep.amount = Number((Number(txData.amount) / 100).toFixed(2));
          }
          dep.updatedAt = nowIso;
          persistNow();
        }
      } catch (err) {
        dep.paystackStatus = dep.paystackStatus || "unverified";
        if (!confirmManualOverride) {
          const overrideErr = new Error(
            `Paystack verification returned: ${err?.message || "not completed"}. Confirm manual approval if payment was confirmed outside Paystack.`
          );
          overrideErr.statusCode = 409;
          overrideErr.requiresManualOverride = true;
          overrideErr.depositRequest = dep;
          throw overrideErr;
        }
      }

      if (dep.paystackStatus !== "success" && !confirmManualOverride) {
        const overrideErr = new Error(
          `Paystack status is "${dep.paystackStatus}" (not yet "success"). Confirm manual approval only if payment was received.`
        );
        overrideErr.statusCode = 409;
        overrideErr.requiresManualOverride = true;
        overrideErr.depositRequest = dep;
        throw overrideErr;
      }
    }
  }

  const { wallet, tx, bonusGranted } = applyDepositAndBonus({
    userId: dep.userId || DEFAULT_USER_ID,
    amount: dep.amount,
    gateway: dep.gateway,
    couponCode: dep.couponCode,
    metadata: {
      gatewayRef: dep.reference,
      depositRequestId: dep.id,
      approvedBy: actorLabel,
      paystackStatus: dep.paystackStatus,
      ...(dep.paystackDetails ? { paystackDetails: dep.paystackDetails } : {}),
    },
  });

  dep.status = "APPROVED";
  dep.credited = true;
  dep.adminNote = String(adminNote || "").trim() || `Accepted & credited by ${actorLabel}`;
  dep.reviewedBy = actorLabel;
  dep.reviewedAt = nowIso;
  dep.updatedAt = nowIso;

  adsgamonStore.webhookLogs.unshift({
    id: `whk_${crypto.randomBytes(4).toString("hex")}`,
    provider: dep.gateway,
    event: "admin.deposit.approve",
    reference: dep.reference,
    amount: dep.amount,
    status: "APPROVED_CREDITED",
    createdAt: nowIso,
  });

  pushNotification({
    category: "WALLET",
    title: `Main Wallet Credited: ₦${dep.amount.toLocaleString()}`,
    message: `${actorLabel} approved ${dep.gateway} ref ${dep.reference}${bonusGranted > 0 ? ` + ₦${bonusGranted.toLocaleString()} bonus` : ""}.`,
    severity: "success",
  });
  persistNow();

  dispatchSocialAlerts({
    eventType: "DEPOSIT_APPROVED",
    category: "WALLET",
    title: `Deposit Approved: ₦${dep.amount.toLocaleString()}`,
    message: `${dep.userName} (${dep.reference}) accepted by ${actorLabel}.`,
    metadata: { depositId: dep.id, reference: dep.reference, status: "APPROVED", amount: dep.amount },
  }).catch(() => {});

  return {
    success: true,
    depositRequest: dep,
    bonusGranted,
    wallet,
    tx,
  };
}
