import React, { useState, useEffect, useLayoutEffect, useCallback, useRef } from "react";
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
  Wrench,
} from "lucide-react";
import { triggerHaptic } from "../utils/haptics";
import { ViewTab } from "../types";
import { TAB_TO_ROUTE } from "../app/router";
import { AccountMenuChip } from "./AccountMenuChip";
import { CrystalFacetsOverlay } from "./ui/CrystalSlab";
import { OpticalHudBackdrop } from "./ui/OpticalHudBackdrop";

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
    const marketFresh = classifySourceState(statusData.market) === "fresh";
    const secFresh = classifySourceState(statusData.sec) === "fresh";
    // Senate, House, and Form 4 stay in the data panel. They are not a header
    // alarm when the feed was never requested, or when market and SEC are fresh.
    const headerDegraded =
      marketFresh && secFresh
        ? degraded.filter(
            (d) =>
              d.key !== "senate_disclosures" &&
              d.key !== "house_disclosures" &&
              d.key !== "form4_insider"
          )
        : degraded;

    if (headerDegraded.length === 0) {
      const refMs = statusData.server_time ? Date.parse(statusData.server_time) : Date.now();
      const secAgeSec = getSourceAgeSeconds(statusData.sec, refMs);
      const marketAgeSec = getSourceAgeSeconds(statusData.market, refMs);
      if (secAgeSec !== null) {
        return {
          label: `SEC data updated ${formatQuietAge(secAgeSec)}`,
          severity: "fresh",
          isStale: false,
          title: "Market and SEC feeds are fresh. On-demand disclosure status is in the data panel.",
        };
      }
      if (marketAgeSec !== null) {
        return {
          label: `Market data updated ${formatQuietAge(marketAgeSec)}`,
          severity: "fresh",
          isStale: false,
          title: "Market and SEC feeds are fresh. On-demand disclosure status is in the data panel.",
        };
      }
      return {
        label: "Data feeds fresh",
        severity: "fresh",
        isStale: false,
        title: "Market and SEC feeds are fresh. On-demand disclosure status is in the data panel.",
      };
    }

    const coreDegraded = headerDegraded.filter((d) => coreKeys.has(d.key));
    const coreUnavailable = coreDegraded.some((d) => d.state === "unavailable");

    const primary = headerDegraded[0];
    const detailList = headerDegraded.map((d) => `${d.name} ${d.state}`).join(" · ");
    let label = `${primary.name} ${primary.state}`;

    if (headerDegraded.length === 2 && headerDegraded[0].state === headerDegraded[1].state) {
      const a = headerDegraded[0];
      const b = headerDegraded[1];
      if (
        (a.key === "house_disclosures" && b.key === "senate_disclosures") ||
        (a.key === "senate_disclosures" && b.key === "house_disclosures")
      ) {
        label = `House & Senate disclosures ${a.state}`;
      } else {
        label = `${a.shortName} & ${b.shortName} ${a.state}`;
      }
    } else if (headerDegraded.length > 1) {
      label = `${primary.name} ${primary.state} (+${headerDegraded.length - 1})`;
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
  const headerRef = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    if (typeof window === "undefined") return;
    const el = headerRef.current;
    if (!el) return;

    const syncHeaderHeight = () => {
      const rect = el.getBoundingClientRect();
      const measured = Math.ceil(rect.height);
      if (measured > 0) {
        document.documentElement.style.setProperty("--sb-header-height", `${measured}px`);
      }
    };

    syncHeaderHeight();
    const rafId = window.requestAnimationFrame(syncHeaderHeight);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(syncHeaderHeight);
      observer.observe(el);
    }

    window.addEventListener("resize", syncHeaderHeight, { passive: true });
    window.visualViewport?.addEventListener("resize", syncHeaderHeight);

    return () => {
      window.cancelAnimationFrame(rafId);
      observer?.disconnect();
      window.removeEventListener("resize", syncHeaderHeight);
      window.visualViewport?.removeEventListener("resize", syncHeaderHeight);
    };
  }, [compact, minimalMobile, hideDataStatus, liveStatus.label]);

  return (
    <>
    <header
      ref={headerRef}
      data-testid="app-fixed-header"
      className="sb-fold-header fixed top-0 inset-x-0 z-[40] w-full liquid-glass-header text-white transition-all overflow-x-clip"
    >
      {/* Top Plasma Conduit Line (desktop only — keeps iOS status bar seamless on phones) */}
      <div
        aria-hidden="true"
        className="hidden sm:block absolute inset-x-0 top-0 h-[2px] xeno-conduit-rail pointer-events-none"
      />

      <div
        data-arena-compact={minimalMobile ? "true" : "false"}
        className={`sb-fold-header-inner max-w-[1560px] mx-auto px-2 sm:px-3 lg:px-6 ${
          minimalMobile ? "py-1.5 min-h-[50px] sm:py-0 sm:h-[62px]" : "py-2 sm:py-0 sm:h-[62px]"
        } flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-1.5 gap-y-1.5 sm:gap-2 lg:gap-2.5 relative`}
      >
        {/* Subtle downward cyan/emerald/sapphire light-beam aura cast beneath floating header gems */}
        <div aria-hidden="true" className="sb-header-light-beams" />

        {/* Brand Identity — Sculpted Quartz Crystal Cluster + Pointed STOCK BLOC Blade */}
        <a
          href="/"
          data-testid="crystal-brand-emblem"
          data-crystal-tone="cyan"
          className="order-1 sb-x-emblem sb-x-head sb-crystal-slab sb-crystal-slab--cyan sb-crystal-emblem-blade sb-crystal-slab--interactive pl-2.5 pr-3.5 flex items-center gap-1.5 shrink-0 group cursor-pointer"
          onClick={(e) => {
            if (!isPlainLeftClick(e)) return;
            e.preventDefault();
            triggerHaptic("selection");
            if (onSelectTab) onSelectTab("what_changed");
            else onOpenLinktree();
          }}
          title="Stock Bloc — What Changed"
        >
          <CrystalFacetsOverlay />
          <div className="relative shrink-0 flex items-center justify-center">
            {/* Translucent quartz crystal spikes radiating behind the SB crest (matches photo-3.jpg) */}
            <svg
              aria-hidden="true"
              viewBox="0 0 54 54"
              className="sb-x-emblem-spikes pointer-events-none absolute inset-0 w-full h-full opacity-70"
            >
              <polygon points="27,1 32,16 22,16" fill="rgba(165,243,252,0.52)" stroke="rgba(240,253,255,0.85)" strokeWidth="0.7" />
              <polygon points="6,10 20,20 14,27" fill="rgba(103,232,249,0.44)" stroke="rgba(224,248,255,0.75)" strokeWidth="0.65" />
              <polygon points="48,10 34,20 40,27" fill="rgba(125,211,252,0.42)" stroke="rgba(224,248,255,0.75)" strokeWidth="0.65" />
              <polygon points="3,36 17,30 19,38" fill="rgba(56,189,248,0.44)" stroke="rgba(206,242,255,0.72)" strokeWidth="0.65" />
              <polygon points="10,50 22,38 28,44" fill="rgba(45,212,191,0.44)" stroke="rgba(204,251,241,0.72)" strokeWidth="0.65" />
              <polygon points="44,49 32,37 38,32" fill="rgba(125,211,252,0.4)" stroke="rgba(224,248,255,0.7)" strokeWidth="0.65" />
            </svg>
            <StockBlocLogo
              size="sm"
              showText={false}
              className="relative z-10 group-hover:scale-105 transition-transform duration-200 drop-shadow-[0_0_14px_rgba(0,245,212,0.68)]"
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              {/* Mobile stacked 2-line emblem matching mockup so row 1 stays strictly single-row at 390px */}
              <span className="sm:hidden font-display text-[9.5px] font-black tracking-[0.07em] sb-glow-sapphire uppercase group-hover:text-[#7dd3fc] transition-colors leading-[1.06] flex flex-col">
                <span>STOCK</span>
                <span>
                  BLOC<span className="text-[#38bdf8]">.</span>
                </span>
              </span>
              {/* Desktop horizontal emblem */}
              <span className="hidden sm:flex font-display text-[14px] lg:text-base font-black tracking-[0.12em] lg:tracking-[0.16em] sb-glow-sapphire uppercase group-hover:text-[#7dd3fc] transition-colors items-center gap-1 leading-none">
                STOCK BLOC<span className="text-[#38bdf8]">.</span>
              </span>
              {minimalMobile && (
                <span className="sm:hidden text-[8.5px] font-mono font-extrabold uppercase tracking-[0.1em] text-[#67e8f9]">
                  SIM
                </span>
              )}
            </div>
            <p className="sb-fold-header-sub hidden sm:flex text-[8.5px] lg:text-[9px] text-[#7dd3fc] font-martian tracking-[0.12em] lg:tracking-[0.16em] uppercase leading-none mt-1 items-center gap-1.5">
              <span>QUANT TERMINAL</span>
              {!compact && timeStr && (
                <span className="hidden lg:inline-flex items-center gap-1.5">
                  <span className="text-sky-500">·</span>
                  <span className="text-[#DCEBFF] tabular-nums-strict">
                    {timeStr}
                  </span>
                </span>
              )}
            </p>
          </div>
        </a>

        {/* Live Data Status Button — hidden on compact/minimalMobile/hideDataStatus routes */}
        {!compact && !minimalMobile && !hideDataStatus && (
          <div className="order-3 sm:order-2 w-full sm:w-auto max-w-full sm:mr-auto md:mr-0 flex items-center sm:pl-1 min-w-0">
            <button
              type="button"
              onClick={() => {
                triggerHaptic("selection");
                if (onOpenDataStatus) onOpenDataStatus();
              }}
              aria-label={`Data feed status: ${liveStatus.label}`}
              data-status-severity={liveStatus.severity}
              className={`sb-x-status sb-x-head sb-hologlass-btn sb-crystal-slab sb-crystal-slab--cut-sm sb-crystal-slab--interactive px-2.5 text-[10px] lg:text-[11px] font-mono font-bold tracking-normal flex items-center gap-1.5 cursor-pointer whitespace-nowrap w-auto max-w-full lg:max-w-[280px] min-w-0 text-[#EFF7FF] ${
                liveStatus.severity === "fresh"
                  ? "sb-hologlass-btn--green sb-crystal-slab--teal"
                  : liveStatus.severity === "delayed" || liveStatus.severity === "unavailable"
                    ? "sb-hologlass-btn--blue sb-crystal-slab--sapphire"
                    : "sb-hologlass-btn--teal sb-crystal-slab--diamond"
              }`}
              title={liveStatus.title}
            >
              <CrystalFacetsOverlay />
              <span
                aria-hidden="true"
                className={`w-2 h-2 rounded-full shrink-0 ${
                  liveStatus.severity === "fresh"
                    ? "bg-[#00f5d4] shadow-[0_0_8px_#00f5d4]"
                    : liveStatus.severity === "delayed" || liveStatus.severity === "unavailable"
                      ? "bg-[#38bdf8] shadow-[0_0_8px_#38bdf8]"
                      : "bg-cyan-300"
                }`}
              />
              <span className="tabular-nums-strict truncate text-[#EFF7FF]">{liveStatus.label}</span>
            </button>
          </div>
        )}

        {/* Center: Tapered Quartz Prism Command Search Trigger (⌘K) — lg+ so 844px landscape never clips */}
        <div className="hidden lg:flex lg:order-3 flex-1 max-w-md mx-2">
          <button
            type="button"
            onClick={() => {
              triggerHaptic("light");
              onOpenSearch();
            }}
            data-crystal-tone="sapphire"
            className="sb-x-head sb-hologlass-btn sb-hologlass-btn--blue sb-crystal-slab sb-crystal-slab--sapphire sb-crystal-slab--interactive w-full px-4 text-left flex items-center justify-between gap-2 text-xs text-[#EFF7FF] group cursor-pointer"
            title="Search tickers, filings, or views (⌘K)"
          >
            <CrystalFacetsOverlay />
            <span className="flex items-center gap-2 truncate">
              <Search className="w-3.5 h-3.5 text-[#7dd3fc] shrink-0" />
              <span className="font-mono text-[11px] font-semibold text-[#DCEBFF] truncate">
                Search tickers or jump to any section...
              </span>
            </span>
            <kbd className="px-1.5 py-0.5 text-[9.5px] font-martian font-bold text-[#DCEBFF] bg-sky-400/15 border border-sky-300/35 shrink-0">
              ⌘K
            </kbd>
          </button>
        </div>

        {/* Right: Persistent Account Chip + Brilliant-Cut Mobile Jewels + Desktop Gemstone Actions */}
        <div className="order-2 sm:order-4 flex-1 sm:flex-initial min-w-0 flex items-center justify-end gap-1.5 lg:gap-2 sm:shrink-0">
          {/* Mobile Search Brilliant-Cut Octagonal Jewel (< 640px) */}
          <button
            type="button"
            onClick={() => {
              triggerHaptic("light");
              onOpenSearch();
            }}
            data-crystal-tone="cyan"
            className="sm:hidden sb-x-gem sb-x-head sb-hologlass-btn sb-hologlass-btn--teal sb-crystal-slab sb-crystal-slab--cyan sb-crystal-jewel-btn sb-crystal-slab--interactive xeno-cmd-btn text-white flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f5d4]"
            aria-label="Search tickers"
          >
            <CrystalFacetsOverlay variant="keycap" />
            <Search className="w-4 h-4 text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.75)]" />
          </button>

          {/* Landscape Phone / Tablet Search Brilliant-Cut Jewel (640px - 1023px) */}
          <button
            type="button"
            onClick={() => {
              triggerHaptic("light");
              onOpenSearch();
            }}
            data-crystal-tone="cyan"
            className="hidden sm:flex lg:hidden sb-x-gem sb-x-head sb-hologlass-btn sb-hologlass-btn--teal sb-crystal-slab sb-crystal-slab--cyan sb-crystal-jewel-btn sb-crystal-slab--interactive xeno-cmd-btn text-white items-center justify-center cursor-pointer"
            title="Search tickers (⌘K)"
          >
            <CrystalFacetsOverlay variant="keycap" />
            <Search className="w-4 h-4 text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.75)]" />
          </button>

          {/* Desktop Workstation Actions (>= 640px) — Tapered Cut Gemstones matching photo-3.jpg */}
          <button
            type="button"
            onClick={() => {
              triggerHaptic("selection");
              if (onOpenAiAssistant) onOpenAiAssistant();
            }}
            data-crystal-tone="sapphire"
            className="hidden sm:flex sb-x-head sb-hologlass-btn sb-hologlass-btn--blue sb-crystal-slab sb-crystal-slab--sapphire sb-crystal-slab--interactive px-3 xeno-cmd-btn text-white text-[10.5px] lg:text-[11px] font-alien-hud font-bold tracking-wider items-center gap-1.5 cursor-pointer shrink-0"
            title="Launch AI Market Copilot Chat"
          >
            <CrystalFacetsOverlay variant="keycap" />
            <Sparkles className="w-3.5 h-3.5 text-sky-200" />
            <span>COPILOT</span>
          </button>

          <a
            href={TAB_TO_ROUTE.my_bloc}
            data-crystal-tone="teal"
            onClick={(e) => {
              if (!isPlainLeftClick(e)) return;
              e.preventDefault();
              triggerHaptic("selection");
              if (onSelectTab) onSelectTab("my_bloc");
            }}
            className="hidden sm:flex sb-x-head sb-hologlass-btn sb-hologlass-btn--teal sb-crystal-slab sb-crystal-slab--teal sb-crystal-slab--interactive px-3 xeno-cmd-btn text-white text-[10.5px] lg:text-[11px] font-alien-hud font-bold tracking-wider items-center gap-1.5 cursor-pointer shrink-0"
            title="My Bloc Saved Portfolio"
          >
            <CrystalFacetsOverlay variant="keycap" />
            <UserCheck className="w-3.5 h-3.5 text-teal-200" />
            <span>MY BLOC</span>
          </a>

          {onOpenBloombergTerminal && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic("selection");
                onOpenBloombergTerminal();
              }}
              data-crystal-tone="diamond"
              className="hidden xl:flex sb-x-head sb-hologlass-btn sb-hologlass-btn--teal sb-crystal-slab sb-crystal-slab--diamond sb-crystal-slab--cut-sm sb-crystal-slab--interactive px-3 text-white text-[11px] font-alien-hud font-black tracking-wider items-center gap-1.5 cursor-pointer shrink-0"
              title="Open SB Terminal Workstation"
            >
              <CrystalFacetsOverlay />
              <Terminal className="w-3.5 h-3.5 text-cyan-200" />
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
              data-crystal-tone="diamond"
              className={`hidden lg:flex sb-x-gem sb-x-head sb-hologlass-btn sb-hologlass-btn--teal sb-crystal-slab sb-crystal-slab--diamond sb-crystal-jewel-btn sb-crystal-slab--interactive text-[10px] font-mono font-bold items-center justify-center gap-1 cursor-pointer shrink-0 text-white ${
                isDayMode ? "sb-hologlass-btn--active sb-crystal-slab--active" : "xeno-cmd-btn"
              }`}
              title="Toggle Day Mode / Dark Mode"
            >
              <CrystalFacetsOverlay variant="keycap" />
              <Contrast className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              triggerHaptic("light");
              onOpenShare();
            }}
            data-crystal-tone="diamond"
            className="hidden lg:flex sb-x-gem sb-x-head sb-hologlass-btn sb-hologlass-btn--teal sb-crystal-slab sb-crystal-slab--diamond sb-crystal-jewel-btn sb-crystal-slab--interactive xeno-cmd-btn text-white items-center justify-center cursor-pointer shrink-0"
            title="Share Stock Bloc"
          >
            <CrystalFacetsOverlay variant="keycap" />
            <Share2 className="w-4 h-4" />
          </button>

          {/* Persistent Account Chip — visible on EVERY page on mobile & desktop */}
          <AccountMenuChip
            onOpenAuth={onOpenAuth}
            variant="header"
            testIdPrefix="header-account"
          />

          {/* Hamburger Menu Brilliant-Cut Sapphire Jewel (Phone & Desktop Drawer) */}
          <button
            type="button"
            onClick={() => {
              triggerHaptic("selection");
              setIsMobileMenuOpen((prev) => !prev);
            }}
            data-crystal-tone="sapphire"
            className="flex sb-x-gem sb-x-head sb-hologlass-btn sb-hologlass-btn--blue sb-crystal-slab sb-crystal-slab--sapphire sb-crystal-jewel-btn sb-crystal-slab--interactive xeno-cmd-btn text-white items-center justify-center cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f5d4]"
            aria-label={isMobileMenuOpen ? "Close menu" : "Open navigation menu"}
            aria-expanded={isMobileMenuOpen}
          >
            <CrystalFacetsOverlay variant="keycap" />
            {isMobileMenuOpen ? (
              <X className="w-4 h-4 text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.75)]" />
            ) : (
              <Menu className="w-4 h-4 text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.75)]" />
            )}
          </button>
        </div>
      </div>
    </header>

      {/* Full-Screen Carved Crystal Navigation Menu (Phone & Desktop) — sibling outside backdrop-filter header so fixed fills full viewport cleanly behind floating dock gems */}
      {isMobileMenuOpen && (
        <div
          data-testid="crystal-mobile-menu"
          style={{ position: "fixed" }}
          className="fixed inset-x-0 bottom-0 z-[55] sb-x-menu sb-command-space-menu px-3 pt-3 pb-[calc(var(--sb-x-dock-clear)+16px)] overflow-y-auto"
        >
          {/* Full Command-Space Optical HUD Backdrop inside the Crystal Menu (rings, depth ticks, laser tendrils, caustics, vignette) */}
          <OpticalHudBackdrop
            variant="menu"
            className="!top-[var(--sb-x-menu-top)] !h-[calc(100dvh-var(--sb-x-menu-top))]"
          />

          {/* Recessed ambient caustic halo behind the floating crystal slab stack */}
          <div aria-hidden="true" className="sb-x-menu-caustic" />

          {/* Slim truthful live feed status line (real data status only — zero fake head-tracking text) */}
          {!compact && !minimalMobile && !hideDataStatus && (
            <div className="relative z-10 flex items-center justify-center">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic("selection");
                  setIsMobileMenuOpen(false);
                  if (onOpenDataStatus) onOpenDataStatus();
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[10.5px] font-mono font-bold text-cyan-100/95 hover:text-white cursor-pointer"
                title={liveStatus.title}
              >
                <span
                  aria-hidden="true"
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    liveStatus.severity === "fresh"
                      ? "bg-[#00f5d4] shadow-[0_0_8px_#00f5d4]"
                      : liveStatus.severity === "delayed" || liveStatus.severity === "unavailable"
                        ? "bg-sky-400"
                        : "bg-cyan-300"
                  }`}
                />
                <span className="tabular-nums-strict uppercase tracking-[0.06em]">
                  {liveStatus.label}
                </span>
              </button>
            </div>
          )}

          {/* Primary Crystal Navigation Grid */}
          <div className="relative z-10 grid grid-cols-2 sb-x-menu-grid sb-x-menu-stage max-w-xl mx-auto w-full">
            {/* Full-Width WHAT CHANGED Ice-Cyan Crystal Bar with Glowing Waveform */}
            <a
              href={TAB_TO_ROUTE.what_changed}
              data-crystal-tone="cyan"
              onClick={(e) => {
                if (!isPlainLeftClick(e)) return;
                e.preventDefault();
                triggerHaptic("selection");
                setIsMobileMenuOpen(false);
                if (onSelectTab) onSelectTab("what_changed");
              }}
              className="col-span-2 sb-hologlass-btn sb-hologlass-btn--teal sb-crystal-slab sb-crystal-slab--cyan sb-crystal-slab--interactive min-h-[54px] px-4 py-2.5 xeno-cmd-btn text-white text-[13px] font-alien-hud font-bold tracking-[0.09em] flex items-center justify-between gap-2 cursor-pointer"
            >
              <CrystalFacetsOverlay />
              <span className="flex items-center gap-2.5 min-w-0">
                <Activity className="w-4.5 h-4.5 text-[#5efce8] shrink-0 drop-shadow-[0_0_8px_rgba(0,245,212,0.8)]" aria-hidden="true" />
                <span className="truncate drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)]">WHAT CHANGED</span>
              </span>
              <svg
                aria-hidden="true"
                viewBox="0 0 96 24"
                className="w-24 h-6 shrink-0"
              >
                <path
                  d="M2 12 H30 L37 12 L42 3 L48 21 L53 8 L58 12 H92"
                  fill="none"
                  stroke="#5efce8"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity="0.95"
                />
                <circle cx="88" cy="12" r="2.6" fill="#e0fffe" />
                <circle cx="88" cy="12" r="6" fill="#00f5d4" fillOpacity="0.28" />
              </svg>
            </a>

            {/* MARKETS — Cut Emerald Crystal */}
            <a
              href={TAB_TO_ROUTE.watchlist}
              data-crystal-tone="emerald"
              onClick={(e) => {
                if (!isPlainLeftClick(e)) return;
                e.preventDefault();
                triggerHaptic("selection");
                setIsMobileMenuOpen(false);
                if (onSelectTab) onSelectTab("watchlist");
              }}
              className="sb-hologlass-btn sb-hologlass-btn--green sb-crystal-slab sb-crystal-slab--emerald sb-crystal-slab--interactive min-h-[52px] px-3.5 py-2.5 xeno-cmd-btn text-white text-[12.5px] font-alien-hud font-bold tracking-[0.07em] flex items-center gap-2.5 cursor-pointer"
            >
              <CrystalFacetsOverlay />
              <TrendingUp className="w-4.5 h-4.5 text-emerald-200 shrink-0 drop-shadow-[0_0_8px_rgba(16,185,129,0.85)]" aria-hidden="true" />
              <span className="truncate drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)]">MARKETS</span>
            </a>

            {/* DEVELOPERS — Cut Sapphire Crystal */}
            <a
              href={TAB_TO_ROUTE.developers}
              data-crystal-tone="sapphire"
              onClick={(e) => {
                if (!isPlainLeftClick(e)) return;
                e.preventDefault();
                triggerHaptic("selection");
                setIsMobileMenuOpen(false);
                if (onSelectTab) onSelectTab("developers");
              }}
              className="sb-hologlass-btn sb-hologlass-btn--blue sb-crystal-slab sb-crystal-slab--sapphire sb-crystal-slab--interactive min-h-[52px] px-3.5 py-2.5 xeno-cmd-btn text-white text-[12.5px] font-alien-hud font-bold tracking-[0.07em] flex items-center gap-2.5 cursor-pointer"
            >
              <CrystalFacetsOverlay />
              <Terminal className="w-4.5 h-4.5 text-sky-200 shrink-0 drop-shadow-[0_0_8px_rgba(59,130,246,0.85)]" aria-hidden="true" />
              <span className="truncate drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)]">DEVELOPERS</span>
            </a>

            {/* SHOP — Clear Diamond with Crisp Sapphire Rim (zero purple fill) */}
            <a
              href="https://thestockbloc.myshopify.com/collections/all"
              target="_blank"
              rel="noopener noreferrer"
              data-crystal-tone="sapphire"
              onClick={() => {
                triggerHaptic("selection");
                setIsMobileMenuOpen(false);
              }}
              className="sb-hologlass-btn sb-crystal-slab sb-crystal-slab--sapphire sb-crystal-slab--shop-sapphire sb-crystal-slab--interactive min-h-[52px] px-3.5 py-2.5 xeno-cmd-btn text-white text-[12.5px] font-alien-hud font-bold tracking-[0.07em] flex items-center gap-2.5 cursor-pointer"
            >
              <CrystalFacetsOverlay />
              <ShoppingBag className="w-4.5 h-4.5 text-[#93c5fd] shrink-0 drop-shadow-[0_0_8px_rgba(56,189,248,0.75)]" aria-hidden="true" />
              <span className="truncate sb-glow-sapphire">SHOP</span>
              <ExternalLink className="w-3.5 h-3.5 text-[#bae6fd] ml-auto shrink-0" aria-hidden="true" />
            </a>

            {/* BOOKS & STORE — Ice Cyan Crystal */}
            <a
              href={TAB_TO_ROUTE.pricing}
              data-crystal-tone="cyan"
              onClick={(e) => {
                if (!isPlainLeftClick(e)) return;
                e.preventDefault();
                triggerHaptic("selection");
                setIsMobileMenuOpen(false);
                if (onSelectTab) onSelectTab("pricing");
              }}
              className="sb-hologlass-btn sb-hologlass-btn--teal sb-crystal-slab sb-crystal-slab--cyan sb-crystal-slab--interactive min-h-[52px] px-3.5 py-2.5 xeno-cmd-btn text-white text-[12px] font-alien-hud font-bold tracking-[0.06em] flex items-center gap-2 cursor-pointer"
            >
              <CrystalFacetsOverlay />
              <BookOpen className="w-4.5 h-4.5 text-cyan-200 shrink-0 drop-shadow-[0_0_8px_rgba(56,189,248,0.8)]" aria-hidden="true" />
              <span className="truncate drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)]">BOOKS &amp; STORE</span>
            </a>

            {/* ABOUT — Clear Diamond Crystal (Full-Width balancing primary grid) */}
            <a
              href={TAB_TO_ROUTE.brand}
              data-crystal-tone="diamond"
              data-testid="menu-about-slab"
              onClick={(e) => {
                if (!isPlainLeftClick(e)) return;
                e.preventDefault();
                triggerHaptic("selection");
                setIsMobileMenuOpen(false);
                if (onSelectTab) onSelectTab("brand");
              }}
              className="col-span-2 sb-hologlass-btn sb-crystal-slab sb-crystal-slab--diamond sb-crystal-slab--interactive min-h-[52px] px-4 py-2.5 xeno-cmd-btn text-white text-[12.5px] font-alien-hud font-bold tracking-[0.07em] flex items-center justify-center gap-2.5 cursor-pointer"
            >
              <CrystalFacetsOverlay />
              <Info className="w-4.5 h-4.5 text-white shrink-0" aria-hidden="true" />
              <span className="truncate drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)]">ABOUT</span>
            </a>
          </div>

          {/* Optical MORE Divider with glowing laser endpoint dots */}
          <div className="relative z-10 flex items-center gap-2.5 pt-1 max-w-xl mx-auto w-full" role="separator">
            <span className="h-[1px] flex-1 bg-gradient-to-r from-transparent via-cyan-300/50 to-[#00f5d4]/80" />
            <span className="w-1.5 h-1.5 rounded-full bg-[#00f5d4] shadow-[0_0_8px_#00f5d4]" aria-hidden="true" />
            <span className="text-[11px] font-mono font-extrabold uppercase tracking-[0.22em] text-cyan-200">
              MORE
            </span>
            <span className="w-1.5 h-1.5 rounded-full bg-[#00f5d4] shadow-[0_0_8px_#00f5d4]" aria-hidden="true" />
            <span className="h-[1px] flex-1 bg-gradient-to-l from-transparent via-cyan-300/50 to-[#00f5d4]/80" />
          </div>

          {/* Secondary Crystal Grid: Full-Width THE ARENA (90s SIM) + Crystal Bars */}
          <div className="relative z-10 grid grid-cols-2 sb-x-menu-grid sb-x-menu-stage max-w-xl mx-auto w-full">
            <a
              href={TAB_TO_ROUTE.the_arena}
              data-crystal-tone="cyan"
              aria-label="THE ARENA 90s SIM Simulation"
              onClick={(e) => {
                if (!isPlainLeftClick(e)) return;
                e.preventDefault();
                triggerHaptic("selection");
                setIsMobileMenuOpen(false);
                if (onSelectTab) onSelectTab("the_arena");
              }}
              className="col-span-2 sb-hologlass-btn sb-hologlass-btn--teal sb-crystal-slab sb-crystal-slab--cyan sb-crystal-slab--interactive min-h-[52px] px-4 py-2.5 xeno-cmd-btn text-white text-[13px] font-alien-hud font-bold tracking-[0.08em] flex items-center gap-2.5 cursor-pointer"
            >
              <CrystalFacetsOverlay />
              <Target className="w-4.5 h-4.5 text-[#5efce8] shrink-0 drop-shadow-[0_0_8px_rgba(0,245,212,0.8)]" aria-hidden="true" />
              <span className="drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)]">THE ARENA</span>
              <span className="ml-auto sb-crystal-gem-pill sb-x-chip inline-flex items-center justify-center bg-[#062a34]/90 text-[#67f8e8] text-[10px] font-mono font-extrabold tracking-[0.08em] whitespace-nowrap">
                90s SIM
              </span>
            </a>

            <a
              href={TAB_TO_ROUTE.education}
              data-crystal-tone="diamond"
              onClick={(e) => {
                if (!isPlainLeftClick(e)) return;
                e.preventDefault();
                triggerHaptic("selection");
                setIsMobileMenuOpen(false);
                if (onSelectTab) onSelectTab("education");
              }}
              className="sb-hologlass-btn sb-hologlass-btn--teal sb-crystal-slab sb-crystal-slab--diamond sb-crystal-slab--cut-sm sb-crystal-slab--interactive min-h-[46px] px-3 py-2 xeno-cmd-btn text-white text-xs font-alien-hud font-bold tracking-[0.06em] flex items-center gap-2 cursor-pointer"
            >
              <CrystalFacetsOverlay />
              <GraduationCap className="w-4 h-4 text-cyan-300 shrink-0" aria-hidden="true" />
              <span className="truncate">EDUCATION</span>
            </a>

            <a
              href={TAB_TO_ROUTE.real_estate}
              data-crystal-tone="diamond"
              onClick={(e) => {
                if (!isPlainLeftClick(e)) return;
                e.preventDefault();
                triggerHaptic("selection");
                setIsMobileMenuOpen(false);
                if (onSelectTab) onSelectTab("real_estate");
              }}
              className="sb-hologlass-btn sb-hologlass-btn--teal sb-crystal-slab sb-crystal-slab--diamond sb-crystal-slab--cut-sm sb-crystal-slab--interactive min-h-[46px] px-3 py-2 xeno-cmd-btn text-white text-xs font-alien-hud font-bold tracking-[0.06em] flex items-center gap-2 cursor-pointer"
            >
              <CrystalFacetsOverlay />
              <Building2 className="w-4 h-4 text-cyan-200 shrink-0" aria-hidden="true" />
              <span className="truncate">REAL ESTATE</span>
            </a>

            <a
              href={TAB_TO_ROUTE.credit}
              data-crystal-tone="diamond"
              onClick={(e) => {
                if (!isPlainLeftClick(e)) return;
                e.preventDefault();
                triggerHaptic("selection");
                setIsMobileMenuOpen(false);
                if (onSelectTab) onSelectTab("credit");
              }}
              className="sb-hologlass-btn sb-hologlass-btn--teal sb-crystal-slab sb-crystal-slab--diamond sb-crystal-slab--cut-sm sb-crystal-slab--interactive min-h-[46px] px-3 py-2 xeno-cmd-btn text-white text-xs font-alien-hud font-bold tracking-[0.06em] flex items-center gap-2 cursor-pointer"
            >
              <CrystalFacetsOverlay />
              <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
              <span className="truncate">CREDIT</span>
            </a>

            <a
              href={TAB_TO_ROUTE.community}
              data-crystal-tone="diamond"
              onClick={(e) => {
                if (!isPlainLeftClick(e)) return;
                e.preventDefault();
                triggerHaptic("selection");
                setIsMobileMenuOpen(false);
                if (onSelectTab) onSelectTab("community");
              }}
              className="sb-hologlass-btn sb-hologlass-btn--blue sb-crystal-slab sb-crystal-slab--diamond sb-crystal-slab--cut-sm sb-crystal-slab--interactive min-h-[46px] px-3 py-2 xeno-cmd-btn text-white text-xs font-alien-hud font-bold tracking-[0.06em] flex items-center gap-2 cursor-pointer"
            >
              <CrystalFacetsOverlay />
              <Users className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
              <span className="truncate">COMMUNITY</span>
            </a>

            <a
              href={TAB_TO_ROUTE.labs}
              data-crystal-tone="diamond"
              onClick={(e) => {
                if (!isPlainLeftClick(e)) return;
                e.preventDefault();
                triggerHaptic("selection");
                setIsMobileMenuOpen(false);
                if (onSelectTab) onSelectTab("labs");
              }}
              className="sb-hologlass-btn sb-hologlass-btn--teal sb-crystal-slab sb-crystal-slab--diamond sb-crystal-slab--cut-sm sb-crystal-slab--interactive min-h-[46px] px-3 py-2 xeno-cmd-btn text-white text-xs font-alien-hud font-bold tracking-[0.06em] flex items-center gap-2 cursor-pointer"
            >
              <CrystalFacetsOverlay />
              <FlaskConical className="w-4 h-4 text-cyan-300 shrink-0" aria-hidden="true" />
              <span className="truncate">LABS</span>
            </a>

            <a
              href={TAB_TO_ROUTE.benchmark}
              data-crystal-tone="diamond"
              onClick={(e) => {
                if (!isPlainLeftClick(e)) return;
                e.preventDefault();
                triggerHaptic("selection");
                setIsMobileMenuOpen(false);
                if (onSelectTab) onSelectTab("benchmark");
              }}
              className="sb-hologlass-btn sb-hologlass-btn--teal sb-crystal-slab sb-crystal-slab--diamond sb-crystal-slab--cut-sm sb-crystal-slab--interactive min-h-[46px] px-3 py-2 xeno-cmd-btn text-white text-xs font-alien-hud font-bold tracking-[0.06em] flex items-center gap-2 cursor-pointer"
            >
              <CrystalFacetsOverlay />
              <Trophy className="w-4 h-4 text-cyan-200 shrink-0" aria-hidden="true" />
              <span className="truncate">BENCHMARK</span>
            </a>

            <a
              href={TAB_TO_ROUTE.build_hire}
              data-crystal-tone="teal"
              onClick={(e) => {
                if (!isPlainLeftClick(e)) return;
                e.preventDefault();
                triggerHaptic("selection");
                setIsMobileMenuOpen(false);
                if (onSelectTab) onSelectTab("build_hire");
              }}
              className="col-span-2 sb-hologlass-btn sb-hologlass-btn--teal sb-crystal-slab sb-crystal-slab--teal sb-crystal-slab--cut-sm sb-crystal-slab--interactive min-h-[48px] px-3.5 py-2 xeno-cmd-btn text-white text-xs font-alien-hud font-bold tracking-[0.07em] flex items-center justify-between gap-2 cursor-pointer"
            >
              <CrystalFacetsOverlay />
              <span className="flex items-center gap-2 min-w-0">
                <Wrench className="w-4 h-4 text-teal-200 shrink-0" aria-hidden="true" />
                <span className="truncate">BUILD WITH STOCK BLOC</span>
              </span>
              <span className="text-[10px] font-mono font-bold text-teal-100/90 whitespace-nowrap">
                /build
              </span>
            </a>
          </div>
        </div>
      )}
    </>
  );
};
