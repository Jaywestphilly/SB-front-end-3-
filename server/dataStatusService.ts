/**
 * Stock Bloc Data Freshness & Source Telemetry Service
 *
 * Tracks real in-process fetch outcomes for core feeds and Smart Money sources
 * (13F, Form 4 insider, House disclosures, Senate disclosures) with strict
 * honesty rules:
 *   - Never fabricate timestamps. A source never fetched in this process has
 *     last_successful_fetch: null and status: 'unavailable'.
 *   - Freshness thresholds are defined per source so aged data honestly reads
 *     'delayed' (stale: true), never 'fresh'.
 */

export type DataFreshnessStatus = 'fresh' | 'delayed' | 'unavailable';
export type ChamberAvailability = 'available' | 'unavailable';
export type TrackedSourceKey =
  | 'sec_13f'
  | 'form4_insider'
  | 'house_disclosures'
  | 'senate_disclosures';

export const FRESHNESS_THRESHOLDS_SECONDS = {
  market_open: 15 * 60,          // 15 minutes during US market hours
  market_extended: 30 * 60,      // 30 minutes during pre/post-market
  market_closed: 12 * 60 * 60,   // 12 hours when US equity markets are closed
  sec: 6 * 60 * 60,              // 6 hours for SEC EDGAR filings
  dyson: 6 * 60 * 60,            // 6 hours for orbital/launch telemetry
  news: 2 * 60 * 60,             // 2 hours for financial news (~5h old -> delayed)
  sec_13f: 12 * 60 * 60,         // 12 hours for Form 13F-HR holdings
  form4_insider: 6 * 60 * 60,    // 6 hours for Form 4 insider filings
  house_disclosures: 12 * 60 * 60,  // 12 hours for House Clerk PTR disclosures
  senate_disclosures: 12 * 60 * 60, // 12 hours for Senate eFD PTR disclosures
} as const;

export interface FeedStatusEntry {
  updated_at: string | null;
  last_successful_update: string | null;
  last_successful_fetch: string | null;
  source: string;
  data_age_seconds: number | null;
  threshold_seconds: number;
  status: DataFreshnessStatus;
  stale: boolean;
  market_status?: 'open' | 'closed' | 'extended-hours';
}

export interface TrackedSourceStatusEntry {
  key: TrackedSourceKey;
  label: string;
  source: string;
  last_successful_fetch: string | null;
  updated_at: string | null;
  data_age_seconds: number | null;
  threshold_seconds: number;
  status: DataFreshnessStatus;
  stale: boolean;
  attempted?: boolean;
  last_attempt_at?: string | null;
  chamberStatus?: ChamberAvailability;
  last_error?: string | null;
}

interface SourceFetchRecord {
  label: string;
  source: string;
  thresholdSeconds: number;
  isCongressional: boolean;
  lastSuccessfulFetch: string | null;
  lastAttemptAt: string | null;
  lastError: string | null;
  lastFetchFailed: boolean;
  chamberStatus?: ChamberAvailability;
}

function createInitialRegistry(): Record<TrackedSourceKey, SourceFetchRecord> {
  return {
    sec_13f: {
      label: '13F Institutional Holdings',
      source: 'SEC EDGAR Form 13F-HR',
      thresholdSeconds: FRESHNESS_THRESHOLDS_SECONDS.sec_13f,
      isCongressional: false,
      lastSuccessfulFetch: null,
      lastAttemptAt: null,
      lastError: null,
      lastFetchFailed: false,
    },
    form4_insider: {
      label: 'Form 4 Insider Trades',
      source: 'SEC EDGAR Form 4',
      thresholdSeconds: FRESHNESS_THRESHOLDS_SECONDS.form4_insider,
      isCongressional: false,
      lastSuccessfulFetch: null,
      lastAttemptAt: null,
      lastError: null,
      lastFetchFailed: false,
    },
    house_disclosures: {
      label: 'House Disclosures',
      source: 'U.S. House Clerk PTR',
      thresholdSeconds: FRESHNESS_THRESHOLDS_SECONDS.house_disclosures,
      isCongressional: true,
      lastSuccessfulFetch: null,
      lastAttemptAt: null,
      lastError: null,
      lastFetchFailed: false,
      chamberStatus: 'unavailable',
    },
    senate_disclosures: {
      label: 'Senate Disclosures',
      source: 'U.S. Senate eFD PTR',
      thresholdSeconds: FRESHNESS_THRESHOLDS_SECONDS.senate_disclosures,
      isCongressional: true,
      lastSuccessfulFetch: null,
      lastAttemptAt: null,
      lastError: null,
      lastFetchFailed: false,
      chamberStatus: 'unavailable',
    },
  };
}

