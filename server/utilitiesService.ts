/**
 * Stock Bloc Half-Cent Repeat Utilities ($0.005 USDC via x402, 5000 atomic USDC)
 *
 * 1. GET /api/v1/intelligence/filing-ping?ticker=NVDA[&since=ISO]
 *    Lightweight SEC EDGAR submission check: latest filing type, date, accession,
 *    direct EDGAR URL, whether anything material changed since a caller-supplied
 *    timestamp, and explicit freshness stamp.
 *
 * 2. GET /api/v1/market/quote-fresh?ticker=NVDA
 *    Freshness-verified market quote: price, change, as-of timestamp, source,
 *    market status, age seconds, and explicit stale boolean flag.
 */

import { lookupTickerCik } from './secTickerLookup.js';
import { fetchRealStockQuote, isUSMarketOpen } from './marketQuoteService.js';
import { parse8kItemCodes, format8kItemLabels } from './signals8kService.js';
import { matchSupportedCrypto, matchSupportedTokenizedStock } from './verdictService.js';
import {
  evaluateFeedFreshness,
  FRESHNESS_THRESHOLDS_SECONDS,
  getMarketThresholdSeconds,
} from './dataStatusService.js';

const SEC_USER_AGENT = 'StockBloc-SEC-Analyst/2.0 (contact@stockbloc.ai)';

const MATERIAL_SEC_FORMS = new Set([
  '8-K',
  '8-K/A',
  '10-K',
  '10-K/A',
  '10-Q',
  '10-Q/A',
  '20-F',
  '6-K',
  'SC 13D',
  'SC 13D/A',
  'SC 13G',
  'SC 13G/A',
  'S-1',
  'S-3',
  'S-4',
]);

function parseSecAcceptanceIso(acceptanceDateTime: string | null | undefined, filingDate: string): string {
  if (acceptanceDateTime) {
    const trimmed = String(acceptanceDateTime).trim();
    if (/^\d{14}$/.test(trimmed)) {
      const y = parseInt(trimmed.slice(0, 4), 10);
      const m = parseInt(trimmed.slice(4, 6), 10) - 1;
      const d = parseInt(trimmed.slice(6, 8), 10);
      const h = parseInt(trimmed.slice(8, 10), 10);
      const min = parseInt(trimmed.slice(10, 12), 10);
      const s = parseInt(trimmed.slice(12, 14), 10);
      const ts = Date.UTC(y, m, d, h, min, s);
      if (!Number.isNaN(ts)) return new Date(ts).toISOString();
    }
    const parsed = Date.parse(trimmed);
    if (!Number.isNaN(parsed)) return new Date(parsed).toISOString();
  }
  const dayMs = Date.parse(`${filingDate}T00:00:00.000Z`);
  return Number.isNaN(dayMs) ? new Date(0).toISOString() : new Date(dayMs).toISOString();
}

export interface FilingPingEntry {
  form: string;
  filingDate: string;
  acceptanceDateTime: string;
  accessionNumber: string;
  filingUrl: string;
  items?: string[];
  itemLabels?: string[];
}

