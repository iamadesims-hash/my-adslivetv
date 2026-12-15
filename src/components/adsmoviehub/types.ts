export type MovieTitleType = "MOVIE" | "SERIES" | "DOCUMENTARY" | "SHORTS";
export type MoviePriceTier = "FREE" | "AVOD" | "RENT_BUY" | "VIP_ONLY";

export interface MovieSubtitleTrack {
  lang: string;
  label: string;
  cues: string[];
}

export interface MovieChapter {
  title: string;
  startSec: number;
}

export interface MovieXRayCastItem {
  name: string;
  role: string;
  trivia: string;
}

export interface MovieEpisode {
  id: string;
  seasonNumber: number;
  episodeNumber: number;
  title: string;
  synopsis: string;
  runtimeMinutes: number;
  streamUrl: string;
  fallbackMp4: string;
  fileSizeMb: number;
}

export interface MovieTitle {
  id: string;
  title: string;
  tagline: string;
  synopsis: string;
  type: MovieTitleType;
  genre: string[];
  releaseYear: number;
  runtimeMinutes: number;
  ageRating: string;
  imdbScore: number;
  qualityBadge: string;
  posterAsset: string;
  posterUrl: string;
  backdropAsset: string;
  backdropUrl: string;
  cardAccent?: string;
  isFeaturedHero: boolean;
  trendingRank: number;
  priceTier: MoviePriceTier;
  rentPriceNgn: number;
  buyPriceNgn: number;
  effectiveRentNgn: number;
  effectiveBuyNgn: number;
  rentHours: number;
  creatorId: string;
  creatorName: string;
  creatorSharePct: number;
  viewsCount: number;
  likesCount: number;
  dislikesCount: number;
  myReaction?: "LIKE" | "DISLIKE" | null;
  trailerUrl: string;
  youtubeTrailerUrl?: string;
  isFullMovie?: boolean;
  streamUrl: string;
  fallbackMp4: string;
  qualityStreams: Record<string, string>;
  subtitles: MovieSubtitleTrack[];
  introStartSec: number;
  introEndSec: number;
  chapters: MovieChapter[];
  xrayCast: MovieXRayCastItem[];
  episodes: MovieEpisode[];
  sourceProvider: string;
  eventCategory?: string;
  eventDate?: string;
  eventTime?: string;
  eventVenueOrNetwork?: string;
  status: "PUBLISHED" | "SUSPENDED" | "DMCA_TAKEDOWN";
  downloadable: boolean;
  fileSizeMb: number;
  episodeCount: number;
  unlocked: boolean;
  accessReason: string;
  purchaseExpiresAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MovieLiveApiEvent {
  id: string;
  titleId: string;
  title: string;
  eventType: string;
  eventLabel: string;
  eventDate: string;
  eventTime: string;
  venueOrNetwork: string;
  sourceProvider: string;
  posterUrl: string;
  imdbScore: number;
  hasTrailer: boolean;
}

export interface MoviePurchase {
  id: string;
  userId: string;
  userName?: string;
  titleId: string;
  titleName: string;
  purchaseType: "RENT" | "BUY" | "DOWNLOAD_PASS";
  amountPaidNgn: number;
  adscoinUsed: number;
  creatorId: string;
  creatorPayoutNgn: number;
  status: "ACTIVE" | "EXPIRED" | "REFUNDED" | "REVOKED";
  expiresAt: string | null;
  createdAt: string;
}

export interface MovieDownload {
  id: string;
  userId: string;
  titleId: string;
  episodeId: string | null;
  titleName: string;
  quality: string;
  fileSizeMb: number;
  progress: number;
  status: "QUEUED" | "DOWNLOADING" | "READY" | "EXPIRED";
  licenseToken: string;
  createdAt: string;
}

export interface WatchProgressEntry {
  userId: string;
  titleId: string;
  episodeId: string | null;
  positionSec: number;
  durationSec: number;
  updatedAt: string;
}

export interface MovieComment {
  id: string;
  titleId: string;
  userId: string;
  userName: string;
  text: string;
  timestampSec: number;
  rating: number;
  tipAmountNgn: number;
  isWatchParty: boolean;
  createdAt: string;
}

export interface MovieCreatorLeader {
  rank: number;
  userId: string;
  fullName: string;
  sellerTier: string;
  totalSales: number;
  creatorEarnings: number;
}

export interface MediaRiskConfig {
  enforceDrmTokens: boolean;
  antiPiracyWatermark: boolean;
  maxConcurrentStreams: number;
  maxDownloadsPerUser: number;
  creatorRevenueSharePct: number;
  autoLockFraudSpendLimit: number;
  allowGuestFreePreviews: boolean;
  blockedCountries: string[];
  syncIntervalMinutes: number;
}

export interface MediaRiskFlag {
  id: string;
  titleId: string;
  titleName: string;
  reporterUserId: string;
  reporterName: string;
  reason: string;
  detail: string;
  severity: "LOW" | "MEDIUM" | "HIGH";
  status: "OPEN" | "RESOLVED" | "TAKEDOWN_APPLIED" | "DISMISSED";
  createdAt: string;
  resolvedAt: string | null;
}

export interface MovieDirectStreamChannel {
  id: string;
  apiCode: string;
  name: string;
  shortName: string;
  description: string;
  quality: string;
  status: "ON AIR" | "STANDBY";
  count: number;
  titleIds: string[];
  nowPlayingTitleId: string | null;
}

export interface MovieHubBootstrap {
  user: {
    id: string;
    fullName: string;
    email: string;
    subscriptionPlan: string;
    vipTier: string;
    isVip: boolean;
  };
  wallet: {
    mainBalance: number;
    bonusBalance: number;
    adscoinPoints: number;
  };
  catalog: MovieTitle[];
  directChannels?: MovieDirectStreamChannel[];
  liveEvents?: MovieLiveApiEvent[];
  purchases: MoviePurchase[];
  downloads: MovieDownload[];
  watchlist: string[];
  continueWatching: WatchProgressEntry[];
  comments: MovieComment[];
  creatorLeaderboard: MovieCreatorLeader[];
  syncStatus: {
    lastSyncAt: string | null;
    lastProvider: string;
    importedCount: number;
    history: Array<{ at: string; provider: string; importedCount: number; totalCatalog: number }>;
  };
  publicRiskPolicy: {
    enforceDrmTokens: boolean;
    antiPiracyWatermark: boolean;
    maxConcurrentStreams: number;
    maxDownloadsPerUser: number;
  };
}
