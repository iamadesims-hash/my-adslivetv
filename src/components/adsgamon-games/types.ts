import { AdSGamOnWallet } from "../adsgamon/types";

export type VirtualSportType = "FOOTBALL" | "BASKETBALL" | "TENNIS" | "MOTORSPORT";

export interface GameConfigItem {
  key: string;
  name: string;
  enabled: boolean;
  houseEdgePct: number;
  minStake: number;
  maxStake: number;
  maxPayout: number;
  maxMultiplier: number;
  adscoinPer1000: number;
  badge: string;
}

export interface VirtualConfigState {
  roundDurationSec: number;
  marginPct: number;
  minStake: number;
  maxStake: number;
  maxPayout: number;
  aiCommentaryEnabled: boolean;
  sportsEnabled: Record<VirtualSportType, boolean>;
}

export interface VirtualFixtureMarket {
  code: string;
  label: string;
  odds: number;
}

export interface VirtualSquadPlayer {
  num: number;
  name: string;
  pos: string;
  rating: number;
}

export interface VirtualTeamRating {
  attack: number;
  midfield?: number;
  defense: number;
  pace?: number;
  stamina?: number;
  clutch?: number;
  form: number;
}

export interface Top10LeagueMeta {
  code: string;
  name: string;
  short: string;
  country: string;
  sport: VirtualSportType;
  teamsCount: number;
}

export interface VirtualFixture {
  id: string;
  roundNumber: number;
  sport: VirtualSportType;
  leagueCode?: string;
  league: string;
  leagueShort?: string;
  country?: string;
  venue: string;
  conditions?: string;
  homeTeam: string;
  awayTeam: string;
  homeShort: string;
  awayShort: string;
  homeKit?: { primary: string; secondary: string; accent: string };
  awayKit?: { primary: string; secondary: string; accent: string };
  homeCoach?: string | null;
  awayCoach?: string | null;
  homeFormation?: string | null;
  awayFormation?: string | null;
  homeRating: VirtualTeamRating;
  awayRating: VirtualTeamRating;
  homeStars: string[];
  awayStars: string[];
  homeLineup?: VirtualSquadPlayer[];
  awayLineup?: VirtualSquadPlayer[];
  totalLine?: number | null;
  spreadLabel?: string | null;
  aiScoutNote: string;
  markets: VirtualFixtureMarket[];
  forcedOutcome?: { homeScore: number; awayScore: number } | null;
}

export interface VirtualLastResult {
  id: string;
  sport: VirtualSportType;
  homeTeam: string;
  awayTeam: string;
  scoreDisplay: string;
  winnerCode: string;
  aiSummary: string;
}

export interface VirtualRoundPayload {
  roundNumber: number;
  secondsRemaining: number;
  aiProviderMode: string;
  fixtures: VirtualFixture[];
  lastResults: VirtualLastResult[];
}

export interface VirtualLiveActor {
  id: string;
  side: "HOME" | "AWAY" | "PACK";
  teamShort: string;
  num: number;
  name: string;
  fullName: string;
  pos: string;
  rating: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  action: string;
  stamina: number;
  palette: { primary: string; secondary: string; accent: string };
  hasBall: boolean;
  lap?: number;
  drs?: boolean;
  tyre?: string;
}

export interface VirtualLiveBall {
  x: number;
  y: number;
  speedKmh: number;
  arcHeight: number;
}

export interface VirtualLiveScore {
  home: number;
  away: number;
  display: string;
  clock: string;
}

export interface VirtualLiveBanner {
  id: string;
  kind: string;
  side: "HOME" | "AWAY" | "NEUTRAL";
  label: string;
  scorerName: string;
  expiresAt: number;
}

export interface VirtualLiveEventItem {
  id: string;
  minute: number;
  kind: string;
  text: string;
  side: "HOME" | "AWAY" | "NEUTRAL";
  createdAt: string;
}

export interface VirtualLiveTicket {
  id: string;
  userId: string;
  userName: string;
  vipTier: string;
  isAi: boolean;
  fixtureId: string;
  sport: VirtualSportType;
  matchLabel: string;
  pick: string;
  pickLabel: string;
  odds: number;
  stake: number;
  potentialPayout: number;
  status: "OPEN" | "WON" | "LOST" | "VOID";
  payout: number;
  scoreDisplay?: string;
  createdAt: string;
}

export interface VirtualSpectatorBet {
  id: string;
  userId: string;
  userName: string;
  targetTicketId: string;
  targetUserName: string;
  matchLabel: string;
  pickLabel: string;
  odds: number;
  stake: number;
  status: "OPEN" | "WON" | "LOST";
  payout: number;
  createdAt: string;
}

export interface VirtualArenaChatMsg {
  id: string;
  userId: string;
  userName: string;
  vipTier: string;
  fixtureId?: string | null;
  text: string;
  createdAt: string;
}

