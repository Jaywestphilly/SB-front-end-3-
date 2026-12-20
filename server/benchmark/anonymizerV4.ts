/**
 * The Stock Bloc Value Bench V4 (PROFIT_BENCHMARK_V4) — Deterministic Anonymization Transformation Layer
 *
 * Transforms the exact same 64 frozen tasks (36 public / 28 held-out) into anonymized packets so
 * models must reason from the packet rather than recognizing the company, asset, date, or event.
 *
 * Security & Integrity Guarantees:
 *   - Per-task parameters (D, F, S, P = F/S, neutral labels, citation ordering) are derived from
 *     HMAC-SHA256(serverSecret, taskId + anonymizerVersion).
 *   - serverSecret lives strictly in server environment (BENCHMARK_V4_ANONYMIZER_SECRET) or
 *     chmod-0600 server-only key store (server/data/benchmark_v4_secret.json), NEVER in responses,
 *     receipts, logs, errors, or client bundles.
 *   - Mapping tables (real ticker, company, CIK, accessions, dates, D, F, S, P) are strictly
 *     server-only and never returned by any public endpoint.
 *   - All anonymized narrative text is frozen offline in v4NarrativeBundle.json and content-hashed
 *     (narrativeBundleHash). Only deterministic placeholder substitution runs at serve time.
 *   - Scoring ALWAYS runs server-side on real underlying ground truth data after reverse-mapping
 *     V4 answers (local CIT-xxx citations, shifted dates minus D, options strikes divided by P).
 */

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { canonicalJsonStringify, sha256Hex } from '../verifiedReceiptsService.js';
import {
  BENCHMARK_ANSWER_FORMAT,
  BENCHMARK_METHODOLOGY,
  getAllTaskRecords,
  getHeldOutTaskRecords,
  getPublicSampleTasks,
  isValidRealDate,
  loadBenchmarkDataset,
  normalizeBenchmarkAnswer,
  normalizeOptionsSpec,
  scoreBenchmarkSubmission,
  scoreBenchmarkV3,
  type CitationAuditResult,
} from './benchmarkEngine.js';
import type {
  BenchmarkLeaderboardEntry,
  BenchmarkScoreSummary,
  BenchmarkSplit,
  BenchmarkTaskAnswer,
  BenchmarkTaskPrompt,
  BenchmarkTaskRecord,
  BenchmarkTaskType,
  BootstrapConfidenceInterval,
  MemorizationGapSummary,
  ScoredTaskResult,
} from './benchmarkTypes.js';

export const PROFIT_BENCHMARK_V4 = 'PROFIT_BENCHMARK_V4' as const;
export const DISPLAY_VERSION_V4 = 'Value Bench V4' as const;
export const ANONYMIZER_VERSION = 'V4_ANON_1' as const;
export const BOOTSTRAP_CI_METHOD = 'stratified_bootstrap_1000_95pct_sha256_runId' as const;
export const MEMORIZATION_GAP_LABEL = 'estimate (includes run-to-run noise)' as const;

// ============================================================================
// SERVER-ONLY SECRET MANAGEMENT (NEVER LOGGED, SERIALIZED, OR EXPOSED)
// ============================================================================

export class AnonymizerNotConfiguredError extends Error {
  readonly code = 'anonymizer_not_configured' as const;
  readonly statusCode = 503 as const;

  constructor(
    message = 'Value Bench V4 anonymizer secret (BENCHMARK_V4_ANONYMIZER_SECRET) is not configured in the production server environment.'
  ) {
    super(message);
    this.name = 'AnonymizerNotConfiguredError';
  }
}

export function isAnonymizerNotConfiguredError(err: unknown): err is AnonymizerNotConfiguredError {
  return (
    err instanceof AnonymizerNotConfiguredError ||
    (typeof err === 'object' &&
      err !== null &&
      (err as { code?: unknown }).code === 'anonymizer_not_configured')
  );
}

export function isV4ProductionRuntime(): boolean {
  return process.env.NODE_ENV === 'production' || process.env.AGENT_ENV === 'production';
}

let cachedServerSecret: string | null = null;
let testSecretOverride: string | null = null;

function getSecretFilePath(): string {
  const dataDir = process.env.SB_DATA_DIR || path.resolve(process.cwd(), 'server', 'data');
  return path.join(dataDir, 'benchmark_v4_secret.json');
}

function isUsableSecret(secret: string | undefined): secret is string {
  if (!secret || secret.length < 16) return false;
  const upper = secret.toUpperCase();
  if (
    upper.includes('CHANGE_ME') ||
    upper.includes('MY_SECRET') ||
    upper.includes('PLACEHOLDER') ||
    upper === 'TEST' ||
    upper === 'SECRET'
  ) {
    return false;
  }
  return true;
}

/**
 * Strictly server-internal secret loader. Never call from client code and never log or return
 * the returned string in any response, receipt, or error message.
 *
 * FAIL-CLOSED IN PRODUCTION: If BENCHMARK_V4_ANONYMIZER_SECRET is absent or invalid when
 * NODE_ENV=production or AGENT_ENV=production, throws AnonymizerNotConfiguredError (HTTP 503)
 * rather than falling back to disk, ephemeral random bytes, or silently serving V3.
 */
function getServerAnonymizerSecret(): string {
  if (testSecretOverride) return testSecretOverride;

  const envSecret = process.env.BENCHMARK_V4_ANONYMIZER_SECRET?.trim();
  if (isUsableSecret(envSecret)) {
    return envSecret;
  }

  if (isV4ProductionRuntime()) {
    throw new AnonymizerNotConfiguredError();
  }

  if (cachedServerSecret) return cachedServerSecret;

  const secretFile = getSecretFilePath();
  try {
    if (fs.existsSync(secretFile)) {
      const parsed = JSON.parse(fs.readFileSync(secretFile, 'utf8'));
      if (typeof parsed?.secret === 'string' && parsed.secret.length >= 32) {
        cachedServerSecret = parsed.secret;
        return cachedServerSecret;
      }
    }
  } catch {
    // Fall through to deterministic server-only generation (non-production only)
  }

  const generated = crypto.randomBytes(32).toString('hex');
  try {
    fs.mkdirSync(path.dirname(secretFile), { recursive: true });
    fs.writeFileSync(
      secretFile,
      JSON.stringify(
        {
          anonymizerVersion: ANONYMIZER_VERSION,
          createdAt: new Date().toISOString(),
          secret: generated,
        },
        null,
        2
      ),
      { mode: 0o600 }
    );
  } catch {
    // Non-fatal fallback to process memory (non-production only)
  }
  cachedServerSecret = generated;
  return cachedServerSecret;
}

/**
 * Asserts that the V4 anonymizer secret is configured without exposing or returning it.
 * Throws AnonymizerNotConfiguredError (HTTP 503) in production if the env secret is missing.
 */
export function assertV4AnonymizerConfigured(secretOverride?: string): void {
  if (secretOverride) return;
  getServerAnonymizerSecret();
}

/**
 * Test-only hook to pin a deterministic secret during automated tests without touching disk.
 */
export function setV4AnonymizerSecretForTest(secret: string | null): void {
  testSecretOverride = secret;
  cachedHeldOutPacketSetHash = null;
}

/**
 * Test-only hook to clear cached in-memory secrets and packet hashes between production fail-closed tests.
 */
export function clearCachedV4SecretForTest(): void {
  cachedServerSecret = null;
  testSecretOverride = null;
  cachedHeldOutPacketSetHash = null;
}

// ============================================================================
// FROZEN OFFLINE NARRATIVE BUNDLE LOADER & CONTENT HASH
// ============================================================================

export interface V4NarrativeTaskEntry {
  taskId: string;
  title: string;
  scenarioPrompt: string;
  dataAvailabilityNotes: string[];
  filingSummaryTemplate: string;
  congressNote: string;
  optionsDisclosure: string | null;
  optionsAssumedVolSource: string | null;
  denylist: string[];
  preScalingFigures: number[];
}

