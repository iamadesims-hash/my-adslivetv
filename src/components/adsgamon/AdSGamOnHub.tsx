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

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const refParam = (params.get("paystack_ref") || params.get("trxref") || params.get("reference") || "").trim();
    if (!refParam) return;

    setWalletModalOpen(true);
    let active = true;
    fetch("/api/adsgamon/payments/verify", {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify({ gateway: "PAYSTACK", reference: refParam }),
    })
      .then((r) => r.json().then((j) => ({ ok: r.ok, j })))
      .then(({ ok, j }) => {
        if (!active) return;
        if (ok) {
          notify(
            "ok",
            j.pendingAdminApproval
              ? `Paystack payment (${refParam}) confirmed! Queued for Admin acceptance.`
              : `Paystack payment (${refParam}) verified!`
          );
          fetchBootstrap();
        } else {
          notify("err", j.error || `Paystack checkout (${refParam}) is not completed yet.`);
        }
      })
      .catch(() => {})
      .finally(() => {
        const nextUrl = new URL(window.location.href);
        nextUrl.searchParams.delete("paystack_ref");
        nextUrl.searchParams.delete("trxref");
        nextUrl.searchParams.delete("reference");
        window.history.replaceState({}, "", `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`);
      });

    return () => {
      active = false;
    };
  }, [authHeaders, fetchBootstrap, notify]);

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
            authToken={authToken}
            onWalletUpdated={fetchBootstrap}
            onNotify={notify}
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
            providersStatus={data.providersStatus}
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
        depositRequests={data.depositRequests || []}
        sandboxMode={Boolean(data.riskConfig?.sandboxMode)}
        coupons={data.coupons}
        referralCode={data.user.referralCode}
        checkInStreak={data.user.checkInStreak}
        userEmail={data.user.email}
        kycRequiredNotice={kycWithdrawRequired}
        onOpenKycModal={onRequireKycPopup}
        onDeposit={async (amount, gateway, couponCode, reference) => {
          const res = await fetch("/api/adsgamon/wallet/deposit", {
            method: "POST",
            headers: authHeaders(),
            body: JSON.stringify({ amount, gateway, couponCode, reference }),
          });
          const json = await res.json();
          if (!res.ok) {
            notify("err", json.error || "Deposit failed");
            return { ok: false, error: json.error || "Deposit failed" };
          }
          if (json.pendingAdminApproval) {
            notify(
              "ok",
              json.message ||
                `Main Wallet funding (${json.depositRequest?.reference || ""}) queued for Admin acceptance!`
            );
          } else {
            notify(
              "ok",
              `Deposited ${formatNaira(amount)}${json.bonusGranted > 0 ? ` + ${formatNaira(json.bonusGranted)} Welcome Bonus!` : ""}`
            );
          }
          await fetchBootstrap();
          return { ok: true, pendingAdminApproval: Boolean(json.pendingAdminApproval), depositRequest: json.depositRequest };
        }}
        onInitializePaystack={async (amount, email, couponCode) => {
          const res = await fetch("/api/adsgamon/payments/paystack/initialize", {
            method: "POST",
            headers: authHeaders(),
            body: JSON.stringify({ amount, email, couponCode }),
          });
          const json = await res.json();
          if (!res.ok) {
            notify("err", json.error || "Failed to initialize Paystack checkout");
            return null;
          }
          notify("ok", `Paystack checkout initialized (${json.reference}). Complete checkout then click Fund Main Wallet.`);
          await fetchBootstrap();
          return json;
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
            await fetchBootstrap();
            return {
              ok: false,
              paystackDetails: json.paystackDetails || null,
              message: json.error || "Gateway verification failed",
            };
          }
          notify(
            "ok",
            json.duplicate
              ? "Gateway reference already approved and credited."
              : json.pendingAdminApproval
                ? `${gateway} payment confirmed (${json.verifiedMode}) — awaiting Admin acceptance!`
                : `${gateway} payment verified (${json.verifiedMode})!`
          );
          await fetchBootstrap();
          return {
            ok: true,
            paystackDetails: json.paystackDetails || null,
            message: json.duplicate
              ? "Reference already credited — live Paystack details loaded."
              : json.pendingAdminApproval
                ? "Payment confirmed — awaiting Admin acceptance."
                : `Verified via ${json.verifiedMode}`,
          };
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
