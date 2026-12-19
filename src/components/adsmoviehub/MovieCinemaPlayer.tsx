import React, { useEffect, useMemo, useRef, useState } from "react";
import Hls from "hls.js";
import {
  X,
  Play,
  ThumbsUp,
  ThumbsDown,
  Download,
  Bookmark,
  BookmarkCheck,
  Sparkles,
  Subtitles,
  FastForward,
  Maximize2,
  Minimize2,
  PictureInPicture2,
  Coins,
  ShieldAlert,
  Lock,
  Film,
  Send,
  Users,
  SkipForward,
  Flag,
  Wallet,
  Gift,
} from "lucide-react";
import { MovieComment, MovieEpisode, MovieTitle } from "./types";
import { resolveBackdropSrc } from "./posterAssets";
import type { WalletModalTab } from "../adsgamon/WalletBonusModal";

interface MovieCinemaPlayerProps {
  title: MovieTitle;
  initialEpisodeId?: string | null;
  initialPositionSec?: number;
  comments: MovieComment[];
  inWatchlist: boolean;
  userEmail: string;
  antiPiracyWatermark: boolean;
  wallet: { mainBalance: number; bonusBalance: number; adscoinPoints: number };
  isVip: boolean;
  onClose: () => void;
  onOpenVip: () => void;
  onOpenWallet?: (tab?: WalletModalTab) => void;
  onPurchase: (titleId: string, purchaseType: "RENT" | "BUY", bucket: "MAIN" | "BONUS" | "ADSCOIN") => Promise<void>;
  onQueueDownload: (titleId: string, episodeId: string | null, quality: string) => Promise<void>;
  onToggleWatchlist: (titleId: string) => Promise<void>;
  onReact: (titleId: string, reaction: "LIKE" | "DISLIKE") => Promise<void>;
  onSaveProgress: (titleId: string, episodeId: string | null, positionSec: number, durationSec: number, isNewPlay: boolean) => void;
  onPostComment: (titleId: string, text: string, timestampSec: number, isWatchParty: boolean) => Promise<void>;
  onSendTip: (titleId: string, amountNgn: number, message: string, timestampSec: number) => Promise<void>;
  onReportTitle: (titleId: string, reason: string, detail: string) => Promise<void>;
}