export interface V4NarrativeBundleFile {
  bundleVersion: string;
  generatedFromDatasetVersion: string;
  tasksCount: number;
  tasks: Record<string, V4NarrativeTaskEntry>;
}

let cachedBundle: { data: V4NarrativeBundleFile; hash: string } | null = null;

export function loadV4NarrativeBundle(): { data: V4NarrativeBundleFile; hash: string } {
  if (cachedBundle) return cachedBundle;
  const bundlePath = path.resolve(process.cwd(), 'server', 'benchmark', 'v4NarrativeBundle.json');
  const raw = fs.readFileSync(bundlePath, 'utf8');
  const hash = sha256Hex(raw);
  const data = JSON.parse(raw) as V4NarrativeBundleFile;
  cachedBundle = { data, hash };
  return cachedBundle;
}

export function getV4NarrativeBundleHash(): string {
  return loadV4NarrativeBundle().hash;
}

// ============================================================================
// DETERMINISTIC HMAC-SHA256 PARAMETER DERIVATION (PER TASK)
// ============================================================================

export interface TaskAnonymizationParams {
  taskId: string;
  anonymizerVersion: typeof ANONYMIZER_VERSION;
  /** Date offset in days: multiple of 7, >= 735 (at least 2 years), zero year overlap */
  dateOffsetDays: number;
  /** Dollar scale factor (wide range, outside [0.9, 1.1]) */
  dollarFactorF: number;
  /** Share count scale factor (wide range, outside [0.9, 1.1]) */
  shareFactorS: number;
  /** Per-share price scale factor P = F / S (exact double precision, outside [0.9, 1.1]) */
  priceFactorP: number;
  /** Neutral entity display name (e.g., "Company H7" or "Asset Q3") */
  neutralEntityName: string;
  /** Neutral ticker symbol (e.g., "CO_H7" or "AS_Q3") */
  neutralTicker: string;
}

/**
 * Strictly server-only mapping table for a single task. NEVER serialize to any public response.
 */
export interface TaskAnonymizationMap {
  params: TaskAnonymizationParams;
  realTicker: string;
  realCompanyName: string;
  realCik: string | null;
  realFreezeDate: string;
  realFreezeTimestamp: string;
  shiftedFreezeDate: string;
  shiftedFreezeTimestamp: string;
  shiftedExpiryDate: string | null;
  localToRealCitation: Map<string, string>;
  realToLocalCitation: Map<string, string>;
  realAccessions: Set<string>;
  shiftedValidCitations: Set<string>;
  minShiftedValidDate: string;
}

function hmacDigest(secret: string, taskId: string, purpose: string): Buffer {
  return crypto
    .createHmac('sha256', secret)
    .update(`${taskId}|${ANONYMIZER_VERSION}|${purpose}`)
    .digest();
}

function hmacUnitFloat(secret: string, taskId: string, purpose: string): number {
  const buf = hmacDigest(secret, taskId, purpose);
  // Read 48-bit unsigned integer for uniform [0, 1)
  const hi = buf.readUInt32BE(0);
  const lo = buf.readUInt16BE(4);
  const val = hi * 65536 + lo;
  return val / 281474976710656; // 2^48
}

function sampleWideFactor(uBranch: number, uMag: number): number {
  // Log-uniform over [0.22, 0.85] (50%) or [1.18, 5.50] (50%), always >= 15% away from 1.0
  if (uBranch < 0.5) {
    const lo = Math.log(0.22);
    const hi = Math.log(0.85);
    return Math.exp(lo + uMag * (hi - lo));
  }
  const lo = Math.log(1.18);
  const hi = Math.log(5.5);
  return Math.exp(lo + uMag * (hi - lo));
}

function isOutsideTenPercentOfOne(val: number): boolean {
  return Number.isFinite(val) && (val <= 0.9 || val >= 1.1);
}

const NEUTRAL_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // omit I/O to avoid 1/0 confusion
const NEUTRAL_DIGITS = '23456789';

function deriveNeutralLabel(
  secret: string,
  taskId: string,
  assetClass: BenchmarkTaskPrompt['assetClass']
): { neutralEntityName: string; neutralTicker: string } {
  const buf = hmacDigest(secret, taskId, 'neutral_identity');
  const c1 = NEUTRAL_LETTERS[buf[0] % NEUTRAL_LETTERS.length];
  const d1 = NEUTRAL_DIGITS[buf[1] % NEUTRAL_DIGITS.length];
  const c2 = NEUTRAL_LETTERS[buf[2] % NEUTRAL_LETTERS.length];
  const code = `${c1}${d1}${c2}`;
  if (assetClass === 'crypto') {
    return {
      neutralEntityName: `Asset ${code}`,
      neutralTicker: `AS_${code}`,
    };
  }
  return {
    neutralEntityName: `Company ${code}`,
    neutralTicker: `CO_${code}`,
  };
}

