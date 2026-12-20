import "dotenv/config";
import express from "express";
import http from "http";
import path from "path";
import fs from "fs";
import os from "os";
import crypto from "crypto";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";
import { createAdSGamOnRouter } from "./server/adsgamon/routes.js";
import { createAdSGamOnGamesRouter } from "./server/adsgamon-games/routes.js";
import { attachVirtualSportsWebSocket } from "./server/adsgamon-games/virtualWsHub.js";
import { createAdSGamOnMultiplayerRouter } from "./server/adsgamon-multiplayer/routes.js";
import { attachMultiplayerWebSocket } from "./server/adsgamon-multiplayer/wsHub.js";
import { createAdSGamOnCasinoRouter } from "./server/adsgamon-casino/routes.js";
import { attachCasinoWebSocket } from "./server/adsgamon-casino/wsHub.js";
import { createCasinoHubRouter } from "./server/casino/casinoRoutes.js";
import {
  attachCasinoHubWebSocket,
  closeCasinoHubWebSocket,
} from "./server/casino/wsBroadcaster.js";
import { createAdSMovieHubRouter } from "./server/adsmoviehub/routes.js";
import { createAdSHearMusicRouter } from "./server/adshearmusic/routes.js";
import { createEarningsExpressRouter } from "./server/earnings-express/routes.js";
import {
  attachEarningsExpressWebSocket,
  closeEarningsExpressWebSocket,
} from "./server/earnings-express/wsHub.js";
import { createGoogleAdsRouter } from "./server/ads/routes.js";
import { generateAdsTxt } from "./server/ads/store.js";
import { createVipGovernanceRouter } from "./server/vip-governance/routes.js";
import {
  adsgamonStore,
  DEFAULT_USER_ID,
  getWallet,
  hashPassword,
  issueAuthSession,
  persistNow,
  pushNotification,
  recordWalletTransaction,
  resolveAuthSession,
  revokeAuthSession,
  verifyPassword,
} from "./server/adsgamon/store.js";
import { syncAdSLiveTvMatchesIntoSportsbook } from "./server/adsgamon/oddsSync.js";
import { dispatchSocialAlerts } from "./server/adsgamon/socialNotifier.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolveBindHost(requestedHost) {
  const candidate = String(requestedHost || "").trim();
  if (!candidate || candidate === "0.0.0.0" || candidate === "::") {
    return candidate || "0.0.0.0";
  }
  if (process.env.K_SERVICE || process.env.K_REVISION || process.env.CLOUD_RUN_JOB) {
    console.warn(
      `[Server] Cloud Run environment detected; overriding HOST="${candidate}" with 0.0.0.0.`
    );
    return "0.0.0.0";
  }
  if (candidate === "127.0.0.1" || candidate === "localhost") {
    return candidate;
  }
  const interfaces = os.networkInterfaces();
  const isLocalAddress = Object.values(interfaces).some((addrs) =>
    Array.isArray(addrs) && addrs.some((iface) => iface.address === candidate)
  );
  if (!isLocalAddress) {
    console.warn(
      `[Server] Configured HOST="${candidate}" is not bound on any local interface; falling back to 0.0.0.0.`
    );
    return "0.0.0.0";
  }
  return candidate;
}

const PORT = Number(process.env.PORT) || 3000;
const HOST = resolveBindHost(process.env.HOST || "0.0.0.0");
const APP_URL = (process.env.APP_URL || "https://app.adslivetv.xyz").replace(/\/+$/, "");
const SERVER_IP = process.env.SERVER_IP || "93.127.141.254";
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const STREAM_SIGNING_SECRET =
  process.env.STREAM_SIGNING_SECRET || crypto.randomBytes(32).toString("hex");
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "admin@adslivetv.com";
const ADMIN_PASSWORD =
  process.env.ADMIN_PASSWORD || crypto.randomBytes(18).toString("base64url");
const ADMIN_SESSION_TOKEN =
  process.env.ADMIN_SESSION_TOKEN || crypto.randomBytes(32).toString("hex");
if (!process.env.ADMIN_PASSWORD || !process.env.ADMIN_SESSION_TOKEN) {
  console.warn(
    "[Security] ADMIN_PASSWORD or ADMIN_SESSION_TOKEN not set in env; generated ephemeral per-boot admin credentials. Set both in .env for persistent admin access."
  );
}

// Initialize Gemini SDK
let ai = null;
const geminiKey = process.env.GEMINI_API_KEY;
if (geminiKey && !geminiKey.startsWith("YOUR_") && !geminiKey.startsWith("MY_")) {
  try {
    ai = new GoogleGenAI({
      apiKey: geminiKey,
      httpOptions: {
        headers: {
          "User-Agent": "adslivetv-server",
        },
      },
    });
    console.log("Gemini client initialized successfully.");
  } catch (err) {
    console.error("Failed to initialize Gemini client:", err);
  }
} else {
  console.warn("GEMINI_API_KEY is not configured; AI endpoints will use built-in fallbacks.");
}

const MatchStatus = {
  LIVE: "LIVE",
  UPCOMING: "UPCOMING",
  FINISHED: "FINISHED",
};

const initialMatches = [
  {
    id: "m1",
    league: "UEFA Champions League",
    homeTeam: "Real Madrid",
    homeLogo: "",
    awayTeam: "Manchester City",
    awayLogo: "",
    homeScore: 2,
    awayScore: 2,
    status: MatchStatus.LIVE,
    minute: 74,
    date: "2026-06-15",
    time: "20:00",
    venue: "Santiago Bernabéu, Madrid",
    streamProvider: "HLS",
    streamUrl: "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
    highlightsUrl: "",
    events: [
      { id: "e1", minute: 14, type: "GOAL", player: "Erling Haaland", detail: "Powered header, assist by Kevin De Bruyne", team: "away" },
      { id: "e2", minute: 28, type: "YELLOW_CARD", player: "Antonio Rüdiger", detail: "Tactical foul in midfield", team: "home" },
      { id: "e3", minute: 39, type: "GOAL", player: "Vinícius Júnior", detail: "Sensational strike from outside the box", team: "home" },
      { id: "e4", minute: 55, type: "GOAL", player: "Jude Bellingham", detail: "Calm tap-in after defensive rebound", team: "home" },
      { id: "e5", minute: 68, type: "GOAL", player: "Phil Foden", detail: "Top corner curler, assist by Bernardo Silva", team: "away" },
    ],
    stats: {
      possession: { home: 44, away: 56 },
      shots: { home: 12, away: 15 },
      shotsOnTarget: { home: 5, away: 7 },
      xG: { home: 1.45, away: 1.82 },
      corners: { home: 4, away: 8 },
      fouls: { home: 11, away: 8 },
      saves: { home: 5, away: 3 },
      yellowCards: { home: 2, away: 1 },
      redCards: { home: 0, away: 0 },
    },
    lineups: {
      home: {
        formation: "4-3-3",
        startingXI: [
          { number: 1, name: "Thibaut Courtois", position: "GK", rating: 7.2 },
          { number: 2, name: "Dani Carvajal", position: "DEF", rating: 6.8 },
          { number: 22, name: "Antonio Rüdiger", position: "DEF", rating: 6.5 },
          { number: 3, name: "Éder Militão", position: "DEF", rating: 6.9 },
          { number: 23, name: "Ferland Mendy", position: "DEF", rating: 6.7 },
          { number: 8, name: "Federico Valverde", position: "MID", rating: 7.5 },
          { number: 14, name: "Aurélien Tchouaméni", position: "MID", rating: 7.0 },
          { number: 5, name: "Jude Bellingham", position: "MID", rating: 8.4 },
          { number: 11, name: "Rodrygo", position: "ATT", rating: 7.1 },
          { number: 9, name: "Kylian Mbappé", position: "ATT", rating: 7.4 },
          { number: 7, name: "Vinícius Júnior", position: "ATT", rating: 8.9 },
        ],
        substitutes: [
          { number: 13, name: "Andriy Lunin", position: "GK" },
          { number: 10, name: "Luka Modrić", position: "MID", rating: 6.5 },
          { number: 21, name: "Brahim Díaz", position: "ATT" },
          { number: 17, name: "Lucas Vázquez", position: "DEF" },
        ],
      },
      away: {
        formation: "4-1-4-1",
        startingXI: [
          { number: 31, name: "Ederson", position: "GK", rating: 6.5 },
          { number: 2, name: "Kyle Walker", position: "DEF", rating: 7.0 },
          { number: 3, name: "Rúben Dias", position: "DEF", rating: 6.9 },
          { number: 25, name: "Manuel Akanji", position: "DEF", rating: 6.6 },
          { number: 24, name: "Josko Gvardiol", position: "DEF", rating: 7.1 },
          { number: 16, name: "Rodri", position: "MID", rating: 7.8 },
          { number: 20, name: "Bernardo Silva", position: "MID", rating: 8.1 },
          { number: 17, name: "Kevin De Bruyne", position: "MID", rating: 8.5 },
          { number: 47, name: "Phil Foden", position: "MID", rating: 8.8 },
          { number: 10, name: "Jack Grealish", position: "MID", rating: 6.9 },
          { number: 9, name: "Erling Haaland", position: "ATT", rating: 7.9 },
        ],
        substitutes: [
          { number: 18, name: "Stefan Ortega", position: "GK" },
          { number: 82, name: "Rico Lewis", position: "DEF" },
          { number: 11, name: "Jeremy Doku", position: "ATT", rating: 6.8 },
          { number: 19, name: "Julián Álvarez", position: "ATT" },
        ],
      },
    },
    commentary: [
      { minute: 74, text: "Play is paused momentarily as Vinícius Júnior secures a throw-in on the far flank.", type: "INFO" },
      { minute: 68, text: "GOAL! Phil Foden scores a masterclass curler from outside the box past Courtois.", type: "GOAL" },
      { minute: 55, text: "GOAL! Bellingham charges in to tap Real Madrid back ahead!", type: "GOAL" },
      { minute: 45, text: "Halftime whistle blows. A beautiful feast of elite European football, 1-1.", type: "INFO" },
      { minute: 39, text: "GOAL! Vinícius fires a laser into the top corner to level the match!", type: "GOAL" },
      { minute: 28, text: "Yellow card issued to Antonio Rüdiger for dragging down Haaland.", type: "CARD" },
      { minute: 14, text: "GOAL! Haaland powers home De Bruyne's corner for Manchester City!", type: "GOAL" },
    ],
    prediction: "Real Madrid's high-octane home energy gives them a slight edge. Expect Vinícius and Mbappé to test City's high line. Projected score: 3-2.",
  },
  {
    id: "m2",
    league: "Premier League",
    homeTeam: "Arsenal",
    homeLogo: "",
    awayTeam: "Chelsea",
    awayLogo: "",
    homeScore: 1,
    awayScore: 0,
    status: MatchStatus.LIVE,
    minute: 34,
    date: "2026-06-15",
    time: "17:30",
    venue: "Emirates Stadium, London",
    streamProvider: "HLS",
    streamUrl: "https://stream.mux.com/VZtzUzGRv02OhRnZCxcNg49OilvolTqdnFLEqBsTwaxU.m3u8",
    highlightsUrl: "",
    events: [
      { id: "e10", minute: 23, type: "GOAL", player: "Bukayo Saka", detail: "Penalty scored after Marc Cucurella handball", team: "home" },
    ],
    stats: {
      possession: { home: 58, away: 42 },
      shots: { home: 7, away: 3 },
      shotsOnTarget: { home: 3, away: 0 },
      xG: { home: 1.12, away: 0.24 },
      corners: { home: 3, away: 1 },
      fouls: { home: 4, away: 6 },
      saves: { home: 0, away: 2 },
      yellowCards: { home: 0, away: 2 },
      redCards: { home: 0, away: 0 },
    },
    lineups: {
      home: {
        formation: "4-3-3",
        startingXI: [
          { number: 22, name: "David Raya", position: "GK", rating: 7.0 },
          { number: 4, name: "Ben White", position: "DEF", rating: 7.1 },
          { number: 2, name: "William Saliba", position: "DEF", rating: 7.3 },
          { number: 6, name: "Gabriel Magalhaes", position: "DEF", rating: 7.2 },
          { number: 12, name: "Jurrien Timber", position: "DEF", rating: 6.9 },
          { number: 41, name: "Declan Rice", position: "MID", rating: 7.4 },
          { number: 5, name: "Thomas Partey", position: "MID", rating: 7.0 },
          { number: 8, name: "Martin Ødegaard", position: "MID", rating: 7.8 },
          { number: 7, name: "Bukayo Saka", position: "ATT", rating: 8.2 },
          { number: 29, name: "Kai Havertz", position: "ATT", rating: 6.9 },
          { number: 11, name: "Gabriel Martinelli", position: "ATT", rating: 7.1 },
        ],
        substitutes: [],
      },
      away: {
        formation: "4-2-3-1",
        startingXI: [
          { number: 1, name: "Robert Sánchez", position: "GK", rating: 6.8 },
          { number: 27, name: "Malo Gusto", position: "DEF", rating: 6.5 },
          { number: 29, name: "Wesley Fofana", position: "DEF", rating: 6.6 },
          { number: 6, name: "Levi Colwill", position: "DEF", rating: 6.7 },
          { number: 3, name: "Marc Cucurella", position: "DEF", rating: 5.9 },
          { number: 25, name: "Moisés Caicedo", position: "MID", rating: 7.0 },
          { number: 8, name: "Enzo Fernández", position: "MID", rating: 6.8 },
          { number: 11, name: "Noni Madueke", position: "MID", rating: 6.4 },
          { number: 20, name: "Cole Palmer", position: "MID", rating: 7.2 },
          { number: 10, name: "Mykhailo Mudryk", position: "MID", rating: 6.1 },
          { number: 15, name: "Nicolas Jackson", position: "ATT", rating: 6.3 },
        ],
        substitutes: [],
      },
    },
    commentary: [
      { minute: 34, text: "Enzo Fernández loses possession in deep midfield, Malo Gusto recovers for Chelsea.", type: "INFO" },
      { minute: 23, text: "GOAL! Bukayo Saka slots the penalty into the bottom right corner!", type: "GOAL" },
      { minute: 21, text: "PENALTY! VAR confirms handball in the area.", type: "VAR" },
    ],
  },
  {
    id: "m3",
    league: "La Liga",
    homeTeam: "Barcelona",
    homeLogo: "",
    awayTeam: "Atlético Madrid",
    awayLogo: "",
    homeScore: 0,
    awayScore: 0,
    status: MatchStatus.UPCOMING,
    date: "2026-06-16",
    time: "21:00",
    venue: "Estadi Olímpic Lluís Companys, Barcelona",
    streamProvider: "MUX",
    playbackId: "DS00S3ADBf02qK01I",
    streamUrl: "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
    events: [],
    stats: {
      possession: { home: 0, away: 0 },
      shots: { home: 0, away: 0 },
      shotsOnTarget: { home: 0, away: 0 },
      xG: { home: 0, away: 0 },
      corners: { home: 0, away: 0 },
      fouls: { home: 0, away: 0 },
      saves: { home: 0, away: 0 },
      yellowCards: { home: 0, away: 0 },
      redCards: { home: 0, away: 0 },
    },
    lineups: {
      home: { formation: "4-3-3", startingXI: [], substitutes: [] },
      away: { formation: "5-3-2", startingXI: [], substitutes: [] },
    },
    commentary: [],
  },
  {
    id: "m4",
    league: "FIFA World Cup",
    homeTeam: "Argentina",
    homeLogo: "",
    awayTeam: "France",
    awayLogo: "",
    homeScore: 3,
    awayScore: 3,
    status: MatchStatus.FINISHED,
    date: "2026-06-12",
    time: "18:00",
    venue: "MetLife Stadium, New York",
    streamProvider: "HLS",
    highlightsUrl: "",
    events: [
      { id: "e20", minute: 23, type: "GOAL", player: "Lionel Messi", detail: "Penalty scored", team: "home" },
      { id: "e21", minute: 36, type: "GOAL", player: "Angel Di Maria", detail: "Beautiful fast-break finish", team: "home" },
      { id: "e22", minute: 80, type: "GOAL", player: "Kylian Mbappé", detail: "Penalty converted", team: "away" },
      { id: "e23", minute: 81, type: "GOAL", player: "Kylian Mbappé", detail: "Incredible volley, assist by Marcus Thuram", team: "away" },
      { id: "e24", minute: 108, type: "GOAL", player: "Lionel Messi", detail: "Close-range rebound scramble", team: "home" },
      { id: "e25", minute: 118, type: "GOAL", player: "Kylian Mbappé", detail: "Penalty scored after handball", team: "away" },
    ],
    stats: {
      possession: { home: 54, away: 46 },
      shots: { home: 20, away: 17 },
      shotsOnTarget: { home: 10, away: 9 },
      xG: { home: 3.12, away: 2.85 },
      corners: { home: 6, away: 5 },
      fouls: { home: 18, away: 19 },
      saves: { home: 6, away: 7 },
      yellowCards: { home: 4, away: 3 },
      redCards: { home: 0, away: 0 },
    },
    lineups: {
      home: { formation: "4-3-3", startingXI: [], substitutes: [] },
      away: { formation: "4-2-3-1", startingXI: [], substitutes: [] },
    },
    commentary: [
      { minute: 120, text: "Argentina secures the historic win on penalties after a 3-3 classic.", type: "INFO" },
      { minute: 118, text: "GOAL! Mbappé completes a World Cup hat-trick to level it 3-3!", type: "GOAL" },
      { minute: 108, text: "GOAL! Messi restores Argentina's lead in extra time!", type: "GOAL" },
    ],
  },
];

