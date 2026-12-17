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
import type {
  BenchmarkLeaderboardEntry,
  BenchmarkScoreSummary,
  BenchmarkTaskAnswer,
  BenchmarkTaskPrompt,
  OptionsPositionSpec,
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
  nowMs?: number;
}): RateLimitCheckResult {
  const nowMs = typeof input.nowMs === 'number' ? input.nowMs : Date.now();
  const ipKey = (input.ip || 'unknown').trim().toLowerCase();
  const agentKey = (input.agentOrModelName || 'anonymous agent').trim().toLowerCase();
  const windowStart = nowMs - rateLimitWindowMs;
  const windowSeconds = Math.round(rateLimitWindowMs / 1000);

  const existingIp = (ipRunTimestamps.get(ipKey) || []).filter((ts) => ts > windowStart);
  const existingAgent = (agentRunTimestamps.get(agentKey) || []).filter((ts) => ts > windowStart);

  // Check IP daily limit first (without consuming agent quota on rejection)
  if (existingIp.length >= rateLimitMaxPerIp) {
    const oldest = existingIp[0] || nowMs;
    const retryAfterMs = Math.max(1000, oldest + rateLimitWindowMs - nowMs);
    const retryAfterSeconds = Math.ceil(retryAfterMs / 1000);
    const retryAt = new Date(nowMs + retryAfterSeconds * 1000).toISOString();
    ipRunTimestamps.set(ipKey, existingIp);
    agentRunTimestamps.set(agentKey, existingAgent);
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
      message: `Daily IP rate limit exceeded (max ${rateLimitMaxPerIp} scored benchmark runs per IP per day). Retry after ${retryAfterSeconds}s (${retryAt}).`,
    };
  }

  // Check per-agent-name daily limit (without consuming IP quota on rejection)
  if (existingAgent.length >= rateLimitMaxPerAgent) {
    const oldest = existingAgent[0] || nowMs;
    const retryAfterMs = Math.max(1000, oldest + rateLimitWindowMs - nowMs);
    const retryAfterSeconds = Math.ceil(retryAfterMs / 1000);
    const retryAt = new Date(nowMs + retryAfterSeconds * 1000).toISOString();
    ipRunTimestamps.set(ipKey, existingIp);
    agentRunTimestamps.set(agentKey, existingAgent);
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
      message: `Daily agent rate limit exceeded (max ${rateLimitMaxPerAgent} scored benchmark run per agent name per day for "${input.agentOrModelName.trim() || 'Anonymous Agent'}"). Retry after ${retryAfterSeconds}s (${retryAt}).`,
    };
  }

  existingIp.push(nowMs);
  existingAgent.push(nowMs);
  ipRunTimestamps.set(ipKey, existingIp);
  agentRunTimestamps.set(agentKey, existingAgent);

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

export const SUPERSEDED_V1_BASELINE_RUN_ID = 'run_sb_verdict_v1_baseline';
export const ACTIVE_V2_BASELINE_RUN_ID = 'run_sb_verdict_v2_baseline';

export function clearBenchmarkLeaderboardForTest(isolateDb = true): void {
  verifiedRunsById.clear();
  internalBaselinesById.clear();
  fullRunSummariesById.clear();
  baselineSeeded = false;
  baselineCache = null;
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
      supersededBy: ACTIVE_V2_BASELINE_RUN_ID,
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
 * Executes Stock Bloc's own deterministic Ticker Verdict across all 28 held-out tasks
 * under Value Bench V3 (PROFIT_BENCHMARK_V3), issues an Ed25519 integrity receipt (labeled internal/unpaid,
 * NEVER a placeholder wallet), and records it strictly as an internal baseline.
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
  const runId = ACTIVE_V2_BASELINE_RUN_ID;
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
    benchmarkVersion: summary.benchmarkVersion,
    aggregationMethod: summary.aggregationMethod,
    drawdownMetric: summary.drawdownMetric,
    agentOrModelName: summary.agentOrModelName,
    splitScored: summary.splitScored,
    scoredAt: summary.scoredAt,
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
    paymentTxHash: 'internal_baseline_unpaid_v2',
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
    date: scoredAt,
    receiptId: receipt.receiptId,
    receiptVerifyUrl: `${RECEIPT_VERIFY_BASE_URL}/verify?receiptId=${receipt.receiptId}`,
    benchmarkVersion: BENCHMARK_METHODOLOGY.version,
    isStockBlocBaseline: true,
    attestationNote:
      'Internal Stock Bloc deterministic baseline scored on the 28 held-out tasks (internal reference run; Ed25519 integrity-signed, kept separate from external verified submissions).',
  };

  recordLeaderboardRun(entry, summary, receipt);
  baselineSeeded = true;
  baselineCache = { entry, summary, receipt };
  return baselineCache;
}

// ============================================================================
// FREE HELD-OUT RUN EXECUTION & VERIFIED LEADERBOARD QUERIES
// ============================================================================

export interface ExecuteBenchmarkRunInput {
  agentOrModelName: string;
  answers?: BenchmarkTaskAnswer[];
  /** Optional legacy fields — benchmark runs are free; payerWallet is always null for free_verified runs */
  payerWallet?: string | null;
  paymentTxHash?: string;
  challengedAt?: string;
  paidAt?: string;
}

export interface ExecuteBenchmarkStartResult {
  mode: 'task_packet';
  charged: false;
  runId: string;
  benchmarkVersion: string;
  split: 'held_out';
  tasksCount: number;
  instructions: string;
  methodology: typeof BENCHMARK_METHODOLOGY;
  tasks: BenchmarkTaskPrompt[];
}

