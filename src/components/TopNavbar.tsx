import React, { useState, useEffect, useRef } from "react";
import { ViewTab } from "../types";
import {
  TrendingUp,
  Cpu,
  Building2,
  ShieldCheck,
  GraduationCap,
  ChevronDown,
  Terminal,
  BookOpen,
  Layers,
  Orbit,
  ShieldAlert,
  Sparkles,
  Briefcase,
  Radio,
  FileText,
  Youtube,
  Globe,
  BarChart3,
  Users,
  ShoppingBag,
  ChevronRight,
  Activity,
  Info,
  MoreHorizontal,
  UserCheck,
  FlaskConical,
  Target,
} from "lucide-react";
import { triggerHaptic } from "../utils/haptics";
import { LABS_NOTE, LABS_TABS } from "../features/labs/labsCatalog";
import { TAB_TO_ROUTE } from "../app/router";

const isPlainLeftClick = (e: React.MouseEvent<HTMLAnchorElement>) =>
  !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0);

interface TopNavbarProps {
  activeTab: ViewTab;
  onSelectTab: (tab: ViewTab) => void;
  onOpenTerminal?: () => void;
  onOpenMissionHub?: () => void;
}

interface MenuItem {
  id: ViewTab;
  label: string;
  icon: React.ElementType;
  group?: string;
}

