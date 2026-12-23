export type SectionId =
  | 'live-broadcast'
  | 'campaign-hub'
  | 'vip-channels'
  | 'network-broadcast'
  | 'global-events';

export type BadgeVariant = 'live' | 'platform' | 'vip' | 'onair' | 'global';
export type CtaVariant = 'red' | 'blue' | 'gold-outline';

export interface SectionMetric {
  label: string;
  value: string;
  highlight?: 'default' | 'green' | 'gold' | 'red';
}

export interface SectionHeaderConfig {
  id: SectionId;
  sectionCode: string;
  logoSrc: string;
  logoAlt: string;
  badge: {
    text: string;
    variant: BadgeVariant;
  };
  title: string;
  breadcrumbs: string[];
  tabs: string[];
  defaultTab: string;
  metrics?: SectionMetric[];
  searchPlaceholder?: string;
  filterOptions?: string[];
  liveViewerCount?: string;
  cta?: {
    label: string;
    variant: CtaVariant;
    actionKey: string;
  };
  showAudioVisualizer?: boolean;
}

export const SECTION_HEADERS: Record<SectionId, SectionHeaderConfig> = {
  'live-broadcast': {
    id: 'live-broadcast',
    sectionCode: '01',
    logoSrc: '/logos/logo-waveform.png',
    logoAlt: 'AdSLiveTv Live Broadcast Logo',
    badge: { text: 'LIVE', variant: 'live' },
    title: 'Live Broadcast Center',
    breadcrumbs: ['Dashboard', 'Live TV', 'Broadcaster'],
    tabs: ['All Streams', 'Schedule', 'DVR Archives', 'Audio Control'],
    defaultTab: 'All Streams',
    searchPlaceholder: 'Search live channels...',
    liveViewerCount: '142.8K Live',
    cta: { label: 'Go Live', variant: 'red', actionKey: 'go_live' },
  },
  'campaign-hub': {
    id: 'campaign-hub',
    sectionCode: '02',
    logoSrc: '/logos/logo-a-play.png',
    logoAlt: 'AdSLiveTv Campaign Hub Logo',
    badge: { text: 'Ad Platform', variant: 'platform' },
    title: 'Campaign Manager & Analytics',
    breadcrumbs: ['Ad Manager', 'Campaigns', 'Active'],
    tabs: ['Overview', 'Creative Assets', 'Target Audience', 'ROI Stats'],
    defaultTab: 'Overview',
    metrics: [
      { label: 'Active Ads', value: '48' },
      { label: 'Impressions', value: '2.4M' },
    ],
    filterOptions: ['All Regions', 'Nigeria', 'West Africa', 'Global'],
    cta: { label: '+ New Campaign', variant: 'blue', actionKey: 'new_campaign' },
  },
  'vip-channels': {
    id: 'vip-channels',
    sectionCode: '03',
    logoSrc: '/logos/logo-shield-crown.png',
    logoAlt: 'AdSLiveTv VIP Elite Logo',
    badge: { text: 'VIP', variant: 'vip' },
    title: 'Premium Channels & Elite Hub',
    breadcrumbs: ['Portal', 'VIP Network', 'Exclusive'],
    tabs: ['Prime Shows', 'Live Sports', 'PPV Events', 'VIP Perks'],
    defaultTab: 'Prime Shows',
    metrics: [
      { label: 'Subscribers', value: '12.5K' },
      { label: 'Status', value: 'Active Premium', highlight: 'gold' },
    ],
    searchPlaceholder: 'Search...',
    liveViewerCount: 'Live',
    cta: { label: 'Manage Plan', variant: 'gold-outline', actionKey: 'manage_plan' },
  },
  'network-broadcast': {
    id: 'network-broadcast',
    sectionCode: '04',
    logoSrc: '/logos/logo-wordmark-signal.png',
    logoAlt: 'AdSLiveTv Network Broadcast Logo',
    badge: { text: 'ON AIR', variant: 'onair' },
    title: 'Network Broadcast Hub',
    breadcrumbs: ['Home', 'TV Guide', 'Stations'],
    tabs: ['Main Feed', 'Regional Stations', 'Program Guide', 'Syndication'],
    defaultTab: 'Main Feed',
    metrics: [{ label: 'Channels', value: '24/24 Online', highlight: 'green' }],
    filterOptions: ['All Stations', 'Main Feed', 'Lagos HQ', 'Abuja Studio'],
    showAudioVisualizer: true,
    cta: { label: 'Schedule Broadcast', variant: 'blue', actionKey: 'schedule_broadcast' },
  },
  'global-events': {
    id: 'global-events',
    sectionCode: '05',
    logoSrc: '/logos/logo-crown-rings.png',
    logoAlt: 'AdSLiveTv Global Events Logo',
    badge: { text: 'GLOBAL', variant: 'global' },
    title: 'Live Events & Global Broadcast Network',
    breadcrumbs: ['Network', 'Events', 'Global Feed'],
    tabs: ['Live Arenas', 'Festivals', 'Conferences', 'Sports'],
    defaultTab: 'Live Arenas',
    metrics: [{ label: 'Global Feeds', value: '12 Live', highlight: 'red' }],
    liveViewerCount: '142.8K',
    showAudioVisualizer: true,
  },
};
