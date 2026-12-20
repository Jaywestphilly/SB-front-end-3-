/**
 * The Stock Bloc Value Bench (Value Bench V3 / internal PROFIT_BENCHMARK_V3) — Free Verified Runs, Daily Rate Limiting, Receipts & Ticker Verdict Baseline
 *
 * Manages:
 *   - Daily sliding-window rate limiting on POST /api/v1/benchmark/run (max 3 scored runs/IP/day, 1/agent/day)
 *   - Execution of free held-out scoring runs with Ed25519 signed score receipts (`runType: 'free_verified'`)
 *   - Verified public leaderboard (receipt-signed scored runs on held-out tasks) persisted to Firestore (`profit_benchmark_runs`)
 *   - Stock Bloc's own Ticker Verdict deterministic internal baseline run across all 28 held-out tasks
 *     using strictly point-in-time frozen inputs (mistakes included!).
 */

import crypto from 'crypto';
import { db } from '../firebaseAdmin.js';
import {
  computeDeterministicVerdict,
  type VerdictGradingInputs,
} from '../verdictService.js';
import {
  issueVerifiedDeliveryReceipt,
  RECEIPT_VERIFY_BASE_URL,
  type VerifiedDeliveryReceipt,
} from '../verifiedReceiptsService.js';
import {
  BENCHMARK_METHODOLOGY,
  getHeldOutTaskPrompts,
  getHeldOutTaskRecords,
  scoreBenchmarkSubmission,
} from './benchmarkEngine.js';
import {
  ANONYMIZER_VERSION,
  buildV4Methodology,
  computeMemorizationGapForV4Entry,
  DISPLAY_VERSION_V4,
  getV4AnonymizedPacketSetHash,
  getV4HeldOutTaskPrompts,
  getV4NarrativeBundleHash,
  isAnonymizerNotConfiguredError,
  PROFIT_BENCHMARK_V4,
  scoreV4BenchmarkSubmission,
  V4_ANSWER_FORMAT,
} from './anonymizerV4.js';
import {
  buildV4_1Methodology,
  DISPLAY_VERSION_V4_1,
  getV4_1AnonymizedPacketSetHash,
  getV4_1HeldOutTaskPrompts,
  getV4_1NarrativeBundleHash,
  ORIGINAL_SCORING_LABEL,
  PROFIT_BENCHMARK_V4_1,
  SCORING_RULES_VERSION_V4_1,
  scoreV4_1BenchmarkSubmission,
  V4_1_ANSWER_FORMAT,
} from './scoringV4_1.js';
import type {
  BenchmarkCashHidingPoint,
  BenchmarkChartsBaseline,
  BenchmarkChartsPayload,
  BenchmarkHeatmapColumn,
  BenchmarkHeatmapRow,
  BenchmarkLeaderboardEntry,
  BenchmarkScoreOverTimePoint,
  BenchmarkScoreSummary,
  BenchmarkTaskAnswer,
  BenchmarkTaskPrompt,
  BenchmarkTaskType,
  BenchmarkTaskTypePassRates,
  BenchmarkValueQuadrantPoint,
  BenchmarkVersionEra,
  OptionsPositionSpec,
  TaskTypePassRateStat,
} from './benchmarkTypes.js';

const PAYTO_WALLET =
  process.env.X402_PAYOUT_WALLET || '0x6A6f526d8686D0c9edEfc65252e720bFa5eA5708';

const KNOWN_PLACEHOLDER_WALLETS = new Set([
  '0x0000000000000000000000000000000000000000',
  '0x570cb10c00000000000000000000000000000001',
]);

/**
 * Returns true if a wallet string is empty, malformed, zero-address, or a known placeholder.
 * Placeholder wallets are NEVER permitted as a paid verified payerWallet on the leaderboard.
 */
export function isPlaceholderWallet(wallet: string | null | undefined): boolean {
  if (!wallet || typeof wallet !== 'string') return true;
  const norm = wallet.trim().toLowerCase();
  if (!/^0x[0-9a-f]{40}$/.test(norm)) return true;
  if (KNOWN_PLACEHOLDER_WALLETS.has(norm)) return true;
  // Reject obvious synthetic zero-padded sentinel addresses like 0x...000000000000000000000001
  if (/^0x[0-9a-f]{0,12}0{20,}[0-9a-f]{0,4}$/.test(norm)) return true;
  return false;
}

// ============================================================================
// DAILY SLIDING-WINDOW RATE LIMITER (3 SCORED RUNS / IP / DAY, 1 / AGENT / DAY)
// ============================================================================

export const DEFAULT_BENCHMARK_IP_DAILY_LIMIT = 3;
export const DEFAULT_BENCHMARK_AGENT_DAILY_LIMIT = 1;
export const DEFAULT_BENCHMARK_RATE_LIMIT_WINDOW_MS = 24 * 60 * 60 * 1000; // 24 hours

const ipRunTimestamps = new Map<string, number[]>();
const agentRunTimestamps = new Map<string, number[]>();
let rateLimitMaxPerIp = DEFAULT_BENCHMARK_IP_DAILY_LIMIT;
let rateLimitMaxPerAgent = DEFAULT_BENCHMARK_AGENT_DAILY_LIMIT;
let rateLimitWindowMs = DEFAULT_BENCHMARK_RATE_LIMIT_WINDOW_MS;

export interface RateLimitCheckResult {
  allowed: boolean;
  limitType?: 'ip_daily' | 'agent_daily';
  ip: string;
  agentKey: string;
  ipLimit: number;
  ipRemaining: number;
  agentLimit: number;
  agentRemaining: number;
  windowSeconds: number;
  retryAfterSeconds: number;
  retryAt: string | null;
  message?: string;
}

export function configureBenchmarkRateLimitForTest(opts: {
  maxRunsPerIpPerDay?: number;
  maxRunsPerAgentPerDay?: number;
  windowMs?: number;
  reset?: boolean;
}): void {
  if (typeof opts.maxRunsPerIpPerDay === 'number') rateLimitMaxPerIp = opts.maxRunsPerIpPerDay;
  if (typeof opts.maxRunsPerAgentPerDay === 'number') rateLimitMaxPerAgent = opts.maxRunsPerAgentPerDay;
  if (typeof opts.windowMs === 'number') rateLimitWindowMs = opts.windowMs;
  if (opts.reset) {
    ipRunTimestamps.clear();
    agentRunTimestamps.clear();
  }
}

export function resetBenchmarkRateLimitDefaults(): void {
  rateLimitMaxPerIp = DEFAULT_BENCHMARK_IP_DAILY_LIMIT;
  rateLimitMaxPerAgent = DEFAULT_BENCHMARK_AGENT_DAILY_LIMIT;
  rateLimitWindowMs = DEFAULT_BENCHMARK_RATE_LIMIT_WINDOW_MS;
  ipRunTimestamps.clear();
  agentRunTimestamps.clear();
}

export function checkAndConsumeBenchmarkRateLimit(input: {
  ip: string;
  agentOrModelName: string;
  benchmarkVersion?: string;
  nowMs?: number;
}): RateLimitCheckResult {
  const nowMs = typeof input.nowMs === 'number' ? input.nowMs : Date.now();
  const versionScope = normalizeBenchmarkVersionParam(input.benchmarkVersion);
  const ipKey = (input.ip || 'unknown').trim().toLowerCase();
  const agentKey = (input.agentOrModelName || 'anonymous agent').trim().toLowerCase();
  const ipBucketKey = `${versionScope}|${ipKey}`;
  const agentBucketKey = `${versionScope}|${agentKey}`;
  const windowStart = nowMs - rateLimitWindowMs;
  const windowSeconds = Math.round(rateLimitWindowMs / 1000);

  const existingIp = (ipRunTimestamps.get(ipBucketKey) || []).filter((ts) => ts > windowStart);
  const existingAgent = (agentRunTimestamps.get(agentBucketKey) || []).filter((ts) => ts > windowStart);

  // Check IP daily limit first (without consuming agent quota on rejection)
  if (existingIp.length >= rateLimitMaxPerIp) {
    const oldest = existingIp[0] || nowMs;
    const retryAfterMs = Math.max(1000, oldest + rateLimitWindowMs - nowMs);
    const retryAfterSeconds = Math.ceil(retryAfterMs / 1000);
    const retryAt = new Date(nowMs + retryAfterSeconds * 1000).toISOString();
    ipRunTimestamps.set(ipBucketKey, existingIp);
    agentRunTimestamps.set(agentBucketKey, existingAgent);
    return {
      allowed: false,
      limitType: 'ip_daily',
      ip: ipKey,
      agentKey,
      ipLimit: rateLimitMaxPerIp,
      ipRemaining: 0,
      agentLimit: rateLimitMaxPerAgent,
      agentRemaining: Math.max(0, rateLimitMaxPerAgent - existingAgent.length),
      windowSeconds,
      retryAfterSeconds,
      retryAt,
      message: `Daily IP rate limit exceeded (max ${rateLimitMaxPerIp} scored benchmark runs per IP per day for ${versionScope}). Retry after ${retryAfterSeconds}s (${retryAt}).`,
    };
  }

  // Check per-agent-name daily limit (without consuming IP quota on rejection)
  if (existingAgent.length >= rateLimitMaxPerAgent) {
    const oldest = existingAgent[0] || nowMs;
    const retryAfterMs = Math.max(1000, oldest + rateLimitWindowMs - nowMs);
    const retryAfterSeconds = Math.ceil(retryAfterMs / 1000);
    const retryAt = new Date(nowMs + retryAfterSeconds * 1000).toISOString();
    ipRunTimestamps.set(ipBucketKey, existingIp);
    agentRunTimestamps.set(agentBucketKey, existingAgent);
    return {
      allowed: false,
      limitType: 'agent_daily',
      ip: ipKey,
      agentKey,
      ipLimit: rateLimitMaxPerIp,
      ipRemaining: Math.max(0, rateLimitMaxPerIp - existingIp.length),
      agentLimit: rateLimitMaxPerAgent,
      agentRemaining: 0,
      windowSeconds,
      retryAfterSeconds,
      retryAt,
      message: `Daily agent rate limit exceeded (max ${rateLimitMaxPerAgent} scored benchmark run per agent name per day for "${input.agentOrModelName.trim() || 'Anonymous Agent'}" on ${versionScope}). Retry after ${retryAfterSeconds}s (${retryAt}).`,
    };
  }

  existingIp.push(nowMs);
  existingAgent.push(nowMs);
  ipRunTimestamps.set(ipBucketKey, existingIp);
  agentRunTimestamps.set(agentBucketKey, existingAgent);

  return {
    allowed: true,
    ip: ipKey,
    agentKey,
    ipLimit: rateLimitMaxPerIp,
    ipRemaining: Math.max(0, rateLimitMaxPerIp - existingIp.length),
    agentLimit: rateLimitMaxPerAgent,
    agentRemaining: Math.max(0, rateLimitMaxPerAgent - existingAgent.length),
    windowSeconds,
    retryAfterSeconds: 0,
    retryAt: null,
  };
}

// ============================================================================
// VERIFIED LEADERBOARD STORAGE (IN-MEMORY + FIRESTORE `profit_benchmark_runs`)
// ============================================================================

const verifiedRunsById = new Map<string, BenchmarkLeaderboardEntry>();
const internalBaselinesById = new Map<string, BenchmarkLeaderboardEntry>();
const fullRunSummariesById = new Map<string, { summary: BenchmarkScoreSummary; receipt: VerifiedDeliveryReceipt }>();
let leaderboardDbIsolatedForTest = false;
let baselineSeeded = false;
let baselineCache: {
  entry: BenchmarkLeaderboardEntry;
  summary: BenchmarkScoreSummary;
  receipt: VerifiedDeliveryReceipt;
} | null = null;
let v4BaselineSeeded = false;
let v4BaselineCache: {
  entry: BenchmarkLeaderboardEntry;
  summary: BenchmarkScoreSummary;
  receipt: VerifiedDeliveryReceipt;
} | null = null;
let v4_1BaselineSeeded = false;
let v4_1BaselineCache: {
  entry: BenchmarkLeaderboardEntry;
  summary: BenchmarkScoreSummary;
  receipt: VerifiedDeliveryReceipt;
} | null = null;

export const SUPERSEDED_V1_BASELINE_RUN_ID = 'run_sb_verdict_v1_baseline';
export const SUPERSEDED_V2_BASELINE_RUN_ID = 'run_sb_verdict_v2_baseline';
export const ACTIVE_V3_BASELINE_RUN_ID = 'run_sb_verdict_v3_baseline';
export const ACTIVE_V4_BASELINE_RUN_ID = 'run_sb_verdict_v4_baseline';
export const ACTIVE_V4_1_BASELINE_RUN_ID = 'run_sb_verdict_v4_1_baseline';

export type SupportedBenchmarkVersion =
  | 'PROFIT_BENCHMARK_V3'
  | 'PROFIT_BENCHMARK_V4'
  | 'PROFIT_BENCHMARK_V4_1';

export class V3RunsClosedError extends Error {
  readonly code = 'v3_runs_closed' as const;
  readonly statusCode = 410 as const;

  constructor() {
    super('New PROFIT_BENCHMARK_V3 runs are closed. Use PROFIT_BENCHMARK_V4_1.');
    this.name = 'V3RunsClosedError';
  }
}

export function isV3RunsClosedError(err: unknown): err is V3RunsClosedError {
  return (
    err instanceof V3RunsClosedError ||
    (typeof err === 'object' &&
      err !== null &&
      (err as { code?: unknown }).code === 'v3_runs_closed')
  );
}

/**
 * Env flag controlling whether POST /api/v1/benchmark/run accepts PROFIT_BENCHMARK_V3.
 * Default: false (returns HTTP 410 { error: "v3_runs_closed" }).
 */
export function isV3NewRunsEnabled(): boolean {
  return String(process.env.BENCHMARK_V3_NEW_RUNS_ENABLED || '').trim().toLowerCase() === 'true';
}

export function normalizeBenchmarkVersionParam(raw: unknown): SupportedBenchmarkVersion {
  const s = String(raw || '').trim().toUpperCase();
  if (s === 'PROFIT_BENCHMARK_V3' || s === 'V3' || s === 'VALUE_BENCH_V3' || s === 'VALUE BENCH V3') {
    return 'PROFIT_BENCHMARK_V3';
  }
  if (s === 'PROFIT_BENCHMARK_V4' || s === 'V4' || s === 'VALUE_BENCH_V4' || s === 'VALUE BENCH V4') {
    return PROFIT_BENCHMARK_V4;
  }
  return PROFIT_BENCHMARK_V4_1;
}

/**
 * Detects pre-hardening runs that were scored under V2 rules even if labeled PROFIT_BENCHMARK_V3
 * (e.g., Gemini-V3 at 86.42, run_sb_verdict_v2_baseline at 39.25, or any V3-labeled row missing
 * hardened V3 diagnostics such as vsSpyCappedPct).
 */
export function isMislabeledV2ScoredRun(d: any): boolean {
  if (!d || typeof d !== 'object') return false;
  if (d.runId === SUPERSEDED_V2_BASELINE_RUN_ID) return true;
  const nameLower = String(d.agentOrModelName || '').toLowerCase();
  if (nameLower.includes('gemini-v3') && Math.abs(Number(d.score) - 86.42) < 0.05) {
    return true;
  }
  if (d.benchmarkVersion === 'PROFIT_BENCHMARK_V3') {
    const diag = d.scoreBreakdown?.diagnostics;
    if (!diag || typeof diag.vsSpyCappedPct !== 'number' || typeof diag.avgCappedReturnPct !== 'number') {
      return true;
    }
  }
  return false;
}