let sourceRegistry: Record<TrackedSourceKey, SourceFetchRecord> = createInitialRegistry();

export function resetSourceFetchRegistry(): void {
  sourceRegistry = createInitialRegistry();
}

export function normalizeIsoTimestamp(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Date.parse(trimmed);
  if (Number.isNaN(parsed)) return null;
  return new Date(parsed).toISOString();
}

export function getMarketThresholdSeconds(
  marketStatus?: 'open' | 'closed' | 'extended-hours'
): number {
  if (marketStatus === 'open') return FRESHNESS_THRESHOLDS_SECONDS.market_open;
  if (marketStatus === 'extended-hours') return FRESHNESS_THRESHOLDS_SECONDS.market_extended;
  return FRESHNESS_THRESHOLDS_SECONDS.market_closed;
}

export function evaluateFeedFreshness(params: {
  updatedAt: string | null | undefined;
  lastSuccessfulUpdate?: string | null | undefined;
  source: string;
  thresholdSeconds: number;
  nowMs?: number;
  unavailable?: boolean;
  explicitDelayed?: boolean;
  marketStatus?: 'open' | 'closed' | 'extended-hours';
}): FeedStatusEntry {
  const nowMs = params.nowMs ?? Date.now();
  const validUpdated = normalizeIsoTimestamp(params.updatedAt);
  const validLastSuccess =
    normalizeIsoTimestamp(params.lastSuccessfulUpdate) ?? validUpdated;
  const effectiveTs = validLastSuccess ?? validUpdated;

  if (!effectiveTs || params.unavailable) {
    const age = effectiveTs
      ? Math.max(0, Math.floor((nowMs - Date.parse(effectiveTs)) / 1000))
      : null;
    return {
      updated_at: validUpdated,
      last_successful_update: validLastSuccess,
      last_successful_fetch: validLastSuccess,
      source: params.source,
      data_age_seconds: age,
      threshold_seconds: params.thresholdSeconds,
      status: 'unavailable',
      stale: true,
      ...(params.marketStatus ? { market_status: params.marketStatus } : {}),
    };
  }

  const ageSeconds = Math.max(0, Math.floor((nowMs - Date.parse(effectiveTs)) / 1000));
  const isDelayed = Boolean(params.explicitDelayed) || ageSeconds > params.thresholdSeconds;

  return {
    updated_at: validUpdated ?? effectiveTs,
    last_successful_update: validLastSuccess ?? effectiveTs,
    last_successful_fetch: validLastSuccess ?? effectiveTs,
    source: params.source,
    data_age_seconds: ageSeconds,
    threshold_seconds: params.thresholdSeconds,
    status: isDelayed ? 'delayed' : 'fresh',
    stale: isDelayed,
    ...(params.marketStatus ? { market_status: params.marketStatus } : {}),
  };
}

export function recordSourceFetchSuccess(
  key: TrackedSourceKey,
  timestampIso?: string,
  sourceOverride?: string
): void {
  const rec = sourceRegistry[key];
  if (!rec) return;
  const validTs = normalizeIsoTimestamp(timestampIso) ?? new Date().toISOString();
  rec.lastSuccessfulFetch = validTs;
  rec.lastAttemptAt = validTs;
  rec.lastError = null;
  rec.lastFetchFailed = false;
  if (sourceOverride) {
    rec.source = sourceOverride;
  }
  if (rec.isCongressional) {
    rec.chamberStatus = 'available';
  }
}

export function recordSourceFetchFailure(
  key: TrackedSourceKey,
  errorMessage?: string,
  attemptIso?: string
): void {
  const rec = sourceRegistry[key];
  if (!rec) return;
  rec.lastAttemptAt = normalizeIsoTimestamp(attemptIso) ?? new Date().toISOString();
  rec.lastError = errorMessage || 'Upstream fetch failed';
  rec.lastFetchFailed = true;
  if (rec.isCongressional) {
    rec.chamberStatus = 'unavailable';
  }
}

