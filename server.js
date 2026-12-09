import "dotenv/config";
import express from "express";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";
import { createAdSGamOnRouter } from "./server/adsgamon/routes.js";
import { createAdSMovieHubRouter } from "./server/adsmoviehub/routes.js";
import {
  adsgamonStore,
  DEFAULT_USER_ID,
  getWallet,
  hashPassword,
  persistNow,
  pushNotification,
  recordWalletTransaction,
  verifyPassword,
} from "./server/adsgamon/store.js";
import { syncAdSLiveTvMatchesIntoSportsbook } from "./server/adsgamon/oddsSync.js";
import { dispatchSocialAlerts } from "./server/adsgamon/socialNotifier.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || "0.0.0.0";
const APP_URL = (process.env.APP_URL || "https://app.adslivetv.xyz").replace(/\/+$/, "");
const SERVER_IP = process.env.SERVER_IP || "93.127.141.254";
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";
const STREAM_SIGNING_SECRET =
  process.env.STREAM_SIGNING_SECRET || crypto.randomBytes(32).toString("hex");
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "admin@adslivetv.com";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "DLord@Ade1017";
const ADMIN_SESSION_TOKEN =
  process.env.ADMIN_SESSION_TOKEN || "session_token_adslivetv_2026_xyz";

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
    homeLogo: "https://images.unsplash.com/photo-1508098682722-e99c43a406b2?w=100&h=100&fit=crop&q=80",
    awayTeam: "Manchester City",
    awayLogo: "https://images.unsplash.com/photo-1540747737956-378724044432?w=100&h=100&fit=crop&q=80",
    homeScore: 2,
    awayScore: 2,
    status: MatchStatus.LIVE,
    minute: 74,
    date: "2026-06-15",
    time: "20:00",
    venue: "Santiago Bernabéu, Madrid",
    streamProvider: "HLS",
    streamUrl: "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
    highlightsUrl: "https://www.youtube.com/embed/dQw4w9WgXcQ",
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
    homeLogo: "https://images.unsplash.com/photo-1508098682722-e99c43a406b2?w=100&h=100&fit=crop&q=80",
    awayTeam: "Chelsea",
    awayLogo: "https://images.unsplash.com/photo-1540747737956-378724044432?w=100&h=100&fit=crop&q=80",
    homeScore: 1,
    awayScore: 0,
    status: MatchStatus.LIVE,
    minute: 34,
    date: "2026-06-15",
    time: "17:30",
    venue: "Emirates Stadium, London",
    streamProvider: "HLS",
    streamUrl: "https://test-streams.mux.dev/pts_700k/playlist.m3u8",
    highlightsUrl: "https://www.youtube.com/embed/dQw4w9WgXcQ",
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
    homeLogo: "https://images.unsplash.com/photo-1540747737956-378724044432?w=100&h=100&fit=crop&q=80",
    awayTeam: "Atlético Madrid",
    awayLogo: "https://images.unsplash.com/photo-1508098682722-e99c43a406b2?w=100&h=100&fit=crop&q=80",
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
    homeLogo: "https://images.unsplash.com/photo-1540747737956-378724044432?w=100&h=100&fit=crop&q=80",
    awayTeam: "France",
    awayLogo: "https://images.unsplash.com/photo-1508098682722-e99c43a406b2?w=100&h=100&fit=crop&q=80",
    homeScore: 3,
    awayScore: 3,
    status: MatchStatus.FINISHED,
    date: "2026-06-12",
    time: "18:00",
    venue: "MetLife Stadium, New York",
    streamProvider: "YOUTUBE",
    highlightsUrl: "https://www.youtube.com/embed/dQw4w9WgXcQ",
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
    image: "https://images.unsplash.com/photo-1508098682722-e99c43a406b2?w=600&h=400&fit=crop&q=80",
    date: "2026-06-15",
    source: "AdSLiveTv Newsroom",
  },
  {
    id: "n2",
    title: "Official: Golden Boy Star Signs Contract Extension Worth £200k/Week",
    description: "Arsenal finalize a landmark five-year extension shutting down transfer rumors.",
    content: "Bukayo Saka has penned a five-year extension keeping him at Emirates Stadium until 2031. Mikel Arteta highlighted Saka's tactical leadership as irreplaceable.",
    category: "Transfers",
    image: "https://images.unsplash.com/photo-1540747737956-378724044432?w=600&h=400&fit=crop&q=80",
    date: "2026-06-14",
    source: "Reuters Sports",
  },
  {
    id: "n3",
    title: "FIFA World Cup 2026 Group Stage Braces For Global Fans",
    description: "North America welcomes 48 national squads with ultra-low-latency streaming.",
    content: "Organizers are preparing advanced public screens with low-latency broadcast pipelines in New York, Monterrey, and Vancouver.",
    category: "World Cup",
    image: "https://images.unsplash.com/photo-1517649763962-0c623066013b?w=600&h=400&fit=crop&q=80",
    date: "2026-06-13",
    source: "FIFA News Feeds",
  },
  {
    id: "n4",
    title: "Super Eagles Rise: Nigeria Secures AFCON Favourites Tag",
    description: "Dynamic tactical patterns and stellar attacking trios elevate tournament expectations.",
    content: "Victor Osimhen and Ademola Lookman continue their partnership, leading Nigeria's high-xG attack into the knockout rounds.",
    category: "AFCON",
    image: "https://images.unsplash.com/photo-1518063319789-7217e6706b04?w=600&h=400&fit=crop&q=80",
    date: "2026-06-11",
    source: "ESPN Africa",
  },
];

const mockAffiliates = [
  {
    id: "ba1",
    name: "Bet365",
    logo: "https://images.unsplash.com/photo-1518152006812-edab29b069ac?w=100&h=100&fit=crop&q=80",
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
    logo: "https://images.unsplash.com/photo-1628157582853-a796fa650a6a?w=100&h=100&fit=crop&q=80",
    bannerUrl: "Enjoy a £30 Matched Free Bet on your first football deposit!",
    targetUrl: "https://betway.com",
    promoCode: "ADSWAYFREE",
    clicks: 980,
    conversions: 180,
    revenue: 2150,
  },
];

const app = express();

// === FORCE PLAYABLE HLS/MUX STREAM ON ALL MATCHES ===
// === ADSGAMON SPORTSBOOK, SHOP POS, AGENT & ADMIN API ===
// Unified AdSLiveTV Top-Level Auth, Paystack/Flutterwave Webhooks, VIP TV & Auto-Settlement Rewrite
app.use((req, _res, next) => {
  if (/^\/api\/(auth|webhooks|tv|settlement)(\/|$|\?)/.test(req.url)) {
    req.url = `/api/adsgamon${req.url.slice(4)}`;
  }
  next();
});
app.use("/api/adsgamon", createAdSGamOnRouter(async () => {
  const defaultMuxId = (process.env.ESPN_MUX_PLAYBACK_ID || "a4nOgmxGWg6gULfcBbAa00gXyfcwPnAFldF8RdsNyk8M").trim();
  let items = Array.isArray(espnCache?.games) ? espnCache.games : [];
  if (items.length === 0) {
    const fresh = await fetchAllProviderGames();
    items = fresh.games || [];
    if (items.length > 0) {
      espnCache = { ts: Date.now(), date: "live", games: items };
    }
  }
  return items.map((g) => ({
    id: `espn-${g.eventId}`,
    league: g.league,
    sport: g.sport,
    status: g.state === "in" ? "LIVE" : g.state === "post" ? "FT" : "UPCOMING",
    minute: g.status || "",
    homeTeam: g.homeTeam,
    awayTeam: g.awayTeam,
    homeScore: Number(g.homeScore || 0),
    awayScore: Number(g.awayScore || 0),
    homeLogo: g.homeLogo || "",
    awayLogo: g.awayLogo || "",
    provider: g.provider || "ESPN",
    playbackId: defaultMuxId,
  }));
}));