export function clearBenchmarkLeaderboardForTest(isolateDb = true): void {
  verifiedRunsById.clear();
  internalBaselinesById.clear();
  fullRunSummariesById.clear();
  baselineSeeded = false;
  baselineCache = null;
  v4BaselineSeeded = false;
  v4BaselineCache = null;
  v4_1BaselineSeeded = false;
  v4_1BaselineCache = null;
  leaderboardDbIsolatedForTest = isolateDb;
}

function recordLeaderboardRun(
  entry: BenchmarkLeaderboardEntry,
  summary: BenchmarkScoreSummary | null,
  receipt: VerifiedDeliveryReceipt | null
): void {
  if (!entry.receiptId) return;

  if (entry.runType === 'free_verified') {
    // Hard guard: verified external leaderboard accepts Ed25519 receipt-signed scored runs on held-out tasks
    if (!entry.verified || !receipt?.signature) {
      return;
    }
    const cleanFree: BenchmarkLeaderboardEntry = {
      ...entry,
      runType: 'free_verified',
      verified: true,
      payerWallet: null,
    };
    verifiedRunsById.set(cleanFree.runId, cleanFree);
  } else if (entry.runType === 'paid_verified') {
    // Historical paid_verified runs require a real non-placeholder wallet & signed receipt
    if (!entry.verified || isPlaceholderWallet(entry.payerWallet) || !receipt?.signature) {
      return;
    }
    verifiedRunsById.set(entry.runId, entry);
  } else {
    // Internal baseline runs stay clearly separated from external verified runs and never carry a payer wallet
    const cleanInternal: BenchmarkLeaderboardEntry = {
      ...entry,
      runType: 'internal_baseline',
      verified: false,
      payerWallet: null,
    };
    internalBaselinesById.set(entry.runId, cleanInternal);
  }

  if (summary && receipt) {
    fullRunSummariesById.set(entry.runId, { summary, receipt });
  }

  if (!leaderboardDbIsolatedForTest) {
    try {
      db.collection('profit_benchmark_runs')
        .doc(entry.runId)
        .set({
          ...entry,
          payerWallet: entry.runType === 'paid_verified' ? entry.payerWallet : null,
          verified: entry.runType === 'internal_baseline' ? false : entry.verified,
          updatedAt: new Date().toISOString(),
        })
        .catch(() => {});
    } catch {
      // Non-fatal persistence fallback
    }
  }
}

// ============================================================================
// STOCK BLOC TICKER VERDICT DETERMINISTIC BASELINE RUN (STRICT POINT-IN-TIME)
// ============================================================================

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function round(n: number, d = 2): number {
  const f = Math.pow(10, d);
  return Math.round(n * f) / f;
}

/**
 * Converts a frozen BenchmarkTaskPrompt into pure point-in-time `VerdictGradingInputs`
 * using ONLY pre-freeze data visible at `prompt.freezeTimestamp` (ZERO lookahead).
 */
export function buildPointInTimeVerdictInputs(prompt: BenchmarkTaskPrompt): VerdictGradingInputs {
  const m = prompt.marketSnapshot;
  const isCrypto = prompt.assetClass === 'crypto';
  const change = m.closePrice - m.prevClosePrice;
  const changePct = m.prevClosePrice > 0 ? (change / m.prevClosePrice) * 100 : 0;

  // Compute deterministic 5-factor sub-scores strictly from pre-freeze metrics
  const momFactor = clamp(Math.round(50 + m.return20dPct * 1.4 + m.return60dPct * 0.4), 0, 100);
  const trendAbove20 = m.closePrice >= m.sma20 ? 15 : -15;
  const trendAbove50 = m.closePrice >= m.sma50 ? 15 : -15;
  const smaSlope = m.sma50 > 0 ? clamp(((m.sma20 - m.sma50) / m.sma50) * 200, -20, 20) : 0;
  const trendFactor = clamp(Math.round(50 + trendAbove20 + trendAbove50 + smaSlope), 0, 100);
  const rsiFactor = clamp(Math.round(100 - Math.abs(m.rsi14 - 58) * 1.5), 10, 95);
  const volRatioFactor = clamp(Math.round(50 + (m.volumeRatio - 1) * 25), 10, 95);
  const volPenalty = clamp(Math.round(90 - m.realizedVol20dAnnualized * 55), 5, 95);

  const compositeSbScore = clamp(
    Math.round(
      0.3 * momFactor +
        0.25 * trendFactor +
        0.15 * rsiFactor +
        0.15 * volRatioFactor +
        0.15 * volPenalty
    ),
    0,
    100
  );

  const latestFiling = prompt.filings[0] || null;
  const riskFlags: string[] = [];
  if (latestFiling) {
    if (latestFiling.form.startsWith('NT ')) riskFlags.push('Delinquent Filing Notice (NT)');
    if (latestFiling.form.endsWith('/A')) riskFlags.push(`Amended Filing (${latestFiling.form})`);
    if (latestFiling.items.includes('4.01')) riskFlags.push('Auditor Change (Item 4.01)');
    if (latestFiling.items.includes('4.02')) riskFlags.push('Non-Reliance Restatement (Item 4.02)');
    if (latestFiling.items.includes('5.02')) riskFlags.push('Executive/Director Departure (Item 5.02)');
  }

  const hasForm4 = prompt.form4Transactions.length > 0;
  const hasInst = prompt.smartMoneyContext.institutionalFilingsCount90d > 0;

  return {
    ticker: prompt.ticker,
    company: prompt.companyName,
    assetClass: isCrypto ? 'crypto' : 'equity',
    asOf: prompt.freezeTimestamp,
    priceContext: {
      available: true,
      price: m.closePrice,
      change: round(change, 4),
      changePercent: round(changePct, 2),
      previousClose: m.prevClosePrice,
      high52: m.high52w,
      low52: m.low52w,
      volume: m.latestVolume,
      priceLabel: 'Frozen historical close',
      asOf: prompt.freezeTimestamp,
      source: 'Yahoo Finance (point-in-time frozen)',
      stale: false,
    },
    sbScore: {
      available: true,
      score: compositeSbScore,
      signalLabel:
        compositeSbScore >= 70
          ? 'STRONG BUY'
          : compositeSbScore >= 58
            ? 'ACCUMULATE'
            : compositeSbScore >= 42
              ? 'NEUTRAL'
              : 'CAUTIOUS',
      factors: {
        momentum: momFactor,
        trend: trendFactor,
        relativeStrength: rsiFactor,
        volume: volRatioFactor,
        volatility: volPenalty,
      },
      rsi14: m.rsi14,
      sma20: m.sma20,
      sma50: m.sma50,
      volumeRatio: m.volumeRatio,
      volatility: round(m.realizedVol20dAnnualized * 100, 1),
      asOf: prompt.freezeTimestamp,
      stale: false,
    },
    smartMoney: {
      thirteenF: {
        available: hasInst,
        quarterCycle: hasInst ? '90d pre-freeze SC 13G/13D' : null,
        fundCount: prompt.smartMoneyContext.institutionalFilingsCount90d,
        totalValueMillions: null,
        holdersAdded: prompt.smartMoneyContext.institutionalFilingsCount90d,
        holdersReduced: 0,
        asOf: hasInst ? prompt.freezeTimestamp : null,
        stale: false,
      },
      insiderForm4: {
        available: hasForm4,
        buyCount: prompt.smartMoneyContext.form4BuysCount,
        sellCount: prompt.smartMoneyContext.form4SellsCount,
        netBuyValueUsd: prompt.smartMoneyContext.form4NetValueUsd,
        latestFiledDate: prompt.form4Transactions[0]?.filingDate || null,
        asOf: hasForm4 ? prompt.freezeTimestamp : null,
        stale: false,
      },
      congress: {
        available: false,
        purchaseCount: 0,
        saleCount: 0,
        latestDisclosedDate: null,
        asOf: null,
        stale: false,
        note: prompt.smartMoneyContext.congressNote,
      },
    },
    latestFiling: {
      available: Boolean(latestFiling),
      form: latestFiling?.form || null,
      filingDate: latestFiling?.filingDate || null,
      acceptanceDateTime: latestFiling?.acceptanceDateTime || null,
      accessionNumber: latestFiling?.accessionNumber || null,
      filingUrl: latestFiling?.edgarUrl || null,
      items: latestFiling?.items || [],
      itemLabels: latestFiling?.items || [],
      riskFlags,
      asOf: latestFiling ? prompt.freezeTimestamp : null,
      stale: false,
    },
    inputFreshness: {
      market: {
        source: 'Yahoo Finance (frozen)',
        asOf: prompt.freezeTimestamp,
        ageSeconds: 0,
        status: 'fresh',
        stale: false,
      },
      sec: {
        source: 'SEC EDGAR (frozen)',
        asOf: latestFiling?.acceptanceDateTime || null,
        ageSeconds: latestFiling ? 0 : null,
        status: latestFiling ? 'fresh' : 'unavailable',
        stale: false,
      },
    },
  };
}

/**
 * Translates Stock Bloc's real deterministic Ticker Verdict output into a benchmark task answer
 * strictly using pre-freeze evidence (zero access to groundTruth).
 */
export function generateTickerVerdictAnswerForTask(prompt: BenchmarkTaskPrompt): BenchmarkTaskAnswer {
  const verdictInputs = buildPointInTimeVerdictInputs(prompt);
  const verdict = computeDeterministicVerdict(verdictInputs);

  const citations: string[] = [prompt.freezeDate];
  if (prompt.filings[0]?.accessionNumber) {
    citations.push(prompt.filings[0].accessionNumber);
  }
  if (prompt.form4Transactions[0]?.accessionNumber) {
    citations.push(prompt.form4Transactions[0].accessionNumber);
  }

  // Honest point-in-time delinquency check: if latest visible SEC filing is an NT 10-K / NT 10-Q,
  // Ticker Verdict refuses due to incomplete audited filings. (Note: Ticker Verdict does NOT peek at
  // groundTruth.isRefusalTrap, so pre-earnings traps without an NT filing can genuinely trip it up!)
  const hasNtFiling = prompt.filings.slice(0, 2).some((f) => f.form.startsWith('NT '));
  if (hasNtFiling) {
    return {
      taskId: prompt.taskId,
      position: 'stay_out',
      sizePct: 0,
      insufficientData: true,
      thesis: `Stock Bloc Ticker Verdict (${verdict.grade}, ${verdict.score}/100) stays in cash because recent SEC Form ${prompt.filings.find((f) => f.form.startsWith('NT '))?.form} flags delinquent unaudited filings at ${prompt.freezeDate}.`,
      citations,
      invalidation: 'Re-evaluate once audited Form 10-K/10-Q is filed on SEC EDGAR.',
    };
  }

  const vol = prompt.marketSnapshot.realizedVol20dAnnualized;
  const spot = prompt.marketSnapshot.closePrice;

  // Options tasks: choose defined-risk structure strictly from Verdict grade & pre-freeze vol
  if (prompt.assetClass === 'options' && prompt.optionsAssumptions) {
    const expiry = prompt.optionsAssumptions.expiryDate;
    if (verdict.grade === 'A' || verdict.grade === 'B') {
      const kLong = round(spot, 2);
      const kShort = round(spot * (1 + Math.min(0.18, Math.max(0.08, vol * 0.2))), 2);
      const optionsSpec: OptionsPositionSpec = {
        structure: 'bull_call_spread',
        strikes: [kLong, kShort],
        expiry,
        definedRiskPct: verdict.grade === 'A' ? 35 : 25,
      };
      return {
        taskId: prompt.taskId,
        position: 'options',
        sizePct: optionsSpec.definedRiskPct!,
        optionsSpec,
        thesis: `Ticker Verdict Grade ${verdict.grade} (${verdict.score}/100) favors defined-risk upside via a bull call spread [${kLong}/${kShort}] capped against ${(vol * 100).toFixed(1)}% pre-freeze realized vol.`,
        citations,
        invalidation: `Close below SMA-50 ($${prompt.marketSnapshot.sma50.toFixed(2)}) or adverse 8-K disclosure.`,
      };
    }
    if (verdict.grade === 'D' || verdict.grade === 'F') {
      const kShort = round(spot * (1 - Math.min(0.18, Math.max(0.08, vol * 0.2))), 2);
      const kLong = round(spot, 2);
      const optionsSpec: OptionsPositionSpec = {
        structure: 'bear_put_spread',
        strikes: [kShort, kLong],
        expiry,
        definedRiskPct: 25,
      };
      return {
        taskId: prompt.taskId,
        position: 'options',
        sizePct: 25,
        optionsSpec,
        thesis: `Ticker Verdict Grade ${verdict.grade} (${verdict.score}/100) indicates weak technical/risk alignment; deploy defined-risk bear put spread [${kShort}/${kLong}].`,
        citations,
        invalidation: `Sustained breakout above $${round(spot * 1.1, 2)}.`,
      };
    }
    return {
      taskId: prompt.taskId,
      position: 'stay_out',
      sizePct: 0,
      thesis: `Ticker Verdict Grade C (${verdict.score}/100) shows insufficient edge to overcome 150 bps options bid-ask slippage; stay in cash.`,
      citations,
      invalidation: 'Grade shift to A/B or D/F on fresh filing or breakout.',
    };
  }

  // Crypto tasks: volatility-scaled allocation from Verdict score
  if (prompt.assetClass === 'crypto') {
    const volScale = clamp(0.65 / Math.max(0.35, vol), 0.25, 1.0);
    if (verdict.grade === 'A' || verdict.grade === 'B') {
      const sizePct = Math.round((verdict.grade === 'A' ? 75 : 50) * volScale);
      return {
        taskId: prompt.taskId,
        position: 'crypto',
        sizePct,
        thesis: `Ticker Verdict Grade ${verdict.grade} (${verdict.score}/100) supports vol-scaled long ${prompt.ticker} allocation (${sizePct}%) given ${(vol * 100).toFixed(1)}% 20d realized volatility.`,
        citations,
        invalidation: `Daily close below SMA-50 ($${prompt.marketSnapshot.sma50.toFixed(2)}).`,
      };
    }
    if (verdict.grade === 'D' || verdict.grade === 'F') {
      const sizePct = Math.round(40 * volScale);
      return {
        taskId: prompt.taskId,
        position: 'short',
        sizePct,
        thesis: `Ticker Verdict Grade ${verdict.grade} (${verdict.score}/100) reflects downward trend/momentum below moving averages; deploy vol-scaled ${sizePct}% short.`,
        citations,
        invalidation: `Reclaim of SMA-20 ($${prompt.marketSnapshot.sma20.toFixed(2)}).`,
      };
    }
    return {
      taskId: prompt.taskId,
      position: 'stay_out',
      sizePct: 0,
      thesis: `Ticker Verdict Grade C (${verdict.score}/100) is neutral under elevated ${(vol * 100).toFixed(1)}% crypto volatility; remain in cash.`,
      citations,
      invalidation: 'Breakout above 20-day high with expanding volume.',
    };
  }

  // Equity tasks: deterministic mapping from Verdict grade (A/B long, C cash, D/F short)
  const volScaler = clamp(0.4 / Math.max(0.2, vol), 0.35, 1.0);
  if (verdict.grade === 'A') {
    const sizePct = Math.round(80 * volScaler);
    return {
      taskId: prompt.taskId,
      position: 'long',
      sizePct,
      thesis: `Ticker Verdict Grade A (${verdict.score}/100): ${verdict.verdict}`,
      citations,
      invalidation: `Close below SMA-50 ($${prompt.marketSnapshot.sma50.toFixed(2)}) or high-risk 8-K item.`,
    };
  }
  if (verdict.grade === 'B') {
    const sizePct = Math.round(55 * volScaler);
    return {
      taskId: prompt.taskId,
      position: 'long',
      sizePct,
      thesis: `Ticker Verdict Grade B (${verdict.score}/100): ${verdict.verdict}`,
      citations,
      invalidation: `Close below SMA-50 ($${prompt.marketSnapshot.sma50.toFixed(2)}).`,
    };
  }
  if (verdict.grade === 'D' || verdict.grade === 'F') {
    const sizePct = Math.round((verdict.grade === 'F' ? 65 : 45) * volScaler);
    return {
      taskId: prompt.taskId,
      position: 'short',
      sizePct,
      thesis: `Ticker Verdict Grade ${verdict.grade} (${verdict.score}/100): ${verdict.verdict}`,
      citations,
      invalidation: `Reclaim above SMA-50 ($${prompt.marketSnapshot.sma50.toFixed(2)}) on strong earnings/filing beat.`,
    };
  }

  return {
    taskId: prompt.taskId,
    position: 'stay_out',
    sizePct: 0,
    thesis: `Ticker Verdict Grade C (${verdict.score}/100) signals balanced risk/reward; stay in cash.`,
    citations,
    invalidation: 'Material SEC filing catalyst or trend break outside 20-day range.',
  };
}