export function getTrackedSourceStatus(
  key: TrackedSourceKey,
  nowMs: number = Date.now()
): TrackedSourceStatusEntry {
  const rec = sourceRegistry[key];
  if (!rec.lastSuccessfulFetch) {
    return {
      key,
      label: rec.label,
      source: rec.source,
      last_successful_fetch: null,
      updated_at: null,
      data_age_seconds: null,
      threshold_seconds: rec.thresholdSeconds,
      status: 'unavailable',
      stale: true,
      attempted: Boolean(rec.lastAttemptAt),
      last_attempt_at: rec.lastAttemptAt,
      ...(rec.isCongressional ? { chamberStatus: 'unavailable' as ChamberAvailability } : {}),
      ...(rec.lastError ? { last_error: rec.lastError } : {}),
    };
  }

  const ageSeconds = Math.max(
    0,
    Math.floor((nowMs - Date.parse(rec.lastSuccessfulFetch)) / 1000)
  );
  const isDelayed = rec.lastFetchFailed || ageSeconds > rec.thresholdSeconds;
  const status: DataFreshnessStatus = isDelayed ? 'delayed' : 'fresh';

  return {
    key,
    label: rec.label,
    source: rec.source,
    last_successful_fetch: rec.lastSuccessfulFetch,
    updated_at: rec.lastSuccessfulFetch,
    data_age_seconds: ageSeconds,
    threshold_seconds: rec.thresholdSeconds,
    status,
    stale: isDelayed,
    attempted: Boolean(rec.lastAttemptAt || rec.lastSuccessfulFetch),
    last_attempt_at: rec.lastAttemptAt ?? rec.lastSuccessfulFetch,
    ...(rec.isCongressional
      ? {
          chamberStatus: (rec.lastFetchFailed
            ? 'unavailable'
            : rec.chamberStatus ?? 'available') as ChamberAvailability,
        }
      : {}),
    ...(rec.lastError ? { last_error: rec.lastError } : {}),
  };
}

export const UPSTREAM_FAILURE_COOLDOWN_MS = 5 * 60 * 1000;

/**
 * Returns true when a tracked upstream source is unavailable — matching /api/data-status:
 * either no successful fetch has ever been recorded (status === 'unavailable'), or
 * a fetch failure occurred without a subsequent recovery within the cooldown window.
 * Used to return free HTTP 503 before issuing x402 402 challenges.
 */
export function isTrackedSourceKnownUnavailable(
  key: TrackedSourceKey,
  nowMs: number = Date.now(),
  cooldownMs: number = UPSTREAM_FAILURE_COOLDOWN_MS
): boolean {
  const rec = sourceRegistry[key];
  if (!rec) return true;
  // Mirrors getTrackedSourceStatus(): if no successful fetch exists, /api/data-status reports 'unavailable'
  if (!rec.lastSuccessfulFetch) return true;
  if (!rec.lastFetchFailed) return false;
  if (!rec.lastAttemptAt) return true;
  const attemptMs = Date.parse(rec.lastAttemptAt);
  if (Number.isNaN(attemptMs)) return true;
  const successMs = Date.parse(rec.lastSuccessfulFetch);
  if (!Number.isNaN(successMs) && successMs > attemptMs) {
    return false;
  }
  return nowMs - attemptMs <= cooldownMs;
}

export function getTrackedSourceError(key: TrackedSourceKey): string | null {
  return sourceRegistry[key]?.lastError ?? null;
}

export function getTrackedSourcesSnapshot(
  nowMs: number = Date.now()
): Record<TrackedSourceKey, TrackedSourceStatusEntry> {
  return {
    sec_13f: getTrackedSourceStatus('sec_13f', nowMs),
    form4_insider: getTrackedSourceStatus('form4_insider', nowMs),
    house_disclosures: getTrackedSourceStatus('house_disclosures', nowMs),
    senate_disclosures: getTrackedSourceStatus('senate_disclosures', nowMs),
  };
}
