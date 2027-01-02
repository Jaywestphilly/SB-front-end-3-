
import { useMarketStore } from "../stores/marketStore";
import { useUserStore } from "../stores/userStore";
import { useModalStore } from "../stores/modalStore";
import { BackendWatchlistStock, PricePoint, TimeFrame } from "../types";
import { formatUtcTimestamp, getQuoteSessionInfo, isDataStale } from "../utils/timeUtils";

import React, { useState, useMemo, useRef, useEffect, Suspense, lazy, useCallback } from "react";
import { AnimatePresence } from "motion/react";
import { Header } from "../components/Header";
import { getRouteFromLocation, pushAppRoute } from "./router";
import { CategoryTabs } from "../components/CategoryTabs";
import { WatchlistIntelligenceHeader } from "../components/WatchlistIntelligenceHeader";
import { computeDeterministicSignal } from "../utils/signalCalculator";
import { StockCard } from "../features/market/StockCard";
import { HeatmapView } from "../features/market/HeatmapView";
import type { IntelligenceSubTab } from "../features/intelligence/MarketIntelligenceHub";
import { StockBlocHome } from "../components/StockBlocHome";
import { AffiliateLink } from "../components/AffiliateLink";
import { GlobalDisclaimerBar } from "../components/GlobalDisclaimerBar";
import { NotFinancialAdviceTag } from "../components/NotFinancialAdviceTag";
import { WatchlistNewsTicker } from "../components/WatchlistNewsTicker";
import { BottomNav } from "../components/BottomNav";
import { CrystalFacetsOverlay } from "../components/ui/CrystalSlab";
import { CommandPalette } from "../components/CommandPalette";
import { TsunamiVolatilityTicker } from "../components/TsunamiVolatilityTicker";
import { Footer } from "../components/Footer";
import { NotFoundPage } from "../components/NotFoundPage";
import { AuthModal } from "../components/AuthModal";
import { UsernamePromptModal } from "../components/UsernamePromptModal";
import { NewUserOnboardingModal } from "../components/NewUserOnboardingModal";
import { fetchWithPaywallHandling } from "../utils/apiClient";
import { PaywallUpsellCard, DataUnavailableState } from "../components/PaywallGracefulState";
import { LabsChrome } from "../features/labs/LabsChrome";

// Helper function for resilient dynamic imports with automatic retry and error recovery
function safeLazy<T = any>(
  importFn: () => Promise<any>,
  exportName?: string
): React.ComponentType<any> {
  return lazy(async () => {
    let lastError: any = null;
    // Attempt to load up to 3 times with progressive delays
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const module = await importFn();
        const Component = exportName ? (module[exportName] || module.default || module) : (module.default || module);
        if (Component) {
          return { default: Component };
        }
      } catch (err) {
        lastError = err;
        if (attempt < 2) {
          await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
        }
      }
    }

    // Resilient inline recovery component if all async attempts encountered a network/iframe hiccup
    const FallbackComponent: React.FC<any> = (props) => {
      const [isLoading, setIsLoading] = useState(false);
      const [RecoveredComponent, setRecoveredComponent] = useState<React.ComponentType<any> | null>(null);

      const handleRetry = async () => {
        setIsLoading(true);
        try {
          const mod = await importFn();
          const Comp = exportName ? (mod[exportName] || mod.default || mod) : (mod.default || mod);
          if (Comp) {
            setRecoveredComponent(() => Comp);
          }
        } catch (retryErr) {
          console.warn("Module retry notice:", retryErr);
        } finally {
          setIsLoading(false);
        }
      };

      if (RecoveredComponent) {
        return <RecoveredComponent {...props} />;
      }

      return (
        <div className="p-6 m-4 rounded-xl bg-neutral-950/90 border border-cyan-500/30 text-neutral-300 font-mono text-xs text-center space-y-3 shadow-lg">
          <p className="text-cyan-400 font-bold tracking-wide uppercase">Module Stream Ready</p>
          <p className="text-neutral-400 text-[11px]">Click below to initialize and sync this workspace module.</p>
          <button
            type="button"
            onClick={handleRetry}
            disabled={isLoading}
            className="px-4 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-black font-extrabold cursor-pointer transition-all disabled:opacity-50"
          >
            {isLoading ? "Connecting..." : "Load View"}
          </button>
        </div>
      );
    };

    return { default: FallbackComponent as unknown as T };
  });
}

// Lazy-loaded heavy modal components for code-splitting and bundle size optimization
const StockDetailModal = safeLazy(
  () => import("../components/StockDetailModal"),
  "StockDetailModal"
);
const AiCopilotModal = safeLazy(
  () => import("../components/AiCopilotModal"),
  "AiCopilotModal"
);
const BrandLinktreeModal = safeLazy(
  () => import("../components/BrandLinktreeModal"),
  "BrandLinktreeModal"
);
const SocialShareModal = safeLazy(
  () => import("../components/SocialShareModal"),
  "SocialShareModal"
);
const ProSubscriptionModal = safeLazy(
  () => import("../components/ProSubscriptionModal"),
  "ProSubscriptionModal"
);
const BloombergTerminalModal = safeLazy(
  () => import("../components/BloombergTerminalModal"),
  "BloombergTerminalModal"
);
const BrokerageAffiliateModal = safeLazy(
  () => import("../components/BrokerageAffiliateModal"),
  "BrokerageAffiliateModal"
);
const DisclaimerModal = safeLazy(
  () => import("../components/DisclaimerModal"),
  "DisclaimerModal"
);
const DataStatusPanel = safeLazy(
  () => import("../components/DataStatusPanel"),
  "DataStatusPanel"
);

// Lazy-loaded hub components for code-splitting
const MarketIntelligenceHub = safeLazy(
  () => import("../features/intelligence/MarketIntelligenceHub"),
  "MarketIntelligenceHub"
);
const VacancyEmpireGame = safeLazy(() => import("../features/portfolio/VacancyEmpireGame"), "VacancyEmpireGame");
const TheArenaHub = safeLazy(() => import("../features/arena/TheArenaHub"), "TheArenaHub");
const RealEstateHub = safeLazy(
  () => import("../features/portfolio/RealEstateHub"),
  "RealEstateHub"
);
const CreditBuildingHub = safeLazy(
  () => import("../features/portfolio/CreditBuildingHub"),
  "CreditBuildingHub"
);
const SmallBusinessHub = safeLazy(
  () => import("../features/portfolio/SmallBusinessHub"),
  "SmallBusinessHub"
);
const YouTubeHub = safeLazy(
  () => import("../features/intelligence/YouTubeHub"),
  "YouTubeHub"
);
const InvestopediaTab = safeLazy(
  () => import("../features/education/InvestopediaTab"),
  "InvestopediaTab"
);
const DysonSwarmHub = safeLazy(
  () => import("../features/research/DysonSwarmHub"),
  "DysonSwarmHub"
);
const SatelliteMapHub = safeLazy(
  () => import("../features/research/SatelliteMapHub"),
  "SatelliteMapHub"
);
const WarGovUfoHub = safeLazy(
  () => import("../features/research/WarGovUfoHub"),
  "WarGovUfoHub"
);
const AiRevolutionHub = safeLazy(
  () => import("../features/research/AiRevolutionHub"),
  "AiRevolutionHub"
);
const PlaybooksHub = safeLazy(
  () => import("../features/education/PlaybooksHub"),
  "PlaybooksHub"
);
const ProductStorePricing = safeLazy(
  () => import("../components/ProductStorePricing"),
  "ProductStorePricing"
);
const MacroBriefingHub = safeLazy(
  () => import("../features/research/MacroBriefingHub"),
  "MacroBriefingHub"
);
const MyBlocDashboard = safeLazy(
  () => import("../features/portfolio/MyBlocDashboard"),
  "MyBlocDashboard"
);
const BrandLandingHub = safeLazy(
  () => import("../components/BrandLandingHub"),
  "BrandLandingHub"
);
const DocsHub = safeLazy(
  () => import("../features/education/DocsHub"),
  "DocsHub"
);
const EducationHub = safeLazy(
  () => import("../features/education/EducationHub"),
  "EducationHub"
);
const AiBasicsHub = safeLazy(
  () => import("../features/education/AiBasicsHub"),
  "AiBasicsHub"
);
const AiGlossaryHub = safeLazy(
  () => import("../features/education/AiGlossaryHub"),
  "AiGlossaryHub"
);
const MitCoursesHub = safeLazy(
  () => import("../features/education/MitCoursesHub"),
  "MitCoursesHub"
);
const TerminalGuideHub = safeLazy(
  () => import("../features/education/TerminalGuideHub"),
  "TerminalGuideHub"
);
const NewsHub = safeLazy(
  () => import("../features/intelligence/NewsHub"),
  "NewsHub"
);
const CheckoutSuccess = safeLazy(
  () => import("../components/CheckoutSuccess"),
  "CheckoutSuccess"
);
const CommunityHub = safeLazy(
  () => import("../features/community/CommunityHub"),
  "CommunityHub"
);
const DeveloperPortal = safeLazy(
  () => import("../features/developer/DeveloperPortal"),
  "DeveloperPortal"
);
const BenchmarkPage = safeLazy(
  () => import("../features/benchmark/BenchmarkPage"),
  "BenchmarkPage"
);
const BuildHirePage = safeLazy(
  () => import("../features/hire/BuildHirePage"),
  "BuildHirePage"
);
const QrApprovePage = safeLazy(
  () => import("../components/QrApprovePage"),
  "QrApprovePage"
);
const AgentDirectory = safeLazy(
  () => import("../features/agents/AgentDirectory"),
  "AgentDirectory"
);
const AgentProfile = safeLazy(
  () => import("../features/agents/AgentProfile"),
  "AgentProfile"
);
const AgentFeed = safeLazy(
  () => import("../features/agents/AgentFeed"),
  "AgentFeed"
);
const AgentLandingPage = safeLazy(
  () => import("../features/developer/AgentLandingPage"),
  "AgentLandingPage"
);
const DeveloperDocs = safeLazy(
  () => import("../features/developer/DeveloperDocs"),
  "DeveloperDocs"
);
const AgentExchange = safeLazy(
  () => import("../features/agents/AgentExchange"),
  "AgentExchange"
);
const DeveloperEarnings = safeLazy(
  () => import("../features/developer/DeveloperEarnings"),
  "DeveloperEarnings"
);
const DotBtcWeb3Hub = safeLazy(
  () => import("../features/web3/DotBtcWeb3Hub"),
  "DotBtcWeb3Hub"
);
const ComparisonView = safeLazy(
  () => import("../components/ComparisonView"),
  "ComparisonView"
);
const BlocMembershipPage = safeLazy(
  () => import("../components/BlocMembershipPage"),
  "BlocMembershipPage"
);
const TermsOfServicePage = safeLazy(
  () => import("../components/LegalPages"),
  "TermsOfServicePage"
);
const LabsHub = safeLazy(
  () => import("../features/labs/LabsHub"),
  "LabsHub"
);
const LabsForecastsView = safeLazy(
  () => import("../features/labs/LabsForecastsView"),
  "LabsForecastsView"
);
const LabsBacktestView = safeLazy(
  () => import("../features/labs/LabsBacktestView"),
  "LabsBacktestView"
);
const LabsResearchView = safeLazy(
  () => import("../features/labs/LabsResearchView"),
  "LabsResearchView"
);
const LabsArenaView = safeLazy(
  () => import("../features/labs/LabsArenaView"),
  "LabsArenaView"
);
const PrivacyPolicyPage = safeLazy(
  () => import("../components/LegalPages"),
  "PrivacyPolicyPage"
);


