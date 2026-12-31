import React, { useCallback, useEffect, useRef, useState } from "react";
import { SectorCategory } from "../types";
import {
  Flame,
  Building2,
  CreditCard,
  Cpu,
  MemoryStick,
  Zap,
  LineChart,
  Sparkles,
  Star,
  Bookmark,
  Bot,
} from "lucide-react";
import { triggerHaptic } from "../utils/haptics";
import { CrystalFacetsOverlay } from "./ui/CrystalSlab";

interface CategoryTabsProps {
  selectedCategory: SectorCategory | "all";
  onSelectCategory: (cat: SectorCategory | "all") => void;
  itemCount: number;
  titleOverride?: string;
}

export const CategoryTabs: React.FC<CategoryTabsProps> = ({
  selectedCategory,
  onSelectCategory,
  itemCount,
  titleOverride,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [scrollState, setScrollState] = useState({ atStart: true, atEnd: false });

  const syncScrollEdges = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    const atStart = el.scrollLeft <= 2;
    const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4;
    setScrollState((prev) =>
      prev.atStart === atStart && prev.atEnd === atEnd ? prev : { atStart, atEnd }
    );
  }, []);

  useEffect(() => {
    syncScrollEdges();
    const el = trackRef.current;
    if (!el) return;
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(syncScrollEdges);
      observer.observe(el);
    }
    window.addEventListener("resize", syncScrollEdges, { passive: true });
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", syncScrollEdges);
    };
  }, [syncScrollEdges]);

  const categories: {
    id: SectorCategory | "all";
    label: string;
    shortLabel?: string;
    icon: React.ElementType;
  }[] = [
    { id: "all", label: "All Watchlist", shortLabel: "All Stocks", icon: Sparkles },
    { id: "my_bloc", label: "My Bloc", icon: Bookmark },
    { id: "robotics", label: "Robotics & Self-Driving", shortLabel: "Robotics", icon: Bot },
    { id: "tsunami", label: "Super Sonic Tsunami", shortLabel: "Tsunami", icon: Flame },
    { id: "asymmetry", label: "Max Asymmetry", icon: Star },
    { id: "reits", label: "Real Estate REITs", shortLabel: "REITs", icon: Building2 },
    { id: "credit_fin", label: "Credit & FinTech", shortLabel: "Credit & Fin", icon: CreditCard },
    { id: "ai_infra", label: "AI & Tech", icon: Cpu },
    { id: "memory", label: "Memory & Chips", icon: MemoryStick },
    { id: "energy", label: "Energy & Grid", icon: Zap },
    { id: "indexes", label: "Indexes & Tech", icon: LineChart },
  ];

  const getCategoryTitle = () => {
    if (titleOverride) return titleOverride;
    switch (selectedCategory) {
      case "all":
        return "All Watchlist Stocks";
      case "my_bloc":
        return "My Saved Watchlist";
      case "robotics":
        return "Robotics, Physical AI & Self-Driving Leaders";
      case "asymmetry":
        return "Maximum Asymmetry Upside Matrix";
      case "tsunami":
        return "Super Sonic Tsunami";
      case "reits":
        return "Real Estate REITs";
      case "credit_fin":
        return "Credit & FinTech";
      case "ai_infra":
        return "AI & Tech · Frontier Models & Infrastructure";
      case "memory":
        return "Memory Chips & Hardware";
      case "energy":
        return "Energy, Grid & Power";
      case "indexes":
        return "Indexes & Cryptos";
      default:
        return "All Market Blocs";
    }
  };

  return (
    <div className="w-full px-2 sm:px-4 pt-2 pb-1 space-y-2.5 font-mono">
      {/* Angular Chamfered Crystal Sector Blades with Scroll Snap, 24px End Padding & Right-Edge Fade Hint */}
      <div
        data-testid="category-tabs-scroll-wrap"
        data-scroll-start={scrollState.atStart ? "true" : "false"}
        data-scroll-end={scrollState.atEnd ? "true" : "false"}
        className="sb-chip-scroll-wrap"
      >
        <div
          ref={trackRef}
          onScroll={syncScrollEdges}
          data-testid="category-tabs-scroll-track"
          className="sb-chip-scroll-track gap-1.5 sm:gap-2 no-scrollbar py-1.5 pl-0.5 text-xs"
        >
          {categories.map((cat) => {
            const Icon = cat.icon;
            const isActive = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                aria-label={cat.label}
                title={cat.label}
                onClick={() => {
                  triggerHaptic("selection");
                  onSelectCategory(cat.id);
                }}
                className={`sb-x-chip sb-crystal-slab sb-crystal-slab--cut-sm sb-crystal-slab--interactive flex items-center gap-1.5 font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? "sb-crystal-slab--cyan sb-crystal-slab--active text-white font-black"
                    : "sb-crystal-slab--diamond text-slate-100 hover:text-white"
                }`}
              >
                <CrystalFacetsOverlay />
                <Icon
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isActive ? "text-[#5efce8]" : "text-cyan-300"
                  }`}
                />
                {cat.shortLabel ? (
                  <>
                    <span className="sm:hidden uppercase text-[10.5px] font-alien-hud tracking-[0.06em]">
                      {cat.shortLabel}
                    </span>
                    <span className="hidden sm:inline uppercase text-[11px] font-alien-hud tracking-wider">
                      {cat.label}
                    </span>
                  </>
                ) : (
                  <span className="uppercase text-[10.5px] sm:text-[11px] font-alien-hud tracking-[0.06em] sm:tracking-wider">
                    {cat.label}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Clean Sector Context Header (Unboxed Tabular Asset Count) */}
      <div className="flex items-center justify-between pt-0.5 pb-2 border-b border-[#00f5d4]/25">
        <div className="flex items-baseline gap-3 flex-wrap">
          <h2 className="text-base sm:text-lg font-black font-display tracking-[0.1em] sb-glow-cyan uppercase leading-tight">
            {getCategoryTitle()}
          </h2>
          <span className="text-xs text-[#00f5d4] font-mono font-bold tabular-nums-strict">
            · {itemCount} ASSETS
          </span>
        </div>
      </div>
    </div>
  );
};
