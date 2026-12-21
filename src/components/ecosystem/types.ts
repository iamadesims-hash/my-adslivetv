export type AppTab =
  | "stream"
  | "scores"
  | "wc"
  | "news"
  | "vip"
  | "partners"
  | "schedules"
  | "rewards";

export interface PremiereItem {
  id: string;
  title: string;
  category: string;
  duration: string;
  resolution: "4K UHD" | "HD 1080p";
  rating: string;
  year: number;
  image: string;
}

export interface MarketplaceTileItem {
  id: string;
  title: string;
  subtitle: string;
  category: "Voucher" | "Merch" | "Hardware";
  priceNgn: number;
  badge: string;
  image?: string;
  voucherCode?: string;
}

export interface CreatorCardItem {
  id: string;
  name: string;
  role: string;
  trackTitle: string;
  listeners: string;
  duration: string;
  image: string;
  verified: boolean;
  bpm: number;
}

export interface PlaylistItem {
  id: string;
  title: string;
  trackCount: number;
  duration: string;
  mood: string;
  image: string;
}

export interface CasinoTileItem {
  id: string;
  name: string;
  category: string;
  entryNgn: number;
  playersOnline: number;
  rtp: string;
  accent: "gold" | "blue" | "emerald";
  iconKey: "roulette" | "ludo" | "whot" | "penalty" | "slots" | "mines";
  route: string;
}

export interface QuickBetSelection {
  matchId: string;
  matchLabel: string;
  pick: "1" | "X" | "2";
  pickLabel: string;
  odds: number;
}

export const PREMIERE_ITEMS: PremiereItem[] = [
  {
    id: "prem-1",
    title: "Neon Meridian",
    category: "Action Thriller",
    duration: "2h 14m",
    resolution: "4K UHD",
    rating: "8.6",
    year: 2026,
    image: "/assets/ecosystem/movie_premiere_night.jpg",
  },
  {
    id: "prem-2",
    title: "Golden Tunnel",
    category: "Sports Documentary",
    duration: "1h 48m",
    resolution: "4K UHD",
    rating: "9.1",
    year: 2026,
    image: "/assets/ecosystem/movie_premiere_drift.jpg",
  },
  {
    id: "prem-3",
    title: "Lagos Soundwave",
    category: "Music Cinema",
    duration: "1h 52m",
    resolution: "HD 1080p",
    rating: "8.8",
    year: 2026,
    image: "/assets/ecosystem/music_hero_afrobeats_stage.jpg",
  },
  {
    id: "prem-4",
    title: "Midnight Session",
    category: "Live Concert Film",
    duration: "1h 26m",
    resolution: "4K UHD",
    rating: "8.9",
    year: 2026,
    image: "/assets/ecosystem/music_cover_amapiano_night.jpg",
  },
];

export const MARKETPLACE_ITEMS: MarketplaceTileItem[] = [
  {
    id: "mkt-v5000",
    title: "AdSGamOn ₦5,000 Voucher",
    subtitle: "Instant wallet top-up PIN",
    category: "Voucher",
    priceNgn: 5000,
    badge: "INSTANT",
    voucherCode: "ADS5000GOLD",
  },
  {
    id: "mkt-v2500",
    title: "AdSGamOn ₦2,500 Voucher",
    subtitle: "Sportsbook & casino credit",
    category: "Voucher",
    priceNgn: 2500,
    badge: "POPULAR",
    voucherCode: "ADS2500PLAY",
  },
  {
    id: "mkt-jersey",
    title: "AdSLiveTv Obsidian Match Jersey",
    subtitle: "Gold trim authentic edition",
    category: "Merch",
    priceNgn: 18500,
    badge: "OFFICIAL",
    image: "/assets/ecosystem/marketplace_jersey_kit.jpg",
  },
  {
    id: "mkt-adapter",
    title: "4K UHD Stream Adapter Pro",
    subtitle: "Low-latency wireless HDMI hub",
    category: "Hardware",
    priceNgn: 24000,
    badge: "HARDWARE",
    image: "/assets/ecosystem/marketplace_adapter_pro.jpg",
  },
];

