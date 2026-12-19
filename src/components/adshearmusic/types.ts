import type { AdSGamOnWallet } from "../adsgamon/types";

export type MusicMediaType = "AUDIO" | "VIDEO" | "BOTH";
export type PlayerPlaybackMode = "AUDIO" | "VIDEO";
export type RepeatMode = "OFF" | "ALL" | "ONE";
export type EqualizerPresetId =
  | "FLAT"
  | "AFROBEATS_BASS"
  | "VOCAL_CLARITY"
  | "CLUB_BOOST"
  | "LATE_NIGHT";

export interface HearMusicLyricLine {
  timeSec: number;
  line: string;
}

export interface HearMusicTrack {
  id: string;
  title: string;
  artistId: string;
  artistName: string;
  featuring?: string;
  albumTitle: string;
  genre: string;
  mood: string;
  mediaType: MusicMediaType;
  durationSec: number;
  bpm: number;
  releaseYear: number;
  coverAsset?: string;
  coverUrl?: string;
  backdropAsset?: string;
  backdropUrl?: string;
  audioUrl: string;
  videoUrl?: string;
  hlsVideoUrl?: string;
  qualityBadge: string;
  priceTier: "FREE" | "AVOD" | "PREMIUM";
  unlockPriceNgn: number;
  effectiveUnlockNgn: number;
  unlocked: boolean;
  downloadable: boolean;
  fileSizeMb: number;
  videoSizeMb: number;
  playsCount: number;
  likesCount: number;
  repostsCount: number;
  chartRank: number;
  chartDelta: number;
  isFeaturedHero: boolean;
  isExplicit: boolean;
  status?: TrackStatus;
  ownerCreatorId?: string | null;
  uploaderRole?: string;
  royaltySplitPct?: number;
  reviewNote?: string;
  sourceProvider: string;
  lyrics: HearMusicLyricLine[];
  createdAt: string;
}

export type CreatorRole = "ARTIST" | "MANAGER" | "SONGWRITER" | "DJ";
export type TrackStatus =
  | "PUBLISHED"
  | "PENDING_REVIEW"
  | "DRAFT"
  | "REJECTED"
  | "ARCHIVED";

export interface CreatorAccountProfile {
  id: string;
  role: CreatorRole;
  email: string;
  fullName: string;
  stageName: string;
  handle: string;
  bio: string;
  genre: string;
  country: string;
  labelOrRoster: string;
  bookingEmail: string;
  socialHandle: string;
  royaltySplitPct: number;
  verificationStatus: "VERIFIED" | "PENDING" | "SUSPENDED";
  linkedArtistId: string | null;
  earningsNgn: number;
  createdAt: string;
  updatedAt: string;
  tracksCount?: number;
  totalPlays?: number;
  estEarningsNgn?: number;
}

export interface CreatorMePayload {
  creator: CreatorAccountProfile;
  myTracks: HearMusicTrack[];
  managedArtists: HearMusicArtist[];
  stats: {
    totalTracks: number;
    publishedTracks: number;
    pendingTracks: number;
    draftTracks: number;
    totalPlays: number;
    totalLikes: number;
    totalReposts: number;
    totalDownloads: number;
    estEarningsNgn: number;
  };
  studioPolicy: {
    allowCreatorDirectUpload: boolean;
    autoApproveVerifiedCreators: boolean;
    maxUploadMb: number;
  };
}

export interface MusicProviderReportItem {
  name: string;
  keyRequired: boolean;
  configured: boolean;
  status: string;
  fetchedCount: number;
  error?: string;
}

export interface MusicApiStatusItem {
  key: string;
  label: string;
  required: boolean;
  configured: boolean;
  source: "ENV" | "ADMIN_PANEL" | "UNSET";
  maskedValue: string;
}

