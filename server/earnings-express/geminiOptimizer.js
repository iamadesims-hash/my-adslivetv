import { GoogleGenAI } from "@google/genai";

const DEFAULT_MODEL = process.env.GEMINI_EARNINGS_MODEL || "gemini-4-neon";

let cachedClient = null;
function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !String(apiKey).trim()) {
    const err = new Error(
      "GEMINI_API_KEY is not configured. Select your paid API key in Settings > Secrets."
    );
    err.statusCode = 503;
    throw err;
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });
  }
  return cachedClient;
}

export async function generateYieldCoach({ profile, quests, config, recentEvents }) {
  const ai = getGeminiClient();
  const model = config?.aiModel || DEFAULT_MODEL;

  const summary = {
    displayName: profile.displayName,
    todayEarnedNgn: profile.todayEarnedNgn,
    totalEarnedNgn: profile.totalEarnedNgn,
    totalCoins: profile.totalCoins,
    currentStreakDays: profile.currentStreakDays,
    dailyCounters: profile.dailyCounters,
    remainingCaps: Object.fromEntries(
      Object.entries(config.rates || {}).map(([key, rule]) => [
        key,
        {
          label: rule.label,
          rewardNgn: rule.rewardNgn,
          rewardCoins: rule.rewardCoins,
          usedToday: profile.dailyCounters?.[key] || 0,
          dailyCap: rule.dailyCap,
          remaining: Math.max(0, Number(rule.dailyCap || 0) - Number(profile.dailyCounters?.[key] || 0)),
        },
      ])
    ),
    quests: quests.map((q) => ({
      title: q.title,
      actionType: q.actionType,
      progress: `${q.progress}/${q.target}`,
      bonusNgn: q.bonusNgn,
      claimed: q.claimed,
    })),
    recentActionCount: recentEvents.length,
  };

  const interaction = await ai.interactions.create({
    model,
    store: false,
    system_instruction:
      "You are the AdSLiveTv Earnings & Rewards Express AI Optimizer. Give concise, high-energy, accurate Nigerian Naira (₦) earning strategies grounded strictly in the user's remaining daily caps, quests, and streak multiplier. Never invent payouts outside the provided rates.",
    input: `Analyze this member's live Earnings Express snapshot and build their optimal next earning plan:\n${JSON.stringify(summary)}`,
    generation_config: {
      thinking_level: "medium",
    },
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: {
        type: "object",
        properties: {
          headline: { type: "string", description: "Short motivational summary under 12 words." },
          estimatedRemainingPotentialNgn: {
            type: "number",
            description: "Realistic NGN still earnable today based strictly on remaining caps & unclaimed quests.",
          },
          focusAction: {
            type: "string",
            description: "One of CLICK, VISIT, WATCH_STREAM, UPLOAD_EXPRESS, DOWNLOAD_EXPRESS.",
          },
          topTips: {
            type: "array",
            items: {
              type: "object",
              properties: {
                title: { type: "string" },
                actionType: { type: "string" },
                detail: { type: "string" },
                estRewardNgn: { type: "number" },
              },
              required: ["title", "actionType", "detail", "estRewardNgn"],
            },
          },
          streakNote: { type: "string" },
        },
        required: ["headline", "estimatedRemainingPotentialNgn", "focusAction", "topTips", "streakNote"],
      },
    },
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error("Gemini 4 Neon returned an empty response.");
  }
  const parsed = JSON.parse(rawText);
  return {
    ...parsed,
    model,
    generatedAt: new Date().toISOString(),
  };
}

export async function evaluateFraudRisk({ profile, recentEvents, config }) {
  const ai = getGeminiClient();
  const model = config?.aiModel || DEFAULT_MODEL;

  const intervals = [];
  for (let i = 1; i < recentEvents.length; i++) {
    const prev = new Date(recentEvents[i - 1].createdAt).getTime();
    const curr = new Date(recentEvents[i].createdAt).getTime();
    if (Number.isFinite(prev) && Number.isFinite(curr)) {
      intervals.push(Math.max(0, Math.round(Math.abs(prev - curr) / 1000)));
    }
  }

  const snapshot = {
    userId: profile.userId,
    displayName: profile.displayName,
    todayEarnedNgn: profile.todayEarnedNgn,
    totalEarnedNgn: profile.totalEarnedNgn,
    dailyCounters: profile.dailyCounters,
    currentStreakDays: profile.currentStreakDays,
    recentEventCount: recentEvents.length,
    interEventGapSeconds: intervals.slice(0, 25),
    eventBreakdown: recentEvents.reduce((acc, ev) => {
      acc[ev.actionType] = (acc[ev.actionType] || 0) + 1;
      return acc;
    }, {}),
    configuredCooldowns: Object.fromEntries(
      Object.entries(config.rates || {}).map(([k, v]) => [k, v.cooldownSec])
    ),
  };

  const interaction = await ai.interactions.create({
    model,
    store: false,
    system_instruction:
      "You are the AdSLiveTv Earnings Express Anti-Fraud & Integrity Auditor. Inspect timing gaps, velocity, cap saturation, and payout concentration. Score risk fairly from 0 (organic human) to 100 (automated farm).",
    input: `Audit this earner's activity telemetry:\n${JSON.stringify(snapshot)}`,
    generation_config: {
      thinking_level: "medium",
    },
    response_format: {
      type: "text",
      mime_type: "application/json",
      schema: {
        type: "object",
        properties: {
          riskScore: { type: "integer", description: "0 to 100 calibrated abuse probability score." },
          verdict: {
            type: "string",
            description: "One of CLEAN, WATCHLIST, HIGH_RISK.",
          },
          reasons: {
            type: "array",
            items: { type: "string" },
          },
          recommendation: { type: "string" },
        },
        required: ["riskScore", "verdict", "reasons", "recommendation"],
      },
    },
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error("Gemini 4 Neon fraud auditor returned an empty response.");
  }
  const parsed = JSON.parse(rawText);
  return {
    riskScore: Math.max(0, Math.min(100, Number(parsed.riskScore) || 0)),
    verdict: ["CLEAN", "WATCHLIST", "HIGH_RISK"].includes(parsed.verdict)
      ? parsed.verdict
      : "WATCHLIST",
    reasons: Array.isArray(parsed.reasons) ? parsed.reasons.slice(0, 5) : [],
    recommendation: String(parsed.recommendation || "Continue standard monitoring."),
    model,
    auditedAt: new Date().toISOString(),
  };
}
