import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUp,
  ChevronDown,
  Crown,
  Dices,
  Fish,
  Flame,
  Gamepad2,
  Gift,
  Headphones,
  Home,
  LayoutGrid,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Star,
  Ticket,
  User,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { formatNaira } from "../components/adsgamon/types";
import { OriginalGameArt } from "../components/casino/OriginalGameArt";
import { SlotEngine } from "../components/casino/SlotEngine";
import {
  CasinoHubCategoryId,
  CasinoHubGamesResponse,
  CasinoJackpotState,
  CasinoSlotGame,
  CasinoTickerWinItem,
} from "../components/casino/types";
import { navigateToPath } from "../utils/navigation";

interface CasinoLobbyProps {
  authToken?: string | null;
  liveTablesSlot?: React.ReactNode;
  onOpenDeposit?: (gateway: "PAYSTACK" | "FLUTTERWAVE" | "CRYPTO") => void;
  onWalletUpdated?: () => Promise<void> | void;
  onNotify?: (type: "ok" | "err", msg: string) => void;
}

const CAT_ICONS: Record<CasinoHubCategoryId, React.FC<{ className?: string }>> = {
  ALL: LayoutGrid,
  HOT: Flame,
  SLOT: Sparkles,
  FISHING: Fish,
  MINI_GAMES: Gamepad2,
  LIVE: Dices,
  FAVORITES: Star,
};

