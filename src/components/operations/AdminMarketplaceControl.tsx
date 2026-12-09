import React, { useEffect, useState } from "react";

interface Props {
  adminToken: string;
  onNotify: (msg: string) => void;
}

export const AdminMarketplaceControl: React.FC<Props> = ({ adminToken, onNotify }) => {
  const [mktControl, setMktControl] = useState<{
    deals: any[];
    orders: any[];
    sellerApplications: any[];
  }>({ deals: [], orders: [], sellerApplications: [] });

  const [newCouponTitle, setNewCouponTitle] = useState("");
  const [newCouponDesc, setNewCouponDesc] = useState("");
  const [newCouponBadge, setNewCouponBadge] = useState("GOLD_SEAL");
  const [newCouponPrice, setNewCouponPrice] = useState(1500);
  const [newCouponTokens, setNewCouponTokens] = useState(300);
  const [newCouponStock, setNewCouponStock] = useState(30);
  const [newCouponCode, setNewCouponCode] = useState("");

  const loadControlData = async () => {
    if (!adminToken) return;
    const res = await fetch("/api/adsgamon/admin/marketplace/control", {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const data = await res.json();
    if (data.ok) {
      setMktControl({
        deals: data.deals || [],
        orders: data.orders || [],
        sellerApplications: data.sellerApplications || [],
      });
    }
  };

  useEffect(() => {
    loadControlData();
  }, [adminToken]);

  const publishAdminCoupon = async () => {
    const res = await fetch("/api/adsgamon/admin/marketplace/publish", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        title: newCouponTitle,
        description: newCouponDesc,
        badge: newCouponBadge,
        priceNgn: newCouponPrice,
        tokenCost: newCouponTokens,
        stock: newCouponStock,
        secretCode: newCouponCode,
      }),
    });
    const data = await res.json();
    onNotify(data.ok ? `✅ ${data.message}` : `⚠️ ${data.error}`);
    if (data.ok) {
      setNewCouponTitle("");
      setNewCouponDesc("");
      setNewCouponCode("");
      loadControlData();
    }
  };

  const approveOrderAndRelease = async (orderId: string) => {
    const res = await fetch(`/api/adsgamon/admin/marketplace/orders/${orderId}/approve`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({}),
    });
    const data = await res.json();
    onNotify(data.ok ? `✅ ${data.message}` : `⚠️ ${data.error}`);
    loadControlData();
  };

  const rejectOrderAndRefund = async (orderId: string) => {
    const res = await fetch(`/api/adsgamon/admin/marketplace/orders/${orderId}/reject`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ reason: "Payment verification declined by Admin" }),
    });
    const data = await res.json();
    onNotify(data.ok ? `↩️ ${data.message}` : `⚠️ ${data.error}`);
    loadControlData();
  };

  const decideSellerApp = async (appId: string, decision: "APPROVED" | "REJECTED") => {
    const res = await fetch(`/api/adsgamon/admin/marketplace/sellers/${appId}/decide`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ decision }),
    });
    const data = await res.json();
    onNotify(data.ok ? `✅ ${data.message}` : `⚠️ ${data.error}`);
    loadControlData();
  };

  return (
    <div className="max-w-4xl mx-auto p-4 rounded-2xl bg-[#0B132B] border border-yellow-400/40 space-y-4 text-xs">
      <div className="flex flex-wrap justify-between items-center gap-2">
        <h3 className="text-sm font-black text-yellow-400 uppercase">
          🏷️ Admin Marketplace Control — Give/Release Coupons, Payment Approvals & Seller Applications
        </h3>
        <span className="text-[11px] text-emerald-300 font-bold">
          Deals: {mktControl.deals.length} • Orders: {mktControl.orders.length} • Seller Apps: {mktControl.sellerApplications.length}
        </span>
      </div>

      <div className="p-3 rounded-xl bg-[#070D1F] border border-white/10 space-y-2">
        <div className="font-black text-emerald-300 uppercase">1. Give / Release New VIP Coupon Seal to Buyers</div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <input
            type="text"
            value={newCouponTitle}
            onChange={(e) => setNewCouponTitle(e.target.value)}
            placeholder="Coupon Title (e.g. UCL 32.00x VIP Seal)"
            className="px-3 py-2 rounded-lg bg-[#0B132B] border border-white/15 text-white"
          />
          <input
            type="text"
            value={newCouponCode}
            onChange={(e) => setNewCouponCode(e.target.value)}
            placeholder="Secret Booking / Coupon Code"
            className="px-3 py-2 rounded-lg bg-[#0B132B] border border-white/15 text-white"
          />
          <select
            value={newCouponBadge}
            onChange={(e) => setNewCouponBadge(e.target.value)}
            className="px-3 py-2 rounded-lg bg-[#0B132B] border border-white/15 text-white font-bold"
          >
            <option value="GOLD_SEAL">GOLD_SEAL</option>
            <option value="DIAMOND_VIP">DIAMOND_VIP</option>
            <option value="MERCHANT_DEAL">MERCHANT_DEAL</option>
          </select>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          <input
            type="number"
            value={newCouponPrice}
            onChange={(e) => setNewCouponPrice(Number(e.target.value))}
            placeholder="Price (₦)"
            className="px-3 py-2 rounded-lg bg-[#0B132B] border border-white/15 text-white"
          />
          <input
            type="number"
            value={newCouponTokens}
            onChange={(e) => setNewCouponTokens(Number(e.target.value))}
            placeholder="AdSCoins Cost"
            className="px-3 py-2 rounded-lg bg-[#0B132B] border border-white/15 text-white"
          />
          <input
            type="number"
            value={newCouponStock}
            onChange={(e) => setNewCouponStock(Number(e.target.value))}
            placeholder="Stock"
            className="px-3 py-2 rounded-lg bg-[#0B132B] border border-white/15 text-white"
          />
          <button
            onClick={publishAdminCoupon}
            className="py-2 px-3 rounded-lg bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black cursor-pointer"
          >
            🚀 Give / Release Coupon
          </button>
        </div>
        <input
          type="text"
          value={newCouponDesc}
          onChange={(e) => setNewCouponDesc(e.target.value)}
          placeholder="Deal description / odds details..."
          className="w-full px-3 py-2 rounded-lg bg-[#0B132B] border border-white/15 text-white"
        />
      </div>

      <div className="p-3 rounded-xl bg-[#070D1F] border border-white/10 space-y-2">
        <div className="font-black text-amber-300 uppercase">
          2. Buyer Payment Approval & Coupon Release Queue ({mktControl.orders.length})
        </div>
        {mktControl.orders.length === 0 ? (
          <div className="text-slate-400">No coupon purchase orders yet.</div>
        ) : (
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {mktControl.orders.map((ord: any) => (
              <div key={ord.orderId} className="p-2.5 rounded-lg bg-[#0B132B] border border-white/10 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-black text-white">
                    {ord.dealTitle} • <span className="text-yellow-300">Buyer: @{ord.buyerId}</span>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Order: {ord.orderId} • Amount:{" "}
                    {ord.payWith === "TOKENS" ? `★ ${ord.amountPaid}` : `₦${Number(ord.amountPaid).toLocaleString()}`} • Status:{" "}
                    <span className="text-emerald-300 font-bold">{ord.status}</span>
                  </div>
                </div>
                {ord.status === "PENDING_ADMIN_APPROVAL" ? (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => approveOrderAndRelease(ord.orderId)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-500 text-[#06101E] font-black cursor-pointer"
                    >
                      ✅ Approve Payment & Release Coupon
                    </button>
                    <button
                      onClick={() => rejectOrderAndRefund(ord.orderId)}
                      className="px-3 py-1.5 rounded-lg bg-red-600/30 text-red-200 font-bold cursor-pointer"
                    >
                      ↩️ Reject & Refund
                    </button>
                  </div>
                ) : (
                  <span className="font-mono text-[11px] text-emerald-300 font-bold">
                    {ord.releasedCode ? `Code: ${ord.releasedCode}` : ord.status}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="p-3 rounded-xl bg-[#070D1F] border border-white/10 space-y-2">
        <div className="font-black text-blue-300 uppercase">
          3. Apply to Become a Seller — Review & Approval ({mktControl.sellerApplications.length})
        </div>
        {mktControl.sellerApplications.length === 0 ? (
          <div className="text-slate-400">No pending seller applications.</div>
        ) : (
          <div className="space-y-2 max-h-56 overflow-y-auto">
            {mktControl.sellerApplications.map((app: any) => (
              <div key={app.appId} className="p-2.5 rounded-lg bg-[#0B132B] border border-white/10 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-black text-white">
                    {app.brandName} (@{app.userId}) • <span className="text-blue-300">{app.specialty}</span>
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Contact: {app.contactHandle} • Payout: {app.payoutDetails || "Wallet"} • Status: {app.status}
                  </div>
                </div>
                {app.status === "PENDING_ADMIN_REVIEW" ? (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => decideSellerApp(app.appId, "APPROVED")}
                      className="px-3 py-1.5 rounded-lg bg-emerald-500 text-[#06101E] font-black cursor-pointer"
                    >
                      ✅ Approve Seller
                    </button>
                    <button
                      onClick={() => decideSellerApp(app.appId, "REJECTED")}
                      className="px-3 py-1.5 rounded-lg bg-red-600/30 text-red-200 font-bold cursor-pointer"
                    >
                      ✕ Decline
                    </button>
                  </div>
                ) : (
                  <span className="text-xs font-black text-emerald-300">{app.status}</span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
