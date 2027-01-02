import fs from 'fs';
import path from 'path';
import { getTitleToTickerMap, normalizeCompanyName } from './secTickerLookup.js';

export const SEC_USER_AGENT = 'StockBloc/1.0 (https://stockbloc.ai.studio; contact@stockbloc.ai)';

export type SecFailureCategory =
  | 'rate_limited_429'
  | 'sec_forbidden_403'
  | 'timeout'
  | 'upstream_5xx'
  | 'network_error'
  | 'not_found_404'
  | 'no_13f_hr'
  | 'no_infotable_xml'
  | 'parse_zero_rows'
  | 'parse_zero_equity_rows'
  | 'invalid_payload';

export interface SecFetchConfig {
  /** Minimum delay between ANY two SEC EDGAR HTTP requests globally (ms). Default 220ms (~4.5 req/s, well under SEC 10 req/s fair-access limit). */
  minIntervalMs: number;
  /** Maximum attempts per HTTP request (1 initial + retries). Default 3. */
  maxAttempts: number;
  /** Base exponential backoff delay before jitter (ms). Default 600ms. */
  baseBackoffMs: number;
  /** Maximum backoff delay cap (ms). Default 8000ms. */
  maxBackoffMs: number;
  /** Maximum honored Retry-After delay (ms). Default 30000ms. */
  maxRetryAfterMs: number;
  /** Upper jitter fraction (0..1) applied to exponential backoff. Default 0.35. */
  jitterRatio: number;
  /** Per-attempt timeout for submissions/index JSON (ms). Default 15000ms. */
  metadataTimeoutMs: number;
  /** Per-attempt timeout for large 13F information table XML (ms). Default 45000ms. */
  xmlTimeoutMs: number;
  /** Clock provider (overridable in tests). */
  now: () => number;
  /** Sleep provider (overridable in tests). */
  sleep: (ms: number) => Promise<void>;
  /** Random [0, 1) provider for deterministic jitter tests. */
  random: () => number;
}

export const PROD_SEC_FETCH_CONFIG: Omit<SecFetchConfig, 'now' | 'sleep' | 'random'> = {
  minIntervalMs: 220,
  maxAttempts: 3,
  baseBackoffMs: 600,
  maxBackoffMs: 8000,
  maxRetryAfterMs: 30000,
  jitterRatio: 0.35,
  metadataTimeoutMs: 15000,
  xmlTimeoutMs: 45000,
};

const IS_VITEST = process.env.VITEST === 'true';

const DEFAULT_SEC_FETCH_CONFIG: SecFetchConfig = {
  ...PROD_SEC_FETCH_CONFIG,
  minIntervalMs: IS_VITEST ? 0 : PROD_SEC_FETCH_CONFIG.minIntervalMs,
  baseBackoffMs: IS_VITEST ? 2 : PROD_SEC_FETCH_CONFIG.baseBackoffMs,
  maxBackoffMs: IS_VITEST ? 20 : PROD_SEC_FETCH_CONFIG.maxBackoffMs,
  now: () => Date.now(),
  sleep: (ms: number) => new Promise((resolve) => setTimeout(resolve, ms)),
  random: () => Math.random(),
};

let activeConfig: SecFetchConfig = { ...DEFAULT_SEC_FETCH_CONFIG };

// Global serialized SEC pacing state — prevents retry storms across all 13 funds
let paceChain: Promise<void> = Promise.resolve();
let lastRequestStartMs = 0;
let globalRetryAfterUntilMs = 0;

export function configureSecFetchForTest(overrides: Partial<SecFetchConfig>): void {
  activeConfig = { ...DEFAULT_SEC_FETCH_CONFIG, ...overrides };
  paceChain = Promise.resolve();
  lastRequestStartMs = 0;
  globalRetryAfterUntilMs = 0;
}

export function resetSecFetchConfig(): void {
  activeConfig = { ...DEFAULT_SEC_FETCH_CONFIG };
  paceChain = Promise.resolve();
  lastRequestStartMs = 0;
  globalRetryAfterUntilMs = 0;
}

