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
  Tv,
  RotateCcw,
} from "lucide-react";
import { Match, MatchStatus, StreamTransponder } from "../types";

export interface HlsVideoPlayerProps {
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
  const [streamResetNonce, setStreamResetNonce] = useState(0);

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

  useEffect(() => {
    setFailoverStage(0);
    setValidationResult(null);
    setWatchedSeconds(0);
  }, [primaryUrl, match.id]);

  const handleQualityChange = (q: QualityOption) => {
    setSelectedQuality(q);
    onResolutionChange(q === "1080p" || q === "Auto" ? "1080p Ultra HD" : `${q} HD`);
  };

  const handleResyncStream = () => {
    setFailoverStage(0);
    setValidationResult(null);
    setStreamResetNonce((n) => n + 1);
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
        message: "Unable to reach stream verification endpoint",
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

  const engineLabel =
    failoverStage === 2
      ? "ESPN Direct Stream · Safe MP4"
      : failoverStage === 1
        ? "ESPN Direct Stream · Backup HLS"
        : muxSource
          ? "ESPN Direct Stream · Mux"
          : isHlsUrl
            ? "ESPN Direct Stream · HLS"
            : "ESPN Direct Stream · HTML5";

  const activeChannelName = usingDirectApiFeed
    ? `${match.dataSource || "ESPN"} Official Video`
    : activeTransponder?.name || "ESPN Direct Stream";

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
            key={`mux-${streamResetNonce}-${muxSource.playbackId}`}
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
            key={`hls-${streamResetNonce}-${activeUrl}`}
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
        key={`vid-${streamResetNonce}-${activeUrl}`}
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
    streamResetNonce,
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
      {/* ESPN DIRECT STREAM BROADCAST CONSOLE HEADER */}
      <div className="bg-[#070b17] border-b border-white/10 px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-mono">
          <span
            className={`inline-flex items-center gap-1.5 font-bold uppercase tracking-wider ${
              isVodMode ? "text-indigo-300" : "text-red-400"
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isVodMode ? "bg-indigo-400" : "bg-red-500 animate-pulse"
              }`}
            />
            {isVodMode ? "REPLAY" : "ON AIR"}
          </span>

          <span className="text-white/20">/</span>

          <span className="inline-flex items-center gap-1.5 font-display font-bold text-white tracking-tight text-xs sm:text-sm">
            <Tv className="w-3.5 h-3.5 text-red-500 shrink-0" />
            ESPN Direct Stream
          </span>

          <span className="text-white/20 hidden sm:inline">·</span>

          <span className="text-zinc-400 hidden sm:inline truncate max-w-[240px]">
            {activeChannelName}
          </span>

          <span className="text-white/20 hidden md:inline">·</span>

          <span
            className={`hidden md:inline tabular-nums ${
              failoverStage > 0 ? "text-emerald-300" : "text-zinc-400"
            }`}
          >
            {engineLabel}
          </span>

          <span className="text-white/20 hidden lg:inline">·</span>

          <span className="hidden lg:inline text-zinc-400 tabular-nums">
            {streamResolution}
          </span>

          {(activeTransponder?.signedToken || muxSource?.playback?.token) && (
            <>
              <span className="text-white/20 hidden xl:inline">·</span>
              <span
                className="hidden xl:inline-flex items-center gap-1 text-emerald-400"
                title="HMAC signed stream token active"
              >
                <ShieldCheck className="w-3 h-3" />
                Signed
              </span>
            </>
          )}

          <span className="text-white/20 hidden md:inline">·</span>
          <span
            className="hidden md:inline-flex items-center gap-1 text-zinc-300 tabular-nums"
            title="Active session playback duration"
          >
            <Clock className="w-3 h-3 text-blue-400" />
            {formatWatchDuration(watchedSeconds)}
          </span>
        </div>

        {/* STREAM CONTROLS */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <div
            className="flex items-center bg-black/60 border border-white/10 rounded-lg p-0.5 text-[10px] font-mono tabular-nums"
            role="group"
            aria-label="Stream quality selector"
          >
            {(["Auto", "1080p", "720p", "480p"] as const).map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => handleQualityChange(q)}
                className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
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
            onClick={handleResyncStream}
            className="p-1.5 sm:px-2 sm:py-1 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 text-zinc-300 hover:text-white text-[10px] font-mono transition-colors cursor-pointer flex items-center gap-1"
            title="Re-sync ESPN Direct Stream"
          >
            <RotateCcw className="w-3 h-3" />
            <span className="hidden lg:inline">Re-sync</span>
          </button>

          <button
            type="button"
            onClick={onToggleFloatingPip}
            className={`p-1.5 sm:px-2.5 sm:py-1 rounded-lg border text-[10px] font-mono font-bold transition-colors cursor-pointer flex items-center gap-1.5 ${
              isFloatingPipActive
                ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                : "bg-white/5 border-white/10 text-zinc-300 hover:bg-white/10 hover:text-white"
            }`}
            title="Toggle Floating Mini-Player"
          >
            <PictureInPicture2 className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Mini-Player</span>
          </button>
        </div>
      </div>

      {/* VIDEO STAGE (Video.js v10 LiveVideoPlayer / VideoPlayer) */}
      <div className="aspect-video w-full relative bg-black overflow-hidden">
        {isVodMode ? (
          <VideoPlayer title={matchTitle}>
            <VideoSkin style={skinStyle}>
              {mediaContent}
              {castExtension}
            </VideoSkin>
          </VideoPlayer>
        ) : (
          <LiveVideoPlayer title={matchTitle}>
            <SleepMoodPlayerGuard locked={locked} mediaRef={mediaElRef} />
            <LiveVideoSkin style={skinStyle}>
              {mediaContent}
              {castExtension}
            </LiveVideoSkin>
          </LiveVideoPlayer>
        )}

        {/* SLEEPMOOD LOCK OVERLAY */}
        {locked && (
          <div
            id="sleepmood-lock-overlay"
            className="absolute inset-0 bg-[#070b18]/95 backdrop-blur-md flex flex-col items-center justify-center text-center p-5 sm:p-8 z-30"
          >
            <div className="max-w-md space-y-4">
              <div className="mx-auto w-fit flex items-center gap-2 bg-amber-500/15 border border-amber-500/40 text-amber-300 px-3.5 py-1.5 rounded-lg text-xs font-mono font-bold tabular-nums">
                <Lock className="w-3.5 h-3.5" />
                SleepMood Active · {viewsUsed}/{viewsLimit} Free Views
              </div>

              <h3 className="text-lg sm:text-2xl font-black font-display text-white leading-tight">
                SleepMood Active — Upgrade Account or Unlock via Referrals
              </h3>

              <p className="text-xs text-zinc-300 leading-relaxed">
                {lockReason ||
                  "Free account viewing limit reached during peak broadcast hours. Upgrade to Premium or VIP, or invite friends to unlock uninterrupted ESPN Direct Stream access."}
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

      {/* BROADCAST TRANSPONDER & MANIFEST BAR */}
      <div className="bg-[#070b17] border-t border-white/10 px-4 py-3 flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-[11px] font-mono text-zinc-400">
            <Radio className="w-3.5 h-3.5 text-red-500 shrink-0" />
            <span className="font-bold text-white uppercase tracking-wider">ESPN Direct Stream Feeds</span>
            <span className="text-zinc-500 hidden sm:inline">· Select active transponder or official API video</span>
          </div>

          <div className="flex items-center gap-2">
            {validationResult && (
              <span
                className={`text-[10px] font-mono px-2.5 py-1 rounded-md flex items-center gap-1 border ${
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
              className="px-3 py-1 bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg text-[10px] font-mono font-bold text-blue-300 flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3 h-3 ${validating ? "animate-spin" : ""}`} />
              {validating ? "Verifying..." : "Verify Stream"}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {match.hasDirectApiStream && match.streamUrl && (
            <button
              type="button"
              onClick={() => onUseDirectApiStream?.()}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-sans font-semibold border transition-colors flex items-center gap-1.5 cursor-pointer ${
                usingDirectApiFeed
                  ? "bg-emerald-600 text-white border-emerald-500"
                  : "bg-black/50 text-emerald-300 border-emerald-500/30 hover:border-emerald-400"
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  usingDirectApiFeed ? "bg-white animate-pulse" : "bg-emerald-400"
                }`}
              />
              <span>ESPN Direct Stream · API Video</span>
            </button>
          )}
          {transponders.map((t) => {
            const isSelected = !usingDirectApiFeed && activeTransponder?.id === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onSelectTransponder(t)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-sans font-semibold border transition-colors flex items-center gap-1.5 cursor-pointer ${
                  isSelected
                    ? "bg-primary-blue text-white border-primary-blue"
                    : "bg-black/50 text-zinc-300 border-white/10 hover:border-white/25 hover:text-white"
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isSelected ? "bg-emerald-300" : "bg-zinc-600"
                  }`}
                />
                <span>{t.name}</span>
                <span className="text-[9px] font-mono opacity-75 uppercase">{t.protocol}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export const HlsVideoPlayer = React.memo(HlsVideoPlayerInner);
export const EspnDirectStreamPlayer = HlsVideoPlayer;
