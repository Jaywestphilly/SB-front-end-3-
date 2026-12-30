import React, { useState, useRef, useEffect } from "react";
import {
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  Layers,
  Check,
  Search,
  X,
  Sparkles,
  Grid,
  Zap,
  Radio,
  ArrowRight,
} from "lucide-react";
import { triggerHaptic } from "../utils/haptics";

export interface SubTabItem<T extends string = string> {
  id: T;
  label: string;
  icon?: React.ReactNode;
  badge?: string;
  description?: string;
  colorScheme?: "cyan" | "emerald" | "amber" | "indigo" | "purple" | "red" | "blue" | "white";
  isHighlight?: boolean;
}

interface ResponsiveSubTabNavProps<T extends string> {
  tabs: SubTabItem<T>[];
  activeTab: T;
  onChange: (id: T) => void;
  title?: string;
  className?: string;
  accent?: "teal" | "cyan" | "purple" | "indigo" | "emerald" | "amber" | "blue";
}

export function ResponsiveSubTabNav<T extends string>({
  tabs,
  activeTab,
  onChange,
  title = "SUB-SYSTEM DIRECTORY",
  className = "",
  accent = "cyan",
}: ResponsiveSubTabNavProps<T>) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const activeIndex = tabs.findIndex((t) => t.id === activeTab);
  const currentTab = tabs[activeIndex] || tabs[0];
  const accentClass = `sb-accent-${accent}`;

  const checkScroll = () => {
    if (scrollContainerRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = scrollContainerRef.current;
      setCanScrollLeft(scrollLeft > 6);
      setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 6);
    }
  };

  useEffect(() => {
    checkScroll();
    window.addEventListener("resize", checkScroll);
    return () => window.removeEventListener("resize", checkScroll);
  }, [tabs]);

  // Scroll active tab into view cleanly without clipping either edge on narrow screens
  useEffect(() => {
    if (scrollContainerRef.current) {
      const activeEl = scrollContainerRef.current.querySelector(
        `[data-tab-id="${activeTab}"]`
      ) as HTMLElement | null;
      if (activeEl) {
        activeEl.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
      }
      checkScroll();
    }
  }, [activeTab]);

  const handleSelect = (id: T) => {
    triggerHaptic("selection");
    onChange(id);
    setIsModalOpen(false);
    setSearchQuery("");
  };

  const handlePrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (activeIndex > 0) {
      handleSelect(tabs[activeIndex - 1].id);
    }
  };

  const handleNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (activeIndex < tabs.length - 1) {
      handleSelect(tabs[activeIndex + 1].id);
    }
  };

  const filteredTabs = tabs.filter(
    (tab) =>
      tab.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (tab.description && tab.description.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (tab.badge && tab.badge.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  return (
    <div className={`w-full max-w-full min-w-0 space-y-2 font-mono select-none ${className}`}>
      {/*
        SHARED TERMINAL MASTER HEADER CARD
        Cut-corner frame with wrapping mobile title so long labels never clip mid-word at 390px
      */}
      <div className="relative w-full min-w-0 overflow-hidden my-0.5 group/nav-card">
        <div
          onClick={() => {
            triggerHaptic("selection");
            setIsModalOpen(true);
          }}
          className={`sb-terminal-frame sb-terminal-card-interactive ${accentClass} relative z-10 w-full px-3.5 py-2.5 sm:px-4 sm:py-3 cursor-pointer group active:scale-[0.995]`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 relative z-10 min-w-0">
            {/* ACTIVE MODULE TELEMETRY & WRAPPING TITLE */}
            <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
              <div className="w-8 h-8 sm:w-9 sm:h-9 bg-cyan-500/15 border border-cyan-400/50 text-cyan-300 flex items-center justify-center shrink-0 shadow-[0_0_12px_rgba(0,242,255,0.28)] group-hover:border-cyan-300 transition-all">
                {currentTab?.icon || <Layers className="w-4 h-4 text-cyan-300" />}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] font-black uppercase tracking-widest px-2 py-0.5 bg-cyan-950/80 text-cyan-300 border border-cyan-400/50 flex items-center gap-1 font-orbitron">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    SB {String(activeIndex + 1).padStart(2, "0")} / {String(tabs.length).padStart(2, "0")}
                  </span>

                  {currentTab?.badge ? (
                    <span className="text-[9px] px-2 py-0.5 font-black tracking-wide bg-cyan-400/20 text-cyan-300 border border-cyan-400/50">
                      ★ {currentTab.badge}
                    </span>
                  ) : (
                    <span className="text-[9px] px-2 py-0.5 font-black tracking-wide bg-emerald-400/20 text-emerald-300 border border-emerald-400/50">
                      ⚡ LIVE
                    </span>
                  )}
                </div>

                <div className="text-xs sm:text-sm font-black text-white group-hover:text-cyan-200 transition-colors flex items-start sm:items-center gap-1.5 mt-1 min-w-0">
                  <span className="font-display tracking-wide whitespace-normal break-words leading-snug">
                    {currentTab?.label}
                  </span>
                  <ChevronDown className="w-3.5 h-3.5 text-cyan-400 group-hover:translate-y-0.5 transition-transform shrink-0 mt-0.5 sm:mt-0" />
                </div>
              </div>
            </div>

            {/* STEPPER & DIRECTORY BUTTONS */}
            <div className="flex items-center justify-end gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
              <button
                onClick={handlePrev}
                disabled={activeIndex <= 0}
                aria-label="Previous Module"
                title="Previous Module"
                className={`w-8 h-8 border flex items-center justify-center transition-all ${
                  activeIndex <= 0
                    ? "opacity-20 border-white/5 text-neutral-600 cursor-not-allowed"
                    : "bg-neutral-900/90 border-cyan-400/40 text-cyan-300 hover:border-cyan-300 hover:bg-cyan-500/20 active:scale-90 cursor-pointer shadow-[0_0_8px_rgba(0,242,255,0.2)]"
                }`}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <button
                onClick={handleNext}
                disabled={activeIndex >= tabs.length - 1}
                aria-label="Next Module"
                title="Next Module"
                className={`w-8 h-8 border flex items-center justify-center transition-all ${
                  activeIndex >= tabs.length - 1
                    ? "opacity-20 border-white/5 text-neutral-600 cursor-not-allowed"
                    : "bg-neutral-900/90 border-cyan-400/40 text-cyan-300 hover:border-cyan-300 hover:bg-cyan-500/20 active:scale-90 cursor-pointer shadow-[0_0_8px_rgba(0,242,255,0.2)]"
                }`}
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              <button
                onClick={() => {
                  triggerHaptic("selection");
                  setIsModalOpen(true);
                }}
                className="px-3 py-1.5 bg-cyan-950/80 hover:bg-cyan-900/90 border border-cyan-400/60 text-cyan-200 font-black text-[10px] uppercase tracking-wider flex items-center gap-1.5 shadow-[0_0_12px_rgba(0,242,255,0.25)] active:scale-95 transition-all cursor-pointer font-orbitron"
              >
                <Grid className="w-3.5 h-3.5 text-cyan-400" />
                <span>GRID</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/*
        HORIZONTAL SUBTAB TRACK — tabs scale & wrap cleanly on 390px without dual-edge clipping
      */}
      <div className="relative group w-full min-w-0">
        {/* Left Scroll Gradient Cue */}
        {canScrollLeft && (
          <div className="absolute left-0 top-0 bottom-0 w-5 sm:w-10 bg-gradient-to-r from-[#030914] via-[#030914]/85 to-transparent z-20 pointer-events-none flex items-center pl-0.5 sm:pl-1">
            <ChevronLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-cyan-400 animate-pulse" />
          </div>
        )}

        {/* Right Scroll Gradient Cue */}
        {canScrollRight && (
          <div className="absolute right-0 top-0 bottom-0 w-5 sm:w-10 bg-gradient-to-l from-[#030914] via-[#030914]/85 to-transparent z-20 pointer-events-none flex items-center justify-end pr-0.5 sm:pr-1">
            <ChevronRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-cyan-400 animate-pulse" />
          </div>
        )}

        <div
          ref={scrollContainerRef}
          onScroll={checkScroll}
          className="flex items-stretch sm:items-center gap-2 overflow-x-auto no-scrollbar py-1 scroll-smooth"
        >
          {tabs.map((tab) => {
            const isSelected = tab.id === activeTab;
            return (
              <button
                key={tab.id}
                data-tab-id={tab.id}
                onClick={() => handleSelect(tab.id)}
                className={`sb-terminal-card sb-terminal-card-interactive ${accentClass} px-2.5 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-xs font-bold active:scale-95 cursor-pointer shrink-0 flex items-center gap-1.5 relative max-w-[calc(100vw-2.5rem)] sm:max-w-none text-left ${
                  isSelected
                    ? "text-white !border-[rgba(var(--sb-frame-rgb),0.88)] font-orbitron"
                    : "text-neutral-300 hover:text-white"
                }`}
              >
                {tab.icon && <span className="shrink-0">{tab.icon}</span>}
                <span className="whitespace-normal sm:whitespace-nowrap break-words leading-snug font-medium tracking-wide">
                  {tab.label}
                </span>
                {tab.badge && (
                  <span
                    className={`text-[9px] px-1.5 py-0.5 font-black tracking-tight shrink-0 ${
                      isSelected
                        ? "bg-cyan-400/30 text-cyan-300 border border-cyan-400/60"
                        : "bg-cyan-400/15 text-cyan-300/80 border border-cyan-400/30"
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/*
        CYBERDECK DIRECTORY MODAL
      */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 px-4 bg-[#030f18]/85 backdrop-blur-md animate-in fade-in duration-150">
          <div
            className={`sb-terminal-frame ${accentClass} relative w-full max-w-2xl overflow-hidden font-mono text-neutral-100`}
          >
            {/* Top Search Input */}
            <div className="relative flex items-center px-4 py-3.5 border-b border-cyan-500/30 bg-[#030f18]/78">
              <Search className="w-5 h-5 text-cyan-400 shrink-0 mr-3" />
              <input
                autoFocus
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSelectedIndex(0);
                }}
                placeholder="Search modules (Formation, Credit, Real Estate, Robotics...)"
                className="w-full bg-transparent text-sm sm:text-base text-cyan-100 placeholder-cyan-500/60 focus:outline-none font-mono"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery("")}
                  className="p-1 hover:bg-cyan-900/30 text-cyan-400 mr-2"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              <button
                onClick={() => {
                  triggerHaptic("selection");
                  setIsModalOpen(false);
                }}
                className="p-1 hover:bg-red-950/40 text-neutral-400 hover:text-red-400"
              >
                <span className="text-xs font-bold border border-neutral-700 px-1.5 py-0.5 text-neutral-300">
                  ESC
                </span>
              </button>
            </div>

            {/* Results List */}
            <div className="max-h-[380px] overflow-y-auto p-2 space-y-1 divide-y divide-cyan-950/40 custom-scrollbar">
              {filteredTabs.length === 0 ? (
                <div className="p-8 text-center space-y-2">
                  <Search className="w-8 h-8 text-neutral-600 mx-auto animate-pulse" />
                  <p className="text-sm text-neutral-400">No matching subsystem found for "{searchQuery}"</p>
                  <p className="text-xs text-cyan-500/60">
                    Try searching for keywords like Tools, Simulator, Analysis, or Hub.
                  </p>
                </div>
              ) : (
                filteredTabs.map((tab, index) => {
                  const isSelected = tab.id === activeTab;
                  return (
                    <div
                      key={tab.id}
                      onClick={() => handleSelect(tab.id)}
                      onMouseEnter={() => setSelectedIndex(index)}
                      className={`flex items-center justify-between gap-2 p-3 cursor-pointer transition-all ${
                        isSelected
                          ? "bg-cyan-950/70 border border-cyan-400/80 shadow-lg shadow-cyan-950/50"
                          : "hover:bg-cyan-950/30 border border-transparent"
                      }`}
                    >
                      <div className="flex items-start sm:items-center gap-3 min-w-0 pr-2 flex-1">
                        <div className="p-2 bg-[#030f18]/78 border border-cyan-500/40 shrink-0 text-cyan-300">
                          {tab.icon || <Layers className="w-4 h-4 text-cyan-400" />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-bold text-white flex flex-wrap items-center gap-2">
                            <span className="font-orbitron whitespace-normal break-words leading-snug">
                              {tab.label}
                            </span>
                            {tab.badge && (
                              <span className="text-[9px] font-mono px-1.5 py-0.5 border uppercase tracking-wider bg-cyan-500/20 text-cyan-300 border-cyan-500/40 shrink-0">
                                {tab.badge}
                              </span>
                            )}
                          </div>
                          {tab.description && (
                            <p className="text-xs text-neutral-400 whitespace-normal break-words mt-0.5">
                              {tab.description}
                            </p>
                          )}
                        </div>
                      </div>

                      <ArrowRight
                        className={`w-4 h-4 shrink-0 transition-transform ${
                          isSelected ? "text-cyan-400 translate-x-1" : "text-neutral-600"
                        }`}
                      />
                    </div>
                  );
                })
              )}
            </div>

            {/* Bottom Hotkey Help Footer */}
            <div className="px-4 py-2.5 bg-[#030f18]/85 border-t border-cyan-500/30 flex items-center justify-between gap-2 text-[10px] text-cyan-400/80 font-mono flex-wrap">
              <div className="flex items-center gap-3">
                <span>
                  <kbd className="bg-cyan-950 border border-cyan-800 px-1 py-0.5 text-cyan-300">
                    ↑↓
                  </kbd>{" "}
                  Navigate
                </span>
                <span>
                  <kbd className="bg-cyan-950 border border-cyan-800 px-1 py-0.5 text-cyan-300">
                    ↵
                  </kbd>{" "}
                  Select
                </span>
                <span>
                  <kbd className="bg-cyan-950 border border-cyan-800 px-1 py-0.5 text-cyan-300">
                    ESC
                  </kbd>{" "}
                  Close
                </span>
              </div>
              <div className="flex items-center gap-1 text-emerald-400">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                <span>STOCK BLOC TERMINAL</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