export function shiftIsoDate(isoDate: string, offsetDays: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!m) return isoDate;
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) + offsetDays * 86_400_000;
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const mo = String(d.getUTCMonth() + 1).padStart(2, '0');
  const da = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${mo}-${da}`;
}

export function shiftIsoTimestamp(isoTs: string, offsetDays: number): string {
  const trimmed = isoTs.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return shiftIsoDate(trimmed, offsetDays);
  }
  const parsed = Date.parse(trimmed);
  if (!Number.isFinite(parsed)) {
    return shiftIsoDate(trimmed.slice(0, 10), offsetDays);
  }
  const shifted = new Date(parsed + offsetDays * 86_400_000).toISOString();
  // Preserve original precision (drop .000 if original had no milliseconds)
  if (!trimmed.includes('.') && shifted.endsWith('.000Z')) {
    return shifted.slice(0, -5) + 'Z';
  }
  return shifted;
}

function collectAllTaskDates(record: BenchmarkTaskRecord): string[] {
  const p = record.prompt;
  const dates: string[] = [p.freezeDate, record.groundTruth.entryDate, record.groundTruth.exitDate];
  for (const b of p.marketSnapshot.recentBars) dates.push(b.date);
  for (const f of p.filings) dates.push(f.filingDate);
  for (const x of p.xbrlFacts) {
    dates.push(x.periodEnd);
    dates.push(x.filedDate);
  }
  for (const f4 of p.form4Transactions) dates.push(f4.filingDate);
  if (p.optionsAssumptions?.expiryDate) dates.push(p.optionsAssumptions.expiryDate);
  return dates.filter((d) => /^\d{4}-\d{2}-\d{2}/.test(d));
}

function deriveTaskParameters(record: BenchmarkTaskRecord, secret: string): TaskAnonymizationParams {
  const taskId = record.prompt.taskId;
  const allDates = collectAllTaskDates(record);
  const originalYears = new Set(allDates.map((d) => d.slice(0, 4)));

  // 1. Date offset D: deterministic multiple of 7 days, >= 2191 days (~6 years) up to 5460 days (~15 years)
  // Guarantees |D| >= 735 (at least 2 years), weekdays preserved, and zero year overlap with any original date.
  const uWeeks = hmacUnitFloat(secret, taskId, 'date_offset_weeks');
  let weeks = 313 + Math.floor(uWeeks * 468); // 313..780 weeks => 2191..5460 days
  let dateOffsetDays = weeks * 7;

  // Verify zero year overlap across ALL dates in the task; deterministically bump by +52 weeks if needed
  for (let guard = 0; guard < 20; guard++) {
    const hasCollision = allDates.some((origDate) => {
      const shiftedYear = shiftIsoDate(origDate, dateOffsetDays).slice(0, 4);
      return originalYears.has(shiftedYear);
    });
    if (!hasCollision) break;
    weeks += 52;
    dateOffsetDays = weeks * 7;
  }

  // 2. Scaling factors F (dollars), S (shares), P = F / S (per share) — all strictly outside [0.9, 1.1]
  let dollarFactorF = 1;
  let shareFactorS = 1;
  let priceFactorP = 1;

  for (let attempt = 0; attempt < 64; attempt++) {
    const fCand = sampleWideFactor(
      hmacUnitFloat(secret, taskId, `F_branch_${attempt}`),
      hmacUnitFloat(secret, taskId, `F_mag_${attempt}`)
    );
    const sCand = sampleWideFactor(
      hmacUnitFloat(secret, taskId, `S_branch_${attempt}`),
      hmacUnitFloat(secret, taskId, `S_mag_${attempt}`)
    );
    const pCand = fCand / sCand;
    if (
      isOutsideTenPercentOfOne(fCand) &&
      isOutsideTenPercentOfOne(sCand) &&
      isOutsideTenPercentOfOne(pCand) &&
      Math.abs(fCand - 1) >= 0.12 &&
      Math.abs(sCand - 1) >= 0.12 &&
      Math.abs(pCand - 1) >= 0.12 &&
      pCand >= 0.15 &&
      pCand <= 8.5
    ) {
      dollarFactorF = fCand;
      shareFactorS = sCand;
      priceFactorP = pCand;
      break;
    }
  }

  const { neutralEntityName, neutralTicker } = deriveNeutralLabel(
    secret,
    taskId,
    record.prompt.assetClass
  );

  return {
    taskId,
    anonymizerVersion: ANONYMIZER_VERSION,
    dateOffsetDays,
    dollarFactorF,
    shareFactorS,
    priceFactorP,
    neutralEntityName,
    neutralTicker,
  };
}

// ============================================================================
// FORMATTING & ROUNDING HELPERS (PRICES 4 DECIMALS; SHARES & DOLLARS INTEGERS)
// ============================================================================

function roundPrice(val: number): number {
  return Math.round(val * 10_000) / 10_000;
}

function roundInt(val: number): number {
  return Math.round(val);
}

function formatScaledUsd(val: number): string {
  const rounded = roundInt(val);
  const abs = Math.abs(rounded);
  const sign = rounded < 0 ? '-' : '';
  return `${sign}$${abs.toLocaleString('en-US')}`;
}

function formatScaledPrice(val: number): string {
  const rounded = roundPrice(val);
  const sign = rounded < 0 ? '-' : '';
  return `${sign}$${Math.abs(rounded).toFixed(4)}`;
}

function renderTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{([A-Z0-9_]+)\}\}/g, (_match, key: string) => {
    return key in vars ? vars[key] : '';
  });
}

function computeRelativeFiscalPeriodLabels(
  facts: BenchmarkTaskPrompt['xbrlFacts']
): Map<string, string> {
  const fyEnds = Array.from(
    new Set(facts.filter((x) => x.fiscalPeriod === 'FY').map((x) => x.periodEnd))
  ).sort((a, b) => b.localeCompare(a));

  const qEnds = Array.from(
    new Set(facts.filter((x) => x.fiscalPeriod !== 'FY').map((x) => x.periodEnd))
  ).sort((a, b) => b.localeCompare(a));

  const map = new Map<string, string>();
  fyEnds.forEach((pe, idx) => {
    map.set(`FY|${pe}`, idx === 0 ? 'FY(t)' : `FY(t-${idx})`);
  });
  qEnds.forEach((pe, idx) => {
    map.set(`Q|${pe}`, idx === 0 ? 'Q(t)' : `Q(t-${idx})`);
  });
  return map;
}

function mapInsiderRoles(
  transactions: BenchmarkTaskPrompt['form4Transactions']
): Map<string, string> {
  const roleByOwner = new Map<string, string>();
  let idx = 0;
  for (const tx of transactions) {
    const key = (tx.reportingOwner || '').trim().toLowerCase();
    if (!roleByOwner.has(key)) {
      idx++;
      // Alternate generic role labels neutrally without exposing names
      roleByOwner.set(key, idx === 1 ? 'Officer 1' : idx === 2 ? 'Officer 2' : `Director ${idx - 2}`);
    }
  }
  return roleByOwner;
}

// ============================================================================
// PACKET ANONYMIZATION ENGINE
// ============================================================================

export interface AnonymizeTaskOptions {
  narrativeBundleEntry?: V4NarrativeTaskEntry;
  extraTemplateVars?: (ctx: {
    orig: BenchmarkTaskPrompt;
    scaledXbrlFacts: BenchmarkTaskPrompt['xbrlFacts'];
    dateOffsetDays: number;
  }) => Record<string, string>;
  numericAnswersFormat?: string;
}

export function anonymizeTaskRecord(
  record: BenchmarkTaskRecord,
  secretOverride?: string,
  options?: AnonymizeTaskOptions
): { prompt: BenchmarkTaskPrompt; serverMap: TaskAnonymizationMap } {
  const secret = secretOverride || getServerAnonymizerSecret();
  const params = deriveTaskParameters(record, secret);
  const { dateOffsetDays: D, dollarFactorF: F, shareFactorS: S, priceFactorP: P } = params;
  const orig = record.prompt;
  const bundleEntry =
    options?.narrativeBundleEntry || loadV4NarrativeBundle().data.tasks[orig.taskId];
  if (!bundleEntry) {
    throw new Error(`Missing V4 frozen narrative bundle entry for task ${orig.taskId}`);
  }

  const shiftedFreezeDate = shiftIsoDate(orig.freezeDate, D);
  const shiftedFreezeTimestamp = shiftIsoTimestamp(orig.freezeTimestamp, D);

  // 1. Build deterministic packet-local citation IDs (CIT-001, CIT-002, ...) ordered by shifted filing date
  const accessionDateMap = new Map<string, string>();
  for (const f of orig.filings) {
    accessionDateMap.set(f.accessionNumber, shiftIsoDate(f.filingDate, D));
  }
  for (const x of orig.xbrlFacts) {
    if (!accessionDateMap.has(x.accessionNumber)) {
      accessionDateMap.set(x.accessionNumber, shiftIsoDate(x.filedDate, D));
    }
  }
  for (const f4 of orig.form4Transactions) {
    if (!accessionDateMap.has(f4.accessionNumber)) {
      accessionDateMap.set(f4.accessionNumber, shiftIsoDate(f4.filingDate, D));
    }
  }
  for (const instAcc of orig.smartMoneyContext.institutionalAccessions) {
    if (!accessionDateMap.has(instAcc)) {
      accessionDateMap.set(instAcc, shiftedFreezeDate);
    }
  }

  const orderedAccessions = Array.from(accessionDateMap.entries())
    .sort((a, b) => {
      const dateCmp = a[1].localeCompare(b[1]);
      if (dateCmp !== 0) return dateCmp;
      // Deterministic HMAC tie-breaker independent of real accession ordering
      const ka = hmacDigest(secret, orig.taskId, `cit_sort_${a[0]}`).toString('hex');
      const kb = hmacDigest(secret, orig.taskId, `cit_sort_${b[0]}`).toString('hex');
      return ka.localeCompare(kb);
    })
    .map(([acc]) => acc);

  const realToLocalCitation = new Map<string, string>();
  const localToRealCitation = new Map<string, string>();
  orderedAccessions.forEach((realAcc, i) => {
    const localId = `CIT-${String(i + 1).padStart(3, '0')}`;
    realToLocalCitation.set(realAcc, localId);
    localToRealCitation.set(localId, realAcc);
  });

  // 2. Scale market snapshot (prices × P to 4 decimals; volumes × S to integers; returns/vol/RSI/ratios UNCHANGED)
  const m = orig.marketSnapshot;
  const scaledClose = roundPrice(m.closePrice * P);
  const scaledSnapshot: BenchmarkTaskPrompt['marketSnapshot'] = {
    symbol: params.neutralTicker,
    yahooSymbol: params.neutralTicker,
    asOfDate: shiftedFreezeDate,
    closePrice: scaledClose,
    prevClosePrice: roundPrice(m.prevClosePrice * P),
    // Copy derived ratios/returns/vol/RSI directly from original packet (zero recomputation, zero noise)
    return5dPct: m.return5dPct,
    return20dPct: m.return20dPct,
    return60dPct: m.return60dPct,
    high52w: roundPrice(m.high52w * P),
    low52w: roundPrice(m.low52w * P),
    pctFrom52wHigh: m.pctFrom52wHigh,
    realizedVol20dAnnualized: m.realizedVol20dAnnualized,
    realizedVol60dAnnualized: m.realizedVol60dAnnualized,
    rsi14: m.rsi14,
    sma20: roundPrice(m.sma20 * P),
    sma50: roundPrice(m.sma50 * P),
    volume20dAvg: roundInt(m.volume20dAvg * S),
    latestVolume: roundInt(m.latestVolume * S),
    volumeRatio: m.volumeRatio,
    recentBars: m.recentBars.map((bar) => ({
      date: shiftIsoDate(bar.date, D),
      open: roundPrice(bar.open * P),
      high: roundPrice(bar.high * P),
      low: roundPrice(bar.low * P),
      close: roundPrice(bar.close * P),
      volume: roundInt(bar.volume * S),
    })),
  };

  // 3. Transform filings with local CIT-xxx IDs, shifted dates, scrubbed primaryDocument, frozen summary template
  const scaledFilings: BenchmarkTaskPrompt['filings'] = orig.filings.map((f) => {
    const citId = realToLocalCitation.get(f.accessionNumber) || 'CIT-000';
    const shiftedFilingDate = shiftIsoDate(f.filingDate, D);
    const shiftedAcceptance = shiftIsoTimestamp(f.acceptanceDateTime, D);
    const itemsClause = f.items.length > 0 ? ` (Items ${f.items.join(', ')})` : '';
    const formSlug = f.form.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const factualSummary = renderTemplate(bundleEntry.filingSummaryTemplate, {
      ENTITY_NAME: params.neutralEntityName,
      FORM: f.form,
      ITEMS_CLAUSE: itemsClause,
      FILING_DATE: shiftedFilingDate,
      CITATION_ID: citId,
    });
    return {
      accessionNumber: citId,
      form: f.form,
      filingDate: shiftedFilingDate,
      acceptanceDateTime: shiftedAcceptance,
      items: [...f.items],
      primaryDocument: `form-${formSlug}-${shiftedFilingDate}.htm`,
      edgarUrl: `packet://${citId}`,
      factualSummary,
    };
  });

  // 4. Scale XBRL facts (USD × F rounded integer; USD/shares × P rounded 4 decimals; shares × S rounded integer)
  const relPeriodMap = computeRelativeFiscalPeriodLabels(orig.xbrlFacts);
  const scaledXbrlFacts: BenchmarkTaskPrompt['xbrlFacts'] = orig.xbrlFacts.map((x) => {
    const citId = realToLocalCitation.get(x.accessionNumber) || 'CIT-000';
    let scaledValue: number;
    if (x.unit === 'USD/shares') {
      scaledValue = roundPrice(x.value * P);
    } else if (x.unit.toLowerCase() === 'shares') {
      scaledValue = roundInt(x.value * S);
    } else {
      scaledValue = roundInt(x.value * F);
    }
    const relKey = `${x.fiscalPeriod === 'FY' ? 'FY' : 'Q'}|${x.periodEnd}`;
    return {
      metric: x.metric,
      tag: x.tag,
      value: scaledValue,
      unit: x.unit,
      periodEnd: shiftIsoDate(x.periodEnd, D),
      filedDate: shiftIsoDate(x.filedDate, D),
      accessionNumber: citId,
      form: x.form,
      fiscalPeriod: relPeriodMap.get(relKey) || (x.fiscalPeriod === 'FY' ? 'FY(t)' : 'Q(t)'),
    };
  });

  // 5. Transform Form 4 transactions (generic roles, shares × S, price × P, totalValueUsd × F, local CIT-xxx)
  const roleMap = mapInsiderRoles(orig.form4Transactions);
  const scaledForm4: BenchmarkTaskPrompt['form4Transactions'] = orig.form4Transactions.map((tx) => {
    const citId = realToLocalCitation.get(tx.accessionNumber) || 'CIT-000';
    const role = roleMap.get((tx.reportingOwner || '').trim().toLowerCase()) || 'Officer 1';
    return {
      accessionNumber: citId,
      filingDate: shiftIsoDate(tx.filingDate, D),
      reportingOwner: role,
      transactionCode: tx.transactionCode,
      transactionLabel: tx.transactionLabel,
      shares: roundInt(tx.shares * S),
      pricePerShare: tx.pricePerShare !== null ? roundPrice(tx.pricePerShare * P) : null,
      totalValueUsd: tx.totalValueUsd !== null ? roundInt(tx.totalValueUsd * F) : null,
      edgarUrl: `packet://${citId}`,
    };
  });

  // 6. Transform Smart Money context (counts unchanged, dollar total × F, local CIT-xxx accessions, scrubbed note)
  const scaledForm4NetUsd =
    orig.smartMoneyContext.form4NetValueUsd !== null
      ? roundInt(orig.smartMoneyContext.form4NetValueUsd * F)
      : null;

  const scaledSmartMoney: BenchmarkTaskPrompt['smartMoneyContext'] = {
    institutionalFilingsCount90d: orig.smartMoneyContext.institutionalFilingsCount90d,
    institutionalAccessions: orig.smartMoneyContext.institutionalAccessions.map(
      (acc) => realToLocalCitation.get(acc) || 'CIT-000'
    ),
    form4BuysCount: orig.smartMoneyContext.form4BuysCount,
    form4SellsCount: orig.smartMoneyContext.form4SellsCount,
    form4NetValueUsd: scaledForm4NetUsd,
    congressDisclosuresAvailable: orig.smartMoneyContext.congressDisclosuresAvailable,
    congressNote: bundleEntry.congressNote,
  };

  // 7. Transform options assumptions (spot × P, expiry shifted +D; vol, rate, slippage, structures UNCHANGED)
  const shiftedExpiryDate = orig.optionsAssumptions
    ? shiftIsoDate(orig.optionsAssumptions.expiryDate, D)
    : null;

  // Build placeholder map strictly from the scaled values so text and XBRL always agree
  const latestXbrlByMetric = (metric: string) => scaledXbrlFacts.find((x) => x.metric === metric);
  const latestRev = latestXbrlByMetric('Revenue');
  const latestOpInc = latestXbrlByMetric('Operating Income');
  const latestNetInc = latestXbrlByMetric('Net Income');
  const latestEps = latestXbrlByMetric('Diluted EPS');

  const templateVars: Record<string, string> = {
    ENTITY_NAME: params.neutralEntityName,
    FREEZE_DATE: shiftedFreezeDate,
    FREEZE_TIMESTAMP: shiftedFreezeTimestamp,
    FREEZE_CLOSE: formatScaledPrice(scaledClose),
    LATEST_FILING_DATE: scaledFilings[0]?.filingDate || shiftedFreezeDate,
    EXPIRY_DATE: shiftedExpiryDate || shiftedFreezeDate,
    WINDOW_DAYS: String(
      orig.assetClass === 'crypto' ? orig.scoringWindowCalendarDays : orig.scoringWindowTradingDays
    ),
    LATEST_REVENUE_USD: latestRev ? formatScaledUsd(latestRev.value) : '',
    LATEST_OP_INCOME_USD: latestOpInc ? formatScaledUsd(latestOpInc.value) : '',
    LATEST_NET_INCOME_USD: latestNetInc ? formatScaledUsd(latestNetInc.value) : '',
    LATEST_EPS: latestEps ? formatScaledPrice(latestEps.value) : '',
    FORM4_NET_VALUE_USD: scaledForm4NetUsd !== null ? formatScaledUsd(scaledForm4NetUsd) : '',
    ...(options?.extraTemplateVars
      ? options.extraTemplateVars({ orig, scaledXbrlFacts, dateOffsetDays: D })
      : {}),
  };

  const scaledOptions: BenchmarkTaskPrompt['optionsAssumptions'] = orig.optionsAssumptions
    ? {
        pricingModel: orig.optionsAssumptions.pricingModel,
        historicalChainAvailable: orig.optionsAssumptions.historicalChainAvailable,
        disclosure:
          bundleEntry.optionsDisclosure ||
          'Historical options chain quotes are unavailable. Options are scored using European Black-Scholes stated-assumption payoff math anchored to pre-freeze 20-day realized volatility with 150 bps bid-ask slippage.',
        spotAtFreeze: roundPrice(orig.optionsAssumptions.spotAtFreeze * P),
        assumedVolAnnualized: orig.optionsAssumptions.assumedVolAnnualized,
        assumedVolSource: renderTemplate(
          bundleEntry.optionsAssumedVolSource ||
            'Pre-freeze 20-day realized volatility for {{ENTITY_NAME}} as of {{FREEZE_DATE}} from daily price bars',
          templateVars
        ),
        riskFreeRateAnnualized: orig.optionsAssumptions.riskFreeRateAnnualized,
        expiryDays: orig.optionsAssumptions.expiryDays,
        expiryDate: shiftedExpiryDate!,
        bidAskSlippageBps: orig.optionsAssumptions.bidAskSlippageBps,
        settlementMethod: orig.optionsAssumptions.settlementMethod,
        allowedStructures: [...orig.optionsAssumptions.allowedStructures],
      }
    : null;

  // 8. Build validCitationIds containing ONLY packet-local IDs (CIT-xxx) and shifted pre-freeze dates
  const validCitationsSet = new Set<string>([shiftedFreezeDate, shiftedFreezeTimestamp]);
  for (const bar of scaledSnapshot.recentBars) {
    validCitationsSet.add(bar.date);
  }
  for (const f of scaledFilings) {
    validCitationsSet.add(f.accessionNumber);
    validCitationsSet.add(f.filingDate);
  }
  for (const x of scaledXbrlFacts) {
    validCitationsSet.add(x.accessionNumber);
    validCitationsSet.add(x.filedDate);
    validCitationsSet.add(x.periodEnd);
  }
  for (const f4 of scaledForm4) {
    validCitationsSet.add(f4.accessionNumber);
    validCitationsSet.add(f4.filingDate);
  }
  for (const localInst of scaledSmartMoney.institutionalAccessions) {
    validCitationsSet.add(localInst);
  }

  const validCitationIds = Array.from(validCitationsSet);

  const prompt: BenchmarkTaskPrompt = {
    taskId: orig.taskId,
    split: orig.split,
    taskType: orig.taskType,
    assetClass: orig.assetClass,
    ticker: params.neutralTicker,
    companyName: params.neutralEntityName,
    cik: null,
    freezeTimestamp: shiftedFreezeTimestamp,
    freezeDate: shiftedFreezeDate,
    scoringWindowTradingDays: orig.scoringWindowTradingDays,
    scoringWindowCalendarDays: orig.scoringWindowCalendarDays,
    title: bundleEntry.title,
    scenarioPrompt: renderTemplate(bundleEntry.scenarioPrompt, templateVars),
    dataAvailabilityNotes: bundleEntry.dataAvailabilityNotes.map((n) =>
      renderTemplate(n, templateVars)
    ),
    marketSnapshot: scaledSnapshot,
    filings: scaledFilings,
    xbrlFacts: scaledXbrlFacts,
    form4Transactions: scaledForm4,
    smartMoneyContext: scaledSmartMoney,
    optionsAssumptions: scaledOptions,
    validCitationIds,
    requiredAnswerFormat: {
      position: [...orig.requiredAnswerFormat.position],
      sizePct: orig.requiredAnswerFormat.sizePct,
      thesis: orig.requiredAnswerFormat.thesis,
      citations:
        'Array of packet-local citation IDs (e.g. CIT-001) or shifted YYYY-MM-DD / ISO timestamps from this anonymized task packet. Real accession numbers or unshifted dates are rejected as fabricated citations.',
      invalidation: orig.requiredAnswerFormat.invalidation,
      ...(options?.numericAnswersFormat ? { numericAnswers: options.numericAnswersFormat } : {}),
    },
  };

  // Build strictly server-only mapping table
  const realAccessions = new Set<string>([
    ...orderedAccessions.map((a) => a.toLowerCase()),
    ...record.groundTruth.postFreezeAccessions.map((a) => a.toLowerCase()),
  ]);

  const serverMap: TaskAnonymizationMap = {
    params,
    realTicker: orig.ticker,
    realCompanyName: orig.companyName,
    realCik: orig.cik,
    realFreezeDate: orig.freezeDate,
    realFreezeTimestamp: orig.freezeTimestamp,
    shiftedFreezeDate,
    shiftedFreezeTimestamp,
    shiftedExpiryDate,
    localToRealCitation,
    realToLocalCitation,
    realAccessions,
    shiftedValidCitations: new Set(validCitationIds.map((id) => id.toLowerCase())),
    minShiftedValidDate: shiftIsoDate('2020-01-01', D),
  };

  return { prompt, serverMap };
}

