import { fetchInsiderTrades } from './insiderTradesService.js';
import { fetchCongressTrades } from './congressTradesService.js';
import { buildFilingDiff } from './secFilingDiff.js';
import { getTitleToTickerMap, normalizeCompanyName } from './secTickerLookup.js';
import { isValidSymbolFormat } from './x402InputValidation.js';

export type DossierSecDiffStatus = 'computed' | 'unchanged' | 'unavailable';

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

export interface DossierResponsePayload {
  status: 'ok';
  ticker: string;
  asOf: string;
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

export async function extractInstitutionalHoldersForTicker(
  ticker: string,
  secFeed: any,
  companyNameHint?: string
): Promise<{ trackedFundsTotal: number; holders: DossierInstitutionalHolder[] }> {
  const sym = ticker.toUpperCase().trim();
  const funds = Array.isArray(secFeed?.funds) ? secFeed.funds : [];
  if (funds.length === 0) {
    return { trackedFundsTotal: 0, holders: [] };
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

  for (const fund of funds) {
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

  // Pass 2: match every fund holding this ticker by symbol, CUSIP, or normalized issuer name
  const holders: DossierInstitutionalHolder[] = [];
  for (const fund of funds) {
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

    holders.push({
      fundName: String(fund.fundName || fund.fund_name || fund.manager || 'Institutional Manager').trim(),
      manager: String(fund.manager || '').trim(),
      cik: String(fund.cik || '').trim(),
      filingDate: String(fund.filingDate || fund.filing_date || '').trim(),
      holdingsAsOf: fund.holdingsAsOf ? String(fund.holdingsAsOf).trim() : null,
      quarter: String(fund.quarter || '13F-HR').trim(),
      shares: best?.shares ?? null,
      valueUsd,
      portfolioPercent,
      changeType: rawChangeType,
      changePercent,
      docUrl: sanitizeHttpUrl(fund.doc_url || fund.docUrl) ||
        (fund.cik ? `https://www.sec.gov/edgar/browse/?CIK=${encodeURIComponent(String(fund.cik))}` : null),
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

  const [secFeedResult, insiderResult, congressResult, secDiffResult] = await Promise.all([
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
  ]);

  // 1. Institutions (13F)
  let institutions: DossierResponsePayload['institutions'];
  if (secFeedResult.ok && secFeedResult.feed && !secFeedResult.feed.unavailable) {
    const extracted = await extractInstitutionalHoldersForTicker(
      sym,
      secFeedResult.feed,
      options.companyNameHint
    );
    institutions = {
      status: 'ok',
      trackedFundsTotal: extracted.trackedFundsTotal,
      holderCount: extracted.holders.length,
      holders: extracted.holders,
    };
  } else {
    institutions = {
      status: 'error',
      trackedFundsTotal: 0,
      holderCount: 0,
      holders: [],
      error: '13F institutional holdings feed unavailable.',
    };
  }

  // 2. Insiders (Form 4)
  let insider: DossierResponsePayload['insider'];
  if (insiderResult.ok) {
    if (insiderResult.res.status === 200) {
      insider = {
        status: 'ok',
        transactions: Array.isArray(insiderResult.res.body?.transactions)
          ? insiderResult.res.body.transactions
          : [],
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

  // 3. Congress (PTR disclosures)
  let congress: DossierResponsePayload['congress'];
  if (congressResult.ok && congressResult.res.status === 200) {
    const rawStatus = congressResult.res.body?.chamberStatus;
    const chamberStatus =
      rawStatus &&
      (rawStatus.house === 'available' || rawStatus.house === 'unavailable') &&
      (rawStatus.senate === 'available' || rawStatus.senate === 'unavailable')
        ? { house: rawStatus.house, senate: rawStatus.senate }
        : null;

    congress = {
      status: 'ok',
      chamberStatus,
      trades: Array.isArray(congressResult.res.body?.trades)
        ? congressResult.res.body.trades
        : [],
    };
  } else {
    congress = {
      status: 'error',
      chamberStatus: null,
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

  const payload: DossierResponsePayload = {
    status: 'ok',
    ticker: sym,
    asOf: new Date().toISOString(),
    institutions,
    insider,
    congress,
    secDiff,
  };

  // Cache only if at least one live source succeeded
  if (institutions.status === 'ok' || insider.status === 'ok' || congress.status === 'ok') {
    dossierCache.set(sym, { fetchedAt: Date.now(), payload });
  }

  return payload;
}