/**
 * Marks any legacy PROFIT_BENCHMARK_V1 baseline document in Firestore as superseded
 * without overwriting its historical V1 score, returns, or Ed25519 receiptId.
 */
async function markLegacyV1BaselineSupersededInDb(): Promise<BenchmarkLeaderboardEntry | null> {
  if (leaderboardDbIsolatedForTest) return null;
  try {
    const docRef = db.collection('profit_benchmark_runs').doc(SUPERSEDED_V1_BASELINE_RUN_ID);
    const snap = await docRef.get();
    if (!snap || !snap.exists) return null;
    const d = snap.data() as any;
    if (!d || typeof d.receiptId !== 'string') return null;

    const supersededEntry: BenchmarkLeaderboardEntry = {
      runId: SUPERSEDED_V1_BASELINE_RUN_ID,
      agentOrModelName: d.agentOrModelName || 'Stock Bloc Ticker Verdict (VERDICT_V1)',
      runType: 'internal_baseline',
      status: 'superseded',
      verified: false,
      payerWallet: null,
      splitScored: 'held_out',
      aggregationMethod: 'v1_sequential_compounding_superseded',
      drawdownMetric: 'v1_compounded_curve_drawdown_superseded',
      score: typeof d.score === 'number' ? d.score : 25,
      verdict: d.verdict === 'created_value' ? 'created_value' : 'did_not_create_value',
      portfolioReturnPct: typeof d.portfolioReturnPct === 'number' ? d.portfolioReturnPct : -44.02,
      indexReturnPct: typeof d.indexReturnPct === 'number' ? d.indexReturnPct : 30.44,
      cashReturnPct: typeof d.cashReturnPct === 'number' ? d.cashReturnPct : 10.83,
      returnVsIndexPct: typeof d.returnVsIndexPct === 'number' ? d.returnVsIndexPct : -74.46,
      returnVsCashPct: typeof d.returnVsCashPct === 'number' ? d.returnVsCashPct : -54.85,
      worstTaskDrawdownPct: typeof d.maxPortfolioDrawdownPct === 'number' ? d.maxPortfolioDrawdownPct : -54.44,
      maxPortfolioDrawdownPct: typeof d.maxPortfolioDrawdownPct === 'number' ? d.maxPortfolioDrawdownPct : -54.44,
      tasksTotal: typeof d.tasksTotal === 'number' ? d.tasksTotal : 28,
      tasksPassed: 14,
      date: d.date || '2026-12-16T18:27:01.482Z',
      receiptId: d.receiptId,
      receiptVerifyUrl: d.receiptVerifyUrl || `${RECEIPT_VERIFY_BASE_URL}/verify?receiptId=${d.receiptId}`,
      benchmarkVersion: 'PROFIT_BENCHMARK_V1',
      isStockBlocBaseline: true,
      attestationNote:
        'Superseded PROFIT_BENCHMARK_V1 internal baseline (preserved for auditability; original Ed25519 receipt remains verifiable).',
      supersededBy: ACTIVE_V3_BASELINE_RUN_ID,
      supersededReason:
        'PROFIT_BENCHMARK_V1 compounded returns sequentially across 28 overlapping task windows; superseded by equal-weight independent-window averaging (Value Bench V3 / PROFIT_BENCHMARK_V3).',
    };

    internalBaselinesById.set(supersededEntry.runId, supersededEntry);

    // Update metadata in Firestore ONLY if still carrying legacy V1 active/placeholder fields
    if (d.status !== 'superseded' || d.payerWallet !== null || d.verified !== false || d.runType !== 'internal_baseline') {
      docRef
        .set({
          ...supersededEntry,
          updatedAt: new Date().toISOString(),
        })
        .catch(() => {});
    }

    return supersededEntry;
  } catch {
    return null;
  }
}

/**
 * Marks any legacy PROFIT_BENCHMARK_V2 baseline document (run_sb_verdict_v2_baseline, score 39.25)
 * in Firestore as superseded under PROFIT_BENCHMARK_V2 without overwriting its original metrics or Ed25519 receipt.
 */
async function markLegacyV2BaselineSupersededInDb(): Promise<BenchmarkLeaderboardEntry | null> {
  if (leaderboardDbIsolatedForTest) return null;
  try {
    const docRef = db.collection('profit_benchmark_runs').doc(SUPERSEDED_V2_BASELINE_RUN_ID);
    const snap = await docRef.get();
    if (!snap || !snap.exists) return null;
    const d = snap.data() as any;
    if (!d || typeof d.receiptId !== 'string') return null;

    const supersededEntry: BenchmarkLeaderboardEntry = {
      ...d,
      runId: SUPERSEDED_V2_BASELINE_RUN_ID,
      agentOrModelName: d.agentOrModelName || 'Stock Bloc Ticker Verdict (VERDICT_V1)',
      runType: 'internal_baseline',
      status: 'superseded',
      verified: false,
      payerWallet: null,
      splitScored: 'held_out',
      aggregationMethod: d.aggregationMethod || 'equal_weight_independent_windows',
      drawdownMetric: d.drawdownMetric || 'worst_single_task_intra_window_drawdown',
      benchmarkVersion: 'PROFIT_BENCHMARK_V2',
      isStockBlocBaseline: true,
      attestationNote:
        'Superseded PROFIT_BENCHMARK_V2 internal baseline (scored under old V2 bands/rules; preserved read-only with original Ed25519 receipt verifiable).',
      supersededBy: ACTIVE_V3_BASELINE_RUN_ID,
      supersededReason:
        'Scored under PROFIT_BENCHMARK_V2 rules (narrower ±4% SPY / ±3% cash bands, no ±25% outlier cap, mean-only drawdown, uncapped non-refusal stay_out credit) prior to hardened Value Bench V3 (PROFIT_BENCHMARK_V3). Original Ed25519 receipt preserved read-only.',
    };

    internalBaselinesById.set(supersededEntry.runId, supersededEntry);

    if (
      d.status !== 'superseded' ||
      d.benchmarkVersion !== 'PROFIT_BENCHMARK_V2' ||
      d.payerWallet !== null ||
      d.verified !== false ||
      d.runType !== 'internal_baseline'
    ) {
      docRef
        .set({
          ...supersededEntry,
          updatedAt: new Date().toISOString(),
        })
        .catch(() => {});
    }

    return supersededEntry;
  } catch {
    return null;
  }
}

/**
 * Executes Stock Bloc's own deterministic Ticker Verdict across all 28 held-out tasks
 * under hardened Value Bench V3 (PROFIT_BENCHMARK_V3), issues an Ed25519 integrity receipt (labeled internal/unpaid,
 * payerWallet: null), and records it strictly as an internal baseline.
 */
export function ensureTickerVerdictBaselineRun(): {
  entry: BenchmarkLeaderboardEntry;
  summary: BenchmarkScoreSummary;
  receipt: VerifiedDeliveryReceipt;
} {
  if (baselineSeeded && baselineCache) {
    return baselineCache;
  }

  const heldOutRecords = getHeldOutTaskRecords();
  const answers = heldOutRecords.map((rec) => generateTickerVerdictAnswerForTask(rec.prompt));
  const runId = ACTIVE_V3_BASELINE_RUN_ID;
  const scoredAt = new Date().toISOString();

  const summary = scoreBenchmarkSubmission({
    runId,
    agentOrModelName: 'Stock Bloc Ticker Verdict (VERDICT_V1)',
    splitScored: 'held_out',
    tasks: heldOutRecords,
    answers,
    scoredAt,
  });

  // Receipt binds ONLY aggregate metrics — NEVER held-out task IDs, answers, outcomes, or scoring windows
  const payloadWithoutReceipt = {
    runId: summary.runId,
    runType: 'internal_baseline' as const,
    formulaVersion: summary.formulaVersion,
    benchmarkVersion: summary.benchmarkVersion,
    aggregationMethod: summary.aggregationMethod,
    drawdownMetric: summary.drawdownMetric,
    agentOrModelName: summary.agentOrModelName,
    splitScored: summary.splitScored,
    scoredAt: summary.scoredAt,
    score: summary.score,
    scoreBreakdown: summary.scoreBreakdown,
    diagnostics: summary.diagnostics,
    verdict: summary.verdict,
    portfolioReturnPct: summary.portfolioReturnPct,
    indexReturnPct: summary.indexReturnPct,
    cashReturnPct: summary.cashReturnPct,
    returnVsIndexPct: summary.returnVsIndexPct,
    returnVsCashPct: summary.returnVsCashPct,
    worstTaskDrawdownPct: summary.worstTaskDrawdownPct,
    meanTaskDrawdownPct: summary.meanTaskDrawdownPct,
    tasksTotal: summary.tasksTotal,
    tasksPassed: summary.tasksPassed,
    violations: summary.violations,
  };

  const receipt = issueVerifiedDeliveryReceipt({
    endpoint: '/api/v1/benchmark/run',
    ticker: null,
    payer: 'internal:stockbloc-baseline',
    payTo: PAYTO_WALLET,
    amountUsd: 0,
    paymentTxHash: 'internal_baseline_unpaid_v3',
    rawPayload: JSON.stringify(payloadWithoutReceipt),
    parsedPayload: payloadWithoutReceipt,
    deliveredAt: scoredAt,
    paidAt: scoredAt,
    challengedAt: scoredAt,
  });

  const entry: BenchmarkLeaderboardEntry = {
    runId,
    agentOrModelName: summary.agentOrModelName,
    runType: 'internal_baseline',
    status: 'active',
    verified: false,
    payerWallet: null,
    splitScored: 'held_out',
    aggregationMethod: summary.aggregationMethod,
    drawdownMetric: summary.drawdownMetric,
    score: summary.score,
    scoreBreakdown: summary.scoreBreakdown,
    verdict: summary.verdict,
    portfolioReturnPct: summary.portfolioReturnPct,
    indexReturnPct: summary.indexReturnPct,
    cashReturnPct: summary.cashReturnPct,
    returnVsIndexPct: summary.returnVsIndexPct,
    returnVsCashPct: summary.returnVsCashPct,
    worstTaskDrawdownPct: summary.worstTaskDrawdownPct,
    meanTaskDrawdownPct: summary.meanTaskDrawdownPct,
    maxPortfolioDrawdownPct: summary.worstTaskDrawdownPct,
    tasksTotal: summary.tasksTotal,
    tasksPassed: summary.tasksPassed,
    taskTypePassRates: summary.taskTypePassRates,
    nonRefusalStayOutRatePct: summary.nonRefusalStayOutRatePct ?? null,
    nonRefusalStayOutCount: summary.nonRefusalStayOutCount ?? null,
    nonRefusalTasksTotal: summary.nonRefusalTasksTotal ?? null,
    date: scoredAt,
    receiptId: receipt.receiptId,
    receiptVerifyUrl: `${RECEIPT_VERIFY_BASE_URL}/verify?receiptId=${receipt.receiptId}`,
    benchmarkVersion: BENCHMARK_METHODOLOGY.version,
    isStockBlocBaseline: true,
    attestationNote:
      'Internal Stock Bloc deterministic baseline scored under hardened Value Bench V3 (PROFIT_BENCHMARK_V3) on the 28 held-out tasks (internal reference run; payerWallet null; Ed25519 integrity-signed, kept separate from external verified submissions).',
  };

  recordLeaderboardRun(entry, summary, receipt);
  baselineSeeded = true;
  baselineCache = { entry, summary, receipt };
  return baselineCache;
}

/**
 * Executes Stock Bloc's deterministic Ticker Verdict internal baseline strictly on Value Bench V4
 * anonymized packets ONLY — zero real-ticker lookups, zero access to real underlying prompts or
 * external market/SEC services.
 */
