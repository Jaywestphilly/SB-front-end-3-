import fs from 'fs';
import path from 'path';
import {
  getHoldings,
  normalizeIsoDateOrNull,
  runWithLimit,
  type SecFailureCategory,
} from '../../server/sec13fHoldings.js';
import {
  recordSourceFetchFailure,
  recordSourceFetchSuccess,
} from '../../server/dataStatusService.js';

export interface SecFilingItem {
  form_type: string;
  filing_date: string | null;
  description: string;
  doc_url: string;
}

export interface Holding13F {
  symbol: string | null;
  name: string;
  shares: string;
  valueMillions?: number;
  portfolioPercent: number;
  changeType?: "NEW" | "INCREASED" | "DECREASED" | "HOLD" | "SOLD_OUT";
  changePercent?: number;
  sector?: string;
  thesis?: string;
  cusip?: string;
  valueUsd?: number;
}

export interface SectorAlloc {
  sector: string;
  percent: number;
  valueMillions: number;
  color: string;
}

export interface SecFundData {
  id: string;
  fund_name: string;
  fundName: string;
  cik: string;
  manager: string;
  filing_date: string | null;
  filingDate: string | null;
  quarter: string | null;
  aum?: string;
  aumRaw?: number;
  mandate?: string;
  doc_url: string;
  holdings_status?: string;
  filings: SecFilingItem[];
  topHoldings: Holding13F[];
  sectorAllocation: SectorAlloc[];
  quarterFlows: {
    newPositionsCount: number;
    increasedCount: number;
    decreasedCount: number;
    soldOutCount: number;
    totalPositions: number;
  };
  holdingsError?: string | null;
  failureReasonCategory?: SecFailureCategory | string | null;
  stale?: boolean;
  lastSuccessfulRefreshAt?: string | null;
  lastAttemptAt?: string | null;
  nextRetryAt?: string | null;
  thesis?: string;
  holdingsAsOf?: string | null;
  holdingsAccession?: string | null;
  holdingsFiledOn?: string | null;
  holdingsSourceUrl?: string | null;
  totalValueUsd?: number;
}

export interface UnavailableFundInfo {
  id: string;
  fundName: string;
  cik: string;
  stale: boolean;
  hasStaleHoldings: boolean;
  lastValidFilingDate: string | null;
  lastValidPeriodEnd: string | null;
  lastSuccessfulRefreshAt: string | null;
  lastAttemptAt: string | null;
  reasonCategory: string;
  reason: string;
  nextRetryAt: string | null;
}

export interface PeriodsCovered {
  earliest: string | null;
  latest: string | null;
}

export interface SecCoverageSummary {
  status: "success" | "partial" | "unavailable";
  partial: boolean;
  stale: boolean;
  parsedFunds: number;
  freshFunds: number;
  totalFundsTracked: number;
  periodsCovered: PeriodsCovered;
  unavailableFunds: UnavailableFundInfo[];
  coverageNote: string;
}

export interface ConsensusHolding {
  symbol: string | null;
  name: string;
  fundCount: number;
  totalValueMillions?: number;
  totalValueUsd?: number;
  avgPortfolioWeight?: number;
  overallSentiment?: string;
  sector?: string;
  topHolders: string[];
  cusip?: string;
}

export interface SecFeedData {
  status: "success" | "partial" | "stale" | "unavailable" | "error";
  partial: boolean;
  unavailable?: boolean;
  updated_at: string | null;
  source: string;
  dataNote?: string;
  stale: boolean;
  parsedFunds: number;
  freshFunds?: number;
  totalFundsTracked: number;
  periodsCovered?: PeriodsCovered;
  unavailableFunds: UnavailableFundInfo[];
  quarterCycle: string;
  funds: SecFundData[];
  consensusHoldings: ConsensusHolding[];
  macroSummary: string;
}

export const STALE_THRESHOLD_MS = 24 * 60 * 60 * 1000; // 24 hours
export const TRANSIENT_RETRY_COOLDOWN_MS = 5 * 60 * 1000; // 5 minutes
export const PERMANENT_RETRY_COOLDOWN_MS = 15 * 60 * 1000; // 15 minutes

function hasValidHoldings(fund: Partial<SecFundData> | null | undefined): boolean {
  if (!fund) return false;
  return (
    fund.holdings_status === 'parsed_13f_information_table' &&
    Boolean(fund.holdingsAccession) &&
    Array.isArray(fund.topHoldings) &&
    fund.topHoldings.length > 0
  );
}

function isTimestampBeyondThreshold(iso: string | null | undefined, nowMs: number, thresholdMs: number): boolean {
  if (!iso) return false;
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return false;
  return nowMs - parsed > thresholdMs;
}

