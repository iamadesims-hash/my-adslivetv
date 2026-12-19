import React, { useCallback, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import {
  AdSGamOnBootstrapPayload,
  AdSGamOnWallet,
  formatNaira,
} from "./types";
import { WalletBonusModal, WalletModalTab } from "./WalletBonusModal";
import { KycLoginPopup } from "../KycLoginPopup";

const EMPTY_WALLET: AdSGamOnWallet = {
  id: "wallet_guest",
  userId: "guest",
  currency: "NGN",
  mainBalance: 0,
  bonusBalance: 0,
  adscoinPoints: 0,
  rolloverTarget: 0,
  rolloverProgress: 0,
  welcomeBonusStatus: "INACTIVE",
  updatedAt: "",
};

export interface ConnectedWalletBonusModalProps {
  open: boolean;
  onClose: () => void;
  initialTab?: WalletModalTab;
  authToken?: string | null;
  bootstrapData?: AdSGamOnBootstrapPayload | null;
  preloadWallet?: boolean;
  onWalletDataChange?: (data: AdSGamOnBootstrapPayload) => void;
  onRefreshParent?: () => Promise<void> | void;
  onNotify?: (type: "ok" | "err", msg: string) => void;
  onOpenKycModal?: () => void;
  autoHandlePaystackCallback?: boolean;
  onPaystackCallbackDetected?: () => void;
  syncTrigger?: number;
}

export const ConnectedWalletBonusModal: React.FC<ConnectedWalletBonusModalProps> = ({
  open,
  onClose,
  initialTab = "DEPOSIT",
  authToken,
  bootstrapData = null,
  preloadWallet = false,
  onWalletDataChange,
  onRefreshParent,
  onNotify,
  onOpenKycModal,
  autoHandlePaystackCallback = false,
  onPaystackCallbackDetected,
  syncTrigger = 0,
}) => {
  const [internalData, setInternalData] = useState<AdSGamOnBootstrapPayload | null>(null);
  const [kycWithdrawRequired, setKycWithdrawRequired] = useState(false);
  const [internalKycOpen, setInternalKycOpen] = useState(false);
  const [toast, setToast] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const effectiveData = bootstrapData ?? internalData;

  const notify = useCallback(
    (type: "ok" | "err", msg: string) => {
      if (onNotify) {
        onNotify(type, msg);
        return;
      }
      setToast({ type, msg });
      setTimeout(() => {
        setToast((prev) => (prev?.msg === msg ? null : prev));
      }, 4500);
    },
    [onNotify]
  );

  const authHeaders = useCallback(
    () => ({
      "Content-Type": "application/json",
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    }),
    [authToken]
  );

  const refreshBootstrap = useCallback(async () => {
    try {
      const res = await fetch("/api/adsgamon/bootstrap", {
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
      });
      if (!res.ok) return;
      const json: AdSGamOnBootstrapPayload = await res.json();
      setInternalData(json);
      onWalletDataChange?.(json);
    } catch {
      // ignore transient refresh failure
    }
  }, [authToken, onWalletDataChange]);

  const syncAll = useCallback(async () => {
    await Promise.allSettled([
      bootstrapData ? Promise.resolve() : refreshBootstrap(),
      onRefreshParent ? Promise.resolve(onRefreshParent()) : Promise.resolve(),
    ]);
  }, [bootstrapData, refreshBootstrap, onRefreshParent]);

  useEffect(() => {
    if (bootstrapData) return;
    if (open || preloadWallet || syncTrigger > 0) {
      void refreshBootstrap();
    }
  }, [bootstrapData, open, preloadWallet, syncTrigger, refreshBootstrap]);

  useEffect(() => {
    if (effectiveData?.user?.kycStatus === "VERIFIED") {
      setKycWithdrawRequired(false);
    }
  }, [effectiveData?.user?.kycStatus]);

  useEffect(() => {
    if (!autoHandlePaystackCallback) return;
    const params = new URLSearchParams(window.location.search);
    const refParam = (
      params.get("paystack_ref") ||
      params.get("trxref") ||
      params.get("reference") ||
      ""
    ).trim();
    if (!refParam) return;

    onPaystackCallbackDetected?.();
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
          void syncAll();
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
  }, [
    autoHandlePaystackCallback,
    authHeaders,
    notify,
    onPaystackCallbackDetected,
    syncAll,
  ]);

  const handleOpenKyc = useCallback(() => {
    if (onOpenKycModal) {
      onOpenKycModal();
    } else {
      setInternalKycOpen(true);
    }
  }, [onOpenKycModal]);

  return (
    <>
      {!onNotify && toast && (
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

      <WalletBonusModal
        open={open}
        onClose={onClose}
        initialTab={initialTab}
        wallet={effectiveData?.wallet || EMPTY_WALLET}
        transactions={effectiveData?.transactions || []}
        depositRequests={effectiveData?.depositRequests || []}
        sandboxMode={Boolean(effectiveData?.riskConfig?.sandboxMode)}
        coupons={effectiveData?.coupons || []}
        referralCode={effectiveData?.user?.referralCode || "ADG-VIP"}
        checkInStreak={effectiveData?.user?.checkInStreak || 0}
        userEmail={effectiveData?.user?.email || "player@adsgamon.ng"}
        kycRequiredNotice={kycWithdrawRequired}
        kycStatus={effectiveData?.user?.kycStatus || "UNVERIFIED"}
        onOpenKycModal={handleOpenKyc}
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
          notify(
            "ok",
            `Paystack checkout initialized (${json.reference}). Complete payment on Paystack, then verify or await Admin approval.`
          );
          await syncAll();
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
            await syncAll();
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
          await syncAll();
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
              notify("err", json.error || "Withdrawals over ₦1,000 require KYC verification.");
              handleOpenKyc();
              return;
            }
            notify("err", json.error || "Withdrawal failed");
            return;
          }
          notify("ok", `Withdrawal ${json.withdrawal.reference} submitted`);
          await syncAll();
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
          await syncAll();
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
          await syncAll();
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
          await syncAll();
        }}
      />

      {!onOpenKycModal && (
        <KycLoginPopup
          open={internalKycOpen}
          onClose={() => setInternalKycOpen(false)}
          userId={effectiveData?.user?.id}
          userName={effectiveData?.user?.fullName || "AdSLiveTv Member"}
          authToken={authToken}
          onVerifiedOrSubmitted={(updated) => {
            if (updated.kycStatus === "VERIFIED") {
              setKycWithdrawRequired(false);
            }
            void syncAll();
          }}
        />
      )}
    </>
  );
};