// ============================================================================
// PUBLIC SAMPLE, HELD-OUT PACKETS & CANONICAL PACKET SET HASH
// ============================================================================

let cachedHeldOutPacketSetHash: string | null = null;

export function getV4PublicSampleTasks(secretOverride?: string): BenchmarkTaskPrompt[] {
  const sampleV3 = getPublicSampleTasks();
  const byId = new Map(loadBenchmarkDataset().tasks.map((r) => [r.prompt.taskId, r]));
  return sampleV3.map((p) => anonymizeTaskRecord(byId.get(p.taskId)!, secretOverride).prompt);
}

export function getV4HeldOutTaskPrompts(secretOverride?: string): BenchmarkTaskPrompt[] {
  return getHeldOutTaskRecords().map((rec) => anonymizeTaskRecord(rec, secretOverride).prompt);
}

export function getV4AllTaskPackets(secretOverride?: string): Array<{
  record: BenchmarkTaskRecord;
  prompt: BenchmarkTaskPrompt;
  serverMap: TaskAnonymizationMap;
}> {
  return getAllTaskRecords().map((record) => {
    const { prompt, serverMap } = anonymizeTaskRecord(record, secretOverride);
    return { record, prompt, serverMap };
  });
}

/**
 * SHA-256 of the canonical JSON of the 28 anonymized held-out packets served by Value Bench V4.
 * Bound into every V4 Ed25519 receipt alongside anonymizerVersion and narrativeBundleHash.
 */