export const TopNavbar: React.FC<TopNavbarProps> = ({
  activeTab,
  onSelectTab,
}) => {
  const [activeDropdown, setActiveDropdown] = useState<string | null>(null);
  const navRef = useRef<HTMLElement>(null);
  const hoverOpenedRef = useRef<{ key: string; at: number } | null>(null);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setActiveDropdown(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActiveDropdown(null);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const marketsMenu: MenuItem[] = [
    { id: "watchlist", label: "Live Watchlist Workstation", icon: TrendingUp },
    { id: "intelligence", label: "13F Hedge Fund & SEC Intel", icon: Layers },
    { id: "macro", label: "Macro Economic Briefings", icon: FileText },
    { id: "news", label: "Live Market News & Video Feed", icon: Radio },
  ];

  const developersMenu: MenuItem[] = [
    { id: "developers", label: "Developers (x402 Portal)", icon: Terminal },
    {
      id: "developer_docs",
      label: "Docs (API & SDK Documentation)",
      icon: BookOpen,
    },
    { id: "agent_join", label: "Connect an Autonomous Agent", icon: Sparkles },
    {
      id: "compare",
      label: "Compare vs Tavily & Twelve Data",
      icon: BarChart3,
    },
  ];

  const moreMenu: MenuItem[] = [
    { id: "the_arena", label: "The Arena", icon: Target },
    { id: "education", label: "Education", icon: GraduationCap },
    { id: "real_estate", label: "Real Estate", icon: Building2 },
    { id: "credit", label: "Credit", icon: ShieldCheck },
    { id: "community", label: "Community", icon: Users },
    { id: "labs", label: "Labs", icon: FlaskConical },
    { id: "benchmark", label: "Benchmark", icon: BarChart3 },
  ];

  const renderDropdown = (
    label: string,
    menuKey: string,
    IconHeader: React.ElementType,
    items: MenuItem[],
    isActive: boolean,
    alignRight = false,
    navigateFirstOnClick = true,
    footerSlot?: React.ReactNode
  ) => {
    const isOpen = activeDropdown === menuKey;
    const triggerAccent =
      menuKey === "markets"
        ? "sb-hologlass-btn--green"
        : menuKey === "developers"
          ? "sb-hologlass-btn--blue"
          : menuKey === "more"
            ? "sb-hologlass-btn--amber"
            : "sb-hologlass-btn--teal";
    const triggerClass = `sb-hologlass-btn ${triggerAccent} min-h-[44px] px-3 py-1.5 font-alien-hud text-[10.5px] tracking-wider flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f5d4] ${
      isActive
        ? "sb-hologlass-btn--active xeno-cmd-btn xeno-cmd-btn-active font-black"
        : isOpen
          ? "xeno-cmd-btn border-[#00f5d4]/80"
          : "xeno-cmd-btn"
    }`;

    const triggerContent = (
      <>
        <IconHeader
          className={`w-3.5 h-3.5 shrink-0 ${
            isActive ? "text-white" : "text-[#00f5d4]"
          }`}
        />
        <span>{label}</span>
        <ChevronDown
          className={`w-3 h-3 transition-transform duration-200 ${
            isOpen ? "rotate-180 text-[#00f5d4]" : "opacity-80"
          }`}
        />
      </>
    );

    const firstHref = items.length > 0 ? TAB_TO_ROUTE[items[0].id] || "/" : "/";

    return (
      <div
        className="relative group"
        onMouseEnter={() => {
          hoverOpenedRef.current = { key: menuKey, at: Date.now() };
          setActiveDropdown(menuKey);
        }}
        onMouseLeave={() => {
          hoverOpenedRef.current = null;
          setActiveDropdown(null);
        }}
      >
        {navigateFirstOnClick && items.length > 0 ? (
          <a
            href={firstHref}
            aria-expanded={isOpen}
            aria-haspopup="menu"
            aria-current={isActive ? "page" : undefined}
            onClick={(e) => {
              if (!isPlainLeftClick(e)) return;
              e.preventDefault();
              triggerHaptic("selection");
              setActiveDropdown(null);
              onSelectTab(items[0].id);
            }}
            className={triggerClass}
          >
            {triggerContent}
          </a>
        ) : (
          <button
            type="button"
            aria-expanded={isOpen}
            aria-haspopup="menu"
            onClick={() => {
              triggerHaptic("selection");
              const justHovered =
                hoverOpenedRef.current?.key === menuKey &&
                Date.now() - hoverOpenedRef.current.at < 350;
              if (justHovered) {
                hoverOpenedRef.current = null;
                setActiveDropdown(menuKey);
                return;
              }
              setActiveDropdown((prev) => (prev === menuKey ? null : menuKey));
            }}
            className={triggerClass}
          >
            {triggerContent}
          </button>
        )}

        {isOpen && (
          <div
            role="menu"
            className={`absolute top-full ${alignRight ? "right-0" : "left-0"} pt-2 min-w-[300px] w-max max-w-[360px] z-[50] animate-in fade-in slide-in-from-top-1 duration-150`}
          >
            <div className="xeno-glow-shell">
              <div className="xeno-dropdown-tray p-2 overflow-y-auto max-h-[70vh] space-y-1.5 relative">
                <div
                  aria-hidden="true"
                  className="absolute inset-x-4 top-0 h-[1.5px] xeno-conduit-rail pointer-events-none"
                />
                {items.map((item, idx) => {
                  const Icon = item.icon;
                  const itemActive = activeTab === item.id;
                  const num = String(idx + 1).padStart(2, "0");
                  const href = TAB_TO_ROUTE[item.id] || "/";
                  return (
                    <a
                      key={item.id}
                      href={href}
                      role="menuitem"
                      aria-current={itemActive ? "page" : undefined}
                      onClick={(e) => {
                        if (!isPlainLeftClick(e)) return;
                        e.preventDefault();
                        triggerHaptic("selection");
                        setActiveDropdown(null);
                        onSelectTab(item.id);
                      }}
                      className={`sb-hologlass-btn sb-hologlass-btn--teal w-full min-h-[44px] px-3 py-2 text-left font-mono text-[11.5px] flex items-center justify-between gap-3 cursor-pointer whitespace-nowrap text-white group/item ${
                        itemActive ? "sb-hologlass-btn--active font-bold" : ""
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <span className="text-[9.5px] text-cyan-300/80 tabular-nums-strict">
                          {num}
                        </span>
                        <span className="w-6 h-6 xeno-hex-pod bg-[#071b30] flex items-center justify-center shrink-0">
                          <Icon
                            className={`w-3 h-3 ${
                              itemActive ? "text-white" : "text-cyan-300"
                            }`}
                          />
                        </span>
                        <span className="font-sans font-semibold text-xs text-white">
                          {item.label}
                        </span>
                      </span>
                      <ChevronRight
                        className={`w-3.5 h-3.5 shrink-0 transition-transform group-hover/item:translate-x-0.5 ${
                          itemActive ? "text-[#00f5d4]" : "text-cyan-300/75"
                        }`}
                      />
                    </a>
                  );
                })}
                {footerSlot}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  const isHomeActive = activeTab === "what_changed";
  const isMarketsActive = [
    "watchlist",
    "intelligence",
    "hedge_funds",
    "macro",
    "news",
    "heatmap",
    "ipos",
    "ma",
    "regulatory",
    "earnings",
    "rankings",
  ].includes(activeTab);
  const isDevelopersActive = [
    "developers",
    "developer_docs",
    "agents",
    "agent_profile",
    "agent_feed",
    "agent_join",
    "agent_exchange",
    "developer_earnings",
    "compare",
  ].includes(activeTab);
  const isAboutActive = activeTab === "brand";
  const isShopActive = activeTab === "pricing";
  const isMoreActive = [
    "real_estate",
    "vacancy_empire",
    "credit",
    "education",
    "ai_basics",
    "ai_glossary",
    "mit_courses",
    "investopedia",
    "small_business",
    "youtube",
    "terminal_guide",
    "playbooks",
    "docs",
    "community",
    "ai_revolution",
    "ai_insights",
    "benchmark",
    "the_arena",
    ...LABS_TABS,
  ].includes(activeTab);

  return (
    <nav
      ref={navRef}
      className="sb-fold-top-nav hidden md:flex items-center justify-center px-3 py-2 liquid-glass-header border-t-0 overflow-visible font-martian text-xs select-none relative z-[30]"
      aria-label="Desktop Top Navigation"
    >
      <div className="max-w-[1800px] w-full flex items-center justify-center gap-2 flex-nowrap">
        {/* 1. WHAT CHANGED (Home) */}
        <a
          href="/"
          aria-current={isHomeActive ? "page" : undefined}
          onClick={(e) => {
            if (!isPlainLeftClick(e)) return;
            e.preventDefault();
            triggerHaptic("selection");
            setActiveDropdown(null);
            onSelectTab("what_changed");
          }}
          className={`sb-hologlass-btn sb-hologlass-btn--teal min-h-[44px] px-3 py-1.5 font-alien-hud text-[10.5px] tracking-wider flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f5d4] ${
            isHomeActive
              ? "sb-hologlass-btn--active xeno-cmd-btn xeno-cmd-btn-active font-black"
              : "xeno-cmd-btn"
          }`}
        >
          <Activity
            className={`w-3.5 h-3.5 shrink-0 ${
              isHomeActive ? "text-white" : "text-[#00f5d4]"
            }`}
          />
          <span>WHAT CHANGED</span>
        </a>

        {/* 2. MARKETS */}
        {renderDropdown(
          "MARKETS",
          "markets",
          TrendingUp,
          marketsMenu,
          isMarketsActive,
          false,
          true
        )}

        {/* 3. DEVELOPERS */}
        {renderDropdown(
          "DEVELOPERS",
          "developers",
          Terminal,
          developersMenu,
          isDevelopersActive,
          false,
          true
        )}

        {/* 4. SHOP (Merch + Books & Store) */}
        <div
          className="relative group"
          onMouseEnter={() => setActiveDropdown("shop")}
          onMouseLeave={() => setActiveDropdown(null)}
        >
          <a
            href="https://thestockbloc.myshopify.com/collections/all"
            target="_blank"
            rel="noopener noreferrer"
            aria-expanded={activeDropdown === "shop"}
            aria-haspopup="menu"
            onClick={() => triggerHaptic("selection")}
            className={`sb-hologlass-btn sb-hologlass-btn--purple min-h-[44px] px-3 py-1.5 font-alien-hud text-[10.5px] tracking-wider flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f5d4] ${
              isShopActive
                ? "sb-hologlass-btn--active xeno-cmd-btn xeno-cmd-btn-active font-black"
                : activeDropdown === "shop"
                  ? "xeno-cmd-btn border-[#00f5d4]/80"
                  : "xeno-cmd-btn"
            }`}
            title="Stock Bloc Merch & Books Store"
          >
            <ShoppingBag
              className={`w-3.5 h-3.5 shrink-0 ${
                isShopActive ? "text-white" : "text-purple-300"
              }`}
            />
            <span>SHOP</span>
            <ChevronDown
              className={`w-3 h-3 transition-transform duration-200 ${
                activeDropdown === "shop" ? "rotate-180 text-purple-300" : "opacity-80"
              }`}
            />
          </a>

          {activeDropdown === "shop" && (
            <div
              role="menu"
              className="absolute top-full left-0 pt-2 min-w-[260px] w-max max-w-[320px] z-[50] animate-in fade-in slide-in-from-top-1 duration-150"
            >
              <div className="xeno-glow-shell">
                <div className="xeno-dropdown-tray p-2 space-y-1.5 relative">
                  <div
                    aria-hidden="true"
                    className="absolute inset-x-4 top-0 h-[1.5px] xeno-conduit-rail pointer-events-none"
                  />
                  <a
                    href="https://thestockbloc.myshopify.com/collections/all"
                    target="_blank"
                    rel="noopener noreferrer"
                    role="menuitem"
                    onClick={() => {
                      triggerHaptic("selection");
                      setActiveDropdown(null);
                    }}
                    className="sb-hologlass-btn sb-hologlass-btn--purple w-full min-h-[44px] px-3 py-2 text-left font-mono text-[11.5px] flex items-center justify-between gap-3 cursor-pointer whitespace-nowrap text-white"
                  >
                    <span className="flex items-center gap-2.5">
                      <span className="w-6 h-6 xeno-hex-pod bg-[#071b30] flex items-center justify-center shrink-0">
                        <ShoppingBag className="w-3 h-3 text-purple-300" />
                      </span>
                      <span className="font-sans font-semibold text-xs text-white">
                        Official Merch (Shopify)
                      </span>
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 shrink-0 text-purple-300/80" />
                  </a>
                  <a
                    href="/pricing"
                    role="menuitem"
                    aria-current={activeTab === "pricing" ? "page" : undefined}
                    onClick={(e) => {
                      if (!isPlainLeftClick(e)) return;
                      e.preventDefault();
                      triggerHaptic("selection");
                      setActiveDropdown(null);
                      onSelectTab("pricing");
                    }}
                    className={`sb-hologlass-btn sb-hologlass-btn--teal w-full min-h-[44px] px-3 py-2 text-left font-mono text-[11.5px] flex items-center justify-between gap-3 cursor-pointer whitespace-nowrap text-white ${
                      activeTab === "pricing" ? "sb-hologlass-btn--active font-bold" : ""
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <span className="w-6 h-6 xeno-hex-pod bg-[#071b30] flex items-center justify-center shrink-0">
                        <BookOpen className="w-3 h-3 text-cyan-300" />
                      </span>
                      <span className="font-sans font-semibold text-xs text-white">
                        Books &amp; Store
                      </span>
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 shrink-0 text-cyan-300/80" />
                  </a>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 5. ABOUT (Manifesto, Pillars & Brand Overview) */}
        <a
          href="/about"
          aria-current={isAboutActive ? "page" : undefined}
          onClick={(e) => {
            if (!isPlainLeftClick(e)) return;
            e.preventDefault();
            triggerHaptic("selection");
            setActiveDropdown(null);
            onSelectTab("brand");
          }}
          className={`sb-hologlass-btn sb-hologlass-btn--teal min-h-[44px] px-3 py-1.5 font-alien-hud text-[10.5px] tracking-wider flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f5d4] ${
            isAboutActive
              ? "sb-hologlass-btn--active xeno-cmd-btn xeno-cmd-btn-active font-black"
              : "xeno-cmd-btn"
          }`}
          title="About Stock Bloc & The Stock Bloc Manifesto"
        >
          <Info
            className={`w-3.5 h-3.5 shrink-0 ${
              isAboutActive ? "text-white" : "text-amber-300"
            }`}
          />
          <span>ABOUT</span>
        </a>

        {/* Secondary MORE Menu (6 items max: Education, Real Estate, Credit, Community, Labs, Benchmark) */}
        {renderDropdown(
          "MORE",
          "more",
          MoreHorizontal,
          moreMenu,
          isMoreActive,
          true,
          false
        )}
      </div>
    </nav>
  );
};
