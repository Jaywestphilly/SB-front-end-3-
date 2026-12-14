import React, { useState, useEffect, useCallback } from "react";
import { StockBlocLogo } from "./StockBlocLogo";
import {
  Sparkles,
  ExternalLink,
  Search,
  Share2,
  UserCheck,
  Terminal,
  ShieldCheck,
  Contrast,
  BookOpen,
  Users,
  Menu,
  X,
  ShoppingBag,
  Activity,
  TrendingUp,
  Info,
  Building2,
  GraduationCap,
  Cpu,
  FlaskConical,
} from "lucide-react";
import { triggerHaptic } from "../utils/haptics";
import { ViewTab } from "../types";
import { LABS_NOTE } from "../features/labs/labsCatalog";
import { TAB_TO_ROUTE } from "../app/router";

const isPlainLeftClick = (e: React.MouseEvent<HTMLAnchorElement>) =>
  !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0);

interface HeaderProps {
  onOpenSearch: () => void;
  onOpenAiAssistant: () => void;
  onOpenLinktree: () => void;
  onOpenShare: () => void;
  onOpenImageScanner?: () => void;
  onOpenGroundingSearch?: () => void;
  onOpenMusicPlayer?: () => void;
  onOpenAuth: () => void;
  onOpenBloombergTerminal?: () => void;
  onOpenProSubscription?: () => void;
  onOpenBrokerages?: () => void;
  onOpenDataStatus?: () => void;
  userPlan?: "free" | "pro" | "institutional";
  onSelectTab?: (tab: ViewTab) => void;
  isDayMode?: boolean;
  onToggleDayMode?: () => void;
  onOpenMissionHub?: () => void;
  compact?: boolean;
}

interface CoreSourceStatus {
  updated_at?: string;
  last_successful_update?: string;
  source?: string;
  data_age_seconds?: number;
  status?: string;
  stale?: boolean;
}

interface DataStatusResponse {
  market?: CoreSourceStatus;
  sec?: CoreSourceStatus;
  dyson?: CoreSourceStatus;
  news?: CoreSourceStatus;
  server_time?: string;
}

function isCoreSourceFresh(src?: CoreSourceStatus): boolean {
  if (!src) return false;
  if (src.stale !== false) return false;
  const status = String(src.status || "").toLowerCase();
  return status === "fresh" || status === "live";
}

function getSourceAgeSeconds(
  src?: CoreSourceStatus,
  referenceMs?: number
): number | null {
  if (!src) return null;
  const ts = src.updated_at || src.last_successful_update;
  if (ts) {
    const parsedMs = Date.parse(ts);
    if (!Number.isNaN(parsedMs)) {
      const ref = typeof referenceMs === "number" && !Number.isNaN(referenceMs) ? referenceMs : Date.now();
      return Math.max(0, Math.floor((ref - parsedMs) / 1000));
    }
  }
  if (typeof src.data_age_seconds === "number" && Number.isFinite(src.data_age_seconds)) {
    return Math.max(0, src.data_age_seconds);
  }
  return null;
}

export function formatLiveStatusButton(
  statusData: DataStatusResponse | null,
  statusError: boolean,
  statusLoading: boolean
): { label: string; isStale: boolean; title: string } {
  if (statusLoading && !statusData) {
    return {
      label: "CHECKING",
      isStale: false,
      title: "Checking live data feeds",
    };
  }

  if (statusError || !statusData) {
    return {
      label: "DATA DELAYED",
      isStale: true,
      title: "Could not verify data freshness from /api/v1/data-status",
    };
  }

  const market = statusData.market;
  const sec = statusData.sec;

  const marketFresh = isCoreSourceFresh(market);
  const secFresh = isCoreSourceFresh(sec);

  if (!marketFresh && !secFresh) {
    return {
      label: "MARKET & SEC DELAYED",
      isStale: true,
      title: "Both Market and SEC feeds are delayed or stale — click to inspect details",
    };
  }
  if (!marketFresh) {
    return {
      label: "MARKET DELAYED",
      isStale: true,
      title: "Market quote feed is delayed or stale — click to inspect details",
    };
  }
  if (!secFresh) {
    return {
      label: "SEC DELAYED",
      isStale: true,
      title: "SEC filings feed is delayed or stale — click to inspect details",
    };
  }

  // Both core sources (market & sec) report fresh with stale === false.
  // Never show "JUST NOW" unless both core source timestamps are genuinely within 60 seconds.
  const refMs = statusData.server_time ? Date.parse(statusData.server_time) : Date.now();
  const marketAgeSec = getSourceAgeSeconds(market, refMs);
  const secAgeSec = getSourceAgeSeconds(sec, refMs);

  if (marketAgeSec !== null && secAgeSec !== null) {
    const oldestAgeSec = Math.max(marketAgeSec, secAgeSec);
    if (oldestAgeSec <= 60) {
      return {
        label: "LIVE · JUST NOW",
        isStale: false,
        title: "Market and SEC feeds updated within the last minute — click to inspect data status",
      };
    }
    if (oldestAgeSec < 3600) {
      return {
        label: `LIVE · ${Math.floor(oldestAgeSec / 60)}M AGO`,
        isStale: false,
        title: "Market and SEC feeds verified fresh — click to inspect data status",
      };
    }
    return {
      label: `LIVE · ${Math.floor(oldestAgeSec / 3600)}H AGO`,
      isStale: false,
      title: "Market and SEC feeds verified fresh — click to inspect data status",
    };
  }

  return {
    label: "LIVE",
    isStale: false,
    title: "Market and SEC feeds verified fresh — click to inspect data status",
  };
}

