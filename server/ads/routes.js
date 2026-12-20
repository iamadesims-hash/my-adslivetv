import crypto from "crypto";
import express from "express";
import {
  extractBearerOrAdminToken,
  getWallet,
  isAuthorizedAdminToken,
  persistNow as persistAdSGamOnNow,
  recordWalletTransaction,
  resolveVerifiedActorUser,
} from "../adsgamon/store.js";
import {
  VALID_EVENT_TYPES,
  VALID_FORMATS,
  VALID_NETWORKS,
  adsStore,
  getOrCreateUserAdStats,
  getPublicAdsConfig,
  logAdsAdmin,
  persistAdsNow,
  schedulePersistAds,
} from "./store.js";

function sanitizeSlotId(raw) {
  const clean = String(raw || "").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "_");
  return clean.slice(0, 64);
}

export function createGoogleAdsRouter({ adminSessionToken }) {
  const router = express.Router();

  function requireAdmin(req, res, next) {
    const token = extractBearerOrAdminToken(req);
    if (!isAuthorizedAdminToken(token, adminSessionToken, ["ADMINISTRATOR", "ADMIN"])) {
      return res.status(401).json({ error: "Admin session required for Google Ads & AdSense Ops." });
    }
    req.adminActor = "Ad Ops Admin";
    next();
  }

  // ------------------------------------------------------------------
  // 1. PUBLIC CONFIG & PLACEMENTS
  // ------------------------------------------------------------------
  router.get("/config", (_req, res) => {
    res.json(getPublicAdsConfig());
  });

  // ------------------------------------------------------------------
  // 2. REAL-TIME PER-AD TRACKING & EARNINGS CREDIT
  // ------------------------------------------------------------------
  router.post("/track", (req, res) => {
    const user = resolveVerifiedActorUser(req, null);
    const {
      slotId: rawSlotId,
      eventType: rawEventType = "VIEWABLE",
      network: rawNetwork,
      pagePath = "/",
      dedupKey = "",
    } = req.body || {};

    const slotId = sanitizeSlotId(rawSlotId);
    const slot = adsStore.slots.find((s) => s.slotId === slotId);
    if (!slot || !slot.enabled) {
      return res.status(404).json({ error: "Ad slot not found or disabled." });
    }

    const eventType = String(rawEventType || "VIEWABLE").toUpperCase();
    if (!VALID_EVENT_TYPES.includes(eventType)) {
      return res.status(400).json({ error: "Unsupported ad event type." });
    }

    const network = VALID_NETWORKS.includes(String(rawNetwork || "").toUpperCase())
      ? String(rawNetwork).toUpperCase()
      : slot.network;

    const cfg = adsStore.config;
    const fx = Math.max(100, Number(cfg.usdToNgnRate || 1580));
    const rpmUsd = Math.max(0, Number(slot.rpmEstimateUsd || 1.8));
    const estimatedRevenueUsd =
      eventType === "IMPRESSION" || eventType === "VIEWABLE"
        ? Number((rpmUsd / 1000).toFixed(6))
        : eventType === "CLICK"
        ? Number(Math.max(0.02, (rpmUsd / 1000) * 18).toFixed(6))
        : Number(Math.max(0.015, (rpmUsd / 1000) * 8).toFixed(6));

    // Update slot & global metrics
    if (eventType === "IMPRESSION") {
      slot.impressions += 1;
      adsStore.totals.impressions += 1;
    } else if (eventType === "VIEWABLE") {
      slot.viewables += 1;
      adsStore.totals.viewables += 1;
      if (slot.impressions < slot.viewables) {
        slot.impressions = slot.viewables;
        adsStore.totals.impressions = Math.max(adsStore.totals.impressions, adsStore.totals.viewables);
      }
    } else if (eventType === "CLICK") {
      slot.clicks += 1;
      adsStore.totals.clicks += 1;
    } else if (eventType === "REWARDED_COMPLETE") {
      slot.rewardedCompletions += 1;
      adsStore.totals.rewardedCompletions += 1;
    }

    slot.estimatedRevenueUsd = Number((slot.estimatedRevenueUsd + estimatedRevenueUsd).toFixed(6));
    adsStore.totals.estimatedRevenueUsd = Number(
      (adsStore.totals.estimatedRevenueUsd + estimatedRevenueUsd).toFixed(6)
    );

    let credited = false;
    let skipReason = null;
    let userShareNgn = 0;
    let coinsEarned = 0;
    let wallet = null;
    const receiptRef = `ad_${crypto.randomBytes(5).toString("hex")}`;

    if (user && cfg.userAdRewardsEnabled) {
      const stats = getOrCreateUserAdStats(user.id);
      const now = Date.now();
      const cooldownKey = `${slotId}:${eventType}`;
      const cooldownSec =
        eventType === "CLICK"
          ? Number(cfg.clickCooldownSec || 10)
          : eventType === "REWARDED_COMPLETE"
          ? Number(cfg.rewardedCooldownSec || 45)
          : Number(cfg.impressionCooldownSec || 12);

      const safeDedup = String(dedupKey || "").slice(0, 100);
      if (safeDedup && stats.lastDedupKeys[safeDedup]) {
        skipReason = "DUPLICATE_EVENT";
      } else if (stats.lastEventAt[cooldownKey] && now - stats.lastEventAt[cooldownKey] < cooldownSec * 1000) {
        skipReason = "COOLDOWN_ACTIVE";
      } else if (stats.todayEarnedNgn >= Number(cfg.dailyUserCapNgn || 3500)) {
        skipReason = "DAILY_AD_CAP_REACHED";
      } else {
        // Compute NGN payout (blend of slot base payout & revenue share cap)
        const baseNgn =
          eventType === "CLICK"
            ? Number(slot.rewardClickNgn ?? cfg.defaultClickNgn ?? 18)
            : eventType === "REWARDED_COMPLETE"
            ? Number(slot.format === "REWARDED" ? slot.rewardImpressionNgn : cfg.defaultRewardedNgn ?? 65)
            : eventType === "VIEWABLE" || eventType === "IMPRESSION"
            ? Number(slot.rewardImpressionNgn ?? cfg.defaultImpressionNgn ?? 1.5)
            : 0;

        // Share-based calculation using live FX rate (capped to safe ceiling)
        const shareFromRevNgn = Number(
          (estimatedRevenueUsd * fx * (Number(cfg.userRevenueSharePct || 35) / 100)).toFixed(2)
        );
        userShareNgn = Math.max(baseNgn, shareFromRevNgn);
        userShareNgn = Math.min(
          500,
          Math.max(0, Number(Math.min(userShareNgn, Number(cfg.dailyUserCapNgn || 3500) - stats.todayEarnedNgn).toFixed(2)))
        );

        coinsEarned =
          eventType === "REWARDED_COMPLETE"
            ? 40
            : eventType === "CLICK"
            ? 12
            : 2;

        if (userShareNgn > 0) {
          const bucket = cfg.walletBucket === "MAIN" ? "MAIN" : "BONUS";
          recordWalletTransaction({
            userId: user.id,
            type: "BONUS_CREDIT",
            walletBucket: bucket,
            delta: userShareNgn,
            coinsDelta: coinsEarned,
            gateway: "INTERNAL",
            metadata: {
              module: "GOOGLE_ADS_HUB",
              network,
              slotId,
              eventType,
              receiptRef,
            },
          });
          persistAdSGamOnNow();
          wallet = getWallet(user.id);

          stats.lastEventAt[cooldownKey] = now;
          if (safeDedup) stats.lastDedupKeys[safeDedup] = now;
          stats.todayEarnedNgn = Number((stats.todayEarnedNgn + userShareNgn).toFixed(2));
          stats.totalEarnedNgn = Number((stats.totalEarnedNgn + userShareNgn).toFixed(2));
          stats.totalCoins += coinsEarned;
          if (eventType === "IMPRESSION" || eventType === "VIEWABLE") stats.impressions += 1;
          if (eventType === "VIEWABLE") stats.viewables += 1;
          if (eventType === "CLICK") stats.clicks += 1;
          if (eventType === "REWARDED_COMPLETE") stats.rewardedCompletions += 1;

          stats.bySlot[slotId] = stats.bySlot[slotId] || { count: 0, ngn: 0, coins: 0 };
          stats.bySlot[slotId].count += 1;
          stats.bySlot[slotId].ngn = Number((stats.bySlot[slotId].ngn + userShareNgn).toFixed(2));
          stats.bySlot[slotId].coins += coinsEarned;

          stats.byNetwork[network] = stats.byNetwork[network] || { count: 0, ngn: 0 };
          stats.byNetwork[network].count += 1;
          stats.byNetwork[network].ngn = Number((stats.byNetwork[network].ngn + userShareNgn).toFixed(2));

          slot.userPayoutsNgn = Number((slot.userPayoutsNgn + userShareNgn).toFixed(2));
          adsStore.totals.totalUserPayoutsNgn = Number(
            (adsStore.totals.totalUserPayoutsNgn + userShareNgn).toFixed(2)
          );
          adsStore.totals.totalCoinsIssued += coinsEarned;
          credited = true;
        }
      }
    } else if (!user) {
      skipReason = "GUEST_VIEW";
    }

    const eventRecord = {
      id: receiptRef,
      userId: user?.id || null,
      slotId,
      slotName: slot.name,
      network,
      format: slot.format,
      eventType,
      pagePath: String(pagePath || "/").slice(0, 100),
      estimatedRevenueUsd,
      userShareNgn,
      coinsEarned,
      credited,
      createdAt: new Date().toISOString(),
    };
    adsStore.events.unshift(eventRecord);
    if (adsStore.events.length > 500) {
      adsStore.events = adsStore.events.slice(0, 500);
    }
    schedulePersistAds();

    res.json({
      ok: true,
      tracked: true,
      credited,
      skipReason,
      receipt: eventRecord,
      wallet,
    });
  });

  // ------------------------------------------------------------------
  // 3. SIGNED-IN USER AD EARNINGS BREAKDOWN
  // ------------------------------------------------------------------
  router.get("/my-earnings", (req, res) => {
    const user = resolveVerifiedActorUser(req, res);
    if (!user) return;
    const stats = getOrCreateUserAdStats(user.id);
    const recentReceipts = adsStore.events
      .filter((e) => e.userId === user.id && e.credited)
      .slice(0, 30);

    res.json({
      userId: user.id,
      todayEarnedNgn: stats.todayEarnedNgn,
      totalEarnedNgn: stats.totalEarnedNgn,
      totalCoins: stats.totalCoins,
      dailyCapNgn: Number(adsStore.config.dailyUserCapNgn || 3500),
      impressions: stats.impressions,
      viewables: stats.viewables,
      clicks: stats.clicks,
      rewardedCompletions: stats.rewardedCompletions,
      bySlot: stats.bySlot,
      byNetwork: stats.byNetwork,
      recentReceipts,
    });
  });

  // ------------------------------------------------------------------
  // 4. ISOLATED ADMIN AD OPS (Auto-blocked on adslivetv.xyz)
  // ------------------------------------------------------------------
  function buildAdminOverview() {
    const fx = Math.max(100, Number(adsStore.config.usdToNgnRate || 1580));
    const totalRevUsd = Number(adsStore.totals.estimatedRevenueUsd.toFixed(4));
    const totalRevNgn = Number((totalRevUsd * fx).toFixed(2));
    const totalPayoutNgn = Number(adsStore.totals.totalUserPayoutsNgn.toFixed(2));
    const netMarginNgn = Number((totalRevNgn - totalPayoutNgn).toFixed(2));
    const totalImps = Math.max(0, adsStore.totals.impressions);
    const ctrPct = totalImps > 0 ? Number(((adsStore.totals.clicks / totalImps) * 100).toFixed(2)) : 0;
    const viewablePct =
      totalImps > 0 ? Number(((adsStore.totals.viewables / totalImps) * 100).toFixed(1)) : 0;

    const networkSplit = {
      ADSENSE: { impressions: 0, clicks: 0, revenueUsd: 0, payoutsNgn: 0 },
      GAM: { impressions: 0, clicks: 0, revenueUsd: 0, payoutsNgn: 0 },
      HYBRID: { impressions: 0, clicks: 0, revenueUsd: 0, payoutsNgn: 0 },
    };
    for (const s of adsStore.slots) {
      const bucket = networkSplit[s.network] || networkSplit.HYBRID;
      bucket.impressions += s.impressions;
      bucket.clicks += s.clicks;
      bucket.revenueUsd = Number((bucket.revenueUsd + s.estimatedRevenueUsd).toFixed(4));
      bucket.payoutsNgn = Number((bucket.payoutsNgn + s.userPayoutsNgn).toFixed(2));
    }

    return {
      config: adsStore.config,
      kpis: {
        totalImpressions: adsStore.totals.impressions,
        totalViewables: adsStore.totals.viewables,
        viewablePct,
        totalClicks: adsStore.totals.clicks,
        ctrPct,
        rewardedCompletions: adsStore.totals.rewardedCompletions,
        estimatedRevenueUsd: totalRevUsd,
        estimatedRevenueNgn: totalRevNgn,
        totalUserPayoutsNgn: totalPayoutNgn,
        netMarginNgn,
        totalCoinsIssued: adsStore.totals.totalCoinsIssued,
      },
      networkSplit,
      slots: adsStore.slots,
      recentEvents: adsStore.events.slice(0, 40),
      adminLogs: adsStore.adminLogs.slice(0, 60),
    };
  }

  router.get("/admin/overview", requireAdmin, (_req, res) => {
    res.json(buildAdminOverview());
  });

  router.post("/admin/config", requireAdmin, (req, res) => {
    const b = req.body || {};
    const c = adsStore.config;

    if (b.adsenseEnabled !== undefined) c.adsenseEnabled = Boolean(b.adsenseEnabled);
    if (b.adsensePublisherId !== undefined) {
      const val = String(b.adsensePublisherId || "").trim();
      if (val && !/^(ca-)?pub-\d{10,20}$/i.test(val)) {
        return res.status(400).json({
          error: "AdSense Publisher ID must look like ca-pub-1234567890123456 (or leave blank).",
        });
      }
      c.adsensePublisherId = val ? (val.startsWith("ca-") ? val : `ca-${val}`) : "";
    }
    if (b.autoAdsEnabled !== undefined) c.autoAdsEnabled = Boolean(b.autoAdsEnabled);
    if (b.gamEnabled !== undefined) c.gamEnabled = Boolean(b.gamEnabled);
    if (b.gamNetworkCode !== undefined) {
      const code = String(b.gamNetworkCode || "").trim();
      if (code && !/^\d{4,20}$/.test(code)) {
        return res.status(400).json({
          error: "Google Ad Manager Network Code must be numeric (4–20 digits).",
        });
      }
      c.gamNetworkCode = code;
    }
    if (b.gamImaVastTagUrl !== undefined) {
      const url = String(b.gamImaVastTagUrl || "").trim();
      if (url && !/^https:\/\//i.test(url)) {
        return res.status(400).json({ error: "IMA VAST Tag URL must start with https://." });
      }
      c.gamImaVastTagUrl = url.slice(0, 500);
    }
    if (b.anchorAdsEnabled !== undefined) c.anchorAdsEnabled = Boolean(b.anchorAdsEnabled);
    if (b.vignetteAdsEnabled !== undefined) c.vignetteAdsEnabled = Boolean(b.vignetteAdsEnabled);
    if (b.rewardedAdsEnabled !== undefined) c.rewardedAdsEnabled = Boolean(b.rewardedAdsEnabled);
    if (b.userAdRewardsEnabled !== undefined) c.userAdRewardsEnabled = Boolean(b.userAdRewardsEnabled);
    if (b.walletBucket && ["BONUS", "MAIN"].includes(b.walletBucket)) {
      c.walletBucket = b.walletBucket;
    }
    if (b.usdToNgnRate !== undefined) {
      const r = Number(b.usdToNgnRate);
      if (Number.isFinite(r) && r >= 100 && r <= 10000) c.usdToNgnRate = Math.round(r);
    }
    if (b.userRevenueSharePct !== undefined) {
      const p = Number(b.userRevenueSharePct);
      if (Number.isFinite(p) && p >= 0 && p <= 95) c.userRevenueSharePct = Number(p.toFixed(1));
    }
    if (b.defaultImpressionNgn !== undefined) {
      c.defaultImpressionNgn = Math.max(0, Math.min(200, Number(b.defaultImpressionNgn) || 0));
    }
    if (b.defaultClickNgn !== undefined) {
      c.defaultClickNgn = Math.max(0, Math.min(500, Number(b.defaultClickNgn) || 0));
    }
    if (b.defaultRewardedNgn !== undefined) {
      c.defaultRewardedNgn = Math.max(0, Math.min(500, Number(b.defaultRewardedNgn) || 0));
    }
    if (b.dailyUserCapNgn !== undefined) {
      c.dailyUserCapNgn = Math.max(0, Math.min(50000, Math.round(Number(b.dailyUserCapNgn) || 0)));
    }
    if (b.customAdsTxtLines !== undefined) {
      c.customAdsTxtLines = String(b.customAdsTxtLines || "").slice(0, 4000);
    }
    c.updatedAt = new Date().toISOString();

    logAdsAdmin(
      req.adminActor,
      "AD_CONFIG_UPDATED",
      "GLOBAL",
      `AdSense=${c.adsenseEnabled ? c.adsensePublisherId || "pending" : "off"} · GAM=${c.gamEnabled ? c.gamNetworkCode || "pending" : "off"} · Share=${c.userRevenueSharePct}%`
    );
    persistAdsNow();
    res.json({ success: true, ...buildAdminOverview() });
  });

  router.post("/admin/slots", requireAdmin, (req, res) => {
    const b = req.body || {};
    const slotId = sanitizeSlotId(b.slotId);
    if (!slotId) {
      return res.status(400).json({ error: "Valid slotId is required." });
    }
    let slot = adsStore.slots.find((s) => s.slotId === slotId);
    const isNew = !slot;
    if (!slot) {
      slot = {
        slotId,
        name: String(b.name || slotId).slice(0, 80),
        network: VALID_NETWORKS.includes(b.network) ? b.network : "HYBRID",
        format: VALID_FORMATS.includes(b.format) ? b.format : "DISPLAY",
        placement: String(b.placement || "Custom Slot").slice(0, 80),
        adsenseSlotId: String(b.adsenseSlotId || "").trim().slice(0, 64),
        gamAdUnitPath: String(b.gamAdUnitPath || "").trim().slice(0, 160),
        sizes: Array.isArray(b.sizes) && b.sizes.length ? b.sizes : [[300, 250], [728, 90]],
        enabled: b.enabled !== undefined ? Boolean(b.enabled) : true,
        rpmEstimateUsd: Math.max(0, Math.min(500, Number(b.rpmEstimateUsd) || 1.8)),
        rewardImpressionNgn: Math.max(0, Math.min(500, Number(b.rewardImpressionNgn) || 1.5)),
        rewardClickNgn: Math.max(0, Math.min(1000, Number(b.rewardClickNgn) || 18)),
        impressions: 0,
        viewables: 0,
        clicks: 0,
        rewardedCompletions: 0,
        estimatedRevenueUsd: 0,
        userPayoutsNgn: 0,
        updatedAt: new Date().toISOString(),
      };
      adsStore.slots.push(slot);
    } else {
      if (b.name !== undefined) slot.name = String(b.name).slice(0, 80);
      if (VALID_NETWORKS.includes(b.network)) slot.network = b.network;
      if (VALID_FORMATS.includes(b.format)) slot.format = b.format;
      if (b.placement !== undefined) slot.placement = String(b.placement).slice(0, 80);
      if (b.adsenseSlotId !== undefined) slot.adsenseSlotId = String(b.adsenseSlotId).trim().slice(0, 64);
      if (b.gamAdUnitPath !== undefined) slot.gamAdUnitPath = String(b.gamAdUnitPath).trim().slice(0, 160);
      if (b.enabled !== undefined) slot.enabled = Boolean(b.enabled);
      if (b.rpmEstimateUsd !== undefined) {
        slot.rpmEstimateUsd = Math.max(0, Math.min(500, Number(b.rpmEstimateUsd) || 0));
      }
      if (b.rewardImpressionNgn !== undefined) {
        slot.rewardImpressionNgn = Math.max(0, Math.min(500, Number(b.rewardImpressionNgn) || 0));
      }
      if (b.rewardClickNgn !== undefined) {
        slot.rewardClickNgn = Math.max(0, Math.min(1000, Number(b.rewardClickNgn) || 0));
      }
      slot.updatedAt = new Date().toISOString();
    }

    logAdsAdmin(
      req.adminActor,
      isNew ? "AD_SLOT_CREATED" : "AD_SLOT_UPDATED",
      slotId,
      `${slot.network} ${slot.format} · Enabled=${slot.enabled} · eCPM=$${slot.rpmEstimateUsd}`
    );
    persistAdsNow();
    res.json({ success: true, slot, ...buildAdminOverview() });
  });

  return router;
}