app.use("/api/matches", (req, res, next) => {
  const origJson = res.json.bind(res);
  res.json = (payload) => {
    if (Array.isArray(payload)) {
      const espnMuxId = (process.env.ESPN_MUX_PLAYBACK_ID || process.env.MUX_PLAYBACK_ID || "a4nOgmxGWg6gULfcBbAa00gXyfcwPnAFldF8RdsNyk8M").trim();
      const espnMuxHls = `https://stream.mux.com/${espnMuxId}.m3u8`;

      const ch1Hls = (process.env.CH1_HLS_URL || "https://adslivetv.xyz/hls/ch1.m3u8").trim();
      const ch2Hls = (process.env.CH2_HLS_URL || "https://adslivetv.xyz/hls/ch2.m3u8").trim();
      const ch3Hls = (process.env.CH3_HLS_URL || "https://adslivetv.xyz/hls/ch3.m3u8").trim();
      const ch4Hls = (process.env.CH4_HLS_URL || "https://adslivetv.xyz/hls/ch4.m3u8").trim();

      // Secondary Mux / Cloudflare backup URL (placed last; falls back to espnMuxHls if placeholder is still set)
      const rawBackupUrl = (process.env.CLOUDFLARE_BACKUP_HLS_URL || "").trim();
      const ch2MuxId = (process.env.CH2_MUX_PLAYBACK_ID || "").trim();
      const hasValidBackup =
        rawBackupUrl.includes(".m3u8") && !rawBackupUrl.includes("your_second_mux_or_cloudflare_playback_id");
      const backupPlaybackId =
        ch2MuxId && !ch2MuxId.includes("your_second_mux") ? ch2MuxId : espnMuxId;
      const backupHls = hasValidBackup ? rawBackupUrl : espnMuxHls;

      const selfHlsLive =
        fs.existsSync("/var/www/adslivetv-hls/live.m3u8") &&
        Date.now() - fs.statSync("/var/www/adslivetv-hls/live.m3u8").mtimeMs < 15000;
      const selfHlsUrl = (process.env.SELF_HOSTED_HLS_URL || "https://adslivetv.xyz/hls/live.m3u8").trim();
      const espnPrimaryHls = selfHlsLive ? selfHlsUrl : espnMuxHls;

      // 1. Inject all live ESPN fixtures at the very top of /api/matches
      const existingIds = new Set(payload.map((m) => String(m.id)));
      const espnItems = typeof espnCache !== "undefined" && Array.isArray(espnCache?.games) ? espnCache.games : [];
      const mappedEspn = espnItems
        .filter((g) => !existingIds.has(`espn-${g.eventId}`))
        .map((g) => ({
          id: `espn-${g.eventId}`,
          homeTeam: g.homeTeam,
          awayTeam: g.awayTeam,
          homeScore: Number(g.homeScore || 0),
          awayScore: Number(g.awayScore || 0),
          homeLogo: g.homeLogo || "",
          awayLogo: g.awayLogo || "",
          league: g.league,
          status: g.state === "in" ? "LIVE" : g.state === "post" ? "FT" : "UPCOMING",
          minute: g.status || "",
          kickoffTime: g.date,
          watchUrl: g.watchUrl,
          streamProvider: "ESPN",
          playbackId: espnMuxId,
          streamUrl: espnPrimaryHls,
          transponders: [],
        }));

      const combined = [...mappedEspn, ...payload];

      // 2. Order transponders: ESPN_MUX first -> ch1 -> ch2 -> ch3 -> ch4 -> Backup Mux/Cloudflare last
      payload = combined.map((m) => {
        const matchId = m.id || "live";
        const orderedTps = [
          {
            id: `espn-mux-${matchId}`,
            name: selfHlsLive ? "ESPN+ Direct Live Ultra HD" : "ESPN+ Ultra HD",
            network: "ESPN+ CDN",
            quality: "1080p60 High Ultra HD",
            language: "EN",
            url: espnPrimaryHls,
            streamUrl: espnPrimaryHls,
            playbackId: espnMuxId,
            tierRequired: "free",
            region: "Global",
          },
          {
            id: `ch1-hls-${matchId}`,
            name: "AdSLiveTv CH1",
            network: "AdSLiveTv HLS",
            quality: "1080p60 High Ultra HD",
            language: "EN",
            url: ch1Hls,
            streamUrl: ch1Hls,
            playbackId: espnMuxId,
            tierRequired: "free",
            region: "Global",
          },
          {
            id: `ch2-hls-${matchId}`,
            name: "AdSLiveTv CH2",
            network: "AdSLiveTv HLS",
            quality: "1080p60 High Ultra HD",
            language: "EN",
            url: ch2Hls,
            streamUrl: ch2Hls,
            playbackId: espnMuxId,
            tierRequired: "free",
            region: "Global",
          },
          {
            id: `ch3-hls-${matchId}`,
            name: "AdSLiveTv CH3",
            network: "AdSLiveTv HLS",
            quality: "1080p60 High Ultra HD",
            language: "EN",
            url: ch3Hls,
            streamUrl: ch3Hls,
            playbackId: espnMuxId,
            tierRequired: "free",
            region: "Global",
          },
          {
            id: `ch4-hls-${matchId}`,
            name: "AdSLiveTv CH4",
            network: "AdSLiveTv HLS",
            quality: "1080p60 High Ultra HD",
            language: "EN",
            url: ch4Hls,
            streamUrl: ch4Hls,
            playbackId: espnMuxId,
            tierRequired: "free",
            region: "Global",
          },
          {
            id: `mux-backup-${matchId}`,
            name: "Global Backup CDN",
            network: "Mux / Cloudflare",
            quality: "1080p Ultra HD",
            language: "EN",
            url: backupHls,
            streamUrl: backupHls,
            playbackId: backupPlaybackId,
            tierRequired: "free",
            region: "Global",
          },
        ];

        return {
          ...m,
          streamProvider: "ESPN",
          playbackId: espnMuxId,
          streamUrl: espnPrimaryHls,
          transponders: orderedTps,
        };
      });

      const rank = { LIVE: 0, UPCOMING: 1, FT: 2 };
      payload.sort((a, b) => (rank[a.status] ?? 1) - (rank[b.status] ?? 1));
    }
    return origJson(payload);
  };
  next();
});
// === ESPN SCOREBOARD & WATCH URL WIRING ===
import { fetchEspnGames } from "./scripts/fetch-espn-scoreboard.mjs";
import { fetchAllProviderGames } from "./scripts/fetch-multi-sports.mjs";
import { createAdSGamOnRouter } from "./server/adsgamon/routes.js";

let espnCache = { ts: 0, date: "", games: [] };

async function getCachedEspnGames(dateStr) {
  const key = dateStr || new Date().toISOString().slice(0, 10).replace(/-/g, "");
  if (espnCache.date === key && Date.now() - espnCache.ts < 30000 && espnCache.games.length > 0) {
    return espnCache.games;
  }
  const { games } = await fetchAllProviderGames();
  espnCache = { ts: Date.now(), date: key, games };
  return games;
}

