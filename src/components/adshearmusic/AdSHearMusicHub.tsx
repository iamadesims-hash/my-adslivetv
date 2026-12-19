import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowDownRight,
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  Download,
  Gift,
  Heart,
  Headphones,
  ListMusic,
  Lock,
  Maximize2,
  Minus,
  Music2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Repeat,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  Trash2,
  UserCheck,
  UserPlus,
  Video,
  Volume2,
  VolumeX,
  Wallet,
} from "lucide-react";
import { ConnectedWalletBonusModal } from "../adsgamon/ConnectedWalletBonusModal";
import type { WalletModalTab } from "../adsgamon/WalletBonusModal";
import { formatNaira } from "../adsgamon/types";
import { EQ_PRESETS, MusicStagePlayer } from "./MusicStagePlayer";
import { CreatorAuthAndStudioPanel } from "./CreatorAuthAndStudioPanel";
import { resolveMusicBackdropSrc, resolveMusicCoverSrc } from "./musicAssets";
import {
  EqualizerPresetId,
  HearMusicArtist,
  HearMusicBootstrap,
  HearMusicPlaylist,
  HearMusicTrack,
  PlayerPlaybackMode,
  RepeatMode,
  formatCompactCount,
  formatDuration,
} from "./types";

interface AdSHearMusicHubProps {
  authToken?: string | null;
  syncTrigger?: number;
  onBack?: () => void;
  onRequireKycPopup?: () => void;
}

type MusicSection = "DISCOVER" | "VIDEOS" | "CHARTS" | "PLAYLISTS" | "LIBRARY" | "STUDIO";

