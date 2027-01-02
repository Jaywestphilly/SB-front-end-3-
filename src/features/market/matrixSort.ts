import { ActiveSortBadge, SortDirection, SortField, StockTicker } from "../../types";
import {
  calculateCanonicalRSI,
  calculateCanonicalVolatility,
  computeDeterministicSignal,
} from "../../utils/signalCalculator";

export type MatrixMetricField = Exclude<SortField, "stack" | "name" | "companyName" | "asymmetry">;

export interface MatrixMetricDefinition {
  field: MatrixMetricField;
  label: string;
  shortLabel: string;
  defaultDirection: SortDirection;
  sourceHint: string;
  unavailableReason: string;
}

export const MATRIX_METRIC_DEFINITIONS: Record<MatrixMetricField, MatrixMetricDefinition> = {
  signal: {
    field: "signal",
    label: "SB Score",
    shortLabel: "SB",
    defaultDirection: "desc",
    sourceHint: "Canonical Quant",
    unavailableReason: "Data unavailable — verified quant inputs required",
  },
  changePercent: {
    field: "changePercent",
    label: "1D Change",
    shortLabel: "1D %",
    defaultDirection: "desc",
    sourceHint: "Market Feed",
    unavailableReason: "Data unavailable — live quote change missing",
  },
  volume: {
    field: "volume",
    label: "Volume",
    shortLabel: "VOL",
    defaultDirection: "desc",
    sourceHint: "Market Feed",
    unavailableReason: "Data unavailable — share volume missing",
  },
  rsi: {
    field: "rsi",
    label: "RSI (14)",
    shortLabel: "RSI",
    defaultDirection: "desc",
    sourceHint: "14D Wilder",
    unavailableReason: "Data unavailable — requires 15+ daily closes",
  },
  volatility: {
    field: "volatility",
    label: "Volatility",
    shortLabel: "VOLATILITY",
    defaultDirection: "desc",
    sourceHint: "Annualized 1M",
    unavailableReason: "Data unavailable — requires 15+ daily closes",
  },
  price: {
    field: "price",
    label: "Price",
    shortLabel: "PRICE",
    defaultDirection: "desc",
    sourceHint: "Market Feed",
    unavailableReason: "Data unavailable — live price missing",
  },
  marketCap: {
    field: "marketCap",
    label: "Market Cap",
    shortLabel: "MKT CAP",
    defaultDirection: "desc",
    sourceHint: "SEC EDGAR × Price",
    unavailableReason: "Data unavailable — SEC shares outstanding missing",
  },
  dividendYield: {
    field: "dividendYield",
    label: "Dividend",
    shortLabel: "DIV",
    defaultDirection: "desc",
    sourceHint: "SEC EDGAR TTM",
    unavailableReason: "Data unavailable — SEC dividend filings missing",
  },
  beta: {
    field: "beta",
    label: "Beta (1Y)",
    shortLabel: "BETA",
    defaultDirection: "desc",
    sourceHint: "1Y OLS vs SPY",
    unavailableReason: "Data unavailable — requires 60+ daily returns vs SPY",
  },
  shortInterest: {
    field: "shortInterest",
    label: "Short Int",
    shortLabel: "SHORT",
    defaultDirection: "desc",
    sourceHint: "FINRA Biweekly",
    unavailableReason: "Data unavailable — FINRA short interest missing",
  },
  peRatio: {
    field: "peRatio",
    label: "P/E (TTM)",
    shortLabel: "P/E",
    defaultDirection: "asc",
    sourceHint: "SEC EDGAR TTM",
    unavailableReason: "Data unavailable — positive SEC TTM diluted EPS required",
  },
};

export interface ExtractedMetric {
  numeric: number | null;
  formatted: string | null;
  available: boolean;
  label: string;
  shortLabel: string;
  sourceHint: string;
  detailLabel?: string | null;
  unavailableLabel?: string | null;
}

export interface SortAvailability {
  field: SortField;
  available: boolean;
  validCount: number;
  totalCount: number;
  reason: string | null;
}

export interface SortWatchlistContext {
  marketDataUpdatedAt?: string | null;
  marketDataSource?: string | null;
  marketDataIsStale?: boolean;
  nowMs?: number;
}