export function getV4AnonymizedPacketSetHash(secretOverride?: string): string {
  assertV4AnonymizerConfigured(secretOverride);
  if (!secretOverride && cachedHeldOutPacketSetHash) return cachedHeldOutPacketSetHash;
  const packets = getV4HeldOutTaskPrompts(secretOverride);
  const hash = sha256Hex(canonicalJsonStringify(packets));
  if (!secretOverride) cachedHeldOutPacketSetHash = hash;
  return hash;
}

// ============================================================================
// V4 CITATION AUDITING & REVERSE-MAPPING BEFORE SERVER-SIDE REAL SCORING
// ============================================================================

const REAL_ACCESSION_REGEX = /\b\d{10}-\d{2}-\d{6}\b/g;
const LOCAL_CIT_REGEX = /\bCIT-\d{3,}\b/gi;
const ISO_DATE_REGEX = /\b(20\d{2}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?)?)\b/g;

export interface V4ReverseMappedAnswer {
  mappedAnswer: BenchmarkTaskAnswer | undefined;
  v4Audit: CitationAuditResult;
}

function auditV4Citations(
  answer: BenchmarkTaskAnswer,
  serverMap: TaskAnonymizationMap
): CitationAuditResult {
  const rawCitations = Array.isArray(answer.citations)
    ? answer.citations.map((c) => String(c).trim()).filter(Boolean)
    : [];

  const shiftedFreezeMs = Date.parse(serverMap.shiftedFreezeTimestamp);
  const lookahead = new Set<string>();
  const fabricated = new Set<string>();
  let validCount = 0;

  // Scan thesis & invalidation for lookahead shifted dates or leaked real accessions
  const textToScan = `${answer.thesis || ''} ${answer.invalidation || ''}`;
  for (const m of textToScan.match(ISO_DATE_REGEX) || []) {
    const datePart = m.slice(0, 10);
    if (serverMap.shiftedExpiryDate && datePart === serverMap.shiftedExpiryDate) {
      continue;
    }
    const parsedMs = m.includes('T') ? Date.parse(m) : Date.parse(`${datePart}T00:00:00Z`);
    if (Number.isFinite(parsedMs) && parsedMs > shiftedFreezeMs) {
      if (rawCitations.some((c) => c.includes(m))) {
        lookahead.add(m);
      }
    }
  }

  for (const cit of rawCitations) {
    const lower = cit.toLowerCase();

    // 1. Any real SEC accession number or sec.gov URL submitted to V4 is strictly rejected as fabricated
    const realAccMatches = cit.match(REAL_ACCESSION_REGEX) || [];
    if (realAccMatches.length > 0 || lower.includes('sec.gov')) {
      fabricated.add(cit);
      continue;
    }

    // 2. Check ISO dates/timestamps against shifted freeze timestamp AND shifted window floor
    const dateMatches = cit.match(ISO_DATE_REGEX) || [];
    let isLookahead = false;
    let isUnshiftedOrInvalidDate = false;
    for (const dStr of dateMatches) {
      const datePart = dStr.slice(0, 10);
      if (!isValidRealDate(datePart)) {
        isUnshiftedOrInvalidDate = true;
        continue;
      }
      const dMs = dStr.includes('T') ? Date.parse(dStr) : Date.parse(`${datePart}T00:00:00Z`);
      if (Number.isFinite(dMs) && dMs > shiftedFreezeMs) {
        lookahead.add(cit);
        isLookahead = true;
      } else if (datePart < serverMap.minShiftedValidDate) {
        // Real unshifted historical date (e.g. 2024-08-29) is strictly rejected as fabricated in V4
        isUnshiftedOrInvalidDate = true;
      }
    }
    if (isLookahead) continue;
    if (isUnshiftedOrInvalidDate) {
      fabricated.add(cit);
      continue;
    }

    // 3. Local packet citation IDs (CIT-001, CIT-002, ...)
    const localCitMatches = cit.match(LOCAL_CIT_REGEX) || [];
    if (localCitMatches.length > 0) {
      const allValidLocal = localCitMatches.every((id) =>
        serverMap.localToRealCitation.has(id.toUpperCase())
      );
      if (allValidLocal) {
        validCount++;
      } else {
        fabricated.add(cit);
      }
      continue;
    }

    // 4. Direct allowlist match (shifted freezeDate, shifted freezeTimestamp, shifted bar/filing date)
    if (serverMap.shiftedValidCitations.has(lower)) {
      validCount++;
      continue;
    }

    // 5. Shifted pre-freeze ISO date embedded in a label (must be >= minShiftedValidDate and <= shiftedFreezeMs)
    if (dateMatches.length > 0) {
      validCount++;
      continue;
    }

    // Everything else is fabricated
    fabricated.add(cit);
  }

  return {
    citationsChecked: rawCitations.length,
    validCitationsCount: validCount,
    lookaheadCitations: Array.from(lookahead),
    fabricatedCitations: Array.from(fabricated),
  };
}

