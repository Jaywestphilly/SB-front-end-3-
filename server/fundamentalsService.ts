import fs from 'fs';
import path from 'path';

/**
 * Stock Bloc Official Free Fundamentals Pipeline
 *
 * Zero paid APIs, zero synthetic fallback values.
 * Sources:
 *  1. SEC EDGAR Company Tickers & XBRL Company Facts (free, official)
 *     - Market Cap = Latest SEC shares outstanding × current live price
 *     - P/E (TTM)  = Current live price ÷ trailing 12M diluted EPS
 *                    Negative/zero EPS rule: marked `negative_eps` (never ranked as low positive P/E; sorts last)
 *     - Dividend Yield (TTM) = Trailing 12M cash dividends per share ÷ current live price
 *                    Verified SEC filers with zero dividends -> `0.00%` (`verified_nonpayer`)
 *                    Non-SEC issuers / unmapped tickers -> `unavailable`
 *  2. Yahoo Finance v8 1-Year Daily Chart History (existing free price history source)
 *     - Beta (1Y vs SPY) = OLS Cov(r_stock, r_SPY) / Var(r_SPY) on aligned daily returns
 *                    Requires >= 60 overlapping daily return pairs (target ~250-252 trading days); else `unavailable`
 *  3. FINRA Consolidated Short Interest API (free, official biweekly settlement data)
 *     - Shares short, days to cover, average daily volume, settlement date, % of SEC shares
 *     - Always labeled `Delayed (Biweekly)` with exact settlementDate
 *
 * Daily server cache saved to `server/data/fundamentals_cache.json`.
 * On refresh failure, falls back to last persisted cache labeled `Stale (cached YYYY-MM-DD)`.
 */

export const SEC_USER_AGENT = 'StockBloc/1.0 (contact@thestockbloc.com)';
export const SEC_COMPANY_TICKERS_URL = 'https://www.sec.gov/files/company_tickers.json';
export const SEC_COMPANY_FACTS_BASE = 'https://data.sec.gov/api/xbrl/companyfacts';
export const FINRA_SHORT_INTEREST_URL =
  'https://api.finra.org/data/group/otcMarket/name/consolidatedShortInterest';
export const YAHOO_CHART_BASE = 'https://query1.finance.yahoo.com/v8/finance/chart';

export const FUNDAMENTALS_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours daily refresh
export const SEC_MIN_INTERVAL_MS = 140; // <= 7.1 req/sec (strictly below SEC 10 req/sec limit)
export const BETA_MIN_OVERLAP_DAYS = 60;

export const FUNDAMENTALS_CACHE_FILE = path.join(
  process.cwd(),
  'server',
  'data',
  'fundamentals_cache.json'
);

export interface SecFactEntry {
  val: number;
  start?: string;
  end: string;
  filed: string;
  accn: string;
  form: string;
  fy?: number;
  fp?: string;
  frame?: string;
}

export interface AdrShareConfig {
  symbol: string;
  cik10: string;
  ordinarySharesPerAdr: number;
  reportingCurrency: string;
  epsReportedPerOrdinaryShare: boolean;
  ratioNote: string;
}

/**
 * Verified ADR/ADS & foreign-issuer share ratio registry for 20-F / 40-F SEC filers
 * in the Stock Bloc watchlist.
 * - TSM (Form 20-F): 1 ADR = 5 ordinary shares (reports financial statements in TWD)
 * - BABA (Form 20-F): 1 ADS = 8 ordinary shares (reports EPS per ordinary share & CNY/USD)
 * - ASML (Form 20-F): 1:1 NY Registry Shares (reports EPS & dividends in EUR)
 * - ARM (Form 20-F): 1:1 ADS (USD reporting)
 * - HBM (Form 40-F): 1:1 Common Shares (USD reporting)
 * - POET (Form 20-F): 1:1 Common Shares (USD reporting)
 */
export const FOREIGN_ADR_SHARE_CONFIG: Record<string, AdrShareConfig> = {
  TSM: {
    symbol: 'TSM',
    cik10: '0001046179',
    ordinarySharesPerAdr: 5,
    reportingCurrency: 'TWD',
    epsReportedPerOrdinaryShare: true,
    ratioNote: '1 ADR = 5 ordinary shares (Form 20-F)',
  },
  BABA: {
    symbol: 'BABA',
    cik10: '0001577552',
    ordinarySharesPerAdr: 8,
    reportingCurrency: 'CNY',
    epsReportedPerOrdinaryShare: true,
    ratioNote: '1 ADS = 8 ordinary shares (Form 20-F)',
  },
  ASML: {
    symbol: 'ASML',
    cik10: '0000937966',
    ordinarySharesPerAdr: 1,
    reportingCurrency: 'EUR',
    epsReportedPerOrdinaryShare: false,
    ratioNote: '1:1 NY Registry Shares (Form 20-F)',
  },
  ARM: {
    symbol: 'ARM',
    cik10: '0001973239',
    ordinarySharesPerAdr: 1,
    reportingCurrency: 'USD',
    epsReportedPerOrdinaryShare: false,
    ratioNote: '1:1 ADS (Form 20-F)',
  },
  HBM: {
    symbol: 'HBM',
    cik10: '0001322422',
    ordinarySharesPerAdr: 1,
    reportingCurrency: 'USD',
    epsReportedPerOrdinaryShare: false,
    ratioNote: '1:1 Common Shares (Form 40-F)',
  },
  POET: {
    symbol: 'POET',
    cik10: '0001437424',
    ordinarySharesPerAdr: 1,
    reportingCurrency: 'USD',
    epsReportedPerOrdinaryShare: false,
    ratioNote: '1:1 Common Shares (Form 20-F)',
  },
};

const FOREIGN_ADR_BY_CIK: Record<string, AdrShareConfig> = Object.values(
  FOREIGN_ADR_SHARE_CONFIG
).reduce<Record<string, AdrShareConfig>>((acc, cfg) => {
  acc[cfg.cik10] = cfg;
  return acc;
}, {});

export function resolveForeignAdrConfig(
  symbol?: string | null,
  cik10?: string | null
): AdrShareConfig | null {
  const sym = typeof symbol === 'string' ? symbol.trim().toUpperCase() : '';
  if (sym && FOREIGN_ADR_SHARE_CONFIG[sym]) {
    return FOREIGN_ADR_SHARE_CONFIG[sym];
  }
  const cleanCik = typeof cik10 === 'string' ? padCik10(cik10) : '';
  if (cleanCik && FOREIGN_ADR_BY_CIK[cleanCik]) {
    return FOREIGN_ADR_BY_CIK[cleanCik];
  }
  return null;
}

export interface SecSharesFact {
  sharesOutstanding: number;
  ordinarySharesOutstanding?: number;
  ordinarySharesPerAdr?: number;
  adrRatioNote?: string | null;
  filingDate: string;
  periodEnd: string;
  accessionNumber: string;
  form: string;
  taxonomy: string;
  tag: string;
  secFilingUrl: string;
  edgarBrowseUrl: string;
}

export interface SecEpsTtmFact {
  epsTtm: number;
  method: 'fy_plus_ytd_delta' | 'four_quarters' | 'latest_annual';
  filingDate: string;
  periodEnd: string;
  accessionNumber: string;
  form: string;
  taxonomy: string;
  tag: string;
  currency: string;
  secFilingUrl: string;
}

export interface SecDividendTtmFact {
  status: 'payer' | 'verified_nonpayer' | 'unavailable';
  dpsTtm: number | null;
  annualizedCashTotalUsd?: number | null;
  method?: 'per_share_declared' | 'per_share_paid' | 'cash_paid_div_shares' | 'verified_zero_sec_filer';
  unavailableReason?: string | null;
  filingDate?: string | null;
  periodEnd?: string | null;
  accessionNumber?: string | null;
  form?: string | null;
  secFilingUrl?: string | null;
}

export interface BetaCalculationResult {
  beta: number;
  sampleCount: number;
  dateRange: string;
  benchmark: 'SPY';
  formula: string;
  calculatedAt: string;
  source: string;
}

export interface FinraShortInterestRecord {
  symbol: string;
  sharesShort: number;
  previousSharesShort: number | null;
  changePercent: number | null;
  averageDailyVolume: number | null;
  daysToCover: number | null;
  settlementDate: string;
  marketClassCode: string | null;
  percentOfSecShares: number | null;
  delayedLabel: 'Delayed (Biweekly)';
  source: 'FINRA Consolidated Short Interest';
  sourceUrl: string;
}

export interface TickerFundamentalsRecord {
  symbol: string;
  cik: string | null;
  entityName: string | null;
  edgarBrowseUrl: string | null;
  companyFactsUrl: string | null;
  secShares: SecSharesFact | null;
  secEps: SecEpsTtmFact | null;
  secDividend: SecDividendTtmFact;
  beta: BetaCalculationResult | null;
  shortInterest: FinraShortInterestRecord | null;
  // Snapshot computed values (recalculated dynamically against live quote price on every response)
  snapshotPrice: number | null;
  snapshotPriceTimestamp: string | null;
  marketCap: number | null;
  peRatio: number | null;
  peStatus: 'positive' | 'negative_eps' | 'unavailable';
  peRule: string;
  dividendYieldPct: number | null;
  dividendStatus: 'payer' | 'verified_nonpayer' | 'unavailable';
  updatedAt: string;
}