export interface SortedWatchlistEntry {
  stock: StockTicker;
  rank: number | null;
  totalRanked: number;
  metric: ExtractedMetric | null;
  badge: ActiveSortBadge | null;
}

const INVALID_PLACEHOLDERS = new Set([
  "",
  "N/A",
  "NA",
  "--",
  "—",
  "-",
  "NULL",
  "UNDEFINED",
  "PENDING",
  "UNAVAILABLE",
  "NONE",
]);

/**
 * Strictly parses a positive real metric string/number (supports $3.42T, 148.5B, 42.1M, 810K, 2.45%, 107,293,657).
 * Never returns 0 or synthetic fallbacks for missing/placeholder values.
 */
export function parseStrictPositiveMetric(raw?: string | number | null): number | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw === "number") {
    return Number.isFinite(raw) && raw > 0 ? raw : null;
  }
  const clean = String(raw).trim().toUpperCase();
  if (INVALID_PLACEHOLDERS.has(clean)) return null;

  const stripped = clean.replace(/[$,%\s,X]/g, "");
  const match = stripped.match(/^([0-9]+(?:\.[0-9]+)?)([TBMK])?$/);
  if (!match) return null;

  const base = Number.parseFloat(match[1]);
  if (!Number.isFinite(base) || base <= 0) return null;

  const suffix = match[2];
  let multiplier = 1;
  if (suffix === "T") multiplier = 1_000_000_000_000;
  else if (suffix === "B") multiplier = 1_000_000_000;
  else if (suffix === "M") multiplier = 1_000_000;
  else if (suffix === "K") multiplier = 1_000;

  return base * multiplier;
}

/**
 * Strictly parses a signed real metric (allows negative or zero finite values such as 1D% change or beta).
 */
export function parseStrictSignedMetric(raw?: string | number | null): number | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw === "number") {
    return Number.isFinite(raw) ? raw : null;
  }
  const clean = String(raw).trim().toUpperCase();
  if (INVALID_PLACEHOLDERS.has(clean)) return null;

  const stripped = clean.replace(/[$,%\s,X]/g, "");
  if (!/^[+-]?[0-9]+(?:\.[0-9]+)?$/.test(stripped)) return null;
  const num = Number.parseFloat(stripped);
  return Number.isFinite(num) ? num : null;
}

export function formatCompactNumber(val: number, prefix = ""): string {
  const abs = Math.abs(val);
  const sign = val < 0 ? "-" : "";
  if (abs >= 1_000_000_000_000) return `${sign}${prefix}${(abs / 1_000_000_000_000).toFixed(2)}T`;
  if (abs >= 1_000_000_000) return `${sign}${prefix}${(abs / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${sign}${prefix}${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}${prefix}${(abs / 1_000).toFixed(1)}K`;
  return `${sign}${prefix}${Math.round(abs).toLocaleString("en-US")}`;
}