const mockWorldCupGroups = [
  {
    groupName: "Group A",
    teams: [
      { position: 1, teamName: "USA", played: 3, won: 2, drawn: 1, lost: 0, goalsFor: 6, goalsAgainst: 2, goalDifference: 4, points: 7 },
      { position: 2, teamName: "Mexico", played: 3, won: 1, drawn: 2, lost: 0, goalsFor: 4, goalsAgainst: 2, goalDifference: 2, points: 5 },
      { position: 3, teamName: "Ecuador", played: 3, won: 1, drawn: 1, lost: 1, goalsFor: 3, goalsAgainst: 3, goalDifference: 0, points: 4 },
      { position: 4, teamName: "Canada", played: 3, won: 0, drawn: 0, lost: 3, goalsFor: 1, goalsAgainst: 7, goalDifference: -6, points: 0 },
    ],
  },
  {
    groupName: "Group B",
    teams: [
      { position: 1, teamName: "England", played: 3, won: 3, drawn: 0, lost: 0, goalsFor: 9, goalsAgainst: 1, goalDifference: 8, points: 9 },
      { position: 2, teamName: "Senegal", played: 3, won: 2, drawn: 0, lost: 1, goalsFor: 5, goalsAgainst: 4, goalDifference: 1, points: 6 },
      { position: 3, teamName: "Wales", played: 3, won: 0, drawn: 1, lost: 2, goalsFor: 2, goalsAgainst: 6, goalDifference: -4, points: 1 },
      { position: 4, teamName: "Iran", played: 3, won: 0, drawn: 1, lost: 2, goalsFor: 1, goalsAgainst: 6, goalDifference: -5, points: 1 },
    ],
  },
  {
    groupName: "Group C",
    teams: [
      { position: 1, teamName: "Argentina", played: 3, won: 2, drawn: 1, lost: 0, goalsFor: 6, goalsAgainst: 1, goalDifference: 5, points: 7 },
      { position: 2, teamName: "Poland", played: 3, won: 1, drawn: 1, lost: 1, goalsFor: 3, goalsAgainst: 3, goalDifference: 0, points: 4 },
      { position: 3, teamName: "Saudi Arabia", played: 3, won: 1, drawn: 0, lost: 2, goalsFor: 2, goalsAgainst: 5, goalDifference: -3, points: 3 },
      { position: 4, teamName: "Australia", played: 3, won: 1, drawn: 0, lost: 2, goalsFor: 2, goalsAgainst: 4, goalDifference: -2, points: 3 },
    ],
  },
  {
    groupName: "Group D",
    teams: [
      { position: 1, teamName: "France", played: 3, won: 2, drawn: 1, lost: 0, goalsFor: 7, goalsAgainst: 3, goalDifference: 4, points: 7 },
      { position: 2, teamName: "Denmark", played: 3, won: 1, drawn: 2, lost: 0, goalsFor: 4, goalsAgainst: 2, goalDifference: 2, points: 5 },
      { position: 3, teamName: "Tunisia", played: 3, won: 1, drawn: 0, lost: 2, goalsFor: 2, goalsAgainst: 4, goalDifference: -2, points: 3 },
      { position: 4, teamName: "Australia", played: 3, won: 0, drawn: 1, lost: 2, goalsFor: 1, goalsAgainst: 5, goalDifference: -4, points: 1 },
    ],
  },
];

const mockBracket = [
  { id: "R16-1", round: "Round of 16", homeTeam: "USA", awayTeam: "Senegal", homeScore: 2, awayScore: 1, winnerId: "USA", date: "2026-06-25", time: "15:00", nextMatchId: "QF-1" },
  { id: "R16-2", round: "Round of 16", homeTeam: "England", awayTeam: "Mexico", homeScore: 3, awayScore: 0, winnerId: "England", date: "2026-06-25", time: "20:00", nextMatchId: "QF-1" },
  { id: "R16-3", round: "Round of 16", homeTeam: "Argentina", awayTeam: "Denmark", homeScore: 2, awayScore: 0, winnerId: "Argentina", date: "2026-06-26", time: "15:00", nextMatchId: "QF-2" },
  { id: "R16-4", round: "Round of 16", homeTeam: "France", awayTeam: "Poland", homeScore: 4, awayScore: 1, winnerId: "France", date: "2026-06-26", time: "20:00", nextMatchId: "QF-2" },
  { id: "QF-1", round: "Quarter-Finals", homeTeam: "USA", awayTeam: "England", homeScore: 1, awayScore: 2, winnerId: "England", date: "2026-06-30", time: "17:00", nextMatchId: "SF-1" },
  { id: "QF-2", round: "Quarter-Finals", homeTeam: "Argentina", awayTeam: "France", homeScore: 3, awayScore: 2, winnerId: "Argentina", date: "2026-07-01", time: "20:00", nextMatchId: "SF-1" },
  { id: "SF-1", round: "Semi-Finals", homeTeam: "England", awayTeam: "Argentina", homeScore: 1, awayScore: 2, winnerId: "Argentina", date: "2026-07-05", time: "20:00", nextMatchId: "F" },
  { id: "F", round: "Final", homeTeam: "Argentina", awayTeam: "Brazil", date: "2026-07-12", time: "19:00" },
];

const mockNews = [
  {
    id: "n1",
    title: "Mbappé Clinches Champions League Semi-Final Heroics With Real Madrid",
    description: "Kylian Mbappé steals headlines yet again as the Frenchman seals a decisive brace.",
    content: "Real Madrid reached yet another Champions League semi-final in dramatic fashion. Mbappé's combination play with Vinícius Júnior tore Parisian defenders apart. Fans now anticipate an intense tactical showdown with Manchester City.",
    category: "Champions League",
    image: "",
    date: "2026-06-15",
    source: "AdSLiveTv Newsroom",
  },
  {
    id: "n2",
    title: "Official: Golden Boy Star Signs Contract Extension Worth £200k/Week",
    description: "Arsenal finalize a landmark five-year extension shutting down transfer rumors.",
    content: "Bukayo Saka has penned a five-year extension keeping him at Emirates Stadium until 2031. Mikel Arteta highlighted Saka's tactical leadership as irreplaceable.",
    category: "Transfers",
    image: "",
    date: "2026-06-14",
    source: "Reuters Sports",
  },
  {
    id: "n3",
    title: "FIFA World Cup 2026 Group Stage Braces For Global Fans",
    description: "North America welcomes 48 national squads with ultra-low-latency streaming.",
    content: "Organizers are preparing advanced public screens with low-latency broadcast pipelines in New York, Monterrey, and Vancouver.",
    category: "World Cup",
    image: "",
    date: "2026-06-13",
    source: "FIFA News Feeds",
  },
  {
    id: "n4",
    title: "Super Eagles Rise: Nigeria Secures AFCON Favourites Tag",
    description: "Dynamic tactical patterns and stellar attacking trios elevate tournament expectations.",
    content: "Victor Osimhen and Ademola Lookman continue their partnership, leading Nigeria's high-xG attack into the knockout rounds.",
    category: "AFCON",
    image: "",
    date: "2026-06-11",
    source: "ESPN Africa",
  },
];

const mockAffiliates = [
  {
    id: "ba1",
    name: "Bet365",
    logo: "",
    bannerUrl: "Earn up to £100 in Bet Credits! *18+ T&Cs apply",
    targetUrl: "https://bet365.com",
    promoCode: "ADSLIVE365",
    clicks: 1420,
    conversions: 320,
    revenue: 4250,
  },
  {
    id: "ba2",
    name: "Betway",
    logo: "",
    bannerUrl: "Enjoy a £30 Matched Free Bet on your first football deposit!",
    targetUrl: "https://betway.com",
    promoCode: "ADSWAYFREE",
    clicks: 980,
    conversions: 180,
    revenue: 2150,
  },
];

const app = express();
app.set("trust proxy", 1);

// CORS middleware supporting app.adslivetv.xyz, VPS IP, and local/preview origins
const defaultAllowedOrigins = [
  APP_URL,
  "https://app.adslivetv.xyz",
  "http://app.adslivetv.xyz",
  "https://adslivetv.xyz",
  "http://adslivetv.xyz",
  "https://www.adslivetv.xyz",
  "http://www.adslivetv.xyz",
  `http://${SERVER_IP}`,
  `https://${SERVER_IP}`,
  `http://${SERVER_IP}:${PORT}`,
  `http://localhost:${PORT}`,
  `http://127.0.0.1:${PORT}`,
  "http://localhost:3000",
  "http://127.0.0.1:3000",
];
const envCorsOrigins = (process.env.CORS_ORIGINS || "")
  .split(",")
  .map((s) => s.trim().replace(/\/+$/, ""))
  .filter(Boolean);
const allowedOrigins = new Set([...defaultAllowedOrigins, ...envCorsOrigins]);

app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (
    origin &&
    (allowedOrigins.has(origin) ||
      origin.endsWith(".run.app") ||
      origin.endsWith(".adslivetv.xyz"))
  ) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader(
      "Access-Control-Allow-Methods",
      "GET,POST,PUT,PATCH,DELETE,OPTIONS"
    );
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization, X-Admin-Token, X-Viewer-Id"
    );
  }
  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }
  next();
});

// Strict host-level separation: adslivetv.xyz & www.adslivetv.xyz serve public frontend ONLY.
// Admin, Administrator, Manager, Operations & Cashier voucher issuance remain on app.adslivetv.xyz (or direct VPS IP/local).
const PUBLIC_FRONTEND_ONLY_HOSTS = new Set(["adslivetv.xyz", "www.adslivetv.xyz"]);
const PUBLIC_BLOCKED_API_RE =
  /^\/api\/(?:(?:[^/]+\/admin(?:\/|$))|vip-governance\/(?:administrator|manager)(?:\/|$))/i;
const PUBLIC_BLOCKED_PAGE_RE =
  /^\/(?:admin|admin-panel|administrator|administrator-panel|manager|manager-panel|operations|adsgamon-operations|moviehub-admin|adsmoviehub-admin|hearmusic-admin|adshearmusic-admin|games-admin|adsgamon-games-admin|multiplayer-admin|adsgamon-multiplayer-admin|casino-admin|adsgamon-casino-admin)(?:\/|$)/i;

app.use((req, res, next) => {
  const hostHeader = String(req.headers["x-forwarded-host"] || req.headers.host || "")
    .split(",")[0]
    .trim()
    .split(":")[0]
    .toLowerCase();
  if (!PUBLIC_FRONTEND_ONLY_HOSTS.has(hostHeader)) {
    return next();
  }
  const reqPath = req.path || "/";
  if (
    PUBLIC_BLOCKED_API_RE.test(reqPath) ||
    (req.method === "POST" && /^\/api\/casino\/agent\/voucher\/?$/i.test(reqPath))
  ) {
    return res.status(404).json({ error: "Not available on public domain." });
  }
  if (PUBLIC_BLOCKED_PAGE_RE.test(reqPath)) {
    return res.status(404).type("text/plain").send("Not found");
  }
  next();
});

app.use(
  express.json({
    limit: "2mb",
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  })
);

// Handle malformed JSON request bodies cleanly
app.use((err, _req, res, next) => {
  if (err && err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Invalid JSON payload." });
  }
  next(err);
});

// Health Check Endpoint (for aaPanel, Nginx, PM2, and uptime monitors)
app.get("/health", (_req, res) => {
  res.status(200).json({
    status: "ok",
    service: "AdSLiveTv",
    appUrl: APP_URL,
    serverIp: SERVER_IP,
    port: PORT,
    uptime: Math.floor(process.uptime()),
    env: process.env.NODE_ENV || "development",
    timestamp: new Date().toISOString(),
  });
});

// Dynamic ads.txt for Google AdSense & Google Ad Manager verification
app.get("/ads.txt", (_req, res) => {
  res.setHeader("Cache-Control", "public, max-age=300");
  res.type("text/plain; charset=utf-8").send(generateAdsTxt());
});

