import React, { useState } from 'react';
import {
  Search, ChevronRight, Globe, Bell, Settings, Radio,
  Users, Calendar, Shield, SlidersHorizontal, ChevronDown, Tv, Clock,
} from 'lucide-react';
import { SectionHeaderConfig, BadgeVariant, CtaVariant } from '../config/sectionHeaders';

interface SectionHeaderProps {
  config: SectionHeaderConfig;
  activeTab: string;
  onTabChange: (tab: string) => void;
  onSearch?: (query: string) => void;
  onFilterChange?: (value: string) => void;
  onCtaClick?: (actionKey: string) => void;
  onLogoClick?: () => void;
  userAvatarUrl?: string;
}

const BADGE_STYLES: Record<BadgeVariant, string> = {
  live: 'bg-red-500/15 text-red-400 border-red-500/40',
  platform: 'bg-slate-800/90 text-slate-200 border-slate-600/60',
  vip: 'bg-amber-500/15 text-amber-400 border-amber-500/40',
  onair: 'bg-orange-500/15 text-orange-400 border-orange-500/40',
  global: 'bg-blue-500/15 text-blue-400 border-blue-500/40',
};

const CTA_STYLES: Record<CtaVariant, string> = {
  red: 'bg-red-600 hover:bg-red-500 text-white border border-red-500/50 shadow-sm shadow-red-900/30',
  blue: 'bg-blue-600 hover:bg-blue-500 text-white border border-blue-400/40 shadow-sm shadow-blue-900/30',
  'gold-outline': 'bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-400/60',
};

const METRIC_HIGHLIGHT_STYLES: Record<string, string> = {
  default: 'bg-slate-800/70 text-slate-300 border-slate-700/70',
  green: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
  gold: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
  red: 'bg-red-500/10 text-red-400 border-red-500/30',
};

