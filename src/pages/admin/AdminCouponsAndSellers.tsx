import React, { useState } from "react";
import {
  Briefcase,
  CheckCircle2,
  XCircle,
  Lock,
  Unlock,
  Tag,
  Ticket,
  Trophy,
  Plus,
} from "lucide-react";
import {
  AdSGamOnCoupon,
  AgencyRequest,
  DealOrder,
  LeaderboardEntry,
  SealedDeal,
  formatNaira,
} from "../../components/adsgamon/types";

interface AdminCouponsAndSellersProps {
  agencyRequests: AgencyRequest[];
  sealedDeals: SealedDeal[];
  dealOrders: DealOrder[];
  coupons: AdSGamOnCoupon[];
  leaderboard: LeaderboardEntry[];
  onDecideSeller: (id: string, decision: "APPROVE" | "REJECT") => Promise<void>;
  onManageDeal: (payload: {
    dealId?: string;
    action?: "CREATE" | "TOGGLE_SEAL" | "TOGGLE_APPROVE";
    title?: string;
    description?: string;
    category?: string;
    priceNgn?: number;
    discountPercent?: number;
    couponCode?: string;
    totalSlots?: number;
  }) => Promise<void>;
  onManageCoupon: (payload: {
    code: string;
    discountType: string;
    value: number;
    rolloverMult: number;
    sealToggle?: boolean;
  }) => Promise<void>;
}