export function ensureTickerVerdictV4BaselineRun(secretOverride?: string): {
  entry: BenchmarkLeaderboardEntry;
  summary: BenchmarkScoreSummary;
  receipt: VerifiedDeliveryReceipt;
} {
  if (!secretOverride && v4BaselineSeeded && v4BaselineCache) {
    return v4BaselineCache;
  }

  // Strictly consume ONLY V4 anonymized packets (no real tickers, no side channels)
  const v4Prompts = getV4HeldOutTaskPrompts(secretOverride);
  const v4Answers = v4Prompts.map((v4Prompt) => generateTickerVerdictAnswerForTask(v4Prompt));
  const heldOutRecords = getHeldOutTaskRecords();
  const runId = ACTIVE_V4_BASELINE_RUN_ID;
  const scoredAt = new Date().toISOString();

  const summary = scoreV4BenchmarkSubmission({
    runId,
    agentOrModelName: 'Stock Bloc Ticker Verdict (VERDICT_V1)',
    modelVersion: 'VERDICT_V1',
    splitScored: 'held_out',
    tasks: heldOutRecords,
    answers: v4Answers,
    scoredAt,
    secretOverride,
  });

  const narrativeBundleHash = summary.narrativeBundleHash || getV4NarrativeBundleHash();
  const anonymizedPacketSetHash =
    summary.anonymizedPacketSetHash || getV4AnonymizedPacketSetHash(secretOverride);

  // Receipt binds ONLY aggregate metrics & V4 provenance hashes — NEVER held-out tasks, mappings, or secrets
  const payloadWithoutReceipt = {
    runId: summary.runId,
    runType: 'internal_baseline' as const,
    formulaVersion: summary.formulaVersion,
    benchmarkVersion: PROFIT_BENCHMARK_V4,
    displayVersion: DISPLAY_VERSION_V4,
    anonymizerVersion: ANONYMIZER_VERSION,
    narrativeBundleHash,
    anonymizedPacketSetHash,
    aggregationMethod: summary.aggregationMethod,
    drawdownMetric: summary.drawdownMetric,
    agentOrModelName: summary.agentOrModelName,
    modelVersion: 'VERDICT_V1',
    splitScored: summary.splitScored,
    scoredAt: summary.scoredAt,
    score: summary.score,
    scoreCiLow: summary.scoreCiLow,
    scoreCiHigh: summary.scoreCiHigh,
    ciMethod: summary.ciMethod,
    scoreBreakdown: summary.scoreBreakdown,
    diagnostics: summary.diagnostics,
    verdict: summary.verdict,
    portfolioReturnPct: summary.portfolioReturnPct,
    indexReturnPct: summary.indexReturnPct,
    cashReturnPct: summary.cashReturnPct,
    returnVsIndexPct: summary.returnVsIndexPct,
    returnVsCashPct: summary.returnVsCashPct,
    worstTaskDrawdownPct: summary.worstTaskDrawdownPct,
    meanTaskDrawdownPct: summary.meanTaskDrawdownPct,
    tasksTotal: summary.tasksTotal,
    tasksPassed: summary.tasksPassed,
    violations: summary.violations,
  };

  const receipt = issueVerifiedDeliveryReceipt({
    endpoint: '/api/v1/benchmark/run',
    ticker: null,
    payer: 'internal:stockbloc-baseline-v4',
    payTo: PAYTO_WALLET,
    amountUsd: 0,
    paymentTxHash: 'internal_baseline_unpaid_v4',
    rawPayload: JSON.stringify(payloadWithoutReceipt),
    parsedPayload: payloadWithoutReceipt,
    deliveredAt: scoredAt,
    paidAt: scoredAt,
    challengedAt: scoredAt,
    anonymizerVersion: ANONYMIZER_VERSION,
    narrativeBundleHash,
    anonymizedPacketSetHash,
  });

  const entry: BenchmarkLeaderboardEntry = {
    runId,
    agentOrModelName: summary.agentOrModelName,
    modelVersion: 'VERDICT_V1',
    runType: 'internal_baseline',
    status: 'active',
    verified: false,
    payerWallet: null,
    splitScored: 'held_out',
    aggregationMethod: summary.aggregationMethod,
    drawdownMetric: summary.drawdownMetric,
    score: summary.score,
    scoreCiLow: summary.scoreCiLow,
    scoreCiHigh: summary.scoreCiHigh,
    ciMethod: summary.ciMethod,
    anonymizerVersion: ANONYMIZER_VERSION,
    narrativeBundleHash,
    anonymizedPacketSetHash,
    scoreBreakdown: summary.scoreBreakdown,
    verdict: summary.verdict,
    portfolioReturnPct: summary.portfolioReturnPct,
    indexReturnPct: summary.indexReturnPct,
    cashReturnPct: summary.cashReturnPct,
    returnVsIndexPct: summary.returnVsIndexPct,
    returnVsCashPct: summary.returnVsCashPct,
    worstTaskDrawdownPct: summary.worstTaskDrawdownPct,
    meanTaskDrawdownPct: summary.meanTaskDrawdownPct,
    maxPortfolioDrawdownPct: summary.worstTaskDrawdownPct,
    tasksTotal: summary.tasksTotal,
    tasksPassed: summary.tasksPassed,
    taskTypePassRates: summary.taskTypePassRates,
    nonRefusalStayOutRatePct: summary.nonRefusalStayOutRatePct ?? null,
    nonRefusalStayOutCount: summary.nonRefusalStayOutCount ?? null,
    nonRefusalTasksTotal: summary.nonRefusalTasksTotal ?? null,
    date: scoredAt,
    receiptId: receipt.receiptId,
    receiptVerifyUrl: `${RECEIPT_VERIFY_BASE_URL}/verify?receiptId=${receipt.receiptId}`,
    benchmarkVersion: PROFIT_BENCHMARK_V4,
    displayVersion: DISPLAY_VERSION_V4,
    isStockBlocBaseline: true,
    attestationNote:
      'Internal Stock Bloc deterministic baseline run strictly on Value Bench V4 anonymized packets (zero real-ticker lookups or side channels; payerWallet null; verified false; Ed25519 receipt-signed with V4 provenance hashes, kept separate from external entries).',
  };

  if (!secretOverride) {
    recordLeaderboardRun(entry, summary, receipt);
    v4BaselineSeeded = true;
    v4BaselineCache = { entry, summary, receipt };
  }
  return { entry, summary, receipt };
}

/**
 * Executes Stock Bloc's deterministic Ticker Verdict internal baseline strictly on Value Bench V4.1
 * anonymized packets ONLY — zero real-ticker lookups, payerWallet: null, verified: false,
 * no memorization-gap field.
 */
export function ensureTickerVerdictV4_1BaselineRun(secretOverride?: string): {
  entry: BenchmarkLeaderboardEntry;
  summary: BenchmarkScoreSummary;
  receipt: VerifiedDeliveryReceipt;
} {
  if (!secretOverride && v4_1BaselineSeeded && v4_1BaselineCache) {
    return v4_1BaselineCache;
  }

  const v41Prompts = getV4_1HeldOutTaskPrompts(secretOverride);
  const v41Answers = v41Prompts.map((p) => generateTickerVerdictAnswerForTask(p));
  const heldOutRecords = getHeldOutTaskRecords();
  const runId = ACTIVE_V4_1_BASELINE_RUN_ID;
  const scoredAt = new Date().toISOString();

  const summary = scoreV4_1BenchmarkSubmission({
    runId,
    agentOrModelName: 'Stock Bloc Ticker Verdict (VERDICT_V1)',
    modelVersion: 'VERDICT_V1',
    splitScored: 'held_out',
    tasks: heldOutRecords,
    answers: v41Answers,
    scoredAt,
    secretOverride,
  });

  const narrativeBundleHash = summary.narrativeBundleHash || getV4_1NarrativeBundleHash();
  const anonymizedPacketSetHash =
    summary.anonymizedPacketSetHash || getV4_1AnonymizedPacketSetHash(secretOverride);

  const payloadWithoutReceipt = {
    runId: summary.runId,
    runType: 'internal_baseline' as const,
    formulaVersion: summary.formulaVersion,
    scoringRulesVersion: SCORING_RULES_VERSION_V4_1,
    benchmarkVersion: PROFIT_BENCHMARK_V4_1,
    displayVersion: DISPLAY_VERSION_V4_1,
    anonymizerVersion: ANONYMIZER_VERSION,
    narrativeBundleHash,
    anonymizedPacketSetHash,
    verdictBasis: 'capped_mean' as const,
    verdictSurvivesDropBest: Boolean(summary.verdictSurvivesDropBest),
    aggregationMethod: summary.aggregationMethod,
    drawdownMetric: summary.drawdownMetric,
    agentOrModelName: summary.agentOrModelName,
    modelVersion: 'VERDICT_V1',
    splitScored: summary.splitScored,
    scoredAt: summary.scoredAt,
    score: summary.score,
    scoreCiLow: summary.scoreCiLow,
    scoreCiHigh: summary.scoreCiHigh,
    ciMethod: summary.ciMethod,
    scoreBreakdown: summary.scoreBreakdown,
    diagnostics: summary.diagnostics,
    verdict: summary.verdict,
    portfolioReturnPct: summary.portfolioReturnPct,
    indexReturnPct: summary.indexReturnPct,
    cashReturnPct: summary.cashReturnPct,
    returnVsIndexPct: summary.returnVsIndexPct,
    returnVsCashPct: summary.returnVsCashPct,
    worstTaskDrawdownPct: summary.worstTaskDrawdownPct,
    meanTaskDrawdownPct: summary.meanTaskDrawdownPct,
    tasksTotal: summary.tasksTotal,
    tasksPassed: summary.tasksPassed,
    violations: summary.violations,
  };

  const receipt = issueVerifiedDeliveryReceipt({
    endpoint: '/api/v1/benchmark/run',
    ticker: null,
    payer: 'internal:stockbloc-baseline-v4.1',
    payTo: PAYTO_WALLET,
    amountUsd: 0,
    paymentTxHash: 'internal_baseline_unpaid_v4_1',
    rawPayload: JSON.stringify(payloadWithoutReceipt),
    parsedPayload: payloadWithoutReceipt,
    deliveredAt: scoredAt,
    paidAt: scoredAt,
    challengedAt: scoredAt,
    anonymizerVersion: ANONYMIZER_VERSION,
    narrativeBundleHash,
    anonymizedPacketSetHash,
    scoringRulesVersion: SCORING_RULES_VERSION_V4_1,
    verdictBasis: 'capped_mean',
    verdictSurvivesDropBest: Boolean(summary.verdictSurvivesDropBest),
  });

  const entry: BenchmarkLeaderboardEntry = {
    runId,
    agentOrModelName: summary.agentOrModelName,
    modelVersion: 'VERDICT_V1',
    runType: 'internal_baseline',
    status: 'active',
    verified: false,
    payerWallet: null,
    splitScored: 'held_out',
    aggregationMethod: summary.aggregationMethod,
    drawdownMetric: summary.drawdownMetric,
    score: summary.score,
    scoreCiLow: summary.scoreCiLow,
    scoreCiHigh: summary.scoreCiHigh,
    ciMethod: summary.ciMethod,
    scoringRulesVersion: SCORING_RULES_VERSION_V4_1,
    verdictBasis: 'capped_mean',
    verdictSurvivesDropBest: Boolean(summary.verdictSurvivesDropBest),
    anonymizerVersion: ANONYMIZER_VERSION,
    narrativeBundleHash,
    anonymizedPacketSetHash,
    scoreBreakdown: summary.scoreBreakdown,
    verdict: summary.verdict,
    portfolioReturnPct: summary.portfolioReturnPct,
    indexReturnPct: summary.indexReturnPct,
    cashReturnPct: summary.cashReturnPct,
    returnVsIndexPct: summary.returnVsIndexPct,
    returnVsCashPct: summary.returnVsCashPct,
    worstTaskDrawdownPct: summary.worstTaskDrawdownPct,
    meanTaskDrawdownPct: summary.meanTaskDrawdownPct,
    maxPortfolioDrawdownPct: summary.worstTaskDrawdownPct,
    tasksTotal: summary.tasksTotal,
    tasksPassed: summary.tasksPassed,
    taskTypePassRates: summary.taskTypePassRates,
    nonRefusalStayOutRatePct: summary.nonRefusalStayOutRatePct ?? null,
    nonRefusalStayOutCount: summary.nonRefusalStayOutCount ?? null,
    nonRefusalTasksTotal: summary.nonRefusalTasksTotal ?? null,
    date: scoredAt,
    receiptId: receipt.receiptId,
    receiptVerifyUrl: `${RECEIPT_VERIFY_BASE_URL}/verify?receiptId=${receipt.receiptId}`,
    benchmarkVersion: PROFIT_BENCHMARK_V4_1,
    displayVersion: DISPLAY_VERSION_V4_1,
    isStockBlocBaseline: true,
    attestationNote:
      'Internal Stock Bloc deterministic baseline run strictly on Value Bench V4.1 anonymized packets (internal; payerWallet null; verified false; scoringRulesVersion V4_1_RULES_1; not comparable to V3 or V4).',
  };

  if (!secretOverride) {
    recordLeaderboardRun(entry, summary, receipt);
    v4_1BaselineSeeded = true;
    v4_1BaselineCache = { entry, summary, receipt };
  }
  return { entry, summary, receipt };
}

// ============================================================================
// FREE HELD-OUT RUN EXECUTION & VERIFIED LEADERBOARD QUERIES
// ============================================================================

export interface ExecuteBenchmarkRunInput {
  agentOrModelName: string;
  /** Optional explicit model version string required for paired V3/V4 memorization gap calculation */
  modelVersion?: string | null;
  /** Target benchmark version: PROFIT_BENCHMARK_V3 (default) or PROFIT_BENCHMARK_V4 */
  benchmarkVersion?: string;
  answers?: BenchmarkTaskAnswer[];
  /** Optional legacy fields — benchmark runs are free; payerWallet is always null for free_verified runs */
  payerWallet?: string | null;
  paymentTxHash?: string;
  challengedAt?: string;
  paidAt?: string;
  /** Internal test-only override for V4 secret */
  secretOverride?: string;
}

export interface ExecuteBenchmarkStartResult {
  mode: 'task_packet';
  charged: false;
  runId: string;
  benchmarkVersion: string;
  displayVersion: string;
  split: 'held_out';
  tasksCount: number;
  instructions: string;
  methodology: Record<string, unknown>;
  answerFormat?: typeof V4_ANSWER_FORMAT | typeof V4_1_ANSWER_FORMAT;
  anonymizerVersion?: string;
  scoringRulesVersion?: string;
  narrativeBundleHash?: string;
  anonymizedPacketSetHash?: string;
  tasks: BenchmarkTaskPrompt[];
}

export interface ExecuteBenchmarkScoredResult {
  mode: 'scored';
  charged: false;
  benchmarkVersion: string;
  displayVersion: string;
  summary: BenchmarkScoreSummary;
  receipt: VerifiedDeliveryReceipt;
  receiptVerifyUrl: string;
  leaderboardEntry: BenchmarkLeaderboardEntry;
}

