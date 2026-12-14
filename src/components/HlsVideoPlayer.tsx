import React, { useEffect, useMemo, useRef, useState } from "react";
import "@videojs/react/live-video/skin.css";
import "@videojs/react/video/skin.css";
import { LiveVideoPlayer, LiveVideoSkin, Video, usePlayer } from "@videojs/react/live-video";
import { VideoPlayer, VideoSkin } from "@videojs/react/video";
import { HlsJsVideo } from "@videojs/react/media/hlsjs-video";
import { MuxVideo, type MuxSource } from "@videojs/react/media/mux-video";
import { MuxData } from "@videojs/react/extensions/mux-data";
import { GoogleCast } from "@videojs/react/extensions/google-cast";
import {
  PictureInPicture2,
  ShieldCheck,
  Lock,
  Sparkles,
  Users,
  Radio,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Clock,
} from "lucide-react";
import { Match, MatchStatus, StreamTransponder } from "../types";

interface HlsVideoPlayerProps {
  match: Match;
  transponders: StreamTransponder[];
  activeTransponder: StreamTransponder | null;
  onSelectTransponder: (t: StreamTransponder) => void;
  locked: boolean;
  lockReason?: string;
  viewsUsed: number;
  viewsLimit: number;
  onUpgradeClick: () => void;
  onOpenReferrals: () => void;
  onToggleFloatingPip: () => void;
  isFloatingPipActive: boolean;
  streamResolution: string;
  onResolutionChange: (res: string) => void;
  vodSourceUrl?: string;
  manualTransponderOverride?: boolean;
  onUseDirectApiStream?: () => void;
}

type QualityOption = "Auto" | "1080p" | "720p" | "480p";

interface ParsedMuxDetails {
  playbackId: string;
  token?: string;
  customDomain?: string;
}

function parseMuxUrl(rawUrl: string): ParsedMuxDetails | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  const streamMatch = trimmed.match(
    /^https?:\/\/(stream\.[^/]+)\/([a-zA-Z0-9_-]+)(?:\.m3u8)?(?:\?(.*))?$/i
  );
  if (streamMatch?.[2]) {
    const host = streamMatch[1].toLowerCase();
    const playbackId = streamMatch[2];
    const query = streamMatch[3] ? new URLSearchParams(streamMatch[3]) : null;
    const token = query?.get("token") || undefined;
    const customDomain = host !== "stream.mux.com" ? host.replace(/^stream\./, "") : undefined;
    return { playbackId, token, customDomain };
  }

  if (!trimmed.includes("://") && !trimmed.includes("/") && !trimmed.includes(".") && trimmed.length >= 16) {
    return { playbackId: trimmed };
  }

  return null;
}

