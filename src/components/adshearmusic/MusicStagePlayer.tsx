import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  Coins,
  Download,
  Heart,
  ListMusic,
  Lock,
  MessageSquare,
  Music2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Send,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Video,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  EqualizerPresetId,
  HearMusicComment,
  HearMusicTrack,
  PlayerPlaybackMode,
  RepeatMode,
  formatCompactCount,
  formatDuration,
} from "./types";
import { resolveMusicCoverSrc } from "./musicAssets";

export const EQ_PRESETS: Record<
  EqualizerPresetId,
  { label: string; bands: [number, number, number, number, number] }
> = {
  FLAT: { label: "Studio Flat", bands: [0, 0, 0, 0, 0] },
  AFROBEATS_BASS: { label: "Afrobeats Bass", bands: [6, 4, 0, 2, 4] },
  VOCAL_CLARITY: { label: "Vocal Clarity", bands: [-2, 0, 4, 5, 2] },
  CLUB_BOOST: { label: "Club Boost", bands: [7, 5, -1, 3, 5] },
  LATE_NIGHT: { label: "Late Night", bands: [-3, 1, 2, 1, -2] },
};

const BAND_LABELS = ["60Hz", "230Hz", "910Hz", "3.6kHz", "14kHz"];

interface MusicStagePlayerProps {
  open: boolean;
  track: HearMusicTrack | null;
  queue: HearMusicTrack[];
  mode: PlayerPlaybackMode;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  playbackRate: number;
  eqPreset: EqualizerPresetId;
  eqBands: [number, number, number, number, number];
  isLiked: boolean;
  isReposted: boolean;
  isDownloaded: boolean;
  comments: HearMusicComment[];
  videoElementRef: React.RefObject<HTMLVideoElement | null>;
  onClose: () => void;
  onChangeMode: (next: PlayerPlaybackMode) => void;
  onTogglePlay: () => void;
  onSeek: (sec: number) => void;
  onPrev: () => void;
  onNext: () => void;
  onSelectTrack: (t: HearMusicTrack, autoMode?: PlayerPlaybackMode) => void;
  onChangeVolume: (v: number) => void;
  onToggleMute: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onChangePlaybackRate: (rate: number) => void;
  onSelectEqPreset: (preset: EqualizerPresetId) => void;
  onChangeEqBand: (index: number, db: number) => void;
  onToggleLike: (trackId: string) => void;
  onToggleRepost: (trackId: string) => void;
  onDownloadOffline: (track: HearMusicTrack, mediaMode: "AUDIO" | "VIDEO", quality: string) => void;
  onUnlockTrack: (track: HearMusicTrack) => void;
  onPostComment: (trackId: string, text: string, timestampSec: number) => Promise<void>;
  onSendTip: (trackId: string, amountNgn: number, message: string, timestampSec: number) => Promise<void>;
  onVideoTimeUpdate: (timeSec: number, durationSec: number) => void;
  onVideoEnded: () => void;
  onVideoPlay: () => void;
  onVideoPause: () => void;
}

type DrawerTab = "LYRICS" | "QUEUE" | "EQUALIZER" | "FAN_ZONE";