export async function fetchFilingPing(options: {
  ticker?: string;
  since?: string;
}): Promise<{ status: number; body: any }> {
  const rawTicker = typeof options.ticker === 'string' ? options.ticker.trim().toUpperCase() : '';
  if (!rawTicker) {
    return {
      status: 400,
      body: {
        error: 'invalid_ticker',
        message: 'Query parameter "ticker" is required (e.g. ?ticker=NVDA).',
        charged: false,
      },
    };
  }

  let sinceIso: string | null = null;
  let sinceMs: number | null = null;
  if (options.since !== undefined && String(options.since).trim().length > 0) {
    const rawSince = String(options.since).trim();
    const parsed = Date.parse(rawSince);
    if (!/^\d{4}-\d{2}-\d{2}/.test(rawSince) || Number.isNaN(parsed)) {
      return {
        status: 400,
        body: {
          error: 'invalid_since',
          message: 'Query parameter "since" must be a valid ISO-8601 timestamp (e.g. 2026-11-17T00:00:00Z).',
          charged: false,
        },
      };
    }
    sinceMs = parsed;
    sinceIso = new Date(parsed).toISOString();
  }

  const { cik, secReachable } = await lookupTickerCik(rawTicker);
  if (!cik) {
    if (!secReachable) {
      return {
        status: 503,
        body: {
          error: 'sec_unreachable',
          message: 'U.S. SEC EDGAR ticker directory is temporarily unreachable.',
          charged: false,
        },
      };
    }
    return {
      status: 404,
      body: {
        error: 'unknown_ticker',
        message: `Ticker "${rawTicker}" was not found in U.S. SEC EDGAR directory.`,
        charged: false,
      },
    };
  }

  const paddedCik = cik.padStart(10, '0');
  const cikNum = String(parseInt(paddedCik, 10));
  const fetchedAt = new Date().toISOString();

  try {
    const res = await fetch(`https://data.sec.gov/submissions/CIK${paddedCik}.json`, {
      headers: { 'User-Agent': SEC_USER_AGENT },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      return {
        status: 503,
        body: {
          error: 'sec_submissions_unavailable',
          ticker: rawTicker,
          message: `SEC EDGAR submissions API returned HTTP ${res.status}.`,
          charged: false,
        },
      };
    }

    const data: any = await res.json();
    const companyName = typeof data?.name === 'string' ? data.name : rawTicker;
    const recent = data?.filings?.recent || {};
    const forms: string[] = recent.form || [];
    const filingDates: string[] = recent.filingDate || [];
    const acceptanceDateTimes: string[] = recent.acceptanceDateTime || [];
    const accessionNumbers: string[] = recent.accessionNumber || [];
    const primaryDocuments: string[] = recent.primaryDocument || [];
    const rawItems: any[] = recent.items || [];

    const buildEntry = (idx: number): FilingPingEntry => {
      const form = String(forms[idx] || '').trim();
      const filingDate = String(filingDates[idx] || '');
      const acceptanceIso = parseSecAcceptanceIso(acceptanceDateTimes[idx], filingDate);
      const accession = String(accessionNumbers[idx] || '');
      const accNoDash = accession.replace(/-/g, '');
      const doc = String(primaryDocuments[idx] || '');
      const filingUrl =
        accNoDash && doc
          ? `https://www.sec.gov/Archives/edgar/data/${cikNum}/${accNoDash}/${doc}`
          : `https://www.sec.gov/Archives/edgar/data/${cikNum}/${accNoDash}/`;
      const items = form.startsWith('8-K') ? parse8kItemCodes(rawItems[idx]) : [];
      const itemLabels = items.length > 0 ? format8kItemLabels(items) : [];
      return {
        form,
        filingDate,
        acceptanceDateTime: acceptanceIso,
        accessionNumber: accession,
        filingUrl,
        ...(items.length > 0 ? { items, itemLabels } : {}),
      };
    };

    const latestFiling = forms.length > 0 ? buildEntry(0) : null;
    let latestMaterialFiling: FilingPingEntry | null = null;
    const materialFilingsSince: FilingPingEntry[] = [];

    for (let i = 0; i < Math.min(forms.length, 60); i++) {
      const formUpper = String(forms[i] || '').toUpperCase().trim();
      if (!MATERIAL_SEC_FORMS.has(formUpper)) continue;
      const entry = buildEntry(i);
      if (!latestMaterialFiling) {
        latestMaterialFiling = entry;
      }
      if (sinceMs !== null) {
        const entryMs = Date.parse(entry.acceptanceDateTime);
        if (!Number.isNaN(entryMs) && entryMs > sinceMs) {
          if (materialFilingsSince.length < 10) {
            materialFilingsSince.push(entry);
          }
        }
      }
    }

    const freshness = evaluateFeedFreshness({
      updatedAt: fetchedAt,
      source: 'SEC EDGAR Submissions API (data.sec.gov)',
      thresholdSeconds: FRESHNESS_THRESHOLDS_SECONDS.sec,
    });

    return {
      status: 200,
      body: {
        status: 'success',
        ticker: rawTicker,
        companyName,
        cik: paddedCik,
        asOf: fetchedAt,
        latestFiling: latestMaterialFiling || latestFiling,
        latestAnyFiling: latestFiling,
        since: sinceIso,
        materialChangeSince: sinceMs !== null ? materialFilingsSince.length > 0 : null,
        materialChangeCount: sinceMs !== null ? materialFilingsSince.length : null,
        materialFilingsSince: sinceMs !== null ? materialFilingsSince : [],
        freshness: {
          source: freshness.source,
          fetchedAt,
          dataAgeSeconds: freshness.data_age_seconds,
          thresholdSeconds: freshness.threshold_seconds,
          status: freshness.status,
          stale: freshness.stale,
        },
      },
    };
  } catch (err: any) {
    return {
      status: 503,
      body: {
        error: 'sec_submissions_unavailable',
        ticker: rawTicker,
        message: err?.message || 'SEC EDGAR submissions feed unavailable.',
        charged: false,
      },
    };
  }
}

export async function fetchFreshQuoteUtility(options: {
  ticker?: string;
}): Promise<{ status: number; body: any }> {
  const raw = typeof options.ticker === 'string' ? options.ticker.trim().toUpperCase() : '';
  if (!raw) {
    return {
      status: 400,
      body: {
        error: 'invalid_ticker',
        message: 'Query parameter "ticker" is required (e.g. ?ticker=NVDA).',
        charged: false,
      },
    };
  }

  const crypto = matchSupportedCrypto(raw);
  const tokenized = !crypto ? matchSupportedTokenizedStock(raw) : null;
  const querySymbol = crypto ? crypto.symbol : tokenized ? tokenized.underlyingTicker : raw;

  // Validate unknown US ticker when not crypto or tokenized
  if (!crypto && !tokenized && !raw.includes('.')) {
    try {
      const { cik, secReachable } = await lookupTickerCik(raw);
      if (!cik && secReachable) {
        return {
          status: 404,
          body: {
            error: 'unknown_ticker',
            message: `Ticker "${raw}" was not found in U.S. SEC EDGAR directory.`,
            charged: false,
          },
        };
      }
    } catch {
      // proceed to live market lookup
    }
  }

  // Force a fresh upstream fetch (bypass 30s cache) because proof of freshness is the product
  const quote = await fetchRealStockQuote(querySymbol, true, 4000);
  if (!quote || typeof quote.price !== 'number' || quote.price <= 0) {
    return {
      status: 404,
      body: {
        error: 'unknown_ticker',
        ticker: raw,
        message: `Live quote unavailable or ticker "${raw}" not found.`,
        charged: false,
      },
    };
  }

  const servedAt = new Date().toISOString();
  const asOf = quote.data_as_of || quote.lastUpdated || null;
  const open = isUSMarketOpen();
  const marketStateUpper = String(quote.marketState || '').toUpperCase();
  const marketStatus: 'open' | 'extended-hours' | 'closed' = crypto
    ? 'open'
    : open
      ? 'open'
      : marketStateUpper === 'PRE' || marketStateUpper === 'POST'
        ? 'extended-hours'
        : 'closed';
  const thresholdSeconds = crypto ? 15 * 60 : getMarketThresholdSeconds(marketStatus);
  const source = quote.isStale
    ? 'Stock Bloc Verified Snapshot Cache'
    : 'Yahoo Finance Chart API (live)';

  const freshness = evaluateFeedFreshness({
    updatedAt: asOf,
    source,
    thresholdSeconds,
    explicitDelayed: Boolean(quote.isStale),
  });

  return {
    status: 200,
    body: {
      status: 'success',
      ticker: raw,
      ...(tokenized ? { underlyingTicker: tokenized.underlyingTicker } : {}),
      name: quote.name,
      price: quote.price,
      change: quote.change,
      changePercent: quote.changePercent,
      previousClose: quote.previousClose,
      volume: quote.volume,
      asOf,
      servedAt,
      source,
      marketStatus,
      priceLabel: quote.priceLabel || (crypto ? '24/7 Spot' : 'Last Close'),
      stale: freshness.stale,
      freshness: {
        status: freshness.status,
        stale: freshness.stale,
        dataAgeSeconds: freshness.data_age_seconds,
        thresholdSeconds: freshness.threshold_seconds,
        ...(quote.staleReason ? { staleReason: quote.staleReason } : {}),
      },
    },
  };
}