export function getSecFetchConfig(): Readonly<SecFetchConfig> {
  return activeConfig;
}

/**
 * Serializes every outbound SEC EDGAR request across the process so concurrent fund workers
 * stay strictly below SEC fair-access limits and honor any shared Retry-After barrier.
 */
async function acquireSecPaceSlot(): Promise<void> {
  const prev = paceChain;
  let release!: () => void;
  paceChain = new Promise<void>((resolve) => {
    release = resolve;
  });

  try {
    await prev;
  } catch {
    // ignore prior slot error
  }

  try {
    const now = activeConfig.now();
    const earliestNext = Math.max(
      lastRequestStartMs > 0 ? lastRequestStartMs + activeConfig.minIntervalMs : now,
      globalRetryAfterUntilMs
    );
    const waitMs = Math.max(0, earliestNext - now);
    if (waitMs > 0) {
      await activeConfig.sleep(waitMs);
    }
    lastRequestStartMs = activeConfig.now();
  } finally {
    release();
  }
}

export function parseRetryAfterMs(headerVal: string | null | undefined, nowMs: number, maxMs: number): number | null {
  if (!headerVal) return null;
  const trimmed = String(headerVal).trim();
  if (!trimmed) return null;

  // Delta-seconds format (e.g. "2" or "15")
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    const sec = parseFloat(trimmed);
    if (Number.isFinite(sec) && sec >= 0) {
      return Math.min(maxMs, Math.round(sec * 1000));
    }
  }

  // HTTP-date format (e.g. "Sat, 02 Jan 2027 19:05:00 GMT")
  const parsedDate = Date.parse(trimmed);
  if (Number.isFinite(parsedDate)) {
    const delta = Math.max(0, parsedDate - nowMs);
    return Math.min(maxMs, delta);
  }

  return null;
}

export function isTransientHttpStatus(status: number): boolean {
  return status === 408 || status === 429 || (status >= 500 && status <= 599);
}

export class SecFetchError extends Error {
  public readonly category: SecFailureCategory;
  public readonly httpStatus: number | null;
  public readonly attempts: number;
  public readonly retryable: boolean;

  constructor(
    message: string,
    opts: {
      category: SecFailureCategory;
      httpStatus?: number | null;
      attempts?: number;
      retryable?: boolean;
    }
  ) {
    super(message);
    this.name = 'SecFetchError';
    this.category = opts.category;
    this.httpStatus = opts.httpStatus ?? null;
    this.attempts = opts.attempts ?? 1;
    this.retryable = opts.retryable ?? false;
  }
}

export function classifySecFailure(err: any): { reason: string; category: SecFailureCategory; httpStatus: number | null; attempts: number } {
  if (err instanceof SecFetchError) {
    return {
      reason: err.message,
      category: err.category,
      httpStatus: err.httpStatus,
      attempts: err.attempts,
    };
  }
  const msg = String(err?.message || err || 'unknown_error');
  const lower = msg.toLowerCase();
  if (err?.name === 'TimeoutError' || err?.name === 'AbortError' || lower.includes('timeout') || lower.includes('aborted')) {
    return { reason: 'timeout', category: 'timeout', httpStatus: null, attempts: 1 };
  }
  const httpMatch = lower.match(/_http_(\d{3})/);
  const status = httpMatch ? parseInt(httpMatch[1], 10) : null;
  if (status === 429) return { reason: msg, category: 'rate_limited_429', httpStatus: 429, attempts: 1 };
  if (status === 403) return { reason: msg, category: 'sec_forbidden_403', httpStatus: 403, attempts: 1 };
  if (status === 404) return { reason: msg, category: 'not_found_404', httpStatus: 404, attempts: 1 };
  if (status && status >= 500) return { reason: msg, category: 'upstream_5xx', httpStatus: status, attempts: 1 };
  if (lower.includes('no_13f_hr')) return { reason: 'no_13f_hr', category: 'no_13f_hr', httpStatus: null, attempts: 1 };
  if (lower.includes('no_infotable_xml')) return { reason: 'no_infotable_xml', category: 'no_infotable_xml', httpStatus: null, attempts: 1 };
  if (lower.includes('parse_zero_rows')) return { reason: 'parse_zero_rows', category: 'parse_zero_rows', httpStatus: null, attempts: 1 };
  if (lower.includes('parse_zero_equity_rows')) return { reason: 'parse_zero_equity_rows', category: 'parse_zero_equity_rows', httpStatus: null, attempts: 1 };
  return { reason: msg, category: 'network_error', httpStatus: status, attempts: 1 };
}

