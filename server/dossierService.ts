import { fetchInsiderTrades } from './insiderTradesService.js';
import { fetchCongressTrades } from './congressTradesService.js';
import { buildFilingDiff } from './secFilingDiff.js';
import { getTitleToTickerMap, lookupTickerCik, normalizeCompanyName } from './secTickerLookup.js';
import { fetchYahooQuote } from './marketQuoteService.js';
import { isValidSymbolFormat } from './x402InputValidation.js';

export type DossierSecDiffStatus = 'computed' | 'unchanged' | 'unavailable';

const SEC_USER_AGENT = 'StockBloc-SEC-Analyst/2.0 (contact@stockbloc.ai)';

export interface DossierInstitutionalHolder {
  fundName: string;
  manager: string;
  cik: string;
  filingDate: string;
  holdingsAsOf: string | null;
  quarter: string;
  shares: string | number | null;
  valueUsd: number | null;
  portfolioPercent: number | null;
  changeType: string | null;
  changePercent: number | null;
  docUrl: string | null;
}

export interface DossierRealMetrics {
  hasSecCik?: boolean;
  marketCapUsd: number | null;
  marketCapFormatted: string | null;
  sharesOutstanding: number | null;
  sharesAsOf: string | null;
  quotePriceUsed: number | null;
  secRevenueFormatted: string | null;
  secRevenueAsOf: string | null;
  latestFiling: {
    filingType: string;
    filingDate: string;
    sourceUrl: string;
  } | null;
}

export interface DossierResponsePayload {
  status: 'ok' | 'unavailable';
  error?: string;
  message?: string;
  ticker: string;
  asOf: string;
  metrics: DossierRealMetrics;
  institutions: {
    status: 'ok' | 'error';
    trackedFundsTotal: number;
    holderCount: number;
    holders: DossierInstitutionalHolder[];
    error?: string;
  };
  insider: {
    status: 'ok' | 'error';
    transactions: any[];
    error?: string;
  };
  congress: {
    status: 'ok' | 'error';
    chamberStatus: {
      house: 'available' | 'unavailable';
      senate: 'available' | 'unavailable';
    } | null;
    trades: any[];
    error?: string;
  };
  secDiff: {
    diffStatus: DossierSecDiffStatus;
    filingType?: string;
    filedDate?: string;
    filingUrl?: string | null;
    priorFilingType?: string;
    priorFiledDate?: string;
    riskFactorsStatus?: string;
    riskDelta?: {
      added?: number;
      removed?: number;
      changed?: number;
      netNewRisks?: number;
      churnPct?: number;
      sectionLengthChangePct?: number;
      headline?: string;
    } | null;
    added: any[];
    removed: any[];
    changed: any[];
  };
}

const DOSSIER_CACHE_TTL_MS = 5 * 60 * 1000;
const dossierCache = new Map<string, { fetchedAt: number; payload: DossierResponsePayload }>();

export function clearDossierCache(): void {
  dossierCache.clear();
}

function normalizeIssuerName(raw?: string | null): string {
  if (!raw) return '';
  return normalizeCompanyName(
    String(raw)
      .toUpperCase()
      .replace(/\bCORPORATION\b/g, ' ')
      .replace(/\bCOMPANY\b/g, ' ')
      .replace(/\bINCORPORATED\b/g, ' ')
      .replace(/\bLIMITED\b/g, ' ')
  );
}

function sanitizeHttpUrl(url?: string | null): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return trimmed;
  }
  return null;
}

function isOfficialSecUrl(url?: string | null): boolean {
  const safe = sanitizeHttpUrl(url);
  if (!safe) return false;
  try {
    const parsed = new URL(safe);
    return parsed.hostname === 'www.sec.gov' || parsed.hostname === 'sec.gov';
  } catch {
    return false;
  }
}

function isOfficialCongressUrl(url?: string | null): boolean {
  const safe = sanitizeHttpUrl(url);
  if (!safe) return false;
  try {
    const parsed = new URL(safe);
    return (
      parsed.hostname === 'disclosures-clerk.house.gov' ||
      parsed.hostname === 'efdsearch.senate.gov'
    );
  } catch {
    return false;
  }
}