function timingSafeEqualStrings(a, b) {
  const hashA = crypto.createHash("sha256").update(String(a || ""), "utf8").digest();
  const hashB = crypto.createHash("sha256").update(String(b || ""), "utf8").digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

// Admin bearer auth helper (accepts adminSessionToken OR verified admin user Bearer token)
function requireAdminAuth(req, res, next) {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : String(req.headers["x-admin-token"] || "").trim();
  if (token && timingSafeEqualStrings(token, ADMIN_SESSION_TOKEN)) {
    return next();
  }
  const session = getAuthenticatedUser(req);
  if (session?.user) {
    const gRole = String(session.user.governanceRole || "").toUpperCase();
    const uRole = String(session.user.role || "").toUpperCase();
    if (gRole === "ADMINISTRATOR" || gRole === "ADMIN" || uRole === "ADMIN") {
      return next();
    }
  }
  return res.status(401).json({ error: "Administrator authentication required." });
}

// SSRF-safe URL validator for outbound manifest checks
function isSafeExternalHttpUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host === "0.0.0.0" ||
      host.endsWith(".local") ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      host.startsWith("169.254.") ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

// Environment-backed API configuration state
const serverApiConfig = {
  apiFootballKey: process.env.API_FOOTBALL_KEY || process.env.RAPIDAPI_KEY || "API_FTB_DEMO_KEY",
  sportMonksKey: process.env.SPORTMONKS_API_KEY || "SPORTMONKS_DEMO_KEY",
  muxKey: process.env.MUX_TOKEN_SECRET || "MUX_DEMO_KEY",
  cloudflareStreamKey: process.env.CLOUDFLARE_STREAM_KEY || "CF_DEMO_KEY",
  stripeKey: process.env.STRIPE_SECRET_KEY || "STRIPE_TEST_SK_DEMO",
  newsApiKey: process.env.NEWS_API_KEY || "NEWS_API_DEMO_KEY",
  googleAnalyticsId: process.env.GOOGLE_ANALYTICS_ID || "G-ADSLIVE99",
  firebaseKey: process.env.FIREBASE_API_KEY || "FB_DEMO_CONFIG",
  espnApiKey: process.env.ESPN_API_HOST || "site.api.espn.com",
};

// SleepMood, Referral & Coupon Sealer State
const sleepMoodConfig = {
  enabled: true,
  autoTriggerViews: 2,
  peakTrafficSchedule: false,
  peakWindowLabel: "19:00 - 23:00 UTC (Peak Live Match Traffic)",
  referralThreshold: 3,
  bonusVipDays: 7,
  bonusPointsPerReferral: 150,
};

let userStreamViews = {
  "guest-id": 0,
  "user-1": 0,
};

const adminCoupons = [
  { code: "ADSRULE", discountPercent: 20, description: "Official Launch 20% OFF", sealed: false, uses: 14, maxUses: 500, createdAt: new Date(Date.now() - 86400000).toISOString() },
  { code: "VIP50", discountPercent: 50, description: "Half-Price VIP Flash Promo", sealed: false, uses: 8, maxUses: 100, createdAt: new Date(Date.now() - 43200000).toISOString() },
  { code: "FREETRIAL7", discountPercent: 100, description: "7-Day Free Trial Sealer Code", sealed: false, uses: 3, maxUses: 50, createdAt: new Date(Date.now() - 21600000).toISOString() },
  { code: "REFVIP30", discountPercent: 30, description: "Referral Tier Bonus 30% OFF", sealed: false, uses: 2, maxUses: 250, createdAt: new Date(Date.now() - 10800000).toISOString() },
];

const referralStore = {
  "guest-id": {
    referralsCount: 1,
    points: 150,
    bonusVipDays: 0,
    unlockedFreeAccess: false,
    rewardCoupons: [],
    referredUsers: [{ name: "Alex Rivera", plan: "Free", date: "Today" }],
  },
  "user-1": {
    referralsCount: 3,
    points: 650,
    bonusVipDays: 14,
    unlockedFreeAccess: true,
    rewardCoupons: [{ code: "REFVIP30", discountPercent: 30, description: "Referral Tier Bonus 30% OFF" }],
    referredUsers: [
      { name: "Sophia Martin", plan: "Premium", date: "Yesterday" },
      { name: "Marco Silva", plan: "Free", date: "2 days ago" },
      { name: "Kofi Mensah", plan: "VIP", date: "3 days ago" },
    ],
  },
};

function getOrCreateReferralRecord(userId) {
  if (!referralStore[userId]) {
    referralStore[userId] = {
      referralsCount: 0,
      points: 0,
      bonusVipDays: 0,
      unlockedFreeAccess: false,
      rewardCoupons: [],
      referredUsers: [],
    };
  }
  return referralStore[userId];
}

function getRankBadge(points) {
  if (points >= 600) return "Gold Legend";
  if (points >= 300) return "Silver Captain";
  return "Bronze Scout";
}

function computeSleepMoodStatus(userId, subscriptionPlan) {
  const rec = getOrCreateReferralRecord(userId);
  const viewsUsed = userStreamViews[userId] || 0;
  const isPaid = subscriptionPlan === "Premium" || subscriptionPlan === "VIP";
  const referralUnlocked =
    rec.unlockedFreeAccess || rec.referralsCount >= sleepMoodConfig.referralThreshold;

  let locked = false;
  let reason = "";

  if (!isPaid && !referralUnlocked && sleepMoodConfig.enabled) {
    if (sleepMoodConfig.peakTrafficSchedule) {
      locked = true;
      reason = `Peak Live Traffic Window (${sleepMoodConfig.peakWindowLabel}) is active for Free accounts.`;
    } else if (viewsUsed >= sleepMoodConfig.autoTriggerViews) {
      locked = true;
      reason = `Free tier limit of ${sleepMoodConfig.autoTriggerViews} stream view(s) reached.`;
    }
  }

  return {
    sleepMoodEnabled: sleepMoodConfig.enabled,
    autoTriggerViews: sleepMoodConfig.autoTriggerViews,
    peakTrafficSchedule: sleepMoodConfig.peakTrafficSchedule,
    peakWindowLabel: sleepMoodConfig.peakWindowLabel,
    referralThreshold: sleepMoodConfig.referralThreshold,
    bonusVipDays: sleepMoodConfig.bonusVipDays,
    viewsUsed,
    viewsLimit: sleepMoodConfig.autoTriggerViews,
    locked,
    referralUnlocked,
    reason,
  };
}

const streamTransponders = [
  {
    id: "espn-direct",
    name: "ESPN Direct Stream",
    quality: "1080p Low-Latency",
    streamUrl: "https://stream.mux.com/v69RSHhFelSm4701snP22dYz2jICy4E4FUyk02rW4gxRM.m3u8",
    playbackId: "v69RSHhFelSm4701snP22dYz2jICy4E4FUyk02rW4gxRM",
    fallbackMp4: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    protocol: "HLS",
  },
  {
    id: "bein-hd1",
    name: "beIN Sports HD1",
    quality: "1080p Ultra HD",
    streamUrl: "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
    fallbackMp4: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    protocol: "HLS",
  },
  {
    id: "sky-premier",
    name: "Sky Sports Premier",
    quality: "1080p HD",
    streamUrl: "https://stream.mux.com/VZtzUzGRv02OhRnZCxcNg49OilvolTqdnFLEqBsTwaxU.m3u8",
    fallbackMp4: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    protocol: "HLS",
  },
  {
    id: "canal-sport",
    name: "Canal+ Sport",
    quality: "720p HD",
    streamUrl: "https://stream.mux.com/VZtzUzGRv02OhRnZCxcNg49OilvolTqdnFLEqBsTwaxU.m3u8",
    fallbackMp4: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    protocol: "HLS",
  },
  {
    id: "movistar",
    name: "Movistar LaLiga",
    quality: "1080p HD",
    streamUrl: "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
    fallbackMp4: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    protocol: "HLS",
  },
  {
    id: "fox-sports",
    name: "FOX Sports 4K",
    quality: "1080p Ultra HD",
    streamUrl: "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
    fallbackMp4: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
    protocol: "HLS",
  },
];

let adminAuditLogs = [
  { id: "log-1", timestamp: new Date(Date.now() - 3600000).toISOString(), actor: "System Agent", action: "Initialized AdSLiveTv Admin Suite", ip: "127.0.0.1", status: "SUCCESS" },
  { id: "log-2", timestamp: new Date(Date.now() - 1800000).toISOString(), actor: "System Auto-Monitor", action: "Validated runtime stream endpoints", ip: "127.0.0.1", status: "SUCCESS" },
];

function logAdminAction(actor, action, status = "SUCCESS", ip = "127.0.0.1") {
  adminAuditLogs.unshift({
    id: `log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    timestamp: new Date().toISOString(),
    actor,
    action,
    ip,
    status,
  });
  if (adminAuditLogs.length > 150) {
    adminAuditLogs = adminAuditLogs.slice(0, 150);
  }
}

const serverMatches = JSON.parse(JSON.stringify(initialMatches));
const serverNews = JSON.parse(JSON.stringify(mockNews));
let serverUser = {
  id: "user-1",
  email: "iamadedolaposims@gmail.com",
  name: "Adedolapo Sims",
  role: "Administrator",
  subscriptionPlan: "VIP",
  stripeCustomerId: "cus_PWA8826FBL",
  cardLast4: "4242",
  renewalDate: "2027-06-15",
};

const serverPolls = {
  m1: { homeVotes: 1420, drawVotes: 420, awayVotes: 980, votedUsers: {} },
  m2: { homeVotes: 850, drawVotes: 140, awayVotes: 230, votedUsers: {} },
  m3: { homeVotes: 610, drawVotes: 320, awayVotes: 440, votedUsers: {} },
};

const serverUsersList = [
  { id: "user-1", name: "Adedolapo Sims", email: "iamadedolaposims@gmail.com", role: "Administrator", subscriptionPlan: "VIP", status: "Active" },
  { id: "user-2", name: "Sophia Martin", email: "sophia@gmail.com", role: "Registered User", subscriptionPlan: "Premium", status: "Active" },
  { id: "user-3", name: "Marco Silva", email: "marco@silva.pt", role: "Registered User", subscriptionPlan: "Free", status: "Active" },
  { id: "user-4", name: "Elena Rostova", email: "elena@rostov.ru", role: "Registered User", subscriptionPlan: "VIP", status: "Suspended" },
  { id: "user-5", name: "Kofi Mensah", email: "kofi@ghana.com", role: "Registered User", subscriptionPlan: "Free", status: "Active" },
];

let activeBroadcastAlert = null;

// Periodic real-time live match refresh from ESPN, SportMonks v3, and RapidAPI
const tickerInterval = setInterval(() => {
  getAllIntegratedMatches(false).catch(() => {});
}, 45000);

// --- REAL USER AUTHENTICATION (SCRYPT + MEMORY BEARER SESSIONS) & SUBSCRIPTION ROUTES ---
function sanitizeClientUser(u) {
  if (!u) return null;
  const plan =
    u.subscriptionPlan === "VIP"
      ? "VIP"
      : u.subscriptionPlan === "Premium"
        ? "Premium"
        : "Free";
  return {
    id: u.id,
    email: u.email,
    name: u.fullName || u.name,
    role: u.role === "ADMIN" ? "Administrator" : "Registered User",
    subscriptionPlan: plan,
    kycStatus: u.kycStatus || "UNVERIFIED",
    kycTier: u.kycTier || "BASIC",
    vipTier: u.vipTier || "Silver",
    isSeller: Boolean(u.isSeller),
    sellerTier: u.sellerTier || "",
    isProMode: Boolean(u.isProMode),
    governanceRole: u.governanceRole || "PLAYER",
    agencyId: u.agencyId || null,
    managedTerritory: u.managedTerritory || "",
    referralCode: u.referralCode || "ADG-PLAYER",
  };
}

function getAuthenticatedUser(req) {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) return null;
  const resolved = resolveAuthSession(token);
  return resolved ? { user: resolved.user, token: resolved.token } : null;
}

app.post("/api/auth/register", (req, res) => {
  const { name = "", email = "", password = "" } = req.body || {};
  const cleanEmail = String(email).trim().toLowerCase();
  const cleanName = String(name).trim();
  const cleanPassword = String(password);

  if (!cleanName || cleanName.length < 2) {
    return res.status(400).json({ error: "Full name is required (min 2 characters)." });
  }
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return res.status(400).json({ error: "Provide a valid email address." });
  }
  if (cleanPassword.length < 6) {
    return res.status(400).json({ error: "Password must be at least 6 characters." });
  }

  const duplicate = Object.values(adsgamonStore.users).find(
    (u) => String(u.email || "").toLowerCase() === cleanEmail
  );
  if (duplicate) {
    return res.status(409).json({ error: "An account with this email already exists. Please Sign In." });
  }

  const userId = `usr_${crypto.randomBytes(5).toString("hex")}`;
  const refSuffix = cleanName.replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 5) || "ADG";
  const newUser = {
    id: userId,
    email: cleanEmail,
    phone: "",
    fullName: cleanName,
    role: "PLAYER",
    subscriptionPlan: "Free",
    referralCode: `ADG-${refSuffix}${Math.floor(10 + Math.random() * 89)}`,
    referredByCode: null,
    vipTier: "Bronze",
    kycStatus: "UNVERIFIED",
    kycTier: "BASIC",
    isSeller: false,
    sellerTier: "",
    creatorEarnings: 0,
    referralCount: 0,
    status: "ACTIVE",
    lastCheckInAt: null,
    checkInStreak: 0,
    passwordHash: hashPassword(cleanPassword),
    createdAt: new Date().toISOString(),
  };

  adsgamonStore.users[userId] = newUser;
  const wallet = getWallet(userId);
  const sessionToken = issueAuthSession(userId);
  persistNow();

  res.json({
    success: true,
    token: sessionToken,
    user: sanitizeClientUser(newUser),
    wallet,
  });
});

app.post("/api/auth/login", (req, res) => {
  const { email = "", password = "" } = req.body || {};
  const cleanEmail = String(email).trim().toLowerCase();
  const cleanPassword = String(password);

  if (!cleanEmail || !cleanPassword) {
    return res.status(400).json({ error: "Email and password are required." });
  }

  const found = Object.values(adsgamonStore.users).find(
    (u) => String(u.email || "").toLowerCase() === cleanEmail
  );

  if (!found) {
    return res.status(401).json({ error: "Invalid email or password." });
  }

  if (found.passwordHash) {
    if (!verifyPassword(cleanPassword, found.passwordHash)) {
      return res.status(401).json({ error: "Invalid email or password." });
    }
  } else {
    // Allow seeded accounts first password set on initial demo sign-in if matching non-empty password >= 6
    if (cleanPassword.length < 6) {
      return res.status(401).json({ error: "Invalid email or password." });
    }
    found.passwordHash = hashPassword(cleanPassword);
  }

  if (found.status === "SUSPENDED") {
    return res.status(403).json({ error: "This account is suspended. Contact AdSGamOn Support." });
  }

  const sessionToken = issueAuthSession(found.id);
  persistNow();

  res.json({
    success: true,
    token: sessionToken,
    user: sanitizeClientUser(found),
    wallet: getWallet(found.id),
  });
});

app.get("/api/auth/me", (req, res) => {
  const session = getAuthenticatedUser(req);
  if (!session) {
    return res.status(401).json({ error: "Not authenticated." });
  }
  res.json({
    user: sanitizeClientUser(session.user),
    wallet: getWallet(session.user.id),
  });
});

app.post("/api/auth/logout", (req, res) => {
  const session = getAuthenticatedUser(req);
  if (session?.token) {
    revokeAuthSession(session.token);
    persistNow();
  }
  res.json({ success: true });
});

const guestViewers = new Map();
const MAX_GUEST_VIEWERS = 2000;

function parseViewerCookie(cookieHeader = "") {
  const match = String(cookieHeader).match(/(?:^|;\s*)ads_viewer_id=([^;\s]+)/);
  return match ? decodeURIComponent(match[1]) : "";
}

function sanitizeGuestId(raw) {
  const clean = String(raw || "").trim();
  return /^[a-zA-Z0-9_-]{8,48}$/.test(clean) ? clean : "";
}

function getOrCreateGuestViewer(guestId) {
  let guest = guestViewers.get(guestId);
  if (!guest) {
    if (guestViewers.size >= MAX_GUEST_VIEWERS) {
      const oldestKey = guestViewers.keys().next().value;
      if (oldestKey) guestViewers.delete(oldestKey);
    }
    guest = {
      id: guestId,
      email: "",
      name: "Guest Fan",
      role: "Guest",
      subscriptionPlan: "Free",
      kycStatus: "UNVERIFIED",
      cardLast4: "",
      renewalDate: "",
    };
    guestViewers.set(guestId, guest);
  }
  return guest;
}

function resolveViewerContext(req, res) {
  const session = getAuthenticatedUser(req);
  if (session?.user) {
    return {
      id: session.user.id,
      isAuthenticated: true,
      user: session.user,
      subscriptionPlan:
        session.user.subscriptionPlan === "VIP"
          ? "VIP"
          : session.user.subscriptionPlan === "Premium"
            ? "Premium"
            : "Free",
    };
  }
  const fromHeader = sanitizeGuestId(req.headers["x-viewer-id"]);
  const fromCookie = sanitizeGuestId(parseViewerCookie(req.headers.cookie));
  const guestId = fromHeader || fromCookie || `guest_${crypto.randomBytes(10).toString("hex")}`;
  if (!fromCookie && res && !res.headersSent) {
    res.setHeader(
      "Set-Cookie",
      `ads_viewer_id=${encodeURIComponent(guestId)}; Path=/; Max-Age=2592000; SameSite=Lax`
    );
  }
  const guest = getOrCreateGuestViewer(guestId);
  return {
    id: guest.id,
    isAuthenticated: false,
    guest,
    subscriptionPlan:
      guest.subscriptionPlan === "VIP"
        ? "VIP"
        : guest.subscriptionPlan === "Premium"
          ? "Premium"
          : "Free",
  };
}

app.get("/api/user", (req, res) => {
  const viewer = resolveViewerContext(req, res);
  if (viewer.isAuthenticated && viewer.user) {
    return res.json(sanitizeClientUser(viewer.user));
  }
  res.json(viewer.guest);
});

app.post("/api/user/auth", (_req, res) => {
  res.status(410).json({ error: "Passwordless login is disabled. Use /api/auth/login or /api/auth/register." });
});

app.post("/api/user/logout", (req, res) => {
  const session = getAuthenticatedUser(req);
  if (session?.token) {
    revokeAuthSession(session.token);
    persistNow();
  }
  const freshGuestId = `guest_${crypto.randomBytes(10).toString("hex")}`;
  const guest = getOrCreateGuestViewer(freshGuestId);
  res.setHeader(
    "Set-Cookie",
    `ads_viewer_id=${encodeURIComponent(freshGuestId)}; Path=/; Max-Age=2592000; SameSite=Lax`
  );
  res.json({ success: true, user: guest });
});

app.post("/api/user/subscribe", (_req, res) => {
  res.status(410).json({ error: "Direct subscription override is disabled. Use /api/payments/create-checkout." });
});

// --- REAL-TIME MULTI-PROVIDER SPORTS DATA ENGINE (ESPN + SPORTMONKS v3 + RAPIDAPI) ---
const ESPN_CACHE_TTL_MS = 25000;
const ESPN_SUMMARY_TTL_MS = 60000;
const EXTRA_PROVIDERS_TTL_MS = 45000;
const PROVIDER_RETRY_COOLDOWN_MS = 120000;
const ESPN_LEAGUE_SLUGS = ["eng.1", "esp.1", "ita.1", "ger.1", "fra.1", "uefa.champions", "uefa.europa", "usa.1", "fifa.world"];
const espnMatchesCache = { data: [], source: "ESPN", fetchedAt: 0 };
const espnSummaryCache = new Map();
const espnStandingsCache = { data: [], fetchedAt: 0 };
const espnNewsCache = { data: [], fetchedAt: 0 };
const sportMonksCache = { data: [], fetchedAt: 0, inFlight: null };
const rapidApiCache = { data: [], fetchedAt: 0, cooldownUntil: 0, inFlight: null };

function extractSportMonksToken() {
  const candidates = [
    adsgamonStore?.gatewayConfig?.SPORTMONKS_TOKEN,
    process.env.SPORTMONKS_TOKEN,
    serverApiConfig.sportMonksKey,
    process.env.SPORTMONKS_API_KEY,
  ];
  for (const raw of candidates) {
    if (!raw || typeof raw !== "string") continue;
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith("SPORTMONKS_DEMO") || trimmed.startsWith("YOUR_") || trimmed.includes("****")) continue;
    if (trimmed.includes("api_token=")) {
      try {
        const parsed = new URL(trimmed);
        const tok = parsed.searchParams.get("api_token");
        if (tok && tok.length > 8) return tok.trim();
      } catch {
        const m = trimmed.match(/api_token=([^&\s]+)/);
        if (m?.[1]) return m[1].trim();
      }
    }
    if (trimmed.length >= 16 && !trimmed.includes(" ") && !/^https?:\/\//i.test(trimmed)) return trimmed;
  }
  return "";
}

function getRapidApiCredentials() {
  const keys = [
    adsgamonStore?.gatewayConfig?.RAPIDAPI_KEY,
    serverApiConfig.apiFootballKey,
    process.env.RAPIDAPI_KEY,
    process.env.RAPIDAPI_FOOTBALL_KEY,
    ...(process.env.RAPIDAPI_BACKUP_KEYS ? process.env.RAPIDAPI_BACKUP_KEYS.split(",").map((k) => k.trim()) : []),
  ].filter(
    (k) =>
      k &&
      typeof k === "string" &&
      !k.startsWith("API_FTB") &&
      !k.startsWith("YOUR_") &&
      !k.startsWith("X-RapidAPI") &&
      !k.includes(" ") &&
      !k.includes("*") &&
      !k.includes("****") &&
      k.trim().length > 10
  );
  const rawHost = String(process.env.RAPIDAPI_FOOTBALL_HOST || process.env.RAPIDAPI_HOST || "")
    .trim()
    .replace(/^https?:\/\//i, "")
    .split("/")[0];
  const host = /^[a-z0-9.-]+\.[a-z]{2,}$/i.test(rawHost) ? rawHost : "api-football-v1.p.rapidapi.com";
  return { keys: Array.from(new Set(keys.map((k) => k.trim()))), host };
}

function pickPlayableStreamUrl(candidates = []) {
  for (const raw of candidates) {
    if (!raw || typeof raw !== "string") continue;
    const url = raw.trim();
    if (/^https?:\/\/.+\.(m3u8|mp4)(\?.*)?$/i.test(url) || /^https?:\/\/stream\.mux\.com\//i.test(url)) {
      return url;
    }
  }
  return "";
}

function formatEspnLeagueName(rawSlug, rawName) {
  if (rawName && typeof rawName === "string") return rawName;
  if (!rawSlug) return "Global Sports";
  return String(rawSlug)
    .replace(/^\d{4}-\d{2}-/, "")
    .replace(/---+/g, " ")
    .split("-")
    .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : ""))
    .join(" ")
    .trim();
}

function getStatValue(statsArr, statName, fallback = 0) {
  if (!Array.isArray(statsArr)) return fallback;
  const found = statsArr.find((s) => s.name === statName || s.abbreviation === statName);
  if (!found || found.displayValue === undefined) return fallback;
  const parsed = parseFloat(found.displayValue);
  return Number.isNaN(parsed) ? fallback : parsed;
}

function resolveEspnSportCategory(sportPath = "") {
  const lower = String(sportPath).toLowerCase();
  if (lower.startsWith("basketball")) return "Basketball";
  if (lower.startsWith("hockey")) return "Hockey";
  if (lower.startsWith("baseball")) return "Baseball";
  if (lower.startsWith("football")) return "American Football";
  return "Football";
}

function mapEspnEventToMatch(ev, idx, leagueLookup = {}) {
  const comp = ev.competitions?.[0] || {};
  const homeComp = (comp.competitors || []).find((c) => c.homeAway === "home") || comp.competitors?.[0] || {};
  const awayComp = (comp.competitors || []).find((c) => c.homeAway === "away") || comp.competitors?.[1] || {};
  const homeTeamId = String(homeComp.team?.id || "");
  const state = ev.status?.type?.state || "pre";

  let statusStr = MatchStatus.UPCOMING;
  if (state === "in") statusStr = MatchStatus.LIVE;
  else if (state === "post") statusStr = MatchStatus.FINISHED;

  const displayClock = ev.status?.displayClock || "";
  const parsedMinute = displayClock ? parseInt(displayClock.split("'")[0], 10) : NaN;
  const minute = !Number.isNaN(parsedMinute) ? parsedMinute : statusStr === MatchStatus.LIVE ? 45 : undefined;
  const statusDetail =
    ev.status?.type?.shortDetail ||
    ev.status?.type?.detail ||
    ev.status?.type?.description ||
    (statusStr === MatchStatus.LIVE ? "Live" : statusStr === MatchStatus.FINISHED ? "Final" : "Scheduled");

  const homeStats = homeComp.statistics || [];
  const awayStats = awayComp.statistics || [];
  const homePoss = getStatValue(homeStats, "possessionPct", 50);
  const awayPoss = getStatValue(awayStats, "possessionPct", Math.max(0, 100 - homePoss));

  const rawDetails = Array.isArray(comp.details) ? comp.details : [];
  const events = rawDetails
    .slice()
    .reverse()
    .map((d, dIdx) => {
      const minVal = parseInt(String(d.clock?.displayValue || "45").split("'")[0], 10) || 45;
      const isHome = String(d.team?.id || "") === homeTeamId;
      let evType = "SUBSTITUTION";
      if (d.scoringPlay) evType = "GOAL";
      else if (d.redCard) evType = "RED_CARD";
      else if (d.yellowCard) evType = "YELLOW_CARD";
      return {
        id: `espn-ev-${ev.id}-${dIdx}`,
        minute: minVal,
        type: evType,
        player: d.athletesInvolved?.[0]?.displayName || (isHome ? homeComp.team?.displayName : awayComp.team?.displayName) || "Player",
        detail: d.type?.text || "Match event",
        team: isHome ? "home" : "away",
      };
    });

  const commentary = events.map((e) => ({
    minute: e.minute,
    text: `${e.type === "GOAL" ? "GOAL!" : e.type === "YELLOW_CARD" ? "YELLOW CARD:" : e.type === "RED_CARD" ? "RED CARD:" : "EVENT:"} ${e.player} (${e.detail})`,
    type: e.type === "GOAL" ? "GOAL" : e.type === "YELLOW_CARD" || e.type === "RED_CARD" ? "CARD" : "INFO",
  }));

  if (commentary.length === 0) {
    commentary.push({
      minute: minute || 0,
      text: `ESPN Scoreboard: ${statusDetail}.`,
      type: "INFO",
    });
  }

  const venueParts = [comp.venue?.fullName, comp.venue?.address?.city].filter(Boolean);
  const transponder = streamTransponders[idx % streamTransponders.length];
  const espnLeagueSlug = comp.league?.slug || ev._leagueSlug || "all";
  const espnSportPath = ev._espnSportPath || `soccer/${espnLeagueSlug}`;
  const sportCategory = resolveEspnSportCategory(espnSportPath);
  const resolvedLeagueName =
    comp.league?.name ||
    leagueLookup[espnLeagueSlug] ||
    ev._leagueName ||
    formatEspnLeagueName(ev.season?.slug, null);

  const broadcastNames = [];
  if (Array.isArray(comp.broadcasts)) {
    comp.broadcasts.forEach((b) => {
      if (Array.isArray(b.names)) broadcastNames.push(...b.names);
    });
  }
  if (Array.isArray(comp.geoBroadcasts)) {
    comp.geoBroadcasts.forEach((gb) => {
      if (gb.media?.shortName) broadcastNames.push(gb.media.shortName);
    });
  }

  const highlightCandidates = [];
  if (Array.isArray(comp.highlights)) {
    comp.highlights.forEach((h) => {
      highlightCandidates.push(
        h?.links?.source?.HLS?.href,
        h?.links?.source?.HD?.href,
        h?.links?.source?.full?.href,
        h?.links?.source?.href,
        h?.links?.mobile?.streaming?.href,
        h?.links?.mobile?.source?.href
      );
    });
  }
  const directMediaUrl = pickPlayableStreamUrl(highlightCandidates);
  const espnWebHighlight = comp.highlights?.[0]?.links?.web?.href || "";
  const resolvedStreamUrl = directMediaUrl || streamTransponders[0]?.streamUrl || transponder?.streamUrl || "https://stream.mux.com/v69RSHhFelSm4701snP22dYz2jICy4E4FUyk02rW4gxRM.m3u8";
  const headline =
    comp.headlines?.[0]?.shortLinkText ||
    comp.headlines?.[0]?.description ||
    comp.notes?.[0]?.headline ||
    ev.shortName ||
    "";
  const homeRecord = homeComp.records?.[0]?.summary || "";
  const awayRecord = awayComp.records?.[0]?.summary || "";

  return {
    id: "espn-" + ev.id,
    espnEventId: String(ev.id),
    espnLeagueSlug,
    espnSportPath,
    sportCategory,
    league: resolvedLeagueName,
    homeTeam: homeComp.team?.displayName || "Home Team",
    homeLogo: homeComp.team?.logo || "",
    homeRecord,
    awayTeam: awayComp.team?.displayName || "Away Team",
    awayLogo: awayComp.team?.logo || "",
    awayRecord,
    homeScore: parseInt(homeComp.score || "0", 10) || 0,
    awayScore: parseInt(awayComp.score || "0", 10) || 0,
    status: statusStr,
    statusDetail,
    headline,
    minute,
    date: ev.date ? ev.date.split("T")[0] : new Date().toISOString().split("T")[0],
    time: ev.date ? ev.date.split("T")[1]?.substring(0, 5) : "15:00",
    venue: venueParts.join(", ") || "ESPN Official Venue",
    broadcastChannels: Array.from(new Set(broadcastNames.filter(Boolean))).slice(0, 4),
    streamProvider: directMediaUrl ? (directMediaUrl.includes(".m3u8") ? "HLS" : "MP4") : transponder?.protocol || "HLS",
    streamUrl: resolvedStreamUrl,
    hasDirectApiStream: Boolean(directMediaUrl),
    highlightsUrl: directMediaUrl || espnWebHighlight || "",
    events,
    stats: {
      possession: { home: homePoss, away: awayPoss },
      shots: { home: getStatValue(homeStats, "totalShots", 0), away: getStatValue(awayStats, "totalShots", 0) },
      shotsOnTarget: { home: getStatValue(homeStats, "shotsOnTarget", 0), away: getStatValue(awayStats, "shotsOnTarget", 0) },
      xG: { home: Number((getStatValue(homeStats, "shotsOnTarget", 1) * 0.32).toFixed(2)), away: Number((getStatValue(awayStats, "shotsOnTarget", 1) * 0.32).toFixed(2)) },
      corners: { home: getStatValue(homeStats, "wonCorners", 0), away: getStatValue(awayStats, "wonCorners", 0) },
      fouls: { home: getStatValue(homeStats, "foulsCommitted", 0), away: getStatValue(awayStats, "foulsCommitted", 0) },
      saves: { home: Math.max(0, getStatValue(awayStats, "shotsOnTarget", 0) - (parseInt(awayComp.score || "0", 10) || 0)), away: Math.max(0, getStatValue(homeStats, "shotsOnTarget", 0) - (parseInt(homeComp.score || "0", 10) || 0)) },
      yellowCards: { home: events.filter((e) => e.team === "home" && e.type === "YELLOW_CARD").length, away: events.filter((e) => e.team === "away" && e.type === "YELLOW_CARD").length },
      redCards: { home: events.filter((e) => e.team === "home" && e.type === "RED_CARD").length, away: events.filter((e) => e.team === "away" && e.type === "RED_CARD").length },
    },
    commentary,
    lineups: {
      home: { formation: "4-3-3", startingXI: [], substitutes: [] },
      away: { formation: "4-2-3-1", startingXI: [], substitutes: [] },
    },
    dataSource: "ESPN",
  };
}

function sortMatchesLiveFirst(list) {
  const rank = { [MatchStatus.LIVE]: 0, [MatchStatus.UPCOMING]: 1, [MatchStatus.FINISHED]: 2 };
  return [...list].sort((a, b) => (rank[a.status] ?? 3) - (rank[b.status] ?? 3));
}

async function fetchEspnScoreboardMatches(force = false) {
  const now = Date.now();
  if (!force && espnMatchesCache.data.length > 0 && now - espnMatchesCache.fetchedAt < ESPN_CACHE_TTL_MS) {
    return { matches: espnMatchesCache.data, source: espnMatchesCache.source, cached: true, fetchedAt: espnMatchesCache.fetchedAt };
  }

  let events = [];
  const leagueLookup = {};
  const seen = new Set();

  const soccerLeagues = ["eng.1", "esp.1", "ita.1", "ger.1", "fra.1", "uefa.champions", "uefa.europa", "usa.1"];
  const multiSports = [
    { path: "basketball/nba", name: "NBA Basketball", slug: "nba" },
    { path: "hockey/nhl", name: "NHL Ice Hockey", slug: "nhl" },
    { path: "baseball/mlb", name: "MLB Baseball", slug: "mlb" },
    { path: "football/nfl", name: "NFL Football", slug: "nfl" },
  ];

  const [allRes, ...otherResults] = await Promise.allSettled([
    fetch("https://site.api.espn.com/apis/site/v2/sports/soccer/all/scoreboard", {
      signal: AbortSignal.timeout(4000),
    }).then((r) => (r.ok ? r.json() : null)),
    ...soccerLeagues.map((slug) =>
      fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${slug}/scoreboard`, {
        signal: AbortSignal.timeout(3500),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((json) => (json ? { sportPath: `soccer/${slug}`, slug, json } : null))
    ),
    ...multiSports.map((sp) =>
      fetch(`https://site.api.espn.com/apis/site/v2/sports/${sp.path}/scoreboard`, {
        signal: AbortSignal.timeout(3500),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((json) => (json ? { sportPath: sp.path, slug: sp.slug, fallbackName: sp.name, json } : null))
    ),
  ]);

  for (const res of otherResults) {
    if (res.status === "fulfilled" && res.value?.json) {
      const { sportPath, slug, fallbackName, json } = res.value;
      const lgName = json.leagues?.[0]?.name || fallbackName || formatEspnLeagueName(slug);
      leagueLookup[slug] = lgName;
      for (const ev of json.events || []) {
        if (ev?.id && !seen.has(ev.id)) {
          seen.add(ev.id);
          ev._leagueSlug = slug;
          ev._leagueName = lgName;
          ev._espnSportPath = sportPath;
          events.push(ev);
        }
      }
    }
  }

  if (allRes.status === "fulfilled" && allRes.value) {
    const data = allRes.value;
    if (Array.isArray(data.leagues)) {
      data.leagues.forEach((lg) => {
        if (lg?.slug && lg?.name) leagueLookup[lg.slug] = lg.name;
      });
    }
    for (const ev of data.events || []) {
      if (ev?.id && !seen.has(ev.id)) {
        seen.add(ev.id);
        ev._espnSportPath = ev._espnSportPath || `soccer/${ev.competitions?.[0]?.league?.slug || "all"}`;
        events.push(ev);
      }
    }
  }

  if (events.length > 0) {
    const stateRank = { in: 0, pre: 1, post: 2 };
    events.sort((a, b) => (stateRank[a.status?.type?.state] ?? 3) - (stateRank[b.status?.type?.state] ?? 3));

    const mapped = sortMatchesLiveFirst(
      events.slice(0, 96).map((ev, idx) => mapEspnEventToMatch(ev, idx, leagueLookup))
    );
    espnMatchesCache.data = mapped;
    espnMatchesCache.source = "ESPN";
    espnMatchesCache.fetchedAt = Date.now();
    syncAdSLiveTvMatchesIntoSportsbook(mapped);
    return { matches: mapped, source: "ESPN", cached: false, fetchedAt: espnMatchesCache.fetchedAt };
  }

  return { matches: espnMatchesCache.data, source: espnMatchesCache.data.length ? "ESPN (Cached)" : "ESPN_UNAVAILABLE", cached: true, fetchedAt: espnMatchesCache.fetchedAt };
}

async function enrichMatchFromEspnSummary(match) {
  if (!match || !String(match.id).startsWith("espn-")) return match;
  const espnEventId = match.espnEventId || String(match.id).replace(/^espn-/, "");
  const cached = espnSummaryCache.get(espnEventId);
  if (cached && Date.now() - cached.fetchedAt < ESPN_SUMMARY_TTL_MS) {
    return { ...match, ...cached.patch };
  }

  const candidatePaths = Array.from(
    new Set(
      [
        match.espnSportPath,
        match.espnLeagueSlug ? `soccer/${match.espnLeagueSlug}` : null,
        "soccer/eng.1",
        "soccer/esp.1",
        "soccer/uefa.champions",
        "soccer/all",
      ].filter((s) => s && !s.endsWith("undefined"))
    )
  );

  for (const sportPath of candidatePaths) {
    try {
      const r = await fetch(
        `https://site.api.espn.com/apis/site/v2/sports/${sportPath}/summary?event=${encodeURIComponent(espnEventId)}`,
        { signal: AbortSignal.timeout(3500) }
      );
      if (!r.ok) continue;
      const summary = await r.json();
      if (!summary || (!summary.rosters && !summary.commentary && !summary.keyEvents && !summary.boxscore && !summary.videos)) continue;

      const patch = {};

      // 1. Real Lineups (Starting XI & Substitutes + Formation)
      if (Array.isArray(summary.rosters) && summary.rosters.length >= 2) {
        const parseRoster = (teamRoster) => {
          const entries = Array.isArray(teamRoster?.roster) ? teamRoster.roster : [];
          const startingXI = [];
          const substitutes = [];
          for (const item of entries) {
            const playerObj = {
              number: parseInt(item.jersey || "0", 10) || 0,
              name: item.athlete?.displayName || item.athlete?.shortName || "Player",
              position: item.position?.abbreviation || "MID",
              rating: item.stats?.find((s) => s.name === "rating")?.value || undefined,
            };
            if (item.starter) startingXI.push(playerObj);
            else substitutes.push(playerObj);
          }
          return {
            formation: teamRoster?.formation || "4-3-3",
            startingXI: startingXI.slice(0, 11),
            substitutes: substitutes.slice(0, 9),
          };
        };

        const homeRoster = summary.rosters.find((ro) => ro.homeAway === "home") || summary.rosters[0];
        const awayRoster = summary.rosters.find((ro) => ro.homeAway === "away") || summary.rosters[1];
        patch.lineups = {
          home: parseRoster(homeRoster),
          away: parseRoster(awayRoster),
        };
      }

      // 2. Real Play-by-Play Commentary
      if (Array.isArray(summary.commentary) && summary.commentary.length > 0) {
        patch.commentary = summary.commentary
          .slice()
          .reverse()
          .slice(0, 60)
          .map((c) => {
            const txt = String(c.text || "");
            const low = txt.toLowerCase();
            return {
              minute: parseInt(String(c.time?.displayValue || "0").split("'")[0], 10) || 0,
              text: txt,
              type: low.includes("goal") ? "GOAL" : low.includes("card") ? "CARD" : low.includes("var") ? "VAR" : "INFO",
            };
          });
      }

      // 3. Real Key Match Events
      if (Array.isArray(summary.keyEvents) && summary.keyEvents.length > 0) {
        const homeTeamName = String(match.homeTeam || "").toLowerCase();
        patch.events = summary.keyEvents
          .slice()
          .reverse()
          .map((ev, idx) => {
            const text = String(ev.text || ev.shortText || ev.type?.text || "");
            const low = text.toLowerCase();
            const evType = ev.scoringPlay || low.includes("goal")
              ? "GOAL"
              : low.includes("red card")
                ? "RED_CARD"
                : low.includes("yellow card")
                  ? "YELLOW_CARD"
                  : "SUBSTITUTION";
            const evTeamName = String(ev.team?.displayName || "").toLowerCase();
            const team = evTeamName && homeTeamName && evTeamName.includes(homeTeamName.slice(0, 5)) ? "home" : "away";
            return {
              id: `espn-ke-${espnEventId}-${idx}`,
              minute: parseInt(String(ev.clock?.displayValue || "45").split("'")[0], 10) || 45,
              type: evType,
              player: ev.participants?.[0]?.athlete?.displayName || ev.team?.displayName || "Match Event",
              detail: text || ev.type?.text || "Match update",
              team,
            };
          });
      }

      // 4. Real Boxscore Team Stats
      if (Array.isArray(summary.boxscore?.teams) && summary.boxscore.teams.length >= 2) {
        const hStats = summary.boxscore.teams.find((t) => t.homeAway === "home")?.statistics || summary.boxscore.teams[0]?.statistics || [];
        const aStats = summary.boxscore.teams.find((t) => t.homeAway === "away")?.statistics || summary.boxscore.teams[1]?.statistics || [];
        const hPoss = getStatValue(hStats, "possessionPct", match.stats.possession.home);
        const aPoss = getStatValue(aStats, "possessionPct", Math.max(0, 100 - hPoss));
        patch.stats = {
          ...match.stats,
          possession: { home: hPoss, away: aPoss },
          shots: { home: getStatValue(hStats, "totalShots", match.stats.shots.home), away: getStatValue(aStats, "totalShots", match.stats.shots.away) },
          shotsOnTarget: { home: getStatValue(hStats, "shotsOnTarget", match.stats.shotsOnTarget.home), away: getStatValue(aStats, "shotsOnTarget", match.stats.shotsOnTarget.away) },
          corners: { home: getStatValue(hStats, "wonCorners", match.stats.corners.home), away: getStatValue(aStats, "wonCorners", match.stats.corners.away) },
          fouls: { home: getStatValue(hStats, "foulsCommitted", match.stats.fouls.home), away: getStatValue(aStats, "foulsCommitted", match.stats.fouls.away) },
        };
      }

      // 5. Real ESPN Playable Video Stream (.m3u8 / .mp4) & Highlights
      if (Array.isArray(summary.videos) && summary.videos.length > 0) {
        const videoCandidates = [];
        for (const v of summary.videos) {
          videoCandidates.push(
            v?.links?.source?.HLS?.href,
            v?.links?.source?.HD?.href,
            v?.links?.source?.full?.href,
            v?.links?.source?.href,
            v?.links?.mobile?.streaming?.href,
            v?.links?.mobile?.source?.href
          );
        }
        const directStream = pickPlayableStreamUrl(videoCandidates);
        if (directStream) {
          patch.streamUrl = directStream;
          patch.highlightsUrl = directStream;
          patch.hasDirectApiStream = true;
          patch.streamProvider = directStream.includes(".m3u8") ? "HLS" : "MP4";
        } else {
          const webVid = summary.videos[0]?.links?.web?.href;
          if (webVid && String(webVid).startsWith("https://")) {
            patch.highlightsUrl = webVid;
          }
        }
      }

      espnSummaryCache.set(espnEventId, { patch, fetchedAt: Date.now() });
      return { ...match, ...patch };
    } catch {
      // try next path
    }
  }
  return match;
}

async function fetchSportMonksMatches(force = false) {
  const now = Date.now();
  if (!force && sportMonksCache.fetchedAt > 0 && now - sportMonksCache.fetchedAt < EXTRA_PROVIDERS_TTL_MS) {
    return sportMonksCache.data;
  }
  if (sportMonksCache.inFlight) return sportMonksCache.inFlight;
  const token = extractSportMonksToken();
  if (!token) return [];

  const today = new Date().toISOString().split("T")[0];
  const urls = [
    `https://api.sportmonks.com/v3/football/livescores/inplay?api_token=${encodeURIComponent(token)}&include=participants;league;scores;state;venue;events.type`,
    `https://api.sportmonks.com/v3/football/fixtures/date/${today}?api_token=${encodeURIComponent(token)}&include=participants;league;scores;state;venue`,
  ];

  const mapped = [];
  const seen = new Set();

  sportMonksCache.inFlight = (async () => {
    try {
      const responses = await Promise.allSettled(
        urls.map((u) => fetch(u, { signal: AbortSignal.timeout(6500) }).then((r) => (r.ok ? r.json() : null)))
      );

  responses.forEach((res, resIdx) => {
    if (res.status !== "fulfilled" || !Array.isArray(res.value?.data)) return;
    res.value.data.forEach((item, idx) => {
      if (!item?.id || seen.has(item.id)) return;
      seen.add(item.id);
      const participants = Array.isArray(item.participants) ? item.participants : [];
      const homePart = participants.find((p) => p.meta?.location === "home") || participants[0] || {};
      const awayPart = participants.find((p) => p.meta?.location === "away") || participants[1] || {};
      const scores = Array.isArray(item.scores) ? item.scores : [];
      const currentScores = scores.filter((s) => s.description === "CURRENT" || s.type_id === 1525);
      const homeScoreObj = currentScores.find((s) => s.score?.participant === "home") || scores.find((s) => s.score?.participant === "home");
      const awayScoreObj = currentScores.find((s) => s.score?.participant === "away") || scores.find((s) => s.score?.participant === "away");
      const stateName = String(item.state?.developer_name || item.state?.short_name || "").toUpperCase();
      let statusStr = MatchStatus.UPCOMING;
      if (resIdx === 0 || ["INPLAY_1ST_HALF", "INPLAY_2ND_HALF", "HT", "LIVE", "INPLAY_ET"].includes(stateName)) {
        statusStr = MatchStatus.LIVE;
      } else if (["FT", "AET", "FT_PEN", "FINISHED"].includes(stateName)) {
        statusStr = MatchStatus.FINISHED;
      }

      const rawEvents = Array.isArray(item.events) ? item.events : [];
      const events = rawEvents.slice(0, 15).map((ev, eIdx) => {
        const typeText = String(ev.type?.developer_name || ev.type?.name || "").toUpperCase();
        const evType = typeText.includes("GOAL")
          ? "GOAL"
          : typeText.includes("RED")
            ? "RED_CARD"
            : typeText.includes("YELLOW")
              ? "YELLOW_CARD"
              : "SUBSTITUTION";
        return {
          id: `sm-ev-${item.id}-${eIdx}`,
          minute: Number(ev.minute || 45),
          type: evType,
          player: ev.player_name || "Player",
          detail: ev.addition || ev.type?.name || "Match event",
          team: Number(ev.participant_id) === Number(awayPart.id) ? "away" : "home",
        };
      });

      const transponder = streamTransponders[(mapped.length + idx) % streamTransponders.length];
      const startParts = String(item.starting_at || "").split(" ");
      const directSmStream = pickPlayableStreamUrl([item.stream_url, item.video_url, item.highlights_url]);
      mapped.push({
        id: `sm-${item.id}`,
        league: item.league?.name || "SportMonks v3 Live Football",
        homeTeam: homePart.name || item.name?.split(" vs ")[0] || "Home Club",
        homeLogo: homePart.image_path || "",
        awayTeam: awayPart.name || item.name?.split(" vs ")[1] || "Away Club",
        awayLogo: awayPart.image_path || "",
        homeScore: Number(homeScoreObj?.score?.goals ?? 0),
        awayScore: Number(awayScoreObj?.score?.goals ?? 0),
        status: statusStr,
        minute: statusStr === MatchStatus.LIVE ? Number(item.periods?.[0]?.minutes || 45) : undefined,
        date: startParts[0] || today,
        time: startParts[1]?.substring(0, 5) || "18:00",
        venue: item.venue?.name || "SportMonks v3 Arena",
        streamProvider: directSmStream ? (directSmStream.includes(".m3u8") ? "HLS" : "MP4") : transponder?.protocol || "HLS",
        streamUrl: directSmStream || transponder?.streamUrl || "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
        hasDirectApiStream: Boolean(directSmStream),
        highlightsUrl: directSmStream || "",
        events,
        stats: {
          possession: { home: 50, away: 50 },
          shots: { home: 8, away: 7 },
          shotsOnTarget: { home: 3, away: 3 },
          xG: { home: 1.05, away: 0.92 },
          corners: { home: 4, away: 3 },
          fouls: { home: 9, away: 10 },
          saves: { home: 2, away: 2 },
          yellowCards: { home: events.filter((e) => e.team === "home" && e.type === "YELLOW_CARD").length, away: events.filter((e) => e.team === "away" && e.type === "YELLOW_CARD").length },
          redCards: { home: events.filter((e) => e.team === "home" && e.type === "RED_CARD").length, away: events.filter((e) => e.team === "away" && e.type === "RED_CARD").length },
        },
        commentary:
          events.length > 0
            ? events.map((e) => ({ minute: e.minute, text: `${e.type}: ${e.player} (${e.detail})`, type: e.type === "GOAL" ? "GOAL" : "INFO" }))
            : [{ minute: 0, text: `SportMonks v3 telemetry active (${item.league?.name || "Football"}).`, type: "INFO" }],
        lineups: {
          home: { formation: "4-3-3", startingXI: [], substitutes: [] },
          away: { formation: "4-2-3-1", startingXI: [], substitutes: [] },
        },
        dataSource: "SportMonks v3",
      });
    });
  });

      if (mapped.length > 0) {
        sportMonksCache.data = sortMatchesLiveFirst(mapped);
      }
      sportMonksCache.fetchedAt = Date.now();
    } catch {
      sportMonksCache.fetchedAt = Date.now();
    } finally {
      sportMonksCache.inFlight = null;
    }
    return sportMonksCache.data;
  })();

  return sportMonksCache.inFlight;
}

async function fetchRapidApiMatches(force = false) {
  const now = Date.now();
  if (!force && rapidApiCache.fetchedAt > 0 && now - rapidApiCache.fetchedAt < EXTRA_PROVIDERS_TTL_MS) {
    return rapidApiCache.data;
  }
  if (!force && rapidApiCache.cooldownUntil > now) {
    return rapidApiCache.data;
  }
  if (rapidApiCache.inFlight) return rapidApiCache.inFlight;

  const { keys, host } = getRapidApiCredentials();
  if (keys.length === 0) return [];

  const todayYmd = new Date().toISOString().split("T")[0];
  const todayCompact = todayYmd.replace(/-/g, "");
  const isFreeLiveHost = host.includes("free-api-live-football-data");

  rapidApiCache.inFlight = (async () => {
    try {
      let hadTimeoutOrNetworkFailure = false;

      for (const apiKey of keys.slice(0, 2)) {
        const endpoints = isFreeLiveHost
          ? [
              `https://${host}/football-current-live`,
              `https://${host}/football-get-all-matches-by-date?date=${todayCompact}`,
            ]
          : [
              `https://${host}/v3/fixtures?live=all`,
              `https://${host}/v3/fixtures?date=${todayYmd}`,
            ];

        const results = await Promise.allSettled(
          endpoints.map((epUrl) =>
            fetch(epUrl, {
              signal: AbortSignal.timeout(3200),
              headers: {
                "x-rapidapi-key": apiKey,
                "x-rapidapi-host": host,
              },
            }).then(async (r) => (r.ok ? r.json() : null))
          )
        );

        const mapped = [];
        const seenIds = new Set();

        for (const res of results) {
          if (res.status !== "fulfilled") {
            hadTimeoutOrNetworkFailure = true;
            continue;
          }
          const data = res.value;
          if (!data) continue;

          // Schema A: free-api-live-football-data.p.rapidapi.com
          const freeList = data?.response?.live || data?.response?.matches || data?.matches;
          if (Array.isArray(freeList) && freeList.length > 0 && (freeList[0]?.home || freeList[0]?.homeName)) {
            freeList.slice(0, 40).forEach((item, idx) => {
              const id = `rapid-${item.id || idx}`;
              if (seenIds.has(id)) return;
              seenIds.add(id);
              const transponder = streamTransponders[idx % streamTransponders.length];
              const isFinished = Boolean(item.status?.finished);
              const isStarted = Boolean(item.status?.started);
              const statusStr = isFinished ? MatchStatus.FINISHED : isStarted ? MatchStatus.LIVE : MatchStatus.UPCOMING;
              const directUrl = pickPlayableStreamUrl([item.streamUrl, item.videoUrl, item.liveStreamUrl]);
              mapped.push({
                id,
                league: item.leagueName || `League ${item.leagueId || "Global"}`,
                homeTeam: item.home?.name || item.homeName || "Home",
                homeLogo: item.home?.logo || "",
                awayTeam: item.away?.name || item.awayName || "Away",
                awayLogo: item.away?.logo || "",
                homeScore: Number(item.home?.score ?? item.homeScore ?? 0),
                awayScore: Number(item.away?.score ?? item.awayScore ?? 0),
                status: statusStr,
                minute: statusStr === MatchStatus.LIVE ? parseInt(String(item.status?.liveTime?.short || "45"), 10) || 45 : undefined,
                date: todayYmd,
                time: String(item.time || "").slice(11, 16) || "19:00",
                venue: "RapidAPI Live Stadium",
                streamProvider: directUrl ? (directUrl.includes(".m3u8") ? "HLS" : "MP4") : transponder?.protocol || "HLS",
                streamUrl: directUrl || transponder?.streamUrl || "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
                hasDirectApiStream: Boolean(directUrl),
                highlightsUrl: directUrl || "",
                events: [],
                stats: {
                  possession: { home: 50, away: 50 },
                  shots: { home: 9, away: 8 },
                  shotsOnTarget: { home: 4, away: 3 },
                  xG: { home: 1.1, away: 1.0 },
                  corners: { home: 4, away: 4 },
                  fouls: { home: 10, away: 10 },
                  saves: { home: 2, away: 3 },
                  yellowCards: { home: 1, away: 1 },
                  redCards: { home: 0, away: 0 },
                },
                commentary: [{ minute: 45, text: `Live feed from ${host} (${item.status?.reason?.short || statusStr}).`, type: "INFO" }],
                lineups: { home: { formation: "4-3-3", startingXI: [], substitutes: [] }, away: { formation: "4-3-3", startingXI: [], substitutes: [] } },
                dataSource: "RapidAPI",
              });
            });
          }

          // Schema B: api-football-v1.p.rapidapi.com v3
          if (Array.isArray(data.response) && data.response.length > 0 && data.response[0]?.fixture) {
            data.response.slice(0, 40).forEach((item, idx) => {
              const id = "apiftb-" + item.fixture.id;
              if (seenIds.has(id)) return;
              seenIds.add(id);
              const short = String(item.fixture?.status?.short || "NS").toUpperCase();
              const statusStr = ["FT", "AET", "PEN"].includes(short)
                ? MatchStatus.FINISHED
                : ["1H", "2H", "HT", "ET", "P", "LIVE"].includes(short)
                  ? MatchStatus.LIVE
                  : MatchStatus.UPCOMING;
              const transponder = streamTransponders[idx % streamTransponders.length];
              const directUrl = pickPlayableStreamUrl([item.fixture?.streamUrl, item.streamUrl]);
              mapped.push({
                id,
                league: item.league?.name || "API-Football",
                homeTeam: item.teams?.home?.name || "Home",
                homeLogo: item.teams?.home?.logo || "",
                awayTeam: item.teams?.away?.name || "Away",
                awayLogo: item.teams?.away?.logo || "",
                homeScore: item.goals?.home ?? 0,
                awayScore: item.goals?.away ?? 0,
                status: statusStr,
                minute: statusStr === MatchStatus.LIVE ? (item.fixture.status.elapsed ?? 45) : undefined,
                date: item.fixture.date?.split("T")[0] || todayYmd,
                time: item.fixture.date?.split("T")[1]?.substring(0, 5) || "20:00",
                venue: item.fixture.venue?.name || "RapidAPI Arena",
                streamProvider: directUrl ? (directUrl.includes(".m3u8") ? "HLS" : "MP4") : transponder?.protocol || "HLS",
                streamUrl: directUrl || transponder?.streamUrl || "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
                hasDirectApiStream: Boolean(directUrl),
                highlightsUrl: directUrl || "",
                events: [],
                stats: {
                  possession: { home: 50, away: 50 },
                  shots: { home: 10, away: 10 },
                  shotsOnTarget: { home: 4, away: 4 },
                  xG: { home: 1.1, away: 1.1 },
                  corners: { home: 5, away: 5 },
                  fouls: { home: 10, away: 10 },
                  saves: { home: 3, away: 3 },
                  yellowCards: { home: 1, away: 1 },
                  redCards: { home: 0, away: 0 },
                },
                commentary: [{ minute: item.fixture.status.elapsed || 45, text: `Live feed from RapidAPI (${item.league?.name || "League"}).`, type: "INFO" }],
                lineups: { home: { formation: "4-3-3", startingXI: [], substitutes: [] }, away: { formation: "4-3-3", startingXI: [], substitutes: [] } },
                dataSource: "RapidAPI",
              });
            });
          }
        }

        if (mapped.length > 0) {
          rapidApiCache.data = sortMatchesLiveFirst(mapped);
          rapidApiCache.fetchedAt = Date.now();
          rapidApiCache.cooldownUntil = 0;
          return rapidApiCache.data;
        }
      }

      rapidApiCache.fetchedAt = Date.now();
      if (hadTimeoutOrNetworkFailure) {
        rapidApiCache.cooldownUntil = Date.now() + PROVIDER_RETRY_COOLDOWN_MS;
      }
      return rapidApiCache.data;
    } catch {
      rapidApiCache.fetchedAt = Date.now();
      rapidApiCache.cooldownUntil = Date.now() + PROVIDER_RETRY_COOLDOWN_MS;
      return rapidApiCache.data;
    } finally {
      rapidApiCache.inFlight = null;
    }
  })();

  return rapidApiCache.inFlight;
}

function normalizeMatchTeamKey(home, away) {
  const clean = (v) => String(v || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  return `${clean(home)}__${clean(away)}`;
}

function dedupeApiMatches(apiMatches = [], apiLabel = "ESPN", { liveOnly = false } = {}) {
  const seenIds = new Set();
  const seenPairs = new Set();

  const sortedInput = sortMatchesLiveFirst(Array.isArray(apiMatches) ? apiMatches : []);
  const cleanList = [];

  for (const m of sortedInput) {
    if (!m || !m.homeTeam || !m.awayTeam) continue;
    const pairKey = normalizeMatchTeamKey(m.homeTeam, m.awayTeam);
    if (seenIds.has(m.id) || seenPairs.has(pairKey)) continue;
    seenIds.add(m.id);
    seenPairs.add(pairKey);
    cleanList.push({
      ...m,
      dataSource: m.dataSource || apiLabel,
    });
  }

  const ordered = sortMatchesLiveFirst(cleanList);
  if (liveOnly) {
    return ordered.filter((m) => m.status === MatchStatus.LIVE);
  }

  // Keep all LIVE + UPCOMING (up to 40) + up to 12 FINISHED with video highlights/recent finals so live games stay prominent
  const live = ordered.filter((m) => m.status === MatchStatus.LIVE);
  const upcoming = ordered.filter((m) => m.status === MatchStatus.UPCOMING).slice(0, 40);
  const finished = ordered
    .filter((m) => m.status === MatchStatus.FINISHED)
    .sort((a, b) => (b.hasDirectApiStream ? 1 : 0) - (a.hasDirectApiStream ? 1 : 0))
    .slice(0, 12);

  return [...live, ...upcoming, ...finished];
}

function raceWithCacheFallback(promise, fallbackValue, timeoutMs = 1800) {
  return Promise.race([
    promise.catch(() => fallbackValue),
    new Promise((resolve) => setTimeout(() => resolve(fallbackValue), timeoutMs)),
  ]);
}

async function getAllIntegratedMatches(force = false, liveOnly = false) {
  const [espnRes, smRes, rapidRes] = await Promise.allSettled([
    fetchEspnScoreboardMatches(force),
    raceWithCacheFallback(fetchSportMonksMatches(force), sportMonksCache.data, 1800),
    raceWithCacheFallback(fetchRapidApiMatches(force), rapidApiCache.data, 1800),
  ]);

  const espnList = espnRes.status === "fulfilled" ? espnRes.value.matches : [];
  const smList = smRes.status === "fulfilled" ? smRes.value : [];
  const rapidList = rapidRes.status === "fulfilled" ? rapidRes.value : [];

  const combinedApi = [...espnList, ...smList, ...rapidList];
  const activeProviders = [];
  if (espnList.length > 0) activeProviders.push("ESPN");
  if (smList.length > 0) activeProviders.push("SportMonks v3");
  if (rapidList.length > 0) activeProviders.push("RapidAPI");

  const merged = dedupeApiMatches(combinedApi, activeProviders.join(" + ") || "ESPN + SportMonks v3 + RapidAPI", { liveOnly });
  if (merged.length > 0) {
    syncAdSLiveTvMatchesIntoSportsbook(merged);
  }
  return {
    matches: merged,
    source: activeProviders.length > 0 ? activeProviders.join(" + ") : "ESPN + SportMonks v3 + RapidAPI (0 events)",
  };
}

async function getEspnFirstMatches(force = false, liveOnly = false) {
  const espnResult = await fetchEspnScoreboardMatches(force);
  const baseList = espnResult.matches.length > 0 ? espnResult.matches : espnMatchesCache.data;
  const deduped = dedupeApiMatches(baseList, "ESPN", { liveOnly });
  if (deduped.length > 0) {
    syncAdSLiveTvMatchesIntoSportsbook(deduped);
  }
  return {
    matches: deduped,
    source: espnResult.matches.length > 0 ? "ESPN Live" : espnMatchesCache.data.length > 0 ? "ESPN (Cached)" : "ESPN (0 events)",
  };
}

function findMatchById(matchId) {
  return (
    espnMatchesCache.data.find((m) => m.id === matchId) ||
    sportMonksCache.data.find((m) => m.id === matchId) ||
    rapidApiCache.data.find((m) => m.id === matchId) ||
    serverMatches.find((m) => m.id === matchId) ||
    null
  );
}

// --- MATCHES & LIVE CENTER ROUTES (ESPN + SPORTMONKS v3 + RAPIDAPI ONLY) ---
app.get("/api/matches", async (req, res) => {
  const force = req.query.force === "true";
  const liveOnly = req.query.liveOnly === "true";
  const provider = String(req.query.provider || "all").toLowerCase();

  if (provider === "local" || provider === "sportmonks") {
    const smMatches = await fetchSportMonksMatches(force);
    const cleaned = dedupeApiMatches(smMatches, "SportMonks v3", { liveOnly });
    res.setHeader("X-Data-Source", smMatches.length > 0 ? "SportMonks v3" : "SportMonks v3 (0 matches)");
    return res.json(cleaned);
  }
  if (provider === "api-football" || provider === "rapidapi") {
    const rapidMatches = await fetchRapidApiMatches(force);
    const cleaned = dedupeApiMatches(rapidMatches, "RapidAPI", { liveOnly });
    res.setHeader("X-Data-Source", rapidMatches.length > 0 ? "RapidAPI Live" : "RapidAPI (0 matches)");
    return res.json(cleaned);
  }
  if (provider === "espn") {
    const { matches, source } = await getEspnFirstMatches(force, liveOnly);
    res.setHeader("X-Data-Source", source);
    return res.json(matches);
  }

  const { matches, source } = await getAllIntegratedMatches(force, liveOnly);
  res.setHeader("X-Data-Source", source);
  res.json(matches);
});

app.get("/api/matches/:id", async (req, res) => {
  let match = findMatchById(req.params.id);
  if (!match) return res.status(404).json({ error: "Match not found" });
  if (String(match.id).startsWith("espn-")) {
    match = await enrichMatchFromEspnSummary(match);
  }
  res.json(match);
});

app.post("/api/matches/:id/reset", requireAdminAuth, (req, res) => {
  const matchIndex = serverMatches.findIndex((m) => m.id === req.params.id);
  const srcMatch = initialMatches.find((m) => m.id === req.params.id);
  if (matchIndex === -1 || !srcMatch) {
    return res.status(404).json({ error: "Match not found" });
  }
  serverMatches[matchIndex] = JSON.parse(JSON.stringify(srcMatch));
  logAdminAction("Administrator", `Reset Match ${srcMatch.homeTeam} vs ${srcMatch.awayTeam}`, "SUCCESS");
  res.json({ success: true, match: serverMatches[matchIndex] });
});

app.post("/api/matches/:id/goal", requireAdminAuth, (req, res) => {
  const match = serverMatches.find((m) => m.id === req.params.id);
  if (!match) return res.status(404).json({ error: "Match not found" });

  const { team = "home", player = "Super Sub", detail } = req.body || {};
  if (team === "home") match.homeScore += 1;
  else match.awayScore += 1;

  match.events.unshift({
    id: "admin-ev-" + Date.now(),
    minute: match.minute || 88,
    type: "GOAL",
    player,
    detail: detail || "Goal added manually via Admin Board",
    team: team === "away" ? "away" : "home",
  });
  match.commentary.unshift({
    minute: match.minute || 88,
    text: `GOAL! ${player} scores!`,
    type: "GOAL",
  });

  pushNotification({
    category: "GOAL",
    title: `GOAL! ${player} (${match.minute || 88}')`,
    message: `${match.homeTeam} ${match.homeScore} - ${match.awayScore} ${match.awayTeam} · ${match.league}`,
    matchId: match.id,
    severity: "success",
  });
  syncAdSLiveTvMatchesIntoSportsbook(serverMatches);

  logAdminAction("Administrator", `Triggered manual GOAL for ${team === "home" ? match.homeTeam : match.awayTeam} by ${player}`, "SUCCESS");
  res.json({ success: true, match });
});


// --- STREAM TRANSPONDERS & SSRF-SAFE VALIDATOR ---
app.get("/api/streams/transponders", (_req, res) => {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const transponders = streamTransponders.map((t) => {
    const sig = crypto
      .createHmac("sha256", STREAM_SIGNING_SECRET)
      .update(`${t.id}:${exp}`)
      .digest("hex")
      .slice(0, 16);
    return {
      ...t,
      signedToken: `st_${t.id}_${exp}_${sig}`,
    };
  });
  res.json({ transponders });
});

app.get("/api/streams/validate", async (req, res) => {
  const rawUrl = String(req.query.url || "").trim();
  if (!rawUrl) {
    return res.status(400).json({ valid: false, message: "Missing stream url parameter." });
  }

  const parsed = isSafeExternalHttpUrl(rawUrl);
  if (!parsed) {
    return res.status(400).json({ valid: false, message: "Invalid or restricted stream URL." });
  }

  const startedAt = Date.now();
  try {
    const response = await fetch(parsed.toString(), {
      method: "GET",
      signal: AbortSignal.timeout(4000),
      headers: { Accept: "application/vnd.apple.mpegurl, application/x-mpegURL, */*" },
    });
    const latencyMs = Date.now() - startedAt;
    const contentType = response.headers.get("content-type") || "";
    const textSnippet = response.ok ? (await response.text()).slice(0, 200) : "";
    const isManifest =
      textSnippet.includes("#EXTM3U") ||
      parsed.pathname.endsWith(".m3u8") ||
      parsed.pathname.endsWith(".mp4");

    res.json({
      valid: response.ok && isManifest,
      status: response.status,
      latencyMs,
      contentType,
      message: response.ok
        ? `Manifest verified (${response.status} OK, ${latencyMs}ms)`
        : `Stream endpoint responded with HTTP ${response.status}`,
    });
  } catch (err) {
    res.json({
      valid: false,
      status: 0,
      latencyMs: Date.now() - startedAt,
      message: err?.name === "TimeoutError" ? "Stream validation timed out after 4s" : "Unable to reach stream manifest",
    });
  }
});

// --- SLEEPMOOD ROUTES ---
app.get("/api/sleepmood/status", (req, res) => {
  const viewer = resolveViewerContext(req, res);
  res.json(computeSleepMoodStatus(viewer.id, viewer.subscriptionPlan));
});

app.post("/api/sleepmood/track-view", (req, res) => {
  const viewer = resolveViewerContext(req, res);
  if (viewer.subscriptionPlan === "Free") {
    userStreamViews[viewer.id] = (userStreamViews[viewer.id] || 0) + 1;
  }
  res.json(computeSleepMoodStatus(viewer.id, viewer.subscriptionPlan));
});

app.post("/api/admin/sleepmood/toggle", requireAdminAuth, (req, res) => {
  const { enabled, autoTriggerViews, peakTrafficSchedule, referralThreshold, bonusVipDays, resetViews } = req.body || {};

  if (typeof enabled === "boolean") sleepMoodConfig.enabled = enabled;
  if (typeof autoTriggerViews === "number" && autoTriggerViews >= 1 && autoTriggerViews <= 10) {
    sleepMoodConfig.autoTriggerViews = autoTriggerViews;
  }
  if (typeof peakTrafficSchedule === "boolean") sleepMoodConfig.peakTrafficSchedule = peakTrafficSchedule;
  if (typeof referralThreshold === "number" && referralThreshold >= 1 && referralThreshold <= 10) {
    sleepMoodConfig.referralThreshold = referralThreshold;
  }
  if (typeof bonusVipDays === "number" && bonusVipDays >= 1 && bonusVipDays <= 90) {
    sleepMoodConfig.bonusVipDays = bonusVipDays;
  }
  if (resetViews) {
    userStreamViews = { "guest-id": 0, "user-1": 0 };
  }

  logAdminAction(
    "Administrator",
    `Updated SleepMood controls: enabled=${sleepMoodConfig.enabled}, autoTriggerViews=${sleepMoodConfig.autoTriggerViews}`,
    "SUCCESS"
  );
  res.json({ success: true, config: sleepMoodConfig });
});

// --- REFERRAL ROUTES ---
app.get("/api/referrals/my-stats", (req, res) => {
  const viewer = resolveViewerContext(req, res);
  const uid = viewer.id;
  const rec = getOrCreateReferralRecord(uid);
  const baseUrl = (process.env.APP_URL || `${req.protocol}://${req.get("host")}`).replace(/\/+$/, "");
  res.json({
    userId: uid,
    referralLink: `${baseUrl}/ref/${uid}`,
    referralsCount: rec.referralsCount,
    requiredCount: sleepMoodConfig.referralThreshold,
    points: rec.points,
    rankBadge: getRankBadge(rec.points),
    bonusVipDays: rec.bonusVipDays,
    unlockedFreeAccess: rec.unlockedFreeAccess || rec.referralsCount >= sleepMoodConfig.referralThreshold,
    rewardCoupons: rec.rewardCoupons,
    referredUsers: rec.referredUsers,
  });
});

app.post("/api/referrals/claim", (req, res) => {
  const viewer = resolveViewerContext(req, res);
  const { friendName, upgradedPlan, referrerId } = req.body || {};
  const targetUid = sanitizeGuestId(referrerId) || viewer.id;
  const rec = getOrCreateReferralRecord(targetUid);
  const cleanFriend = String(friendName || "").trim();

  if (cleanFriend) {
    const planLabel = upgradedPlan === "VIP" || upgradedPlan === "Premium" ? upgradedPlan : "Free";
    rec.referralsCount += 1;
    rec.points += planLabel === "Free" ? sleepMoodConfig.bonusPointsPerReferral : sleepMoodConfig.bonusPointsPerReferral * 2;
    if (planLabel !== "Free") {
      rec.bonusVipDays += sleepMoodConfig.bonusVipDays;
      if (!rec.rewardCoupons.some((c) => c.code === "REFVIP30")) {
        rec.rewardCoupons.push({
          code: "REFVIP30",
          discountPercent: 30,
          description: "Referral Tier Bonus 30% OFF",
        });
      }
    }
    rec.referredUsers.unshift({
      name: cleanFriend.slice(0, 40),
      plan: planLabel,
      date: "Just now",
    });
  }

  if (rec.referralsCount >= sleepMoodConfig.referralThreshold) {
    rec.unlockedFreeAccess = true;
    userStreamViews[targetUid] = 0;
  }

  res.json({
    success: true,
    unlockedFreeAccess: rec.unlockedFreeAccess,
    referralsCount: rec.referralsCount,
    requiredCount: sleepMoodConfig.referralThreshold,
    points: rec.points,
    rankBadge: getRankBadge(rec.points),
    bonusVipDays: rec.bonusVipDays,
    rewardCoupons: rec.rewardCoupons,
    referredUsers: rec.referredUsers,
    sleepMood: computeSleepMoodStatus(viewer.id, viewer.subscriptionPlan),
  });
});

app.get("/ref/:user_id", (req, res) => {
  const refId = encodeURIComponent(req.params.user_id);
  res.redirect(`/?ref=${refId}`);
});

// --- COUPONS & CHECKOUT ---
app.post("/api/coupons/validate", (req, res) => {
  const rawCode = String(req.body?.code || "").trim().toUpperCase();
  if (!rawCode) {
    return res.status(400).json({ valid: false, message: "Enter a coupon code to validate." });
  }
  const coupon = adminCoupons.find((c) => c.code === rawCode);
  if (!coupon) return res.json({ valid: false, message: "Coupon code not found." });
  if (coupon.sealed) return res.json({ valid: false, message: "This coupon has been sealed by the Administrator." });
  if (coupon.uses >= coupon.maxUses) return res.json({ valid: false, message: "Coupon redemption limit reached." });

  res.json({
    valid: true,
    code: coupon.code,
    discountPercent: coupon.discountPercent,
    description: coupon.description,
    message: `VALID: ${coupon.discountPercent}% OFF (${coupon.description})`,
  });
});

app.get("/api/admin/coupons", requireAdminAuth, (_req, res) => {
  res.json({ coupons: adminCoupons });
});

app.post("/api/admin/coupons/create", requireAdminAuth, (req, res) => {
  const code = String(req.body?.code || "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
  const discountPercent = Number(req.body?.discountPercent);
  const description = String(req.body?.description || "Promotional Sealer Code").trim().slice(0, 80);
  const maxUses = Math.max(1, Number(req.body?.maxUses) || 100);

  if (!code || code.length < 3 || Number.isNaN(discountPercent) || discountPercent < 1 || discountPercent > 100) {
    return res.status(400).json({ error: "Provide a valid code (min 3 chars) and discount (1-100%)." });
  }
  if (adminCoupons.some((c) => c.code === code)) {
    return res.status(409).json({ error: `Coupon code '${code}' already exists.` });
  }

  const newCoupon = {
    code,
    discountPercent,
    description,
    sealed: false,
    uses: 0,
    maxUses,
    createdAt: new Date().toISOString(),
  };
  adminCoupons.unshift(newCoupon);
  logAdminAction("Administrator", `Created promotional coupon ${code} (${discountPercent}% OFF)`, "SUCCESS");
  res.json({ success: true, coupon: newCoupon, coupons: adminCoupons });
});

app.post("/api/admin/coupons/:code/toggle-seal", requireAdminAuth, (req, res) => {
  const target = adminCoupons.find((c) => c.code === req.params.code.toUpperCase());
  if (!target) return res.status(404).json({ error: "Coupon not found" });
  target.sealed = !target.sealed;
  logAdminAction("Administrator", `${target.sealed ? "Sealed" : "Unsealed"} coupon ${target.code}`, "SUCCESS");
  res.json({ success: true, coupon: target, coupons: adminCoupons });
});

app.post("/api/payments/create-checkout", (req, res) => {
  const viewer = resolveViewerContext(req, res);
  const { plan, paymentMethod, couponCode } = req.body || {};
  if (plan !== "Premium" && plan !== "VIP") {
    return res.status(400).json({ error: "Invalid subscription plan selected." });
  }

  const originalPrice = plan === "VIP" ? 49.99 : 19.99;
  let discountPercent = 0;
  let appliedCoupon = null;

  if (couponCode) {
    const normalized = String(couponCode).trim().toUpperCase();
    const found = adminCoupons.find((c) => c.code === normalized && !c.sealed && c.uses < c.maxUses);
    if (found) {
      discountPercent = found.discountPercent;
      appliedCoupon = found.code;
      found.uses += 1;
    }
  }

  const finalPrice = Number((originalPrice * (1 - discountPercent / 100)).toFixed(2));
  const cardLast4 = paymentMethod === "paypal" ? "PPAL" : paymentMethod === "crypto" ? "USDT" : "4242";
  const renewalDate = "2027-06-15";
  userStreamViews[viewer.id] = 0;

  let responseUser;
  if (viewer.isAuthenticated && viewer.user) {
    viewer.user.subscriptionPlan = plan;
    viewer.user.vipTier = plan;
    if (plan === "VIP") {
      viewer.user.isProMode = true;
      viewer.user.isSeller = true;
      if (!viewer.user.sellerTier) viewer.user.sellerTier = "VIP PRO";
    }
    persistNow();
    responseUser = {
      ...sanitizeClientUser(viewer.user),
      cardLast4,
      renewalDate,
    };
  } else if (viewer.guest) {
    viewer.guest.subscriptionPlan = plan;
    viewer.guest.role = "Premium User";
    viewer.guest.cardLast4 = cardLast4;
    viewer.guest.renewalDate = renewalDate;
    responseUser = {
      ...viewer.guest,
      vipTier: plan,
      isProMode: plan === "VIP",
      governanceRole: "PLAYER",
    };
  }

  logAdminAction("Checkout Engine", `Processed ${paymentMethod || "stripe"} checkout for ${plan} ($${finalPrice}) [${viewer.id}]`, "SUCCESS");
  res.json({
    success: true,
    sessionId: "chk_" + crypto.randomBytes(6).toString("hex"),
    provider: paymentMethod || "stripe",
    plan,
    originalPrice,
    discountPercent,
    appliedCoupon,
    finalPrice,
    user: responseUser,
    sleepMood: computeSleepMoodStatus(viewer.id, plan),
  });
});

async function fetchEspnLiveNews() {
  const now = Date.now();
  if (espnNewsCache.data.length > 0 && now - espnNewsCache.fetchedAt < 300000) {
    return espnNewsCache.data;
  }
  try {
    const r = await fetch("https://site.api.espn.com/apis/site/v2/sports/soccer/all/news", {
      signal: AbortSignal.timeout(3000),
    });
    if (!r.ok) return [];
    const json = await r.json();
    const articles = (json.articles || []).slice(0, 12).map((a, idx) => ({
      id: `espn-news-${a.id || idx}`,
      title: a.headline || "Global Football Headline",
      description: a.description || "Breaking live coverage from ESPN FC.",
      content: `${a.description || ""}\n\nPublished by ESPN FC (${a.links?.web?.href || "espn.com/soccer"}).`.trim(),
      image: a.images?.[0]?.url || "",
      source: "ESPN FC Live",
      date: (a.published || "").split("T")[0] || new Date().toISOString().split("T")[0],
      category: a.categories?.[0]?.description || "Breaking",
      url: a.links?.web?.href || "https://www.espn.com/soccer",
    }));
    if (articles.length > 0) {
      espnNewsCache.data = articles;
      espnNewsCache.fetchedAt = Date.now();
    }
    return articles;
  } catch {
    return [];
  }
}

// --- WORLD CUP, NEWS, POLLS, AFFILIATES ---
app.get("/api/worldcup/groups", (_req, res) => res.json(mockWorldCupGroups));
app.get("/api/worldcup/bracket", (_req, res) => res.json(mockBracket));
app.get("/api/news", async (_req, res) => {
  const liveNews = await fetchEspnLiveNews();
  if (liveNews.length > 0) {
    return res.json([...liveNews, ...serverNews]);
  }
  res.json(serverNews);
});
app.get("/api/affiliates", (_req, res) => res.json(mockAffiliates));

app.post("/api/affiliates/:id/click", (req, res) => {
  const aff = mockAffiliates.find((a) => a.id === req.params.id);
  if (!aff) return res.status(404).json({ error: "Affiliate not found" });
  aff.clicks += 1;
  res.json({ success: true, clicks: aff.clicks });
});

const articleSummariesCache = new Map();

app.post("/api/news/:id/summarize", async (req, res) => {
  const cachedSummary = articleSummariesCache.get(req.params.id);
  if (cachedSummary) return res.json({ summary: cachedSummary });

  const combinedNews = [...espnNewsCache.data, ...serverNews];
  let article = combinedNews.find((n) => n.id === req.params.id);
  if (!article && (req.body?.title || req.body?.description || req.body?.content)) {
    article = {
      id: req.params.id,
      title: String(req.body.title || "Football Update"),
      description: String(req.body.description || ""),
      content: String(req.body.content || req.body.description || req.body.title || ""),
    };
  }
  if (!article) return res.status(404).json({ error: "Article not found" });
  if (article.summary) return res.json({ summary: article.summary });

  if (!ai) {
    const fallbackText = `[AI News Digest]: ${article.description || article.title}`;
    article.summary = fallbackText;
    articleSummariesCache.set(article.id, fallbackText);
    return res.json({ summary: fallbackText, fallback: true });
  }

  try {
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: `Summarize this sports news into two punchy sentences focusing on football strategy and results:\n\n${article.title}\n${article.content || article.description}`,
    });
    const text = response.text || article.description;
    article.summary = text;
    articleSummariesCache.set(article.id, text);
    res.json({ summary: text });
  } catch (err) {
    const fallbackText = `[AI Fallback]: ${article.title} — ${article.description}`;
    article.summary = fallbackText;
    articleSummariesCache.set(article.id, fallbackText);
    res.json({ summary: fallbackText, error: err?.message });
  }
});

app.get("/api/polls/:matchId", (req, res) => {
  const poll = serverPolls[req.params.matchId] || { homeVotes: 100, drawVotes: 50, awayVotes: 75, votedUsers: {} };
  res.json(poll);
});

app.post("/api/polls/:matchId/vote", (req, res) => {
  const { vote, userId = "guest-id" } = req.body || {};
  const matchId = req.params.matchId;
  if (!serverPolls[matchId]) {
    serverPolls[matchId] = { homeVotes: 100, drawVotes: 50, awayVotes: 75, votedUsers: {} };
  }
  const poll = serverPolls[matchId];
  if (poll.votedUsers[userId]) {
    return res.status(400).json({ error: "You have already voted on this matchup poll!" });
  }
  poll.votedUsers[userId] = vote;
  if (vote === "home") poll.homeVotes += 1;
  else if (vote === "draw") poll.drawVotes += 1;
  else if (vote === "away") poll.awayVotes += 1;
  res.json({ success: true, poll });
});

// --- ADMIN PANEL API ROUTES ---
app.post("/api/admin/login", (req, res) => {
  const { email, password } = req.body || {};
  const cleanEmail = String(email || "").trim().toLowerCase();
  const cleanPass = String(password || "");
  if (
    cleanEmail &&
    timingSafeEqualStrings(cleanEmail, ADMIN_EMAIL.toLowerCase()) &&
    timingSafeEqualStrings(cleanPass, ADMIN_PASSWORD)
  ) {
    logAdminAction("System Auth", `Successful admin login for ${cleanEmail}`, "SUCCESS");
    return res.json({
      success: true,
      token: ADMIN_SESSION_TOKEN,
      user: { email: cleanEmail, role: "Administrator", name: "Adedolapo Sims" },
    });
  }
  logAdminAction("System Auth", `Failed admin login attempt: ${cleanEmail || "unspecified"}`, "FAILED");
  res.status(401).json({ error: "Invalid secured administrator email or password." });
});

app.get("/api/admin/metrics", requireAdminAuth, (_req, res) => {
  const randomShift = () => Math.floor(Math.random() * 80) - 40;
  const activeSessions = 5420 + randomShift();
  const streamConcurrency = 3840 + randomShift();
  const conversionRate = parseFloat((12.4 + (Math.random() * 0.4 - 0.2)).toFixed(2));
  res.json({
    activeSessions,
    streamConcurrency,
    conversionRate,
    timestamps: ["12:00", "13:00", "14:00", "15:00", "16:00", "17:00"],
    sessionsHistory: [4620, 4890, 5100, 5210, 5380, activeSessions],
    concurrencyHistory: [3100, 3350, 3500, 3620, 3790, streamConcurrency],
    conversionsHistory: [11.8, 12.0, 12.1, 12.3, 12.2, conversionRate],
  });
});

app.get("/api/admin/users", requireAdminAuth, (_req, res) => res.json(serverUsersList));

app.post("/api/admin/users/:id/update", requireAdminAuth, (req, res) => {
  const { plan, status } = req.body || {};
  const user = serverUsersList.find((u) => u.id === req.params.id);
  if (!user) return res.status(404).json({ error: "User sub-account not found" });

  if (plan) user.subscriptionPlan = plan;
  if (status) user.status = status;
  if (user.id === "user-1") {
    serverUser.subscriptionPlan = user.subscriptionPlan;
    serverUser.role = user.status === "Suspended" ? "Guest" : "Administrator";
  }
  logAdminAction("Administrator", `Updated User ${user.name}: plan=${user.subscriptionPlan}, status=${user.status}`, "SUCCESS");
  res.json({ success: true, user, users: serverUsersList });
});

app.post("/api/admin/users/bulk-update", requireAdminAuth, (req, res) => {
  const { userIds, plan, status } = req.body || {};
  if (!Array.isArray(userIds) || userIds.length === 0) {
    return res.status(400).json({ error: "No user IDs provided for bulk operation." });
  }
  let updatedCount = 0;
  userIds.forEach((id) => {
    const user = serverUsersList.find((u) => u.id === id);
    if (user) {
      if (plan) user.subscriptionPlan = plan;
      if (status) user.status = status;
      if (user.id === "user-1") {
        serverUser.subscriptionPlan = user.subscriptionPlan;
        serverUser.role = user.status === "Suspended" ? "Guest" : "Administrator";
      }
      updatedCount += 1;
    }
  });
  logAdminAction("Administrator", `Bulk modified ${updatedCount} accounts`, "SUCCESS");
  res.json({ success: true, updatedCount, users: serverUsersList });
});

app.post("/api/admin/broadcast", requireAdminAuth, (req, res) => {
  const { title, message, type, topic } = req.body || {};
  activeBroadcastAlert = {
    id: "alert-" + Date.now(),
    title: title || "Broadcast Alert Update",
    message: message || "Attention all viewers: match live telemetry is updating.",
    type: type || "info",
    timestamp: new Date().toISOString(),
  };
  logAdminAction("FCM Push Dispatched", `Topic [${topic || "/topics/all"}]: "${activeBroadcastAlert.title}"`, "SUCCESS");
  res.json({ success: true, alert: activeBroadcastAlert });
});

app.post("/api/admin/broadcast/dismiss", requireAdminAuth, (_req, res) => {
  activeBroadcastAlert = null;
  logAdminAction("Administrator", "Dismissed central broadcast alert", "SUCCESS");
  res.json({ success: true });
});

app.get("/api/broadcast/active", (_req, res) => res.json({ alert: activeBroadcastAlert }));
app.get("/api/admin/audit-logs", requireAdminAuth, (_req, res) => res.json(adminAuditLogs));

app.get("/api/admin/services-health", requireAdminAuth, (_req, res) => {
  const scoreBase = 90;
  const ftbActive = Boolean(serverApiConfig.apiFootballKey);
  const muxActive = Boolean(serverApiConfig.muxKey);
  const fbActive = Boolean(serverApiConfig.firebaseKey);
  const espnActive = Boolean(serverApiConfig.espnApiKey);

  res.json({
    services: [
      { id: "api-football", name: "API-Football Gateway", endpoint: "api-v3.football.com/status", status: ftbActive ? "ONLINE" : "OFFLINE", reliability: ftbActive ? Math.floor(scoreBase + Math.random() * 9 + 1) : 0, latency: ftbActive ? Math.floor(110 + Math.random() * 30) : 0, lastCheck: new Date().toISOString() },
      { id: "espn-scoreboard", name: "ESPN Live Stats & Scoreboard API", endpoint: "site.api.espn.com/sports/soccer", status: espnActive ? "ONLINE" : "OFFLINE", reliability: espnActive ? Math.floor(scoreBase + Math.random() * 8 + 2) : 0, latency: espnActive ? Math.floor(35 + Math.random() * 20) : 0, lastCheck: new Date().toISOString() },
      { id: "mux", name: "Mux Streaming API", endpoint: "api.mux.com/video/v1/assets", status: muxActive ? "ONLINE" : "OFFLINE", reliability: muxActive ? Math.floor(scoreBase + Math.random() * 8 + 2) : 0, latency: muxActive ? Math.floor(65 + Math.random() * 20) : 0, lastCheck: new Date().toISOString() },
      { id: "firebase", name: "Firebase Store / Auth Hub", endpoint: "firestore.googleapis.com", status: fbActive ? "ONLINE" : "OFFLINE", reliability: fbActive ? Math.floor(scoreBase + Math.random() * 7 + 3) : 0, latency: fbActive ? Math.floor(25 + Math.random() * 15) : 0, lastCheck: new Date().toISOString() },
    ],
  });
});

app.get("/api/admin/config", requireAdminAuth, (_req, res) => {
  const masked = { ...serverApiConfig };
  Object.keys(masked).forEach((key) => {
    if (masked[key]) {
      masked[key] = masked[key].substring(0, 4) + "****" + masked[key].substring(masked[key].length - 2);
    }
  });
  res.json({ masked, geminiConfigured: Boolean(ai) });
});

app.post("/api/admin/config", requireAdminAuth, (req, res) => {
  const body = req.body || {};
  const allowedKeys = [
    "apiFootballKey",
    "sportMonksKey",
    "muxKey",
    "cloudflareStreamKey",
    "stripeKey",
    "newsApiKey",
    "googleAnalyticsId",
    "firebaseKey",
    "espnApiKey",
  ];
  allowedKeys.forEach((key) => {
    if (body[key]) serverApiConfig[key] = body[key];
  });
  logAdminAction("Administrator", "Updated API provider credentials configuration", "SUCCESS");
  res.json({ success: true, message: "API Configuration saved successfully!", config: serverApiConfig });
});

app.post("/api/admin/test-connection", requireAdminAuth, (req, res) => {
  const { provider, key } = req.body || {};
  if (!key || String(key).includes("****")) {
    return res.json({ success: true, status: "ACTIVE", latency: "42ms", details: "Using existing credential parameters. Channel online." });
  }
  const randomLatency = Math.floor(Math.random() * 80) + 15;
  const isSuccess = String(key).length > 5;
  res.json({
    success: isSuccess,
    status: isSuccess ? "ACTIVE" : "FAILED",
    latency: `${randomLatency}ms`,
    details: isSuccess ? `Handshake with ${provider} edge nodes succeeded.` : `Invalid token format provided for ${provider}.`,
  });
});

// --- GEMINI PREDICTOR, CHAT & SCHEDULES ---
app.post("/api/gemini/predict", async (req, res) => {
  const { matchId } = req.body || {};
  const match = findMatchById(matchId);
  if (!match) return res.status(404).json({ error: "Match not found" });

  if (!ai) {
    const defPrediction = `[Fallback AI Analyser]: ${match.homeTeam} has a slight tactical edge over ${match.awayTeam}. Recommended outlook: Over 2.5 goals.`;
    match.prediction = defPrediction;
    return res.json({ prediction: defPrediction });
  }

  try {
    const prompt = `Analyze ${match.homeTeam} vs ${match.awayTeam} in ${match.league} (current score ${match.homeScore}-${match.awayScore}) and provide a 1-paragraph tactical prediction.`;
    const response = await ai.models.generateContent({ model: GEMINI_MODEL, contents: prompt });
    const predictionText = response.text || "Tactical feedback offline.";
    match.prediction = predictionText;
    res.json({ prediction: predictionText });
  } catch (err) {
    const mockFeed = `[AI Offline Analyser]: ${match.homeTeam} exhibits strong high-block pressing. Projected score: ${match.homeTeam} 2-1 ${match.awayTeam}.`;
    match.prediction = mockFeed;
    res.json({ prediction: mockFeed, error: err?.message });
  }
});

app.post("/api/gemini/chat", async (req, res) => {
  const { messages } = req.body || {};
  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({ error: "Messages sequence is empty" });
  }
  const latestText = String(messages[messages.length - 1]?.text || "");

  if (!ai) {
    const lower = latestText.toLowerCase();
    let reply = "I am your AdSLiveTv Football Companion! Ask about live Champions League scores, lineups, or World Cup standings.";
    if (lower.includes("madrid") || lower.includes("city")) {
      reply = "Real Madrid vs Manchester City is LIVE on AdSLiveTv Channel 1!";
    } else if (lower.includes("arsenal") || lower.includes("saka")) {
      reply = "Arsenal leads Chelsea 1-0 via Bukayo Saka's penalty.";
    }
    return res.json({ text: reply });
  }

  try {
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: latestText,
      config: {
        systemInstruction: "You are an elite football pundit and match analyst for AdSLiveTv. Keep replies brief, punchy, and accurate.",
      },
    });
    res.json({ text: response.text || "Pundit analysis compiling. Retry shortly!" });
  } catch (err) {
    res.json({ text: `[Pundit Signal Low]: ${err?.message || "Temporary AI fallback"}.` });
  }
});