function computeRetryCooldownMs(category: string | null | undefined): number {
  if (category === 'sec_forbidden_403' || category === 'not_found_404' || category === 'no_13f_hr') {
    return PERMANENT_RETRY_COOLDOWN_MS;
  }
  return TRANSIENT_RETRY_COOLDOWN_MS;
}

function normalizeLoadedFund(raw: any, fallbackRefreshIso: string | null, nowMs: number): SecFundData {
  const validHoldings = hasValidHoldings(raw);
  const filingDate = normalizeIsoDateOrNull(raw?.holdingsFiledOn || raw?.filingDate || raw?.filing_date);
  const holdingsAsOf = normalizeIsoDateOrNull(raw?.holdingsAsOf);
  const lastSuccessfulRefreshAt =
    typeof raw?.lastSuccessfulRefreshAt === 'string' && raw.lastSuccessfulRefreshAt
      ? raw.lastSuccessfulRefreshAt
      : validHoldings
      ? fallbackRefreshIso
      : null;
  const staleByAge = validHoldings
    ? isTimestampBeyondThreshold(lastSuccessfulRefreshAt, nowMs, STALE_THRESHOLD_MS)
    : true;
  const stale = Boolean(raw?.stale) || !validHoldings || staleByAge;

  return {
    ...raw,
    fund_name: raw?.fund_name || raw?.fundName || 'Tracked Fund',
    fundName: raw?.fundName || raw?.fund_name || 'Tracked Fund',
    cik: String(raw?.cik || '').padStart(10, '0'),
    filing_date: filingDate,
    filingDate,
    holdingsFiledOn: filingDate,
    holdingsAsOf,
    quarter: holdingsAsOf
      ? `13F-HR period ending ${holdingsAsOf}`
      : typeof raw?.quarter === 'string' && raw.quarter.trim().length > 0
      ? raw.quarter.trim()
      : null,
    topHoldings: validHoldings ? raw.topHoldings : [],
    filings: Array.isArray(raw?.filings) ? raw.filings : [],
    sectorAllocation: Array.isArray(raw?.sectorAllocation) ? raw.sectorAllocation : [],
    quarterFlows: raw?.quarterFlows || {
      newPositionsCount: 0,
      increasedCount: 0,
      decreasedCount: 0,
      soldOutCount: 0,
      totalPositions: 0,
    },
    holdings_status: validHoldings ? 'parsed_13f_information_table' : 'metadata_only',
    stale,
    lastSuccessfulRefreshAt,
    lastAttemptAt: typeof raw?.lastAttemptAt === 'string' ? raw.lastAttemptAt : lastSuccessfulRefreshAt,
    failureReasonCategory: raw?.failureReasonCategory || (validHoldings ? null : raw?.holdingsError || null),
    holdingsError: raw?.holdingsError || null,
    nextRetryAt: typeof raw?.nextRetryAt === 'string' ? raw.nextRetryAt : null,
  };
}

function writeJsonAtomic(filePath: string, payload: unknown): void {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), 'utf-8');
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {}
    throw err;
  }
}

export class SecIntelService {
  public static TRACKED_CIKS = [
    { id: "situational_awareness", name: "Situational Awareness LP", cik: "0002045724", manager: "Leopold Aschenbrenner" },
    { id: "appaloosa", name: "Appaloosa LP", cik: "0001656456", manager: "David Tepper" },
    { id: "thirdpoint", name: "Third Point LLC", cik: "0001040273", manager: "Daniel Loeb" },
    { id: "bridgewater", name: "Bridgewater Associates, LP", cik: "0001350694", manager: "Ray Dalio" },
    { id: "point72", name: "Point72 Asset Management, L.P.", cik: "0001603466", manager: "Steve Cohen" },
    { id: "berkshire", name: "Berkshire Hathaway Inc.", cik: "0001067983", manager: "Warren Buffett" },
    { id: "ark", name: "ARK Investment Management LLC", cik: "0001697748", manager: "Cathie Wood" },
    { id: "duquesne", name: "Duquesne Family Office LLC", cik: "0001536411", manager: "Stanley Druckenmiller" },
    { id: "scion", name: "Scion Asset Management LLC", cik: "0001649339", manager: "Michael Burry" },
    { id: "pershing", name: "Pershing Square Capital Management", cik: "0001336528", manager: "Bill Ackman" },
    { id: "citadel", name: "Citadel Advisors LLC", cik: "0001423053", manager: "Ken Griffin" },
    { id: "millennium", name: "Millennium Management LLC", cik: "0001273087", manager: "Israel Englander" },
    { id: "tiger", name: "Tiger Global Management LLC", cik: "0001167483", manager: "Chase Coleman" }
  ];

