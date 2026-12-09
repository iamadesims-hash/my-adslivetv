export function registerMarketplaceAndSellerRoutes({
  router,
  store,
  resolveUserId,
  getWallet,
  recordLedger,
  requireAdmin,
  persistState,
}) {
  if (!store.marketplaceOrders) store.marketplaceOrders = new Map();
  if (!store.sellerApplications) store.sellerApplications = new Map();

  // PUBLIC: List Buying Deals + Buyer's Personal Order Status + Seller Application Status
  router.get("/marketplace", (req, res) => {
    const userId = resolveUserId(req);
    const items = Array.from(store.marketplace.values()).map((item) => {
      const approvedOrder = Array.from(store.marketplaceOrders.values()).find(
        (o) => o.dealId === item.id && o.buyerId === userId && o.status === "APPROVED_RELEASED"
      );
      const pendingOrder = Array.from(store.marketplaceOrders.values()).find(
        (o) => o.dealId === item.id && o.buyerId === userId && o.status === "PENDING_ADMIN_APPROVAL"
      );
      const unlocked = Boolean(approvedOrder);
      return {
        ...item,
        unlocked,
        pendingApproval: Boolean(pendingOrder),
        orderId: approvedOrder?.orderId || pendingOrder?.orderId || null,
        secretCode: unlocked
          ? approvedOrder?.releasedCode || item.secretCode
          : "🔒 Released upon Admin Payment Approval",
      };
    });

    const myOrders = Array.from(store.marketplaceOrders.values())
      .filter((o) => o.buyerId === userId)
      .sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));

    const mySellerApp =
      Array.from(store.sellerApplications.values()).find((a) => a.userId === userId) || null;

    res.json({ ok: true, items, myOrders, mySellerApp });
  });

  // PUBLIC: Buyer Purchases Coupon -> Enters Escrow Pending Admin Payment Approval & Code Release
  router.post("/marketplace/buy", (req, res) => {
    const userId = resolveUserId(req);
    const { dealId, payWith = "CASH", paymentNote = "" } = req.body || {};
    const deal = store.marketplace.get(dealId);
    if (!deal) return res.status(404).json({ ok: false, error: "Coupon deal not found" });
    if (deal.stock <= 0) return res.status(400).json({ ok: false, error: "Deal sold out" });

    const existingApproved = Array.from(store.marketplaceOrders.values()).find(
      (o) => o.dealId === dealId && o.buyerId === userId && o.status === "APPROVED_RELEASED"
    );
    if (existingApproved) {
      return res.json({
        ok: true,
        alreadyUnlocked: true,
        secretCode: existingApproved.releasedCode || deal.secretCode,
        message: "Coupon already approved & released by Admin!",
      });
    }

    const existingPending = Array.from(store.marketplaceOrders.values()).find(
      (o) => o.dealId === dealId && o.buyerId === userId && o.status === "PENDING_ADMIN_APPROVAL"
    );
    if (existingPending) {
      return res.json({
        ok: true,
        pendingApproval: true,
        order: existingPending,
        message: `Order ${existingPending.orderId} is awaiting Admin payment approval & coupon release.`,
      });
    }

    const w = getWallet(userId);
    let amountPaid = 0;
    let currency = "CASH";

    if (payWith === "TOKENS") {
      if (w.points < deal.tokenCost) {
        return res.status(400).json({ ok: false, error: `Requires ★ ${deal.tokenCost} AdSCoins` });
      }
      w.points -= deal.tokenCost;
      amountPaid = deal.tokenCost;
      currency = "TOKENS";
      recordLedger(userId, "MARKETPLACE_BUY_ESCROW", "TOKENS", -deal.tokenCost, w.points + deal.tokenCost, w.points, deal.id, `Escrow: ${deal.title}`);
    } else {
      if (w.cash < deal.priceNgn) {
        return res.status(400).json({ ok: false, error: `Insufficient Cash balance (₦${deal.priceNgn.toLocaleString()} required)` });
      }
      const before = w.cash;
      w.cash -= deal.priceNgn;
      amountPaid = deal.priceNgn;
      currency = "CASH";
      recordLedger(userId, "MARKETPLACE_BUY_ESCROW", "CASH", -deal.priceNgn, before, w.cash, deal.id, `Escrow: ${deal.title}`);
    }

    deal.stock -= 1;
    const orderId = `ORD-${Date.now().toString(36).toUpperCase()}`;
    const order = {
      orderId,
      dealId: deal.id,
      dealTitle: deal.title,
      badge: deal.badge,
      buyerId: userId,
      sellerId: deal.sellerId,
      payWith: currency,
      amountPaid,
      paymentNote: String(paymentNote || "").trim(),
      status: "PENDING_ADMIN_APPROVAL",
      releasedCode: null,
      createdAt: new Date().toISOString(),
    };
    store.marketplaceOrders.set(orderId, order);
    persistState();

    res.json({
      ok: true,
      pendingApproval: true,
      order,
      wallet: w,
      message: `Payment submitted (${orderId})! Queued for Admin Payment Approval & Coupon Code Release.`,
    });
  });

  // PUBLIC: Apply to Become a Verified Seller
  router.post("/marketplace/apply-seller", (req, res) => {
    const userId = resolveUserId(req);
    const { brandName, specialty, contactHandle, sampleRecord, payoutDetails } = req.body || {};
    if (!brandName || !contactHandle) {
      return res.status(400).json({ ok: false, error: "Brand / Tipster name and Telegram/WhatsApp contact are required" });
    }

    const appId = `SELL-${Date.now().toString(36).toUpperCase()}`;
    const application = {
      appId,
      userId,
      brandName: String(brandName).trim(),
      specialty: String(specialty || "Football / Multi-Sport VIP").trim(),
      contactHandle: String(contactHandle).trim(),
      sampleRecord: String(sampleRecord || "").trim(),
      payoutDetails: String(payoutDetails || "").trim(),
      status: "PENDING_ADMIN_REVIEW",
      createdAt: new Date().toISOString(),
    };
    store.sellerApplications.set(appId, application);
    persistState();

    res.json({
      ok: true,
      application,
      message: `Seller application (${appId}) submitted! Admin will review and activate your seller seal.`,
    });
  });

  // ADMIN ONLY: Control Dashboard Data (Deals, Pending Orders, Seller Applications)
  router.get("/admin/marketplace/control", requireAdmin, (_req, res) => {
    res.json({
      ok: true,
      deals: Array.from(store.marketplace.values()),
      orders: Array.from(store.marketplaceOrders.values()).sort((a, b) =>
        (b.createdAt || "").localeCompare(a.createdAt || "")
      ),
      sellerApplications: Array.from(store.sellerApplications.values()).sort((a, b) =>
        (b.createdAt || "").localeCompare(a.createdAt || "")
      ),
    });
  });

  // ADMIN ONLY: Give / Release New Coupon Seal to Buyers
  router.post("/admin/marketplace/publish", requireAdmin, (req, res) => {
    const {
      title,
      description,
      badge = "GOLD_SEAL",
      priceNgn = 1000,
      tokenCost = 250,
      stock = 25,
      secretCode,
      sellerId = "Ade_D_Sims",
    } = req.body || {};
    if (!title || !secretCode) {
      return res.status(400).json({ ok: false, error: "Coupon title and secret booking/coupon code are required" });
    }
    const id = `deal-${Date.now().toString(36)}`;
    const deal = {
      id,
      title: String(title).trim(),
      description: String(description || "Official Admin-Released VIP Coupon Seal").trim(),
      badge,
      sellerId: String(sellerId || "Ade_D_Sims").trim(),
      sellerVerified: true,
      priceNgn: Math.max(0, Number(priceNgn)),
      tokenCost: Math.max(0, Number(tokenCost)),
      stock: Math.max(1, Number(stock)),
      soldCount: 0,
      secretCode: String(secretCode).trim(),
      unlockedBy: [],
      releasedByAdmin: true,
      createdAt: new Date().toISOString(),
    };
    store.marketplace.set(id, deal);
    persistState();
    res.json({ ok: true, deal, message: `Admin released coupon "${deal.title}" to marketplace!` });
  });

  // ADMIN ONLY: Approve Buyer Payment & Release Coupon Code
  router.post("/admin/marketplace/orders/:orderId/approve", requireAdmin, (req, res) => {
    const order = store.marketplaceOrders.get(req.params.orderId);
    if (!order) return res.status(404).json({ ok: false, error: "Order not found" });
    if (order.status === "APPROVED_RELEASED") {
      return res.json({ ok: true, order, message: "Order already approved & released" });
    }

    const deal = store.marketplace.get(order.dealId);
    const customCode = req.body?.customCode ? String(req.body.customCode).trim() : null;
    const finalCode = customCode || deal?.secretCode || "VIP-RELEASED-CODE";

    order.status = "APPROVED_RELEASED";
    order.releasedCode = finalCode;
    order.approvedAt = new Date().toISOString();

    if (deal) {
      deal.soldCount = Number(deal.soldCount || 0) + 1;
      if (!Array.isArray(deal.unlockedBy)) deal.unlockedBy = [];
      if (!deal.unlockedBy.includes(order.buyerId)) deal.unlockedBy.push(order.buyerId);

      if (order.payWith === "CASH" && order.sellerId) {
        const sellerWallet = getWallet(order.sellerId);
        const sellerShare = Math.round(Number(order.amountPaid || 0) * 0.95);
        const sBefore = sellerWallet.cash;
        sellerWallet.cash += sellerShare;
        recordLedger(order.sellerId, "MARKETPLACE_SALE_APPROVED", "CASH", sellerShare, sBefore, sellerWallet.cash, order.orderId, `Approved Sale (95%): ${order.dealTitle}`);
      }
    }

    persistState();
    res.json({ ok: true, order, message: `Payment approved! Coupon code "${finalCode}" released to @${order.buyerId}.` });
  });

  // ADMIN ONLY: Reject Payment & Refund Buyer
  router.post("/admin/marketplace/orders/:orderId/reject", requireAdmin, (req, res) => {
    const order = store.marketplaceOrders.get(req.params.orderId);
    if (!order) return res.status(404).json({ ok: false, error: "Order not found" });
    if (order.status !== "PENDING_ADMIN_APPROVAL") {
      return res.status(400).json({ ok: false, error: `Cannot reject order in status ${order.status}` });
    }

    const buyerWallet = getWallet(order.buyerId);
    if (order.payWith === "TOKENS") {
      const before = buyerWallet.points;
      buyerWallet.points += Number(order.amountPaid || 0);
      recordLedger(order.buyerId, "MARKETPLACE_REFUND", "TOKENS", Number(order.amountPaid || 0), before, buyerWallet.points, order.orderId, `Admin Refund: ${order.dealTitle}`);
    } else {
      const before = buyerWallet.cash;
      buyerWallet.cash += Number(order.amountPaid || 0);
      recordLedger(order.buyerId, "MARKETPLACE_REFUND", "CASH", Number(order.amountPaid || 0), before, buyerWallet.cash, order.orderId, `Admin Refund: ${order.dealTitle}`);
    }

    const deal = store.marketplace.get(order.dealId);
    if (deal) deal.stock += 1;

    order.status = "REJECTED_REFUNDED";
    order.rejectedReason = String(req.body?.reason || "Payment verification declined by Admin").trim();
    order.rejectedAt = new Date().toISOString();
    persistState();

    res.json({ ok: true, order, message: `Order ${order.orderId} rejected and buyer refunded.` });
  });

  // ADMIN ONLY: Approve / Reject Seller Application
  router.post("/admin/marketplace/sellers/:appId/decide", requireAdmin, (req, res) => {
    const app = store.sellerApplications.get(req.params.appId);
    if (!app) return res.status(404).json({ ok: false, error: "Seller application not found" });
    const decision = req.body?.decision === "APPROVED" ? "APPROVED" : "REJECTED";
    app.status = decision;
    app.reviewedAt = new Date().toISOString();

    if (decision === "APPROVED") {
      const w = getWallet(app.userId);
      w.kycStatus = "VERIFIED";
      w.verifiedSeller = true;
      w.sellerBrandName = app.brandName;
    }

    persistState();
    res.json({ ok: true, application: app, message: `Seller application ${app.appId} marked ${decision}.` });
  });
}