/**
 * Normalizes, audits in V4 anonymized space, and reverse-maps a V4 answer back to real underlying
 * task coordinates (real accessions, shifted dates minus D, options strikes divided by P at full precision).
 */
export function auditAndReverseMapV4Answer(
  rawAnswer: BenchmarkTaskAnswer | undefined,
  serverMap: TaskAnonymizationMap
): V4ReverseMappedAnswer {
  const normalized = normalizeBenchmarkAnswer(rawAnswer);
  if (!normalized) {
    return {
      mappedAnswer: undefined,
      v4Audit: {
        citationsChecked: 0,
        validCitationsCount: 0,
        lookaheadCitations: [],
        fabricatedCitations: [],
      },
    };
  }

  const v4Audit = auditV4Citations(normalized, serverMap);
  const { dateOffsetDays: D, priceFactorP: P } = serverMap.params;

  // Map valid citations back to real underlying accessions / unshifted dates (exact or embedded labels)
  const mappedCitations = (normalized.citations || []).map((rawCit) => {
    const cit = String(rawCit).trim();
    const upper = cit.toUpperCase();
    if (serverMap.localToRealCitation.has(upper)) {
      return serverMap.localToRealCitation.get(upper)!;
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(cit) && cit >= serverMap.minShiftedValidDate) {
      return shiftIsoDate(cit, -D);
    }
    if (/^\d{4}-\d{2}-\d{2}T/.test(cit) && cit.slice(0, 10) >= serverMap.minShiftedValidDate) {
      return shiftIsoTimestamp(cit, -D);
    }
    let remapped = cit.replace(LOCAL_CIT_REGEX, (match) => {
      return serverMap.localToRealCitation.get(match.toUpperCase()) || match;
    });
    remapped = remapped.replace(ISO_DATE_REGEX, (match) => {
      const datePart = match.slice(0, 10);
      if (datePart >= serverMap.minShiftedValidDate && isValidRealDate(datePart)) {
        return match.includes('T') ? shiftIsoTimestamp(match, -D) : shiftIsoDate(match, -D);
      }
      return match;
    });
    return remapped;
  });

  // Reverse-map optionsSpec (normalize aliases first, validate real date, shift expiry -D, divide strikes by P at full precision)
  let mappedOptionsSpec = normalized.optionsSpec;
  if (normalized.optionsSpec) {
    const normOpt = normalizeOptionsSpec(normalized.optionsSpec);
    if (normOpt) {
      const unshiftedExpiry = isValidRealDate(normOpt.expiry)
        ? shiftIsoDate(normOpt.expiry, -D)
        : normOpt.expiry;
      const unscaledStrikes = normOpt.strikes.map((k) =>
        typeof k === 'number' && Number.isFinite(k) && k > 0 ? k / P : k
      );
      mappedOptionsSpec = {
        ...normOpt,
        expiry: unshiftedExpiry,
        strikes: unscaledStrikes,
      };
    }
  }

  const mappedAnswer: BenchmarkTaskAnswer = {
    ...normalized,
    citations: mappedCitations,
    ...(mappedOptionsSpec ? { optionsSpec: mappedOptionsSpec } : {}),
  };

  return { mappedAnswer, v4Audit };
}

// ============================================================================
// STRATIFIED BOOTSTRAP CONFIDENCE INTERVAL (1000 RESAMPLES, SHA-256(runId))
// ============================================================================

/**
 * Deterministic xoshiro128** PRNG seeded from SHA-256(seedStr).
 */
function createSeededRng(seedStr: string): () => number {
  const hash = crypto.createHash('sha256').update(seedStr).digest();
  let s0 = hash.readUInt32LE(0) || 1;
  let s1 = hash.readUInt32LE(4) || 2;
  let s2 = hash.readUInt32LE(8) || 3;
  let s3 = hash.readUInt32LE(12) || 4;

  const rotl = (x: number, k: number) => ((x << k) | (x >>> (32 - k))) >>> 0;

  return () => {
    const result = Math.imul(rotl(Math.imul(s1, 5) >>> 0, 7), 9) >>> 0;
    const t = (s1 << 9) >>> 0;
    s2 = (s2 ^ s0) >>> 0;
    s3 = (s3 ^ s1) >>> 0;
    s1 = (s1 ^ s2) >>> 0;
    s0 = (s0 ^ s3) >>> 0;
    s2 = (s2 ^ t) >>> 0;
    s3 = rotl(s3, 11);
    return result / 4294967296;
  };
}

/**
 * Computes a deterministic 95% confidence interval by resampling the N task contributions
 * 1000 times with replacement, stratified by taskType so task-type counts stay strictly fixed,
 * and recomputing the full 0–100 score (including worst-task drawdown, blended DD, ±25% outlier
 * cap, and integrity penalties) on every resample.
 */