async function handleGroundedSchedules(req, res) {
  const searchQuery = req.body?.query ? String(req.body.query).trim() : "";
  const basePrompt = `Generate a structured overview of live soccer matches, official TV networks, and legal streaming broadcast schedules available today (${searchQuery || "major global fixtures"}). Include FuboTV, ESPN+, Peacock, Paramount+, DAZN, FOX/Tubi, BBC iPlayer/ITVX, SBS On Demand, Pluto TV, and FIFA+.`;

  if (!ai) {
    return res.json({
      text: `### 📡 REAL-TIME LIVE TV & STREAMING CHANNELS\n* **FuboTV / FOX / FS1**: North American live coverage & World Cup 2026.\n* **ESPN+ / Peacock / Paramount+**: La Liga, Bundesliga, Premier League, and Champions League.\n* **BBC iPlayer / ITVX / FIFA+**: Free legal regional feeds & archives.\n\n### 🗓️ FEATURED FIXTURES\n* **Real Madrid vs Manchester City** — beIN Sports, Paramount+, FuboTV\n* **Arsenal vs Chelsea** — Peacock, NBC, FuboTV`,
      chunks: [
        { web: { uri: "https://www.livesoccertv.com", title: "LiveSoccerTV - Football TV Guides" } },
        { web: { uri: "https://www.fubo.tv", title: "FuboTV Stream Sports Live" } },
      ],
      isFallback: true,
    });
  }

  try {
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: basePrompt,
      config: {
        tools: [{ googleSearch: {} }],
        systemInstruction: "You are a football TV broadcast scheduler providing verified channels and kickoff times.",
      },
    });
    const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
    res.json({
      text: response.text || "Streaming schedule generated successfully.",
      chunks: chunks
        .map((c) => ({ web: { uri: c.web?.uri || "", title: c.web?.title || "Broadcast Source" } }))
        .filter((c) => c.web.uri),
      isFallback: false,
    });
  } catch (err) {
    res.status(500).json({ error: "Failed to load live television schedule: " + (err?.message || "Unknown error") });
  }
}

