import { AdminMarketplaceControl } from "./AdminMarketplaceControl";
import React, { useEffect, useState } from "react";

export interface OperationsPortalProps {
  initialDesk?: "shop" | "agent" | "admin";
}

export const OperationsPortal: React.FC<OperationsPortalProps> = ({ initialDesk = "admin" }) => {
  const [desk, setDesk] = useState<"shop" | "agent" | "admin">(initialDesk);
  const [overview, setOverview] = useState<any>({
    users: [],
    shops: [],
    subAgents: [],
    agencyRequests: [],
    sellerListings: [],
    forumPosts: [],
    tickets: [],
    withdrawals: [],
    kycQueue: [],
  });

  // Shop POS state
  const [posCode, setPosCode] = useState("");
  const [posLegs, setPosLegs] = useState<any[]>([]);
  const [posStake, setPosStake] = useState(1000);
  const [printedReceipt, setPrintedReceipt] = useState<any>(null);

  // Admin session
  const [adminPasscode, setAdminPasscode] = useState("");
  const [adminToken, setAdminToken] = useState<string>("");
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});
  const [statusMsg, setStatusMsg] = useState("");
  const [channelEdits, setChannelEdits] = useState<Record<string, any>>({});

  // Admin Free Balance Controller
  const [targetUserId, setTargetUserId] = useState<string>("player-default");
  const [newUserIdInput, setNewUserIdInput] = useState<string>("");
  const [adjustAction, setAdjustAction] = useState<"ADD" | "SUBTRACT" | "SET">("ADD");
  const [adjustBucket, setAdjustBucket] = useState<"CASH" | "BONUS" | "TOKENS">("CASH");
  const [adjustAmount, setAdjustAmount] = useState<number>(5000);
  const [adjustNote, setAdjustNote] = useState<string>("Founder Admin Adjustment");

  useEffect(() => {
    setDesk(initialDesk);
  }, [initialDesk]);

  const loadOpsData = async () => {
    try {
      const oRes = await fetch("/api/adsgamon/operations/overview");
      if (oRes.ok) setOverview(await oRes.json());
    } catch {
      // Resilient polling
    }
  };

  useEffect(() => {
    loadOpsData();
  }, []);

  const unlockAdmin = async () => {
    const res = await fetch("/api/adsgamon/admin/unlock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ passcode: adminPasscode }),
    });
    const data = await res.json();
    if (!data.ok) return setStatusMsg(`⚠️ ${data.error}`);
    setAdminToken(data.token);
    setAdminPasscode("");
    setStatusMsg("🔓 Admin Master Controller Unlocked");
    loadOpsData();
  };

  const applyBalanceAdjustment = async () => {
    const res = await fetch("/api/adsgamon/admin/users/adjust", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        userId: targetUserId,
        action: adjustAction,
        bucket: adjustBucket,
        amount: adjustAmount,
        note: adjustNote,
      }),
    });
    const data = await res.json();
    if (!data.ok) return setStatusMsg(`⚠️ ${data.error}`);
    setStatusMsg(`✅ ${data.message}`);
    loadOpsData();
  };

  const manageUserAccount = async (userId: string, operation: any, kycStatus = "VERIFIED") => {
    const res = await fetch("/api/adsgamon/admin/users/manage", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ userId, operation, kycStatus }),
    });
    const data = await res.json();
    if (!data.ok) return setStatusMsg(`⚠️ ${data.error}`);
    setStatusMsg(`✅ ${data.message}`);
    if (operation === "CREATE") {
      setTargetUserId(userId);
      setNewUserIdInput("");
    }
    loadOpsData();
  };

  const reviewAgency = async (id: string, decision: "APPROVE" | "REJECT") => {
    const reason = rejectReasons[`agq-${id}`] || "";
    const res = await fetch(`/api/adsgamon/admin/agency/${id}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ decision, reason }),
    });
    const data = await res.json();
    if (!data.ok) return setStatusMsg(`⚠️ ${data.error}`);
    setStatusMsg(`✅ ${data.message}`);
    loadOpsData();
  };

  const reviewKyc = async (userId: string, decision: "APPROVE" | "REJECT") => {
    const reason = rejectReasons[`kyc-${userId}`] || "";
    const res = await fetch(`/api/adsgamon/admin/kyc/${encodeURIComponent(userId)}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ decision, reason }),
    });
    const data = await res.json();
    if (!data.ok) return setStatusMsg(`⚠️ ${data.error}`);
    setStatusMsg(`✅ ${data.message}`);
    loadOpsData();
  };

  const reviewWithdrawal = async (id: string, decision: "APPROVE" | "REJECT") => {
    const reason = rejectReasons[`wdr-${id}`] || "";
    const res = await fetch(`/api/adsgamon/admin/withdrawals/${id}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ decision, reason }),
    });
    const data = await res.json();
    if (!data.ok) return setStatusMsg(`⚠️ ${data.error}`);
    setStatusMsg(`✅ ${data.message}`);
    loadOpsData();
  };

  const toggleListing = async (id: string) => {
    const res = await fetch(`/api/adsgamon/admin/marketplace/${id}/toggle`, {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const data = await res.json();
    if (data.ok) {
      setStatusMsg(`✅ ${data.message}`);
      loadOpsData();
    }
  };

  const togglePinForum = async (id: string) => {
    const res = await fetch(`/api/adsgamon/admin/forum/${id}/pin`, {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const data = await res.json();
    if (data.ok) {
      setStatusMsg(`✅ ${data.message}`);
      loadOpsData();
    }
  };


  const saveSocialChannel = async (channelKey: string) => {
    const current = overview.socialChannels?.[channelKey] || {};
    const draft = { ...current, ...(channelEdits[channelKey] || {}) };
    const res = await fetch("/api/adsgamon/admin/notifications/channel", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ channelKey, ...draft }),
    });
    const data = await res.json();
    if (data.ok) {
      setStatusMsg(`✅ ${data.message}`);
      loadOpsData();
    } else {
      setStatusMsg(`⚠️ ${data.error}`);
    }
  };

  const triggerTestBroadcast = async () => {
    const res = await fetch("/api/adsgamon/admin/notifications/test", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ eventType: "TEST_MULTI_CHANNEL_PING" }),
    });
    const data = await res.json();
    if (data.ok) {
      setStatusMsg(`📡 ${data.message}`);
      loadOpsData();
    }
  };

  const loadBookingIntoPos = async () => {
    if (!posCode.trim()) return;
    const res = await fetch(`/api/adsgamon/booking-code/${encodeURIComponent(posCode.trim())}`);
    const data = await res.json();
    if (!data.ok) return setStatusMsg(`⚠️ ${data.error}`);
    setPosLegs(data.legs || []);
  };

  const printShopTicket = async () => {
    if (!posLegs.length) return;
    const res = await fetch("/api/adsgamon/bets/place", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId: "shop-walkin", stake: posStake, legs: posLegs, channel: "SHOP_POS" }),
    });
    const data = await res.json();
    if (!data.ok) return setStatusMsg(`⚠️ ${data.error}`);
    setPrintedReceipt(data.ticket);
    setPosLegs([]);
    loadOpsData();
  };

  return (
    <div className="min-h-screen bg-[#060B19] text-white p-4 sm:p-6 space-y-5">
      <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-[#0B132B] border border-yellow-400/35">
        <div>
          <span className="px-2.5 py-0.5 rounded bg-yellow-400 text-[#0A1128] font-black text-xs">
            AdSGamOn OPERATIONS, AGENCY & MONETIZATION ADMIN
          </span>
          <h1 className="text-lg font-black mt-1">Master Admin Controller, Agency Approvals, Seals & Compliance</h1>
        </div>
        <div className="flex gap-2">
          {(["admin", "shop", "agent"] as const).map((d) => (
            <button
              key={d}
              onClick={() => setDesk(d)}
              className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase cursor-pointer ${
                desk === d ? "bg-yellow-400 text-[#0A1128]" : "bg-[#070D1F] text-slate-300 border border-white/10"
              }`}
            >
              {d === "admin" ? "🛡️ Admin Master" : d === "shop" ? "🖨️ Shop POS" : "🏢 Agents"}
            </button>
          ))}
          <a href="/" className="px-3.5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold">
            ← Sportsbook
          </a>
        </div>
      </div>

      {statusMsg && (
        <div className="max-w-6xl mx-auto p-3 rounded-xl bg-blue-950 border border-yellow-400/50 text-xs font-bold text-yellow-200 flex justify-between">
          <span>{statusMsg}</span>
          <button onClick={() => setStatusMsg("")} className="px-2 cursor-pointer">
            ✕
          </button>
        </div>
      )}

      {desk === "admin" && (
        <div className="max-w-6xl mx-auto space-y-5">
          {!adminToken ? (
            <div className="max-w-md mx-auto p-5 rounded-2xl bg-[#0B132B] border border-yellow-400/40 space-y-3 text-xs">
              <h2 className="text-sm font-black text-yellow-400 uppercase">🔐 Unlock Admin Master Session</h2>
              <input
                type="password"
                value={adminPasscode}
                onChange={(e) => setAdminPasscode(e.target.value)}
                placeholder="Admin Passcode (ADSRULE2026)"
                className="w-full px-3 py-2.5 rounded-xl bg-[#070D1F] border border-blue-500/40 font-bold text-white"
              />
              <button onClick={unlockAdmin} className="w-full py-2.5 rounded-xl bg-yellow-400 text-[#0A1128] font-black cursor-pointer">
                Unlock Admin Session
              </button>
            </div>
          ) : (
            <>
              {/* 1. ADMIN FREE BALANCE & ACCOUNT CONTROLLER */}
              <div className="p-4 rounded-2xl bg-[#0B132B] border border-yellow-400/45 space-y-4 text-xs">
                <div className="flex flex-wrap justify-between gap-2">
                  <h2 className="text-sm font-black text-yellow-400 uppercase">🎛️ Admin Free Balance & User Controller</h2>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={newUserIdInput}
                      onChange={(e) => setNewUserIdInput(e.target.value)}
                      placeholder="New userId"
                      className="px-2.5 py-1.5 rounded-lg bg-[#070D1F] border border-white/15 text-white"
                    />
                    <button
                      onClick={() => newUserIdInput.trim() && manageUserAccount(newUserIdInput.trim(), "CREATE")}
                      className="px-3 py-1.5 rounded-lg bg-emerald-500 text-[#06101E] font-black cursor-pointer"
                    >
                      + Add User
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-6 gap-2 items-end">
                  <select
                    value={targetUserId}
                    onChange={(e) => setTargetUserId(e.target.value)}
                    className="px-2.5 py-2 rounded-xl bg-[#070D1F] border border-blue-500/40 font-bold text-white"
                  >
                    {(overview.users || []).map((u: any) => (
                      <option key={u.userId} value={u.userId}>
                        {u.userId}
                      </option>
                    ))}
                  </select>
                  <select
                    value={adjustAction}
                    onChange={(e) => setAdjustAction(e.target.value as any)}
                    className="px-2.5 py-2 rounded-xl bg-[#070D1F] border border-blue-500/40 font-bold text-yellow-300"
                  >
                    <option value="ADD">➕ ADD</option>
                    <option value="SUBTRACT">➖ REMOVE</option>
                    <option value="SET">🎯 SET EXACT</option>
                  </select>
                  <select
                    value={adjustBucket}
                    onChange={(e) => setAdjustBucket(e.target.value as any)}
                    className="px-2.5 py-2 rounded-xl bg-[#070D1F] border border-blue-500/40 font-bold text-white"
                  >
                    <option value="CASH">Cash (₦)</option>
                    <option value="BONUS">Bonus (₦)</option>
                    <option value="TOKENS">Tokens (★)</option>
                  </select>
                  <input
                    type="number"
                    value={adjustAmount}
                    onChange={(e) => setAdjustAmount(Number(e.target.value))}
                    className="px-2.5 py-2 rounded-xl bg-[#070D1F] border border-yellow-400/40 font-black text-emerald-300"
                  />
                  <input
                    type="text"
                    value={adjustNote}
                    onChange={(e) => setAdjustNote(e.target.value)}
                    className="px-2.5 py-2 rounded-xl bg-[#070D1F] border border-white/15 text-white"
                  />
                  <button
                    onClick={applyBalanceAdjustment}
                    className="py-2.5 px-3 rounded-xl bg-yellow-400 text-[#0A1128] font-black cursor-pointer"
                  >
                    Apply Balance
                  </button>
                </div>

                <div className="overflow-x-auto rounded-xl border border-white/10">
                  <table className="w-full text-left">
                    <thead className="bg-[#070D1F] text-slate-400 uppercase text-[10px]">
                      <tr>
                        <th className="p-2">User</th>
                        <th className="p-2">Cash</th>
                        <th className="p-2">Bonus</th>
                        <th className="p-2">Tokens</th>
                        <th className="p-2">KYC / VIP / Agency</th>
                        <th className="p-2">Controls</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10 bg-[#081024]">
                      {(overview.users || []).map((u: any) => (
                        <tr key={u.userId}>
                          <td className="p-2 font-mono font-bold text-yellow-300">{u.userId}</td>
                          <td className="p-2 text-emerald-300 font-bold">₦{Number(u.cash || 0).toLocaleString()}</td>
                          <td className="p-2 text-amber-300">₦{Number(u.bonus || 0).toLocaleString()}</td>
                          <td className="p-2 text-blue-300">★ {Number(u.points || 0).toLocaleString()}</td>
                          <td className="p-2 text-[10px]">
                            {u.kycStatus} • {u.vipVerified ? "👑 VIP" : "STD"} • {u.agencyRole || "NONE"}
                          </td>
                          <td className="p-2 flex flex-wrap gap-1">
                            <button
                              onClick={() => manageUserAccount(u.userId, "SET_KYC", "VERIFIED")}
                              className="px-2 py-1 rounded bg-emerald-600 font-bold text-[10px] cursor-pointer"
                            >
                              Verify KYC
                            </button>
                            <button
                              onClick={() => manageUserAccount(u.userId, "TOGGLE_VIP")}
                              className="px-2 py-1 rounded bg-yellow-400 text-[#0A1128] font-bold text-[10px] cursor-pointer"
                            >
                              Toggle VIP
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 2. AGENCY REQUESTS APPROVAL QUEUE + MARKETPLACE & FORUM MODERATION */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
                <div className="p-4 rounded-2xl bg-[#0B132B] border border-yellow-400/35 space-y-3">
                  <h2 className="text-sm font-black text-yellow-400 uppercase">
                    🏢 Agency & Agent Requests ({overview.agencyRequests?.length || 0})
                  </h2>
                  {(overview.agencyRequests || []).map((ag: any) => (
                    <div key={ag.id} className="p-3 rounded-xl bg-[#070D1F] border border-white/10 space-y-2">
                      <div className="flex justify-between">
                        <span className="font-mono font-bold text-yellow-300">{ag.id}</span>
                        <span className="px-2 py-0.5 rounded bg-blue-500/20 text-blue-300 font-black text-[10px]">{ag.status}</span>
                      </div>
                      <div className="font-bold text-white">
                        {ag.agencyName} ({ag.tier}) — {ag.state}
                      </div>
                      <div className="text-slate-400">
                        Director: {ag.applicantName} | Projected Vol: ₦{Number(ag.projectedVolume || 0).toLocaleString()}
                      </div>
                      {ag.status === "PENDING" && (
                        <>
                          <input
                            type="text"
                            value={rejectReasons[`agq-${ag.id}`] || ""}
                            onChange={(e) => setRejectReasons((p) => ({ ...p, [`agq-${ag.id}`]: e.target.value }))}
                            placeholder="Approval note or rejection reason..."
                            className="w-full px-2.5 py-1.5 rounded-lg bg-[#0B132B] border border-white/15 text-white"
                          />
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              onClick={() => reviewAgency(ag.id, "APPROVE")}
                              className="py-2 rounded-lg bg-emerald-500 text-[#06101E] font-black cursor-pointer"
                            >
                              ✅ Approve Agency
                            </button>
                            <button
                              onClick={() => reviewAgency(ag.id, "REJECT")}
                              className="py-2 rounded-lg bg-red-600 text-white font-black cursor-pointer"
                            >
                              ❌ Reject
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  ))}
                </div>

                <div className="p-4 rounded-2xl bg-[#0B132B] border border-yellow-400/35 space-y-3">
                  <h2 className="text-sm font-black text-yellow-400 uppercase">
                    🏷️ Coupon Seals & VIP Forum Moderation
                  </h2>
                  {(overview.sellerListings || []).map((s: any) => (
                    <div key={s.id} className="p-2.5 rounded-xl bg-[#070D1F] border border-white/10 flex justify-between items-center">
                      <div>
                        <div className="font-bold text-white">{s.title}</div>
                        <div className="text-slate-400">
                          {s.sellerName} • ₦{s.priceNgn} • {s.soldCount} sold
                        </div>
                      </div>
                      <button
                        onClick={() => toggleListing(s.id)}
                        className={`px-2.5 py-1 rounded font-bold text-[10px] cursor-pointer ${
                          s.approved ? "bg-emerald-600" : "bg-red-600"
                        }`}
                      >
                        {s.approved ? "LIVE" : "SUSPENDED"}
                      </button>
                    </div>
                  ))}
                  {(overview.forumPosts || []).map((fp: any) => (
                    <div key={fp.id} className="p-2.5 rounded-xl bg-[#070D1F] border border-white/10 flex justify-between items-center">
                      <div>
                        <div className="font-bold text-yellow-300">{fp.title}</div>
                        <div className="text-slate-400">
                          By {fp.authorName} • Tips: ₦{fp.tipsEarnedNgn}
                        </div>
                      </div>
                      <button
                        onClick={() => togglePinForum(fp.id)}
                        className="px-2.5 py-1 rounded bg-blue-600 font-bold text-[10px] cursor-pointer"
                      >
                        {fp.pinned ? "📌 Pinned" : "Pin Top"}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* 2B. AUTOMATED TELEGRAM, X SPACE, TIKTOK, WHATSAPP, FACEBOOK & INSTAGRAM WEBHOOKS */}
              <div className="p-4 rounded-2xl bg-[#0B132B] border border-yellow-400/45 space-y-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-black text-yellow-400 uppercase">
                      📡 Multi-Channel Bot & Webhook Alerts (Agency, KYC & Withdrawal Triggers)
                    </h2>
                    <p className="text-[11px] text-slate-300">
                      Automatically broadcasts every new Agency Request, KYC Submission, and Withdrawal Payout to Telegram Bot/Channel, X Space, TikTok, WhatsApp, Facebook & Instagram.
                    </p>
                  </div>
                  <button
                    onClick={triggerTestBroadcast}
                    className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#06101E] font-black cursor-pointer"
                  >
                    🚀 Test Fire All Active Channels
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {Object.entries(overview.socialChannels || {}).map(([key, baseCfg]: any) => {
                    const cfg = { ...baseCfg, ...(channelEdits[key] || {}) };
                    return (
                      <div key={key} className="p-3 rounded-xl bg-[#070D1F] border border-white/10 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="font-black text-yellow-300">{cfg.label || key}</span>
                          <label className="flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(cfg.enabled)}
                              onChange={(e) =>
                                setChannelEdits((prev) => ({
                                  ...prev,
                                  [key]: { ...cfg, enabled: e.target.checked },
                                }))
                              }
                            />
                            <span className="text-[10px] font-bold">{cfg.enabled ? "ON" : "OFF"}</span>
                          </label>
                        </div>

                        <input
                          type="text"
                          value={cfg.handle || ""}
                          onChange={(e) =>
                            setChannelEdits((prev) => ({ ...prev, [key]: { ...cfg, handle: e.target.value } }))
                          }
                          placeholder="Channel / Page / Space Handle"
                          className="w-full px-2.5 py-1.5 rounded-lg bg-[#0B132B] border border-white/15 text-white text-[11px]"
                        />

                        {key === "TELEGRAM" && (
                          <div className="grid grid-cols-2 gap-1.5">
                            <input
                              type="password"
                              value={cfg.botToken || ""}
                              onChange={(e) =>
                                setChannelEdits((prev) => ({ ...prev, [key]: { ...cfg, botToken: e.target.value } }))
                              }
                              placeholder="Telegram Bot Token"
                              className="px-2 py-1.5 rounded-lg bg-[#0B132B] border border-white/15 text-white text-[11px]"
                            />
                            <input
                              type="text"
                              value={cfg.chatId || ""}
                              onChange={(e) =>
                                setChannelEdits((prev) => ({ ...prev, [key]: { ...cfg, chatId: e.target.value } }))
                              }
                              placeholder="Channel @id or -100..."
                              className="px-2 py-1.5 rounded-lg bg-[#0B132B] border border-white/15 text-white text-[11px]"
                            />
                          </div>
                        )}

                        <input
                          type="url"
                          value={cfg.webhookUrl || ""}
                          onChange={(e) =>
                            setChannelEdits((prev) => ({ ...prev, [key]: { ...cfg, webhookUrl: e.target.value } }))
                          }
                          placeholder={`https://webhook.endpoint/${key.toLowerCase()}`}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-[#0B132B] border border-blue-500/30 text-blue-200 text-[11px]"
                        />

                        <button
                          onClick={() => saveSocialChannel(key)}
                          className="w-full py-1.5 rounded-lg bg-yellow-400 text-[#0A1128] font-black text-[11px] cursor-pointer"
                        >
                          Save {key} Config
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* Live Webhook & Bot Dispatch Log */}
                <div className="space-y-1.5 max-h-48 overflow-y-auto pt-2 border-t border-white/10">
                  <div className="text-[11px] font-black text-slate-400 uppercase">
                    Recent Multi-Channel Alert Dispatches ({overview.notificationLogs?.length || 0})
                  </div>
                  {(overview.notificationLogs || []).slice(0, 12).map((log: any) => (
                    <div key={log.id} className="p-2 rounded-lg bg-[#070D1F] flex flex-wrap justify-between gap-2 text-[11px]">
                      <div>
                        <span className="px-1.5 py-0.5 rounded bg-yellow-400/20 text-yellow-300 font-bold mr-1.5">
                          {log.channel}
                        </span>
                        <strong className="text-white mr-1.5">{log.title}</strong>
                        <span className="text-slate-400">{log.details}</span>
                      </div>
                      <span className="font-mono text-emerald-300">{log.status}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* 3. KYC & WITHDRAWAL QUEUES */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
                <div className="p-4 rounded-2xl bg-[#0B132B] border border-yellow-400/35 space-y-3">
                  <h2 className="text-sm font-black text-yellow-400 uppercase">🪪 KYC Queue ({overview.kycQueue?.length || 0})</h2>
                  {(overview.kycQueue || []).map((k: any) => (
                    <div key={k.kycId} className="p-3 rounded-xl bg-[#070D1F] border border-white/10 space-y-2">
                      <div className="flex justify-between">
                        <span className="font-bold text-yellow-300">{k.fullName}</span>
                        <span>{k.status}</span>
                      </div>
                      <div>
                        {k.idType}: {k.idNumber}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          onClick={() => reviewKyc(k.userId, "APPROVE")}
                          className="py-1.5 rounded bg-emerald-500 text-[#06101E] font-black cursor-pointer"
                        >
                          Approve KYC
                        </button>
                        <button
                          onClick={() => reviewKyc(k.userId, "REJECT")}
                          className="py-1.5 rounded bg-red-600 text-white font-black cursor-pointer"
                        >
                          Reject KYC
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="p-4 rounded-2xl bg-[#0B132B] border border-yellow-400/35 space-y-3">
                  <h2 className="text-sm font-black text-yellow-400 uppercase">
                    💸 Withdrawal Queue ({overview.withdrawals?.length || 0})
                  </h2>
                  {(overview.withdrawals || []).map((wdr: any) => (
                    <div key={wdr.id} className="p-3 rounded-xl bg-[#070D1F] border border-white/10 space-y-2">
                      <div className="flex justify-between">
                        <span className="font-mono font-bold text-yellow-300">{wdr.id}</span>
                        <span>{wdr.status}</span>
                      </div>
                      <div>
                        ₦{Number(wdr.netAmount || wdr.amount).toLocaleString()} → {wdr.bankName} ({wdr.accountNumber})
                      </div>
                      {wdr.status === "PENDING" && (
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            onClick={() => reviewWithdrawal(wdr.id, "APPROVE")}
                            className="py-1.5 rounded bg-emerald-500 text-[#06101E] font-black cursor-pointer"
                          >
                            Approve Payout
                          </button>
                          <button
                            onClick={() => reviewWithdrawal(wdr.id, "REJECT")}
                            className="py-1.5 rounded bg-red-600 text-white font-black cursor-pointer"
                          >
                            Reject & Refund
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* SHOP POS DESK */}
      {desk === "shop" && (
        <div className="max-w-4xl mx-auto p-4 rounded-2xl bg-[#0B132B] border border-yellow-400/35 space-y-3 text-xs">
          <h2 className="text-sm font-black text-yellow-400 uppercase">🖨️ Retail Betting Shop POS Terminal</h2>
          <div className="flex gap-2">
            <input
              type="text"
              value={posCode}
              onChange={(e) => setPosCode(e.target.value.toUpperCase())}
              placeholder="Customer Booking Code (ADG-...)"
              className="flex-1 px-3 py-2 rounded-xl bg-[#070D1F] border border-white/15 text-white font-bold"
            />
            <button onClick={loadBookingIntoPos} className="px-4 py-2 rounded-xl bg-blue-600 font-black cursor-pointer">
              Load Slip
            </button>
          </div>
          {posLegs.length > 0 && (
            <div className="space-y-2 p-3 rounded-xl bg-[#070D1F]">
              <input
                type="number"
                value={posStake}
                onChange={(e) => setPosStake(Number(e.target.value))}
                className="px-2.5 py-1.5 rounded bg-[#0B132B] border border-white/15"
              />
              <button
                onClick={printShopTicket}
                className="ml-2 px-4 py-1.5 rounded bg-emerald-500 text-[#06101E] font-black cursor-pointer"
              >
                Print Ticket
              </button>
            </div>
          )}
          {printedReceipt && <div className="font-mono text-emerald-300">Printed: {printedReceipt.ticketId}</div>}
        </div>
      )}

      {/* AGENTS NETWORK DESK */}
      {desk === "agent" && (
        <div className="max-w-4xl mx-auto p-4 rounded-2xl bg-[#0B132B] border border-yellow-400/35 space-y-3 text-xs">
          <h2 className="text-sm font-black text-yellow-400 uppercase">🏢 Approved Agencies & GGR Commissions</h2>
          {(overview.subAgents || []).map((a: any) => (
            <div key={a.code} className="p-3 rounded-xl bg-[#070D1F] border border-white/10 flex justify-between">
              <div>
                <div className="font-black text-white">
                  {a.name} ({a.code}) • {a.state || "Lagos"}
                </div>
                <div className="text-slate-400">
                  Turnover: ₦{Number(a.turnover).toLocaleString()} | GGR: ₦{Number(a.ggr).toLocaleString()}
                </div>
              </div>
              <div className="text-right text-emerald-300 font-black">
                Earned: ₦{Number(a.earned).toLocaleString()} ({Math.round(a.commissionRate * 100)}%)
              </div>
            </div>
          ))}
        </div>
      )}
      <AdminMarketplaceControl adminToken={adminToken} onNotify={setStatusMsg} />
    </div>
  );
};

export default OperationsPortal;