export const MusicStagePlayer: React.FC<MusicStagePlayerProps> = ({
  open,
  track,
  queue,
  mode,
  isPlaying,
  currentTime,
  duration,
  volume,
  muted,
  shuffle,
  repeat,
  playbackRate,
  eqPreset,
  eqBands,
  isLiked,
  isReposted,
  isDownloaded,
  comments,
  videoElementRef,
  onClose,
  onChangeMode,
  onTogglePlay,
  onSeek,
  onPrev,
  onNext,
  onSelectTrack,
  onChangeVolume,
  onToggleMute,
  onToggleShuffle,
  onCycleRepeat,
  onChangePlaybackRate,
  onSelectEqPreset,
  onChangeEqBand,
  onToggleLike,
  onToggleRepost,
  onDownloadOffline,
  onUnlockTrack,
  onPostComment,
  onSendTip,
  onVideoTimeUpdate,
  onVideoEnded,
  onVideoPlay,
  onVideoPause,
}) => {
  const [drawerTab, setDrawerTab] = useState<DrawerTab>("LYRICS");
  const [downloadQuality, setDownloadQuality] = useState<string>("320kbps MP3");
  const [commentInput, setCommentInput] = useState("");
  const [tipAmount, setTipAmount] = useState(500);
  const [sendingComment, setSendingComment] = useState(false);

  const trackComments = useMemo(
    () => (track ? comments.filter((c) => c.trackId === track.id) : []),
    [comments, track]
  );

  const activeLyricIdx = useMemo(() => {
    if (!track?.lyrics?.length) return -1;
    let idx = 0;
    for (let i = 0; i < track.lyrics.length; i += 1) {
      if (currentTime >= track.lyrics[i].timeSec) idx = i;
    }
    return idx;
  }, [track, currentTime]);

  if (!open || !track) return null;

  const hasVideo = Boolean(track.videoUrl || track.hlsVideoUrl);
  const coverSrc = resolveMusicCoverSrc(track.coverUrl, track.coverAsset);
  const totalSec = duration > 0 ? duration : track.durationSec || 180;

  return (
    <div
      className="fixed inset-0 z-[85] bg-[#060B19]/95 backdrop-blur-xl flex flex-col overflow-y-auto"
      role="dialog"
      aria-label={`Now Playing: ${track.title}`}
    >
      {/* Top Stage Header */}
      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-4 border-b border-white/10">
        <div className="flex items-center gap-3 min-w-0">
          <div className="text-xs font-medium text-slate-400 truncate">
            AdSHearMusic Stage <span aria-hidden="true">·</span> {track.albumTitle}
          </div>
        </div>

        {/* YouTube Music Style Audio / Video Switch */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center p-1 rounded-xl bg-white/5 border border-white/10">
            <button
              type="button"
              onClick={() => onChangeMode("AUDIO")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                mode === "AUDIO"
                  ? "bg-yellow-400 text-[#0A1128]"
                  : "text-slate-300 hover:text-white"
              }`}
            >
              <Music2 className="w-3.5 h-3.5" /> Song
            </button>
            <button
              type="button"
              disabled={!hasVideo}
              onClick={() => hasVideo && onChangeMode("VIDEO")}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                !hasVideo
                  ? "text-slate-600 cursor-not-allowed"
                  : mode === "VIDEO"
                    ? "bg-yellow-400 text-[#0A1128] cursor-pointer"
                    : "text-slate-300 hover:text-white cursor-pointer"
              }`}
              title={hasVideo ? "Switch seamlessly to Official Music Video" : "Audio-only track"}
            >
              <Video className="w-3.5 h-3.5" /> Video
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
            aria-label="Minimize full stage player"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Split Stage */}
      <div className="max-w-7xl w-full mx-auto flex-1 px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Artwork / Video Viewport + Transport Controls */}
        <div className="lg:col-span-7 space-y-5">
          <div className="relative rounded-2xl overflow-hidden bg-[#0F172A] border border-white/10 shadow-2xl">
            {mode === "VIDEO" && hasVideo ? (
              <div className="aspect-video bg-black relative">
                <video
                  ref={videoElementRef}
                  src={track.videoUrl || track.hlsVideoUrl || undefined}
                  poster={coverSrc}
                  playsInline
                  className="w-full h-full object-contain bg-black"
                  onClick={onTogglePlay}
                  onTimeUpdate={(e) =>
                    onVideoTimeUpdate(
                      e.currentTarget.currentTime,
                      e.currentTarget.duration && !Number.isNaN(e.currentTarget.duration)
                        ? e.currentTarget.duration
                        : 0
                    )
                  }
                  onEnded={onVideoEnded}
                  onPlay={onVideoPlay}
                  onPause={onVideoPause}
                />
                {!track.unlocked && (
                  <div className="absolute inset-0 bg-black/75 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center gap-3">
                    <Lock className="w-8 h-8 text-yellow-400" />
                    <p className="text-sm font-bold text-white">
                      Hi-Fi Release Locked · Preview Only
                    </p>
                    <button
                      type="button"
                      onClick={() => onUnlockTrack(track)}
                      className="px-5 py-2.5 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-xs cursor-pointer"
                    >
                      Unlock Full Master (₦{track.effectiveUnlockNgn.toLocaleString()})
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-6 sm:p-8 flex flex-col sm:flex-row items-center gap-6 bg-gradient-to-br from-[#0F172A] via-[#131F3E] to-[#0A1128]">
                <div className="w-52 h-52 sm:w-64 sm:h-64 rounded-2xl overflow-hidden border border-white/15 shadow-2xl shrink-0 relative">
                  <img
                    src={coverSrc}
                    alt={`${track.title} album cover`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent" />
                </div>

                <div className="flex-1 min-w-0 space-y-4 text-center sm:text-left">
                  <div className="space-y-1">
                    <p className="text-xs text-slate-400 font-medium">
                      {track.genre} · {track.qualityBadge} · {track.bpm} BPM
                    </p>
                    <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight leading-tight">
                      {track.title}
                    </h2>
                    <p className="text-sm text-yellow-400 font-bold">
                      {track.artistName} {track.featuring}
                    </p>
                  </div>

                  {/* Real-time reactive EQ frequency bars */}
                  <div className="flex items-end justify-center sm:justify-start gap-1.5 h-10 pt-2">
                    {[0.45, 0.8, 0.6, 0.95, 0.7, 0.5, 0.85, 0.65, 0.9, 0.55, 0.75, 0.4].map(
                      (ratio, i) => {
                        const bandLift = eqBands[i % eqBands.length] * 2;
                        const activePct = isPlaying
                          ? Math.min(100, Math.max(22, Math.round(ratio * 82 + bandLift + ((Math.floor(currentTime * 3) + i * 7) % 18))))
                          : Math.round(ratio * 32);
                        return (
                          <div
                            key={i}
                            className="w-1.5 rounded-t bg-gradient-to-t from-emerald-500 to-yellow-400 transition-all duration-150"
                            style={{ height: `${activePct}%` }}
                          />
                        );
                      }
                    )}
                  </div>

                  {!track.unlocked && (
                    <button
                      type="button"
                      onClick={() => onUnlockTrack(track)}
                      className="px-4 py-2 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-xs inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Lock className="w-3.5 h-3.5" /> Unlock Lossless (₦{track.effectiveUnlockNgn.toLocaleString()})
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Playback Scrubber & Transport */}
          <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="space-y-1.5">
              <input
                type="range"
                min={0}
                max={totalSec}
                value={Math.min(currentTime, totalSec)}
                onChange={(e) => onSeek(Number(e.target.value))}
                aria-label="Seek audio or video position"
                className="w-full accent-yellow-400 cursor-pointer h-1.5"
              />
              <div className="flex justify-between text-[11px] font-mono tabular-nums text-slate-400">
                <span>{formatDuration(currentTime)}</span>
                <span>{formatDuration(totalSec)}</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onToggleShuffle}
                  className={`min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center border cursor-pointer transition-colors ${
                    shuffle
                      ? "bg-yellow-400/15 border-yellow-400/50 text-yellow-400"
                      : "bg-white/5 border-white/10 text-slate-400 hover:text-white"
                  }`}
                  title="Shuffle queue"
                >
                  <Shuffle className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onPrev}
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 flex items-center justify-center text-white cursor-pointer"
                  title="Previous track"
                >
                  <SkipBack className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onTogglePlay}
                  className="h-12 w-12 rounded-full bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] flex items-center justify-center shadow-lg cursor-pointer transition-transform active:scale-95"
                  title={isPlaying ? "Pause" : "Play"}
                >
                  {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
                </button>
                <button
                  type="button"
                  onClick={onNext}
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 flex items-center justify-center text-white cursor-pointer"
                  title="Next track"
                >
                  <SkipForward className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onCycleRepeat}
                  className={`min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center border cursor-pointer transition-colors ${
                    repeat !== "OFF"
                      ? "bg-emerald-500/15 border-emerald-400/50 text-emerald-300"
                      : "bg-white/5 border-white/10 text-slate-400 hover:text-white"
                  }`}
                  title={`Repeat: ${repeat}`}
                >
                  {repeat === "ONE" ? <Repeat1 className="w-4 h-4" /> : <Repeat className="w-4 h-4" />}
                </button>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={playbackRate}
                  onChange={(e) => onChangePlaybackRate(Number(e.target.value))}
                  aria-label="Playback speed"
                  className="bg-[#0A1128] border border-white/15 rounded-lg px-2 py-1.5 text-xs font-mono text-slate-200 cursor-pointer"
                >
                  <option value={0.75}>0.75x</option>
                  <option value={1}>1.0x</option>
                  <option value={1.25}>1.25x</option>
                  <option value={1.5}>1.5x</option>
                </select>
                <button
                  type="button"
                  onClick={onToggleMute}
                  className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 cursor-pointer"
                  aria-label={muted ? "Unmute" : "Mute"}
                >
                  {muted || volume === 0 ? (
                    <VolumeX className="w-4 h-4 text-rose-400" />
                  ) : (
                    <Volume2 className="w-4 h-4 text-emerald-400" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={muted ? 0 : volume}
                  onChange={(e) => onChangeVolume(Number(e.target.value))}
                  aria-label="Volume"
                  className="w-20 accent-emerald-400 cursor-pointer"
                />
              </div>
            </div>

            {/* Social & Offline Download Actions Row */}
            <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onToggleLike(track.id)}
                  className={`px-3 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 cursor-pointer ${
                    isLiked
                      ? "bg-rose-500/20 border-rose-400 text-rose-300"
                      : "bg-white/5 border-white/10 text-slate-300 hover:text-white"
                  }`}
                >
                  <Heart className={`w-3.5 h-3.5 ${isLiked ? "fill-rose-400 text-rose-400" : ""}`} />
                  <span className="tabular-nums">{formatCompactCount(track.likesCount)}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onToggleRepost(track.id)}
                  className={`px-3 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 cursor-pointer ${
                    isReposted
                      ? "bg-emerald-500/20 border-emerald-400 text-emerald-300"
                      : "bg-white/5 border-white/10 text-slate-300 hover:text-white"
                  }`}
                >
                  <Repeat className="w-3.5 h-3.5" />
                  <span>{isReposted ? "Re-Upped" : "Re-Up"}</span>
                  <span className="tabular-nums text-[11px] opacity-80">
                    {formatCompactCount(track.repostsCount)}
                  </span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={downloadQuality}
                  onChange={(e) => setDownloadQuality(e.target.value)}
                  aria-label="Download quality"
                  className="bg-[#0A1128] border border-white/15 rounded-xl px-2.5 py-2 text-xs text-slate-200 cursor-pointer"
                >
                  <option value="320kbps MP3">320kbps MP3</option>
                  <option value="Lossless FLAC">Lossless FLAC</option>
                  <option value="128kbps Saver">128kbps Saver</option>
                  {hasVideo && <option value="1080p MP4 Video">1080p MP4 Video</option>}
                </select>
                <button
                  type="button"
                  onClick={() =>
                    onDownloadOffline(
                      track,
                      downloadQuality.includes("Video") ? "VIDEO" : "AUDIO",
                      downloadQuality
                    )
                  }
                  className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer ${
                    isDownloaded
                      ? "bg-emerald-500 text-[#0A1128]"
                      : "bg-yellow-400 hover:bg-yellow-300 text-[#0A1128]"
                  }`}
                >
                  {isDownloaded ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" /> Saved Offline
                    </>
                  ) : (
                    <>
                      <Download className="w-3.5 h-3.5" /> Download
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Lyrics / Up Next Queue / 5-Band EQ / Fan Zone & Tips */}
        <div className="lg:col-span-5 bg-[#0F172A] border border-white/10 rounded-2xl overflow-hidden flex flex-col max-h-[640px]">
          <div className="grid grid-cols-4 border-b border-white/10 bg-[#0A1128]/70">
            {[
              { id: "LYRICS" as DrawerTab, label: "Lyrics" },
              { id: "QUEUE" as DrawerTab, label: `Up Next (${queue.length})` },
              { id: "EQUALIZER" as DrawerTab, label: "Equalizer" },
              { id: "FAN_ZONE" as DrawerTab, label: `Fans (${trackComments.length})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setDrawerTab(t.id)}
                className={`py-3 px-2 text-xs font-bold text-center whitespace-nowrap cursor-pointer border-b-2 transition-colors ${
                  drawerTab === t.id
                    ? "border-yellow-400 text-yellow-400 bg-white/5"
                    : "border-transparent text-slate-400 hover:text-white"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4">
            {drawerTab === "LYRICS" && (
              <div className="space-y-3">
                <div className="text-xs text-slate-400">
                  Time-Synced Lyrics · Tap any line to jump
                </div>
                {track.lyrics?.length ? (
                  <div className="space-y-2.5">
                    {track.lyrics.map((l, i) => {
                      const active = i === activeLyricIdx;
                      return (
                        <button
                          key={`${l.timeSec}-${i}`}
                          type="button"
                          onClick={() => onSeek(l.timeSec)}
                          className={`w-full text-left p-2.5 rounded-xl transition-colors cursor-pointer flex items-baseline gap-3 ${
                            active
                              ? "bg-yellow-400/15 text-yellow-300 font-bold"
                              : "text-slate-300 hover:bg-white/5"
                          }`}
                        >
                          <span className="font-mono text-[11px] tabular-nums text-slate-500 shrink-0">
                            {formatDuration(l.timeSec)}
                          </span>
                          <span className="text-sm leading-relaxed">{l.line}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">
                    Lyrics unavailable for this live recording.
                  </p>
                )}
              </div>
            )}

            {drawerTab === "QUEUE" && (
              <div className="space-y-2">
                {queue.map((q, idx) => {
                  const current = q.id === track.id;
                  return (
                    <button
                      key={`${q.id}-${idx}`}
                      type="button"
                      onClick={() => onSelectTrack(q)}
                      className={`w-full flex items-center gap-3 p-2.5 rounded-xl text-left cursor-pointer transition-colors ${
                        current
                          ? "bg-yellow-400/15 border border-yellow-400/40"
                          : "hover:bg-white/5 border border-transparent"
                      }`}
                    >
                      <span className="font-mono text-xs tabular-nums text-slate-500 w-5 text-center shrink-0">
                        {idx + 1}
                      </span>
                      <img
                        src={resolveMusicCoverSrc(q.coverUrl, q.coverAsset)}
                        alt={q.title}
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 rounded-lg object-cover shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className={`text-xs font-bold truncate ${current ? "text-yellow-300" : "text-white"}`}>
                          {q.title}
                        </p>
                        <p className="text-[11px] text-slate-400 truncate">
                          {q.artistName} · {formatDuration(q.durationSec)}
                        </p>
                      </div>
                      <ListMusic className="w-4 h-4 text-slate-500 shrink-0" />
                    </button>
                  );
                })}
              </div>
            )}

            {drawerTab === "EQUALIZER" && (
              <div className="space-y-5">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-200">
                  <SlidersHorizontal className="w-4 h-4 text-yellow-400" />
                  5-Band Studio Equalizer
                </div>
                <div className="flex flex-wrap gap-2">
                  {(Object.keys(EQ_PRESETS) as EqualizerPresetId[]).map((presetKey) => (
                    <button
                      key={presetKey}
                      type="button"
                      onClick={() => onSelectEqPreset(presetKey)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer border ${
                        eqPreset === presetKey
                          ? "bg-yellow-400 text-[#0A1128] border-yellow-400"
                          : "bg-white/5 text-slate-300 border-white/10 hover:bg-white/10"
                      }`}
                    >
                      {EQ_PRESETS[presetKey].label}
                    </button>
                  ))}
                </div>

                <div className="space-y-3 pt-2">
                  {BAND_LABELS.map((freq, idx) => (
                    <div key={freq} className="flex items-center gap-3">
                      <span className="w-14 text-xs font-mono text-slate-400 shrink-0">{freq}</span>
                      <input
                        type="range"
                        min={-12}
                        max={12}
                        step={1}
                        value={eqBands[idx]}
                        onChange={(e) => onChangeEqBand(idx, Number(e.target.value))}
                        aria-label={`${freq} gain`}
                        className="flex-1 accent-yellow-400 cursor-pointer"
                      />
                      <span className="w-12 text-right font-mono tabular-nums text-xs text-yellow-300">
                        {eqBands[idx] > 0 ? `+${eqBands[idx]}` : eqBands[idx]}dB
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {drawerTab === "FAN_ZONE" && (
              <div className="space-y-4">
                {/* Tip Artist Quick Strip */}
                <div className="bg-[#0A1128] border border-yellow-400/25 rounded-xl p-3 space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-bold text-yellow-300">
                    <span className="flex items-center gap-1.5">
                      <Coins className="w-4 h-4" /> Support {track.artistName}
                    </span>
                    <span className="font-mono tabular-nums">₦{tipAmount.toLocaleString()}</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[200, 500, 1000, 2500].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setTipAmount(amt)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold cursor-pointer ${
                          tipAmount === amt
                            ? "bg-yellow-400 text-[#0A1128]"
                            : "bg-white/5 text-slate-300 hover:bg-white/10"
                        }`}
                      >
                        ₦{amt}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={async () => {
                        setSendingComment(true);
                        try {
                          await onSendTip(
                            track.id,
                            tipAmount,
                            commentInput.trim() || `Big shoutout on ${track.title}!`,
                            Math.round(currentTime)
                          );
                          setCommentInput("");
                        } finally {
                          setSendingComment(false);
                        }
                      }}
                      disabled={sendingComment}
                      className="ml-auto px-3 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#0A1128] text-xs font-black cursor-pointer disabled:opacity-50"
                    >
                      Send Artist Tip
                    </button>
                  </div>
                </div>

                {/* Comment Input */}
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!commentInput.trim()) return;
                    setSendingComment(true);
                    try {
                      await onPostComment(track.id, commentInput.trim(), Math.round(currentTime));
                      setCommentInput("");
                    } finally {
                      setSendingComment(false);
                    }
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={commentInput}
                    onChange={(e) => setCommentInput(e.target.value)}
                    placeholder={`Drop a comment at ${formatDuration(currentTime)}...`}
                    className="flex-1 bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-yellow-400"
                  />
                  <button
                    type="submit"
                    disabled={sendingComment || !commentInput.trim()}
                    className="px-3 py-2 rounded-xl bg-yellow-400 text-[#0A1128] font-black text-xs flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>

                {/* Comments List */}
                <div className="space-y-2.5">
                  {trackComments.length === 0 ? (
                    <div className="py-6 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
                      <MessageSquare className="w-5 h-5" />
                      <span>Be the first fan to comment on this track.</span>
                    </div>
                  ) : (
                    trackComments.map((c) => (
                      <div key={c.id} className="bg-[#0A1128] border border-white/10 rounded-xl p-3 space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-bold text-white">{c.userName}</span>
                          <button
                            type="button"
                            onClick={() => onSeek(c.timestampSec)}
                            className="font-mono tabular-nums text-yellow-400 hover:underline cursor-pointer"
                          >
                            @{formatDuration(c.timestampSec)}
                          </button>
                        </div>
                        <p className="text-xs text-slate-300 leading-relaxed">{c.text}</p>
                        {c.tipAmountNgn > 0 && (
                          <p className="text-[11px] font-mono font-bold text-emerald-400">
                            Tipped ₦{c.tipAmountNgn.toLocaleString()}
                          </p>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