function formatSec(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

export const MovieCinemaPlayer: React.FC<MovieCinemaPlayerProps> = ({
  title,
  initialEpisodeId = null,
  initialPositionSec = 0,
  comments,
  inWatchlist,
  userEmail,
  antiPiracyWatermark,
  wallet,
  isVip,
  onClose,
  onOpenVip,
  onOpenWallet,
  onPurchase,
  onQueueDownload,
  onToggleWatchlist,
  onReact,
  onSaveProgress,
  onPostComment,
  onSendTip,
  onReportTitle,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [activeEpisodeId, setActiveEpisodeId] = useState<string | null>(
    initialEpisodeId || title.episodes?.[0]?.id || null
  );
  const activeEpisode: MovieEpisode | null = useMemo(
    () => (title.episodes || []).find((e) => e.id === activeEpisodeId) || null,
    [title.episodes, activeEpisodeId]
  );

  const qualityEntries = useMemo(() => Object.entries(title.qualityStreams || {}), [title.qualityStreams]);
  const [selectedQuality, setSelectedQuality] = useState<string>(
    qualityEntries[0]?.[0] || title.qualityBadge || "1080p HD"
  );
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [subtitleLang, setSubtitleLang] = useState<string>("EN");
  const hasYoutubeTrailer = Boolean(
    title.youtubeTrailerUrl && /^https:\/\/www\.youtube\.com\/embed\//.test(title.youtubeTrailerUrl)
  );
  const youtubeEmbedSrc = useMemo(() => {
    if (!hasYoutubeTrailer || !title.youtubeTrailerUrl) return "";
    const sep = title.youtubeTrailerUrl.includes("?") ? "&" : "?";
    return title.youtubeTrailerUrl.includes("autoplay=")
      ? title.youtubeTrailerUrl
      : `${title.youtubeTrailerUrl}${sep}autoplay=1&rel=0`;
  }, [hasYoutubeTrailer, title.youtubeTrailerUrl]);

  const hasDirectApiVideo = Boolean(
    title.sourceProvider !== "STUDIO_ORIGINAL" &&
      title.trailerUrl &&
      !title.trailerUrl.includes("flower.mp4") &&
      !title.trailerUrl.includes("commondatastorage.googleapis.com")
  );
  const isFullMovieTitle = Boolean(
    title.isFullMovie ||
      title.sourceProvider === "ARCHIVE_ORG" ||
      title.sourceProvider === "YOUTUBE_FULL"
  );
  const isApiSyncedTitle = title.sourceProvider !== "STUDIO_ORIGINAL";

  const [theaterMode, setTheaterMode] = useState<boolean>(false);
  const [showYoutubeTrailer, setShowYoutubeTrailer] = useState<boolean>(hasYoutubeTrailer);
  const [previewExpanded, setPreviewExpanded] = useState<boolean>(
    hasYoutubeTrailer || hasDirectApiVideo || isApiSyncedTitle
  );
  const [activeSubTab, setActiveSubTab] = useState<"WATCH_PARTY" | "EPISODES" | "XRAY">("WATCH_PARTY");
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(title.runtimeMinutes * 60);
  const [payBucket, setPayBucket] = useState<"MAIN" | "BONUS" | "ADSCOIN">("MAIN");
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [commentInput, setCommentInput] = useState("");
  const [watchPartyMode, setWatchPartyMode] = useState(true);
  const [showTipModal, setShowTipModal] = useState(false);
  const [tipAmount, setTipAmount] = useState(500);
  const [tipMsg, setTipMsg] = useState("Amazing cinema!");
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportReason, setReportReason] = useState("DMCA_COPYRIGHT");
  const [reportDetail, setReportDetail] = useState("");
  const [downloadQuality, setDownloadQuality] = useState("1080p HD");

  useEffect(() => {
    const canYt = Boolean(
      title.youtubeTrailerUrl && /^https:\/\/www\.youtube\.com\/embed\//.test(title.youtubeTrailerUrl)
    );
    const hasApiClip = Boolean(
      title.sourceProvider !== "STUDIO_ORIGINAL" &&
        title.trailerUrl &&
        !title.trailerUrl.includes("flower.mp4") &&
        !title.trailerUrl.includes("commondatastorage.googleapis.com")
    );
    setShowYoutubeTrailer(canYt);
    setPreviewExpanded(canYt || hasApiClip || title.sourceProvider !== "STUDIO_ORIGINAL");
    setActiveEpisodeId(initialEpisodeId || title.episodes?.[0]?.id || null);
  }, [title.id, title.unlocked, title.youtubeTrailerUrl, title.trailerUrl, title.sourceProvider, initialEpisodeId, title.episodes]);

  const activeStreamUrl = useMemo(() => {
    if (isFullMovieTitle && title.sourceProvider === "ARCHIVE_ORG") {
      return title.qualityStreams?.[selectedQuality] || title.streamUrl || title.trailerUrl || title.fallbackMp4;
    }
    if (hasDirectApiVideo && title.trailerUrl) return title.trailerUrl;
    if (!title.unlocked) return title.trailerUrl || title.fallbackMp4;
    if (activeEpisode) return activeEpisode.streamUrl || activeEpisode.fallbackMp4;
    return title.qualityStreams?.[selectedQuality] || title.streamUrl || title.fallbackMp4;
  }, [title, activeEpisode, selectedQuality, hasDirectApiVideo, isFullMovieTitle]);

  const activeFallbackUrl = useMemo(() => {
    if (hasDirectApiVideo && title.trailerUrl) return title.fallbackMp4 || title.trailerUrl;
    if (!title.unlocked) return title.trailerUrl || title.fallbackMp4;
    if (activeEpisode) return activeEpisode.fallbackMp4;
    return title.fallbackMp4;
  }, [title, activeEpisode, hasDirectApiVideo]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !activeStreamUrl || showYoutubeTrailer) return;

    let hls: Hls | null = null;
    const isHls = activeStreamUrl.toLowerCase().includes(".m3u8");

    const applySeek = () => {
      if (initialPositionSec > 5 && video.duration > initialPositionSec + 10) {
        video.currentTime = initialPositionSec;
      }
      video.playbackRate = playbackRate;
    };

    if (isHls && Hls.isSupported()) {
      hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        maxBufferLength: 30,
        maxMaxBufferLength: 60,
        backBufferLength: 30,
      });
      hls.loadSource(activeStreamUrl);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        applySeek();
        video.play().catch(() => {});
      });
      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (!data.fatal) return;
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          hls?.recoverMediaError();
          return;
        }
        if (activeFallbackUrl && activeFallbackUrl !== activeStreamUrl) {
          hls?.destroy();
          video.src = activeFallbackUrl;
          video.play().catch(() => {});
        }
      });
    } else {
      video.src = activeStreamUrl;
      video.addEventListener("loadedmetadata", applySeek, { once: true });
      video.play().catch(() => {});
    }

    if (title.unlocked) {
      onSaveProgress(title.id, activeEpisodeId, initialPositionSec, duration, true);
    }

    return () => {
      hls?.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeStreamUrl, title.unlocked, activeEpisodeId, showYoutubeTrailer]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  // Periodically persist watch progress every 8 seconds while playing
  useEffect(() => {
    if (!title.unlocked) return;
    const timer = setInterval(() => {
      const v = videoRef.current;
      if (v && !v.paused && v.currentTime > 1) {
        onSaveProgress(title.id, activeEpisodeId, v.currentTime, v.duration || duration, false);
      }
    }, 8000);
    return () => clearInterval(timer);
  }, [title.id, title.unlocked, activeEpisodeId, duration, onSaveProgress]);

  const filteredSubtitles = useMemo(() => {
    return (title.subtitles || [])
      .map((s) => ({
        ...s,
        cues: (s.cues || []).filter(
          (c) => !String(c).includes("AdSMovieHub Cloud") && !String(c).includes("Synced live via AdSMovieHub")
        ),
      }))
      .filter((s) => s.cues.length > 0);
  }, [title.subtitles]);

  const activeSubtitleCue = useMemo(() => {
    if (subtitleLang === "OFF") return "";
    const track = filteredSubtitles.find((s) => s.lang === subtitleLang);
    if (!track || track.cues.length === 0) return "";
    const idx = Math.floor(currentTime / 14) % track.cues.length;
    return track.cues[idx].replace(/^\[[^\]]+\]\s*/, "");
  }, [subtitleLang, filteredSubtitles, currentTime]);

  const showSkipIntro =
    title.unlocked &&
    title.introEndSec > title.introStartSec &&
    currentTime >= title.introStartSec &&
    currentTime <= title.introEndSec;

  const nextEpisode = useMemo(() => {
    if (!title.episodes || title.episodes.length < 2) return null;
    const idx = title.episodes.findIndex((e) => e.id === activeEpisodeId);
    if (idx >= 0 && idx + 1 < title.episodes.length) return title.episodes[idx + 1];
    return null;
  }, [title.episodes, activeEpisodeId]);

  const handleSeekTo = (sec: number) => {
    if (!videoRef.current) return;
    videoRef.current.currentTime = sec;
    setCurrentTime(sec);
  };

  const handlePip = async () => {
    const v = videoRef.current as (HTMLVideoElement & { requestPictureInPicture?: () => Promise<void> }) | null;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (v?.requestPictureInPicture) {
        await v.requestPictureInPicture();
      }
    } catch {
      // ignore unsupported PiP browser gesture error
    }
  };

  const titleComments = useMemo(
    () => comments.filter((c) => c.titleId === title.id),
    [comments, title.id]
  );

  return (
    <div className="fixed inset-0 z-[80] bg-black/90 backdrop-blur-md overflow-y-auto flex items-start justify-center p-2 sm:p-4">
      <div
        className={`w-full ${
          theaterMode ? "max-w-[1520px]" : "max-w-5xl"
        } bg-[#0A1128] border border-yellow-400/35 rounded-2xl overflow-hidden shadow-2xl my-auto`}
      >
        {/* TOP PLAYER HEADER */}
        <div className="bg-[#0F172A] border-b border-white/10 px-4 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-yellow-400">
                {isFullMovieTitle
                  ? `Full Movie (${title.runtimeMinutes}m) · Synced live via APIs`
                  : isApiSyncedTitle
                    ? `Synced live via APIs · ${title.sourceProvider}`
                    : "AdSMovieHub Cinema"}
              </span>
              <span className="text-slate-600">·</span>
              <span className="text-[11px] font-semibold text-slate-300 tabular-nums">
                {title.releaseYear} · {title.qualityBadge} · IMDb {title.imdbScore.toFixed(1)}
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-black text-white truncate">
              {title.title}
              {activeEpisode ? ` — S${activeEpisode.seasonNumber}E${activeEpisode.episodeNumber}: ${activeEpisode.title}` : ""}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {hasYoutubeTrailer && (
              <button
                type="button"
                onClick={() => setShowYoutubeTrailer((v) => !v)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-all ${
                  showYoutubeTrailer
                    ? "bg-red-600 text-white border-red-400"
                    : "bg-white/5 hover:bg-white/10 text-yellow-300 border-white/10"
                }`}
              >
                {showYoutubeTrailer
                  ? "Adaptive Stream"
                  : isFullMovieTitle
                    ? "Full Movie Stream"
                    : "Official API Video"}
              </button>
            )}
            <button
              type="button"
              onClick={() => setTheaterMode((v) => !v)}
              className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-bold text-slate-200 border border-white/10"
            >
              {theaterMode ? <Minimize2 className="w-3.5 h-3.5 text-yellow-400" /> : <Maximize2 className="w-3.5 h-3.5 text-yellow-400" />}
              {theaterMode ? "Default" : "Theater"}
            </button>
            <button
              type="button"
              onClick={handlePip}
              className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-bold text-slate-200 border border-white/10"
              title="Picture in Picture"
            >
              <PictureInPicture2 className="w-3.5 h-3.5 text-yellow-400" />
              PiP
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg bg-white/5 hover:bg-red-500/20 text-slate-200 hover:text-red-300 border border-white/10"
              aria-label="Close Player"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* VIDEO STAGE */}
        <div className="relative bg-black aspect-video w-full overflow-hidden">
          {showYoutubeTrailer && youtubeEmbedSrc ? (
            <iframe
              src={youtubeEmbedSrc}
              title={`${title.title} Official API Video`}
              className="w-full h-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
            />
          ) : (
            <video
              ref={videoRef}
              poster={resolveBackdropSrc(title.backdropUrl, title.backdropAsset, title.posterAsset, title.posterUrl)}
              controls
              playsInline
              onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
              onLoadedMetadata={(e) => {
                if (Number.isFinite(e.currentTarget.duration)) {
                  setDuration(e.currentTarget.duration);
                }
              }}
              className="w-full h-full object-contain bg-black"
            />
          )}

          {/* Anti-Piracy Watermark (Admin Risk Controlled) */}
          {antiPiracyWatermark && title.unlocked && (
            <div className="pointer-events-none absolute top-3 right-3 px-2.5 py-1 rounded bg-black/45 text-[10px] font-mono text-yellow-300/70 select-none">
              DRM · {userEmail} · AdSMovieHub
            </div>
          )}

          {/* Subtitle / CC Overlay */}
          {activeSubtitleCue && (
            <div className="pointer-events-none absolute bottom-14 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-lg bg-black/80 text-white text-xs sm:text-sm font-semibold text-center max-w-[85%]">
              {activeSubtitleCue}
            </div>
          )}

          {/* Skip Intro Button */}
          {showSkipIntro && (
            <button
              type="button"
              onClick={() => handleSeekTo(title.introEndSec + 1)}
              className="absolute bottom-16 right-4 px-3.5 py-2 rounded-lg bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-xs shadow-xl flex items-center gap-1.5"
            >
              <SkipForward className="w-3.5 h-3.5" />
              Skip Intro
            </button>
          )}

          {/* Preview Indicator + Paywall Card when Locked */}
          {!title.unlocked && !previewExpanded && (
            <div className="absolute inset-0 bg-gradient-to-t from-[#0A1128] via-[#0A1128]/75 to-black/35 flex items-end sm:items-center justify-center p-4">
              <div className="bg-[#0F172A]/95 border border-yellow-400/50 rounded-2xl p-4 sm:p-6 max-w-lg w-full shadow-2xl space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-black uppercase tracking-wider text-yellow-400 flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5" />
                      {title.priceTier === "VIP_ONLY" ? "VIP Cinema Exclusive" : "Premium Storefront Release"}
                    </div>
                    <h3 className="text-base sm:text-lg font-black text-white mt-0.5">{title.title}</h3>
                    <p className="text-xs text-slate-300 mt-1">
                      Trailer preview playing. Unlock full {title.qualityBadge} streaming & offline MovieBox downloads instantly.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPreviewExpanded(true)}
                    className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-yellow-300 font-bold text-[11px] whitespace-nowrap shrink-0"
                  >
                    Watch Trailer
                  </button>
                </div>

                {/* Payment Wallet Selector */}
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { key: "MAIN" as const, label: "Main Wallet", val: `₦${wallet.mainBalance.toLocaleString()}` },
                    { key: "BONUS" as const, label: "Bonus Cash", val: `₦${wallet.bonusBalance.toLocaleString()}` },
                    { key: "ADSCOIN" as const, label: "AdSCoins", val: `${wallet.adscoinPoints.toLocaleString()} pts` },
                  ].map((b) => (
                    <button
                      key={b.key}
                      type="button"
                      onClick={() => setPayBucket(b.key)}
                      className={`p-2 rounded-xl border text-left transition-all ${
                        payBucket === b.key
                          ? "bg-yellow-400/15 border-yellow-400 text-yellow-300"
                          : "bg-[#0A1128] border-white/10 text-slate-300 hover:border-white/25"
                      }`}
                    >
                      <div className="text-[10px] font-bold uppercase">{b.label}</div>
                      <div className="text-xs font-black tabular-nums mt-0.5">{b.val}</div>
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={async () => {
                      setBusyAction("RENT");
                      try {
                        await onPurchase(title.id, "RENT", payBucket);
                      } finally {
                        setBusyAction(null);
                      }
                    }}
                    className="flex-1 min-w-[140px] py-2.5 px-3 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-xs shadow whitespace-nowrap"
                  >
                    {busyAction === "RENT"
                      ? "Processing..."
                      : `Rent ${title.rentHours}h · ₦${title.effectiveRentNgn.toLocaleString()}`}
                  </button>

                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={async () => {
                      setBusyAction("BUY");
                      try {
                        await onPurchase(title.id, "BUY", payBucket);
                      } finally {
                        setBusyAction(null);
                      }
                    }}
                    className="flex-1 min-w-[140px] py-2.5 px-3 rounded-xl bg-[#1E3A8A] hover:bg-blue-700 text-white border border-yellow-400/35 font-black text-xs whitespace-nowrap"
                  >
                    {busyAction === "BUY"
                      ? "Processing..."
                      : `Buy Forever · ₦${title.effectiveBuyNgn.toLocaleString()}`}
                  </button>

                  {onOpenWallet && (
                    <div className="w-full grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onOpenWallet("DEPOSIT")}
                        className="py-2 px-3 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-300 font-bold text-xs flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <Wallet className="w-3.5 h-3.5" />
                        Deposit (Paystack)
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenWallet("BONUSES")}
                        className="py-2 px-3 rounded-xl bg-yellow-400/15 hover:bg-yellow-400/25 border border-yellow-400/40 text-yellow-300 font-bold text-xs flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <Gift className="w-3.5 h-3.5" />
                        3 Bonuses &amp; Spin
                      </button>
                    </div>
                  )}

                  {title.priceTier === "VIP_ONLY" && !isVip && (
                    <button
                      type="button"
                      onClick={onOpenVip}
                      className="w-full py-2 rounded-xl bg-white/10 hover:bg-white/15 text-yellow-300 font-bold text-xs flex items-center justify-center gap-1.5"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Or Activate VIP Pass for Free Access & 30% Store Discounts
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {!title.unlocked && previewExpanded && (
            <button
              type="button"
              onClick={() => setPreviewExpanded(false)}
              className="absolute top-3 left-3 z-20 px-3 py-1.5 rounded-lg bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-xs shadow-lg flex items-center gap-1.5"
            >
              <Lock className="w-3.5 h-3.5" />
              Unlock Full Movie (₦{title.effectiveRentNgn.toLocaleString()})
            </button>
          )}
        </div>

        {/* ADAPTIVE STREAM CONTROLS BAR (Quality, Speed, Subtitles, Next Ep) */}
        <div className="bg-[#0F172A] border-y border-white/10 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            {/* Quality */}
            <label className="flex items-center gap-1.5 text-slate-300 font-semibold">
              <Film className="w-3.5 h-3.5 text-yellow-400" />
              <select
                value={selectedQuality}
                onChange={(e) => setSelectedQuality(e.target.value)}
                className="bg-[#0A1128] border border-white/15 rounded-lg px-2 py-1 text-xs font-bold text-white outline-none focus:border-yellow-400"
              >
                {(qualityEntries.length > 0 ? qualityEntries : [[title.qualityBadge, title.streamUrl]]).map(([q]) => (
                  <option key={q} value={q}>
                    {q}
                  </option>
                ))}
              </select>
            </label>

            {/* Playback Speed */}
            <label className="flex items-center gap-1 text-slate-300 font-semibold">
              <FastForward className="w-3.5 h-3.5 text-yellow-400" />
              <select
                value={playbackRate}
                onChange={(e) => setPlaybackRate(Number(e.target.value))}
                className="bg-[#0A1128] border border-white/15 rounded-lg px-2 py-1 text-xs font-bold text-white outline-none focus:border-yellow-400 tabular-nums"
              >
                {[0.5, 1, 1.25, 1.5, 2].map((r) => (
                  <option key={r} value={r}>
                    {r}x
                  </option>
                ))}
              </select>
            </label>

            {/* Subtitles / CC */}
            {filteredSubtitles.length > 0 && (
              <label className="flex items-center gap-1 text-slate-300 font-semibold">
                <Subtitles className="w-3.5 h-3.5 text-yellow-400" />
                <select
                  value={subtitleLang}
                  onChange={(e) => setSubtitleLang(e.target.value)}
                  className="bg-[#0A1128] border border-white/15 rounded-lg px-2 py-1 text-xs font-bold text-white outline-none focus:border-yellow-400"
                >
                  <option value="OFF">CC Off</option>
                  {filteredSubtitles.map((s) => (
                    <option key={s.lang} value={s.lang}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <span className="text-[11px] font-mono text-slate-400 tabular-nums">
              {formatSec(currentTime)} / {formatSec(duration)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {nextEpisode && (
              <button
                type="button"
                onClick={() => setActiveEpisodeId(nextEpisode.id)}
                className="px-2.5 py-1 rounded-lg bg-[#1E3A8A] hover:bg-blue-700 text-white font-bold text-xs flex items-center gap-1 whitespace-nowrap"
              >
                <Play className="w-3 h-3 text-yellow-400" />
                Next: E{nextEpisode.episodeNumber}
              </button>
            )}
            <span className="text-[11px] font-bold text-emerald-400">
              {isFullMovieTitle
                ? `Synced live via APIs · Full Feature Film (${title.runtimeMinutes}m)`
                : isApiSyncedTitle
                  ? `Synced live via APIs · ${title.unlocked ? "Ready" : "API Preview"}`
                  : title.unlocked
                    ? `Unlocked (${title.accessReason})`
                    : "Preview Mode"}
            </span>
          </div>
        </div>

        {/* YOUTUBE + MOVIEBOX ACTION BAR */}
        <div className="px-4 py-3 bg-[#0A1128] border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onReact(title.id, "LIKE")}
              className={`px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 tabular-nums ${
                title.myReaction === "LIKE"
                  ? "bg-yellow-400 text-[#0A1128] border-yellow-400"
                  : "bg-[#0F172A] text-slate-200 border-white/10 hover:border-yellow-400/40"
              }`}
            >
              <ThumbsUp className="w-3.5 h-3.5" />
              {title.likesCount.toLocaleString()}
            </button>
            <button
              type="button"
              onClick={() => onReact(title.id, "DISLIKE")}
              className={`px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 tabular-nums ${
                title.myReaction === "DISLIKE"
                  ? "bg-red-500 text-white border-red-500"
                  : "bg-[#0F172A] text-slate-200 border-white/10 hover:border-white/25"
              }`}
            >
              <ThumbsDown className="w-3.5 h-3.5" />
              {title.dislikesCount}
            </button>
            <button
              type="button"
              onClick={() => onToggleWatchlist(title.id)}
              className={`px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 ${
                inWatchlist
                  ? "bg-yellow-400/20 border-yellow-400 text-yellow-300"
                  : "bg-[#0F172A] border-white/10 text-slate-200 hover:border-yellow-400/40"
              }`}
            >
              {inWatchlist ? <BookmarkCheck className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
              {inWatchlist ? "In My List" : "My List"}
            </button>
            <button
              type="button"
              onClick={() => setShowTipModal((v) => !v)}
              className="px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-300 text-xs font-bold flex items-center gap-1.5"
            >
              <Coins className="w-3.5 h-3.5" />
              Tip Creator
            </button>
            <button
              type="button"
              onClick={() => setShowReportModal((v) => !v)}
              className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-red-500/15 border border-white/10 text-slate-300 hover:text-red-300 text-xs font-bold flex items-center gap-1"
            >
              <Flag className="w-3.5 h-3.5" />
              Report
            </button>
          </div>

          {/* MovieBox Offline Download Control */}
          <div className="flex items-center gap-2">
            <select
              value={downloadQuality}
              onChange={(e) => setDownloadQuality(e.target.value)}
              className="bg-[#0F172A] border border-white/15 rounded-lg px-2 py-1.5 text-xs font-bold text-slate-200 outline-none"
            >
              <option value="4K UHD">4K UHD (~{Math.round(title.fileSizeMb * 1.45)} MB)</option>
              <option value="1080p HD">1080p HD (~{title.fileSizeMb} MB)</option>
              <option value="480p Saver">480p Saver (~{Math.round(title.fileSizeMb * 0.42)} MB)</option>
            </select>
            <button
              type="button"
              disabled={!title.downloadable || busyAction === "DL"}
              onClick={async () => {
                setBusyAction("DL");
                try {
                  await onQueueDownload(title.id, activeEpisodeId, downloadQuality);
                } finally {
                  setBusyAction(null);
                }
              }}
              className="px-3.5 py-1.5 rounded-lg bg-yellow-400 hover:bg-yellow-300 disabled:opacity-50 text-[#0A1128] font-black text-xs flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              {busyAction === "DL" ? "Packaging..." : "Download Offline"}
            </button>
          </div>
        </div>

        {/* Inline Creator Tip Drawer */}
        {showTipModal && (
          <div className="px-4 py-3 bg-[#0F172A] border-b border-emerald-400/30 flex flex-wrap items-center gap-2">
            <span className="text-xs font-black text-emerald-300">SuperChat Tip to {title.creatorName}:</span>
            {[200, 500, 1500, 5000].map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => setTipAmount(amt)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold tabular-nums ${
                  tipAmount === amt ? "bg-yellow-400 text-[#0A1128]" : "bg-[#0A1128] text-slate-300 border border-white/10"
                }`}
              >
                ₦{amt.toLocaleString()}
              </button>
            ))}
            <input
              type="text"
              value={tipMsg}
              onChange={(e) => setTipMsg(e.target.value)}
              placeholder="Shoutout note..."
              className="flex-1 min-w-[160px] bg-[#0A1128] border border-white/15 rounded-lg px-2.5 py-1 text-xs text-white outline-none"
            />
            <button
              type="button"
              onClick={async () => {
                await onSendTip(title.id, tipAmount, tipMsg, Math.floor(currentTime));
                setShowTipModal(false);
              }}
              className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#0A1128] font-black text-xs"
            >
              Send ₦{tipAmount.toLocaleString()}
            </button>
            {onOpenWallet && (
              <button
                type="button"
                onClick={() => onOpenWallet("DEPOSIT")}
                className="px-2.5 py-1.5 rounded-lg bg-yellow-400/15 hover:bg-yellow-400/25 border border-yellow-400/40 text-yellow-300 font-bold text-xs flex items-center gap-1 whitespace-nowrap"
              >
                <Wallet className="w-3.5 h-3.5" />
                Top Up / Bonus
              </button>
            )}
          </div>
        )}

        {/* Inline DMCA / Stream Issue Report Drawer */}
        {showReportModal && (
          <div className="px-4 py-3 bg-red-950/30 border-b border-red-400/30 flex flex-wrap items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-red-400" />
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="bg-[#0A1128] border border-white/15 rounded-lg px-2.5 py-1 text-xs font-bold text-white outline-none"
            >
              <option value="DMCA_COPYRIGHT">DMCA / Copyright Claim</option>
              <option value="BROKEN_STREAM">Broken / Offline Stream</option>
              <option value="PIRACY_LEAK">Unauthorized Leak / Piracy</option>
              <option value="AUDIO_SYNC">Audio or Subtitle Mismatch</option>
            </select>
            <input
              type="text"
              value={reportDetail}
              onChange={(e) => setReportDetail(e.target.value)}
              placeholder="Optional details for Risk Moderation team..."
              className="flex-1 min-w-[200px] bg-[#0A1128] border border-white/15 rounded-lg px-2.5 py-1 text-xs text-white outline-none"
            />
            <button
              type="button"
              onClick={async () => {
                await onReportTitle(title.id, reportReason, reportDetail);
                setShowReportModal(false);
                setReportDetail("");
              }}
              className="px-3 py-1.5 rounded-lg bg-red-500 hover:bg-red-400 text-white font-bold text-xs"
            >
              Submit to Risk Queue
            </button>
          </div>
        )}

        {/* BOTTOM PANELS: WATCH PARTY / COMMENTS, EPISODES & CHAPTERS, PRIME X-RAY */}
        <div className="p-4 space-y-4">
          <div className="flex items-center gap-2 border-b border-white/10 pb-2">
            {[
              { id: "WATCH_PARTY" as const, label: `Watch Party & Comments (${titleComments.length})` },
              { id: "EPISODES" as const, label: `Episodes & Chapters (${(title.episodes?.length || 0) + (title.chapters?.length || 0)})` },
              { id: "XRAY" as const, label: `Prime X-Ray Cast & Trivia (${title.xrayCast?.length || 0})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveSubTab(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                  activeSubTab === t.id
                    ? "bg-yellow-400 text-[#0A1128]"
                    : "text-slate-300 hover:bg-white/5"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {activeSubTab === "WATCH_PARTY" && (
            <div className="space-y-3">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!commentInput.trim()) return;
                  await onPostComment(title.id, commentInput.trim(), Math.floor(currentTime), watchPartyMode);
                  setCommentInput("");
                }}
                className="flex flex-wrap gap-2"
              >
                <button
                  type="button"
                  onClick={() => setWatchPartyMode((v) => !v)}
                  className={`px-2.5 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 ${
                    watchPartyMode
                      ? "bg-[#1E3A8A] border-yellow-400/50 text-yellow-300"
                      : "bg-[#0F172A] border-white/10 text-slate-400"
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  {watchPartyMode ? "Live Party Chat" : "Standard Comment"}
                </button>
                <input
                  type="text"
                  value={commentInput}
                  onChange={(e) => setCommentInput(e.target.value)}
                  placeholder={`Drop a timestamped reaction at ${formatSec(currentTime)}...`}
                  className="flex-1 min-w-[200px] bg-[#0F172A] border border-white/15 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-yellow-400"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-xs flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  Post
                </button>
              </form>

              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {titleComments.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4 text-center">No reactions yet. Start the Watch Party chat above.</p>
                ) : (
                  titleComments.map((c) => (
                    <div
                      key={c.id}
                      className={`p-3 rounded-xl border text-xs flex items-start justify-between gap-3 ${
                        c.tipAmountNgn > 0
                          ? "bg-emerald-950/35 border-emerald-400/40"
                          : "bg-[#0F172A] border-white/10"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-black text-white">{c.userName}</span>
                          {c.isWatchParty && (
                            <span className="text-[10px] font-bold uppercase text-yellow-400">Watch Party</span>
                          )}
                          {c.tipAmountNgn > 0 && (
                            <span className="text-[10px] font-black text-emerald-300 tabular-nums">
                              Tipped ₦{c.tipAmountNgn.toLocaleString()}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => handleSeekTo(c.timestampSec)}
                            className="text-[10px] font-mono text-sky-300 hover:underline tabular-nums"
                          >
                            @{formatSec(c.timestampSec)}
                          </button>
                        </div>
                        <p className="text-slate-200 mt-1">{c.text}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {activeSubTab === "EPISODES" && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {title.episodes && title.episodes.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-black text-yellow-400 uppercase tracking-wider">Seasons & Episodes</div>
                  {title.episodes.map((ep) => {
                    const active = ep.id === activeEpisodeId;
                    return (
                      <button
                        key={ep.id}
                        type="button"
                        onClick={() => setActiveEpisodeId(ep.id)}
                        className={`w-full text-left p-3 rounded-xl border transition-all ${
                          active
                            ? "bg-[#1E3A8A]/70 border-yellow-400 text-white"
                            : "bg-[#0F172A] border-white/10 text-slate-300 hover:border-white/25"
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs font-black">
                          <span>
                            S{ep.seasonNumber}E{ep.episodeNumber} · {ep.title}
                          </span>
                          <span className="text-[11px] font-semibold text-yellow-400 tabular-nums">{ep.runtimeMinutes}m</span>
                        </div>
                        <p className="text-[11px] text-slate-300 mt-1 line-clamp-2">{ep.synopsis}</p>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="space-y-2">
                <div className="text-xs font-black text-yellow-400 uppercase tracking-wider">YouTube Scene Chapters</div>
                {(title.chapters || []).map((ch, idx) => (
                  <button
                    key={ch.title}
                    type="button"
                    onClick={() => handleSeekTo(ch.startSec)}
                    className="w-full text-left p-2.5 rounded-xl bg-[#0F172A] hover:bg-white/5 border border-white/10 flex items-center justify-between text-xs"
                  >
                    <span className="font-bold text-slate-200">
                      {idx + 1}. {ch.title}
                    </span>
                    <span className="font-mono text-yellow-400 tabular-nums">{formatSec(ch.startSec)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeSubTab === "XRAY" && (
            <div className="space-y-3">
              <p className="text-xs text-slate-300 leading-relaxed">{title.synopsis}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {(title.xrayCast || []).map((c) => (
                  <div key={c.name} className="bg-[#0F172A] border border-white/10 rounded-xl p-3 space-y-1">
                    <div className="text-xs font-black text-white">{c.name}</div>
                    <div className="text-[11px] font-bold text-yellow-400">{c.role}</div>
                    <p className="text-[11px] text-slate-300">{c.trivia}</p>
                  </div>
                ))}
                {(!title.xrayCast || title.xrayCast.length === 0) && (
                  <div className="text-xs text-slate-400">Director & Studio: {title.creatorName}</div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
