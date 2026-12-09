import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Award,
  Briefcase,
  CheckCircle2,
  AlertCircle,
  Copy,
  Flame,
  Heart,
  MessageSquare,
  RefreshCw,
  Send,
  ShoppingBag,
  Sparkles,
  Tag,
  Trophy,
  Users,
  Wallet,
} from "lucide-react";
import {
  AdSGamOnUserProfile,
  AdSGamOnWallet,
  AgencyRequest,
  DealOrder,
  ForumPost,
  LeaderboardEntry,
  SealedDeal,
  formatNaira,
} from "../../components/adsgamon/types";
import { NotificationCenter } from "../../components/NotificationCenter";
import { goBackPage, navigateToPath } from "../../utils/navigation";

interface MarketplacePayload {
  deals: SealedDeal[];
  leaderboard: LeaderboardEntry[];
  forumPosts: ForumPost[];
  myOrders: DealOrder[];
  myAgencyRequests: AgencyRequest[];
  user: AdSGamOnUserProfile;
  wallet: AdSGamOnWallet;
}

interface MarketplacePageProps {
  authToken?: string | null;
  onBack?: () => void;
  onUserUpdated?: (user: AdSGamOnUserProfile) => void;
}

const DEAL_CATEGORIES = [
  { id: "ALL", label: "All Deals" },
  { id: "VERIFICATION_TOKEN", label: "Verification Tokens" },
  { id: "VIP_PASS", label: "VIP Passes" },
  { id: "SEALED_COUPON", label: "Sealed Coupons" },
  { id: "TIPSTER_PACK", label: "Tipster Packs" },
];