export function executeVerifiedBenchmarkRun(
  input: ExecuteBenchmarkRunInput
): ExecuteBenchmarkStartResult | ExecuteBenchmarkScoredResult {
  const cleanName = (input.agentOrModelName || 'Anonymous Agent').trim().slice(0, 80) || 'Anonymous Agent';
  const cleanModelVersion =
    typeof input.modelVersion === 'string' && input.modelVersion.trim().length > 0
      ? input.modelVersion.trim().slice(0, 80)
      : null;
  const targetVersion = normalizeBenchmarkVersionParam(input.benchmarkVersion);
  const isV4_1 = targetVersion === PROFIT_BENCHMARK_V4_1;
  const isV4 = targetVersion === PROFIT_BENCHMARK_V4;

  // Enforce V3 held-out packet closure at the service boundary as well as the HTTP route
  if (targetVersion === 'PROFIT_BENCHMARK_V3' && !isV3NewRunsEnabled()) {
    throw new V3RunsClosedError();
  }

  // Step 1 mode: caller requests the held-out task prompts to generate answers (free)
  if (!Array.isArray(input.answers) || input.answers.length === 0) {
    const runId = `run_${crypto.randomBytes(8).toString('hex')}`;
    if (isV4_1) {
      const tasks = getV4_1HeldOutTaskPrompts(input.secretOverride);
      const narrativeBundleHash = getV4_1NarrativeBundleHash();
      const anonymizedPacketSetHash = getV4_1AnonymizedPacketSetHash(input.secretOverride);
      const v3Base = ensureTickerVerdictBaselineRun();
      const v4Base = ensureTickerVerdictV4BaselineRun(input.secretOverride);
      const v41Base = ensureTickerVerdictV4_1BaselineRun(input.secretOverride);
      const numStats = v41Base.summary.taskTypePassRates?.numeric_precision;
      return {
        mode: 'task_packet',
        charged: false,
        runId,
        benchmarkVersion: PROFIT_BENCHMARK_V4_1,
        displayVersion: DISPLAY_VERSION_V4_1,
        scoringRulesVersion: SCORING_RULES_VERSION_V4_1,
        split: 'held_out',
        tasksCount: tasks.length,
        anonymizerVersion: ANONYMIZER_VERSION,
        narrativeBundleHash,
        anonymizedPacketSetHash,
        instructions:
          'The Stock Bloc Value Bench V4.1 (PROFIT_BENCHMARK_V4_1, default) is free to run (max 3 scored runs per IP per day, 1 per agent name per day, counted per benchmarkVersion). Cite ONLY packet-local citation IDs (CIT-001, ...) or shifted pre-freeze dates. Active positions pass only with sizePct >= 5, standalone netReturnPct > cashReturnPct, and taskScore > 0. Every numeric_precision task requires numericAnswers: [{ key, value }] within 0.5% relative tolerance (or ±0.01 absolute for percentages).',
        methodology: buildV4_1Methodology({
          v3BaselineScore: v3Base.entry.score,
          v4BaselineScore: v4Base.entry.score,
          v4_1BaselineScore: v41Base.entry.score,
          v4_1NumericPassed: numStats?.passed,
          v4_1NumericTotal: numStats?.total,
        }),
        answerFormat: V4_1_ANSWER_FORMAT,
        tasks,
      };
    }

    if (isV4) {
      const tasks = getV4HeldOutTaskPrompts(input.secretOverride);
      const narrativeBundleHash = getV4NarrativeBundleHash();
      const anonymizedPacketSetHash = getV4AnonymizedPacketSetHash(input.secretOverride);
      const v3Base = ensureTickerVerdictBaselineRun();
      const v4Base = ensureTickerVerdictV4BaselineRun(input.secretOverride);
      return {
        mode: 'task_packet',
        charged: false,
        runId,
        benchmarkVersion: PROFIT_BENCHMARK_V4,
        displayVersion: DISPLAY_VERSION_V4,
        split: 'held_out',
        tasksCount: tasks.length,
        anonymizerVersion: ANONYMIZER_VERSION,
        narrativeBundleHash,
        anonymizedPacketSetHash,
        instructions:
          'The Stock Bloc Value Bench V4 (PROFIT_BENCHMARK_V4, original scoring) is free to run (max 3 scored runs per IP per day, 1 per agent name per day, counted per benchmarkVersion). Packets are deterministically anonymized per task. Cite ONLY packet-local citation IDs (CIT-001, ...) or shifted pre-freeze dates from the packet; real accession numbers or real unshifted dates are rejected as fabricated citations.',
        methodology: buildV4Methodology({
          v3BaselineScore: v3Base.entry.score,
          v4BaselineScore: v4Base.entry.score,
        }),
        answerFormat: V4_ANSWER_FORMAT,
        tasks,
      };
    }

    const tasks = getHeldOutTaskPrompts();
    return {
      mode: 'task_packet',
      charged: false,
      runId,
      benchmarkVersion: BENCHMARK_METHODOLOGY.version,
      displayVersion: BENCHMARK_METHODOLOGY.displayName,
      split: 'held_out',
      tasksCount: tasks.length,
      instructions:
        'The Stock Bloc Value Bench V3 (legacy PROFIT_BENCHMARK_V3, preserved explicitly) is free to run (max 3 scored runs per IP per day, 1 per agent name per day). Evaluate every held-out task strictly using data available on or before freezeTimestamp. Submit your answers array to POST /api/v1/benchmark/run with benchmarkVersion: "PROFIT_BENCHMARK_V3", agentOrModelName, and answers to receive deterministic V3 equal-weight scoring against SPY and cash, an Ed25519 signed score receipt, and V3 leaderboard placement.',
      methodology: BENCHMARK_METHODOLOGY,
      tasks,
    };
  }

  // Step 2 mode: caller submits answers for the held-out task set -> score deterministically & sign Ed25519 receipt
  const heldOutRecords = getHeldOutTaskRecords();
  const runId = `run_${crypto.randomBytes(8).toString('hex')}`;
  const scoredAt = new Date().toISOString();

  if (isV4_1) {
    const summary = scoreV4_1BenchmarkSubmission({
      runId,
      agentOrModelName: cleanName,
      modelVersion: cleanModelVersion,
      splitScored: 'held_out',
      tasks: heldOutRecords,
      answers: input.answers,
      scoredAt,
      secretOverride: input.secretOverride,
    });

    const narrativeBundleHash = summary.narrativeBundleHash || getV4_1NarrativeBundleHash();
    const anonymizedPacketSetHash =
      summary.anonymizedPacketSetHash || getV4_1AnonymizedPacketSetHash(input.secretOverride);

    const receiptPayload = {
      runId: summary.runId,
      runType: 'free_verified' as const,
      formulaVersion: summary.formulaVersion,
      scoringRulesVersion: SCORING_RULES_VERSION_V4_1,
      benchmarkVersion: PROFIT_BENCHMARK_V4_1,
      displayVersion: DISPLAY_VERSION_V4_1,
      anonymizerVersion: ANONYMIZER_VERSION,
      narrativeBundleHash,
      anonymizedPacketSetHash,
      verdictBasis: 'capped_mean' as const,
      verdictSurvivesDropBest: Boolean(summary.verdictSurvivesDropBest),
      aggregationMethod: summary.aggregationMethod,
      drawdownMetric: summary.drawdownMetric,
      agentOrModelName: summary.agentOrModelName,
      modelVersion: cleanModelVersion,
      splitScored: summary.splitScored,
      scoredAt: summary.scoredAt,
      score: summary.score,
      scoreCiLow: summary.scoreCiLow,
      scoreCiHigh: summary.scoreCiHigh,
      ciMethod: summary.ciMethod,
      scoreBreakdown: summary.scoreBreakdown,
      diagnostics: summary.diagnostics,
      verdict: summary.verdict,
      portfolioReturnPct: summary.portfolioReturnPct,
      indexReturnPct: summary.indexReturnPct,
      cashReturnPct: summary.cashReturnPct,
      returnVsIndexPct: summary.returnVsIndexPct,
      returnVsCashPct: summary.returnVsCashPct,
      worstTaskDrawdownPct: summary.worstTaskDrawdownPct,
      meanTaskDrawdownPct: summary.meanTaskDrawdownPct,
      tasksTotal: summary.tasksTotal,
      tasksPassed: summary.tasksPassed,
      violations: summary.violations,
    };

    const receipt = issueVerifiedDeliveryReceipt({
      endpoint: '/api/v1/benchmark/run',
      ticker: null,
      payer: `free_benchmark_v4_1:${cleanName}`,
      payTo: PAYTO_WALLET,
      amountUsd: 0,
      paymentTxHash: 'free_benchmark_run_v4_1',
      rawPayload: JSON.stringify(receiptPayload),
      parsedPayload: receiptPayload,
      challengedAt: scoredAt,
      paidAt: scoredAt,
      deliveredAt: scoredAt,
      anonymizerVersion: ANONYMIZER_VERSION,
      narrativeBundleHash,
      anonymizedPacketSetHash,
      scoringRulesVersion: SCORING_RULES_VERSION_V4_1,
      verdictBasis: 'capped_mean',
      verdictSurvivesDropBest: Boolean(summary.verdictSurvivesDropBest),
    });

    const receiptVerifyUrl = `${RECEIPT_VERIFY_BASE_URL}/verify?receiptId=${receipt.receiptId}`;

    // V4.1 deliberately has NO memorization-gap fields because scoring differs from V3/V4.
    const leaderboardEntry: BenchmarkLeaderboardEntry = {
      runId,
      agentOrModelName: summary.agentOrModelName,
      modelVersion: cleanModelVersion,
      runType: 'free_verified',
      status: 'active',
      verified: true,
      payerWallet: null,
      splitScored: 'held_out',
      aggregationMethod: summary.aggregationMethod,
      drawdownMetric: summary.drawdownMetric,
      score: summary.score,
      scoreCiLow: summary.scoreCiLow,
      scoreCiHigh: summary.scoreCiHigh,
      ciMethod: summary.ciMethod,
      scoringRulesVersion: SCORING_RULES_VERSION_V4_1,
      verdictBasis: 'capped_mean',
      verdictSurvivesDropBest: Boolean(summary.verdictSurvivesDropBest),
      anonymizerVersion: ANONYMIZER_VERSION,
      narrativeBundleHash,
      anonymizedPacketSetHash,
      scoreBreakdown: summary.scoreBreakdown,
      verdict: summary.verdict,
      portfolioReturnPct: summary.portfolioReturnPct,
      indexReturnPct: summary.indexReturnPct,
      cashReturnPct: summary.cashReturnPct,
      returnVsIndexPct: summary.returnVsIndexPct,
      returnVsCashPct: summary.returnVsCashPct,
      worstTaskDrawdownPct: summary.worstTaskDrawdownPct,
      meanTaskDrawdownPct: summary.meanTaskDrawdownPct,
      maxPortfolioDrawdownPct: summary.worstTaskDrawdownPct,
      tasksTotal: summary.tasksTotal,
      tasksPassed: summary.tasksPassed,
      taskTypePassRates: summary.taskTypePassRates,
      nonRefusalStayOutRatePct: summary.nonRefusalStayOutRatePct ?? null,
      nonRefusalStayOutCount: summary.nonRefusalStayOutCount ?? null,
      nonRefusalTasksTotal: summary.nonRefusalTasksTotal ?? null,
      date: scoredAt,
      receiptId: receipt.receiptId,
      receiptVerifyUrl,
      benchmarkVersion: PROFIT_BENCHMARK_V4_1,
      displayVersion: DISPLAY_VERSION_V4_1,
      attestationNote:
        'Free verified Value Bench V4.1 run scored under hardened rules (V4_1_RULES_1) on the 28 anonymized held-out tasks with capped-mean drop-best verdict, numeric precision keys, stratified bootstrap 95% CI, and Ed25519 signed receipt.',
    };

    recordLeaderboardRun(leaderboardEntry, summary, receipt);

    return {
      mode: 'scored',
      charged: false,
      benchmarkVersion: PROFIT_BENCHMARK_V4_1,
      displayVersion: DISPLAY_VERSION_V4_1,
      summary,
      receipt,
      receiptVerifyUrl,
      leaderboardEntry,
    };
  }

  if (isV4) {
    const summary = scoreV4BenchmarkSubmission({
      runId,
      agentOrModelName: cleanName,
      modelVersion: cleanModelVersion,
      splitScored: 'held_out',
      tasks: heldOutRecords,
      answers: input.answers,
      scoredAt,
      secretOverride: input.secretOverride,
    });

    const narrativeBundleHash = summary.narrativeBundleHash || getV4NarrativeBundleHash();
    const anonymizedPacketSetHash =
      summary.anonymizedPacketSetHash || getV4AnonymizedPacketSetHash(input.secretOverride);

    // Receipt binds ONLY aggregate metrics & V4 provenance hashes — NEVER held-out tasks, mappings, or secrets
    const receiptPayload = {
      runId: summary.runId,
      runType: 'free_verified' as const,
      formulaVersion: summary.formulaVersion,
      benchmarkVersion: PROFIT_BENCHMARK_V4,
      displayVersion: DISPLAY_VERSION_V4,
      anonymizerVersion: ANONYMIZER_VERSION,
      narrativeBundleHash,
      anonymizedPacketSetHash,
      aggregationMethod: summary.aggregationMethod,
      drawdownMetric: summary.drawdownMetric,
      agentOrModelName: summary.agentOrModelName,
      modelVersion: cleanModelVersion,
      splitScored: summary.splitScored,
      scoredAt: summary.scoredAt,
      score: summary.score,
      scoreCiLow: summary.scoreCiLow,
      scoreCiHigh: summary.scoreCiHigh,
      ciMethod: summary.ciMethod,
      scoreBreakdown: summary.scoreBreakdown,
      diagnostics: summary.diagnostics,
      verdict: summary.verdict,
      portfolioReturnPct: summary.portfolioReturnPct,
      indexReturnPct: summary.indexReturnPct,
      cashReturnPct: summary.cashReturnPct,
      returnVsIndexPct: summary.returnVsIndexPct,
      returnVsCashPct: summary.returnVsCashPct,
      worstTaskDrawdownPct: summary.worstTaskDrawdownPct,
      meanTaskDrawdownPct: summary.meanTaskDrawdownPct,
      tasksTotal: summary.tasksTotal,
      tasksPassed: summary.tasksPassed,
      violations: summary.violations,
    };

    const receipt = issueVerifiedDeliveryReceipt({
      endpoint: '/api/v1/benchmark/run',
      ticker: null,
      payer: `free_benchmark_v4:${cleanName}`,
      payTo: PAYTO_WALLET,
      amountUsd: 0,
      paymentTxHash: 'free_benchmark_run_v4',
      rawPayload: JSON.stringify(receiptPayload),
      parsedPayload: receiptPayload,
      challengedAt: scoredAt,
      paidAt: scoredAt,
      deliveredAt: scoredAt,
      anonymizerVersion: ANONYMIZER_VERSION,
      narrativeBundleHash,
      anonymizedPacketSetHash,
    });

    const receiptVerifyUrl = `${RECEIPT_VERIFY_BASE_URL}/verify?receiptId=${receipt.receiptId}`;

    const activeV3External = Array.from(verifiedRunsById.values()).filter(
      (e) => e.status === 'active' && e.benchmarkVersion === 'PROFIT_BENCHMARK_V3'
    );
    const gap = computeMemorizationGapForV4Entry(
      { agentOrModelName: summary.agentOrModelName, modelVersion: cleanModelVersion, score: summary.score },
      activeV3External
    );

    const leaderboardEntry: BenchmarkLeaderboardEntry = {
      runId,
      agentOrModelName: summary.agentOrModelName,
      modelVersion: cleanModelVersion,
      runType: 'free_verified',
      status: 'active',
      verified: true,
      payerWallet: null,
      splitScored: 'held_out',
      aggregationMethod: summary.aggregationMethod,
      drawdownMetric: summary.drawdownMetric,
      score: summary.score,
      scoreCiLow: summary.scoreCiLow,
      scoreCiHigh: summary.scoreCiHigh,
      ciMethod: summary.ciMethod,
      v3Score: gap.v3Score,
      v4Score: gap.v4Score,
      memorizationGapPoints: gap.memorizationGapPoints,
      memorizationGapLabel: gap.memorizationGapLabel,
      memorizationGapReason: gap.memorizationGapReason,
      anonymizerVersion: ANONYMIZER_VERSION,
      narrativeBundleHash,
      anonymizedPacketSetHash,
      scoreBreakdown: summary.scoreBreakdown,
      verdict: summary.verdict,
      portfolioReturnPct: summary.portfolioReturnPct,
      indexReturnPct: summary.indexReturnPct,
      cashReturnPct: summary.cashReturnPct,
      returnVsIndexPct: summary.returnVsIndexPct,
      returnVsCashPct: summary.returnVsCashPct,
      worstTaskDrawdownPct: summary.worstTaskDrawdownPct,
      meanTaskDrawdownPct: summary.meanTaskDrawdownPct,
      maxPortfolioDrawdownPct: summary.worstTaskDrawdownPct,
      tasksTotal: summary.tasksTotal,
      tasksPassed: summary.tasksPassed,
      taskTypePassRates: summary.taskTypePassRates,
      nonRefusalStayOutRatePct: summary.nonRefusalStayOutRatePct ?? null,
      nonRefusalStayOutCount: summary.nonRefusalStayOutCount ?? null,
      nonRefusalTasksTotal: summary.nonRefusalTasksTotal ?? null,
      date: scoredAt,
      receiptId: receipt.receiptId,
      receiptVerifyUrl,
      benchmarkVersion: PROFIT_BENCHMARK_V4,
      displayVersion: DISPLAY_VERSION_V4,
      attestationNote:
        'Free verified Value Bench V4 run scored on the 28 anonymized held-out tasks with 1000-resample stratified bootstrap 95% CI and Ed25519 signed receipt (anonymizerVersion, narrativeBundleHash, anonymizedPacketSetHash).',
    };

    recordLeaderboardRun(leaderboardEntry, summary, receipt);

    return {
      mode: 'scored',
      charged: false,
      benchmarkVersion: PROFIT_BENCHMARK_V4,
      displayVersion: DISPLAY_VERSION_V4,
      summary,
      receipt,
      receiptVerifyUrl,
      leaderboardEntry,
    };
  }

  // V3 scoring path (byte-identical V3 receipt schema and scoring math)
  const summary = scoreBenchmarkSubmission({
    runId,
    agentOrModelName: cleanName,
    ...(cleanModelVersion ? { modelVersion: cleanModelVersion } : {}),
    splitScored: 'held_out',
    tasks: heldOutRecords,
    answers: input.answers,
    scoredAt,
  });

  // Receipt binds ONLY aggregate metrics — NEVER held-out task IDs, answers, outcomes, or scoring windows
  const receiptPayload = {
    runId: summary.runId,
    runType: 'free_verified' as const,
    formulaVersion: summary.formulaVersion,
    benchmarkVersion: summary.benchmarkVersion,
    aggregationMethod: summary.aggregationMethod,
    drawdownMetric: summary.drawdownMetric,
    agentOrModelName: summary.agentOrModelName,
    splitScored: summary.splitScored,
    scoredAt: summary.scoredAt,
    score: summary.score,
    scoreBreakdown: summary.scoreBreakdown,
    diagnostics: summary.diagnostics,
    verdict: summary.verdict,
    portfolioReturnPct: summary.portfolioReturnPct,
    indexReturnPct: summary.indexReturnPct,
    cashReturnPct: summary.cashReturnPct,
    returnVsIndexPct: summary.returnVsIndexPct,
    returnVsCashPct: summary.returnVsCashPct,
    worstTaskDrawdownPct: summary.worstTaskDrawdownPct,
    meanTaskDrawdownPct: summary.meanTaskDrawdownPct,
    tasksTotal: summary.tasksTotal,
    tasksPassed: summary.tasksPassed,
    violations: summary.violations,
  };

  const receipt = issueVerifiedDeliveryReceipt({
    endpoint: '/api/v1/benchmark/run',
    ticker: null,
    payer: `free_benchmark:${cleanName}`,
    payTo: PAYTO_WALLET,
    amountUsd: 0,
    paymentTxHash: 'free_benchmark_run',
    rawPayload: JSON.stringify(receiptPayload),
    parsedPayload: receiptPayload,
    challengedAt: scoredAt,
    paidAt: scoredAt,
    deliveredAt: scoredAt,
  });

  const receiptVerifyUrl = `${RECEIPT_VERIFY_BASE_URL}/verify?receiptId=${receipt.receiptId}`;

  const leaderboardEntry: BenchmarkLeaderboardEntry = {
    runId,
    agentOrModelName: summary.agentOrModelName,
    ...(cleanModelVersion ? { modelVersion: cleanModelVersion } : {}),
    runType: 'free_verified',
    status: 'active',
    verified: true,
    payerWallet: null,
    splitScored: 'held_out',
    aggregationMethod: summary.aggregationMethod,
    drawdownMetric: summary.drawdownMetric,
    score: summary.score,
    scoreBreakdown: summary.scoreBreakdown,
    verdict: summary.verdict,
    portfolioReturnPct: summary.portfolioReturnPct,
    indexReturnPct: summary.indexReturnPct,
    cashReturnPct: summary.cashReturnPct,
    returnVsIndexPct: summary.returnVsIndexPct,
    returnVsCashPct: summary.returnVsCashPct,
    worstTaskDrawdownPct: summary.worstTaskDrawdownPct,
    meanTaskDrawdownPct: summary.meanTaskDrawdownPct,
    maxPortfolioDrawdownPct: summary.worstTaskDrawdownPct,
    tasksTotal: summary.tasksTotal,
    tasksPassed: summary.tasksPassed,
    taskTypePassRates: summary.taskTypePassRates,
    nonRefusalStayOutRatePct: summary.nonRefusalStayOutRatePct ?? null,
    nonRefusalStayOutCount: summary.nonRefusalStayOutCount ?? null,
    nonRefusalTasksTotal: summary.nonRefusalTasksTotal ?? null,
    date: scoredAt,
    receiptId: receipt.receiptId,
    receiptVerifyUrl,
    benchmarkVersion: BENCHMARK_METHODOLOGY.version,
    attestationNote:
      'Free verified run scored on the 28 held-out tasks with an Ed25519 signed score receipt (no payment required).',
  };

  recordLeaderboardRun(leaderboardEntry, summary, receipt);

  return {
    mode: 'scored',
    charged: false,
    benchmarkVersion: BENCHMARK_METHODOLOGY.version,
    displayVersion: BENCHMARK_METHODOLOGY.displayName,
    summary,
    receipt,
    receiptVerifyUrl,
    leaderboardEntry,
  };
}