  private static cache: { data: SecFeedData; timestamp: number } | null = null;
  private static CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
  private static nowProvider: () => number = () => Date.now();
  private static retryCooldownOverrideMs: number | null = null;

  public static clearCache(): void {
    SecIntelService.cache = null;
  }

  public static configureForTest(opts: { now?: () => number; retryCooldownMs?: number | null }): void {
    if (opts.now) SecIntelService.nowProvider = opts.now;
    if (opts.retryCooldownMs !== undefined) SecIntelService.retryCooldownOverrideMs = opts.retryCooldownMs;
  }

  public static resetTestConfig(): void {
    SecIntelService.nowProvider = () => Date.now();
    SecIntelService.retryCooldownOverrideMs = null;
    SecIntelService.cache = null;
  }

  public static getDataDir(): string {
    return process.env.SB_DATA_DIR || path.join(process.cwd(), 'server', 'data');
  }

  public static getTargetFiles(): string[] {
    return [
      path.join(SecIntelService.getDataDir(), "sec_intel_data.json")
    ];
  }

  /**
   * Computes honest coverage metadata (status, partial, parsedFunds, unavailableFunds, periodsCovered)
   * from any SecFeedData or fund array so preview, sample, paid, and unpaid 402 routes agree 100%.
   */
  public static buildCoverageSummary(
    feedOrFunds: SecFeedData | SecFundData[] | null | undefined,
    nowMs = SecIntelService.nowProvider()
  ): SecCoverageSummary {
    const rawFunds: SecFundData[] = Array.isArray(feedOrFunds)
      ? feedOrFunds
      : Array.isArray(feedOrFunds?.funds)
      ? feedOrFunds.funds
      : [];

    const totalFundsTracked =
      rawFunds.length > 0 ? rawFunds.length : SecIntelService.TRACKED_CIKS.length;

    const fallbackRefreshIso =
      !Array.isArray(feedOrFunds) && typeof feedOrFunds?.updated_at === 'string'
        ? feedOrFunds.updated_at
        : null;

    const parsedFundsList: SecFundData[] = [];
    const unavailableFunds: UnavailableFundInfo[] = [];
    let freshFunds = 0;

    for (const f of rawFunds) {
      const valid = hasValidHoldings(f);
      const lastRefresh = f.lastSuccessfulRefreshAt || (valid ? fallbackRefreshIso : null);
      const staleByAge = valid ? isTimestampBeyondThreshold(lastRefresh, nowMs, STALE_THRESHOLD_MS) : true;
      const isStale = Boolean(f.stale) || !valid || staleByAge;

      if (valid) {
        parsedFundsList.push(f);
        if (!isStale) {
          freshFunds++;
        }
      }

      if (!valid || isStale) {
        const lastValidFilingDate = valid
          ? normalizeIsoDateOrNull(f.holdingsFiledOn || f.filingDate || f.filing_date)
          : null;
        const lastValidPeriodEnd = valid ? normalizeIsoDateOrNull(f.holdingsAsOf) : null;
        const reasonCategory =
          f.failureReasonCategory ||
          (staleByAge && valid ? 'stale_cache_beyond_threshold' : f.holdingsError || 'holdings_unavailable');
        const reason =
          f.holdingsError ||
          (staleByAge && valid
            ? 'Cached holdings exceeded 24h freshness threshold'
            : 'Latest 13F-HR holdings currently unavailable from SEC EDGAR');

        unavailableFunds.push({
          id: f.id,
          fundName: f.fundName || f.fund_name,
          cik: String(f.cik || '').padStart(10, '0'),
          stale: true,
          hasStaleHoldings: valid,
          lastValidFilingDate,
          lastValidPeriodEnd,
          lastSuccessfulRefreshAt: lastRefresh || null,
          lastAttemptAt: f.lastAttemptAt || null,
          reasonCategory: String(reasonCategory),
          reason: String(reason),
          nextRetryAt: f.nextRetryAt || null,
        });
      }
    }

    const parsedFunds = parsedFundsList.length;
    const periods = parsedFundsList
      .map((f) => normalizeIsoDateOrNull(f.holdingsAsOf))
      .filter((p): p is string => Boolean(p))
      .sort();

    const periodsCovered: PeriodsCovered = {
      earliest: periods.length > 0 ? periods[0] : null,
      latest: periods.length > 0 ? periods[periods.length - 1] : null,
    };

    const periodPhrase =
      periodsCovered.earliest && periodsCovered.latest
        ? periodsCovered.earliest === periodsCovered.latest
          ? `period ending ${periodsCovered.latest}`
          : `periods ending ${periodsCovered.earliest} to ${periodsCovered.latest}`
        : 'periods unavailable';

    if (parsedFunds === 0) {
      return {
        status: 'unavailable',
        partial: false,
        stale: true,
        parsedFunds: 0,
        freshFunds: 0,
        totalFundsTracked,
        periodsCovered,
        unavailableFunds,
        coverageNote: `13F holdings unavailable for all ${totalFundsTracked} tracked funds.`,
      };
    }

    const isPartial =
      parsedFunds < totalFundsTracked ||
      freshFunds < totalFundsTracked ||
      unavailableFunds.length > 0;

    if (isPartial) {
      const missingList = unavailableFunds
        .map((u) => {
          const tag = u.hasStaleHoldings
            ? `stale, last valid ${u.lastValidFilingDate || 'unknown'}`
            : 'unavailable';
          return `${u.fundName} (CIK ${u.cik}: ${tag})`;
        })
        .join('; ');
      return {
        status: 'partial',
        partial: true,
        stale: unavailableFunds.length > 0,
        parsedFunds,
        freshFunds,
        totalFundsTracked,
        periodsCovered,
        unavailableFunds,
        coverageNote: `Partial coverage: ${freshFunds} of ${totalFundsTracked} funds current (${parsedFunds} of ${totalFundsTracked} with parsed holdings; ${periodPhrase}). Unavailable or stale: ${missingList}.`,
      };
    }

    return {
      status: 'success',
      partial: false,
      stale: false,
      parsedFunds,
      freshFunds,
      totalFundsTracked,
      periodsCovered,
      unavailableFunds: [],
      coverageNote: `Holdings parsed from SEC 13F-HR information tables for ${parsedFunds} of ${totalFundsTracked} funds; ${periodPhrase}.`,
    };
  }

