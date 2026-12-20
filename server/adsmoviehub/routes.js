import express from "express";
import crypto from "crypto";
import {
  isValidHttpOrAssetUrl,
  movieHubStore,
  persistMovieHubNow,
  sanitizeSafeUrl,
  sortCatalogOriginalsFirst,
} from "./store.js";
import {
  buildDirectStreamChannels,
  searchExternalMoviesAndSeries,
  syncRealtimeMoviesAndSeries,
} from "./realtimeSync.js";
import { awardExpressEarning } from "../earnings-express/engine.js";
import {
  adsgamonStore,
  DEFAULT_USER_ID,
  extractBearerOrAdminToken,
  getWallet,
  isAuthorizedAdminToken,
  maskSecret,
  persistNow as persistAdSGamOnNow,
  pushNotification,
  recordWalletTransaction,
  resolveVerifiedActorUser,
} from "../adsgamon/store.js";
import { dispatchSocialAlerts } from "../adsgamon/socialNotifier.js";

let movieSyncWorkerStarted = false;

export function createAdSMovieHubRouter({ adminSessionToken }) {
  const router = express.Router();

  if (!movieSyncWorkerStarted) {
    movieSyncWorkerStarted = true;
    syncRealtimeMoviesAndSeries({ force: false }).catch((err) =>
      console.warn("Initial AdSMovieHub sync:", err?.message || err)
    );
  }

  function requireMovieHubAdmin(req, res, next) {
    const token = extractBearerOrAdminToken(req);
    const authorized = isAuthorizedAdminToken(token, adminSessionToken, ["ADMINISTRATOR", "ADMIN"]);
    if (authorized) {
      req.adminActor = authorized.actor;
      return next();
    }
    return res.status(401).json({ error: "Admin authorization required for media & risk controls." });
  }

  function resolveUser(req, res = null) {
    return resolveVerifiedActorUser(req, res);
  }

  function isUserVip(user) {
    const plan = String(user?.subscriptionPlan || user?.vipTier || "").toUpperCase();
    return plan === "VIP" || plan === "PREMIUM" || plan === "GOLD";
  }

  function getActivePurchaseForUser(userId, titleId) {
    const nowMs = Date.now();
    return movieHubStore.purchases.find((p) => {
      if (p.userId !== userId || p.titleId !== titleId || p.status !== "ACTIVE") return false;
      if (p.expiresAt && Date.parse(p.expiresAt) <= nowMs) {
        p.status = "EXPIRED";
        return false;
      }
      return true;
    });
  }

  function computeAccess(title, user) {
    if (title.status !== "PUBLISHED") {
      return { unlocked: false, accessReason: title.status, activePurchase: null };
    }
    if (title.priceTier === "FREE" || title.priceTier === "AVOD") {
      return { unlocked: true, accessReason: title.priceTier, activePurchase: null };
    }
    const activePurchase = user ? getActivePurchaseForUser(user.id, title.id) : null;
    if (activePurchase) {
      return { unlocked: true, accessReason: activePurchase.purchaseType, activePurchase };
    }
    if (title.priceTier === "VIP_ONLY" && isUserVip(user)) {
      return { unlocked: true, accessReason: "VIP_PASS", activePurchase: null };
    }
    return { unlocked: false, accessReason: "LOCKED", activePurchase: null };
  }

  function serializeTitleForUser(title, user, includeDetail = false) {
    const access = computeAccess(title, user);
    const vipDiscountedRent = isUserVip(user) ? Math.round(title.rentPriceNgn * 0.7) : title.rentPriceNgn;
    const vipDiscountedBuy = isUserVip(user) ? Math.round(title.buyPriceNgn * 0.75) : title.buyPriceNgn;
    const myReaction = user ? movieHubStore.userReactions[`${user.id}:${title.id}`] || null : null;

    const base = {
      id: title.id,
      title: title.title,
      tagline: title.tagline,
      synopsis: title.synopsis,
      type: title.type,
      genre: title.genre,
      releaseYear: title.releaseYear,
      runtimeMinutes: title.runtimeMinutes,
      ageRating: title.ageRating,
      imdbScore: title.imdbScore,
      qualityBadge: title.qualityBadge,
      posterAsset: title.posterAsset,
      posterUrl: title.posterUrl,
      backdropAsset: title.backdropAsset,
      backdropUrl: title.backdropUrl,
      cardAccent: title.cardAccent,
      isFeaturedHero: title.isFeaturedHero,
      trendingRank: title.trendingRank,
      priceTier: title.priceTier,
      rentPriceNgn: title.rentPriceNgn,
      buyPriceNgn: title.buyPriceNgn,
      effectiveRentNgn: vipDiscountedRent,
      effectiveBuyNgn: vipDiscountedBuy,
      rentHours: title.rentHours,
      creatorId: title.creatorId,
      creatorName: title.creatorName,
      creatorSharePct: title.creatorSharePct,
      viewsCount: title.viewsCount,
      likesCount: title.likesCount,
      dislikesCount: title.dislikesCount,
      myReaction,
      trailerUrl: title.trailerUrl,
      youtubeTrailerUrl: title.youtubeTrailerUrl || "",
      isFullMovie: Boolean(
        title.isFullMovie ||
          title.sourceProvider === "ARCHIVE_ORG" ||
          title.sourceProvider === "YOUTUBE_FULL"
      ),
      sourceProvider: title.sourceProvider,
      eventCategory: title.eventCategory || "",
      eventDate: title.eventDate || "",
      eventTime: title.eventTime || "",
      eventVenueOrNetwork: title.eventVenueOrNetwork || "",
      status: title.status,
      downloadable: title.downloadable,
      fileSizeMb: title.fileSizeMb,
      episodeCount: Array.isArray(title.episodes) ? title.episodes.length : 0,
      unlocked: access.unlocked,
      accessReason: access.accessReason,
      purchaseExpiresAt: access.activePurchase?.expiresAt || null,
      createdAt: title.createdAt,
      updatedAt: title.updatedAt,
    };

    if (!includeDetail) return base;

    return {
      ...base,
      streamUrl: access.unlocked ? title.streamUrl : title.trailerUrl,
      fallbackMp4: access.unlocked ? title.fallbackMp4 : title.trailerUrl,
      qualityStreams: access.unlocked ? title.qualityStreams : { Preview: title.trailerUrl },
      subtitles: (title.subtitles || [])
        .map((track) => ({
          ...track,
          cues: (track.cues || []).filter((c) => !String(c).includes("AdSMovieHub Cloud")),
        }))
        .filter((track) => track.cues.length > 0),
      introStartSec: title.introStartSec || 0,
      introEndSec: title.introEndSec || 0,
      chapters: title.chapters || [],
      xrayCast: title.xrayCast || [],
      episodes: (title.episodes || []).map((ep) => ({
        ...ep,
        streamUrl: access.unlocked ? ep.streamUrl : title.trailerUrl,
        fallbackMp4: access.unlocked ? ep.fallbackMp4 : title.trailerUrl,
      })),
    };
  }

  function buildMaskedMediaCredentials() {
    const c = movieHubStore.apiCredentials;
    return {
      TMDB_API_KEY: { configured: Boolean(c.TMDB_API_KEY), masked: maskSecret(c.TMDB_API_KEY) },
      OMDB_API_KEY: { configured: Boolean(c.OMDB_API_KEY), masked: maskSecret(c.OMDB_API_KEY) },
      YOUTUBE_API_KEY: { configured: Boolean(c.YOUTUBE_API_KEY), masked: maskSecret(c.YOUTUBE_API_KEY) },
      CDN_DRM_SECRET: { configured: Boolean(c.CDN_DRM_SECRET), masked: maskSecret(c.CDN_DRM_SECRET) },
    };
  }

  function buildCreatorLeaderboard() {
    const statsByCreator = {};
    for (const p of movieHubStore.purchases) {
      if (p.status !== "ACTIVE") continue;
      if (!statsByCreator[p.creatorId]) statsByCreator[p.creatorId] = { sales: 0, revenue: 0 };
      statsByCreator[p.creatorId].sales += 1;
      statsByCreator[p.creatorId].revenue += Number(p.creatorPayoutNgn || 0);
    }
    return Object.values(adsgamonStore.users)
      .filter((u) => u.isSeller || Number(u.creatorEarnings || 0) > 0 || statsByCreator[u.id])
      .sort((a, b) => Number(b.creatorEarnings || 0) - Number(a.creatorEarnings || 0))
      .slice(0, 10)
      .map((u, idx) => ({
        rank: idx + 1,
        userId: u.id,
        fullName: u.fullName,
        sellerTier: u.sellerTier || "STUDIO_PARTNER",
        totalSales: statsByCreator[u.id]?.sales || 0,
        creatorEarnings: Number(u.creatorEarnings || 0),
      }));
  }

  // 1. BOOTSTRAP
  router.get("/bootstrap", async (req, res) => {
    const apiTitleCount = movieHubStore.catalog.filter(
      (t) => t.status === "PUBLISHED" && t.sourceProvider !== "STUDIO_ORIGINAL"
    ).length;
    const hasLiveEvents = Array.isArray(movieHubStore.liveEvents) && movieHubStore.liveEvents.length > 0;
    if (apiTitleCount < 6 || !hasLiveEvents) {
      await Promise.race([
        syncRealtimeMoviesAndSeries({ force: true }).catch(() => {}),
        new Promise((resolve) => setTimeout(resolve, 4000)),
      ]);
    } else {
      syncRealtimeMoviesAndSeries({ force: false }).catch(() => {});
    }

    const user = resolveUser(req, res);
    if (!user) return;
    const wallet = getWallet(user.id);
    const published = sortCatalogOriginalsFirst(
      movieHubStore.catalog.filter((t) => t.status === "PUBLISHED")
    );

    const serialized = published.map((t) => serializeTitleForUser(t, user, true));
    const userPurchases = movieHubStore.purchases.filter((p) => p.userId === user.id);
    const userDownloads = movieHubStore.downloads.filter((d) => d.userId === user.id);
    const userWatchlist = movieHubStore.watchlist[user.id] || [];
    const continueWatching = Object.values(movieHubStore.watchProgress)
      .filter((wp) => wp.userId === user.id && wp.positionSec > 0)
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
      .slice(0, 10);

    res.json({
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        subscriptionPlan: user.subscriptionPlan || "Free",
        vipTier: user.vipTier || "Bronze",
        isVip: isUserVip(user),
      },
      wallet,
      catalog: serialized,
      directChannels: buildDirectStreamChannels(serialized),
      liveEvents: movieHubStore.liveEvents || [],
      purchases: userPurchases,
      downloads: userDownloads,
      watchlist: userWatchlist,
      continueWatching,
      comments: movieHubStore.comments.slice(0, 50),
      creatorLeaderboard: buildCreatorLeaderboard(),
      syncStatus: movieHubStore.syncStatus,
      publicRiskPolicy: {
        enforceDrmTokens: movieHubStore.mediaRiskConfig.enforceDrmTokens,
        antiPiracyWatermark: movieHubStore.mediaRiskConfig.antiPiracyWatermark,
        maxConcurrentStreams: movieHubStore.mediaRiskConfig.maxConcurrentStreams,
        maxDownloadsPerUser: movieHubStore.mediaRiskConfig.maxDownloadsPerUser,
      },
    });
  });

  // 1B. FULL-TIME DIRECT STREAM CHANNELS (TMDB + iTunes Top Charts + TVMaze Live + Archive Full Movies + OMDb)
  router.get("/direct-streams", async (req, res) => {
    const force = req.query.force === "true";
    if (force) {
      await syncRealtimeMoviesAndSeries({ force: true }).catch(() => {});
    }
    const user = resolveUser(req, res);
    if (!user) return;
    const published = sortCatalogOriginalsFirst(
      movieHubStore.catalog.filter((t) => t.status === "PUBLISHED")
    );
    const serialized = published.map((t) => serializeTitleForUser(t, user, true));
    const channels = buildDirectStreamChannels(serialized);
    res.json({
      provider: movieHubStore.syncStatus.lastProvider,
      updatedAt: movieHubStore.syncStatus.lastSyncAt || new Date().toISOString(),
      channels,
    });
  });

  // 2. REAL-TIME NEW RELEASE SYNC
  router.post("/sync", async (_req, res) => {
    const result = await syncRealtimeMoviesAndSeries({ force: true });
    res.json({ success: true, ...result });
  });

  // 2B. LIVE GLOBAL MULTI-API MOVIE & SERIES SEARCH (TMDB + OMDb + iTunes + TVMaze + YouTube)
  router.get("/search-external", async (req, res) => {
    const q = String(req.query.q || "").trim();
    if (q.length < 2) {
      return res.json({ success: true, query: q, providersUsed: [], results: [] });
    }
    const user = resolveUser(req, res);
    if (!user) return;
    const { providersUsed } = await searchExternalMoviesAndSeries(q);
    const qLower = q.toLowerCase();
    const matching = sortCatalogOriginalsFirst(movieHubStore.catalog).filter((t) => {
      if (t.status !== "PUBLISHED") return false;
      const hay = `${t.title} ${t.tagline} ${t.genre.join(" ")} ${t.creatorName}`.toLowerCase();
      return hay.includes(qLower);
    });
    res.json({
      success: true,
      query: q,
      providersUsed,
      results: matching.map((t) => serializeTitleForUser(t, user, true)),
    });
  });

  // 3. TITLE DETAIL
  router.get("/catalog/:id", (req, res) => {
    const user = resolveUser(req, res);
    if (!user) return;
    const title = movieHubStore.catalog.find((t) => t.id === req.params.id && t.status === "PUBLISHED");
    if (!title) return res.status(404).json({ error: "Title not found or currently unavailable." });
    const comments = movieHubStore.comments.filter((c) => c.titleId === title.id).slice(0, 40);
    res.json({
      title: serializeTitleForUser(title, user, true),
      comments,
    });
  });

  // 4. WATCH PROGRESS + AVOD CREATOR MICRO-PAYOUT
  router.post("/progress", (req, res) => {
    const user = resolveUser(req, res);
    if (!user) return;
    const { titleId, episodeId = null, positionSec = 0, durationSec = 0, isNewPlay = false } = req.body || {};
    const title = movieHubStore.catalog.find((t) => t.id === titleId && t.status === "PUBLISHED");
    if (!title) return res.status(404).json({ error: "Title not found." });

    const key = episodeId ? `${user.id}:${titleId}:${episodeId}` : `${user.id}:${titleId}`;
    movieHubStore.watchProgress[key] = {
      userId: user.id,
      titleId,
      episodeId,
      positionSec: Math.max(0, Math.round(Number(positionSec) || 0)),
      durationSec: Math.max(1, Math.round(Number(durationSec) || title.runtimeMinutes * 60)),
      updatedAt: new Date().toISOString(),
    };

    if (isNewPlay) {
      title.viewsCount = Number(title.viewsCount || 0) + 1;
      if (title.priceTier === "AVOD" || title.priceTier === "FREE") {
        const creator = adsgamonStore.users[title.creatorId];
        if (creator) {
          creator.creatorEarnings = Number((Number(creator.creatorEarnings || 0) + 15).toFixed(2));
          persistAdSGamOnNow();
        }
      }
    }

    persistMovieHubNow();
    res.json({ success: true, progress: movieHubStore.watchProgress[key], viewsCount: title.viewsCount });
  });

  // 5. WATCHLIST TOGGLE
  router.post("/watchlist/toggle", (req, res) => {
    const user = resolveUser(req, res);
    if (!user) return;
    const { titleId } = req.body || {};
    if (!titleId) return res.status(400).json({ error: "titleId required." });
    const list = movieHubStore.watchlist[user.id] || [];
    const exists = list.includes(titleId);
    movieHubStore.watchlist[user.id] = exists
      ? list.filter((id) => id !== titleId)
      : [titleId, ...list.filter((id) => id !== titleId)];
    persistMovieHubNow();
    res.json({ success: true, watchlist: movieHubStore.watchlist[user.id], added: !exists });
  });

  // 6. PURCHASE / RENT / BUY-TO-OWN (WALLET OR ADSCOIN + CREATOR REVENUE SHARE + RISK VELOCITY CHECK)
  router.post("/purchase", (req, res) => {
    const user = resolveUser(req, res);
    if (!user) return;
    const { titleId, purchaseType = "RENT", paymentBucket = "MAIN" } = req.body || {};
    const title = movieHubStore.catalog.find((t) => t.id === titleId && t.status === "PUBLISHED");
    if (!title) return res.status(404).json({ error: "Movie or series not found." });

    const access = computeAccess(title, user);
    if (access.unlocked && access.accessReason === "BUY") {
      return res.status(400).json({ error: "You already own permanent access to this title." });
    }

    const mode = purchaseType === "BUY" ? "BUY" : "RENT";
    const baseAmount = mode === "BUY" ? Number(title.buyPriceNgn || 3500) : Number(title.rentPriceNgn || 1200);
    const finalNgn =
      mode === "BUY"
        ? isUserVip(user)
          ? Math.round(baseAmount * 0.75)
          : baseAmount
        : isUserVip(user)
          ? Math.round(baseAmount * 0.7)
          : baseAmount;

    if (finalNgn <= 0) {
      return res.status(400).json({ error: "This title is already free to stream." });
    }

    // Risk spend limit check
    const spentLast24h = movieHubStore.purchases
      .filter((p) => p.userId === user.id && Date.now() - Date.parse(p.createdAt) < 86400000)
      .reduce((acc, p) => acc + Number(p.amountPaidNgn || 0), 0);

    if (spentLast24h + finalNgn > Number(movieHubStore.mediaRiskConfig.autoLockFraudSpendLimit || 100000)) {
      movieHubStore.mediaRiskFlags.unshift({
        id: `flg_${crypto.randomBytes(4).toString("hex")}`,
        titleId: title.id,
        titleName: title.title,
        reporterUserId: user.id,
        reporterName: user.fullName,
        reason: "HIGH_VELOCITY_SPEND",
        detail: `24h spend ₦${(spentLast24h + finalNgn).toLocaleString()} exceeded threshold.`,
        severity: "HIGH",
        status: "OPEN",
        createdAt: new Date().toISOString(),
        resolvedAt: null,
      });
      persistMovieHubNow();
      return res.status(403).json({
        error: "Purchase blocked by Anti-Fraud Spend Limit. Contact Admin Risk Control to raise threshold.",
      });
    }

    let adscoinUsed = 0;
    try {
      if (paymentBucket === "ADSCOIN") {
        adscoinUsed = finalNgn;
        recordWalletTransaction({
          userId: user.id,
          type: "MARKETPLACE_BUY",
          walletBucket: "ADSCOIN",
          delta: -adscoinUsed,
          gateway: "INTERNAL",
          metadata: { titleId: title.id, titleName: title.title, mode },
        });
      } else {
        const bucket = paymentBucket === "BONUS" ? "BONUS" : "MAIN";
        recordWalletTransaction({
          userId: user.id,
          type: "MARKETPLACE_BUY",
          walletBucket: bucket,
          delta: -finalNgn,
          gateway: "INTERNAL",
          metadata: { titleId: title.id, titleName: title.title, mode },
        });
      }
    } catch (err) {
      return res.status(400).json({ error: err.message || "Insufficient balance." });
    }

    const sharePct = Number(title.creatorSharePct || movieHubStore.mediaRiskConfig.creatorRevenueSharePct || 70);
    const creatorPayoutNgn = Number(((finalNgn * sharePct) / 100).toFixed(2));
    const creator = adsgamonStore.users[title.creatorId];
    if (creator) {
      creator.creatorEarnings = Number((Number(creator.creatorEarnings || 0) + creatorPayoutNgn).toFixed(2));
      recordWalletTransaction({
        userId: creator.id,
        type: "CREATOR_PAYOUT",
        walletBucket: "MAIN",
        delta: creatorPayoutNgn,
        gateway: "INTERNAL",
        metadata: { movieTitle: title.title, buyerId: user.id, sharePct },
      });
    }

    const expiresAt =
      mode === "RENT"
        ? new Date(Date.now() + Number(title.rentHours || 48) * 3600000).toISOString()
        : null;

    const purchase = {
      id: `mp_${crypto.randomBytes(5).toString("hex")}`,
      userId: user.id,
      userName: user.fullName,
      titleId: title.id,
      titleName: title.title,
      purchaseType: mode,
      amountPaidNgn: finalNgn,
      adscoinUsed,
      creatorId: title.creatorId,
      creatorPayoutNgn,
      status: "ACTIVE",
      expiresAt,
      createdAt: new Date().toISOString(),
    };
    movieHubStore.purchases.unshift(purchase);

    pushNotification({
      category: "DEAL",
      title: `${mode === "BUY" ? "Owned Forever" : "48h Rental"}: ${title.title}`,
      message: `Unlocked via ${paymentBucket} (${finalNgn.toLocaleString()} NGN). Ready for 4K streaming & offline download.`,
      severity: "success",
    });

    persistMovieHubNow();
    persistAdSGamOnNow();

    res.json({
      success: true,
      purchase,
      title: serializeTitleForUser(title, user, true),
      wallet: getWallet(user.id),
    });
  });

  // 7. MOVIEBOX OFFLINE DOWNLOAD QUEUE + REAL DOWNLOADABLE MANIFEST
  router.post("/download/queue", (req, res) => {
    const user = resolveUser(req, res);
    if (!user) return;
    const { titleId, episodeId = null, quality = "1080p HD" } = req.body || {};
    const title = movieHubStore.catalog.find((t) => t.id === titleId && t.status === "PUBLISHED");
    if (!title) return res.status(404).json({ error: "Title not found." });
    if (!title.downloadable) return res.status(400).json({ error: "Offline downloads disabled for this release." });

    const access = computeAccess(title, user);
    if (!access.unlocked) {
      return res.status(403).json({ error: "Rent, Buy, or activate VIP Pass to download this title offline." });
    }

    const activeDownloads = movieHubStore.downloads.filter((d) => d.userId === user.id && d.status !== "EXPIRED");
    if (activeDownloads.length >= Number(movieHubStore.mediaRiskConfig.maxDownloadsPerUser || 10)) {
      return res.status(400).json({
        error: `Download slot limit reached (${movieHubStore.mediaRiskConfig.maxDownloadsPerUser} titles). Remove an older download first.`,
      });
    }

    const ep = episodeId && Array.isArray(title.episodes) ? title.episodes.find((e) => e.id === episodeId) : null;
    const baseMb = ep ? Number(ep.fileSizeMb || 620) : Number(title.fileSizeMb || 1200);
    const sizeMultiplier = quality.includes("4K") ? 1.45 : quality.includes("480p") ? 0.42 : quality.includes("720p") ? 0.68 : 1;
    const sizeMb = Math.round(baseMb * sizeMultiplier);

    const existing = activeDownloads.find((d) => d.titleId === title.id && (d.episodeId || null) === (episodeId || null));
    if (existing) {
      existing.quality = quality;
      existing.fileSizeMb = sizeMb;
      existing.progress = 100;
      existing.status = "READY";
      persistMovieHubNow();
      return res.json({ success: true, download: existing, downloads: activeDownloads });
    }

    const drmSecret = movieHubStore.apiCredentials.CDN_DRM_SECRET || "adsmoviehub-drm";
    const licenseToken = `DRM-${crypto
      .createHmac("sha256", drmSecret)
      .update(`${user.id}:${title.id}:${Date.now()}`)
      .digest("hex")
      .slice(0, 16)
      .toUpperCase()}`;

    const item = {
      id: `dl_${crypto.randomBytes(4).toString("hex")}`,
      userId: user.id,
      titleId: title.id,
      episodeId: ep ? ep.id : null,
      titleName: ep ? `${title.title} · S${ep.seasonNumber}E${ep.episodeNumber} ${ep.title}` : title.title,
      quality,
      fileSizeMb: sizeMb,
      progress: 100,
      status: "READY",
      licenseToken,
      createdAt: new Date().toISOString(),
    };
    movieHubStore.downloads.unshift(item);
    persistMovieHubNow();

    let expressReward = null;
    try {
      const rewardRes = awardExpressEarning({
        userId: user.id,
        displayName: user.fullName || user.email,
        actionType: "DOWNLOAD_EXPRESS",
        source: "moviehub",
        itemId: `${title.id}:${episodeId || "film"}`,
        label: `Downloaded ${item.titleName}`,
      });
      if (rewardRes?.credited) expressReward = rewardRes.event;
    } catch {
      // non-blocking reward hook
    }

    res.json({
      success: true,
      download: item,
      expressReward,
      downloads: movieHubStore.downloads.filter((d) => d.userId === user.id),
    });
  });

  router.get("/download/:id/manifest", (req, res) => {
    const user = resolveUser(req, res);
    if (!user) return;
    const dl = movieHubStore.downloads.find((d) => d.id === req.params.id);
    if (!dl || dl.userId !== user.id) {
      return res.status(404).json({ error: "Offline download record not found." });
    }
    const title = movieHubStore.catalog.find((t) => t.id === dl.titleId);
    if (!title) return res.status(404).json({ error: "Media source missing." });
    const access = computeAccess(title, user);
    if (!access.unlocked) {
      return res.status(403).json({ error: "Entitlement expired. Re-verify purchase to export offline package." });
    }

    const ep = dl.episodeId && Array.isArray(title.episodes) ? title.episodes.find((e) => e.id === dl.episodeId) : null;
    const payload = {
      platform: "AdSMovieHub Offline Container",
      downloadId: dl.id,
      licenseToken: dl.licenseToken,
      drmEnforced: movieHubStore.mediaRiskConfig.enforceDrmTokens,
      titleId: title.id,
      title: dl.titleName,
      quality: dl.quality,
      fileSizeMb: dl.fileSizeMb,
      streamSource: ep ? ep.fallbackMp4 || ep.streamUrl : title.qualityStreams?.[dl.quality] || title.fallbackMp4 || title.streamUrl,
      subtitles: title.subtitles || [],
      expiresAt: access.activePurchase?.expiresAt || null,
      exportedAt: new Date().toISOString(),
    };
    const safeFile = dl.titleName.replace(/[^a-z0-9]+/gi, "_").toLowerCase();
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${safeFile}_offline_pack.json"`);
    res.send(JSON.stringify(payload, null, 2));
  });

  router.delete("/download/:id", (req, res) => {
    const user = resolveUser(req, res);
    if (!user) return;
    const idx = movieHubStore.downloads.findIndex((d) => d.id === req.params.id && d.userId === user.id);
    if (idx === -1) return res.status(404).json({ error: "Download item not found." });
    movieHubStore.downloads.splice(idx, 1);
    persistMovieHubNow();
    res.json({ success: true, downloads: movieHubStore.downloads.filter((d) => d.userId === user.id) });
  });

  // 8. YOUTUBE / WATCH PARTY: REACT, COMMENT, CREATOR TIP, & REPORT FLAG
  router.post("/titles/:id/react", (req, res) => {
    const user = resolveUser(req, res);
    if (!user) return;
    const { reaction } = req.body || {}; // "LIKE" | "DISLIKE"
    const title = movieHubStore.catalog.find((t) => t.id === req.params.id);
    if (!title) return res.status(404).json({ error: "Title not found." });

    const key = `${user.id}:${title.id}`;
    const prev = movieHubStore.userReactions[key] || null;
    const next = reaction === "DISLIKE" ? "DISLIKE" : "LIKE";

    if (prev === next) {
      delete movieHubStore.userReactions[key];
      if (next === "LIKE") title.likesCount = Math.max(0, title.likesCount - 1);
      else title.dislikesCount = Math.max(0, title.dislikesCount - 1);
    } else {
      if (prev === "LIKE") title.likesCount = Math.max(0, title.likesCount - 1);
      if (prev === "DISLIKE") title.dislikesCount = Math.max(0, title.dislikesCount - 1);
      movieHubStore.userReactions[key] = next;
      if (next === "LIKE") title.likesCount += 1;
      else title.dislikesCount += 1;
    }

    persistMovieHubNow();
    res.json({
      success: true,
      likesCount: title.likesCount,
      dislikesCount: title.dislikesCount,
      myReaction: movieHubStore.userReactions[key] || null,
    });
  });

  router.post("/titles/:id/comment", (req, res) => {
    const user = resolveUser(req, res);
    if (!user) return;
    const { text = "", timestampSec = 0, rating = 5, isWatchParty = false } = req.body || {};
    const title = movieHubStore.catalog.find((t) => t.id === req.params.id);
    if (!title) return res.status(404).json({ error: "Title not found." });
    const cleanText = String(text).trim().slice(0, 400);
    if (!cleanText) return res.status(400).json({ error: "Comment message cannot be empty." });

    const comment = {
      id: `cmt_${crypto.randomBytes(4).toString("hex")}`,
      titleId: title.id,
      userId: user.id,
      userName: user.fullName,
      text: cleanText,
      timestampSec: Math.max(0, Math.round(Number(timestampSec) || 0)),
      rating: Math.min(5, Math.max(1, Number(rating) || 5)),
      tipAmountNgn: 0,
      isWatchParty: Boolean(isWatchParty),
      createdAt: new Date().toISOString(),
    };
    movieHubStore.comments.unshift(comment);
    if (movieHubStore.comments.length > 200) movieHubStore.comments = movieHubStore.comments.slice(0, 200);
    persistMovieHubNow();
    res.json({ success: true, comment, comments: movieHubStore.comments.filter((c) => c.titleId === title.id) });
  });

  router.post("/titles/:id/tip", (req, res) => {
    const user = resolveUser(req, res);
    if (!user) return;
    const { amountNgn = 500, message = "SuperChat Creator Tip!", timestampSec = 0 } = req.body || {};
    const title = movieHubStore.catalog.find((t) => t.id === req.params.id);
    if (!title) return res.status(404).json({ error: "Title not found." });

    const amount = Math.max(100, Math.min(250000, Math.round(Number(amountNgn) || 0)));
    try {
      recordWalletTransaction({
        userId: user.id,
        type: "MARKETPLACE_BUY",
        walletBucket: "MAIN",
        delta: -amount,
        gateway: "INTERNAL",
        metadata: { creatorTipFor: title.title, creatorName: title.creatorName },
      });
    } catch (err) {
      return res.status(400).json({ error: err.message || "Insufficient balance for creator tip." });
    }

    const creator = adsgamonStore.users[title.creatorId];
    const creatorCut = Number(((amount * 85) / 100).toFixed(2));
    if (creator) {
      creator.creatorEarnings = Number((Number(creator.creatorEarnings || 0) + creatorCut).toFixed(2));
      recordWalletTransaction({
        userId: creator.id,
        type: "CREATOR_PAYOUT",
        walletBucket: "MAIN",
        delta: creatorCut,
        gateway: "INTERNAL",
        metadata: { tipFrom: user.fullName, title: title.title },
      });
    }

    const comment = {
      id: `cmt_${crypto.randomBytes(4).toString("hex")}`,
      titleId: title.id,
      userId: user.id,
      userName: user.fullName,
      text: String(message).trim().slice(0, 240) || "SuperChat Creator Tip!",
      timestampSec: Math.max(0, Math.round(Number(timestampSec) || 0)),
      rating: 5,
      tipAmountNgn: amount,
      isWatchParty: true,
      createdAt: new Date().toISOString(),
    };
    movieHubStore.comments.unshift(comment);
    persistMovieHubNow();
    persistAdSGamOnNow();

    res.json({
      success: true,
      comment,
      wallet: getWallet(user.id),
      comments: movieHubStore.comments.filter((c) => c.titleId === title.id),
    });
  });

  router.post("/titles/:id/report", (req, res) => {
    const user = resolveUser(req, res);
    if (!user) return;
    const { reason = "DMCA_COPYRIGHT", detail = "" } = req.body || {};
    const title = movieHubStore.catalog.find((t) => t.id === req.params.id);
    if (!title) return res.status(404).json({ error: "Title not found." });

    const flag = {
      id: `flg_${crypto.randomBytes(4).toString("hex")}`,
      titleId: title.id,
      titleName: title.title,
      reporterUserId: user.id,
      reporterName: user.fullName,
      reason: String(reason).slice(0, 60),
      detail: String(detail || "User flagged media for admin review.").slice(0, 300),
      severity: reason === "DMCA_COPYRIGHT" || reason === "PIRACY_LEAK" ? "HIGH" : "MEDIUM",
      status: "OPEN",
      createdAt: new Date().toISOString(),
      resolvedAt: null,
    };
    movieHubStore.mediaRiskFlags.unshift(flag);
    persistMovieHubNow();
    res.json({ success: true, flag });
  });

  // ============================================================================
  // PROTECTED ADMIN CONTROL & MEDIA RISK ENDPOINTS
  // ============================================================================
  router.get("/admin/overview", requireMovieHubAdmin, (_req, res) => {
    const totalRevenueNgn = movieHubStore.purchases
      .filter((p) => p.status === "ACTIVE")
      .reduce((acc, p) => acc + Number(p.amountPaidNgn || 0), 0);
    const totalCreatorPayoutNgn = movieHubStore.purchases
      .filter((p) => p.status === "ACTIVE")
      .reduce((acc, p) => acc + Number(p.creatorPayoutNgn || 0), 0);

    res.json({
      catalog: movieHubStore.catalog,
      purchases: movieHubStore.purchases.slice(0, 120),
      downloadsCount: movieHubStore.downloads.length,
      mediaRiskConfig: movieHubStore.mediaRiskConfig,
      mediaRiskFlags: movieHubStore.mediaRiskFlags.slice(0, 80),
      credentials: buildMaskedMediaCredentials(),
      syncStatus: movieHubStore.syncStatus,
      metrics: {
        totalTitles: movieHubStore.catalog.length,
        publishedTitles: movieHubStore.catalog.filter((t) => t.status === "PUBLISHED").length,
        totalRevenueNgn,
        totalCreatorPayoutNgn,
        openFlags: movieHubStore.mediaRiskFlags.filter((f) => f.status === "OPEN").length,
      },
    });
  });

  router.post("/admin/titles", requireMovieHubAdmin, async (req, res) => {
    const b = req.body || {};
    const titleText = String(b.title || "").trim();
    if (!titleText) return res.status(400).json({ error: "Movie or Series title is required." });

    if (b.streamUrl && !isValidHttpOrAssetUrl(b.streamUrl)) {
      return res.status(400).json({ error: "Provide a valid http/https video stream URL." });
    }
    const streamUrl = b.streamUrl
      ? String(b.streamUrl).trim()
      : "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8";

    if (b.trailerUrl && !isValidHttpOrAssetUrl(b.trailerUrl)) {
      return res.status(400).json({ error: "Trailer URL must be a valid http/https URL." });
    }
    if (b.backdropUrl && !isValidHttpOrAssetUrl(b.backdropUrl)) {
      return res.status(400).json({ error: "Backdrop URL must be a valid http/https URL." });
    }

    const posterUrl = b.posterUrl ? sanitizeSafeUrl(b.posterUrl) : "";
    if (b.posterUrl && !posterUrl) {
      return res.status(400).json({ error: "Poster URL must be valid http/https or safe asset path." });
    }

    const type = ["MOVIE", "SERIES", "DOCUMENTARY", "SHORTS"].includes(b.type) ? b.type : "MOVIE";
    const priceTier = ["FREE", "AVOD", "RENT_BUY", "VIP_ONLY"].includes(b.priceTier)
      ? b.priceTier
      : "RENT_BUY";

    const id = `${type === "SERIES" ? "ser" : "mov"}_${crypto.randomBytes(4).toString("hex")}`;
    const trailerUrl = sanitizeSafeUrl(
      b.trailerUrl,
      "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4"
    );

    const genres = Array.isArray(b.genre)
      ? b.genre
      : String(b.genre || "Action,Drama")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);

    const created = {
      id,
      title: titleText,
      tagline: String(b.tagline || "Exclusive Premiere on AdSMovieHub").trim(),
      synopsis: String(b.synopsis || "High-definition feature release uploaded via AdSMovieHub Admin Studio.").trim(),
      type,
      genre: genres.length > 0 ? genres : ["Drama"],
      releaseYear: Number(b.releaseYear || 2026),
      runtimeMinutes: Math.max(1, Number(b.runtimeMinutes || 110)),
      ageRating: String(b.ageRating || "16+"),
      imdbScore: Math.min(10, Math.max(1, Number(b.imdbScore || 8.2))),
      qualityBadge: String(b.qualityBadge || "4K UHD"),
      posterAsset: ["orbital", "lagos", "crown", "meridian", "vault", "stadium"].includes(b.posterAsset)
        ? b.posterAsset
        : "lagos",
      posterUrl,
      backdropAsset: "orbital",
      backdropUrl: sanitizeSafeUrl(b.backdropUrl),
      cardAccent: "#FACC15",
      isFeaturedHero: Boolean(b.isFeaturedHero),
      trendingRank: 1,
      priceTier,
      rentPriceNgn: priceTier === "FREE" || priceTier === "AVOD" ? 0 : Math.max(0, Number(b.rentPriceNgn ?? 1500)),
      buyPriceNgn: priceTier === "FREE" || priceTier === "AVOD" ? 0 : Math.max(0, Number(b.buyPriceNgn ?? 4200)),
      rentHours: Number(b.rentHours || 48),
      creatorId: String(b.creatorId || "usr_creator_02"),
      creatorName: String(b.creatorName || "AdSMovieHub Studio"),
      creatorSharePct: Math.min(95, Math.max(10, Number(b.creatorSharePct ?? movieHubStore.mediaRiskConfig.creatorRevenueSharePct))),
      viewsCount: 0,
      likesCount: 0,
      dislikesCount: 0,
      trailerUrl,
      streamUrl,
      fallbackMp4: sanitizeSafeUrl(b.fallbackMp4, trailerUrl),
      qualityStreams: {
        [String(b.qualityBadge || "4K UHD")]: streamUrl,
        "1080p HD": streamUrl,
        "480p Saver": sanitizeSafeUrl(b.fallbackMp4, trailerUrl),
      },
      subtitles: [{ lang: "EN", label: "English (CC)", cues: ["[00:00] Studio master audio verified."] }],
      introStartSec: 8,
      introEndSec: 25,
      chapters: [{ title: "Opening", startSec: 0 }],
      xrayCast: [],
      episodes:
        type === "SERIES"
          ? [
              {
                id: `ep_${crypto.randomBytes(3).toString("hex")}`,
                seasonNumber: 1,
                episodeNumber: 1,
                title: String(b.episodeTitle || "Episode 1: Pilot"),
                synopsis: String(b.synopsis || "Opening episode."),
                runtimeMinutes: Number(b.runtimeMinutes || 48),
                streamUrl,
                fallbackMp4: sanitizeSafeUrl(b.fallbackMp4, trailerUrl),
                fileSizeMb: Number(b.fileSizeMb || 680),
              },
            ]
          : [],
      sourceProvider: "STUDIO_ORIGINAL",
      externalId: id,
      status: "PUBLISHED",
      downloadable: b.downloadable !== false,
      fileSizeMb: Number(b.fileSizeMb || 1350),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    movieHubStore.catalog.unshift(created);
    pushNotification({
      category: "NEWS",
      title: `New Premiere Uploaded: ${created.title}`,
      message: `${created.type} (${created.qualityBadge}) now live on AdSMovieHub.`,
      severity: "info",
    });
    persistMovieHubNow();

    dispatchSocialAlerts({
      eventType: "MOVIEHUB_NEW_UPLOAD",
      category: "DEAL",
      title: `AdSMovieHub Premiere: ${created.title}`,
      message: `Now streaming in ${created.qualityBadge} · ${created.priceTier === "FREE" ? "FREE" : `₦${created.rentPriceNgn.toLocaleString()} Rent`}`,
      metadata: { titleId: created.id, type: created.type },
    }).catch(() => {});

    res.json({ success: true, title: created });
  });

  router.patch("/admin/titles/:id", requireMovieHubAdmin, (req, res) => {
    const title = movieHubStore.catalog.find((t) => t.id === req.params.id);
    if (!title) return res.status(404).json({ error: "Title not found." });

    const b = req.body || {};
    if (typeof b.priceTier === "string" && ["FREE", "AVOD", "RENT_BUY", "VIP_ONLY"].includes(b.priceTier)) {
      title.priceTier = b.priceTier;
    }
    if (b.rentPriceNgn !== undefined) title.rentPriceNgn = Math.max(0, Number(b.rentPriceNgn));
    if (b.buyPriceNgn !== undefined) title.buyPriceNgn = Math.max(0, Number(b.buyPriceNgn));
    if (typeof b.isFeaturedHero === "boolean") title.isFeaturedHero = b.isFeaturedHero;
    if (typeof b.downloadable === "boolean") title.downloadable = b.downloadable;
    if (typeof b.status === "string" && ["PUBLISHED", "SUSPENDED", "DMCA_TAKEDOWN"].includes(b.status)) {
      title.status = b.status;
    }

    if (b.newEpisode && typeof b.newEpisode === "object") {
      const epUrl = sanitizeSafeUrl(b.newEpisode.streamUrl, title.streamUrl);
      if (!epUrl) return res.status(400).json({ error: "Episode streamUrl must be http/https." });
      if (!Array.isArray(title.episodes)) title.episodes = [];
      title.episodes.push({
        id: `ep_${crypto.randomBytes(4).toString("hex")}`,
        seasonNumber: Math.max(1, Number(b.newEpisode.seasonNumber || 1)),
        episodeNumber: Math.max(1, Number(b.newEpisode.episodeNumber || title.episodes.length + 1)),
        title: String(b.newEpisode.title || `Episode ${title.episodes.length + 1}`).trim(),
        synopsis: String(b.newEpisode.synopsis || "Newly uploaded episode."),
        runtimeMinutes: Math.max(5, Number(b.newEpisode.runtimeMinutes || 46)),
        streamUrl: epUrl,
        fallbackMp4: sanitizeSafeUrl(b.newEpisode.fallbackMp4, title.fallbackMp4),
        fileSizeMb: Number(b.newEpisode.fileSizeMb || 640),
      });
    }

    title.updatedAt = new Date().toISOString();
    persistMovieHubNow();
    res.json({ success: true, title });
  });

  router.delete("/admin/titles/:id", requireMovieHubAdmin, (req, res) => {
    const idx = movieHubStore.catalog.findIndex((t) => t.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: "Title not found." });
    const [removed] = movieHubStore.catalog.splice(idx, 1);
    persistMovieHubNow();
    res.json({ success: true, removedId: removed.id });
  });

  router.post("/admin/purchases/:id/decision", requireMovieHubAdmin, (req, res) => {
    const purchase = movieHubStore.purchases.find((p) => p.id === req.params.id);
    if (!purchase) return res.status(404).json({ error: "Purchase record not found." });
    const action = req.body?.action === "REVOKE" ? "REVOKED" : "REFUNDED";
    if (purchase.status !== "ACTIVE") {
      return res.status(400).json({ error: "Purchase is no longer active." });
    }
    purchase.status = action;

    if (action === "REFUNDED" && purchase.amountPaidNgn > 0) {
      recordWalletTransaction({
        userId: purchase.userId,
        type: "DEPOSIT",
        walletBucket: "MAIN",
        delta: purchase.amountPaidNgn,
        gateway: "INTERNAL",
        metadata: { movieHubRefund: purchase.id, titleName: purchase.titleName },
      });
    }
    persistMovieHubNow();
    persistAdSGamOnNow();
    res.json({ success: true, purchase });
  });

  router.post("/admin/risk", requireMovieHubAdmin, (req, res) => {
    const b = req.body || {};
    const cfg = movieHubStore.mediaRiskConfig;
    if (typeof b.enforceDrmTokens === "boolean") cfg.enforceDrmTokens = b.enforceDrmTokens;
    if (typeof b.antiPiracyWatermark === "boolean") cfg.antiPiracyWatermark = b.antiPiracyWatermark;
    if (b.maxConcurrentStreams !== undefined) cfg.maxConcurrentStreams = Math.min(10, Math.max(1, Number(b.maxConcurrentStreams)));
    if (b.maxDownloadsPerUser !== undefined) cfg.maxDownloadsPerUser = Math.min(100, Math.max(1, Number(b.maxDownloadsPerUser)));
    if (b.creatorRevenueSharePct !== undefined) cfg.creatorRevenueSharePct = Math.min(95, Math.max(10, Number(b.creatorRevenueSharePct)));
    if (b.autoLockFraudSpendLimit !== undefined) cfg.autoLockFraudSpendLimit = Math.max(5000, Number(b.autoLockFraudSpendLimit));
    if (Array.isArray(b.blockedCountries)) {
      cfg.blockedCountries = b.blockedCountries.map((c) => String(c).trim().toUpperCase()).filter(Boolean);
    }
    persistMovieHubNow();
    res.json({ success: true, mediaRiskConfig: cfg });
  });

  router.post("/admin/flags/:id/resolve", requireMovieHubAdmin, (req, res) => {
    const flag = movieHubStore.mediaRiskFlags.find((f) => f.id === req.params.id);
    if (!flag) return res.status(404).json({ error: "Risk flag not found." });
    const resolution = ["RESOLVED", "TAKEDOWN_APPLIED", "DISMISSED"].includes(req.body?.status)
      ? req.body.status
      : "RESOLVED";
    flag.status = resolution;
    flag.resolvedAt = new Date().toISOString();

    if (resolution === "TAKEDOWN_APPLIED") {
      const t = movieHubStore.catalog.find((c) => c.id === flag.titleId);
      if (t) t.status = "DMCA_TAKEDOWN";
    }
    persistMovieHubNow();
    res.json({ success: true, flag });
  });

  router.post("/admin/gateways", requireMovieHubAdmin, (req, res) => {
    const allowed = ["TMDB_API_KEY", "OMDB_API_KEY", "YOUTUBE_API_KEY", "CDN_DRM_SECRET"];
    for (const k of allowed) {
      const val = req.body?.[k];
      if (typeof val === "string" && val.trim().length > 0 && !val.includes("****")) {
        movieHubStore.apiCredentials[k] = val.trim();
      }
    }
    persistMovieHubNow();
    res.json({ success: true, credentials: buildMaskedMediaCredentials() });
  });

  router.post("/admin/sync", requireMovieHubAdmin, async (_req, res) => {
    const result = await syncRealtimeMoviesAndSeries({ force: true });
    res.json({ success: true, ...result });
  });

  return router;
}