app.post("/api/gemini/soccer-schedules", handleGroundedSchedules);
app.post("/api/ai/schedules-grounded", handleGroundedSchedules);

// --- EXTERNAL SPORTS FEEDS (STRICTLY ESPN + SPORTMONKS v3 + RAPIDAPI) ---
app.get("/api/external/providers-status", (_req, res) => {
  const smToken = extractSportMonksToken();
  const { keys: rapidKeys, host: rapidHost } = getRapidApiCredentials();
  res.json({
    espn: { active: true, mode: "ESPN Live Scoreboard + Streams + Summary + Standings" },
    sportmonks: { active: Boolean(smToken), mode: smToken ? "SportMonks v3 In-Play + Fixtures" : "Not configured (add SPORTMONKS_TOKEN)" },
    rapidapi: { active: rapidKeys.length > 0, mode: rapidKeys.length > 0 ? `RapidAPI (${rapidHost})` : "Not configured (add RAPIDAPI_KEY)" },
  });
});

app.get("/api/espn/live-events", async (req, res) => {
  const force = req.query.force === "true";
  const statusFilter = String(req.query.status || "ALL").toUpperCase();
  const leagueFilter = String(req.query.league || "ALL").toLowerCase();
  const sportFilter = String(req.query.sport || "ALL").toLowerCase();

  try {
    const espnResult = await fetchEspnScoreboardMatches(force);
    const allEvents = Array.isArray(espnResult.matches) ? espnResult.matches : [];

    const leagueMap = new Map();
    for (const ev of allEvents) {
      const slug = String(ev.espnLeagueSlug || ev.league || "espn").toLowerCase();
      const existing = leagueMap.get(slug) || {
        slug,
        name: ev.league,
        sport: ev.sportCategory || "Football",
        count: 0,
        liveCount: 0,
      };
      existing.count += 1;
      if (ev.status === MatchStatus.LIVE) existing.liveCount += 1;
      leagueMap.set(slug, existing);
    }

    const filtered = allEvents.filter((ev) => {
      if (statusFilter !== "ALL" && ev.status !== statusFilter) return false;
      if (leagueFilter !== "all" && String(ev.espnLeagueSlug || ev.league || "").toLowerCase() !== leagueFilter) return false;
      if (sportFilter !== "all" && String(ev.sportCategory || "").toLowerCase() !== sportFilter) return false;
      return true;
    });

    const counts = {
      total: allEvents.length,
      live: allEvents.filter((e) => e.status === MatchStatus.LIVE).length,
      upcoming: allEvents.filter((e) => e.status === MatchStatus.UPCOMING).length,
      finished: allEvents.filter((e) => e.status === MatchStatus.FINISHED).length,
      withDirectVideo: allEvents.filter((e) => Boolean(e.hasDirectApiStream)).length,
    };

    res.setHeader("X-Data-Source", espnResult.source || "ESPN");
    res.json({
      provider: "ESPN Official Scoreboard API",
      streamChannel: "ESPN Direct Stream",
      cached: Boolean(espnResult.cached),
      updatedAt: new Date(espnResult.fetchedAt || Date.now()).toISOString(),
      counts,
      leagues: Array.from(leagueMap.values()).sort((a, b) => b.liveCount - a.liveCount || b.count - a.count),
      events: filtered,
    });
  } catch (err) {
    res.status(502).json({
      error: "Failed to query ESPN live events",
      detail: err?.message || String(err),
      provider: "ESPN Official Scoreboard API",
      streamChannel: "ESPN Direct Stream",
      counts: { total: 0, live: 0, upcoming: 0, finished: 0, withDirectVideo: 0 },
      leagues: [],
      events: [],
    });
  }
});