export const MarketplacePage: React.FC<MarketplacePageProps> = ({
  authToken,
  onBack,
  onUserUpdated,
}) => {
  const [data, setData] = useState<MarketplacePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<"DEALS" | "APPLY" | "LEADERBOARD" | "FORUM">("DEALS");
  const [dealCategory, setDealCategory] = useState<string>("ALL");
  const [buyingId, setBuyingId] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  // Seller / Agency Application form
  const [businessName, setBusinessName] = useState("");
  const [channelType, setChannelType] = useState<"TIPSTER_SELLER" | "AGENCY">("TIPSTER_SELLER");
  const [region, setRegion] = useState("Lagos, Nigeria");
  const [socialHandle, setSocialHandle] = useState("");
  const [pitch, setPitch] = useState("");
  const [applying, setApplying] = useState(false);

  // Forum state
  const [postTitle, setPostTitle] = useState("");
  const [postBody, setPostBody] = useState("");
  const [postCategory, setPostCategory] = useState("MONETIZATION");
  const [postingThread, setPostingThread] = useState(false);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replyOpenId, setReplyOpenId] = useState<string | null>(null);

  const notify = useCallback((type: "ok" | "err", msg: string) => {
    setToast({ type, msg });
    setTimeout(() => {
      setToast((prev) => (prev?.msg === msg ? null : prev));
    }, 4500);
  }, []);

  const requestHeaders = useCallback(
    () => ({
      "Content-Type": "application/json",
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    }),
    [authToken]
  );

  const fetchMarketplace = useCallback(
    async (manual = false) => {
      if (manual) setRefreshing(true);
      try {
        const res = await fetch("/api/adsgamon/marketplace", {
          headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
        });
        if (!res.ok) throw new Error("Failed to load Marketplace");
        const json: MarketplacePayload = await res.json();
        setData(json);
      } catch (err) {
        notify("err", err instanceof Error ? err.message : "Marketplace connection error");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [authToken, notify]
  );

  useEffect(() => {
    fetchMarketplace();
  }, [fetchMarketplace]);

  const filteredDeals = useMemo(() => {
    const deals = data?.deals || [];
    if (dealCategory === "ALL") return deals;
    return deals.filter((d) => d.category === dealCategory);
  }, [data?.deals, dealCategory]);

  const handleBuyDeal = async (deal: SealedDeal) => {
    setBuyingId(deal.id);
    try {
      const res = await fetch("/api/adsgamon/marketplace/buy", {
        method: "POST",
        headers: requestHeaders(),
        body: JSON.stringify({ dealId: deal.id }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Deal purchase failed");
      notify("ok", `Unlocked ${deal.title}! Released code: ${json.order.couponCode}`);
      if (json.user && onUserUpdated) {
        onUserUpdated(json.user);
      }
      await fetchMarketplace();
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Purchase failed");
    } finally {
      setBuyingId(null);
    }
  };

  const handleApplySeller = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!businessName.trim() || !pitch.trim()) {
      notify("err", "Please enter your Brand/Agency name and audience pitch.");
      return;
    }
    setApplying(true);
    try {
      const res = await fetch("/api/adsgamon/marketplace/apply-seller", {
        method: "POST",
        headers: requestHeaders(),
        body: JSON.stringify({
          businessName: businessName.trim(),
          channelType,
          region: region.trim() || "Nigeria",
          socialHandle: socialHandle.trim(),
          pitch: pitch.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Application failed");
      notify("ok", "Application submitted! Admin & Social Webhook dispatch triggered.");
      setBusinessName("");
      setSocialHandle("");
      setPitch("");
      await fetchMarketplace();
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Submission failed");
    } finally {
      setApplying(false);
    }
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!postTitle.trim() || !postBody.trim()) return;
    setPostingThread(true);
    try {
      const res = await fetch("/api/adsgamon/forum/posts", {
        method: "POST",
        headers: requestHeaders(),
        body: JSON.stringify({
          title: postTitle.trim(),
          body: postBody.trim(),
          category: postCategory,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not create forum thread");
      notify("ok", "Published thread to Monetization Forum!");
      setPostTitle("");
      setPostBody("");
      await fetchMarketplace();
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Thread post failed");
    } finally {
      setPostingThread(false);
    }
  };

  const handleLikePost = async (postId: string) => {
    try {
      const res = await fetch(`/api/adsgamon/forum/posts/${postId}/like`, {
        method: "POST",
        headers: requestHeaders(),
      });
      if (res.ok) await fetchMarketplace();
    } catch {
      // ignore
    }
  };

  const handleReplyPost = async (postId: string) => {
    const text = (replyDrafts[postId] || "").trim();
    if (!text) return;
    try {
      const res = await fetch(`/api/adsgamon/forum/posts/${postId}/reply`, {
        method: "POST",
        headers: requestHeaders(),
        body: JSON.stringify({ text }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Reply failed");
      setReplyDrafts((prev) => ({ ...prev, [postId]: "" }));
      setReplyOpenId(null);
      await fetchMarketplace();
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Reply error");
    }
  };

  const copyCode = (code: string) => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedCode(code);
    setTimeout(() => setCopiedCode((c) => (c === code ? null : c)), 2000);
  };

  return (
    <div className="min-h-screen bg-[#0A1128] text-slate-100 flex flex-col">
      {/* TOAST FEEDBACK */}
      {toast && (
        <div
          className={`fixed top-4 right-4 z-[90] px-4 py-3 rounded-xl shadow-2xl border text-xs font-bold flex items-center gap-2 max-w-sm ${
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

      {/* TOP HEADER BAR */}
      <header className="bg-[#0F172A] border-b border-yellow-400/20 px-4 sm:px-6 h-16 flex items-center justify-between gap-3 sticky top-0 z-30">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => (onBack ? onBack() : goBackPage("/"))}
            className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-slate-200 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-yellow-400" />
            Back
          </button>
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigateToPath("/");
            }}
            className="text-base sm:text-lg font-black tracking-tight text-white whitespace-nowrap shrink-0"
          >
            AdS<span className="text-yellow-400">GamOn</span>
          </a>
          <span className="text-slate-600 hidden sm:inline">/</span>
          <span className="text-xs sm:text-sm font-medium text-slate-300 truncate hidden sm:inline">
            Deals · Sellers · Forum
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {data?.wallet && (
            <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#0A1128] border border-emerald-500/30 text-xs font-mono tabular-nums">
              <Wallet className="w-3.5 h-3.5 text-emerald-400" />
              <span className="font-bold text-white">{formatNaira(data.wallet.mainBalance)}</span>
              <span className="text-yellow-400 font-bold">+{formatNaira(data.wallet.bonusBalance)}</span>
            </div>
          )}

          <NotificationCenter compact onNavigatePath={navigateToPath} />

          <button
            type="button"
            onClick={() => fetchMarketplace(true)}
            disabled={refreshing}
            className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-slate-200 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </header>

      {/* HERO BANNER */}
      <section className="bg-gradient-to-r from-[#0F172A] via-[#1E3A8A]/70 to-[#0F172A] border-b border-white/10 px-4 sm:px-6 py-5">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-yellow-400 text-xs font-bold uppercase tracking-wider">
              <Sparkles className="w-4 h-4" /> Creator Monetization &amp; Verified Deals Hub
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-white mt-1">
              Coupon Deals, Verification Passes, Sellers &amp; Tipster Forum
            </h1>
            <p className="text-xs text-blue-200/80 mt-1 max-w-2xl">
              Purchase verified voucher deals, instant Verification Tokens, or VIP 4K passes, apply to join our Seller &amp; Agency payout network, track top-earning creators, and share strategies.
            </p>
          </div>
          {data?.user && (
            <div className="bg-[#0A1128]/90 border border-yellow-400/25 rounded-xl px-4 py-2.5 text-xs space-y-0.5 shrink-0">
              <div className="text-slate-400">Active Member</div>
              <div className="font-bold text-white flex items-center gap-2">
                <span>{data.user.fullName}</span>
                <span className="px-2 py-0.5 rounded bg-yellow-400/15 text-yellow-300 font-mono text-[10px]">
                  {data.user.vipTier || "Member"}
                </span>
              </div>
              <div className="text-[11px] font-mono text-emerald-400 tabular-nums">
                Creator Earnings: {formatNaira(data.user.creatorEarnings || 0)}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* NAVIGATION TABS */}
      <div className="bg-[#0F172A]/70 border-b border-white/10 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto flex overflow-x-auto gap-2 py-3">
          {[
            { id: "DEALS", label: "Deals Marketplace", icon: ShoppingBag },
            { id: "APPLY", label: "Become a Seller / Agency", icon: Briefcase },
            { id: "LEADERBOARD", label: "Creator & Agency Leaderboard", icon: Trophy },
            { id: "FORUM", label: "Monetization Forum", icon: MessageSquare },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as typeof activeTab)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 whitespace-nowrap shrink-0 transition-all ${
                  active
                    ? "bg-yellow-400 text-[#0A1128] shadow"
                    : "bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white"
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* MAIN CONTENT */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 space-y-6">
        {loading || !data ? (
          <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-12 text-center space-y-3">
            <div className="w-9 h-9 border-4 border-yellow-400 border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-xs font-bold text-yellow-400">Loading Deals, Sellers &amp; Forum...</p>
          </div>
        ) : (
          <>
            {/* TAB 1: BUYING SECTIONS ONLY */}
            {activeTab === "DEALS" && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex overflow-x-auto gap-1.5">
                    {DEAL_CATEGORIES.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setDealCategory(cat.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                          dealCategory === cat.id
                            ? "bg-blue-600 text-white"
                            : "bg-[#0F172A] border border-white/10 text-slate-300 hover:text-white"
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>
                  <span className="text-xs font-mono text-slate-400 tabular-nums">
                    {filteredDeals.length} active offer(s)
                  </span>
                </div>

                {filteredDeals.length === 0 ? (
                  <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-10 text-center text-xs text-slate-400">
                    No active deals in this category right now.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {filteredDeals.map((deal) => {
                      const remaining = Math.max(0, deal.totalSlots - deal.soldCount);
                      const soldOut = remaining <= 0;
                      return (
                        <div
                          key={deal.id}
                          className="bg-[#0F172A] border border-yellow-400/20 hover:border-yellow-400/50 rounded-2xl p-5 flex flex-col justify-between space-y-4 transition-all shadow-lg"
                        >
                          <div className="space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="px-2.5 py-0.5 rounded bg-blue-500/15 border border-blue-400/30 text-[10px] font-mono font-bold text-blue-300 uppercase">
                                {deal.category.replace("_", " ")}
                              </span>
                              {deal.discountPercent > 0 && (
                                <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px] font-mono font-bold">
                                  SAVE {deal.discountPercent}%
                                </span>
                              )}
                            </div>

                            <h3 className="text-base font-black text-white leading-snug">{deal.title}</h3>
                            <p className="text-xs text-slate-300 leading-relaxed">{deal.description}</p>

                            <div className="pt-1 flex items-center justify-between text-[11px] text-slate-400">
                              <span>
                                By <b className="text-slate-200">{deal.sellerName}</b>
                              </span>
                              <span className="font-mono tabular-nums text-yellow-300">
                                {remaining} / {deal.totalSlots} slots left
                              </span>
                            </div>
                          </div>

                          <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-3">
                            <div>
                              <span className="text-[10px] uppercase text-slate-400 block">Deal Price</span>
                              <span className="text-lg font-black text-yellow-400 font-mono tabular-nums">
                                {formatNaira(deal.priceNgn)}
                              </span>
                            </div>
                            <button
                              type="button"
                              disabled={buyingId === deal.id || soldOut}
                              onClick={() => handleBuyDeal(deal)}
                              className="px-4 py-2.5 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-xs flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap shrink-0"
                            >
                              <ShoppingBag className="w-3.5 h-3.5" />
                              {soldOut ? "Sold Out" : buyingId === deal.id ? "Processing..." : "Buy Now"}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* MY PURCHASED DEALS & RELEASED CODES */}
                <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-black text-white flex items-center gap-2">
                      <Tag className="w-4 h-4 text-emerald-400" />
                      My Purchased Deals &amp; Released Codes
                    </h2>
                    <span className="text-xs font-mono text-slate-400 tabular-nums">
                      {data.myOrders.length} order(s)
                    </span>
                  </div>
                  {data.myOrders.length === 0 ? (
                    <p className="text-xs text-slate-400 py-3">
                      You have not purchased any coupon deals or verification passes yet.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {data.myOrders.map((ord) => (
                        <div
                          key={ord.id}
                          className="bg-[#0A1128] border border-emerald-500/25 rounded-xl p-3.5 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-white truncate">{ord.dealTitle}</p>
                            <p className="text-[11px] text-slate-400 font-mono tabular-nums mt-0.5">
                              {formatNaira(ord.priceNgn)} · {new Date(ord.createdAt).toLocaleDateString()}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => copyCode(ord.couponCode)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 font-mono font-black text-xs flex items-center gap-1.5 shrink-0"
                          >
                            {ord.couponCode}
                            <Copy className="w-3 h-3" />
                            {copiedCode === ord.couponCode && <span className="text-[10px]">Copied</span>}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 2: APPLY TO BECOME A SELLER / AGENCY PARTNER */}
            {activeTab === "APPLY" && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <form
                  onSubmit={handleApplySeller}
                  className="lg:col-span-7 bg-[#0F172A] border border-yellow-400/25 rounded-2xl p-5 space-y-4"
                >
                  <div>
                    <h2 className="text-base font-black text-white flex items-center gap-2">
                      <Briefcase className="w-4 h-4 text-yellow-400" />
                      Apply as Creator Tipster Seller or Regional Agency Partner
                    </h2>
                    <p className="text-xs text-slate-400 mt-1">
                      Top active players, tipsters, and agency owners earn up to 75% deal revenue share or 14% retail agency commissions.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="text-[11px] font-bold text-slate-300 block mb-1">
                        Brand / Tipster / Agency Name
                      </label>
                      <input
                        type="text"
                        required
                        value={businessName}
                        onChange={(e) => setBusinessName(e.target.value)}
                        placeholder="e.g. Lagos Alpha Tipsters"
                        className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2.5 text-white outline-none focus:border-yellow-400"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-300 block mb-1">
                        Partner Track
                      </label>
                      <select
                        value={channelType}
                        onChange={(e) => setChannelType(e.target.value as typeof channelType)}
                        className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2.5 text-white outline-none focus:border-yellow-400"
                      >
                        <option value="TIPSTER_SELLER">Creator / Tipster Seller (75% Share)</option>
                        <option value="AGENCY">Betting Agency / Master POS (14% GGR)</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="text-[11px] font-bold text-slate-300 block mb-1">City / Region</label>
                      <input
                        type="text"
                        value={region}
                        onChange={(e) => setRegion(e.target.value)}
                        className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2.5 text-white outline-none focus:border-yellow-400"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-bold text-slate-300 block mb-1">
                        Telegram / X / TikTok Handle
                      </label>
                      <input
                        type="text"
                        value={socialHandle}
                        onChange={(e) => setSocialHandle(e.target.value)}
                        placeholder="@yourchannel"
                        className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2.5 text-white outline-none focus:border-yellow-400"
                      />
                    </div>
                  </div>

                  <div className="text-xs">
                    <label className="text-[11px] font-bold text-slate-300 block mb-1">
                      Audience Reach, Track Record &amp; Pitch
                    </label>
                    <textarea
                      required
                      rows={4}
                      value={pitch}
                      onChange={(e) => setPitch(e.target.value)}
                      placeholder="Describe your monthly betting volume, community size, or retail shop footprint..."
                      className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2.5 text-white outline-none focus:border-yellow-400"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={applying}
                    className="w-full py-3 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-xs flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    <Send className="w-4 h-4" />
                    {applying ? "Submitting Application..." : "Submit Seller / Agency Request"}
                  </button>
                </form>

                <div className="lg:col-span-5 bg-[#0F172A] border border-white/10 rounded-2xl p-5 space-y-3">
                  <h3 className="text-sm font-black text-white flex items-center gap-2">
                    <Users className="w-4 h-4 text-emerald-400" />
                    My Submitted Applications
                  </h3>
                  {data.myAgencyRequests.length === 0 ? (
                    <p className="text-xs text-slate-400 py-4">
                      No Seller or Agency requests submitted yet. Your submitted application goes straight to review and fires live Telegram/social webhook alerts.
                    </p>
                  ) : (
                    <div className="space-y-2.5 max-h-[420px] overflow-y-auto">
                      {data.myAgencyRequests.map((req) => (
                        <div
                          key={req.id}
                          className="bg-[#0A1128] border border-white/10 rounded-xl p-3.5 text-xs space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-white">{req.businessName}</span>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                                req.status === "APPROVED"
                                  ? "bg-emerald-500/20 text-emerald-300"
                                  : req.status === "REJECTED"
                                    ? "bg-red-500/20 text-red-300"
                                    : "bg-yellow-400/20 text-yellow-300"
                              }`}
                            >
                              {req.status}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400">
                            {req.channelType} · {req.region} {req.socialHandle ? `· ${req.socialHandle}` : ""}
                          </p>
                          <p className="text-[11px] text-slate-300 line-clamp-2">{req.pitch}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 3: CREATOR & AGENCY REVENUE PAYOUT LEADERBOARD */}
            {activeTab === "LEADERBOARD" && (
              <div className="bg-[#0F172A] border border-yellow-400/25 rounded-2xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-black text-white flex items-center gap-2">
                      <Award className="w-5 h-5 text-yellow-400" />
                      Creator &amp; Agency Revenue Payout Leaderboard
                    </h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Verified tipsters, sealed-deal creators, and regional agencies ranked by live cumulative NGN earnings.
                    </p>
                  </div>
                  <span className="px-3 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-xs font-bold">
                    75% Deal Payout Pool
                  </span>
                </div>

                <div className="overflow-x-auto border border-white/10 rounded-xl">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#0A1128] text-[10px] uppercase text-slate-400">
                      <tr>
                        <th className="p-3">Rank</th>
                        <th className="p-3">Creator / Agency</th>
                        <th className="p-3">Seller Tier</th>
                        <th className="p-3">Membership</th>
                        <th className="p-3 text-right">Referrals</th>
                        <th className="p-3 text-right">Total Payouts</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {data.leaderboard.map((row) => (
                        <tr key={row.userId} className="hover:bg-white/5 transition-colors">
                          <td className="p-3 font-mono font-black text-yellow-400">#{row.rank}</td>
                          <td className="p-3 font-bold text-white">{row.fullName}</td>
                          <td className="p-3">
                            <span className="px-2 py-0.5 rounded bg-blue-500/15 text-blue-300 font-mono text-[10px] font-bold">
                              {row.sellerTier}
                            </span>
                          </td>
                          <td className="p-3 text-slate-300">{row.vipTier}</td>
                          <td className="p-3 text-right font-mono tabular-nums text-slate-300">
                            {row.referralCount.toLocaleString()}
                          </td>
                          <td className="p-3 text-right font-mono font-black text-emerald-400 tabular-nums">
                            {formatNaira(row.creatorEarnings)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB 4: MONETIZATION & TIPSTER FORUM */}
            {activeTab === "FORUM" && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <form
                  onSubmit={handleCreatePost}
                  className="lg:col-span-4 bg-[#0F172A] border border-yellow-400/25 rounded-2xl p-5 space-y-3.5"
                >
                  <h2 className="text-sm font-black text-white flex items-center gap-2">
                    <Flame className="w-4 h-4 text-yellow-400" /> Start a Forum Discussion
                  </h2>
                  <div className="text-xs">
                    <label className="text-[11px] font-bold text-slate-300 block mb-1">Topic Category</label>
                    <select
                      value={postCategory}
                      onChange={(e) => setPostCategory(e.target.value)}
                      className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-white"
                    >
                      <option value="MONETIZATION">Monetization &amp; Revenue</option>
                      <option value="STRATEGY">Bankroll &amp; Cut-1 Strategy</option>
                      <option value="TIPS">Verified Weekend Picks</option>
                    </select>
                  </div>
                  <div className="text-xs">
                    <label className="text-[11px] font-bold text-slate-300 block mb-1">Headline</label>
                    <input
                      type="text"
                      required
                      value={postTitle}
                      onChange={(e) => setPostTitle(e.target.value)}
                      placeholder="e.g. How our agency scaled to ₦500k/week..."
                      className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-white"
                    />
                  </div>
                  <div className="text-xs">
                    <label className="text-[11px] font-bold text-slate-300 block mb-1">Post Message</label>
                    <textarea
                      required
                      rows={4}
                      value={postBody}
                      onChange={(e) => setPostBody(e.target.value)}
                      placeholder="Share your winning angles, promo conversion tips, or agency playbook..."
                      className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-white"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={postingThread}
                    className="w-full py-2.5 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-xs"
                  >
                    {postingThread ? "Publishing..." : "Publish Thread"}
                  </button>
                </form>

                <div className="lg:col-span-8 space-y-3">
                  {data.forumPosts.map((post) => (
                    <div
                      key={post.id}
                      className="bg-[#0F172A] border border-white/10 rounded-2xl p-4 sm:p-5 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-blue-500/15 text-blue-300 font-mono text-[10px] font-bold">
                            {post.category}
                          </span>
                          <span className="text-xs font-bold text-white">{post.authorName}</span>
                          <span className="text-[10px] font-mono text-yellow-300">{post.authorBadge}</span>
                        </div>
                        <span className="text-[11px] font-mono text-slate-500">
                          {new Date(post.createdAt).toLocaleDateString()}
                        </span>
                      </div>

                      <h3 className="text-sm font-black text-white">{post.title}</h3>
                      <p className="text-xs text-slate-300 leading-relaxed">{post.body}</p>

                      <div className="flex items-center gap-3 pt-1 text-xs">
                        <button
                          type="button"
                          onClick={() => handleLikePost(post.id)}
                          className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-200 flex items-center gap-1.5 font-mono"
                        >
                          <Heart className="w-3.5 h-3.5 text-rose-400" />
                          {post.likes}
                        </button>
                        <button
                          type="button"
                          onClick={() => setReplyOpenId(replyOpenId === post.id ? null : post.id)}
                          className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-200 flex items-center gap-1.5"
                        >
                          <MessageSquare className="w-3.5 h-3.5 text-yellow-400" />
                          Reply ({post.replies.length})
                        </button>
                      </div>

                      {post.replies.length > 0 && (
                        <div className="space-y-1.5 pt-2 border-t border-white/10">
                          {post.replies.map((rep) => (
                            <div key={rep.id} className="bg-[#0A1128] rounded-lg px-3 py-2 text-xs">
                              <span className="font-bold text-yellow-300 mr-2">{rep.authorName}:</span>
                              <span className="text-slate-300">{rep.text}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      {replyOpenId === post.id && (
                        <div className="flex gap-2 pt-2">
                          <input
                            type="text"
                            value={replyDrafts[post.id] || ""}
                            onChange={(e) =>
                              setReplyDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))
                            }
                            placeholder="Write a helpful reply..."
                            className="flex-1 bg-[#0A1128] border border-white/15 rounded-lg px-3 py-2 text-xs text-white"
                          />
                          <button
                            type="button"
                            onClick={() => handleReplyPost(post.id)}
                            className="px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#0A1128] font-black text-xs"
                          >
                            Reply
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
};