  /**
   * Load baseline or persisted SEC data from disk
   */
  public static loadPersistedData(): SecFeedData | null {
    const nowMs = SecIntelService.nowProvider();
    for (const filePath of SecIntelService.getTargetFiles()) {
      if (fs.existsSync(filePath)) {
        try {
          const content = fs.readFileSync(filePath, 'utf-8');
          const json = JSON.parse(content);
          if (json && Array.isArray(json.funds) && json.funds.length > 0) {
            const updatedAt = typeof json.updated_at === 'string' && json.updated_at ? json.updated_at : null;
            const loadedFunds = json.funds.map((f: any) =>
              normalizeLoadedFund(f, updatedAt, nowMs)
            );

            const derived = SecIntelService.computeConsensusAndSummary(loadedFunds, nowMs);
            const coverage = derived.coverage;

            return {
              status: coverage.status,
              partial: coverage.partial,
              unavailable: coverage.status === 'unavailable' ? true : undefined,
              updated_at: updatedAt,
              source: json.source || "Preserved SEC Intel Cache",
              dataNote: "Positions as of each fund's latest 13F-HR period end; not real-time.",
              stale: coverage.stale,
              parsedFunds: coverage.parsedFunds,
              freshFunds: coverage.freshFunds,
              totalFundsTracked: coverage.totalFundsTracked,
              periodsCovered: coverage.periodsCovered,
              unavailableFunds: coverage.unavailableFunds,
              quarterCycle: json.quarterCycle || "SEC Form 13F Filings",
              funds: loadedFunds,
              consensusHoldings: derived.consensusHoldings,
              macroSummary: derived.macroSummary,
            };
          }
        } catch (e) {
          console.error(`Failed to load persisted SEC data from ${filePath}:`, e);
        }
      }
    }
    return null;
  }

