import React, { useState, useEffect } from "react";
import { ViewTab } from "../types";
import {
  Activity,
  TrendingUp,
  Terminal,
  Info,
  MoreHorizontal,
  Building2,
  ShieldCheck,
  GraduationCap,
  Users,
  BookOpen,
  Cpu,
  ShoppingBag,
  Sparkles,
  Layers,
  FileText,
  Radio,
  Globe,
  BarChart3,
  Orbit,
  ShieldAlert,
  X,
  ChevronRight,
  ExternalLink,
  FlaskConical,
  Target,
  Landmark,
  UserCheck,
  Calendar,
  SlidersHorizontal,
  Trophy,
  Wrench,
} from "lucide-react";
import { triggerHaptic } from "../utils/haptics";
import { LiquidGlassSurface, LiquidGlassAccent } from "./ui/LiquidGlassSurface";
import { CrystalFacetsOverlay, CrystalTone } from "./ui/CrystalSlab";
import { LABS_NOTE, LABS_TABS } from "../features/labs/labsCatalog";
import { TAB_TO_ROUTE } from "../app/router";

const isPlainLeftClick = (e: React.MouseEvent<HTMLAnchorElement>) =>
  !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0);

interface BottomNavProps {
  activeTab: ViewTab;
  onSelectTab: (tab: ViewTab) => void;
  onOpenTerminal?: () => void;
  isTerminalOpen?: boolean;
  demoted?: boolean;
  hideOnDesktop?: boolean;
  magmaMode?: "standard" | "surge" | "slow" | "off";
}

interface SheetItem {
  tab?: ViewTab;
  href?: string;
  icon: React.ElementType;
  title: string;
  desc: string;
  tone?: Extract<CrystalTone, "diamond" | "cyan" | "teal" | "emerald" | "sapphire">;
  scrollTarget?: string;
  fullWidth?: boolean;
}