function computeBackoffMs(attemptNumber: number, retryAfterMs: number | null): number {
  const exp = Math.min(
    activeConfig.maxBackoffMs,
    activeConfig.baseBackoffMs * Math.pow(2, Math.max(0, attemptNumber - 1))
  );
  const jitter = Math.round(exp * activeConfig.jitterRatio * activeConfig.random());
  const computed = Math.min(activeConfig.maxBackoffMs, exp + jitter);
  if (retryAfterMs !== null) {
    return Math.max(retryAfterMs, computed);
  }
  return computed;
}

/**
 * Bounded SEC EDGAR HTTP fetch respecting global pacing, per-attempt timeout,
 * Retry-After headers, exponential backoff with jitter, and transient-only retries.
 */
export async function secFetchWithRetry(
  url: string,
  opts: {
    stage: 'submissions' | 'index' | 'infotable';
    timeoutMs?: number;
    accept?: string;
  }
): Promise<Response> {
  const maxAttempts = Math.max(1, activeConfig.maxAttempts);
  const timeoutMs =
    opts.timeoutMs ??
    (opts.stage === 'infotable' ? activeConfig.xmlTimeoutMs : activeConfig.metadataTimeoutMs);

  let lastErr: SecFetchError | null = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    await acquireSecPaceSlot();

    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent': SEC_USER_AGENT,
          'Accept': opts.accept || 'application/json, application/xml, text/xml;q=0.9, */*;q=0.8',
          'Accept-Encoding': 'gzip, deflate',
        },
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (res.ok) {
        return res;
      }

      const status = typeof res.status === 'number' ? res.status : 500;
      const retryAfterRaw =
        res.headers && typeof res.headers.get === 'function' ? res.headers.get('retry-after') : null;
      const retryAfterMs = parseRetryAfterMs(retryAfterRaw, activeConfig.now(), activeConfig.maxRetryAfterMs);

      const category: SecFailureCategory =
        status === 429
          ? 'rate_limited_429'
          : status === 403
          ? 'sec_forbidden_403'
          : status === 404
          ? 'not_found_404'
          : status >= 500
          ? 'upstream_5xx'
          : 'invalid_payload';

      const transient = isTransientHttpStatus(status);
      lastErr = new SecFetchError(`${opts.stage}_http_${status}`, {
        category,
        httpStatus: status,
        attempts: attempt,
        retryable: transient,
      });

      // Share Retry-After globally so sibling workers pause instead of creating a retry storm
      if (transient && retryAfterMs !== null && retryAfterMs > 0) {
        const until = activeConfig.now() + retryAfterMs;
        if (until > globalRetryAfterUntilMs) {
          globalRetryAfterUntilMs = until;
        }
      }

      // Never retry non-transient errors (e.g., 403, 404, 400)
      if (!transient || attempt >= maxAttempts) {
        throw lastErr;
      }

      const delayMs = computeBackoffMs(attempt, retryAfterMs);
      if (delayMs > 0) {
        await activeConfig.sleep(delayMs);
      }
    } catch (err: any) {
      if (err instanceof SecFetchError) {
        throw err;
      }

      const isTimeout =
        err?.name === 'TimeoutError' ||
        err?.name === 'AbortError' ||
        String(err?.message || '').toLowerCase().includes('timeout') ||
        String(err?.message || '').toLowerCase().includes('aborted');

      lastErr = new SecFetchError(isTimeout ? 'timeout' : String(err?.message || 'network_error'), {
        category: isTimeout ? 'timeout' : 'network_error',
        httpStatus: null,
        attempts: attempt,
        retryable: true,
      });

      if (attempt >= maxAttempts) {
        throw lastErr;
      }

      const delayMs = computeBackoffMs(attempt, null);
      if (delayMs > 0) {
        await activeConfig.sleep(delayMs);
      }
    }
  }

  throw (
    lastErr ||
    new SecFetchError(`${opts.stage}_failed`, {
      category: 'network_error',
      attempts: maxAttempts,
      retryable: false,
    })
  );
}

