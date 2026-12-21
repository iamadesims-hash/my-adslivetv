import React, { useEffect, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  Flame,
  Heart,
  MessageSquare,
  MonitorPlay,
  Send,
  Sparkles,
  ThumbsUp,
  Trophy,
  X,
} from "lucide-react";
import { HlsVideoPlayer } from "../HlsVideoPlayer";
import {
  MatchStatus,
  type ChatMessage,
  type Match,
  type StreamTransponder,
} from "../../types";
import { FORMAT_NGN_COMPACT, type QuickBetSelection } from "./types";

interface BroadcastSportsbookStageProps {
  displayMatch: Match;
  transponders: StreamTransponder[];
  activeTransponder: StreamTransponder | null;
  onSelectTransponder: (tp: StreamTransponder) => void;
  manualTransponderOverride: boolean;
  onUseDirectApiStream: () => void;
  locked: boolean;
  lockReason?: string;
  viewsUsed: number;
  viewsLimit: number;
  onUpgradeClick: () => void;
  onOpenReferrals: () => void;
  onToggleFloatingPip: () => void;
  isFloatingPipActive: boolean;
  streamResolution: string;
  onResolutionChange: (res: string) => void;
  vodSourceUrl?: string;
  floatingReactions: { id: number; symbol: string; x: number; y: number }[];
  onTriggerReaction: (emoji: string) => void;
  mockChats: { id: string; user: string; text: string; sub: string }[];
  newChatInput: string;
  onNewChatInputChange: (val: string) => void;
  onSendMockChat: (e: React.FormEvent) => void;
  chatMessages: ChatMessage[];
  inputMessage: string;
  onInputMessageChange: (val: string) => void;
  onSendAiChat: (e: React.FormEvent) => void;
  loadingChat: boolean;
  onGetPrediction: () => void;
  generatingPrediction: boolean;
  onOpenSportsbook: () => void;
  onOpenCashout: () => void;
  onPlaceQuickBet: (bet: QuickBetSelection, stake: number) => void;
  walletBalanceNgn: number;
}