export const CasinoLobby: React.FC<CasinoLobbyProps> = ({
  authToken,
  liveTablesSlot,
  onOpenDeposit,
  onWalletUpdated,
  onNotify,
}) => {
  const [data, setData] = useState<CasinoHubGamesResponse | null>(null);
  const [jackpot, setJackpot] = useState<CasinoJackpotState | null>(null);
  const [tickerWins, setTickerWins] = useState<CasinoTickerWinItem[]>([]);
  const [category, setCategory] = useState<CasinoHubCategoryId>("ALL");
  const [currency, setCurrency] = useState<"NGN" | "USD">("NGN");
  const [depositMenuOpen, setDepositMenuOpen] = useState(false);
  const [activeSlot, setActiveSlot] = useState<CasinoSlotGame | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [showTop, setShowTop] = useState(false);
  const [ageVerified, setAgeVerified] = useState(true);
  const [localToast, setLocalToast] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  // Agent / Shop Terminal Modal
  const [showAgentModal, setShowAgentModal] = useState(false);
  const [agentSummary, setAgentSummary] = useState<{
    referralCode: string;
    referralLink: string;
    commissionPct: number;
    totalTurnoverNgn: number;
    estCommissionNgn: number;
    recentVouchers: { id: string; maskedPin: string; amountNgn: number; status: string }[];
  } | null>(null);
  const [voucherAmount, setVoucherAmount] = useState(2000);
  const [issuedPin, setIssuedPin] = useState<string | null>(null);
  const [redeemPin, setRedeemPin] = useState("");

  // Promo modal
  const [showPromoModal, setShowPromoModal] = useState(false);

  const notify = useCallback(
    (type: "ok" | "err", msg: string) => {
      if (onNotify) onNotify(type, msg);
      else {
        setLocalToast({ type, msg });
        setTimeout(() => setLocalToast((p) => (p?.msg === msg ? null : p)), 4000);
      }
    },
    [onNotify]
  );

  const authHeaders = useMemo(
    () => ({
      "Content-Type": "application/json",
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    }),
    [authToken]
  );

  const fetchCatalog = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/casino/games", {
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
      });
      if (!res.ok) throw new Error("Failed to load AdSGamOn Casino catalog.");
      const json: CasinoHubGamesResponse = await res.json();
      setData(json);
      setJackpot(json.jackpot);
      setTickerWins(json.bigWinTicker || []);
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Load failed");
    } finally {
      setRefreshing(false);
    }
  }, [authToken, notify]);

  useEffect(() => {
    void fetchCatalog();
  }, [fetchCatalog]);

  // Real-time WebSocket subscription (/ws/casino-hub) for jackpot:update, ticker:win, game:status
  const wsRef = useRef<WebSocket | null>(null);
  useEffect(() => {
    let closed = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      if (closed) return;
      const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
      const ws = new WebSocket(`${proto}//${window.location.host}/ws/casino-hub`);
      wsRef.current = ws;

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (msg.event === "jackpot:update" && msg.data) {
            setJackpot((prev) => ({ ...(prev || msg.data), ...msg.data }));
          } else if (msg.event === "ticker:win" && msg.data) {
            setTickerWins((prev) => {
              if (prev.some((w) => w.id === msg.data.id)) return prev;
              return [msg.data, ...prev].slice(0, 15);
            });
          } else if (msg.event === "game:status" && msg.data) {
            setData((prev) =>
              prev
                ? {
                    ...prev,
                    games: prev.games.map((g) =>
                      g.internalId === msg.data.internalId
                        ? { ...g, ...msg.data }
                        : g
                    ),
                  }
                : prev
            );
          }
        } catch {
          // ignore malformed ws payload
        }
      };

      ws.onclose = () => {
        if (!closed) timer = setTimeout(connect, 2500);
      };
    };

    connect();
    return () => {
      closed = true;
      if (timer) clearTimeout(timer);
      try {
        wsRef.current?.close();
      } catch {
        // ignore
      }
    };
  }, []);

  useEffect(() => {
    const onScroll = () => setShowTop(window.scrollY > 360);
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const handleToggleFavorite = async (e: React.MouseEvent, gameId: string) => {
    e.stopPropagation();
    if (!authToken) {
      notify("err", "Sign in to save favorite games.");
      return;
    }
    try {
      const res = await fetch("/api/casino/favorites", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ gameInternalId: gameId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Unable to toggle favorite.");
      setData((prev) =>
        prev
          ? {
              ...prev,
              games: prev.games.map((g) =>
                g.internalId === gameId ? { ...g, isFavorite: json.favorited } : g
              ),
            }
          : prev
      );
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Favorite toggle failed.");
    }
  };

  const openAgentTerminal = async () => {
    setShowAgentModal(true);
    setIssuedPin(null);
    if (!authToken) return;
    try {
      const res = await fetch("/api/casino/agent/summary", { headers: authHeaders });
      if (res.ok) setAgentSummary(await res.json());
    } catch {
      // ignore
    }
  };

  const handleCreateVoucher = async () => {
    if (!authToken) {
      notify("err", "Sign in to issue Shop Cashier vouchers.");
      return;
    }
    try {
      const res = await fetch("/api/casino/agent/voucher", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ amountNgn: voucherAmount }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Unable to generate voucher.");
      setIssuedPin(json.pinCode);
      notify("ok", `Voucher ${json.voucher.maskedPin} generated.`);
      void openAgentTerminal();
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Voucher error.");
    }
  };

  const handleRedeemVoucher = async () => {
    if (!authToken) {
      notify("err", "Sign in to redeem vouchers.");
      return;
    }
    try {
      const res = await fetch("/api/casino/agent/voucher/redeem", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ pinCode: redeemPin }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Invalid PIN.");
      setRedeemPin("");
      notify("ok", `Redeemed ${formatNaira(json.amountNgn)} into your wallet!`);
      await fetchCatalog();
      if (onWalletUpdated) await onWalletUpdated();
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Redeem failed.");
    }
  };

  const filteredGames = useMemo(() => {
    if (!data) return [];
    if (category === "LIVE") return [];
    return data.games.filter((g) => {
      if (category === "ALL") return true;
      if (category === "HOT") return g.isHot;
      if (category === "FAVORITES") return g.isFavorite;
      return g.categories.includes(category);
    });
  }, [data, category]);

  const walletMainNgn = Number(data?.wallet?.mainBalance || 0);
  const formattedWallet =
    currency === "NGN"
      ? formatNaira(walletMainNgn)
      : `$${(walletMainNgn / 1550).toLocaleString(undefined, {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })}`;

  const marqueeCombined = useMemo(() => {
    const winsText = tickerWins
      .slice(0, 6)
      .map((w) => `BIG WIN: ${w.playerName} won ${formatNaira(w.payout)} (${w.multiplier}x) on ${w.gameTitle}`)
      .join("   •   ");
    return [data?.marqueeText || "", winsText].filter(Boolean).join("   •   ");
  }, [data?.marqueeText, tickerWins]);

  return (
    <div className="min-h-screen bg-[#070D1F] text-slate-100 pb-20 md:pb-8 rounded-2xl border border-yellow-400/15 overflow-hidden">
      {localToast && (
        <div
          className={`fixed top-4 right-4 z-[110] px-4 py-2.5 rounded-xl text-xs font-bold shadow-2xl border ${
            localToast.type === "ok"
              ? "bg-emerald-950 border-emerald-400 text-emerald-200"
              : "bg-red-950 border-red-400 text-red-200"
          }`}
        >
          {localToast.msg}
        </div>
      )}

      {/* TOP HEADER BAR */}
      <header className="bg-[#0B132B] border-b border-yellow-400/25 px-3 sm:px-5 h-16 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-yellow-400 to-amber-500 text-[#0A1128] flex items-center justify-center shadow shrink-0">
            <Crown className="w-5 h-5" />
          </div>
          <span className="text-base sm:text-lg font-black tracking-tight text-white truncate">
            AdS<span className="text-yellow-400">GamOn</span> Casino
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Wallet Pill + Currency Toggle + Manual Refresh */}
          <div className="flex items-center bg-[#070D1F] border border-yellow-400/35 rounded-full pl-2.5 pr-1 py-1 gap-1.5">
            <button
              type="button"
              onClick={() => setCurrency((c) => (c === "NGN" ? "USD" : "NGN"))}
              className="text-[10px] font-black text-yellow-400 px-1.5 py-0.5 rounded bg-yellow-400/10 cursor-pointer"
              title="Switch NGN / USD display"
            >
              {currency}
            </button>
            <span className="text-xs font-mono font-black text-white tabular-nums">
              {formattedWallet}
            </span>
            <button
              type="button"
              onClick={() => {
                void fetchCatalog();
                if (onWalletUpdated) void onWalletUpdated();
              }}
              className="p-1 rounded-full hover:bg-white/10 text-yellow-400 cursor-pointer"
              title="Refresh balance"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
            </button>
          </div>

          {/* Blue Deposit Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setDepositMenuOpen((o) => !o)}
              className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-black flex items-center gap-1 shadow cursor-pointer"
            >
              Deposit <ChevronDown className="w-3.5 h-3.5" />
            </button>
            {depositMenuOpen && (
              <div className="absolute right-0 mt-2 w-44 rounded-xl bg-[#0B132B] border border-blue-400/40 shadow-2xl p-1.5 z-40 space-y-1">
                {(["PAYSTACK", "FLUTTERWAVE", "CRYPTO"] as const).map((gw) => (
                  <button
                    key={gw}
                    type="button"
                    onClick={() => {
                      setDepositMenuOpen(false);
                      if (onOpenDeposit) onOpenDeposit(gw);
                      else notify("ok", `Open main wallet to deposit via ${gw}.`);
                    }}
                    className="w-full text-left px-3 py-2 rounded-lg text-xs font-bold text-slate-200 hover:bg-blue-600/30 hover:text-white cursor-pointer"
                  >
                    {gw === "PAYSTACK"
                      ? "Paystack (NGN)"
                      : gw === "FLUTTERWAVE"
                        ? "Flutterwave"
                        : "Crypto (USDT/BTC)"}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* LIVE MARQUEE TICKER */}
      <div className="bg-[#0E1938] border-b border-white/10 px-4 py-2 overflow-hidden whitespace-nowrap">
        <div className="inline-flex animate-[marquee_38s_linear_infinite] text-[11px] font-semibold text-yellow-300">
          <span className="pr-12">{marqueeCombined}</span>
          <span className="pr-12" aria-hidden="true">{marqueeCombined}</span>
        </div>
        <style>{`@keyframes marquee { 0% { transform: translateX(0%); } 100% { transform: translateX(-50%); } }`}</style>
      </div>

      <div className="max-w-[1440px] mx-auto px-3 sm:px-5 pt-4 space-y-5">
        {/* PROGRESSIVE JACKPOT BANNER */}
        <section className="relative rounded-3xl p-5 sm:p-7 border-2 border-yellow-400 bg-gradient-to-r from-[#172554] via-[#0B132B] to-[#3B0764] shadow-[0_0_40px_rgba(250,204,21,0.2)] overflow-hidden">
          <div className="relative z-10 flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left">
            <div>
              <p className="text-xs font-black uppercase tracking-[0.2em] text-yellow-400 flex items-center justify-center sm:justify-start gap-1.5">
                <Sparkles className="w-4 h-4" /> Global Progressive Jackpot
              </p>
              <p className="text-3xl sm:text-5xl font-black text-transparent bg-clip-text bg-gradient-to-b from-yellow-200 via-yellow-400 to-amber-500 font-mono tracking-tight tabular-nums mt-1">
                {jackpot
                  ? `${Number(jackpot.currentAmount).toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })} NGN`
                  : "9,152,905,397.00 NGN"}
              </p>
              {jackpot?.lastWinnerName && (
                <p className="text-[11px] text-slate-300 mt-1.5">
                  Last Jackpot Winner:{" "}
                  <strong className="text-emerald-400">{jackpot.lastWinnerName}</strong> ·{" "}
                  {formatNaira(jackpot.lastWinnerAmount)}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void openAgentTerminal()}
                className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
              >
                <Ticket className="w-4 h-4 text-yellow-400" />
                Agent &amp; Shop Terminal
              </button>
              <button
                type="button"
                onClick={() => navigateToPath("/casino-admin")}
                className="px-4 py-2.5 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] text-xs font-black flex items-center gap-1.5 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                Admin Control
              </button>
            </div>
          </div>
        </section>

        {/* CATEGORY FILTER TABS */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {(
            [
              { id: "ALL", label: "All" },
              { id: "HOT", label: "Hot" },
              { id: "SLOT", label: "Slot" },
              { id: "FISHING", label: "Fishing" },
              { id: "MINI_GAMES", label: "Mini Games" },
              { id: "LIVE", label: "Live" },
              { id: "FAVORITES", label: "Favorites" },
            ] as { id: CasinoHubCategoryId; label: string }[]
          ).map((cat) => {
            const Icon = CAT_ICONS[cat.id];
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategory(cat.id)}
                className={`px-4 py-2.5 rounded-xl text-xs font-black flex items-center gap-1.5 whitespace-nowrap shrink-0 border cursor-pointer transition-all ${
                  active
                    ? "bg-gradient-to-r from-yellow-400 to-amber-500 text-[#0A1128] border-yellow-300 shadow"
                    : "bg-[#0B132B] text-slate-300 border-white/10 hover:border-yellow-400/40"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {cat.label}
              </button>
            );
          })}
        </div>

        {/* 12 PROVABLY FAIR SLOT GAMES GRID */}
        {category !== "LIVE" && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
                <Flame className="w-5 h-5 text-yellow-400" />
                {category === "ALL"
                  ? "AdSGamOn Originals (12 Provably Fair Slots)"
                  : `${category.replace("_", " ")} Games (${filteredGames.length})`}
              </h2>
              <span className="text-[11px] font-semibold text-emerald-400">
                HMAC-SHA256 Verified · {data?.globalBrandMode === "LICENSED_RGS" ? "Licensed RGS" : "Original Mode"}
              </span>
            </div>

            {filteredGames.length === 0 ? (
              <div className="bg-[#0B132B] border border-white/10 rounded-2xl p-10 text-center text-xs text-slate-400">
                No games in this category yet. Tap the star icon on any game to save it to Favorites.
              </div>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2.5 sm:gap-3.5">
                {filteredGames.map((game) => (
                  <div
                    key={game.internalId}
                    onClick={() => {
                      if (!game.isActive) {
                        notify("err", `${game.displayTitle} is temporarily paused.`);
                        return;
                      }
                      setActiveSlot(game);
                    }}
                    className={`group relative rounded-2xl overflow-hidden border bg-[#0B132B] cursor-pointer transition-transform hover:-translate-y-1 shadow-lg ${
                      game.isActive
                        ? "border-yellow-400/30 hover:border-yellow-400"
                        : "border-white/10 opacity-55"
                    }`}
                  >
                    <div className="aspect-[10/11] relative">
                      <OriginalGameArt
                        gameId={game.internalId}
                        title={game.displayTitle}
                        primaryColor={game.theme.primary}
                        secondaryColor={game.theme.secondary}
                        surfaceColor={game.theme.surface}
                      />

                      {/* Provider Badge (Trademark-Safe ADS / RGS) */}
                      <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-blue-700/90 border border-blue-400/40 text-[9px] font-black text-white uppercase tracking-wider">
                        {game.providerBadge}
                      </span>

                      {/* HOT Flame + Favorite Star */}
                      <div className="absolute top-1.5 right-1.5 flex items-center gap-1">
                        {game.isHot && (
                          <span className="p-1 rounded bg-red-600/95 text-yellow-300" title="Hot Game">
                            <Flame className="w-3 h-3 fill-current" />
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={(e) => void handleToggleFavorite(e, game.internalId)}
                          className={`p-1 rounded cursor-pointer ${
                            game.isFavorite
                              ? "bg-yellow-400 text-[#0A1128]"
                              : "bg-black/50 text-slate-300 hover:text-yellow-300"
                          }`}
                          title="Favorite"
                        >
                          <Star className={`w-3 h-3 ${game.isFavorite ? "fill-current" : ""}`} />
                        </button>
                      </div>

                      {/* Title Overlay */}
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/70 to-transparent p-2 pt-6">
                        <p className="text-[11px] sm:text-xs font-black text-white truncate">
                          {game.displayTitle}
                        </p>
                        <div className="flex items-center justify-between text-[9px] text-slate-300 mt-0.5 tabular-nums">
                          <span className="text-yellow-400 font-bold">RTP {game.rtpPct}%</span>
                          <span className="flex items-center gap-0.5">
                            <Users className="w-2.5 h-2.5" /> {game.livePlayers}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* LIVE MULTIPLAYER TABLES (THE 7 KEPT FLAGSHIP GAMES) */}
        {(category === "ALL" || category === "LIVE") && liveTablesSlot && (
          <section className="space-y-3 pt-2">
            <h2 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
              <Dices className="w-5 h-5 text-sky-400" />
              Live Tables, Crash &amp; Instant Mini-Games (7)
            </h2>
            {liveTablesSlot}
          </section>
        )}

        {/* COMPLIANCE & RESPONSIBLE GAMING FOOTER */}
        <footer className="bg-[#0B132B] border border-white/10 rounded-2xl p-4 sm:p-5 text-[11px] text-slate-400 space-y-2 mt-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-black text-yellow-400">
              18+ Responsible Gaming · AdSGamOn Originals
            </span>
            <button
              type="button"
              onClick={() => setAgeVerified((v) => !v)}
              className="text-slate-300 hover:text-white underline cursor-pointer"
            >
              {ageVerified ? "Self-Exclusion & Limits Info" : "Confirm 18+"}
            </button>
          </div>
          <p className="leading-relaxed">
            All 12 in-house slot editions use server-authoritative HMAC-SHA256 provably fair RNG with independent seed verification and original procedural artwork. Play responsibly—wager only what you can afford to lose. Notice: engineering compliance tools support operational controls; consult a licensed gaming attorney for jurisdictional deployment terms.
          </p>
        </footer>
      </div>

      {/* FLOATING TOP BUTTON */}
      {showTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          className="fixed bottom-20 md:bottom-6 right-4 z-40 w-10 h-10 rounded-full bg-yellow-400 text-[#0A1128] font-black shadow-xl flex items-center justify-center cursor-pointer"
          title="Scroll to top"
        >
          <ArrowUp className="w-5 h-5" />
        </button>
      )}

      {/* PERSISTENT MOBILE BOTTOM NAV */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-50 bg-[#0B132B]/95 backdrop-blur-md border-t border-yellow-400/25 grid grid-cols-5 py-2 text-[10px] font-bold">
        <button
          type="button"
          onClick={() => setCategory("ALL")}
          className="flex flex-col items-center gap-0.5 text-yellow-400 cursor-pointer"
        >
          <Home className="w-4 h-4" /> Home
        </button>
        <button
          type="button"
          onClick={() => setShowPromoModal(true)}
          className="flex flex-col items-center gap-0.5 text-slate-300 relative cursor-pointer"
        >
          <Gift className="w-4 h-4" /> Promo
          <span className="absolute -top-1 right-4 px-1 rounded-full bg-red-600 text-white text-[8px]">2</span>
        </button>
        <button
          type="button"
          onClick={() => void openAgentTerminal()}
          className="flex flex-col items-center gap-0.5 text-slate-300 cursor-pointer"
        >
          <Users className="w-4 h-4" /> Invite
        </button>
        <button
          type="button"
          onClick={() => notify("ok", "Live Support & Telegram Concierge available 24/7.")}
          className="flex flex-col items-center gap-0.5 text-slate-300 cursor-pointer"
        >
          <MessageCircle className="w-4 h-4" /> Support
        </button>
        <button
          type="button"
          onClick={() => (onOpenDeposit ? onOpenDeposit("PAYSTACK") : undefined)}
          className="flex flex-col items-center gap-0.5 text-slate-300 cursor-pointer"
        >
          <User className="w-4 h-4" /> Profile
        </button>
      </nav>

      {/* ACTIVE SLOT ENGINE OVERLAY */}
      {activeSlot && (
        <SlotEngine
          game={activeSlot}
          authToken={authToken}
          walletBalance={walletMainNgn}
          initialProvablyFair={data?.provablyFair || null}
          onWalletUpdated={async () => {
            await fetchCatalog();
            if (onWalletUpdated) await onWalletUpdated();
          }}
          onClose={() => setActiveSlot(null)}
          onNotify={notify}
        />
      )}

      {/* AGENT REFERRAL & SHOP CASHIER MODAL */}
      {showAgentModal && (
        <div className="fixed inset-0 z-[100] bg-black/75 flex items-center justify-center p-4">
          <div className="bg-[#0B132B] border border-yellow-400/35 rounded-2xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="text-base font-black text-white flex items-center gap-2">
                <Ticket className="w-4 h-4 text-yellow-400" /> Agent &amp; Shop Terminal
              </h3>
              <button type="button" onClick={() => setShowAgentModal(false)} className="text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            {agentSummary ? (
              <div className="space-y-2 text-xs">
                <p className="text-slate-300">
                  Referral Code: <strong className="text-yellow-400">{agentSummary.referralCode}</strong> (
                  {agentSummary.commissionPct}% turnover commission)
                </p>
                <div className="p-2.5 rounded-lg bg-[#070D1F] border border-white/10 font-mono text-[11px] text-emerald-300 break-all">
                  {agentSummary.referralLink}
                </div>
                <p className="text-slate-400 tabular-nums">
                  Casino Turnover: {formatNaira(agentSummary.totalTurnoverNgn)} · Est. Commission:{" "}
                  <strong className="text-emerald-400">{formatNaira(agentSummary.estCommissionNgn)}</strong>
                </p>
              </div>
            ) : (
              <p className="text-xs text-slate-400">Sign in to view your referral link and issue shop vouchers.</p>
            )}

            <div className="pt-3 border-t border-white/10 space-y-2">
              <p className="text-xs font-bold text-white">Generate Cash-In Voucher PIN</p>
              <div className="flex gap-2">
                <input
                  type="number"
                  min={100}
                  value={voucherAmount}
                  onChange={(e) => setVoucherAmount(Number(e.target.value))}
                  className="flex-1 px-3 py-2 rounded-lg bg-[#070D1F] border border-white/10 text-xs text-white tabular-nums"
                />
                <button
                  type="button"
                  onClick={() => void handleCreateVoucher()}
                  className="px-4 py-2 rounded-lg bg-yellow-400 text-[#0A1128] text-xs font-black cursor-pointer"
                >
                  Issue PIN
                </button>
              </div>
              {issuedPin && (
                <p className="text-xs font-mono text-emerald-400 bg-emerald-950/60 p-2 rounded-lg border border-emerald-400/30">
                  Issued PIN (save now): <strong>{issuedPin}</strong>
                </p>
              )}
            </div>

            <div className="pt-3 border-t border-white/10 space-y-2">
              <p className="text-xs font-bold text-white">Redeem Voucher PIN</p>
              <div className="flex gap-2">
                <input
                  value={redeemPin}
                  onChange={(e) => setRedeemPin(e.target.value)}
                  placeholder="ADS-XXXX-XXXX"
                  className="flex-1 px-3 py-2 rounded-lg bg-[#070D1F] border border-white/10 text-xs font-mono text-white"
                />
                <button
                  type="button"
                  onClick={() => void handleRedeemVoucher()}
                  className="px-4 py-2 rounded-lg bg-emerald-500 text-[#0A1128] text-xs font-black cursor-pointer"
                >
                  Redeem
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PROMO MODAL */}
      {showPromoModal && data?.promoBanner && (
        <div className="fixed inset-0 z-[100] bg-black/75 flex items-center justify-center p-4">
          <div className="bg-[#0B132B] border border-yellow-400/40 rounded-2xl max-w-md w-full p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-yellow-400 flex items-center gap-2">
                <Gift className="w-4 h-4" /> {data.promoBanner.title}
              </h3>
              <button type="button" onClick={() => setShowPromoModal(false)} className="text-slate-400 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">{data.promoBanner.subtitle}</p>
            <button
              type="button"
              onClick={() => {
                setShowPromoModal(false);
                if (onOpenDeposit) onOpenDeposit("PAYSTACK");
              }}
              className="w-full py-2.5 rounded-xl bg-yellow-400 text-[#0A1128] text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Wallet className="w-4 h-4" /> {data.promoBanner.ctaLabel || "Deposit Now"}
            </button>
          </div>
        </div>
      )}

      {/* Hidden unused icon guard kept tidy */}
      <Headphones className="hidden" />
    </div>
  );
};
