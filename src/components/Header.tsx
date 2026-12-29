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
  FlaskConical,
  Target,
  Trophy,
} from "lucide-react";
import { triggerHaptic } from "../utils/haptics";
import { ViewTab } from "../types";
import { TAB_TO_ROUTE } from "../app/router";
import { AccountMenuChip } from "./AccountMenuChip";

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
  minimalMobile?: boolean;
  hideDataStatus?: boolean;
}

export interface CoreSourceStatus {
  updated_at?: string | null;
  last_successful_update?: string | null;
  last_successful_fetch?: string | null;
  source?: string;
  label?: string;
  data_age_seconds?: number | null;
  threshold_seconds?: number;
  status?: string;
  stale?: boolean;
  attempted?: boolean;
  last_attempt_at?: string | null;
  last_error?: string | null;
  chamberStatus?: "available" | "unavailable";
}

export interface DataStatusResponse {
  market?: CoreSourceStatus;
  sec?: CoreSourceStatus;
  dyson?: CoreSourceStatus;
  news?: CoreSourceStatus;
  sources?: {
    sec_13f?: CoreSourceStatus;
    form4_insider?: CoreSourceStatus;
    house_disclosures?: CoreSourceStatus;
    senate_disclosures?: CoreSourceStatus;
  };
  server_time?: string;
}

export type HeaderStatusSeverity = "fresh" | "delayed" | "unavailable" | "loading";

const ON_DEMAND_HEADER_SKIP_UNFETCHED_KEYS = new Set([
  "senate_disclosures",
  "form4_insider",
]);

function isUnfetchedOnDemandHeaderSource(
  key: string,
  src?: CoreSourceStatus
): boolean {
  if (!src || !ON_DEMAND_HEADER_SKIP_UNFETCHED_KEYS.has(key)) return false;
  const hasRealTs = Boolean(
    src.last_successful_fetch || src.updated_at || src.last_successful_update
  );
  if (hasRealTs) return false;
  if (src.last_error) return false;
  if (src.attempted === true || Boolean(src.last_attempt_at)) return false;
  return true;
}

function classifySourceState(
  src?: CoreSourceStatus
): "fresh" | "delayed" | "unavailable" {
  if (!src) return "unavailable";
  const status = String(src.status || "").toLowerCase();
  const hasRealTs = Boolean(
    src.last_successful_fetch || src.updated_at || src.last_successful_update
  );

  if (src.chamberStatus === "unavailable") {
    return hasRealTs ? "delayed" : "unavailable";
  }

  if (status === "unavailable" || status === "down" || status === "error") {
    return "unavailable";
  }

  if (
    status === "delayed" ||
    status === "stale" ||
    status === "very_stale" ||
    src.stale === true
  ) {
    return hasRealTs ? "delayed" : "unavailable";
  }

  if ((status === "fresh" || status === "live") && src.stale === false) {
    return "fresh";
  }

  return hasRealTs ? "delayed" : "unavailable";
}

function getSourceAgeSeconds(
  src?: CoreSourceStatus,
  referenceMs?: number
): number | null {
  if (!src) return null;
  const ts = src.last_successful_fetch || src.updated_at || src.last_successful_update;
  if (ts) {
    const parsedMs = Date.parse(ts);
    if (!Number.isNaN(parsedMs)) {
      const ref =
        typeof referenceMs === "number" && !Number.isNaN(referenceMs)
          ? referenceMs
          : Date.now();
      return Math.max(0, Math.floor((ref - parsedMs) / 1000));
    }
  }
  if (
    typeof src.data_age_seconds === "number" &&
    Number.isFinite(src.data_age_seconds)
  ) {
    return Math.max(0, src.data_age_seconds);
  }
  return null;
}

function formatQuietAge(ageSec: number): string {
  if (ageSec < 60) return "just now";
  if (ageSec < 3600) return `${Math.floor(ageSec / 60)} min ago`;
  return `${Math.floor(ageSec / 3600)}h ago`;
}