export function formatPriceCompact(val: number): string {
  if (val >= 1000) {
    return `$${val.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  if (val < 1) {
    return `$${val.toFixed(4)}`;
  }
  return `$${val.toFixed(2)}`;
}

/**
 * Extracts ONLY real, present metric values from the stock payload.
 * Zero synthetic defaults: never returns RSI 50, never invents volatility heuristics, never turns missing fields into 0.
 */
export function extractRealMetricValue(stock: StockTicker, field: MatrixMetricField): ExtractedMetric {
  const def = MATRIX_METRIC_DEFINITIONS[field];
  const empty: ExtractedMetric = {
    numeric: null,
    formatted: null,
    available: false,
    label: def.label,
    shortLabel: def.shortLabel,
    sourceHint: def.sourceHint,
  };

  if (!stock || typeof stock !== "object") return empty;

  const hasLivePrice =
    !stock.quotePending &&
    typeof stock.price === "number" &&
    Number.isFinite(stock.price) &&
    stock.price > 0;

  switch (field) {
    case "price": {
      if (!hasLivePrice) return empty;
      return {
        ...empty,
        numeric: stock.price,
        formatted: formatPriceCompact(stock.price),
        available: true,
      };
    }

    case "changePercent": {
      if (!hasLivePrice) return empty;
      const pct =
        typeof stock.changePercent === "number" && Number.isFinite(stock.changePercent)
          ? stock.changePercent
          : null;
      if (pct === null) return empty;
      const sign = pct > 0 ? "+" : "";
      return {
        ...empty,
        numeric: pct,
        formatted: `${sign}${pct.toFixed(2)}%`,
        available: true,
      };
    }

    case "volume": {
      if (stock.quotePending) return empty;
      const vol =
        typeof stock.volumeNum === "number" && Number.isFinite(stock.volumeNum) && stock.volumeNum > 0
          ? stock.volumeNum
          : parseStrictPositiveMetric(stock.volume);
      if (vol === null) return empty;
      return {
        ...empty,
        numeric: vol,
        formatted: formatCompactNumber(vol),
        available: true,
      };
    }

    case "rsi": {
      if (!hasLivePrice) return empty;
      let rsiVal: number | null = null;
      if (
        typeof stock.quantMetrics?.rsi14 === "number" &&
        Number.isFinite(stock.quantMetrics.rsi14) &&
        stock.quantMetrics.rsi14 >= 0 &&
        stock.quantMetrics.rsi14 <= 100
      ) {
        rsiVal = stock.quantMetrics.rsi14;
      } else if (
        typeof stock.rsi === "number" &&
        Number.isFinite(stock.rsi) &&
        stock.rsi >= 0 &&
        stock.rsi <= 100
      ) {
        rsiVal = stock.rsi;
      } else if (Array.isArray(stock.sparkline) && stock.sparkline.length >= 15) {
        // Canonical Wilder RSI strictly requires >= 15 daily closes (returns null otherwise)
        rsiVal = calculateCanonicalRSI(stock.sparkline, 14);
      }
      if (rsiVal === null) return empty;
      return {
        ...empty,
        numeric: Number(rsiVal.toFixed(2)),
        formatted: rsiVal.toFixed(1),
        available: true,
      };
    }

    case "volatility": {
      if (!hasLivePrice) return empty;
      let volVal: number | null = null;
      if (
        typeof stock.quantMetrics?.volatility === "number" &&
        Number.isFinite(stock.quantMetrics.volatility) &&
        stock.quantMetrics.volatility > 0
      ) {
        volVal = stock.quantMetrics.volatility;
      } else if (Array.isArray(stock.sparkline) && stock.sparkline.length >= 15) {
        // Canonical annualized daily return std-dev (strictly requires >= 15 daily closes)
        const computed = calculateCanonicalVolatility(stock.sparkline);
        if (computed !== null && computed > 0) volVal = computed;
      }
      if (volVal === null) return empty;
      return {
        ...empty,
        numeric: Number(volVal.toFixed(2)),
        formatted: `${volVal.toFixed(1)}%`,
        available: true,
      };
    }

    case "signal": {
      if (!hasLivePrice) return empty;
      const sig = computeDeterministicSignal(stock);
      if (sig.unavailable || typeof sig.score !== "number" || !Number.isFinite(sig.score)) {
        return empty;
      }
      return {
        ...empty,
        numeric: sig.score,
        formatted: `${sig.score}/100`,
        available: true,
      };
    }

    case "marketCap": {
      const metaCap = stock.fundamentalsMeta?.marketCap;
      const rawCap =
        (metaCap && typeof metaCap.value === "number" && metaCap.value > 0 ? metaCap.value : null) ??
        stock.marketCap ??
        ((stock as unknown as Record<string, unknown>).market_cap as string | number | undefined);
      const cap = parseStrictPositiveMetric(rawCap);
      if (cap === null) return empty;
      const detailLabel = metaCap?.sharesOutstanding
        ? metaCap.ordinarySharesPerAdr && metaCap.ordinarySharesPerAdr > 1
          ? `Calc ${formatCompactNumber(metaCap.sharesOutstanding)} ADS (1:${metaCap.ordinarySharesPerAdr} ADR, ${metaCap.filingDate})`
          : `Calc ${formatCompactNumber(metaCap.sharesOutstanding)} sh (${metaCap.filingDate})`
        : null;
      return {
        ...empty,
        numeric: cap,
        formatted: formatCompactNumber(cap, "$"),
        available: true,
        detailLabel,
      };
    }

    case "dividendYield": {
      const divMeta = stock.fundamentalsMeta?.dividend;
      const divStatus = divMeta?.status ?? stock.dividendStatus;
      if (divStatus === "verified_nonpayer") {
        return {
          ...empty,
          numeric: 0,
          formatted: "0.00%",
          available: true,
          detailLabel: "Verified non-payer",
        };
      }
      if (divStatus === "unavailable" && divMeta?.unavailableReason) {
        return {
          ...empty,
          unavailableLabel: divMeta.unavailableReason,
        };
      }
      const rawDiv =
        (divMeta && typeof divMeta.yieldPct === "number" && divMeta.yieldPct > 0 ? divMeta.yieldPct : null) ??
        stock.dividendYield ??
        ((stock as unknown as Record<string, unknown>).dividend_yield as string | number | undefined);
      const div = parseStrictPositiveMetric(rawDiv);
      if (div === null) return empty;
      const detailLabel =
        divMeta?.dpsTtm && divMeta.dpsTtm > 0 ? `$${divMeta.dpsTtm.toFixed(2)}/sh TTM` : null;
      return {
        ...empty,
        numeric: div,
        formatted: `${div.toFixed(2)}%`,
        available: true,
        detailLabel,
      };
    }

    case "beta": {
      const betaMeta = stock.fundamentalsMeta?.beta;
      const betaVal =
        betaMeta && typeof betaMeta.value === "number" && Number.isFinite(betaMeta.value)
          ? betaMeta.value
          : parseStrictSignedMetric(stock.beta);
      if (betaVal === null) return empty;
      const detailLabel = betaMeta
        ? `N=${betaMeta.sampleCount} · ${betaMeta.dateRange}`
        : null;
      return {
        ...empty,
        numeric: betaVal,
        formatted: `${betaVal.toFixed(2)}x`,
        available: true,
        detailLabel,
      };
    }

    case "shortInterest": {
      const shortMeta = stock.fundamentalsMeta?.shortInterest;
      if (shortMeta) {
        const dtcStr =
          typeof shortMeta.daysToCover === "number" && Number.isFinite(shortMeta.daysToCover)
            ? ` · ${shortMeta.daysToCover.toFixed(1)}d DTC`
            : "";
        if (
          typeof shortMeta.percentOfSecShares === "number" &&
          Number.isFinite(shortMeta.percentOfSecShares) &&
          shortMeta.percentOfSecShares > 0
        ) {
          return {
            ...empty,
            numeric: shortMeta.percentOfSecShares,
            formatted: `${shortMeta.percentOfSecShares.toFixed(2)}%`,
            available: true,
            detailLabel: `${formatCompactNumber(shortMeta.sharesShort)} sh${dtcStr}`,
          };
        }
        // FINRA shares exist (e.g., ETF) but no SEC shares denominator -> keep honest & unranked in % sort
        return {
          ...empty,
          unavailableLabel: `${formatCompactNumber(shortMeta.sharesShort)} sh${dtcStr} (no SEC shares)`,
        };
      }

      const rawShort =
        stock.shortInterest ??
        ((stock as unknown as Record<string, unknown>).short_interest as string | number | undefined);
      const shortVal = parseStrictPositiveMetric(rawShort);
      if (shortVal === null) return empty;
      const formatted = shortVal <= 100 ? `${shortVal.toFixed(1)}%` : formatCompactNumber(shortVal);
      return {
        ...empty,
        numeric: shortVal,
        formatted,
        available: true,
      };
    }

    case "peRatio": {
      const peMeta = stock.fundamentalsMeta?.pe;
      const peStatus = peMeta?.status ?? stock.peStatus;
      if (peStatus === "negative_eps") {
        const epsTxt =
          typeof peMeta?.epsTtm === "number" && Number.isFinite(peMeta.epsTtm)
            ? `Neg EPS ($${peMeta.epsTtm.toFixed(2)})`
            : "Neg EPS";
        return {
          ...empty,
          unavailableLabel: epsTxt,
        };
      }
      const rawPe =
        (peMeta && typeof peMeta.value === "number" && peMeta.value > 0 ? peMeta.value : null) ??
        stock.peRatio ??
        ((stock as unknown as Record<string, unknown>).pe_ratio as string | number | undefined);
      const pe = parseStrictPositiveMetric(rawPe);
      if (pe === null) return empty;
      const detailLabel =
        typeof peMeta?.epsTtm === "number" && peMeta.epsTtm > 0
          ? `EPS $${peMeta.epsTtm.toFixed(2)}`
          : null;
      return {
        ...empty,
        numeric: pe,
        formatted: `${pe.toFixed(1)}x`,
        available: true,
        detailLabel,
      };
    }
  }
}

export function isMatrixMetricField(field: SortField): field is MatrixMetricField {
  return field in MATRIX_METRIC_DEFINITIONS;
}

export function getSortAvailability(stocks: StockTicker[], field: SortField): SortAvailability {
  const totalCount = stocks.length;
  if (!isMatrixMetricField(field)) {
    return {
      field,
      available: totalCount > 0,
      validCount: totalCount,
      totalCount,
      reason: totalCount > 0 ? null : "No tickers in view",
    };
  }

  let validCount = 0;
  for (const s of stocks) {
    if (extractRealMetricValue(s, field).available) {
      validCount += 1;
    }
  }

  const def = MATRIX_METRIC_DEFINITIONS[field];
  return {
    field,
    available: validCount > 0,
    validCount,
    totalCount,
    reason: validCount > 0 ? null : def.unavailableReason,
  };
}

export function formatMetricSourceLabel(
  stock: StockTicker,
  field: MatrixMetricField,
  marketDataSource?: string | null
): string {
  const fm = stock.fundamentalsMeta;
  if (field === "marketCap" && fm?.marketCap) {
    return `${fm.marketCap.source} · ${fm.marketCap.filingDate}`;
  }
  if (field === "peRatio" && fm?.pe?.filingDate) {
    return `${fm.pe.source} · ${fm.pe.filingDate}`;
  }
  if (field === "dividendYield" && fm?.dividend?.filingDate) {
    return fm.dividend.status === "verified_nonpayer"
      ? `SEC Verified · ${fm.dividend.filingDate}`
      : `${fm.dividend.source} · ${fm.dividend.filingDate}`;
  }
  if (field === "beta" && fm?.beta) {
    return `OLS vs SPY (1Y)`;
  }
  if (field === "shortInterest" && fm?.shortInterest) {
    return `FINRA · ${fm.shortInterest.settlementDate}`;
  }

  const rawSource = (stock.dataSource || marketDataSource || "").trim();
  if (!rawSource) {
    return MATRIX_METRIC_DEFINITIONS[field].sourceHint;
  }
  const lower = rawSource.toLowerCase();
  if (lower.includes("third-party market data feed")) {
    return field === "signal"
      ? "Quant · Feed"
      : field === "rsi" || field === "volatility"
        ? "1M Closes · Feed"
        : "Market Feed";
  }
  if (lower.includes("yahoo")) return "Yahoo Feed";
  if (lower.includes("polygon")) return "Polygon";
  if (lower.includes("alpaca")) return "Alpaca";
  if (lower.includes("edgar") || lower.includes("sec")) return "SEC EDGAR";
  return rawSource.length > 22 ? `${rawSource.slice(0, 21)}…` : rawSource;
}

export function formatMetricFreshnessLabel(
  stock: StockTicker,
  marketDataUpdatedAt?: string | null,
  marketDataIsStale?: boolean,
  nowMs: number = Date.now(),
  field?: MatrixMetricField
): { label: string; isStale: boolean } {
  const fm = stock.fundamentalsMeta;
  if (field === "shortInterest" && fm?.shortInterest) {
    if (fm.cacheStale && fm.cacheStaleLabel) {
      return { label: `Delayed (Biweekly) · ${fm.cacheStaleLabel}`, isStale: true };
    }
    return { label: "Delayed (Biweekly)", isStale: true };
  }
  if (
    fm &&
    (field === "marketCap" || field === "peRatio" || field === "dividendYield" || field === "beta")
  ) {
    if (fm.cacheStale) {
      return { label: fm.cacheStaleLabel || "Stale cache", isStale: true };
    }
    if (field === "beta") return { label: "1Y Daily", isStale: false };
    if (field === "marketCap") return { label: "Calc · Live", isStale: Boolean(marketDataIsStale) };
    return { label: "SEC TTM", isStale: false };
  }

  if (stock.quotePending) {
    return { label: "Pending", isStale: true };
  }

  const ts = stock.lastUpdatedIso || marketDataUpdatedAt || null;
  if (ts) {
    const parsed = Date.parse(ts);
    if (!Number.isNaN(parsed)) {
      const ageSec = Math.max(0, Math.floor((nowMs - parsed) / 1000));
      const staleByAge = ageSec > 1800; // > 30 minutes
      const isStale = Boolean(marketDataIsStale || staleByAge);
      if (ageSec < 60) {
        return { label: isStale ? "Stale · <1m" : "Live", isStale };
      }
      if (ageSec < 3600) {
        const mins = Math.floor(ageSec / 60);
        return { label: isStale ? `Stale · ${mins}m` : `${mins}m ago`, isStale };
      }
      if (ageSec < 86400) {
        const hrs = Math.floor(ageSec / 3600);
        return { label: isStale ? `Stale · ${hrs}h` : `${hrs}h ago`, isStale };
      }
      const days = Math.floor(ageSec / 86400);
      return { label: `Stale · ${days}d`, isStale: true };
    }
  }

  if (marketDataIsStale) {
    return { label: "Stale", isStale: true };
  }
  return { label: "Last Sync", isStale: false };
}

function getRealChangePercent(stock: StockTicker): number | null {
  if (stock.quotePending) return null;
  if (typeof stock.price !== "number" || !Number.isFinite(stock.price) || stock.price <= 0) {
    return null;
  }
  return typeof stock.changePercent === "number" && Number.isFinite(stock.changePercent)
    ? stock.changePercent
    : null;
}

function compareOptionalDesc(a: number | null, b: number | null): number {
  if (a !== null && b === null) return -1;
  if (a === null && b !== null) return 1;
  if (a === null && b === null) return 0;
  return (b as number) - (a as number);
}

/**
 * Pure, deterministic Watchlist sorter.
 * - Sorts ONLY on real payload fields.
 * - Missing / unavailable / quotePending values ALWAYS sort LAST in BOTH ascending and descending order.
 * - Exact ties share deterministic competition ranks (#1, #2, #2, #4) and break display order cleanly by real 1D% then symbol.
 * - Enforces 1:1 symbol uniqueness.
 */
export function sortWatchlistStocks(
  stocks: StockTicker[],
  field: SortField,
  direction: SortDirection,
  context: SortWatchlistContext = {}
): SortedWatchlistEntry[] {
  // 1:1 symbol uniqueness
  const seenSymbols = new Set<string>();
  const uniqueStocks: StockTicker[] = [];
  for (const stk of stocks) {
    const sym = stk.symbol?.toUpperCase();
    if (!sym || seenSymbols.has(sym)) continue;
    seenSymbols.add(sym);
    uniqueStocks.push(stk);
  }

  const nowMs = typeof context.nowMs === "number" ? context.nowMs : Date.now();

  if (field === "stack") {
    const dir = direction === "desc" ? 1 : -1;
    const sorted = [...uniqueStocks].sort((a, b) => {
      if (a.symbol.toUpperCase() === "SPCX") return -1;
      if (b.symbol.toUpperCase() === "SPCX") return 1;
      if (a.isPinned && !b.isPinned) return -1;
      if (!a.isPinned && b.isPinned) return 1;

      const aLevel = (a as unknown as { stack_level?: number }).stack_level ?? 99;
      const bLevel = (b as unknown as { stack_level?: number }).stack_level ?? 99;
      if (aLevel !== bLevel) return aLevel - bLevel;

      const chA = getRealChangePercent(a);
      const chB = getRealChangePercent(b);
      if (chA !== null && chB === null) return -1;
      if (chA === null && chB !== null) return 1;
      if (chA !== null && chB !== null && chA !== chB) {
        return (chB - chA) * dir;
      }
      return a.symbol.localeCompare(b.symbol);
    });

    return sorted.map((stock) => ({
      stock,
      rank: null,
      totalRanked: sorted.length,
      metric: null,
      badge: null,
    }));
  }

  if (field === "name" || field === "companyName" || field === "asymmetry") {
    const dir = direction === "desc" ? 1 : -1;
    const sorted = [...uniqueStocks].sort((a, b) => {
      if (field === "name") {
        return a.symbol.localeCompare(b.symbol) * dir;
      }
      if (field === "companyName") {
        return (a.name || a.symbol).localeCompare(b.name || b.symbol) * dir;
      }
      const aStars = typeof a.asymmetryPotentialStars === "number" ? a.asymmetryPotentialStars : null;
      const bStars = typeof b.asymmetryPotentialStars === "number" ? b.asymmetryPotentialStars : null;
      if (aStars !== null && bStars === null) return -1;
      if (aStars === null && bStars !== null) return 1;
      if (aStars !== null && bStars !== null && aStars !== bStars) {
        return (bStars - aStars) * dir;
      }
      const chDiff = compareOptionalDesc(getRealChangePercent(a), getRealChangePercent(b));
      if (chDiff !== 0) return chDiff;
      return a.symbol.localeCompare(b.symbol);
    });

    return sorted.map((stock) => ({
      stock,
      rank: null,
      totalRanked: sorted.length,
      metric: null,
      badge: null,
    }));
  }

  // Statistical Matrix Metric Sort (strictly real payload values, missing ALWAYS last in asc & desc)
  const items = uniqueStocks.map((stock) => ({
    stock,
    metric: extractRealMetricValue(stock, field),
  }));

  items.sort((a, b) => {
    const aAvail = a.metric.available && a.metric.numeric !== null;
    const bAvail = b.metric.available && b.metric.numeric !== null;

    // Missing / unavailable values ALWAYS sort LAST regardless of asc/desc
    if (aAvail && !bAvail) return -1;
    if (!aAvail && bAvail) return 1;
    if (!aAvail && !bAvail) {
      return a.stock.symbol.localeCompare(b.stock.symbol);
    }

    const numA = a.metric.numeric as number;
    const numB = b.metric.numeric as number;
    const diff = direction === "desc" ? numB - numA : numA - numB;
    if (Math.abs(diff) > 1e-9) {
      return diff;
    }

    // Deterministic tie-breakers
    if (field !== "changePercent") {
      const chDiff = compareOptionalDesc(
        getRealChangePercent(a.stock),
        getRealChangePercent(b.stock)
      );
      if (chDiff !== 0) return chDiff;
    }
    return a.stock.symbol.localeCompare(b.stock.symbol);
  });

  const totalRanked = items.filter((item) => item.metric.available && item.metric.numeric !== null).length;

  // Competition ranking (exact ties share rank #k; missing values get rank: null)
  let prevNumeric: number | null = null;
  let currentRank = 0;

  return items.map((item, idx) => {
    const { stock, metric } = item;
    let rank: number | null = null;

    if (metric.available && metric.numeric !== null) {
      if (prevNumeric !== null && Math.abs(metric.numeric - prevNumeric) <= 1e-9) {
        rank = currentRank;
      } else {
        currentRank = idx + 1;
        rank = currentRank;
        prevNumeric = metric.numeric;
      }
    }

    const freshness = formatMetricFreshnessLabel(
      stock,
      context.marketDataUpdatedAt,
      context.marketDataIsStale,
      nowMs,
      field
    );
    const sourceLabel = formatMetricSourceLabel(stock, field, context.marketDataSource);

    const badge: ActiveSortBadge = {
      field,
      label: metric.label,
      shortLabel: metric.shortLabel,
      value: metric.formatted,
      rank,
      totalRanked,
      available: metric.available,
      direction,
      freshnessLabel: freshness.label,
      sourceLabel,
      isStale: freshness.isStale,
      detailLabel: metric.detailLabel ?? null,
      unavailableLabel: metric.unavailableLabel ?? null,
    };

    return {
      stock,
      rank,
      totalRanked,
      metric,
      badge,
    };
  });
}