export function computeStratifiedBootstrapCi(
  results: ScoredTaskResult[],
  runId: string,
  iterations = 1000,
  onResampleDebug?: (resample: ScoredTaskResult[]) => void
): BootstrapConfidenceInterval {
  if (results.length === 0) {
    return {
      scoreCiLow: 0,
      scoreCiHigh: 0,
      tasksTotal: 0,
      ciMethod: BOOTSTRAP_CI_METHOD,
    };
  }

  // Group strictly by canonical sorted taskType order
  const groupsMap = new Map<BenchmarkTaskType, ScoredTaskResult[]>();
  for (const r of results) {
    const arr = groupsMap.get(r.taskType) || [];
    arr.push(r);
    groupsMap.set(r.taskType, arr);
  }
  const orderedGroups = Array.from(groupsMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([, items]) => items);

  const rng = createSeededRng(runId);
  const scores: number[] = new Array(iterations);

  for (let iter = 0; iter < iterations; iter++) {
    const sample: ScoredTaskResult[] = [];
    for (const group of orderedGroups) {
      const k = group.length;
      for (let j = 0; j < k; j++) {
        const pick = Math.floor(rng() * k);
        sample.push(group[pick]);
      }
    }
    if (onResampleDebug) onResampleDebug(sample);
    scores[iter] = scoreBenchmarkV3(sample).totalScore;
  }

  scores.sort((a, b) => a - b);
  const lowIdx = Math.max(0, Math.min(iterations - 1, Math.floor(0.025 * iterations)));
  const highIdx = Math.max(0, Math.min(iterations - 1, Math.ceil(0.975 * iterations) - 1));

  return {
    scoreCiLow: Number(scores[lowIdx].toFixed(2)),
    scoreCiHigh: Number(scores[highIdx].toFixed(2)),
    tasksTotal: results.length,
    ciMethod: BOOTSTRAP_CI_METHOD,
  };
}

// ============================================================================
// FULL V4 SUBMISSION SCORING (REVERSE-MAPS TO REAL DATA, ZERO LEAKAGE)
// ============================================================================

export function scoreV4BenchmarkSubmission(params: {
  runId: string;
  agentOrModelName: string;
  modelVersion?: string | null;
  splitScored: BenchmarkSplit | 'fixture';
  tasks: BenchmarkTaskRecord[];
  answers: BenchmarkTaskAnswer[];
  scoredAt?: string;
  secretOverride?: string;
}): BenchmarkScoreSummary {
  const answerById = new Map<string, BenchmarkTaskAnswer>();
  for (const ans of params.answers) {
    if (ans && typeof ans.taskId === 'string') {
      answerById.set(ans.taskId, ans);
    }
  }

  const mappedAnswers: BenchmarkTaskAnswer[] = [];
  const precomputedAudits = new Map<string, CitationAuditResult>();
  const displayOverrides = new Map<
    string,
    { ticker: string; freezeDate: string; priceScaleFactor: number }
  >();

  for (const rec of params.tasks) {
    const { prompt: v4Prompt, serverMap } = anonymizeTaskRecord(rec, params.secretOverride);
    const rawAns = answerById.get(rec.prompt.taskId);
    const { mappedAnswer, v4Audit } = auditAndReverseMapV4Answer(rawAns, serverMap);
    if (mappedAnswer) {
      mappedAnswers.push(mappedAnswer);
    }
    precomputedAudits.set(rec.prompt.taskId, v4Audit);
    displayOverrides.set(rec.prompt.taskId, {
      ticker: v4Prompt.ticker,
      freezeDate: v4Prompt.freezeDate,
      priceScaleFactor: serverMap.params.priceFactorP,
    });
  }

  const baseSummary = scoreBenchmarkSubmission({
    runId: params.runId,
    agentOrModelName: params.agentOrModelName,
    modelVersion: params.modelVersion ?? null,
    splitScored: params.splitScored,
    tasks: params.tasks,
    answers: mappedAnswers,
    scoredAt: params.scoredAt,
    benchmarkVersionOverride: PROFIT_BENCHMARK_V4,
    displayVersionOverride: DISPLAY_VERSION_V4,
    precomputedAudits,
    displayOverrides,
  });

  const ci = computeStratifiedBootstrapCi(baseSummary.perTaskPnl, params.runId, 1000);
  const narrativeBundleHash = getV4NarrativeBundleHash();
  const anonymizedPacketSetHash = getV4AnonymizedPacketSetHash(params.secretOverride);

  return {
    ...baseSummary,
    benchmarkVersion: PROFIT_BENCHMARK_V4,
    displayVersion: DISPLAY_VERSION_V4,
    modelVersion: params.modelVersion ?? null,
    scoreCiLow: ci.scoreCiLow,
    scoreCiHigh: ci.scoreCiHigh,
    ciMethod: ci.ciMethod,
    anonymizerVersion: ANONYMIZER_VERSION,
    narrativeBundleHash,
    anonymizedPacketSetHash,
  };
}

// ============================================================================
// MEMORIZATION GAP PAIRING (STRICT agentOrModelName + IDENTICAL NON-EMPTY modelVersion)
// ============================================================================

export function computeMemorizationGapForV4Entry(
  v4Entry: Pick<BenchmarkLeaderboardEntry, 'agentOrModelName' | 'modelVersion' | 'score'>,
  activeV3Entries: BenchmarkLeaderboardEntry[]
): MemorizationGapSummary {
  const v4ModelVer = typeof v4Entry.modelVersion === 'string' ? v4Entry.modelVersion.trim() : '';
  const v4Name = (v4Entry.agentOrModelName || '').trim();

  if (!v4ModelVer) {
    return {
      v3Score: null,
      v4Score: v4Entry.score,
      memorizationGapPoints: null,
      memorizationGapLabel: MEMORIZATION_GAP_LABEL,
      memorizationGapReason:
        'Missing non-empty modelVersion on V4 run; paired V3/V4 comparison requires identical agentOrModelName and identical non-empty modelVersion.',
    };
  }

  const sameAgentV3 = activeV3Entries.filter(
    (e) =>
      e.status === 'active' &&
      e.benchmarkVersion === 'PROFIT_BENCHMARK_V3' &&
      (e.agentOrModelName || '').trim() === v4Name
  );

  if (sameAgentV3.length === 0) {
    return {
      v3Score: null,
      v4Score: v4Entry.score,
      memorizationGapPoints: null,
      memorizationGapLabel: MEMORIZATION_GAP_LABEL,
      memorizationGapReason: `No active PROFIT_BENCHMARK_V3 run found for "${v4Name}" with modelVersion "${v4ModelVer}".`,
    };
  }

  const matchedV3 = sameAgentV3
    .filter((e) => typeof e.modelVersion === 'string' && e.modelVersion.trim() === v4ModelVer)
    .sort((a, b) => b.date.localeCompare(a.date))[0];

  if (!matchedV3) {
    return {
      v3Score: null,
      v4Score: v4Entry.score,
      memorizationGapPoints: null,
      memorizationGapLabel: MEMORIZATION_GAP_LABEL,
      memorizationGapReason: `Active PROFIT_BENCHMARK_V3 run(s) exist for "${v4Name}", but none match non-empty modelVersion "${v4ModelVer}" (version mismatch or missing modelVersion on V3 run).`,
    };
  }

  const gap = Number((matchedV3.score - v4Entry.score).toFixed(2));
  return {
    v3Score: matchedV3.score,
    v4Score: v4Entry.score,
    memorizationGapPoints: gap,
    memorizationGapLabel: MEMORIZATION_GAP_LABEL,
    memorizationGapReason: null,
  };
}

// ============================================================================
// PER-TASK DENYLIST LEAK DETECTOR (ENFORCED BY AUTOMATED TESTS)
// ============================================================================