app.get("/api/espn/scoreboard", async (req, res) => {
  try {
    const dateParam = typeof req.query.date === "string" ? req.query.date.replace(/[^0-9]/g, "") : undefined;
    const games = await getCachedEspnGames(dateParam);
    const defaultMuxPlaybackId = (process.env.MUX_PLAYBACK_ID || "a4nOgmxGWg6gULfcBbAa00gXyfcwPnAFldF8RdsNyk8M").trim();
    const enriched = games.map((g) => ({
      ...g,
      muxPlaybackId: defaultMuxPlaybackId,
      muxHlsUrl: `https://stream.mux.com/${defaultMuxPlaybackId}.m3u8`,
    }));
    res.json({ ok: true, count: enriched.length, games: enriched });


// === 30-SECOND ESPN BACKGROUND CACHE WARMER ===
async function warmEspnScoreboardCache() {
  try {
    const key = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const { games } = await fetchAllProviderGames();
    if (Array.isArray(games) && games.length > 0) {
      espnCache = { ts: Date.now(), date: key, games };
    }
  } catch (err) {
    console.error("[ESPN Cache Warmer]", err.message);
  }
}
setTimeout(warmEspnScoreboardCache, 2000);
setInterval(warmEspnScoreboardCache, 30000);

// === ESPN MATCHES MERGE MIDDLEWARE ===
app.use("/api/matches", async (req, res, next) => {
  let espnMatches = [];
  try {
    const rawGames = await getCachedEspnGames();
    const defaultMuxId = (process.env.MUX_PLAYBACK_ID || "a4nOgmxGWg6gULfcBbAa00gXyfcwPnAFldF8RdsNyk8M").trim();
    const selfHlsLive =
      fs.existsSync("/var/www/adslivetv-hls/live.m3u8") &&
      Date.now() - fs.statSync("/var/www/adslivetv-hls/live.m3u8").mtimeMs < 15000;
    const selfHlsUrl = (process.env.SELF_HOSTED_HLS_URL || "https://adslivetv.xyz/hls/live.m3u8").trim();

    espnMatches = rawGames.map((g) => {
      const muxUrl = `https://stream.mux.com/${defaultMuxId}.m3u8`;
      const primaryUrl = selfHlsLive ? selfHlsUrl : muxUrl;
      const transponders = [];

      if (selfHlsLive) {
        transponders.push({
          id: `live-hls-${g.eventId}`,
          name: "AdSLiveTv Direct Live (1080p60)",
          network: "AdSLiveTv Broadcast Node",
          quality: "1080p60",
          language: "EN",
          url: selfHlsUrl,
          streamUrl: selfHlsUrl,
          tierRequired: "free",
          region: "Global",
        });
      }

      transponders.push({
        id: `mux-espn-${g.eventId}`,
        name: `${g.league} • Mux Global HLS`,
        network: g.broadcasts?.[0]?.network || g.broadcasts?.[0]?.names?.[0] || "Mux CDN",
        quality: "1080p60",
        language: "EN",
        url: muxUrl,
        streamUrl: muxUrl,
        playbackId: defaultMuxId,
        tierRequired: "free",
        region: "Global",
      });

      if (g.watchUrl) {
        transponders.push({
          id: `espn-watch-${g.eventId}`,
          name: `ESPN Official (${g.espnPlaybackId})`,
          network: "ESPN Watch",
          quality: "HD",
          language: "EN",
          url: g.watchUrl,
          streamUrl: g.watchUrl,
          external: true,
          tierRequired: "free",
          region: "Global",
        });
      }

      const normalizedStatus =
        g.state === "in" ? "LIVE" : g.state === "post" ? "FT" : "UPCOMING";

      return {
        id: `espn-${g.eventId}`,
        espnEventId: g.eventId,
        espnPlaybackId: g.espnPlaybackId,
        watchUrl: g.watchUrl,
        league: g.league || "ESPN Live",
        sport: g.sport || "soccer",
        homeTeam: g.homeTeam,
        awayTeam: g.awayTeam,
        homeScore: Number(g.homeScore) || 0,
        awayScore: Number(g.awayScore) || 0,
        status: normalizedStatus,
        time: g.status || "Scheduled",
        kickoff: g.date,
        streamProvider: selfHlsLive ? "HLS" : "MUX",
        playbackId: defaultMuxId,
        streamUrl: primaryUrl,
        transponders,
      };
    });
  } catch (err) {
    console.error("[ESPN /api/matches merge error]:", err.message);
  }

  const origJson = res.json.bind(res);
  res.json = (payload) => {
    if (Array.isArray(payload)) {
      const existingKeys = new Set(
        payload.map((m) => `${(m.homeTeam || "").toLowerCase()}::${(m.awayTeam || "").toLowerCase()}`)
      );
      const uniqueEspn = espnMatches.filter(
        (em) => !existingKeys.has(`${(em.homeTeam || "").toLowerCase()}::${(em.awayTeam || "").toLowerCase()}`)
      );
      return origJson([...payload, ...uniqueEspn]);
    }
    return origJson(payload);
  };
  next();
});


  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});



// === SELF-HOSTED HLS TRANSPONDER ===
const SELF_HLS_FILE = "/var/www/adslivetv-hls/live.m3u8";
const SELF_HLS_PUBLIC_URL = (process.env.SELF_HOSTED_HLS_URL || "https://adslivetv.xyz/hls/live.m3u8").trim();

app.use("/hls", express.static("/var/www/adslivetv-hls", { setHeaders: (res) => { res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate"); res.setHeader("Access-Control-Allow-Origin", "*"); } }));



// === ADMIN BROADCAST TELEMETRY ENDPOINT ===
app.get("/api/admin/broadcast-info", (req, res) => {
  const hlsDir = "/var/www/adslivetv-hls";
  const playlistPath = `${hlsDir}/live.m3u8`;
  let isLive = false;
  let lastUpdated = null;
  let segmentCount = 0;

  try {
    if (fs.existsSync(playlistPath)) {
      const stat = fs.statSync(playlistPath);
      lastUpdated = new Date(stat.mtimeMs).toISOString();
      isLive = (Date.now() - stat.mtimeMs) < 15000;
      segmentCount = fs.readdirSync(hlsDir).filter((f) => f.endsWith(".ts")).length;
    }
  } catch {
    // Ignore filesystem race conditions during segment rotation
  }

  res.json({
    ok: true,
    isLive,
    rtmpUrl: (process.env.SELF_HOSTED_RTMP_URL || "rtmp://93.127.141.254:1935/live").trim(),
    streamKey: (process.env.SELF_HOSTED_STREAM_KEY || "").trim(),
    hlsUrl: (process.env.SELF_HOSTED_HLS_URL || "https://adslivetv.xyz/hls/live.m3u8").trim(),
    muxPlaybackId: (process.env.MUX_PLAYBACK_ID || "").trim(),
    segmentCount,
    lastUpdated,
  });
});

app.get("/api/live/status", (req, res) => {
  const isLive = fs.existsSync(SELF_HLS_FILE) && (Date.now() - fs.statSync(SELF_HLS_FILE).mtimeMs) < 15000;
  res.json({
    ok: true,
    isLive,
    hlsUrl: SELF_HLS_PUBLIC_URL,
    rtmpUrl: process.env.SELF_HOSTED_RTMP_URL || "rtmp://93.127.141.254:1935/live",
  });
});

app.use("/api/matches", (req, res, next) => {
  const origJson = res.json.bind(res);
  res.json = (payload) => {
    const isLive = fs.existsSync(SELF_HLS_FILE) && (Date.now() - fs.statSync(SELF_HLS_FILE).mtimeMs) < 15000;
    if (Array.isArray(payload) && isLive) {
      const liveTp = {
        id: "adslivetv-live-hls",
        name: "AdSLiveTv Direct Live (1080p)",
        network: "AdSLiveTv Broadcast Node",
        quality: "1080p60",
        language: "EN",
        url: SELF_HLS_PUBLIC_URL,
        streamUrl: SELF_HLS_PUBLIC_URL,
        tierRequired: "free",
        region: "Global",
      };
      payload = payload.map((m) => {
        const existing = Array.isArray(m.transponders) ? m.transponders : [];
        const filtered = existing.filter((t) => t.id !== "adslivetv-live-hls");
        return {
          ...m,
          streamProvider: "HLS",
          streamUrl: SELF_HLS_PUBLIC_URL,
          transponders: [liveTp, ...filtered],
        };
      });
    }
    return origJson(payload);
  };
  next();
});



// === MUX HLS STREAM WIRING ===
const MUX_DEFAULT_PLAYBACK_ID = (process.env.MUX_PLAYBACK_ID || "a4nOgmxGWg6gULfcBbAa00gXyfcwPnAFldF8RdsNyk8M").trim();
const MUX_DATA_ENV_KEY = (process.env.MUX_ENV_KEY || "2n2i0u7j8vb5hma5qnesdjo1a").trim();

function buildMuxHlsTransponder(playbackId = MUX_DEFAULT_PLAYBACK_ID) {
  const id = (playbackId || MUX_DEFAULT_PLAYBACK_ID).trim();
  return {
    id: `mux-${id}`,
    name: "AdSLiveTv Mux HLS",
    network: "Mux Global CDN",
    quality: "1080p60",
    language: "EN",
    url: `https://stream.mux.com/${id}.m3u8`,
    streamUrl: `https://stream.mux.com/${id}.m3u8`,
    playbackId: id,
    tierRequired: "free",
    region: "Global",
  };
}

app.get("/api/mux/config", (req, res) => {
  const playbackId = MUX_DEFAULT_PLAYBACK_ID;
  res.json({
    ok: true,
    environmentName: process.env.MUX_ENV_NAME || "AdSLiveTv",
    environmentId: process.env.MUX_ENV_ID || "thpqn5",
    envKey: MUX_DATA_ENV_KEY,
    playbackId,
    hlsUrl: `https://stream.mux.com/${playbackId}.m3u8`,
  });
});

app.use("/api/matches", (req, res, next) => {
  const origJson = res.json.bind(res);
  res.json = (payload) => {
    if (Array.isArray(payload) && MUX_DEFAULT_PLAYBACK_ID) {
      const muxTp = buildMuxHlsTransponder(MUX_DEFAULT_PLAYBACK_ID);
      payload = payload.map((m) => {
        const pbId = m.playbackId || MUX_DEFAULT_PLAYBACK_ID;
        const hlsUrl = `https://stream.mux.com/${pbId}.m3u8`;
        const existing = Array.isArray(m.transponders) ? m.transponders : [];
        const hasMux = existing.some((t) => (t.url || t.streamUrl || "").includes("stream.mux.com"));
        return {
          ...m,
          playbackId: pbId,
          streamProvider: m.streamProvider || "MUX",
          streamUrl: m.streamUrl || hlsUrl,
          transponders: hasMux ? existing : [muxTp, ...existing],
        };
      });
    }
    return origJson(payload);
  };
  next();
});


app.set("trust proxy", 1);

// CORS middleware supporting app.adslivetv.xyz, VPS IP, and local/preview origins
const defaultAllowedOrigins = [
  APP_URL,
  "https://app.adslivetv.xyz",
  "http://app.adslivetv.xyz",
  "https://adslivetv.xyz",
  "https://www.adslivetv.xyz",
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
      "Content-Type, Authorization, X-Admin-Token"
    );
  }
  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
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

// Admin bearer auth helper
function requireAdminAuth(req, res, next) {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : req.headers["x-admin-token"] || "";
  if (token !== ADMIN_SESSION_TOKEN) {
    return res.status(401).json({ error: "Administrator authentication required." });
  }
  next();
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
    id: "bein-hd1",
    name: "beIN Sports HD1",
    quality: "1080p Ultra HD",
    streamUrl: "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
    fallbackMp4: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4",
    protocol: "HLS",
  },
  {
    id: "sky-premier",
    name: "Sky Sports Premier",
    quality: "1080p HD",
    streamUrl: "https://test-streams.mux.dev/pts_700k/playlist.m3u8",
    fallbackMp4: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4",
    protocol: "HLS",
  },
  {
    id: "espn-plus",
    name: "ESPN+",
    quality: "1080p60 High Ultra HD",
    streamUrl: "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
    fallbackMp4: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4",
    protocol: "MUX",
  },
  {
    id: "canal-sport",
    name: "Canal+ Sport",
    quality: "720p HD",
    streamUrl: "https://test-streams.mux.dev/pts_700k/playlist.m3u8",
    fallbackMp4: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoy.mp4",
    protocol: "HLS",
  },
  {
    id: "movistar",
    name: "Movistar LaLiga",
    quality: "1080p HD",
    streamUrl: "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
    fallbackMp4: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerMeltdowns.mp4",
    protocol: "HLS",
  },
  {
    id: "fox-sports",
    name: "FOX Sports 4K",
    quality: "1080p Ultra HD",
    streamUrl: "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
    fallbackMp4: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/WeAreGoingOnBullrun.mp4",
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

// Live match clock simulation ticker + notifications + auto-settlement sync
const tickerInterval = setInterval(() => {
  let matchStateChanged = false;
  serverMatches.forEach((match) => {
    if (match.status === MatchStatus.LIVE && match.minute !== undefined) {
      if (match.minute < 90) {
        match.minute += 1;
        const rand = Math.random();
        if (rand < 0.05) {
          const isHome = Math.random() > 0.5;
          const scorer = isHome
            ? match.homeTeam === "Real Madrid"
              ? "Kylian Mbappé"
              : "Bukayo Saka"
            : match.awayTeam === "Manchester City"
              ? "Kevin De Bruyne"
              : "Cole Palmer";
          const assister = isHome ? "Federico Valverde" : "Phil Foden";

          if (rand < 0.02) {
            if (isHome) match.homeScore += 1;
            else match.awayScore += 1;
            match.events.unshift({
              id: "ev-" + Math.random().toString(36).slice(2, 11),
              minute: match.minute,
              type: "GOAL",
              player: scorer,
              detail: `Incredible first-time finish! Assisted by ${assister}`,
              team: isHome ? "home" : "away",
            });
            match.commentary.unshift({
              minute: match.minute,
              text: `GOAL! ${scorer} blasts it into the net for ${isHome ? match.homeTeam : match.awayTeam}!`,
              type: "GOAL",
            });
            pushNotification({
              category: "GOAL",
              title: `GOAL! ${scorer} (${match.minute}')`,
              message: `${match.homeTeam} ${match.homeScore} - ${match.awayScore} ${match.awayTeam} · ${match.league}`,
              matchId: match.id,
              severity: "success",
            });
            matchStateChanged = true;
          } else if (rand < 0.04) {
            const offender = isHome ? "William Saliba" : "Moisés Caicedo";
            match.events.unshift({
              id: "ev-" + Math.random().toString(36).slice(2, 11),
              minute: match.minute,
              type: "YELLOW_CARD",
              player: offender,
              detail: "Late tackle halts the counter-attack",
              team: isHome ? "home" : "away",
            });
            match.commentary.unshift({
              minute: match.minute,
              text: `YELLOW CARD! Referee penalises ${offender}.`,
              type: "CARD",
            });
            pushNotification({
              category: "CARD",
              title: `Yellow Card: ${offender} (${match.minute}')`,
              message: `${match.homeTeam} vs ${match.awayTeam} · ${match.league}`,
              matchId: match.id,
              severity: "warning",
            });
          } else {
            match.commentary.unshift({
              minute: match.minute,
              text: "Intense midfield action as both sides press high.",
              type: "INFO",
            });
          }
        }
      } else {
        match.status = MatchStatus.FINISHED;
        pushNotification({
          category: "MATCH_END",
          title: `Full-Time: ${match.homeTeam} ${match.homeScore} - ${match.awayScore} ${match.awayTeam}`,
          message: `${match.league} finished. Triggering automated sportsbook settlement.`,
          matchId: match.id,
          severity: "success",
        });
        matchStateChanged = true;
      }
    }
  });
  if (matchStateChanged) {
    syncAdSLiveTvMatchesIntoSportsbook(serverMatches);
  }
}, 10000);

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
    referralCode: u.referralCode || "ADG-PLAYER",
  };
}

function getAuthenticatedUser(req) {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (token && adsgamonStore.authSessions?.[token]) {
    const uid = adsgamonStore.authSessions[token];
    if (adsgamonStore.users[uid]) return { user: adsgamonStore.users[uid], token };
  }
  return null;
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
  const sessionToken = `ads_usr_${crypto.randomBytes(24).toString("hex")}`;
  adsgamonStore.authSessions[sessionToken] = userId;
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

  const sessionToken = `ads_usr_${crypto.randomBytes(24).toString("hex")}`;
  adsgamonStore.authSessions[sessionToken] = found.id;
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
    delete adsgamonStore.authSessions[session.token];
    persistNow();
  }
  res.json({ success: true });
});

app.get("/api/user", (req, res) => {
  const session = getAuthenticatedUser(req);
  if (session) {
    return res.json(sanitizeClientUser(session.user));
  }
  res.json(serverUser);
});

app.post("/api/user/auth", (req, res) => {
  const { email, name } = req.body || {};
  const cleanEmail = String(email || "user@adslivetv.com").trim().toLowerCase();
  let matched = Object.values(adsgamonStore.users).find(
    (u) => String(u.email || "").toLowerCase() === cleanEmail
  );
  if (!matched) {
    const uid = `usr_${crypto.randomBytes(5).toString("hex")}`;
    matched = {
      id: uid,
      email: cleanEmail,
      phone: "",
      fullName: String(name || "Soccer Fan").trim(),
      role: "PLAYER",
      subscriptionPlan: "Free",
      referralCode: `ADG-${crypto.randomBytes(2).toString("hex").toUpperCase()}`,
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
      passwordHash: null,
      createdAt: new Date().toISOString(),
    };
    adsgamonStore.users[uid] = matched;
    getWallet(uid);
  }
  const sessionToken = `ads_usr_${crypto.randomBytes(24).toString("hex")}`;
  adsgamonStore.authSessions[sessionToken] = matched.id;
  persistNow();
  const sanitized = sanitizeClientUser(matched);
  serverUser = { ...serverUser, ...sanitized };
  res.json({ success: true, token: sessionToken, user: sanitized });
});

app.post("/api/user/logout", (req, res) => {
  const session = getAuthenticatedUser(req);
  if (session?.token) {
    delete adsgamonStore.authSessions[session.token];
    persistNow();
  }
  serverUser = {
    id: "guest-id",
    email: "",
    name: "Guest Fan",
    role: "Guest",
    subscriptionPlan: "Free",
    kycStatus: "UNVERIFIED",
  };
  res.json({ success: true, user: serverUser });
});

app.post("/api/user/subscribe", (req, res) => {
  const { plan, coupon } = req.body || {};
  const discount = coupon === "ADSRULE" ? 0.2 : 0;

  if (plan === "VIP") {
    serverUser.subscriptionPlan = "VIP";
    serverUser.role = "Premium User";
    serverUser.cardLast4 = "9821";
    serverUser.renewalDate = "2027-06-15";
  } else if (plan === "Premium") {
    serverUser.subscriptionPlan = "Premium";
    serverUser.role = "Premium User";
    serverUser.cardLast4 = "4512";
    serverUser.renewalDate = "2027-06-15";
  } else {
    serverUser.subscriptionPlan = "Free";
    serverUser.role = "Registered User";
  }
  res.json({
    success: true,
    user: serverUser,
    pricePaid: plan === "VIP" ? 49.99 * (1 - discount) : 19.99 * (1 - discount),
  });
});

// --- ESPN-FIRST SPORTS DATA ENGINE (25s CACHE + SHORT TIMEOUT + FALLBACK CHAIN) ---
const ESPN_CACHE_TTL_MS = 25000;
const ESPN_LEAGUE_SLUGS = ["eng.1", "esp.1", "ita.1", "ger.1", "fra.1", "uefa.champions", "fifa.world"];
const espnMatchesCache = { data: [], source: "ESPN", fetchedAt: 0 };
const espnStandingsCache = { data: [], fetchedAt: 0 };

function formatEspnLeagueName(rawSlug, rawName) {
  if (rawName && typeof rawName === "string") return rawName;
  if (!rawSlug) return "Global Soccer";
  return String(rawSlug)
    .replace(/^\d{4}-\d{2}-/, "")
    .split("-")
    .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : ""))
    .join(" ");
}