export const Header: React.FC<HeaderProps> = ({
  onOpenSearch,
  onOpenAiAssistant,
  onOpenLinktree,
  onOpenShare,
  onOpenBloombergTerminal,
  onOpenDataStatus,
  onSelectTab,
  isDayMode = false,
  onToggleDayMode,
  compact = false,
}) => {
  const [timeStr, setTimeStr] = useState("");
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [dataStatus, setDataStatus] = useState<DataStatusResponse | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [statusError, setStatusError] = useState(false);

  const fetchDataStatus = useCallback(async () => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 6000);
    try {
      const res = await fetch("/api/v1/data-status", {
        signal: controller.signal,
        credentials: "same-origin",
      });
      clearTimeout(timeoutId);
      if (!res.ok) throw new Error("Data status error");
      const json = (await res.json()) as DataStatusResponse;
      setDataStatus(json);
      setStatusError(false);
    } catch {
      clearTimeout(timeoutId);
      setStatusError(true);
    } finally {
      setStatusLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDataStatus();
    const interval = setInterval(fetchDataStatus, 60000);
    return () => clearInterval(interval);
  }, [fetchDataStatus]);

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setTimeStr(
        now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 10000);
    return () => clearInterval(interval);
  }, []);

  const liveStatus = formatLiveStatusButton(dataStatus, statusError, statusLoading);

  return (
    <header className="sticky top-0 z-[40] w-full liquid-glass-header text-white transition-all relative overflow-hidden">
      {/* Top Plasma Conduit Line */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-[2px] xeno-conduit-rail pointer-events-none"
      />

      <div className="max-w-[1800px] mx-auto px-2.5 sm:px-5 h-[60px] flex items-center justify-between gap-2 sm:gap-3 relative">
        {/* Left: Brand Identity + Live Data Status Button (always visible on desktop and mobile) */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <a
            href="/"
            className="flex items-center gap-2 sm:gap-2.5 shrink-0 group cursor-pointer"
            onClick={(e) => {
              if (!isPlainLeftClick(e)) return;
              e.preventDefault();
              triggerHaptic("selection");
              if (onSelectTab) onSelectTab("what_changed");
              else onOpenLinktree();
            }}
            title="Stock Bloc — What Changed"
          >
            <div className="relative">
              <StockBlocLogo
                size="md"
                showText={false}
                className="group-hover:scale-105 transition-transform duration-200 drop-shadow-[0_0_12px_rgba(0,245,212,0.5)]"
              />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-display text-xs sm:text-base tracking-[0.14em] sm:tracking-[0.16em] text-[#f2faff] uppercase group-hover:text-[#00f5d4] transition-colors flex items-center gap-1 leading-none xeno-neon-text">
                  STOCK BLOC<span className="text-[#00f5d4]">.</span>
                </span>
              </div>
              <p className="hidden sm:flex text-[9px] text-[#00e5ff]/85 font-martian tracking-[0.16em] uppercase leading-none mt-1 items-center gap-1.5">
                <span>QUANT TERMINAL</span>
                {!compact && timeStr && (
                  <>
                    <span className="text-cyan-600">·</span>
                    <span className="text-amber-300/90 tabular-nums-strict">
                      {timeStr}
                    </span>
                  </>
                )}
              </p>
            </div>
          </a>

          {/* Live Data Status Button — visible on both desktop and mobile without opening any menu */}
          {!compact && (
            <div className="flex items-center pl-2 sm:pl-3 border-l border-[#00f5d4]/25 min-w-0">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("selection");
                  if (onOpenDataStatus) onOpenDataStatus();
                }}
                aria-label={`Data feed status: ${liveStatus.label}`}
                className={`xeno-clip-sm px-2 sm:px-2.5 py-1 border text-[9.5px] sm:text-[10px] font-mono font-bold uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer active:scale-95 whitespace-nowrap ${
                  liveStatus.isStale
                    ? "bg-amber-950/75 text-amber-300 border-amber-500/60 hover:border-amber-400"
                    : "bg-[#041d24]/80 text-[#00ff9d] border-[#00ff9d]/40 hover:border-[#00ff9d]/80 shadow-[0_0_16px_rgba(0,255,157,0.16)]"
                }`}
                title={liveStatus.title}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    liveStatus.isStale ? "bg-amber-400" : "bg-[#00ff9d]"
                  }`}
                />
                <span className="tabular-nums-strict">{liveStatus.label}</span>
              </button>
            </div>
          )}
        </div>

        {/* Center: Command Search Trigger (⌘K) */}
        <div className="hidden md:flex flex-1 max-w-md mx-2">
          <button
            type="button"
            onClick={() => {
              triggerHaptic("light");
              onOpenSearch();
            }}
            className="w-full px-3.5 py-1.5 xeno-clip-sm bg-[#041122]/90 hover:bg-[#071c36]/95 border border-[#00f5d4]/30 hover:border-[#00f5d4]/75 text-left flex items-center justify-between gap-2 text-xs text-slate-200 hover:text-white group cursor-pointer transition-all shadow-[inset_0_0_16px_rgba(0,245,212,0.08)]"
            title="Search tickers, filings, or views (⌘K)"
          >
            <span className="flex items-center gap-2 truncate">
              <Search className="w-3.5 h-3.5 text-[#00f5d4] group-hover:scale-110 transition-transform shrink-0" />
              <span className="font-mono text-[11px] text-slate-300 group-hover:text-cyan-50 truncate">
                Search tickers or jump to any section...
              </span>
            </span>
            <kbd className="px-1.5 py-0.5 text-[9.5px] font-martian font-bold text-[#00f5d4] bg-[#020a15] border border-[#00f5d4]/45 shrink-0">
              ⌘K
            </kbd>
          </button>
        </div>

        {/* Mobile Quick Actions & Hamburger (< 640px) */}
        <div className="flex sm:hidden items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              triggerHaptic("light");
              onOpenSearch();
            }}
            className="p-2 xeno-cmd-btn text-[#00f5d4] flex items-center justify-center cursor-pointer"
            aria-label="Search tickers"
          >
            <Search className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              triggerHaptic("selection");
              setIsMobileMenuOpen((prev) => !prev);
            }}
            className="p-2 xeno-cmd-btn text-[#00f5d4] flex items-center justify-center cursor-pointer"
            aria-label={isMobileMenuOpen ? "Close menu" : "Open navigation menu"}
          >
            {isMobileMenuOpen ? (
              <X className="w-5 h-5" />
            ) : (
              <Menu className="w-5 h-5" />
            )}
          </button>
        </div>

        {/* Right: Workstation Actions (>= 640px) */}
        <div className="hidden sm:flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              triggerHaptic("light");
              onOpenSearch();
            }}
            className="md:hidden p-2 xeno-cmd-btn text-[#00f5d4] hover:text-white cursor-pointer"
            title="Search tickers (⌘K)"
          >
            <Search className="w-4 h-4" />
          </button>

          {/* AI Market Copilot */}
          <button
            type="button"
            onClick={() => {
              triggerHaptic("selection");
              if (onOpenAiAssistant) onOpenAiAssistant();
            }}
            className="px-3 py-1.5 xeno-cmd-btn text-cyan-100 hover:text-white text-[11px] font-alien-hud font-bold tracking-wider flex items-center gap-1.5 cursor-pointer shrink-0 border-[#00f5d4]/55"
            title="Launch AI Market Copilot Chat"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#00f5d4]" />
            <span>COPILOT</span>
          </button>

          {/* My Bloc Portfolio Shortcut */}
          <a
            href={TAB_TO_ROUTE.my_bloc}
            onClick={(e) => {
              if (!isPlainLeftClick(e)) return;
              e.preventDefault();
              triggerHaptic("selection");
              if (onSelectTab) onSelectTab("my_bloc");
            }}
            className="px-3 py-1.5 xeno-cmd-btn text-amber-200 hover:text-amber-100 border-amber-500/45 hover:border-amber-400/80 text-[11px] font-alien-hud font-bold tracking-wider flex items-center gap-1.5 cursor-pointer shrink-0"
            title="My Bloc Saved Portfolio"
          >
            <UserCheck className="w-3.5 h-3.5 text-amber-400" />
            <span>MY BLOC</span>
          </a>

          {/* SB Terminal Workstation */}
          {onOpenBloombergTerminal && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic("selection");
                onOpenBloombergTerminal();
              }}
              className="px-3 py-1.5 xeno-clip-sm bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 border border-amber-200 text-[11px] font-alien-hud font-black tracking-wider transition-all hover:-translate-y-0.5 active:scale-95 flex items-center gap-1.5 cursor-pointer shadow-[0_0_20px_rgba(245,158,11,0.38)] shrink-0"
              title="Open SB Terminal Workstation"
            >
              <Terminal className="w-3.5 h-3.5 text-slate-950" />
              <span>TERMINAL</span>
            </button>
          )}

          {/* Day / Dark Theme Mode Toggle */}
          {onToggleDayMode && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic("medium");
                onToggleDayMode();
              }}
              className={`p-1.5 xeno-clip-sm border text-[10px] font-mono font-bold transition-all active:scale-95 flex items-center gap-1 cursor-pointer shrink-0 ${
                isDayMode
                  ? "bg-slate-200 text-slate-900 border-slate-400 shadow-md"
                  : "xeno-cmd-btn text-slate-300 hover:text-white"
              }`}
              title="Toggle Day Mode / Dark Mode"
            >
              <Contrast className="w-4 h-4" />
            </button>
          )}

          {/* Share */}
          <button
            type="button"
            onClick={() => {
              triggerHaptic("light");
              onOpenShare();
            }}
            className="p-1.5 xeno-cmd-btn text-[#00f5d4] hover:text-white cursor-pointer shrink-0"
            title="Share Stock Bloc"
          >
            <Share2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer (< 640px) */}
      {isMobileMenuOpen && (
        <div className="sm:hidden bg-[#020814]/98 border-t border-[#00f5d4]/45 p-3.5 shadow-2xl space-y-2.5 animate-in fade-in slide-in-from-top-2 duration-150 relative">
          {/* Core 5 Navigation Items */}
          <div className="grid grid-cols-2 gap-2">
            <a
              href={TAB_TO_ROUTE.what_changed}
              onClick={(e) => {
                if (!isPlainLeftClick(e)) return;
                e.preventDefault();
                triggerHaptic("selection");
                setIsMobileMenuOpen(false);
                if (onSelectTab) onSelectTab("what_changed");
              }}
              className="col-span-2 p-2.5 xeno-cmd-btn text-[#00f5d4] text-xs font-alien-hud font-bold flex items-center gap-2 cursor-pointer"
            >
              <Activity className="w-4 h-4 text-[#00f5d4]" />
              <span>WHAT CHANGED</span>
            </a>

            <a
              href={TAB_TO_ROUTE.watchlist}
              onClick={(e) => {
                if (!isPlainLeftClick(e)) return;
                e.preventDefault();
                triggerHaptic("selection");
                setIsMobileMenuOpen(false);
                if (onSelectTab) onSelectTab("watchlist");
              }}
              className="p-2.5 xeno-cmd-btn text-cyan-100 text-xs font-alien-hud font-bold flex items-center gap-2 cursor-pointer"
            >
              <TrendingUp className="w-4 h-4 text-[#00f5d4]" />
              <span>MARKETS</span>
            </a>

            <a
              href={TAB_TO_ROUTE.developers}
              onClick={(e) => {
                if (!isPlainLeftClick(e)) return;
                e.preventDefault();
                triggerHaptic("selection");
                setIsMobileMenuOpen(false);
                if (onSelectTab) onSelectTab("developers");
              }}
              className="p-2.5 xeno-cmd-btn text-cyan-100 text-xs font-alien-hud font-bold flex items-center gap-2 cursor-pointer"
            >
              <Terminal className="w-4 h-4 text-[#00f5d4]" />
              <span>DEVELOPERS</span>
            </a>

            <a
              href="https://thestockbloc.myshopify.com/collections/all"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                triggerHaptic("selection");
                setIsMobileMenuOpen(false);
              }}
              className="p-2.5 xeno-cmd-btn text-cyan-100 text-xs font-alien-hud font-bold flex items-center gap-2 cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4 text-[#00f5d4]" />
              <span>SHOP</span>
              <ExternalLink className="w-3 h-3 text-[#00f5d4]/80 ml-auto" />
            </a>

            <a
              href={TAB_TO_ROUTE.brand}
              onClick={(e) => {
                if (!isPlainLeftClick(e)) return;
                e.preventDefault();
                triggerHaptic("selection");
                setIsMobileMenuOpen(false);
                if (onSelectTab) onSelectTab("brand");
              }}
              className="p-2.5 xeno-cmd-btn text-cyan-100 text-xs font-alien-hud font-bold flex items-center gap-2 cursor-pointer"
            >
              <Info className="w-4 h-4 text-amber-400" />
              <span>ABOUT</span>
            </a>
          </div>

          {/* Secondary More Links */}
          <div className="pt-2 border-t border-[#00f5d4]/20">
            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-2">
              More
            </div>
            <div className="grid grid-cols-2 gap-2">
              <a
                href={TAB_TO_ROUTE.real_estate}
                onClick={(e) => {
                  if (!isPlainLeftClick(e)) return;
                  e.preventDefault();
                  triggerHaptic("selection");
                  setIsMobileMenuOpen(false);
                  if (onSelectTab) onSelectTab("real_estate");
                }}
                className="p-2 xeno-cmd-btn text-slate-200 text-xs font-sans flex items-center gap-2 cursor-pointer"
              >
                <Building2 className="w-3.5 h-3.5 text-amber-400" />
                <span>Real Estate</span>
              </a>
              <a
                href={TAB_TO_ROUTE.credit}
                onClick={(e) => {
                  if (!isPlainLeftClick(e)) return;
                  e.preventDefault();
                  triggerHaptic("selection");
                  setIsMobileMenuOpen(false);
                  if (onSelectTab) onSelectTab("credit");
                }}
                className="p-2 xeno-cmd-btn text-slate-200 text-xs font-sans flex items-center gap-2 cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#00ff9d]" />
                <span>Credit</span>
              </a>
              <a
                href={TAB_TO_ROUTE.mit_courses}
                onClick={(e) => {
                  if (!isPlainLeftClick(e)) return;
                  e.preventDefault();
                  triggerHaptic("selection");
                  setIsMobileMenuOpen(false);
                  if (onSelectTab) onSelectTab("mit_courses");
                }}
                className="p-2 xeno-cmd-btn text-slate-200 text-xs font-sans flex items-center gap-2 cursor-pointer"
              >
                <GraduationCap className="w-3.5 h-3.5 text-cyan-300" />
                <span>Education</span>
              </a>
              <a
                href={TAB_TO_ROUTE.community}
                onClick={(e) => {
                  if (!isPlainLeftClick(e)) return;
                  e.preventDefault();
                  triggerHaptic("selection");
                  setIsMobileMenuOpen(false);
                  if (onSelectTab) onSelectTab("community");
                }}
                className="p-2 xeno-cmd-btn text-slate-200 text-xs font-sans flex items-center gap-2 cursor-pointer"
              >
                <Users className="w-3.5 h-3.5 text-[#00f5d4]" />
                <span>Community</span>
              </a>
              <a
                href={TAB_TO_ROUTE.pricing}
                onClick={(e) => {
                  if (!isPlainLeftClick(e)) return;
                  e.preventDefault();
                  triggerHaptic("selection");
                  setIsMobileMenuOpen(false);
                  if (onSelectTab) onSelectTab("pricing");
                }}
                className="p-2 xeno-cmd-btn text-slate-200 text-xs font-sans flex items-center gap-2 cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5 text-purple-300" />
                <span>Books</span>
              </a>
              <a
                href={TAB_TO_ROUTE.ai_revolution}
                onClick={(e) => {
                  if (!isPlainLeftClick(e)) return;
                  e.preventDefault();
                  triggerHaptic("selection");
                  setIsMobileMenuOpen(false);
                  if (onSelectTab) onSelectTab("ai_revolution");
                }}
                className="p-2 xeno-cmd-btn text-slate-200 text-xs font-sans flex items-center gap-2 cursor-pointer"
              >
                <Cpu className="w-3.5 h-3.5 text-[#00e5ff]" />
                <span>AI &amp; Tech</span>
              </a>
            </div>
            <div className="mt-2 pt-2 border-t border-[#00f5d4]/15">
              <a
                href="/labs"
                onClick={(e) => {
                  if (!isPlainLeftClick(e)) return;
                  e.preventDefault();
                  triggerHaptic("selection");
                  setIsMobileMenuOpen(false);
                  if (onSelectTab) onSelectTab("labs");
                }}
                className="block p-2.5 xeno-cmd-btn text-slate-300 hover:text-white transition-colors"
              >
                <span className="flex items-center gap-2 text-xs font-sans font-semibold">
                  <FlaskConical className="w-3.5 h-3.5 text-cyan-400/80 shrink-0" />
                  <span>Labs</span>
                </span>
                <p className="mt-1 text-[10.5px] leading-snug font-sans text-slate-400">
                  {LABS_NOTE}
                </p>
              </a>
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