function parseFiniteNum(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const cleaned = val.replace(/[$,%\s,]/g, '');
    if (!cleaned) return null;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function parseDateMs(raw?: string | null): number {
  if (!raw) return 0;
  const trimmed = String(raw).trim();
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? `${trimmed}T12:00:00Z` : trimmed;
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? 0 : ms;
}

export function formatMarketCapUsd(marketCapUsd: number | null): string | null {
  if (typeof marketCapUsd !== 'number' || !Number.isFinite(marketCapUsd) || marketCapUsd <= 0) {
    return null;
  }
  if (marketCapUsd >= 1e12) return `$${(marketCapUsd / 1e12).toFixed(2)}T`;
  if (marketCapUsd >= 1e9) return `$${(marketCapUsd / 1e9).toFixed(2)}B`;
  if (marketCapUsd >= 1e6) return `$${(marketCapUsd / 1e6).toFixed(1)}M`;
  return `$${Math.round(marketCapUsd).toLocaleString()}`;
}

function formatSecRevenueUsd(val: number | null): string | null {
  if (typeof val !== 'number' || !Number.isFinite(val) || val <= 0) return null;
  if (val >= 1e12) return `$${(val / 1e12).toFixed(2)}T`;
  if (val >= 1e9) return `$${(val / 1e9).toFixed(2)}B`;
  if (val >= 1e6) return `$${(val / 1e6).toFixed(1)}M`;
  return `$${Math.round(val).toLocaleString()}`;
}

/**
 * Compute real market cap strictly from live quote price * real SEC EDGAR shares outstanding,
 * and read real latest SEC XBRL revenue + real filing link. Returns null fields whenever
 * live data is missing — never estimates or falls back to static datasets.
 */
export async function fetchRealDossierMetrics(ticker: string): Promise<DossierRealMetrics> {
  const empty: DossierRealMetrics = {
    hasSecCik: false,
    marketCapUsd: null,
    marketCapFormatted: null,
    sharesOutstanding: null,
    sharesAsOf: null,
    quotePriceUsed: null,
    secRevenueFormatted: null,
    secRevenueAsOf: null,
    latestFiling: null,
  };

  const sym = ticker.toUpperCase().trim();
  if (!isValidSymbolFormat(sym)) return empty;

  try {
    const [cikLookup, quote] = await Promise.all([
      lookupTickerCik(sym).catch(() => ({ cik: null, secReachable: false })),
      fetchYahooQuote(sym, 4000).catch(() => null),
    ]);

    const livePrice =
      quote && typeof quote.price === 'number' && Number.isFinite(quote.price) && quote.price > 0
        ? quote.price
        : null;

    if (!cikLookup?.cik) {
      return {
        ...empty,
        hasSecCik: false,
        quotePriceUsed: livePrice,
      };
    }

    const paddedCik = cikLookup.cik.padStart(10, '0');
    const [factsRes, subsRes] = await Promise.all([
      fetch(`https://data.sec.gov/api/xbrl/companyfacts/CIK${paddedCik}.json`, {
        headers: { 'User-Agent': SEC_USER_AGENT },
        signal: AbortSignal.timeout(6000),
      }).catch(() => null),
      fetch(`https://data.sec.gov/submissions/CIK${paddedCik}.json`, {
        headers: { 'User-Agent': SEC_USER_AGENT },
        signal: AbortSignal.timeout(5000),
      }).catch(() => null),
    ]);

    let sharesOutstanding: number | null = null;
    let sharesAsOf: string | null = null;
    let secRevenueFormatted: string | null = null;
    let secRevenueAsOf: string | null = null;
    let latestFiling: DossierRealMetrics['latestFiling'] = null;

    if (subsRes && subsRes.ok) {
      try {
        const subJson: any = await subsRes.json();
        const recent = subJson?.filings?.recent;
        if (recent && Array.isArray(recent.form)) {
          const idx = recent.form.findIndex((f: string) => f === '10-K' || f === '10-Q');
          if (idx >= 0) {
            const form = String(recent.form[idx]);
            const filedDate = String(recent.filingDate?.[idx] || '');
            const acc = String(recent.accessionNumber?.[idx] || '').replace(/-/g, '');
            const doc = String(recent.primaryDocument?.[idx] || '');
            const cikNum = parseInt(paddedCik, 10);
            const url =
              acc && doc
                ? `https://www.sec.gov/ix?doc=/Archives/edgar/data/${cikNum}/${acc}/${doc}`
                : `https://www.sec.gov/edgar/browse/?CIK=${paddedCik}`;
            if (filedDate && isOfficialSecUrl(url)) {
              latestFiling = { filingType: form, filingDate: filedDate, sourceUrl: url };
            }
          }
        }
      } catch {
        // Non-fatal
      }
    }

    if (factsRes && factsRes.ok) {
      try {
        const factsJson: any = await factsRes.json();
        const deiShares = factsJson?.facts?.dei?.EntityCommonStockSharesOutstanding?.units?.shares;
        const gaapShares = factsJson?.facts?.['us-gaap']?.CommonStockSharesOutstanding?.units?.shares;
        const shareEntries = [
          ...(Array.isArray(deiShares) ? deiShares : []),
          ...(Array.isArray(gaapShares) ? gaapShares : []),
        ].filter(
          (entry: any) =>
            entry &&
            typeof entry.val === 'number' &&
            Number.isFinite(entry.val) &&
            entry.val > 0 &&
            (entry.form === '10-K' || entry.form === '10-Q' || entry.form === '20-F' || entry.form === '40-F')
        );

        shareEntries.sort((a: any, b: any) => {
          const endDiff = parseDateMs(b.end || b.filed) - parseDateMs(a.end || a.filed);
          if (endDiff !== 0) return endDiff;
          return parseDateMs(b.filed) - parseDateMs(a.filed);
        });

        if (shareEntries.length > 0) {
          sharesOutstanding = shareEntries[0].val;
          sharesAsOf = String(shareEntries[0].end || shareEntries[0].filed || '');
        }

        // Extract latest annual (10-K) revenue from SEC XBRL
        const gaap = factsJson?.facts?.['us-gaap'];
        if (gaap) {
          const revConcepts = [
            'Revenues',
            'RevenueFromContractWithCustomerExcludingAssessedTax',
            'SalesRevenueNet',
          ];
          const revCandidates: Array<{ val: number; end: string; filed: string }> = [];
          for (const concept of revConcepts) {
            const usdUnits = gaap[concept]?.units?.USD;
            if (!Array.isArray(usdUnits)) continue;
            for (const u of usdUnits) {
              if (
                u &&
                u.form === '10-K' &&
                typeof u.val === 'number' &&
                Number.isFinite(u.val) &&
                u.val > 0 &&
                u.start &&
                u.end
              ) {
                const days = (parseDateMs(u.end) - parseDateMs(u.start)) / (1000 * 60 * 60 * 24);
                if (days >= 330 && days <= 400) {
                  revCandidates.push({
                    val: u.val,
                    end: String(u.end),
                    filed: String(u.filed || u.end),
                  });
                }
              }
            }
          }
          revCandidates.sort((a, b) => {
            const endDiff = parseDateMs(b.end) - parseDateMs(a.end);
            if (endDiff !== 0) return endDiff;
            return parseDateMs(b.filed) - parseDateMs(a.filed);
          });
          if (revCandidates.length > 0) {
            secRevenueFormatted = formatSecRevenueUsd(revCandidates[0].val);
            secRevenueAsOf = revCandidates[0].end;
          }
        }
      } catch {
        // Non-fatal
      }
    }

    const marketCapUsd =
      livePrice !== null && sharesOutstanding !== null
        ? Math.round(livePrice * sharesOutstanding)
        : null;

    return {
      hasSecCik: true,
      marketCapUsd,
      marketCapFormatted: formatMarketCapUsd(marketCapUsd),
      sharesOutstanding,
      sharesAsOf,
      quotePriceUsed: livePrice,
      secRevenueFormatted,
      secRevenueAsOf,
      latestFiling,
    };
  } catch {
    return empty;
  }
}

export async function extractInstitutionalHoldersForTicker(
  ticker: string,
  secFeed: any,
  companyNameHint?: string
): Promise<{ trackedFundsTotal: number; parsedFundsCount: number; holders: DossierInstitutionalHolder[] }> {
  const sym = ticker.toUpperCase().trim();
  const funds = Array.isArray(secFeed?.funds) ? secFeed.funds : [];
  if (funds.length === 0) {
    return { trackedFundsTotal: 0, parsedFundsCount: 0, holders: [] };
  }

  // Only accept funds with real parsed SEC 13F-HR information table records
  const parsedFunds = funds.filter((fund: any) => {
    const holdings = Array.isArray(fund?.topHoldings)
      ? fund.topHoldings
      : Array.isArray(fund?.holdings)
        ? fund.holdings
        : [];
    if (holdings.length === 0) return false;
    if (fund?.holdings_status && fund.holdings_status !== 'parsed_13f_information_table') {
      return false;
    }
    const hasProvenance = Boolean(
      isOfficialSecUrl(fund?.holdingsSourceUrl) ||
      (fund?.holdingsAccession && isOfficialSecUrl(fund?.doc_url || fund?.docUrl)) ||
      (fund?.holdingsAccession && fund?.cik)
    );
    return hasProvenance;
  });

  if (parsedFunds.length === 0) {
    return { trackedFundsTotal: funds.length, parsedFundsCount: 0, holders: [] };
  }

  // Pass 1: collect known CUSIPs and names already tagged with this ticker
  const matchedCusips = new Set<string>();
  const matchedNormalizedNames = new Set<string>();

  if (companyNameHint) {
    const normHint = normalizeIssuerName(companyNameHint);
    if (normHint.length >= 3) matchedNormalizedNames.add(normHint);
  }

  // Also check SEC titleToTickerMap if cached/available (bounded non-fatal)
  let titleToTicker: Record<string, string> = {};
  try {
    titleToTicker = await getTitleToTickerMap();
    for (const [cleanTitle, mappedTicker] of Object.entries(titleToTicker)) {
      if (mappedTicker === sym) {
        const norm = normalizeIssuerName(cleanTitle);
        if (norm.length >= 3) matchedNormalizedNames.add(norm);
      }
    }
  } catch {
    // Non-fatal
  }

  for (const fund of parsedFunds) {
    const holdings = Array.isArray(fund?.topHoldings)
      ? fund.topHoldings
      : Array.isArray(fund?.holdings)
        ? fund.holdings
        : [];
    for (const h of holdings) {
      const hSym = String(h?.symbol || '').trim().toUpperCase();
      if (hSym === sym) {
        if (typeof h?.cusip === 'string' && h.cusip.trim()) {
          matchedCusips.add(h.cusip.trim().toUpperCase());
        }
        const normName = normalizeIssuerName(h?.name);
        if (normName.length >= 3) matchedNormalizedNames.add(normName);
      }
    }
  }

  // Pass 2: match every parsed fund holding this ticker by symbol, CUSIP, or normalized issuer name
  const holders: DossierInstitutionalHolder[] = [];
  for (const fund of parsedFunds) {
    const holdings = Array.isArray(fund?.topHoldings)
      ? fund.topHoldings
      : Array.isArray(fund?.holdings)
        ? fund.holdings
        : [];

    const matchingRows = holdings.filter((h: any) => {
      const hSym = String(h?.symbol || '').trim().toUpperCase();
      if (hSym) return hSym === sym;

      const hCusip = String(h?.cusip || '').trim().toUpperCase();
      if (hCusip && matchedCusips.has(hCusip)) return true;

      const normName = normalizeIssuerName(h?.name);
      if (!normName) return false;
      if (matchedNormalizedNames.has(normName)) return true;

      const mapped = titleToTicker[normalizeCompanyName(h?.name || '')];
      if (mapped && mapped === sym) return true;

      return false;
    });

    if (matchingRows.length === 0) continue;

    // Pick the primary (largest dollar value) equity row if multiple share classes appear
    matchingRows.sort((a: any, b: any) => {
      const valA = parseFiniteNum(a?.valueUsd) ?? (parseFiniteNum(a?.valueMillions) ?? 0) * 1e6;
      const valB = parseFiniteNum(b?.valueUsd) ?? (parseFiniteNum(b?.valueMillions) ?? 0) * 1e6;
      return valB - valA;
    });
    const best = matchingRows[0];

    const valueUsd =
      parseFiniteNum(best?.valueUsd) ??
      (parseFiniteNum(best?.valueMillions) !== null
        ? parseFiniteNum(best?.valueMillions)! * 1e6
        : parseFiniteNum(best?.value));

    const portfolioPercent = parseFiniteNum(best?.portfolioPercent);
    const changePercent = parseFiniteNum(best?.changePercent);
    const rawChangeType =
      typeof best?.changeType === 'string' && best.changeType.trim()
        ? best.changeType.trim()
        : null;

    // Prefer the direct SEC 13F-HR information table filing link over generic CIK browse URL
    const docUrl =
      sanitizeHttpUrl(fund.holdingsSourceUrl) ||
      sanitizeHttpUrl(fund.doc_url || fund.docUrl) ||
      (fund.cik ? `https://www.sec.gov/edgar/browse/?CIK=${encodeURIComponent(String(fund.cik))}` : null);

    if (!docUrl || !isOfficialSecUrl(docUrl)) continue;
    if (valueUsd === null && !best?.shares) continue;

    holders.push({
      fundName: String(fund.fundName || fund.fund_name || fund.manager || 'Institutional Manager').trim(),
      manager: String(fund.manager || '').trim(),
      cik: String(fund.cik || '').trim(),
      filingDate: String(fund.holdingsFiledOn || fund.filingDate || fund.filing_date || '').trim(),
      holdingsAsOf: fund.holdingsAsOf ? String(fund.holdingsAsOf).trim() : null,
      quarter: String(fund.quarter || '13F-HR').trim(),
      shares: best?.shares ?? null,
      valueUsd,
      portfolioPercent,
      changeType: rawChangeType,
      changePercent,
      docUrl,
    });
  }

  // Sort newest filing date first, then highest position value descending
  holders.sort((a, b) => {
    const dateDiff = parseDateMs(b.filingDate || b.holdingsAsOf) - parseDateMs(a.filingDate || a.holdingsAsOf);
    if (dateDiff !== 0) return dateDiff;
    return (b.valueUsd ?? 0) - (a.valueUsd ?? 0);
  });

  return {
    trackedFundsTotal: funds.length,
    parsedFundsCount: parsedFunds.length,
    holders,
  };
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function buildUiDossierPayload(options: {
  ticker: string;
  companyNameHint?: string;
  getSecFeed: () => Promise<any>;
}): Promise<DossierResponsePayload> {
  const sym = options.ticker.toUpperCase().trim();
  if (!isValidSymbolFormat(sym)) {
    throw new Error(`Invalid ticker format: ${sym}`);
  }

  const cached = dossierCache.get(sym);
  if (cached && Date.now() - cached.fetchedAt < DOSSIER_CACHE_TTL_MS) {
    return cached.payload;
  }

  const [secFeedResult, insiderResult, congressResult, secDiffResult, metricsResult] = await Promise.all([
    withTimeout(options.getSecFeed(), 6000, 'sec_13f')
      .then((feed) => ({ ok: true as const, feed }))
      .catch((err) => ({ ok: false as const, error: err?.message || '13F feed unavailable' })),

    withTimeout(fetchInsiderTrades({ ticker: sym, limit: 25 }), 10000, 'insider_form4')
      .then((res) => ({ ok: true as const, res }))
      .catch((err) => ({ ok: false as const, error: err?.message || 'Form 4 feed unavailable' })),

    withTimeout(fetchCongressTrades({ ticker: sym, limit: 25 }), 12000, 'congress_ptr')
      .then((res) => ({ ok: true as const, res }))
      .catch((err) => ({ ok: false as const, error: err?.message || 'Congress PTR feed unavailable' })),

    withTimeout(
      (async () => {
        try {
          return await buildFilingDiff(sym, '10-K', { compact: true });
        } catch {
          return await buildFilingDiff(sym, '10-Q', { compact: true });
        }
      })(),
      12000,
      'sec_diff'
    )
      .then((diff) => ({ ok: true as const, diff }))
      .catch((err) => ({ ok: false as const, error: err?.message || 'SEC diff unavailable' })),

    withTimeout(fetchRealDossierMetrics(sym), 8000, 'real_metrics')
      .catch((): DossierRealMetrics => ({
        marketCapUsd: null,
        marketCapFormatted: null,
        sharesOutstanding: null,
        sharesAsOf: null,
        quotePriceUsed: null,
        secRevenueFormatted: null,
        secRevenueAsOf: null,
        latestFiling: null,
      })),
  ]);

  // 1. Institutions (13F) — strict provenance: must have real parsed SEC 13F-HR records
  let institutions: DossierResponsePayload['institutions'];
  if (
    secFeedResult.ok &&
    secFeedResult.feed &&
    !secFeedResult.feed.unavailable &&
    secFeedResult.feed.status !== 'error'
  ) {
    const extracted = await extractInstitutionalHoldersForTicker(
      sym,
      secFeedResult.feed,
      options.companyNameHint
    );
    if (extracted.parsedFundsCount === 0) {
      institutions = {
        status: 'error',
        trackedFundsTotal: 0,
        holderCount: 0,
        holders: [],
        error: '13F institutional holdings feed unavailable.',
      };
    } else {
      institutions = {
        status: 'ok',
        trackedFundsTotal: extracted.trackedFundsTotal,
        holderCount: extracted.holders.length,
        holders: extracted.holders,
      };
    }
  } else {
    institutions = {
      status: 'error',
      trackedFundsTotal: 0,
      holderCount: 0,
      holders: [],
      error: '13F institutional holdings feed unavailable.',
    };
  }

  // 2. Insiders (Form 4) — only emit verified SEC EDGAR Form 4 filing records
  let insider: DossierResponsePayload['insider'];
  if (insiderResult.ok) {
    if (insiderResult.res.status === 200) {
      const rawTxs = Array.isArray(insiderResult.res.body?.transactions)
        ? insiderResult.res.body.transactions
        : [];
      const verifiedTxs = rawTxs.filter(
        (tx: any) =>
          tx &&
          typeof tx.insiderName === 'string' &&
          tx.insiderName.trim().length > 0 &&
          typeof tx.shares === 'number' &&
          Number.isFinite(tx.shares) &&
          tx.shares > 0 &&
          isOfficialSecUrl(tx.filingUrl)
      );
      insider = {
        status: 'ok',
        transactions: verifiedTxs,
      };
    } else if (insiderResult.res.status === 404) {
      // Ticker has no SEC EDGAR Form 4 directory entry -> genuinely no trades, not a source outage
      insider = {
        status: 'ok',
        transactions: [],
      };
    } else {
      insider = {
        status: 'error',
        transactions: [],
        error: 'SEC Form 4 insider feed unavailable.',
      };
    }
  } else {
    insider = {
      status: 'error',
      transactions: [],
      error: 'SEC Form 4 insider feed unavailable.',
    };
  }

  // 3. Congress (PTR disclosures) — only emit verified official House/Senate PTR records
  let congress: DossierResponsePayload['congress'];
  if (congressResult.ok && congressResult.res.status === 200) {
    const rawStatus = congressResult.res.body?.chamberStatus;
    const chamberStatus =
      rawStatus &&
      (rawStatus.house === 'available' || rawStatus.house === 'unavailable') &&
      (rawStatus.senate === 'available' || rawStatus.senate === 'unavailable')
        ? { house: rawStatus.house, senate: rawStatus.senate }
        : null;

    const rawTrades = Array.isArray(congressResult.res.body?.trades)
      ? congressResult.res.body.trades
      : [];
    const verifiedTrades = rawTrades.filter(
      (tr: any) =>
        tr &&
        typeof tr.person === 'string' &&
        tr.person.trim().length > 0 &&
        typeof tr.amountRange === 'string' &&
        tr.amountRange.trim().length > 0 &&
        isOfficialCongressUrl(tr.sourceUrl)
    );

    congress = {
      status: 'ok',
      chamberStatus,
      trades: verifiedTrades,
    };
  } else {
    const failedStatus = congressResult.ok ? congressResult.res.body?.chamberStatus : null;
    const chamberStatus =
      failedStatus &&
      (failedStatus.house === 'available' || failedStatus.house === 'unavailable') &&
      (failedStatus.senate === 'available' || failedStatus.senate === 'unavailable')
        ? { house: failedStatus.house, senate: failedStatus.senate }
        : null;

    congress = {
      status: 'error',
      chamberStatus,
      trades: [],
      error: 'Congressional disclosure feeds unavailable.',
    };
  }

  // 4. SEC Risk Diff (honest computed vs unchanged vs unavailable)
  let secDiff: DossierResponsePayload['secDiff'] = {
    diffStatus: 'unavailable',
    added: [],
    removed: [],
    changed: [],
    riskDelta: null,
  };

  if (secDiffResult.ok && secDiffResult.diff) {
    const d: any = secDiffResult.diff;
    const rfc = d.riskFactorChanges || {};
    const added = Array.isArray(rfc.added) ? rfc.added : [];
    const removed = Array.isArray(rfc.removed) ? rfc.removed : [];
    const changed = Array.isArray(rfc.changed) ? rfc.changed : [];
    const deltaAdded = typeof d.riskDelta?.added === 'number' ? d.riskDelta.added : added.length;
    const deltaRemoved = typeof d.riskDelta?.removed === 'number' ? d.riskDelta.removed : removed.length;
    const deltaChanged = typeof d.riskDelta?.changed === 'number' ? d.riskDelta.changed : changed.length;
    const hasAnyRiskChanges = added.length + removed.length + changed.length > 0 ||
      deltaAdded + deltaRemoved + deltaChanged > 0;

    let diffStatus: DossierSecDiffStatus = 'unavailable';
    if (d.riskFactorsStatus === 'no_material_changes_referenced_10K') {
      diffStatus = 'unchanged';
    } else if (hasAnyRiskChanges) {
      diffStatus = 'computed';
    } else if (d.riskFactorChanges && d.priorFiling) {
      // A real diff against a prior filing was actually computed and found zero changes
      diffStatus = 'unchanged';
    } else {
      diffStatus = 'unavailable';
    }

    secDiff = {
      diffStatus,
      filingType: d.currentFiling?.form || d.filingType,
      filedDate: d.currentFiling?.filedDate || d.filedDate,
      filingUrl: sanitizeHttpUrl(d.currentFiling?.url || d.filingUrl),
      priorFilingType: d.priorFiling?.form,
      priorFiledDate: d.priorFiling?.filedDate,
      riskFactorsStatus: d.riskFactorsStatus,
      riskDelta: d.riskDelta || null,
      added,
      removed,
      changed,
    };
  }

  const hasLiveQuote =
    typeof metricsResult.quotePriceUsed === 'number' &&
    Number.isFinite(metricsResult.quotePriceUsed) &&
    metricsResult.quotePriceUsed > 0;
  const hasSecIdentity = Boolean(
    metricsResult.hasSecCik ||
    metricsResult.latestFiling ||
    metricsResult.sharesOutstanding ||
    metricsResult.secRevenueFormatted
  );
  const hasFilingActivity =
    institutions.holders.length > 0 ||
    insider.transactions.length > 0 ||
    congress.trades.length > 0 ||
    secDiff.diffStatus !== 'unavailable';

  if (!hasLiveQuote && !hasSecIdentity && !hasFilingActivity) {
    return {
      status: 'unavailable',
      error: 'ticker_not_found',
      message: `No verified market quote or SEC filing identity found for ticker "${sym}".`,
      ticker: sym,
      asOf: new Date().toISOString(),
      metrics: metricsResult,
      institutions,
      insider,
      congress,
      secDiff,
    };
  }

  const payload: DossierResponsePayload = {
    status: 'ok',
    ticker: sym,
    asOf: new Date().toISOString(),
    metrics: metricsResult,
    institutions,
    insider,
    congress,
    secDiff,
  };

  // Cache only verified tickers where at least one live source succeeded
  if (institutions.status === 'ok' || insider.status === 'ok' || congress.status === 'ok') {
    dossierCache.set(sym, { fetchedAt: Date.now(), payload });
  }

  return payload;
}
