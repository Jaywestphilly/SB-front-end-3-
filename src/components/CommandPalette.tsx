import React, { useState, useEffect, useMemo, useRef } from "react";
import { motion } from "motion/react";
import {
  Search,
  X,
  TrendingUp,
  Building2,
  ShieldCheck,
  Orbit,
  ShieldAlert,
  Layers,
  Sparkles,
  Command,
  ArrowRight,
  FileText,
  Calculator,
  UserCheck,
  Bookmark,
  Radio,
  ExternalLink,
  Bot,
  Globe,
  Terminal,
  Code2,
  FlaskConical,
} from "lucide-react";
import { ViewTab, StockTicker } from "../types";
import { triggerHaptic } from "../utils/haptics";
import { formatQuoteDelayedLabel } from "../utils/timeUtils";

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectTab: (tab: ViewTab) => void;
  onSelectStock?: (stock: StockTicker) => void;
  stocks?: StockTicker[];
  onOpenAiCopilot?: () => void;
}

interface CommandItem {
  id: string;
  title: string;
  subtitle: string;
  keywords?: string;
  category: "Ticker" | "Hub" | "Labs" | "13F Fund" | "REIT" | "Tool" | "Defense" | "UAP Doc";
  icon: React.ReactNode;
  action: () => void;
  badgeColor: string;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  onSelectTab,
  onSelectStock,
  stocks = [],
  onOpenAiCopilot,
}) => {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery("");
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  // Pre-defined Quick Navigation Items
  const navHubItems: CommandItem[] = useMemo(
    () => [
      {
        id: "hub-my-bloc",
        title: "My Bloc Dashboard",
        subtitle: "Personal portfolio, saved watchlists, and alert center",
        category: "Hub",
        icon: <UserCheck className="w-4 h-4 text-cyan-400" />,
        action: () => onSelectTab("my_bloc"),
        badgeColor: "bg-cyan-500/20 text-cyan-300 border-cyan-500/40",
      },
      {
        id: "hub-watchlist",
        title: "Quant Watchlist & RSI Tsunami",
        subtitle: "Real-time market momentum and RSI extremes",
        category: "Hub",
        icon: <TrendingUp className="w-4 h-4 text-emerald-400" />,
        action: () => onSelectTab("watchlist"),
        badgeColor: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
      },
      {
        id: "hub-13f",
        title: "13F Hedge Fund Intel",
        subtitle: "SEC EDGAR quarterly filings from Berkshire, Citadel & Pershing",
        category: "13F Fund",
        icon: <Layers className="w-4 h-4 text-purple-400" />,
        action: () => onSelectTab("intelligence"),
        badgeColor: "bg-purple-500/20 text-purple-300 border-purple-500/40",
      },
      {
        id: "hub-credit",
        title: "Credit 800+ Mastery",
        subtitle: "Utilization simulator, dispute guide & business credit",
        category: "Tool",
        icon: <ShieldCheck className="w-4 h-4 text-emerald-400" />,
        action: () => onSelectTab("credit"),
        badgeColor: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
      },
      {
        id: "hub-re estate",
        title: "Real Estate & REITs",
        subtitle: "DSCR calculator, Cap Rates, Cash-on-Cash & REIT comparison",
        category: "REIT",
        icon: <Building2 className="w-4 h-4 text-amber-400" />,
        action: () => onSelectTab("real_estate"),
        badgeColor: "bg-amber-500/20 text-amber-300 border-amber-500/40",
      },
      {
        id: "hub-labs",
        title: "Stock Bloc Labs",
        subtitle: "Experimental tools: Dyson Swarm, Brier Forecasts, Backtest, Research & Arena",
        keywords: "labs experimental dyson forecasts backtest research arena leaderboard",
        category: "Labs",
        icon: <FlaskConical className="w-4 h-4 text-cyan-400" />,
        action: () => onSelectTab("labs"),
        badgeColor: "bg-cyan-500/20 text-cyan-300 border-cyan-500/40",
      },
      {
        id: "hub-dyson",
        title: "Labs: Dyson Swarm & Orbital Telemetry",
        subtitle: "Space solar, orbital launch cadence & energy infrastructure",
        category: "Labs",
        icon: <Orbit className="w-4 h-4 text-teal-400" />,
        action: () => onSelectTab("dyson_swarm"),
        badgeColor: "bg-teal-500/20 text-teal-300 border-teal-500/40",
      },
      {
        id: "hub-war-gov",
        title: "War.Gov Aerospace & UAP Records",
        subtitle: "Defense equities (LMT, RTX, PLTR) & declassified documents",
        category: "Defense",
        icon: <ShieldAlert className="w-4 h-4 text-rose-400" />,
        action: () => onSelectTab("war_gov_ufo"),
        badgeColor: "bg-rose-500/20 text-rose-300 border-rose-500/40",
      },
      {
        id: "hub-youtube",
        title: "Quant Video Briefings",
        subtitle: "Curated macroeconomic & trading breakdown video feeds",
        category: "Hub",
        icon: <Radio className="w-4 h-4 text-red-400" />,
        action: () => onSelectTab("youtube"),
        badgeColor: "bg-red-500/20 text-red-300 border-red-500/40",
      },
      {
        id: "hub-free-game",
        title: "Free Game & Strategy Glossary",
        subtitle: "Investopedia concepts, strategy blueprints & market terms",
        category: "Hub",
        icon: <FileText className="w-4 h-4 text-cyan-400" />,
        action: () => onSelectTab("investopedia"),
        badgeColor: "bg-cyan-500/20 text-cyan-300 border-cyan-500/40",
      },
      {
        id: "hub-ai-copilot",
        title: "Gemini AI Copilot",
        subtitle: "Launch real-time market copilot chat grounded in live quotes",
        category: "Tool",
        icon: <Sparkles className="w-4 h-4 text-cyan-400" />,
        action: () => {
          if (onOpenAiCopilot) onOpenAiCopilot();
          else onSelectTab("ai_revolution");
        },
        badgeColor: "bg-cyan-500/20 text-cyan-300 border-cyan-500/40",
      },
      {
        id: "hub-labs-arena",
        title: "Labs: Agent Arena & Leaderboard",
        subtitle: "Public agent benchmark leaderboard & verified Brier records",
        category: "Labs",
        icon: <Globe className="w-4 h-4 text-cyan-400" />,
        action: () => onSelectTab("labs_arena"),
        badgeColor: "bg-cyan-500/20 text-cyan-300 border-cyan-500/40",
      },
      {
        id: "hub-labs-forecasts",
        title: "Labs: Brier Forecasts",
        subtitle: "Probabilistic price-target forecasts & Brier calibration ledger",
        category: "Labs",
        icon: <Bot className="w-4 h-4 text-purple-400" />,
        action: () => onSelectTab("labs_forecasts"),
        badgeColor: "bg-purple-500/20 text-purple-300 border-purple-500/40",
      },
      {
        id: "hub-labs-backtest",
        title: "Labs: Strategy Backtest & Quant Simulation",
        subtitle: "Evaluate custom allocations via /api/v1/agent/strategy/evaluate",
        category: "Labs",
        icon: <Calculator className="w-4 h-4 text-emerald-400" />,
        action: () => onSelectTab("labs_backtest"),
        badgeColor: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
      },
      {
        id: "hub-labs-research",
        title: "Labs: Research Memos",
        subtitle: "Published research theses, catalysts & risk notes",
        category: "Labs",
        icon: <FileText className="w-4 h-4 text-cyan-400" />,
        action: () => onSelectTab("labs_research"),
        badgeColor: "bg-cyan-500/20 text-cyan-300 border-cyan-500/40",
      },
      {
        id: "hub-dev-portal",
        title: "Developer Portal",
        subtitle: "Register autonomous agents, manage API keys & telemetry",
        category: "Tool",
        icon: <Terminal className="w-4 h-4 text-emerald-400" />,
        action: () => onSelectTab("developers"),
        badgeColor: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
      },
      {
        id: "hub-dev-docs",
        title: "Agent Network API & SDK Docs",
        subtitle: "REST API references, Python SDK examples & manifest.json",
        category: "Tool",
        icon: <Code2 className="w-4 h-4 text-amber-400" />,
        action: () => onSelectTab("developer_docs"),
        badgeColor: "bg-amber-500/20 text-amber-300 border-amber-500/40",
      },
    ],
    [onSelectTab]
  );

  // Stock Items
  const stockItems: CommandItem[] = useMemo(() => {
    return stocks.map((stk) => {
      const isPending = Boolean(stk.quotePending) || !stk.price || stk.price <= 0;
      let catLabel: CommandItem["category"] = "Ticker";
      let color = "bg-[#00f5d4]/15 text-[#00f5d4] border-[#00f5d4]/40";
      if (isPending) {
        color = "bg-amber-500/15 text-amber-300 border-amber-400/45";
      } else if (stk.category === "reits") {
        catLabel = "REIT";
        color = "bg-amber-500/20 text-amber-300 border-amber-500/40";
      } else if (stk.tags.includes("Defense") || stk.tags.includes("GovContract")) {
        catLabel = "Defense";
        color = "bg-rose-500/20 text-rose-300 border-rose-500/40";
      }

      const subtitle = isPending
        ? stk.symbol.toUpperCase() === "ANT"
          ? `${formatQuoteDelayedLabel(stk.lastUpdatedIso)} · IPO $83.00 · Nov 19 Close $97.17 (+17.07%)`
          : formatQuoteDelayedLabel(stk.lastUpdatedIso)
        : `$${stk.price.toFixed(2)} | 24h: ${stk.changePercent >= 0 ? "+" : ""}${stk.changePercent.toFixed(2)}%${stk.rsi !== undefined ? ` | RSI: ${stk.rsi}` : ""}`;

      return {
        id: `stock-${stk.symbol}`,
        title: `${stk.symbol} - ${stk.name}`,
        subtitle,
        keywords: `${stk.symbol} ${stk.name} ${stk.category} ${(stk.tags || []).join(" ")} ${stk.bloc || ""}`,
        category: catLabel,
        icon: <TrendingUp className={`w-4 h-4 ${isPending ? "text-amber-400" : "text-[#00f5d4]"}`} />,
        action: () => {
          if (onSelectStock) {
            onSelectStock(stk);
          } else {
            onSelectTab("watchlist");
          }
        },
        badgeColor: color,
      };
    });
  }, [stocks, onSelectTab, onSelectStock]);

  // Filter items based on query, prioritizing exact ticker symbol matches
  const filteredItems = useMemo(() => {
    const all = [...navHubItems, ...stockItems];
    if (!query.trim()) return all.slice(0, 10);

    const q = query.toLowerCase().trim();
    const matches = all.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.keywords && item.keywords.toLowerCase().includes(q))
    );

    const scoreItem = (item: CommandItem): number => {
      if (item.id.startsWith("stock-")) {
        const sym = item.id.slice("stock-".length).toLowerCase();
        if (sym === q) return 0;
        if (sym.startsWith(q)) return 1;
      }
      if (item.title.toLowerCase().startsWith(q)) return 2;
      if (item.id.startsWith("stock-")) return 3;
      return 4;
    };

    return matches.sort((a, b) => scoreItem(a) - scoreItem(b)).slice(0, 12);
  }, [navHubItems, stockItems, query]);

  const executeItem = (item: CommandItem) => {
    triggerHaptic("selection");
    onClose();
    item.action();
  };

  // Keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % Math.max(1, filteredItems.length));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) =>
        prev === 0 ? Math.max(0, filteredItems.length - 1) : prev - 1
      );
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (filteredItems[selectedIndex]) {
        executeItem(filteredItems[selectedIndex]);
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command Palette"
      data-testid="command-palette-overlay"
      onClick={onClose}
      className="fixed inset-0 z-[70] flex items-start justify-center pt-16 sm:pt-24 px-4 bg-black/80 backdrop-blur-md"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: -8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.14 }}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-2xl bg-[#020608]/95 border border-[#00f5d4]/35 shadow-[0_24px_70px_-14px_rgba(0,0,0,0.95),0_0_40px_-12px_rgba(0,245,212,0.3)] overflow-hidden font-mono text-neutral-100 backdrop-blur-2xl"
      >
        {/* Micro-Beveled Alien Corner Brackets */}
        <span className="pointer-events-none absolute top-0 left-0 w-3 h-3 border-t-2 border-l-2 border-[#00f5d4] z-20" />
        <span className="pointer-events-none absolute top-0 right-0 w-3 h-3 border-t-2 border-r-2 border-[#00f5d4] z-20" />
        <span className="pointer-events-none absolute bottom-0 left-0 w-3 h-3 border-b-2 border-l-2 border-[#00f5d4]/70 z-20" />
        <span className="pointer-events-none absolute bottom-0 right-0 w-3 h-3 border-b-2 border-r-2 border-[#00f5d4]/70 z-20" />

        {/* Top Search Input */}
        <div className="relative flex items-center px-4 py-3.5 border-b border-[#00f5d4]/25 bg-[#04141d]/75">
          <Search className="w-5 h-5 text-[#00f5d4] shrink-0 mr-3" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Search tickers (ANT, NVDA, TSLA), Anthropic, AI & Tech, 13F funds..."
            className="w-full bg-transparent text-sm sm:text-base text-cyan-50 placeholder-cyan-400/50 focus:outline-none font-mono"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search query"
              onClick={() => setQuery("")}
              className="p-1 hover:bg-[#00f5d4]/15 text-[#00f5d4] mr-2 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            aria-label="Close command palette"
            onClick={onClose}
            className="p-1 hover:bg-rose-950/50 text-slate-400 hover:text-rose-300 cursor-pointer"
          >
            <span className="text-xs font-bold border border-[#00f5d4]/30 px-1.5 py-0.5 text-[#00f5d4]">
              ESC
            </span>
          </button>
        </div>

        {/* Results List */}
        <div
          role="listbox"
          aria-label="Command palette results"
          className="max-h-[380px] overflow-y-auto p-2 space-y-1 divide-y divide-cyan-950/40 custom-scrollbar"
        >
          {filteredItems.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <Search className="w-8 h-8 text-neutral-600 mx-auto animate-pulse" />
              <p className="text-sm text-neutral-400">No matching intel found for "{query}"</p>
              <p className="text-xs text-cyan-500/60">
                Try searching for symbols like NVDA, REITs, 13F, or Credit.
              </p>
            </div>
          ) : (
            filteredItems.map((item, index) => {
              const isSelected = index === selectedIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  data-testid={`command-item-${item.id}`}
                  onClick={() => executeItem(item)}
                  onMouseEnter={() => setSelectedIndex(index)}
                  className={`w-full text-left flex items-center justify-between p-3 rounded-xl cursor-pointer transition-all ${
                    isSelected
                      ? "bg-cyan-950/70 border border-cyan-400/60 shadow-lg shadow-cyan-950/50"
                      : "hover:bg-cyan-950/30 border border-transparent"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0 pr-2">
                    <div className="p-2 rounded-lg bg-black/60 border border-cyan-500/30 shrink-0">
                      {item.icon}
                    </div>
                    <div className="truncate">
                      <div className="text-sm font-bold text-white flex items-center gap-2">
                        <span>{item.title}</span>
                        <span
                          className={`text-[9px] font-mono px-1.5 py-0.5 rounded border uppercase tracking-wider ${item.badgeColor}`}
                        >
                          {item.category}
                        </span>
                      </div>
                      <p className="text-xs text-neutral-400 truncate">{item.subtitle}</p>
                    </div>
                  </div>

                  <ArrowRight
                    className={`w-4 h-4 shrink-0 transition-transform ${
                      isSelected ? "text-cyan-400 translate-x-1" : "text-neutral-600"
                    }`}
                  />
                </button>
              );
            })
          )}
        </div>

        {/* Bottom Hotkey Help Footer */}
        <div className="px-4 py-2.5 bg-black/80 border-t border-cyan-500/30 flex items-center justify-between text-[10px] text-cyan-400/80 font-mono">
          <div className="flex items-center gap-3">
            <span>
              <kbd className="bg-cyan-950 border border-cyan-800 px-1 py-0.5 rounded text-cyan-300">
                ↑↓
              </kbd>{" "}
              Navigate
            </span>
            <span>
              <kbd className="bg-cyan-950 border border-cyan-800 px-1 py-0.5 rounded text-cyan-300">
                ↵
              </kbd>{" "}
              Select
            </span>
            <span>
              <kbd className="bg-cyan-950 border border-cyan-800 px-1 py-0.5 rounded text-cyan-300">
                ESC
              </kbd>{" "}
              Close
            </span>
          </div>
          <div className="hidden sm:flex items-center gap-1 text-emerald-400">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span>DATA MATRIX ONLINE</span>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