export const AdminCouponsAndSellers: React.FC<AdminCouponsAndSellersProps> = ({
  agencyRequests,
  sealedDeals,
  dealOrders,
  coupons,
  leaderboard,
  onDecideSeller,
  onManageDeal,
  onManageCoupon,
}) => {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("SEALED_COUPON");
  const [priceNgn, setPriceNgn] = useState("3500");
  const [discountPercent, setDiscountPercent] = useState("25");
  const [dealCouponCode, setDealCouponCode] = useState("VIPMATCH25");
  const [totalSlots, setTotalSlots] = useState("150");

  const [newCouponCode, setNewCouponCode] = useState("");
  const [newCouponValue, setNewCouponValue] = useState("3000");
  const [creatingDeal, setCreatingDeal] = useState(false);

  const handleCreateDeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setCreatingDeal(true);
    try {
      await onManageDeal({
        action: "CREATE",
        title: title.trim(),
        description: description.trim(),
        category,
        priceNgn: Number(priceNgn || 2500),
        discountPercent: Number(discountPercent || 0),
        couponCode: dealCouponCode.trim().toUpperCase(),
        totalSlots: Number(totalSlots || 100),
      });
      setTitle("");
      setDescription("");
    } finally {
      setCreatingDeal(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* ROW 1: RELEASE NEW COUPON DEAL + MANAGE SEALED DEALS */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <form
          onSubmit={handleCreateDeal}
          className="lg:col-span-5 bg-[#0F172A] border border-yellow-400/30 rounded-2xl p-5 space-y-3"
        >
          <h3 className="text-sm font-black text-yellow-400 flex items-center gap-2">
            <Plus className="w-4 h-4" /> Release New Marketplace Deal / Voucher
          </h3>

          <div className="text-xs">
            <label className="text-[11px] text-slate-300 font-bold block mb-1">Deal Headline</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Weekend Premier League 50% Boost Pack"
              className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-2.5 py-2 text-white"
              >
                <option value="SEALED_COUPON">SEALED_COUPON</option>
                <option value="VERIFICATION_TOKEN">VERIFICATION_TOKEN</option>
                <option value="VIP_PASS">VIP_PASS</option>
                <option value="TIPSTER_PACK">TIPSTER_PACK</option>
              </select>
            </div>
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">Released Code</label>
              <input
                type="text"
                value={dealCouponCode}
                onChange={(e) => setDealCouponCode(e.target.value.toUpperCase())}
                className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-2.5 py-2 font-mono text-yellow-300"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-xs">
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">Price (NGN)</label>
              <input
                type="number"
                value={priceNgn}
                onChange={(e) => setPriceNgn(e.target.value)}
                className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-2.5 py-2 font-mono text-white"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">Discount %</label>
              <input
                type="number"
                value={discountPercent}
                onChange={(e) => setDiscountPercent(e.target.value)}
                className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-2.5 py-2 font-mono text-white"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">Slots</label>
              <input
                type="number"
                value={totalSlots}
                onChange={(e) => setTotalSlots(e.target.value)}
                className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-2.5 py-2 font-mono text-white"
              />
            </div>
          </div>

          <div className="text-xs">
            <label className="text-[11px] text-slate-400 block mb-1">Description</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Explain what buyer receives upon release..."
              className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-3 py-2 text-white"
            />
          </div>

          <button
            type="submit"
            disabled={creatingDeal}
            className="w-full py-2.5 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-xs"
          >
            {creatingDeal ? "Releasing..." : "Release Deal to Marketplace"}
          </button>
        </form>

        {/* SEAL / APPROVE / RELEASE DEALS CONTROL */}
        <div className="lg:col-span-7 bg-[#0F172A] border border-white/10 rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-black text-white flex items-center gap-2">
            <Tag className="w-4 h-4 text-emerald-400" />
            Coupon Deals Releasing, Sealing &amp; Approval Desk ({sealedDeals.length})
          </h3>
          <div className="space-y-2 max-h-[380px] overflow-y-auto">
            {sealedDeals.map((deal) => (
              <div
                key={deal.id}
                className="bg-[#0A1128] border border-white/10 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-white truncate">{deal.title}</span>
                    <span className="px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-300 font-mono text-[10px]">
                      {deal.couponCode}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 font-mono tabular-nums mt-0.5">
                    {formatNaira(deal.priceNgn)} · Sold {deal.soldCount}/{deal.totalSlots} · {deal.sellerName}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onManageDeal({ dealId: deal.id, action: "TOGGLE_APPROVE" })}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold ${
                      deal.approved
                        ? "bg-emerald-500/20 text-emerald-300"
                        : "bg-slate-700 text-slate-300"
                    }`}
                  >
                    {deal.approved ? "Approved" : "Hidden"}
                  </button>
                  <button
                    type="button"
                    onClick={() => onManageDeal({ dealId: deal.id, action: "TOGGLE_SEAL" })}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 ${
                      deal.sealed
                        ? "bg-red-500/20 text-red-300"
                        : "bg-yellow-400/20 text-yellow-300"
                    }`}
                  >
                    {deal.sealed ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                    {deal.sealed ? "Sealed" : "Live"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ROW 2: SELLER & AGENCY APPROVALS + PROMO COUPONS + LEADERBOARD */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* SELLER & AGENCY APPLICATIONS */}
        <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-4 space-y-3">
          <h3 className="text-xs font-black text-white flex items-center gap-1.5">
            <Briefcase className="w-4 h-4 text-yellow-400" />
            Seller &amp; Agency Partner Approvals ({agencyRequests.length})
          </h3>
          <div className="space-y-2.5 max-h-72 overflow-y-auto">
            {agencyRequests.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">No partner requests yet.</p>
            ) : (
              agencyRequests.map((req) => (
                <div
                  key={req.id}
                  className="bg-[#0A1128] border border-white/10 rounded-xl p-3 text-xs space-y-1.5"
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
                    {req.applicantName} · {req.channelType} · {req.region}
                  </p>
                  <p className="text-[11px] text-slate-300">{req.pitch}</p>
                  {req.status === "PENDING" && (
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onDecideSeller(req.id, "APPROVE")}
                        className="flex-1 py-1.5 rounded bg-emerald-500 text-[#0A1128] font-bold text-[11px] flex items-center justify-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => onDecideSeller(req.id, "REJECT")}
                        className="flex-1 py-1.5 rounded bg-red-500/20 text-red-300 font-bold text-[11px] flex items-center justify-center gap-1"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Reject
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* PROMO COUPON CODE SEALING & CREATOR */}
        <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-4 space-y-3">
          <h3 className="text-xs font-black text-yellow-400 flex items-center gap-1.5">
            <Ticket className="w-4 h-4" /> Promo Coupon Seal / Release Manager
          </h3>
          <div className="flex gap-2">
            <input
              type="text"
              value={newCouponCode}
              onChange={(e) => setNewCouponCode(e.target.value.toUpperCase())}
              placeholder="NEWCODE25"
              className="flex-1 bg-[#0A1128] border border-white/15 rounded-lg px-2.5 py-2 text-xs font-mono text-white"
            />
            <input
              type="number"
              value={newCouponValue}
              onChange={(e) => setNewCouponValue(e.target.value)}
              className="w-24 bg-[#0A1128] border border-white/15 rounded-lg px-2.5 py-2 text-xs font-mono text-white tabular-nums"
            />
            <button
              type="button"
              onClick={async () => {
                if (!newCouponCode.trim()) return;
                await onManageCoupon({
                  code: newCouponCode.trim(),
                  discountType: "FREE_BET",
                  value: Number(newCouponValue || 2500),
                  rolloverMult: 3,
                });
                setNewCouponCode("");
              }}
              className="px-3 py-2 rounded-lg bg-yellow-400 text-[#0A1128] font-bold text-xs"
            >
              Add
            </button>
          </div>
          <div className="space-y-1.5 max-h-60 overflow-y-auto">
            {coupons.map((cp) => (
              <div
                key={cp.id}
                className="flex items-center justify-between bg-[#0A1128] px-3 py-2 rounded-lg text-xs"
              >
                <div>
                  <span className="font-mono font-bold text-yellow-300">{cp.code}</span>
                  <span className="text-[11px] text-slate-400 ml-2 font-mono tabular-nums">
                    {cp.discountType === "BONUS_MATCH" ? `${cp.value}%` : formatNaira(cp.value)}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onManageCoupon({
                        code: cp.code,
                        discountType: cp.discountType,
                        value: cp.value,
                        rolloverMult: cp.rolloverMult,
                        sealToggle: true,
                      })
                    }
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      (cp as AdSGamOnCoupon & { sealed?: boolean }).sealed
                        ? "bg-red-500/20 text-red-300"
                        : "bg-blue-500/20 text-blue-300"
                    }`}
                  >
                    {(cp as AdSGamOnCoupon & { sealed?: boolean }).sealed ? "Sealed" : "Open"}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onManageCoupon({
                        code: cp.code,
                        discountType: cp.discountType,
                        value: cp.value,
                        rolloverMult: cp.rolloverMult,
                      })
                    }
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      cp.active ? "bg-emerald-500/20 text-emerald-300" : "bg-slate-700 text-slate-300"
                    }`}
                  >
                    {cp.active ? "Active" : "Paused"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* CREATOR PAYOUT LEADERBOARD & ORDERS */}
        <div className="bg-[#0F172A] border border-white/10 rounded-2xl p-4 space-y-3">
          <h3 className="text-xs font-black text-emerald-400 flex items-center gap-1.5">
            <Trophy className="w-4 h-4" /> Creator Revenue &amp; Deal Orders ({dealOrders.length})
          </h3>
          <div className="space-y-1.5 max-h-40 overflow-y-auto">
            {leaderboard.map((row) => (
              <div
                key={row.userId}
                className="flex items-center justify-between bg-[#0A1128] px-3 py-2 rounded-lg text-xs"
              >
                <span className="font-bold text-white truncate">
                  #{row.rank} {row.fullName}
                </span>
                <span className="font-mono font-bold text-emerald-400 tabular-nums">
                  {formatNaira(row.creatorEarnings)}
                </span>
              </div>
            ))}
          </div>
          <div className="border-t border-white/10 pt-2 space-y-1.5 max-h-32 overflow-y-auto">
            {dealOrders.slice(0, 6).map((ord) => (
              <div
                key={ord.id}
                className="flex items-center justify-between text-[11px] bg-[#0A1128] px-2.5 py-1.5 rounded-lg"
              >
                <span className="text-slate-300 truncate max-w-[160px]">
                  {ord.buyerName} · {ord.dealTitle}
                </span>
                <span className="font-mono text-yellow-300">{formatNaira(ord.priceNgn)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