export const BroadcastSportsbookStage: React.FC<BroadcastSportsbookStageProps> = ({
  displayMatch,
  transponders,
  activeTransponder,
  onSelectTransponder,
  manualTransponderOverride,
  onUseDirectApiStream,
  locked,
  lockReason,
  viewsUsed,
  viewsLimit,
  onUpgradeClick,
  onOpenReferrals,
  onToggleFloatingPip,
  isFloatingPipActive,
  streamResolution,
  onResolutionChange,
  vodSourceUrl,
  floatingReactions,
  onTriggerReaction,
  mockChats,
  newChatInput,
  onNewChatInputChange,
  onSendMockChat,
  chatMessages,
  inputMessage,
  onInputMessageChange,
  onSendAiChat,
  loadingChat,
  onGetPrediction,
  generatingPrediction,
  onOpenSportsbook,
  onOpenCashout,
  onPlaceQuickBet,
  walletBalanceNgn,
}) => {
  const [viewerCount, setViewerCount] = useState(14820);
  const [chatMode, setChatMode] = useState<"chat" | "ai">("chat");
  const [mobileChatOpen, setMobileChatOpen] = useState(false);

  // Live 1 X 2 odds state derived smoothly from the active match
  const seed = Math.abs(
    (displayMatch.homeTeam + displayMatch.awayTeam)
      .split("")
      .reduce((acc, ch) => acc + ch.charCodeAt(0), 0)
  );
  const baseHome = Number((1.72 + (seed % 11) * 0.08).toFixed(2));
  const baseDraw = Number((3.15 + (seed % 6) * 0.1).toFixed(2));
  const baseAway = Number((2.55 + (seed % 9) * 0.12).toFixed(2));

  const [selectedPick, setSelectedPick] = useState<"1" | "X" | "2">("1");
  const [stakeInput, setStakeInput] = useState("1000");
  const [betFeedback, setBetFeedback] = useState<string | null>(null);

  useEffect(() => {
    const timer = setInterval(() => {
      setViewerCount((prev) =>
        Math.max(1200, prev + Math.floor(Math.random() * 48) - 18)
      );
    }, 4500);
    return () => clearInterval(timer);
  }, []);

  const oddsMap: Record<"1" | "X" | "2", { label: string; odds: number }> = {
    "1": { label: displayMatch.homeTeam, odds: baseHome },
    X: { label: "Draw", odds: baseDraw },
    "2": { label: displayMatch.awayTeam, odds: baseAway },
  };

  const activeOdds = oddsMap[selectedPick];
  const parsedStake = Math.max(0, Number(stakeInput.replace(/[^0-9.]/g, "")) || 0);
  const estPayout = parsedStake * activeOdds.odds;

  const handleConfirmBet = () => {
    if (parsedStake < 100) {
      setBetFeedback("Minimum stake is ₦100.");
      return;
    }
    const selection: QuickBetSelection = {
      matchId: displayMatch.id,
      matchLabel: `${displayMatch.homeTeam} vs ${displayMatch.awayTeam}`,
      pick: selectedPick,
      pickLabel: activeOdds.label,
      odds: activeOdds.odds,
    };
    onPlaceQuickBet(selection, parsedStake);
    setBetFeedback(
      `Slip submitted: ${selectedPick} @ ${activeOdds.odds.toFixed(2)} (${FORMAT_NGN_COMPACT(parsedStake)})`
    );
    setTimeout(() => setBetFeedback(null), 4000);
  };

  const renderChatContent = () => (
    <div className="flex flex-col h-full min-h-0">
      {/* Header + Switcher */}
      <div className="px-3.5 py-3 border-b border-[#1F2937] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <MessageSquare className="w-4 h-4 text-[#1A73E8] shrink-0" />
          <h3 className="text-xs font-bold text-white truncate">
            Fan Reactions &amp; Live Chat
          </h3>
        </div>
        <div className="flex items-center gap-1 bg-[#0B0F17] p-0.5 rounded-lg border border-[#1F2937] shrink-0">
          <button
            type="button"
            onClick={() => setChatMode("chat")}
            className={`px-2 py-1 rounded-md text-[10px] font-bold transition-colors cursor-pointer ${
              chatMode === "chat"
                ? "bg-[#1A73E8] text-white"
                : "text-slate-400 hover:text-white"
            }`}
          >
            Chat
          </button>
          <button
            type="button"
            onClick={() => setChatMode("ai")}
            className={`px-2 py-1 rounded-md text-[10px] font-bold transition-colors cursor-pointer ${
              chatMode === "ai"
                ? "bg-[#F5B800] text-[#0B0F17]"
                : "text-slate-400 hover:text-white"
            }`}
          >
            Pundit
          </button>
        </div>
      </div>

      {/* Reactions bar */}
      <div className="px-3 py-2 border-b border-[#1F2937] flex items-center justify-between gap-1 shrink-0 bg-[#0B0F17]/50">
        {[
          { emoji: "❤️", label: "Love", icon: Heart, color: "text-rose-400" },
          { emoji: "🔥", label: "Fire", icon: Flame, color: "text-[#F5B800]" },
          { emoji: "👏", label: "Cheer", icon: ThumbsUp, color: "text-[#1A73E8]" },
        ].map((r) => {
          const Icon = r.icon;
          return (
            <button
              key={r.label}
              type="button"
              onClick={() => onTriggerReaction(r.emoji)}
              className="flex-1 h-9 rounded-lg bg-[#111827] hover:bg-[#161F31] border border-[#1F2937] flex items-center justify-center gap-1.5 text-[11px] font-semibold text-slate-200 cursor-pointer transition-colors"
            >
              <Icon className={`w-3.5 h-3.5 ${r.color}`} />
              <span>{r.label}</span>
            </button>
          );
        })}
      </div>

      {/* Messages */}
      {chatMode === "chat" ? (
        <>
          <div className="flex-1 overflow-y-auto p-3 space-y-2 min-h-[200px] max-h-[340px] xl:max-h-[360px]">
            {mockChats.map((msg) => (
              <div
                key={msg.id}
                className="p-2.5 rounded-xl bg-[#0B0F17] border border-[#1F2937]"
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-[11px] font-bold text-white truncate">
                    {msg.user}
                  </span>
                  <span
                    className={`text-[10px] font-mono font-bold uppercase px-1.5 py-0.5 rounded shrink-0 ${
                      msg.sub === "VIP"
                        ? "bg-[#F5B800]/15 text-[#F5B800]"
                        : msg.sub === "Premium"
                        ? "bg-[#1A73E8]/15 text-blue-300"
                        : "bg-slate-800 text-slate-400"
                    }`}
                  >
                    {msg.sub}
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">{msg.text}</p>
              </div>
            ))}
          </div>
          <form
            onSubmit={onSendMockChat}
            className="p-2.5 border-t border-[#1F2937] bg-[#0B0F17]/60 flex items-center gap-2 shrink-0"
          >
            <input
              type="text"
              value={newChatInput}
              onChange={(e) => onNewChatInputChange(e.target.value)}
              placeholder="Write a reaction..."
              className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-[#111827] border border-[#1F2937] text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#F5B800]"
            />
            <button
              type="submit"
              aria-label="Send message"
              className="w-10 h-10 min-w-[40px] rounded-xl bg-[#1A73E8] hover:bg-[#2563EB] text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </>
      ) : (
        <>
          <div className="px-3 py-2 border-b border-[#1F2937] flex items-center justify-between gap-2 shrink-0">
            <span className="text-[11px] font-semibold text-slate-400 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-[#F5B800]" />
              Tactical Analyst
            </span>
            <button
              type="button"
              id="btn-gemini-tactics"
              onClick={onGetPrediction}
              disabled={generatingPrediction}
              className="px-2.5 py-1 rounded-lg bg-[#F5B800] hover:bg-[#FFCA28] text-[#0B0F17] text-[10px] font-extrabold cursor-pointer disabled:opacity-50"
            >
              {generatingPrediction ? "Analyzing..." : "Predict Match"}
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-3 space-y-2 min-h-[180px] max-h-[300px]">
            {chatMessages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.sender === "user" ? "items-end" : "items-start"
                }`}
              >
                <div
                  className={`p-2.5 rounded-xl max-w-[90%] text-xs leading-relaxed ${
                    msg.sender === "user"
                      ? "bg-[#1A73E8] text-white"
                      : "bg-[#0B0F17] border border-[#1F2937] text-slate-200"
                  }`}
                  style={{ whiteSpace: "pre-line" }}
                >
                  {msg.text}
                </div>
                <span className="text-[10px] font-mono text-slate-500 mt-1 px-1">
                  {msg.timestamp}
                </span>
              </div>
            ))}
            {loadingChat && (
              <div className="text-[11px] font-mono text-slate-400 p-2 bg-[#0B0F17] rounded-lg border border-[#1F2937]">
                Updating match projection...
              </div>
            )}
          </div>
          <form
            onSubmit={onSendAiChat}
            className="p-2.5 border-t border-[#1F2937] bg-[#0B0F17]/60 flex items-center gap-2 shrink-0"
          >
            <input
              type="text"
              value={inputMessage}
              onChange={(e) => onInputMessageChange(e.target.value)}
              placeholder="Ask match odds or form..."
              className="flex-1 min-w-0 h-10 px-3 rounded-xl bg-[#111827] border border-[#1F2937] text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#F5B800]"
            />
            <button
              type="submit"
              aria-label="Send question"
              className="w-10 h-10 min-w-[40px] rounded-xl bg-[#F5B800] hover:bg-[#FFCA28] text-[#0B0F17] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </>
      )}
    </div>
  );

  return (
    <section
      aria-label="Broadcast and Live Sportsbook Hub"
      className="grid grid-cols-1 md:grid-cols-12 gap-4 items-stretch"
    >
      {/* COLUMN 1: 16:9 HD VIDEO PLAYER + SCOREBOARD OVERLAY */}
      <div className="md:col-span-8 xl:col-span-6 bg-[#111827] border border-[#1F2937] rounded-2xl overflow-hidden flex flex-col">
        {/* Compact Broadcast Top Bar */}
        <div className="px-3.5 py-2.5 border-b border-[#1F2937] flex items-center justify-between gap-2 bg-[#0B0F17]/60">
          <div className="flex items-center gap-2 min-w-0">
            <span className="px-2 py-0.5 rounded bg-[#1A73E8] text-white text-[10px] font-mono font-bold uppercase tracking-wider shrink-0">
              {displayMatch.status === MatchStatus.LIVE ? "LIVE" : displayMatch.status}
            </span>
            <span className="text-xs font-semibold text-white truncate">
              {displayMatch.league}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-300 tabular-nums">
              <Eye className="w-3.5 h-3.5 text-[#F5B800]" />
              {viewerCount.toLocaleString()}
            </span>
            <button
              type="button"
              id="toggle-pip-mode"
              onClick={onToggleFloatingPip}
              className={`h-7 px-2 rounded-lg border text-[10px] font-mono font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                isFloatingPipActive
                  ? "bg-[#F5B800] text-[#0B0F17] border-[#F5B800]"
                  : "bg-[#111827] text-slate-300 border-[#1F2937] hover:text-white"
              }`}
              title="Toggle Picture-in-Picture"
            >
              <MonitorPlay className="w-3 h-3" />
              <span className="hidden sm:inline">PiP</span>
            </button>
          </div>
        </div>

        {/* 16:9 Video Canvas */}
        <div className="relative bg-black aspect-video w-full overflow-hidden">
          <div className="absolute inset-0 pointer-events-none z-20">
            {floatingReactions.map((fr) => (
              <div
                key={fr.id}
                className="absolute text-2xl transition-all duration-1000 ease-out"
                style={{
                  left: `${fr.x}%`,
                  bottom: `${fr.y}%`,
                  transform: "translateY(-110px)",
                  opacity: 0,
                }}
              >
                {fr.symbol}
              </div>
            ))}
          </div>

          <HlsVideoPlayer
            match={displayMatch}
            transponders={transponders}
            activeTransponder={activeTransponder}
            onSelectTransponder={onSelectTransponder}
            manualTransponderOverride={manualTransponderOverride}
            onUseDirectApiStream={onUseDirectApiStream}
            locked={locked}
            lockReason={lockReason}
            viewsUsed={viewsUsed}
            viewsLimit={viewsLimit}
            onUpgradeClick={onUpgradeClick}
            onOpenReferrals={onOpenReferrals}
            onToggleFloatingPip={onToggleFloatingPip}
            isFloatingPipActive={isFloatingPipActive}
            streamResolution={streamResolution}
            onResolutionChange={onResolutionChange}
            vodSourceUrl={vodSourceUrl}
          />
        </div>

        {/* Scoreboard Footer Strip */}
        <div className="px-4 py-3 border-t border-[#1F2937] bg-[#111827] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1 justify-between sm:justify-start">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-full bg-[#0B0F17] border border-[#1F2937] flex items-center justify-center shrink-0 overflow-hidden">
                {displayMatch.homeLogo ? (
                  <img
                    src={displayMatch.homeLogo}
                    alt={displayMatch.homeTeam}
                    referrerPolicy="no-referrer"
                    className="w-6 h-6 object-contain"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).style.display = "none";
                    }}
                  />
                ) : (
                  <span className="text-[10px] font-mono font-bold text-[#1A73E8]">
                    {displayMatch.homeTeam.slice(0, 3).toUpperCase()}
                  </span>
                )}
              </div>
              <span className="text-xs sm:text-sm font-bold text-white truncate max-w-[100px] sm:max-w-[135px]">
                {displayMatch.homeTeam}
              </span>
            </div>

            <div className="px-3 py-1 rounded-xl bg-[#0B0F17] border border-[#1F2937] text-center shrink-0">
              <div className="text-sm sm:text-base font-mono font-extrabold text-white tabular-nums leading-tight">
                {displayMatch.homeScore} - {displayMatch.awayScore}
              </div>
              <div className="text-[10px] font-mono font-bold text-[#F5B800] uppercase tabular-nums">
                {displayMatch.status === MatchStatus.LIVE
                  ? `${displayMatch.minute}' MIN`
                  : displayMatch.status}
              </div>
            </div>

            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs sm:text-sm font-bold text-white truncate max-w-[100px] sm:max-w-[135px]">
                {displayMatch.awayTeam}
              </span>
              <div className="w-8 h-8 rounded-full bg-[#0B0F17] border border-[#1F2937] flex items-center justify-center shrink-0 overflow-hidden">
                {displayMatch.awayLogo ? (
                  <img
                    src={displayMatch.awayLogo}
                    alt={displayMatch.awayTeam}
                    referrerPolicy="no-referrer"
                    className="w-6 h-6 object-contain"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).style.display = "none";
                    }}
                  />
                ) : (
                  <span className="text-[10px] font-mono font-bold text-emerald-400">
                    {displayMatch.awayTeam.slice(0, 3).toUpperCase()}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Mobile collapsible chat toggle */}
          <button
            type="button"
            onClick={() => setMobileChatOpen((v) => !v)}
            className="md:hidden w-full h-11 rounded-xl bg-[#0B0F17] border border-[#1F2937] text-xs font-bold text-white flex items-center justify-between px-3.5 cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#1A73E8]" />
              Fan Reactions &amp; Live Chat ({mockChats.length})
            </span>
            {mobileChatOpen ? (
              <ChevronUp className="w-4 h-4 text-slate-400" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-400" />
            )}
          </button>
        </div>

        {/* Mobile inline collapsible chat sheet */}
        {mobileChatOpen && (
          <div className="md:hidden border-t border-[#1F2937] bg-[#111827] flex flex-col">
            <div className="flex justify-end px-3 pt-2">
              <button
                type="button"
                onClick={() => setMobileChatOpen(false)}
                className="text-[11px] font-semibold text-slate-400 flex items-center gap-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" /> Hide
              </button>
            </div>
            {renderChatContent()}
          </div>
        )}
      </div>

      {/* COLUMN 2: FAN REACTIONS & LIVE CHAT RAIL (Tablet & Desktop docked) */}
      <div className="hidden md:flex md:col-span-4 xl:col-span-3 bg-[#111827] border border-[#1F2937] rounded-2xl overflow-hidden flex-col">
        {renderChatContent()}
      </div>

      {/* COLUMN 3: ADSGAMON LIVE SPORTSBOOK ODDS & BET SLIP */}
      <div className="md:col-span-12 xl:col-span-3 bg-[#111827] border border-[#1F2937] rounded-2xl p-4 flex flex-col justify-between gap-4">
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#1F2937]">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-[#1A73E8]/15 border border-[#1A73E8]/30 flex items-center justify-center shrink-0">
                <Trophy className="w-4 h-4 text-[#1A73E8]" />
              </div>
              <div className="min-w-0">
                <h3 className="text-xs font-extrabold text-white truncate">
                  AdSGamOn Sportsbook
                </h3>
                <p className="text-[10px] font-mono text-slate-400">
                  Live Match Odds
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenSportsbook}
              className="text-[11px] font-semibold text-[#1A73E8] hover:text-blue-400 whitespace-nowrap shrink-0 cursor-pointer"
            >
              See All
            </button>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span className="truncate font-semibold text-slate-200">
                {displayMatch.homeTeam} vs {displayMatch.awayTeam}
              </span>
              <span className="font-mono text-[#1A73E8] shrink-0">1 X 2</span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(["1", "X", "2"] as const).map((code) => {
                const selected = selectedPick === code;
                const opt = oddsMap[code];
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setSelectedPick(code)}
                    className={`min-h-[52px] rounded-xl border px-2 py-2 flex flex-col items-center justify-center transition-colors cursor-pointer ${
                      selected
                        ? "bg-[#F5B800] border-[#F5B800] text-[#0B0F17]"
                        : "bg-[#0B0F17] border-[#1F2937] text-white hover:border-slate-600"
                    }`}
                  >
                    <span
                      className={`text-[10px] font-bold uppercase ${
                        selected ? "text-[#0B0F17]/75" : "text-slate-400"
                      }`}
                    >
                      {code}
                    </span>
                    <span className="text-sm font-mono font-extrabold tabular-nums">
                      {opt.odds.toFixed(2)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Stake Input + Presets */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <label htmlFor="quick-bet-stake" className="text-slate-400 font-semibold">
                Stake (NGN)
              </label>
              <span className="font-mono text-slate-400 tabular-nums">
                Bal: <b className="text-white">{FORMAT_NGN_COMPACT(walletBalanceNgn)}</b>
              </span>
            </div>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono font-bold text-[#F5B800]">
                ₦
              </span>
              <input
                id="quick-bet-stake"
                type="number"
                min={100}
                step={100}
                value={stakeInput}
                onChange={(e) => setStakeInput(e.target.value)}
                className="w-full h-11 pl-7 pr-3 rounded-xl bg-[#0B0F17] border border-[#1F2937] font-mono text-sm font-bold text-white tabular-nums focus:outline-none focus:border-[#F5B800]"
              />
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {[500, 1000, 2500, 5000].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setStakeInput(String(amt))}
                  className="h-8 rounded-lg bg-[#0B0F17] hover:bg-[#161F31] border border-[#1F2937] text-[10px] font-mono font-bold text-slate-300 hover:text-white tabular-nums cursor-pointer transition-colors"
                >
                  ₦{amt.toLocaleString()}
                </button>
              ))}
            </div>
          </div>

          {/* Payout Summary */}
          <div className="rounded-xl bg-[#0B0F17] border border-[#1F2937] p-3 space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-400">Selection</span>
              <span className="font-semibold text-white truncate max-w-[140px]">
                {activeOdds.label} ({selectedPick})
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-400">Multiplier</span>
              <span className="font-mono font-bold text-[#F5B800] tabular-nums">
                {activeOdds.odds.toFixed(2)}x
              </span>
            </div>
            <div className="flex items-center justify-between pt-1.5 border-t border-[#1F2937]">
              <span className="text-xs font-semibold text-slate-300">Est. Payout</span>
              <span className="text-base font-mono font-extrabold text-emerald-400 tabular-nums">
                {FORMAT_NGN_COMPACT(estPayout)}
              </span>
            </div>
          </div>
        </div>

        <div className="space-y-2">
          {betFeedback && (
            <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[11px] font-semibold flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{betFeedback}</span>
            </div>
          )}

          <button
            type="button"
            id="btn-place-live-bet"
            onClick={handleConfirmBet}
            className="w-full h-11 min-h-[44px] rounded-xl bg-[#F5B800] hover:bg-[#FFCA28] text-[#0B0F17] text-xs font-extrabold tracking-wide cursor-pointer transition-colors"
          >
            Place Live Bet
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onOpenCashout}
              className="h-10 rounded-xl bg-[#0B0F17] hover:bg-[#161F31] border border-[#1F2937] text-xs font-bold text-slate-200 cursor-pointer transition-colors"
            >
              Cashout
            </button>
            <button
              type="button"
              onClick={onOpenSportsbook}
              className="h-10 rounded-xl bg-[#0B0F17] hover:bg-[#161F31] border border-[#1F2937] text-xs font-bold text-[#1A73E8] cursor-pointer transition-colors"
            >
              Full Markets
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