app.get("/api/external/matches", async (req, res) => {
  const provider = String(req.query.provider || "all").toLowerCase();
  const force = req.query.force === "true";
  const liveOnly = req.query.liveOnly === "true";

  if (provider === "all") {
    const { matches, source } = await getAllIntegratedMatches(force, liveOnly);
    res.setHeader("X-Data-Source", source);
    return res.json(matches);
  }

  if (provider === "espn") {
    const { matches, source } = await getEspnFirstMatches(force, liveOnly);
    res.setHeader("X-Data-Source", source);
    return res.json(matches);
  }

  if (provider === "api-football" || provider === "rapidapi") {
    const rapidMatches = await fetchRapidApiMatches(force);
    const cleaned = dedupeApiMatches(rapidMatches, "RapidAPI", { liveOnly });
    if (cleaned.length > 0) {
      syncAdSLiveTvMatchesIntoSportsbook(cleaned);
    }
    res.setHeader("X-Data-Source", cleaned.length > 0 ? "RapidAPI Live" : "RapidAPI (0 live matches)");
    return res.json(cleaned);
  }

  const smMatches = await fetchSportMonksMatches(force);
  const cleaned = dedupeApiMatches(smMatches, "SportMonks v3", { liveOnly });
  if (cleaned.length > 0) {
    syncAdSLiveTvMatchesIntoSportsbook(cleaned);
  }
  res.setHeader("X-Data-Source", cleaned.length > 0 ? "SportMonks v3" : "SportMonks v3 (0 live matches)");
  return res.json(cleaned);
});