export interface FundamentalsCoverageSummary {
  totalTickers: number;
  marketCapCount: number;
  pePositiveCount: number;
  peNegativeEpsCount: number;
  peTotalVerifiedEpsCount: number;
  dividendPayerCount: number;
  dividendVerifiedNonPayerCount: number;
  dividendTotalVerifiedCount: number;
  betaCount: number;
  shortInterestFinraCount: number;
  shortInterestPercentSecCount: number;
}

export interface FundamentalsCachePayload {
  version: number;
  updated_at: string;
  cached_date: string;
  stale: boolean;
  stale_label: string | null;
  last_error: string | null;
  sources: {
    sec_edgar: string;
    finra_short_interest: string;
    beta_price_history: string;
  };
  pe_negative_eps_rule: string;
  dividend_nonpayer_rule: string;
  beta_rule: string;
  short_interest_rule: string;
  coverage: FundamentalsCoverageSummary;
  tickers: Record<string, TickerFundamentalsRecord>;
}

export interface StockFundamentalsMetaPayload {
  cik?: string | null;
  edgarBrowseUrl?: string | null;
  cacheUpdatedAt: string;
  cacheStale: boolean;
  cacheStaleLabel?: string | null;
  marketCap?: {
    value: number | null;
    sharesOutstanding: number;
    ordinarySharesOutstanding?: number;
    ordinarySharesPerAdr?: number;
    adrRatioNote?: string | null;
    filingDate: string;
    periodEnd: string;
    accessionNumber: string;
    form: string;
    priceTimestamp: string | null;
    label: string;
    source: string;
    secFilingUrl: string;
  } | null;
  pe?: {
    value: number | null;
    status: 'positive' | 'negative_eps' | 'unavailable';
    epsTtm: number | null;
    filingDate?: string | null;
    periodEnd?: string | null;
    accessionNumber?: string | null;
    form?: string | null;
    method?: string | null;
    rule: string;
    source: string;
    secFilingUrl?: string | null;
  } | null;
  dividend?: {
    yieldPct: number | null;
    status: 'payer' | 'verified_nonpayer' | 'unavailable';
    dpsTtm: number | null;
    unavailableReason?: string | null;
    filingDate?: string | null;
    periodEnd?: string | null;
    accessionNumber?: string | null;
    source: string;
    secFilingUrl?: string | null;
  } | null;
  beta?: {
    value: number;
    sampleCount: number;
    dateRange: string;
    benchmark: 'SPY';
    formula: string;
    source: string;
  } | null;
  shortInterest?: {
    sharesShort: number;
    percentOfSecShares: number | null;
    daysToCover: number | null;
    averageDailyVolume: number | null;
    changePercent: number | null;
    settlementDate: string;
    delayedLabel: 'Delayed (Biweekly)';
    source: string;
    sourceUrl: string;
  } | null;
}

const VALID_PERIODIC_FORMS = new Set([
  '10-K',
  '10-K/A',
  '10-Q',
  '10-Q/A',
  '20-F',
  '20-F/A',
  '40-F',
  '40-F/A',
  '6-K',
]);

const ANNUAL_FORMS = new Set(['10-K', '10-K/A', '20-F', '20-F/A', '40-F', '40-F/A']);

export const PE_NEGATIVE_EPS_RULE =
  'P/E = live price ÷ trailing 12M diluted EPS (SEC EDGAR). Negative or zero TTM EPS is marked Neg EPS (unavailable for positive P/E ranking) and sorts last in both asc and desc.';
export const DIVIDEND_NONPAYER_RULE =
  'Dividend yield = trailing 12M cash dividends per share (SEC EDGAR) ÷ live price. Verified SEC filers with zero dividends report 0.00% (verified non-payer); non-SEC/unmapped issuers report Data unavailable.';
export const BETA_RULE =
  '1-year OLS beta = Cov(r_stock, r_SPY) / Var(r_SPY) from aligned daily simple returns (target ~252 trading days, minimum 60 overlapping daily return pairs; insufficient history reports Data unavailable).';
export const SHORT_INTEREST_RULE =
  'Official FINRA biweekly Consolidated Short Interest (shares short, days to cover, settlementDate, % of SEC shares outstanding). Always labeled Delayed (Biweekly).';

// SEC ticker alias normalization (e.g., BRK-B -> BRK-B or BRK.B)
function normalizeSecLookupKeys(symbol: string): string[] {
  const upper = symbol.trim().toUpperCase();
  const keys = [upper];
  if (upper.includes('-')) {
    keys.push(upper.replace(/-/g, '.'));
    keys.push(upper.replace(/-/g, ''));
  }
  if (upper.includes('.')) {
    keys.push(upper.replace(/\./g, '-'));
  }
  return Array.from(new Set(keys));
}

export function padCik10(cik: string | number): string {
  const digits = String(cik).replace(/\D/g, '');
  return digits.padStart(10, '0');
}

export function buildSecArchiveUrl(cik: string | number, accessionNumber: string): string {
  const cikNum = String(Number(String(cik).replace(/\D/g, '')));
  const accClean = accessionNumber.replace(/-/g, '');
  return `https://www.sec.gov/Archives/edgar/data/${cikNum}/${accClean}/`;
}

export function buildSecBrowseUrl(cik: string | number): string {
  return `https://www.sec.gov/edgar/browse/?CIK=${padCik10(cik)}`;
}

