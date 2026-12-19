import React, { useEffect, useState } from "react";
import { X, ShieldCheck, FileCheck2, Sparkles, CheckCircle2, AlertCircle } from "lucide-react";

interface KycLoginPopupProps {
  open: boolean;
  onClose: () => void;
  userId?: string;
  userName: string;
  authToken?: string | null;
  onVerifiedOrSubmitted: (updatedUser: { kycStatus: string; subscriptionPlan?: string }) => void;
}

export const KycLoginPopup: React.FC<KycLoginPopupProps> = ({
  open,
  onClose,
  userId,
  userName,
  authToken,
  onVerifiedOrSubmitted,
}) => {
  const [mode, setMode] = useState<"DOCUMENTS" | "TOKEN_BUY">("DOCUMENTS");
  const [fullName, setFullName] = useState(userName || "");
  const [idType, setIdType] = useState<"NIN" | "PASSPORT" | "DRIVERS_LICENSE" | "BVN">("NIN");
  const [idNumber, setIdNumber] = useState("");
  const [dob, setDob] = useState("1995-05-15");
  const [country, setCountry] = useState("Nigeria");
  const [documentRef, setDocumentRef] = useState("");
  const [selfieRef, setSelfieRef] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  useEffect(() => {
    if (open) {
      setFeedback(null);
      if (userName) setFullName(userName);
    }
  }, [open, userName]);

  if (!open) return null;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
  };

  const handleSubmitDocs = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/adsgamon/kyc/submit", {
        method: "POST",
        headers,
        body: JSON.stringify({
          userId,
          fullName: fullName || userName,
          idType,
          idNumber,
          dob,
          country,
          documentRef: documentRef || `${idType}_UPLOAD.pdf`,
          selfieRef: selfieRef || "LIVE_SELFIE.jpg",
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "KYC submission failed");
      setFeedback({
        type: "ok",
        msg: "KYC documents submitted for Admin review! You can close this popup or upgrade instantly via Token.",
      });
      onVerifiedOrSubmitted({ kycStatus: "PENDING_REVIEW" });
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof Error ? err.message : "Failed to submit KYC" });
    } finally {
      setSubmitting(false);
    }
  };

  const handlePurchaseToken = async (packageId: "VERIFICATION_TOKEN" | "VIP_VERIFIED_PASS") => {
    setFeedback(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/adsgamon/kyc/purchase-verify", {
        method: "POST",
        headers,
        body: JSON.stringify({ userId, packageId, paymentMethod: "WALLET" }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Token purchase failed");
      setFeedback({
        type: "ok",
        msg: `Identity Verified! ${packageId === "VIP_VERIFIED_PASS" ? "VIP 4K & ₦10,000 Bonus unlocked." : "Instant Verification Token activated."}`,
      });
      onVerifiedOrSubmitted({
        kycStatus: "VERIFIED",
        subscriptionPlan: json.user?.subscriptionPlan,
      });
      setTimeout(onClose, 1400);
    } catch (err) {
      setFeedback({ type: "err", msg: err instanceof Error ? err.message : "Purchase failed" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      id="kyc-login-popup"
      className="fixed inset-0 z-[120] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="bg-[#0A1128] border border-yellow-400/40 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl">
        <div className="bg-gradient-to-r from-[#0F172A] via-[#1E3A8A] to-[#0F172A] px-5 py-4 border-b border-yellow-400/20 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-yellow-400 text-[#0A1128] flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black text-white">Complete Identity Verification</h3>
              <p className="text-[11px] text-blue-200/80">
                Verify once to unlock high withdrawals &amp; Marketplace Seller privileges
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white"
            aria-label="Close verification popup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setMode("DOCUMENTS")}
              className={`py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                mode === "DOCUMENTS"
                  ? "bg-yellow-400 text-[#0A1128]"
                  : "bg-[#0F172A] text-slate-300 border border-white/10"
              }`}
            >
              <FileCheck2 className="w-4 h-4" /> Real-Life ID Verification
            </button>
            <button
              type="button"
              onClick={() => setMode("TOKEN_BUY")}
              className={`py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                mode === "TOKEN_BUY"
                  ? "bg-yellow-400 text-[#0A1128]"
                  : "bg-[#0F172A] text-slate-300 border border-white/10"
              }`}
            >
              <Sparkles className="w-4 h-4" /> Instant Token / VIP Pass
            </button>
          </div>

          {feedback && (
            <div
              className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
                feedback.type === "ok"
                  ? "bg-emerald-950/60 border-emerald-400/50 text-emerald-200"
                  : "bg-red-950/60 border-red-400/50 text-red-200"
              }`}
            >
              {feedback.type === "ok" ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
              )}
              <span>{feedback.msg}</span>
            </div>
          )}

          {mode === "DOCUMENTS" ? (
            <form onSubmit={handleSubmitDocs} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-300 block mb-1">Full Legal Name</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full bg-[#0F172A] border border-white/15 rounded-xl px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-300 block mb-1">ID Document Type</label>
                  <select
                    value={idType}
                    onChange={(e) => setIdType(e.target.value as typeof idType)}
                    className="w-full bg-[#0F172A] border border-white/15 rounded-xl px-3 py-2 text-white"
                  >
                    <option value="NIN">National ID (NIN)</option>
                    <option value="PASSPORT">International Passport</option>
                    <option value="DRIVERS_LICENSE">Driver's License</option>
                    <option value="BVN">Bank Verification Number (BVN)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-1">
                  <label className="text-[11px] font-bold text-slate-300 block mb-1">ID / BVN Number</label>
                  <input
                    type="text"
                    required
                    value={idNumber}
                    onChange={(e) => setIdNumber(e.target.value)}
                    placeholder="e.g. 22481900211"
                    className="w-full bg-[#0F172A] border border-white/15 rounded-xl px-3 py-2 font-mono text-white"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-300 block mb-1">Date of Birth</label>
                  <input
                    type="date"
                    required
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                    className="w-full bg-[#0F172A] border border-white/15 rounded-xl px-3 py-2 font-mono text-white"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-300 block mb-1">Country</label>
                  <input
                    type="text"
                    required
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    className="w-full bg-[#0F172A] border border-white/15 rounded-xl px-3 py-2 text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-300 block mb-1">Document File Ref / Scan</label>
                  <input
                    type="text"
                    value={documentRef}
                    onChange={(e) => setDocumentRef(e.target.value)}
                    placeholder="passport-front.pdf"
                    className="w-full bg-[#0F172A] border border-white/15 rounded-xl px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-300 block mb-1">Liveness Selfie Ref</label>
                  <input
                    type="text"
                    value={selfieRef}
                    onChange={(e) => setSelfieRef(e.target.value)}
                    placeholder="selfie-capture.jpg"
                    className="w-full bg-[#0F172A] border border-white/15 rounded-xl px-3 py-2 text-white"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 font-bold"
                >
                  Remind Me Later
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#0A1128] font-black disabled:opacity-50"
                >
                  {submitting ? "Submitting..." : "Submit KYC Documents"}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-3">
              <div className="bg-[#0F172A] border border-yellow-400/30 rounded-xl p-4 flex items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-black text-white">Priority KYC Verification Token</h4>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Instant verified badge, fast withdrawals &amp; seller store eligibility.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handlePurchaseToken("VERIFICATION_TOKEN")}
                  className="px-4 py-2 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-xs whitespace-nowrap shrink-0"
                >
                  Pay ₦2,500
                </button>
              </div>

              <div className="bg-gradient-to-r from-blue-950 to-[#0F172A] border border-emerald-400/40 rounded-xl p-4 flex items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-black text-emerald-300">VIP Verified Pro Bundle + 4K Stream</h4>
                  <p className="text-[11px] text-slate-300 mt-0.5">
                    Instant KYC Verification + AdSLiveTv VIP 4K Pass + ₦10,000 Bonus Credit.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handlePurchaseToken("VIP_VERIFIED_PASS")}
                  className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#0A1128] font-black text-xs whitespace-nowrap shrink-0"
                >
                  Pay ₦15,000
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
