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
} from "lucide-react";
import { triggerHaptic } from "../utils/haptics";
import { LiquidGlassSurface, LiquidGlassAccent } from "./ui/LiquidGlassSurface";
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
  magmaMode?: "standard" | "surge" | "slow" | "off";
}

interface SheetItem {
  tab?: ViewTab;
  href?: string;
  icon: React.ElementType;
  title: string;
  desc: string;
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

  const isHomeActive = !isTerminalOpen && activeTab === "what_changed";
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
      ...LABS_TABS,
    ].includes(activeTab);

  const dockItems: Array<{
    id: string;
    label: string;
    icon: React.ElementType;
    isActive: boolean;
    href?: string;
    external?: boolean;
    tab?: ViewTab;
    onClick?: () => void;
  }> = [
    {
      id: "what_changed",
      label: "CHANGED",
      icon: Activity,
      isActive: isHomeActive,
      href: "/",
      tab: "what_changed",
    },
    {
      id: "markets",
      label: "MARKETS",
      icon: TrendingUp,
      isActive: isMarketsActive || activeSheet === "markets",
      onClick: () => handleOpenSheet("markets"),
    },
    {
      id: "shop",
      label: "SHOP",
      icon: ShoppingBag,
      isActive: false,
      href: "https://thestockbloc.myshopify.com/collections/all",
      external: true,
    },
    {
      id: "developers",
      label: "DEVS",
      icon: Terminal,
      isActive: isDevelopersActive || activeSheet === "developers",
      onClick: () => handleOpenSheet("developers"),
    },
    {
      id: "more",
      label: "MORE",
      icon: MoreHorizontal,
      isActive: isMoreActive || activeSheet === "more",
      onClick: () => handleOpenSheet("more"),
    },
  ];

  const sheets: Record<"markets" | "developers" | "more", SheetConfig> = {
    markets: {
      id: "markets",
      title: "MARKETS",
      subtitle: "Watchlist, 13F filings, macro & market feed",
      accent: "cyan",
      items: [
        {
          tab: "watchlist",
          icon: TrendingUp,
          title: "Live Watchlist Workstation",
          desc: "Live stock quotes, SB Scores & technical screeners.",
        },
        {
          tab: "intelligence",
          icon: Layers,
          title: "13F Hedge Fund & SEC Intel",
          desc: "Institutional Form 13F filings and SEC disclosures.",
        },
        {
          tab: "macro",
          icon: FileText,
          title: "Macro Economic Briefings",
          desc: "Rates, liquidity curves & macro calendar.",
        },
        {
          tab: "news",
          icon: Radio,
          title: "Live Market News & Video Feed",
          desc: "Financial news and official Stock Bloc videos.",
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
        },
        {
          tab: "developer_docs",
          icon: BookOpen,
          title: "API & SDK Documentation",
          desc: "Endpoints, schemas, and integration guides.",
        },
        {
          tab: "compare",
          icon: BarChart3,
          title: "Compare vs Tavily & Twelve Data",
          desc: "Architecture and x402 pricing comparison.",
        },
      ],
    },
    more: {
      id: "more",
      title: "MORE",
      subtitle: "About Stock Bloc & additional modules",
      accent: "cyan",
      items: [
        {
          tab: "brand",
          icon: Info,
          title: "About",
          desc: "The Stock Bloc Manifesto, pillars, and brand overview.",
        },
        {
          tab: "real_estate",
          icon: Building2,
          title: "Real Estate",
          desc: "Rental cash flow, DSCR underwriting & REITs.",
        },
        {
          tab: "credit",
          icon: ShieldCheck,
          title: "Credit",
          desc: "800+ credit building, FCRA disputes & simulator.",
        },
        {
          tab: "education",
          icon: GraduationCap,
          title: "Education",
          desc: "Start Here: AI Basics, AI Glossary, terminal guide & lectures.",
        },
        {
          tab: "community",
          icon: Users,
          title: "Community",
          desc: "Member theses and discussions.",
        },
        {
          tab: "pricing",
          icon: BookOpen,
          title: "Books & Store",
          desc: "Playbooks, guides, and digital products.",
        },
        {
          tab: "ai_revolution",
          icon: Cpu,
          title: "AI & Tech",
          desc: "AI infrastructure heatmap & enterprise adoption.",
        },
        {
          tab: "war_gov_ufo",
          icon: ShieldAlert,
          title: "Defense & Aerospace",
          desc: "Defense prime contractors & procurement.",
        },
        {
          tab: "bloc",
          icon: Sparkles,
          title: "The Bloc",
          desc: "Weekly plain-language filings breakdowns.",
        },
      ],
    },
  };

  const currentSheet = activeSheet ? sheets[activeSheet] : null;

  return (
    <>
      <nav
        aria-label="Mobile Bottom Navigation"
        className={
          demoted
            ? "sb-fold-bottom-nav fixed bottom-3 left-1/2 -translate-x-1/2 z-[60] w-[94%] max-w-[520px] font-mono select-none md:hidden opacity-95"
            : "sb-fold-bottom-nav fixed bottom-3 left-1/2 -translate-x-1/2 z-[60] w-[94%] max-w-[520px] font-mono select-none md:hidden"
        }
      >
        <div className="xeno-dock-wrap relative">
          <div className="xeno-dock-console border border-[#00f5d4]/35 px-2 py-1.5 grid grid-cols-5 gap-1 relative overflow-hidden">
            {dockItems.map((item) => {
              const Icon = item.icon;
              if (item.href && item.external) {
                return (
                  <a
                    key={item.id}
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => triggerHaptic("selection")}
                    className="sb-fold-dock-btn xeno-clip-sm relative min-h-[48px] py-1.5 px-1 flex flex-col items-center justify-center gap-1 cursor-pointer w-full min-w-0 border border-transparent text-slate-300 hover:text-white hover:bg-[#00f5d4]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f5d4]"
                    title="Stock Bloc Merch Store"
                  >
                    <Icon className="w-4 h-4 shrink-0 text-[#00f5d4]" />
                    <span className="font-tech text-[8.5px] font-bold uppercase tracking-wider whitespace-nowrap leading-none">
                      {item.label}
                    </span>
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
                    onClick={(e) => {
                      if (!isPlainLeftClick(e)) return;
                      e.preventDefault();
                      handleNavigate(targetTab);
                    }}
                    className={`sb-fold-dock-btn xeno-clip-sm relative min-h-[48px] py-1.5 px-1 flex flex-col items-center justify-center gap-1 cursor-pointer w-full min-w-0 border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f5d4] ${
                      item.isActive
                        ? "border-[#00f5d4]/70 text-white bg-[#061c33]/90"
                        : "border-transparent text-slate-300 hover:text-white hover:bg-[#00f5d4]/10"
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        item.isActive ? "text-[#00f5d4]" : "text-cyan-300/80"
                      }`}
                    />
                    <span className="font-tech text-[8.5px] font-bold uppercase tracking-wider whitespace-nowrap leading-none">
                      {item.label}
                    </span>
                  </a>
                );
              }
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.onClick}
                  aria-pressed={item.isActive}
                  className={`sb-fold-dock-btn xeno-clip-sm relative min-h-[48px] py-1.5 px-1 flex flex-col items-center justify-center gap-1 cursor-pointer w-full min-w-0 border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f5d4] ${
                    item.isActive
                      ? "border-[#00f5d4]/70 text-white bg-[#061c33]/90"
                      : "border-transparent text-slate-300 hover:text-white hover:bg-[#00f5d4]/10"
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      item.isActive ? "text-[#00f5d4]" : "text-cyan-300/80"
                    }`}
                  />
                  <span className="font-tech text-[8.5px] font-bold uppercase tracking-wider whitespace-nowrap leading-none">
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </nav>

      {currentSheet && (
        <div
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-[#01040a]/86 backdrop-blur-lg p-3 sm:p-4 font-mono"
          onClick={() => setActiveSheet(null)}
        >
          <div
            className="w-full max-w-xl z-[75] mb-16 sm:mb-0 xeno-glow-shell"
            onClick={(e) => e.stopPropagation()}
          >
            <LiquidGlassSurface
              accent={currentSheet.accent}
              variant="modal"
              shape="chamfered-lg"
              reticles={true}
              className="p-5"
            >
              <div className="flex items-center justify-between gap-3 border-b border-[#00f5d4]/25 pb-3.5 mb-4">
                <div>
                  <h3 className="font-display text-sm font-black uppercase tracking-[0.14em] text-white">
                    {currentSheet.title}
                  </h3>
                  <p className="text-xs text-slate-300 font-sans mt-0.5">
                    {currentSheet.subtitle}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveSheet(null)}
                  aria-label={`Close ${currentSheet.title}`}
                  className="xeno-cmd-btn w-9 h-9 flex items-center justify-center text-cyan-200 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[60vh] overflow-y-auto">
                {currentSheet.items.map((item) => {
                  const Icon = item.icon;
                  if (item.href) {
                    return (
                      <a
                        key={item.title}
                        href={item.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setActiveSheet(null)}
                        className="p-3.5 bg-[#04141d]/90 hover:bg-[#072433] border border-[#00f5d4]/25 hover:border-[#00f5d4]/70 text-left flex items-start gap-3 transition-colors"
                      >
                        <Icon className="w-4 h-4 text-[#00f5d4] shrink-0 mt-0.5" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-sans font-bold text-xs text-white">
                              {item.title}
                            </span>
                            <ExternalLink className="w-3.5 h-3.5 text-[#00f5d4]/75 shrink-0" />
                          </div>
                          <p className="text-[11px] text-slate-400 font-sans mt-0.5">
                            {item.desc}
                          </p>
                        </div>
                      </a>
                    );
                  }
                  const targetTab = item.tab;
                  const internalHref = targetTab ? TAB_TO_ROUTE[targetTab] || "/" : "/";
                  return (
                    <a
                      key={item.title}
                      href={internalHref}
                      aria-current={activeTab === targetTab ? "page" : undefined}
                      onClick={(e) => {
                        if (!isPlainLeftClick(e)) return;
                        e.preventDefault();
                        if (targetTab) handleNavigate(targetTab);
                      }}
                      className={`p-3.5 bg-[#04141d]/90 hover:bg-[#072433] border text-left flex items-start gap-3 transition-colors cursor-pointer ${
                        activeTab === targetTab
                          ? "border-[#00f5d4]/80"
                          : "border-[#00f5d4]/25 hover:border-[#00f5d4]/70"
                      }`}
                    >
                      <Icon className="w-4 h-4 text-[#00f5d4] shrink-0 mt-0.5" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-sans font-bold text-xs text-white">
                            {item.title}
                          </span>
                          <ChevronRight className="w-3.5 h-3.5 text-[#00f5d4]/75 shrink-0" />
                        </div>
                        <p className="text-[11px] text-slate-400 font-sans mt-0.5">
                          {item.desc}
                        </p>
                      </div>
                    </a>
                  );
                })}
              </div>

              {currentSheet.id === "more" && (
                <div className="mt-3 pt-3 border-t border-[#00f5d4]/20">
                  <a
                    href="/labs"
                    onClick={(e) => {
                      if (!isPlainLeftClick(e)) return;
                      e.preventDefault();
                      handleNavigate("labs");
                    }}
                    className={`p-3 bg-[#04141d]/70 hover:bg-[#072433] border text-left flex items-start gap-3 transition-colors ${
                      LABS_TABS.includes(activeTab)
                        ? "border-[#00f5d4]/70"
                        : "border-[#00f5d4]/20 hover:border-[#00f5d4]/50"
                    }`}
                  >
                    <FlaskConical className="w-4 h-4 text-cyan-400/80 shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-sans font-bold text-xs text-slate-200">
                          Labs
                        </span>
                        <ChevronRight className="w-3.5 h-3.5 text-[#00f5d4]/70 shrink-0" />
                      </div>
                      <p className="text-[11px] text-slate-400 font-sans mt-0.5 leading-snug">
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
