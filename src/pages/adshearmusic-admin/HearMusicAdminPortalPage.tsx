import React, { useCallback, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Headphones,
  LayoutDashboard,
  Lock,
  ShieldAlert,
  Unlock,
} from "lucide-react";
import { goBackPage, navigateToPath } from "../../utils/navigation";
import { NotificationCenter } from "../../components/NotificationCenter";
import { AdminHearMusicManager } from "./AdminHearMusicManager";

export const HearMusicAdminPortalPage: React.FC = () => {
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [passcodeInput, setPasscodeInput] = useState("");
  const [unlocking, setUnlocking] = useState(false);
  const [toast, setToast] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  const notify = useCallback((type: "ok" | "err", msg: string) => {
    setToast({ type, msg });
    setTimeout(() => {
      setToast((prev) => (prev?.msg === msg ? null : prev));
    }, 4500);
  }, []);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passcodeInput.trim()) return;
    setUnlocking(true);
    try {
      const res = await fetch("/api/adsgamon/admin/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passcode: passcodeInput.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Invalid administrator passcode.");
      setAdminToken(json.token);
      setPasscodeInput("");
      notify("ok", "AdSHearMusic Admin Studio unlocked in memory.");
    } catch (err) {
      notify("err", err instanceof Error ? err.message : "Unlock failed.");
    } finally {
      setUnlocking(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0A1128] text-slate-100 flex flex-col">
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

      <header className="bg-[#0F172A] border-b border-yellow-400/25 px-4 sm:px-6 h-16 flex items-center justify-between gap-3 sticky top-0 z-30">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => goBackPage("/")}
            className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-slate-200 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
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
            AdS<span className="text-yellow-400">Hear</span>Music
          </a>
          <span className="text-slate-600 hidden sm:inline">/</span>
          <span className="text-xs sm:text-sm font-bold text-yellow-400 flex items-center gap-1.5 truncate">
            <Headphones className="w-4 h-4 shrink-0" />
            Admin, Studio & Backend Portal
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <NotificationCenter compact onNavigatePath={navigateToPath} />
          <button
            type="button"
            onClick={() => navigateToPath("/admin")}
            className="px-3 py-1.5 rounded-lg bg-[#1E3A8A] hover:bg-blue-700 border border-yellow-400/30 text-xs font-bold text-white flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LayoutDashboard className="w-3.5 h-3.5 text-yellow-400" />
            Master Admin
          </button>
          {adminToken && (
            <button
              type="button"
              onClick={() => setAdminToken(null)}
              className="px-3 py-1.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-300 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Lock Studio
            </button>
          )}
        </div>
      </header>

      {!adminToken ? (
        <main className="flex-1 flex items-center justify-center p-4">
          <div className="bg-[#0F172A] border border-yellow-400/40 rounded-2xl p-6 sm:p-8 max-w-md w-full text-center space-y-4 shadow-2xl">
            <div className="w-14 h-14 rounded-2xl bg-yellow-400 text-[#0A1128] mx-auto flex items-center justify-center shadow">
              <Lock className="w-7 h-7" />
            </div>
            <div>
              <h1 className="text-lg font-black text-white">
                AdSHearMusic Studio & Backend Admin
              </h1>
              <p className="text-xs text-slate-400 mt-1">
                Executive control portal for release moderation, Artist/Manager/Songwriter/DJ verification, live music API keys, setup guide, backend policies, and audit logs.
              </p>
            </div>
            <form onSubmit={handleUnlock} className="space-y-3">
              <input
                type="password"
                value={passcodeInput}
                onChange={(e) => setPasscodeInput(e.target.value)}
                placeholder="Enter Admin Passcode"
                className="w-full bg-[#0A1128] border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white text-center font-mono outline-none focus:border-yellow-400"
              />
              <button
                type="submit"
                disabled={unlocking}
                className="w-full py-3 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-[#0A1128] font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Unlock className="w-4 h-4" />
                {unlocking ? "Authorizing..." : "Unlock Music Admin Studio"}
              </button>
            </form>
            <div className="pt-2 border-t border-white/10 text-[11px] text-slate-400 flex items-center justify-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5 text-yellow-400" />
              Isolated executive portal · Route: /hearmusic-admin
            </div>
          </div>
        </main>
      ) : (
        <main className="flex-1 max-w-[1600px] w-full mx-auto p-4 sm:p-6">
          <AdminHearMusicManager adminToken={adminToken} onNotify={notify} />
        </main>
      )}
    </div>
  );
};