function round2(num: number): number {
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

function formatShares(num: number): string {
  if (num >= 1e9) return (num / 1e9).toFixed(1) + 'B';
  if (num >= 1e6) return (num / 1e6).toFixed(1) + 'M';
  if (num >= 1e3) return (num / 1e3).toFixed(1) + 'K';
  return num.toFixed(1);
}

function decodeEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

export function normalizeIsoDateOrNull(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  return trimmed;
}

export interface Latest13FResult {
  accession: string;
  filedOn: string | null;
  periodEnd: string | null;
  filings: any[];
}

function extract13FFromBatch(batch: any): { accession: string; filedOn: string | null; periodEnd: string | null } | null {
  if (!batch || !Array.isArray(batch.form)) return null;
  const forms = batch.form;
  const accessions = batch.accessionNumber || [];
  const filingDates = batch.filingDate || [];
  const reportDates = batch.reportDate || [];

  for (let i = 0; i < forms.length; i++) {
    if (forms[i] === '13F-HR') {
      const accession = typeof accessions[i] === 'string' ? accessions[i].trim() : '';
      if (!accession) continue;
      return {
        accession,
        filedOn: normalizeIsoDateOrNull(filingDates[i]),
        periodEnd: normalizeIsoDateOrNull(reportDates[i]),
      };
    }
  }
  return null;
}

export async function getLatest13F(cik: string): Promise<Latest13FResult | null> {
  const paddedCik = String(cik).replace(/\D/g, '').padStart(10, '0');
  const url = `https://data.sec.gov/submissions/CIK${paddedCik}.json`;
  const res = await secFetchWithRetry(url, {
    stage: 'submissions',
    accept: 'application/json',
  });
  const json: any = await res.json();
  const recent = json?.filings?.recent;
  if (!recent || !Array.isArray(recent.form)) {
    return null;
  }

  let match = extract13FFromBatch(recent);

  // For prolific filers (e.g., Berkshire, Point72, Citadel) where >1000 recent filings may push
  // 13F-HR into the historical submissions archive array, check up to 2 archive files.
  if (!match && Array.isArray(json?.filings?.files) && json.filings.files.length > 0) {
    const archiveFiles = json.filings.files.slice(0, 2);
    for (const fileMeta of archiveFiles) {
      const fileName = typeof fileMeta?.name === 'string' ? fileMeta.name.trim() : '';
      if (!fileName || !/^CIK\d+-submissions-\d+\.json$/i.test(fileName)) continue;
      try {
        const archRes = await secFetchWithRetry(`https://data.sec.gov/submissions/${fileName}`, {
          stage: 'submissions',
          accept: 'application/json',
        });
        const archJson = await archRes.json();
        match = extract13FFromBatch(archJson);
        if (match) break;
      } catch {
        // Non-fatal archive lookup failure; stop archive fallback cleanly
        break;
      }
    }
  }

  if (!match) {
    return null;
  }

  // Build the latest 8 filings of any form to keep user experience intact
  const forms = recent.form;
  const accessions = recent.accessionNumber || [];
  const filingDates = recent.filingDate || [];
  const filings: any[] = [];
  const count = Math.min(forms.length, 8);
  const cikInt = parseInt(paddedCik, 10).toString();
  for (let j = 0; j < count; j++) {
    const formType = forms[j];
    const fDate = normalizeIsoDateOrNull(filingDates[j]);
    const acc = accessions[j] ? String(accessions[j]).replace(/-/g, '') : '';
    const doc = recent.primaryDocument?.[j] || '';
    const desc =
      (recent.primaryDocDescription && recent.primaryDocDescription[j]) ||
      `SEC Form ${formType} Submission`;
    const docUrl =
      acc && doc
        ? `https://www.sec.gov/Archives/edgar/data/${cikInt}/${acc}/${doc}`
        : `https://www.sec.gov/edgar/browse/?CIK=${paddedCik}`;

    filings.push({
      form_type: formType,
      filing_date: fDate,
      description: desc,
      doc_url: docUrl,
    });
  }

  return {
    accession: match.accession,
    filedOn: match.filedOn,
    periodEnd: match.periodEnd,
    filings,
  };
}

export async function fetchInfoTable(cik: string, accession: string): Promise<{ url: string; xml: string }> {
  const cleanAccession = accession.replace(/-/g, '');
  const cikInt = parseInt(cik, 10);
  const indexUrl = `https://www.sec.gov/Archives/edgar/data/${cikInt}/${cleanAccession}/index.json`;

  const indexRes = await secFetchWithRetry(indexUrl, {
    stage: 'index',
    accept: 'application/json',
  });
  const indexJson: any = await indexRes.json();
  const items = indexJson?.directory?.item || [];

  // Filter items that end in .xml and are not primary_doc.xml or SEC XBRL summary files
  const xmlItems = items.filter((item: any) => {
    const name = String(item?.name || '').toLowerCase();
    if (!name.endsWith('.xml')) return false;
    if (name === 'primary_doc.xml' || name === 'filingsummary.xml') return false;
    return true;
  });

  // Prefer name matching /infotable/i, then matching /form13f/i, then largest remaining xml
  // (e.g., Berkshire Hathaway's numeric XML filename like 60471.xml).
  xmlItems.sort((a: any, b: any) => {
    const nameA = String(a?.name || '').toLowerCase();
    const nameB = String(b?.name || '').toLowerCase();
    const isInfotableA = /infotable/.test(nameA);
    const isInfotableB = /infotable/.test(nameB);
    if (isInfotableA && !isInfotableB) return -1;
    if (!isInfotableA && isInfotableB) return 1;

    const isForm13fA = /form13f/.test(nameA);
    const isForm13fB = /form13f/.test(nameB);
    if (isForm13fA && !isForm13fB) return -1;
    if (!isForm13fA && isForm13fB) return 1;

    const sizeA = parseInt(a?.size, 10) || 0;
    const sizeB = parseInt(b?.size, 10) || 0;
    return sizeB - sizeA;
  });

  if (xmlItems.length === 0) {
    throw new SecFetchError('no_infotable_xml', {
      category: 'no_infotable_xml',
      retryable: false,
    });
  }

  // Try up to top 3 candidate XML files so a stray non-infotable XML cannot mask the real table
  const candidates = xmlItems.slice(0, 3);
  let lastCandidateUrl = '';
  let lastCandidateXml = '';

  for (const candidate of candidates) {
    const xmlFilename = String(candidate.name);
    const xmlUrl = `https://www.sec.gov/Archives/edgar/data/${cikInt}/${cleanAccession}/${xmlFilename}`;
    const xmlRes = await secFetchWithRetry(xmlUrl, {
      stage: 'infotable',
      accept: 'application/xml, text/xml;q=0.9, */*;q=0.8',
    });
    const xmlText = await xmlRes.text();
    lastCandidateUrl = xmlUrl;
    lastCandidateXml = xmlText;
    if (/<(?:\w+:)?infoTable(?:\s[^>]*)?>/i.test(xmlText)) {
      console.log('[13F] Chosen XML filename:', xmlFilename);
      return { url: xmlUrl, xml: xmlText };
    }
  }

  return { url: lastCandidateUrl, xml: lastCandidateXml };
}

export interface ParsedInfoTableItem {
  cusip: string;
  nameOfIssuer: string;
  value: number;
  shrs: number;
}

export function parseInfoTable(xml: string): { items: ParsedInfoTableItem[]; totalValueUsd: number } {
  const rowRegex = /<(?:\w+:)?infoTable(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?infoTable>/gi;
  let match: RegExpExecArray | null;
  const agg: Record<string, { nameOfIssuer: string; value: number; shrs: number }> = {};
  let totalValueUsd = 0;

  function getTagValue(rowXml: string, tagName: string): string {
    const m = rowXml.match(
      new RegExp(
        '<(?:\\w+:)?' + tagName + '(?:\\s[^>]*)?>\\s*([^<]*?)\\s*</(?:\\w+:)?' + tagName + '>',
        'i'
      )
    );
    return m ? m[1].trim() : '';
  }

  let rowCount = 0;
  while ((match = rowRegex.exec(xml)) !== null) {
    rowCount++;
    const row = match[1];
    const putCall = getTagValue(row, 'putCall');
    if (putCall) {
      continue; // Skip option rows
    }
    const rawCusip = getTagValue(row, 'cusip').toUpperCase();
    const rawIssuer = decodeEntities(getTagValue(row, 'nameOfIssuer'));
    const rawVal = parseFloat(getTagValue(row, 'value').replace(/,/g, '')) || 0;
    const rawShrs = parseFloat(getTagValue(row, 'sshPrnamt').replace(/,/g, '')) || 0;

    if (!rawCusip) continue;

    if (!agg[rawCusip]) {
      agg[rawCusip] = {
        nameOfIssuer: rawIssuer,
        value: 0,
        shrs: 0,
      };
    }
    agg[rawCusip].value += rawVal;
    agg[rawCusip].shrs += rawShrs;
    totalValueUsd += rawVal;
  }

  if (rowCount === 0) {
    throw new SecFetchError('parse_zero_rows', {
      category: 'parse_zero_rows',
      retryable: false,
    });
  }

  const items: ParsedInfoTableItem[] = Object.keys(agg)
    .map((cusip) => ({
      cusip,
      nameOfIssuer: agg[cusip].nameOfIssuer,
      value: agg[cusip].value,
      shrs: agg[cusip].shrs,
    }))
    .sort((a, b) => b.value - a.value);

  return { items, totalValueUsd };
}

// In-process write serializer to avoid LOST WRITES under high concurrency
let cacheMutexPromise: Promise<void> = Promise.resolve();

async function serializeCacheWrite(fn: () => Promise<void>): Promise<void> {
  const current = cacheMutexPromise;
  cacheMutexPromise = (async () => {
    try {
      await current;
    } catch {}
    await fn();
  })();
  return cacheMutexPromise;
}

export async function writeCacheAtomic(key: string, value: any) {
  const dataDir = process.env.SB_DATA_DIR || path.join(process.cwd(), 'server', 'data');
  const cachePath = path.join(dataDir, 'sec_13f_holdings_cache.json');
  const tmpPath = `${cachePath}.${process.pid}.${Date.now()}.tmp`;
  await serializeCacheWrite(async () => {
    try {
      if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
      }
      let cacheData: Record<string, any> = {};
      if (fs.existsSync(cachePath)) {
        try {
          cacheData = JSON.parse(fs.readFileSync(cachePath, 'utf-8'));
        } catch {
          // ignore bad file
        }
      }
      cacheData[key] = value;
      fs.writeFileSync(tmpPath, JSON.stringify(cacheData, null, 2), 'utf-8');
      fs.renameSync(tmpPath, cachePath);
    } catch (e) {
      console.error('[13F] Cache write atomic error:', e);
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch {}
    }
  });
}

export async function deleteCacheKeyAtomic(key: string) {
  const dataDir = process.env.SB_DATA_DIR || path.join(process.cwd(), 'server', 'data');
  const cachePath = path.join(dataDir, 'sec_13f_holdings_cache.json');
  const tmpPath = `${cachePath}.${process.pid}.${Date.now()}.tmp`;
  await serializeCacheWrite(async () => {
    try {
      if (fs.existsSync(cachePath)) {
        let cacheData: Record<string, any> = {};
        try {
          cacheData = JSON.parse(fs.readFileSync(cachePath, 'utf-8'));
        } catch {
          // ignore bad file
        }
        if (cacheData[key]) {
          delete cacheData[key];
          fs.writeFileSync(tmpPath, JSON.stringify(cacheData, null, 2), 'utf-8');
          fs.renameSync(tmpPath, cachePath);
        }
      }
    } catch (e) {
      console.error('[13F] Cache delete atomic error:', e);
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch {}
    }
  });
}

let isScrubbed = false;
export function scrubCacheAndPersistedFile() {
  if (isScrubbed) return;
  isScrubbed = true;

  const dataDir = process.env.SB_DATA_DIR || path.join(process.cwd(), 'server', 'data');
  const cachePath = path.join(dataDir, 'sec_13f_holdings_cache.json');

  // 1. Scrub holdings cache: ignore and delete any entry where ok !== true or topHoldings is empty
  if (fs.existsSync(cachePath)) {
    try {
      const cacheData = JSON.parse(fs.readFileSync(cachePath, 'utf-8'));
      let modified = false;
      for (const key of Object.keys(cacheData)) {
        const entry = cacheData[key];
        if (
          !entry ||
          entry.ok !== true ||
          !Array.isArray(entry.topHoldings) ||
          entry.topHoldings.length === 0
        ) {
          delete cacheData[key];
          modified = true;
        }
      }
      if (modified) {
        if (!fs.existsSync(dataDir)) {
          fs.mkdirSync(dataDir, { recursive: true });
        }
        const tmpPath = `${cachePath}.tmp`;
        fs.writeFileSync(tmpPath, JSON.stringify(cacheData, null, 2), 'utf-8');
        fs.renameSync(tmpPath, cachePath);
        console.log('[13F] Holdings cache file scrubbed successfully.');
      }
    } catch (e) {
      console.warn('[13F] Cache scrub warning:', e);
    }
  }

  // 2. Clear empty holdings fields in server/data/sec_intel_data.json
  const secIntelPath = path.join(dataDir, 'sec_intel_data.json');
  if (fs.existsSync(secIntelPath)) {
    try {
      const data = JSON.parse(fs.readFileSync(secIntelPath, 'utf-8'));
      let modified = false;
      if (data && Array.isArray(data.funds)) {
        for (const f of data.funds) {
          if (f.holdingsAccession && (!Array.isArray(f.topHoldings) || f.topHoldings.length === 0)) {
            delete f.holdingsAccession;
            delete f.holdingsFiledOn;
            delete f.holdingsAsOf;
            delete f.holdingsSourceUrl;
            delete f.totalValueUsd;
            f.holdings_status = 'metadata_only';
            f.topHoldings = [];
            modified = true;
          }
        }
      }
      if (modified) {
        const tmpPath = `${secIntelPath}.tmp`;
        fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
        fs.renameSync(tmpPath, secIntelPath);
        console.log('[13F] sec_intel_data.json empty funds cleared for refetch.');
      }
    } catch (e) {
      console.warn('[13F] sec_intel_data.json scrub warning:', e);
    }
  }
}

export async function getHoldings(cik: string, fundId?: string): Promise<any> {
  const fId = fundId || cik;
  const attemptedAt = new Date(activeConfig.now()).toISOString();
  try {
    scrubCacheAndPersistedFile();

    const latest = await getLatest13F(cik);
    if (!latest) {
      return {
        ok: false,
        reason: 'no_13f_hr',
        reasonCategory: 'no_13f_hr' as SecFailureCategory,
        httpStatus: null,
        attempts: 1,
        attemptedAt,
      };
    }

    const dataDir = process.env.SB_DATA_DIR || path.join(process.cwd(), 'server', 'data');
    const cachePath = path.join(dataDir, 'sec_13f_holdings_cache.json');

    let cacheData: Record<string, any> = {};
    if (fs.existsSync(cachePath)) {
      try {
        cacheData = JSON.parse(fs.readFileSync(cachePath, 'utf-8'));
      } catch {
        // ignore bad cache file
      }
    }

    const paddedCik = String(cik).replace(/\D/g, '').padStart(10, '0');
    const cacheKey = `${paddedCik}:${latest.accession}`;

    if (cacheData[cacheKey]) {
      const entry = cacheData[cacheKey];
      if (entry && entry.ok === true && Array.isArray(entry.topHoldings) && entry.topHoldings.length > 0) {
        return {
          ...entry,
          holdingsFiledOn: normalizeIsoDateOrNull(entry.holdingsFiledOn) ?? latest.filedOn,
          holdingsAsOf: normalizeIsoDateOrNull(entry.holdingsAsOf) ?? latest.periodEnd,
          attemptedAt,
        };
      } else {
        await deleteCacheKeyAtomic(cacheKey);
      }
    }

    const infoTable = await fetchInfoTable(cik, latest.accession);
    const parsed = parseInfoTable(infoTable.xml);

    if (!parsed || parsed.items.length === 0) {
      console.warn('[13F]', fId, cik, 'parse_zero_equity_rows');
      return {
        ok: false,
        reason: 'parse_zero_equity_rows',
        reasonCategory: 'parse_zero_equity_rows' as SecFailureCategory,
        httpStatus: null,
        attempts: 1,
        attemptedAt,
      };
    }

    let titleToTicker: Record<string, string> = {};
    try {
      titleToTicker = await getTitleToTickerMap();
    } catch (lookupErr) {
      console.warn('[13F] Ticker map unavailable during holdings parse (continuing with CUSIP/name):', lookupErr);
    }

    const topHoldings = parsed.items.slice(0, 10).map((item) => {
      const normName = normalizeCompanyName(item.nameOfIssuer);
      const symbol = titleToTicker[normName] || null;
      return {
        symbol,
        name: item.nameOfIssuer,
        cusip: item.cusip,
        shares: formatShares(item.shrs),
        valueUsd: item.value,
        portfolioPercent: parsed.totalValueUsd > 0 ? round2((item.value / parsed.totalValueUsd) * 100) : 0,
      };
    });

    const result = {
      ok: true,
      holdingsAccession: latest.accession,
      holdingsFiledOn: latest.filedOn,
      holdingsAsOf: latest.periodEnd,
      holdingsSourceUrl: infoTable.url,
      totalValueUsd: parsed.totalValueUsd,
      topHoldings,
      filings: latest.filings,
      attemptedAt,
    };

    try {
      await writeCacheAtomic(cacheKey, result);
    } catch {
      // ignore cache write errors
    }

    return result;
  } catch (err: any) {
    const info = classifySecFailure(err);
    console.warn('[13F]', fId, cik, info.category, info.reason, `attempts=${info.attempts}`);
    return {
      ok: false,
      reason: info.reason,
      reasonCategory: info.category,
      httpStatus: info.httpStatus,
      attempts: info.attempts,
      attemptedAt,
    };
  }
}

export async function runWithLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = [];
  const executing: Promise<any>[] = [];
  for (const item of items) {
    const p = fn(item).then((res) => {
      const idx = executing.indexOf(p);
      if (idx >= 0) executing.splice(idx, 1);
      return res;
    });
    results.push(p as any);
    executing.push(p);
    if (executing.length >= limit) {
      await Promise.race(executing);
    }
  }
  return Promise.all(results);
}

// Run scrubbing once on startup
try {
  scrubCacheAndPersistedFile();
} catch (e) {
  console.warn('[13F] Module load scrub warning:', e);
}