export interface MusicStudioConfig {
  autoApproveVerifiedCreators: boolean;
  allowCreatorDirectUpload: boolean;
  allowFreeDownloads: boolean;
  maxUploadMb: number;
  platformFeePct: number;
  tipFeePct: number;
  syncIntervalMinutes: number;
  maintenanceMode: boolean;
}

export interface MusicAuditLogItem {
  id: string;
  actor: string;
  role: string;
  action: string;
  target: string;
  detail: string;
  createdAt: string;
}

export interface HearMusicAdminOverview {
  kpis: {
    totalTracks: number;
    publishedTracks: number;
    pendingReview: number;
    draftTracks: number;
    rejectedTracks: number;
    totalCreators: number;
    verifiedCreators: number;
    totalPlays: number;
    downloadsCount: number;
    tipsRevenueNgn: number;
    unlocksRevenueNgn: number;
    totalPlaylists: number;
    creatorCountByRole: Record<CreatorRole, number>;
  };
  tracks: HearMusicTrack[];
  creators: CreatorAccountProfile[];
  playlists: HearMusicPlaylist[];
  apiStatus: MusicApiStatusItem[];
  studioConfig: MusicStudioConfig;
  syncStatus: {
    lastSyncAt: string | null;
    lastProvider: string;
    importedCount: number;
    sources: string[];
    providerReport?: MusicProviderReportItem[];
  };
  auditLogs: MusicAuditLogItem[];
}

export interface HearMusicArtist {
  id: string;
  name: string;
  handle: string;
  verified: boolean;
  genre: string;
  country: string;
  monthlyListeners: number;
  followersCount: number;
  coverAsset?: string;
  coverUrl?: string;
  bio: string;
}

export interface HearMusicPlaylist {
  id: string;
  title: string;
  subtitle: string;
  curator: string;
  coverAsset?: string;
  coverUrl?: string;
  mood: string;
  isEditorial: boolean;
  ownerUserId: string;
  trackIds: string[];
  followersCount: number;
  createdAt: string;
}

export interface HearMusicDownloadItem {
  id: string;
  userId: string;
  trackId: string;
  title: string;
  artistName: string;
  coverAsset?: string;
  coverUrl?: string;
  mediaType: "AUDIO" | "VIDEO";
  quality: string;
  fileSizeMb: number;
  offlineToken: string;
  createdAt: string;
}

export interface HearMusicComment {
  id: string;
  trackId: string;
  userId: string;
  userName: string;
  text: string;
  timestampSec: number;
  tipAmountNgn: number;
  createdAt: string;
}

export interface HearMusicHistoryItem {
  trackId: string;
  playedAt: string;
}

export interface HearMusicBootstrap {
  user: {
    id: string;
    fullName: string;
    email: string;
    subscriptionPlan: string;
    kycStatus: string;
    isVip: boolean;
  };
  wallet: AdSGamOnWallet;
  tracks: HearMusicTrack[];
  topCharts: HearMusicTrack[];
  musicVideos: HearMusicTrack[];
  artists: HearMusicArtist[];
  playlists: HearMusicPlaylist[];
  likedTrackIds: string[];
  repostedTrackIds: string[];
  followedArtistIds: string[];
  downloads: HearMusicDownloadItem[];
  history: HearMusicHistoryItem[];
  comments: HearMusicComment[];
  syncStatus: {
    lastSyncAt: string | null;
    lastProvider: string;
    importedCount: number;
    sources: string[];
    providerReport?: MusicProviderReportItem[];
  };
  studioPolicy?: {
    allowCreatorDirectUpload: boolean;
    allowFreeDownloads: boolean;
    maxUploadMb: number;
    maintenanceMode: boolean;
  };
  creatorCountByRole?: Record<CreatorRole, number>;
}

export function formatDuration(sec: number): string {
  const s = Math.max(0, Math.floor(sec || 0));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${String(rem).padStart(2, "0")}`;
}

export function formatCompactCount(num: number): string {
  const n = Number(num || 0);
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}
