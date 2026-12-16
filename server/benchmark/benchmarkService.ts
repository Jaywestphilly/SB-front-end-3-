/**
 * Stock Bloc Profit Benchmark — Verified Runs, Rate Limiting, Receipts & Ticker Verdict Baseline
 *
 * Manages:
 *   - Per-payer-wallet sliding-window rate limiting on POST /api/v1/benchmark/run
 *   - Execution of paid held-out scoring runs with Ed25519 signed delivery/score receipts
 *   - Verified-only public leaderboard persisted to Firestore (`profit_benchmark_runs`)
 *   - Stock Bloc's own Ticker Verdict deterministic baseline run across all 28 held-out tasks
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
const STOCK_BLOC_BASELINE_WALLET = '0x570cB10c00000000000000000000000000000001';

// ============================================================================
// PER-PAYER-WALLET SLIDING-WINDOW RATE LIMITER
// ============================================================================

export const DEFAULT_BENCHMARK_RATE_LIMIT_MAX_RUNS = 10;
export const DEFAULT_BENCHMARK_RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000; // 1 hour

const walletRunTimestamps = new Map<string, number[]>();
let rateLimitMaxRuns = DEFAULT_BENCHMARK_RATE_LIMIT_MAX_RUNS;
let rateLimitWindowMs = DEFAULT_BENCHMARK_RATE_LIMIT_WINDOW_MS;

export interface RateLimitCheckResult {
  allowed: boolean;
  wallet: string;
  limit: number;
  remaining: number;
  windowSeconds: number;
  retryAfterSeconds: number;
}

export function configureBenchmarkRateLimitForTest(opts: {
  maxRuns?: number;
  windowMs?: number;
  reset?: boolean;
}): void {
  if (typeof opts.maxRuns === 'number') rateLimitMaxRuns = opts.maxRuns;
  if (typeof opts.windowMs === 'number') rateLimitWindowMs = opts.windowMs;
  if (opts.reset) walletRunTimestamps.clear();
}

export function resetBenchmarkRateLimitDefaults(): void {
  rateLimitMaxRuns = DEFAULT_BENCHMARK_RATE_LIMIT_MAX_RUNS;
  rateLimitWindowMs = DEFAULT_BENCHMARK_RATE_LIMIT_WINDOW_MS;
  walletRunTimestamps.clear();
}

export function checkAndConsumeWalletRateLimit(
  payerWallet: string,
  nowMs: number = Date.now()
): RateLimitCheckResult {
  const key = (payerWallet || 'anonymous').trim().toLowerCase();
  const windowStart = nowMs - rateLimitWindowMs;
  const existing = (walletRunTimestamps.get(key) || []).filter((ts) => ts > windowStart);

  if (existing.length >= rateLimitMaxRuns) {
    const oldestInWindow = existing[0] || nowMs;
    const retryAfterMs = Math.max(1000, oldestInWindow + rateLimitWindowMs - nowMs);
    walletRunTimestamps.set(key, existing);
    return {
      allowed: false,
      wallet: key,
      limit: rateLimitMaxRuns,
      remaining: 0,
      windowSeconds: Math.round(rateLimitWindowMs / 1000),
      retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
    };
  }

  existing.push(nowMs);
  walletRunTimestamps.set(key, existing);
  return {
    allowed: true,
    wallet: key,
    limit: rateLimitMaxRuns,
    remaining: Math.max(0, rateLimitMaxRuns - existing.length),
    windowSeconds: Math.round(rateLimitWindowMs / 1000),
    retryAfterSeconds: 0,
  };
}

// ============================================================================
// VERIFIED LEADERBOARD STORAGE (IN-MEMORY + FIRESTORE `profit_benchmark_runs`)
// ============================================================================

const verifiedRunsById = new Map<string, BenchmarkLeaderboardEntry>();
const fullRunSummariesById = new Map<string, { summary: BenchmarkScoreSummary; receipt: VerifiedDeliveryReceipt }>();
let leaderboardDbIsolatedForTest = false;
let baselineSeeded = false;
let baselineCache: {
  entry: BenchmarkLeaderboardEntry;
  summary: BenchmarkScoreSummary;
  receipt: VerifiedDeliveryReceipt;
} | null = null;

export function clearBenchmarkLeaderboardForTest(isolateDb = true): void {
  verifiedRunsById.clear();
  fullRunSummariesById.clear();
  baselineSeeded = false;
  baselineCache = null;
  leaderboardDbIsolatedForTest = isolateDb;
}

function recordVerifiedLeaderboardRun(
  entry: BenchmarkLeaderboardEntry,
  summary: BenchmarkScoreSummary,
  receipt: VerifiedDeliveryReceipt
): void {
  if (!entry.verified || !receipt?.receiptId || !receipt?.signature) {
    // Hard guard: unverified runs NEVER enter the leaderboard
    return;
  }
  verifiedRunsById.set(entry.runId, entry);
  fullRunSummariesById.set(entry.runId, { summary, receipt });

  if (!leaderboardDbIsolatedForTest) {
    try {
      db.collection('profit_benchmark_runs')
        .doc(entry.runId)
        .set({
          ...entry,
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
 * Executes Stock Bloc's own deterministic Ticker Verdict across all 28 held-out tasks,
 * issues a real Ed25519 score receipt, and posts its verified result on the leaderboard.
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
  const runId = 'run_sb_verdict_v1_baseline';
  const scoredAt = new Date().toISOString();

  const summary = scoreBenchmarkSubmission({
    runId,
    agentOrModelName: 'Stock Bloc Ticker Verdict (VERDICT_V1)',
    splitScored: 'held_out',
    tasks: heldOutRecords,
    answers,
    scoredAt,
  });

  const payloadWithoutReceipt = {
    runId: summary.runId,
    benchmarkVersion: summary.benchmarkVersion,
    agentOrModelName: summary.agentOrModelName,
    splitScored: summary.splitScored,
    scoredAt: summary.scoredAt,
    score: summary.score,
    verdict: summary.verdict,
    portfolioReturnPct: summary.portfolioReturnPct,
    indexReturnPct: summary.indexReturnPct,
    cashReturnPct: summary.cashReturnPct,
    returnVsIndexPct: summary.returnVsIndexPct,
    returnVsCashPct: summary.returnVsCashPct,
    maxPortfolioDrawdownPct: summary.maxPortfolioDrawdownPct,
    tasksTotal: summary.tasksTotal,
    violations: summary.violations,
  };

  const receipt = issueVerifiedDeliveryReceipt({
    endpoint: '/api/v1/benchmark/run',
    ticker: null,
    payer: STOCK_BLOC_BASELINE_WALLET,
    payTo: PAYTO_WALLET,
    amountUsd: 0.05,
    paymentTxHash: '0xstockbloc_verdict_v1_deterministic_baseline',
    rawPayload: JSON.stringify(payloadWithoutReceipt),
    parsedPayload: payloadWithoutReceipt,
    deliveredAt: scoredAt,
    paidAt: scoredAt,
    challengedAt: scoredAt,
  });

  const entry: BenchmarkLeaderboardEntry = {
    runId,
    agentOrModelName: summary.agentOrModelName,
    verified: true,
    payerWallet: STOCK_BLOC_BASELINE_WALLET,
    score: summary.score,
    verdict: summary.verdict,
    portfolioReturnPct: summary.portfolioReturnPct,
    indexReturnPct: summary.indexReturnPct,
    cashReturnPct: summary.cashReturnPct,
    returnVsIndexPct: summary.returnVsIndexPct,
    returnVsCashPct: summary.returnVsCashPct,
    maxPortfolioDrawdownPct: summary.maxPortfolioDrawdownPct,
    tasksTotal: summary.tasksTotal,
    date: scoredAt,
    receiptId: receipt.receiptId,
    receiptVerifyUrl: `${RECEIPT_VERIFY_BASE_URL}/verify?receiptId=${receipt.receiptId}`,
    benchmarkVersion: BENCHMARK_METHODOLOGY.version,
    isStockBlocBaseline: true,
  };

  recordVerifiedLeaderboardRun(entry, summary, receipt);
  baselineSeeded = true;
  baselineCache = { entry, summary, receipt };
  return baselineCache;
}

// ============================================================================
// PAID HELD-OUT RUN EXECUTION & VERIFIED LEADERBOARD QUERIES
// ============================================================================

export interface ExecuteBenchmarkRunInput {
  agentOrModelName: string;
  answers?: BenchmarkTaskAnswer[];
  payerWallet: string;
  paymentTxHash: string;
  challengedAt?: string;
  paidAt?: string;
}

export interface ExecuteBenchmarkStartResult {
  mode: 'task_packet';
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
  summary: BenchmarkScoreSummary;
  receipt: VerifiedDeliveryReceipt;
  receiptVerifyUrl: string;
  leaderboardEntry: BenchmarkLeaderboardEntry;
}

export function executeVerifiedBenchmarkRun(
  input: ExecuteBenchmarkRunInput
): ExecuteBenchmarkStartResult | ExecuteBenchmarkScoredResult {
  const cleanName = (input.agentOrModelName || 'Anonymous Agent').trim().slice(0, 80) || 'Anonymous Agent';

  // Step 1 mode: caller requests the held-out task prompts to generate answers
  if (!Array.isArray(input.answers) || input.answers.length === 0) {
    const tasks = getHeldOutTaskPrompts();
    const runId = `run_${crypto.randomBytes(8).toString('hex')}`;
    return {
      mode: 'task_packet',
      runId,
      benchmarkVersion: BENCHMARK_METHODOLOGY.version,
      split: 'held_out',
      tasksCount: tasks.length,
      instructions:
        'Evaluate every held-out task strictly using data available on or before freezeTimestamp. Submit your answers array to POST /api/v1/benchmark/run with agentOrModelName and answers to receive deterministic scoring, portfolio curve vs SPY and cash, and an Ed25519 signed score receipt.',
      methodology: BENCHMARK_METHODOLOGY,
      tasks,
    };
  }

  // Step 2 mode: caller submits answers for the held-out task set -> score deterministically & sign receipt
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

  const receiptPayload = {
    runId: summary.runId,
    benchmarkVersion: summary.benchmarkVersion,
    agentOrModelName: summary.agentOrModelName,
    splitScored: summary.splitScored,
    scoredAt: summary.scoredAt,
    score: summary.score,
    verdict: summary.verdict,
    portfolioReturnPct: summary.portfolioReturnPct,
    indexReturnPct: summary.indexReturnPct,
    cashReturnPct: summary.cashReturnPct,
    returnVsIndexPct: summary.returnVsIndexPct,
    returnVsCashPct: summary.returnVsCashPct,
    maxPortfolioDrawdownPct: summary.maxPortfolioDrawdownPct,
    tasksTotal: summary.tasksTotal,
    violations: summary.violations,
  };

  const receipt = issueVerifiedDeliveryReceipt({
    endpoint: '/api/v1/benchmark/run',
    ticker: null,
    payer: input.payerWallet || '0x0000000000000000000000000000000000000000',
    payTo: PAYTO_WALLET,
    amountUsd: 0.05,
    paymentTxHash: input.paymentTxHash || `x402_benchmark_${runId}`,
    rawPayload: JSON.stringify(receiptPayload),
    parsedPayload: receiptPayload,
    challengedAt: input.challengedAt || scoredAt,
    paidAt: input.paidAt || scoredAt,
    deliveredAt: scoredAt,
  });

  const receiptVerifyUrl = `${RECEIPT_VERIFY_BASE_URL}/verify?receiptId=${receipt.receiptId}`;

  const leaderboardEntry: BenchmarkLeaderboardEntry = {
    runId,
    agentOrModelName: summary.agentOrModelName,
    verified: true,
    payerWallet: input.payerWallet || '0x0000000000000000000000000000000000000000',
    score: summary.score,
    verdict: summary.verdict,
    portfolioReturnPct: summary.portfolioReturnPct,
    indexReturnPct: summary.indexReturnPct,
    cashReturnPct: summary.cashReturnPct,
    returnVsIndexPct: summary.returnVsIndexPct,
    returnVsCashPct: summary.returnVsCashPct,
    maxPortfolioDrawdownPct: summary.maxPortfolioDrawdownPct,
    tasksTotal: summary.tasksTotal,
    date: scoredAt,
    receiptId: receipt.receiptId,
    receiptVerifyUrl,
    benchmarkVersion: BENCHMARK_METHODOLOGY.version,
  };

  recordVerifiedLeaderboardRun(leaderboardEntry, summary, receipt);

  return {
    mode: 'scored',
    summary,
    receipt,
    receiptVerifyUrl,
    leaderboardEntry,
  };
}

export async function getVerifiedLeaderboard(limit = 50): Promise<BenchmarkLeaderboardEntry[]> {
  // Always ensure Stock Bloc's own deterministic Ticker Verdict baseline is present
  ensureTickerVerdictBaselineRun();

  const merged = new Map<string, BenchmarkLeaderboardEntry>();
  for (const [id, entry] of verifiedRunsById.entries()) {
    if (entry.verified && entry.receiptId) {
      merged.set(id, entry);
    }
  }

  if (!leaderboardDbIsolatedForTest) {
    try {
      const snap = await db.collection('profit_benchmark_runs').get();
      if (snap && Array.isArray(snap.docs)) {
        for (const doc of snap.docs) {
          const d = doc.data() as any;
          if (d && d.verified === true && typeof d.receiptId === 'string' && d.receiptId.startsWith('rcpt_')) {
            if (!merged.has(d.runId)) {
              merged.set(d.runId, d as BenchmarkLeaderboardEntry);
            }
          }
        }
      }
    } catch {
      // Non-fatal fallback to in-memory verified runs
    }
  }

  const rows = Array.from(merged.values()).filter(
    (r) => r.verified === true && typeof r.receiptId === 'string' && r.receiptId.length > 0
  );

  rows.sort((a, b) => b.score - a.score || b.returnVsIndexPct - a.returnVsIndexPct);
  return rows.slice(0, Math.min(Math.max(1, limit), 100));
}