export const AdSHearMusicHub: React.FC<AdSHearMusicHubProps> = ({
  authToken,
  syncTrigger = 0,
  onBack,
  onRequireKycPopup,
}) => {
  const [data, setData] = useState<HearMusicBootstrap | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [section, setSection] = useState<MusicSection>("DISCOVER");
  const [creatorToken, setCreatorToken] = useState<string | null>(null);
  const [moodFilter, setMoodFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<HearMusicTrack[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [selectedArtistId, setSelectedArtistId] = useState<string>("ALL");
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);
  const [newPlaylistName, setNewPlaylistName] = useState("");
  const [playlistPickerTrackId, setPlaylistPickerTrackId] = useState<string | null>(null);
  const [libraryTab, setLibraryTab] = useState<"DOWNLOADS" | "LIKED" | "HISTORY">("DOWNLOADS");

  // Audio / Video Player Engine State
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [activeTrack, setActiveTrack] = useState<HearMusicTrack | null>(null);
  const [queue, setQueue] = useState<HearMusicTrack[]>([]);
  const [playerMode, setPlayerMode] = useState<PlayerPlaybackMode>("AUDIO");
  const [stageOpen, setStageOpen] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.85);
  const [muted, setMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState<RepeatMode>("OFF");
  const [playbackRate, setPlaybackRate] = useState(1);
  const [eqPreset, setEqPreset] = useState<EqualizerPresetId>("AFROBEATS_BASS");
  const [eqBands, setEqBands] = useState<[number, number, number, number, number]>(
    EQ_PRESETS.AFROBEATS_BASS.bands
  );

  // Wallet Modal & Notifications
  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [walletModalTab, setWalletModalTab] = useState<WalletModalTab>("DEPOSIT");
  const [toast, setToast] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const notify = useCallback((type: "ok" | "err", msg: string) => {
    setToast({ type, msg });
    setTimeout(() => {
      setToast((prev) => (prev?.msg === msg ? null : prev));
    }, 4500);
  }, []);

  const authHeaders = useCallback(
    () => ({
      "Content-Type": "application/json",
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    }),
    [authToken]
  );

  const openWalletModal = useCallback((tab: WalletModalTab = "DEPOSIT") => {
    setWalletModalTab(tab);
    setWalletModalOpen(true);
  }, []);

  const fetchBootstrap = useCallback(async () => {
    try {
      const res = await fetch("/api/hearmusic/bootstrap", {
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
      });
      if (!res.ok) throw new Error("Failed to load AdSHearMusic catalog");
      const json: HearMusicBootstrap = await res.json();
      setData(json);
      setQueue((prev) => (prev.length > 0 ? prev : json.topCharts.slice(0, 12)));
      setActiveTrack((prev) =>
        prev ? json.tracks.find((t) => t.id === prev.id) || prev : null
      );
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Failed to load AdSHearMusic");
    } finally {
      setLoading(false);
    }
  }, [authToken, notify]);

  useEffect(() => {
    void fetchBootstrap();
  }, [fetchBootstrap]);

  useEffect(() => {
    if (syncTrigger > 0) {
      void fetchBootstrap();
    }
  }, [syncTrigger, fetchBootstrap]);

  // Sync volume & playback rate to active media element
  useEffect(() => {
    const activeEl = playerMode === "VIDEO" ? videoRef.current : audioRef.current;
    if (activeEl) {
      activeEl.volume = muted ? 0 : volume;
      activeEl.playbackRate = playbackRate;
    }
  }, [volume, muted, playbackRate, playerMode, activeTrack, stageOpen]);

  const recordTrackPlay = useCallback(
    async (trackId: string) => {
      try {
        const res = await fetch(`/api/hearmusic/tracks/${encodeURIComponent(trackId)}/play`, {
          method: "POST",
          headers: authHeaders(),
        });
        if (res.ok) {
          const json = await res.json();
          setData((prev) =>
            prev
              ? {
                  ...prev,
                  wallet: json.wallet || prev.wallet,
                  history: json.history || prev.history,
                  tracks: prev.tracks.map((t) =>
                    t.id === trackId ? { ...t, playsCount: json.playsCount } : t
                  ),
                }
              : prev
          );
        }
      } catch {
        // Non-blocking telemetry
      }
    },
    [authHeaders]
  );

  const playTrack = useCallback(
    (track: HearMusicTrack, autoMode?: PlayerPlaybackMode, customQueue?: HearMusicTrack[]) => {
      const hasVideo = Boolean(track.videoUrl || track.hlsVideoUrl);
      const nextMode: PlayerPlaybackMode =
        autoMode === "VIDEO" && hasVideo
          ? "VIDEO"
          : autoMode === "AUDIO"
            ? "AUDIO"
            : track.mediaType === "VIDEO" && hasVideo
              ? "VIDEO"
              : "AUDIO";

      if (customQueue && customQueue.length > 0) {
        setQueue(customQueue);
      } else {
        setQueue((prev) => {
          if (prev.some((q) => q.id === track.id)) return prev;
          return [track, ...prev];
        });
      }

      if (audioRef.current) audioRef.current.pause();
      if (videoRef.current) videoRef.current.pause();

      setActiveTrack(track);
      setPlayerMode(nextMode);
      setCurrentTime(0);
      setDuration(track.durationSec || 180);
      setIsPlaying(true);
      if (nextMode === "VIDEO") setStageOpen(true);

      void recordTrackPlay(track.id);

      requestAnimationFrame(() => {
        const el = nextMode === "VIDEO" ? videoRef.current : audioRef.current;
        if (el) {
          el.currentTime = 0;
          el.volume = muted ? 0 : volume;
          el.playbackRate = playbackRate;
          void el.play().catch(() => {});
        }
      });
    },
    [muted, playbackRate, recordTrackPlay, volume]
  );

  const handleTogglePlay = useCallback(() => {
    if (!activeTrack) return;
    const el = playerMode === "VIDEO" && stageOpen ? videoRef.current : audioRef.current;
    if (!el) return;
    if (el.paused) {
      void el.play().catch(() => {});
      setIsPlaying(true);
    } else {
      el.pause();
      setIsPlaying(false);
    }
  }, [activeTrack, playerMode, stageOpen]);

  const handleSwitchMode = useCallback(
    (nextMode: PlayerPlaybackMode) => {
      if (!activeTrack) return;
      const currentEl = playerMode === "VIDEO" ? videoRef.current : audioRef.current;
      const resumeSec = currentEl ? currentEl.currentTime : currentTime;
      const shouldResume = isPlaying;
      if (currentEl) currentEl.pause();

      setPlayerMode(nextMode);
      if (nextMode === "VIDEO") setStageOpen(true);

      setTimeout(() => {
        const targetEl = nextMode === "VIDEO" ? videoRef.current : audioRef.current;
        if (targetEl) {
          targetEl.currentTime = Math.min(resumeSec, targetEl.duration || resumeSec);
          targetEl.volume = muted ? 0 : volume;
          targetEl.playbackRate = playbackRate;
          if (shouldResume) {
            void targetEl.play().catch(() => {});
          }
        }
      }, 60);
    },
    [activeTrack, currentTime, isPlaying, muted, playbackRate, playerMode, volume]
  );

  const handleNextTrack = useCallback(() => {
    if (!activeTrack || queue.length === 0) return;
    if (repeat === "ONE") {
      playTrack(activeTrack, playerMode);
      return;
    }
    const idx = queue.findIndex((t) => t.id === activeTrack.id);
    if (shuffle && queue.length > 1) {
      const others = queue.filter((t) => t.id !== activeTrack.id);
      const pick = others[Math.floor(Math.random() * others.length)];
      if (pick) playTrack(pick, playerMode);
      return;
    }
    const nextIdx = idx + 1;
    if (nextIdx < queue.length) {
      playTrack(queue[nextIdx], playerMode);
    } else if (repeat === "ALL" && queue[0]) {
      playTrack(queue[0], playerMode);
    } else {
      setIsPlaying(false);
    }
  }, [activeTrack, playTrack, playerMode, queue, repeat, shuffle]);

  const handlePrevTrack = useCallback(() => {
    if (!activeTrack || queue.length === 0) return;
    if (currentTime > 4) {
      const el = playerMode === "VIDEO" && stageOpen ? videoRef.current : audioRef.current;
      if (el) el.currentTime = 0;
      setCurrentTime(0);
      return;
    }
    const idx = queue.findIndex((t) => t.id === activeTrack.id);
    const prevIdx = idx > 0 ? idx - 1 : queue.length - 1;
    if (queue[prevIdx]) playTrack(queue[prevIdx], playerMode);
  }, [activeTrack, currentTime, playTrack, playerMode, queue, stageOpen]);

  const handleSeek = useCallback(
    (sec: number) => {
      const el = playerMode === "VIDEO" && stageOpen ? videoRef.current : audioRef.current;
      if (el) el.currentTime = sec;
      setCurrentTime(sec);
    },
    [playerMode, stageOpen]
  );

  // Live catalog sync
  const handleSyncCatalog = async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/hearmusic/sync", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ force: true }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Sync failed");
      setData(json);
      notify("ok", `Synced ${json.total || json.tracks?.length || 0} live tracks & music videos.`);
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Could not sync music feeds");
    } finally {
      setSyncing(false);
    }
  };

  const handleSearch = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const q = searchQuery.trim();
    if (!q) {
      setSearchResults(null);
      return;
    }
    setSearching(true);
    try {
      const mode = section === "VIDEOS" ? "VIDEO" : "ALL";
      const res = await fetch(
        `/api/hearmusic/search?q=${encodeURIComponent(q)}&mode=${mode}`,
        { headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Search failed");
      setSearchResults(json.tracks || []);
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Search failed");
    } finally {
      setSearching(false);
    }
  };

  const handleToggleLike = async (trackId: string) => {
    const res = await fetch(`/api/hearmusic/tracks/${encodeURIComponent(trackId)}/like`, {
      method: "POST",
      headers: authHeaders(),
    });
    const json = await res.json();
    if (!res.ok) {
      notify("err", json.error || "Sign in to save liked tracks.");
      return;
    }
    setData((prev) =>
      prev
        ? {
            ...prev,
            likedTrackIds: json.likedTrackIds,
            tracks: prev.tracks.map((t) =>
              t.id === trackId ? { ...t, likesCount: json.likesCount } : t
            ),
            topCharts: prev.topCharts.map((t) =>
              t.id === trackId ? { ...t, likesCount: json.likesCount } : t
            ),
          }
        : prev
    );
  };

  const handleToggleRepost = async (trackId: string) => {
    const res = await fetch(`/api/hearmusic/tracks/${encodeURIComponent(trackId)}/repost`, {
      method: "POST",
      headers: authHeaders(),
    });
    const json = await res.json();
    if (!res.ok) {
      notify("err", json.error || "Could not re-up track.");
      return;
    }
    setData((prev) =>
      prev
        ? {
            ...prev,
            repostedTrackIds: json.repostedTrackIds,
            tracks: prev.tracks.map((t) =>
              t.id === trackId ? { ...t, repostsCount: json.repostsCount } : t
            ),
          }
        : prev
    );
    notify("ok", json.reposted ? "Re-Upped to your profile feed!" : "Removed Re-Up.");
  };

  const handleFollowArtist = async (artist: HearMusicArtist) => {
    const res = await fetch(`/api/hearmusic/artists/${encodeURIComponent(artist.id)}/follow`, {
      method: "POST",
      headers: authHeaders(),
    });
    const json = await res.json();
    if (!res.ok) {
      notify("err", json.error || "Could not update artist follow.");
      return;
    }
    setData((prev) =>
      prev
        ? {
            ...prev,
            followedArtistIds: json.followedArtistIds,
            artists: prev.artists.map((a) =>
              a.id === artist.id ? { ...a, followersCount: json.followersCount } : a
            ),
          }
        : prev
    );
    notify("ok", json.following ? `Following ${artist.name}` : `Unfollowed ${artist.name}`);
  };

  const handleUnlockTrack = async (track: HearMusicTrack) => {
    const res = await fetch(`/api/hearmusic/tracks/${encodeURIComponent(track.id)}/unlock`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ paymentBucket: "MAIN" }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify("err", json.error || "Insufficient balance. Top up your wallet.");
      openWalletModal("DEPOSIT");
      return;
    }
    notify("ok", `Unlocked ${track.title} (${track.qualityBadge}) for streaming & offline save!`);
    await fetchBootstrap();
  };

  const triggerFileSave = useCallback(
    async (downloadId: string, fallbackName: string) => {
      try {
        const res = await fetch(`/api/hearmusic/download/${encodeURIComponent(downloadId)}/file`, {
          headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
        });
        if (!res.ok) return;
        const blob = await res.blob();
        const cd = res.headers.get("content-disposition") || "";
        const match = cd.match(/filename="([^"]+)"/i);
        const filename = match?.[1] || `${fallbackName}.mp3`;
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
      } catch {
        // File already saved inside AdSHearMusic Offline Library
      }
    },
    [authToken]
  );

  const handleDownloadOffline = async (
    track: HearMusicTrack,
    mediaMode: "AUDIO" | "VIDEO" = "AUDIO",
    quality = "320kbps MP3"
  ) => {
    const res = await fetch("/api/hearmusic/download/queue", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ trackId: track.id, mediaMode, quality }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify("err", json.error || "Unlock track to download offline.");
      return;
    }
    setData((prev) => (prev ? { ...prev, downloads: json.downloads } : prev));
    notify("ok", `Saved "${track.title}" (${quality}) to Offline Library.`);
    if (json.download?.id) {
      await triggerFileSave(
        json.download.id,
        track.title.replace(/[^a-z0-9]+/gi, "_").toLowerCase()
      );
    }
  };

  const handleDeleteDownload = async (id: string) => {
    const res = await fetch(`/api/hearmusic/download/${encodeURIComponent(id)}`, {
      method: "DELETE",
      headers: authHeaders(),
    });
    const json = await res.json();
    if (res.ok) {
      setData((prev) => (prev ? { ...prev, downloads: json.downloads } : prev));
      notify("ok", "Removed from Offline Downloads.");
    }
  };

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newPlaylistName.trim();
    if (!title) return;
    const res = await fetch("/api/hearmusic/playlists", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ title }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify("err", json.error || "Could not create playlist.");
      return;
    }
    setData((prev) => (prev ? { ...prev, playlists: json.playlists } : prev));
    setNewPlaylistName("");
    setSelectedPlaylistId(json.playlist.id);
    notify("ok", `Created playlist "${json.playlist.title}".`);
  };

  const handleAddTrackToPlaylist = async (playlistId: string, trackId: string, action: "ADD" | "REMOVE" = "ADD") => {
    const res = await fetch(`/api/hearmusic/playlists/${encodeURIComponent(playlistId)}/tracks`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ trackId, action }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify("err", json.error || "Could not update playlist.");
      return;
    }
    setData((prev) => (prev ? { ...prev, playlists: json.playlists } : prev));
    setPlaylistPickerTrackId(null);
    notify("ok", action === "ADD" ? "Added to playlist." : "Removed from playlist.");
  };

  const handleDeletePlaylist = async (playlistId: string) => {
    const res = await fetch(`/api/hearmusic/playlists/${encodeURIComponent(playlistId)}`, {
      method: "DELETE",
      headers: authHeaders(),
    });
    const json = await res.json();
    if (res.ok) {
      setData((prev) => (prev ? { ...prev, playlists: json.playlists } : prev));
      if (selectedPlaylistId === playlistId) setSelectedPlaylistId(null);
      notify("ok", "Playlist deleted.");
    }
  };

  const handlePostComment = async (trackId: string, text: string, timestampSec: number) => {
    const res = await fetch(`/api/hearmusic/tracks/${encodeURIComponent(trackId)}/comment`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ text, timestampSec }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify("err", json.error || "Could not post comment.");
      return;
    }
    setData((prev) =>
      prev
        ? {
            ...prev,
            comments: [json.comment, ...prev.comments.filter((c) => c.id !== json.comment.id)],
          }
        : prev
    );
  };

  const handleSendTip = async (
    trackId: string,
    amountNgn: number,
    message: string,
    timestampSec: number
  ) => {
    const res = await fetch(`/api/hearmusic/tracks/${encodeURIComponent(trackId)}/tip`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ amountNgn, message, timestampSec }),
    });
    const json = await res.json();
    if (!res.ok) {
      notify("err", json.error || "Tip failed. Top up your wallet.");
      openWalletModal("DEPOSIT");
      return;
    }
    setData((prev) =>
      prev
        ? {
            ...prev,
            wallet: json.wallet || prev.wallet,
            comments: [json.comment, ...prev.comments.filter((c) => c.id !== json.comment.id)],
          }
        : prev
    );
    notify("ok", `Sent ₦${amountNgn.toLocaleString()} tip to artist!`);
  };

  // Filtered Lists
  const filteredTracks = useMemo(() => {
    const source = searchResults ?? data?.tracks ?? [];
    return source.filter((t) => {
      const moodOk =
        moodFilter === "ALL" ||
        t.genre.toLowerCase().includes(moodFilter.toLowerCase()) ||
        t.mood.toLowerCase() === moodFilter.toLowerCase();
      const artistOk = selectedArtistId === "ALL" || t.artistId === selectedArtistId;
      return moodOk && artistOk;
    });
  }, [data?.tracks, moodFilter, searchResults, selectedArtistId]);

  const heroTrack = useMemo(() => {
    if (!data?.tracks.length) return null;
    return data.tracks.find((t) => t.isFeaturedHero) || data.tracks[0];
  }, [data?.tracks]);

  const customPlaylists = useMemo(
    () => (data?.playlists || []).filter((p) => !p.isEditorial),
    [data?.playlists]
  );

  const selectedPlaylist: HearMusicPlaylist | null = useMemo(() => {
    if (!data?.playlists.length) return null;
    return (
      data.playlists.find((p) => p.id === selectedPlaylistId) || data.playlists[0] || null
    );
  }, [data?.playlists, selectedPlaylistId]);

  const downloadedTrackIds = useMemo(
    () => new Set((data?.downloads || []).map((d) => d.trackId)),
    [data?.downloads]
  );

  const likedSet = useMemo(() => new Set(data?.likedTrackIds || []), [data?.likedTrackIds]);
  const repostSet = useMemo(() => new Set(data?.repostedTrackIds || []), [data?.repostedTrackIds]);
  const followedSet = useMemo(() => new Set(data?.followedArtistIds || []), [data?.followedArtistIds]);

  if (loading || !data) {
    return (
      <div className="min-h-[60vh] bg-[#0A1128] border border-white/10 rounded-2xl p-12 flex flex-col items-center justify-center gap-3">
        <div className="w-10 h-10 border-4 border-yellow-400 border-t-transparent rounded-full animate-spin" />
        <p className="text-xs font-bold text-slate-300 tracking-wide">
          Loading AdSHearMusic Audio &amp; Video Platform...
        </p>
      </div>
    );
  }

  return (
    <div className={`space-y-6 text-slate-100 ${activeTrack ? "pb-28" : ""}`}>
      {/* Persistent Audio Element for Background / Browse Playback */}
      <audio
        ref={audioRef}
        src={activeTrack?.audioUrl || undefined}
        onTimeUpdate={(e) => {
          if (playerMode === "AUDIO") {
            setCurrentTime(e.currentTarget.currentTime);
            if (e.currentTarget.duration && !Number.isNaN(e.currentTarget.duration)) {
              setDuration(e.currentTarget.duration);
            }
          }
        }}
        onEnded={handleNextTrack}
        onPause={() => {
          if (playerMode === "AUDIO") setIsPlaying(false);
        }}
        onPlay={() => {
          if (playerMode === "AUDIO") setIsPlaying(true);
        }}
        className="hidden"
      />

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed top-4 right-4 z-[130] px-4 py-3 rounded-xl shadow-2xl border text-xs font-bold flex items-center gap-2 max-w-sm ${
            toast.type === "ok"
              ? "bg-emerald-950/95 border-emerald-400 text-emerald-200"
              : "bg-red-950/95 border-red-400 text-red-200"
          }`}
        >
          {toast.type === "ok" ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          )}
          <span>{toast.msg}</span>
        </div>
      )}

      {/* Workspace Top Bar (3-Zone Balanced Header) */}
      <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
        {/* Zone 1: Brand Title */}
        <div className="flex items-center gap-3 shrink-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-slate-200 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-yellow-400" />
              Live TV
            </button>
          )}
          <div className="w-9 h-9 rounded-xl bg-yellow-400 text-[#0A1128] flex items-center justify-center shrink-0">
            <Headphones className="w-5 h-5" />
          </div>
          <span className="text-xl font-black tracking-tight text-white whitespace-nowrap shrink-0">
            AdS<span className="text-yellow-400">Hear</span>Music
          </span>
        </div>

        {/* Zone 2: Section Navigation Links */}
        <div className="flex items-center gap-1 overflow-x-auto bg-[#0A1128] p-1 rounded-xl border border-white/10">
          {(
            [
              { id: "DISCOVER", label: "Discover" },
              { id: "VIDEOS", label: "Music Videos" },
              { id: "CHARTS", label: "Top Charts" },
              { id: "PLAYLISTS", label: "Playlists" },
              { id: "LIBRARY", label: `Offline (${data.downloads.length})` },
              { id: "STUDIO", label: "Creator Studio" },
            ] as { id: MusicSection; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                section === tab.id
                  ? "bg-yellow-400 text-[#0A1128]"
                  : "text-slate-300 hover:text-white hover:bg-white/5"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Zone 3: Wallet, Bonus & Sync Action */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => openWalletModal("DEPOSIT")}
            className="px-3 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-xs font-mono flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Wallet className="w-4 h-4 text-emerald-400" />
            <span className="font-black text-white tabular-nums">
              {formatNaira(data.wallet.mainBalance)}
            </span>
            <span className="text-yellow-400 font-bold hidden sm:inline tabular-nums">
              | Bonus {formatNaira(data.wallet.bonusBalance)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => openWalletModal("BONUSES")}
            className="px-3 py-2 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Gift className="w-3.5 h-3.5" /> Bonus / Deposit
          </button>

          <button
            type="button"
            onClick={handleSyncCatalog}
            disabled={syncing}
            className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-slate-200 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            title="Sync latest Afrobeats, Pop & Music Videos"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-emerald-400 ${syncing ? "animate-spin" : ""}`} />
            <span className="hidden md:inline">Refresh Charts</span>
          </button>
        </div>
      </div>

      {/* Search & Genre / Mood Filter Toolbar */}
      <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <form onSubmit={handleSearch} className="flex items-center gap-2 flex-1 max-w-xl">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (!e.target.value.trim()) setSearchResults(null);
              }}
              placeholder="Search songs, artists, albums, or music videos (e.g. Burna Boy, Rema, Tems)..."
              className="w-full bg-[#0A1128] border border-white/15 rounded-xl pl-10 pr-3 py-2.5 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-yellow-400"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="px-4 py-2.5 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-xs whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            {searching ? "Searching..." : "Search"}
          </button>
          {searchResults && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setSearchResults(null);
              }}
              className="px-3 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-slate-300 cursor-pointer"
            >
              Clear
            </button>
          )}
        </form>

        <div className="flex items-center gap-1.5 overflow-x-auto">
          {["ALL", "Afrobeats", "Amapiano", "Hip-Hop", "R&B", "Party", "Workout", "Chill"].map(
            (m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMoodFilter(m)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  moodFilter === m
                    ? "bg-emerald-500 text-[#0A1128] font-bold"
                    : "bg-[#0A1128] text-slate-300 hover:text-white border border-white/10"
                }`}
              >
                {m === "ALL" ? "All Vibes" : m}
              </button>
            )
          )}
        </div>
      </div>

      {/* SECTION 1: DISCOVER */}
      {section === "DISCOVER" && (
        <div className="space-y-8">
          {/* Dominant Hero Premiere Spotlight (16:9 Stage Visual) */}
          {heroTrack && !searchResults && selectedArtistId === "ALL" && (
            <section className="relative rounded-2xl overflow-hidden border border-white/10 bg-[#0F172A]">
              <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
                <div className="lg:col-span-7 relative min-h-[280px] sm:min-h-[340px]">
                  <img
                    src={resolveMusicBackdropSrc(
                      heroTrack.backdropUrl,
                      heroTrack.backdropAsset,
                      heroTrack.coverAsset,
                      heroTrack.coverUrl
                    )}
                    alt={`${heroTrack.title} live stage`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-r from-[#0A1128]/90 via-[#0A1128]/45 to-transparent" />
                </div>

                <div className="lg:col-span-5 p-6 sm:p-8 flex flex-col justify-center space-y-4 bg-gradient-to-br from-[#0F172A] to-[#0A1128]">
                  <p className="text-xs font-medium text-yellow-400">
                    Featured Premiere · {heroTrack.genre} · {heroTrack.qualityBadge}
                  </p>
                  <h1 className="text-3xl sm:text-4xl font-black font-display tracking-tight text-white leading-tight [text-wrap:balance]">
                    {heroTrack.title}
                  </h1>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    {heroTrack.artistName} {heroTrack.featuring} · {heroTrack.albumTitle} ·{" "}
                    <span className="font-mono tabular-nums text-white">
                      {formatCompactCount(heroTrack.playsCount)} plays
                    </span>
                  </p>

                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => playTrack(heroTrack, "AUDIO", data.topCharts)}
                      className="px-5 py-2.5 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-xs flex items-center gap-2 cursor-pointer"
                    >
                      <Play className="w-4 h-4 fill-current" /> Play Audio
                    </button>
                    {(heroTrack.videoUrl || heroTrack.hlsVideoUrl) && (
                      <button
                        type="button"
                        onClick={() => playTrack(heroTrack, "VIDEO", data.musicVideos)}
                        className="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs flex items-center gap-2 border border-white/15 cursor-pointer"
                      >
                        <Video className="w-4 h-4 text-emerald-400" /> Watch Video
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDownloadOffline(heroTrack, "AUDIO", "320kbps MP3")}
                      className="px-4 py-2.5 rounded-xl bg-[#0A1128] hover:bg-white/10 text-slate-200 font-bold text-xs flex items-center gap-1.5 border border-white/15 cursor-pointer"
                    >
                      <Download className="w-4 h-4 text-yellow-400" /> Save Offline
                    </button>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Verified Artists Spotlight */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">Featured Artists</h2>
              {selectedArtistId !== "ALL" && (
                <button
                  type="button"
                  onClick={() => setSelectedArtistId("ALL")}
                  className="text-xs font-bold text-yellow-400 hover:underline cursor-pointer"
                >
                  Show All Artists
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-4">
              {data.artists.slice(0, 6).map((artist) => {
                const isFollowed = followedSet.has(artist.id);
                const active = selectedArtistId === artist.id;
                return (
                  <div
                    key={artist.id}
                    className={`rounded-2xl p-3.5 border transition-colors flex flex-col justify-between gap-3 ${
                      active
                        ? "bg-yellow-400/10 border-yellow-400/50"
                        : "bg-[#0F172A] border-white/10 hover:border-white/25"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedArtistId((prev) => (prev === artist.id ? "ALL" : artist.id))
                      }
                      className="text-left space-y-2.5 cursor-pointer"
                    >
                      <img
                        src={resolveMusicCoverSrc(artist.coverUrl, artist.coverAsset)}
                        alt={artist.name}
                        referrerPolicy="no-referrer"
                        className="w-full aspect-square rounded-full object-cover border border-white/10"
                      />
                      <div className="space-y-0.5">
                        <p className="text-sm font-bold text-white truncate">{artist.name}</p>
                        <p className="text-xs text-slate-400 truncate">
                          {artist.genre} ·{" "}
                          <span className="font-mono tabular-nums">
                            {formatCompactCount(artist.monthlyListeners)}
                          </span>
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleFollowArtist(artist)}
                      className={`w-full py-1.5 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                        isFollowed
                          ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/40"
                          : "bg-white/5 hover:bg-white/15 text-slate-200 border border-white/10"
                      }`}
                    >
                      {isFollowed ? (
                        <>
                          <UserCheck className="w-3.5 h-3.5" /> Following
                        </>
                      ) : (
                        <>
                          <UserPlus className="w-3.5 h-3.5" /> Follow
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Trending Singles & Hot Drops Grid */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-white">
                {searchResults
                  ? `Search Results (${filteredTracks.length})`
                  : selectedArtistId !== "ALL"
                    ? `Tracks by ${data.artists.find((a) => a.id === selectedArtistId)?.name || "Artist"}`
                    : "Trending Songs & Fresh Drops"}
              </h2>
              <span className="text-xs text-slate-400 font-mono tabular-nums">
                {filteredTracks.length} tracks ready
              </span>
            </div>

            {filteredTracks.length === 0 ? (
              <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-10 text-center space-y-2">
                <p className="text-sm font-bold text-white">No matching tracks found</p>
                <p className="text-xs text-slate-400">
                  Clear your mood filter or search another artist or song title.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {filteredTracks.slice(0, 18).map((track) => {
                  const current = activeTrack?.id === track.id;
                  const liked = likedSet.has(track.id);
                  const saved = downloadedTrackIds.has(track.id);
                  const hasVideo = Boolean(track.videoUrl || track.hlsVideoUrl);

                  return (
                    <div
                      key={track.id}
                      className={`rounded-2xl p-3.5 border transition-colors flex flex-col gap-3 ${
                        current
                          ? "bg-[#152244] border-yellow-400/50"
                          : "bg-[#0F172A] border-white/10 hover:border-white/25"
                      }`}
                    >
                      <div className="flex items-center gap-3.5">
                        <div className="relative w-16 h-16 rounded-xl overflow-hidden shrink-0 border border-white/10 group">
                          <img
                            src={resolveMusicCoverSrc(track.coverUrl, track.coverAsset)}
                            alt={track.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              current ? handleTogglePlay() : playTrack(track, "AUDIO", filteredTracks)
                            }
                            aria-label={current && isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
                            className="absolute inset-0 bg-black/50 flex items-center justify-center text-white opacity-90 hover:opacity-100 cursor-pointer"
                          >
                            {current && isPlaying ? (
                              <Pause className="w-5 h-5 text-yellow-400" />
                            ) : (
                              <Play className="w-5 h-5 fill-current" />
                            )}
                          </button>
                        </div>

                        <div className="min-w-0 flex-1 space-y-1">
                          <button
                            type="button"
                            onClick={() => {
                              playTrack(track, "AUDIO", filteredTracks);
                              setStageOpen(true);
                            }}
                            className="text-sm font-bold text-white hover:text-yellow-400 truncate block text-left w-full cursor-pointer"
                          >
                            {track.title}
                          </button>
                          <p className="text-xs text-slate-300 truncate">
                            {track.artistName} {track.featuring}
                          </p>
                          <p className="text-[11px] text-slate-400 font-mono tabular-nums truncate">
                            {track.genre} · {formatDuration(track.durationSec)} ·{" "}
                            {formatCompactCount(track.playsCount)} plays
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleToggleLike(track.id)}
                            className={`p-2 rounded-lg text-xs cursor-pointer ${
                              liked ? "text-rose-400 bg-rose-500/15" : "text-slate-400 hover:text-white bg-white/5"
                            }`}
                            title="Like track"
                          >
                            <Heart className={`w-3.5 h-3.5 ${liked ? "fill-current" : ""}`} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleRepost(track.id)}
                            className={`p-2 rounded-lg text-xs cursor-pointer ${
                              repostSet.has(track.id)
                                ? "text-emerald-400 bg-emerald-500/15"
                                : "text-slate-400 hover:text-white bg-white/5"
                            }`}
                            title="Re-Up track"
                          >
                            <Repeat className="w-3.5 h-3.5" />
                          </button>
                          {hasVideo && (
                            <button
                              type="button"
                              onClick={() => playTrack(track, "VIDEO", data.musicVideos)}
                              className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-xs font-bold text-slate-200 flex items-center gap-1 cursor-pointer"
                              title="Switch to Official Music Video"
                            >
                              <Video className="w-3.5 h-3.5 text-yellow-400" /> Video
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setPlaylistPickerTrackId((prev) =>
                                prev === track.id ? null : track.id
                              )
                            }
                            className="p-2 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 cursor-pointer"
                            title="Add to custom playlist"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {!track.unlocked ? (
                          <button
                            type="button"
                            onClick={() => handleUnlockTrack(track)}
                            className="px-3 py-1.5 rounded-lg bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] text-xs font-black flex items-center gap-1 cursor-pointer"
                          >
                            <Lock className="w-3 h-3" /> ₦{track.effectiveUnlockNgn}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleDownloadOffline(track, "AUDIO", "320kbps MP3")}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer ${
                              saved
                                ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/40"
                                : "bg-white/5 hover:bg-white/15 text-slate-200"
                            }`}
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>{saved ? "Offline" : "Save"}</span>
                          </button>
                        )}
                      </div>

                      {/* Inline Custom Playlist Picker */}
                      {playlistPickerTrackId === track.id && (
                        <div className="bg-[#0A1128] border border-white/15 rounded-xl p-2.5 space-y-1.5">
                          <p className="text-[11px] font-bold text-slate-300">Add to Playlist:</p>
                          {customPlaylists.length === 0 ? (
                            <button
                              type="button"
                              onClick={() => setSection("PLAYLISTS")}
                              className="text-xs text-yellow-400 hover:underline cursor-pointer"
                            >
                              Create your first custom playlist →
                            </button>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {customPlaylists.map((pl) => (
                                <button
                                  key={pl.id}
                                  type="button"
                                  onClick={() => handleAddTrackToPlaylist(pl.id, track.id, "ADD")}
                                  className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-yellow-400 hover:text-[#0A1128] text-xs text-slate-200 cursor-pointer"
                                >
                                  + {pl.title}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Music Videos Strip */}
          {data.musicVideos.length > 0 && !searchResults && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-white">Official Music Videos</h2>
                <button
                  type="button"
                  onClick={() => setSection("VIDEOS")}
                  className="text-xs font-bold text-yellow-400 hover:underline cursor-pointer"
                >
                  View All Videos →
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {data.musicVideos.slice(0, 4).map((vid) => (
                  <button
                    key={vid.id}
                    type="button"
                    onClick={() => playTrack(vid, "VIDEO", data.musicVideos)}
                    className="text-left bg-[#0F172A] border border-white/10 hover:border-yellow-400/40 rounded-2xl overflow-hidden group cursor-pointer transition-colors"
                  >
                    <div className="aspect-video relative overflow-hidden">
                      <img
                        src={resolveMusicBackdropSrc(
                          vid.backdropUrl,
                          vid.backdropAsset,
                          vid.coverAsset,
                          vid.coverUrl
                        )}
                        alt={vid.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent flex items-center justify-center">
                        <div className="w-11 h-11 rounded-full bg-yellow-400 text-[#0A1128] flex items-center justify-center shadow-lg">
                          <Play className="w-5 h-5 fill-current ml-0.5" />
                        </div>
                      </div>
                      <span className="absolute bottom-2 right-2 bg-black/75 px-2 py-0.5 rounded text-[11px] font-mono tabular-nums text-white">
                        {formatDuration(vid.durationSec)}
                      </span>
                    </div>
                    <div className="p-3 space-y-1">
                      <p className="text-sm font-bold text-white truncate">{vid.title}</p>
                      <p className="text-xs text-slate-400 truncate">
                        {vid.artistName} · {vid.qualityBadge}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* SECTION 2: MUSIC VIDEOS (YOUTUBE MUSIC VIDEO GALLERY) */}
      {section === "VIDEOS" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold text-white">HD Music Video Channels &amp; Live Sessions</h2>
              <p className="text-xs text-slate-400">
                Switch seamlessly between Audio &amp; Music Video inside the stage player.
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-400">
              {data.musicVideos.length} videos
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {(searchResults ? filteredTracks.filter((t) => t.videoUrl || t.hlsVideoUrl) : data.musicVideos).map(
              (vid) => (
                <div
                  key={vid.id}
                  className="bg-[#0F172A] border border-white/10 rounded-2xl overflow-hidden flex flex-col justify-between"
                >
                  <button
                    type="button"
                    onClick={() => playTrack(vid, "VIDEO", data.musicVideos)}
                    className="text-left group cursor-pointer"
                  >
                    <div className="aspect-video relative overflow-hidden">
                      <img
                        src={resolveMusicBackdropSrc(
                          vid.backdropUrl,
                          vid.backdropAsset,
                          vid.coverAsset,
                          vid.coverUrl
                        )}
                        alt={vid.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent flex items-center justify-center">
                        <div className="w-12 h-12 rounded-full bg-yellow-400 text-[#0A1128] flex items-center justify-center shadow-xl">
                          <Play className="w-5 h-5 fill-current ml-0.5" />
                        </div>
                      </div>
                      <span className="absolute bottom-2 right-2 bg-black/80 px-2 py-0.5 rounded text-[11px] font-mono tabular-nums text-white">
                        {formatDuration(vid.durationSec)}
                      </span>
                    </div>
                  </button>

                  <div className="p-4 space-y-3">
                    <div>
                      <h3 className="text-sm font-bold text-white truncate">{vid.title}</h3>
                      <p className="text-xs text-slate-400 truncate">
                        {vid.artistName} · {vid.genre} · {formatCompactCount(vid.playsCount)} views
                      </p>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => playTrack(vid, "VIDEO", data.musicVideos)}
                        className="px-3.5 py-2 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <Video className="w-3.5 h-3.5" /> Watch HD
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadOffline(vid, "VIDEO", "1080p MP4 Video")}
                        className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/15 text-xs font-bold text-slate-200 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5 text-emerald-400" /> Save MP4
                      </button>
                    </div>
                  </div>
                </div>
              )
            )}
          </div>
        </div>
      )}

      {/* SECTION 3: TOP CHARTS (AUDIOMACK / BOOMPLAY RANKED TABLE) */}
      {section === "CHARTS" && (
        <div className="bg-[#0F172A] border border-white/10 rounded-2xl overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-white">AdSHearMusic Top 25 Charts</h2>
              <p className="text-xs text-slate-400">
                Ranked by real-time streams, downloads, and fan re-ups.
              </p>
            </div>
            <button
              type="button"
              onClick={() => data.topCharts[0] && playTrack(data.topCharts[0], "AUDIO", data.topCharts)}
              className="px-4 py-2 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" /> Play Chart #1 → #25
            </button>
          </div>

          <div className="divide-y divide-white/10">
            {data.topCharts.map((track, idx) => {
              const current = activeTrack?.id === track.id;
              return (
                <div
                  key={track.id}
                  className={`px-4 py-3 flex items-center gap-3 sm:gap-4 transition-colors ${
                    current ? "bg-yellow-400/10" : "hover:bg-white/[0.03]"
                  }`}
                >
                  <div className="w-10 flex items-center justify-between shrink-0 font-mono tabular-nums">
                    <span className="text-sm font-black text-white">{idx + 1}</span>
                    {track.chartDelta > 0 ? (
                      <ArrowUpRight className="w-3.5 h-3.5 text-emerald-400" />
                    ) : track.chartDelta < 0 ? (
                      <ArrowDownRight className="w-3.5 h-3.5 text-rose-400" />
                    ) : (
                      <Minus className="w-3 h-3 text-slate-500" />
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      current ? handleTogglePlay() : playTrack(track, "AUDIO", data.topCharts)
                    }
                    className="relative w-11 h-11 rounded-lg overflow-hidden shrink-0 cursor-pointer"
                  >
                    <img
                      src={resolveMusicCoverSrc(track.coverUrl, track.coverAsset)}
                      alt={track.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </button>

                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => playTrack(track, "AUDIO", data.topCharts)}
                      className="text-sm font-bold text-white hover:text-yellow-400 truncate block text-left w-full cursor-pointer"
                    >
                      {track.title}
                    </button>
                    <p className="text-xs text-slate-400 truncate">
                      {track.artistName} · {track.albumTitle}
                    </p>
                  </div>

                  <div className="hidden md:block text-right font-mono tabular-nums text-xs text-slate-300 shrink-0">
                    {formatCompactCount(track.playsCount)} plays
                  </div>
                  <div className="hidden sm:block text-right font-mono tabular-nums text-xs text-slate-400 w-12 shrink-0">
                    {formatDuration(track.durationSec)}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleLike(track.id)}
                      className={`p-2 rounded-lg cursor-pointer ${
                        likedSet.has(track.id) ? "text-rose-400" : "text-slate-400 hover:text-white"
                      }`}
                      aria-label="Like track"
                    >
                      <Heart className={`w-4 h-4 ${likedSet.has(track.id) ? "fill-current" : ""}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadOffline(track, "AUDIO", "320kbps MP3")}
                      className="p-2 rounded-lg bg-white/5 hover:bg-white/15 text-slate-200 cursor-pointer"
                      aria-label="Download offline"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SECTION 4: PLAYLISTS & CUSTOM MIXES (SPOTIFY / BOOMPLAY) */}
      {section === "PLAYLISTS" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 space-y-4">
            <form
              onSubmit={handleCreatePlaylist}
              className="bg-[#0F172A] border border-white/10 rounded-2xl p-4 flex gap-2"
            >
              <input
                type="text"
                value={newPlaylistName}
                onChange={(e) => setNewPlaylistName(e.target.value)}
                placeholder="New playlist name (e.g. Lagos Drive)..."
                className="flex-1 bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-yellow-400"
              />
              <button
                type="submit"
                disabled={!newPlaylistName.trim()}
                className="px-4 py-2 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-xs cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                + Create
              </button>
            </form>

            <div className="space-y-2.5">
              {data.playlists.map((pl) => {
                const active = selectedPlaylist?.id === pl.id;
                return (
                  <div
                    key={pl.id}
                    className={`rounded-2xl p-3.5 border flex items-center justify-between gap-3 transition-colors ${
                      active
                        ? "bg-[#152244] border-yellow-400/50"
                        : "bg-[#0F172A] border-white/10 hover:border-white/25"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedPlaylistId(pl.id)}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <img
                        src={resolveMusicCoverSrc(pl.coverUrl, pl.coverAsset)}
                        alt={pl.title}
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-xl object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-white truncate">{pl.title}</p>
                        <p className="text-xs text-slate-400 truncate">
                          {pl.curator} · {pl.trackIds.length} tracks
                        </p>
                      </div>
                    </button>

                    {!pl.isEditorial && (
                      <button
                        type="button"
                        onClick={() => handleDeletePlaylist(pl.id)}
                        className="p-2 rounded-lg text-slate-400 hover:text-rose-400 cursor-pointer"
                        aria-label={`Delete ${pl.title}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-7 bg-[#0F172A] border border-white/10 rounded-2xl p-5 space-y-4">
            {selectedPlaylist ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
                  <div className="flex items-center gap-4 min-w-0">
                    <img
                      src={resolveMusicCoverSrc(selectedPlaylist.coverUrl, selectedPlaylist.coverAsset)}
                      alt={selectedPlaylist.title}
                      referrerPolicy="no-referrer"
                      className="w-20 h-20 rounded-xl object-cover shrink-0"
                    />
                    <div className="min-w-0 space-y-1">
                      <p className="text-xs text-yellow-400 font-semibold">
                        {selectedPlaylist.isEditorial ? "Editorial Mix" : "Personal Playlist"} ·{" "}
                        {selectedPlaylist.mood}
                      </p>
                      <h3 className="text-xl font-black text-white truncate">
                        {selectedPlaylist.title}
                      </h3>
                      <p className="text-xs text-slate-400 truncate">{selectedPlaylist.subtitle}</p>
                    </div>
                  </div>

                  {(() => {
                    const plTracks = selectedPlaylist.trackIds
                      .map((id) => data.tracks.find((t) => t.id === id))
                      .filter((t): t is HearMusicTrack => Boolean(t));
                    return (
                      <button
                        type="button"
                        disabled={plTracks.length === 0}
                        onClick={() => plTracks[0] && playTrack(plTracks[0], "AUDIO", plTracks)}
                        className="px-4 py-2.5 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Play className="w-4 h-4 fill-current" /> Play Mix ({plTracks.length})
                      </button>
                    );
                  })()}
                </div>

                <div className="space-y-2">
                  {selectedPlaylist.trackIds.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-400 space-y-2">
                      <ListMusic className="w-6 h-6 mx-auto text-slate-500" />
                      <p>This playlist is empty. Tap + on any track in Discover to add songs.</p>
                    </div>
                  ) : (
                    selectedPlaylist.trackIds.map((tid, idx) => {
                      const track = data.tracks.find((t) => t.id === tid);
                      if (!track) return null;
                      return (
                        <div
                          key={`${tid}-${idx}`}
                          className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-white/5"
                        >
                          <span className="font-mono text-xs tabular-nums text-slate-500 w-5 text-center">
                            {idx + 1}
                          </span>
                          <img
                            src={resolveMusicCoverSrc(track.coverUrl, track.coverAsset)}
                            alt={track.title}
                            referrerPolicy="no-referrer"
                            className="w-10 h-10 rounded-lg object-cover shrink-0"
                          />
                          <button
                            type="button"
                            onClick={() => playTrack(track, "AUDIO")}
                            className="min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <p className="text-sm font-bold text-white truncate">{track.title}</p>
                            <p className="text-xs text-slate-400 truncate">
                              {track.artistName} · {formatDuration(track.durationSec)}
                            </p>
                          </button>
                          {!selectedPlaylist.isEditorial && (
                            <button
                              type="button"
                              onClick={() =>
                                handleAddTrackToPlaylist(selectedPlaylist.id, track.id, "REMOVE")
                              }
                              className="p-2 text-slate-400 hover:text-rose-400 cursor-pointer"
                              title="Remove from playlist"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            ) : null}
          </div>
        </div>
      )}

      {/* SECTION 5: OFFLINE DOWNLOADS & LIBRARY (AUDIOMACK / BOOMPLAY) */}
      {section === "LIBRARY" && (
        <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div className="flex items-center gap-2">
              {(
                [
                  { id: "DOWNLOADS", label: `Offline Downloads (${data.downloads.length})` },
                  { id: "LIKED", label: `Liked Songs (${data.likedTrackIds.length})` },
                  { id: "HISTORY", label: `Recently Played (${data.history.length})` },
                ] as const
              ).map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setLibraryTab(sub.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                    libraryTab === sub.id
                      ? "bg-yellow-400 text-[#0A1128]"
                      : "bg-[#0A1128] text-slate-300 hover:text-white border border-white/10"
                  }`}
                >
                  {sub.label}
                </button>
              ))}
            </div>

            <div className="text-xs font-mono tabular-nums text-slate-400">
              Offline Storage:{" "}
              <span className="text-white font-bold">
                {data.downloads.reduce((sum, d) => sum + Number(d.fileSizeMb || 0), 0).toFixed(1)} MB
              </span>
            </div>
          </div>

          {libraryTab === "DOWNLOADS" && (
            <div className="space-y-3">
              {data.downloads.length === 0 ? (
                <div className="py-12 text-center space-y-2 text-slate-400">
                  <Download className="w-7 h-7 mx-auto text-slate-500" />
                  <p className="text-sm font-bold text-white">No offline tracks saved yet</p>
                  <p className="text-xs">
                    Tap Save or Download on any song or music video to store it offline.
                  </p>
                </div>
              ) : (
                data.downloads.map((dl) => {
                  const track = data.tracks.find((t) => t.id === dl.trackId);
                  return (
                    <div
                      key={dl.id}
                      className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-[#0A1128] border border-white/10"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={resolveMusicCoverSrc(dl.coverUrl, dl.coverAsset)}
                          alt={dl.title}
                          referrerPolicy="no-referrer"
                          className="w-12 h-12 rounded-lg object-cover shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-white truncate">{dl.title}</p>
                          <p className="text-xs text-slate-400 truncate">
                            {dl.artistName} · {dl.quality} ·{" "}
                            <span className="font-mono tabular-nums">{dl.fileSizeMb} MB</span>
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {track && (
                          <button
                            type="button"
                            onClick={() =>
                              playTrack(track, dl.mediaType === "VIDEO" ? "VIDEO" : "AUDIO")
                            }
                            className="px-3 py-1.5 rounded-lg bg-yellow-400 text-[#0A1128] text-xs font-black flex items-center gap-1 cursor-pointer"
                          >
                            <Play className="w-3.5 h-3.5 fill-current" /> Play
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            triggerFileSave(
                              dl.id,
                              dl.title.replace(/[^a-z0-9]+/gi, "_").toLowerCase()
                            )
                          }
                          className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold text-white cursor-pointer"
                        >
                          Export File
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteDownload(dl.id)}
                          className="p-2 rounded-lg text-slate-400 hover:text-rose-400 cursor-pointer"
                          aria-label="Remove download"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {libraryTab === "LIKED" && (
            <div className="space-y-2.5">
              {data.likedTrackIds.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-400">
                  No liked songs yet. Tap the heart button on any song to build your favorites.
                </p>
              ) : (
                data.likedTrackIds.map((tid) => {
                  const track = data.tracks.find((t) => t.id === tid);
                  if (!track) return null;
                  return (
                    <div
                      key={tid}
                      className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#0A1128] border border-white/10"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={resolveMusicCoverSrc(track.coverUrl, track.coverAsset)}
                          alt={track.title}
                          referrerPolicy="no-referrer"
                          className="w-11 h-11 rounded-lg object-cover shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-white truncate">{track.title}</p>
                          <p className="text-xs text-slate-400 truncate">
                            {track.artistName} · {formatDuration(track.durationSec)}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => playTrack(track, "AUDIO")}
                        className="px-3.5 py-1.5 rounded-lg bg-yellow-400 text-[#0A1128] text-xs font-black cursor-pointer"
                      >
                        Play
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {libraryTab === "HISTORY" && (
            <div className="space-y-2.5">
              {data.history.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-400">
                  Your listening history will appear here once you play tracks.
                </p>
              ) : (
                data.history.map((h, idx) => {
                  const track = data.tracks.find((t) => t.id === h.trackId);
                  if (!track) return null;
                  return (
                    <div
                      key={`${h.trackId}-${idx}`}
                      className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#0A1128] border border-white/10"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={resolveMusicCoverSrc(track.coverUrl, track.coverAsset)}
                          alt={track.title}
                          referrerPolicy="no-referrer"
                          className="w-11 h-11 rounded-lg object-cover shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-white truncate">{track.title}</p>
                          <p className="text-xs text-slate-400 truncate">
                            {track.artistName} · Played{" "}
                            {new Date(h.playedAt).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => playTrack(track, "AUDIO")}
                        className="px-3.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold text-white cursor-pointer"
                      >
                        Replay
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      )}

      {/* SECTION 6: CREATOR STUDIO (ARTIST · MANAGER · SONGWRITER · DJ) */}
      {section === "STUDIO" && (
        <CreatorAuthAndStudioPanel
          creatorToken={creatorToken}
          onCreatorTokenChange={setCreatorToken}
          onPlayTrack={(track, mode) => playTrack(track, mode)}
          onCatalogUpdated={() => void fetchBootstrap()}
          onNotify={notify}
        />
      )}

      {/* PERSISTENT MINI NOW-PLAYING BAR */}
      {activeTrack && !stageOpen && (
        <div className="fixed bottom-3 left-3 right-3 z-[75] max-w-[1520px] mx-auto bg-[#0F172A]/95 backdrop-blur-xl border border-yellow-400/35 rounded-2xl px-4 py-2.5 shadow-2xl flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setStageOpen(true)}
            className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
          >
            <img
              src={resolveMusicCoverSrc(activeTrack.coverUrl, activeTrack.coverAsset)}
              alt={activeTrack.title}
              referrerPolicy="no-referrer"
              className="w-11 h-11 rounded-xl object-cover shrink-0 border border-white/15"
            />
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-bold text-white truncate">{activeTrack.title}</p>
              <p className="text-[11px] text-slate-400 truncate">
                {activeTrack.artistName} ·{" "}
                <span className="font-mono tabular-nums">
                  {formatDuration(currentTime)} / {formatDuration(duration || activeTrack.durationSec)}
                </span>
              </p>
            </div>
          </button>

          {/* Compact Progress Bar (Desktop) */}
          <div className="hidden md:flex items-center gap-2 w-56 lg:w-72">
            <input
              type="range"
              min={0}
              max={duration || activeTrack.durationSec || 180}
              value={Math.min(currentTime, duration || activeTrack.durationSec || 180)}
              onChange={(e) => handleSeek(Number(e.target.value))}
              aria-label="Seek track"
              className="w-full accent-yellow-400 cursor-pointer h-1"
            />
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handlePrevTrack}
              className="hidden sm:flex p-2 rounded-lg text-slate-300 hover:text-white cursor-pointer"
              aria-label="Previous"
            >
              <SkipBack className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleTogglePlay}
              className="w-10 h-10 rounded-full bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] flex items-center justify-center cursor-pointer"
              aria-label={isPlaying ? "Pause" : "Play"}
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5 fill-current" />}
            </button>
            <button
              type="button"
              onClick={handleNextTrack}
              className="p-2 rounded-lg text-slate-300 hover:text-white cursor-pointer"
              aria-label="Next"
            >
              <SkipForward className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              className="hidden sm:flex p-2 rounded-lg text-slate-300 hover:text-white cursor-pointer"
              aria-label={muted ? "Unmute" : "Mute"}
            >
              {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
            </button>
            {(activeTrack.videoUrl || activeTrack.hlsVideoUrl) && (
              <button
                type="button"
                onClick={() => handleSwitchMode(playerMode === "VIDEO" ? "AUDIO" : "VIDEO")}
                className="hidden sm:flex px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold text-white items-center gap-1 cursor-pointer"
              >
                {playerMode === "VIDEO" ? <Music2 className="w-3.5 h-3.5" /> : <Video className="w-3.5 h-3.5 text-yellow-400" />}
                <span>{playerMode === "VIDEO" ? "Audio" : "Video"}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setStageOpen(true)}
              className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-yellow-400 cursor-pointer"
              aria-label="Open full player stage"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* EXPANDED AUDIO & VIDEO STAGE MODAL */}
      <MusicStagePlayer
        open={stageOpen}
        track={activeTrack}
        queue={queue}
        mode={playerMode}
        isPlaying={isPlaying}
        currentTime={currentTime}
        duration={duration}
        volume={volume}
        muted={muted}
        shuffle={shuffle}
        repeat={repeat}
        playbackRate={playbackRate}
        eqPreset={eqPreset}
        eqBands={eqBands}
        isLiked={Boolean(activeTrack && likedSet.has(activeTrack.id))}
        isReposted={Boolean(activeTrack && repostSet.has(activeTrack.id))}
        isDownloaded={Boolean(activeTrack && downloadedTrackIds.has(activeTrack.id))}
        comments={data.comments}
        videoElementRef={videoRef}
        onClose={() => {
          if (playerMode === "VIDEO") {
            handleSwitchMode("AUDIO");
          }
          setStageOpen(false);
        }}
        onChangeMode={handleSwitchMode}
        onTogglePlay={handleTogglePlay}
        onSeek={handleSeek}
        onPrev={handlePrevTrack}
        onNext={handleNextTrack}
        onSelectTrack={(t, autoMode) => playTrack(t, autoMode)}
        onChangeVolume={(v) => {
          setVolume(v);
          if (v > 0 && muted) setMuted(false);
        }}
        onToggleMute={() => setMuted((m) => !m)}
        onToggleShuffle={() => setShuffle((s) => !s)}
        onCycleRepeat={() =>
          setRepeat((r) => (r === "OFF" ? "ALL" : r === "ALL" ? "ONE" : "OFF"))
        }
        onChangePlaybackRate={setPlaybackRate}
        onSelectEqPreset={(preset) => {
          setEqPreset(preset);
          setEqBands([...EQ_PRESETS[preset].bands]);
        }}
        onChangeEqBand={(idx, db) =>
          setEqBands((prev) => {
            const next: [number, number, number, number, number] = [...prev] as [
              number,
              number,
              number,
              number,
              number,
            ];
            next[idx] = db;
            return next;
          })
        }
        onToggleLike={handleToggleLike}
        onToggleRepost={handleToggleRepost}
        onDownloadOffline={handleDownloadOffline}
        onUnlockTrack={handleUnlockTrack}
        onPostComment={handlePostComment}
        onSendTip={handleSendTip}
        onVideoTimeUpdate={(tSec, dSec) => {
          if (playerMode === "VIDEO") {
            setCurrentTime(tSec);
            if (dSec > 0) setDuration(dSec);
          }
        }}
        onVideoEnded={handleNextTrack}
        onVideoPlay={() => {
          if (playerMode === "VIDEO") setIsPlaying(true);
        }}
        onVideoPause={() => {
          if (playerMode === "VIDEO") setIsPlaying(false);
        }}
      />

      {/* UNIFIED ADSGAMON WALLET, PAYSTACK CHECKOUT, WITHDRAWALS & BONUS CENTER */}
      <ConnectedWalletBonusModal
        open={walletModalOpen}
        onClose={() => setWalletModalOpen(false)}
        initialTab={walletModalTab}
        authToken={authToken}
        syncTrigger={syncTrigger}
        onRefreshParent={fetchBootstrap}
        onNotify={notify}
        onOpenKycModal={onRequireKycPopup}
        autoHandlePaystackCallback
        onPaystackCallbackDetected={() => {
          setWalletModalTab("DEPOSIT");
          setWalletModalOpen(true);
        }}
      />
    </div>
  );
};
