import React from "react";
import { Film, Play, ShoppingBag, Star, Ticket } from "lucide-react";
import {
  FORMAT_NGN_COMPACT,
  MARKETPLACE_ITEMS,
  PREMIERE_ITEMS,
  type MarketplaceTileItem,
} from "./types";

interface PremieresAndMarketplaceRailsProps {
  onOpenMovies: () => void;
  onOpenMarketplace: () => void;
  onQuickBuy: (item: MarketplaceTileItem) => void;
}

export const PremieresAndMarketplaceRails: React.FC<PremieresAndMarketplaceRailsProps> = ({
  onOpenMovies,
  onOpenMarketplace,
  onQuickBuy,
}) => {
  return (
    <div className="space-y-6">
      {/* ADSMOVIEHUB PREMIERES & CINEMA */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#111827] border border-[#1F2937] flex items-center justify-center shrink-0">
              <Film className="w-4 h-4 text-[#F5B800]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold font-display tracking-tight text-white truncate">
                AdSMovieHub Premieres &amp; Cinema
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenMovies}
            className="text-xs font-bold text-[#F5B800] hover:text-[#FFCA28] whitespace-nowrap shrink-0 cursor-pointer"
          >
            See All
          </button>
        </div>

        {/* Horizontal scroll rail on mobile/tablet, clean 4-column grid on desktop */}
        <div className="flex xl:grid xl:grid-cols-4 gap-3.5 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-1">
          {PREMIERE_ITEMS.map((item) => (
            <article
              key={item.id}
              className="w-[260px] sm:w-[290px] xl:w-auto shrink-0 snap-start bg-[#111827] border border-[#1F2937] rounded-2xl overflow-hidden flex flex-col group"
            >
              <div className="relative aspect-video bg-[#0B0F17] overflow-hidden">
                <img
                  src={item.image}
                  alt={item.title}
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#111827] via-transparent to-black/30" />
                <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-[#1A73E8] text-white text-[10px] font-mono font-bold uppercase">
                  {item.resolution}
                </span>
                <span className="absolute top-2.5 right-2.5 px-1.5 py-0.5 rounded bg-[#0B0F17]/85 border border-[#1F2937] text-[#F5B800] text-[10px] font-mono font-bold inline-flex items-center gap-1 tabular-nums">
                  <Star className="w-2.5 h-2.5 fill-[#F5B800]" />
                  {item.rating}
                </span>
              </div>

              <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-white truncate">
                    {item.title}
                  </h3>
                  <p className="text-[11px] text-slate-400 font-mono truncate">
                    {item.category} · {item.duration} · {item.year}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={onOpenMovies}
                  className="w-full h-11 min-h-[44px] rounded-xl bg-[#F5B800] hover:bg-[#FFCA28] text-[#0B0F17] text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Play className="w-3.5 h-3.5 fill-[#0B0F17]" />
                  <span>Watch Now</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* ADSCT MARKETPLACE & VOUCHER SHOP */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#111827] border border-[#1F2937] flex items-center justify-center shrink-0">
              <ShoppingBag className="w-4 h-4 text-[#1A73E8]" />
            </div>
            <h2 className="text-base sm:text-lg font-extrabold font-display tracking-tight text-white truncate">
              AdsCT Marketplace &amp; Voucher Shop
            </h2>
          </div>
          <button
            type="button"
            onClick={onOpenMarketplace}
            className="text-xs font-bold text-[#1A73E8] hover:text-blue-400 whitespace-nowrap shrink-0 cursor-pointer"
          >
            See All
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {MARKETPLACE_ITEMS.map((item) => (
            <article
              key={item.id}
              className="bg-[#111827] border border-[#1F2937] rounded-2xl overflow-hidden flex flex-col justify-between"
            >
              {item.image ? (
                <div className="relative aspect-[4/3] bg-[#0B0F17] overflow-hidden">
                  <img
                    src={item.image}
                    alt={item.title}
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-[#0B0F17]/85 border border-[#1F2937] text-[10px] font-mono font-bold text-[#F5B800]">
                    {item.badge}
                  </span>
                </div>
              ) : (
                <div className="relative aspect-[4/3] bg-[#0B0F17] border-b border-[#1F2937] p-3.5 flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <span className="px-2 py-0.5 rounded bg-[#1A73E8]/20 text-blue-300 text-[10px] font-mono font-bold">
                      {item.badge}
                    </span>
                    <Ticket className="w-4 h-4 text-[#F5B800]" />
                  </div>
                  <div>
                    <div className="text-[10px] font-mono uppercase text-slate-400 tracking-wider">
                      AdSGamOn Voucher
                    </div>
                    <div className="text-2xl font-mono font-extrabold text-[#F5B800] tabular-nums mt-0.5">
                      {FORMAT_NGN_COMPACT(item.priceNgn)}
                    </div>
                  </div>
                </div>
              )}

              <div className="p-3 sm:p-3.5 flex-1 flex flex-col justify-between gap-3">
                <div className="space-y-0.5">
                  <h3 className="text-xs sm:text-sm font-bold text-white line-clamp-2 leading-snug">
                    {item.title}
                  </h3>
                  <p className="text-[11px] text-slate-400 truncate">
                    {item.subtitle}
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="text-sm font-mono font-extrabold text-white tabular-nums">
                    {FORMAT_NGN_COMPACT(item.priceNgn)}
                  </div>
                  <button
                    type="button"
                    onClick={() => onQuickBuy(item)}
                    className="w-full h-11 min-h-[44px] rounded-xl bg-[#F5B800] hover:bg-[#FFCA28] text-[#0B0F17] text-xs font-extrabold cursor-pointer transition-colors"
                  >
                    Quick Buy
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
};
