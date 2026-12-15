import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Hls from "hls.js";
import {
  Bookmark,
  BookmarkCheck,
  Expand,
  FastForward,
  Maximize2,
  Pause,
  PictureInPicture2,
  Play,
  Radio,
  RefreshCw,
  RotateCcw,
  SkipBack,
  SkipForward,
  Tv,
  Volume2,
  VolumeX,
} from "lucide-react";
import { MovieDirectStreamChannel, MovieTitle } from "./types";
import { CINEMA_POSTER_ASSETS, resolveBackdropSrc, resolvePosterSrc } from "./posterAssets";

interface MovieDirectStreamPlayerProps {
  catalog: MovieTitle[];
  channels: MovieDirectStreamChannel[];
  activeChannelId: string;
  onSelectChannel: (channelId: string) => void;
  selectedTitleId: string | null;
  onSelectTitle: (title: MovieTitle) => void;
  watchlistIds: string[];
  onToggleWatchlist: (titleId: string) => Promise<void>;
  onOpenFullTheater: (title: MovieTitle) => void;
  onSaveProgress: (
    titleId: string,
    episodeId: string | null,
    positionSec: number,
    durationSec: number,
    isNewPlay: boolean
  ) => void;
  onSyncApis: () => void;
  syncing?: boolean;
}

const SAFE_HLS_STREAM = "https://stream.mux.com/v69RSHhFelSm4701snP22dYz2jICy4E4FUyk02rW4gxRM.m3u8";
const SAFE_MP4_STREAM = "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4";