export const SectionHeader: React.FC<SectionHeaderProps> = ({
  config, activeTab, onTabChange, onSearch, onFilterChange, onCtaClick, onLogoClick, userAvatarUrl,
}) => {
  const [searchValue, setSearchValue] = useState('');
  const [selectedFilter, setSelectedFilter] = useState(config.filterOptions?.[0] ?? '');

  return (
    <header className="sticky top-0 z-40 w-full backdrop-blur-md bg-[#0B0F19]/90 border-b border-slate-800/80 shadow-lg shadow-black/25">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 pt-3 pb-2.5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <button
              type="button"
              onClick={onLogoClick}
              className="group flex-shrink-0 flex items-center justify-center rounded-xl bg-[#111827] border border-slate-700/70 hover:border-amber-400/60 px-2.5 py-1.5 transition-all"
              title={`${config.title} Home`}
            >
              <img
                src={config.logoSrc}
                alt={config.logoAlt}
                className="h-9 sm:h-10 w-auto object-contain group-hover:scale-105 transition-transform"
              />
            </button>
            <div className="min-w-0 flex flex-col">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider rounded-full border ${BADGE_STYLES[config.badge.variant]}`}>
                  {(config.badge.variant === 'live' || config.badge.variant === 'onair') && (
                    <span className="h-1.5 w-1.5 rounded-full bg-current animate-pulse" />
                  )}
                  {config.badge.text}
                </span>
                <h1 className="text-base sm:text-lg font-bold text-white tracking-tight truncate">
                  {config.title}
                </h1>
              </div>
              <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-xs text-slate-400 mt-0.5 overflow-hidden">
                {config.breadcrumbs.map((crumb, index) => (
                  <React.Fragment key={crumb}>
                    {index > 0 && <ChevronRight className="w-3 h-3 text-slate-600 flex-shrink-0" />}
                    <span className={index === config.breadcrumbs.length - 1 ? 'text-slate-300 font-medium truncate' : 'truncate'}>
                      {crumb}
                    </span>
                  </React.Fragment>
                ))}
              </nav>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 lg:justify-end">
            {config.searchPlaceholder && (
              <div className="relative flex-1 sm:flex-initial min-w-[180px] sm:w-52">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchValue}
                  onChange={(e) => { setSearchValue(e.target.value); onSearch?.(e.target.value); }}
                  placeholder={config.searchPlaceholder}
                  className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-slate-900/90 border border-slate-700/70 text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500"
                />
              </div>
            )}
            {config.filterOptions && config.filterOptions.length > 0 && (
              <div className="relative flex items-center">
                <Globe className="w-3.5 h-3.5 text-blue-400 absolute left-2.5 pointer-events-none" />
                <select
                  value={selectedFilter}
                  onChange={(e) => { setSelectedFilter(e.target.value); onFilterChange?.(e.target.value); }}
                  className="appearance-none pl-8 pr-7 py-1.5 text-xs font-medium rounded-lg bg-slate-900/90 border border-slate-700/70 text-slate-200 cursor-pointer"
                >
                  {config.filterOptions.map((option) => (
                    <option key={option} value={option}>{option}</option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 pointer-events-none" />
              </div>
            )}
            {config.liveViewerCount && (
              <div className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900/80 border border-slate-800 text-xs font-semibold text-red-400">
                <Users className="w-3.5 h-3.5" />
                <span>{config.liveViewerCount}</span>
              </div>
            )}
            {config.showAudioVisualizer && (
              <div className="hidden xl:flex items-end gap-0.5 h-5 px-2 py-1 rounded-lg bg-slate-900/80 border border-slate-800">
                <span className="w-0.5 h-2 bg-blue-500 rounded-full animate-pulse" />
                <span className="w-0.5 h-4 bg-amber-400 rounded-full animate-pulse" />
                <span className="w-0.5 h-3 bg-blue-400 rounded-full animate-pulse" />
                <span className="w-0.5 h-4 bg-amber-300 rounded-full animate-pulse" />
                <span className="w-0.5 h-2 bg-blue-500 rounded-full animate-pulse" />
              </div>
            )}
            {config.cta && (
              <button
                type="button"
                onClick={() => onCtaClick?.(config.cta!.actionKey)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${CTA_STYLES[config.cta.variant]}`}
              >
                {config.cta.variant === 'red' && <Radio className="w-3.5 h-3.5" />}
                {config.cta.variant === 'gold-outline' && <Shield className="w-3.5 h-3.5" />}
                {config.cta.actionKey === 'schedule_broadcast' && <Calendar className="w-3.5 h-3.5" />}
                <span>{config.cta.label}</span>
              </button>
            )}
            <div className="flex items-center gap-1.5 pl-1 border-l border-slate-800">
              {config.id === 'global-events' ? (
                <>
                  <button type="button" className="p-1.5 rounded-lg bg-blue-600/20 text-blue-400 border border-blue-500/30"><Tv className="w-3.5 h-3.5" /></button>
                  <button type="button" className="p-1.5 rounded-lg bg-slate-800/80 text-slate-300 border border-slate-700/70"><Clock className="w-3.5 h-3.5" /></button>
                </>
              ) : (
                <>
                  <button type="button" className="p-1.5 rounded-lg text-slate-400 hover:text-amber-400"><Settings className="w-4 h-4" /></button>
                  <button type="button" className="p-1.5 rounded-lg text-slate-400 hover:text-blue-400 relative">
                    <Bell className="w-4 h-4" />
                    <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-amber-400" />
                  </button>
                </>
              )}
              {userAvatarUrl ? (
                <img src={userAvatarUrl} alt="User" className="w-7 h-7 rounded-full object-cover border border-amber-400/50 ml-0.5" />
              ) : (
                <div className="w-7 h-7 rounded-full bg-gradient-to-br from-blue-600 to-amber-400 flex items-center justify-center text-slate-950 ml-0.5">
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mt-3 pt-2 border-t border-slate-800/60">
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar -mb-2.5 pb-2">
            {config.tabs.map((tab) => {
              const isActive = activeTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => onTabChange(tab)}
                  className={`relative whitespace-nowrap px-3 py-1 text-xs font-medium rounded-t-md transition-colors cursor-pointer ${
                    isActive ? 'text-amber-400' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab}
                  {isActive && (
                    <span className="absolute left-0 right-0 -bottom-[9px] h-[2px] bg-gradient-to-r from-amber-400 to-blue-500 rounded-full" />
                  )}
                </button>
              );
            })}
          </div>
          {config.metrics && config.metrics.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {config.metrics.map((metric) => (
                <span
                  key={metric.label}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] border ${METRIC_HIGHLIGHT_STYLES[metric.highlight ?? 'default']}`}
                >
                  <span className="opacity-75">{metric.label}:</span>
                  <strong className="font-semibold">{metric.value}</strong>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
