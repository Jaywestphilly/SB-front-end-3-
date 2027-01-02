import React, { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { Search, RefreshCw, AlertCircle, ChevronRight, ExternalLink, FileText } from "lucide-react";
import { StockTicker } from "../types";
import { fetchWithPaywallHandling } from "../utils/apiClient";
import { triggerHaptic } from "../utils/haptics";
import { formatCheckedTimeEt } from "../utils/timeUtils";

interface DailyTriggerItem {
  ticker: string;
  event: string;
  filedDate: string;
  recommended_endpoint?: string | null;
  items?: string[];
  filingUrl?: string;
  sbScoreDelta?: number;
  riskDelta?: number | { netNewRisks?: number; added?: number; removed?: number; changed?: number };
}

interface DailyTriggersPayload {
  asOf?: string;
  windowHours?: number;
  triggers?: DailyTriggerItem[];
  error?: string;
}

export interface WhatChangedRow {
  id: string;
  ticker: string;
  description: string;
  timestampMs: number;
  event?: string;
  filedDate?: string;
  items?: string[];
  filingUrl?: string;
  deltaBadge?: {
    label: string;
    tone: "positive" | "negative" | "neutral";
  };
}

interface WhatChangedHomeProps {
  stocks: StockTicker[];
  onSelectStock: (stock: StockTicker) => void;
  onSelectTickerSymbol: (symbol: string) => void;
  compact?: boolean;
}

const DEFAULT_WINDOW_HOURS = 24;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const SB_BASELINE_STORAGE_KEY = "stockbloc_sb_score_baseline_v1";

const SEC_8K_ITEM_LABELS: Record<string, string> = {
  "1.01": "material agreement",
  "1.02": "termination of material agreement",
  "1.03": "bankruptcy or receivership",
  "2.01": "acquisition or disposition of assets",
  "2.02": "quarterly results",
  "2.03": "new financial obligation",
  "2.04": "triggering financial event",
  "2.05": "restructuring or exit costs",
  "2.06": "material impairment",
  "3.01": "delisting or listing transfer",
  "3.02": "unregistered equity sales",
  "3.03": "shareholder rights modification",
  "4.01": "auditor change",
  "4.02": "financial restatement notice",
  "5.01": "change in control",
  "5.02": "executive or board change",
  "5.03": "charter or bylaw amendment",
  "5.07": "shareholder vote results",
  "7.01": "Regulation FD update",
  "8.01": "material corporate update",
  "9.01": "financial exhibits",
};

function formatShortDate(dateInput?: string | number): string {
  if (!dateInput) return "";
  const d =
    typeof dateInput === "number"
      ? new Date(dateInput)
      : /^\d{4}-\d{2}-\d{2}$/.test(dateInput)
        ? new Date(`${dateInput}T12:00:00Z`)
        : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function parseDateMs(dateInput?: string): number {
  if (!dateInput) return 0;
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(dateInput)
    ? `${dateInput}T17:30:00Z`
    : dateInput;
  const parsed = Date.parse(iso);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function describeTriggerPlainEnglish(trigger: DailyTriggerItem): string {
  const form = String(trigger.event || "").toUpperCase();
  const dateLabel = formatShortDate(trigger.filedDate);
  const dateSuffix = dateLabel ? ` (${dateLabel})` : "";

  if (form === "8-K") {
    const cleanItems = Array.isArray(trigger.items)
      ? trigger.items.map((c) => String(c).replace(/^Item\s+/i, "").trim()).filter(Boolean)
      : [];
    const primaryLabels = cleanItems
      .filter((code) => code !== "9.01" || cleanItems.length === 1)
      .map((code) => SEC_8K_ITEM_LABELS[code] || `Item ${code}`)
      .slice(0, 2);

    if (primaryLabels.length > 0) {
      return `Filed Form 8-K disclosing ${primaryLabels.join(" and ")}${dateSuffix}`;
    }
    return `Filed Form 8-K current report${dateSuffix}`;
  }

  if (form === "10-K") {
    return `Filed Form 10-K annual report${dateSuffix}`;
  }

  if (form === "10-Q") {
    return `Filed Form 10-Q quarterly report${dateSuffix}`;
  }

  if (form === "13F" || form === "13F-HR") {
    return `Reported new Form 13F institutional holdings${dateSuffix}`;
  }

  return `Filed ${trigger.event || "material filing"}${dateSuffix}`;
}

function extractRealDeltaBadge(
  item: DailyTriggerItem
): WhatChangedRow["deltaBadge"] | undefined {
  if (typeof item.sbScoreDelta === "number" && Number.isFinite(item.sbScoreDelta) && item.sbScoreDelta !== 0) {
    const rounded = Math.round(item.sbScoreDelta);
    if (rounded !== 0) {
      return {
        label: `SB ${rounded > 0 ? `+${rounded}` : rounded}`,
        tone: rounded > 0 ? "positive" : "negative",
      };
    }
  }

  if (typeof item.riskDelta === "number" && Number.isFinite(item.riskDelta) && item.riskDelta !== 0) {
    const rounded = Math.round(item.riskDelta);
    if (rounded !== 0) {
      return {
        label: `Risk ${rounded > 0 ? `+${rounded}` : rounded}`,
        tone: rounded > 0 ? "negative" : "positive",
      };
    }
  }

  if (item.riskDelta && typeof item.riskDelta === "object") {
    const net = item.riskDelta.netNewRisks;
    if (typeof net === "number" && Number.isFinite(net) && net !== 0) {
      const rounded = Math.round(net);
      return {
        label: `Risk ${rounded > 0 ? `+${rounded}` : rounded}`,
        tone: rounded > 0 ? "negative" : "positive",
      };
    }
  }

  return undefined;
}

interface StoredSbBaseline {
  savedAtMs: number;
  scores: Record<string, number>;
}

function detectObservedSbScoreMoves(stocks: StockTicker[]): WhatChangedRow[] {
  if (typeof window === "undefined" || !stocks || stocks.length === 0) return [];

  const liveScores: Record<string, number> = {};
  for (const s of stocks) {
    if (
      !s.quotePending &&
      typeof s.price === "number" &&
      s.price > 0 &&
      typeof s.sbScore === "number" &&
      Number.isFinite(s.sbScore) &&
      s.sbScore > 0
    ) {
      liveScores[s.symbol.toUpperCase()] = Math.round(s.sbScore);
    }
  }

  if (Object.keys(liveScores).length === 0) return [];

  const nowMs = Date.now();
  let baseline: StoredSbBaseline | null = null;
  try {
    const raw = window.localStorage.getItem(SB_BASELINE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StoredSbBaseline;
      if (
        parsed &&
        typeof parsed.savedAtMs === "number" &&
        nowMs - parsed.savedAtMs <= ONE_DAY_MS &&
        parsed.scores &&
        typeof parsed.scores === "object"
      ) {
        baseline = parsed;
      }
    }
  } catch {
    baseline = null;
  }

  if (!baseline) {
    try {
      window.localStorage.setItem(
        SB_BASELINE_STORAGE_KEY,
        JSON.stringify({ savedAtMs: nowMs, scores: liveScores })
      );
    } catch {
      // Ignore storage quota errors
    }
    return [];
  }

  const moves: WhatChangedRow[] = [];
  for (const [symbol, currentScore] of Object.entries(liveScores)) {
    const prevScore = baseline.scores[symbol];
    if (typeof prevScore !== "number" || !Number.isFinite(prevScore)) continue;
    const delta = currentScore - prevScore;
    if (Math.abs(delta) >= 2) {
      const verb = delta > 0 ? "rose" : "fell";
      moves.push({
        id: `sb-move-${symbol}-${prevScore}-${currentScore}`,
        ticker: symbol,
        description: `SB Score ${verb} from ${prevScore} to ${currentScore}`,
        timestampMs: nowMs,
        deltaBadge: {
          label: `SB ${delta > 0 ? `+${delta}` : delta}`,
          tone: delta > 0 ? "positive" : "negative",
        },
      });
    }
  }

  return moves;
}

export const WhatChangedHome: React.FC<WhatChangedHomeProps> = ({
  stocks,
  onSelectStock,
  onSelectTickerSymbol,
  compact = false,
}) => {
  const [searchValue, setSearchValue] = useState("");
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [selectedSuggestionIndex, setSelectedSuggestionIndex] = useState(0);

  const [triggerRows, setTriggerRows] = useState<WhatChangedRow[]>([]);
  const [filing13fRows, setFiling13fRows] = useState<WhatChangedRow[]>([]);
  const [windowHours, setWindowHours] = useState<number>(DEFAULT_WINDOW_HOURS);
  const [feedAsOf, setFeedAsOf] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);

  const searchContainerRef = useRef<HTMLDivElement>(null);

  const loadFeed = useCallback(async (isManualRetry = false) => {
    if (isManualRetry) {
      setIsRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);

    try {
      const triggersRes = await fetch("/api/v1/signals/daily-triggers", {
        signal: controller.signal,
        credentials: "same-origin",
      });
      clearTimeout(timeoutId);

      if (!triggersRes.ok) {
        let errMessage = "Could not load recent filings right now.";
        try {
          const errJson = (await triggersRes.json()) as DailyTriggersPayload;
          if (errJson?.error) errMessage = errJson.error;
        } catch {
          // keep plain error message
        }
        throw new Error(errMessage);
      }

      const payload = (await triggersRes.json()) as DailyTriggersPayload;
      if (payload?.error) {
        throw new Error(payload.error);
      }

      const nowMs = Date.now();
      const effectiveWindowHours =
        typeof payload?.windowHours === "number" &&
        Number.isFinite(payload.windowHours) &&
        payload.windowHours > 0
          ? Math.round(payload.windowHours)
          : DEFAULT_WINDOW_HOURS;
      const windowMs = effectiveWindowHours * 60 * 60 * 1000;

      setWindowHours(effectiveWindowHours);
      setFeedAsOf(typeof payload?.asOf === "string" && payload.asOf ? payload.asOf : null);

      const rawTriggers = Array.isArray(payload?.triggers) ? payload.triggers : [];
      const mappedTriggers: WhatChangedRow[] = rawTriggers
        .filter((item) => item && item.ticker)
        .map((item, idx) => {
          const ts = parseDateMs(item.filedDate) || parseDateMs(payload.asOf) || nowMs;
          return {
            id: `trigger-${item.ticker}-${item.event}-${item.filedDate}-${idx}`,
            ticker: String(item.ticker).toUpperCase(),
            description: describeTriggerPlainEnglish(item),
            timestampMs: ts,
            event: item.event,
            filedDate: item.filedDate,
            items: Array.isArray(item.items) ? item.items : undefined,
            filingUrl: item.filingUrl,
            deltaBadge: extractRealDeltaBadge(item),
          };
        });

      setTriggerRows(mappedTriggers);

      // Also check existing 13F filings endpoint, keeping ONLY filings within the same windowHours window
      try {
        const filingsRes = await fetchWithPaywallHandling<any>("/api/13f/filings");
        if (filingsRes.ok && filingsRes.data && Array.isArray(filingsRes.data.funds)) {
          const recent13f: WhatChangedRow[] = [];
          const seenKeys = new Set<string>();

          for (const fund of filingsRes.data.funds) {
            const filedOn = String(fund.filingDate || fund.filing_date || "").trim();
            const ts = parseDateMs(filedOn);
            if (!ts || nowMs - ts > windowMs) continue;

            const fundName = String(fund.fundName || fund.fund_name || "Institutional Fund").trim();
            const holdings = Array.isArray(fund.topHoldings) ? fund.topHoldings : [];
            const dateLabel = formatShortDate(filedOn);

            for (const h of holdings) {
              const sym = String(h?.symbol || "").trim().toUpperCase();
              if (!sym) continue;
              const dedupeKey = `${sym}|${fundName}|${filedOn}`;
              if (seenKeys.has(dedupeKey)) continue;
              seenKeys.add(dedupeKey);

              const action = String(h?.changeType || "").toUpperCase();
              const verb =
                action === "NEW"
                  ? "initiated a position in"
                  : action === "INCREASED"
                    ? "increased its stake in"
                    : action === "DECREASED"
                      ? "trimmed its stake in"
                      : "reported holdings in";

              recent13f.push({
                id: `13f-${dedupeKey}`,
                ticker: sym,
                description: `${fundName} ${verb} ${sym} via Form 13F${dateLabel ? ` (${dateLabel})` : ""}`,
                timestampMs: ts,
                event: "13F-HR",
                filedDate: filedOn || undefined,
              });
            }
          }
          setFiling13fRows(recent13f);
        }
      } catch {
        // Non-blocking: daily-triggers remains the primary free feed
      }
    } catch (err: any) {
      clearTimeout(timeoutId);
      const isTimeout = err?.name === "AbortError";
      setError(
        isTimeout
          ? "Request timed out while checking recent SEC filings."
          : err?.message || "Could not load recent filings right now."
      );
      setTriggerRows([]);
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadFeed(false);
  }, [loadFeed]);

  // Close search dropdown on outside click
  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setIsSearchFocused(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  const sbMoveRows = useMemo(() => detectObservedSbScoreMoves(stocks), [stocks]);

  // Chronological feed sorted newest first
  const feedRows = useMemo(() => {
    const combined = [...triggerRows, ...filing13fRows, ...sbMoveRows];
    combined.sort((a, b) => b.timestampMs - a.timestampMs);
    return combined;
  }, [triggerRows, filing13fRows, sbMoveRows]);

  const selectedRow = useMemo(() => {
    if (feedRows.length === 0) return null;
    if (selectedRowId) {
      const match = feedRows.find((r) => r.id === selectedRowId);
      if (match) return match;
    }
    return feedRows[0];
  }, [feedRows, selectedRowId]);

  const openTickerForRow = useCallback(
    (ticker: string) => {
      const matched = stocks.find(
        (s) => s.symbol.toUpperCase() === ticker.toUpperCase()
      );
      if (matched) {
        onSelectStock(matched);
      } else {
        onSelectTickerSymbol(ticker);
      }
    },
    [stocks, onSelectStock, onSelectTickerSymbol]
  );

  const searchMatches = useMemo(() => {
    const q = searchValue.trim().toLowerCase();
    if (!q) return stocks.slice(0, 6);
    const exactOrPrefix: StockTicker[] = [];
    const partial: StockTicker[] = [];
    for (const s of stocks) {
      const sym = s.symbol.toLowerCase();
      const name = s.name.toLowerCase();
      if (sym === q || sym.startsWith(q)) {
        exactOrPrefix.push(s);
      } else if (sym.includes(q) || name.includes(q)) {
        partial.push(s);
      }
    }
    return [...exactOrPrefix, ...partial].slice(0, 8);
  }, [stocks, searchValue]);

  useEffect(() => {
    setSelectedSuggestionIndex(0);
  }, [searchValue]);

  const handleOpenTickerFromSearch = useCallback(
    (tickerOrStock?: StockTicker | string) => {
      triggerHaptic("selection");
      setIsSearchFocused(false);

      if (tickerOrStock && typeof tickerOrStock !== "string") {
        onSelectStock(tickerOrStock);
        setSearchValue("");
        return;
      }

      const raw = (typeof tickerOrStock === "string" ? tickerOrStock : searchValue)
        .trim()
        .toUpperCase();
      if (!raw) return;

      const exact = stocks.find((s) => s.symbol.toUpperCase() === raw);
      if (exact) {
        onSelectStock(exact);
      } else if (searchMatches.length > 0 && !tickerOrStock) {
        onSelectStock(searchMatches[selectedSuggestionIndex] || searchMatches[0]);
      } else {
        onSelectTickerSymbol(raw);
      }
      setSearchValue("");
    },
    [stocks, searchValue, searchMatches, selectedSuggestionIndex, onSelectStock, onSelectTickerSymbol]
  );

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setIsSearchFocused(true);
      setSelectedSuggestionIndex((prev) =>
        Math.min(prev + 1, Math.max(0, searchMatches.length - 1))
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedSuggestionIndex((prev) => Math.max(0, prev - 1));
    } else if (e.key === "Escape") {
      setIsSearchFocused(false);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (isSearchFocused && searchMatches[selectedSuggestionIndex]) {
        handleOpenTickerFromSearch(searchMatches[selectedSuggestionIndex]);
      } else {
        handleOpenTickerFromSearch();
      }
    }
  };

  return (
    <div
      className={
        compact
          ? "w-full space-y-5"
          : "sb-fold-container w-full max-w-3xl min-[900px]:max-w-6xl mx-auto px-3 sm:px-6 pt-10 sm:pt-14 pb-16 space-y-8"
      }
    >
      {/* Headline */}
      <header className={compact ? "space-y-4" : "space-y-5"}>
        {compact ? (
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div className="space-y-1">
              <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#00f5d4]/80">
                SEC Filings &amp; Ticker Dossier
              </div>
              <h2 className="text-xl sm:text-2xl font-black font-display text-[#f2faff] tracking-tight leading-tight text-balance">
                Know what changed before everyone else.
              </h2>
            </div>
          </div>
        ) : (
          <h1 className="text-3xl sm:text-4xl md:text-[2.75rem] font-black font-display text-[#f2faff] tracking-tight leading-[1.12] text-balance">
            Know what changed before everyone else.
          </h1>
        )}

        {/* Single Ticker Search Bar */}
        <div ref={searchContainerRef} className="relative">
          <div className="sb-terminal-card sb-accent-teal relative flex items-center focus-within:!border-[#00f5d4] transition-colors">
            <Search
              className="w-4 h-4 text-[#00f5d4] ml-4 shrink-0 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchValue}
              onFocus={() => setIsSearchFocused(true)}
              onChange={(e) => {
                setSearchValue(e.target.value);
                setIsSearchFocused(true);
              }}
              onKeyDown={handleSearchKeyDown}
              placeholder="Search ticker (e.g. NVDA, AAPL, ANT, TSLA)..."
              aria-label="Search ticker"
              className="w-full bg-transparent px-3.5 py-3.5 text-sm sm:text-base font-mono text-white placeholder-slate-400 focus:outline-none min-w-0"
            />
            {searchValue.trim().length > 0 && (
              <button
                type="button"
                onClick={() => handleOpenTickerFromSearch()}
                className="mr-2 px-3.5 py-1.5 bg-[#00f5d4] hover:bg-[#38fff0] text-slate-950 font-mono font-bold text-xs uppercase tracking-wider transition-colors cursor-pointer shrink-0"
              >
                Open
              </button>
            )}
          </div>

          {isSearchFocused && searchValue.trim().length > 0 && (
            <div
              role="listbox"
              aria-label="Matching tickers"
              className="sb-terminal-frame sb-accent-teal absolute left-0 right-0 top-full mt-1.5 z-30 backdrop-blur-xl divide-y divide-[#00f5d4]/12 max-h-72 overflow-y-auto"
            >
              {searchMatches.length > 0 ? (
                searchMatches.map((stk, idx) => (
                  <button
                    key={stk.symbol}
                    type="button"
                    role="option"
                    aria-selected={idx === selectedSuggestionIndex}
                    onMouseEnter={() => setSelectedSuggestionIndex(idx)}
                    onClick={() => handleOpenTickerFromSearch(stk)}
                    className={`w-full px-4 py-3 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      idx === selectedSuggestionIndex
                        ? "bg-[#00f5d4]/15 text-white"
                        : "text-slate-200 hover:bg-[#00f5d4]/10"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono font-bold text-sm text-[#00f5d4] shrink-0">
                        {stk.symbol}
                      </span>
                      <span className="font-sans text-sm text-slate-300 truncate">
                        {stk.name}
                      </span>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#00f5d4]/70 shrink-0" />
                  </button>
                ))
              ) : (
                <button
                  type="button"
                  onClick={() => handleOpenTickerFromSearch(searchValue)}
                  className="w-full px-4 py-3 text-left flex items-center justify-between gap-3 text-slate-200 hover:bg-[#00f5d4]/10 transition-colors cursor-pointer"
                >
                  <span className="font-mono text-sm">
                    Open ticker{" "}
                    <strong className="text-[#00f5d4]">
                      {searchValue.trim().toUpperCase()}
                    </strong>
                  </span>
                  <ChevronRight className="w-4 h-4 text-[#00f5d4]/70 shrink-0" />
                </button>
              )}
            </div>
          )}
        </div>
      </header>

      {/* Single Chronological Feed: What Changed This Week */}
      <section aria-labelledby="what-changed-feed-heading" className="space-y-3 min-w-0">
        <div className="flex items-center justify-between border-b border-[#00f5d4]/20 pb-3 gap-2">
          <h2
            id="what-changed-feed-heading"
            className="text-sm sm:text-base font-display font-bold text-[#e6fbff] tracking-wide"
          >
            What Changed This Week
          </h2>
          {!loading && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic("light");
                loadFeed(true);
              }}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 text-xs font-mono text-cyan-300/80 hover:text-[#00f5d4] transition-colors cursor-pointer disabled:opacity-50 shrink-0"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin" : ""}`}
              />
              <span>{isRefreshing ? "Refreshing" : "Refresh"}</span>
            </button>
          )}
        </div>

        {/* Loading State (Bounded Skeleton, Never Infinite Spinner) */}
        {loading ? (
          <div
            aria-label="Loading recent changes"
            className="sb-terminal-frame sb-accent-teal divide-y divide-[#00f5d4]/12"
          >
            {[0, 1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="px-4 py-4 flex items-center justify-between gap-4 animate-pulse"
              >
                <div className="flex items-center gap-4 min-w-0 flex-1">
                  <div className="h-4 w-14 bg-[#00f5d4]/15 shrink-0" />
                  <div className="h-4 w-3/5 bg-slate-700/40" />
                </div>
                <div className="h-4 w-12 bg-slate-800/50 shrink-0" />
              </div>
            ))}
          </div>
        ) : error ? (
          /* Error State with Retry Action */
          <div
            role="alert"
            className="sb-terminal-frame sb-accent-rose p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="flex items-start gap-3 min-w-0">
              <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              <div className="space-y-1 min-w-0">
                <p className="text-sm font-sans font-medium text-white break-words">
                  {error}
                </p>
                <p className="text-xs font-sans text-slate-400 break-words">
                  Unable to reach the filings feed. You can still search any ticker above.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                triggerHaptic("selection");
                loadFeed(true);
              }}
              className="sb-crystal-cut px-4 py-2 bg-[#08263e]/48 hover:bg-[#0c3656]/62 border border-[#00f5d4]/50 text-[#00f5d4] font-mono text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer shrink-0 self-start sm:self-center"
            >
              Retry
            </button>
          </div>
        ) : feedRows.length === 0 ? (
          /* Clean Empty Card matching the real daily-triggers windowHours and asOf timestamp */
          <div className="sb-terminal-frame sb-accent-teal p-6 sm:p-8 text-center space-y-2">
            <p className="text-sm sm:text-base font-sans text-slate-200 break-words">
              No material filings in the last {windowHours} hours.
            </p>
            {formatCheckedTimeEt(feedAsOf) && (
              <p className="text-xs font-mono text-slate-400 break-words">
                {formatCheckedTimeEt(feedAsOf)}
              </p>
            )}
          </div>
        ) : (
          /* Two-pane on wide / unfolded / 2-segment screens: feed list left, selected filing detail right */
          <div
            data-testid="what-changed-two-pane"
            className="sb-fold-two-pane sb-fold-two-pane--weighted"
          >
            {/* Left Pane: Chronological Feed Rows */}
            <div data-testid="what-changed-feed-pane" className="sb-fold-pane-left">
              <ul className="space-y-2.5">
                {feedRows.map((row) => {
                  const isSelected = selectedRow?.id === row.id;
                  return (
                    <li key={row.id}>
                      <button
                        type="button"
                        onMouseEnter={() => setSelectedRowId(row.id)}
                        onFocus={() => setSelectedRowId(row.id)}
                        onClick={() => {
                          triggerHaptic("selection");
                          setSelectedRowId(row.id);
                          openTickerForRow(row.ticker);
                        }}
                        className={`sb-terminal-card sb-terminal-card-interactive sb-accent-teal w-full px-4 py-3.5 text-left flex items-center justify-between gap-3 sm:gap-4 focus-visible:outline-none cursor-pointer group ${
                          isSelected ? "!border-[#00f5d4]/75" : ""
                        }`}
                      >
                        <div className="flex items-center gap-3 sm:gap-4 min-w-0 flex-1">
                          {/* 1. Ticker */}
                          <span className="font-mono font-bold text-sm text-[#00f5d4] group-hover:text-white transition-colors w-14 sm:w-16 shrink-0 tabular-nums-strict">
                            {row.ticker}
                          </span>

                          {/* 2. One-line plain-English description */}
                          <span className="font-sans text-sm text-slate-200 group-hover:text-white transition-colors truncate">
                            {row.description}
                          </span>
                        </div>

                        {/* 3. Optional single delta badge (ONLY rendered if underlying data provides a real delta) */}
                        {row.deltaBadge && (
                          <span
                            className={`shrink-0 px-2 py-0.5 text-xs font-mono font-bold tabular-nums-strict border ${
                              row.deltaBadge.tone === "positive"
                                ? "bg-[#00ff9d]/12 text-[#00ff9d] border-[#00ff9d]/40"
                                : row.deltaBadge.tone === "negative"
                                  ? "bg-rose-500/12 text-rose-300 border-rose-500/40"
                                  : "bg-cyan-500/12 text-cyan-200 border-cyan-400/35"
                            }`}
                          >
                            {row.deltaBadge.label}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Right Pane (wide / unfolded / 2 segments): Selected Filing Detail */}
            {selectedRow && (
              <aside
                aria-label="Selected filing detail"
                data-testid="what-changed-detail-pane"
                className="sb-fold-pane-right sb-fold-detail-pane"
              >
                <div className="sb-terminal-frame sb-accent-teal p-5 sm:p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#00f5d4]/20">
                    <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.18em] text-[#00f5d4]">
                      <FileText className="w-3.5 h-3.5 shrink-0" />
                      <span>Selected Filing Detail</span>
                    </div>
                    {selectedRow.event && (
                      <span className="px-2 py-0.5 text-[11px] font-mono font-bold uppercase tracking-wider bg-[#00f5d4]/12 text-[#00f5d4] border border-[#00f5d4]/35">
                        Form {selectedRow.event}
                      </span>
                    )}
                  </div>

                  <div className="space-y-2">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="text-xl font-display font-bold text-white tracking-wide">
                        ${selectedRow.ticker}
                      </h3>
                      {selectedRow.filedDate && (
                        <span className="text-xs font-mono text-slate-400 tabular-nums-strict">
                          Filed {selectedRow.filedDate}
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-sans text-slate-200 leading-relaxed break-words">
                      {selectedRow.description}
                    </p>
                  </div>

                  {selectedRow.deltaBadge && (
                    <div className="pt-1">
                      <span
                        className={`inline-block px-2.5 py-1 text-xs font-mono font-bold tabular-nums-strict border ${
                          selectedRow.deltaBadge.tone === "positive"
                            ? "bg-[#00ff9d]/12 text-[#00ff9d] border-[#00ff9d]/40"
                            : selectedRow.deltaBadge.tone === "negative"
                              ? "bg-rose-500/12 text-rose-300 border-rose-500/40"
                              : "bg-cyan-500/12 text-cyan-200 border-cyan-400/35"
                        }`}
                      >
                        Delta: {selectedRow.deltaBadge.label}
                      </span>
                    </div>
                  )}

                  {selectedRow.items && selectedRow.items.length > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-[#00f5d4]/15">
                      <div className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                        Disclosed Items
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedRow.items.map((code) => {
                          const clean = String(code).replace(/^Item\s+/i, "").trim();
                          const label = SEC_8K_ITEM_LABELS[clean];
                          return (
                            <span
                              key={code}
                              className="px-2 py-1 text-xs font-mono text-cyan-100 bg-[#08263e]/48 border border-[#00f5d4]/30"
                            >
                              Item {clean}
                              {label ? ` — ${label}` : ""}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="pt-3 border-t border-[#00f5d4]/20 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic("selection");
                        openTickerForRow(selectedRow.ticker);
                      }}
                      className="px-4 py-2 bg-[#00f5d4] hover:bg-[#38fff0] text-slate-950 font-mono text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <span>Open ${selectedRow.ticker} Dossier</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>

                    {selectedRow.filingUrl && (
                      <a
                        href={selectedRow.filingUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="sb-crystal-cut px-3.5 py-2 bg-[#08263e]/48 hover:bg-[#0c3656]/62 border border-[#00f5d4]/45 text-[#00f5d4] font-mono text-xs font-semibold uppercase tracking-wider transition-colors inline-flex items-center gap-1.5"
                      >
                        <span>SEC Filing</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>
              </aside>
            )}
          </div>
        )}
      </section>
    </div>
  );
};

export default WhatChangedHome;