export const CREATOR_CARDS: CreatorCardItem[] = [
  {
    id: "cr-1",
    name: "Kola Beats",
    role: "Producer · Lagos",
    trackTitle: "Featured Music Track",
    listeners: "148.2K",
    duration: "3:42",
    image: "/assets/ecosystem/creator_afro_studio.jpg",
    verified: true,
    bpm: 112,
  },
  {
    id: "cr-2",
    name: "Teni Nova",
    role: "Afro-Fusion · London",
    trackTitle: "Gold Rush Nights",
    listeners: "92.4K",
    duration: "3:18",
    image: "/assets/ecosystem/music_cover_lagos_gold.jpg",
    verified: true,
    bpm: 116,
  },
  {
    id: "cr-3",
    name: "DJ Crown",
    role: "Amapiano · Accra",
    trackTitle: "Midnight Logdrum",
    listeners: "210.8K",
    duration: "4:05",
    image: "/assets/ecosystem/music_cover_amapiano_night.jpg",
    verified: true,
    bpm: 114,
  },
  {
    id: "cr-4",
    name: "Reign Flow",
    role: "Hip-Hop · Abuja",
    trackTitle: "Stadium Lights",
    listeners: "76.1K",
    duration: "2:54",
    image: "/assets/ecosystem/music_cover_hiphop_crown.jpg",
    verified: true,
    bpm: 98,
  },
];

export const QUICK_PLAYLISTS: PlaylistItem[] = [
  {
    id: "pl-1",
    title: "Matchday Warmup",
    trackCount: 24,
    duration: "1h 22m",
    mood: "High Energy",
    image: "/assets/ecosystem/music_hero_afrobeats_stage.jpg",
  },
  {
    id: "pl-2",
    title: "Lagos Gold Hour",
    trackCount: 18,
    duration: "58m",
    mood: "Afrobeats",
    image: "/assets/ecosystem/music_cover_lagos_gold.jpg",
  },
  {
    id: "pl-3",
    title: "After Hours Amapiano",
    trackCount: 31,
    duration: "1h 48m",
    mood: "Late Night",
    image: "/assets/ecosystem/music_cover_amapiano_night.jpg",
  },
];

export const CASINO_TILES: CasinoTileItem[] = [
  {
    id: "tile-roulette",
    name: "Roulette",
    category: "Live Table",
    entryNgn: 500,
    playersOnline: 412,
    rtp: "97.3%",
    accent: "gold",
    iconKey: "roulette",
    route: "/casino",
  },
  {
    id: "tile-ludo",
    name: "Ludo Royal Gold",
    category: "Board Arena",
    entryNgn: 300,
    playersOnline: 289,
    rtp: "96.4%",
    accent: "gold",
    iconKey: "ludo",
    route: "/casino",
  },
  {
    id: "tile-whot",
    name: "Ninja Whot",
    category: "Card Arena",
    entryNgn: 200,
    playersOnline: 534,
    rtp: "96.8%",
    accent: "blue",
    iconKey: "whot",
    route: "/casino",
  },
  {
    id: "tile-penalty",
    name: "Penalty Shootout",
    category: "Sports Instant",
    entryNgn: 250,
    playersOnline: 618,
    rtp: "96.0%",
    accent: "emerald",
    iconKey: "penalty",
    route: "/casino",
  },
  {
    id: "tile-slots",
    name: "Slots",
    category: "Reel Jackpot",
    entryNgn: 100,
    playersOnline: 892,
    rtp: "96.5%",
    accent: "gold",
    iconKey: "slots",
    route: "/casino",
  },
  {
    id: "tile-mines",
    name: "Crash & Mines",
    category: "Provably Fair",
    entryNgn: 100,
    playersOnline: 1045,
    rtp: "97.0%",
    accent: "blue",
    iconKey: "mines",
    route: "/casino",
  },
];

export const INITIAL_CRASH_HISTORY = [2.41, 1.32, 6.84, 1.09, 3.17, 12.4, 1.88, 4.02];

export const FORMAT_NGN_COMPACT = (amount: number): string => {
  if (!Number.isFinite(amount)) return "₦0";
  return `₦${Math.round(amount).toLocaleString("en-NG")}`;
};