function parseDateMs(dateStr?: string): number | null {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const ms = Date.parse(`${dateStr.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(ms) ? null : ms;
}

function daysBetween(start?: string, end?: string): number | null {
  const s = parseDateMs(start);
  const e = parseDateMs(end);
  if (s === null || e === null || e < s) return null;
  return Math.round((e - s) / 86_400_000);
}

function isValidFactEntry(raw: any): raw is SecFactEntry {
  return (
    raw &&
    typeof raw === 'object' &&
    typeof raw.val === 'number' &&
    Number.isFinite(raw.val) &&
    typeof raw.end === 'string' &&
    typeof raw.filed === 'string' &&
    typeof raw.accn === 'string' &&
    typeof raw.form === 'string' &&
    VALID_PERIODIC_FORMS.has(raw.form.toUpperCase())
  );
}

function extractUnitFacts(
  companyFacts: any,
  taxonomy: string,
  tag: string,
  allowedUnits: string[]
): { entries: SecFactEntry[]; unit: string } | null {
  const taxObj = companyFacts?.facts?.[taxonomy];
  const tagObj = taxObj?.[tag];
  const unitsObj = tagObj?.units;
  if (!unitsObj || typeof unitsObj !== 'object') return null;

  for (const unitKey of allowedUnits) {
    const arr = unitsObj[unitKey];
    if (Array.isArray(arr) && arr.length > 0) {
      const valid = arr.filter(isValidFactEntry);
      if (valid.length > 0) {
        return { entries: valid, unit: unitKey };
      }
    }
  }
  return null;
}

/**
 * Deduplicates duration facts by (start, end), preferring the latest `filed` date
 * so stock splits and restatements automatically use the restated basis.
 */
function dedupeDurationFacts(entries: SecFactEntry[]): Array<SecFactEntry & { days: number }> {
  const map = new Map<string, SecFactEntry & { days: number }>();
  for (const item of entries) {
    const d = daysBetween(item.start, item.end);
    if (d === null || !item.start) continue;
    const key = `${item.start.slice(0, 10)}|${item.end.slice(0, 10)}`;
    const existing = map.get(key);
    if (!existing) {
      map.set(key, { ...item, days: d });
    } else {
      const existingFiled = parseDateMs(existing.filed) ?? 0;
      const candidateFiled = parseDateMs(item.filed) ?? 0;
      // Prefer later filing date (reflects post-split restatements & amendments)
      if (candidateFiled > existingFiled) {
        map.set(key, { ...item, days: d });
      } else if (candidateFiled === existingFiled && ANNUAL_FORMS.has(item.form.toUpperCase()) && !ANNUAL_FORMS.has(existing.form.toUpperCase())) {
        map.set(key, { ...item, days: d });
      }
    }
  }
  return Array.from(map.values()).sort((a, b) => {
    const endDiff = (parseDateMs(b.end) ?? 0) - (parseDateMs(a.end) ?? 0);
    if (endDiff !== 0) return endDiff;
    return (parseDateMs(b.filed) ?? 0) - (parseDateMs(a.filed) ?? 0);
  });
}

/**
 * Computes a trailing 12-month (TTM) sum from SEC XBRL duration facts.
 * Strategy A: Latest FY annual + newer YTD - prior-year matching YTD (gold standard, handles 10-Q cumulative filings)
 * Strategy B: Sum of 4 latest non-overlapping standalone quarterly periods (65..115 days)
 * Strategy C: Latest annual period (330..395 days) if recent (within maxAgeDays)
 */
export function computeTtmFromDurationFacts(
  entries: SecFactEntry[],
  nowMs: number = Date.now(),
  maxAgeDays: number = 580
): {
  value: number;
  method: 'fy_plus_ytd_delta' | 'four_quarters' | 'latest_annual';
  latestFact: SecFactEntry;
} | null {
  const deduped = dedupeDurationFacts(entries);
  if (deduped.length === 0) return null;

  const isRecent = (fact: SecFactEntry) => {
    const endMs = parseDateMs(fact.end);
    if (endMs === null) return false;
    return (nowMs - endMs) / 86_400_000 <= maxAgeDays;
  };

  const annuals = deduped.filter((f) => f.days >= 330 && f.days <= 395);
  const quarters = deduped.filter((f) => f.days >= 65 && f.days <= 115);

  // Strategy A: Latest FY annual + newer YTD (3M / 6M / 9M) - prior-year matching YTD
  const latestAnnual = annuals[0];
  if (latestAnnual && isRecent(latestAnnual)) {
    const fyEndMs = parseDateMs(latestAnnual.end)!;
    // Find the newest sub-annual YTD period starting shortly after fyEnd (within 15 days)
    const newerYtds = deduped.filter((f) => {
      if (f.days < 65 || f.days > 305) return false;
      const startMs = parseDateMs(f.start);
      const endMs = parseDateMs(f.end);
      if (startMs === null || endMs === null) return false;
      const gapFromFyEnd = (startMs - fyEndMs) / 86_400_000;
      return gapFromFyEnd >= -10 && gapFromFyEnd <= 15 && endMs > fyEndMs;
    });

    if (newerYtds.length > 0) {
      // Pick the latest end date; if multiple durations end on same date (e.g. 3M and 9M in Q3 10-Q), pick longest YTD duration
      newerYtds.sort((a, b) => {
        const endDiff = (parseDateMs(b.end) ?? 0) - (parseDateMs(a.end) ?? 0);
        if (endDiff !== 0) return endDiff;
        return b.days - a.days;
      });
      const currYtd = newerYtds[0];
      const currYtdEndMs = parseDateMs(currYtd.end)!;
      const currYtdStartMs = parseDateMs(currYtd.start)!;

      // Match prior-year YTD (same duration ±15d, end date ~365d earlier ±25d)
      // Prefer facts filed in the SAME filing (currYtd.accn) so stock-split basis is 100% identical!
      const priorCandidates = deduped.filter((f) => {
        if (Math.abs(f.days - currYtd.days) > 15) return false;
        const endMs = parseDateMs(f.end);
        const startMs = parseDateMs(f.start);
        if (endMs === null || startMs === null) return false;
        const endDeltaDays = (currYtdEndMs - endMs) / 86_400_000;
        const startDeltaDays = (currYtdStartMs - startMs) / 86_400_000;
        return endDeltaDays >= 340 && endDeltaDays <= 390 && startDeltaDays >= 340 && startDeltaDays <= 390;
      });

      if (priorCandidates.length > 0) {
        priorCandidates.sort((a, b) => {
          const sameAccA = a.accn === currYtd.accn ? 1 : 0;
          const sameAccB = b.accn === currYtd.accn ? 1 : 0;
          if (sameAccA !== sameAccB) return sameAccB - sameAccA;
          return (parseDateMs(b.filed) ?? 0) - (parseDateMs(a.filed) ?? 0);
        });
        const priorYtd = priorCandidates[0];
        const ttmValue = latestAnnual.val + currYtd.val - priorYtd.val;
        if (Number.isFinite(ttmValue)) {
          return {
            value: ttmValue,
            method: 'fy_plus_ytd_delta',
            latestFact: currYtd,
          };
        }
      }
    }
  }

  // Strategy B: Sum 4 latest non-overlapping standalone quarterly periods spanning <= 405 days
  if (quarters.length >= 4 && isRecent(quarters[0])) {
    const selected: Array<SecFactEntry & { days: number }> = [quarters[0]];
    for (let i = 1; i < quarters.length && selected.length < 4; i++) {
      const cand = quarters[i];
      const prev = selected[selected.length - 1];
      const prevStart = parseDateMs(prev.start)!;
      const candEnd = parseDateMs(cand.end)!;
      const gap = (prevStart - candEnd) / 86_400_000;
      if (gap >= -10 && gap <= 25) {
        selected.push(cand);
      }
    }
    if (selected.length === 4) {
      const span = daysBetween(selected[3].start, selected[0].end);
      if (span !== null && span >= 330 && span <= 405) {
        const sum = selected.reduce((acc, q) => acc + q.val, 0);
        if (Number.isFinite(sum)) {
          return {
            value: sum,
            method: 'four_quarters',
            latestFact: selected[0],
          };
        }
      }
    }
  }

  // Strategy C: Latest annual period (10-K / 20-F / 40-F)
  if (latestAnnual && isRecent(latestAnnual)) {
    return {
      value: latestAnnual.val,
      method: 'latest_annual',
      latestFact: latestAnnual,
    };
  }

  return null;
}

/**
 * Checks whether the companyfacts payload contains at least one verified recent
 * SEC periodic filing (10-K/10-Q/20-F/40-F within 24 months).
 */
function findLatestPeriodicFilingMeta(
  companyFacts: any,
  nowMs: number = Date.now()
): { filed: string; end: string; accn: string; form: string } | null {
  const facts = companyFacts?.facts;
  if (!facts || typeof facts !== 'object') return null;

  let latest: { filed: string; end: string; accn: string; form: string; filedMs: number } | null = null;
  const maxAgeMs = 760 * 86_400_000; // ~25 months

  for (const taxonomy of ['dei', 'us-gaap', 'ifrs-full']) {
    const taxObj = facts[taxonomy];
    if (!taxObj || typeof taxObj !== 'object') continue;
    for (const tagName of Object.keys(taxObj)) {
      const unitsObj = taxObj[tagName]?.units;
      if (!unitsObj || typeof unitsObj !== 'object') continue;
      for (const unitName of Object.keys(unitsObj)) {
        const arr = unitsObj[unitName];
        if (!Array.isArray(arr)) continue;
        for (const item of arr) {
          if (!isValidFactEntry(item)) continue;
          const filedMs = parseDateMs(item.filed);
          if (filedMs === null || nowMs - filedMs > maxAgeMs) continue;
          if (!latest || filedMs > latest.filedMs) {
            latest = {
              filed: item.filed,
              end: item.end,
              accn: item.accn,
              form: item.form,
              filedMs,
            };
          }
        }
      }
    }
  }

  if (!latest) return null;
  return {
    filed: latest.filed,
    end: latest.end,
    accn: latest.accn,
    form: latest.form,
  };
}

function formatSharesCompact(val: number): string {
  const abs = Math.abs(val);
  if (abs >= 1_000_000_000) return `${(abs / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${(abs / 1_000).toFixed(1)}K`;
  return String(Math.round(abs));
}

/**
 * Scans ALL dividend tags across ALL currency units (USD, TWD, EUR, CNY, GBP, JPY, CAD, etc.)
 * to prevent misclassifying non-USD dividend payers (e.g. TSM in TWD, ASML in EUR) as
 * `verified_nonpayer (0.00%)`.
 */
function findAnyRecentDividendEvidence(
  companyFacts: any,
  nowMs: number
): { currency: string; unit: string; fact: SecFactEntry } | null {
  const facts = companyFacts?.facts;
  if (!facts || typeof facts !== 'object') return null;

  const dividendSpecs: Array<{ taxonomy: string; tag: string }> = [
    { taxonomy: 'us-gaap', tag: 'CommonStockDividendsPerShareDeclared' },
    { taxonomy: 'us-gaap', tag: 'CommonStockDividendsPerShareCashPaid' },
    { taxonomy: 'us-gaap', tag: 'PaymentsOfDividendsCommonStock' },
    { taxonomy: 'us-gaap', tag: 'DividendsCommonStockCash' },
    { taxonomy: 'us-gaap', tag: 'PaymentsOfDividends' },
    { taxonomy: 'ifrs-full', tag: 'DividendsRecognisedAsDistributionsToOwnersPerShare' },
    { taxonomy: 'ifrs-full', tag: 'DividendsPaidOrdinarySharesPerShare' },
    { taxonomy: 'ifrs-full', tag: 'DividendsPaidClassifiedAsFinancingActivities' },
    { taxonomy: 'ifrs-full', tag: 'DividendsPaid' },
    { taxonomy: 'ifrs-full', tag: 'DividendsRecognisedAsDistributionsToOwners' },
  ];

  const maxAgeMs = 1100 * 86_400_000; // ~3 years to catch annual foreign 20-F dividend filings
  let latest: { currency: string; unit: string; fact: SecFactEntry; endMs: number } | null = null;

  for (const spec of dividendSpecs) {
    const unitsObj = facts?.[spec.taxonomy]?.[spec.tag]?.units;
    if (!unitsObj || typeof unitsObj !== 'object') continue;
    for (const [unitKey, arr] of Object.entries(unitsObj)) {
      if (!Array.isArray(arr)) continue;
      const currency = unitKey.split('/')[0].trim().toUpperCase();
      for (const raw of arr) {
        if (!isValidFactEntry(raw)) continue;
        if (Math.abs(raw.val) <= 0) continue;
        const endMs = parseDateMs(raw.end);
        if (endMs === null || nowMs - endMs > maxAgeMs) continue;
        if (!latest || endMs > latest.endMs) {
          latest = { currency, unit: unitKey, fact: raw, endMs };
        }
      }
    }
  }

  return latest ? { currency: latest.currency, unit: latest.unit, fact: latest.fact } : null;
}

/**
 * Pure SEC EDGAR Company Facts extractor (supports US-GAAP, IFRS-Full, ADR/ADS share ratios,
 * DEI cover-page XBRL 10x typo protection, and non-USD dividend honesty guards).
 */
export function extractSecFundamentalsFromCompanyFacts(
  companyFacts: any,
  cik: string,
  nowMs: number = Date.now(),
  symbol?: string | null
): {
  entityName: string | null;
  secShares: SecSharesFact | null;
  secEps: SecEpsTtmFact | null;
  secDividend: SecDividendTtmFact;
} {
  const cik10 = padCik10(cik);
  const edgarBrowseUrl = buildSecBrowseUrl(cik10);
  const entityName =
    typeof companyFacts?.entityName === 'string' ? companyFacts.entityName.trim() : null;
  const adrConfig = resolveForeignAdrConfig(symbol, cik10);
  const ordinarySharesPerAdr =
    adrConfig && adrConfig.ordinarySharesPerAdr > 1 ? adrConfig.ordinarySharesPerAdr : 1;

  // 1. Shares Outstanding (prioritize DEI cover-page common shares, then balance sheet common shares, then IFRS)
  const shareCandidates: Array<{
    taxonomy: string;
    tag: string;
    priority: number;
    entry: SecFactEntry;
  }> = [];

  const shareTagPriority: Array<{ taxonomy: string; tag: string; priority: number }> = [
    { taxonomy: 'dei', tag: 'EntityCommonStockSharesOutstanding', priority: 1 },
    { taxonomy: 'us-gaap', tag: 'CommonStockSharesOutstanding', priority: 2 },
    { taxonomy: 'ifrs-full', tag: 'NumberOfSharesIssued', priority: 3 },
    { taxonomy: 'us-gaap', tag: 'WeightedAverageNumberOfDilutedSharesOutstanding', priority: 4 },
    { taxonomy: 'ifrs-full', tag: 'AdjustedWeightedAverageShares', priority: 5 },
  ];

  for (const spec of shareTagPriority) {
    const res = extractUnitFacts(companyFacts, spec.taxonomy, spec.tag, ['shares']);
    if (!res) continue;
    for (const entry of res.entries) {
      if (entry.val > 0) {
        shareCandidates.push({
          taxonomy: spec.taxonomy,
          tag: spec.tag,
          priority: spec.priority,
          entry,
        });
      }
    }
  }

  let secShares: SecSharesFact | null = null;
  if (shareCandidates.length > 0) {
    // Prefer primary cover-page / balance-sheet share tags if within 45 days of the newest candidate
    shareCandidates.sort((a, b) => {
      const endDiff = (parseDateMs(b.entry.end) ?? 0) - (parseDateMs(a.entry.end) ?? 0);
      if (Math.abs(endDiff) > 45 * 86_400_000) return endDiff;
      if (a.priority !== b.priority) return a.priority - b.priority;
      if (endDiff !== 0) return endDiff;
      return (parseDateMs(b.entry.filed) ?? 0) - (parseDateMs(a.entry.filed) ?? 0);
    });

    let best = shareCandidates[0];

    // DEI-vs-Balance-Sheet XBRL 10x typo guard (e.g. BABA FY2026 20-F cover-page DEI missing trailing digit:
    // 1,858,037,427 vs us-gaap:CommonStockSharesOutstanding 18,580,374,278 in the exact same filing & period)
    if (best.taxonomy === 'dei' && best.tag === 'EntityCommonStockSharesOutstanding') {
      const bestEndMs = parseDateMs(best.entry.end);
      const sameFilingBalanceSheet = shareCandidates.find(
        (c) =>
          (c.taxonomy === 'us-gaap' && c.tag === 'CommonStockSharesOutstanding') ||
          (c.taxonomy === 'ifrs-full' && c.tag === 'NumberOfSharesIssued')
            ? c.entry.accn === best.entry.accn &&
              bestEndMs !== null &&
              Math.abs((parseDateMs(c.entry.end) ?? 0) - bestEndMs) <= 5 * 86_400_000
            : false
      );

      if (
        sameFilingBalanceSheet &&
        (best.entry.val < sameFilingBalanceSheet.entry.val * 0.25 ||
          best.entry.val > sameFilingBalanceSheet.entry.val * 4)
      ) {
        best = sameFilingBalanceSheet;
      }
    }

    const rawOrdinaryShares = Math.round(best.entry.val);
    const listedShares =
      ordinarySharesPerAdr > 1
        ? Math.round(rawOrdinaryShares / ordinarySharesPerAdr)
        : rawOrdinaryShares;

    secShares = {
      sharesOutstanding: listedShares,
      ...(ordinarySharesPerAdr > 1
        ? {
            ordinarySharesOutstanding: rawOrdinaryShares,
            ordinarySharesPerAdr,
            adrRatioNote: adrConfig?.ratioNote ?? null,
          }
        : {}),
      filingDate: best.entry.filed,
      periodEnd: best.entry.end,
      accessionNumber: best.entry.accn,
      form: best.entry.form,
      taxonomy: best.taxonomy,
      tag: best.tag,
      secFilingUrl: buildSecArchiveUrl(cik10, best.entry.accn),
      edgarBrowseUrl,
    };
  }

  // 2. Trailing Twelve Months (TTM) Diluted EPS (USD/shares only so USD price / USD EPS is currency-exact)
  let secEps: SecEpsTtmFact | null = null;
  const epsTagOrder: Array<{ taxonomy: string; tag: string }> = [
    { taxonomy: 'us-gaap', tag: 'EarningsPerShareDiluted' },
    { taxonomy: 'ifrs-full', tag: 'DilutedEarningsLossPerShare' },
    { taxonomy: 'ifrs-full', tag: 'BasicAndDilutedEarningsLossPerShare' },
    { taxonomy: 'us-gaap', tag: 'EarningsPerShareBasicAndDiluted' },
  ];

  for (const spec of epsTagOrder) {
    const res = extractUnitFacts(companyFacts, spec.taxonomy, spec.tag, ['USD/shares']);
    if (!res) continue;
    const ttm = computeTtmFromDurationFacts(res.entries, nowMs);
    if (ttm) {
      const epsMultiplier =
        ordinarySharesPerAdr > 1 && adrConfig?.epsReportedPerOrdinaryShare
          ? ordinarySharesPerAdr
          : 1;
      secEps = {
        epsTtm: Number((ttm.value * epsMultiplier).toFixed(4)),
        method: ttm.method,
        filingDate: ttm.latestFact.filed,
        periodEnd: ttm.latestFact.end,
        accessionNumber: ttm.latestFact.accn,
        form: ttm.latestFact.form,
        taxonomy: spec.taxonomy,
        tag: spec.tag,
        currency: 'USD',
        secFilingUrl: buildSecArchiveUrl(cik10, ttm.latestFact.accn),
      };
      break;
    }
  }

  // 3. Trailing Twelve Months (TTM) Cash Dividends Per Share (USD)
  let secDividend: SecDividendTtmFact = {
    status: 'unavailable',
    dpsTtm: null,
  };

  // Method A: Explicit per-share cash dividends declared/paid
  const perShareDivTags: Array<{
    taxonomy: string;
    tag: string;
    method: 'per_share_declared' | 'per_share_paid';
  }> = [
    {
      taxonomy: 'us-gaap',
      tag: 'CommonStockDividendsPerShareDeclared',
      method: 'per_share_declared',
    },
    {
      taxonomy: 'us-gaap',
      tag: 'CommonStockDividendsPerShareCashPaid',
      method: 'per_share_paid',
    },
    {
      taxonomy: 'ifrs-full',
      tag: 'DividendsRecognisedAsDistributionsToOwnersPerShare',
      method: 'per_share_declared',
    },
  ];

  for (const spec of perShareDivTags) {
    const res = extractUnitFacts(companyFacts, spec.taxonomy, spec.tag, ['USD/shares']);
    if (!res) continue;
    const ttm = computeTtmFromDurationFacts(res.entries, nowMs);
    if (ttm && ttm.value > 0) {
      const perAdrMultiplier = ordinarySharesPerAdr > 1 ? ordinarySharesPerAdr : 1;
      secDividend = {
        status: 'payer',
        dpsTtm: Number((ttm.value * perAdrMultiplier).toFixed(4)),
        method: spec.method,
        filingDate: ttm.latestFact.filed,
        periodEnd: ttm.latestFact.end,
        accessionNumber: ttm.latestFact.accn,
        form: ttm.latestFact.form,
        secFilingUrl: buildSecArchiveUrl(cik10, ttm.latestFact.accn),
      };
      break;
    }
  }

  // Method B: Aggregate cash dividends paid divided by SEC listed shares/ADS outstanding
  if (secDividend.status !== 'payer' && secShares && secShares.sharesOutstanding > 0) {
    const totalDivTags: Array<{ taxonomy: string; tag: string }> = [
      { taxonomy: 'us-gaap', tag: 'PaymentsOfDividendsCommonStock' },
      { taxonomy: 'us-gaap', tag: 'DividendsCommonStockCash' },
      { taxonomy: 'us-gaap', tag: 'PaymentsOfDividends' },
      { taxonomy: 'ifrs-full', tag: 'DividendsPaidClassifiedAsFinancingActivities' },
      { taxonomy: 'ifrs-full', tag: 'DividendsPaid' },
    ];

    for (const spec of totalDivTags) {
      const res = extractUnitFacts(companyFacts, spec.taxonomy, spec.tag, ['USD']);
      if (!res) continue;
      const ttm = computeTtmFromDurationFacts(res.entries, nowMs);
      if (ttm && Math.abs(ttm.value) > 0) {
        const cashTotal = Math.abs(ttm.value);
        const dps = cashTotal / secShares.sharesOutstanding;
        if (Number.isFinite(dps) && dps > 0) {
          secDividend = {
            status: 'payer',
            dpsTtm: Number(dps.toFixed(4)),
            annualizedCashTotalUsd: Math.round(cashTotal),
            method: 'cash_paid_div_shares',
            filingDate: ttm.latestFact.filed,
            periodEnd: ttm.latestFact.end,
            accessionNumber: ttm.latestFact.accn,
            form: ttm.latestFact.form,
            secFilingUrl: buildSecArchiveUrl(cik10, ttm.latestFact.accn),
          };
          break;
        }
      }
    }
  }

  // Non-USD / Recent Dividend Evidence Guard BEFORE verified_nonpayer:
  // Never mislabel a dividend payer that files in TWD/EUR/CNY (e.g. TSM, ASML) as 0.00% verified_nonpayer.
  if (secDividend.status !== 'payer') {
    const recentDividendEvidence = findAnyRecentDividendEvidence(companyFacts, nowMs);
    if (recentDividendEvidence) {
      const isNonUsd = recentDividendEvidence.currency !== 'USD';
      secDividend = {
        status: 'unavailable',
        dpsTtm: null,
        unavailableReason: isNonUsd
          ? `Non-USD dividend filing (${recentDividendEvidence.currency})`
          : 'Dividend filing outside USD TTM window',
        filingDate: recentDividendEvidence.fact.filed,
        periodEnd: recentDividendEvidence.fact.end,
        accessionNumber: recentDividendEvidence.fact.accn,
        form: recentDividendEvidence.fact.form,
        secFilingUrl: buildSecArchiveUrl(cik10, recentDividendEvidence.fact.accn),
      };
    } else {
      const latestFiling = findLatestPeriodicFilingMeta(companyFacts, nowMs);
      if (latestFiling) {
        secDividend = {
          status: 'verified_nonpayer',
          dpsTtm: 0,
          method: 'verified_zero_sec_filer',
          filingDate: latestFiling.filed,
          periodEnd: latestFiling.end,
          accessionNumber: latestFiling.accn,
          form: latestFiling.form,
          secFilingUrl: buildSecArchiveUrl(cik10, latestFiling.accn),
        };
      }
    }
  }

  return {
    entityName,
    secShares,
    secEps,
    secDividend,
  };
}

/**
 * Computes 1Y OLS Beta = Cov(r_stock, r_SPY) / Var(r_SPY) from aligned daily price series.
 * Requires at least `minOverlapDays` (default 60) overlapping daily return pairs.
 */
export function calculateOlsBeta(
  stockSeries: Array<{ date: string; close: number }>,
  spySeries: Array<{ date: string; close: number }>,
  minOverlapDays: number = BETA_MIN_OVERLAP_DAYS,
  calculatedAt: string = new Date().toISOString()
): BetaCalculationResult | null {
  if (!Array.isArray(stockSeries) || !Array.isArray(spySeries)) return null;

  const toDailyReturns = (series: Array<{ date: string; close: number }>): Map<string, number> => {
    const clean = series
      .filter((p) => p && typeof p.date === 'string' && typeof p.close === 'number' && Number.isFinite(p.close) && p.close > 0)
      .sort((a, b) => a.date.localeCompare(b.date));

    // Deduplicate same date keeping last observation
    const unique: Array<{ date: string; close: number }> = [];
    for (const pt of clean) {
      if (unique.length > 0 && unique[unique.length - 1].date === pt.date) {
        unique[unique.length - 1] = pt;
      } else {
        unique.push(pt);
      }
    }

    const retMap = new Map<string, number>();
    for (let i = 1; i < unique.length; i++) {
      const prev = unique[i - 1].close;
      const curr = unique[i].close;
      if (prev > 0) {
        retMap.set(unique[i].date, (curr - prev) / prev);
      }
    }
    return retMap;
  };

  const stockRets = toDailyReturns(stockSeries);
  const spyRets = toDailyReturns(spySeries);

  const dates: string[] = [];
  const xs: number[] = []; // SPY
  const ys: number[] = []; // Stock

  for (const [date, sRet] of stockRets.entries()) {
    const mRet = spyRets.get(date);
    if (mRet !== undefined && Number.isFinite(sRet) && Number.isFinite(mRet)) {
      dates.push(date);
      xs.push(mRet);
      ys.push(sRet);
    }
  }

  const n = xs.length;
  if (n < minOverlapDays) return null;

  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = ys.reduce((a, b) => a + b, 0) / n;

  let covSum = 0;
  let varXSum = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    covSum += dx * dy;
    varXSum += dx * dx;
  }

  if (varXSum <= 1e-12) return null;
  const beta = covSum / varXSum;
  if (!Number.isFinite(beta)) return null;

  dates.sort();
  return {
    beta: Number(beta.toFixed(2)),
    sampleCount: n,
    dateRange: `${dates[0]}..${dates[dates.length - 1]}`,
    benchmark: 'SPY',
    formula: 'OLS Cov(r_stock, r_SPY) / Var(r_SPY) (1Y daily returns)',
    calculatedAt,
    source: 'Yahoo 1Y Daily Returns vs SPY',
  };
}

/**
 * Parses FINRA Consolidated Short Interest API rows into latest-settlement records per symbol.
 */
export function parseFinraShortInterestRows(
  rows: any[],
  secSharesBySymbol: Record<string, number | null | undefined> = {}
): Record<string, FinraShortInterestRecord> {
  const bestBySym = new Map<string, any>();

  for (const row of Array.isArray(rows) ? rows : []) {
    const sym = String(row?.symbolCode || '').trim().toUpperCase();
    const settlementDate = String(row?.settlementDate || '').trim();
    const sharesShort = Number(row?.currentShortPositionQuantity);
    if (!sym || !settlementDate || !Number.isFinite(sharesShort) || sharesShort < 0) continue;

    const existing = bestBySym.get(sym);
    if (!existing) {
      bestBySym.set(sym, row);
    } else {
      const dateCmp = settlementDate.localeCompare(String(existing.settlementDate || ''));
      if (dateCmp > 0) {
        bestBySym.set(sym, row);
      } else if (dateCmp === 0 && sharesShort > Number(existing.currentShortPositionQuantity || 0)) {
        bestBySym.set(sym, row);
      }
    }
  }

  const output: Record<string, FinraShortInterestRecord> = {};
  for (const [sym, row] of bestBySym.entries()) {
    const sharesShort = Math.round(Number(row.currentShortPositionQuantity));
    const prevRaw = Number(row.previousShortPositionQuantity);
    const chgRaw = Number(row.changePercent);
    const advRaw = Number(row.averageDailyVolumeQuantity);
    const dtcRaw = Number(row.daysToCoverQuantity);
    const secShares = secSharesBySymbol[sym];

    let percentOfSecShares: number | null = null;
    if (typeof secShares === 'number' && Number.isFinite(secShares) && secShares > 0 && sharesShort > 0) {
      const pct = (sharesShort / secShares) * 100;
      if (Number.isFinite(pct) && pct >= 0 && pct <= 500) {
        percentOfSecShares = Number(pct.toFixed(2));
      }
    }

    output[sym] = {
      symbol: sym,
      sharesShort,
      previousSharesShort: Number.isFinite(prevRaw) ? Math.round(prevRaw) : null,
      changePercent: Number.isFinite(chgRaw) ? Number(chgRaw.toFixed(2)) : null,
      averageDailyVolume: Number.isFinite(advRaw) && advRaw > 0 ? Math.round(advRaw) : null,
      daysToCover: Number.isFinite(dtcRaw) && dtcRaw >= 0 ? Number(dtcRaw.toFixed(2)) : null,
      settlementDate: String(row.settlementDate),
      marketClassCode: row.marketClassCode ? String(row.marketClassCode) : null,
      percentOfSecShares,
      delayedLabel: 'Delayed (Biweekly)',
      source: 'FINRA Consolidated Short Interest',
      sourceUrl: 'https://www.finra.org/finra-data/browse-catalog/equity-short-interest/data',
    };
  }

  return output;
}

/**
 * Dynamically computes live-price-dependent metrics (Market Cap, P/E, Dividend Yield)
 * from the cached SEC EDGAR + FINRA + Beta fundamentals record and the current live price.
 */
export function computeDynamicFundamentalsForPrice(
  record: TickerFundamentalsRecord | null | undefined,
  currentPrice: number | null | undefined,
  priceTimestampIso: string | null | undefined,
  cacheMeta: { updatedAt: string; stale: boolean; staleLabel: string | null }
): {
  marketCap: number | null;
  peRatio: number | null;
  peStatus: 'positive' | 'negative_eps' | 'unavailable';
  dividendYieldPct: number | null;
  dividendStatus: 'payer' | 'verified_nonpayer' | 'unavailable';
  beta: number | null;
  shortInterestPct: number | null;
  shortInterestShares: number | null;
  fundamentalsMeta: StockFundamentalsMetaPayload;
} | null {
  if (!record) return null;

  const livePrice =
    typeof currentPrice === 'number' && Number.isFinite(currentPrice) && currentPrice > 0
      ? currentPrice
      : record.snapshotPrice && record.snapshotPrice > 0
        ? record.snapshotPrice
        : null;
  const effectivePriceTs = priceTimestampIso || record.snapshotPriceTimestamp || null;

  // Market Cap = SEC shares × live price
  const marketCap =
    record.secShares && record.secShares.sharesOutstanding > 0 && livePrice !== null
      ? Math.round(record.secShares.sharesOutstanding * livePrice)
      : null;

  // P/E = live price ÷ SEC TTM diluted EPS (Negative EPS rule enforced!)
  let peRatio: number | null = null;
  let peStatus: 'positive' | 'negative_eps' | 'unavailable' = 'unavailable';
  if (record.secEps) {
    if (record.secEps.epsTtm <= 0) {
      peStatus = 'negative_eps';
      peRatio = null;
    } else if (livePrice !== null) {
      peStatus = 'positive';
      peRatio = Number((livePrice / record.secEps.epsTtm).toFixed(2));
    }
  }

  // Dividend Yield = SEC TTM cash dividends per share ÷ live price
  let dividendYieldPct: number | null = null;
  let dividendStatus: 'payer' | 'verified_nonpayer' | 'unavailable' = record.secDividend.status;
  if (record.secDividend.status === 'payer' && record.secDividend.dpsTtm && record.secDividend.dpsTtm > 0 && livePrice !== null) {
    dividendYieldPct = Number(((record.secDividend.dpsTtm / livePrice) * 100).toFixed(2));
    dividendStatus = 'payer';
  } else if (record.secDividend.status === 'verified_nonpayer') {
    dividendYieldPct = 0;
    dividendStatus = 'verified_nonpayer';
  } else {
    dividendYieldPct = null;
    dividendStatus = 'unavailable';
  }

  const priceTimeShort = effectivePriceTs
    ? effectivePriceTs.slice(0, 16).replace('T', ' ') + 'Z'
    : 'live price';

  const fundamentalsMeta: StockFundamentalsMetaPayload = {
    cik: record.cik,
    edgarBrowseUrl: record.edgarBrowseUrl,
    cacheUpdatedAt: cacheMeta.updatedAt,
    cacheStale: cacheMeta.stale,
    cacheStaleLabel: cacheMeta.staleLabel,
    marketCap: record.secShares
      ? {
          value: marketCap,
          sharesOutstanding: record.secShares.sharesOutstanding,
          ...(record.secShares.ordinarySharesPerAdr && record.secShares.ordinarySharesPerAdr > 1
            ? {
                ordinarySharesOutstanding: record.secShares.ordinarySharesOutstanding,
                ordinarySharesPerAdr: record.secShares.ordinarySharesPerAdr,
                adrRatioNote: record.secShares.adrRatioNote ?? null,
              }
            : {}),
          filingDate: record.secShares.filingDate,
          periodEnd: record.secShares.periodEnd,
          accessionNumber: record.secShares.accessionNumber,
          form: record.secShares.form,
          priceTimestamp: effectivePriceTs,
          label:
            record.secShares.ordinarySharesPerAdr &&
            record.secShares.ordinarySharesPerAdr > 1 &&
            record.secShares.ordinarySharesOutstanding
              ? `Calculated: SEC ${formatSharesCompact(record.secShares.ordinarySharesOutstanding)} ord sh ÷ ${record.secShares.ordinarySharesPerAdr} (1 ADR = ${record.secShares.ordinarySharesPerAdr} ord) = ${formatSharesCompact(record.secShares.sharesOutstanding)} ADS (${record.secShares.filingDate}, ${record.secShares.accessionNumber}) × price (${priceTimeShort})`
              : `Calculated: SEC shares (${record.secShares.filingDate}, ${record.secShares.accessionNumber}) × price (${priceTimeShort})`,
          source: `SEC EDGAR ${record.secShares.form}`,
          secFilingUrl: record.secShares.secFilingUrl,
        }
      : null,
    pe: record.secEps
      ? {
          value: peRatio,
          status: peStatus,
          epsTtm: record.secEps.epsTtm,
          filingDate: record.secEps.filingDate,
          periodEnd: record.secEps.periodEnd,
          accessionNumber: record.secEps.accessionNumber,
          form: record.secEps.form,
          method: record.secEps.method,
          rule: PE_NEGATIVE_EPS_RULE,
          source: `SEC EDGAR ${record.secEps.form}`,
          secFilingUrl: record.secEps.secFilingUrl,
        }
      : {
          value: null,
          status: 'unavailable',
          epsTtm: null,
          rule: PE_NEGATIVE_EPS_RULE,
          source: 'SEC EDGAR',
        },
    dividend: {
      yieldPct: dividendYieldPct,
      status: dividendStatus,
      dpsTtm: record.secDividend.dpsTtm,
      unavailableReason: record.secDividend.unavailableReason ?? null,
      filingDate: record.secDividend.filingDate ?? null,
      periodEnd: record.secDividend.periodEnd ?? null,
      accessionNumber: record.secDividend.accessionNumber ?? null,
      source:
        dividendStatus === 'unavailable'
          ? record.secDividend.unavailableReason
            ? `SEC EDGAR ${record.secDividend.form || 'Filing'} (${record.secDividend.unavailableReason})`
            : 'SEC EDGAR (unmapped)'
          : `SEC EDGAR ${record.secDividend.form || 'Filing'}`,
      secFilingUrl: record.secDividend.secFilingUrl ?? null,
    },
    beta: record.beta
      ? {
          value: record.beta.beta,
          sampleCount: record.beta.sampleCount,
          dateRange: record.beta.dateRange,
          benchmark: 'SPY',
          formula: record.beta.formula,
          source: record.beta.source,
        }
      : null,
    shortInterest: record.shortInterest
      ? {
          sharesShort: record.shortInterest.sharesShort,
          percentOfSecShares: record.shortInterest.percentOfSecShares,
          daysToCover: record.shortInterest.daysToCover,
          averageDailyVolume: record.shortInterest.averageDailyVolume,
          changePercent: record.shortInterest.changePercent,
          settlementDate: record.shortInterest.settlementDate,
          delayedLabel: 'Delayed (Biweekly)',
          source: record.shortInterest.source,
          sourceUrl: record.shortInterest.sourceUrl,
        }
      : null,
  };

  return {
    marketCap,
    peRatio,
    peStatus,
    dividendYieldPct,
    dividendStatus,
    beta: record.beta ? record.beta.beta : null,
    shortInterestPct: record.shortInterest ? record.shortInterest.percentOfSecShares : null,
    shortInterestShares: record.shortInterest ? record.shortInterest.sharesShort : null,
    fundamentalsMeta,
  };
}

export function computeCoverageSummary(
  tickers: Record<string, TickerFundamentalsRecord>
): FundamentalsCoverageSummary {
  const list = Object.values(tickers);
  let marketCapCount = 0;
  let pePositiveCount = 0;
  let peNegativeEpsCount = 0;
  let dividendPayerCount = 0;
  let dividendVerifiedNonPayerCount = 0;
  let betaCount = 0;
  let shortInterestFinraCount = 0;
  let shortInterestPercentSecCount = 0;

  for (const t of list) {
    if (typeof t.marketCap === 'number' && Number.isFinite(t.marketCap) && t.marketCap > 0) {
      marketCapCount += 1;
    }
    if (t.peStatus === 'positive' && typeof t.peRatio === 'number' && t.peRatio > 0) {
      pePositiveCount += 1;
    } else if (t.peStatus === 'negative_eps') {
      peNegativeEpsCount += 1;
    }
    if (t.dividendStatus === 'payer' && typeof t.dividendYieldPct === 'number' && t.dividendYieldPct > 0) {
      dividendPayerCount += 1;
    } else if (t.dividendStatus === 'verified_nonpayer') {
      dividendVerifiedNonPayerCount += 1;
    }
    if (t.beta && typeof t.beta.beta === 'number' && Number.isFinite(t.beta.beta)) {
      betaCount += 1;
    }
    if (t.shortInterest && t.shortInterest.sharesShort > 0) {
      shortInterestFinraCount += 1;
      if (typeof t.shortInterest.percentOfSecShares === 'number') {
        shortInterestPercentSecCount += 1;
      }
    }
  }

  return {
    totalTickers: list.length,
    marketCapCount,
    pePositiveCount,
    peNegativeEpsCount,
    peTotalVerifiedEpsCount: pePositiveCount + peNegativeEpsCount,
    dividendPayerCount,
    dividendVerifiedNonPayerCount,
    dividendTotalVerifiedCount: dividendPayerCount + dividendVerifiedNonPayerCount,
    betaCount,
    shortInterestFinraCount,
    shortInterestPercentSecCount,
  };
}

// --- Network Fetch Helpers (with strict SEC rate limiting & graceful timeouts) ---

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

class SecRateLimiter {
  private lastCallMs = 0;
  constructor(private readonly minIntervalMs: number = SEC_MIN_INTERVAL_MS) {}

  async waitTurn(): Promise<void> {
    const now = Date.now();
    const wait = Math.max(0, this.lastCallMs + this.minIntervalMs - now);
    if (wait > 0) {
      await sleep(wait);
    }
    this.lastCallMs = Date.now();
  }
}

async function fetchJsonWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs: number = 12000
): Promise<{ ok: boolean; status: number; data: any }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) {
      return { ok: false, status: res.status, data: null };
    }
    const data = await res.json();
    return { ok: true, status: res.status, data };
  } catch {
    clearTimeout(timer);
    return { ok: false, status: 0, data: null };
  }
}

async function fetchSecTickerCikMap(limiter: SecRateLimiter): Promise<Map<string, { cik10: string; title: string }>> {
  await limiter.waitTurn();
  const res = await fetchJsonWithTimeout(
    SEC_COMPANY_TICKERS_URL,
    {
      headers: {
        'User-Agent': SEC_USER_AGENT,
        Accept: 'application/json',
      },
    },
    15000
  );
  const map = new Map<string, { cik10: string; title: string }>();
  if (!res.ok || !res.data || typeof res.data !== 'object') {
    throw new Error(`SEC company_tickers.json fetch failed (HTTP ${res.status})`);
  }

  for (const row of Object.values(res.data) as any[]) {
    const ticker = String(row?.ticker || '').trim().toUpperCase();
    const cikRaw = row?.cik_str;
    if (!ticker || cikRaw === undefined || cikRaw === null) continue;
    const cik10 = padCik10(cikRaw);
    const title = String(row?.title || '');
    for (const key of normalizeSecLookupKeys(ticker)) {
      if (!map.has(key)) {
        map.set(key, { cik10, title });
      }
    }
  }
  return map;
}

async function fetchYahoo1YearDailyCloses(
  symbol: string
): Promise<Array<{ date: string; close: number }> | null> {
  const url = `${YAHOO_CHART_BASE}/${encodeURIComponent(symbol)}?interval=1d&range=1y`;
  const res = await fetchJsonWithTimeout(
    url,
    {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; StockBloc/1.0)',
        Accept: 'application/json',
      },
    },
    10000
  );
  if (!res.ok || !res.data?.chart?.result?.[0]) return null;
  const result = res.data.chart.result[0];
  const timestamps: number[] = Array.isArray(result.timestamp) ? result.timestamp : [];
  const adjCloses: Array<number | null> =
    result.indicators?.adjclose?.[0]?.adjclose || [];
  const rawCloses: Array<number | null> =
    result.indicators?.quote?.[0]?.close || [];

  const points: Array<{ date: string; close: number }> = [];
  for (let i = 0; i < timestamps.length; i++) {
    const ts = timestamps[i];
    const adj = adjCloses[i];
    const raw = rawCloses[i];
    const close = typeof adj === 'number' && Number.isFinite(adj) && adj > 0
      ? adj
      : typeof raw === 'number' && Number.isFinite(raw) && raw > 0
        ? raw
        : null;
    if (typeof ts === 'number' && close !== null) {
      const date = new Date(ts * 1000).toISOString().slice(0, 10);
      points.push({ date, close });
    }
  }
  return points.length > 0 ? points : null;
}

async function fetchFinraShortInterestBatch(
  symbols: string[],
  nowMs: number = Date.now()
): Promise<any[]> {
  if (symbols.length === 0) return [];
  const endDate = new Date(nowMs).toISOString().slice(0, 10);
  const startDate = new Date(nowMs - 75 * 86_400_000).toISOString().slice(0, 10);
  const allRows: any[] = [];

  // Query in batches of 25 symbols
  const chunkSize = 25;
  for (let i = 0; i < symbols.length; i += chunkSize) {
    const chunk = symbols.slice(i, i + chunkSize);
    const body = {
      fields: [
        'settlementDate',
        'symbolCode',
        'marketClassCode',
        'currentShortPositionQuantity',
        'previousShortPositionQuantity',
        'changePercent',
        'averageDailyVolumeQuantity',
        'daysToCoverQuantity',
      ],
      domainFilters: [{ fieldName: 'symbolCode', values: chunk }],
      dateRangeFilters: [{ fieldName: 'settlementDate', startDate, endDate }],
      limit: 5000,
    };

    const res = await fetchJsonWithTimeout(
      FINRA_SHORT_INTEREST_URL,
      {
        method: 'POST',
        headers: {
          'User-Agent': SEC_USER_AGENT,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(body),
      },
      15000
    );

    if (res.ok && Array.isArray(res.data)) {
      allRows.push(...res.data);
    }
    await sleep(120);
  }

  return allRows;
}

// --- In-memory + Disk Daily Cache Manager ---

let cachedPayload: FundamentalsCachePayload | null = null;
let refreshInFlight: Promise<FundamentalsCachePayload | null> | null = null;

export function loadPersistedFundamentalsCache(
  cachePath: string = FUNDAMENTALS_CACHE_FILE,
  nowMs: number = Date.now()
): FundamentalsCachePayload | null {
  try {
    if (!fs.existsSync(cachePath)) return null;
    const raw = fs.readFileSync(cachePath, 'utf-8');
    const parsed = JSON.parse(raw) as FundamentalsCachePayload;
    if (!parsed || typeof parsed !== 'object' || !parsed.tickers) return null;

    const updatedMs = Date.parse(parsed.updated_at || '');
    const isExpired = Number.isNaN(updatedMs) || nowMs - updatedMs > FUNDAMENTALS_CACHE_TTL_MS;
    const cachedDate = parsed.cached_date || (parsed.updated_at ? parsed.updated_at.slice(0, 10) : 'unknown');

    return {
      ...parsed,
      stale: Boolean(parsed.stale || isExpired),
      stale_label: parsed.stale || isExpired ? `Stale (cached ${cachedDate})` : null,
    };
  } catch {
    return null;
  }
}

export function savePersistedFundamentalsCache(
  payload: FundamentalsCachePayload,
  cachePath: string = FUNDAMENTALS_CACHE_FILE
): void {
  const dir = path.dirname(cachePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(cachePath, JSON.stringify(payload, null, 2), 'utf-8');
}

export function getCachedFundamentals(
  cachePath: string = FUNDAMENTALS_CACHE_FILE
): FundamentalsCachePayload | null {
  if (cachedPayload) {
    const updatedMs = Date.parse(cachedPayload.updated_at || '');
    const isExpired = Number.isNaN(updatedMs) || Date.now() - updatedMs > FUNDAMENTALS_CACHE_TTL_MS;
    if (isExpired && !cachedPayload.stale) {
      const cachedDate = cachedPayload.cached_date || cachedPayload.updated_at.slice(0, 10);
      cachedPayload = {
        ...cachedPayload,
        stale: true,
        stale_label: `Stale (cached ${cachedDate})`,
      };
    }
    return cachedPayload;
  }
  const loaded = loadPersistedFundamentalsCache(cachePath);
  if (loaded) {
    cachedPayload = loaded;
  }
  return cachedPayload;
}

export function resetInMemoryFundamentalsCache(): void {
  cachedPayload = null;
}

/**
 * Loads the current 109-ticker watchlist symbols & latest prices from server/data/market_watchlist_data.json.
 */
export function loadWatchlistSymbolPriceMap(): Array<{
  symbol: string;
  price: number | null;
  priceTimestamp: string | null;
}> {
  const watchlistPath = path.join(process.cwd(), 'server', 'data', 'market_watchlist_data.json');
  if (!fs.existsSync(watchlistPath)) return [];
  const raw = JSON.parse(fs.readFileSync(watchlistPath, 'utf-8'));
  const list = Array.isArray(raw?.watchlist) ? raw.watchlist : [];
  const seen = new Set<string>();
  const out: Array<{ symbol: string; price: number | null; priceTimestamp: string | null }> = [];
  for (const item of list) {
    const sym = String(item?.symbol || '').trim().toUpperCase();
    if (!sym || seen.has(sym)) continue;
    seen.add(sym);
    const p = typeof item?.price === 'number' && Number.isFinite(item.price) && item.price > 0 ? item.price : null;
    const ts = item?.last_updated || raw?.updated_at || null;
    out.push({ symbol: sym, price: p, priceTimestamp: ts });
  }
  return out;
}

/**
 * Full daily refresh of SEC EDGAR + FINRA + 1Y Beta for all watchlist tickers.
 * Enforces SEC rate limits (<= 7.1 req/s). On error, preserves previous cached file
 * marked `Stale (cached YYYY-MM-DD)` and never fabricates values.
 */
export async function refreshFundamentalsCache(options?: {
  watchlist?: Array<{ symbol: string; price: number | null; priceTimestamp: string | null }>;
  cachePath?: string;
  force?: boolean;
  onProgress?: (msg: string) => void;
}): Promise<FundamentalsCachePayload | null> {
  const cachePath = options?.cachePath || FUNDAMENTALS_CACHE_FILE;

  if (!options?.force) {
    const existing = getCachedFundamentals(cachePath);
    if (existing && !existing.stale) {
      return existing;
    }
  }

  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const todayDate = nowIso.slice(0, 10);
    const log = options?.onProgress || (() => {});

    try {
      const watchlist = options?.watchlist || loadWatchlistSymbolPriceMap();
      if (watchlist.length === 0) {
        throw new Error('Watchlist symbol list is empty');
      }

      log(`Starting fundamentals refresh for ${watchlist.length} tickers...`);
      const limiter = new SecRateLimiter(SEC_MIN_INTERVAL_MS);

      // Step 1: SEC EDGAR ticker -> CIK map
      const cikMap = await fetchSecTickerCikMap(limiter);
      log(`SEC EDGAR ticker map loaded (${cikMap.size} lookup keys).`);

      // Step 2: Fetch SEC companyfacts sequentially under rate limit
      const secExtractedBySym: Record<
        string,
        {
          cik10: string;
          entityName: string | null;
          secShares: SecSharesFact | null;
          secEps: SecEpsTtmFact | null;
          secDividend: SecDividendTtmFact;
        }
      > = {};
      const secSharesBySym: Record<string, number | null> = {};

      let secMappedCount = 0;
      for (const item of watchlist) {
        const lookupKeys = normalizeSecLookupKeys(item.symbol);
        let cikMatch: { cik10: string; title: string } | undefined;
        for (const k of lookupKeys) {
          if (cikMap.has(k)) {
            cikMatch = cikMap.get(k);
            break;
          }
        }
        if (!cikMatch) continue;
        secMappedCount += 1;

        await limiter.waitTurn();
        const factsUrl = `${SEC_COMPANY_FACTS_BASE}/CIK${cikMatch.cik10}.json`;
        let res = await fetchJsonWithTimeout(
          factsUrl,
          {
            headers: {
              'User-Agent': SEC_USER_AGENT,
              Accept: 'application/json',
            },
          },
          15000
        );
        if (!res.ok && (res.status === 0 || res.status === 429 || res.status === 503)) {
          await sleep(1500);
          await limiter.waitTurn();
          res = await fetchJsonWithTimeout(
            factsUrl,
            {
              headers: {
                'User-Agent': SEC_USER_AGENT,
                Accept: 'application/json',
              },
            },
            20000
          );
        }

        if (res.ok && res.data) {
          const parsed = extractSecFundamentalsFromCompanyFacts(
            res.data,
            cikMatch.cik10,
            nowMs,
            item.symbol
          );
          secExtractedBySym[item.symbol] = {
            cik10: cikMatch.cik10,
            entityName: parsed.entityName || cikMatch.title || null,
            secShares: parsed.secShares,
            secEps: parsed.secEps,
            secDividend: parsed.secDividend,
          };
          secSharesBySym[item.symbol] = parsed.secShares?.sharesOutstanding ?? null;
        }
      }
      log(`SEC EDGAR companyfacts parsed for ${Object.keys(secExtractedBySym).length}/${secMappedCount} mapped issuers.`);

      // Step 3: FINRA Official Biweekly Short Interest (batched)
      const finraQuerySymbols = watchlist
        .map((w) => w.symbol)
        .filter((s) => !s.includes('-USD') && !s.startsWith('^') && !s.includes('='));
      const finraRows = await fetchFinraShortInterestBatch(finraQuerySymbols, nowMs);
      const finraBySym = parseFinraShortInterestRows(finraRows, secSharesBySym);
      log(`FINRA short interest matched ${Object.keys(finraBySym).length} tickers.`);

      // Step 4: 1Y OLS Beta vs SPY using Yahoo v8 1Y daily chart history
      const spySeries = await fetchYahoo1YearDailyCloses('SPY');
      const betaBySym: Record<string, BetaCalculationResult | null> = {};

      if (spySeries && spySeries.length >= BETA_MIN_OVERLAP_DAYS) {
        const concurrency = 4;
        for (let i = 0; i < watchlist.length; i += concurrency) {
          const batch = watchlist.slice(i, i + concurrency);
          await Promise.all(
            batch.map(async (item) => {
              if (item.symbol === 'SPY') {
                betaBySym['SPY'] = calculateOlsBeta(spySeries, spySeries, BETA_MIN_OVERLAP_DAYS, nowIso);
                return;
              }
              const stockSeries = await fetchYahoo1YearDailyCloses(item.symbol);
              if (stockSeries && stockSeries.length >= BETA_MIN_OVERLAP_DAYS) {
                betaBySym[item.symbol] = calculateOlsBeta(
                  stockSeries,
                  spySeries,
                  BETA_MIN_OVERLAP_DAYS,
                  nowIso
                );
              } else {
                betaBySym[item.symbol] = null;
              }
            })
          );
          await sleep(110);
        }
      }
      const betaValidCount = Object.values(betaBySym).filter(Boolean).length;
      log(`1Y OLS Beta vs SPY computed for ${betaValidCount}/${watchlist.length} tickers.`);

      // Step 5: Assemble full 109-ticker cache payload
      const tickers: Record<string, TickerFundamentalsRecord> = {};
      for (const item of watchlist) {
        const sec = secExtractedBySym[item.symbol];
        const shortInt = finraBySym[item.symbol] ?? null;
        const betaRes = betaBySym[item.symbol] ?? null;

        const price = item.price;
        const shares = sec?.secShares?.sharesOutstanding ?? null;
        const marketCap = shares && price ? Math.round(shares * price) : null;

        let peRatio: number | null = null;
        let peStatus: 'positive' | 'negative_eps' | 'unavailable' = 'unavailable';
        if (sec?.secEps) {
          if (sec.secEps.epsTtm <= 0) {
            peStatus = 'negative_eps';
          } else if (price) {
            peStatus = 'positive';
            peRatio = Number((price / sec.secEps.epsTtm).toFixed(2));
          }
        }

        let dividendYieldPct: number | null = null;
        const secDiv: SecDividendTtmFact = sec?.secDividend ?? {
          status: 'unavailable',
          dpsTtm: null,
        };
        if (secDiv.status === 'payer' && secDiv.dpsTtm && price) {
          dividendYieldPct = Number(((secDiv.dpsTtm / price) * 100).toFixed(2));
        } else if (secDiv.status === 'verified_nonpayer') {
          dividendYieldPct = 0;
        }

        tickers[item.symbol] = {
          symbol: item.symbol,
          cik: sec?.cik10 ?? null,
          entityName: sec?.entityName ?? null,
          edgarBrowseUrl: sec ? buildSecBrowseUrl(sec.cik10) : null,
          companyFactsUrl: sec ? `${SEC_COMPANY_FACTS_BASE}/CIK${sec.cik10}.json` : null,
          secShares: sec?.secShares ?? null,
          secEps: sec?.secEps ?? null,
          secDividend: secDiv,
          beta: betaRes,
          shortInterest: shortInt,
          snapshotPrice: price,
          snapshotPriceTimestamp: item.priceTimestamp,
          marketCap,
          peRatio,
          peStatus,
          peRule: PE_NEGATIVE_EPS_RULE,
          dividendYieldPct,
          dividendStatus: secDiv.status,
          updatedAt: nowIso,
        };
      }

      const payload: FundamentalsCachePayload = {
        version: 1,
        updated_at: nowIso,
        cached_date: todayDate,
        stale: false,
        stale_label: null,
        last_error: null,
        sources: {
          sec_edgar: 'U.S. SEC EDGAR XBRL Company Facts (free official API)',
          finra_short_interest: 'FINRA Consolidated Short Interest (free official biweekly API)',
          beta_price_history: 'Yahoo Finance v8 1Y Daily Returns vs SPY (OLS Cov/Var)',
        },
        pe_negative_eps_rule: PE_NEGATIVE_EPS_RULE,
        dividend_nonpayer_rule: DIVIDEND_NONPAYER_RULE,
        beta_rule: BETA_RULE,
        short_interest_rule: SHORT_INTEREST_RULE,
        coverage: computeCoverageSummary(tickers),
        tickers,
      };

      savePersistedFundamentalsCache(payload, cachePath);
      cachedPayload = payload;
      log(`Saved fundamentals cache to ${cachePath}.`);
      return payload;
    } catch (err: any) {
      const errorMsg = err?.message || 'Fundamentals refresh failed';
      const fallback = loadPersistedFundamentalsCache(cachePath, nowMs);
      if (fallback) {
        const cachedDate = fallback.cached_date || fallback.updated_at.slice(0, 10);
        const stalePayload: FundamentalsCachePayload = {
          ...fallback,
          stale: true,
          stale_label: `Stale (cached ${cachedDate})`,
          last_error: errorMsg,
        };
        cachedPayload = stalePayload;
        return stalePayload;
      }
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

/**
 * Merges real cached fundamentals into a watchlist stock object, dynamically recalculating
 * Market Cap, P/E, and Dividend Yield against the stock's current live quote price.
 * Never fabricates values when unavailable.
 */
export function attachFundamentalsToWatchlistStock<T extends Record<string, any>>(
  stock: T,
  cache: FundamentalsCachePayload | null = getCachedFundamentals()
): T {
  if (!cache || !stock?.symbol) return stock;
  const sym = String(stock.symbol).trim().toUpperCase();
  const record = cache.tickers?.[sym];
  if (!record) return stock;

  const livePrice =
    typeof stock.price === 'number' && Number.isFinite(stock.price) && stock.price > 0 && !stock.quotePending
      ? stock.price
      : null;
  const priceTs = stock.last_updated || stock.lastUpdatedIso || null;

  const computed = computeDynamicFundamentalsForPrice(record, livePrice, priceTs, {
    updatedAt: cache.updated_at,
    stale: cache.stale,
    staleLabel: cache.stale_label,
  });
  if (!computed) return stock;

  return {
    ...stock,
    market_cap: computed.marketCap,
    pe_ratio: computed.peRatio,
    pe_status: computed.peStatus,
    dividend_yield: computed.dividendYieldPct,
    dividend_status: computed.dividendStatus,
    beta: computed.beta,
    short_interest: computed.shortInterestPct,
    short_interest_shares: computed.shortInterestShares,
    fundamentals_meta: computed.fundamentalsMeta,
  };
}