import { RouteSkeleton } from "../components/ui/RouteSkeleton";

const HubLoadingFallback: React.FC = () => <RouteSkeleton />;

import { DisclaimerBar } from "../components/DisclaimerBar";
import { trackEvent } from "../utils/analytics";
import { MissionHubModal } from "../components/MissionHubModal";
import { INITIAL_STOCKS, STOCK_NEWS_FEED } from "../data/stocks";
import { StockTicker, SectorCategory, SortField, ViewTab } from "../types";
import {
  Search,
  TrendingUp,
  Radio,
  Globe,
  ExternalLink,
  X,
  Newspaper,
  Plus,
  Camera,
  Music,
  Database,
  RefreshCw,
  ArrowDown,
  Orbit,
  ShieldAlert,
  LayoutList,
  SlidersHorizontal,
  Activity,
  BarChart3,
  ArrowUpDown,
  Download,
  Zap,
  Clock,
  DollarSign,
  Sparkles,
} from "lucide-react";
import { triggerHaptic } from "../utils/haptics";
import { isAgentOrHeadless } from "../utils/agentDetection";
import { initHoloGlassController } from "../utils/holoGlassController";
import { OpticalHudBackdrop } from "../components/ui/OpticalHudBackdrop";
import {
  MATRIX_METRIC_DEFINITIONS,
  MatrixMetricField,
  extractRealMetricValue,
  getSortAvailability,
  isMatrixMetricField,
  sortWatchlistStocks,
} from "../features/market/matrixSort";