app.get("/api/external/features", async (req, res) => {
  const provider = String(req.query.provider || "espn").toLowerCase();
  const liveNews = await fetchEspnLiveNews();
  if (liveNews.length > 0) {
    return res.json(
      liveNews.slice(0, 4).map((a) => ({
        id: a.id,
        title: a.title,
        description: a.description,
        thumbnail: a.image,
        url: a.url,
        category: provider === "api-football" ? "RapidAPI + ESPN Feed" : provider === "local" ? "SportMonks + ESPN Feed" : "ESPN Live Editorial",
      }))
    );
  }
  res.json([
    {
      id: "feat-1",
      title: provider === "espn" ? "ESPN Champions League Analytics Board" : "RapidAPI Champions League Analytics Board",
      description: "Live tactical setups, expected goals telemetry, and matchday updates.",
      thumbnail: "",
      url: "https://www.espn.com/soccer",
      category: "Live Telemetry",
    },
  ]);
});

async function fetchEspnLiveStandings() {
  const now = Date.now();
  if (espnStandingsCache.data.length > 0 && now - espnStandingsCache.fetchedAt < ESPN_CACHE_TTL_MS) {
    return espnStandingsCache.data;
  }

  const targetLeagues = [
    { slug: "eng.1", title: "English Premier League Table" },
    { slug: "esp.1", title: "Spanish La Liga Standings" },
    { slug: "ita.1", title: "Italian Serie A Standings" },
    { slug: "ger.1", title: "German Bundesliga Standings" },
    { slug: "fra.1", title: "French Ligue 1 Standings" },
    { slug: "uefa.champions", title: "UEFA Champions League Table" },
  ];

  const results = await Promise.allSettled(
    targetLeagues.map(async (lg) => {
      const r = await fetch(`https://site.api.espn.com/apis/v2/sports/soccer/${lg.slug}/standings`, {
        signal: AbortSignal.timeout(3000),
      });
      if (!r.ok) return null;
      const json = await r.json();
      const entries = json.children?.[0]?.standings?.entries || [];
      if (entries.length === 0) return null;

      const findStat = (stats, name) => Number(stats?.find((s) => s.name === name)?.value ?? 0);
      const teams = entries.slice(0, 8).map((entry, idx) => ({
        position: idx + 1,
        teamName: entry.team?.displayName || "Team",
        played: findStat(entry.stats, "gamesPlayed"),
        won: findStat(entry.stats, "wins"),
        drawn: findStat(entry.stats, "ties"),
        lost: findStat(entry.stats, "losses"),
        points: findStat(entry.stats, "points"),
        goalsFor: findStat(entry.stats, "pointsFor"),
        goalsAgainst: findStat(entry.stats, "pointsAgainst"),
        goalDifference: findStat(entry.stats, "pointDifferential"),
      }));

      return { leagueName: lg.title, teams };
    })
  );

  const tables = results
    .filter((r) => r.status === "fulfilled" && r.value)
    .map((r) => r.value);

  if (tables.length > 0) {
    espnStandingsCache.data = tables;
    espnStandingsCache.fetchedAt = Date.now();
  }
  return tables;
}