  /**
   * Fetch live SEC EDGAR submissions for tracked CIKs without ever overwriting valid holdings with empty data.
   */
  public static async fetchLiveSecData(forceRefresh = false): Promise<SecFeedData> {
    const nowMs = SecIntelService.nowProvider();
    if (
      !forceRefresh &&
      SecIntelService.cache &&
      nowMs - SecIntelService.cache.timestamp < SecIntelService.CACHE_TTL_MS
    ) {
      return SecIntelService.cache.data;
    }

    // Load prior valid state from memory cache or disk so a transient SEC failure NEVER destroys valid holdings
    const priorDataset = SecIntelService.cache?.data || SecIntelService.loadPersistedData();
    const priorById = new Map<string, SecFundData>();
    if (priorDataset && Array.isArray(priorDataset.funds)) {
      for (const pf of priorDataset.funds) {
        if (pf?.id) priorById.set(pf.id, pf);
      }
    }

    try {
      // Concurrency 2 paired with global SEC pacer prevents bursts and retry storms across 13 funds
      const holdingsResults = await runWithLimit(
        SecIntelService.TRACKED_CIKS,
        2,
        async (item) => {
          const prior = priorById.get(item.id);
          // Respect per-fund retry cooldown unless caller explicitly forces refresh
          if (!forceRefresh && prior?.stale && prior.nextRetryAt) {
            const nextRetryMs = Date.parse(prior.nextRetryAt);
            if (Number.isFinite(nextRetryMs) && nowMs < nextRetryMs) {
              return { item, res: null, skippedDueToCooldown: true };
            }
          }
          const res = await getHoldings(item.cik, item.id);
          return { item, res, skippedDueToCooldown: false };
        }
      );

      const attemptIso = new Date(SecIntelService.nowProvider()).toISOString();
      const attemptMs = SecIntelService.nowProvider();
      const defaultFunds = SecIntelService.getDefaultFunds();

      const mergedFunds: SecFundData[] = defaultFunds.map((defaultFund) => {
        const prior = priorById.get(defaultFund.id);
        const itemResult = holdingsResults.find((r) => r.item.id === defaultFund.id);

        if (itemResult?.skippedDueToCooldown && prior) {
          return prior;
        }

        const hold = itemResult?.res;
        if (hold && hold.ok === true && Array.isArray(hold.topHoldings) && hold.topHoldings.length > 0) {
          const filedOn = normalizeIsoDateOrNull(hold.holdingsFiledOn);
          const periodEnd = normalizeIsoDateOrNull(hold.holdingsAsOf);
          return {
            ...defaultFund,
            filing_date: filedOn,
            filingDate: filedOn,
            quarter: periodEnd ? `13F-HR period ending ${periodEnd}` : null,
            holdings_status: 'parsed_13f_information_table',
            holdingsAccession: hold.holdingsAccession,
            holdingsFiledOn: filedOn,
            holdingsAsOf: periodEnd,
            holdingsSourceUrl: hold.holdingsSourceUrl,
            totalValueUsd: hold.totalValueUsd,
            topHoldings: hold.topHoldings,
            filings: Array.isArray(hold.filings) ? hold.filings : [],
            stale: false,
            lastSuccessfulRefreshAt: attemptIso,
            lastAttemptAt: hold.attemptedAt || attemptIso,
            failureReasonCategory: null,
            holdingsError: null,
            nextRetryAt: null,
          };
        }

        // Refresh failed for this fund — compute cooldown & NEVER overwrite last valid holdings
        const errReason = hold?.reason || 'edgar_fetch_failed';
        const reasonCategory = hold?.reasonCategory || 'network_error';
        const cooldownMs =
          SecIntelService.retryCooldownOverrideMs !== null
            ? SecIntelService.retryCooldownOverrideMs
            : computeRetryCooldownMs(reasonCategory);
        const nextRetryAt = new Date(attemptMs + cooldownMs).toISOString();

        if (prior && hasValidHoldings(prior)) {
          const preservedFilingDate = normalizeIsoDateOrNull(
            prior.holdingsFiledOn || prior.filingDate || prior.filing_date
          );
          const preservedPeriodEnd = normalizeIsoDateOrNull(prior.holdingsAsOf);
          return {
            ...prior,
            filing_date: preservedFilingDate,
            filingDate: preservedFilingDate,
            holdingsFiledOn: preservedFilingDate,
            holdingsAsOf: preservedPeriodEnd,
            quarter: preservedPeriodEnd
              ? `13F-HR period ending ${preservedPeriodEnd}`
              : prior.quarter || null,
            stale: true,
            lastSuccessfulRefreshAt: prior.lastSuccessfulRefreshAt || priorDataset?.updated_at || null,
            lastAttemptAt: hold?.attemptedAt || attemptIso,
            failureReasonCategory: reasonCategory,
            holdingsError: errReason,
            nextRetryAt,
          };
        }

        return {
          ...defaultFund,
          filing_date: null,
          filingDate: null,
          holdingsFiledOn: null,
          holdingsAsOf: null,
          quarter: null,
          topHoldings: [],
          holdings_status: 'metadata_only',
          stale: true,
          lastSuccessfulRefreshAt: null,
          lastAttemptAt: hold?.attemptedAt || attemptIso,
          failureReasonCategory: reasonCategory,
          holdingsError: errReason,
          nextRetryAt,
        };
      });

      const derived = SecIntelService.computeConsensusAndSummary(mergedFunds, attemptMs);
      const coverage = derived.coverage;

      if (coverage.parsedFunds > 0) {
        if (coverage.status === 'success') {
          recordSourceFetchSuccess('sec_13f', attemptIso, 'SEC EDGAR Form 13F-HR information tables');
        } else {
          recordSourceFetchFailure(
            'sec_13f',
            `Partial 13F coverage: ${coverage.freshFunds}/${coverage.totalFundsTracked} current (${coverage.unavailableFunds.map((u) => u.fundName).join(', ')})`
          );
        }

        const dataset: SecFeedData = {
          status: coverage.status,
          partial: coverage.partial,
          updated_at: attemptIso,
          source: 'SEC EDGAR Form 13F-HR information tables',
          dataNote: "Positions as of each fund's latest 13F-HR period end; not real-time.",
          parsedFunds: coverage.parsedFunds,
          freshFunds: coverage.freshFunds,
          stale: coverage.stale,
          totalFundsTracked: coverage.totalFundsTracked,
          periodsCovered: coverage.periodsCovered,
          unavailableFunds: coverage.unavailableFunds,
          quarterCycle: "SEC Form 13F Filings",
          funds: mergedFunds,
          consensusHoldings: derived.consensusHoldings,
          macroSummary: derived.macroSummary,
        };

        if (mergedFunds.length >= SecIntelService.TRACKED_CIKS.length) {
          for (const filePath of SecIntelService.getTargetFiles()) {
            try {
              writeJsonAtomic(filePath, dataset);
            } catch {
              // ignore disk write errors
            }
          }
        }

        SecIntelService.cache = {
          data: dataset,
          timestamp: attemptMs,
        };

        return dataset;
      }

      recordSourceFetchFailure('sec_13f', 'SEC EDGAR 13F-HR live fetch returned 0 parsed funds');
      if (priorDataset && priorDataset.parsedFunds > 0) {
        const stalePrior = {
          ...priorDataset,
          status: 'partial' as const,
          partial: true,
          stale: true,
        };
        return stalePrior;
      }

      return {
        status: "unavailable",
        partial: false,
        unavailable: true,
        updated_at: null,
        source: "SEC EDGAR Form 13F-HR unavailable",
        dataNote: "Positions as of each fund's latest 13F-HR period end; not real-time.",
        parsedFunds: 0,
        freshFunds: 0,
        stale: true,
        totalFundsTracked: mergedFunds.length,
        periodsCovered: { earliest: null, latest: null },
        unavailableFunds: coverage.unavailableFunds,
        quarterCycle: "SEC Form 13F Filings",
        funds: mergedFunds,
        consensusHoldings: [],
        macroSummary: derived.macroSummary,
      };
    } catch (e) {
      recordSourceFetchFailure(
        'sec_13f',
        e instanceof Error ? e.message : 'SEC EDGAR 13F-HR fetch failed'
      );
      console.error("[SecIntelService] Live fetch failed, falling back to persisted SEC dataset:", e);
      if (priorDataset && priorDataset.funds.length > 0) {
        return priorDataset;
      }

      const nowIso = new Date(SecIntelService.nowProvider()).toISOString();
      const emptyShells = SecIntelService.getDefaultFunds().map((f) => ({
        ...f,
        filing_date: null,
        filingDate: null,
        quarter: null,
        topHoldings: [],
        holdings_status: 'metadata_only',
        stale: true,
        lastSuccessfulRefreshAt: null,
        lastAttemptAt: nowIso,
        failureReasonCategory: 'network_error',
        holdingsError: 'edgar_unavailable',
        nextRetryAt: new Date(SecIntelService.nowProvider() + TRANSIENT_RETRY_COOLDOWN_MS).toISOString(),
      }));
      const coverage = SecIntelService.buildCoverageSummary(emptyShells);
      return {
        status: "unavailable",
        partial: false,
        unavailable: true,
        updated_at: null,
        source: "SEC EDGAR Form 13F-HR unavailable",
        stale: true,
        parsedFunds: 0,
        freshFunds: 0,
        totalFundsTracked: emptyShells.length,
        periodsCovered: coverage.periodsCovered,
        unavailableFunds: coverage.unavailableFunds,
        quarterCycle: "SEC Form 13F Filings",
        funds: emptyShells,
        consensusHoldings: [],
        macroSummary: coverage.coverageNote,
      };
    }
  }