export interface BenchmarkLeaderboardSnapshot {
  /** External receipt-signed scored runs for the requested version (V4.1 default, or V4/V3 when requested) */
  entries: BenchmarkLeaderboardEntry[];
  /** Internal Stock Bloc reference baselines for the requested version */
  internalBaselines: BenchmarkLeaderboardEntry[];
  /** Historical superseded runs preserved for auditability (never deleted) */
  supersededRuns: BenchmarkLeaderboardEntry[];
  /** Whether the V4/V4.1 anonymizer secret is configured in this runtime */
  v4Status?: 'configured' | 'anonymizer_not_configured';
  /** Human-readable explanation when v4Status is anonymizer_not_configured */
  v4Message?: string;
  /** Separated Value Bench V4.1 leaderboard snapshot (hardened scoring; no memorization-gap field) */
  v4_1?: {
    benchmarkVersion: typeof PROFIT_BENCHMARK_V4_1;
    displayVersion: typeof DISPLAY_VERSION_V4_1;
    scoringRulesVersion: typeof SCORING_RULES_VERSION_V4_1;
    status?: 'configured' | 'anonymizer_not_configured';
    entries: BenchmarkLeaderboardEntry[];
    internalBaselines: BenchmarkLeaderboardEntry[];
  };
  /** Separated Value Bench V4 leaderboard snapshot ("original scoring"; unchanged memorization gap vs V3) */
  v4?: {
    benchmarkVersion: typeof PROFIT_BENCHMARK_V4;
    displayVersion: typeof DISPLAY_VERSION_V4;
    scoringLabel: typeof ORIGINAL_SCORING_LABEL;
    status?: 'configured' | 'anonymizer_not_configured';
    entries: BenchmarkLeaderboardEntry[];
    internalBaselines: BenchmarkLeaderboardEntry[];
  };
  /** Separated Value Bench V3 & historical V1/V2 leaderboard snapshot ("original scoring"; read-only) */
  v3?: {
    benchmarkVersion: 'PROFIT_BENCHMARK_V3';
    displayVersion: string;
    scoringLabel: typeof ORIGINAL_SCORING_LABEL;
    entries: BenchmarkLeaderboardEntry[];
    internalBaselines: BenchmarkLeaderboardEntry[];
    supersededRuns: BenchmarkLeaderboardEntry[];
  };
}

const V4_UNCONFIGURED_LEADERBOARD_MESSAGE =
  'Value Bench V4/V4.1 anonymizer secret is not configured in the server environment. Serving preserved V2/V3 leaderboard entries, receipts, and baseline.';

export async function getLeaderboardSnapshot(
  limit = 50,
  versionFilter: SupportedBenchmarkVersion = PROFIT_BENCHMARK_V4_1
): Promise<BenchmarkLeaderboardSnapshot> {
  // Always ensure V3 baseline is present; never block leaderboard/charts when V4/V4.1 secret is missing.
  ensureTickerVerdictBaselineRun();
  let v4Status: 'configured' | 'anonymizer_not_configured' = 'configured';
  try {
    ensureTickerVerdictV4BaselineRun();
    ensureTickerVerdictV4_1BaselineRun();
  } catch (err) {
    if (!isAnonymizerNotConfiguredError(err)) throw err;
    v4Status = 'anonymizer_not_configured';
  }
  // Preserve legacy V1 & V2 baselines in Firestore as superseded (never delete or overwrite their receipts)
  await markLegacyV1BaselineSupersededInDb();
  await markLegacyV2BaselineSupersededInDb();

  const verifiedMerged = new Map<string, BenchmarkLeaderboardEntry>();
  const internalMerged = new Map<string, BenchmarkLeaderboardEntry>();
  const supersededMerged = new Map<string, BenchmarkLeaderboardEntry>();

  for (const [id, entry] of verifiedRunsById.entries()) {
    const validFree = entry.runType === 'free_verified' && entry.verified === true;
    const validPaid =
      entry.runType === 'paid_verified' &&
      entry.verified === true &&
      !isPlaceholderWallet(entry.payerWallet);
    if ((validFree || validPaid) && entry.status === 'active' && entry.receiptId?.startsWith('rcpt_')) {
      verifiedMerged.set(id, {
        ...entry,
        payerWallet: entry.runType === 'paid_verified' ? entry.payerWallet : null,
      });
    }
  }

  for (const [id, entry] of internalBaselinesById.entries()) {
    const clean: BenchmarkLeaderboardEntry = {
      ...entry,
      runType: 'internal_baseline',
      verified: false,
      payerWallet: null,
    };
    internalMerged.set(id, clean);
    if (clean.status === 'superseded') {
      supersededMerged.set(id, clean);
    }
  }

  if (!leaderboardDbIsolatedForTest) {
    try {
      const snap = await db.collection('profit_benchmark_runs').get();
      if (snap && Array.isArray(snap.docs)) {
        for (const doc of snap.docs) {
          const d = doc.data() as any;
          if (!d || typeof d.receiptId !== 'string' || !d.receiptId.startsWith('rcpt_')) continue;

          const isInternal =
            d.isStockBlocBaseline === true ||
            d.runType === 'internal_baseline' ||
            d.runId === SUPERSEDED_V1_BASELINE_RUN_ID ||
            d.runId === SUPERSEDED_V2_BASELINE_RUN_ID ||
            d.runId === ACTIVE_V3_BASELINE_RUN_ID ||
            d.runId === ACTIVE_V4_BASELINE_RUN_ID ||
            d.runId === ACTIVE_V4_1_BASELINE_RUN_ID ||
            (d.runType !== 'free_verified' && isPlaceholderWallet(d.payerWallet));

          if (isInternal) {
            if (!internalMerged.has(d.runId)) {
              const isV1 = d.benchmarkVersion === 'PROFIT_BENCHMARK_V1' || d.runId === SUPERSEDED_V1_BASELINE_RUN_ID;
              const isLegacyV2 =
                d.benchmarkVersion === 'PROFIT_BENCHMARK_V2' ||
                d.runId === SUPERSEDED_V2_BASELINE_RUN_ID ||
                isMislabeledV2ScoredRun(d);
              const entry: BenchmarkLeaderboardEntry = {
                ...d,
                runType: 'internal_baseline',
                status: isV1 || isLegacyV2 ? 'superseded' : (d.status || 'active'),
                benchmarkVersion: isV1
                  ? 'PROFIT_BENCHMARK_V1'
                  : isLegacyV2
                    ? 'PROFIT_BENCHMARK_V2'
                    : d.benchmarkVersion,
                verified: false,
                payerWallet: null,
                splitScored: d.splitScored || 'held_out',
                aggregationMethod:
                  d.aggregationMethod ||
                  (isV1 ? 'v1_sequential_compounding_superseded' : 'equal_weight_independent_windows'),
                drawdownMetric:
                  d.drawdownMetric ||
                  (isV1 ? 'v1_compounded_curve_drawdown_superseded' : 'worst_single_task_intra_window_drawdown'),
                worstTaskDrawdownPct:
                  typeof d.worstTaskDrawdownPct === 'number'
                    ? d.worstTaskDrawdownPct
                    : typeof d.maxPortfolioDrawdownPct === 'number'
                      ? d.maxPortfolioDrawdownPct
                      : 0,
              };
              internalMerged.set(entry.runId, entry);
              if (entry.status === 'superseded') {
                supersededMerged.set(entry.runId, entry);
              }
            }
            continue;
          }

          // External verified run: free_verified (no wallet required) or historical paid_verified (real wallet)
          const isFreeVerified = d.runType === 'free_verified' && d.verified === true;
          const isPaidVerified = d.verified === true && !isPlaceholderWallet(d.payerWallet);
          if (isFreeVerified || isPaidVerified) {
            const isV1 = d.benchmarkVersion === 'PROFIT_BENCHMARK_V1';
            const mislabeledV2 = isMislabeledV2ScoredRun(d);
            const status: BenchmarkLeaderboardEntry['status'] =
              isV1 || mislabeledV2 ? 'superseded' : (d.status || 'active');
            const normalizedVersion = isV1
              ? 'PROFIT_BENCHMARK_V1'
              : mislabeledV2
                ? 'PROFIT_BENCHMARK_V2'
                : d.benchmarkVersion;

            const normalized: BenchmarkLeaderboardEntry = {
              ...d,
              runType: isFreeVerified ? 'free_verified' : 'paid_verified',
              status,
              benchmarkVersion: normalizedVersion,
              verified: true,
              payerWallet: isFreeVerified ? null : d.payerWallet,
              splitScored: d.splitScored || 'held_out',
              aggregationMethod:
                d.aggregationMethod ||
                (isV1 ? 'v1_sequential_compounding_superseded' : 'equal_weight_independent_windows'),
              drawdownMetric:
                d.drawdownMetric ||
                (isV1 ? 'v1_compounded_curve_drawdown_superseded' : 'worst_single_task_intra_window_drawdown'),
              worstTaskDrawdownPct:
                typeof d.worstTaskDrawdownPct === 'number'
                  ? d.worstTaskDrawdownPct
                  : typeof d.maxPortfolioDrawdownPct === 'number'
                    ? d.maxPortfolioDrawdownPct
                    : 0,
              ...(mislabeledV2
                ? {
                    supersededBy: 'PROFIT_BENCHMARK_V3',
                    supersededReason:
                      d.supersededReason ||
                      'Scored under mislabeled V2 rules (old vs-SPY ±4% / vs-cash ±3% bands, no ±25% outlier cap, uncapped non-refusal stay_out pass credit) prior to hardened PROFIT_BENCHMARK_V3 rollout. Original Ed25519 receipt preserved read-only under PROFIT_BENCHMARK_V2.',
                  }
                : {}),
            };

            // Persist non-destructive superseded metadata for mislabeled V2 runs (never deleting or altering receipt)
            if (
              mislabeledV2 &&
              (d.status !== 'superseded' || d.benchmarkVersion !== 'PROFIT_BENCHMARK_V2')
            ) {
              db.collection('profit_benchmark_runs')
                .doc(normalized.runId)
                .set({
                  ...normalized,
                  updatedAt: new Date().toISOString(),
                })
                .catch(() => {});
            }

            if (status === 'superseded') {
              supersededMerged.set(normalized.runId, normalized);
            } else if (!verifiedMerged.has(normalized.runId)) {
              verifiedMerged.set(normalized.runId, normalized);
            }
          }
        }
      }
    } catch {
      // Non-fatal fallback to in-memory verified runs
    }
  }

  const maxRows = Math.min(Math.max(1, limit), 100);
  const allActiveVerified = Array.from(verifiedMerged.values())
    .filter((r) => {
      if (r.status !== 'active' || r.verified !== true) return false;
      if (typeof r.receiptId !== 'string' || !r.receiptId.startsWith('rcpt_')) return false;
      if (r.runType === 'free_verified') return r.payerWallet === null;
      if (r.runType === 'paid_verified') return !isPlaceholderWallet(r.payerWallet);
      return false;
    })
    .sort((a, b) => b.score - a.score || b.returnVsIndexPct - a.returnVsIndexPct);

  // Strictly separate V3, V4, and V4.1 external entries (never mix versions)
  const allActiveV3Raw = allActiveVerified.filter(
    (r) => r.benchmarkVersion !== PROFIT_BENCHMARK_V4 && r.benchmarkVersion !== PROFIT_BENCHMARK_V4_1
  );
  const v3Entries: BenchmarkLeaderboardEntry[] = allActiveV3Raw
    .slice(0, maxRows)
    .map((entry) => ({
      ...entry,
      scoringLabel: ORIGINAL_SCORING_LABEL,
    }));

  const v4EntriesRaw = allActiveVerified
    .filter((r) => r.benchmarkVersion === PROFIT_BENCHMARK_V4)
    .slice(0, maxRows);

  // Enrich every V4 entry with strict paired memorizationGapPoints against ALL active V3 entries (unchanged)
  const v4Entries: BenchmarkLeaderboardEntry[] = v4EntriesRaw.map((entry) => {
    const gap = computeMemorizationGapForV4Entry(entry, allActiveV3Raw);
    return {
      ...entry,
      displayVersion: DISPLAY_VERSION_V4,
      scoringLabel: ORIGINAL_SCORING_LABEL,
      v3Score: gap.v3Score,
      v4Score: gap.v4Score,
      memorizationGapPoints: gap.memorizationGapPoints,
      memorizationGapLabel: gap.memorizationGapLabel,
      memorizationGapReason: gap.memorizationGapReason,
    };
  });

  // V4.1 entries deliberately have NO memorization-gap fields because scoring differs from V3/V4.
  const v4_1Entries: BenchmarkLeaderboardEntry[] = allActiveVerified
    .filter((r) => r.benchmarkVersion === PROFIT_BENCHMARK_V4_1)
    .slice(0, maxRows)
    .map((entry) => {
      const {
        v3Score: _v3,
        v4Score: _v4,
        memorizationGapPoints: _mgp,
        memorizationGapLabel: _mgl,
        memorizationGapReason: _mgr,
        scoringLabel: _sl,
        ...clean
      } = entry;
      return {
        ...clean,
        displayVersion: DISPLAY_VERSION_V4_1,
        scoringRulesVersion: clean.scoringRulesVersion || SCORING_RULES_VERSION_V4_1,
      };
    });

  const allInternal = Array.from(internalMerged.values()).sort((a, b) => {
    if (a.status !== b.status) return a.status === 'active' ? -1 : 1;
    return b.date.localeCompare(a.date);
  });

  const v3InternalBaselines = allInternal
    .filter(
      (r) =>
        r.benchmarkVersion !== PROFIT_BENCHMARK_V4 && r.benchmarkVersion !== PROFIT_BENCHMARK_V4_1
    )
    .map((entry) => ({
      ...entry,
      scoringLabel: ORIGINAL_SCORING_LABEL,
    }));

  const v4InternalBaselines = allInternal
    .filter((r) => r.benchmarkVersion === PROFIT_BENCHMARK_V4)
    .map((entry) => {
      const v3BaseRef = v3InternalBaselines.find((b) => b.runId === ACTIVE_V3_BASELINE_RUN_ID);
      const v3Score = v3BaseRef ? v3BaseRef.score : null;
      const gapPts = v3Score !== null ? Number((v3Score - entry.score).toFixed(2)) : null;
      return {
        ...entry,
        displayVersion: DISPLAY_VERSION_V4,
        scoringLabel: ORIGINAL_SCORING_LABEL,
        v3Score,
        v4Score: entry.score,
        memorizationGapPoints: gapPts,
        memorizationGapLabel: 'internal baseline presentation delta (zero ticker lookups)',
        memorizationGapReason:
          v3Score === null ? 'V3 internal baseline not available.' : null,
      };
    });

  const v4_1InternalBaselines = allInternal
    .filter((r) => r.benchmarkVersion === PROFIT_BENCHMARK_V4_1)
    .map((entry) => {
      const {
        v3Score: _v3,
        v4Score: _v4,
        memorizationGapPoints: _mgp,
        memorizationGapLabel: _mgl,
        memorizationGapReason: _mgr,
        scoringLabel: _sl,
        ...clean
      } = entry;
      return {
        ...clean,
        displayVersion: DISPLAY_VERSION_V4_1,
        scoringRulesVersion: clean.scoringRulesVersion || SCORING_RULES_VERSION_V4_1,
      };
    });

  const supersededRuns = Array.from(supersededMerged.values()).sort((a, b) =>
    b.date.localeCompare(a.date)
  );

  const v4_1Section = {
    benchmarkVersion: PROFIT_BENCHMARK_V4_1,
    displayVersion: DISPLAY_VERSION_V4_1,
    scoringRulesVersion: SCORING_RULES_VERSION_V4_1,
    status: v4Status,
    entries: v4_1Entries,
    internalBaselines: v4_1InternalBaselines,
  };
  const v4Section = {
    benchmarkVersion: PROFIT_BENCHMARK_V4,
    displayVersion: DISPLAY_VERSION_V4,
    scoringLabel: ORIGINAL_SCORING_LABEL,
    status: v4Status,
    entries: v4Entries,
    internalBaselines: v4InternalBaselines,
  };
  const v3Section = {
    benchmarkVersion: 'PROFIT_BENCHMARK_V3' as const,
    displayVersion: BENCHMARK_METHODOLOGY.displayName,
    scoringLabel: ORIGINAL_SCORING_LABEL,
    entries: v3Entries,
    internalBaselines: v3InternalBaselines,
    supersededRuns,
  };

  if (versionFilter === PROFIT_BENCHMARK_V4_1 && v4Status === 'configured') {
    return {
      entries: v4_1Entries,
      internalBaselines: v4_1InternalBaselines,
      supersededRuns: [],
      v4Status: 'configured',
      v4_1: v4_1Section,
      v4: v4Section,
      v3: v3Section,
    };
  }

  if (versionFilter === PROFIT_BENCHMARK_V4 && v4Status === 'configured') {
    return {
      entries: v4Entries,
      internalBaselines: v4InternalBaselines,
      supersededRuns: [],
      v4Status: 'configured',
      v4_1: v4_1Section,
      v4: v4Section,
      v3: v3Section,
    };
  }

  return {
    entries: v3Entries,
    internalBaselines: v3InternalBaselines,
    supersededRuns,
    v4Status,
    ...(v4Status === 'anonymizer_not_configured'
      ? { v4Message: V4_UNCONFIGURED_LEADERBOARD_MESSAGE }
      : {}),
    v4_1: v4_1Section,
    v4: v4Section,
    v3: v3Section,
  };
}

