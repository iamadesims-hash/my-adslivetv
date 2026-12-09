import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Hls from "hls.js";
import type { Match, StreamTransponder } from "../types";

export interface EspnVideoPlayerProps {
  match?: Match | null;
  src?: string;
  playbackId?: string;
  watchUrl?: string;
  title?: string;
  league?: string;
  status?: string;
  transponders?: StreamTransponder[];
  activeTransponder?: StreamTransponder | null;
  onSelectTransponder?: (tp: StreamTransponder) => void;
  onStreamReady?: (resolvedUrl: string) => void;
  onStreamError?: (reason: string) => void;
  isPip?: boolean;
  className?: string;
}

export const EspnVideoPlayer: React.FC<EspnVideoPlayerProps> = ({
  match,
  src,
  playbackId,
  watchUrl,
  title,
  league,
  status,
  transponders = [],
  activeTransponder,
  onSelectTransponder,
  onStreamReady,
  onStreamError,
  isPip = false,
  className = "",
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);

  const [liveRtmpUrl, setLiveRtmpUrl] = useState<string>("");
  const [engineMode, setEngineMode] = useState<"DIRECT_RTMP_UHD" | "ESPN_ULTRA_HD">("ESPN_ULTRA_HD");
  const [qualityLabel, setQualityLabel] = useState<string>("1080p60 High Ultra HD");
  const [isBuffering, setIsBuffering] = useState<boolean>(false);

  const defaultMuxId =
    (import.meta as any)?.env?.VITE_MUX_PLAYBACK_ID ||
    "a4nOgmxGWg6gULfcBbAa00gXyfcwPnAFldF8RdsNyk8M";

  // Poll /api/live/status every 10s so active OBS/RTMP broadcasts immediately take over
  useEffect(() => {
    let active = true;
    const pollIngest = async () => {
      try {
        const res = await fetch("/api/live/status", { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        if (!active) return;
        if (data?.isLive && data?.hlsUrl) {
          setLiveRtmpUrl(String(data.hlsUrl));
          setEngineMode("DIRECT_RTMP_UHD");
        } else {
          setLiveRtmpUrl("");
          setEngineMode("ESPN_ULTRA_HD");
        }
      } catch {
        // Keep current stream active on transient poll errors
      }
    };
    pollIngest();
    const timer = window.setInterval(pollIngest, 10000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const resolvedPlaybackId = useMemo(() => {
    return (
      (activeTransponder as any)?.playbackId ||
      playbackId ||
      match?.playbackId ||
      defaultMuxId
    );
  }, [activeTransponder, playbackId, match?.playbackId, defaultMuxId]);

  const resolvedWatchUrl = useMemo(
    () => watchUrl || (match as any)?.watchUrl || "",
    [watchUrl, match]
  );

  // Prioritize ESPN+ Ultra HD / Direct RTMP HLS manifest
  const resolvedStreamUrl = useMemo(() => {
    const candidates = [
      liveRtmpUrl,
      activeTransponder?.streamUrl,
      src,
      match?.streamUrl,
      ...transponders.map((t) => t.streamUrl),
    ].filter((u): u is string => typeof u === "string" && u.includes(".m3u8"));

    return candidates[0] || `https://stream.mux.com/${resolvedPlaybackId}.m3u8`;
  }, [liveRtmpUrl, activeTransponder?.streamUrl, src, match?.streamUrl, transponders, resolvedPlaybackId]);

  const syncLiveFeed = useCallback(() => {
    const video = videoRef.current;
    const hls = hlsRef.current;
    if (!video) return;
    // Only jump to liveSyncPosition if it's a true sliding live stream (not a VOD fallback)
    if (hls && typeof hls.liveSyncPosition === "number" && hls.liveSyncPosition > 0 && video.duration === Infinity) {
      video.currentTime = hls.liveSyncPosition;
    }
    video.play().catch(() => {});
  }, []);

  // Mount High Ultra HD HLS Engine (works cleanly on both true live HLS & VOD fallback streams)
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !resolvedStreamUrl) return;

    setIsBuffering(true);
    const hideSpinnerTimeout = window.setTimeout(() => setIsBuffering(false), 3500);

    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const onCanPlay = () => setIsBuffering(false);
    video.addEventListener("canplay", onCanPlay);
    video.addEventListener("playing", onCanPlay);

    if (Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        startLevel: -1,
        capLevelToPlayerSize: false,
        maxBufferLength: 20,
        maxMaxBufferLength: 40,
        fragLoadingMaxRetry: 6,
        manifestLoadingMaxRetry: 6,
        levelLoadingMaxRetry: 6,
      });

      hlsRef.current = hls;
      hls.loadSource(resolvedStreamUrl);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, (_evt, data) => {
        setIsBuffering(false);
        const topLevel = data.levels?.[data.levels.length - 1];
        if (topLevel?.height) {
          setQualityLabel(`${topLevel.height}p60 High Ultra HD`);
        }
        // Force highest Ultra HD quality level
        if (data.levels && data.levels.length > 0) {
          hls.currentLevel = data.levels.length - 1;
        }
        video.muted = true;
        video.play().catch(() => {});
        onStreamReady?.(resolvedStreamUrl);
      });

      hls.on(Hls.Events.FRAG_BUFFERED, () => {
        setIsBuffering(false);
      });

      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (!data.fatal) return;
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
          hls.startLoad();
        } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          hls.recoverMediaError();
        } else {
          setIsBuffering(false);
          onStreamError?.(`HLS error: ${data.details}`);
          const fallbackMux = `https://stream.mux.com/${defaultMuxId}.m3u8`;
          if (resolvedStreamUrl !== fallbackMux) {
            hls.loadSource(fallbackMux);
          }
        }
      });
    } else if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = resolvedStreamUrl;
      video.muted = true;
      video.addEventListener(
        "loadedmetadata",
        () => {
          setIsBuffering(false);
          video.play().catch(() => {});
          onStreamReady?.(resolvedStreamUrl);
        },
        { once: true }
      );
    }

    return () => {
      window.clearTimeout(hideSpinnerTimeout);
      video.removeEventListener("canplay", onCanPlay);
      video.removeEventListener("playing", onCanPlay);
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [resolvedStreamUrl, defaultMuxId, onStreamReady, onStreamError]);

  const displayTitle =
    title || (match ? `${match.homeTeam} vs ${match.awayTeam}` : "AdSLiveTv ESPN Live Feed");
  const displayLeague = league || match?.league || "ESPN LIVE";
  const displayStatus = status || match?.status || "LIVE";

  // Put ESPN+ Ultra HD first, followed by other playable .m3u8 feeds
  const orderedTransponders = useMemo(() => {
    const valid = transponders.filter(
      (t) => typeof t.streamUrl === "string" && t.streamUrl.includes(".m3u8")
    );
    return [...valid].sort((a, b) => {
      const aEspn = /espn/i.test(a.name || "") ? 0 : 1;
      const bEspn = /espn/i.test(b.name || "") ? 0 : 1;
      return aEspn - bEspn;
    });
  }, [transponders]);

  if (isPip) {
    return (
      <div className={`relative w-full aspect-video bg-black overflow-hidden ${className}`}>
        <video
          ref={videoRef}
          playsInline
          autoPlay
          muted
          controls
          className="w-full h-full object-cover"
        />
        <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-sky-500/95 text-black font-mono font-bold text-[9px]">
          ESPN+ ULTRA HD
        </span>
      </div>
    );
  }

  return (
    <div
      className={`relative w-full rounded-xl overflow-hidden bg-black border border-white/10 shadow-2xl flex flex-col ${className}`}
    >
      {/* Top Broadcast & High Ultra HD Telemetry Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-zinc-950/95 border-b border-white/10 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-red-600/20 border border-red-500/40 text-red-400 font-bold uppercase tracking-wider text-[10px]">
            <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-ping" />
            {displayStatus}
          </span>
          <span className="text-sky-400 font-semibold shrink-0">{displayLeague}</span>
          <span className="text-zinc-100 font-semibold truncate">{displayTitle}</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={syncLiveFeed}
            title="Sync ESPN Ultra HD Feed"
            className="px-2.5 py-0.5 rounded text-[10px] font-mono uppercase bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-sky-300 font-bold cursor-pointer transition-colors"
          >
            ⚡ ESPN+ HIGH ULTRA HD • {qualityLabel}
          </button>

          <span className="hidden sm:inline-block px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-emerald-500/15 border border-emerald-500/40 text-emerald-300">
            {engineMode === "DIRECT_RTMP_UHD" ? "DIRECT RTMP UHD" : "ESPN PRIMARY HLS"}
          </span>

          {resolvedWatchUrl && (
            <a
              href={resolvedWatchUrl}
              target="_blank"
              rel="noreferrer"
              className="shrink-0 px-2.5 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/40 text-amber-300 font-semibold text-[11px] transition-colors"
            >
              ESPN Official ↗
            </a>
          )}
        </div>
      </div>

      {/* Main High Ultra HD Video Stage */}
      <div className="relative w-full aspect-video bg-black">
        <video
          ref={videoRef}
          playsInline
          autoPlay
          muted
          controls
          className="w-full h-full object-contain bg-black"
        />

        {isBuffering && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/50 pointer-events-none">
            <div className="px-3 py-1.5 rounded-full bg-zinc-900/90 border border-sky-500/40 text-sky-300 text-xs font-mono animate-pulse">
              Connecting ESPN+ High Ultra HD Feed...
            </div>
          </div>
        )}
      </div>

      {/* Feed / Transponder Switcher Bar (ESPN+ Ultra HD First) */}
      {orderedTransponders.length > 0 && onSelectTransponder && (
        <div className="flex items-center gap-1.5 px-3 py-2 bg-zinc-950/90 border-t border-white/5 overflow-x-auto text-[11px]">
          <span className="text-sky-400 font-mono font-bold uppercase mr-1 shrink-0">ESPN Main Feeds:</span>
          {orderedTransponders.map((tp) => {
            const isSelected = activeTransponder?.id === tp.id;
            const cleanName = tp.name.replace(/High Ultra HD/gi, "High Ultra HD");
            const cleanQuality = (tp.quality || "1080p60 High Ultra HD").replace(/High Ultra HD/gi, "High Ultra HD");
            return (
              <button
                key={tp.id}
                type="button"
                onClick={() => onSelectTransponder(tp)}
                className={`px-2.5 py-1 rounded font-semibold shrink-0 transition-colors cursor-pointer ${
                  isSelected
                    ? "bg-sky-600 text-white shadow-sm"
                    : "bg-zinc-900 hover:bg-zinc-800 text-zinc-300 border border-white/10"
                }`}
              >
                {cleanName} ({cleanQuality})
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default EspnVideoPlayer;