function formatClock(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export const MovieDirectStreamPlayer: React.FC<MovieDirectStreamPlayerProps> = ({
  catalog,
  channels,
  activeChannelId,
  onSelectChannel,
  selectedTitleId,
  onSelectTitle,
  watchlistIds,
  onToggleWatchlist,
  onOpenFullTheater,
  onSaveProgress,
  onSyncApis,
  syncing = false,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [isMuted, setIsMuted] = useState<boolean>(true);
  const [autoAdvance, setAutoAdvance] = useState<boolean>(true);
  const [preferYoutubeMode, setPreferYoutubeMode] = useState<boolean>(false);
  const [selectedQuality, setSelectedQuality] = useState<string>("Auto");
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [failoverStage, setFailoverStage] = useState<0 | 1 | 2>(0);
  const [streamUnavailable, setStreamUnavailable] = useState<boolean>(false);
  const [resetNonce, setResetNonce] = useState<number>(0);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);

  const activeChannel = useMemo(
    () => channels.find((c) => c.id === activeChannelId) || channels[0] || null,
    [channels, activeChannelId]
  );

  const channelPlaylist = useMemo<MovieTitle[]>(() => {
    if (!activeChannel || activeChannel.titleIds.length === 0) {
      return catalog.slice(0, 16);
    }
    const byId = new Map(catalog.map((t) => [t.id, t]));
    const resolved = activeChannel.titleIds
      .map((id) => byId.get(id))
      .filter((t): t is MovieTitle => Boolean(t));
    return resolved.length > 0 ? resolved : catalog.slice(0, 16);
  }, [activeChannel, catalog]);

  const currentTitle = useMemo<MovieTitle | null>(() => {
    if (selectedTitleId) {
      const explicit = catalog.find((t) => t.id === selectedTitleId);
      if (explicit) return explicit;
    }
    return channelPlaylist[0] || catalog[0] || null;
  }, [selectedTitleId, catalog, channelPlaylist]);

  const currentIdxInQueue = useMemo(() => {
    if (!currentTitle) return 0;
    const idx = channelPlaylist.findIndex((t) => t.id === currentTitle.id);
    return idx >= 0 ? idx : 0;
  }, [channelPlaylist, currentTitle]);

  const handleAdvance = useCallback(
    (delta: 1 | -1) => {
      if (channelPlaylist.length === 0) return;
      const nextIdx = (currentIdxInQueue + delta + channelPlaylist.length) % channelPlaylist.length;
      const nextItem = channelPlaylist[nextIdx];
      if (nextItem) onSelectTitle(nextItem);
    },
    [channelPlaylist, currentIdxInQueue, onSelectTitle]
  );

  const hasYoutubeFeed = Boolean(
    currentTitle?.youtubeTrailerUrl &&
      /^https:\/\/www\.youtube\.com\/embed\//.test(currentTitle.youtubeTrailerUrl)
  );

  const youtubeEmbedSrc = useMemo(() => {
    if (!hasYoutubeFeed || !currentTitle?.youtubeTrailerUrl) return "";
    const sep = currentTitle.youtubeTrailerUrl.includes("?") ? "&" : "?";
    let base = currentTitle.youtubeTrailerUrl;
    if (!base.includes("autoplay=")) base += `${sep}autoplay=1`;
    if (!base.includes("rel=")) base += "&rel=0";
    if (isMuted && !base.includes("mute=")) base += "&mute=1";
    return base;
  }, [hasYoutubeFeed, currentTitle?.youtubeTrailerUrl, isMuted]);

  const qualityOptions = useMemo(() => {
    if (!currentTitle) return ["Auto"];
    const keys = Object.keys(currentTitle.qualityStreams || {}).filter(
      (k) => k && !k.toLowerCase().includes("preview")
    );
    return ["Auto", ...Array.from(new Set(keys))];
  }, [currentTitle]);

  const primaryMediaUrl = useMemo(() => {
    if (!currentTitle) return SAFE_HLS_STREAM;
    const qMap = currentTitle.qualityStreams || {};
    const selectedUrl = selectedQuality !== "Auto" ? qMap[selectedQuality] : undefined;
    const candidate =
      selectedUrl ||
      currentTitle.streamUrl ||
      currentTitle.trailerUrl ||
      currentTitle.fallbackMp4 ||
      SAFE_HLS_STREAM;
    if (
      candidate.includes("commondatastorage.googleapis.com") ||
      candidate.includes("pts_700k")
    ) {
      return SAFE_HLS_STREAM;
    }
    return candidate;
  }, [currentTitle, selectedQuality]);

  const fallbackMp4 = useMemo(() => {
    const raw = currentTitle?.fallbackMp4;
    if (raw && !raw.includes("commondatastorage.googleapis.com")) return raw;
    return SAFE_MP4_STREAM;
  }, [currentTitle]);

  const activeMediaUrl =
    failoverStage === 2
      ? fallbackMp4
      : failoverStage === 1
        ? SAFE_HLS_STREAM
        : primaryMediaUrl;

  useEffect(() => {
    setFailoverStage(0);
    setStreamUnavailable(false);
    setCurrentTime(0);
    setDuration((currentTitle?.runtimeMinutes || 90) * 60);
    setSelectedQuality("Auto");
  }, [currentTitle?.id, currentTitle?.runtimeMinutes]);

  const showYoutubePlayer = preferYoutubeMode && hasYoutubeFeed;

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !currentTitle || showYoutubePlayer) return;

    let hls: Hls | null = null;
    const isHls = activeMediaUrl.toLowerCase().includes(".m3u8");

    const startPlayback = () => {
      video.playbackRate = playbackRate;
      video.muted = isMuted;
      video
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
    };

    if (isHls && Hls.isSupported()) {
      hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        maxBufferLength: 30,
        maxMaxBufferLength: 60,
        backBufferLength: 30,
      });
      hls.loadSource(activeMediaUrl);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, startPlayback);
      hls.on(Hls.Events.ERROR, (_evt, errData) => {
        if (!errData.fatal) return;
        if (errData.type === Hls.ErrorTypes.MEDIA_ERROR) {
          hls?.recoverMediaError();
          return;
        }
        hls?.destroy();
        setFailoverStage((prev) => (prev === 0 && activeMediaUrl !== SAFE_HLS_STREAM ? 1 : 2));
      });
    } else {
      video.src = activeMediaUrl;
      video.load();
      video.addEventListener("loadedmetadata", startPlayback, { once: true });
      startPlayback();
    }

    onSaveProgress(currentTitle.id, null, 0, (currentTitle.runtimeMinutes || 90) * 60, true);

    return () => {
      hls?.destroy();
    };
  }, [activeMediaUrl, currentTitle, showYoutubePlayer, resetNonce, playbackRate, isMuted, onSaveProgress]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = isMuted;
      videoRef.current.playbackRate = playbackRate;
    }
  }, [isMuted, playbackRate]);

  const togglePlayPause = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().then(() => setIsPlaying(true)).catch(() => {});
    } else {
      v.pause();
      setIsPlaying(false);
    }
  };

  const handleToggleFullscreen = () => {
    const el = stageRef.current as (HTMLDivElement & { requestFullscreen?: () => Promise<void> }) | null;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      el.requestFullscreen?.().catch(() => {});
    }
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
      // Ignore PiP gesture rejection
    }
  };

  if (!currentTitle) {
    return null;
  }

  const isSaved = watchlistIds.includes(currentTitle.id);
  const engineModeLabel = showYoutubePlayer
    ? "Official API Stream"
    : failoverStage === 2
      ? "Safe MP4 Stream"
      : failoverStage === 1
        ? "Adaptive HLS Backup"
        : activeMediaUrl.toLowerCase().includes(".m3u8")
          ? "Direct HLS Stream"
          : "Direct MP4 Stream";

  return (
    <section
      id="adsmoviehub-direct-stream"
      className="bg-[#070b17] border border-yellow-400/30 rounded-2xl overflow-hidden"
      aria-label="AdSMovieHub Full-Time Direct Stream Player"
    >
      {/* TOP DIRECT STREAM CONSOLE HEADER */}
      <div className="bg-[#090f20] border-b border-white/10 px-3.5 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-mono">
          <span className="inline-flex items-center gap-1.5 font-bold uppercase tracking-wider text-red-400">
            <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
            ON AIR · 24/7
          </span>
          <span className="text-white/20">/</span>
          <span className="inline-flex items-center gap-1.5 font-display font-bold text-white text-xs sm:text-sm tracking-tight">
            <Tv className="w-3.5 h-3.5 text-yellow-400 shrink-0" />
            AdSMovieHub Direct Stream
          </span>
          <span className="text-white/20 hidden sm:inline">·</span>
          <span className="text-yellow-300 font-semibold hidden sm:inline">
            {activeChannel?.name || "All Live Cinema APIs"}
          </span>
          <span className="text-white/20 hidden md:inline">·</span>
          <span className="text-zinc-300 hidden md:inline">{engineModeLabel}</span>
          <span className="text-white/20 hidden lg:inline">·</span>
          <span className="text-zinc-400 hidden lg:inline tabular-nums">
            {formatClock(currentTime)} / {formatClock(duration)}
          </span>
        </div>

        {/* STREAM CONTROLS */}
        <div className="flex flex-wrap items-center gap-1.5">
          {hasYoutubeFeed && (
            <button
              type="button"
              onClick={() => setPreferYoutubeMode((v) => !v)}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono font-bold transition-colors cursor-pointer ${
                showYoutubePlayer
                  ? "bg-red-600 border-red-500 text-white"
                  : "bg-white/5 border-white/10 text-yellow-300 hover:bg-white/10"
              }`}
            >
              {showYoutubePlayer ? "Switch to Direct HLS/MP4" : "Official API Video"}
            </button>
          )}

          <select
            aria-label="Stream quality"
            value={selectedQuality}
            onChange={(e) => setSelectedQuality(e.target.value)}
            className="bg-black/60 border border-white/10 rounded-lg px-2 py-1 text-[11px] font-mono text-zinc-200 focus:outline-none focus:border-yellow-400 cursor-pointer"
          >
            {qualityOptions.map((q) => (
              <option key={q} value={q}>
                {q}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setAutoAdvance((v) => !v)}
            className={`px-2.5 py-1 rounded-lg border text-[10px] font-mono font-bold transition-colors cursor-pointer ${
              autoAdvance
                ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                : "bg-white/5 border-white/10 text-zinc-400 hover:text-white"
            }`}
            title="Automatically advance to the next release on this live channel"
          >
            Auto-Next: {autoAdvance ? "ON" : "OFF"}
          </button>

          <button
            type="button"
            onClick={() => {
              setFailoverStage(0);
              setStreamUnavailable(false);
              setResetNonce((n) => n + 1);
            }}
            className="p-1.5 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 text-zinc-300 hover:text-white cursor-pointer"
            title="Re-sync Direct Stream"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={handlePip}
            className="hidden sm:inline-flex p-1.5 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 text-zinc-300 hover:text-white cursor-pointer"
            title="Picture in Picture"
          >
            <PictureInPicture2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => onOpenFullTheater(currentTitle)}
            className="px-2.5 py-1 rounded-lg bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-[11px] flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Expand className="w-3 h-3" />
            Theater &amp; Watch Party
          </button>
        </div>
      </div>

      {/* 5-API FULL-TIME CHANNEL DECK */}
      <div className="bg-[#060913] border-b border-white/10 px-3.5 sm:px-5 py-2 flex items-center justify-between gap-2 overflow-x-auto scrollbar-none">
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400 mr-1 flex items-center gap-1 shrink-0">
            <Radio className="w-3 h-3 text-yellow-400" />
            Live API Channels:
          </span>
          {channels.map((ch) => {
            const active = ch.id === (activeChannel?.id || "ALL");
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => onSelectChannel(ch.id)}
                className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer flex items-center gap-1.5 tabular-nums ${
                  active
                    ? "bg-yellow-400 text-[#0A1128] border-yellow-400 font-black"
                    : "bg-[#0b1120] text-zinc-300 border-white/10 hover:border-white/25 hover:text-white"
                }`}
                title={ch.description}
              >
                <span>{ch.shortName}</span>
                <span
                  className={`text-[10px] font-mono ${
                    active ? "text-[#0A1128]/80" : "text-zinc-500"
                  }`}
                >
                  {ch.count}
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onSyncApis}
          disabled={syncing}
          className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-mono font-bold text-emerald-300 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3 h-3 ${syncing ? "animate-spin" : ""}`} />
          {syncing ? "Syncing..." : "Sync APIs"}
        </button>
      </div>

      {/* MAIN DIRECT STREAM VIDEO VIEWPORT */}
      <div
        ref={stageRef}
        className="relative aspect-video max-h-[540px] w-full bg-black overflow-hidden"
      >
        {showYoutubePlayer && youtubeEmbedSrc ? (
          <iframe
            key={`yt-${currentTitle.id}-${isMuted ? "m" : "u"}`}
            src={youtubeEmbedSrc}
            title={`${currentTitle.title} Direct API Stream`}
            className="w-full h-full"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
          />
        ) : (
          <video
            key={`vid-${currentTitle.id}-${failoverStage}-${resetNonce}`}
            ref={videoRef}
            poster={resolveBackdropSrc(
              currentTitle.backdropUrl,
              currentTitle.backdropAsset,
              currentTitle.posterAsset,
              currentTitle.posterUrl
            )}
            playsInline
            autoPlay
            muted={isMuted}
            controls
            onPlay={() => {
              setIsPlaying(true);
              setStreamUnavailable(false);
            }}
            onPause={() => setIsPlaying(false)}
            onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
            onLoadedMetadata={(e) => {
              setStreamUnavailable(false);
              if (Number.isFinite(e.currentTarget.duration) && e.currentTarget.duration > 0) {
                setDuration(e.currentTarget.duration);
              }
            }}
            onError={() => {
              setFailoverStage((prev) => {
                if (prev === 0 && activeMediaUrl !== SAFE_HLS_STREAM) return 1;
                if (prev < 2) return 2;
                setStreamUnavailable(true);
                return 2;
              });
            }}
            onEnded={() => {
              if (autoAdvance) handleAdvance(1);
            }}
            className="w-full h-full object-contain bg-black"
          />
        )}

        {!showYoutubePlayer && streamUnavailable && (
          <div className="absolute inset-0 z-10 bg-[#050814]/90 flex flex-col items-center justify-center p-6 text-center space-y-3">
            <p className="text-sm font-bold text-white">
              Direct stream source interrupted for {currentTitle.title}
            </p>
            <p className="text-xs text-zinc-400 max-w-md">
              Retry the adaptive stream or advance to the next live release in this channel.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setFailoverStage(0);
                  setStreamUnavailable(false);
                  setResetNonce((n) => n + 1);
                }}
                className="px-3.5 py-2 rounded-lg bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-xs cursor-pointer"
              >
                Retry Stream
              </button>
              <button
                type="button"
                onClick={() => handleAdvance(1)}
                className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-white font-bold text-xs cursor-pointer"
              >
                Next Title
              </button>
            </div>
          </div>
        )}

        {/* TOP-RIGHT MUTE / FULLSCREEN QUICK ACCESS */}
        {!showYoutubePlayer && (
          <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsMuted((m) => !m)}
              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-mono font-bold flex items-center gap-1.5 backdrop-blur-md transition-colors cursor-pointer ${
                isMuted
                  ? "bg-yellow-400 text-[#0A1128] border-yellow-300"
                  : "bg-black/70 text-white border-white/20 hover:bg-black/90"
              }`}
            >
              {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5 text-emerald-400" />}
              {isMuted ? "Unmute Audio" : "Audio On"}
            </button>
            <button
              type="button"
              onClick={handleToggleFullscreen}
              className="p-1.5 rounded-lg bg-black/70 hover:bg-black/90 border border-white/20 text-white backdrop-blur-md cursor-pointer"
              title="Fullscreen"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* NOW PLAYING TELEMETRY & TRANSPORT BAR */}
      <div className="bg-[#090f20] border-t border-white/10 px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src={resolvePosterSrc(currentTitle.posterUrl, currentTitle.posterAsset)}
            alt={currentTitle.title}
            referrerPolicy="no-referrer"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).src = CINEMA_POSTER_ASSETS.orbital;
            }}
            className="w-11 h-16 object-cover rounded-lg border border-white/10 shrink-0"
          />
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono">
              <span className="text-yellow-400 font-bold uppercase">
                {currentTitle.isFullMovie
                  ? `Full Feature Film · ${currentTitle.runtimeMinutes}m`
                  : `${currentTitle.sourceProvider} · ${currentTitle.type}`}
              </span>
              <span className="text-white/20">·</span>
              <span className="text-zinc-300 tabular-nums">
                {currentTitle.releaseYear} · {currentTitle.qualityBadge} · IMDb {currentTitle.imdbScore.toFixed(1)}
              </span>
            </div>
            <h2 className="text-sm sm:text-base font-black text-white truncate">
              {currentTitle.title}
            </h2>
            <p className="text-xs text-zinc-400 line-clamp-1">{currentTitle.synopsis}</p>
          </div>
        </div>

        {/* TRANSPORT & ACTIONS */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => handleAdvance(-1)}
            className="p-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-200 cursor-pointer"
            title="Previous in Channel"
          >
            <SkipBack className="w-4 h-4" />
          </button>

          {!showYoutubePlayer && (
            <button
              type="button"
              onClick={togglePlayPause}
              className="px-3.5 py-2 rounded-lg bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-xs flex items-center gap-1.5 cursor-pointer"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
              {isPlaying ? "Pause" : "Play"}
            </button>
          )}

          <button
            type="button"
            onClick={() => handleAdvance(1)}
            className="px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-200 font-bold text-xs flex items-center gap-1 cursor-pointer"
            title="Next Title in Channel"
          >
            <span>Next</span>
            <SkipForward className="w-3.5 h-3.5 text-yellow-400" />
          </button>

          {!showYoutubePlayer && (
            <label className="hidden sm:flex items-center gap-1 bg-white/5 border border-white/10 rounded-lg px-2 py-1.5 text-[11px] font-mono text-zinc-200">
              <FastForward className="w-3 h-3 text-yellow-400" />
              <select
                aria-label="Playback speed"
                value={playbackRate}
                onChange={(e) => setPlaybackRate(Number(e.target.value))}
                className="bg-transparent outline-none cursor-pointer tabular-nums"
              >
                {[0.75, 1, 1.25, 1.5, 2].map((r) => (
                  <option key={r} value={r} className="bg-[#090f20]">
                    {r}x
                  </option>
                ))}
              </select>
            </label>
          )}

          <button
            type="button"
            onClick={() => onToggleWatchlist(currentTitle.id)}
            className={`px-2.5 py-2 rounded-lg border text-xs font-bold flex items-center gap-1 cursor-pointer ${
              isSaved
                ? "bg-yellow-400/15 border-yellow-400/50 text-yellow-300"
                : "bg-white/5 border-white/10 text-zinc-300 hover:text-white"
            }`}
          >
            {isSaved ? <BookmarkCheck className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
            <span className="hidden lg:inline">{isSaved ? "Saved" : "My List"}</span>
          </button>
        </div>
      </div>

      {/* UP NEXT IN CHANNEL PROGRAM RAIL */}
      {channelPlaylist.length > 1 && (
        <div className="bg-[#060913] border-t border-white/10 px-4 py-2.5 space-y-2">
          <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400">
            <span className="uppercase tracking-wider font-bold text-zinc-300">
              Channel Guide · {activeChannel?.shortName || "All Live APIs"} ({channelPlaylist.length} queued)
            </span>
            <span className="tabular-nums">
              Program {currentIdxInQueue + 1} of {channelPlaylist.length}
            </span>
          </div>

          <div className="flex gap-2.5 overflow-x-auto pb-1">
            {channelPlaylist.slice(0, 14).map((item, idx) => {
              const active = item.id === currentTitle.id;
              const fallbackPoster = CINEMA_POSTER_ASSETS[item.posterAsset] || CINEMA_POSTER_ASSETS.lagos;
              return (
                <button
                  key={`q-${item.id}`}
                  type="button"
                  onClick={() => onSelectTitle(item)}
                  className={`w-56 shrink-0 rounded-xl border p-2 flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                    active
                      ? "bg-yellow-400/10 border-yellow-400"
                      : "bg-[#0b1120] border-white/10 hover:border-white/25"
                  }`}
                >
                  <img
                    src={resolvePosterSrc(item.posterUrl, item.posterAsset)}
                    alt={item.title}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = fallbackPoster;
                    }}
                    className="w-10 h-14 object-cover rounded-md shrink-0"
                  />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center justify-between gap-1 text-[10px] font-mono">
                      <span className={active ? "text-yellow-400 font-bold" : "text-zinc-400"}>
                        {active ? "NOW PLAYING" : `CH #${idx + 1}`}
                      </span>
                      <span className="text-zinc-500 tabular-nums">{item.runtimeMinutes}m</span>
                    </div>
                    <div className="text-xs font-bold text-white truncate">{item.title}</div>
                    <div className="text-[10px] text-zinc-400 truncate">
                      {item.sourceProvider} · ★ {item.imdbScore.toFixed(1)}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};
