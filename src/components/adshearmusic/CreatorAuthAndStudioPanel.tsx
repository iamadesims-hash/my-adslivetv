import React, { useCallback, useEffect, useState } from "react";
import {
  ArrowUpRight,
  Briefcase,
  CheckCircle2,
  Disc3,
  Edit3,
  FileAudio,
  FileVideo,
  Image as ImageIcon,
  LogOut,
  Mic2,
  PenTool,
  Play,
  Send,
  ShieldCheck,
  Trash2,
  Upload,
  UserCheck,
} from "lucide-react";
import { formatNaira } from "../adsgamon/types";
import { resolveMusicCoverSrc } from "./musicAssets";
import {
  CreatorMePayload,
  CreatorRole,
  HearMusicTrack,
  formatCompactCount,
} from "./types";

interface CreatorAuthAndStudioPanelProps {
  creatorToken: string | null;
  onCreatorTokenChange: (token: string | null) => void;
  onPlayTrack: (track: HearMusicTrack, mode: "AUDIO" | "VIDEO") => void;
  onCatalogUpdated: () => void;
  onNotify: (type: "ok" | "err", msg: string) => void;
}

const ROLE_OPTIONS: {
  id: CreatorRole;
  label: string;
  tagline: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  {
    id: "ARTIST",
    label: "Artist",
    tagline: "Release singles, albums, music videos & earn tips",
    icon: Mic2,
  },
  {
    id: "MANAGER",
    label: "Manager",
    tagline: "Manage rosters, upload masters & track royalty splits",
    icon: Briefcase,
  },
  {
    id: "SONGWRITER",
    label: "Songwriter",
    tagline: "Publish synced lyrics, demos & co-write credits",
    icon: PenTool,
  },
  {
    id: "DJ",
    label: "DJ",
    tagline: "Upload club mixes, live sets & curated remixes",
    icon: Disc3,
  },
];

const GENRES = [
  "Afrobeats",
  "Amapiano",
  "Hip-Hop",
  "R&B / Soul",
  "Alte",
  "Gospel",
  "Afro-Pop",
  "Dancehall",
  "Electronic",
  "DJ Mix",
];

const MOODS = ["Party", "Chill", "Workout", "Focus"];

const STATUS_STYLE: Record<string, string> = {
  PUBLISHED: "text-emerald-400",
  PENDING_REVIEW: "text-yellow-400",
  DRAFT: "text-slate-300",
  REJECTED: "text-rose-400",
  ARCHIVED: "text-slate-400",
};