export function formatLiveStatusButton(
  statusData: DataStatusResponse | null,
  statusError: boolean,
  statusLoading: boolean
): {
  label: string;
  severity: HeaderStatusSeverity;
  isStale: boolean;
  title: string;
} {
  if (statusLoading && !statusData) {
    return {
      label: "Checking data status",
      severity: "loading",
      isStale: false,
      title: "Checking live data feeds from /api/v1/data-status",
    };
  }

  if (statusError || !statusData) {
    return {
      label: "Data status unavailable",
      severity: "unavailable",
      isStale: true,
      title: "Could not verify data freshness from /api/v1/data-status",
    };
  }

  const orderedChecks: Array<{
    key: string;
    name: string;
    shortName: string;
    entry?: CoreSourceStatus;
  }> = [
    { key: "market", name: "Market data", shortName: "Market", entry: statusData.market },
    { key: "sec", name: "SEC data", shortName: "SEC", entry: statusData.sec },
    {
      key: "senate_disclosures",
      name: "Senate disclosures",
      shortName: "Senate",
      entry: statusData.sources?.senate_disclosures,
    },
    {
      key: "house_disclosures",
      name: "House disclosures",
      shortName: "House",
      entry: statusData.sources?.house_disclosures,
    },
    {
      key: "form4_insider",
      name: "Form 4 insider",
      shortName: "Form 4",
      entry: statusData.sources?.form4_insider,
    },
    {
      key: "sec_13f",
      name: "13F holdings",
      shortName: "13F",
      entry: statusData.sources?.sec_13f,
    },
    { key: "news", name: "News feed", shortName: "News", entry: statusData.news },
    {
      key: "dyson",
      name: "Space telemetry",
      shortName: "Space telemetry",
      entry: statusData.dyson,
    },
  ];

  const degraded: Array<{
    key: string;
    name: string;
    shortName: string;
    state: "delayed" | "unavailable";
  }> = [];

  for (const check of orderedChecks) {
    if (!check.entry) continue;
    // Do not alarm the homepage header pill for on-demand Senate/Form 4 feeds that have never been requested yet;
    // exact per-source status remains visible in /api/v1/data-status and DataStatusPanel, and actual failed fetches still show.
    if (isUnfetchedOnDemandHeaderSource(check.key, check.entry)) continue;
    const state = classifySourceState(check.entry);
    if (state !== "fresh") {
      degraded.push({
        key: check.key,
        name: check.name,
        shortName: check.shortName,
        state,
      });
    }
  }

  // Core feeds market and sec are always expected
  if (!statusData.market) {
    degraded.unshift({
      key: "market",
      name: "Market data",
      shortName: "Market",
      state: "unavailable",
    });
  }
  if (!statusData.sec) {
    degraded.unshift({
      key: "sec",
      name: "SEC data",
      shortName: "SEC",
      state: "unavailable",
    });
  }

  if (degraded.length > 0) {
    const coreKeys = new Set(["market", "sec"]);
    const coreDegraded = degraded.filter((d) => coreKeys.has(d.key));
    const coreUnavailable = coreDegraded.some((d) => d.state === "unavailable");

    const primary = degraded[0];
    const detailList = degraded.map((d) => `${d.name} ${d.state}`).join(" · ");
    let label = `${primary.name} ${primary.state}`;

    if (degraded.length === 2 && degraded[0].state === degraded[1].state) {
      const a = degraded[0];
      const b = degraded[1];
      if (
        (a.key === "house_disclosures" && b.key === "senate_disclosures") ||
        (a.key === "senate_disclosures" && b.key === "house_disclosures")
      ) {
        label = `House & Senate disclosures ${a.state}`;
      } else {
        label = `${a.shortName} & ${b.shortName} ${a.state}`;
      }
    } else if (degraded.length > 1) {
      label = `${primary.name} ${primary.state} (+${degraded.length - 1})`;
    }

    // Only escalate to unavailable severity when a core feed (market or SEC) is unavailable;
    // secondary/on-demand feeds (e.g., Senate/House/Form 4) show a calm delayed status in the header
    // while DataStatusPanel shows exact per-source status on click.
    const severity: HeaderStatusSeverity = coreUnavailable ? "unavailable" : "delayed";

    return {
      label,
      severity,
      isStale: true,
      title: `${detailList} — click to inspect /api/v1/data-status`,
    };
  }

  // Every reported source is genuinely fresh with stale === false.
  const refMs = statusData.server_time ? Date.parse(statusData.server_time) : Date.now();
  const secAgeSec = getSourceAgeSeconds(statusData.sec, refMs);
  const marketAgeSec = getSourceAgeSeconds(statusData.market, refMs);

  if (secAgeSec !== null) {
    return {
      label: `SEC data updated ${formatQuietAge(secAgeSec)}`,
      severity: "fresh",
      isStale: false,
      title: "All active data feeds verified fresh — click to inspect data status",
    };
  }

  if (marketAgeSec !== null) {
    return {
      label: `Market data updated ${formatQuietAge(marketAgeSec)}`,
      severity: "fresh",
      isStale: false,
      title: "All active data feeds verified fresh — click to inspect data status",
    };
  }

  return {
    label: "Data feeds fresh",
    severity: "fresh",
    isStale: false,
    title: "All active data feeds verified fresh — click to inspect data status",
  };
}