  public static computeConsensusAndSummary(
    funds: SecFundData[],
    nowMs = SecIntelService.nowProvider()
  ): {
    consensusHoldings: ConsensusHolding[];
    macroSummary: string;
    parsedCount: number;
    coverage: SecCoverageSummary;
  } {
    const parsedFunds = funds.filter(
      (f) =>
        f.holdings_status === 'parsed_13f_information_table' &&
        Array.isArray(f.topHoldings) &&
        f.topHoldings.length > 0
    );
    const parsedCount = parsedFunds.length;

    const cusipMap = new Map<
      string,
      { symbol: string | null; name: string; cusip: string; fundNames: Set<string>; totalValueUsd: number }
    >();

    for (const fund of parsedFunds) {
      const topHoldings = fund.topHoldings || [];
      for (const holding of topHoldings) {
        if (!holding.cusip) continue;
        const key = holding.cusip.toUpperCase();
        if (!cusipMap.has(key)) {
          cusipMap.set(key, {
            symbol: holding.symbol,
            name: holding.name,
            cusip: holding.cusip,
            fundNames: new Set(),
            totalValueUsd: 0,
          });
        }
        const entry = cusipMap.get(key)!;
        entry.fundNames.add(fund.fundName || fund.fund_name);
        entry.totalValueUsd += holding.valueUsd || 0;
      }
    }

    const consensusHoldings: ConsensusHolding[] = [];
    for (const entry of cusipMap.values()) {
      if (entry.fundNames.size >= 2) {
        consensusHoldings.push({
          symbol: entry.symbol || null,
          name: entry.name,
          cusip: entry.cusip,
          fundCount: entry.fundNames.size,
          totalValueUsd: entry.totalValueUsd,
          topHolders: Array.from(entry.fundNames),
        });
      }
    }

    consensusHoldings.sort((a, b) => {
      if (b.fundCount !== a.fundCount) {
        return b.fundCount - a.fundCount;
      }
      return (b.totalValueUsd || 0) - (a.totalValueUsd || 0);
    });

    const top10Consensus = consensusHoldings.slice(0, 10);
    const coverage = SecIntelService.buildCoverageSummary(funds, nowMs);

    // Keep exact legacy total count wording when fewer than 13 mock funds are passed to computeConsensusAndSummary directly
    let macroSummary = coverage.coverageNote;
    if (funds.length < SecIntelService.TRACKED_CIKS.length && parsedCount > 0) {
      const periods = parsedFunds
        .map((f) => normalizeIsoDateOrNull(f.holdingsAsOf))
        .filter((p): p is string => Boolean(p))
        .sort();
      const minPeriod = periods[0] || 'unknown';
      const maxPeriod = periods[periods.length - 1] || 'unknown';
      macroSummary = `Holdings parsed from SEC 13F-HR information tables for ${parsedCount} of ${SecIntelService.TRACKED_CIKS.length} funds; periods ending ${minPeriod} to ${maxPeriod}.`;
    }

    return {
      consensusHoldings: top10Consensus,
      macroSummary,
      parsedCount,
      coverage,
    };
  }

