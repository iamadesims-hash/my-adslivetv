import React, { useEffect, useState } from "react";

export const AdSLiveTvAccountBar: React.FC = () => {
  /* AI_STUDIO_CLEAN_HIDE */
  return null;

  const [token, setToken] = useState<string>(() => localStorage.getItem("adsgamon_token") || "");
  const [user, setUser] = useState<any>(() => {
    try {
      return JSON.parse(localStorage.getItem("adsgamon_user") || "null");
    } catch {
      return null;
    }
  });
  const [wallet, setWallet] = useState<any>(null);
  const [vipAccess, setVipAccess] = useState<boolean>(false);
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [tab, setTab] = useState<"LOGIN" | "REGISTER" | "TOPUP_VIP">("LOGIN");
  const [identifier, setIdentifier] = useState("");
  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [gateway, setGateway] = useState<"PAYSTACK" | "FLUTTERWAVE">("PAYSTACK");
  const [amount, setAmount] = useState<number>(5000);
  const [pendingRef, setPendingRef] = useState<string>("");
  const [msg, setMsg] = useState<string>("");

  const syncStatus = async (tok = token) => {
    try {
      const res = await fetch("/api/adsgamon/tv/status", {
        headers: tok ? { Authorization: `Bearer ${tok}` } : undefined,
      });
      const data = await res.json();
      if (data.ok) {
        if (data.user) setUser(data.user);
        setWallet(data.wallet);
        setVipAccess(Boolean(data.vipStreamAccess));
      }
    } catch {}
  };

  useEffect(() => {
    syncStatus();
  }, [token]);

  const handleAuth = async () => {
    const url = tab === "REGISTER" ? "/api/adsgamon/auth/register" : "/api/adsgamon/auth/login";
    const body =
      tab === "REGISTER"
        ? { username, fullName, email, phone, password }
        : { identifier, password };
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (!data.ok) return setMsg(`⚠️ ${data.error}`);
    localStorage.setItem("adsgamon_token", data.token);
    localStorage.setItem("adsgamon_user", JSON.stringify(data.user));
    setToken(data.token);
    setUser(data.user);
    setWallet(data.wallet);
    setMsg(`✅ ${data.message}`);
    setTab("TOPUP_VIP");
  };

  const handleInitPayment = async () => {
    const res = await fetch("/api/adsgamon/payments/initialize", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ amount, gateway, applyBonus: true }),
    });
    const data = await res.json();
    if (!data.ok) return setMsg(`⚠️ ${data.error}`);
    if (data.authorizationUrl) window.open(data.authorizationUrl, "_blank", "noopener,noreferrer");
    setPendingRef(data.reference);
    setMsg(`💳 ${data.message}`);
  };

  const handleVerifyWebhook = async () => {
    if (!pendingRef) return;
    const res = await fetch("/api/adsgamon/payments/simulate-webhook", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ reference: pendingRef }),
    });
    const data = await res.json();
    if (!data.ok) return setMsg(`⚠️ ${data.error}`);
    setPendingRef("");
    setMsg(`✅ ${data.message}`);
    syncStatus();
  };

  const handleUnlockTvVip = async (plan: "DAILY_MATCH_PASS" | "MONTHLY_VIP_4K") => {
    const res = await fetch("/api/adsgamon/tv/unlock-vip", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ plan, payWith: "CASH" }),
    });
    const data = await res.json();
    if (!data.ok) return setMsg(`⚠️ ${data.error}`);
    setMsg(`🎬 ${data.message}`);
    syncStatus();
  };

  const handleLogout = () => {
    localStorage.removeItem("adsgamon_token");
    localStorage.removeItem("adsgamon_user");
    setToken("");
    setUser(null);
    setMsg("Signed out.");
    syncStatus("");
  };

  return (
    <>
      <div className="w-full px-3 py-1.5 bg-[#070E22] border-b border-yellow-400/25 text-xs text-white flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-black text-yellow-400">📺 AdSLiveTV ID</span>
          {user ? (
            <span className="px-2 py-0.5 rounded-full bg-blue-600/30 border border-blue-400/40 text-blue-200 font-bold">
              @{user.userId}
            </span>
          ) : (
            <span className="text-slate-400">Guest Viewer</span>
          )}
          {vipAccess && (
            <span className="px-2 py-0.5 rounded-full bg-yellow-400 text-[#0A1128] font-black text-[10px]">
              👑 VIP 4K PASS ACTIVE
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {wallet && (
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 font-bold">
              ₦{Number(wallet.cash || 0).toLocaleString()} • ★{Number(wallet.points || 0).toLocaleString()}
            </span>
          )}
          <button
            onClick={() => {
              setTab(user ? "TOPUP_VIP" : "LOGIN");
              setModalOpen(true);
            }}
            className="px-3 py-1 rounded-full bg-yellow-400 text-[#0A1128] font-black cursor-pointer"
          >
            {user ? "💳 Wallet & VIP 4K" : "🔑 Sign In / Register"}
          </button>
          {user && (
            <button onClick={handleLogout} className="px-2.5 py-1 rounded-full bg-red-600/30 text-red-200 font-bold cursor-pointer">
              Logout
            </button>
          )}
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-md p-5 rounded-2xl bg-[#0B132B] border border-yellow-400/50 space-y-3 text-xs text-white">
            <div className="flex justify-between items-center">
              <h3 className="text-sm font-black text-yellow-400 uppercase">
                ⚡ AdSLiveTV Unified Account, Webhooks & VIP 4K
              </h3>
              <button onClick={() => setModalOpen(false)} className="text-slate-400 px-2 cursor-pointer">
                ✕
              </button>
            </div>

            {msg && (
              <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 font-bold">
                {msg}
              </div>
            )}

            <div className="grid grid-cols-3 gap-1.5">
              <button
                onClick={() => setTab("LOGIN")}
                className={`py-2 rounded-xl font-black cursor-pointer ${tab === "LOGIN" ? "bg-yellow-400 text-[#0A1128]" : "bg-[#070D1F]"}`}
              >
                Sign In
              </button>
              <button
                onClick={() => setTab("REGISTER")}
                className={`py-2 rounded-xl font-black cursor-pointer ${tab === "REGISTER" ? "bg-yellow-400 text-[#0A1128]" : "bg-[#070D1F]"}`}
              >
                Register
              </button>
              <button
                onClick={() => setTab("TOPUP_VIP")}
                className={`py-2 rounded-xl font-black cursor-pointer ${tab === "TOPUP_VIP" ? "bg-yellow-400 text-[#0A1128]" : "bg-[#070D1F]"}`}
              >
                Paystack / VIP
              </button>
            </div>

            {tab === "LOGIN" && (
              <div className="space-y-2">
                <input
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Username or Email"
                  className="w-full px-3 py-2.5 rounded-xl bg-[#070D1F] border border-white/15 text-white"
                />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password"
                  className="w-full px-3 py-2.5 rounded-xl bg-[#070D1F] border border-white/15 text-white"
                />
                <button onClick={handleAuth} className="w-full py-2.5 rounded-xl bg-emerald-500 text-[#06101E] font-black cursor-pointer">
                  Sign In to AdSLiveTV + AdSGamOn
                </button>
              </div>
            )}

            {tab === "REGISTER" && (
              <div className="space-y-2">
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Username (e.g. ade_sims)"
                  className="w-full px-3 py-2 rounded-xl bg-[#070D1F] border border-white/15 text-white"
                />
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Full Name"
                  className="w-full px-3 py-2 rounded-xl bg-[#070D1F] border border-white/15 text-white"
                />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email Address"
                  className="w-full px-3 py-2 rounded-xl bg-[#070D1F] border border-white/15 text-white"
                />
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Phone (+234...)"
                  className="w-full px-3 py-2 rounded-xl bg-[#070D1F] border border-white/15 text-white"
                />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password (min 6 chars)"
                  className="w-full px-3 py-2 rounded-xl bg-[#070D1F] border border-white/15 text-white"
                />
                <button onClick={handleAuth} className="w-full py-2.5 rounded-xl bg-emerald-500 text-[#06101E] font-black cursor-pointer">
                  Create Unified Account
                </button>
              </div>
            )}

            {tab === "TOPUP_VIP" && (
              <div className="space-y-3">
                <div className="p-3 rounded-xl bg-[#070D1F] border border-white/10 space-y-2">
                  <div className="font-black text-yellow-300">1. Fund Wallet via Paystack / Flutterwave Webhook</div>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={gateway}
                      onChange={(e) => setGateway(e.target.value as any)}
                      className="px-2.5 py-2 rounded-xl bg-[#0B132B] border border-white/15 text-white font-bold"
                    >
                      <option value="PAYSTACK">Paystack Live/Webhook</option>
                      <option value="FLUTTERWAVE">Flutterwave Live/Webhook</option>
                    </select>
                    <input
                      type="number"
                      value={amount}
                      onChange={(e) => setAmount(Number(e.target.value))}
                      className="px-2.5 py-2 rounded-xl bg-[#0B132B] border border-white/15 text-white font-bold"
                    />
                  </div>
                  <button onClick={handleInitPayment} className="w-full py-2 rounded-xl bg-blue-600 text-white font-black cursor-pointer">
                    🌐 Initialize {gateway} Checkout
                  </button>
                  {pendingRef && (
                    <button onClick={handleVerifyWebhook} className="w-full py-2 rounded-xl bg-yellow-400 text-[#0A1128] font-black cursor-pointer">
                      ✅ Verify Signed Webhook ({pendingRef})
                    </button>
                  )}
                </div>

                <div className="p-3 rounded-xl bg-[#070D1F] border border-yellow-400/30 space-y-2">
                  <div className="font-black text-yellow-300">2. Unlock AdSLiveTV VIP 4K Broadcast Pass</div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => handleUnlockTvVip("DAILY_MATCH_PASS")}
                      className="py-2 px-2 rounded-xl bg-emerald-500 text-[#06101E] font-black cursor-pointer"
                    >
                      24h Match Pass (₦500)
                    </button>
                    <button
                      onClick={() => handleUnlockTvVip("MONTHLY_VIP_4K")}
                      className="py-2 px-2 rounded-xl bg-yellow-400 text-[#0A1128] font-black cursor-pointer"
                    >
                      30d VIP 4K (₦2,500)
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