export interface VirtualLiveLeaderboardRow {
  id: string;
  userName: string;
  vipTier: string;
  matchLabel: string;
  sport: VirtualSportType;
  pickLabel: string;
  stake: number;
  payout: number;
  odds: number;
}

export interface VirtualLiveMatchStats {
  momentum: number;
  possessionHome: number;
  possessionAway: number;
  shotsHome: number;
  shotsAway: number;
  onTargetHome: number;
  onTargetAway: number;
  xgHome: number;
  xgAway: number;
  cornersHome: number;
  cornersAway: number;
  yellowHome: number;
  yellowAway: number;
  fgPctHome: number;
  fgPctAway: number;
  threePtHome: number;
  threePtAway: number;
  rebHome: number;
  rebAway: number;
  acesHome: number;
  acesAway: number;
  firstServeHome: number;
  firstServeAway: number;
  speedHome: number;
  speedAway: number;
  tyreWearHome: number;
  tyreWearAway: number;
}

export interface VirtualLiveArenaSnapshot {
  roundNumber: number;
  phase: "PREMATCH" | "LIVE_EVENT" | "FULL_TIME";
  secondsRemaining: number;
  progressPct: number;
  liveScores: Record<string, VirtualLiveScore>;
  liveStatsByFixture?: Record<string, VirtualLiveMatchStats>;
  tacticsByFixture?: Record<string, { HOME: string; AWAY: string }>;
  actorsByFixture: Record<string, VirtualLiveActor[]>;
  ballByFixture: Record<string, VirtualLiveBall>;
  activeEventBanner: Record<string, VirtualLiveBanner>;
  eventFeeds: Record<string, VirtualLiveEventItem[]>;
  liveTickets: VirtualLiveTicket[];
  myTickets: VirtualLiveTicket[];
  spectatorBets: VirtualSpectatorBet[];
  arenaChat: VirtualArenaChatMsg[];
  multiplayerLeaderboard: VirtualLiveLeaderboardRow[];
}

export interface ActiveMinesSession {
  sessionId: string;
  stake: number;
  minesCount: number;
  revealedIndices: number[];
  currentMultiplier: number;
  nextMultiplier: number;
  potentialPayout: number;
}

export interface ActiveHiloSession {
  sessionId: string;
  stake: number;
  currentCard: number;
  currentLabel: string;
  streak: number;
  currentMultiplier: number;
  potentialPayout: number;
}

export interface GameRoundRecord {
  id: string;
  userId: string;
  userName: string;
  category: "GAME" | "VIRTUAL";
  gameKey: string;
  gameName: string;
  sport: string;
  stake: number;
  multiplier: number;
  payout: number;
  netProfit: number;
  target: string;
  outcome: string;
  provableHash: string;
  status: "SETTLED" | "VOIDED";
  aiCommentary: string;
  createdAt: string;
}

export interface GamesBootstrapPayload {
  user: {
    id: string;
    fullName: string;
    vipTier: string;
    isBannedFromGames: boolean;
    customMaxStake: number | null;
  };
  wallet: AdSGamOnWallet;
  aiGeminiLive: boolean;
  gameConfigs: Record<string, GameConfigItem>;
  virtualConfig: VirtualConfigState;
  virtualRound: VirtualRoundPayload;
  virtualLiveArena?: VirtualLiveArenaSnapshot;
  top10Leagues?: Top10LeagueMeta[];
  activeMines: ActiveMinesSession | null;
  activeHilo: ActiveHiloSession | null;
  myRecentRounds: GameRoundRecord[];
  topWinners: {
    id: string;
    userName: string;
    gameName: string;
    stake: number;
    multiplier: number;
    payout: number;
    createdAt: string;
  }[];
}

export interface PlayerGameStatsRow {
  userId: string;
  fullName: string;
  email: string;
  vipTier: string;
  gamesPlayed: number;
  virtualsPlayed: number;
  winsCount: number;
  totalWagered: number;
  totalPayout: number;
  netPlayerProfit: number;
  houseGgr: number;
  winRatePct: number;
  lastPlayedAt: string | null;
  isBannedFromGames: boolean;
  customMaxStake: number | null;
  vipCashbackPct: number;
  adminNote: string;
}

export interface GamesAdminOverviewPayload {
  aiGeminiLive: boolean;
  metrics: {
    totalRounds: number;
    totalWagered: number;
    totalPayout: number;
    houseGgr: number;
    virtualWagered: number;
    activeSessionsCount: number;
  };
  gameConfigs: GameConfigItem[];
  virtualConfig: VirtualConfigState;
  virtualRound: VirtualRoundPayload;
  activeSessions: {
    sessionId: string;
    userId: string;
    game: string;
    stake: number;
    currentMultiplier: number;
    progress: string;
    createdAt: string;
  }[];
  players: PlayerGameStatsRow[];
  recentRounds: GameRoundRecord[];
  adminLogs: { id: string; action: string; actor: string; createdAt: string }[];
}