function formatWatchDuration(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

const SleepMoodPlayerGuard: React.FC<{
  locked: boolean;
  mediaRef: React.RefObject<HTMLVideoElement | null>;
}> = ({ locked, mediaRef }) => {
  const player = usePlayer();

  useEffect(() => {
    if (!locked) return;
    try {
      const storeState = player?.state as { pause?: () => void } | undefined;
      storeState?.pause?.();
    } catch {
      // Ignore if player store is not attached yet
    }
    if (mediaRef.current && !mediaRef.current.paused) {
      mediaRef.current.pause();
    }
  }, [locked, player, mediaRef]);

  return null;
};

const WatchClockBadge: React.FC<{ seconds: number }> = ({ seconds }) => (
  <span
    className="hidden md:inline-flex items-center gap-1 bg-white/5 border border-white/10 text-zinc-300 text-[10px] font-mono px-2 py-1 rounded-md"
    title="Active session playback duration"
  >
    <Clock className="w-3 h-3 text-blue-400" />
    {formatWatchDuration(seconds)}
  </span>
);

const SAFE_FALLBACK_HLS = "https://stream.mux.com/v69RSHhFelSm4701snP22dYz2jICy4E4FUyk02rW4gxRM.m3u8";
const SAFE_FALLBACK_MP4 = "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4";

const HlsVideoPlayerInner: React.FC<HlsVideoPlayerProps> = ({
  match,
  transponders,
  activeTransponder,
  onSelectTransponder,
  locked,
  lockReason,
  viewsUsed,
  viewsLimit,
  onUpgradeClick,
  onOpenReferrals,
  onToggleFloatingPip,
  isFloatingPipActive,
  streamResolution,
  onResolutionChange,
  vodSourceUrl,
  manualTransponderOverride = false,
  onUseDirectApiStream,
}) => {
  const mediaElRef = useRef<HTMLVideoElement | null>(null);

  const [selectedQuality, setSelectedQuality] = useState<QualityOption>("Auto");
  const [failoverStage, setFailoverStage] = useState<0 | 1 | 2>(0);
  const [watchedSeconds, setWatchedSeconds] = useState(0);

  const [validating, setValidating] = useState(false);
  const [validationResult, setValidationResult] = useState<{
    valid: boolean;
    message: string;
  } | null>(null);

  const isVodMode = Boolean(vodSourceUrl) || match.status === MatchStatus.FINISHED;
  const usingDirectApiFeed = Boolean(
    !vodSourceUrl && !manualTransponderOverride && match.hasDirectApiStream && match.streamUrl
  );

  const primaryUrl =
    vodSourceUrl ||
    (usingDirectApiFeed
      ? match.streamUrl!
      : activeTransponder?.streamUrl ||
        match.streamUrl ||
        match.playbackId ||
        SAFE_FALLBACK_HLS);
  const rawFallbackMp4 = activeTransponder?.fallbackMp4;
  const fallbackMp4 =
    rawFallbackMp4 && !rawFallbackMp4.includes("commondatastorage.googleapis.com")
      ? rawFallbackMp4
      : SAFE_FALLBACK_MP4;

  const activeUrl =
    failoverStage === 2
      ? fallbackMp4
      : failoverStage === 1
        ? SAFE_FALLBACK_HLS
        : primaryUrl;

  const envVars = (import.meta as { env?: Record<string, string | undefined> }).env;
  const muxEnvKey = envVars?.VITE_MUX_DATA_ENV_KEY;
  const envCustomDomain = envVars?.VITE_MUX_CUSTOM_DOMAIN;
  const castReceiverId = envVars?.VITE_GOOGLE_CAST_RECEIVER_ID;

  const muxDetails = useMemo<ParsedMuxDetails | null>(() => {
    const parsed = parseMuxUrl(activeUrl);
    if (parsed) return parsed;
    if (failoverStage === 0 && !vodSourceUrl && !usingDirectApiFeed && activeTransponder?.playbackId) {
      return {
        playbackId: activeTransponder.playbackId,
        token: activeTransponder.muxPlaybackToken,
        customDomain: activeTransponder.customDomain,
      };
    }
    if (failoverStage === 0 && !vodSourceUrl && !usingDirectApiFeed && !activeTransponder?.streamUrl && match.playbackId) {
      return { playbackId: match.playbackId };
    }
    return null;
  }, [
    activeUrl,
    failoverStage,
    vodSourceUrl,
    usingDirectApiFeed,
    activeTransponder?.playbackId,
    activeTransponder?.muxPlaybackToken,
    activeTransponder?.customDomain,
    activeTransponder?.streamUrl,
    match.playbackId,
  ]);

  const isHlsUrl = activeUrl.toLowerCase().includes(".m3u8");
  const maxAutoResolution = selectedQuality === "Auto" ? undefined : selectedQuality;

  // Reset failover, verification banner, and watch counter when primary stream URL or match changes
  useEffect(() => {
    setFailoverStage(0);
    setValidationResult(null);
    setWatchedSeconds(0);
  }, [primaryUrl, match.id]);

  const handleQualityChange = (q: QualityOption) => {
    setSelectedQuality(q);
    onResolutionChange(q === "1080p" || q === "Auto" ? "1080p Ultra HD" : `${q} HD`);
  };

  const handleValidateManifest = async () => {
    setValidating(true);
    setValidationResult(null);
    try {
      const targetCheckUrl =
        muxDetails && !activeUrl.startsWith("http")
          ? `https://stream.${muxDetails.customDomain || envCustomDomain || "mux.com"}/${muxDetails.playbackId}.m3u8`
          : activeUrl;
      const res = await fetch(`/api/streams/validate?url=${encodeURIComponent(targetCheckUrl)}`);
      const data = await res.json();
      setValidationResult({
        valid: Boolean(data.valid),
        message: data.message || (data.valid ? "Manifest verified" : "Validation failed"),
      });
    } catch {
      setValidationResult({
        valid: false,
        message: "Unable to contact stream verification service",
      });
    } finally {
      setValidating(false);
    }
  };

  const handleTimeUpdate = React.useCallback((e: React.SyntheticEvent<HTMLVideoElement>) => {
    const current = Math.floor(e.currentTarget.currentTime);
    if (current > 0) {
      setWatchedSeconds((prev) => (prev === current ? prev : current));
    }
  }, []);

  const handleMediaError = React.useCallback(() => {
    setFailoverStage((prev) => {
      if (prev === 0) {
        return primaryUrl === SAFE_FALLBACK_HLS ? 2 : 1;
      }
      return 2;
    });
  }, [primaryUrl]);

  const muxSource = useMemo<MuxSource | null>(() => {
    if (!muxDetails) return null;

    const playbackToken = muxDetails.token || activeTransponder?.muxPlaybackToken;
    const posterToken = activeTransponder?.muxPosterToken;
    const storyboardToken = activeTransponder?.muxStoryboardToken;
    const drmToken = activeTransponder?.muxDrmToken;
    const customDomain = muxDetails.customDomain || activeTransponder?.customDomain || envCustomDomain;

    return {
      playbackId: muxDetails.playbackId,
      customDomain: customDomain || undefined,
      maxAutoResolution,
      playback: playbackToken ? { token: playbackToken } : undefined,
      poster: posterToken
        ? { token: posterToken, ...(isVodMode ? {} : { latest: true }) }
        : undefined,
      storyboard: storyboardToken ? { token: storyboardToken } : undefined,
      drm: drmToken ? { token: drmToken } : undefined,
    };
  }, [
    muxDetails,
    activeTransponder?.muxPlaybackToken,
    activeTransponder?.muxPosterToken,
    activeTransponder?.muxStoryboardToken,
    activeTransponder?.muxDrmToken,
    activeTransponder?.customDomain,
    envCustomDomain,
    maxAutoResolution,
    isVodMode,
  ]);

  // Stabilized HLS source object reference — never re-created on watch clock or spectator re-renders
  const hlsSource = useMemo(
    () => ({
      src: activeUrl,
      maxAutoResolution,
      engine: {
        hlsJs: {
          enableWorker: true,
          lowLatencyMode: false,
          maxBufferLength: 30,
          maxMaxBufferLength: 60,
          liveSyncDurationCount: 3,
          backBufferLength: 30,
        },
      },
    }),
    [activeUrl, maxAutoResolution]
  );

  const matchTitle = `${match.homeTeam} vs ${match.awayTeam} — ${match.league}`;

  const muxMetadata = useMemo(
    () => ({
      video_id: match.id,
      video_title: matchTitle,
      video_stream_type: isVodMode ? ("on-demand" as const) : ("live" as const),
    }),
    [match.id, matchTitle, isVodMode]
  );

  const usingFallback = failoverStage > 0;
  const engineLabel =
    failoverStage === 2
      ? "Safe MP4 Stream"
      : failoverStage === 1
        ? "ESPN Direct Backup HLS"
        : muxSource
          ? "ESPN Direct • Mux"
          : isHlsUrl
            ? "ESPN Direct • HLS"
            : "ESPN Direct • HTML5";

  const posterUrl = undefined;

  const skinStyle = useMemo(
    () =>
      ({
        width: "100%",
        height: "100%",
        aspectRatio: "16 / 9",
        "--media-object-fit": "cover",
        "--media-accent-color": "#2563EB",
      }) as React.CSSProperties,
    []
  );

  const mediaContent = useMemo(() => {
    if (muxSource && failoverStage < 2) {
      return (
        <>
          <MuxVideo
            ref={mediaElRef}
            source={muxSource}
            playsInline
            preload="auto"
            autoPlay={!locked}
            muted
            loop={!isVodMode}
            onTimeUpdate={handleTimeUpdate}
            onError={handleMediaError}
          />
          {muxEnvKey && <MuxData envKey={muxEnvKey} metadata={muxMetadata} />}
        </>
      );
    }
    if (isHlsUrl && failoverStage < 2) {
      return (
        <>
          <HlsJsVideo
            ref={mediaElRef}
            source={hlsSource}
            playsInline
            preload="auto"
            autoPlay={!locked}
            muted
            loop={!isVodMode}
            onTimeUpdate={handleTimeUpdate}
            onError={handleMediaError}
          />
          {muxEnvKey && <MuxData envKey={muxEnvKey} metadata={muxMetadata} />}
        </>
      );
    }
    return (
      <Video
        ref={mediaElRef}
        src={activeUrl}
        playsInline
        preload="auto"
        autoPlay={!locked}
        muted
        loop={!isVodMode}
        onTimeUpdate={handleTimeUpdate}
        onError={handleMediaError}
      />
    );
  }, [
    muxSource,
    failoverStage,
    locked,
    isVodMode,
    handleTimeUpdate,
    handleMediaError,
    muxEnvKey,
    muxMetadata,
    isHlsUrl,
    hlsSource,
    activeUrl,
  ]);

  const castExtension = useMemo(
    () =>
      castReceiverId ? (
        <GoogleCast
          receiver={castReceiverId}
          streamType={isVodMode ? "on-demand" : "live"}
        />
      ) : null,
    [castReceiverId, isVodMode]
  );

  return (
    <div className="w-full flex flex-col bg-black select-none">
      {/* TOP BROADCAST TELEMETRY & QUICK CONTROLS BAR */}
      <div className="bg-[#080d1c] border-b border-white/10 px-3 sm:px-4 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`text-white text-[10px] font-mono font-bold px-2.5 py-1 rounded-md flex items-center gap-1.5 shadow-lg ${
              isVodMode ? "bg-indigo-600/90" : "bg-red-600/90"
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
            {isVodMode ? `REPLAY ${streamResolution}` : `LIVE ${streamResolution}`}
          </span>
          <span className="bg-black/70 border border-white/10 text-zinc-200 text-[10px] font-mono px-2.5 py-1 rounded-md flex items-center gap-1.5">
            <Radio className="w-3 h-3 text-emerald-400" />
            {usingDirectApiFeed
              ? `${match.dataSource || "ESPN"} Direct Player`
              : activeTransponder?.name || "ESPN Direct Player"}
          </span>
          <span
            className={`text-[10px] font-mono px-2 py-1 rounded-md border ${
              usingFallback
                ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
                : "bg-blue-500/10 border-blue-500/30 text-blue-300"
            }`}
          >
            {engineLabel}
          </span>
          {(activeTransponder?.signedToken || muxSource?.playback?.token) && (
            <span
              className="hidden sm:inline-flex items-center gap-1 bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-mono px-2 py-1 rounded-md"
              title="Signed playback policy active"
            >
              <ShieldCheck className="w-3 h-3" />
              Signed Stream
            </span>
          )}
          <WatchClockBadge seconds={watchedSeconds} />
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Resolution Cap Selector (live adaptive switching via Video.js HLS/Mux) */}
          <div
            className="flex items-center bg-black/70 border border-white/10 rounded-lg p-0.5 text-[10px] font-mono"
            role="group"
            aria-label="Stream quality cap"
          >
            {(["Auto", "1080p", "720p", "480p"] as const).map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => handleQualityChange(q)}
                className={`px-2 py-1 rounded-md transition-all cursor-pointer ${
                  selectedQuality === q
                    ? "bg-primary-blue text-white font-bold"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                {q}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onToggleFloatingPip}
            className={`p-1.5 sm:px-2.5 sm:py-1 rounded-lg border text-[10px] font-mono font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              isFloatingPipActive
                ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-300"
                : "bg-white/10 border-white/10 text-zinc-200 hover:bg-white/20"
            }`}
            title="Toggle Floating Mini-Player"
          >
            <PictureInPicture2 className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Mini-Player</span>
          </button>
        </div>
      </div>

      {/* VIDEO VIEWPORT (Video.js v10 LiveVideoPlayer / VideoPlayer) */}
      <div className="aspect-video w-full relative bg-black overflow-hidden">
        {isVodMode ? (
          <VideoPlayer title={matchTitle} poster={posterUrl}>
            <VideoSkin style={skinStyle}>
              {mediaContent}
              {castExtension}
            </VideoSkin>
          </VideoPlayer>
        ) : (
          <LiveVideoPlayer title={matchTitle} poster={posterUrl}>
            <SleepMoodPlayerGuard locked={locked} mediaRef={mediaElRef} />
            <LiveVideoSkin style={skinStyle}>
              {mediaContent}
              {castExtension}
            </LiveVideoSkin>
          </LiveVideoPlayer>
        )}

        {/* SLEEPMOOD LOCK OVERLAY MODAL */}
        {locked && (
          <div
            id="sleepmood-lock-overlay"
            className="absolute inset-0 bg-[#070b18]/95 backdrop-blur-md flex flex-col items-center justify-center text-center p-5 sm:p-8 z-30"
          >
            <div className="max-w-md space-y-4">
              <div className="mx-auto w-fit flex items-center gap-2 bg-amber-500/15 border border-amber-500/40 text-amber-300 px-3.5 py-1.5 rounded-full text-xs font-mono font-bold">
                <Lock className="w-3.5 h-3.5" />
                SleepMood Active ({viewsUsed}/{viewsLimit} Free Views)
              </div>

              <h3 className="text-lg sm:text-2xl font-black font-display text-white leading-tight">
                SleepMood Active - Upgrade Account or Unlock via Referrals
              </h3>

              <p className="text-xs text-zinc-300 leading-relaxed">
                {lockReason ||
                  "Free account viewing limit reached during active broadcast window. Upgrade to Premium/VIP (with coupon support) or invite friends to unlock uninterrupted streaming."}
              </p>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
                <button
                  id="btn-sleepmood-upgrade"
                  type="button"
                  onClick={onUpgradeClick}
                  className="w-full sm:w-auto px-5 py-2.5 bg-gradient-to-r from-amber-500 to-yellow-400 hover:from-amber-400 hover:to-yellow-300 text-zinc-950 font-extrabold rounded-xl text-xs flex items-center justify-center gap-1.5 transition-transform hover:scale-105 cursor-pointer shadow-lg"
                >
                  <Sparkles className="w-4 h-4" />
                  Upgrade Account (Apply Coupon)
                </button>
                <button
                  id="btn-sleepmood-referral"
                  type="button"
                  onClick={onOpenReferrals}
                  className="w-full sm:w-auto px-5 py-2.5 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                >
                  <Users className="w-4 h-4" />
                  Unlock Free via Referrals
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* CHANNEL TRANSPONDER SWITCHER & MANIFEST VERIFIER */}
      <div className="bg-[#080d1c] border-t border-white/10 px-4 py-3 flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[11px] font-mono text-zinc-400">
            <span className="font-bold text-white uppercase tracking-wider">📡 Channel Transponders:</span>
            <span className="text-zinc-500 hidden sm:inline">Switch feeds & verify live .m3u8 manifest</span>
          </div>

          <div className="flex items-center gap-2">
            {validationResult && (
              <span
                className={`text-[10px] font-mono px-2.5 py-1 rounded-lg flex items-center gap-1 border ${
                  validationResult.valid
                    ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                    : "bg-rose-500/10 border-rose-500/30 text-rose-300"
                }`}
              >
                {validationResult.valid ? (
                  <CheckCircle2 className="w-3 h-3 shrink-0" />
                ) : (
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                )}
                {validationResult.message}
              </span>
            )}
            <button
              id="btn-validate-m3u8"
              type="button"
              onClick={handleValidateManifest}
              disabled={validating}
              className="px-3 py-1 bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg text-[10px] font-mono font-bold text-blue-300 flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3 h-3 ${validating ? "animate-spin" : ""}`} />
              {validating ? "Verifying .m3u8..." : "Verify .m3u8"}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {match.hasDirectApiStream && match.streamUrl && (
            <button
              type="button"
              onClick={() => onUseDirectApiStream?.()}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-sans font-semibold border transition-all flex items-center gap-1.5 cursor-pointer ${
                usingDirectApiFeed
                  ? "bg-emerald-600 text-white border-emerald-500 shadow-md shadow-emerald-500/25"
                  : "bg-black/40 text-emerald-300 border-emerald-500/30 hover:border-emerald-400"
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  usingDirectApiFeed ? "bg-white animate-pulse" : "bg-emerald-400"
                }`}
              />
              <span>{match.dataSource || "API"} Direct Stream</span>
            </button>
          )}
          {transponders.map((t) => {
            const isSelected = !usingDirectApiFeed && activeTransponder?.id === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onSelectTransponder(t)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-sans font-semibold border transition-all flex items-center gap-1.5 cursor-pointer ${
                  isSelected
                    ? "bg-primary-blue text-white border-primary-blue shadow-md shadow-primary-blue/25"
                    : "bg-black/40 text-zinc-300 border-white/10 hover:border-white/25 hover:text-white"
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isSelected ? "bg-emerald-300 animate-pulse" : "bg-zinc-500"
                  }`}
                />
                <span>{t.name}</span>
                <span className="text-[9px] font-mono opacity-75 uppercase">({t.protocol})</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export const HlsVideoPlayer = React.memo(HlsVideoPlayerInner);