export const Header: React.FC<HeaderProps> = ({
  onOpenSearch,
  onOpenAiAssistant,
  onOpenLinktree,
  onOpenShare,
  onOpenAuth,
  onOpenBloombergTerminal,
  onOpenDataStatus,
  onSelectTab,
  isDayMode = false,
  onToggleDayMode,
  compact = false,
  minimalMobile = false,
  hideDataStatus = false,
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
    <header className="sb-fold-header sticky top-0 z-[40] w-full liquid-glass-header text-white transition-all overflow-x-clip">
      {/* Top Plasma Conduit Line */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-[2px] xeno-conduit-rail pointer-events-none"
      />

      <div
        data-arena-compact={minimalMobile ? "true" : "false"}
        className={`sb-fold-header-inner max-w-[1800px] mx-auto px-2.5 sm:px-5 ${
          minimalMobile ? "py-1 min-h-[46px] sm:py-0 sm:h-[60px]" : "py-2 sm:py-0 sm:h-[60px]"
        } flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-2 gap-y-1.5 sm:gap-3 relative`}
      >
        {/* Brand Identity */}
        <a
          href="/"
          className="order-1 flex items-center gap-2 sm:gap-2.5 shrink-0 group cursor-pointer"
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
              size={minimalMobile ? "sm" : "md"}
              showText={false}
              className="group-hover:scale-105 transition-transform duration-200 drop-shadow-[0_0_12px_rgba(0,245,212,0.5)]"
            />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-display text-xs sm:text-base tracking-[0.14em] sm:tracking-[0.16em] text-[#f2faff] uppercase group-hover:text-[#00f5d4] transition-colors flex items-center gap-1 leading-none xeno-neon-text">
                STOCK BLOC<span className="text-[#00f5d4]">.</span>
              </span>
              {minimalMobile && (
                <span className="sm:hidden text-[9.5px] font-mono font-extrabold uppercase tracking-[0.14em] text-[#00f5d4]">
                  ARENA SIM
                </span>
              )}
            </div>
            <p className="sb-fold-header-sub hidden sm:flex text-[9px] text-[#00e5ff]/85 font-martian tracking-[0.16em] uppercase leading-none mt-1 items-center gap-1.5">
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

        {/* Live Data Status Button — hidden on compact/minimalMobile/hideDataStatus routes so Arena never loses vertical space to the Senate/SEC pill */}
        {!compact && !minimalMobile && !hideDataStatus && (
          <div className="order-3 sm:order-2 w-full sm:w-auto sm:mr-auto md:mr-0 flex items-center pt-1.5 sm:pt-0 border-t border-[#00f5d4]/15 sm:border-t-0 sm:pl-3 sm:border-l sm:border-[#00f5d4]/25 min-w-0">
            <button
              type="button"
              onClick={() => {
                triggerHaptic("selection");
                if (onOpenDataStatus) onOpenDataStatus();
              }}
              aria-label={`Data feed status: ${liveStatus.label}`}
              data-status-severity={liveStatus.severity}
              className={`sb-hologlass-btn px-2.5 py-1.5 min-h-[44px] sm:min-h-[36px] text-[11px] font-mono font-bold tracking-normal flex items-center gap-1.5 cursor-pointer whitespace-nowrap max-w-full sm:max-w-[300px] min-w-0 text-white ${
                liveStatus.severity === "fresh"
                  ? "sb-hologlass-btn--green"
                  : liveStatus.severity === "delayed" || liveStatus.severity === "unavailable"
                    ? "sb-hologlass-btn--blue"
                    : "sb-hologlass-btn--teal"
              }`}
              title={liveStatus.title}
            >
              <span
                aria-hidden="true"
                className={`w-2 h-2 rounded-full shrink-0 ${
                  liveStatus.severity === "fresh"
                    ? "bg-[#00f5d4]"
                    : liveStatus.severity === "delayed" || liveStatus.severity === "unavailable"
                      ? "bg-amber-400"
                      : "bg-sky-300"
                }`}
              />
              <span className="tabular-nums-strict truncate text-white">{liveStatus.label}</span>
            </button>
          </div>
        )}

        {/* Center: Command Search Trigger (⌘K) */}
        <div className="hidden md:flex md:order-3 flex-1 max-w-md mx-2">
          <button
            type="button"
            onClick={() => {
              triggerHaptic("light");
              onOpenSearch();
            }}
            className="sb-hologlass-btn sb-hologlass-btn--teal w-full min-h-[44px] px-3.5 py-1.5 text-left flex items-center justify-between gap-2 text-xs text-white group cursor-pointer"
            title="Search tickers, filings, or views (⌘K)"
          >
            <span className="flex items-center gap-2 truncate">
              <Search className="w-3.5 h-3.5 text-[#00f5d4] shrink-0" />
              <span className="font-mono text-[11px] font-semibold text-white/95 truncate">
                Search tickers or jump to any section...
              </span>
            </span>
            <kbd className="px-1.5 py-0.5 text-[9.5px] font-martian font-bold text-cyan-100 bg-white/10 border border-white/25 rounded shrink-0">
              ⌘K
            </kbd>
          </button>
        </div>

        {/* Right: Persistent Account Chip + Mobile Quick Actions + Desktop Workstation Actions */}
        <div className="order-2 sm:order-4 flex items-center gap-1.5 sm:gap-2 shrink-0 ml-auto sm:ml-0">
          {/* Mobile Search (< 640px) */}
          <button
            type="button"
            onClick={() => {
              triggerHaptic("light");
              onOpenSearch();
            }}
            className="sm:hidden sb-hologlass-btn sb-hologlass-btn--teal min-w-[44px] min-h-[44px] p-2 xeno-cmd-btn text-white flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f5d4]"
            aria-label="Search tickers"
          >
            <Search className="w-4 h-4 text-white" />
          </button>

          {/* Tablet Search (640px - 767px) */}
          <button
            type="button"
            onClick={() => {
              triggerHaptic("light");
              onOpenSearch();
            }}
            className="hidden sm:flex md:hidden sb-hologlass-btn sb-hologlass-btn--teal min-w-[44px] min-h-[44px] p-2 xeno-cmd-btn text-white items-center justify-center cursor-pointer"
            title="Search tickers (⌘K)"
          >
            <Search className="w-4 h-4 text-white" />
          </button>

          {/* Desktop Workstation Actions (>= 640px) */}
          <button
            type="button"
            onClick={() => {
              triggerHaptic("selection");
              if (onOpenAiAssistant) onOpenAiAssistant();
            }}
            className="hidden sm:flex sb-hologlass-btn sb-hologlass-btn--teal min-h-[44px] px-3 py-1.5 xeno-cmd-btn text-white text-[11px] font-alien-hud font-bold tracking-wider items-center gap-1.5 cursor-pointer shrink-0"
            title="Launch AI Market Copilot Chat"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#00f5d4]" />
            <span>COPILOT</span>
          </button>

          <a
            href={TAB_TO_ROUTE.my_bloc}
            onClick={(e) => {
              if (!isPlainLeftClick(e)) return;
              e.preventDefault();
              triggerHaptic("selection");
              if (onSelectTab) onSelectTab("my_bloc");
            }}
            className="hidden sm:flex sb-hologlass-btn sb-hologlass-btn--teal min-h-[44px] px-3 py-1.5 xeno-cmd-btn text-white text-[11px] font-alien-hud font-bold tracking-wider items-center gap-1.5 cursor-pointer shrink-0"
            title="My Bloc Saved Portfolio"
          >
            <UserCheck className="w-3.5 h-3.5 text-amber-300" />
            <span>MY BLOC</span>
          </a>

          {onOpenBloombergTerminal && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic("selection");
                onOpenBloombergTerminal();
              }}
              className="hidden sm:flex sb-hologlass-btn sb-hologlass-btn--amber min-h-[44px] px-3 py-1.5 text-white text-[11px] font-alien-hud font-black tracking-wider items-center gap-1.5 cursor-pointer shrink-0"
              title="Open SB Terminal Workstation"
            >
              <Terminal className="w-3.5 h-3.5 text-amber-300" />
              <span>TERMINAL</span>
            </button>
          )}

          {onToggleDayMode && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic("medium");
                onToggleDayMode();
              }}
              className={`hidden sm:flex sb-hologlass-btn sb-hologlass-btn--teal min-w-[44px] min-h-[44px] p-2 text-[10px] font-mono font-bold items-center justify-center gap-1 cursor-pointer shrink-0 text-white ${
                isDayMode ? "sb-hologlass-btn--active" : "xeno-cmd-btn"
              }`}
              title="Toggle Day Mode / Dark Mode"
            >
              <Contrast className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              triggerHaptic("light");
              onOpenShare();
            }}
            className="hidden sm:flex sb-hologlass-btn sb-hologlass-btn--teal min-w-[44px] min-h-[44px] p-2 xeno-cmd-btn text-white items-center justify-center cursor-pointer shrink-0"
            title="Share Stock Bloc"
          >
            <Share2 className="w-4 h-4" />
          </button>

          {/* Persistent Account Chip — visible on EVERY page on mobile & desktop */}
          <AccountMenuChip
            onOpenAuth={onOpenAuth}
            variant="header"
            testIdPrefix="header-account"
          />

          {/* Mobile Hamburger Menu (< 640px) */}
          <button
            type="button"
            onClick={() => {
              triggerHaptic("selection");
              setIsMobileMenuOpen((prev) => !prev);
            }}
            className="sm:hidden sb-hologlass-btn sb-hologlass-btn--blue min-w-[44px] min-h-[44px] p-2 xeno-cmd-btn text-white flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f5d4]"
            aria-label={isMobileMenuOpen ? "Close menu" : "Open navigation menu"}
          >
            {isMobileMenuOpen ? (
              <X className="w-5 h-5 text-white" />
            ) : (
              <Menu className="w-5 h-5 text-white" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer (< 640px) */}
      {isMobileMenuOpen && (
        <div className="sm:hidden sb-liquid-glass-modal border-x-0 border-t border-white/15 p-4 space-y-3 animate-in fade-in slide-in-from-top-2 duration-150 relative">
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
              className="col-span-2 sb-hologlass-btn sb-hologlass-btn--teal min-h-[44px] p-2.5 xeno-cmd-btn text-white text-xs font-alien-hud font-bold flex items-center gap-2 cursor-pointer"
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
              className="sb-hologlass-btn sb-hologlass-btn--green min-h-[44px] p-2.5 xeno-cmd-btn text-white text-xs font-alien-hud font-bold flex items-center gap-2 cursor-pointer"
            >
              <TrendingUp className="w-4 h-4 text-emerald-300" />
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
              className="sb-hologlass-btn sb-hologlass-btn--blue min-h-[44px] p-2.5 xeno-cmd-btn text-white text-xs font-alien-hud font-bold flex items-center gap-2 cursor-pointer"
            >
              <Terminal className="w-4 h-4 text-sky-300" />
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
              className="sb-hologlass-btn sb-hologlass-btn--purple min-h-[44px] p-2.5 xeno-cmd-btn text-white text-xs font-alien-hud font-bold flex items-center gap-2 cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4 text-purple-300" />
              <span>SHOP</span>
              <ExternalLink className="w-3 h-3 text-purple-200 ml-auto" />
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
              className="sb-hologlass-btn sb-hologlass-btn--teal min-h-[44px] p-2.5 xeno-cmd-btn text-white text-xs font-alien-hud font-bold flex items-center gap-2 cursor-pointer"
            >
              <BookOpen className="w-4 h-4 text-purple-300" />
              <span>BOOKS &amp; STORE</span>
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
              className="sb-hologlass-btn sb-hologlass-btn--amber min-h-[44px] p-2.5 xeno-cmd-btn text-white text-xs font-alien-hud font-bold flex items-center gap-2 cursor-pointer"
            >
              <Info className="w-4 h-4 text-amber-300" />
              <span>ABOUT</span>
            </a>
          </div>

          {/* Secondary More Links (exact 6 items matching desktop MORE menu) */}
          <div className="pt-2 border-t border-[#00f5d4]/20">
            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-300 mb-2">
              More
            </div>
            <div className="grid grid-cols-2 gap-2">
              <a
                href={TAB_TO_ROUTE.the_arena}
                onClick={(e) => {
                  if (!isPlainLeftClick(e)) return;
                  e.preventDefault();
                  triggerHaptic("selection");
                  setIsMobileMenuOpen(false);
                  if (onSelectTab) onSelectTab("the_arena");
                }}
                className="col-span-2 sb-hologlass-btn sb-hologlass-btn--teal min-h-[44px] p-2 xeno-cmd-btn text-white text-xs font-sans font-bold flex items-center gap-2 cursor-pointer"
              >
                <Target className="w-3.5 h-3.5 text-[#00f5d4]" />
                <span>The Arena</span>
                <span className="ml-auto text-[10px] font-mono text-[#00f5d4]">90s SIM</span>
              </a>
              <a
                href={TAB_TO_ROUTE.education}
                onClick={(e) => {
                  if (!isPlainLeftClick(e)) return;
                  e.preventDefault();
                  triggerHaptic("selection");
                  setIsMobileMenuOpen(false);
                  if (onSelectTab) onSelectTab("education");
                }}
                className="sb-hologlass-btn sb-hologlass-btn--teal min-h-[44px] p-2 xeno-cmd-btn text-white text-xs font-sans flex items-center gap-2 cursor-pointer"
              >
                <GraduationCap className="w-3.5 h-3.5 text-cyan-300" />
                <span>Education</span>
              </a>
              <a
                href={TAB_TO_ROUTE.real_estate}
                onClick={(e) => {
                  if (!isPlainLeftClick(e)) return;
                  e.preventDefault();
                  triggerHaptic("selection");
                  setIsMobileMenuOpen(false);
                  if (onSelectTab) onSelectTab("real_estate");
                }}
                className="sb-hologlass-btn sb-hologlass-btn--teal min-h-[44px] p-2 xeno-cmd-btn text-white text-xs font-sans flex items-center gap-2 cursor-pointer"
              >
                <Building2 className="w-3.5 h-3.5 text-amber-300" />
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
                className="sb-hologlass-btn sb-hologlass-btn--teal min-h-[44px] p-2 xeno-cmd-btn text-white text-xs font-sans flex items-center gap-2 cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#00ff9d]" />
                <span>Credit</span>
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
                className="sb-hologlass-btn sb-hologlass-btn--teal min-h-[44px] p-2 xeno-cmd-btn text-white text-xs font-sans flex items-center gap-2 cursor-pointer"
              >
                <Users className="w-3.5 h-3.5 text-[#00f5d4]" />
                <span>Community</span>
              </a>
              <a
                href={TAB_TO_ROUTE.labs}
                onClick={(e) => {
                  if (!isPlainLeftClick(e)) return;
                  e.preventDefault();
                  triggerHaptic("selection");
                  setIsMobileMenuOpen(false);
                  if (onSelectTab) onSelectTab("labs");
                }}
                className="sb-hologlass-btn sb-hologlass-btn--teal min-h-[44px] p-2 xeno-cmd-btn text-white text-xs font-sans flex items-center gap-2 cursor-pointer"
              >
                <FlaskConical className="w-3.5 h-3.5 text-cyan-300" />
                <span>Labs</span>
              </a>
              <a
                href={TAB_TO_ROUTE.benchmark}
                onClick={(e) => {
                  if (!isPlainLeftClick(e)) return;
                  e.preventDefault();
                  triggerHaptic("selection");
                  setIsMobileMenuOpen(false);
                  if (onSelectTab) onSelectTab("benchmark");
                }}
                className="sb-hologlass-btn sb-hologlass-btn--teal min-h-[44px] p-2 xeno-cmd-btn text-white text-xs font-sans flex items-center gap-2 cursor-pointer"
              >
                <Trophy className="w-3.5 h-3.5 text-amber-300" />
                <span>Benchmark</span>
              </a>
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
