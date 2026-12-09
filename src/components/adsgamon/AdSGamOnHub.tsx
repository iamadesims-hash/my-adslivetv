<<<<<<< HEAD
import React, { useEffect, useMemo, useState } from "react";

interface SlipLeg {
  eventId: string;
  matchLabel: string;
  market: string;
  selection: string;
  odds: number;
}

export const AdSGamOnHub: React.FC = () => {
  const [section, setSection] = useState<"SPORTS" | "DEALS_SELLERS" | "FORUMS" | "LEADERBOARD" | "AGENCY" | "INSTANT" | "MY_BETS" | "WALLET">("SPORTS");
  const [walletTab, setWalletTab] = useState<"DEPOSIT" | "WITHDRAW" | "KYC" | "TOKENS_VIP" | "LEDGER">("DEPOSIT");
  const [sportFilter, setSportFilter] = useState<string>("ALL");
  const [liveOnly, setLiveOnly] = useState<boolean>(false);
  const [search, setSearch] = useState<string>("");
  const [expandedMatchId, setExpandedMatchId] = useState<string | null>(null);
  const [fullScreen, setFullScreen] = useState<boolean>(false);
  const [authToken, setAuthToken] = useState<string>(() => localStorage.getItem("adsgamon_token") || "");
  const [authUser, setAuthUser] = useState<any>(() => {
    try {
      return JSON.parse(localStorage.getItem("adsgamon_user") || "null");
    } catch {
      return null;
    }
  });
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [kycLoginPopupOpen, setKycLoginPopupOpen] = useState<boolean>(false);
  const [sectionStack, setSectionStack] = useState<string[]>(["SPORTSBOOK"]);
  const [authMode, setAuthMode] = useState<"LOGIN" | "REGISTER">("LOGIN");
  const [authIdentifier, setAuthIdentifier] = useState<string>("");
  const [authUsername, setAuthUsername] = useState<string>("");
  const [authFullName, setAuthFullName] = useState<string>("");
  const [authEmail, setAuthEmail] = useState<string>("");
  const [authPhone, setAuthPhone] = useState<string>("");
  const [authPassword, setAuthPassword] = useState<string>("");
  const [pendingCheckoutRef, setPendingCheckoutRef] = useState<string>("");


  const [events, setEvents] = useState<any[]>([]);
  const [wallet, setWallet] = useState<any>({
    cash: 15000,
    bonus: 3000,
    rolloverTarget: 15000,
    rolloverCurrent: 3000,
    points: 600,
    creatorEarningsNgn: 0,
    vipVerified: false,
    kycStatus: "UNVERIFIED",
    agencyRole: "NONE",
    referralCode: "ADG-AULT88",
  });
  const [kycRecord, setKycRecord] = useState<any>(null);
  const [userWithdrawals, setUserWithdrawals] = useState<any[]>([]);
  const [agencyRequests, setAgencyRequests] = useState<any[]>([]);
  const [storePackages, setStorePackages] = useState<any[]>([]);
  const [sellerListings, setSellerListings] = useState<any[]>([]);
  const [forumPosts, setForumPosts] = useState<any[]>([]);
  const [leaderboards, setLeaderboards] = useState<any>({ creatorLeaderboard: [], agencyLeaderboard: [] });
  const [tickets, setTickets] = useState<any[]>([]);
  const [ledger, setLedger] = useState<any[]>([]);

  // BetSlip state
  const [slip, setSlip] = useState<SlipLeg[]>([]);
  const [stake, setStake] = useState<number>(500);
  const [useBonus, setUseBonus] = useState<boolean>(false);
  const [bookingInput, setBookingInput] = useState<string>("");
  const [lastBookedCode, setLastBookedCode] = useState<string>("");

  // Wallet / KYC / Deposit / Withdraw state
  const [depositAmt, setDepositAmt] = useState<number>(2500);
  const [gateway, setGateway] = useState<string>("PAYSTACK");
  const [applyDepositBonus, setApplyDepositBonus] = useState<boolean>(true);
  const [promoInput, setPromoInput] = useState<string>("ADSGAMON100");
  const [withdrawAmt, setWithdrawAmt] = useState<number>(5000);
  const [withdrawMethod, setWithdrawMethod] = useState<string>("NGN_BANK_TRANSFER");
  const [bankName, setBankName] = useState<string>("GTBank");
  const [accountNumber, setAccountNumber] = useState<string>("");
  const [accountName, setAccountName] = useState<string>("");

  const [kycFullName, setKycFullName] = useState<string>("");
  const [kycDob, setKycDob] = useState<string>("");
  const [kycPhone, setKycPhone] = useState<string>("");
  const [kycAddress, setKycAddress] = useState<string>("");
  const [kycIdType, setKycIdType] = useState<string>("NIN");
  const [kycIdNumber, setKycIdNumber] = useState<string>("");
  const [kycDocPreview, setKycDocPreview] = useState<string>("");

  // Agency Request state
  const [agApplicantName, setAgApplicantName] = useState<string>("");
  const [agAgencyName, setAgAgencyName] = useState<string>("");
  const [agTier, setAgTier] = useState<string>("MASTER_AGENCY");
  const [agState, setAgState] = useState<string>("Lagos");
  const [agPhone, setAgPhone] = useState<string>("");
  const [agVolume, setAgVolume] = useState<number>(1500000);

  // Coupon Seals & Sellers Marketplace state
  const [sealTitle, setSealTitle] = useState<string>("");
  const [sealDesc, setSealDesc] = useState<string>("");
  const [sealCategory, setSealCategory] = useState<string>("COUPON_SEAL");
  const [sealCode, setSealCode] = useState<string>("");
  const [sealPriceNgn, setSealPriceNgn] = useState<number>(1500);
  const [sealTokenPrice, setSealTokenPrice] = useState<number>(400);
  const [revealedSeals, setRevealedSeals] = useState<Record<string, string>>({});

  // VIP Monetization Forum state
  const [forumCat, setForumCat] = useState<string>("HIGH_ROLLER_PICKS");
  const [forumTitle, setForumTitle] = useState<string>("");
  const [forumContent, setForumContent] = useState<string>("");
  const [forumBooking, setForumBooking] = useState<string>("");
  const [replyInputs, setReplyInputs] = useState<Record<string, string>>({});

  // Crash state
  const [crashTarget, setCrashTarget] = useState<number>(2.0);
  const [crashStake, setCrashStake] = useState<number>(200);
  const [toast, setToast] = useState<string>("");

  const authHeaders = () =>
    authToken
      ? { "Content-Type": "application/json", Authorization: `Bearer ${authToken}` }
      : { "Content-Type": "application/json" };

  const refreshAll = async () => {
    try {
      const hdrs = authToken ? { Authorization: `Bearer ${authToken}` } : undefined;
      const [mRes, bRes, tRes] = await Promise.all([
        fetch("/api/adsgamon/markets"),
        fetch("/api/adsgamon/bootstrap", { headers: hdrs }),
        fetch("/api/adsgamon/bets", { headers: hdrs }),
      ]);
      if (mRes.ok) {
        const md = await mRes.json();
        setEvents(md.events || []);
      }
      if (bRes.ok) {
        const bd = await bRes.json();
        if (bd.wallet) setWallet(bd.wallet);
        if (bd.user) setAuthUser(bd.user);
        setKycRecord(bd.kyc || null);
        setUserWithdrawals(bd.withdrawals || []);
        setAgencyRequests(bd.agencyRequests || []);
        setStorePackages(bd.storePackages || []);
        setSellerListings(bd.sellerListings || []);
        setForumPosts(bd.forumPosts || []);
        if (bd.leaderboards) setLeaderboards(bd.leaderboards);
      }
      if (tRes.ok) {
        const td = await tRes.json();
        setTickets(td.tickets || []);
        setLedger(td.ledger || []);
      }
    } catch {
      // Keep UI responsive
    }
  };

  useEffect(() => {
    refreshAll();
    const timer = window.setInterval(refreshAll, 15000);
    return () => window.clearInterval(timer);
  }, []);

  const togglePick = (ev: any, market: string, selection: string, odds: number) => {
    if (ev.status === "SUSPENDED") return;
    setSlip((prev) => {
      const exists = prev.some((l) => l.eventId === ev.id && l.market === market && l.selection === selection);
      if (exists) return prev.filter((l) => !(l.eventId === ev.id && l.market === market && l.selection === selection));
      const cleaned = prev.filter((l) => l.eventId !== ev.id);
      return [...cleaned, { eventId: ev.id, matchLabel: `${ev.homeTeam} vs ${ev.awayTeam}`, market, selection, odds }];
    });
  };

  const isSelected = (evId: string, market: string, selection: string) =>
    slip.some((l) => l.eventId === evId && l.market === market && l.selection === selection);

  const filteredEvents = useMemo(() => {
    return events.filter((ev) => {
      if (sportFilter !== "ALL" && String(ev.sport).toLowerCase() !== sportFilter.toLowerCase()) return false;
      if (liveOnly && ev.status !== "LIVE") return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          String(ev.homeTeam).toLowerCase().includes(q) ||
          String(ev.awayTeam).toLowerCase().includes(q) ||
          String(ev.league).toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [events, sportFilter, liveOnly, search]);

  const slipSummary = useMemo(() => {
    const totalOdds = slip.reduce((acc, l) => acc * Number(l.odds || 1), 1);
    const qualifying = slip.filter((l) => Number(l.odds) >= 1.2).length;
    const bonusPct = qualifying < 3 ? 0 : Math.min(350, (qualifying - 2) * 10);
    const gross = stake * (slip.length ? totalOdds : 0);
    const bonusWin = (gross * bonusPct) / 100;
    return {
      totalOdds: Number(totalOdds.toFixed(2)),
      bonusPct,
      bonusWin: Number(bonusWin.toFixed(2)),
      potentialPayout: Number((gross + bonusWin).toFixed(2)),
    };
  }, [slip, stake]);

  const rolloverPct = useMemo(() => {
    if (!wallet.rolloverTarget || wallet.rolloverTarget <= 0) return 100;
    return Math.min(100, Math.round((wallet.rolloverCurrent / wallet.rolloverTarget) * 100));
  }, [wallet]);



  useEffect(() => {
    const handler = (e: Event) => {
      const custom = e as CustomEvent<{ section?: any; fromHistory?: boolean }>;
      const targetSec = custom.detail?.section;
      if (!targetSec) return;
      setSection(targetSec);
      if (!custom.detail?.fromHistory) {
        setSectionStack((prev) => (prev[prev.length - 1] === targetSec ? prev : [...prev, targetSec]));
      }
    };
    window.addEventListener("adslivetv:navigate", handler);
    return () => window.removeEventListener("adslivetv:navigate", handler);
  }, []);

  const navigateSection = (nextSec: any, label?: string) => {
    setSection(nextSec);
    setSectionStack((prev) => (prev[prev.length - 1] === nextSec ? prev : [...prev, nextSec]));
    if (label) {
      window.dispatchEvent(new CustomEvent("adslivetv:section-changed", { detail: { label } }));
    }
  };

  const handleSectionBack = () => {
    if (sectionStack.length > 1) {
      const nextStack = sectionStack.slice(0, -1);
      const prevSec = nextStack[nextStack.length - 1] as any;
      setSectionStack(nextStack);
      setSection(prevSec);
    } else if (window.history.length > 1) {
      window.history.back();
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleAuthSubmit = async () => {
    const endpoint = authMode === "REGISTER" ? "/api/adsgamon/auth/register" : "/api/adsgamon/auth/login";
    const body =
      authMode === "REGISTER"
        ? { username: authUsername, fullName: authFullName, email: authEmail, phone: authPhone, password: authPassword }
        : { identifier: authIdentifier, password: authPassword };
    const res = await fetch(endpoint, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!data.ok) return setToast(`⚠️ ${data.error}`);
    localStorage.setItem("adsgamon_token", data.token);
    localStorage.setItem("adsgamon_user", JSON.stringify(data.user));
    setAuthToken(data.token);
    setAuthUser(data.user);
    setAuthModalOpen(false);
    setToast(`✅ ${data.message}`);
    if (data.wallet && data.wallet.kycStatus !== "VERIFIED") {
      setKycLoginPopupOpen(true);
    }
    refreshAll();
  };

  const handleLogout = () => {
    localStorage.removeItem("adsgamon_token");
    localStorage.removeItem("adsgamon_user");
    setAuthToken("");
    setAuthUser(null);
    setToast("Signed out to Guest Sandbox wallet.");
    refreshAll();
  };

  const handleGatewayCheckout = async () => {
    const res = await fetch("/api/adsgamon/payments/initialize", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ amount: depositAmt, gateway, applyBonus: applyDepositBonus }),
    });
    const data = await res.json();
    if (!data.ok) return setToast(`⚠️ ${data.error}`);
    if (data.authorizationUrl) {
      window.open(data.authorizationUrl, "_blank", "noopener,noreferrer");
    }
    setPendingCheckoutRef(data.reference);
    setToast(`💳 ${data.message}`);
  };

  const handleConfirmWebhook = async () => {
    if (!pendingCheckoutRef) return;
    const res = await fetch("/api/adsgamon/payments/simulate-webhook", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ reference: pendingCheckoutRef }),
    });
    const data = await res.json();
    if (!data.ok) return setToast(`⚠️ ${data.error}`);
    setPendingCheckoutRef("");
    setToast(`✅ ${data.message}`);
    refreshAll();
  };

  const handleRunAutoSettlement = async () => {
    const res = await fetch("/api/adsgamon/settlement/run", { method: "POST" });
    const data = await res.json();
    if (data.ok) {
      setToast(`⚡ Automated Settlement Engine ran: ${data.settledCount} tickets settled (₦${Number(data.totalPaidOut || 0).toLocaleString()} paid out).`);
      refreshAll();
    }
  };

  const handleDeposit = async () => {
    const res = await fetch("/api/adsgamon/wallet/fund", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ amount: depositAmt, gateway, applyBonus: applyDepositBonus }),
    });
    const data = await res.json();
    if (!data.ok) return setToast(`⚠️ ${data.error}`);
    setToast(`✅ ${data.message}`);
    refreshAll();
  };

  const handleActivatePromo = async () => {
    const res = await fetch("/api/adsgamon/bonus/activate", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ code: promoInput }),
    });
    const data = await res.json();
    if (!data.ok) return setToast(`⚠️ ${data.error}`);
    setToast(`✅ ${data.message}`);
    refreshAll();
  };

  const handleWithdraw = async () => {
    const res = await fetch("/api/adsgamon/wallet/withdraw", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ amount: withdrawAmt, method: withdrawMethod, bankName, accountNumber, accountName }),
    });
    const data = await res.json();
    if (!data.ok) {
      setToast(`⚠️ ${data.error}`);
      if (data.requiresKyc) setWalletTab("KYC");
      return;
    }
    setToast(`✅ ${data.message}`);
    setAccountNumber("");
    refreshAll();
  };

  const handleSubmitKyc = async () => {
    const res = await fetch("/api/adsgamon/kyc/submit", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({
        fullName: kycFullName,
        dob: kycDob,
        phone: kycPhone,
        address: kycAddress,
        idType: kycIdType,
        idNumber: kycIdNumber,
        docPreview: kycDocPreview,
      }),
    });
    const data = await res.json();
    if (!data.ok) return setToast(`⚠️ ${data.error}`);
    setToast(`✅ ${data.message}`);
    refreshAll();
  };

  const handlePurchasePackage = async (packageId: string, payWith: "CASH" | "TOKENS") => {
    const res = await fetch("/api/adsgamon/store/purchase", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ packageId, payWith }),
    });
    const data = await res.json();
    if (!data.ok) return setToast(`⚠️ ${data.error}`);
    setToast(`✅ ${data.message}`);
    refreshAll();
  };

  const handleAgencyApply = async () => {
    const res = await fetch("/api/adsgamon/agency/apply", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({
        applicantName: agApplicantName,
        agencyName: agAgencyName,
        tier: agTier,
        state: agState,
        phone: agPhone,
        projectedVolume: agVolume,
      }),
    });
    const data = await res.json();
    if (!data.ok) return setToast(`⚠️ ${data.error}`);
    setToast(`✅ ${data.message}`);
    setAgAgencyName("");
    refreshAll();
  };

  const handlePublishSeal = async () => {
    const res = await fetch("/api/adsgamon/marketplace/list", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({
        category: sealCategory,
        title: sealTitle,
        description: sealDesc,
        couponCode: sealCode,
        priceNgn: sealPriceNgn,
        tokenPrice: sealTokenPrice,
      }),
    });
    const data = await res.json();
    if (!data.ok) return setToast(`⚠️ ${data.error}`);
    setToast(`✅ ${data.message}`);
    setSealTitle("");
    setSealCode("");
    refreshAll();
  };

  const handleBuySeal = async (listingId: string, payWith: "CASH" | "TOKENS") => {
    const res = await fetch("/api/adsgamon/marketplace/buy", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ listingId, payWith }),
    });
    const data = await res.json();
    if (!data.ok) return setToast(`⚠️ ${data.error}`);
    setRevealedSeals((prev) => ({ ...prev, [listingId]: data.couponCode }));
    setToast(`✅ ${data.message}`);
    refreshAll();
  };

  const handleCreatePost = async () => {
    const res = await fetch("/api/adsgamon/forum/post", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ category: forumCat, title: forumTitle, content: forumContent, bookingCode: forumBooking }),
    });
    const data = await res.json();
    if (!data.ok) return setToast(`⚠️ ${data.error}`);
    setToast(`✅ ${data.message}`);
    setForumTitle("");
    setForumContent("");
    refreshAll();
  };

  const handleReplyPost = async (postId: string) => {
    const text = replyInputs[postId] || "";
    if (!text.trim()) return;
    const res = await fetch(`/api/adsgamon/forum/${postId}/reply`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ text }),
    });
    const data = await res.json();
    if (!data.ok) return setToast(`⚠️ ${data.error}`);
    setReplyInputs((prev) => ({ ...prev, [postId]: "" }));
    refreshAll();
  };

  const handleTipCreator = async (postId: string, currency: "CASH" | "TOKENS", amount: number) => {
    const res = await fetch(`/api/adsgamon/forum/${postId}/tip`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ currency, amount }),
    });
    const data = await res.json();
    if (!data.ok) return setToast(`⚠️ ${data.error}`);
    setToast(`✅ ${data.message}`);
    refreshAll();
  };

  const handlePlaceBet = async () => {
    const res = await fetch("/api/adsgamon/bets/place", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ stake, legs: slip, useBonus }),
    });
    const data = await res.json();
    if (!data.ok) return setToast(`⚠️ ${data.error}`);
    setSlip([]);
    setToast(`🎟️ Bet Placed (${data.ticket.ticketId}) — Potential Win ₦${Number(data.ticket.potentialPayout).toLocaleString()}`);
    refreshAll();
  };

  const handleBookCode = async () => {
    const res = await fetch("/api/adsgamon/booking-code", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ legs: slip }),
    });
    const data = await res.json();
    if (!data.ok) return setToast(`⚠️ ${data.error}`);
    setLastBookedCode(data.code);
    setToast(`📋 Booking Code Ready: ${data.code}`);
  };

  const handleLoadCode = async () => {
    if (!bookingInput.trim()) return;
    const res = await fetch(`/api/adsgamon/booking-code/${encodeURIComponent(bookingInput.trim())}`);
    const data = await res.json();
    if (!data.ok) return setToast(`⚠️ ${data.error}`);
    setSlip(data.legs || []);
    setToast(`✅ Loaded ${data.legs?.length || 0} selections from ${data.code}`);
  };

  const handleCashout = async (ticketId: string) => {
    const res = await fetch(`/api/adsgamon/bets/${ticketId}/cashout`, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ ratio: 1 }),
    });
    const data = await res.json();
    if (!data.ok) return setToast(`⚠️ ${data.error}`);
    setToast(`💰 Cashed Out ₦${Number(data.payout).toLocaleString()}!`);
    refreshAll();
  };

  const playAviator = async () => {
    const res = await fetch("/api/adsgamon/instant/play", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ game: "AVIATOR_CRASH", stake: crashStake, targetMultiplier: crashTarget }),
    });
    const data = await res.json();
    if (!data.ok) return setToast(`⚠️ ${data.error}`);
    setToast(
      data.won
        ? `✈️ Rocket flew to ${data.crashPoint}x! Won ₦${Number(data.winAmount).toLocaleString()}!`
        : `💥 Rocket crashed at ${data.crashPoint}x.`
    );
    refreshAll();
  };

  return (
    <div
      className={`${
        fullScreen ? "fixed inset-0 z-50 overflow-y-auto p-3 sm:p-5" : "rounded-2xl p-3 sm:p-4"
      } bg-[#060B19] text-white border border-yellow-400/25 shadow-2xl space-y-4`}
    >
      {/* TOP BRANDING & LIVE WALLET BAR */}
      <div className="rounded-xl p-3.5 bg-gradient-to-r from-[#0A142F] via-[#12265A] to-[#0A142F] border border-yellow-400/30 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="px-3 py-1 rounded-lg bg-yellow-400 text-[#0A1128] font-black text-sm">AdSGamOn</span>
          {wallet.vipVerified && (
            <span className="px-2.5 py-1 rounded-full bg-gradient-to-r from-yellow-400 to-amber-500 text-[#0A1128] text-[11px] font-black">
              👑 VIP VERIFIED
            </span>
          )}
          <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-[11px] font-bold">
            KYC: {wallet.kycStatus}
          </span>
          {Number(wallet.creatorEarningsNgn || 0) > 0 && (
            <span className="px-2.5 py-1 rounded-full bg-purple-500/20 border border-purple-400/40 text-purple-200 text-[11px] font-bold">
              💎 Creator Earned: ₦{Number(wallet.creatorEarningsNgn).toLocaleString()}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
          <button
            onClick={() => {
              setSection("WALLET");
              setWalletTab("DEPOSIT");
            }}
            className="px-3 py-1.5 rounded-full bg-[#070D1F] border border-emerald-400/40 text-emerald-300 cursor-pointer"
          >
            Cash: ₦{Number(wallet.cash || 0).toLocaleString()}
          </button>
          <button
            onClick={() => {
              setSection("WALLET");
              setWalletTab("DEPOSIT");
            }}
            className="px-3 py-1.5 rounded-full bg-[#070D1F] border border-yellow-400/40 text-yellow-300 cursor-pointer"
          >
            Bonus: ₦{Number(wallet.bonus || 0).toLocaleString()}
          </button>
          <button
            onClick={() => {
              setSection("WALLET");
              setWalletTab("TOKENS_VIP");
            }}
            className="px-3 py-1.5 rounded-full bg-[#070D1F] border border-amber-400/40 text-amber-300 cursor-pointer"
          >
            ★ {Number(wallet.points || 0).toLocaleString()} Pts
          </button>
          {authUser ? (
            <div className="flex items-center gap-1.5">
              <span className="px-2.5 py-1.5 rounded-full bg-blue-600/30 border border-blue-400/40 text-blue-200">
                👤 {authUser.userId}
              </span>
              <button onClick={handleLogout} className="px-2.5 py-1.5 rounded-full bg-red-600/30 text-red-200 cursor-pointer">
                Logout
              </button>
            </div>
          ) : (
            <button
              onClick={() => setAuthModalOpen(true)}
              className="px-3 py-1.5 rounded-full bg-emerald-500 text-[#06101E] font-black cursor-pointer"
            >
              🔑 Sign In / Register
            </button>
          )}
          
          <button
            onClick={() => setFullScreen((v) => !v)}
            className="px-3 py-1.5 rounded-full bg-blue-600 text-white font-bold cursor-pointer"
          >
            {fullScreen ? "Exit" : "⛶ Fullscreen"}
          </button>
        </div>
      </div>

      {/* REAL USER REGISTRATION & LOGIN MODAL */}
      {authModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-md p-5 rounded-2xl bg-[#0B132B] border border-yellow-400/50 space-y-3 text-xs">
            <div className="flex justify-between items-center">
              <h3 className="text-sm font-black text-yellow-400 uppercase">
                {authMode === "LOGIN" ? "🔑 Sign In to AdSGamOn Account" : "🆕 Create Verified Player / Creator Account"}
              </h3>
              <button onClick={() => setAuthModalOpen(false)} className="text-slate-400 px-2 cursor-pointer">
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setAuthMode("LOGIN")}
                className={`py-2 rounded-xl font-black cursor-pointer ${
                  authMode === "LOGIN" ? "bg-yellow-400 text-[#0A1128]" : "bg-[#070D1F] text-slate-300"
                }`}
              >
                Sign In
              </button>
              <button
                onClick={() => setAuthMode("REGISTER")}
                className={`py-2 rounded-xl font-black cursor-pointer ${
                  authMode === "REGISTER" ? "bg-yellow-400 text-[#0A1128]" : "bg-[#070D1F] text-slate-300"
                }`}
              >
                Register Account
              </button>
            </div>

            {authMode === "LOGIN" ? (
              <>
                <input
                  type="text"
                  value={authIdentifier}
                  onChange={(e) => setAuthIdentifier(e.target.value)}
                  placeholder="Username or Email"
                  className="w-full px-3 py-2.5 rounded-xl bg-[#070D1F] border border-white/15 text-white font-bold"
                />
                <input
                  type="password"
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder="Password"
                  className="w-full px-3 py-2.5 rounded-xl bg-[#070D1F] border border-white/15 text-white font-bold"
                />
              </>
            ) : (
              <>
                <input
                  type="text"
                  value={authUsername}
                  onChange={(e) => setAuthUsername(e.target.value)}
                  placeholder="Username (e.g. ade_sims)"
                  className="w-full px-3 py-2 rounded-xl bg-[#070D1F] border border-white/15 text-white font-bold"
                />
                <input
                  type="text"
                  value={authFullName}
                  onChange={(e) => setAuthFullName(e.target.value)}
                  placeholder="Full Name"
                  className="w-full px-3 py-2 rounded-xl bg-[#070D1F] border border-white/15 text-white"
                />
                <input
                  type="email"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  placeholder="Email Address"
                  className="w-full px-3 py-2 rounded-xl bg-[#070D1F] border border-white/15 text-white"
                />
                <input
                  type="tel"
                  value={authPhone}
                  onChange={(e) => setAuthPhone(e.target.value)}
                  placeholder="Phone (+234...)"
                  className="w-full px-3 py-2 rounded-xl bg-[#070D1F] border border-white/15 text-white"
                />
                <input
                  type="password"
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder="Create Password (min 6 chars)"
                  className="w-full px-3 py-2 rounded-xl bg-[#070D1F] border border-white/15 text-white"
                />
              </>
            )}

            <button
              onClick={handleAuthSubmit}
              className="w-full py-3 rounded-xl bg-emerald-500 text-[#06101E] font-black cursor-pointer"
            >
              {authMode === "LOGIN" ? "Sign In Now" : "Create Account & Claim ₦18,000 Starter Pack"}
            </button>
          </div>
        </div>
      )}

      {/* KYC VERIFICATION POP-UP ON EVERY LOGIN */}
      {kycLoginPopupOpen && wallet.kycStatus !== "VERIFIED" && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-md p-5 rounded-2xl bg-[#0B132B] border border-amber-400/60 space-y-3 text-xs text-white shadow-2xl">
            <div className="flex justify-between items-center">
              <h3 className="text-sm font-black text-amber-300 uppercase">
                🛡️ Identity Verification (KYC) Required
              </h3>
              <button
                onClick={() => setKycLoginPopupOpen(false)}
                className="text-slate-400 hover:text-white px-2 cursor-pointer"
              >
                ✕
              </button>
            </div>
            <p className="text-slate-200 leading-relaxed">
              Welcome back{authUser?.fullName ? `, ${authUser.fullName}` : ""}! Your KYC verification is currently{" "}
              <strong className="text-amber-300">{wallet.kycStatus || "UNVERIFIED"}</strong>. Verify your NIN / BVN / Passport now to unlock{" "}
              <strong className="text-emerald-300">₦5,000,000 daily withdrawals</strong>, Verified Seller Seals, and +250 AdSCoins.
            </p>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                onClick={() => {
                  setKycLoginPopupOpen(false);
                  navigateSection("WALLET", "💳 Wallet & KYC");
                }}
                className="py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#06101E] font-black cursor-pointer"
              >
                ✅ Verify KYC Now
              </button>
              <button
                onClick={() => setKycLoginPopupOpen(false)}
                className="py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 font-bold cursor-pointer"
              >
                Later
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PRIMARY NAVIGATION TABS */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {[
          { id: "SPORTS", label: `⚽ Sportsbook (${events.length})` },
          { id: "DEALS_SELLERS", label: `🏷️ Coupon Seals & Sellers (${sellerListings.length})` },
          { id: "FORUMS", label: `💬 VIP Monetization Forums (${forumPosts.length})` },
          { id: "LEADERBOARD", label: "🏆 Revenue Leaderboard" },
          { id: "AGENCY", label: "🏢 Agency & Agents" },
          { id: "INSTANT", label: "✈️ Aviator" },
          { id: "MY_BETS", label: `🎟️ My Bets (${tickets.length})` },
          { id: "WALLET", label: "💳 Wallet, KYC & VIP" },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setSection(t.id as any)}
            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap transition cursor-pointer ${
              section === t.id
                ? "bg-yellow-400 text-[#0A1128] shadow-md"
                : "bg-[#0D1630] text-slate-300 hover:bg-[#15234A] border border-white/10"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {toast && (
        <div className="p-3 rounded-xl bg-blue-950/90 border border-yellow-400/50 text-xs font-semibold text-yellow-200 flex items-center justify-between gap-2">
          <span>{toast}</span>
          <button onClick={() => setToast("")} className="px-2 text-white/70 cursor-pointer">
            ✕
          </button>
        </div>
      )}

      {/* ==================== COUPON SEALS, DEALS & VERIFIED SELLERS MARKETPLACE ==================== */}
      {section === "DEALS_SELLERS" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8 space-y-3">
            <div className="p-3.5 rounded-2xl bg-[#0B132B] border border-yellow-400/35 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-black text-yellow-400 uppercase">
                  🏷️ Verified Coupon Seals & Merchant Deals Marketplace
                </h3>
                <p className="text-xs text-slate-300">
                  Unlock high-odds accumulator seals and retail cashback vouchers. Verified Sellers keep <strong>95%</strong> of every sale!
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {sellerListings.map((item) => (
                <div key={item.id} className="p-4 rounded-2xl bg-[#0B132B] border border-yellow-400/30 flex flex-col justify-between space-y-3">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="px-2.5 py-0.5 rounded-full bg-yellow-400 text-[#0A1128] text-[10px] font-black">
                        🏅 {item.sealBadge}
                      </span>
                      <span className="text-[11px] text-emerald-300 font-bold">
                        {item.stock} left • {item.soldCount} sold
                      </span>
                    </div>
                    <h4 className="text-sm font-black text-white">{item.title}</h4>
                    <p className="text-xs text-slate-300">{item.description}</p>
                    <div className="text-[11px] text-slate-400">
                      Seller: <strong className="text-yellow-300">{item.sellerName}</strong>
                    </div>

                    {revealedSeals[item.id] ? (
                      <div className="p-2.5 rounded-xl bg-emerald-500/20 border border-emerald-400/50 text-xs font-mono font-black text-emerald-300 text-center">
                        🔓 UNLOCKED CODE: {revealedSeals[item.id]}
                      </div>
                    ) : (
                      <div className="p-2 rounded-xl bg-[#070D1F] border border-white/10 text-[11px] text-slate-400 text-center">
                        🔒 Coupon / Booking Seal hidden until purchased
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      onClick={() => handleBuySeal(item.id, "CASH")}
                      className="py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#06101E] font-black text-xs cursor-pointer"
                    >
                      Buy ₦{Number(item.priceNgn).toLocaleString()}
                    </button>
                    <button
                      onClick={() => handleBuySeal(item.id, "TOKENS")}
                      className="py-2 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-xs cursor-pointer"
                    >
                      Unlock ★ {Number(item.tokenPrice).toLocaleString()}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Publish New Coupon Seal Listing */}
          <div className="lg:col-span-4 p-4 rounded-2xl bg-[#0B132B] border border-yellow-400/35 space-y-3 h-fit text-xs">
            <h3 className="text-sm font-black text-yellow-400 uppercase">💼 Publish a Coupon Seal / Deal</h3>
            <p className="text-slate-300">
              Monetize your VIP slips or merchant vouchers. Instant 95% payout directly to your Cash or AdSCoin wallet!
            </p>
            <select
              value={sealCategory}
              onChange={(e) => setSealCategory(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#070D1F] border border-white/15 font-bold text-white"
            >
              <option value="COUPON_SEAL">VIP Betting Coupon Seal</option>
              <option value="MERCHANT_DEAL">Merchant Cashback / POS Deal</option>
              <option value="VIP_BOOKING_SEAL">High-Odds Accumulator Booking Seal</option>
            </select>
            <input
              type="text"
              value={sealTitle}
              onChange={(e) => setSealTitle(e.target.value)}
              placeholder="Deal / Coupon Seal Title"
              className="w-full px-3 py-2 rounded-xl bg-[#070D1F] border border-white/15 text-white font-bold"
            />
            <textarea
              rows={2}
              value={sealDesc}
              onChange={(e) => setSealDesc(e.target.value)}
              placeholder="Describe odds, rebate %, or terms..."
              className="w-full px-3 py-2 rounded-xl bg-[#070D1F] border border-white/15 text-white"
            />
            <input
              type="text"
              value={sealCode}
              onChange={(e) => setSealCode(e.target.value.toUpperCase())}
              placeholder="Secret Coupon or Booking Code"
              className="w-full px-3 py-2 rounded-xl bg-[#070D1F] border border-yellow-400/40 text-yellow-300 font-mono font-bold"
            />
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Cash Price (₦)</label>
                <input
                  type="number"
                  value={sealPriceNgn}
                  onChange={(e) => setSealPriceNgn(Number(e.target.value))}
                  className="w-full px-2.5 py-2 rounded-xl bg-[#070D1F] border border-white/15 font-bold text-emerald-300"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">Token Price (★)</label>
                <input
                  type="number"
                  value={sealTokenPrice}
                  onChange={(e) => setSealTokenPrice(Number(e.target.value))}
                  className="w-full px-2.5 py-2 rounded-xl bg-[#070D1F] border border-white/15 font-bold text-yellow-300"
                />
              </div>
            </div>
            <button
              onClick={handlePublishSeal}
              className="w-full py-3 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black cursor-pointer"
            >
              Mint & List Verified Seal
            </button>
          </div>
        </div>
      )}

      {/* ==================== VIP & TOP USERS MONETIZATION FORUMS ==================== */}
      {section === "FORUMS" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8 space-y-3">
            {forumPosts.map((post) => (
              <div key={post.id} className="p-4 rounded-2xl bg-[#0B132B] border border-yellow-400/30 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {post.pinned && (
                      <span className="px-2 py-0.5 rounded bg-yellow-400 text-[#0A1128] font-black text-[10px]">📌 PINNED</span>
                    )}
                    <span className="font-bold text-yellow-300">{post.authorName}</span>
                    <span className="px-2 py-0.5 rounded bg-purple-500/20 text-purple-200 text-[10px] font-bold">
                      {post.authorTier}
                    </span>
                  </div>
                  <span className="text-emerald-300 font-bold">
                    💰 Tips Earned: ₦{Number(post.tipsEarnedNgn || 0).toLocaleString()} + ★ {Number(post.tipsEarnedTokens || 0)}
                  </span>
                </div>

                <h4 className="text-sm font-black text-white">{post.title}</h4>
                <p className="text-slate-300 leading-relaxed">{post.content}</p>

                {post.bookingCode && (
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#070D1F] border border-yellow-400/40 font-mono text-yellow-300">
                    🎟️ Booking Code: <strong>{post.bookingCode}</strong>
                  </div>
                )}

                {/* Creator Tipping Bar */}
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
                  <span className="text-slate-400 font-bold">Tip Creator:</span>
                  <button
                    onClick={() => handleTipCreator(post.id, "CASH", 500)}
                    className="px-3 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 font-bold cursor-pointer"
                  >
                    +₦500 Cash
                  </button>
                  <button
                    onClick={() => handleTipCreator(post.id, "CASH", 2000)}
                    className="px-3 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 font-bold cursor-pointer"
                  >
                    +₦2,000 Cash
                  </button>
                  <button
                    onClick={() => handleTipCreator(post.id, "TOKENS", 100)}
                    className="px-3 py-1.5 rounded-lg bg-yellow-400/20 border border-yellow-400/40 text-yellow-300 font-bold cursor-pointer"
                  >
                    +★ 100 Tokens
                  </button>
                </div>

                {/* Replies */}
                <div className="space-y-1.5 pl-3 border-l-2 border-blue-500/40">
                  {(post.replies || []).map((r: any) => (
                    <div key={r.id} className="p-2 rounded-lg bg-[#070D1F] text-[11px]">
                      <span className="font-bold text-yellow-300 mr-1.5">{r.authorName}:</span>
                      <span className="text-slate-300">{r.text}</span>
                    </div>
                  ))}
                  <div className="flex gap-1.5 pt-1">
                    <input
                      type="text"
                      value={replyInputs[post.id] || ""}
                      onChange={(e) => setReplyInputs((prev) => ({ ...prev, [post.id]: e.target.value }))}
                      placeholder="Write a reply (+10 AdSCoins)..."
                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#070D1F] border border-white/15 text-white"
                    />
                    <button
                      onClick={() => handleReplyPost(post.id)}
                      className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-bold cursor-pointer"
                    >
                      Reply
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Publish New Thread */}
          <div className="lg:col-span-4 p-4 rounded-2xl bg-[#0B132B] border border-yellow-400/35 space-y-3 h-fit text-xs">
            <h3 className="text-sm font-black text-yellow-400 uppercase">✍️ Post VIP Analysis & Earn Tips</h3>
            <p className="text-slate-300">
              Active & VIP creators earn <strong>+25 AdSCoins</strong> per post plus instant Cash & Token tips from members!
            </p>
            <select
              value={forumCat}
              onChange={(e) => setForumCat(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#070D1F] border border-white/15 font-bold text-white"
            >
              <option value="HIGH_ROLLER_PICKS">🔥 High-Roller Match Picks</option>
              <option value="ARBITRAGE_AND_ODDS">📊 Odds Boosts & Arbitrage</option>
              <option value="AGENCY_GROWTH">🏢 Agency & Retail Shop Network</option>
            </select>
            <input
              type="text"
              value={forumTitle}
              onChange={(e) => setForumTitle(e.target.value)}
              placeholder="Thread Headline"
              className="w-full px-3 py-2 rounded-xl bg-[#070D1F] border border-white/15 font-bold text-white"
            />
            <textarea
              rows={4}
              value={forumContent}
              onChange={(e) => setForumContent(e.target.value)}
              placeholder="Share match stats, accumulator strategy, or deal alert..."
              className="w-full px-3 py-2 rounded-xl bg-[#070D1F] border border-white/15 text-white"
            />
            <input
              type="text"
              value={forumBooking}
              onChange={(e) => setForumBooking(e.target.value.toUpperCase())}
              placeholder="Attach Booking Code (optional, e.g. ADG-...)"
              className="w-full px-3 py-2 rounded-xl bg-[#070D1F] border border-yellow-400/40 font-mono text-yellow-300"
            />
            <button
              onClick={handleCreatePost}
              className="w-full py-3 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black cursor-pointer"
            >
              Publish Thread (+25 AdSCoins)
            </button>
          </div>
        </div>
      )}

      {/* ==================== CREATOR & AGENCY REVENUE PAYOUT LEADERBOARD ==================== */}
      {section === "LEADERBOARD" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          {/* Top Creators & Seal Sellers */}
          <div className="p-4 rounded-2xl bg-[#0B132B] border border-yellow-400/35 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-yellow-400 uppercase">👑 Top Creators & Seal Sellers Leaderboard</h3>
              <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold text-[10px]">LIVE PAYOUTS</span>
            </div>
            <div className="space-y-2">
              {(leaderboards.creatorLeaderboard || []).map((c: any, idx: number) => (
                <div
                  key={c.userId}
                  className="p-3 rounded-xl bg-[#070D1F] border border-white/10 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`w-7 h-7 rounded-full flex items-center justify-center font-black text-xs ${
                        idx === 0
                          ? "bg-yellow-400 text-[#0A1128]"
                          : idx === 1
                          ? "bg-slate-300 text-[#0A1128]"
                          : idx === 2
                          ? "bg-amber-600 text-white"
                          : "bg-white/10 text-slate-300"
                      }`}
                    >
                      #{idx + 1}
                    </span>
                    <div>
                      <div className="font-black text-white flex items-center gap-1.5">
                        <span>{c.userId}</span>
                        {c.vipVerified && <span className="text-yellow-300 text-[10px]">👑 VIP</span>}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Seals Sold: {c.sealsSold} • Forum Tips: ₦{Number(c.forumTipsNgn || 0).toLocaleString()}
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-black text-emerald-300 text-sm">
                      ₦{Number(c.totalRevenueNgn || 0).toLocaleString()}
                    </div>
                    <div className="text-[11px] text-yellow-300 font-bold">★ {Number(c.adSCoins || 0).toLocaleString()} Pts</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Top Agencies & Retail POS Partners */}
          <div className="p-4 rounded-2xl bg-[#0B132B] border border-yellow-400/35 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-yellow-400 uppercase">🏢 Top Agencies & Retail GGR Payouts</h3>
              <span className="px-2 py-0.5 rounded bg-blue-500/20 text-blue-300 font-bold text-[10px]">UP TO 35% GGR</span>
            </div>
            <div className="space-y-2">
              {(leaderboards.agencyLeaderboard || []).map((ag: any, idx: number) => (
                <div
                  key={ag.code}
                  className="p-3 rounded-xl bg-[#070D1F] border border-white/10 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="w-7 h-7 rounded-full bg-yellow-400/20 border border-yellow-400/40 text-yellow-300 flex items-center justify-center font-black text-xs">
                      #{idx + 1}
                    </span>
                    <div>
                      <div className="font-black text-white">
                        {ag.name} <span className="text-yellow-300 font-mono text-[11px]">({ag.code})</span>
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {ag.state} • {ag.tier} • Turnover: ₦{Number(ag.turnover || 0).toLocaleString()}
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-black text-emerald-300 text-sm">
                      ₦{Number(ag.earnedPayoutNgn || 0).toLocaleString()}
                    </div>
                    <div className="text-[11px] text-slate-300">{ag.commissionRatePct}% Share</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ==================== AGENT / AGENCY REQUEST PLATFORM ==================== */}
      {section === "AGENCY" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          <div className="p-4 rounded-2xl bg-[#0B132B] border border-yellow-400/35 space-y-3">
            <h3 className="text-sm font-black text-yellow-400 uppercase">🏢 Apply for Official Agent / Master Agency License</h3>
            <p className="text-slate-300">
              Earn up to <strong>35% GGR revenue share</strong> + instant retail POS terminal access and +500 AdSCoin onboarding bonus upon Admin approval.
            </p>
            <input
              type="text"
              value={agApplicantName}
              onChange={(e) => setAgApplicantName(e.target.value)}
              placeholder="Principal / Director Full Name"
              className="w-full px-3 py-2.5 rounded-xl bg-[#070D1F] border border-white/15 font-bold text-white"
            />
            <input
              type="text"
              value={agAgencyName}
              onChange={(e) => setAgAgencyName(e.target.value)}
              placeholder="Proposed Agency / Betting Shop Name"
              className="w-full px-3 py-2.5 rounded-xl bg-[#070D1F] border border-white/15 font-bold text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={agTier}
                onChange={(e) => setAgTier(e.target.value)}
                className="px-3 py-2.5 rounded-xl bg-[#070D1F] border border-white/15 font-bold text-white"
              >
                <option value="RETAIL_SHOP">Retail Betting Shop (30% GGR)</option>
                <option value="MASTER_AGENCY">Master Regional Agency (35% GGR)</option>
                <option value="ONLINE_SUPER_AFFILIATE">Super Online Affiliate (25% GGR)</option>
              </select>
              <input
                type="text"
                value={agState}
                onChange={(e) => setAgState(e.target.value)}
                placeholder="State / City (e.g. Lagos)"
                className="px-3 py-2.5 rounded-xl bg-[#070D1F] border border-white/15 font-bold text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="tel"
                value={agPhone}
                onChange={(e) => setAgPhone(e.target.value)}
                placeholder="Business Phone (+234...)"
                className="px-3 py-2.5 rounded-xl bg-[#070D1F] border border-white/15 font-bold text-white"
              />
              <input
                type="number"
                value={agVolume}
                onChange={(e) => setAgVolume(Number(e.target.value))}
                placeholder="Projected Monthly Turnover (₦)"
                className="px-3 py-2.5 rounded-xl bg-[#070D1F] border border-white/15 font-bold text-emerald-300"
              />
            </div>
            <button
              onClick={handleAgencyApply}
              className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#06101E] font-black text-sm cursor-pointer"
            >
              Submit Agency Partnership Request
            </button>
          </div>

          <div className="p-4 rounded-2xl bg-[#0B132B] border border-white/10 space-y-3">
            <h3 className="text-sm font-black text-yellow-400 uppercase">📋 My Agency Applications & Status</h3>
            {agencyRequests.length === 0 ? (
              <p className="text-slate-400">No agency requests submitted yet.</p>
            ) : (
              agencyRequests.map((req) => (
                <div key={req.id} className="p-3 rounded-xl bg-[#070D1F] border border-white/10 space-y-1">
                  <div className="flex justify-between">
                    <span className="font-mono font-bold text-yellow-300">{req.id}</span>
                    <span className="px-2 py-0.5 rounded bg-blue-500/20 text-blue-300 font-black text-[10px]">
                      {req.status}
                    </span>
                  </div>
                  <div className="font-bold text-white">
                    {req.agencyName} ({req.tier}) — {req.state}
                  </div>
                  {req.adminNote && <div className="text-slate-400">Admin Note: {req.adminNote}</div>}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ==================== WALLET, DEPOSIT, WITHDRAWAL, KYC & TOKENS ==================== */}
      {section === "WALLET" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {[
              { id: "DEPOSIT", label: "➕ Deposit & Bonus" },
              { id: "WITHDRAW", label: "🏦 Withdraw Cash" },
              { id: "KYC", label: "🪪 KYC Verification" },
              { id: "TOKENS_VIP", label: "💎 Tokens & VIP Pass" },
              { id: "LEDGER", label: `📜 Ledger (${ledger.length})` },
            ].map((sub) => (
              <button
                key={sub.id}
                onClick={() => setWalletTab(sub.id as any)}
                className={`py-2.5 px-3 rounded-xl text-xs font-extrabold border cursor-pointer ${
                  walletTab === sub.id ? "bg-blue-600 text-white border-yellow-400" : "bg-[#0B132B] text-slate-300 border-white/10"
                }`}
              >
                {sub.label}
              </button>
            ))}
          </div>

          {walletTab === "DEPOSIT" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-2xl p-4 bg-[#0B132B] border border-yellow-400/35 space-y-3">
                <h3 className="text-sm font-black text-yellow-400 uppercase">💳 Real-Life Deposit & 100% Match</h3>
                <div className="p-3 rounded-xl bg-[#070D1F] border border-white/10 space-y-1.5 text-xs">
                  <div className="flex justify-between font-bold">
                    <span>Welcome Bonus Rollover (5x):</span>
                    <span className="text-yellow-300">
                      {rolloverPct}% (₦{Number(wallet.rolloverCurrent || 0).toLocaleString()} / ₦{Number(wallet.rolloverTarget || 0).toLocaleString()})
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div className="h-full bg-yellow-400" style={{ width: `${rolloverPct}%` }} />
                  </div>
                </div>
                <select
                  value={gateway}
                  onChange={(e) => setGateway(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#070D1F] border border-blue-500/40 text-xs font-bold text-white"
                >
                  <option value="PAYSTACK">Paystack Instant</option>
                  <option value="FLUTTERWAVE">Flutterwave Checkout</option>
                  <option value="MONNIFY_TRANSFER">Monnify Bank Transfer</option>
                  <option value="USDT_TRC20">USDT (TRC20) Crypto</option>
                </select>
                <input
                  type="number"
                  value={depositAmt}
                  onChange={(e) => setDepositAmt(Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#070D1F] border border-blue-500/40 text-sm font-black text-yellow-300"
                />
                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input type="checkbox" checked={applyDepositBonus} onChange={(e) => setApplyDepositBonus(e.target.checked)} />
                  <span>Include +100% Welcome Match Bonus</span>
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    onClick={handleGatewayCheckout}
                    className="py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-black text-xs cursor-pointer"
                  >
                    🌐 Initialize {gateway} Checkout
                  </button>
                  <button
                    onClick={handleDeposit}
                    className="py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#06101E] font-black text-xs cursor-pointer"
                  >
                    ⚡ Instant Fund ₦{Number(depositAmt || 0).toLocaleString()}
                  </button>
                </div>
                {pendingCheckoutRef && (
                  <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-400/40 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span>
                      Pending Ref: <strong className="font-mono text-yellow-300">{pendingCheckoutRef}</strong>
                    </span>
                    <button
                      onClick={handleConfirmWebhook}
                      className="px-3 py-1.5 rounded-lg bg-yellow-400 text-[#0A1128] font-black cursor-pointer"
                    >
                      ✅ Verify Signed Webhook
                    </button>
                  </div>
                )}
              </div>

              <div className="rounded-2xl p-4 bg-[#0B132B] border border-white/10 space-y-3 text-xs">
                <h3 className="text-sm font-black text-yellow-400 uppercase">🎁 Promo & Seller Seal Code Redemption</h3>
                <input
                  type="text"
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#070D1F] border border-blue-500/40 font-bold text-white"
                />
                <button
                  onClick={handleActivatePromo}
                  className="w-full py-3 rounded-xl bg-yellow-400 text-[#0A1128] font-black text-sm cursor-pointer"
                >
                  Activate Code
                </button>
                <div className="p-3 rounded-xl bg-[#070D1F] border border-yellow-400/20">
                  Referral Code: <strong className="text-yellow-300 font-mono">{wallet.referralCode}</strong>
                </div>
              </div>
            </div>
          )}

          {walletTab === "WITHDRAW" && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
              <div className="rounded-2xl p-4 bg-[#0B132B] border border-yellow-400/35 space-y-3">
                <h3 className="text-sm font-black text-yellow-400 uppercase">🏦 Withdraw Real Cash</h3>
                <select
                  value={withdrawMethod}
                  onChange={(e) => setWithdrawMethod(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#070D1F] border border-blue-500/40 font-bold text-white"
                >
                  <option value="NGN_BANK_TRANSFER">Nigerian Bank Transfer (NIP)</option>
                  <option value="USDT_TRC20">USDT (TRC20) Wallet</option>
                </select>
                {withdrawMethod === "NGN_BANK_TRANSFER" && (
                  <>
                    <input
                      type="text"
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                      placeholder="Bank Name (e.g. GTBank, OPay)"
                      className="w-full px-3 py-2 rounded-xl bg-[#070D1F] border border-white/15 text-white"
                    />
                    <input
                      type="text"
                      maxLength={10}
                      value={accountNumber}
                      onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ""))}
                      placeholder="10-Digit NUBAN Account Number"
                      className="w-full px-3 py-2 rounded-xl bg-[#070D1F] border border-white/15 text-white"
                    />
                    <input
                      type="text"
                      value={accountName}
                      onChange={(e) => setAccountName(e.target.value)}
                      placeholder="Account Holder Full Name"
                      className="w-full px-3 py-2 rounded-xl bg-[#070D1F] border border-white/15 text-white"
                    />
                  </>
                )}
                <input
                  type="number"
                  value={withdrawAmt}
                  onChange={(e) => setWithdrawAmt(Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#070D1F] border border-blue-500/40 text-sm font-black text-emerald-300"
                />
                <button
                  onClick={handleWithdraw}
                  className="w-full py-3 rounded-xl bg-yellow-400 text-[#0A1128] font-black text-sm cursor-pointer"
                >
                  Request Payout
                </button>
              </div>

              <div className="rounded-2xl p-4 bg-[#0B132B] border border-white/10 space-y-2">
                <h3 className="text-sm font-black text-yellow-400 uppercase">📋 Payout Queue</h3>
                {userWithdrawals.map((wdr) => (
                  <div key={wdr.id} className="p-3 rounded-xl bg-[#070D1F] border border-white/10">
                    <div className="flex justify-between">
                      <span className="font-mono font-bold text-yellow-300">{wdr.id}</span>
                      <span className="font-black">{wdr.status}</span>
                    </div>
                    <div>
                      ₦{Number(wdr.netAmount || wdr.amount).toLocaleString()} → {wdr.bankName} ({wdr.accountNumber})
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {walletTab === "KYC" && (
            <div className="rounded-2xl p-4 bg-[#0B132B] border border-yellow-400/35 max-w-2xl space-y-3 text-xs">
              <h3 className="text-sm font-black text-yellow-400 uppercase">🪪 Real-Life KYC Verification ({wallet.kycStatus})</h3>
              {wallet.kycStatus === "VERIFIED" ? (
                <div className="p-3 rounded-xl bg-emerald-500/20 text-emerald-300 font-bold">
                  ✅ Verified Identity: {kycRecord?.fullName} ({kycRecord?.idType}: {kycRecord?.idNumber})
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={kycFullName}
                      onChange={(e) => setKycFullName(e.target.value)}
                      placeholder="Full Legal Name"
                      className="px-3 py-2 rounded-xl bg-[#070D1F] border border-white/15 text-white"
                    />
                    <input
                      type="date"
                      value={kycDob}
                      onChange={(e) => setKycDob(e.target.value)}
                      className="px-3 py-2 rounded-xl bg-[#070D1F] border border-white/15 text-white"
                    />
                    <input
                      type="tel"
                      value={kycPhone}
                      onChange={(e) => setKycPhone(e.target.value)}
                      placeholder="Phone Number"
                      className="px-3 py-2 rounded-xl bg-[#070D1F] border border-white/15 text-white"
                    />
                    <select
                      value={kycIdType}
                      onChange={(e) => setKycIdType(e.target.value)}
                      className="px-3 py-2 rounded-xl bg-[#070D1F] border border-white/15 text-white"
                    >
                      <option value="NIN">NIN</option>
                      <option value="BVN">BVN</option>
                      <option value="PASSPORT">International Passport</option>
                      <option value="DRIVERS_LICENSE">Driver&apos;s License</option>
                    </select>
                  </div>
                  <input
                    type="text"
                    value={kycIdNumber}
                    onChange={(e) => setKycIdNumber(e.target.value)}
                    placeholder="Government ID Number"
                    className="w-full px-3 py-2 rounded-xl bg-[#070D1F] border border-white/15 text-white"
                  />
                  <input
                    type="text"
                    value={kycAddress}
                    onChange={(e) => setKycAddress(e.target.value)}
                    placeholder="Residential Address"
                    className="w-full px-3 py-2 rounded-xl bg-[#070D1F] border border-white/15 text-white"
                  />
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const r = new FileReader();
                      r.onload = () => setKycDocPreview(String(r.result || ""));
                      r.readAsDataURL(f);
                    }}
                    className="text-slate-300"
                  />
                  <button
                    onClick={handleSubmitKyc}
                    className="w-full py-3 rounded-xl bg-emerald-500 text-[#06101E] font-black cursor-pointer"
                  >
                    Submit KYC Dossier
                  </button>
                </>
              )}
            </div>
          )}

          {walletTab === "TOKENS_VIP" && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              {storePackages.map((pkg) => (
                <div key={pkg.id} className="p-4 rounded-2xl bg-[#0B132B] border border-yellow-400/35 space-y-3">
                  <span className="px-2 py-0.5 rounded bg-yellow-400 text-[#0A1128] font-black text-[10px]">{pkg.badge}</span>
                  <h4 className="text-sm font-black">{pkg.title}</h4>
                  <button
                    onClick={() => handlePurchasePackage(pkg.id, "CASH")}
                    className="w-full py-2.5 rounded-xl bg-emerald-500 text-[#06101E] font-black cursor-pointer"
                  >
                    Buy ₦{Number(pkg.priceNgn).toLocaleString()}
                  </button>
                  {pkg.tokenCost && (
                    <button
                      onClick={() => handlePurchasePackage(pkg.id, "TOKENS")}
                      className="w-full py-2 rounded-xl bg-yellow-400 text-[#0A1128] font-black cursor-pointer"
                    >
                      Redeem ★ {pkg.tokenCost} AdSCoins
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {walletTab === "LEDGER" && (
            <div className="rounded-2xl p-4 bg-[#0B132B] border border-white/10 space-y-1.5 text-xs max-h-96 overflow-y-auto">
              {ledger.map((tx) => (
                <div key={tx.id} className="p-2.5 rounded-xl bg-[#070D1F] flex justify-between">
                  <div>
                    <strong className="text-yellow-300 mr-2">{tx.id}</strong>
                    <span>{tx.type}</span>
                    {tx.note && <span className="text-slate-400 ml-2">({tx.note})</span>}
                  </div>
                  <div className={tx.amount >= 0 ? "text-emerald-300 font-bold" : "text-red-300 font-bold"}>
                    {tx.amount >= 0 ? "+" : ""}
                    {tx.bucket === "TOKENS" ? `${tx.amount} Pts` : `₦${Number(tx.amount).toLocaleString()}`}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ==================== SPORTSBOOK & BETSLIP ==================== */}
      {section === "SPORTS" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search team or league..."
                className="flex-1 min-w-[180px] px-3 py-2 rounded-xl bg-[#0B132B] border border-white/15 text-xs text-white"
              />
              {["ALL", "Football", "Basketball", "Tennis"].map((sp) => (
                <button
                  key={sp}
                  onClick={() => setSportFilter(sp)}
                  className={`px-3 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                    sportFilter === sp ? "bg-blue-600 text-white" : "bg-[#0B132B] text-slate-300 border border-white/10"
                  }`}
                >
                  {sp}
                </button>
              ))}
              <button
                onClick={() => setLiveOnly((v) => !v)}
                className={`px-3 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                  liveOnly ? "bg-red-600 text-white" : "bg-[#0B132B] text-slate-300 border border-white/10"
                }`}
              >
                🔴 Live Only
              </button>
            </div>

            <div className="space-y-2.5 max-h-[640px] overflow-y-auto pr-1">
              {filteredEvents.map((ev) => {
                const m1x2 = ev.markets?.["1X2"] || {};
                const ou25 = ev.markets?.OU25 || {};
                return (
                  <div key={ev.id} className="rounded-xl p-3 bg-[#0B132B] border border-white/10 space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-yellow-400 font-bold">{ev.league}</span>
                      <span className="px-2 py-0.5 rounded bg-blue-500/20 text-blue-300 font-black">
                        {ev.status} {ev.minute}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs font-extrabold">
                      <div>
                        <div>
                          {ev.homeTeam} <span className="text-yellow-300 ml-1">{ev.homeScore}</span>
                        </div>
                        <div>
                          {ev.awayTeam} <span className="text-yellow-300 ml-1">{ev.awayScore}</span>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {[
                          { label: "1", val: m1x2["1"] },
                          { label: "X", val: m1x2.X },
                          { label: "2", val: m1x2["2"] },
                        ].map((o) => (
                          <button
                            key={o.label}
                            onClick={() => togglePick(ev, "1X2", o.label, o.val)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-black border cursor-pointer ${
                              isSelected(ev.id, "1X2", o.label)
                                ? "bg-yellow-400 text-[#0A1128] border-yellow-300"
                                : "bg-[#070D1F] text-white border-white/10"
                            }`}
                          >
                            {o.label} {o.val}
                          </button>
                        ))}
                        <button
                          onClick={() => setExpandedMatchId(expandedMatchId === ev.id ? null : ev.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-blue-600/30 text-blue-200 text-xs font-bold cursor-pointer"
                        >
                          +12
                        </button>
                      </div>
                    </div>
                    {expandedMatchId === ev.id && (
                      <div className="pt-2 border-t border-white/10 grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[11px]">
                        {Object.entries(ou25).map(([k, v]: any) => (
                          <button
                            key={k}
                            onClick={() => togglePick(ev, "OU25", k, v)}
                            className={`p-2 rounded-lg border font-bold cursor-pointer ${
                              isSelected(ev.id, "OU25", k) ? "bg-yellow-400 text-[#0A1128]" : "bg-[#070D1F] text-slate-200 border-white/10"
                            }`}
                          >
                            {k}: {v}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* BetSlip */}
          <div className="lg:col-span-4 rounded-2xl p-4 bg-[#0B132B] border border-yellow-400/35 space-y-3 h-fit text-xs">
            <div className="flex justify-between">
              <h3 className="text-sm font-black text-yellow-400">🎟️ BetSlip ({slip.length})</h3>
              {slip.length > 0 && (
                <button onClick={() => setSlip([])} className="text-red-300 underline cursor-pointer">
                  Clear
                </button>
              )}
            </div>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={bookingInput}
                onChange={(e) => setBookingInput(e.target.value.toUpperCase())}
                placeholder="Load Booking Code (ADG-...)"
                className="flex-1 px-2.5 py-2 rounded-lg bg-[#070D1F] border border-white/15 text-white"
              />
              <button onClick={handleLoadCode} className="px-3 py-2 rounded-lg bg-blue-600 font-bold cursor-pointer">
                Load
              </button>
            </div>
            <div className="space-y-1.5 max-h-56 overflow-y-auto">
              {slip.map((leg, i) => (
                <div key={i} className="p-2 rounded-xl bg-[#070D1F] flex justify-between items-center">
                  <div>
                    <div className="font-bold">{leg.matchLabel}</div>
                    <div className="text-yellow-300">
                      {leg.selection} @ {leg.odds}
                    </div>
                  </div>
                  <button onClick={() => setSlip((p) => p.filter((_, idx) => idx !== i))} className="text-red-400 px-2 cursor-pointer">
                    ✕
                  </button>
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between">
              <span>Stake (₦):</span>
              <input
                type="number"
                value={stake}
                onChange={(e) => setStake(Number(e.target.value))}
                className="w-28 px-2.5 py-1.5 rounded-lg bg-[#070D1F] border border-yellow-400/40 text-right font-black text-yellow-300"
              />
            </div>
            <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
              <input type="checkbox" checked={useBonus} onChange={(e) => setUseBonus(e.target.checked)} />
              <span>Use Bonus Balance</span>
            </label>
            <div className="flex justify-between font-black text-yellow-300 text-sm">
              <span>Potential Win:</span>
              <span>₦{slipSummary.potentialPayout.toLocaleString()}</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button onClick={handleBookCode} disabled={!slip.length} className="py-2.5 rounded-xl bg-blue-600 font-black cursor-pointer">
                Book Code
              </button>
              <button
                onClick={handlePlaceBet}
                disabled={!slip.length}
                className="py-2.5 rounded-xl bg-emerald-500 text-[#06101E] font-black cursor-pointer"
              >
                Place Bet
              </button>
            </div>
            {lastBookedCode && <div className="text-center font-mono text-yellow-300">Code: {lastBookedCode}</div>}
          </div>
        </div>
      )}

      {/* ==================== INSTANT & MY BETS ==================== */}
      {section === "INSTANT" && (
        <div className="p-4 rounded-2xl bg-[#0B132B] border border-yellow-400/35 max-w-md space-y-3 text-xs">
          <h3 className="text-sm font-black text-yellow-400 uppercase">✈️ AdS Aviator Crash</h3>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              value={crashStake}
              onChange={(e) => setCrashStake(Number(e.target.value))}
              className="px-3 py-2 rounded-xl bg-[#070D1F] border border-white/15 font-bold"
            />
            <input
              type="number"
              step={0.1}
              value={crashTarget}
              onChange={(e) => setCrashTarget(Number(e.target.value))}
              className="px-3 py-2 rounded-xl bg-[#070D1F] border border-white/15 font-bold text-yellow-300"
            />
          </div>
          <button onClick={playAviator} className="w-full py-3 rounded-xl bg-yellow-400 text-[#0A1128] font-black cursor-pointer">
            Launch Flight
          </button>
        </div>
      )}

      {section === "MY_BETS" && (
        <div className="space-y-3 text-xs">
          <div className="p-3 rounded-xl bg-[#0B132B] border border-yellow-400/30 flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>Automated Match Settlement Engine:</strong> Scans final FT scores every 30s & pays out winning slips or Cut-1 insurance.
            </span>
            <button
              onClick={handleRunAutoSettlement}
              className="px-3.5 py-2 rounded-xl bg-yellow-400 text-[#0A1128] font-black cursor-pointer"
            >
              ⚡ Run Auto-Settle Now
            </button>
          </div>
          {tickets.map((t) => (
            <div key={t.ticketId} className="p-3 rounded-xl bg-[#0B132B] border border-white/10 flex justify-between items-center">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-yellow-300">{t.ticketId}</span>
                  <span className="px-2 py-0.5 rounded bg-white/10 font-black text-[10px]">{t.status}</span>
                </div>
                <div>
                  Stake: ₦{t.stake} | Odds: {t.totalOdds}x | Win: ₦{t.potentialPayout}
                </div>
              </div>
              {t.status === "OPEN" && (
                <button
                  onClick={() => handleCashout(t.ticketId)}
                  className="px-3 py-1.5 rounded-lg bg-emerald-500 text-[#06101E] font-black cursor-pointer"
                >
                  Cashout ₦{t.cashoutValue}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default AdSGamOnHub;
=======
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Maximize2,
  Minimize2,
  Wallet,
  Gift,
  Trophy,
  Tv,
  Flame,
  QrCode,
  Ticket,
  Home,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  ShoppingBag,
  ArrowLeft,
} from "lucide-react";
import {
  AdSGamOnBootstrapPayload,
  BetMode,
  BetSlipLeg,
  BetTicket,
  BookingCodeRecord,
  PlayerVertical,
  SystemBetType,
  formatNaira,
} from "./types";
import { SportsbookView } from "./SportsbookView";
import { BetSlipDrawer } from "./BetSlipDrawer";
import { WalletBonusModal } from "./WalletBonusModal";

interface AdSGamOnHubProps {
  onWatchLiveStream: () => void;
  authToken?: string | null;
  onOpenMarketplace?: () => void;
  onBack?: () => void;
  onRequireKycPopup?: () => void;
}

export const AdSGamOnHub: React.FC<AdSGamOnHubProps> = ({
  onWatchLiveStream,
  authToken,
  onOpenMarketplace,
  onBack,
  onRequireKycPopup,
}) => {
  const [data, setData] = useState<AdSGamOnBootstrapPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [vertical, setVertical] = useState<PlayerVertical>("SPORTSBOOK");
  const [fullScreen, setFullScreen] = useState(false);
  const [walletModalOpen, setWalletModalOpen] = useState(false);
  const [kycWithdrawRequired, setKycWithdrawRequired] = useState(false);
  const [mobileSlipOpen, setMobileSlipOpen] = useState(false);
  const [legs, setLegs] = useState<BetSlipLeg[]>([]);
  const [editingTicket, setEditingTicket] = useState<BetTicket | null>(null);
  const [placing, setPlacing] = useState(false);
  const [syncingMatches, setSyncingMatches] = useState(false);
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

  const fetchBootstrap = useCallback(async () => {
    try {
      const res = await fetch("/api/adsgamon/bootstrap", {
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
      });
      if (!res.ok) throw new Error("Failed to load AdSGamOn sportsbook");
      const json: AdSGamOnBootstrapPayload = await res.json();
      setData(json);
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Failed to connect to AdSGamOn engine");
    } finally {
      setLoading(false);
    }
  }, [authToken, notify]);

  useEffect(() => {
    fetchBootstrap();
    const timer = setInterval(() => {
      fetchBootstrap();
    }, 15000);
    return () => clearInterval(timer);
  }, [fetchBootstrap]);

  const openBets = useMemo(
    () => (data?.bets || []).filter((b) => b.status === "OPEN" || b.status === "PARTIAL_CASHOUT"),
    [data?.bets]
  );

  const handleToggleSelection = (leg: BetSlipLeg) => {
    setLegs((prev) => {
      const exists = prev.some(
        (l) => l.matchId === leg.matchId && l.marketKey === leg.marketKey && l.selectionKey === leg.selectionKey
      );
      if (exists) {
        return prev.filter(
          (l) => !(l.matchId === leg.matchId && l.marketKey === leg.marketKey && l.selectionKey === leg.selectionKey)
        );
      }
      return [...prev.filter((l) => l.matchId !== leg.matchId), leg];
    });
  };

  const handlePlaceBet = async (params: {
    mode: BetMode;
    systemType: SystemBetType;
    stake: number;
    useBonusWallet: boolean;
    acceptOddsChanges: boolean;
  }) => {
    setPlacing(true);
    try {
      const res = await fetch("/api/adsgamon/bets/place", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          legs,
          mode: params.mode,
          systemType: params.systemType,
          stake: params.stake,
          useBonusWallet: params.useBonusWallet,
          acceptOddsChanges: params.acceptOddsChanges,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Bet placement rejected");
      notify("ok", `Ticket ${json.bet.ticketCode} placed! Max win ${formatNaira(json.bet.potentialPayout)}`);
      setLegs([]);
      setMobileSlipOpen(false);
      await fetchBootstrap();
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Failed to place bet");
    } finally {
      setPlacing(false);
    }
  };

  const handleGenerateBookingCode = async (mode: BetMode): Promise<BookingCodeRecord | null> => {
    try {
      const res = await fetch("/api/adsgamon/booking-codes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ legs, mode }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Unable to generate booking code");
      notify("ok", `Booking Code ${json.bookingCode.code} ready to share!`);
      return json.bookingCode;
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Booking code error");
      return null;
    }
  };

  const handleLoadBookingCode = async (code: string): Promise<boolean> => {
    try {
      const res = await fetch(`/api/adsgamon/booking-codes/${encodeURIComponent(code.trim().toUpperCase())}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Booking code not found");
      setLegs(json.bookingCode.legs || []);
      notify("ok", `Loaded ${json.bookingCode.legs.length} selections from ${json.bookingCode.code}`);
      return true;
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Invalid booking code");
      return false;
    }
  };

  const handleCashoutBet = async (betId: string, fraction: number) => {
    try {
      const res = await fetch(`/api/adsgamon/bets/${betId}/cashout`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ fraction }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Cashout failed");
      notify("ok", `Cashed out ${formatNaira(json.payout)} directly to Main Wallet!`);
      await fetchBootstrap();
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Cashout failed");
    }
  };

  const handleCommitEditTicket = async () => {
    if (!editingTicket) return;
    setPlacing(true);
    try {
      const res = await fetch(`/api/adsgamon/bets/${editingTicket.id}/edit`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ legs }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Edit ticket failed");
      notify("ok", `Updated ticket ${json.bet.ticketCode} (${json.bet.legs.length} legs)`);
      setEditingTicket(null);
      setLegs([]);
      await fetchBootstrap();
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Edit ticket failed");
    } finally {
      setPlacing(false);
    }
  };

  const handleSyncMatches = async () => {
    setSyncingMatches(true);
    try {
      const res = await fetch("/api/adsgamon/matches/sync", { method: "POST" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Odds sync failed");
      notify("ok", `Synced ${json.count} live & upcoming fixtures across ESPN + Odds feeds`);
      await fetchBootstrap();
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Sync failed");
    } finally {
      setSyncingMatches(false);
    }
  };

  if (loading || !data) {
    return (
      <div className="bg-[#0A1128] border border-yellow-400/30 rounded-2xl p-10 text-center space-y-3">
        <div className="w-10 h-10 border-4 border-yellow-400 border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-sm font-black text-yellow-400 tracking-wide">
          INITIALIZING ADSGAMON SPORTSBOOK ENGINE...
        </p>
      </div>
    );
  }

  return (
    <div
      className={
        fullScreen
          ? "fixed inset-0 z-50 bg-[#0A1128] text-white overflow-y-auto p-3 sm:p-5 pb-20 lg:pb-6"
          : "bg-[#0A1128] text-white rounded-2xl border border-yellow-400/30 p-3 sm:p-5 space-y-4 shadow-2xl pb-20 lg:pb-5"
      }
    >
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

      {/* TOP PLAYER HEADER BAR */}
      <div className="bg-gradient-to-r from-[#0F172A] via-[#1E3A8A] to-[#0F172A] border border-yellow-400/30 rounded-2xl p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-yellow-400 text-[#0A1128] flex items-center justify-center font-black text-lg shadow-lg shrink-0">
              <Trophy className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-black tracking-tight text-white">
                AdS<span className="text-yellow-400">GamOn</span> Sportsbook
              </h2>
              <p className="text-[11px] text-blue-200/80">
                Up to 500% Acca Bonus · Cut-1 Insurance · Cashout · Virtuals &amp; Instant Games
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setFullScreen((f) => !f)}
            className="lg:hidden p-2 rounded-lg bg-white/10 hover:bg-white/20 text-yellow-400"
            title={fullScreen ? "Exit Full-Screen Workspace" : "Open Full-Screen Workspace"}
          >
            {fullScreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>

        {/* WALLET + BONUS + LIVE TV + FULLSCREEN */}
        <div className="flex flex-wrap items-center gap-2">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="px-2.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-yellow-400" /> Back
            </button>
          )}

          <button
            type="button"
            onClick={() => setWalletModalOpen(true)}
            className="px-3 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-xs font-mono flex items-center gap-2 whitespace-nowrap shrink-0"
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
            onClick={() => setWalletModalOpen(true)}
            className="px-3 py-2 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Gift className="w-3.5 h-3.5" /> Bonus / Deposit
          </button>

          {onOpenMarketplace && (
            <button
              type="button"
              onClick={onOpenMarketplace}
              className="px-3 py-2 rounded-xl bg-indigo-600/80 hover:bg-indigo-500 text-white font-bold text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="w-3.5 h-3.5 text-yellow-400" /> Deals &amp; Sellers
            </button>
          )}

          <button
            type="button"
            onClick={onWatchLiveStream}
            className="px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Tv className="w-3.5 h-3.5" /> Live TV
          </button>

          <button
            type="button"
            onClick={() => setFullScreen((f) => !f)}
            className="hidden lg:flex p-2 rounded-xl bg-white/10 hover:bg-white/20 text-yellow-400 transition-colors"
            title={fullScreen ? "Exit Full-Screen Workspace" : "Open Full-Screen Workspace"}
          >
            {fullScreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* WELCOME & FEATURED BOOKING CODE QUICK BAR */}
      <div className="bg-[#0F172A] border border-white/10 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-yellow-400 shrink-0" />
          <span className="text-slate-200">
            Hot Booking Code:{" "}
            <button
              type="button"
              onClick={() => handleLoadBookingCode("ADG-8492X")}
              className="font-mono font-black text-yellow-400 underline hover:text-yellow-300"
            >
              ADG-8492X
            </button>{" "}
            (Tap to instant-load 3-leg Acca into BetSlip)
          </span>
        </div>
        <div className="flex items-center gap-3 font-mono text-[11px] text-slate-300 tabular-nums">
          <span>
            AdSCoins: <b className="text-blue-300">{data.wallet.adscoinPoints} PTS</b>
          </span>
          <span>
            Streak: <b className="text-yellow-400">{data.user.checkInStreak}d</b>
          </span>
        </div>
      </div>

      {/* PLAYER SPORTSBOOK + BETSLIP */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-8 xl:col-span-9 min-w-0">
          <SportsbookView
            vertical={vertical}
            onChangeVertical={setVertical}
            matches={data.matches}
            selectedLegs={legs}
            onToggleSelection={handleToggleSelection}
            onSyncMatches={handleSyncMatches}
            syncingMatches={syncingMatches}
            onWatchLiveStream={onWatchLiveStream}
            virtuals={data.virtuals}
            onPlayVirtualBet={async (matchId, pick, odds, stake) => {
              const res = await fetch("/api/adsgamon/virtuals/bet", {
                method: "POST",
                headers: authHeaders(),
                body: JSON.stringify({ matchId, pick, odds, stake }),
              });
              const json = await res.json();
              if (!res.ok) {
                notify("err", json.error || "Virtual bet failed");
                return;
              }
              notify(
                json.settled.won ? "ok" : "err",
                `Virtual FT ${json.settled.score}: ${json.settled.won ? `Won ${formatNaira(json.settled.payout)}` : "Better luck next round"}`
              );
              await fetchBootstrap();
            }}
            instantGamesHistory={data.instantGamesHistory}
            onPlayCrash={async (stake, autoCashout) => {
              const res = await fetch("/api/adsgamon/games/crash/play", {
                method: "POST",
                headers: authHeaders(),
                body: JSON.stringify({ stake, autoCashout }),
              });
              const json = await res.json();
              if (!res.ok) {
                notify("err", json.error || "Crash round failed");
                return null;
              }
              await fetchBootstrap();
              return { crashPoint: json.crashPoint, won: json.round.won, payout: json.round.payout };
            }}
            onPlaySpin={async (stake, pickColor) => {
              const res = await fetch("/api/adsgamon/games/spin/play", {
                method: "POST",
                headers: authHeaders(),
                body: JSON.stringify({ stake, pickColor }),
              });
              const json = await res.json();
              if (!res.ok) {
                notify("err", json.error || "Spin round failed");
                return null;
              }
              await fetchBootstrap();
              return json.round;
            }}
            onPlayPenalty={async (stake, zone) => {
              const res = await fetch("/api/adsgamon/games/penalty/play", {
                method: "POST",
                headers: authHeaders(),
                body: JSON.stringify({ stake, zone }),
              });
              const json = await res.json();
              if (!res.ok) {
                notify("err", json.error || "Penalty round failed");
                return null;
              }
              await fetchBootstrap();
              return json.round;
            }}
            jackpotPools={data.jackpotPools}
            jackpotEntries={data.jackpotEntries}
            onSubmitJackpot={async (poolId, picks) => {
              const res = await fetch("/api/adsgamon/jackpot/submit", {
                method: "POST",
                headers: authHeaders(),
                body: JSON.stringify({ poolId, picks }),
              });
              const json = await res.json();
              if (!res.ok) {
                notify("err", json.error || "Jackpot submission failed");
                return;
              }
              notify("ok", `Jackpot entry confirmed for ${json.pool.name}!`);
              await fetchBootstrap();
            }}
            bets={data.bets}
            transactions={data.transactions}
            onCashoutBet={handleCashoutBet}
            onRebetTicket={(ticket) => {
              setLegs(ticket.legs.map((l) => ({ ...l, status: "OPEN" })));
              setMobileSlipOpen(true);
              notify("ok", `Loaded ${ticket.legs.length} legs from ${ticket.ticketCode} into BetSlip`);
            }}
            onStartEditTicket={(ticket) => {
              setEditingTicket(ticket);
              setLegs(ticket.legs);
              setMobileSlipOpen(true);
              notify("ok", `Editing open ticket ${ticket.ticketCode}`);
            }}
          />
        </div>

        <div className="lg:col-span-4 xl:col-span-3">
          <BetSlipDrawer
            legs={legs}
            onRemoveLeg={(matchId, marketKey, selectionKey) =>
              setLegs((prev) =>
                prev.filter(
                  (l) => !(l.matchId === matchId && l.marketKey === marketKey && l.selectionKey === selectionKey)
                )
              )
            }
            onToggleBanker={(matchId, marketKey, selectionKey) =>
              setLegs((prev) =>
                prev.map((l) =>
                  l.matchId === matchId && l.marketKey === marketKey && l.selectionKey === selectionKey
                    ? { ...l, isBanker: !l.isBanker }
                    : l
                )
              )
            }
            onClearSlip={() => setLegs([])}
            onPlaceBet={handlePlaceBet}
            onGenerateBookingCode={handleGenerateBookingCode}
            onLoadBookingCode={handleLoadBookingCode}
            wallet={data.wallet}
            openBets={openBets}
            onCashoutBet={handleCashoutBet}
            editingTicket={editingTicket}
            onCancelEditTicket={() => {
              setEditingTicket(null);
              setLegs([]);
            }}
            onCommitEditTicket={handleCommitEditTicket}
            placing={placing}
            mobileDrawerOpen={mobileSlipOpen}
            setMobileDrawerOpen={setMobileSlipOpen}
          />
        </div>
      </div>

      {/* WALLET & 3 BONUS TRIGGERS MODAL */}
      <WalletBonusModal
        open={walletModalOpen}
        onClose={() => setWalletModalOpen(false)}
        wallet={data.wallet}
        transactions={data.transactions}
        coupons={data.coupons}
        referralCode={data.user.referralCode}
        checkInStreak={data.user.checkInStreak}
        kycRequiredNotice={kycWithdrawRequired}
        onOpenKycModal={onRequireKycPopup}
        onDeposit={async (amount, gateway, couponCode) => {
          const res = await fetch("/api/adsgamon/wallet/deposit", {
            method: "POST",
            headers: authHeaders(),
            body: JSON.stringify({ amount, gateway, couponCode }),
          });
          const json = await res.json();
          if (!res.ok) {
            notify("err", json.error || "Deposit failed");
            return;
          }
          notify(
            "ok",
            `Deposited ${formatNaira(amount)}${json.bonusGranted > 0 ? ` + ${formatNaira(json.bonusGranted)} Welcome Bonus!` : ""}`
          );
          await fetchBootstrap();
        }}
        onVerifyPayment={async (gateway, reference, amount, couponCode) => {
          const res = await fetch("/api/adsgamon/payments/verify", {
            method: "POST",
            headers: authHeaders(),
            body: JSON.stringify({ gateway, reference, amount, couponCode }),
          });
          const json = await res.json();
          if (!res.ok) {
            notify("err", json.error || "Gateway verification failed");
            return;
          }
          notify(
            "ok",
            json.duplicate
              ? "Gateway reference already credited earlier."
              : `${gateway} payment verified (${json.verifiedMode})!`
          );
          await fetchBootstrap();
        }}
        onWithdraw={async (amount, gateway, destination) => {
          setKycWithdrawRequired(false);
          const res = await fetch("/api/adsgamon/wallet/withdraw", {
            method: "POST",
            headers: authHeaders(),
            body: JSON.stringify({ amount, gateway, destination }),
          });
          const json = await res.json();
          if (!res.ok) {
            if (json.requiresKyc) {
              setKycWithdrawRequired(true);
            }
            notify("err", json.error || "Withdrawal failed");
            return;
          }
          notify("ok", `Withdrawal ${json.withdrawal.reference} submitted`);
          await fetchBootstrap();
        }}
        onActivateBonus={async (trigger, code) => {
          const res = await fetch("/api/adsgamon/wallet/activate-bonus", {
            method: "POST",
            headers: authHeaders(),
            body: JSON.stringify({ trigger, code }),
          });
          const json = await res.json();
          if (!res.ok) {
            notify("err", json.error || "Bonus activation failed");
            return;
          }
          notify("ok", json.message || "Bonus unlocked!");
          await fetchBootstrap();
        }}
        onDailyCheckIn={async () => {
          const res = await fetch("/api/adsgamon/loyalty/daily-checkin", {
            method: "POST",
            headers: authHeaders(),
          });
          const json = await res.json();
          if (!res.ok) {
            notify("err", json.error || "Daily check-in failed");
            return null;
          }
          notify("ok", `Daily Spin Won: ${json.prize.label}`);
          await fetchBootstrap();
          return json.prize;
        }}
        onRedeemCoins={async (coins, targetBucket) => {
          const res = await fetch("/api/adsgamon/loyalty/redeem", {
            method: "POST",
            headers: authHeaders(),
            body: JSON.stringify({ coins, targetBucket }),
          });
          const json = await res.json();
          if (!res.ok) {
            notify("err", json.error || "Redemption failed");
            return;
          }
          notify("ok", `Redeemed ${coins} AdSCoins for ${formatNaira(json.credited)}`);
          await fetchBootstrap();
        }}
      />

      {/* MOBILE STICKY BOTTOM NAVIGATION BAR */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-[#0A1128]/95 backdrop-blur-md border-t border-yellow-400/30 grid grid-cols-5 items-center px-1">
        <button
          type="button"
          onClick={() => setVertical("SPORTSBOOK")}
          className={`flex flex-col items-center justify-center text-[10px] font-bold ${
            vertical === "SPORTSBOOK" ? "text-yellow-400" : "text-slate-400"
          }`}
        >
          <Home className="w-4 h-4 mb-0.5" />
          Home
        </button>
        <button
          type="button"
          onClick={() => setVertical("INSTANT_GAMES")}
          className={`flex flex-col items-center justify-center text-[10px] font-bold ${
            vertical === "INSTANT_GAMES" ? "text-yellow-400" : "text-slate-400"
          }`}
        >
          <Flame className="w-4 h-4 mb-0.5" />
          Games
        </button>
        <button
          type="button"
          onClick={() => setMobileSlipOpen(true)}
          className="flex flex-col items-center justify-center text-[10px] font-black text-yellow-400 relative"
        >
          <QrCode className="w-4 h-4 mb-0.5" />
          Slip ({legs.length})
        </button>
        <button
          type="button"
          onClick={() => setVertical("MY_BETS")}
          className={`flex flex-col items-center justify-center text-[10px] font-bold ${
            vertical === "MY_BETS" ? "text-yellow-400" : "text-slate-400"
          }`}
        >
          <Ticket className="w-4 h-4 mb-0.5" />
          My Bets
        </button>
        <button
          type="button"
          onClick={() => setWalletModalOpen(true)}
          className="flex flex-col items-center justify-center text-[10px] font-bold text-emerald-400"
        >
          <Wallet className="w-4 h-4 mb-0.5" />
          Wallet
        </button>
      </div>
    </div>
  );
};
>>>>>>> c3386e64256e03312a6ac22b938bb3622183986c