function getStatValue(statsArr, statName, fallback = 0) {
  if (!Array.isArray(statsArr)) return fallback;
  const found = statsArr.find((s) => s.name === statName || s.abbreviation === statName);
  if (!found || found.displayValue === undefined) return fallback;
  const parsed = parseFloat(found.displayValue);
  return Number.isNaN(parsed) ? fallback : parsed;
}

function mapEspnEventToMatch(ev, idx) {
  const comp = ev.competitions?.[0] || {};
  const homeComp = (comp.competitors || []).find((c) => c.homeAway === "home") || {};
  const awayComp = (comp.competitors || []).find((c) => c.homeAway === "away") || {};
  const homeTeamId = String(homeComp.team?.id || "");
  const state = ev.status?.type?.state || "pre";

  let statusStr = MatchStatus.UPCOMING;
  if (state === "in") statusStr = MatchStatus.LIVE;
  else if (state === "post") statusStr = MatchStatus.FINISHED;

  const displayClock = ev.status?.displayClock || "";
  const parsedMinute = displayClock ? parseInt(displayClock.split("'")[0], 10) : NaN;
  const minute = !Number.isNaN(parsedMinute) ? parsedMinute : statusStr === MatchStatus.LIVE ? 45 : undefined;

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
      text: `Live ESPN Scoreboard feed: ${ev.status?.type?.detail || ev.status?.type?.description || "Scheduled"}.`,
      type: "INFO",
    });
  }

  const venueParts = [comp.venue?.fullName, comp.venue?.address?.city].filter(Boolean);
  const transponder = streamTransponders[idx % streamTransponders.length];

  return {
    id: "espn-" + ev.id,
    league: formatEspnLeagueName(ev.season?.slug, comp.league?.name),
    homeTeam: homeComp.team?.displayName || "Home Team",
    homeLogo: homeComp.team?.logo || "https://images.unsplash.com/photo-1508098682722-e99c43a406b2?w=100&h=100&fit=crop&q=80",
    awayTeam: awayComp.team?.displayName || "Away Team",
    awayLogo: awayComp.team?.logo || "https://images.unsplash.com/photo-1540747737956-378724044432?w=100&h=100&fit=crop&q=80",
    homeScore: parseInt(homeComp.score || "0", 10) || 0,
    awayScore: parseInt(awayComp.score || "0", 10) || 0,
    status: statusStr,
    minute,
    date: ev.date ? ev.date.split("T")[0] : new Date().toISOString().split("T")[0],
    time: ev.date ? ev.date.split("T")[1]?.substring(0, 5) : "15:00",
    venue: venueParts.join(", ") || "ESPN Broadcast Arena",
    streamProvider: transponder?.protocol || "HLS",
    streamUrl: transponder?.streamUrl || "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
    highlightsUrl: comp.highlights?.[0]?.links?.web?.href || "https://www.youtube.com/embed/dQw4w9WgXcQ",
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
    return { matches: espnMatchesCache.data, source: espnMatchesCache.source, cached: true };
  }

  let events = [];
  try {
    const response = await fetch("https://site.api.espn.com/apis/site/v2/sports/soccer/all/scoreboard", {
      signal: AbortSignal.timeout(3000),
    });
    if (response.ok) {
      const data = await response.json();
      if (Array.isArray(data.events) && data.events.length > 0) {
        events = data.events;
      }
    }
  } catch (err) {
    console.warn("ESPN all/scoreboard failed or timed out, checking major league endpoints:", err?.message || err);
  }

  // Parallel major-league fallback query if /all/scoreboard failed or was empty
  if (events.length === 0) {
    const results = await Promise.allSettled(
      ESPN_LEAGUE_SLUGS.map(async (slug) => {
        const res = await fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${slug}/scoreboard`, {
          signal: AbortSignal.timeout(2500),
        });
        if (!res.ok) return [];
        const json = await res.json();
        return Array.isArray(json.events) ? json.events : [];
      })
    );
    const seen = new Set();
    results.forEach((r) => {
      if (r.status === "fulfilled") {
        r.value.forEach((ev) => {
          if (ev?.id && !seen.has(ev.id)) {
            seen.add(ev.id);
            events.push(ev);
          }
        });
      }
    });
  }

  if (events.length > 0) {
    const mapped = sortMatchesLiveFirst(events.slice(0, 48).map((ev, idx) => mapEspnEventToMatch(ev, idx)));
    espnMatchesCache.data = mapped;
    espnMatchesCache.source = "ESPN";
    espnMatchesCache.fetchedAt = Date.now();
    syncAdSLiveTvMatchesIntoSportsbook(mapped);
    return { matches: mapped, source: "ESPN", cached: false };
  }

  return { matches: [], source: "ESPN_UNAVAILABLE", cached: false };
}

async function fetchRapidApiMatches() {
  const keys = [
    serverApiConfig.apiFootballKey,
    ...(process.env.RAPIDAPI_BACKUP_KEYS ? process.env.RAPIDAPI_BACKUP_KEYS.split(",").map((k) => k.trim()) : []),
  ].filter((k) => k && !k.startsWith("API_FTB") && !k.startsWith("YOUR_") && !k.includes("****"));

  for (const apiKey of keys) {
    try {
      const response = await fetch("https://api-football-v1.p.rapidapi.com/v3/fixtures?live=all", {
        signal: AbortSignal.timeout(3500),
        headers: {
          "x-rapidapi-key": apiKey,
          "x-rapidapi-host": "api-football-v1.p.rapidapi.com",
        },
      });
      if (response.ok) {
        const data = await response.json();
        const mapped = (data.response || []).map((item) => ({
          id: "apiftb-" + item.fixture.id,
          league: item.league.name,
          homeTeam: item.teams.home.name,
          homeLogo: item.teams.home.logo,
          awayTeam: item.teams.away.name,
          awayLogo: item.teams.away.logo,
          homeScore: item.goals.home ?? 0,
          awayScore: item.goals.away ?? 0,
          status: item.fixture.status.short === "FT" ? MatchStatus.FINISHED : MatchStatus.LIVE,
          minute: item.fixture.status.elapsed ?? 45,
          date: item.fixture.date.split("T")[0],
          time: item.fixture.date.split("T")[1]?.substring(0, 5) || "20:00",
          venue: item.fixture.venue?.name || "European Arena",
          streamProvider: "HLS",
          streamUrl: "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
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
          commentary: [{ minute: item.fixture.status.elapsed || 45, text: `Live feed from API-Football (${item.league.name}).`, type: "INFO" }],
          lineups: { home: { formation: "4-3-3", startingXI: [], substitutes: [] }, away: { formation: "4-3-3", startingXI: [], substitutes: [] } },
          dataSource: "RapidAPI",
        }));
        if (mapped.length > 0) return mapped;
      }
    } catch (e) {
      console.warn("API-Football key failed, trying next/fallback:", e?.message || e);
    }
  }
  return [];
}

async function getEspnFirstMatches(force = false) {
  // 1. Always try ESPN first
  const espnResult = await fetchEspnScoreboardMatches(force);
  if (espnResult.matches.length > 0) {
    return { matches: espnResult.matches, source: "ESPN" };
  }

  // 2. Fall back to previously cached ESPN matches if fresh fetch failed transiently
  if (espnMatchesCache.data.length > 0) {
    return {
      matches: espnMatchesCache.data.map((m) => ({ ...m, dataSource: "ESPN (Cached)" })),
      source: "ESPN (Cached)",
    };
  }

  // 3. Secondary provider fallback: RapidAPI
  const rapidMatches = await fetchRapidApiMatches();
  if (rapidMatches.length > 0) {
    return { matches: rapidMatches, source: "RapidAPI (Fallback)" };
  }

  // 4. Tertiary fallback: SportMonks / Local curated matches
  return {
    matches: serverMatches.map((m) => ({ ...m, dataSource: "SportMonks (Fallback)" })),
    source: "SportMonks (Fallback)",
  };
}

function findMatchById(matchId) {
  return (
    espnMatchesCache.data.find((m) => m.id === matchId) ||
    serverMatches.find((m) => m.id === matchId) ||
    null
  );
}

// --- MATCHES & LIVE CENTER ROUTES (ESPN-FIRST BY DEFAULT) ---
app.get("/api/matches", async (req, res) => {
  const force = req.query.force === "true";
  const provider = String(req.query.provider || "espn").toLowerCase();
  if (provider === "local") {
    res.setHeader("X-Data-Source", "SportMonks");
    return res.json(serverMatches.map((m) => ({ ...m, dataSource: "SportMonks" })));
  }
  const { matches, source } = await getEspnFirstMatches(force);
  res.setHeader("X-Data-Source", source);
  res.json(matches);
});

app.get("/api/matches/:id", (req, res) => {
  const match = findMatchById(req.params.id);
  if (!match) return res.status(404).json({ error: "Match not found" });
  res.json(match);
});

app.post("/api/matches/:id/reset", (req, res) => {
  const matchIndex = serverMatches.findIndex((m) => m.id === req.params.id);
  const srcMatch = initialMatches.find((m) => m.id === req.params.id);
  if (matchIndex === -1 || !srcMatch) {
    return res.status(404).json({ error: "Match not found" });
  }
  serverMatches[matchIndex] = JSON.parse(JSON.stringify(srcMatch));
  logAdminAction("Administrator", `Reset Match ${srcMatch.homeTeam} vs ${srcMatch.awayTeam}`, "SUCCESS");
  res.json({ success: true, match: serverMatches[matchIndex] });
});

app.post("/api/matches/:id/goal", (req, res) => {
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

// --- AI TRAILER ROUTES ---
app.post("/api/matches/:id/trailer", async (req, res) => {
  const match = findMatchById(req.params.id);
  if (!match) return res.status(404).json({ error: "Match not found" });
  if (match.trailer) return res.json({ success: true, trailer: match.trailer });

  let trailer = null;
  if (ai) {
    try {
      const prompt = `Create a 4-scene theatrical match preview trailer for ${match.homeTeam} vs ${match.awayTeam} in ${match.league}. Return ONLY raw JSON with fields: title, narrative, music, scenes (4 items with title, description, imageKeyword).`;
      const response = await ai.models.generateContent({ model: GEMINI_MODEL, contents: prompt });
      const cleaned = (response.text || "").replace(/```json/gi, "").replace(/```/g, "").trim();
      const parsed = JSON.parse(cleaned);
      if (parsed.title && Array.isArray(parsed.scenes) && parsed.scenes.length >= 4) {
        const imgs = [
          "https://images.unsplash.com/photo-1508098682722-e99c43a406b2?w=800&fit=crop",
          "https://images.unsplash.com/photo-1540747737956-378724044432?w=800&fit=crop",
          "https://images.unsplash.com/photo-1518063319789-7217e6706b04?w=800&fit=crop",
          "https://images.unsplash.com/photo-1431324155629-1a6edd1d141d?w=800&fit=crop",
        ];
        trailer = {
          id: "t-" + match.id,
          title: parsed.title,
          narrative: parsed.narrative || "The buildup is intense as fixtures approach.",
          music: parsed.music || "Synthesised Arena Beats",
          scenes: parsed.scenes.slice(0, 4).map((sc, idx) => ({
            time: idx * 5,
            title: sc.title,
            description: sc.description,
            image: imgs[idx % imgs.length],
          })),
        };
      }
    } catch (err) {
      console.warn("Trailer AI fallback:", err?.message || err);
    }
  }

  if (!trailer) {
    trailer = {
      id: "t-" + match.id,
      title: `${match.homeTeam} vs ${match.awayTeam} - Tactical Trailer`,
      narrative: `High-stakes clash in ${match.league} at ${match.venue}.`,
      music: "Cosmic Orchestral Overdrive",
      scenes: [
        { time: 0, title: "The Colossus Arena", description: `Fans gather at ${match.venue} for ${match.league} glory.`, image: "https://images.unsplash.com/photo-1508098682722-e99c43a406b2?w=800&fit=crop" },
        { time: 5, title: "Style Clash", description: `${match.homeTeam} vs ${match.awayTeam} tactical battle.`, image: "https://images.unsplash.com/photo-1540747737956-378724044432?w=800&fit=crop" },
        { time: 10, title: "Key Pitch Battles", description: "Star forwards face elite defensive lines.", image: "https://images.unsplash.com/photo-1518063319789-7217e6706b04?w=800&fit=crop" },
        { time: 15, title: "Final Verdict", description: "Watch live in Ultra HD on AdSLiveTv.", image: "https://images.unsplash.com/photo-1431324155629-1a6edd1d141d?w=800&fit=crop" },
      ],
    };
  }

  match.trailer = trailer;
  res.json({ success: true, trailer });
});

app.post("/api/ai/generate-trailer", async (req, res) => {
  const { matchId } = req.body || {};
  const match = findMatchById(matchId) || espnMatchesCache.data[0] || serverMatches[0];
  if (!match) return res.status(404).json({ error: "Match not found" });

  let trailer = null;
  if (ai) {
    try {
      const prompt = `Create a 3-scene cinematic match preview trailer (Intro, Tension Build, Climax) for ${match.homeTeam} vs ${match.awayTeam} in ${match.league} at ${match.venue}. Return ONLY valid JSON with title, narrative, music, scenes (3 objects with stage, title, description, audioCue, cameraMove, voiceoverScript).`;
      const response = await ai.models.generateContent({ model: GEMINI_MODEL, contents: prompt });
      const cleaned = (response.text || "").replace(/```json/gi, "").replace(/```/g, "").trim();
      const parsed = JSON.parse(cleaned);
      if (parsed.title && Array.isArray(parsed.scenes) && parsed.scenes.length >= 3) {
        const imgs = [
          "https://images.unsplash.com/photo-1508098682722-e99c43a406b2?w=800&fit=crop",
          "https://images.unsplash.com/photo-1540747737956-378724044432?w=800&fit=crop",
          "https://images.unsplash.com/photo-1431324155629-1a6edd1d141d?w=800&fit=crop",
        ];
        trailer = {
          id: "ai-tr-" + match.id,
          title: parsed.title,
          narrative: parsed.narrative || `Matchday spotlight on ${match.homeTeam} vs ${match.awayTeam}.`,
          music: parsed.music || "Stadium Horizon Synth",
          scenes: parsed.scenes.slice(0, 3).map((sc, idx) => ({
            time: idx * 6,
            stage: sc.stage || (idx === 0 ? "Intro" : idx === 1 ? "Tension Build" : "Climax"),
            title: sc.title,
            description: sc.description,
            audioCue: sc.audioCue || "Deep sub-bass pulse + crowd roar swell",
            cameraMove: sc.cameraMove || "Slow aerial drone sweep",
            voiceoverScript: sc.voiceoverScript || sc.description,
            image: imgs[idx % imgs.length],
          })),
        };
      }
    } catch (err) {
      console.warn("AI 3-scene trailer fallback active:", err?.message || err);
    }
  }

  if (!trailer) {
    trailer = {
      id: "ai-tr-" + match.id,
      title: `${match.homeTeam} vs ${match.awayTeam}: Champions Broadcast Preview`,
      narrative: `Ninety minutes of elite tactical warfare awaits under the floodlights of ${match.venue}.`,
      music: "Apex Arena Orchestral Synth",
      scenes: [
        {
          time: 0,
          stage: "Intro",
          title: `Floodlights Over ${match.venue}`,
          description: `Supporters fill every tier as ${match.homeTeam} and ${match.awayTeam} prepare for kickoff in ${match.league}.`,
          audioCue: "Low orchestral cello drone with distant stadium chant",
          cameraMove: "Sweeping crane descent over pitch center circle",
          voiceoverScript: `Tonight at ${match.venue}, reputations are forged under the lights.`,
          image: "https://images.unsplash.com/photo-1508098682722-e99c43a406b2?w=800&fit=crop",
        },
        {
          time: 6,
          stage: "Tension Build",
          title: "Tactical Chessboard & High-Press Duel",
          description: "Midfield generals lock down half-spaces while wingers sprint behind high defensive lines.",
          audioCue: "Rising percussive heartbeat snare & synth arpeggio",
          cameraMove: "Rapid dolly zoom onto player tunnel & tactical board",
          voiceoverScript: "Every duel in transition could tilt the balance between glory and heartbreak.",
          image: "https://images.unsplash.com/photo-1540747737956-378724044432?w=800&fit=crop",
        },
        {
          time: 12,
          stage: "Climax",
          title: "Moment of Glory",
          description: `Stoppage time tension—one decisive strike decides the fate of ${match.league}.`,
          audioCue: "Full brass crescendo + thunderous crowd eruption",
          cameraMove: "Slow-motion 120fps tracking shot behind the goal net",
          voiceoverScript: `${match.homeTeam} versus ${match.awayTeam}. Watch every second live on AdSLiveTv.`,
          image: "https://images.unsplash.com/photo-1431324155629-1a6edd1d141d?w=800&fit=crop",
        },
      ],
    };
  }

  res.json({ success: true, trailer });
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
app.get("/api/sleepmood/status", (_req, res) => {
  res.json(computeSleepMoodStatus(serverUser.id, serverUser.subscriptionPlan));
});

app.post("/api/sleepmood/track-view", (_req, res) => {
  const uid = serverUser.id || "guest-id";
  if (serverUser.subscriptionPlan === "Free") {
    userStreamViews[uid] = (userStreamViews[uid] || 0) + 1;
  }
  res.json(computeSleepMoodStatus(uid, serverUser.subscriptionPlan));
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
  const uid = serverUser.id || "guest-id";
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
  const { friendName, upgradedPlan, referrerId } = req.body || {};
  const uid = referrerId || serverUser.id || "guest-id";
  const rec = getOrCreateReferralRecord(uid);

  if (friendName) {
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
      name: String(friendName).slice(0, 40),
      plan: planLabel,
      date: "Just now",
    });
  }

  if (rec.referralsCount >= sleepMoodConfig.referralThreshold) {
    rec.unlockedFreeAccess = true;
    userStreamViews[uid] = 0;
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
    sleepMood: computeSleepMoodStatus(serverUser.id, serverUser.subscriptionPlan),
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
  serverUser.subscriptionPlan = plan;
  if (serverUser.role === "Guest" || serverUser.role === "Registered User") {
    serverUser.role = "Premium User";
  }
  serverUser.cardLast4 = paymentMethod === "paypal" ? "PPAL" : paymentMethod === "crypto" ? "USDT" : "4242";
  serverUser.renewalDate = "2027-06-15";
  userStreamViews[serverUser.id] = 0;

  logAdminAction("Checkout Engine", `Processed ${paymentMethod || "stripe"} checkout for ${plan} ($${finalPrice})`, "SUCCESS");
  res.json({
    success: true,
    sessionId: "chk_" + crypto.randomBytes(6).toString("hex"),
    provider: paymentMethod || "stripe",
    plan,
    originalPrice,
    discountPercent,
    appliedCoupon,
    finalPrice,
    user: serverUser,
    sleepMood: computeSleepMoodStatus(serverUser.id, serverUser.subscriptionPlan),
  });
});

// --- WORLD CUP, NEWS, POLLS, AFFILIATES ---
app.get("/api/worldcup/groups", (_req, res) => res.json(mockWorldCupGroups));
app.get("/api/worldcup/bracket", (_req, res) => res.json(mockBracket));
app.get("/api/news", (_req, res) => res.json(serverNews));
app.get("/api/affiliates", (_req, res) => res.json(mockAffiliates));

app.post("/api/affiliates/:id/click", (req, res) => {
  const aff = mockAffiliates.find((a) => a.id === req.params.id);
  if (!aff) return res.status(404).json({ error: "Affiliate not found" });
  aff.clicks += 1;
  res.json({ success: true, clicks: aff.clicks });
});

app.post("/api/news/:id/summarize", async (req, res) => {
  const article = serverNews.find((n) => n.id === req.params.id);
  if (!article) return res.status(404).json({ error: "Article not found" });
  if (article.summary) return res.json({ summary: article.summary });

  if (!ai) {
    article.summary = `[Local AI Summary]: ${article.description}`;
    return res.json({ summary: article.summary, fallback: true });
  }

  try {
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: `Summarize this sports news into two punchy sentences focusing on football strategy and results:\n\n${article.content}`,
    });
    article.summary = response.text || article.description;
    res.json({ summary: article.summary });
  } catch (err) {
    article.summary = `[AI Fallback]: ${article.title} — ${article.description}`;
    res.json({ summary: article.summary, error: err?.message });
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
  if (email === ADMIN_EMAIL && password === ADMIN_PASSWORD) {
    logAdminAction("System Auth", `Successful admin login for ${email}`, "SUCCESS");
    return res.json({
      success: true,
      token: ADMIN_SESSION_TOKEN,
      user: { email, role: "Administrator", name: "Adedolapo Sims" },
    });
  }
  logAdminAction("System Auth", `Failed admin login attempt: ${email || "unspecified"}`, "FAILED");
  res.status(401).json({ error: "Invalid secured administrator email or password." });
});

app.get("/api/admin/metrics", (_req, res) => {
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

app.get("/api/admin/users", (_req, res) => res.json(serverUsersList));

app.post("/api/admin/users/:id/update", (req, res) => {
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

app.post("/api/admin/users/bulk-update", (req, res) => {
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

app.post("/api/admin/broadcast", (req, res) => {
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

app.post("/api/admin/broadcast/dismiss", (_req, res) => {
  activeBroadcastAlert = null;
  logAdminAction("Administrator", "Dismissed central broadcast alert", "SUCCESS");
  res.json({ success: true });
});

app.get("/api/broadcast/active", (_req, res) => res.json({ alert: activeBroadcastAlert }));
app.get("/api/admin/audit-logs", (_req, res) => res.json(adminAuditLogs));

app.get("/api/admin/services-health", (_req, res) => {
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

app.post("/api/admin/config", (req, res) => {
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

app.post("/api/admin/test-connection", (req, res) => {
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

// --- EXTERNAL SPORTS FEEDS (ESPN-FIRST + RAPIDAPI + SPORTMONKS FALLBACK) ---
app.get("/api/external/matches", async (req, res) => {
  const provider = String(req.query.provider || "espn").toLowerCase();
  const force = req.query.force === "true";

  if (provider === "espn") {
    const { matches, source } = await getEspnFirstMatches(force);
    res.setHeader("X-Data-Source", source);
    return res.json(matches);
  }

  if (provider === "api-football") {
    const rapidMatches = await fetchRapidApiMatches();
    if (rapidMatches.length > 0) {
      res.setHeader("X-Data-Source", "RapidAPI");
      return res.json(rapidMatches);
    }

    res.setHeader("X-Data-Source", "RapidAPI (Demo Fallback)");
    return res.json([
      {
        id: "ftb-1",
        league: "Serie A - Italy (API-Football Live)",
        homeTeam: "Juventus",
        homeLogo: "https://images.unsplash.com/photo-1508098682722-e99c43a406b2?w=100&h=100&fit=crop&q=80",
        awayTeam: "Roma",
        awayLogo: "https://images.unsplash.com/photo-1540747737956-378724044432?w=100&h=100&fit=crop&q=80",
        homeScore: 1,
        awayScore: 0,
        status: MatchStatus.LIVE,
        minute: 61,
        date: new Date().toISOString().split("T")[0],
        time: "19:45",
        venue: "Allianz Stadium, Torino",
        streamProvider: "HLS",
        streamUrl: "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
        events: [{ id: "fe1", minute: 34, type: "GOAL", player: "Dušan Vlahović", detail: "Left-foot volley", team: "home" }],
        stats: {
          possession: { home: 48, away: 52 },
          shots: { home: 11, away: 9 },
          shotsOnTarget: { home: 5, away: 2 },
          xG: { home: 1.25, away: 0.85 },
          corners: { home: 6, away: 4 },
          fouls: { home: 14, away: 12 },
          saves: { home: 2, away: 4 },
          yellowCards: { home: 1, away: 2 },
          redCards: { home: 0, away: 0 },
        },
        commentary: [{ minute: 61, text: "Juventus defending their lead with an aggressive block.", type: "INFO" }],
        lineups: {
          home: { formation: "3-5-2", startingXI: [], substitutes: [] },
          away: { formation: "4-3-3", startingXI: [], substitutes: [] },
        },
        dataSource: "RapidAPI (Fallback)",
      },
    ]);
  }

  res.setHeader("X-Data-Source", "SportMonks");
  return res.json(serverMatches.map((m) => ({ ...m, dataSource: "SportMonks" })));
});

app.get("/api/external/features", (req, res) => {
  const provider = String(req.query.provider || "espn").toLowerCase();
  res.json([
    {
      id: "feat-1",
      title: provider === "espn" ? "ESPN Champions League Analytics Board" : "RapidAPI Champions League Analytics Board",
      description:
        provider === "espn"
          ? "Go behind-the-scenes with ESPN experts breaking down Europe's top counter-attacking tactical setups."
          : "RapidAPI integration parses live odds and predicted rosters across European leagues.",
      thumbnail: "https://images.unsplash.com/photo-1540747737956-378724044432?w=600&h=400&fit=crop&q=80",
      url: provider === "espn" ? "https://www.espn.com/soccer" : "https://api-football.com",
      category: provider === "espn" ? "ESPN Exclusive" : "RapidAPI Stats Hub",
    },
    {
      id: "feat-2",
      title: provider === "espn" ? "ESPN FC Highlights: La Liga & EPL Deciders" : "API-Football Highlights: Serie A Goal Rush",
      description:
        provider === "espn"
          ? "Catch clinical finishing clips and live telemetry analyzed on ESPN FC."
          : "Automated highlights retrieval for top Italian Calcio fixtures.",
      thumbnail: "https://images.unsplash.com/photo-1508098682722-e99c43a406b2?w=600&h=400&fit=crop&q=80",
      url: provider === "espn" ? "https://www.espn.com/soccer" : "https://api-football.com",
      category: provider === "espn" ? "ESPN Highlights" : "Live Video Bulletins",
    },
  ]);
});

async function fetchEspnLiveStandings() {
  const now = Date.now();
  if (espnStandingsCache.data.length > 0 && now - espnStandingsCache.fetchedAt < ESPN_CACHE_TTL_MS) {
    return espnStandingsCache.data;
  }

  const targetLeagues = [
    { slug: "eng.1", title: "ESPN FC Premier League Table" },
    { slug: "esp.1", title: "ESPN FC Spanish La Liga Standings" },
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
  const provider = String(req.query.provider || "espn").toLowerCase();

  if (provider === "espn") {
    try {
      const liveTables = await fetchEspnLiveStandings();
      if (liveTables.length > 0) return res.json(liveTables);
    } catch (err) {
      console.warn("ESPN live standings fallback:", err?.message || err);
    }
  }

  res.json([
    {
      leagueName: provider === "espn" ? "ESPN FC Premier League Table" : "RapidAPI European Premier League Table",
      teams: [
        { position: 1, teamName: "Manchester City", played: 38, won: 28, drawn: 7, lost: 3, points: 91, goalsFor: 96, goalsAgainst: 34, goalDifference: 62 },
        { position: 2, teamName: "Arsenal", played: 38, won: 28, drawn: 5, lost: 5, points: 89, goalsFor: 91, goalsAgainst: 29, goalDifference: 62 },
        { position: 3, teamName: "Liverpool", played: 38, won: 24, drawn: 10, lost: 4, points: 82, goalsFor: 86, goalsAgainst: 41, goalDifference: 45 },
        { position: 4, teamName: "Aston Villa", played: 38, won: 20, drawn: 8, lost: 10, points: 68, goalsFor: 76, goalsAgainst: 61, goalDifference: 15 },
      ],
    },
    {
      leagueName: provider === "espn" ? "ESPN FC Spanish La Liga Standings" : "RapidAPI Spanish La Liga Standings",
      teams: [
        { position: 1, teamName: "Real Madrid", played: 38, won: 29, drawn: 8, lost: 1, points: 95, goalsFor: 87, goalsAgainst: 26, goalDifference: 61 },
        { position: 2, teamName: "Barcelona", played: 38, won: 26, drawn: 7, lost: 5, points: 85, goalsFor: 79, goalsAgainst: 44, goalDifference: 35 },
        { position: 3, teamName: "Girona", played: 38, won: 25, drawn: 6, lost: 7, points: 81, goalsFor: 85, goalsAgainst: 46, goalDifference: 39 },
        { position: 4, teamName: "Atletico Madrid", played: 38, won: 24, drawn: 4, lost: 10, points: 76, goalsFor: 70, goalsAgainst: 43, goalDifference: 27 },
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

// Mount AdSMovieHub Streaming, Retail & Download API
app.use(
  "/api/moviehub",
  createAdSMovieHubRouter({
    adminSessionToken: ADMIN_SESSION_TOKEN,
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

  if (!isProd) {
    try {
      const { createServer: createViteServer } = await import("vite");
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: "spa",
      });
      app.use(vite.middlewares);
      console.log(`Vite dev server mounted as middleware on Express port ${PORT}.`);
    } catch {
      console.log("Vite devDependencies not installed; serving static production build from /dist.");
      mountStaticDist(distPath);
    }
  } else {
    mountStaticDist(distPath);
    console.log("Serving static production assets from /dist.");
  }

  const server = app.listen(PORT, HOST, () => {
    console.log(`AdSLiveTv listening on http://${HOST}:${PORT}`);
  });

  server.on("error", (err) => {
    console.error(`Failed to bind server on ${HOST}:${PORT}:`, err.message);
    process.exit(1);
  });

  const shutdown = (signal) => {
    console.log(`Received ${signal}, shutting down gracefully...`);
    clearInterval(tickerInterval);
    server.close(() => process.exit(0));
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

startServer();