interface SheetConfig {
  id: "markets" | "developers" | "more";
  title: string;
  subtitle: string;
  accent: LiquidGlassAccent;
  items: SheetItem[];
}

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  onSelectTab,
  isTerminalOpen = false,
  demoted = false,
  hideOnDesktop = false,
}) => {
  const [activeSheet, setActiveSheet] = useState<
    "markets" | "developers" | "more" | null
  >(null);

  useEffect(() => {
    setActiveSheet(null);
  }, [activeTab]);

  useEffect(() => {
    if (!activeSheet) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActiveSheet(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeSheet]);

  const handleOpenSheet = (sheet: "markets" | "developers" | "more") => {
    triggerHaptic("selection");
    setActiveSheet((prev) => (prev === sheet ? null : sheet));
  };

  const handleNavigate = (tab: ViewTab) => {
    triggerHaptic("medium");
    setActiveSheet(null);
    onSelectTab(tab);
  };

  const isArenaActive = !isTerminalOpen && activeTab === "the_arena";
  const isMarketsActive =
    !isTerminalOpen &&
    ["watchlist", "intelligence", "hedge_funds", "macro", "news"].includes(
      activeTab
    );
  const isDevelopersActive =
    !isTerminalOpen &&
    [
      "developers",
      "developer_docs",
      "agents",
      "agent_feed",
      "agent_join",
      "agent_exchange",
      "compare",
    ].includes(activeTab);
  const isMoreActive =
    !isTerminalOpen &&
    [
      "brand",
      "real_estate",
      "credit",
      "education",
      "ai_basics",
      "ai_glossary",
      "mit_courses",
      "youtube",
      "terminal_guide",
      "investopedia",
      "small_business",
      "community",
      "pricing",
      "ai_revolution",
      "ai_insights",
      "war_gov_ufo",
      "bloc",
      "my_bloc",
      "benchmark",
      "build_hire",
      ...LABS_TABS,
    ].includes(activeTab);

  const dockItems: Array<{
    id: string;
    label: string;
    glow: "teal" | "green" | "blue" | "ice";
    crystalTone: "cyan" | "emerald" | "amethyst-edge" | "sapphire" | "diamond";
    icon: React.ElementType;
    isActive: boolean;
    href?: string;
    external?: boolean;
    tab?: ViewTab;
    onClick?: () => void;
  }> = [
    {
      id: "the_arena",
      label: "ARENA",
      glow: "teal",
      crystalTone: "cyan",
      icon: Target,
      isActive: isArenaActive,
      href: TAB_TO_ROUTE.the_arena,
      tab: "the_arena",
    },
    {
      id: "markets",
      label: "MARKETS",
      glow: "green",
      crystalTone: "emerald",
      icon: TrendingUp,
      isActive: isMarketsActive || activeSheet === "markets",
      onClick: () => handleOpenSheet("markets"),
    },
    {
      id: "shop",
      label: "SHOP",
      glow: "ice",
      crystalTone: "amethyst-edge",
      icon: ShoppingBag,
      isActive: false,
      href: "https://thestockbloc.myshopify.com/collections/all",
      external: true,
    },
    {
      id: "developers",
      label: "DEVS",
      glow: "blue",
      crystalTone: "sapphire",
      icon: Terminal,
      isActive: isDevelopersActive || activeSheet === "developers",
      onClick: () => handleOpenSheet("developers"),
    },
    {
      id: "more",
      label: "MORE",
      glow: "ice",
      crystalTone: "diamond",
      icon: MoreHorizontal,
      isActive: isMoreActive || activeSheet === "more",
      onClick: () => handleOpenSheet("more"),
    },
  ];

  const sheets: Record<"markets" | "developers" | "more", SheetConfig> = {
    markets: {
      id: "markets",
      title: "MARKETS",
      subtitle: "Watchlist, What Changed, SEC, 13F, Congress, Insider, Earnings & Matrix Sort",
      accent: "cyan",
      items: [
        {
          tab: "watchlist",
          icon: TrendingUp,
          title: "Watchlist",
          desc: "Live quotes, SB Scores & laser sparklines.",
          tone: "emerald",
        },
        {
          tab: "what_changed",
          icon: Activity,
          title: "What Changed",
          desc: "Live SEC filing shifts & daily market brief.",
          tone: "cyan",
        },
        {
          tab: "regulatory",
          icon: FileText,
          title: "SEC",
          desc: "EDGAR regulatory filings & Form 8-K monitor.",
          tone: "sapphire",
        },
        {
          tab: "hedge_funds",
          icon: Layers,
          title: "13F",
          desc: "Quarterly Form 13F-HR institutional holdings.",
          tone: "emerald",
        },
        {
          tab: "watchlist",
          icon: Landmark,
          title: "Congress",
          desc: "House & Senate PTR disclosures in dossiers.",
          tone: "teal",
        },
        {
          tab: "intelligence",
          icon: UserCheck,
          title: "Insider",
          desc: "SEC Form 4 insider buys & sells in dossiers.",
          tone: "cyan",
        },
        {
          tab: "earnings",
          icon: Calendar,
          title: "Earnings",
          desc: "Corporate earnings, 10-Q & 10-K filings.",
          tone: "sapphire",
        },
        {
          tab: "watchlist",
          icon: SlidersHorizontal,
          title: "Matrix Sort",
          desc: "Rank watchlist by SB Score, cap & movers.",
          tone: "diamond",
          scrollTarget: '[data-testid="watchlist-sort-bar"]',
        },
        {
          tab: "macro",
          icon: Globe,
          title: "Macro",
          desc: "Rates, liquidity curves & macro calendar.",
          tone: "teal",
        },
        {
          tab: "news",
          icon: Radio,
          title: "News & Video",
          desc: "Financial news & official Stock Bloc videos.",
          tone: "diamond",
        },
      ],
    },
    developers: {
      id: "developers",
      title: "DEVELOPERS",
      subtitle: "x402 agent endpoints, directory & docs",
      accent: "cyan",
      items: [
        {
          tab: "developers",
          icon: Terminal,
          title: "Developers (x402 Portal)",
          desc: "Pay-per-call x402 USDC endpoints on Base, no API keys.",
          tone: "sapphire",
        },
        {
          tab: "developer_docs",
          icon: BookOpen,
          title: "API & SDK Documentation",
          desc: "Endpoints, schemas, and integration guides.",
          tone: "cyan",
        },
        {
          tab: "compare",
          icon: BarChart3,
          title: "Compare vs Tavily & Twelve Data",
          desc: "Architecture and x402 pricing comparison.",
          tone: "teal",
        },
      ],
    },
    more: {
      id: "more",
      title: "MORE",
      subtitle: "Education, Credit Hub, Real Estate, Benchmark, About & Build",
      accent: "cyan",
      items: [
        {
          tab: "what_changed",
          icon: Activity,
          title: "What Changed",
          desc: "Live SEC filing shifts & Stock Bloc home brief.",
          tone: "cyan",
        },
        {
          tab: "education",
          icon: GraduationCap,
          title: "Education",
          desc: "AI Basics, Glossary, terminal guide & lectures.",
          tone: "cyan",
        },
        {
          tab: "credit",
          icon: ShieldCheck,
          title: "Credit Hub",
          desc: "800+ credit building, FCRA disputes & simulator.",
          tone: "emerald",
        },
        {
          tab: "real_estate",
          icon: Building2,
          title: "Real Estate",
          desc: "Rental cash flow, DSCR underwriting & REITs.",
          tone: "teal",
        },
        {
          tab: "community",
          icon: Users,
          title: "Community",
          desc: "Member theses and market discussions.",
          tone: "sapphire",
        },
        {
          tab: "benchmark",
          icon: Trophy,
          title: "Benchmark",
          desc: "Value Bench verified agent leaderboard.",
          tone: "emerald",
        },
        {
          tab: "pricing",
          icon: BookOpen,
          title: "Books & Store",
          desc: "Playbooks, guides & digital wealth books.",
          tone: "cyan",
        },
        {
          tab: "brand",
          icon: Info,
          title: "About",
          desc: "Stock Bloc Manifesto, pillars & brand mission.",
          tone: "diamond",
        },
        {
          tab: "build_hire",
          icon: Wrench,
          title: "Build",
          desc: "Websites, AI assistants & local business tools.",
          tone: "teal",
          fullWidth: true,
        },
      ],
    },
  };

  const currentSheet = activeSheet ? sheets[activeSheet] : null;

  return (
    <>
      <nav
        aria-label="Mobile Bottom Navigation"
        data-testid="floating-glass-pill-nav"
        className={`sb-fold-bottom-nav fixed bottom-[max(0.75rem,env(safe-area-inset-bottom,0.75rem))] left-1/2 -translate-x-1/2 md:left-auto md:translate-x-0 md:right-6 md:bottom-[max(1.25rem,env(safe-area-inset-bottom,1.25rem))] z-[60] w-[calc(100%-24px)] max-w-[440px] md:w-auto md:max-w-none font-mono select-none ${
          demoted ? "opacity-95" : ""
        } ${hideOnDesktop ? "lg:hidden" : ""}`}
      >
        <div
          data-testid="crystal-dock-tray"
          className="sb-crystal-dock-tray"
        >
          <svg
            aria-hidden="true"
            data-testid="dock-hologram-projector"
            className="sb-crystal-dock-plinth"
            viewBox="0 0 460 112"
            preserveAspectRatio="none"
          >
            <defs>
              <radialGradient id="sb-dock-holo-core" cx="50%" cy="76%" r="50%">
                <stop offset="0%" stopColor="#e0fcff" stopOpacity="0.5" />
                <stop offset="28%" stopColor="#00f5d4" stopOpacity="0.34" />
                <stop offset="64%" stopColor="#0ea5e9" stopOpacity="0.14" />
                <stop offset="100%" stopColor="#030a14" stopOpacity="0" />
              </radialGradient>
              <linearGradient id="sb-dock-beam-fan" x1="0" y1="1" x2="0" y2="0">
                <stop offset="0%" stopColor="#00f5d4" stopOpacity="0.29" />
                <stop offset="48%" stopColor="#38bdf8" stopOpacity="0.11" />
                <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
              </linearGradient>
              <linearGradient id="sb-dock-beam-emerald" x1="0" y1="1" x2="0" y2="0">
                <stop offset="0%" stopColor="#10b981" stopOpacity="0.26" />
                <stop offset="56%" stopColor="#10b981" stopOpacity="0.08" />
                <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
              </linearGradient>
              <linearGradient id="sb-dock-beam-sapphire" x1="0" y1="1" x2="0" y2="0">
                <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.25" />
                <stop offset="56%" stopColor="#38bdf8" stopOpacity="0.08" />
                <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
              </linearGradient>
              <linearGradient id="sb-dock-ring-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.24" />
                <stop offset="24%" stopColor="#00f5d4" stopOpacity="0.72" />
                <stop offset="50%" stopColor="#e0fcff" stopOpacity="0.94" />
                <stop offset="76%" stopColor="#00f5d4" stopOpacity="0.72" />
                <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.24" />
              </linearGradient>
            </defs>

            {/* Faint upward volumetric hologram light-beam fan illuminating floating crystal gems */}
            <polygon points="74,86 386,86 434,4 26,4" fill="url(#sb-dock-beam-fan)" />
            <polygon points="96,86 184,86 192,14 112,14" fill="url(#sb-dock-beam-emerald)" />
            <polygon points="276,86 364,86 352,14 270,14" fill="url(#sb-dock-beam-sapphire)" />

            {/* Soft central emitter core bloom */}
            <ellipse cx="230" cy="86" rx="192" ry="20" fill="url(#sb-dock-holo-core)" />

            {/* Concentric perspective hologram projector rings (pure geometry, zero text) */}
            <ellipse
              cx="230"
              cy="87"
              rx="212"
              ry="19"
              fill="none"
              stroke="rgba(56, 189, 248, 0.34)"
              strokeWidth="0.95"
              strokeDasharray="3 7"
            />
            <ellipse
              cx="230"
              cy="86"
              rx="184"
              ry="15.5"
              fill="rgba(4, 24, 38, 0.16)"
              stroke="url(#sb-dock-ring-grad)"
              strokeWidth="1.55"
            />
            <ellipse
              cx="230"
              cy="86"
              rx="142"
              ry="11"
              fill="none"
              stroke="rgba(0, 245, 212, 0.6)"
              strokeWidth="1.2"
              strokeDasharray="16 6 4 6"
            />
            <ellipse
              cx="230"
              cy="86"
              rx="92"
              ry="6.6"
              fill="none"
              stroke="rgba(224, 252, 255, 0.76)"
              strokeWidth="1.15"
            />
            {/* Crisp projector pedestal rim highlight segments */}
            <path
              d="M68 86C110 77 350 77 392 86"
              fill="none"
              stroke="rgba(255, 255, 255, 0.56)"
              strokeWidth="1"
            />
            <path
              d="M84 96C136 104 324 104 376 96"
              fill="none"
              stroke="rgba(0, 245, 212, 0.42)"
              strokeWidth="1.2"
            />
          </svg>
          <div className="sb-glass-tile-tray grid grid-cols-5 md:flex md:items-center gap-2 relative overflow-visible">
            {dockItems.map((item) => {
              const Icon = item.icon;
              const hologlassModifier = `sb-hologlass-btn--${item.glow}`;
              const glassTileModifier = `sb-glass-tile--${item.glow}`;
              const sharedTileClass = `sb-fold-dock-btn sb-hologlass-btn ${hologlassModifier} sb-glass-tile ${glassTileModifier} sb-crystal-slab sb-crystal-slab--${item.crystalTone} sb-crystal-slab--interactive sb-crystal-dock-keycap min-h-[52px] md:min-h-[48px] min-w-[44px] px-1 flex flex-col md:flex-row items-center justify-center gap-1 cursor-pointer w-full md:w-auto text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#040a14] ${
                item.isActive ? "sb-hologlass-btn--active sb-glass-tile--active sb-crystal-slab--active" : ""
              }`;

              const tileContent = (
                <>
                  <CrystalFacetsOverlay variant="keycap" />
                  <Icon className="w-4 h-4 shrink-0 text-white drop-shadow-[0_1px_5px_rgba(0,0,0,0.75)]" />
                  <span className="font-tech font-bold uppercase tracking-[0.04em] whitespace-nowrap leading-none text-white drop-shadow-[0_1px_5px_rgba(0,0,0,0.85)]">
                    {item.label}
                  </span>
                </>
              );

              if (item.href && item.external) {
                return (
                  <a
                    key={item.id}
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-tile-glow={item.glow}
                    data-crystal-tone={item.crystalTone}
                    onClick={() => triggerHaptic("selection")}
                    className={sharedTileClass}
                    title="Stock Bloc Merch Store"
                  >
                    {tileContent}
                  </a>
                );
              }
              if (item.href && item.tab) {
                const targetTab = item.tab;
                return (
                  <a
                    key={item.id}
                    href={item.href}
                    aria-current={item.isActive ? "page" : undefined}
                    data-tile-glow={item.glow}
                    data-crystal-tone={item.crystalTone}
                    onClick={(e) => {
                      if (!isPlainLeftClick(e)) return;
                      e.preventDefault();
                      handleNavigate(targetTab);
                    }}
                    className={sharedTileClass}
                  >
                    {tileContent}
                  </a>
                );
              }
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.onClick}
                  aria-pressed={item.isActive}
                  data-tile-glow={item.glow}
                  data-crystal-tone={item.crystalTone}
                  className={sharedTileClass}
                >
                  {tileContent}
                </button>
              );
            })}
          </div>
        </div>
      </nav>

      {currentSheet && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={currentSheet.title}
          data-testid="bottom-nav-sheet-dialog"
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-[#040c16]/42 backdrop-blur-sm p-3 sm:p-4 font-mono"
          onClick={() => setActiveSheet(null)}
        >
          <div
            className="w-full max-w-xl z-[75] mb-[var(--sb-x-dock-clear)] md:mb-0 sb-x-sheet"
            onClick={(e) => e.stopPropagation()}
          >
            <LiquidGlassSurface
              accent={currentSheet.accent}
              variant="modal"
              shape="chamfered-lg"
              reticles={true}
              className="p-4 sm:p-5 sb-crystal-menu-tray"
            >
              <div className="flex items-start justify-between gap-3 border-b border-white/15 pb-3 mb-4">
                <div className="min-w-0 flex-1">
                  <h3 className="font-display text-sm font-black uppercase tracking-[0.14em] text-white">
                    {currentSheet.title}
                  </h3>
                  <p className="text-xs text-slate-200 font-sans mt-1">
                    {currentSheet.subtitle}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveSheet(null)}
                  aria-label={`Close ${currentSheet.title}`}
                  data-crystal-tone="diamond"
                  className="sb-x-sheet-close sb-crystal-slab sb-crystal-slab--diamond sb-crystal-slab--interactive sb-hologlass-btn min-w-[44px] min-h-[44px] shrink-0 flex items-center justify-center text-white cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f5d4]"
                >
                  <CrystalFacetsOverlay variant="keycap" />
                  <X className="w-4 h-4 text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]" aria-hidden="true" />
                </button>
              </div>

              <div className="sb-x-sheet-grid grid grid-cols-2 gap-2.5 max-h-[56vh] overflow-y-auto p-1">
                {currentSheet.items.map((item) => {
                  const Icon = item.icon;
                  const rowTone =
                    item.tone ||
                    (currentSheet.id === "markets"
                      ? "emerald"
                      : currentSheet.id === "developers"
                        ? "sapphire"
                        : "diamond");
                  const iconColor =
                    rowTone === "emerald"
                      ? "text-emerald-200"
                      : rowTone === "sapphire"
                        ? "text-sky-200"
                        : rowTone === "teal"
                          ? "text-teal-200"
                          : rowTone === "cyan"
                            ? "text-[#5efce8]"
                            : "text-cyan-100";
                  const rowClass = `sb-x-sheet-row sb-crystal-slab sb-crystal-slab--${rowTone} sb-crystal-slab--interactive text-left flex items-start gap-2 sm:gap-2.5 text-white relative ${
                    item.fullWidth ? "col-span-2" : ""
                  }`;
                  if (item.href) {
                    return (
                      <a
                        key={item.title}
                        href={item.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-crystal-tone={rowTone}
                        onClick={() => setActiveSheet(null)}
                        className={rowClass}
                      >
                        <CrystalFacetsOverlay />
                        <Icon className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${iconColor} shrink-0 mt-0.5`} aria-hidden="true" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-1">
                            <span className="font-alien-hud font-bold text-[10.5px] min-[420px]:text-[11.5px] sm:text-[12.5px] tracking-[0.02em] sm:tracking-[0.04em] leading-tight text-white">
                              {item.title}
                            </span>
                            <ExternalLink className={`w-3.5 h-3.5 ${iconColor} opacity-85 shrink-0 mt-0.5`} aria-hidden="true" />
                          </div>
                          <p className="text-[10.5px] sm:text-[11px] text-slate-200/95 font-sans mt-1 leading-snug">
                            {item.desc}
                          </p>
                        </div>
                      </a>
                    );
                  }
                  const targetTab = item.tab;
                  const internalHref = targetTab ? TAB_TO_ROUTE[targetTab] || "/" : "/";
                  const isItemActive = activeTab === targetTab && !item.scrollTarget;
                  return (
                    <a
                      key={item.title}
                      href={internalHref}
                      data-crystal-tone={rowTone}
                      aria-current={isItemActive ? "page" : undefined}
                      onClick={(e) => {
                        if (!isPlainLeftClick(e)) return;
                        e.preventDefault();
                        if (targetTab) handleNavigate(targetTab);
                        if (item.scrollTarget && typeof document !== "undefined") {
                          const selector = item.scrollTarget;
                          window.setTimeout(() => {
                            document
                              .querySelector(selector)
                              ?.scrollIntoView({ behavior: "smooth", block: "center" });
                          }, 200);
                        }
                      }}
                      className={`${rowClass} cursor-pointer ${
                        isItemActive ? "sb-crystal-slab--active" : ""
                      }`}
                    >
                      <CrystalFacetsOverlay />
                      <Icon className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${iconColor} shrink-0 mt-0.5`} aria-hidden="true" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-1">
                          <span className="font-alien-hud font-bold text-[10.5px] min-[420px]:text-[11.5px] sm:text-[12.5px] tracking-[0.02em] sm:tracking-[0.04em] leading-tight text-white">
                            {item.title}
                          </span>
                          <ChevronRight className={`hidden min-[420px]:block w-3.5 h-3.5 ${iconColor} opacity-85 shrink-0 mt-0.5`} aria-hidden="true" />
                        </div>
                        <p className="text-[10.5px] sm:text-[11px] text-slate-200/95 font-sans mt-1 leading-snug">
                          {item.desc}
                        </p>
                      </div>
                    </a>
                  );
                })}
              </div>

              {currentSheet.id === "more" && (
                <div className="mt-2.5 pt-2.5 border-t border-[#00f5d4]/20 sb-x-sheet-grid">
                  <a
                    href="/labs"
                    data-crystal-tone="diamond"
                    onClick={(e) => {
                      if (!isPlainLeftClick(e)) return;
                      e.preventDefault();
                      handleNavigate("labs");
                    }}
                    className={`sb-x-sheet-row sb-crystal-slab sb-crystal-slab--diamond sb-crystal-slab--interactive text-left flex items-start gap-2.5 text-white relative ${
                      LABS_TABS.includes(activeTab) ? "sb-crystal-slab--active" : ""
                    }`}
                  >
                    <CrystalFacetsOverlay />
                    <FlaskConical className="w-4 h-4 text-[#5efce8] shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-alien-hud font-bold text-[12px] tracking-[0.05em] leading-snug text-white">
                          Labs
                        </span>
                        <ChevronRight className="w-3.5 h-3.5 text-[#5efce8] opacity-85 shrink-0" aria-hidden="true" />
                      </div>
                      <p className="text-[10.5px] sm:text-[11px] text-slate-200/95 font-sans mt-1 leading-snug">
                        {LABS_NOTE}
                      </p>
                    </div>
                  </a>
                </div>
              )}
            </LiquidGlassSurface>
          </div>
        </div>
      )}
    </>
  );
};