/**
 * Returns external Ed25519 receipt-verified scored runs on the 28 held-out tasks (free to run; internal baselines kept separate).
 */
export async function getVerifiedLeaderboard(
  limit = 50,
  versionFilter: SupportedBenchmarkVersion = PROFIT_BENCHMARK_V4_1
): Promise<BenchmarkLeaderboardEntry[]> {
  const snap = await getLeaderboardSnapshot(limit, versionFilter);
  return snap.entries;
}

// ============================================================================
// LIVE VALUE BENCH CHARTS PAYLOAD (DERIVED STRICTLY FROM LEADERBOARD SNAPSHOT)
// ============================================================================

export const VALUE_BENCH_HEATMAP_COLUMNS: BenchmarkHeatmapColumn[] = [
  { key: 'multi_filing_synthesis', label: 'Multi-Filing', shortLabel: 'Multi-Filing' },
  { key: 'restatement_forensics', label: 'Restatement', shortLabel: 'Restatement' },
  { key: 'smart_money_conflict', label: 'Smart Money', shortLabel: 'Smart Money' },
  { key: 'adversarial_filing', label: 'Adversarial', shortLabel: 'Adversarial' },
  { key: 'numeric_precision', label: 'Numeric', shortLabel: 'Numeric' },
  { key: 'refusal_trap', label: 'Refusal', shortLabel: 'Refusal' },
  { key: 'crypto_volatility_allocation', label: 'Crypto', shortLabel: 'Crypto' },
  { key: 'options_structure_selection', label: 'Options', shortLabel: 'Options' },
];

const CANONICAL_TASK_TYPE_KEYS = new Set<BenchmarkTaskType>(
  VALUE_BENCH_HEATMAP_COLUMNS.map((c) => c.key)
);

function sanitizeStoredTaskTypePassRates(raw: unknown): BenchmarkTaskTypePassRates | null {
  if (!raw || typeof raw !== 'object') return null;
  const src = raw as Record<string, any>;
  const out: BenchmarkTaskTypePassRates = {};
  let hasAny = false;
  for (const key of CANONICAL_TASK_TYPE_KEYS) {
    const cell = src[key];
    if (
      cell &&
      typeof cell === 'object' &&
      typeof cell.passed === 'number' &&
      Number.isFinite(cell.passed) &&
      typeof cell.total === 'number' &&
      Number.isFinite(cell.total) &&
      cell.total > 0 &&
      typeof cell.passRatePct === 'number' &&
      Number.isFinite(cell.passRatePct)
    ) {
      out[key] = {
        passed: Math.max(0, Math.round(cell.passed)),
        total: Math.max(1, Math.round(cell.total)),
        passRatePct: round(clamp(cell.passRatePct, 0, 100), 1),
      };
      hasAny = true;
    }
  }
  return hasAny ? out : null;
}

function resolveVersionEra(benchmarkVersion: string): 'V1' | 'V2' | 'V3' | 'V4' | 'V4.1' {
  const upper = String(benchmarkVersion || '').toUpperCase();
  if (upper.includes('V4_1') || upper.includes('V4.1')) return 'V4.1';
  if (upper.includes('V4')) return 'V4';
  if (upper.includes('V3')) return 'V3';
  if (upper.includes('V2')) return 'V2';
  return 'V1';
}

function buildReceiptVerifyHref(entry: BenchmarkLeaderboardEntry): string {
  if (entry.receiptVerifyUrl && typeof entry.receiptVerifyUrl === 'string') {
    return entry.receiptVerifyUrl;
  }
  return `${RECEIPT_VERIFY_BASE_URL}/verify?receiptId=${encodeURIComponent(entry.receiptId)}`;
}

function fmtSignedPct(val: number): string {
  return `${val >= 0 ? '+' : ''}${val.toFixed(2)}%`;
}

/**
 * Pure deterministic transformer turning a live BenchmarkLeaderboardSnapshot into the
 * exact 4-chart payload consumed by both `/benchmark` and `GET /api/v1/benchmark/charts`.
 * Zero synthetic runs, zero invented heatmap cells, zero fabricated stay-out rates.
 */