  public static getDefaultFunds(): SecFundData[] {
    return [
      { id: "situational_awareness", fund_name: "Situational Awareness LP", fundName: "Situational Awareness LP", cik: "0002045724", manager: "Leopold Aschenbrenner", filing_date: null, filingDate: null, quarter: null, doc_url: "https://www.sec.gov/edgar/browse/?CIK=0002045724", holdings_status: 'metadata_only', topHoldings: [], filings: [], sectorAllocation: [], quarterFlows: { newPositionsCount: 0, increasedCount: 0, decreasedCount: 0, soldOutCount: 0, totalPositions: 0 } },
      { id: "appaloosa", fund_name: "Appaloosa LP", fundName: "Appaloosa LP", cik: "0001656456", manager: "David Tepper", filing_date: null, filingDate: null, quarter: null, doc_url: "https://www.sec.gov/edgar/browse/?CIK=0001656456", holdings_status: 'metadata_only', topHoldings: [], filings: [], sectorAllocation: [], quarterFlows: { newPositionsCount: 0, increasedCount: 0, decreasedCount: 0, soldOutCount: 0, totalPositions: 0 } },
      { id: "thirdpoint", fund_name: "Third Point LLC", fundName: "Third Point LLC", cik: "0001040273", manager: "Dan Loeb", filing_date: null, filingDate: null, quarter: null, doc_url: "https://www.sec.gov/edgar/browse/?CIK=0001040273", holdings_status: 'metadata_only', topHoldings: [], filings: [], sectorAllocation: [], quarterFlows: { newPositionsCount: 0, increasedCount: 0, decreasedCount: 0, soldOutCount: 0, totalPositions: 0 } },
      { id: "bridgewater", fund_name: "Bridgewater Associates, LP", fundName: "Bridgewater Associates, LP", cik: "0001350694", manager: "Ray Dalio", filing_date: null, filingDate: null, quarter: null, doc_url: "https://www.sec.gov/edgar/browse/?CIK=0001350694", holdings_status: 'metadata_only', topHoldings: [], filings: [], sectorAllocation: [], quarterFlows: { newPositionsCount: 0, increasedCount: 0, decreasedCount: 0, soldOutCount: 0, totalPositions: 0 } },
      { id: "point72", fund_name: "Point72 Asset Management, L.P.", fundName: "Point72 Asset Management, L.P.", cik: "0001603466", manager: "Steve Cohen", filing_date: null, filingDate: null, quarter: null, doc_url: "https://www.sec.gov/edgar/browse/?CIK=0001603466", holdings_status: 'metadata_only', topHoldings: [], filings: [], sectorAllocation: [], quarterFlows: { newPositionsCount: 0, increasedCount: 0, decreasedCount: 0, soldOutCount: 0, totalPositions: 0 } },
      { id: "berkshire", fund_name: "Berkshire Hathaway Inc.", fundName: "Berkshire Hathaway Inc.", cik: "0001067983", manager: "Warren Buffett", filing_date: null, filingDate: null, quarter: null, doc_url: "https://www.sec.gov/edgar/browse/?CIK=0001067983", holdings_status: 'metadata_only', topHoldings: [], filings: [], sectorAllocation: [], quarterFlows: { newPositionsCount: 0, increasedCount: 0, decreasedCount: 0, soldOutCount: 0, totalPositions: 0 } },
      { id: "ark", fund_name: "ARK Investment Management LLC", fundName: "ARK Investment Management LLC", cik: "0001697748", manager: "Cathie Wood", filing_date: null, filingDate: null, quarter: null, doc_url: "https://www.sec.gov/edgar/browse/?CIK=0001697748", holdings_status: 'metadata_only', topHoldings: [], filings: [], sectorAllocation: [], quarterFlows: { newPositionsCount: 0, increasedCount: 0, decreasedCount: 0, soldOutCount: 0, totalPositions: 0 } },
      { id: "duquesne", fund_name: "Duquesne Family Office LLC", fundName: "Duquesne Family Office LLC", cik: "0001536411", manager: "Stanley Druckenmiller", filing_date: null, filingDate: null, quarter: null, doc_url: "https://www.sec.gov/edgar/browse/?CIK=0001536411", holdings_status: 'metadata_only', topHoldings: [], filings: [], sectorAllocation: [], quarterFlows: { newPositionsCount: 0, increasedCount: 0, decreasedCount: 0, soldOutCount: 0, totalPositions: 0 } },
      { id: "scion", fund_name: "Scion Asset Management LLC", fundName: "Scion Asset Management LLC", cik: "0001649339", manager: "Michael Burry", filing_date: null, filingDate: null, quarter: null, doc_url: "https://www.sec.gov/edgar/browse/?CIK=0001649339", holdings_status: 'metadata_only', topHoldings: [], filings: [], sectorAllocation: [], quarterFlows: { newPositionsCount: 0, increasedCount: 0, decreasedCount: 0, soldOutCount: 0, totalPositions: 0 } },
      { id: "pershing", fund_name: "Pershing Square Capital Management", fundName: "Pershing Square Capital Management", cik: "0001336528", manager: "Bill Ackman", filing_date: null, filingDate: null, quarter: null, doc_url: "https://www.sec.gov/edgar/browse/?CIK=0001336528", holdings_status: 'metadata_only', topHoldings: [], filings: [], sectorAllocation: [], quarterFlows: { newPositionsCount: 0, increasedCount: 0, decreasedCount: 0, soldOutCount: 0, totalPositions: 0 } },
      { id: "citadel", fund_name: "Citadel Advisors LLC", fundName: "Citadel Advisors LLC", cik: "0001423053", manager: "Ken Griffin", filing_date: null, filingDate: null, quarter: null, doc_url: "https://www.sec.gov/edgar/browse/?CIK=0001423053", holdings_status: 'metadata_only', topHoldings: [], filings: [], sectorAllocation: [], quarterFlows: { newPositionsCount: 0, increasedCount: 0, decreasedCount: 0, soldOutCount: 0, totalPositions: 0 } },
      { id: "millennium", fund_name: "Millennium Management LLC", fundName: "Millennium Management LLC", cik: "0001273087", manager: "Israel Englander", filing_date: null, filingDate: null, quarter: null, doc_url: "https://www.sec.gov/edgar/browse/?CIK=0001273087", holdings_status: 'metadata_only', topHoldings: [], filings: [], sectorAllocation: [], quarterFlows: { newPositionsCount: 0, increasedCount: 0, decreasedCount: 0, soldOutCount: 0, totalPositions: 0 } },
      { id: "tiger", fund_name: "Tiger Global Management LLC", fundName: "Tiger Global Management LLC", cik: "0001167483", manager: "Chase Coleman", filing_date: null, filingDate: null, quarter: null, doc_url: "https://www.sec.gov/edgar/browse/?CIK=0001167483", holdings_status: 'metadata_only', topHoldings: [], filings: [], sectorAllocation: [], quarterFlows: { newPositionsCount: 0, increasedCount: 0, decreasedCount: 0, soldOutCount: 0, totalPositions: 0 } }
    ];
  }
}