export function App() {
  useEffect(() => {
    return initHoloGlassController();
  }, []);

  const { stocks, setStocks } = useMarketStore();
  const { selectedCategory, setSelectedCategory } = useMarketStore();
  const { sortField, setSortField } = useMarketStore();
  const { sortDirection, setSortDirection } = useMarketStore();
  const { searchQuery, setSearchQuery } = useModalStore();
  const { isSearchOpen, setIsSearchOpen } = useModalStore();
  const { isSyncingLiveQuotes, setIsSyncingLiveQuotes } = useMarketStore();
  const { lastSyncTime, setLastSyncTime } = useMarketStore();
  const { marketDataUpdatedAt, marketDataSource, marketDataIsStale } = useMarketStore();
  const { selectedStock, setSelectedStock } = useMarketStore();

  const tapeQuoteSession = useMemo(
    () => getQuoteSessionInfo(marketDataUpdatedAt),
    [marketDataUpdatedAt]
  );

  // Keep selectedStock synchronized with the single shared live market store
  const resolvedSelectedStock = useMemo(() => {
    if (!selectedStock) return null;
    const symUpper = selectedStock.symbol.toUpperCase();
    const liveMatch = stocks.find((s) => s.symbol.toUpperCase() === symUpper);
    return liveMatch || selectedStock;
  }, [selectedStock, stocks]);

  // Route & High Contrast Initial State
  const initialRoute = useMemo(() => {
    return getRouteFromLocation();
  }, []);
  const [activeTab, setActiveTab] = useState<ViewTab>(initialRoute.tab);
  const [isArenaLiveMission, setIsArenaLiveMission] = useState(false);
  const didAutoOpenRouteStockRef = useRef(false);
  const isAgentRoute = activeTab === "agents" || activeTab === "agent_feed";
  const isPricingRoute = activeTab === "pricing";
  const isArenaRoute = activeTab === "the_arena";
  const isReducedChromeRoute = isAgentRoute || isPricingRoute;
  useEffect(() => {
    if (activeTab !== "the_arena") {
      setIsArenaLiveMission(false);
    }
  }, [activeTab]);
  const { isCommandPaletteOpen, setIsCommandPaletteOpen } = useModalStore();
  const { isBloombergTerminalOpen, setIsBloombergTerminalOpen } = useModalStore();
  const [magmaMode, setMagmaMode] = useState<"standard" | "surge" | "slow" | "off">("standard");
  useEffect(() => {
    if (initialRoute.isTerminalOpen) setIsBloombergTerminalOpen(true);
  }, [initialRoute.isTerminalOpen, setIsBloombergTerminalOpen]);

  // Automatically open stock analysis card once if a stock symbol is in the cold URL deep link (/ticker/:symbol, /stock/:symbol, ?stock=)
  useEffect(() => {
    if (initialRoute.stockSymbol && !didAutoOpenRouteStockRef.current) {
      didAutoOpenRouteStockRef.current = true;
      const symUpper = initialRoute.stockSymbol.toUpperCase();
      const targetStock =
        stocks.find((s) => s.symbol.toUpperCase() === symUpper) ||
        INITIAL_STOCKS.find((s) => s.symbol.toUpperCase() === symUpper);
      if (targetStock) {
        setSelectedStock(targetStock);
      } else {
        setSelectedStock({
          symbol: symUpper,
          name: symUpper,
          price: 0,
          change: 0,
          changePercent: 0,
          quotePending: true,
          category: "tsunami",
          sparkline: [],
          history: {
            "1D": [],
            "1W": [],
            "1M": [],
            "1Y": [],
            "ALL": [],
          },
          marketCap: "",
          high52: 0,
          low52: 0,
          volume: "",
          description: `SEC filings and market intelligence for ${symUpper}.`,
          tags: [],
          isPinned: false,
        });
      }
    }
  }, [initialRoute.stockSymbol, stocks, setSelectedStock]);
  const { watchlistSubTab, setWatchlistSubTab, starredTickers, toggleStarredTicker } = useUserStore();

  // Helper to close all modal overlays
  const closeAllModals = useCallback(() => {
    setIsBloombergTerminalOpen(false);
    setSelectedStock(null);
    setIsProSubscriptionOpen(false);
    setIsAuthOpen(false);
    setIsAiCopilotOpen(false);
    setIsCommandPaletteOpen(false);
    setIsBrandLinktreeOpen(false);
    setIsDisclaimerOpen(false);
    setIsBrokerageModalOpen(false);
    setIsShareModalOpen(false);
    setIsDataStatusOpen(false);
    setShareStock(null);
    setBrokerageStock(null);
  }, []);

  // Helper to push history state when an overlay opens for back button handling
  const pushOverlayHistory = (isTerminal = false) => {
    if (typeof window !== "undefined") {
      pushAppRoute(activeTab, isTerminal, selectedStock?.symbol);
    }
  };

  // Sync route history and window popstate
  useEffect(() => {
    pushAppRoute(activeTab, isBloombergTerminalOpen, selectedStock?.symbol);
  }, [activeTab, isBloombergTerminalOpen, selectedStock?.symbol]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    }
  }, [activeTab]);

  useEffect(() => {
    const handlePopState = () => {
      const route = getRouteFromLocation();
      setActiveTab(route.tab);
      if (route.stockSymbol) {
        const symUpper = route.stockSymbol.toUpperCase();
        const found =
          stocks.find((s) => s.symbol.toUpperCase() === symUpper) ||
          INITIAL_STOCKS.find((s) => s.symbol.toUpperCase() === symUpper);
        if (found) {
          setSelectedStock(found);
        }
      } else {
        setSelectedStock(null);
      }
      if (route.isTerminalOpen) {
        setIsBloombergTerminalOpen(true);
      } else {
        setIsBloombergTerminalOpen(false);
      }
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, left: 0, behavior: "instant" });
      }
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [stocks]);

  // Ensure scroll resets when category or subtab changes
  useEffect(() => {
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    }
  }, [selectedCategory, watchlistSubTab]);

  // Clear lazy loading script reload attempt flag on successful mount to allow resilient page reloads on next version update
  useEffect(() => {
    try {
      sessionStorage.removeItem("app_script_reload_attempt");
    } catch (e) {
      console.warn("Could not clear reload flag:", e);
    }

    const handleOpenAuthModal = () => setIsAuthOpen(true);
    window.addEventListener("open-auth-modal", handleOpenAuthModal);
    return () => window.removeEventListener("open-auth-modal", handleOpenAuthModal);
  }, []);

  // Global Keyboard Shortcuts ('/', 'Esc', Cmd+K)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Cmd+K or Ctrl+K for Command Palette
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsCommandPaletteOpen(!isCommandPaletteOpen);
        return;
      }

      const activeElement = document.activeElement as HTMLElement | null;
      const activeTag = activeElement?.tagName;
      const isInputFocused =
        activeTag === "INPUT" ||
        activeTag === "TEXTAREA" ||
        activeTag === "SELECT" ||
        activeElement?.isContentEditable;

      // '/' shortcut to open terminal or focus terminal command line
      if (e.key === "/" && !isInputFocused) {
        e.preventDefault();
        if (!isBloombergTerminalOpen) {
          setIsBloombergTerminalOpen(true);
          pushOverlayHistory(true);
        }
        setTimeout(() => {
          const inputEl = document.getElementById("terminal-command-input");
          if (inputEl) {
            (inputEl as HTMLInputElement).focus();
            (inputEl as HTMLInputElement).select();
          }
        }, 60);
        return;
      }

      // 'Escape' or 'Esc' shortcut to close overlays/modals
      if (e.key === "Escape" || e.key === "Esc") {
        closeAllModals();
        pushAppRoute(activeTab, false);
        return;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isBloombergTerminalOpen, activeTab, isCommandPaletteOpen, setIsCommandPaletteOpen, setIsBloombergTerminalOpen]);

  // Switch tab and default watchlist to tsunami list with route push
  const handleSelectTab = (tab: ViewTab) => {
    setIsCommandPaletteOpen(false);
    setIsSearchOpen(false);
    if (tab === "watchlist") {
      setSelectedCategory("tsunami");
      setWatchlistSubTab("tickers");
    }
    setActiveTab(tab);
    setIsBloombergTerminalOpen(false);
    pushAppRoute(tab, false);
  };

  // Open the ticker detail view from any symbol (search bar or What Changed feed row)
  const handleOpenTickerSymbol = useCallback(
    (symbol: string) => {
      const symUpper = symbol.trim().toUpperCase().replace(/^\$/, "");
      if (!symUpper) return;
      setIsCommandPaletteOpen(false);
      setIsSearchOpen(false);
      const matched =
        stocks.find((s) => s.symbol.toUpperCase() === symUpper) ||
        INITIAL_STOCKS.find((s) => s.symbol.toUpperCase() === symUpper);
      if (matched) {
        setSelectedStock(matched);
        return;
      }
      setSelectedStock({
        symbol: symUpper,
        name: symUpper,
        price: 0,
        change: 0,
        changePercent: 0,
        quotePending: true,
        category: "tsunami",
        sparkline: [],
        history: {
          "1D": [],
          "1W": [],
          "1M": [],
          "1Y": [],
          "ALL": [],
        },
        marketCap: "",
        high52: 0,
        low52: 0,
        volume: "",
        description: `SEC filings and market intelligence for ${symUpper}.`,
        tags: [],
        isPinned: false,
      });
    },
    [stocks, setSelectedStock, setIsCommandPaletteOpen],
  );

  const handleOpenBloombergTerminal = () => {
    setIsBloombergTerminalOpen(true);
    pushAppRoute(activeTab, true);
  };

  const handleCloseBloombergTerminal = () => {
    setIsBloombergTerminalOpen(false);
    pushAppRoute(activeTab, false);
  };

  // Dark Crystal Only: ensure no legacy Day Mode class or stored preference persists
  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.classList.remove("day-mode");
    }
    try {
      localStorage.removeItem("sb_theme_pref");
      localStorage.removeItem("stockbloc_day_mode");
    } catch {
      // ignore storage access error
    }
  }, []);

  const { shareStock, setShareStock, shareTarget, setShareTarget } = useModalStore();
  const { isShareModalOpen, setIsShareModalOpen } = useModalStore();
  const { isAiCopilotOpen, setIsAiCopilotOpen } = useModalStore();
  const { isBrandLinktreeOpen, setIsBrandLinktreeOpen } = useModalStore();

  // New Feature Modals
  const { isAuthOpen, setIsAuthOpen } = useModalStore();
  const { isDisclaimerOpen, setIsDisclaimerOpen } = useModalStore();
  const { isMissionHubOpen, setIsMissionHubOpen } = useModalStore();

  // Command Palette & Data Status
    const { isDataStatusOpen, setIsDataStatusOpen } = useModalStore();
  const { isProSubscriptionOpen, setIsProSubscriptionOpen } = useModalStore();
  const { isBrokerageModalOpen, setIsBrokerageModalOpen } = useModalStore();
  const { brokerageStock, setBrokerageStock } = useModalStore();
  const { userPlan, setUserPlan } = useUserStore();

  const [isMarketPaywall, setIsMarketPaywall] = useState<boolean>(false);
  const [isMarketConfigError, setIsMarketConfigError] = useState<boolean>(false);

  const handleOpenBrokerage = (stk?: StockTicker | null) => {
    setBrokerageStock(stk || selectedStock || stocks[0]);
    setIsBrokerageModalOpen(true);
  };

  // Extract REITs for Real Estate Hub
  const reitStocks = useMemo(
    () => stocks.filter((s) => s.category === "reits"),
    [stocks],
  );

  // Toggle Pinned status
  const handleTogglePin = (symbol: string) => {
    triggerHaptic("selection");
    setStocks(
      stocks.map((s) =>
        s.symbol === symbol ? { ...s, isPinned: !s.isPinned } : s,
      ),
    );
  };

  // Remove Stock from Watchlist
  const handleRemoveStock = (symbol: string) => {
    triggerHaptic("warning");
    setStocks(stocks.filter((s) => s.symbol !== symbol));
  };

  // Filter by category and search first so category/search changes always preserve the active Matrix Sort
  const filteredBaseStocks = useMemo(() => {
    let result = [...stocks];

    if (selectedCategory === "my_bloc") {
      result = result.filter((s) => starredTickers.includes(s.symbol));
    } else if (selectedCategory === "asymmetry") {
      result = result.filter(
        (s) =>
          s.asymmetryPotentialStars !== undefined ||
          s.tags.includes("High Asymmetry"),
      );
    } else if (selectedCategory === "robotics") {
      result = result.filter(
        (s) =>
          s.category === "robotics" ||
          s.tags.some(
            (t) =>
              t.toLowerCase().includes("robot") ||
              t.toLowerCase().includes("autonomous") ||
              t.toLowerCase().includes("self-driving"),
          ),
      );
    } else if (selectedCategory === "ai_infra") {
      result = result.filter(
        (s) =>
          s.category === "ai_infra" ||
          s.tags.some(
            (t) =>
              t.toLowerCase().includes("ai & tech") ||
              t.toLowerCase().includes("frontier ai"),
          ),
      );
    } else if (selectedCategory === "tsunami" || selectedCategory === "all") {
      // Wholesale include all stocks in Super Sonic Tsunami and All Watchlist
    } else {
      result = result.filter((s) => s.category === selectedCategory);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (s) =>
          s.symbol.toLowerCase().includes(q) ||
          s.name.toLowerCase().includes(q) ||
          s.tags.some((t) => t.toLowerCase().includes(q)),
      );
    }

    return result;
  }, [stocks, selectedCategory, searchQuery, starredTickers]);

  // Audit availability of every Matrix Sort metric on the current filtered dataset (never fabricate defaults)
  const sortAvailability = useMemo(() => {
    const fields: MatrixMetricField[] = [
      "signal",
      "changePercent",
      "volume",
      "rsi",
      "volatility",
      "price",
      "marketCap",
      "dividendYield",
      "beta",
      "shortInterest",
      "peRatio",
    ];
    const map = {} as Record<MatrixMetricField, ReturnType<typeof getSortAvailability>>;
    for (const field of fields) {
      map[field] = getSortAvailability(filteredBaseStocks, field);
    }
    return map;
  }, [filteredBaseStocks]);

  // Deterministic, zero-fabrication Matrix Sort with missing values ALWAYS sorted last
  const sortedWatchlistEntries = useMemo(() => {
    return sortWatchlistStocks(filteredBaseStocks, sortField, sortDirection, {
      marketDataUpdatedAt,
      marketDataSource,
      marketDataIsStale,
    });
  }, [
    filteredBaseStocks,
    sortField,
    sortDirection,
    marketDataUpdatedAt,
    marketDataSource,
    marketDataIsStale,
  ]);

  const filteredStocks = useMemo(
    () => sortedWatchlistEntries.map((entry) => entry.stock),
    [sortedWatchlistEntries]
  );

  // Export Watchlist as CSV (strictly real values — never synthetic fallbacks)
  const handleExportWatchlistCsv = () => {
    triggerHaptic("success");
    const headers = [
      "Symbol",
      "Name",
      "Price ($)",
      "Change (%)",
      "SBScore",
      "Bloc",
      "SignalLabel",
      "Volume",
      "Market Cap",
      "RSI (14)",
      "Volatility (%)",
      "Asymmetry Stars",
      "Category",
    ];
    const rows = filteredStocks.map((s) => {
      const sig = computeDeterministicSignal(s);
      const rsiMetric = extractRealMetricValue(s, "rsi");
      const volMetric = extractRealMetricValue(s, "volatility");
      const blocName = s.bloc || s.category || "tsunami";
      return [
        `"${s.symbol}"`,
        `"${s.name.replace(/"/g, '""')}"`,
        s.quotePending ? "" : s.price,
        s.quotePending ? "" : s.changePercent,
        sig.score ?? "",
        `"${blocName}"`,
        `"${sig.label}"`,
        `"${s.volume || ""}"`,
        `"${s.marketCap || ""}"`,
        rsiMetric.numeric ?? "",
        volMetric.numeric ?? "",
        s.asymmetryPotentialStars ?? "",
        `"${s.category}"`,
      ];
    });

    const csvContent = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `StockBloc_Watchlist_${selectedCategory}_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Open Share for stock
  const handleOpenShareStock = (stock: StockTicker) => {
    setShareStock(stock);
    setIsShareModalOpen(true);
  };

  // Open Analyze directly for stock
  const handleAiAnalyzeStock = (stock: StockTicker) => {
    setSelectedStock(stock);
  };

  // Pull to refresh state & gesture handlers
  const [pullDistance, setPullDistance] = useState(0);
  const [isPulling, setIsPulling] = useState(false);
  const touchStartRef = useRef<number>(0);
  const pullDistanceRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const triggeredHapticRef = useRef<boolean>(false);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (window.scrollY === 0) {
      touchStartRef.current = e.touches[0].clientY;
      setIsPulling(true);
      triggeredHapticRef.current = false;
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isPulling || window.scrollY > 0) return;
    const currentY = e.touches[0].clientY;
    const diff = currentY - touchStartRef.current;
    if (diff > 0) {
      const distance = Math.min(diff * 0.45, 90);
      pullDistanceRef.current = distance;

      if (!rafRef.current) {
        rafRef.current = requestAnimationFrame(() => {
          setPullDistance(pullDistanceRef.current);
          if (pullDistanceRef.current >= 60 && !triggeredHapticRef.current) {
            triggerHaptic("refresh");
            triggeredHapticRef.current = true;
          }
          rafRef.current = null;
        });
      }
    }
  };

  const handleTouchEnd = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (pullDistanceRef.current >= 60) {
      triggerHaptic("success");
      handleSyncLiveQuotes();
    }
    pullDistanceRef.current = 0;
    setPullDistance(0);
    setIsPulling(false);
    triggeredHapticRef.current = false;
  };

  // Sync Live Market Stock Quotes via raw GitHub watchlist data
  const handleSyncLiveQuotes = useCallback(async () => {
    if (useMarketStore.getState().isSyncingLiveQuotes) return;
    setIsSyncingLiveQuotes(true);
    triggerHaptic("refresh");

    try {
      let res = await fetchWithPaywallHandling("/api/data/market");
      let sourceName = "Third-party market data feed";
      let json = res.data;

      if (res.isPaywall) {
        setIsMarketPaywall(true);
      } else if (res.isConfigError) {
        setIsMarketConfigError(true);
      } else {
        setIsMarketPaywall(false);
        setIsMarketConfigError(false);
      }

      if (!res.ok || !json) {
        const fallbackRes = await fetchWithPaywallHandling("/api/data/market");
        if (fallbackRes.ok && fallbackRes.data) {
          json = fallbackRes.data;
          sourceName = "Local Proxy Fallback";
        }
      }

      if (!json) throw new Error(res.error || "Failed to fetch market watchlist");
      if (json && json.watchlist && Array.isArray(json.watchlist)) {
        const initialBySymbol = new Map<string, StockTicker>();
        INITIAL_STOCKS.forEach((initStock) => {
          initialBySymbol.set(initStock.symbol.toUpperCase(), initStock);
        });

        const uniqueMap = new Map<string, any>();
        json.watchlist.forEach((backendStock: any) => {
          if (!backendStock || !backendStock.symbol) return;
          const symKey = backendStock.symbol.toUpperCase();
          if (uniqueMap.has(symKey)) return;

          const initMeta = initialBySymbol.get(symKey);
          const rawPrice = typeof backendStock.price === "number" && !isNaN(backendStock.price) ? backendStock.price : 0;
          const hasLivePrice = rawPrice > 0 && !backendStock.quotePending;

          const validSparkline: number[] = hasLivePrice && Array.isArray(backendStock.sparkline)
            ? backendStock.sparkline.filter((p: any) => typeof p === "number" && !isNaN(p) && p > 0)
            : [];

          // Never fabricate multi-timeframe chart history from 7 sparkline points with invented timestamps
          const syncedHistory: Partial<Record<TimeFrame, PricePoint[]>> = {};

          const volVal =
            typeof backendStock.volume === "number" && Number.isFinite(backendStock.volume) && backendStock.volume > 0
              ? backendStock.volume
              : null;
          const avgVolVal =
            typeof backendStock.avgVolume === "number" && Number.isFinite(backendStock.avgVolume) && backendStock.avgVolume > 0
              ? backendStock.avgVolume
              : null;
          const volRatio =
            avgVolVal !== null && volVal !== null
              ? Number((volVal / avgVolVal).toFixed(2))
              : null;
          const formattedVol = !hasLivePrice
            ? "Pending"
            : volVal !== null && volVal >= 1_000_000_000
            ? `${(volVal / 1_000_000_000).toFixed(2)}B`
            : volVal !== null && volVal >= 1_000_000
            ? `${(volVal / 1_000_000).toFixed(1)}M`
            : volVal !== null && volVal > 0
            ? `${(volVal / 1_000).toFixed(0)}K`
            : "—";

          let mktCapStr = backendStock.market_cap ? String(backendStock.market_cap) : "";
          if (mktCapStr && !isNaN(Number(mktCapStr)) && Number(mktCapStr) > 0) {
            const num = Number(mktCapStr);
            if (num >= 1e12) mktCapStr = `$${(num / 1e12).toFixed(2)}T`;
            else if (num >= 1e9) mktCapStr = `$${(num / 1e9).toFixed(2)}B`;
            else if (num >= 1e6) mktCapStr = `$${(num / 1e6).toFixed(1)}M`;
          }

          const lastUpdatedIso = backendStock.last_updated || json.updated_at || undefined;
          const mergedTags = Array.from(
            new Set([
              ...(initMeta?.tags || []),
              ...(backendStock.sector ? [backendStock.sector] : [])
            ])
          );

          uniqueMap.set(symKey, {
            symbol: backendStock.symbol,
            name: backendStock.name || initMeta?.name || backendStock.symbol,
            price: hasLivePrice ? rawPrice : 0,
            previousClose:
              hasLivePrice && typeof backendStock.previousClose === "number" && backendStock.previousClose > 0
                ? backendStock.previousClose
                : null,
            change: hasLivePrice ? (backendStock.change ?? 0) : 0,
            changePercent: hasLivePrice ? (backendStock.percent_change ?? 0) : 0,
            quotePending: !hasLivePrice,
            category: backendStock.sector
              ? backendStock.sector.toLowerCase().includes("crypto") || backendStock.sector.toLowerCase().includes("index") || backendStock.sector.toLowerCase().includes("market")
                ? "indexes"
                : backendStock.sector.toLowerCase().includes("robot")
                ? "robotics"
                : backendStock.sector.toLowerCase().includes("asymmetry")
                ? "asymmetry"
                : backendStock.sector.toLowerCase().includes("reit")
                ? "reits"
                : backendStock.sector.toLowerCase().includes("credit") || backendStock.sector.toLowerCase().includes("fin")
                ? "credit_fin"
                : backendStock.sector.toLowerCase().includes("memory")
                ? "memory"
                : backendStock.sector.toLowerCase().includes("energy") || backendStock.sector.toLowerCase().includes("power")
                ? "energy"
                : backendStock.sector.toLowerCase().includes("infra") || backendStock.sector.toLowerCase().includes("ai & tech")
                ? "ai_infra"
                : backendStock.sector.toLowerCase().replace(/[^a-z0-9]/g, "_")
              : (initMeta?.category || "tsunami"),
            bloc: initMeta?.bloc || backendStock.bloc || "tsunami",
            sparkline: validSparkline,
            history: syncedHistory,
            marketCap: mktCapStr,
            peRatio:
              backendStock.pe_ratio !== undefined && backendStock.pe_ratio !== null
                ? String(backendStock.pe_ratio)
                : backendStock.peRatio !== undefined && backendStock.peRatio !== null
                  ? String(backendStock.peRatio)
                  : undefined,
            peStatus: backendStock.pe_status || backendStock.fundamentals_meta?.pe?.status || undefined,
            dividendYield:
              backendStock.dividend_status === "verified_nonpayer"
                ? "0.00%"
                : backendStock.dividend_yield !== undefined && backendStock.dividend_yield !== null
                  ? `${Number(backendStock.dividend_yield).toFixed(2)}%`
                  : backendStock.dividendYield !== undefined && backendStock.dividendYield !== null
                    ? String(backendStock.dividendYield)
                    : undefined,
            dividendStatus:
              backendStock.dividend_status ||
              backendStock.fundamentals_meta?.dividend?.status ||
              undefined,
            beta:
              typeof backendStock.beta === "number" && Number.isFinite(backendStock.beta)
                ? backendStock.beta
                : undefined,
            shortInterest:
              backendStock.short_interest !== undefined && backendStock.short_interest !== null
                ? backendStock.short_interest
                : backendStock.shortInterest !== undefined && backendStock.shortInterest !== null
                  ? backendStock.shortInterest
                  : undefined,
            shortInterestShares:
              typeof backendStock.short_interest_shares === "number" &&
              Number.isFinite(backendStock.short_interest_shares)
                ? backendStock.short_interest_shares
                : null,
            fundamentalsMeta: backendStock.fundamentals_meta || null,
            dataSource: backendStock.source || json.source || undefined,
            high52: hasLivePrice && typeof backendStock.high52 === "number" && backendStock.high52 > 0 ? backendStock.high52 : 0,
            low52: hasLivePrice && typeof backendStock.low52 === "number" && backendStock.low52 > 0 ? backendStock.low52 : 0,
            volume: formattedVol,
            volumeNum: volVal,
            avgVolumeNum: avgVolVal,
            volumeVsAvgRatio: volRatio,
            rsi:
              hasLivePrice &&
              typeof backendStock.quant?.rsi14 === "number" &&
              Number.isFinite(backendStock.quant.rsi14)
                ? backendStock.quant.rsi14
                : undefined,
            description: backendStock.analysis_summary || initMeta?.description || "",
            tags: mergedTags,
            isPinned: backendStock.pinned ?? initMeta?.isPinned ?? false,
            theme: backendStock.theme || backendStock.cardColor || backendStock.color,
            cardColor: backendStock.cardColor || backendStock.theme || backendStock.color,
            color: backendStock.color || backendStock.theme || backendStock.cardColor,
            targetPrice: backendStock.target_price,
            rating: backendStock.rating,
            instHolders: backendStock.inst_holders,
            headlines: backendStock.headlines || [],
            news: backendStock.news || [],
            signalScore: hasLivePrice && typeof backendStock.signal?.signalScore === "number" ? backendStock.signal.signalScore : null,
            sbScore: hasLivePrice && typeof backendStock.signal?.signalScore === "number" ? backendStock.signal.signalScore : null,
            signalLabel: hasLivePrice ? (backendStock.signal?.signalLabel || "Unavailable") : "Unavailable",
            quantMetrics: hasLivePrice ? (backendStock.quant || null) : null,
            lastUpdatedIso
          });
        });

        // Retain metadata for any initial stocks missing from backend watchlist feed, without static prices/metrics
        INITIAL_STOCKS.forEach((initStock) => {
          const symKey = initStock.symbol.toUpperCase();
          if (!uniqueMap.has(symKey)) {
            uniqueMap.set(symKey, {
              ...initStock,
              price: 0,
              change: 0,
              changePercent: 0,
              quotePending: true,
              sparkline: [],
              history: { "1D": [], "1W": [], "1M": [], "1Y": [], "ALL": [] },
              marketCap: "",
              high52: 0,
              low52: 0,
              volume: "",
              peRatio: undefined,
              dividendYield: undefined,
            });
          }
        });

        const mappedStocks = Array.from(uniqueMap.values());
        setStocks(mappedStocks);

        // Read updated_at from GitHub JSON and set fetch time
        const rawUpdatedAt = json.updated_at || new Date().toISOString();
        const formattedUtc = formatUtcTimestamp(rawUpdatedAt);
        const stale = isDataStale(rawUpdatedAt);

        const store = useMarketStore.getState();
        store.setMarketDataUpdatedAt(rawUpdatedAt);
        store.setMarketDataIsStale(stale);
        store.setMarketDataSource(json.source || sourceName);
        setLastSyncTime(formattedUtc);
        triggerHaptic("success");
      }
    } catch (err) {
      console.warn("Live quotes sync error:", err);
    } finally {
      setIsSyncingLiveQuotes(false);
    }
  }, []);

  // Auto-sync real-time market stock quotes on initial load and every 30 seconds
  useEffect(() => {
    handleSyncLiveQuotes();
    const interval = setInterval(() => {
      handleSyncLiveQuotes();
    }, 30000);
    return () => clearInterval(interval);
  }, [handleSyncLiveQuotes]);

  // Priority marquee items ensuring SPCX is #1, followed by QQQ and DXYZ
  const spacexStock =
    stocks.find((s) => s.symbol.toUpperCase() === "SPCX") ||
    INITIAL_STOCKS.find((s) => s.symbol.toUpperCase() === "SPCX");
  const qqqStock =
    stocks.find((s) => s.symbol.toUpperCase() === "QQQ") ||
    INITIAL_STOCKS.find((s) => s.symbol.toUpperCase() === "QQQ");
  const dxyzStock =
    stocks.find((s) => s.symbol.toUpperCase() === "DXYZ") ||
    INITIAL_STOCKS.find((s) => s.symbol.toUpperCase() === "DXYZ");
  const restStocks = stocks.filter(
    (s) =>
      s.symbol.toUpperCase() !== "SPCX" &&
      s.symbol.toUpperCase() !== "QQQ" &&
      s.symbol.toUpperCase() !== "DXYZ",
  );

  const marqueeItems = [
    ...(spacexStock ? [spacexStock] : []),
    ...(qqqStock ? [qqqStock] : []),
    ...(dxyzStock ? [dxyzStock] : []),
    ...restStocks,
  ];

  const sortTrackRef = useRef<HTMLDivElement | null>(null);
  const [sortScrollState, setSortScrollState] = useState({ atStart: true, atEnd: false });

  const syncSortScrollEdges = useCallback(() => {
    const el = sortTrackRef.current;
    if (!el) return;
    const atStart = el.scrollLeft <= 2;
    const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4;
    setSortScrollState((prev) =>
      prev.atStart === atStart && prev.atEnd === atEnd ? prev : { atStart, atEnd }
    );
  }, []);

  useEffect(() => {
    if (activeTab !== "watchlist") return;
    syncSortScrollEdges();
    const el = sortTrackRef.current;
    if (!el) return;
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(syncSortScrollEdges);
      observer.observe(el);
    }
    window.addEventListener("resize", syncSortScrollEdges, { passive: true });
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", syncSortScrollEdges);
    };
  }, [activeTab, syncSortScrollEdges]);

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className={`min-h-[100dvh] w-full flex-1 sb-command-space-bg text-cyan-100 ${
        isArenaRoute && isArenaLiveMission
          ? "pb-0 lg:pb-[calc(8.5rem+env(safe-area-inset-bottom,20px))]"
          : "pb-[calc(9.5rem+env(safe-area-inset-bottom,24px))] md:pb-[calc(8.5rem+env(safe-area-inset-bottom,20px))]"
      } font-mono select-none antialiased relative`}
    >
      {/* Subtle Optical HUD Backdrop (pure SVG rings, depth ticks, laser tendrils & caustics — zero fake telemetry) */}
      <OpticalHudBackdrop />

      {/* Alien Laser Scan Beam */}
      <div className="scan-beam-line" />

      {/* Touch Pull to Refresh Indicator (only on explicit user drag) */}
      {pullDistance > 15 && (
        <div
          className="fixed top-2 left-1/2 -translate-x-1/2 z-50 transition-all duration-150 ease-out pointer-events-none"
          style={{
            transform: `translate(-50%, ${Math.min(pullDistance, 60)}px)`,
          }}
        >
          <div className="px-4 py-2 alien-block-cut-sm bg-neutral-950/90 border border-cyan-400/70 backdrop-blur-xl shadow-2xl flex items-center gap-2 text-xs font-bold text-cyan-300 uppercase tracking-wider">
            <RefreshCw className="w-4 h-4 text-cyan-400" />
            <span>{pullDistance >= 60 ? "Release to refresh" : "Pull to refresh"}</span>
          </div>
        </div>
      )}

      {/* Top Main iOS Header (hidden on /the-arena so Arena owns its single 56px rank header; menu overlay stays mounted) */}
      <Header
        onOpenSearch={() => setIsCommandPaletteOpen(true)}
        onOpenAiAssistant={() => setIsAiCopilotOpen(true)}
        onOpenLinktree={() => setIsBrandLinktreeOpen(true)}
        onOpenShare={() => {
          setShareStock(selectedStock || null);
          setShareTarget({ tab: activeTab });
          setIsShareModalOpen(true);
        }}
        onOpenAuth={() => setIsAuthOpen(true)}
        onOpenDataStatus={() => setIsDataStatusOpen(true)}
        userPlan={userPlan}
        onSelectTab={handleSelectTab}
        onOpenMissionHub={() => setIsMissionHubOpen(true)}
        compact={isAgentRoute || isPricingRoute}
        minimalMobile={isArenaRoute && isArenaLiveMission}
        hideDataStatus={isArenaRoute}
        hideTopBar={isArenaRoute}
      />

      {/* System-wide page shell: starts cleanly below measured fixed Header + 16px on every route (flush safe-area top on /the-arena) */}
      <div
        data-testid="app-page-shell"
        data-arena-route={isArenaRoute ? "true" : "false"}
        data-arena-live={isArenaRoute && isArenaLiveMission ? "true" : "false"}
        className="sb-page-shell w-full flex-1 flex flex-col overflow-x-clip"
      >
      {/* Slim Optical Ticker Tape Ribbon with Pause-on-Hover - Hidden on default What Changed screen, agent routes, and The Arena simulation */}
      {!isAgentRoute && activeTab !== "what_changed" && activeTab !== "the_arena" && activeTab !== "build_hire" && (
        <div
          className={`w-full h-[30px] bg-[#051425]/62 backdrop-blur-md border-b px-3 flex items-center gap-2.5 text-xs font-mono transition-all relative z-[20] marquee-pause-on-hover ${
            isSyncingLiveQuotes
              ? "border-[#00f5d4] glitch-border-refresh"
              : "border-cyan-400/20"
          }`}
        >
          <span
            className={`sb-x-chip text-[9px] uppercase font-bold px-2 border shrink-0 flex items-center gap-1.5 tracking-wider z-20 tabular-nums-strict ${
              isSyncingLiveQuotes
                ? "text-cyan-100 border-cyan-300/50"
                : tapeQuoteSession.isTodayEt
                ? "text-[#00f5d4] border-cyan-500/35"
                : "text-sky-100 border-sky-400/40"
            }`}
          >
            <Clock className="w-2.5 h-2.5 shrink-0" />
            <span>
              {!marketDataUpdatedAt
                ? "SYNCING FEED..."
                : tapeQuoteSession.isTodayEt
                ? `LIVE · as of ${tapeQuoteSession.asOfEt}`
                : `LAST CLOSE · as of ${tapeQuoteSession.asOfEt}`}
            </span>
          </span>

          <div className="overflow-hidden w-full relative flex items-center scroll-fade-mask-x">
            <div className="animate-marquee-scroll flex items-center gap-1.5 px-4">
              {[...marqueeItems, ...marqueeItems].map((s, idx) => {
                const isPendingQuote = Boolean(s.quotePending) || !Number.isFinite(s.price) || s.price <= 0;
                return (
                  <button
                    key={`${s.symbol}-${idx}`}
                    onClick={() => {
                      triggerHaptic("selection");
                      setSelectedStock(s);
                    }}
                    style={{ animationDelay: `${idx * 0.3}s` }}
                    className={`flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#061322]/75 hover:bg-[#0b2038] border border-cyan-500/20 hover:border-[#00f5d4]/55 text-slate-100 shrink-0 font-semibold active:scale-95 transition-all cursor-pointer text-[10.5px] leading-none tabular-nums-strict ${
                      isSyncingLiveQuotes ? "glitch-border-refresh" : ""
                    }`}
                  >
                    <span className="font-bold text-cyan-100">${s.symbol}</span>
                    {isPendingQuote ? (
                      <span className="font-mono text-[9.5px] text-slate-400 animate-pulse">
                        {s.symbol === "ANT" ? "Private" : "Loading…"}
                      </span>
                    ) : (
                      <>
                        <span className="font-mono text-slate-300">
                          $
                          {s.price >= 1000
                            ? s.price.toLocaleString("en-US", {
                                minimumFractionDigits: 2,
                                maximumFractionDigits: 2,
                              })
                            : s.price.toFixed(2)}
                        </span>
                        <span
                          className={`font-bold font-mono text-[10px] ${
                            s.changePercent >= 0 ? "text-[#00ff9d]" : "text-rose-400"
                          }`}
                        >
                          {s.changePercent >= 0 ? "+" : ""}
                          {s.changePercent.toFixed(1)}%
                        </span>
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Main Tab Views */}
      <main className="sb-fold-main max-w-3xl md:max-w-5xl lg:max-w-[1240px] xl:max-w-[1400px] min-[1600px]:max-w-[1560px] mx-auto w-full px-2 sm:px-4 lg:px-6 pt-2 sm:pt-3 pb-[calc(var(--sb-x-dock-total)+env(safe-area-inset-bottom,0px)+64px)] sm:pb-[calc(var(--sb-x-dock-total-lg)+env(safe-area-inset-bottom,0px)+72px)] transition-all duration-300">
        {activeTab === "not_found" && (
          <NotFoundPage
            requestedPath={typeof window !== "undefined" ? window.location.pathname : "/"}
            onSelectTab={handleSelectTab}
            onOpenSearch={() => setIsCommandPaletteOpen(true)}
          />
        )}
        {activeTab === "what_changed" && (
          <StockBlocHome
            stocks={stocks}
            onSelectStock={(stk) => setSelectedStock(stk)}
            onSelectTickerSymbol={handleOpenTickerSymbol}
            onSelectTab={handleSelectTab}
          />
        )}
        <Suspense fallback={<HubLoadingFallback />}>
          {activeTab === "watchlist" && (
          <div className="w-full">
            {/* Unified Watchlist Intelligence & Quick-Action Command Deck */}
            <WatchlistIntelligenceHeader
              isSyncing={isSyncingLiveQuotes}
              onRefresh={handleSyncLiveQuotes}
              marketDataUpdatedAt={useMarketStore.getState().marketDataUpdatedAt}
              marketDataSource={useMarketStore.getState().marketDataSource}
              marketDataIsStale={useMarketStore.getState().marketDataIsStale}
              totalStocks={stocks.length}
              onSelectTab={handleSelectTab}
              onOpenAuth={() => setIsAuthOpen(true)}
            />

            {isMarketConfigError && (
              <div className="px-4 py-3">
                <DataUnavailableState
                  title="Market Data Stream Unavailable"
                  message="Live market quotes stream is temporarily unavailable while uplink synchronizes."
                  onRetry={handleSyncLiveQuotes}
                />
              </div>
            )}

            {/* Category Selector Tabs */}
            <CategoryTabs
              selectedCategory={selectedCategory}
              onSelectCategory={setSelectedCategory}
              itemCount={filteredStocks.length}
            />

            {/* Single Unified Carved Crystal Watchlist Sorting Bar */}
            <div
              data-testid="watchlist-sort-bar"
              className="sb-x-chip-bar sb-crystal-cut sb-crystal-cut--diamond mx-2 sm:mx-4 px-2.5 py-2 flex flex-col gap-1.5 my-2"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 sm:gap-2">
                <div className="flex items-center justify-between sm:justify-start gap-2 shrink-0 text-xs font-mono font-black text-[#5efce8]">
                  <div className="flex items-center gap-1.5">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-[#5efce8]" />
                    <span className="font-alien-hud uppercase tracking-[0.14em] text-[10px] text-[#5efce8] sb-glow-cyan">
                      MATRIX SORT
                    </span>
                  </div>
                  {isMatrixMetricField(sortField) && (
                    <div
                      data-testid="watchlist-active-sort-status"
                      className="flex items-center gap-1.5 text-[10px] font-mono"
                    >
                      <span className="text-[#BAE6FD] font-bold">
                        {MATRIX_METRIC_DEFINITIONS[sortField].label}{" "}
                        {sortDirection === "desc" ? "↓" : "↑"} ·{" "}
                        {sortAvailability[sortField].available
                          ? `${sortAvailability[sortField].validCount}/${sortAvailability[sortField].totalCount} live`
                          : "Data unavailable"}
                      </span>
                      <button
                        type="button"
                        data-testid="watchlist-sort-reset"
                        onClick={() => {
                          triggerHaptic("selection");
                          setSortField("stack");
                          setSortDirection("desc");
                        }}
                        className="px-1.5 py-0.5 text-[9.5px] font-black uppercase tracking-wider text-[#5efce8] border border-cyan-300/35 bg-[#041526]/80 hover:border-cyan-300/70 cursor-pointer"
                        title="Reset to default curated stack order"
                      >
                        Reset
                      </button>
                    </div>
                  )}
                </div>

                <div
                  data-testid="watchlist-sort-scroll-wrap"
                  data-scroll-start={sortScrollState.atStart ? "true" : "false"}
                  data-scroll-end={sortScrollState.atEnd ? "true" : "false"}
                  className="sb-chip-scroll-wrap w-full sm:w-auto"
                >
                  <div
                    ref={sortTrackRef}
                    onScroll={syncSortScrollEdges}
                    data-testid="watchlist-sort-scroll-track"
                    className="sb-chip-scroll-track gap-1.5 no-scrollbar py-0.5 pl-0.5"
                  >
                  {/* Single High / Low Direction Toggle */}
                  <button
                    type="button"
                    data-testid="sort-direction-toggle"
                    onClick={() => {
                      triggerHaptic("selection");
                      setSortDirection(sortDirection === "desc" ? "asc" : "desc");
                    }}
                    className="sb-x-chip sb-crystal-slab sb-crystal-slab--cyan sb-crystal-slab--cut-sm sb-crystal-slab--interactive text-white text-[10px] font-black font-mono flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    title="Toggle Sort Direction (High-to-Low or Low-to-High)"
                  >
                    <CrystalFacetsOverlay />
                    <ArrowUpDown className="w-3 h-3 text-[#5efce8]" />
                    <span>{sortDirection === "desc" ? "HIGH → LOW" : "LOW → HIGH"}</span>
                  </button>

                  {/* SB Score Quant Rating */}
                  {(() => {
                    const avail = sortAvailability.signal;
                    return (
                      <button
                        type="button"
                        data-testid="sort-chip-signal"
                        data-sort-unavailable={!avail.available ? "true" : "false"}
                        disabled={!avail.available}
                        aria-disabled={!avail.available}
                        onClick={() => {
                          if (!avail.available) return;
                          triggerHaptic("selection");
                          if (sortField === "signal") {
                            setSortDirection(sortDirection === "desc" ? "asc" : "desc");
                          } else {
                            setSortField("signal");
                            setSortDirection("desc");
                          }
                        }}
                        className={`sb-x-chip sb-crystal-slab ${
                          !avail.available
                            ? "sb-crystal-slab--diamond sb-sort-chip--unavailable"
                            : sortField === "signal"
                              ? "sb-crystal-slab--cyan sb-crystal-slab--active"
                              : "sb-crystal-slab--diamond"
                        } sb-crystal-slab--cut-sm sb-crystal-slab--interactive text-white font-black text-[11px] font-mono flex items-center gap-1.5 whitespace-nowrap`}
                        title={avail.available ? `Sort by Stock Bloc Quant Score (${avail.validCount}/${avail.totalCount} live)` : avail.reason || "Data unavailable"}
                      >
                        <CrystalFacetsOverlay />
                        <Sparkles className="w-3.5 h-3.5 text-[#5efce8]" />
                        <span>{avail.available ? "SB Score" : "SB Score · N/A"}</span>
                      </button>
                    );
                  })()}

                  {/* Top Gainers */}
                  {(() => {
                    const avail = sortAvailability.changePercent;
                    return (
                      <button
                        type="button"
                        data-testid="sort-chip-gainers"
                        data-sort-unavailable={!avail.available ? "true" : "false"}
                        disabled={!avail.available}
                        aria-disabled={!avail.available}
                        onClick={() => {
                          if (!avail.available) return;
                          triggerHaptic("selection");
                          setSortField("changePercent");
                          setSortDirection("desc");
                        }}
                        className={`sb-x-chip sb-crystal-slab ${
                          !avail.available
                            ? "sb-crystal-slab--diamond sb-sort-chip--unavailable"
                            : sortField === "changePercent" && sortDirection === "desc"
                              ? "sb-crystal-slab--emerald sb-crystal-slab--active"
                              : "sb-crystal-slab--diamond"
                        } sb-crystal-slab--cut-sm sb-crystal-slab--interactive text-white font-black text-[11px] font-mono flex items-center gap-1 whitespace-nowrap`}
                        title={avail.available ? `Sort by Top Gainers (${avail.validCount}/${avail.totalCount} live)` : avail.reason || "Data unavailable"}
                      >
                        <CrystalFacetsOverlay />
                        <TrendingUp className="w-3.5 h-3.5 text-emerald-300" />
                        <span>{avail.available ? "Gainers" : "Gainers · N/A"}</span>
                      </button>
                    );
                  })()}

                  {/* Top Losers */}
                  {(() => {
                    const avail = sortAvailability.changePercent;
                    return (
                      <button
                        type="button"
                        data-testid="sort-chip-losers"
                        data-sort-unavailable={!avail.available ? "true" : "false"}
                        disabled={!avail.available}
                        aria-disabled={!avail.available}
                        onClick={() => {
                          if (!avail.available) return;
                          triggerHaptic("selection");
                          setSortField("changePercent");
                          setSortDirection("asc");
                        }}
                        className={`sb-x-chip sb-crystal-slab ${
                          !avail.available
                            ? "sb-crystal-slab--diamond sb-sort-chip--unavailable"
                            : sortField === "changePercent" && sortDirection === "asc"
                              ? "sb-crystal-slab--crimson sb-crystal-slab--active"
                              : "sb-crystal-slab--diamond"
                        } sb-crystal-slab--cut-sm sb-crystal-slab--interactive text-white font-black text-[11px] font-mono flex items-center gap-1 whitespace-nowrap`}
                        title={avail.available ? `Sort by Top Losers (${avail.validCount}/${avail.totalCount} live)` : avail.reason || "Data unavailable"}
                      >
                        <CrystalFacetsOverlay />
                        <TrendingUp className="w-3.5 h-3.5 rotate-180 text-rose-400" />
                        <span>{avail.available ? "Losers" : "Losers · N/A"}</span>
                      </button>
                    );
                  })()}

                  {/* Volume */}
                  {(() => {
                    const avail = sortAvailability.volume;
                    return (
                      <button
                        type="button"
                        data-testid="sort-chip-volume"
                        data-sort-unavailable={!avail.available ? "true" : "false"}
                        disabled={!avail.available}
                        aria-disabled={!avail.available}
                        onClick={() => {
                          if (!avail.available) return;
                          triggerHaptic("selection");
                          if (sortField === "volume") {
                            setSortDirection(sortDirection === "desc" ? "asc" : "desc");
                          } else {
                            setSortField("volume");
                            setSortDirection("desc");
                          }
                        }}
                        className={`sb-x-chip sb-crystal-slab ${
                          !avail.available
                            ? "sb-crystal-slab--diamond sb-sort-chip--unavailable"
                            : sortField === "volume"
                              ? "sb-crystal-slab--cyan sb-crystal-slab--active"
                              : "sb-crystal-slab--diamond"
                        } sb-crystal-slab--cut-sm sb-crystal-slab--interactive text-white font-black text-[11px] font-mono flex items-center gap-1 whitespace-nowrap`}
                        title={avail.available ? `Sort by Trading Volume (${avail.validCount}/${avail.totalCount} live)` : avail.reason || "Data unavailable"}
                      >
                        <CrystalFacetsOverlay />
                        <BarChart3 className="w-3.5 h-3.5 text-[#5efce8]" />
                        <span>{avail.available ? "Volume" : "Volume · N/A"}</span>
                      </button>
                    );
                  })()}

                  {/* RSI (14) */}
                  {(() => {
                    const avail = sortAvailability.rsi;
                    return (
                      <button
                        type="button"
                        data-testid="sort-chip-rsi"
                        data-sort-unavailable={!avail.available ? "true" : "false"}
                        disabled={!avail.available}
                        aria-disabled={!avail.available}
                        onClick={() => {
                          if (!avail.available) return;
                          triggerHaptic("selection");
                          if (sortField === "rsi") {
                            setSortDirection(sortDirection === "desc" ? "asc" : "desc");
                          } else {
                            setSortField("rsi");
                            setSortDirection("desc");
                          }
                        }}
                        className={`sb-x-chip sb-crystal-slab ${
                          !avail.available
                            ? "sb-crystal-slab--diamond sb-sort-chip--unavailable"
                            : sortField === "rsi"
                              ? "sb-crystal-slab--sapphire sb-crystal-slab--active"
                              : "sb-crystal-slab--diamond"
                        } sb-crystal-slab--cut-sm sb-crystal-slab--interactive text-white font-black text-[11px] font-mono flex items-center gap-1 whitespace-nowrap`}
                        title={avail.available ? `Sort by Canonical RSI(14) (${avail.validCount}/${avail.totalCount} live)` : avail.reason || "Data unavailable"}
                      >
                        <CrystalFacetsOverlay />
                        <Activity className="w-3.5 h-3.5 text-sky-300" />
                        <span>{avail.available ? "RSI" : "RSI · N/A"}</span>
                      </button>
                    );
                  })()}

                  {/* Volatility */}
                  {(() => {
                    const avail = sortAvailability.volatility;
                    return (
                      <button
                        type="button"
                        data-testid="sort-chip-volatility"
                        data-sort-unavailable={!avail.available ? "true" : "false"}
                        disabled={!avail.available}
                        aria-disabled={!avail.available}
                        onClick={() => {
                          if (!avail.available) return;
                          triggerHaptic("selection");
                          if (sortField === "volatility") {
                            setSortDirection(sortDirection === "desc" ? "asc" : "desc");
                          } else {
                            setSortField("volatility");
                            setSortDirection("desc");
                          }
                        }}
                        className={`sb-x-chip sb-crystal-slab ${
                          !avail.available
                            ? "sb-crystal-slab--diamond sb-sort-chip--unavailable"
                            : sortField === "volatility"
                              ? "sb-crystal-slab--teal sb-crystal-slab--active"
                              : "sb-crystal-slab--diamond"
                        } sb-crystal-slab--cut-sm sb-crystal-slab--interactive text-white font-black text-[11px] font-mono flex items-center gap-1 whitespace-nowrap`}
                        title={avail.available ? `Sort by Annualized Volatility (${avail.validCount}/${avail.totalCount} live)` : avail.reason || "Data unavailable"}
                      >
                        <CrystalFacetsOverlay />
                        <Zap className="w-3.5 h-3.5 text-teal-300" />
                        <span>{avail.available ? "Volatility" : "Volatility · N/A"}</span>
                      </button>
                    );
                  })()}

                  {/* Price */}
                  {(() => {
                    const avail = sortAvailability.price;
                    return (
                      <button
                        type="button"
                        data-testid="sort-chip-price"
                        data-sort-unavailable={!avail.available ? "true" : "false"}
                        disabled={!avail.available}
                        aria-disabled={!avail.available}
                        onClick={() => {
                          if (!avail.available) return;
                          triggerHaptic("selection");
                          if (sortField === "price") {
                            setSortDirection(sortDirection === "desc" ? "asc" : "desc");
                          } else {
                            setSortField("price");
                            setSortDirection("desc");
                          }
                        }}
                        className={`sb-x-chip sb-crystal-slab ${
                          !avail.available
                            ? "sb-crystal-slab--diamond sb-sort-chip--unavailable"
                            : sortField === "price"
                              ? "sb-crystal-slab--cyan sb-crystal-slab--active"
                              : "sb-crystal-slab--diamond"
                        } sb-crystal-slab--cut-sm sb-crystal-slab--interactive text-white font-black text-[11px] font-mono flex items-center gap-1 whitespace-nowrap`}
                        title={avail.available ? `Sort by Share Price (${avail.validCount}/${avail.totalCount} live)` : avail.reason || "Data unavailable"}
                      >
                        <CrystalFacetsOverlay />
                        <DollarSign className="w-3.5 h-3.5 text-[#5efce8]" />
                        <span>{avail.available ? "Price" : "Price · N/A"}</span>
                      </button>
                    );
                  })()}

                  {/* Market Cap — automatically disabled with honest "Data unavailable" when feed lacks market_cap */}
                  {(() => {
                    const avail = sortAvailability.marketCap;
                    return (
                      <button
                        type="button"
                        data-testid="sort-chip-marketCap"
                        data-sort-unavailable={!avail.available ? "true" : "false"}
                        disabled={!avail.available}
                        aria-disabled={!avail.available}
                        onClick={() => {
                          if (!avail.available) return;
                          triggerHaptic("selection");
                          if (sortField === "marketCap") {
                            setSortDirection(sortDirection === "desc" ? "asc" : "desc");
                          } else {
                            setSortField("marketCap");
                            setSortDirection("desc");
                          }
                        }}
                        className={`sb-x-chip sb-crystal-slab ${
                          !avail.available
                            ? "sb-crystal-slab--diamond sb-sort-chip--unavailable"
                            : sortField === "marketCap"
                              ? "sb-crystal-slab--cyan sb-crystal-slab--active"
                              : "sb-crystal-slab--diamond"
                        } sb-crystal-slab--cut-sm sb-crystal-slab--interactive text-white font-black text-[11px] font-mono flex items-center gap-1 whitespace-nowrap`}
                        title={avail.available ? `Sort by Market Cap (${avail.validCount}/${avail.totalCount} live)` : avail.reason || "Data unavailable"}
                      >
                        <CrystalFacetsOverlay />
                        <DollarSign className="w-3.5 h-3.5 text-[#5efce8]" />
                        <span>{avail.available ? "Market Cap" : "Market Cap · Data unavailable"}</span>
                      </button>
                    );
                  })()}

                  {/* Audited Fundamental Metrics: P/E, Dividend, Beta, Short Int — real official feeds, honest Data unavailable when absent */}
                  {(
                    [
                      { field: "peRatio" as const, label: "P/E", defaultDir: "asc" as const },
                      { field: "dividendYield" as const, label: "Dividend", defaultDir: "desc" as const },
                      { field: "beta" as const, label: "Beta", defaultDir: "desc" as const },
                      { field: "shortInterest" as const, label: "Short Int", defaultDir: "desc" as const },
                    ] as const
                  ).map(({ field, label, defaultDir }) => {
                    const avail = sortAvailability[field];
                    return (
                      <button
                        key={field}
                        type="button"
                        data-testid={`sort-chip-${field}`}
                        data-sort-unavailable={!avail.available ? "true" : "false"}
                        disabled={!avail.available}
                        aria-disabled={!avail.available}
                        onClick={() => {
                          if (!avail.available) return;
                          triggerHaptic("selection");
                          if (sortField === field) {
                            setSortDirection(sortDirection === "desc" ? "asc" : "desc");
                          } else {
                            setSortField(field);
                            setSortDirection(defaultDir);
                          }
                        }}
                        className={`sb-x-chip sb-crystal-slab ${
                          !avail.available
                            ? "sb-crystal-slab--diamond sb-sort-chip--unavailable"
                            : sortField === field
                              ? "sb-crystal-slab--cyan sb-crystal-slab--active"
                              : "sb-crystal-slab--diamond"
                        } sb-crystal-slab--cut-sm sb-crystal-slab--interactive text-white font-black text-[11px] font-mono flex items-center gap-1 whitespace-nowrap`}
                        title={avail.available ? `Sort by ${label} (${avail.validCount}/${avail.totalCount} live)` : avail.reason || "Data unavailable"}
                      >
                        <CrystalFacetsOverlay />
                        <span>{avail.available ? label : `${label} · Data unavailable`}</span>
                      </button>
                    );
                  })}

                  {/* Export CSV */}
                  <button
                    type="button"
                    onClick={handleExportWatchlistCsv}
                    data-testid="export-watchlist-csv"
                    className="sb-x-chip sb-crystal-slab sb-crystal-slab--emerald sb-crystal-slab--cut-sm sb-crystal-slab--interactive text-white font-black text-[11px] font-mono flex items-center gap-1 cursor-pointer whitespace-nowrap active:scale-95"
                    title="Export Watchlist to CSV File"
                  >
                    <CrystalFacetsOverlay />
                    <Download className="w-3.5 h-3.5 text-emerald-300" />
                    <span>CSV</span>
                  </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Open Command-Space Watchlist Stage (generous dock + Safari bar bottom clearance so last card VOL, RSI & titles sit fully above dock) */}
            <div
              data-testid="watchlist-crystal-stage"
              className="relative w-full max-w-full min-w-0 overflow-x-clip mt-1.5 bg-transparent min-h-[140px] px-1 sm:px-2 pt-1 pb-[calc(15rem+env(safe-area-inset-bottom,34px))] sm:pb-56 transition-all duration-300"
            >
              <div
                data-testid="watchlist-crystal-grid"
                className="relative z-10 w-full max-w-full min-w-0 grid grid-cols-1 lg:grid-cols-2 min-[1600px]:grid-cols-3 gap-3 sm:gap-3.5 lg:gap-4 items-stretch"
              >

              <AnimatePresence mode="popLayout">
                {sortedWatchlistEntries.length > 0 ? (
                  sortedWatchlistEntries.map((entry, index) => (
                    <StockCard
                      key={entry.stock.symbol}
                      index={index}
                      stock={entry.stock}
                      activeSortBadge={entry.badge}
                      onSelect={setSelectedStock}
                      onTogglePin={handleTogglePin}
                      onShare={handleOpenShareStock}
                      onAiAnalyze={handleAiAnalyzeStock}
                      onOpenNewsFeed={() => {
                        setActiveTab("youtube");
                      }}
                      onRemove={handleRemoveStock}
                      isSyncing={isSyncingLiveQuotes}
                      onOpenBrokerages={(st) => handleOpenBrokerage(st)}
                    />
                  ))
                ) : (
                  <div className="p-12 text-center text-neutral-500 space-y-3">
                    <p className="text-sm font-semibold">
                      {stocks.length === 0
                        ? "Your Watchlist is empty."
                        : "No tickers found for search or category."}
                    </p>
                    {stocks.length === 0 ? (
                      <button
                        onClick={() => {
                          setStocks(INITIAL_STOCKS);
                          setSelectedCategory("all");
                          handleSyncLiveQuotes();
                          triggerHaptic("success");
                        }}
                        className="px-4 py-2 rounded-xl bg-cyan-500 text-black font-extrabold text-xs shadow-lg shadow-cyan-500/20 active:scale-95 transition-all cursor-pointer"
                      >
                        Restore Default Watchlist
                      </button>
                    ) : (
                      <button
                        onClick={() => {
                          setSearchQuery("");
                          setSelectedCategory("all");
                        }}
                        className="text-xs text-cyan-400 underline font-bold cursor-pointer"
                      >
                        Reset Filters
                      </button>
                    )}
                  </div>
                )}
              </AnimatePresence>
              </div>
            </div>
          </div>
        )}

        {activeTab === "heatmap" && (
          <HeatmapView stocks={stocks} onSelectStock={setSelectedStock} />
        )}

        {[
          "intelligence",
          "earnings",
          "rankings",
          "ipos",
          "ma",
          "regulatory",
          "hedge_funds",
          "report_repository",
        ].includes(activeTab) && (
          <div className="p-4">
            <MarketIntelligenceHub
              initialSubTab={
                ([
                  "earnings",
                  "rankings",
                  "ipos",
                  "ma",
                  "regulatory",
                  "hedge_funds",
                  "report_repository",
                ].includes(activeTab)
                  ? activeTab
                  : "report_repository") as IntelligenceSubTab
              }
              onSubTabChange={(subTab) => setActiveTab(subTab)}
              stocks={stocks}
              activeTicker={selectedStock}
            />
          </div>
        )}

        {activeTab === "macro" && (
          <MacroBriefingHub
            stocks={stocks}
            onSelectTicker={(symbol) => {
              const matched = stocks.find(
                (s) => s.symbol.toUpperCase() === symbol.toUpperCase()
              );
              if (matched) {
                setSelectedStock(matched);
              } else {
                setSearchQuery(symbol);
                setActiveTab("watchlist");
              }
            }}
          />
        )}

        {activeTab === "war_gov_ufo" && (
          <div className="p-4">
            <WarGovUfoHub
              allStocks={stocks}
              onSelectStock={(stock) => setSelectedStock(stock)}
            />
          </div>
        )}

        {activeTab === "labs" && <LabsHub onSelectTab={handleSelectTab} />}

        {activeTab === "dyson_swarm" && (
          <LabsChrome activeTab="dyson_swarm" onSelectTab={handleSelectTab}>
            <DysonSwarmHub
              allStocks={stocks}
              onSelectStock={setSelectedStock}
              onSelectTab={handleSelectTab}
            />
          </LabsChrome>
        )}

        {activeTab === "satellite_map" && (
          <LabsChrome activeTab="satellite_map" onSelectTab={handleSelectTab}>
            <SatelliteMapHub
              onNavigateTab={handleSelectTab}
              onSelectStock={setSelectedStock}
            />
          </LabsChrome>
        )}

        {activeTab === "labs_forecasts" && (
          <LabsChrome activeTab="labs_forecasts" onSelectTab={handleSelectTab}>
            <LabsForecastsView
              allStocks={stocks}
              onSelectStock={setSelectedStock}
            />
          </LabsChrome>
        )}

        {activeTab === "labs_backtest" && (
          <LabsChrome activeTab="labs_backtest" onSelectTab={handleSelectTab}>
            <LabsBacktestView />
          </LabsChrome>
        )}

        {activeTab === "labs_research" && (
          <LabsChrome activeTab="labs_research" onSelectTab={handleSelectTab}>
            <LabsResearchView
              allStocks={stocks}
              onSelectStock={setSelectedStock}
            />
          </LabsChrome>
        )}

        {activeTab === "labs_arena" && (
          <LabsChrome activeTab="labs_arena" onSelectTab={handleSelectTab}>
            <LabsArenaView onSelectTab={handleSelectTab} />
          </LabsChrome>
        )}

        {activeTab === "the_arena" && (
          <TheArenaHub
            onMissionActiveChange={setIsArenaLiveMission}
            onOpenAuth={() => setIsAuthOpen(true)}
            onNavigateHome={() => handleSelectTab("what_changed")}
          />
        )}

        {activeTab === "vacancy_empire" && (
          <div className="p-2 sm:p-4 w-full">
            <VacancyEmpireGame />
          </div>
        )}

        {activeTab === "real_estate" && (
          <RealEstateHub
            reitStocks={reitStocks}
            onSelectTab={handleSelectTab}
            onSelectStock={setSelectedStock}
          />
        )}

        {activeTab === "small_business" && <SmallBusinessHub />}

        {activeTab === "credit" && <CreditBuildingHub />}

        {activeTab === "youtube" && <YouTubeHub />}

        {activeTab === "news" && <NewsHub onNavigateTab={handleSelectTab} />}

        {activeTab === "terminal_guide" && (
          <TerminalGuideHub
            onOpenTerminal={handleOpenBloombergTerminal}
            onNavigateTab={handleSelectTab}
          />
        )}
        
        {activeTab === "education" && (
          <EducationHub onSelectTab={handleSelectTab} />
        )}

        {activeTab === "ai_basics" && (
          <AiBasicsHub onSelectTab={handleSelectTab} />
        )}

        {activeTab === "ai_glossary" && (
          <AiGlossaryHub onSelectTab={handleSelectTab} />
        )}

        {activeTab === "mit_courses" && (
          <MitCoursesHub onSelectTab={handleSelectTab} />
        )}

        {activeTab === "investopedia" && (
          <div className="p-4">
            <InvestopediaTab
              stocks={stocks}
              initialTicker={selectedStock}
              onSelectStock={(stock) => setSelectedStock(stock)}
            />
          </div>
        )}

        {(activeTab === "ai_insights" || activeTab === "ai_revolution") && (
          <AiRevolutionHub
            initialTab={activeTab === "ai_insights" ? "intent_engine" : "tools"}
            onSelectTab={handleSelectTab}
          />
        )}

        {activeTab === "playbooks" && (
          <PlaybooksHub
            onSelectTab={handleSelectTab}
          />
        )}

        {activeTab === "pricing" && (
          <div className="p-3 sm:p-6 pb-[calc(6.5rem+env(safe-area-inset-bottom,16px))] sm:pb-24 overflow-x-clip max-w-full">
            <ProductStorePricing
              onSelectTab={handleSelectTab}
              onSuccessCheckout={(sessionId) => {
                handleSelectTab("checkout_success");
              }}
            />
          </div>
        )}

        {activeTab === "checkout_success" && (
          <div className="p-4 sm:p-6">
            <CheckoutSuccess onSelectTab={handleSelectTab} />
          </div>
        )}

        {activeTab === "my_bloc" && (
          <MyBlocDashboard
            stocks={stocks}
            onSelectStock={(stk) => {
              setSelectedStock(stk);
              setActiveTab("watchlist");
            }}
            onSelectTab={handleSelectTab}
            onOpenAuth={() => setIsAuthOpen(true)}
          />
        )}

        {activeTab === "community" && (
          <CommunityHub
            onOpenAuth={() => setIsAuthOpen(true)}
            onNavigateTab={handleSelectTab}
          />
        )}

        {activeTab === "brand" && (
          <BrandLandingHub
            onSelectTab={handleSelectTab}
            onOpenLinktree={() => setIsBrandLinktreeOpen(true)}
          />
        )}


        {activeTab === "docs" && <DocsHub />}

        {activeTab === "developers" && <DeveloperPortal onNavigateTab={handleSelectTab} />}
        {activeTab === "developer_earnings" && <DeveloperEarnings onNavigateTab={handleSelectTab} onOpenAuth={() => setIsAuthOpen(true)} />}
        {activeTab === "agents" && <AgentDirectory onNavigateTab={handleSelectTab} />}
        {activeTab === "agent_exchange" && <AgentExchange onNavigateTab={handleSelectTab} onOpenAuth={() => setIsAuthOpen(true)} />}
        {activeTab === "agent_profile" && <AgentProfile onNavigateTab={handleSelectTab} />}
        {activeTab === "agent_feed" && <AgentFeed onNavigateTab={handleSelectTab} />}
        {activeTab === "agent_join" && <AgentLandingPage onNavigate={handleSelectTab} onOpenAuth={() => setIsAuthOpen(true)} />}
        {activeTab === "developer_docs" && <DeveloperDocs onNavigateTab={handleSelectTab} />}
        {activeTab === "web3_dot_btc" && <DotBtcWeb3Hub onNavigateTab={handleSelectTab} />}
        {activeTab === "compare" && <ComparisonView />}
        {activeTab === "benchmark" && <BenchmarkPage onSelectTab={handleSelectTab} />}
        {activeTab === "build_hire" && <BuildHirePage onSelectTab={handleSelectTab} />}
        {activeTab === "auth_pair" && (
          <QrApprovePage
            onOpenAuth={() => setIsAuthOpen(true)}
            onSelectTab={handleSelectTab}
          />
        )}
        {activeTab === "bloc" && <BlocMembershipPage />}
        {activeTab === "terms" && <TermsOfServicePage />}
        {activeTab === "privacy" && <PrivacyPolicyPage />}
        </Suspense>
      </main>

      {/* Global Disclaimer Bar above Footer so scroll-end clears the floating dock cleanly */}
      {!isReducedChromeRoute && activeTab !== "what_changed" && !(isArenaRoute && isArenaLiveMission) && (
        <GlobalDisclaimerBar onOpenDisclaimerModal={() => setIsDisclaimerOpen(true)} />
      )}

      {/* Institutional Footer (hidden during live Arena mission so mobile mission fits exact 100dvh with zero scroll) */}
      {!(isArenaRoute && isArenaLiveMission) && (
        <Footer
          onSelectTab={handleSelectTab}
          onOpenLinktree={() => setIsBrandLinktreeOpen(true)}
          onOpenDataStatus={() => setIsDataStatusOpen(true)}
          onOpenAiCopilot={() => setIsAiCopilotOpen(true)}
        />
      )}
      </div>

      <Suspense fallback={null}>
        {/* Full Disclaimer Modal */}
        <DisclaimerModal
          isOpen={isDisclaimerOpen}
          onClose={() => setIsDisclaimerOpen(false)}
        />

      {/* Search Drawer Modal */}
      {isSearchOpen && (
        <div role="dialog" aria-modal="true" aria-label="Search tickers" className="fixed inset-0 z-50 flex items-start justify-center pt-16 px-4 bg-black/80 backdrop-blur-xl">
          <div className="sb-liquid-glass-modal w-full max-w-lg rounded-3xl p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2 flex-1">
                <Search className="w-4 h-4 text-cyan-400" />
                <input
                  type="text"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search BTC, ASML, SKHY, BE, PLPC, POET..."
                  className="w-full bg-transparent text-sm font-medium text-white placeholder-neutral-400 focus:outline-none"
                />
              </div>
              <button
                onClick={() => setIsSearchOpen(false)}
                aria-label="Close search"
                className="sb-hologlass-btn sb-hologlass-btn--teal min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-[300px] overflow-y-auto custom-scrollbar space-y-1">
              {stocks
                .filter(
                  (s) =>
                    s.symbol
                      .toLowerCase()
                      .includes(searchQuery.toLowerCase()) ||
                    s.name.toLowerCase().includes(searchQuery.toLowerCase()),
                )
                .slice(0, 8)
                .map((s, idx) => {
                  const isPending = Boolean(s.quotePending) || !Number.isFinite(s.price) || s.price <= 0;
                  return (
                    <div
                      key={`${s.symbol}-${idx}`}
                      onClick={() => {
                        setIsSearchOpen(false);
                        setIsCommandPaletteOpen(false);
                        setSelectedStock(s);
                      }}
                      className="p-3 rounded-xl hover:bg-white/10 flex items-center justify-between cursor-pointer"
                    >
                      <div>
                        <span className="font-bold text-white text-sm block">
                          {s.symbol}
                        </span>
                        <span className="text-xs text-neutral-400">{s.name}</span>
                      </div>
                      <span className="font-mono font-bold text-xs text-white">
                        {isPending
                          ? s.symbol === "ANT"
                            ? "Private"
                            : "Loading…"
                          : `$${
                              s.price >= 1000
                                ? s.price.toLocaleString("en-US", {
                                    minimumFractionDigits: 2,
                                    maximumFractionDigits: 2,
                                  })
                                : s.price.toFixed(2)
                            }`}
                      </span>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* Stock Detail Modal */}
      <StockDetailModal
        stock={resolvedSelectedStock}
        onClose={() => setSelectedStock(null)}
        onTogglePin={handleTogglePin}
        onShare={handleOpenShareStock}
        onOpenBloombergTerminal={(st) => {
          setSelectedStock(st);
          setIsBloombergTerminalOpen(true);
        }}
        onOpenBrokerages={(st) => handleOpenBrokerage(st)}
      />

      {/* Copilot Drawer Modal */}
      <AiCopilotModal
        isOpen={isAiCopilotOpen}
        onClose={() => setIsAiCopilotOpen(false)}
        activeTicker={resolvedSelectedStock?.symbol}
      />

      {/* Stock Bloc Brand Linktree Modal */}
      <BrandLinktreeModal
        isOpen={isBrandLinktreeOpen}
        onClose={() => setIsBrandLinktreeOpen(false)}
      />

      {/* Social Share Snapshot Modal */}
      <SocialShareModal
        stock={shareStock}
        target={shareTarget}
        isOpen={isShareModalOpen}
        onClose={() => {
          setIsShareModalOpen(false);
          setShareStock(null);
          setShareTarget(null);
        }}
      />

      {/* Firebase Authentication & Storage Modal */}
      <AuthModal isOpen={isAuthOpen} onClose={() => setIsAuthOpen(false)} />
      <UsernamePromptModal />
      <NewUserOnboardingModal onNavigateTab={handleSelectTab} />

      {/* SB Terminal Workstation Modal */}
      <BloombergTerminalModal
        isOpen={isBloombergTerminalOpen}
        onClose={handleCloseBloombergTerminal}
        stocks={stocks}
        selectedStock={resolvedSelectedStock}
      />

      {/* Brokerage Referral Affiliate Network Modal */}
      <BrokerageAffiliateModal
        stock={brokerageStock}
        isOpen={isBrokerageModalOpen}
        onClose={() => setIsBrokerageModalOpen(false)}
      />

      {/* Command Palette Modal (Cmd+K) */}
      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        onSelectTab={handleSelectTab}
        onSelectStock={(stk) => {
          setIsCommandPaletteOpen(false);
          setIsSearchOpen(false);
          setSelectedStock(stk);
        }}
        stocks={stocks}
        onOpenAiCopilot={() => {
          setIsCommandPaletteOpen(false);
          setIsAiCopilotOpen(true);
        }}
      />

      {/* Data Status Audit Panel Modal */}
      <DataStatusPanel
        isOpen={isDataStatusOpen}
        onClose={() => setIsDataStatusOpen(false)}
        lastSyncTime={lastSyncTime}
      />

      {/* Stock Bloc Mission & Business Model Hub Modal */}
      <MissionHubModal
        isOpen={isMissionHubOpen}
        onClose={() => setIsMissionHubOpen(false)}
        onSelectTab={handleSelectTab}
        onOpenAuth={() => setIsAuthOpen(true)}
      />

      </Suspense>

      {/* Floating Bottom Navigation - Demoted on agents, agent_feed, and pricing */}
      <BottomNav
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        onOpenTerminal={handleOpenBloombergTerminal}
        isTerminalOpen={isBloombergTerminalOpen}
        demoted={isReducedChromeRoute}
        hideOnDesktop={isArenaRoute}
        magmaMode={magmaMode}
      />
    </div>
  );
}

export default App;