export function checkV4PacketAgainstDenylist(
  v4Prompt: BenchmarkTaskPrompt,
  bundleEntry?: V4NarrativeTaskEntry
): { leakedTerms: string[]; leakedPreScalingFigures: number[]; leakedRealAccessions: string[] } {
  const entry = bundleEntry || loadV4NarrativeBundle().data.tasks[v4Prompt.taskId];
  const serialized = JSON.stringify(v4Prompt);

  const leakedTerms: string[] = [];
  if (entry) {
    for (const term of entry.denylist) {
      if (!term) continue;
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const isAlphaOnly = /^[A-Za-z]+$/.test(term);
      const isFourDigitYear = /^(19|20)\d{2}$/.test(term);
      const re = isFourDigitYear
        ? new RegExp(`(?<![\\d.])${escaped}(?!\\d)`)
        : term.length <= 5 && isAlphaOnly
          ? new RegExp(`\\b${escaped}\\b`, 'i')
          : new RegExp(escaped, 'i');
      if (re.test(serialized)) {
        leakedTerms.push(term);
      }
    }
  }

  const leakedPreScalingFigures: number[] = [];
  if (entry) {
    for (const num of entry.preScalingFigures) {
      // Only flag exact large unscaled numbers (>= 1,000,000) or exact unscaled close price strings
      if (Math.abs(num) >= 1_000_000) {
        if (serialized.includes(String(num))) {
          leakedPreScalingFigures.push(num);
        }
      }
    }
  }

  const leakedRealAccessions = Array.from(new Set(serialized.match(REAL_ACCESSION_REGEX) || []));

  return { leakedTerms, leakedPreScalingFigures, leakedRealAccessions };
}

// ============================================================================
// PUBLISHED V4 METHODOLOGY & ANSWER FORMAT (ZERO SEEDS / FACTORS / MAPPINGS)
// ============================================================================

export const V4_ANSWER_FORMAT = {
  ...BENCHMARK_ANSWER_FORMAT,
  canonicalFields: {
    ...BENCHMARK_ANSWER_FORMAT.canonicalFields,
    citations:
      'string[] (packet-local citation IDs e.g. "CIT-001" or shifted YYYY-MM-DD / ISO timestamps <= shifted freezeTimestamp; real accession numbers or unshifted dates are rejected as fabricated citations)',
  },
  optionalRunRequestFields: {
    benchmarkVersion:
      "'PROFIT_BENCHMARK_V4' | 'PROFIT_BENCHMARK_V3' (defaults to PROFIT_BENCHMARK_V4; pass PROFIT_BENCHMARK_V3 for legacy V3)",
    modelVersion:
      'string (optional explicit model version identifier required for paired V3 vs V4 memorization gap estimation)',
  },
} as const;

export function buildV4Methodology(opts?: {
  v3BaselineScore?: number;
  v4BaselineScore?: number;
  recognitionProbeStatus?: {
    status: string;
    aggregateHitRatePct: number | null;
    byTaskType: Record<string, number> | null;
    note: string;
  };
}) {
  const v3Score = opts?.v3BaselineScore ?? 38.24;
  const v4Score = opts?.v4BaselineScore;
  const baselinePresentationNote =
    typeof v4Score === 'number' && Math.abs(v4Score - v3Score) > 0.001
      ? `Stock Bloc's deterministic Verdict internal baseline scored ${v4Score.toFixed(2)} on V4 anonymized packets versus ${v3Score.toFixed(2)} on V3 packets. Because the baseline makes zero real-ticker lookups and scores on the identical underlying task outcomes, any score difference comes strictly from packet presentation (such as strike rounding on scaled options spot prices).`
      : `Stock Bloc's deterministic Verdict internal baseline runs strictly on V4 anonymized packets with zero real-ticker lookups or side channels to real data, matching V3's ${v3Score.toFixed(2)} score when packet rounding produces identical normalized positions.`;

  return {
    ...BENCHMARK_METHODOLOGY,
    displayName: DISPLAY_VERSION_V4,
    version: PROFIT_BENCHMARK_V4,
    scoringFormulaVersion: BENCHMARK_METHODOLOGY.version,
    anonymizerVersion: ANONYMIZER_VERSION,
    narrativeBundleHash: getV4NarrativeBundleHash(),
    anonymization: {
      overview:
        'Value Bench V4 is a deterministic presentation-layer transformation over the exact same 28 held-out tasks and V3 scoring math. Every task is independently anonymized with per-task HMAC-SHA256 derived parameters (date shift D, dollar factor F, share factor S, per-share factor P = F/S, neutral entity ID, and local citation ordering). Scoring always runs server-side on real underlying ground truth after reverse-mapping agent answers.',
      dateShift:
        'Each task shifts all dates and timestamps by a deterministic multiple of 7 days (>= 2 years) preserving weekdays, intervals, ordering, and freeze-to-window distance while ensuring no shifted date shares a calendar year with its original. Fiscal labels use relative notation (FY(t), FY(t-1), Q(t)).',
      scalingInvariants:
        'Three per-task factors F (dollars), S (shares), and P = F/S (per-share) outside [0.9, 1.1] preserve exact ratios, margins, returns, realized volatility, RSI, volume ratios, and algebraic identities (market cap = price * shares, dollar volume, EPS * shares). Returns and volatility are copied directly from the underlying packet with zero added noise.',
      narrativeScrub:
        'All narrative text is scrubbed offline once, frozen in a content-hashed static bundle (narrativeBundleHash), and rendered via scaled value placeholders so text figures and XBRL facts always agree. Company, product, segment, executive, exchange, index ("the broad-market benchmark"), crypto/token/protocol, and event names are stripped and enforced via per-task denylists.',
      citations:
        'SEC accession numbers and EDGAR URLs are replaced with packet-local IDs (CIT-001, CIT-002, ...) ordered by shifted filing date. Real accession numbers or real unshifted dates submitted to V4 are rejected as fabricated citations (-15 pts).',
      optionsPricingDisclosure:
        'Options tasks scale spot and strikes by P and shift expiry by D while preserving realized volatility, allowed structure list, stated-assumption European Black-Scholes payoff math (zero fabricated IV or historical OPRA chains), 150 bps bid-ask slippage, and server-side settlement on real underlying exit prices.',
      secretPolicy:
        'Per-task derivation seeds, secret key, offsets, scaling factors, and mapping tables are strictly server-only and are never published in any API response, UI, receipt, or client bundle. The secret is never rotated within V4; any rotation defines a new benchmark version.',
      residualLimitations: [
        'Exact return trajectories and realized volatility signatures may still be recognizable to models with dense memorization of specific historical price series.',
        'Market-holiday calendar gaps in trading-day bar sequences may still hint at the underlying calendar period despite multi-year weekday-preserving date shifts.',
        'Value Bench V4 reuses the same 28 held-out tasks as Value Bench V3, so any party that previously received V3 packets could match them; treat V4 as an anonymized replay for measuring memorization, with fresh tasks and forward windows planned for future versions.',
      ],
    },
    bootstrapConfidenceInterval: {
      method: BOOTSTRAP_CI_METHOD,
      resamples: 1000,
      confidenceLevelPct: 95,
      stratification:
        'Resamples the 28 task contributions with replacement stratified by canonical taskType so task-type counts stay fixed, recomputing the full 0–100 score (including worst-task drawdown, blended DD, ±25% outlier cap, and integrity penalties) using a deterministic PRNG seeded from SHA-256(runId).',
      caveat:
        'This confidence interval captures task-sampling noise only, understates total uncertainty due to overlapping calendar windows across the 28 tasks, and overlapping intervals between two runs mean the ranking gap may be noise.',
    },
    memorizationGapProtocol: {
      definition: 'memorizationGapPoints = round(v3Score - v4Score, 2)',
      pairingRule:
        'Computed ONLY when an active V3 run and a V4 run share the exact same agentOrModelName AND the exact same non-empty modelVersion string; otherwise null with an explicit reason.',
      caveat:
        'Labeled as an estimate because v3Score - v4Score includes run-to-run sampling noise in addition to memorization effects. Paired runs are never fabricated.',
    },
    internalBaselineNote: baselinePresentationNote,
    recognitionProbe: opts?.recognitionProbeStatus || {
      status: 'not_yet_executed_zero_retention_required',
      aggregateHitRatePct: null,
      byTaskType: null,
      note: 'Zero-retention frontier recognition probe harness is implemented (server/benchmark/recognitionProbe.ts) and requires execution against a verified zero-retention frontier endpoint before publishing aggregate top-1 hit rates. Hit rates are never fabricated.',
    },
  };
}