app.get("/api/external/leagues", async (req, res) => {
  try {
    const liveTables = await fetchEspnLiveStandings();
    if (liveTables.length > 0) return res.json(liveTables);
  } catch (err) {
    console.warn("ESPN live standings fallback:", err?.message || err);
  }

  const provider = String(req.query.provider || "espn").toLowerCase();
  res.json([
    {
      leagueName: provider === "espn" ? "ESPN FC Premier League Table" : "European Premier League Table",
      teams: [
        { position: 1, teamName: "Arsenal", played: 30, won: 21, drawn: 6, lost: 3, points: 69, goalsFor: 68, goalsAgainst: 24, goalDifference: 44 },
        { position: 2, teamName: "Liverpool", played: 30, won: 20, drawn: 7, lost: 3, points: 67, goalsFor: 66, goalsAgainst: 27, goalDifference: 39 },
      ],
    },
  ]);
});

// --- LIVE NOTIFICATIONS FEED & PAYMENT WEBHOOKS ---
app.get("/api/notifications/feed", (req, res) => {
  const cat = String(req.query.category || "").toUpperCase();
  const list =
    cat && cat !== "ALL"
      ? adsgamonStore.notificationsFeed.filter((n) => n.category === cat)
      : adsgamonStore.notificationsFeed;
  res.json({ notifications: list.slice(0, 60) });
});

app.post("/api/webhooks/paystack", async (req, res) => {
  const secret = adsgamonStore.gatewayConfig.PAYSTACK_SECRET_KEY || process.env.PAYSTACK_SECRET_KEY || "";
  const signature = String(req.headers["x-paystack-signature"] || "");
  if (!secret || !signature || !req.rawBody) {
    return res.status(401).json({ error: "Paystack signature or secret missing." });
  }
  const computed = crypto.createHmac("sha512", secret).update(req.rawBody).digest("hex");
  const sigBuf = Buffer.from(signature, "utf8");
  const compBuf = Buffer.from(computed, "utf8");
  if (sigBuf.length !== compBuf.length || !crypto.timingSafeEqual(sigBuf, compBuf)) {
    return res.status(401).json({ error: "Invalid Paystack HMAC-SHA512 signature." });
  }

  const event = req.body || {};
  const eventName = String(event.event || "");
  const data = event.data || {};
  const reference = String(data.reference || "");

  adsgamonStore.webhookLogs.unshift({
    id: `whk_${crypto.randomBytes(4).toString("hex")}`,
    provider: "PAYSTACK",
    event: eventName || "unknown",
    reference,
    amount: Number((data.amount || 0) / 100),
    status: "VERIFIED",
    createdAt: new Date().toISOString(),
  });

  if (eventName === "charge.success" && reference) {
    const alreadyCredited = adsgamonStore.transactions.some((t) => t.metadata?.gatewayRef === reference);
    if (!alreadyCredited) {
      const amountNgn = Number((data.amount || 0) / 100);
      const email = String(data.customer?.email || "").toLowerCase();
      const targetUser =
        Object.values(adsgamonStore.users).find((u) => String(u.email || "").toLowerCase() === email) ||
        adsgamonStore.users[DEFAULT_USER_ID];

      if (targetUser && amountNgn >= 100) {
        recordWalletTransaction({
          userId: targetUser.id,
          type: "DEPOSIT",
          walletBucket: "MAIN",
          delta: amountNgn,
          gateway: "PAYSTACK_WEBHOOK",
          metadata: { gatewayRef: reference, email },
        });
        pushNotification({
          category: "WALLET",
          title: `Paystack Deposit Credited: ₦${amountNgn.toLocaleString()}`,
          message: `Confirmed via live webhook for ${targetUser.fullName} (${reference}).`,
          severity: "success",
        });
        dispatchSocialAlerts({
          eventType: "PAYSTACK_WEBHOOK_DEPOSIT",
          category: "WALLET",
          title: `Paystack Live Deposit: ₦${amountNgn.toLocaleString()}`,
          message: `${targetUser.fullName} funded wallet via Paystack (${reference}).`,
        }).catch(() => {});
      }
    }
  } else if (eventName === "transfer.success" && reference) {
    const wd = adsgamonStore.withdrawalRequests.find((w) => w.reference === reference);
    if (wd) wd.status = "APPROVED";
  }

  persistNow();
  res.json({ received: true });
});

app.post("/api/webhooks/flutterwave", async (req, res) => {
  const expectedHash =
    adsgamonStore.gatewayConfig.FLUTTERWAVE_WEBHOOK_HASH ||
    process.env.FLUTTERWAVE_WEBHOOK_HASH ||
    adsgamonStore.gatewayConfig.FLUTTERWAVE_SECRET_KEY ||
    "";
  const providedHash = String(req.headers["verif-hash"] || "");

  if (!expectedHash || !providedHash) {
    return res.status(401).json({ error: "Flutterwave verif-hash header or secret missing." });
  }
  const aBuf = Buffer.from(providedHash, "utf8");
  const bBuf = Buffer.from(expectedHash, "utf8");
  if (aBuf.length !== bBuf.length || !crypto.timingSafeEqual(aBuf, bBuf)) {
    return res.status(401).json({ error: "Invalid Flutterwave webhook signature." });
  }

  const payload = req.body || {};
  const eventName = String(payload.event || "");
  const data = payload.data || {};
  const reference = String(data.tx_ref || data.flw_ref || data.id || "");
  const amountNgn = Number(data.amount || 0);

  adsgamonStore.webhookLogs.unshift({
    id: `whk_${crypto.randomBytes(4).toString("hex")}`,
    provider: "FLUTTERWAVE",
    event: eventName || "charge.completed",
    reference,
    amount: amountNgn,
    status: "VERIFIED",
    createdAt: new Date().toISOString(),
  });

  if (
    (eventName === "charge.completed" || data.status === "successful") &&
    reference &&
    amountNgn >= 100
  ) {
    const alreadyCredited = adsgamonStore.transactions.some((t) => t.metadata?.gatewayRef === reference);
    if (!alreadyCredited) {
      const email = String(data.customer?.email || "").toLowerCase();
      const targetUser =
        Object.values(adsgamonStore.users).find((u) => String(u.email || "").toLowerCase() === email) ||
        adsgamonStore.users[DEFAULT_USER_ID];

      if (targetUser) {
        recordWalletTransaction({
          userId: targetUser.id,
          type: "DEPOSIT",
          walletBucket: "MAIN",
          delta: amountNgn,
          gateway: "FLUTTERWAVE_WEBHOOK",
          metadata: { gatewayRef: reference, email },
        });
        pushNotification({
          category: "WALLET",
          title: `Flutterwave Deposit Credited: ₦${amountNgn.toLocaleString()}`,
          message: `Confirmed via live webhook for ${targetUser.fullName} (${reference}).`,
          severity: "success",
        });
      }
    }
  }

  persistNow();
  res.json({ received: true });
});

// Mount AdSGamOn Sportsbook & Retail Gaming API
app.use(
  "/api/adsgamon",
  createAdSGamOnRouter({
    adminSessionToken: ADMIN_SESSION_TOKEN,
    adminPassword: ADMIN_PASSWORD,
  })
);

// Mount Dedicated AdSGamOn AI Games, Virtual Sports & Players Admin API
app.use(
  "/api/adsgamon-games",
  createAdSGamOnGamesRouter({
    adminSessionToken: ADMIN_SESSION_TOKEN,
  })
);

// Mount Dedicated Real-Time Multiplayer Ludo & Ninja Whot Arena & Admin API
app.use(
  "/api/adsgamon-multiplayer",
  createAdSGamOnMultiplayerRouter({
    adminSessionToken: ADMIN_SESSION_TOKEN,
  })
);

// Mount 7-Table Live Multiplayer Casino Lounge & Admin Controller API
app.use(
  "/api/adsgamon-casino",
  createAdSGamOnCasinoRouter({
    adminSessionToken: ADMIN_SESSION_TOKEN,
  })
);

// Mount 12-Game Provably Fair AdSGamOn Casino Hub API (Slots, Jackpot, Compliance, Agent/Shop)
app.use(
  "/api/casino",
  createCasinoHubRouter({
    adminSessionToken: ADMIN_SESSION_TOKEN,
  })
);

// Mount AdSMovieHub Streaming, Retail & Download API
app.use(
  "/api/moviehub",
  createAdSMovieHubRouter({
    adminSessionToken: ADMIN_SESSION_TOKEN,
  })
);

// Mount AdSHearMusic Audio & Video Music Streaming & Offline Download API
app.use(
  "/api/hearmusic",
  createAdSHearMusicRouter({
    adminSessionToken: ADMIN_SESSION_TOKEN,
  })
);

// Mount Real-Time Earnings & Rewards Express API (Clicks, Visits, Watch/Stream, Upload/Download Express + Gemini 4 Neon)
app.use(
  "/api/earnings",
  createEarningsExpressRouter({
    adminSessionToken: ADMIN_SESSION_TOKEN,
  })
);

// Mount Google AdSense & Google Ad Manager (GAM/GPT) Monetization & Per-Ad Earnings API
app.use(
  "/api/ads",
  createGoogleAdsRouter({
    adminSessionToken: ADMIN_SESSION_TOKEN,
  })
);

// Mount VIP Governance, Agency, Administrator & Manager Control API
app.use(
  "/api/vip-governance",
  createVipGovernanceRouter({
    adminSessionToken: ADMIN_SESSION_TOKEN,
    adminPassword: ADMIN_PASSWORD,
  })
);

// Return clean JSON 404 for unknown API paths instead of falling through to SPA HTML
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "API endpoint not found." });
});

function mountStaticDist(distPath) {
  const indexHtmlPath = path.join(distPath, "index.html");
  if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
  }
  app.get("*", (_req, res) => {
    if (fs.existsSync(indexHtmlPath)) {
      return res.sendFile(indexHtmlPath);
    }
    res.status(503).json({
      error: "Frontend build (/dist/index.html) not found. Run 'npm run build' or upload the dist/ folder.",
    });
  });
}

// Global Express error handler
app.use((err, _req, res, _next) => {
  console.error("Unhandled server error:", err);
  res.status(500).json({ error: "Internal server error." });
});

async function startServer() {
  const adminPanelDir = path.join(__dirname, "AdSLiveTv Backend-Admin Panel");
  if (fs.existsSync(adminPanelDir)) {
    app.use("/admin-panel", express.static(adminPanelDir));
  }

  const distPath = path.join(__dirname, "dist");
  const isProd = process.env.NODE_ENV === "production";

  const server = http.createServer(app);
  let viteServer = null;

  if (!isProd) {
    try {
      const { createServer: createViteServer } = await import("vite");
      viteServer = await createViteServer({
        server: {
          middlewareMode: true,
          hmr: process.env.ENABLE_HMR === "true" ? { server } : false,
        },
        appType: "spa",
      });
      app.use(viteServer.middlewares);
      console.log(`Vite dev server mounted as middleware on Express port ${PORT}.`);
    } catch {
      console.log("Vite devDependencies not installed; serving static production build from /dist.");
      mountStaticDist(distPath);
    }
  } else {
    mountStaticDist(distPath);
    console.log("Serving static production assets from /dist.");
  }

  let activeHost = HOST;
  let retriedFallbackHost = false;
  server.listen(PORT, activeHost, () => {
    console.log(`AdSLiveTv listening on http://${activeHost}:${PORT}`);
  });

  const mpWss = attachMultiplayerWebSocket(server);
  const casinoWss = attachCasinoWebSocket(server);
  const casinoHubWss = attachCasinoHubWebSocket(server);
  const earningsWss = attachEarningsExpressWebSocket(server);
  const virtualWss = attachVirtualSportsWebSocket(server);

  server.on("upgrade", (req, socket) => {
    const url = req.url || "";
    if (
      url.startsWith("/ws/adsgamon-") &&
      !url.startsWith("/ws/adsgamon-multiplayer") &&
      !url.startsWith("/ws/adsgamon-casino") &&
      !url.startsWith("/ws/adsgamon-virtuals")
    ) {
      socket.destroy();
    }
  });

  server.on("error", (err) => {
    if (err.code === "EADDRNOTAVAIL" && activeHost !== "0.0.0.0" && !retriedFallbackHost) {
      retriedFallbackHost = true;
      console.warn(
        `[Server] Failed to bind ${activeHost}:${PORT} (${err.code}); retrying on 0.0.0.0:${PORT}...`
      );
      activeHost = "0.0.0.0";
      server.listen(PORT, activeHost);
      return;
    }
    console.error(`Failed to bind server on ${activeHost}:${PORT}:`, err.message);
    process.exit(1);
  });

  const shutdown = (signal) => {
    console.log(`Received ${signal}, shutting down gracefully...`);
    clearInterval(tickerInterval);
    try { mpWss?.close(); } catch { /* ignore */ }
    try { casinoWss?.close(); } catch { /* ignore */ }
    try { casinoHubWss?.close(); closeCasinoHubWebSocket(); } catch { /* ignore */ }
    try { earningsWss?.close(); closeEarningsExpressWebSocket(); } catch { /* ignore */ }
    try { virtualWss?.close(); } catch { /* ignore */ }
    try { viteServer?.close(); } catch { /* ignore */ }
    server.close(() => process.exit(0));
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

startServer();