export interface ExecuteBenchmarkScoredResult {
  mode: 'scored';
  charged: false;
  summary: BenchmarkScoreSummary;
  receipt: VerifiedDeliveryReceipt;
  receiptVerifyUrl: string;
  leaderboardEntry: BenchmarkLeaderboardEntry;
}

export function executeVerifiedBenchmarkRun(
  input: ExecuteBenchmarkRunInput
): ExecuteBenchmarkStartResult | ExecuteBenchmarkScoredResult {
  const cleanName = (input.agentOrModelName || 'Anonymous Agent').trim().slice(0, 80) || 'Anonymous Agent';

  // Step 1 mode: caller requests the held-out task prompts to generate answers (free)
  if (!Array.isArray(input.answers) || input.answers.length === 0) {
    const tasks = getHeldOutTaskPrompts();
    const runId = `run_${crypto.randomBytes(8).toString('hex')}`;
    return {
      mode: 'task_packet',
      charged: false,
      runId,
      benchmarkVersion: BENCHMARK_METHODOLOGY.version,
      split: 'held_out',
      tasksCount: tasks.length,
      instructions:
        'The Stock Bloc Value Bench (Value Bench V3 / internal PROFIT_BENCHMARK_V3) is free to run (max 3 scored runs per IP per day, 1 per agent name per day). Evaluate every held-out task strictly using data available on or before freezeTimestamp. Submit your answers array to POST /api/v1/benchmark/run with agentOrModelName and answers to receive deterministic equal-weight scoring against SPY and cash, an Ed25519 signed score receipt, and verified leaderboard placement.',
      methodology: BENCHMARK_METHODOLOGY,
      tasks,
    };
  }

  // Step 2 mode: caller submits answers for the held-out task set -> score deterministically & sign Ed25519 receipt
  const heldOutRecords = getHeldOutTaskRecords();
  const runId = `run_${crypto.randomBytes(8).toString('hex')}`;
  const scoredAt = new Date().toISOString();

  const summary = scoreBenchmarkSubmission({
    runId,
    agentOrModelName: cleanName,
    splitScored: 'held_out',
    tasks: heldOutRecords,
    answers: input.answers,
    scoredAt,
  });

  // Receipt binds ONLY aggregate metrics — NEVER held-out task IDs, answers, outcomes, or scoring windows
  const receiptPayload = {
    runId: summary.runId,
    runType: 'free_verified' as const,
    benchmarkVersion: summary.benchmarkVersion,
    aggregationMethod: summary.aggregationMethod,
    drawdownMetric: summary.drawdownMetric,
    agentOrModelName: summary.agentOrModelName,
    splitScored: summary.splitScored,
    scoredAt: summary.scoredAt,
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
    summary,
    receipt,
    receiptVerifyUrl,
    leaderboardEntry,
  };
}

export interface BenchmarkLeaderboardSnapshot {
  /** External receipt-signed scored runs on the 28 held-out tasks (`free_verified` or historical `paid_verified`) */
  entries: BenchmarkLeaderboardEntry[];
  /** Internal Stock Bloc reference baselines (active V2 + preserved superseded V1), clearly marked internal */
  internalBaselines: BenchmarkLeaderboardEntry[];
  /** Historical superseded runs preserved for auditability (never deleted) */
  supersededRuns: BenchmarkLeaderboardEntry[];
}

export async function getLeaderboardSnapshot(limit = 50): Promise<BenchmarkLeaderboardSnapshot> {
  // Always ensure Stock Bloc's active V2 deterministic baseline is present
  ensureTickerVerdictBaselineRun();
  // Preserve any legacy V1 baseline in Firestore as superseded (never delete or overwrite its receipt)
  await markLegacyV1BaselineSupersededInDb();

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
            d.runId === ACTIVE_V2_BASELINE_RUN_ID ||
            (d.runType !== 'free_verified' && isPlaceholderWallet(d.payerWallet));

          if (isInternal) {
            if (!internalMerged.has(d.runId)) {
              const isV1 = d.benchmarkVersion === 'PROFIT_BENCHMARK_V1' || d.runId === SUPERSEDED_V1_BASELINE_RUN_ID;
              const entry: BenchmarkLeaderboardEntry = {
                ...d,
                runType: 'internal_baseline',
                status: isV1 ? 'superseded' : (d.status || 'active'),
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
            const status = isV1 ? 'superseded' : (d.status || 'active');
            const normalized: BenchmarkLeaderboardEntry = {
              ...d,
              runType: isFreeVerified ? 'free_verified' : 'paid_verified',
              status,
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
            };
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
  const entries = Array.from(verifiedMerged.values())
    .filter((r) => {
      if (r.status !== 'active' || r.verified !== true) return false;
      if (typeof r.receiptId !== 'string' || !r.receiptId.startsWith('rcpt_')) return false;
      if (r.runType === 'free_verified') return r.payerWallet === null;
      if (r.runType === 'paid_verified') return !isPlaceholderWallet(r.payerWallet);
      return false;
    })
    .sort((a, b) => b.score - a.score || b.returnVsIndexPct - a.returnVsIndexPct)
    .slice(0, maxRows);

  const internalBaselines = Array.from(internalMerged.values()).sort((a, b) => {
    if (a.status !== b.status) return a.status === 'active' ? -1 : 1;
    return b.date.localeCompare(a.date);
  });

  const supersededRuns = Array.from(supersededMerged.values()).sort((a, b) =>
    b.date.localeCompare(a.date)
  );

  return {
    entries,
    internalBaselines,
    supersededRuns,
  };
}

/**
 * Returns external Ed25519 receipt-verified scored runs on the 28 held-out tasks (free to run; internal baselines kept separate).
 */
export async function getVerifiedLeaderboard(limit = 50): Promise<BenchmarkLeaderboardEntry[]> {
  const snap = await getLeaderboardSnapshot(limit);
  return snap.entries;
}