export const CreatorAuthAndStudioPanel: React.FC<CreatorAuthAndStudioPanelProps> = ({
  creatorToken,
  onCreatorTokenChange,
  onPlayTrack,
  onCatalogUpdated,
  onNotify,
}) => {
  const [authMode, setAuthMode] = useState<"SIGNUP" | "SIGNIN">("SIGNUP");
  const [studioTab, setStudioTab] = useState<"UPLOAD" | "CATALOG" | "PROFILE">("UPLOAD");
  const [loading, setLoading] = useState(false);
  const [me, setMe] = useState<CreatorMePayload | null>(null);

  // Auth form state
  const [role, setRole] = useState<CreatorRole>("ARTIST");
  const [fullName, setFullName] = useState("");
  const [stageName, setStageName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [genre, setGenre] = useState("Afrobeats");
  const [country, setCountry] = useState("Nigeria");
  const [labelOrRoster, setLabelOrRoster] = useState("");
  const [socialHandle, setSocialHandle] = useState("");

  // Upload form state
  const [title, setTitle] = useState("");
  const [artistName, setArtistName] = useState("");
  const [featuring, setFeaturing] = useState("");
  const [albumTitle, setAlbumTitle] = useState("");
  const [trackGenre, setTrackGenre] = useState("Afrobeats");
  const [mood, setMood] = useState("Party");
  const [durationSec, setDurationSec] = useState(210);
  const [bpm, setBpm] = useState(108);
  const [priceTier, setPriceTier] = useState<"FREE" | "PREMIUM">("FREE");
  const [unlockPriceNgn, setUnlockPriceNgn] = useState(350);
  const [downloadable, setDownloadable] = useState(true);
  const [isExplicit, setIsExplicit] = useState(false);
  const [audioUrl, setAudioUrl] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [coverUrl, setCoverUrl] = useState("");
  const [fileSizeMb, setFileSizeMb] = useState(6.5);
  const [videoSizeMb, setVideoSizeMb] = useState(0);
  const [lyricsText, setLyricsText] = useState("");
  const [uploadingKind, setUploadingKind] = useState<"AUDIO" | "VIDEO" | "IMAGE" | null>(null);
  const [submittingTrack, setSubmittingTrack] = useState(false);

  // Inline edit state
  const [editingTrack, setEditingTrack] = useState<HearMusicTrack | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editLyrics, setEditLyrics] = useState("");
  const [editPriceTier, setEditPriceTier] = useState<"FREE" | "PREMIUM">("FREE");
  const [editUnlockPrice, setEditUnlockPrice] = useState(350);

  // Profile edit state
  const [pStageName, setPStageName] = useState("");
  const [pBio, setPBio] = useState("");
  const [pGenre, setPGenre] = useState("Afrobeats");
  const [pCountry, setPCountry] = useState("Nigeria");
  const [pLabel, setPLabel] = useState("");
  const [pBookingEmail, setPBookingEmail] = useState("");
  const [pHandle, setPHandle] = useState("");
  const [pRoyalty, setPRoyalty] = useState(80);
  const [savingProfile, setSavingProfile] = useState(false);

  const hydrateCreatorState = useCallback((payload: CreatorMePayload) => {
    setMe(payload);
    setArtistName((prev) => prev || payload.creator.stageName);
    setTrackGenre(payload.creator.genre || "Afrobeats");
    setPStageName(payload.creator.stageName);
    setPBio(payload.creator.bio || "");
    setPGenre(payload.creator.genre || "Afrobeats");
    setPCountry(payload.creator.country || "Nigeria");
    setPLabel(payload.creator.labelOrRoster || "");
    setPBookingEmail(payload.creator.bookingEmail || payload.creator.email);
    setPHandle(payload.creator.socialHandle || payload.creator.handle || "");
    setPRoyalty(payload.creator.royaltySplitPct ?? 80);
  }, []);

  const fetchMe = useCallback(async () => {
    if (!creatorToken) {
      setMe(null);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/hearmusic/creator/me", {
        headers: { "X-Creator-Token": creatorToken },
      });
      if (!res.ok) {
        onCreatorTokenChange(null);
        setMe(null);
        return;
      }
      const json: CreatorMePayload = await res.json();
      hydrateCreatorState(json);
    } catch {
      onNotify("err", "Unable to load creator studio profile.");
    } finally {
      setLoading(false);
    }
  }, [creatorToken, hydrateCreatorState, onCreatorTokenChange, onNotify]);

  useEffect(() => {
    void fetchMe();
  }, [fetchMe]);

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch("/api/hearmusic/creator/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          role,
          fullName,
          stageName: stageName || fullName,
          email,
          password,
          genre,
          country,
          labelOrRoster,
          socialHandle,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Unable to create studio account.");
      onCreatorTokenChange(json.token);
      hydrateCreatorState(json);
      setPassword("");
      onNotify("ok", `Welcome to AdSHearMusic Studio, ${json.creator.stageName}!`);
      onCatalogUpdated();
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Signup failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleSignin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch("/api/hearmusic/creator/signin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Invalid credentials.");
      onCreatorTokenChange(json.token);
      hydrateCreatorState(json);
      setPassword("");
      onNotify("ok", `Signed in as ${json.creator.stageName} (${json.creator.role}).`);
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Sign-in failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleSignout = async () => {
    if (creatorToken) {
      await fetch("/api/hearmusic/creator/signout", {
        method: "POST",
        headers: { "X-Creator-Token": creatorToken },
      }).catch(() => {});
    }
    onCreatorTokenChange(null);
    setMe(null);
    onNotify("ok", "Signed out of Creator Studio.");
  };

  const handleBinaryFileUpload = async (
    file: File | undefined,
    expectedKind: "AUDIO" | "VIDEO" | "IMAGE"
  ) => {
    if (!file || !creatorToken) return;
    const maxMb = me?.studioPolicy?.maxUploadMb || 20;
    if (file.size > maxMb * 1024 * 1024) {
      onNotify("err", `File exceeds studio limit (${maxMb} MB).`);
      return;
    }
    setUploadingKind(expectedKind);
    try {
      const res = await fetch("/api/hearmusic/creator/upload-binary", {
        method: "POST",
        headers: {
          "X-Creator-Token": creatorToken,
          "Content-Type": file.type || (expectedKind === "VIDEO" ? "video/mp4" : expectedKind === "IMAGE" ? "image/jpeg" : "audio/mpeg"),
        },
        body: file,
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Upload failed.");
      if (expectedKind === "AUDIO") {
        setAudioUrl(json.url);
        setFileSizeMb(json.sizeMb || 5.0);
      } else if (expectedKind === "VIDEO") {
        setVideoUrl(json.url);
        setVideoSizeMb(json.sizeMb || 15.0);
      } else {
        setCoverUrl(json.url);
      }
      onNotify("ok", `${expectedKind} uploaded (${json.sizeMb} MB).`);
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "File upload failed.");
    } finally {
      setUploadingKind(null);
    }
  };

  const handleSubmitTrack = async (publishIntent: "DRAFT" | "SUBMIT" | "PUBLISH") => {
    if (!creatorToken) return;
    if (!title.trim()) {
      onNotify("err", "Enter a release title.");
      return;
    }
    if (!audioUrl.trim() && !videoUrl.trim()) {
      onNotify("err", "Upload an audio/video file or paste a valid HTTPS stream URL.");
      return;
    }
    setSubmittingTrack(true);
    try {
      const res = await fetch("/api/hearmusic/creator/tracks", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Creator-Token": creatorToken,
        },
        body: JSON.stringify({
          title,
          artistName: artistName || me?.creator.stageName,
          featuring,
          albumTitle,
          genre: trackGenre,
          mood,
          durationSec: Number(durationSec) || 210,
          bpm: Number(bpm) || 108,
          priceTier,
          unlockPriceNgn: Number(unlockPriceNgn) || 350,
          downloadable,
          isExplicit,
          audioUrl,
          videoUrl,
          coverUrl,
          fileSizeMb,
          videoSizeMb,
          lyricsText,
          publishIntent,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Unable to save release.");
      hydrateCreatorState(json);
      setTitle("");
      setFeaturing("");
      setAlbumTitle("");
      setAudioUrl("");
      setVideoUrl("");
      setCoverUrl("");
      setLyricsText("");
      setStudioTab("CATALOG");
      onCatalogUpdated();
      const statusMsg =
        json.track.status === "PUBLISHED"
          ? "Release published live on AdSHearMusic!"
          : json.track.status === "DRAFT"
            ? "Release saved to your private drafts."
            : "Submitted for editorial review & publishing.";
      onNotify("ok", statusMsg);
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setSubmittingTrack(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!creatorToken) return;
    setSavingProfile(true);
    try {
      const res = await fetch("/api/hearmusic/creator/profile", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "X-Creator-Token": creatorToken,
        },
        body: JSON.stringify({
          stageName: pStageName,
          bio: pBio,
          genre: pGenre,
          country: pCountry,
          labelOrRoster: pLabel,
          bookingEmail: pBookingEmail,
          socialHandle: pHandle,
          royaltySplitPct: Number(pRoyalty) || 80,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to update profile.");
      hydrateCreatorState(json);
      onCatalogUpdated();
      onNotify("ok", "Studio profile updated.");
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Update failed.");
    } finally {
      setSavingProfile(false);
    }
  };

  const startEditTrack = (t: HearMusicTrack) => {
    setEditingTrack(t);
    setEditTitle(t.title);
    setEditLyrics(
      (t.lyrics || [])
        .map((l) => `${Math.floor(l.timeSec / 60)}:${String(l.timeSec % 60).padStart(2, "0")} ${l.line}`)
        .join("\n")
    );
    setEditPriceTier(t.priceTier === "PREMIUM" ? "PREMIUM" : "FREE");
    setEditUnlockPrice(t.unlockPriceNgn || 350);
  };

  const handleUpdateTrack = async (publishIntent?: "DRAFT" | "SUBMIT" | "ARCHIVE") => {
    if (!creatorToken || !editingTrack) return;
    try {
      const res = await fetch(`/api/hearmusic/creator/tracks/${encodeURIComponent(editingTrack.id)}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "X-Creator-Token": creatorToken,
        },
        body: JSON.stringify({
          title: editTitle,
          lyricsText: editLyrics,
          priceTier: editPriceTier,
          unlockPriceNgn: editUnlockPrice,
          ...(publishIntent ? { publishIntent } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Unable to update release.");
      hydrateCreatorState(json);
      setEditingTrack(null);
      onCatalogUpdated();
      onNotify("ok", "Release updated.");
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Update failed.");
    }
  };

  const handleQuickTrackStatus = async (trackId: string, intent: "SUBMIT" | "ARCHIVE" | "DRAFT") => {
    if (!creatorToken) return;
    try {
      const res = await fetch(`/api/hearmusic/creator/tracks/${encodeURIComponent(trackId)}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "X-Creator-Token": creatorToken,
        },
        body: JSON.stringify({ publishIntent: intent }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Action failed.");
      hydrateCreatorState(json);
      onCatalogUpdated();
      onNotify("ok", `Release moved to ${json.track.status.replace("_", " ")}.`);
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Action failed.");
    }
  };

  const handleDeleteTrack = async (trackId: string) => {
    if (!creatorToken) return;
    try {
      const res = await fetch(`/api/hearmusic/creator/tracks/${encodeURIComponent(trackId)}`, {
        method: "DELETE",
        headers: { "X-Creator-Token": creatorToken },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Unable to delete release.");
      hydrateCreatorState(json);
      onCatalogUpdated();
      onNotify("ok", "Release removed from your catalog.");
    } catch (err) {
      onNotify("err", err instanceof Error ? err.message : "Delete failed.");
    }
  };

  // ---------------- UNAUTHENTICATED VIEW ----------------
  if (!creatorToken || !me) {
    return (
      <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-6 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-yellow-400">
              AdSHearMusic Creator Studio
            </p>
            <h2 className="text-2xl font-black text-white mt-1">
              Build Your Music Career & Publish Worldwide
            </h2>
            <p className="text-sm text-slate-400 mt-1 max-w-2xl">
              Create an official account for Artists, Managers, Songwriters, or DJs to upload audio/video masters, sync lyrics, track plays, and earn royalties.
            </p>
          </div>
          <a
            href="/hearmusic-admin"
            className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-slate-200 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            Admin & Studio Console
            <ArrowUpRight className="w-3.5 h-3.5" />
          </a>
        </div>

        {/* Auth Mode Switch */}
        <div className="flex items-center gap-2 bg-[#0A1128] p-1 rounded-xl border border-white/10 w-fit">
          <button
            type="button"
            onClick={() => setAuthMode("SIGNUP")}
            className={`px-4 py-2 rounded-lg text-xs font-black cursor-pointer transition-colors ${
              authMode === "SIGNUP" ? "bg-yellow-400 text-[#0A1128]" : "text-slate-300 hover:text-white"
            }`}
          >
            Create Studio Account
          </button>
          <button
            type="button"
            onClick={() => setAuthMode("SIGNIN")}
            className={`px-4 py-2 rounded-lg text-xs font-black cursor-pointer transition-colors ${
              authMode === "SIGNIN" ? "bg-yellow-400 text-[#0A1128]" : "text-slate-300 hover:text-white"
            }`}
          >
            Creator Sign In
          </button>
        </div>

        {authMode === "SIGNUP" ? (
          <form onSubmit={handleSignup} className="space-y-6">
            <div>
              <p className="text-xs font-bold text-slate-300 mb-3">1. Select Your Industry Role</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {ROLE_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = role === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setRole(opt.id)}
                      className={`p-4 rounded-xl border text-left cursor-pointer transition-all ${
                        active
                          ? "bg-yellow-400/10 border-yellow-400 text-white"
                          : "bg-[#0A1128] border-white/10 text-slate-300 hover:border-white/25"
                      }`}
                    >
                      <Icon className={`w-5 h-5 mb-2 ${active ? "text-yellow-400" : "text-slate-400"}`} />
                      <p className="text-sm font-black">{opt.label}</p>
                      <p className="text-[11px] text-slate-400 mt-1 leading-snug">{opt.tagline}</p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1.5">Full Name *</label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Chuka Okonkwo"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A1128] border border-white/10 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-yellow-400"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1.5">
                  {role === "MANAGER" ? "Management Brand / Label *" : role === "DJ" ? "DJ Name *" : "Stage Name *"}
                </label>
                <input
                  required
                  value={stageName}
                  onChange={(e) => setStageName(e.target.value)}
                  placeholder={role === "MANAGER" ? "e.g. Eko Sound Mgmt" : role === "DJ" ? "e.g. DJ SpinWave" : "e.g. Kaelen Eko"}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A1128] border border-white/10 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-yellow-400"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1.5">Email Address *</label>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="studio@yourdomain.com"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A1128] border border-white/10 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-yellow-400"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1.5">Password (min 8 chars) *</label>
                <input
                  required
                  minLength={8}
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Create a strong password"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A1128] border border-white/10 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-yellow-400"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1.5">Primary Genre</label>
                <select
                  value={genre}
                  onChange={(e) => setGenre(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A1128] border border-white/10 text-sm text-white focus:outline-none focus:border-yellow-400"
                >
                  {GENRES.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1.5">Country / Base</label>
                <input
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  placeholder="Nigeria"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A1128] border border-white/10 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-yellow-400"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1.5">Label / Roster (Optional)</label>
                <input
                  value={labelOrRoster}
                  onChange={(e) => setLabelOrRoster(e.target.value)}
                  placeholder="Independent / Record Label"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A1128] border border-white/10 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-yellow-400"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1.5">Social Handle</label>
                <input
                  value={socialHandle}
                  onChange={(e) => setSocialHandle(e.target.value)}
                  placeholder="@yourhandle"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A1128] border border-white/10 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-yellow-400"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="px-6 py-3 rounded-xl bg-yellow-400 hover:bg-yellow-300 disabled:opacity-50 text-[#0A1128] font-black text-sm cursor-pointer"
            >
              {loading ? "Creating Studio Account..." : `Create ${role.charAt(0) + role.slice(1).toLowerCase()} Account`}
            </button>
          </form>
        ) : (
          <form onSubmit={handleSignin} className="max-w-md space-y-4">
            <div>
              <label className="text-xs font-semibold text-slate-300 block mb-1.5">Creator Email</label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="studio@yourdomain.com"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A1128] border border-white/10 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-yellow-400"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-300 block mb-1.5">Password</label>
              <input
                required
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your studio password"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A1128] border border-white/10 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-yellow-400"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-yellow-400 hover:bg-yellow-300 disabled:opacity-50 text-[#0A1128] font-black text-sm cursor-pointer"
            >
              {loading ? "Signing In..." : "Sign In to Creator Studio"}
            </button>
          </form>
        )}
      </div>
    );
  }

  // ---------------- AUTHENTICATED STUDIO WORKSPACE ----------------
  const creator = me.creator;
  return (
    <div className="space-y-5">
      {/* Studio Identity Bar */}
      <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-xl font-black text-white">{creator.stageName}</h2>
            <span className="text-xs font-bold uppercase tracking-wider text-yellow-400">
              {creator.role}
            </span>
            <span
              className={`text-xs font-semibold flex items-center gap-1 ${
                creator.verificationStatus === "VERIFIED" ? "text-emerald-400" : "text-slate-400"
              }`}
            >
              {creator.verificationStatus === "VERIFIED" && <UserCheck className="w-3.5 h-3.5" />}
              {creator.verificationStatus === "VERIFIED" ? "Verified" : "Pending Verification"}
            </span>
          </div>
          <p className="text-xs text-slate-400">
            {creator.handle} · {creator.genre} · {creator.country} · Royalty Split{" "}
            <span className="text-white font-bold tabular-nums">{creator.royaltySplitPct}%</span>
          </p>
        </div>

        <div className="flex items-center gap-2">
          <a
            href="/hearmusic-admin"
            className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-slate-200 flex items-center gap-1.5 whitespace-nowrap"
          >
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            Admin Panel
          </a>
          <button
            type="button"
            onClick={handleSignout}
            className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-rose-500/15 border border-white/10 text-xs font-bold text-slate-300 hover:text-rose-300 flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: "Total Plays", value: formatCompactCount(me.stats.totalPlays), accent: "text-white" },
          {
            label: "Published / Total",
            value: `${me.stats.publishedTracks} / ${me.stats.totalTracks}`,
            accent: "text-emerald-400",
          },
          {
            label: "Likes · Reposts",
            value: `${formatCompactCount(me.stats.totalLikes)} · ${formatCompactCount(me.stats.totalReposts)}`,
            accent: "text-white",
          },
          { label: "Est. Royalties", value: formatNaira(me.stats.estEarningsNgn), accent: "text-yellow-400" },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-[#0F172A] border border-white/10 rounded-xl p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{kpi.label}</p>
            <p className={`text-xl font-black mt-1 tabular-nums ${kpi.accent}`}>{kpi.value}</p>
          </div>
        ))}
      </div>

      {/* Sub-Tabs */}
      <div className="flex items-center gap-1 bg-[#0F172A] border border-white/10 p-1 rounded-xl w-fit">
        {(
          [
            { id: "UPLOAD", label: "Upload & Publish" },
            { id: "CATALOG", label: `My Catalog (${me.myTracks.length})` },
            { id: "PROFILE", label: "Role Profile" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setStudioTab(t.id)}
            className={`px-4 py-2 rounded-lg text-xs font-black cursor-pointer transition-colors ${
              studioTab === t.id ? "bg-yellow-400 text-[#0A1128]" : "text-slate-300 hover:text-white"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: UPLOAD & PUBLISH */}
      {studioTab === "UPLOAD" && (
        <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-black text-white flex items-center gap-2">
                <Upload className="w-5 h-5 text-yellow-400" />
                Upload Audio, Music Video & Artwork
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Upload local master files (up to {me.studioPolicy.maxUploadMb} MB each) or link verified HTTPS media URLs.
              </p>
            </div>
            <span className="text-xs text-slate-400">
              {creator.verificationStatus === "VERIFIED" && me.studioPolicy.autoApproveVerifiedCreators
                ? "Verified creator: Instant Live Publish enabled"
                : "New releases enter Editorial Review before going live"}
            </span>
          </div>

          {/* File Drop Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="p-4 rounded-xl bg-[#0A1128] border border-dashed border-white/20 hover:border-yellow-400/60 cursor-pointer block transition-colors">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <FileAudio className="w-4 h-4 text-yellow-400" />
                Audio File
              </div>
              <p className="text-[11px] text-slate-400 mt-1">MP3, M4A, WAV, FLAC, OGG</p>
              <input
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={(e) => void handleBinaryFileUpload(e.target.files?.[0], "AUDIO")}
              />
              <p className="text-xs font-semibold text-emerald-400 mt-2 truncate">
                {uploadingKind === "AUDIO"
                  ? "Uploading audio..."
                  : audioUrl
                    ? `Ready (${audioUrl.split("/").pop()})`
                    : "Click to upload audio"}
              </p>
            </label>

            <label className="p-4 rounded-xl bg-[#0A1128] border border-dashed border-white/20 hover:border-yellow-400/60 cursor-pointer block transition-colors">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <FileVideo className="w-4 h-4 text-emerald-400" />
                Music Video (Optional)
              </div>
              <p className="text-[11px] text-slate-400 mt-1">MP4, WebM</p>
              <input
                type="file"
                accept="video/mp4,video/webm"
                className="hidden"
                onChange={(e) => void handleBinaryFileUpload(e.target.files?.[0], "VIDEO")}
              />
              <p className="text-xs font-semibold text-emerald-400 mt-2 truncate">
                {uploadingKind === "VIDEO"
                  ? "Uploading video..."
                  : videoUrl
                    ? `Ready (${videoUrl.split("/").pop()})`
                    : "Click to upload video"}
              </p>
            </label>

            <label className="p-4 rounded-xl bg-[#0A1128] border border-dashed border-white/20 hover:border-yellow-400/60 cursor-pointer block transition-colors">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <ImageIcon className="w-4 h-4 text-sky-400" />
                Cover Artwork (Optional)
              </div>
              <p className="text-[11px] text-slate-400 mt-1">JPG, PNG, WebP (square)</p>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => void handleBinaryFileUpload(e.target.files?.[0], "IMAGE")}
              />
              <p className="text-xs font-semibold text-emerald-400 mt-2 truncate">
                {uploadingKind === "IMAGE"
                  ? "Uploading artwork..."
                  : coverUrl
                    ? `Ready (${coverUrl.split("/").pop()})`
                    : "Click to upload cover"}
              </p>
            </label>
          </div>

          {/* Direct HTTPS URL Fallback */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              value={audioUrl}
              onChange={(e) => setAudioUrl(e.target.value)}
              placeholder="Or paste HTTPS Audio URL"
              className="px-3.5 py-2 rounded-xl bg-[#0A1128] border border-white/10 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-yellow-400"
            />
            <input
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              placeholder="Or paste HTTPS Video URL"
              className="px-3.5 py-2 rounded-xl bg-[#0A1128] border border-white/10 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-yellow-400"
            />
            <input
              value={coverUrl}
              onChange={(e) => setCoverUrl(e.target.value)}
              placeholder="Or paste HTTPS Cover URL"
              className="px-3.5 py-2 rounded-xl bg-[#0A1128] border border-white/10 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-yellow-400"
            />
          </div>

          {/* Metadata Form */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="text-xs font-semibold text-slate-300 block mb-1">Release Title *</label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Victoria Island Nights"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A1128] border border-white/10 text-sm text-white focus:outline-none focus:border-yellow-400"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-300 block mb-1">Primary Artist / DJ</label>
              <input
                value={artistName}
                onChange={(e) => setArtistName(e.target.value)}
                placeholder={creator.stageName}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A1128] border border-white/10 text-sm text-white focus:outline-none focus:border-yellow-400"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-300 block mb-1">Featuring (Optional)</label>
              <input
                value={featuring}
                onChange={(e) => setFeaturing(e.target.value)}
                placeholder="feat. Guest Artist"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A1128] border border-white/10 text-sm text-white focus:outline-none focus:border-yellow-400"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-300 block mb-1">Album / EP / Mixtape</label>
              <input
                value={albumTitle}
                onChange={(e) => setAlbumTitle(e.target.value)}
                placeholder="Single"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A1128] border border-white/10 text-sm text-white focus:outline-none focus:border-yellow-400"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-300 block mb-1">Genre</label>
              <select
                value={trackGenre}
                onChange={(e) => setTrackGenre(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A1128] border border-white/10 text-sm text-white focus:outline-none focus:border-yellow-400"
              >
                {GENRES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-300 block mb-1">Mood</label>
              <select
                value={mood}
                onChange={(e) => setMood(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A1128] border border-white/10 text-sm text-white focus:outline-none focus:border-yellow-400"
              >
                {MOODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">Duration (sec)</label>
                <input
                  type="number"
                  min={15}
                  value={durationSec}
                  onChange={(e) => setDurationSec(Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#0A1128] border border-white/10 text-sm text-white tabular-nums"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">BPM</label>
                <input
                  type="number"
                  min={50}
                  max={240}
                  value={bpm}
                  onChange={(e) => setBpm(Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#0A1128] border border-white/10 text-sm text-white tabular-nums"
                />
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-300 block mb-1">Pricing Tier</label>
              <select
                value={priceTier}
                onChange={(e) => setPriceTier(e.target.value === "PREMIUM" ? "PREMIUM" : "FREE")}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A1128] border border-white/10 text-sm text-white"
              >
                <option value="FREE">Free Streaming & Download</option>
                <option value="PREMIUM">Premium Paid Master (NGN)</option>
              </select>
            </div>
            {priceTier === "PREMIUM" && (
              <div>
                <label className="text-xs font-semibold text-slate-300 block mb-1">Unlock Price (NGN)</label>
                <input
                  type="number"
                  min={50}
                  value={unlockPriceNgn}
                  onChange={(e) => setUnlockPriceNgn(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A1128] border border-white/10 text-sm text-white tabular-nums"
                />
              </div>
            )}
          </div>

          {/* Toggles & Lyrics */}
          <div className="flex flex-wrap items-center gap-6 text-xs text-slate-300">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={downloadable}
                onChange={(e) => setDownloadable(e.target.checked)}
                className="accent-yellow-400"
              />
              Allow offline downloads
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isExplicit}
                onChange={(e) => setIsExplicit(e.target.checked)}
                className="accent-yellow-400"
              />
              Explicit lyrics advisory
            </label>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-300 block mb-1">
              Synced Lyrics (Optional — one line per row, format: <span className="text-yellow-400">0:12 Lyric line</span>)
            </label>
            <textarea
              rows={4}
              value={lyricsText}
              onChange={(e) => setLyricsText(e.target.value)}
              placeholder={"0:00 Intro lights across Lagos skyline\n0:14 Drums drop heavy in the midnight rain"}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A1128] border border-white/10 text-xs font-mono text-white placeholder-slate-500 focus:outline-none focus:border-yellow-400"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              disabled={submittingTrack || Boolean(uploadingKind)}
              onClick={() => void handleSubmitTrack("DRAFT")}
              className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
            >
              Save Draft
            </button>
            <button
              type="button"
              disabled={submittingTrack || Boolean(uploadingKind)}
              onClick={() => void handleSubmitTrack("SUBMIT")}
              className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#0A1128] text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              Submit for Review
            </button>
            <button
              type="button"
              disabled={submittingTrack || Boolean(uploadingKind)}
              onClick={() => void handleSubmitTrack("PUBLISH")}
              className="px-5 py-2.5 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {submittingTrack ? "Publishing..." : "Publish Live"}
            </button>
          </div>
        </div>
      )}

      {/* TAB 2: MY CATALOG */}
      {studioTab === "CATALOG" && (
        <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-black text-white">My Releases & Drafts</h3>
            <button
              type="button"
              onClick={() => setStudioTab("UPLOAD")}
              className="px-3.5 py-1.5 rounded-lg bg-yellow-400 text-[#0A1128] text-xs font-black cursor-pointer"
            >
              + New Upload
            </button>
          </div>

          {me.myTracks.length === 0 ? (
            <p className="text-sm text-slate-400 py-8 text-center">
              You have not uploaded any releases yet. Use Upload & Publish to launch your first track.
            </p>
          ) : (
            <div className="space-y-2.5">
              {me.myTracks.map((t) => (
                <div
                  key={t.id}
                  className="p-3.5 rounded-xl bg-[#0A1128] border border-white/10 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <img
                      src={resolveMusicCoverSrc(t.coverUrl, t.coverAsset)}
                      alt={t.title}
                      className="w-12 h-12 rounded-lg object-cover shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white truncate">{t.title}</p>
                      <p className="text-xs text-slate-400 truncate">
                        {t.artistName} · {t.mediaType} · {t.genre} ·{" "}
                        <span className={`font-bold ${STATUS_STYLE[t.status || "PUBLISHED"] || "text-slate-300"}`}>
                          {(t.status || "PUBLISHED").replace("_", " ")}
                        </span>
                      </p>
                      {t.reviewNote && (
                        <p className="text-[11px] text-slate-500 truncate mt-0.5">{t.reviewNote}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-4 text-xs text-slate-300 tabular-nums">
                    <span>{formatCompactCount(t.playsCount)} plays</span>
                    <span>{formatCompactCount(t.likesCount)} likes</span>
                    <div className="flex items-center gap-1.5">
                      {t.status === "PUBLISHED" && (
                        <button
                          type="button"
                          onClick={() => onPlayTrack(t, t.mediaType === "VIDEO" ? "VIDEO" : "AUDIO")}
                          className="p-2 rounded-lg bg-yellow-400 text-[#0A1128] cursor-pointer"
                          title="Play Live"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => startEditTrack(t)}
                        className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                        title="Edit"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      {t.status === "DRAFT" && (
                        <button
                          type="button"
                          onClick={() => void handleQuickTrackStatus(t.id, "SUBMIT")}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 text-[11px] font-bold cursor-pointer"
                        >
                          Submit
                        </button>
                      )}
                      {t.status === "PUBLISHED" && (
                        <button
                          type="button"
                          onClick={() => void handleQuickTrackStatus(t.id, "ARCHIVE")}
                          className="px-2.5 py-1.5 rounded-lg bg-white/10 text-slate-300 text-[11px] font-bold cursor-pointer"
                        >
                          Archive
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleDeleteTrack(t.id)}
                        className="p-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 cursor-pointer"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {editingTrack && (
            <div className="mt-4 p-4 rounded-xl bg-[#0F172A] border border-yellow-400/40 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-black text-yellow-400">Editing: {editingTrack.title}</p>
                <button
                  type="button"
                  onClick={() => setEditingTrack(null)}
                  className="text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <input
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="px-3 py-2 rounded-lg bg-[#0A1128] border border-white/10 text-sm text-white"
                />
                <select
                  value={editPriceTier}
                  onChange={(e) => setEditPriceTier(e.target.value === "PREMIUM" ? "PREMIUM" : "FREE")}
                  className="px-3 py-2 rounded-lg bg-[#0A1128] border border-white/10 text-sm text-white"
                >
                  <option value="FREE">Free</option>
                  <option value="PREMIUM">Premium (NGN)</option>
                </select>
                {editPriceTier === "PREMIUM" && (
                  <input
                    type="number"
                    min={50}
                    value={editUnlockPrice}
                    onChange={(e) => setEditUnlockPrice(Number(e.target.value))}
                    className="px-3 py-2 rounded-lg bg-[#0A1128] border border-white/10 text-sm text-white tabular-nums"
                  />
                )}
              </div>
              <textarea
                rows={4}
                value={editLyrics}
                onChange={(e) => setEditLyrics(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0A1128] border border-white/10 text-xs font-mono text-white"
                placeholder="0:00 Lyric line"
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleUpdateTrack()}
                  className="px-4 py-2 rounded-lg bg-yellow-400 text-[#0A1128] text-xs font-black cursor-pointer"
                >
                  Save Changes
                </button>
                <button
                  type="button"
                  onClick={() => void handleUpdateTrack("SUBMIT")}
                  className="px-4 py-2 rounded-lg bg-emerald-500 text-[#0A1128] text-xs font-black cursor-pointer"
                >
                  Save & Submit
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: ROLE PROFILE */}
      {studioTab === "PROFILE" && (
        <form onSubmit={handleSaveProfile} className="bg-[#0F172A] border border-white/10 rounded-2xl p-6 space-y-4">
          <h3 className="text-lg font-black text-white">
            {creator.role.charAt(0) + creator.role.slice(1).toLowerCase()} Profile & Payout Settings
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="text-xs font-semibold text-slate-300 block mb-1">Stage / Brand Name</label>
              <input
                value={pStageName}
                onChange={(e) => setPStageName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A1128] border border-white/10 text-sm text-white"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-300 block mb-1">Primary Genre</label>
              <select
                value={pGenre}
                onChange={(e) => setPGenre(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A1128] border border-white/10 text-sm text-white"
              >
                {GENRES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-300 block mb-1">Country</label>
              <input
                value={pCountry}
                onChange={(e) => setPCountry(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A1128] border border-white/10 text-sm text-white"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-300 block mb-1">Label / Roster</label>
              <input
                value={pLabel}
                onChange={(e) => setPLabel(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A1128] border border-white/10 text-sm text-white"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-300 block mb-1">Booking Email</label>
              <input
                value={pBookingEmail}
                onChange={(e) => setPBookingEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A1128] border border-white/10 text-sm text-white"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-300 block mb-1">Social Handle</label>
              <input
                value={pHandle}
                onChange={(e) => setPHandle(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A1128] border border-white/10 text-sm text-white"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-300 block mb-1">Default Royalty Split (%)</label>
              <input
                type="number"
                min={0}
                max={95}
                value={pRoyalty}
                onChange={(e) => setPRoyalty(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A1128] border border-white/10 text-sm text-white tabular-nums"
              />
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-300 block mb-1">Bio</label>
            <textarea
              rows={3}
              value={pBio}
              onChange={(e) => setPBio(e.target.value)}
              placeholder="Share your sound, credits, or artist roster..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#0A1128] border border-white/10 text-sm text-white"
            />
          </div>
          <button
            type="submit"
            disabled={savingProfile}
            className="px-6 py-2.5 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-sm cursor-pointer disabled:opacity-50"
          >
            {savingProfile ? "Saving..." : "Save Profile"}
          </button>
        </form>
      )}
    </div>
  );
};