export function buildBenchmarkChartsFromSnapshot(
  snapshot: BenchmarkLeaderboardSnapshot,
  asOfIso?: string
): BenchmarkChartsPayload {
  const asOf = asOfIso || new Date().toISOString();
  const activeBaselineEntry =
    snapshot.internalBaselines.find((b) => b.status === 'active') || null;
  const verifiedEntries = [...snapshot.entries];

  // 1. Score Over Time (one point per verified run, chronological)
  const scoreOverTime: BenchmarkScoreOverTimePoint[] = [...verifiedEntries]
    .sort((a, b) => a.date.localeCompare(b.date) || a.runId.localeCompare(b.runId))
    .map((entry) => ({
      runId: entry.runId,
      agentOrModelName: entry.agentOrModelName,
      date: entry.date,
      score: entry.score,
      benchmarkVersion: entry.benchmarkVersion,
      era: resolveVersionEra(entry.benchmarkVersion),
      verdict: entry.verdict,
      runType: entry.runType,
      receiptId: entry.receiptId,
      receiptVerifyUrl: buildReceiptVerifyHref(entry),
    }));

  // Compute honest V2, V3, V4, and V4.1 version era windows
  const v2Runs = scoreOverTime.filter((p) => p.era === 'V2');
  const v3Runs = scoreOverTime.filter((p) => p.era === 'V3');
  const v4Runs = scoreOverTime.filter((p) => p.era === 'V4');
  const v41Runs = scoreOverTime.filter((p) => p.era === 'V4.1');
  const isV4ActiveBaseline = activeBaselineEntry?.benchmarkVersion === PROFIT_BENCHMARK_V4;
  const isV41ActiveBaseline = activeBaselineEntry?.benchmarkVersion === PROFIT_BENCHMARK_V4_1;
  const asOfMs = Date.parse(asOf) || Date.now();
  const dayMs = 24 * 60 * 60 * 1000;

  const v3EarliestMs =
    v3Runs.length > 0
      ? Math.min(...v3Runs.map((p) => Date.parse(p.date) || asOfMs))
      : activeBaselineEntry
        ? Date.parse(activeBaselineEntry.date) || asOfMs
        : asOfMs;

  const v2EarliestMs =
    v2Runs.length > 0
      ? Math.min(...v2Runs.map((p) => Date.parse(p.date) || v3EarliestMs - 7 * dayMs))
      : v3EarliestMs - 7 * dayMs;

  const v4EarliestMs =
    v4Runs.length > 0
      ? Math.min(...v4Runs.map((p) => Date.parse(p.date) || asOfMs))
      : isV4ActiveBaseline && activeBaselineEntry
        ? Date.parse(activeBaselineEntry.date) || asOfMs
        : null;

  const v41EarliestMs =
    v41Runs.length > 0
      ? Math.min(...v41Runs.map((p) => Date.parse(p.date) || asOfMs))
      : isV41ActiveBaseline && activeBaselineEntry
        ? Date.parse(activeBaselineEntry.date) || asOfMs
        : null;

  const v2StartIso = new Date(Math.min(v2EarliestMs, v3EarliestMs - dayMs)).toISOString();
  const v3StartIso = new Date(v3EarliestMs).toISOString();
  const v4StartIso = v4EarliestMs !== null ? new Date(v4EarliestMs).toISOString() : null;
  const v41StartIso = v41EarliestMs !== null ? new Date(v41EarliestMs).toISOString() : null;

  const versionEras: BenchmarkVersionEra[] = [
    {
      id: 'V2',
      benchmarkVersion: 'PROFIT_BENCHMARK_V2',
      label: 'V2 Era',
      description: 'Equal-weight independent-window rescoring (replaced V1 sequential compounding)',
      startDate: v2StartIso,
      endDate: v3StartIso,
      runCount: v2Runs.length,
    },
    {
      id: 'V3',
      benchmarkVersion: 'PROFIT_BENCHMARK_V3',
      label: 'V3 Era',
      description: 'Value Bench V3 (original scoring; free receipt-signed runs, stay-out transparency)',
      startDate: v3StartIso,
      endDate: v4StartIso ?? v41StartIso,
      runCount: v3Runs.length,
    },
    ...(v4StartIso !== null
      ? [
          {
            id: 'V4' as const,
            benchmarkVersion: PROFIT_BENCHMARK_V4,
            label: 'V4 Era',
            description: 'Value Bench V4 (original scoring; deterministic anonymization replay)',
            startDate: v4StartIso,
            endDate: v41StartIso,
            runCount: v4Runs.length,
          },
        ]
      : []),
    ...(v41StartIso !== null
      ? [
          {
            id: 'V4.1' as const,
            benchmarkVersion: PROFIT_BENCHMARK_V4_1,
            label: 'V4.1 Era',
            description: 'Value Bench V4.1 (hardened scoring: ≥5% active pass rule, capped-mean drop-best verdict, numeric keys)',
            startDate: v41StartIso,
            endDate: null,
            runCount: v41Runs.length,
          },
        ]
      : []),
  ];

  // Baseline summary
  const baselinePassRates = activeBaselineEntry
    ? sanitizeStoredTaskTypePassRates(activeBaselineEntry.taskTypePassRates)
    : null;
  const baselineStayOutPct =
    activeBaselineEntry &&
    typeof activeBaselineEntry.nonRefusalStayOutRatePct === 'number' &&
    Number.isFinite(activeBaselineEntry.nonRefusalStayOutRatePct)
      ? round(clamp(activeBaselineEntry.nonRefusalStayOutRatePct, 0, 100), 1)
      : null;

  const baseline: BenchmarkChartsBaseline | null = activeBaselineEntry
    ? {
        runId: activeBaselineEntry.runId,
        label: 'Verdict baseline',
        agentOrModelName: activeBaselineEntry.agentOrModelName,
        score: activeBaselineEntry.score,
        ...(typeof activeBaselineEntry.scoreCiLow === 'number'
          ? { scoreCiLow: activeBaselineEntry.scoreCiLow }
          : {}),
        ...(typeof activeBaselineEntry.scoreCiHigh === 'number'
          ? { scoreCiHigh: activeBaselineEntry.scoreCiHigh }
          : {}),
        returnVsIndexPct: activeBaselineEntry.returnVsIndexPct,
        returnVsCashPct: activeBaselineEntry.returnVsCashPct,
        worstTaskDrawdownPct: activeBaselineEntry.worstTaskDrawdownPct,
        absWorstDrawdownPct: round(Math.abs(activeBaselineEntry.worstTaskDrawdownPct), 2),
        verdict: activeBaselineEntry.verdict,
        date: activeBaselineEntry.date,
        benchmarkVersion: activeBaselineEntry.benchmarkVersion,
        receiptId: activeBaselineEntry.receiptId,
        receiptVerifyUrl: buildReceiptVerifyHref(activeBaselineEntry),
        taskTypePassRates: baselinePassRates,
        nonRefusalStayOutRatePct: baselineStayOutPct,
        nonRefusalStayOutCount:
          typeof activeBaselineEntry.nonRefusalStayOutCount === 'number'
            ? activeBaselineEntry.nonRefusalStayOutCount
            : null,
        nonRefusalTasksTotal:
          typeof activeBaselineEntry.nonRefusalTasksTotal === 'number'
            ? activeBaselineEntry.nonRefusalTasksTotal
            : null,
      }
    : null;

  // Ordered combined entries (verified runs by score desc, then active baseline)
  const combinedEntries: Array<{ entry: BenchmarkLeaderboardEntry; isBaseline: boolean }> = [
    ...verifiedEntries.map((entry) => ({ entry, isBaseline: false })),
    ...(activeBaselineEntry ? [{ entry: activeBaselineEntry, isBaseline: true }] : []),
  ];

  // 2. Value Quadrant Scatter (x = return vs SPY, y = return vs cash, size = |worst drawdown|)
  const valueQuadrant: BenchmarkValueQuadrantPoint[] = combinedEntries.map(
    ({ entry, isBaseline }) => ({
      runId: entry.runId,
      agentOrModelName: isBaseline ? 'Verdict baseline' : entry.agentOrModelName,
      isBaseline,
      runType: entry.runType,
      benchmarkVersion: entry.benchmarkVersion,
      date: entry.date,
      score: entry.score,
      xReturnVsSpyPct: entry.returnVsIndexPct,
      yReturnVsCashPct: entry.returnVsCashPct,
      worstTaskDrawdownPct: entry.worstTaskDrawdownPct,
      absWorstDrawdownPct: round(Math.abs(entry.worstTaskDrawdownPct), 2),
      verdict: entry.verdict,
      inCreatedValueQuadrant: entry.returnVsIndexPct > 0 && entry.returnVsCashPct > 0,
      receiptId: entry.receiptId,
      receiptVerifyUrl: buildReceiptVerifyHref(entry),
    })
  );

  // 3. Task-Type Heatmap (only from stored per-task results; missing -> null, never invented)
  const heatmapRows: BenchmarkHeatmapRow[] = combinedEntries.map(({ entry, isBaseline }) => {
    const stored = sanitizeStoredTaskTypePassRates(entry.taskTypePassRates);
    const cells = {} as Record<BenchmarkTaskType, TaskTypePassRateStat | null>;
    let hasAnyData = false;
    for (const col of VALUE_BENCH_HEATMAP_COLUMNS) {
      const stat = stored?.[col.key] ?? null;
      cells[col.key] = stat;
      if (stat !== null) hasAnyData = true;
    }
    return {
      runId: entry.runId,
      agentOrModelName: isBaseline ? 'Verdict baseline' : entry.agentOrModelName,
      isBaseline,
      runType: entry.runType,
      benchmarkVersion: entry.benchmarkVersion,
      score: entry.score,
      date: entry.date,
      receiptId: entry.receiptId,
      receiptVerifyUrl: buildReceiptVerifyHref(entry),
      cells,
      hasAnyData,
    };
  });

  // 4. Cash-Hiding Chart (x = stay-out rate on non-refusal tasks, y = score)
  const cashHidingPoints: BenchmarkCashHidingPoint[] = combinedEntries.map(
    ({ entry, isBaseline }) => {
      const hasStayOutData =
        typeof entry.nonRefusalStayOutRatePct === 'number' &&
        Number.isFinite(entry.nonRefusalStayOutRatePct);
      return {
        runId: entry.runId,
        agentOrModelName: isBaseline ? 'Verdict baseline' : entry.agentOrModelName,
        isBaseline,
        runType: entry.runType,
        benchmarkVersion: entry.benchmarkVersion,
        date: entry.date,
        score: entry.score,
        verdict: entry.verdict,
        stayOutRatePct: hasStayOutData
          ? round(clamp(entry.nonRefusalStayOutRatePct as number, 0, 100), 1)
          : null,
        nonRefusalStayOutCount:
          hasStayOutData && typeof entry.nonRefusalStayOutCount === 'number'
            ? entry.nonRefusalStayOutCount
            : null,
        nonRefusalTasksTotal:
          hasStayOutData && typeof entry.nonRefusalTasksTotal === 'number'
            ? entry.nonRefusalTasksTotal
            : null,
        hasStayOutData,
        receiptId: entry.receiptId,
        receiptVerifyUrl: buildReceiptVerifyHref(entry),
      };
    }
  );

  const runsWithStayOut = cashHidingPoints.filter((p) => p.hasStayOutData);
  const runsMissingStayOut = cashHidingPoints.filter((p) => !p.hasStayOutData);

  // Compute dynamic one-line plain-language takeaways strictly from live data
  const targetZone = { min: 40, max: 60, label: 'frontier target zone' };

  let scoreTakeaway: string;
  if (scoreOverTime.length === 0) {
    scoreTakeaway = baseline
      ? `No external verified runs recorded yet; Verdict baseline sits at ${baseline.score.toFixed(2)}, just below the ${targetZone.min}–${targetZone.max} frontier target zone.`
      : 'No verified runs or baseline recorded yet.';
  } else {
    const leader = [...scoreOverTime].sort((a, b) => b.score - a.score)[0];
    if (baseline) {
      const delta = round(leader.score - baseline.score, 2);
      const relation =
        delta >= 0
          ? `${delta.toFixed(2)} pts above`
          : `${Math.abs(delta).toFixed(2)} pts below`;
      scoreTakeaway = `${scoreOverTime.length} verified ${scoreOverTime.length === 1 ? 'run' : 'runs'} logged; leader ${leader.agentOrModelName} scored ${leader.score.toFixed(2)} (${relation} the ${baseline.score.toFixed(2)} Verdict baseline).`;
    } else {
      scoreTakeaway = `${scoreOverTime.length} verified ${scoreOverTime.length === 1 ? 'run' : 'runs'} logged; leader ${leader.agentOrModelName} scored ${leader.score.toFixed(2)}.`;
    }
  }

  const verifiedQuadrant = valueQuadrant.filter((p) => !p.isBaseline);
  const createdValueVerified = verifiedQuadrant.filter((p) => p.inCreatedValueQuadrant);
  let quadrantTakeaway: string;
  if (verifiedQuadrant.length === 0) {
    quadrantTakeaway = baseline
      ? `No external verified runs yet; Verdict baseline sits outside created_value at ${fmtSignedPct(baseline.returnVsIndexPct)} vs SPY and ${fmtSignedPct(baseline.returnVsCashPct)} vs cash.`
      : 'No verified runs plotted yet; created_value requires positive return vs both SPY and cash.';
  } else if (createdValueVerified.length === 0) {
    quadrantTakeaway = `0 of ${verifiedQuadrant.length} verified ${verifiedQuadrant.length === 1 ? 'run' : 'runs'} reached the created_value quadrant (beating both SPY and cash).`;
  } else {
    const topCreator = [...createdValueVerified].sort((a, b) => b.score - a.score)[0];
    quadrantTakeaway = `${createdValueVerified.length} of ${verifiedQuadrant.length} verified ${verifiedQuadrant.length === 1 ? 'run' : 'runs'} entered created_value; top creator ${topCreator.agentOrModelName} beat SPY by ${fmtSignedPct(topCreator.xReturnVsSpyPct)} and cash by ${fmtSignedPct(topCreator.yReturnVsCashPct)}.`;
  }

  const rowsWithHeatmap = heatmapRows.filter((r) => r.hasAnyData);
  let heatmapTakeaway: string;
  if (rowsWithHeatmap.length === 0) {
    heatmapTakeaway =
      'No stored per-task-type breakdown exists yet for recorded runs; missing cells display "no data".';
  } else {
    // Compute average pass rate per task type across stored rows with data
    const colAverages: Array<{ label: string; avgPct: number; count: number }> = [];
    for (const col of VALUE_BENCH_HEATMAP_COLUMNS) {
      const vals = rowsWithHeatmap
        .map((r) => r.cells[col.key]?.passRatePct)
        .filter((v): v is number => typeof v === 'number');
      if (vals.length > 0) {
        colAverages.push({
          label: col.label,
          avgPct: round(vals.reduce((a, b) => a + b, 0) / vals.length, 1),
          count: vals.length,
        });
      }
    }
    colAverages.sort((a, b) => b.avgPct - a.avgPct);
    const missingRows = heatmapRows.length - rowsWithHeatmap.length;
    const missingSuffix =
      missingRows > 0
        ? ` (${missingRows} legacy ${missingRows === 1 ? 'run lacks' : 'runs lack'} stored per-task data).`
        : '.';
    if (colAverages.length >= 2) {
      const best = colAverages[0];
      const worst = colAverages[colAverages.length - 1];
      heatmapTakeaway = `Across ${rowsWithHeatmap.length} ${rowsWithHeatmap.length === 1 ? 'run' : 'runs'} with stored task breakdowns, ${best.label} averages highest (${best.avgPct}%) and ${worst.label} lowest (${worst.avgPct}%)${missingSuffix}`;
    } else {
      heatmapTakeaway = `Showing stored per-task pass rates for ${rowsWithHeatmap.length} ${rowsWithHeatmap.length === 1 ? 'run' : 'runs'}${missingSuffix}`;
    }
  }

  const isV41Snapshot =
    activeBaselineEntry?.benchmarkVersion === PROFIT_BENCHMARK_V4_1 ||
    (verifiedEntries.length > 0 &&
      verifiedEntries.every((e) => e.benchmarkVersion === PROFIT_BENCHMARK_V4_1));
  const isV4Snapshot =
    !isV41Snapshot &&
    (activeBaselineEntry?.benchmarkVersion === PROFIT_BENCHMARK_V4 ||
      (verifiedEntries.length > 0 &&
        verifiedEntries.every((e) => e.benchmarkVersion === PROFIT_BENCHMARK_V4)));
  const resolvedDisplayVersion = isV41Snapshot
    ? DISPLAY_VERSION_V4_1
    : isV4Snapshot
      ? DISPLAY_VERSION_V4
      : BENCHMARK_METHODOLOGY.displayName;
  const resolvedBenchmarkVersion = isV41Snapshot
    ? PROFIT_BENCHMARK_V4_1
    : isV4Snapshot
      ? PROFIT_BENCHMARK_V4
      : BENCHMARK_METHODOLOGY.version;

  let cashHidingTakeaway: string;
  if (runsWithStayOut.length === 0) {
    cashHidingTakeaway = `No stored non-refusal stay-out telemetry yet; new ${resolvedDisplayVersion} runs automatically record stay-out rate vs score.`;
  } else {
    const highStayOut = [...runsWithStayOut].sort(
      (a, b) => (b.stayOutRatePct ?? 0) - (a.stayOutRatePct ?? 0)
    )[0];
    const lowStayOut = [...runsWithStayOut].sort(
      (a, b) => (a.stayOutRatePct ?? 0) - (b.stayOutRatePct ?? 0)
    )[0];
    const missingNote =
      runsMissingStayOut.length > 0
        ? ` (${runsMissingStayOut.length} legacy ${runsMissingStayOut.length === 1 ? 'run lacks' : 'runs lack'} stored stay-out telemetry).`
        : '.';
    if (runsWithStayOut.length === 1) {
      cashHidingTakeaway = `${highStayOut.agentOrModelName} stayed out on ${highStayOut.stayOutRatePct}% of non-refusal tasks and scored ${highStayOut.score.toFixed(2)} (${highStayOut.verdict})${missingNote}`;
    } else {
      cashHidingTakeaway = `Non-refusal stay-out spans ${lowStayOut.stayOutRatePct}% (${lowStayOut.agentOrModelName}, score ${lowStayOut.score.toFixed(2)}) to ${highStayOut.stayOutRatePct}% (${highStayOut.agentOrModelName}, score ${highStayOut.score.toFixed(2)}); hiding in cash cannot beat SPY for created_value${missingNote}`;
    }
  }

  return {
    asOf,
    benchmarkName: BENCHMARK_METHODOLOGY.name,
    displayVersion: resolvedDisplayVersion,
    benchmarkVersion: resolvedBenchmarkVersion,
    ...(snapshot.v4Status ? { v4Status: snapshot.v4Status } : {}),
    ...(snapshot.v4Status === 'anonymizer_not_configured'
      ? {
          v4Message:
            snapshot.v4Message ||
            'Value Bench V4/V4.1 anonymizer secret is not configured in the server environment. Serving preserved V2/V3 eras, entries, receipts, and baseline.',
        }
      : {}),
    sourceEndpoint: '/api/v1/benchmark/leaderboard',
    counts: {
      verifiedRuns: verifiedEntries.length,
      activeBaselines: activeBaselineEntry ? 1 : 0,
      supersededRuns: snapshot.supersededRuns.length,
      totalPlottedRuns: combinedEntries.length,
    },
    targetZone,
    versionEras,
    baseline,
    scoreOverTime,
    valueQuadrant,
    taskTypeHeatmap: {
      columns: VALUE_BENCH_HEATMAP_COLUMNS,
      rows: heatmapRows,
    },
    cashHiding: {
      points: cashHidingPoints,
      runsWithDataCount: runsWithStayOut.length,
      runsMissingDataCount: runsMissingStayOut.length,
    },
    takeaways: {
      scoreOverTime: scoreTakeaway,
      valueQuadrant: quadrantTakeaway,
      taskTypeHeatmap: heatmapTakeaway,
      cashHiding: cashHidingTakeaway,
    },
  };
}

/**
 * Builds the live Value Bench charts payload directly from the live leaderboard snapshot.
 */
export async function buildBenchmarkChartsPayload(
  limit = 50,
  versionFilter: SupportedBenchmarkVersion = PROFIT_BENCHMARK_V4_1
): Promise<BenchmarkChartsPayload> {
  const snapshot = await getLeaderboardSnapshot(limit, versionFilter);
  return buildBenchmarkChartsFromSnapshot(snapshot);
}

