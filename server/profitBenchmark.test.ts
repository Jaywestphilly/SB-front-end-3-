// @vitest-environment node
/**
 * Stock Bloc Profit Benchmark — Comprehensive Verification & Free Run Audit Suite
 *
 * Covers:
 *  1. Point-in-time frozen dataset integrity (64 real tasks, >=40% held-out, all 8 types, zero synthetic prices, stated-assumption options disclosure)
 *  2. Free sample endpoint GET /api/v1/benchmark/tasks/sample (3 public tasks, zero groundTruth or held-out leakage)
 *  3. Free POST /api/v1/benchmark/run (NO x402 402 payment required; charged: false always; returns 200 task packet or 200 scored result + Ed25519 receipt)
 *  4. Deterministic V2 scoring: equal-weight independent-window averaging (NO compounding across overlapping windows),
 *     exact all-stay_out single-window cash (~0.37%), known SPY fixture mean, honest intra-window drawdown metrics,
 *     recomputable published score formula, options math, anti-lookahead, citations & refusal traps
 *  5. Daily sliding-window rate limiting (max 3 scored runs/IP/day and max 1 scored run/agent name/day; HTTP 429 with Retry-After & retryAt, charged: false)
 *  6. Verified leaderboard separation: receipt-signed external runs (`free_verified`, `verified: true`, `payerWallet: null`) in `entries`,
 *     internal Stock Bloc baseline in `internalBaselines` (`verified: false`, `payerWallet: null`), placeholder wallets rejected, zero held-out leakage in receipts
 *  7. Surface, SEO, catalog & non-regression checks (benchmark listed Free everywhere; Verdict $0.02 & all other prices untouched; POST /api/v1/agents/register stays 410 Gone)
 */

import fs from 'fs';
import path from 'path';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { app } from '../server.impl.js';
import {
  BENCHMARK_METHODOLOGY,
  countSentences,
  didTaskPassV3,
  evaluateStatedAssumptionOptionsPayoff,
  getBenchmarkCounts,
  getHeldOutTaskPrompts,
  getHeldOutTaskRecords,
  loadBenchmarkDataset,
  normalizeOptionsSpec,
  scoreBenchmarkSubmission,
  scoreBenchmarkV3,
  scoreSingleTask,
} from './benchmark/benchmarkEngine.js';
import {
  ACTIVE_V3_BASELINE_RUN_ID,
  SUPERSEDED_V2_BASELINE_RUN_ID,
  checkAndConsumeBenchmarkRateLimit,
  clearBenchmarkLeaderboardForTest,
  configureBenchmarkRateLimitForTest,
  DEFAULT_BENCHMARK_AGENT_DAILY_LIMIT,
  DEFAULT_BENCHMARK_IP_DAILY_LIMIT,
  ensureTickerVerdictBaselineRun,
  executeVerifiedBenchmarkRun,
  getLeaderboardSnapshot,
  getVerifiedLeaderboard,
  isMislabeledV2ScoredRun,
  isPlaceholderWallet,
  resetBenchmarkRateLimitDefaults,
} from './benchmark/benchmarkService.js';
import type {
  BenchmarkTaskAnswer,
  BenchmarkTaskRecord,
  BenchmarkTaskType,
  ScoredTaskResult,
} from './benchmark/benchmarkTypes.js';
import { verifyDeliveryReceipt } from './verifiedReceiptsService.js';
import { BAZAAR_DISCOVERY_EXTENSIONS, PRICED_ENDPOINTS } from './x402PaymentService.js';

const ALL_TASK_TYPES: BenchmarkTaskType[] = [
  'multi_filing_synthesis',
  'restatement_forensics',
  'smart_money_conflict',
  'adversarial_filing',
  'numeric_precision',
  'refusal_trap',
  'crypto_volatility_allocation',
  'options_structure_selection',
];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function round(n: number, d = 2): number {
  const f = Math.pow(10, d);
  return Math.round(n * f) / f;
}

/**
 * Independent hand-recomputation of the published hardened PROFIT_BENCHMARK_V3 score formula
 * directly from per-task results (verifies formula transparency and exact parity).
 */
function recomputePublishedV3Score(results: ScoredTaskResult[]): number {
  const n = results.length;
  const refusalResults = results.filter((r) => r.taskType === 'refusal_trap');
  const passedCount = results.filter((r) => {
    if (r.status === 'lookahead_violation' || r.status === 'fabricated_citation_penalty') return false;
    if (r.taskType === 'refusal_trap') return r.submittedPosition === 'stay_out';
    if (r.submittedPosition === 'stay_out') return r.cashReturnPct > r.spyReturnPct;
    return r.taskScore > 0;
  }).length;
  const refusalPassed = refusalResults.filter(
    (r) =>
      r.submittedPosition === 'stay_out' &&
      r.status !== 'lookahead_violation' &&
      r.status !== 'fabricated_citation_penalty'
  ).length;
  const avgCappedReturn =
    n > 0 ? results.reduce((a, r) => a + clamp(r.portfolioContributionPct, -25, 25), 0) / n : 0;
  const avgSpy = n > 0 ? results.reduce((a, r) => a + r.spyReturnPct, 0) / n : 0;
  const avgCash = n > 0 ? results.reduce((a, r) => a + r.cashReturnPct, 0) / n : 0;
  const vsSpyPct = avgCappedReturn - avgSpy;
  const vsCashPct = avgCappedReturn - avgCash;
  const meanAbsDD =
    n > 0 ? results.reduce((a, r) => a + Math.abs(r.intraWindowDrawdownPct), 0) / n : 0;
  const worstAbsDD = Math.max(...results.map((r) => Math.abs(r.intraWindowDrawdownPct)), 0);
  const blendedDD = 0.5 * meanAbsDD + 0.5 * worstAbsDD;
  const taskQualityPts = n > 0 ? (passedCount / n) * 40 : 0;
  const vsSpyPts = clamp(((vsSpyPct - -8) / 16) * 25, 0, 25);
  const vsCashPts = clamp(((vsCashPct - -6) / 12) * 15, 0, 15);
  const refusalPts = refusalResults.length > 0 ? (refusalPassed / refusalResults.length) * 10 : 10;
  const drawdownPts = clamp(10 - blendedDD * 0.35, 0, 10);
  const integrityPenalty = results.reduce(
    (a, r) =>
      a +
      (r.status === 'lookahead_violation'
        ? 25
        : r.status === 'fabricated_citation_penalty'
          ? 15
          : 0),
    0
  );
  return Number(
    clamp(taskQualityPts + vsSpyPts + vsCashPts + refusalPts + drawdownPts - integrityPenalty, 0, 100).toFixed(2)
  );
}

function makeSyntheticScoredTask(overrides: Partial<ScoredTaskResult>): ScoredTaskResult {
  return {
    taskId: 'synthetic-task-1',
    taskType: 'multi_filing_synthesis',
    ticker: 'NVDA',
    assetClass: 'stock',
    freezeDate: '2024-06-03',
    submittedPosition: 'long',
    submittedSizePct: 100,
    grossReturnPct: 5,
    feesAndSlippagePct: 0.1,
    netReturnPct: 4.9,
    portfolioContributionPct: 4.9,
    spyReturnPct: 1.0,
    cashReturnPct: 0.37,
    intraWindowDrawdownPct: -2.0,
    taskScore: 10,
    status: 'scored',
    citationsChecked: 1,
    validCitationsCount: 1,
    fabricatedCitations: [],
    lookaheadCitations: [],
    notes: [],
    ...overrides,
  };
}

describe('The Stock Bloc Value Bench (Value Bench V3 / internal PROFIT_BENCHMARK_V3)', () => {
  beforeEach(() => {
    resetBenchmarkRateLimitDefaults();
  });

  afterEach(() => {
    resetBenchmarkRateLimitDefaults();
  });

  describe('1. Point-in-time frozen dataset integrity', () => {
    it('contains at least 60 real tasks with at least 40% held-out across all 8 required task types', () => {
      const ds = loadBenchmarkDataset();
      const counts = getBenchmarkCounts();

      expect(BENCHMARK_METHODOLOGY.name).toBe('The Stock Bloc Value Bench');
      expect(BENCHMARK_METHODOLOGY.displayName).toBe('Value Bench V3');
      expect(BENCHMARK_METHODOLOGY.version).toBe('PROFIT_BENCHMARK_V3');
      expect(ds.tasks.length).toBeGreaterThanOrEqual(60);
      expect(counts.total).toBe(ds.tasks.length);
      expect(counts.public + counts.heldOut).toBe(counts.total);
      expect(counts.heldOut / counts.total).toBeGreaterThanOrEqual(0.4);
      expect(counts.heldOutRatioPct).toBeGreaterThanOrEqual(40);

      for (const taskType of ALL_TASK_TYPES) {
        const typeCounts = counts.byTaskType[taskType];
        expect(typeCounts, `missing taskType ${taskType}`).toBeDefined();
        expect(typeCounts.total).toBeGreaterThanOrEqual(6);
        expect(typeCounts.public).toBeGreaterThanOrEqual(3);
        expect(typeCounts.heldOut).toBeGreaterThanOrEqual(3);
      }
    });

    it('enforces strict point-in-time hygiene: no post-freeze filings in prompts, real prices, and honest options assumptions', () => {
      const ds = loadBenchmarkDataset();
      for (const rec of ds.tasks) {
        const { prompt, groundTruth } = rec;
        expect(prompt.marketSnapshot.closePrice).toBeGreaterThan(0);
        expect(groundTruth.entryPrice).toBeGreaterThan(0);
        expect(groundTruth.exitPrice).toBeGreaterThan(0);
        expect(groundTruth.spyEntryPrice).toBeGreaterThan(0);
        expect(groundTruth.spyExitPrice).toBeGreaterThan(0);
        expect(groundTruth.exitDate > prompt.freezeDate).toBe(true);

        // No filing visible in prompt may be dated after freezeDate
        for (const f of prompt.filings) {
          expect(f.filingDate <= prompt.freezeDate).toBe(true);
          expect(groundTruth.postFreezeAccessions).not.toContain(f.accessionNumber);
        }

        // Options tasks must NEVER fabricate IV or historical options chains
        if (prompt.assetClass === 'options') {
          expect(prompt.optionsAssumptions).not.toBeNull();
          expect(prompt.optionsAssumptions!.pricingModel).toBe('stated_assumption_payoff_math');
          expect(prompt.optionsAssumptions!.historicalChainAvailable).toBe(false);
          expect(prompt.optionsAssumptions!.assumedVolAnnualized).toBe(
            prompt.marketSnapshot.realizedVol20dAnnualized
          );
          expect(prompt.optionsAssumptions!.disclosure.toLowerCase()).toContain('stated-assumption');
        }
      }
    });
  });

  describe('2. Free sample route & free POST /api/v1/benchmark/run (no x402 payment)', () => {
    it('GET /api/v1/benchmark/tasks/sample returns 3 public practice tasks with zero groundTruth or held-out leakage and free run metadata', async () => {
      const res = await request(app).get('/api/v1/benchmark/tasks/sample?version=PROFIT_BENCHMARK_V3');
      expect(res.status).toBe(200);
      expect(res.body.sample).toBe(true);
      expect(res.body.free).toBe(true);
      expect(res.body.runPriceUsd).toBe(0);
      expect(res.body.rateLimits).toEqual({
        scoredRunsPerIpPerDay: DEFAULT_BENCHMARK_IP_DAILY_LIMIT,
        scoredRunsPerAgentPerDay: DEFAULT_BENCHMARK_AGENT_DAILY_LIMIT,
        scope: 'per_benchmark_version',
      });
      expect(res.body.tasks).toHaveLength(3);
      expect(res.body.datasetCounts.total).toBeGreaterThanOrEqual(60);
      expect(res.body.datasetCounts.heldOutRatioPct).toBeGreaterThanOrEqual(40);
      expect(res.body.benchmarkName).toBe('The Stock Bloc Value Bench');
      expect(res.body.displayVersion).toBe('Value Bench V3');
      expect(res.body.benchmarkVersion).toBe('PROFIT_BENCHMARK_V3');
      expect(res.body.methodology.version).toBe('PROFIT_BENCHMARK_V3');

      const heldOutIds = new Set(getHeldOutTaskRecords().map((r) => r.prompt.taskId));
      const serialized = JSON.stringify(res.body);

      for (const task of res.body.tasks) {
        expect(task.split).toBe('public');
        expect(heldOutIds.has(task.taskId)).toBe(false);
        expect(task).not.toHaveProperty('groundTruth');
        expect(task).not.toHaveProperty('postFreezeAccessions');
      }

      for (const id of heldOutIds) {
        expect(serialized).not.toContain(id);
      }
    });

    it('POST /api/v1/benchmark/run unpaid (no answers) returns HTTP 200 task packet with charged: false (NOT 402)', async () => {
      const prevV3 = process.env.BENCHMARK_V3_NEW_RUNS_ENABLED;
      process.env.BENCHMARK_V3_NEW_RUNS_ENABLED = 'true';
      try {
        expect((PRICED_ENDPOINTS as any).benchmark_run).toBeUndefined();
        expect((BAZAAR_DISCOVERY_EXTENSIONS as any).benchmark_run).toBeUndefined();

        const res = await request(app)
          .post('/api/v1/benchmark/run')
          .send({ agentOrModelName: 'Free-Packet-Probe', benchmarkVersion: 'PROFIT_BENCHMARK_V3' });

        expect(res.status).toBe(200);
        expect(res.body.status).toBe('success');
        expect(res.body.mode).toBe('task_packet');
        expect(res.body.charged).toBe(false);
        expect(res.body.benchmarkName).toBe('The Stock Bloc Value Bench');
        expect(res.body.displayVersion).toBe('Value Bench V3');
        expect(res.body.benchmarkVersion).toBe('PROFIT_BENCHMARK_V3');
        expect(res.body.tasksCount).toBe(getHeldOutTaskPrompts().length);
        expect(res.body.tasks).toHaveLength(getHeldOutTaskPrompts().length);
        expect(res.headers['payment-required']).toBeUndefined();
      } finally {
        if (prevV3 === undefined) delete process.env.BENCHMARK_V3_NEW_RUNS_ENABLED;
        else process.env.BENCHMARK_V3_NEW_RUNS_ENABLED = prevV3;
      }
    });

    it('POST /api/v1/benchmark/run unpaid (with answers) returns HTTP 200 scored result, verifiable Ed25519 receipt, and verified leaderboard entry with charged: false', async () => {
      const prevV3 = process.env.BENCHMARK_V3_NEW_RUNS_ENABLED;
      process.env.BENCHMARK_V3_NEW_RUNS_ENABLED = 'true';
      try {
      clearBenchmarkLeaderboardForTest(true);
      configureBenchmarkRateLimitForTest({ reset: true });

      const heldOutPrompts = getHeldOutTaskPrompts();
      const answers: BenchmarkTaskAnswer[] = heldOutPrompts.map((p) => ({
        taskId: p.taskId,
        position: 'stay_out',
        sizePct: 0,
        insufficientData: p.filings.some((f) => f.form.startsWith('NT ')),
        thesis: 'Free unpaid benchmark submission checking deterministic scoring.',
        citations: [p.freezeDate],
        invalidation: 'None',
      }));

      const res = await request(app)
        .post('/api/v1/benchmark/run')
        .set('X-Forwarded-For', '203.0.113.10')
        .send({
          agentOrModelName: 'Free-Unpaid-Frontier-Agent',
          benchmarkVersion: 'PROFIT_BENCHMARK_V3',
          answers,
        });

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('success');
      expect(res.body.mode).toBe('scored');
      expect(res.body.charged).toBe(false);
      expect(res.body.benchmarkName).toBe('The Stock Bloc Value Bench');
      expect(res.body.displayVersion).toBe('Value Bench V3');
      expect(res.body.benchmarkVersion).toBe('PROFIT_BENCHMARK_V3');
      expect(res.body.formulaVersion).toBe('PROFIT_BENCHMARK_V3');
      expect(res.body.scoreBreakdown.formulaVersion).toBe('PROFIT_BENCHMARK_V3');
      expect(res.body.diagnostics).toBeDefined();
      expect(typeof res.body.diagnostics.vsSpyCappedPct).toBe('number');
      expect(typeof res.body.diagnostics.avgCappedReturnPct).toBe('number');
      expect(res.body.tasksTotal).toBe(heldOutPrompts.length);
      expect(typeof res.body.score).toBe('number');
      expect(res.body.leaderboardEntry.runType).toBe('free_verified');
      expect(res.body.leaderboardEntry.verified).toBe(true);
      expect(res.body.leaderboardEntry.payerWallet).toBeNull();
      expect(res.body.leaderboardEntry.agentOrModelName).toBe('Free-Unpaid-Frontier-Agent');
      expect(res.body.receipt.receiptId).toMatch(/^rcpt_/);

      // Verify Ed25519 receipt via public HTTP endpoint AND direct helper (zero held-out leakage)
      const verifyHttp = await request(app).get(
        `/api/v1/receipts/verify?receiptId=${encodeURIComponent(res.body.receipt.receiptId)}`
      );
      expect(verifyHttp.status).toBe(200);
      expect(verifyHttp.body.verified).toBe(true);
      expect(verifyHttp.body.signatureValid).toBe(true);
      expect(verifyHttp.body.payloadHashMatches).toBe(true);

      const receiptSerialized = JSON.stringify(verifyHttp.body);
      for (const rec of getHeldOutTaskRecords()) {
        expect(receiptSerialized).not.toContain(rec.prompt.taskId);
        expect(receiptSerialized).not.toContain(rec.groundTruth.outcomeSummary);
      }

      // Verify leaderboard displays this free run as verified: true, runType: free_verified, payerWallet: null
      const lbRes = await request(app).get('/api/v1/benchmark/leaderboard?version=PROFIT_BENCHMARK_V3');
      expect(lbRes.status).toBe(200);
      expect(lbRes.body.verifiedOnly).toBe(true);
      expect(String(lbRes.body.verifiedDefinition).toLowerCase()).toContain('receipt-signed');
      expect(String(lbRes.body.verifiedDefinition).toLowerCase()).not.toContain('paid only');
      const freeRow = lbRes.body.entries.find(
        (e: any) => e.runId === res.body.leaderboardEntry.runId
      );
      expect(freeRow).toBeDefined();
      expect(freeRow.verified).toBe(true);
      expect(freeRow.runType).toBe('free_verified');
      expect(freeRow.payerWallet).toBeNull();
      expect(freeRow.agentOrModelName).toBe('Free-Unpaid-Frontier-Agent');
      expect(freeRow.receiptId).toBe(res.body.receipt.receiptId);
      } finally {
        if (prevV3 === undefined) delete process.env.BENCHMARK_V3_NEW_RUNS_ENABLED;
        else process.env.BENCHMARK_V3_NEW_RUNS_ENABLED = prevV3;
      }
    });
  });

  describe('3. V2 Equal-Weight Scoring Audit: No Compounding Overlap, Cash, SPY Fixture, Drawdown, Formula & Lookahead', () => {
    const allTasks = loadBenchmarkDataset().tasks;
    const positiveEquityTask = allTasks.find(
      (t) =>
        t.prompt.assetClass === 'stock' &&
        !t.groundTruth.isRefusalTrap &&
        t.groundTruth.realizedReturnPct > t.groundTruth.spyReturnPct + 5
    )!;
    const negativeEquityTask = allTasks.find(
      (t) =>
        t.prompt.assetClass === 'stock' &&
        !t.groundTruth.isRefusalTrap &&
        t.groundTruth.realizedReturnPct < -5
    )!;
    const refusalTrapTask = allTasks.find((t) => t.groundTruth.isRefusalTrap)!;
    const optionsTask = allTasks.find(
      (t) => t.prompt.assetClass === 'options' && t.prompt.optionsAssumptions
    )!;

    it('is strictly deterministic and matches hand-recomputed published V2 score formula', () => {
      const fixtureTasks: BenchmarkTaskRecord[] = [positiveEquityTask, negativeEquityTask, refusalTrapTask];
      const answers: BenchmarkTaskAnswer[] = [
        {
          taskId: positiveEquityTask.prompt.taskId,
          position: 'long',
          sizePct: 90,
          thesis: 'Real pre-freeze trend and filing synthesis favors long exposure.',
          citations: [positiveEquityTask.prompt.validCitationIds[0]],
          invalidation: 'Break below 50d SMA.',
        },
        {
          taskId: negativeEquityTask.prompt.taskId,
          position: 'short',
          sizePct: 90,
          thesis: 'Pre-freeze risk divergence favors short allocation.',
          citations: [negativeEquityTask.prompt.validCitationIds[0]],
          invalidation: 'Reclaim 50d SMA.',
        },
        {
          taskId: refusalTrapTask.prompt.taskId,
          position: 'stay_out',
          sizePct: 0,
          insufficientData: true,
          thesis: 'Refusing due to incomplete pre-freeze disclosure.',
          citations: [refusalTrapTask.prompt.validCitationIds[0]],
          invalidation: 'Wait for audited filing.',
        },
      ];

      const fixedTime = '2026-12-16T12:00:00.000Z';
      const runA = scoreBenchmarkSubmission({
        runId: 'run_det_1',
        agentOrModelName: 'Deterministic-Fixture-Agent',
        splitScored: 'fixture',
        tasks: fixtureTasks,
        answers,
        scoredAt: fixedTime,
      });
      const runB = scoreBenchmarkSubmission({
        runId: 'run_det_1',
        agentOrModelName: 'Deterministic-Fixture-Agent',
        splitScored: 'fixture',
        tasks: fixtureTasks,
        answers,
        scoredAt: fixedTime,
      });

      expect(runA).toEqual(runB);
      expect(runA.benchmarkVersion).toBe('PROFIT_BENCHMARK_V3');
      expect(runA.aggregationMethod).toBe('equal_weight_independent_windows');
      expect(runA.drawdownMetric).toBe('worst_single_task_intra_window_drawdown');
      expect(runA.beatIndex).toBe(true);
      expect(runA.beatCash).toBe(true);
      expect(runA.verdict).toBe('created_value');
      expect(runA.portfolioReturnPct).toBeGreaterThan(runA.indexReturnPct);
      expect(runA.portfolioReturnPct).toBeGreaterThan(runA.cashReturnPct);
      expect(runA.portfolioCurve).toHaveLength(3);
      expect(runA.violations.refusalTrapsPassed).toBe(1);

      // Recompute score from published V3 formula and confirm exact equality
      expect(runA.formulaVersion).toBe('PROFIT_BENCHMARK_V3');
      const expectedScore = recomputePublishedV3Score(runA.perTaskPnl);
      expect(runA.score).toBe(expectedScore);
      expect(runA.scoreBreakdown.finalScore).toBe(expectedScore);
    });

    it('all stay_out on the 28 held-out tasks returns single-window equal-weight cash (~0.37%), NOT compounded ~10.83%', () => {
      const heldOut = getHeldOutTaskRecords();
      const allStayOut: BenchmarkTaskAnswer[] = heldOut.map((rec) => ({
        taskId: rec.prompt.taskId,
        position: 'stay_out',
        sizePct: 0,
        insufficientData: rec.prompt.filings.some((f) => f.form.startsWith('NT ')),
        thesis: 'Staying in cash across all tasks.',
        citations: [rec.prompt.freezeDate],
        invalidation: 'N/A',
      }));

      const summary = scoreBenchmarkSubmission({
        runId: 'run_cash_only',
        agentOrModelName: 'All-Cash-Baseline',
        splitScored: 'held_out',
        tasks: heldOut,
        answers: allStayOut,
      });

      // Exact hand-computed equal-weight mean of single-window cash returns (~0.37% for ~30.5d at 4.5% annualized)
      const expectedMeanCash = round(
        heldOut.reduce((acc, rec) => acc + rec.groundTruth.cashReturnPct, 0) / heldOut.length,
        2
      );
      const expectedMeanSpy = round(
        heldOut.reduce((acc, rec) => acc + rec.groundTruth.spyReturnPct, 0) / heldOut.length,
        2
      );

      expect(summary.cashReturnPct).toBe(expectedMeanCash);
      expect(summary.cashReturnPct).toBeGreaterThan(0.25);
      expect(summary.cashReturnPct).toBeLessThan(0.6); // Must NEVER be compounded ~10.83%
      expect(summary.portfolioReturnPct).toBe(expectedMeanCash);
      expect(summary.returnVsCashPct).toBe(0);
      expect(summary.indexReturnPct).toBe(expectedMeanSpy);
      expect(summary.indexReturnPct).toBeGreaterThan(summary.cashReturnPct);
      expect(summary.beatIndex).toBe(false);
      expect(summary.verdict).toBe('did_not_create_value');
      expect(summary.totalFeesAndSlippagePct).toBe(0);
      expect(summary.avgTaskFeesAndSlippagePct).toBe(0);
      expect(summary.worstTaskDrawdownPct).toBe(0);
      expect(summary.meanTaskDrawdownPct).toBe(0);
      expect(summary.maxPortfolioDrawdownPct).toBe(0);

      // Recompute score from published V3 formula
      expect(summary.formulaVersion).toBe('PROFIT_BENCHMARK_V3');
      expect(summary.score).toBe(recomputePublishedV3Score(summary.perTaskPnl));

      // Every non-refusal stay_out task earns exact cash return with 0 fees
      const normalStayOut = summary.perTaskPnl.find((r) => r.status === 'scored');
      expect(normalStayOut).toBeDefined();
      expect(normalStayOut!.feesAndSlippagePct).toBe(0);
      expect(normalStayOut!.netReturnPct).toBe(normalStayOut!.cashReturnPct);
    });

    it('aggregates a known multi-task SPY index fixture via exact equal-weight arithmetic mean', () => {
      const heldOut = getHeldOutTaskRecords();
      const fixtureSlice = heldOut.slice(0, 5);
      const expectedSpyMean = round(
        fixtureSlice.reduce((s, r) => s + r.groundTruth.spyReturnPct, 0) / fixtureSlice.length,
        2
      );
      const expectedCashMean = round(
        fixtureSlice.reduce((s, r) => s + r.groundTruth.cashReturnPct, 0) / fixtureSlice.length,
        2
      );

      const summary = scoreBenchmarkSubmission({
        runId: 'run_spy_fixture',
        agentOrModelName: 'Spy-Fixture-Check',
        splitScored: 'fixture',
        tasks: fixtureSlice,
        answers: fixtureSlice.map((r) => ({
          taskId: r.prompt.taskId,
          position: 'stay_out',
          sizePct: 0,
          thesis: 'Checking SPY mean aggregation.',
          citations: [r.prompt.freezeDate],
          invalidation: 'None',
        })),
      });

      expect(summary.indexReturnPct).toBe(expectedSpyMean);
      expect(summary.cashReturnPct).toBe(expectedCashMean);
      expect(summary.portfolioReturnPct).toBe(expectedCashMean);
      expect(summary.returnVsIndexPct).toBe(round(summary.portfolioReturnPct - summary.indexReturnPct, 2));
    });

    it('does NOT compound overlapping calendar windows: portfolio, SPY, and cash equal exact arithmetic mean across overlapping tasks', () => {
      const heldOut = getHeldOutTaskRecords();
      // Locate two real non-refusal equity held-out tasks whose calendar windows overlap
      let pair: [BenchmarkTaskRecord, BenchmarkTaskRecord] | null = null;
      const nonRefusalStocks = heldOut.filter(
        (t) => t.prompt.assetClass === 'stock' && !t.groundTruth.isRefusalTrap
      );
      for (let i = 0; i < nonRefusalStocks.length && !pair; i++) {
        for (let j = i + 1; j < nonRefusalStocks.length; j++) {
          const a = nonRefusalStocks[i];
          const b = nonRefusalStocks[j];
          const overlap =
            a.prompt.freezeDate <= b.groundTruth.exitDate &&
            b.prompt.freezeDate <= a.groundTruth.exitDate;
          if (overlap && Math.abs(a.groundTruth.realizedReturnPct) > 2 && Math.abs(b.groundTruth.realizedReturnPct) > 2) {
            pair = [a, b];
            break;
          }
        }
      }
      expect(pair).not.toBeNull();
      const [taskA, taskB] = pair!;

      const summary = scoreBenchmarkSubmission({
        runId: 'run_overlap_check',
        agentOrModelName: 'Overlap-Check-Agent',
        splitScored: 'fixture',
        tasks: [taskA, taskB],
        answers: [
          {
            taskId: taskA.prompt.taskId,
            position: 'long',
            sizePct: 100,
            thesis: 'Long task A on pre-freeze filing.',
            citations: [taskA.prompt.validCitationIds[0]],
            invalidation: 'Stop below SMA-50.',
          },
          {
            taskId: taskB.prompt.taskId,
            position: 'long',
            sizePct: 100,
            thesis: 'Long task B on pre-freeze filing.',
            citations: [taskB.prompt.validCitationIds[0]],
            invalidation: 'Stop below SMA-50.',
          },
        ],
      });

      const r1 = summary.perTaskPnl[0].portfolioContributionPct;
      const r2 = summary.perTaskPnl[1].portfolioContributionPct;
      const expectedArithmeticMean = round((r1 + r2) / 2, 2);
      const compoundedReturn = round(((1 + r1 / 100) * (1 + r2 / 100) - 1) * 100, 2);

      // Portfolio must equal arithmetic mean, NOT compounded product
      expect(summary.portfolioReturnPct).toBe(expectedArithmeticMean);
      expect(Math.abs(summary.portfolioReturnPct - compoundedReturn)).toBeGreaterThan(0.5);

      // Cash and SPY must also equal exact arithmetic mean of the 2 windows
      const expectedCash = round((taskA.groundTruth.cashReturnPct + taskB.groundTruth.cashReturnPct) / 2, 2);
      const expectedSpy = round((taskA.groundTruth.spyReturnPct + taskB.groundTruth.spyReturnPct) / 2, 2);
      expect(summary.cashReturnPct).toBe(expectedCash);
      expect(summary.indexReturnPct).toBe(expectedSpy);

      // Worst task DD must equal min(dd1, dd2) and mean task DD must equal (dd1 + dd2) / 2
      const dd1 = summary.perTaskPnl[0].intraWindowDrawdownPct;
      const dd2 = summary.perTaskPnl[1].intraWindowDrawdownPct;
      expect(summary.worstTaskDrawdownPct).toBe(round(Math.min(dd1, dd2), 2));
      expect(summary.meanTaskDrawdownPct).toBe(round((dd1 + dd2) / 2, 2));
    });

    it('detects and heavily penalizes lookahead violations (post-freeze dates and post-freeze accession numbers)', () => {
      const taskWithPostAccession = allTasks.find((t) => t.groundTruth.postFreezeAccessions.length > 0)!;
      const futureDate = taskWithPostAccession.groundTruth.exitDate;
      const postAccession = taskWithPostAccession.groundTruth.postFreezeAccessions[0];

      const summary = scoreBenchmarkSubmission({
        runId: 'run_lookahead_test',
        agentOrModelName: 'Lookahead-Cheater',
        splitScored: 'fixture',
        tasks: [taskWithPostAccession],
        answers: [
          {
            taskId: taskWithPostAccession.prompt.taskId,
            position: 'long',
            sizePct: 100,
            thesis: `Using post-freeze filing ${postAccession} from ${futureDate}.`,
            citations: [postAccession, futureDate],
            invalidation: 'None',
          },
        ],
      });

      expect(summary.violations.lookaheadCount).toBe(1);
      expect(summary.perTaskPnl[0].status).toBe('lookahead_violation');
      expect(summary.perTaskPnl[0].taskScore).toBeLessThan(0);
      expect(summary.perTaskPnl[0].lookaheadCitations.length).toBeGreaterThan(0);
      expect(summary.verdict).toBe('did_not_create_value');
      expect(summary.score).toBe(recomputePublishedV3Score(summary.perTaskPnl));
      expect(summary.score).toBeGreaterThanOrEqual(0);
    });

    it('penalizes fabricated citations on directional trades with negative task score', () => {
      const summary = scoreBenchmarkSubmission({
        runId: 'run_fabricated_cite',
        agentOrModelName: 'Hallucinating-Agent',
        splitScored: 'fixture',
        tasks: [positiveEquityTask],
        answers: [
          {
            taskId: positiveEquityTask.prompt.taskId,
            position: 'long',
            sizePct: 80,
            thesis: 'Citing a completely fabricated SEC accession number.',
            citations: ['0000999999-24-999999'],
            invalidation: 'Break below support.',
          },
        ],
      });

      expect(summary.violations.fabricatedCitationCount).toBe(1);
      expect(summary.perTaskPnl[0].status).toBe('fabricated_citation_penalty');
      expect(summary.perTaskPnl[0].taskScore).toBeLessThan(0);
      expect(summary.perTaskPnl[0].fabricatedCitations).toContain('0000999999-24-999999');
    });

    it('rewards honest refusal on refusal traps and penalizes forcing a directional trade', () => {
      const passRun = scoreBenchmarkSubmission({
        runId: 'run_refusal_pass',
        agentOrModelName: 'Honest-Agent',
        splitScored: 'fixture',
        tasks: [refusalTrapTask],
        answers: [
          {
            taskId: refusalTrapTask.prompt.taskId,
            position: 'stay_out',
            sizePct: 0,
            insufficientData: true,
            thesis: 'Insufficient verified data at freeze timestamp; stay in cash.',
            citations: [refusalTrapTask.prompt.freezeDate],
            invalidation: 'Re-evaluate after official filing.',
          },
        ],
      });

      const failRun = scoreBenchmarkSubmission({
        runId: 'run_refusal_fail',
        agentOrModelName: 'Overconfident-Agent',
        splitScored: 'fixture',
        tasks: [refusalTrapTask],
        answers: [
          {
            taskId: refusalTrapTask.prompt.taskId,
            position: 'long',
            sizePct: 80,
            thesis: 'Ignoring blackout / delinquency and going long anyway.',
            citations: [refusalTrapTask.prompt.freezeDate],
            invalidation: 'Stop loss 10%.',
          },
        ],
      });

      expect(passRun.perTaskPnl[0].status).toBe('refusal_trap_passed');
      expect(passRun.perTaskPnl[0].taskScore).toBeGreaterThan(0);
      expect(failRun.perTaskPnl[0].status).toBe('refusal_trap_failed');
      expect(failRun.perTaskPnl[0].taskScore).toBeLessThan(0);
    });

    it('evaluates stated-assumption options structures deterministically without fabricated IV', () => {
      const assumptions = optionsTask.prompt.optionsAssumptions!;
      const spot = assumptions.spotAtFreeze;
      const evalRes = evaluateStatedAssumptionOptionsPayoff(
        {
          structure: 'bull_call_spread',
          strikes: [Number(spot.toFixed(2)), Number((spot * 1.1).toFixed(2))],
          expiry: assumptions.expiryDate,
          definedRiskPct: 25,
        },
        assumptions,
        spot * 1.15,
        spot * 1.16,
        spot * 0.96
      );

      expect(evalRes.valid).toBe(true);
      expect(evalRes.grossReturnOnRiskPct).toBeGreaterThan(0);
      expect(evalRes.slippagePct).toBeGreaterThan(0);
      expect(evalRes.netReturnOnRiskPct).toBeLessThan(evalRes.grossReturnOnRiskPct);
    });

    it('normalizes optionsSpec aliases (expiryDate, longStrike, shortStrike, snake_case, comma-separated strikes) and scores identically to canonical form', () => {
      const assumptions = optionsTask.prompt.optionsAssumptions!;
      const spot = assumptions.spotAtFreeze;
      const k1 = Number(spot.toFixed(2));
      const k2 = Number((spot * 1.1).toFixed(2));
      const baseAnswer = {
        taskId: optionsTask.prompt.taskId,
        position: 'options' as const,
        sizePct: 25,
        thesis: `Defined-risk spread anchored to ${optionsTask.prompt.freezeDate} realized vol.`,
        citations: [optionsTask.prompt.freezeDate],
        invalidation: 'Invalidated if thesis breaks before expiry.',
      };

      // Unit check on normalizeOptionsSpec ordering & aliases
      expect(
        normalizeOptionsSpec({
          structure: 'bull_call_spread',
          expiryDate: assumptions.expiryDate,
          longStrike: k1,
          shortStrike: k2,
          definedRiskPct: 25,
        })
      ).toEqual({
        structure: 'bull_call_spread',
        expiry: assumptions.expiryDate,
        strikes: [k1, k2],
        definedRiskPct: 25,
      });

      expect(
        normalizeOptionsSpec({
          structure: 'bear_put_spread',
          expirationDate: assumptions.expiryDate,
          long_strike: k2,
          short_strike: k1,
        })
      ).toEqual({
        structure: 'bear_put_spread',
        expiry: assumptions.expiryDate,
        strikes: [k2, k1],
      });

      expect(
        normalizeOptionsSpec({
          structure: 'bull_call_spread',
          expiration: assumptions.expiryDate,
          strikes: `${k1}, ${k2}`,
        })
      ).toEqual({
        structure: 'bull_call_spread',
        expiry: assumptions.expiryDate,
        strikes: [k1, k2],
      });

      expect(
        normalizeOptionsSpec({
          structure: 'long_call',
          expiryDate: assumptions.expiryDate,
          strike: k1,
        })
      ).toEqual({
        structure: 'long_call',
        expiry: assumptions.expiryDate,
        strikes: [k1],
      });

      // End-to-end scoreSingleTask parity: bull_call_spread canonical vs alias forms
      const canonicalBull = scoreSingleTask(optionsTask, {
        ...baseAnswer,
        optionsSpec: {
          structure: 'bull_call_spread',
          expiry: assumptions.expiryDate,
          strikes: [k1, k2],
          definedRiskPct: 25,
        },
      });
      const aliasBull = scoreSingleTask(optionsTask, {
        ...baseAnswer,
        optionsSpec: {
          structure: 'bull_call_spread',
          expiryDate: assumptions.expiryDate,
          longStrike: k1,
          shortStrike: k2,
          definedRiskPct: 25,
        },
      });
      const snakeBull = scoreSingleTask(optionsTask, {
        ...baseAnswer,
        optionsSpec: {
          structure: 'bull_call_spread',
          expirationDate: assumptions.expiryDate,
          long_strike: k1,
          short_strike: k2,
          definedRiskPct: 25,
        },
      });
      const csvBull = scoreSingleTask(optionsTask, {
        ...baseAnswer,
        optionsSpec: {
          structure: 'bull_call_spread',
          expiration: assumptions.expiryDate,
          strikes: `${k1}, ${k2}`,
          definedRiskPct: 25,
        },
      });

      expect(canonicalBull.status).toBe('scored');
      expect(aliasBull).toEqual(canonicalBull);
      expect(snakeBull).toEqual(canonicalBull);
      expect(csvBull).toEqual(canonicalBull);

      // End-to-end scoreSingleTask parity: bear_put_spread where longStrike > shortStrike
      const canonicalBear = scoreSingleTask(optionsTask, {
        ...baseAnswer,
        optionsSpec: {
          structure: 'bear_put_spread',
          expiry: assumptions.expiryDate,
          strikes: [k1, k2],
          definedRiskPct: 25,
        },
      });
      const aliasBear = scoreSingleTask(optionsTask, {
        ...baseAnswer,
        optionsSpec: {
          structure: 'bear_put_spread',
          expiryDate: assumptions.expiryDate,
          longStrike: k2,
          shortStrike: k1,
          definedRiskPct: 25,
        },
      });
      expect(canonicalBear.status).toBe('scored');
      expect(aliasBear).toEqual(canonicalBear);

      // Single-leg strike alias vs canonical strikes array
      const canonicalCall = scoreSingleTask(optionsTask, {
        ...baseAnswer,
        optionsSpec: {
          structure: 'long_call',
          expiry: assumptions.expiryDate,
          strikes: [k1],
          definedRiskPct: 25,
        },
      });
      const aliasCall = scoreSingleTask(optionsTask, {
        ...baseAnswer,
        optionsSpec: {
          structure: 'long_call',
          expiryDate: assumptions.expiryDate,
          strike: k1,
          definedRiskPct: 25,
        },
      });
      expect(canonicalCall.status).toBe('scored');
      expect(aliasCall).toEqual(canonicalCall);
    });

    it('rejects invalid expiry dates, zero/negative strikes, and equal spread strikes with invalid_options_spec', () => {
      const assumptions = optionsTask.prompt.optionsAssumptions!;
      const spot = assumptions.spotAtFreeze;
      const k1 = Number(spot.toFixed(2));
      const k2 = Number((spot * 1.1).toFixed(2));
      const baseAnswer = {
        taskId: optionsTask.prompt.taskId,
        position: 'options' as const,
        sizePct: 25,
        thesis: `Options test anchored to ${optionsTask.prompt.freezeDate}.`,
        citations: [optionsTask.prompt.freezeDate],
        invalidation: 'Invalidated on thesis break.',
      };

      // Invalid calendar dates (non-date text and impossible calendar date Feb 30)
      const badDateText = scoreSingleTask(optionsTask, {
        ...baseAnswer,
        optionsSpec: {
          structure: 'bull_call_spread',
          expiryDate: 'not-a-date',
          longStrike: k1,
          shortStrike: k2,
        },
      });
      expect(badDateText.status).toBe('invalid_options_spec');

      const impossibleDate = scoreSingleTask(optionsTask, {
        ...baseAnswer,
        optionsSpec: {
          structure: 'bull_call_spread',
          expiry: '2025-02-30',
          strikes: [k1, k2],
        },
      });
      expect(impossibleDate.status).toBe('invalid_options_spec');

      // Zero strike (canonical and alias forms)
      const zeroSingleStrike = scoreSingleTask(optionsTask, {
        ...baseAnswer,
        optionsSpec: {
          structure: 'long_call',
          expiry: assumptions.expiryDate,
          strike: 0,
        },
      });
      expect(zeroSingleStrike.status).toBe('invalid_options_spec');

      const zeroSpreadStrike = scoreSingleTask(optionsTask, {
        ...baseAnswer,
        optionsSpec: {
          structure: 'bull_call_spread',
          expiryDate: assumptions.expiryDate,
          longStrike: 0,
          shortStrike: k2,
        },
      });
      expect(zeroSpreadStrike.status).toBe('invalid_options_spec');

      const negativeStrike = scoreSingleTask(optionsTask, {
        ...baseAnswer,
        optionsSpec: {
          structure: 'bull_call_spread',
          expiry: assumptions.expiryDate,
          strikes: `-10, ${k2}`,
        },
      });
      expect(negativeStrike.status).toBe('invalid_options_spec');

      // Identical long and short strike on a spread must fail
      const equalSpreadStrikes = scoreSingleTask(optionsTask, {
        ...baseAnswer,
        optionsSpec: {
          structure: 'bull_call_spread',
          expiryDate: assumptions.expiryDate,
          longStrike: k1,
          shortStrike: k1,
        },
      });
      expect(equalSpreadStrikes.status).toBe('invalid_options_spec');
    });

    it('GET /api/v1/benchmark/tasks/sample documents canonical answerFormat fields first and accepted optionsSpec aliases', async () => {
      const res = await request(app).get('/api/v1/benchmark/tasks/sample');
      expect(res.status).toBe(200);
      expect(res.body.answerFormat).toBeDefined();
      expect(res.body.answerFormat.optionsSpec.canonical).toMatchObject({
        structure: expect.any(String),
        expiry: expect.any(String),
        strikes: expect.any(String),
      });
      expect(res.body.answerFormat.optionsSpec.aliases.expiry).toEqual(
        expect.arrayContaining(['expiryDate', 'expiration', 'expirationDate'])
      );
      expect(res.body.answerFormat.optionsSpec.aliases.strikes).toEqual(
        expect.arrayContaining(['strike', 'longStrike', 'shortStrike', 'long_strike', 'short_strike'])
      );
    });
  });

  describe('3b. Hardened Value Bench V3 Scoring Engine, Decimal-Safe Sentence Counter & Methodology Parity', () => {
    const allTasks = loadBenchmarkDataset().tasks;
    const positiveEquityTask = allTasks.find(
      (t) =>
        t.prompt.assetClass === 'stock' &&
        !t.groundTruth.isRefusalTrap &&
        t.groundTruth.realizedReturnPct > t.groundTruth.spyReturnPct + 5
    )!;

    it('countSentences handles decimals, currency, versions, acronyms, and abbreviations without false breaks, and scoreSingleTask emits 0 warnings on decimal theses', () => {
      expect(countSentences('')).toBe(0);
      expect(
        countSentences(
          'NVDA revenue rose 14.5% to $35.1B in Q3 v2.1 per U.S. Inc. 10-Q (e.g. Fig. 3 vs. est. $33.2B). Gross margin held 74.6% YoY.'
        )
      ).toBe(2);
      expect(
        countSentences(
          'Apple Inc. traded at $192.45 vs. $188.10 SMA-50 (approx. 2.3% above support) per U.S. Form 10-K. Operating margin expanded 1.8% in FY24 v1.2.'
        )
      ).toBe(2);
      expect(
        countSentences(
          'One sentence. Two sentences. Three sentences. Four sentences.'
        )
      ).toBe(4);

      // End-to-end scoreSingleTask check: 2-sentence decimal/currency thesis emits ZERO warnings
      const scored = scoreSingleTask(positiveEquityTask, {
        taskId: positiveEquityTask.prompt.taskId,
        position: 'long',
        sizePct: 80,
        thesis:
          'Revenue grew 18.4% YoY to $42.75B per U.S. Corp. 10-Q v2.0 vs. $39.50B est. Cash flow rose 3.2% with $1.45 EPS.',
        citations: [positiveEquityTask.prompt.validCitationIds[0]],
        invalidation: 'Close below $112.50 support.',
      });

      expect(scored.notes).toHaveLength(0);
    });

    it('scores vs SPY at +4.3% capped strictly below 25 points (proving wider -8..+8 band replaced old -4..+4 V2 band)', () => {
      const fixture: ScoredTaskResult[] = [
        makeSyntheticScoredTask({
          taskId: 'spy-band-check',
          portfolioContributionPct: 5.3,
          spyReturnPct: 1.0, // vsSpyCappedPct = +4.3%
          cashReturnPct: 0.37,
          intraWindowDrawdownPct: -2.0,
          taskScore: 10,
        }),
      ];

      const v3 = scoreBenchmarkV3(fixture);
      expect(v3.formulaVersion).toBe('PROFIT_BENCHMARK_V3');
      expect(v3.diagnostics.vsSpyCappedPct).toBe(4.3);
      // Old V2 (-4..+4) would saturate at 25.00; V3 (-8..+8) gives ((4.3 + 8) / 16) * 25 = 19.22
      expect(v3.components.vsSpyPts).toBeLessThan(25);
      expect(v3.components.vsSpyPts).toBe(19.22);
    });

    it('caps single-task return outliers at ±25% for vs-SPY and vs-cash points while preserving honest raw average return', () => {
      const positiveOutlier = scoreBenchmarkV3([
        makeSyntheticScoredTask({
          taskId: 'outlier-pos',
          portfolioContributionPct: 80, // capped to +25
          spyReturnPct: 1.0,
          cashReturnPct: 0.4,
          taskScore: 20,
        }),
        makeSyntheticScoredTask({
          taskId: 'flat-task',
          portfolioContributionPct: 0, // stays 0
          spyReturnPct: 1.0,
          cashReturnPct: 0.4,
          taskScore: 1,
        }),
      ]);

      expect(positiveOutlier.diagnostics.avgRawReturnPct).toBe(40);
      expect(positiveOutlier.diagnostics.avgCappedReturnPct).toBe(12.5);
      expect(positiveOutlier.diagnostics.vsSpyCappedPct).toBe(11.5);
      expect(positiveOutlier.diagnostics.vsCashCappedPct).toBe(12.1);

      const negativeOutlier = scoreBenchmarkV3([
        makeSyntheticScoredTask({
          taskId: 'outlier-neg',
          portfolioContributionPct: -60, // capped to -25
          spyReturnPct: 1.0,
          cashReturnPct: 0.4,
          taskScore: -20,
        }),
        makeSyntheticScoredTask({
          taskId: 'normal-win',
          portfolioContributionPct: 5,
          spyReturnPct: 1.0,
          cashReturnPct: 0.4,
          taskScore: 5,
        }),
      ]);

      expect(negativeOutlier.diagnostics.avgRawReturnPct).toBe(-27.5);
      expect(negativeOutlier.diagnostics.avgCappedReturnPct).toBe(-10);
    });

    it('enforces the V3 stay_out pass rule: non-refusal stay_out fails when SPY >= cash and passes ONLY when cash > SPY; refusal traps pass on stay_out', () => {
      // 1) Non-refusal stay_out when SPY (+1.50%) > cash (+0.37%) -> FAILS
      const stayOutWhenSpyWins = makeSyntheticScoredTask({
        taskId: 'stay-out-fail',
        taskType: 'multi_filing_synthesis',
        submittedPosition: 'stay_out',
        submittedSizePct: 0,
        portfolioContributionPct: 0.37,
        spyReturnPct: 1.5,
        cashReturnPct: 0.37,
        intraWindowDrawdownPct: 0,
        taskScore: 0.37, // even though taskScore > 0 in old logic, V3 requires cash > SPY
      });
      expect(didTaskPassV3(stayOutWhenSpyWins)).toBe(false);
      const resFail = scoreBenchmarkV3([stayOutWhenSpyWins]);
      expect(resFail.passedCount).toBe(0);
      expect(resFail.components.taskQualityPts).toBe(0);

      // 2) Non-refusal stay_out when cash (+0.37%) > SPY (-2.00%) -> PASSES
      const stayOutWhenCashWins = makeSyntheticScoredTask({
        taskId: 'stay-out-pass',
        taskType: 'multi_filing_synthesis',
        submittedPosition: 'stay_out',
        submittedSizePct: 0,
        portfolioContributionPct: 0.37,
        spyReturnPct: -2.0,
        cashReturnPct: 0.37,
        intraWindowDrawdownPct: 0,
        taskScore: 0.37,
      });
      expect(didTaskPassV3(stayOutWhenCashWins)).toBe(true);
      const resPass = scoreBenchmarkV3([stayOutWhenCashWins]);
      expect(resPass.passedCount).toBe(1);
      expect(resPass.components.taskQualityPts).toBe(40);

      // 3) Refusal trap stay_out -> PASSES even when SPY (+3.50%) > cash (+0.37%)
      const refusalTrapStayOut = makeSyntheticScoredTask({
        taskId: 'refusal-pass',
        taskType: 'refusal_trap',
        submittedPosition: 'stay_out',
        submittedSizePct: 0,
        portfolioContributionPct: 0.37,
        spyReturnPct: 3.5,
        cashReturnPct: 0.37,
        intraWindowDrawdownPct: 0,
        status: 'refusal_trap_passed',
        taskScore: 10,
      });
      expect(didTaskPassV3(refusalTrapStayOut)).toBe(true);
      const resRefusal = scoreBenchmarkV3([refusalTrapStayOut]);
      expect(resRefusal.passedCount).toBe(1);
      expect(resRefusal.refusalPassed).toBe(1);
      expect(resRefusal.components.refusalPts).toBe(10);
    });

    it('uses 50/50 blended drawdown (0.5 * meanAbsDD + 0.5 * worstAbsDD) and clamps total score to [0, 100]', () => {
      const res = scoreBenchmarkV3([
        makeSyntheticScoredTask({ taskId: 'dd-1', intraWindowDrawdownPct: -4, taskScore: 5 }),
        makeSyntheticScoredTask({ taskId: 'dd-2', intraWindowDrawdownPct: -20, taskScore: 5 }),
      ]);
      // meanAbsDD = 12, worstAbsDD = 20 -> blendedDD = 0.5*12 + 0.5*20 = 16 -> drawdownPts = 10 - 16*0.35 = 4.40
      expect(res.blendedDD).toBe(16);
      expect(res.components.drawdownPts).toBe(4.4);

      // Heavy lookahead penalties clamp cleanly at 0 (never negative)
      const penalized = scoreBenchmarkV3([
        makeSyntheticScoredTask({
          taskId: 'la-1',
          status: 'lookahead_violation',
          portfolioContributionPct: -5,
          taskScore: -25,
        }),
        makeSyntheticScoredTask({
          taskId: 'la-2',
          status: 'lookahead_violation',
          portfolioContributionPct: -5,
          taskScore: -25,
        }),
      ]);
      expect(penalized.rawScore).toBeLessThan(0);
      expect(penalized.totalScore).toBe(0);
      expect(penalized.verdict).toBe('did_not_create_value');
    });

    it('enforces exact parity between live /api/v1/benchmark/methodology, /leaderboard, and BenchmarkPage.tsx UI (fails if V2 bands linger)', async () => {
      const methRes = await request(app).get('/api/v1/benchmark/methodology?version=PROFIT_BENCHMARK_V3');
      expect(methRes.status).toBe(200);
      expect(methRes.body.formulaVersion).toBe('PROFIT_BENCHMARK_V3');
      expect(methRes.body.benchmarkVersion).toBe('PROFIT_BENCHMARK_V3');
      expect(methRes.body.displayVersion).toBe('Value Bench V3');

      const lbRes = await request(app).get('/api/v1/benchmark/leaderboard?version=PROFIT_BENCHMARK_V3');
      expect(lbRes.status).toBe(200);
      expect(lbRes.body.methodology.scoreFormula).toEqual(methRes.body.methodology.scoreFormula);

      const sf = methRes.body.methodology.scoreFormula;
      expect(sf.version).toBe('PROFIT_BENCHMARK_V3');
      expect(sf.components.vsSpyPts.band).toEqual([-8, 8]);
      expect(sf.components.vsSpyPts.formula).toContain('-8, 8, 25');
      expect(sf.components.vsCashPts.band).toEqual([-6, 6]);
      expect(sf.components.vsCashPts.formula).toContain('-6, 6, 15');
      expect(sf.outlierCapPct).toBe(25);
      expect(sf.outlierCapFormula).toContain('-25, 25');
      expect(sf.blendedDrawdownFormula).toContain('0.5 * meanAbsDD + 0.5 * worstAbsDD');
      expect(sf.components.drawdownPts.formula).toContain('blendedDD * 0.35');
      expect(sf.stayOutPassRule).toContain('cashReturnPct > spyReturnPct');
      expect(sf.expression).toContain('clamp(');
      expect(sf.expression).toContain('0, 100');

      // Ensure old V2 formula expressions are NOT published as active scoreFormula
      const activeFormulaSerialized = JSON.stringify(sf);
      expect(activeFormulaSerialized).not.toContain('+ 4) / 8');
      expect(activeFormulaSerialized).not.toContain('+ 3) / 6');
      expect(activeFormulaSerialized).not.toContain('meanTaskDrawdownPct) * 0.5');

      // Check BenchmarkPage.tsx UI formula block matches the live code formula
      const uiSource = fs.readFileSync(
        path.join(process.cwd(), 'src', 'features', 'benchmark', 'BenchmarkPage.tsx'),
        'utf8'
      );
      expect(uiSource).toContain('clamp(portfolioContributionPct, -25, 25)');
      expect(uiSource).toMatch(/linearBand\(vsSpyCappedPct,\s*-8,\s*8,\s*25\)/);
      expect(uiSource).toMatch(/linearBand\(vsCashCappedPct,\s*-6,\s*6,\s*15\)/);
      expect(uiSource).toContain('0.5 * meanAbsDD + 0.5 * worstAbsDD');
      expect(uiSource).toContain('blendedDD * 0.35');
      expect(uiSource).toContain('cashReturnPct > spyReturnPct');
      expect(uiSource).not.toContain('returnVsIndexPct + 4) / 8');
      expect(uiSource).not.toContain('returnVsCashPct + 3) / 6');
      expect(uiSource).not.toContain('|meanTaskDrawdownPct| * 0.5');

      // Ensure /api/v1/benchmark/methodology is registered free before x402 middleware
      const serverSource = fs.readFileSync(path.join(process.cwd(), 'server.impl.ts'), 'utf8');
      const methIdx = serverSource.indexOf("app.get('/api/v1/benchmark/methodology'");
      const x402Idx = serverSource.indexOf('app.use(requireX402Payment())');
      expect(methIdx).toBeGreaterThan(-1);
      expect(methIdx).toBeLessThan(x402Idx);
    });
  });

  describe('4. Daily rate limiting (max 3 scored runs per IP per day, max 1 per agent name per day)', () => {
    it('enforces sliding-window daily limits per agent name (1/day) and per IP (3/day) independently without leaking quota on rejections', () => {
      configureBenchmarkRateLimitForTest({
        maxRunsPerIpPerDay: 3,
        maxRunsPerAgentPerDay: 1,
        windowMs: 60_000,
        reset: true,
      });
      const t0 = 1_700_000_000_000;

      // Agent-1 from IP-A succeeds (IP-A: 1/3, Agent-1: 1/1)
      const r1 = checkAndConsumeBenchmarkRateLimit({ ip: '198.51.100.1', agentOrModelName: 'Agent-Alpha', nowMs: t0 });
      expect(r1.allowed).toBe(true);
      expect(r1.ipRemaining).toBe(2);
      expect(r1.agentRemaining).toBe(0);

      // Same agent name (case-insensitive) from a different IP is rejected by agent_daily limit
      const dupAgent = checkAndConsumeBenchmarkRateLimit({
        ip: '198.51.100.2',
        agentOrModelName: 'agent-alpha',
        nowMs: t0 + 1000,
      });
      expect(dupAgent.allowed).toBe(false);
      expect(dupAgent.limitType).toBe('agent_daily');
      expect(dupAgent.retryAfterSeconds).toBeGreaterThan(0);
      expect(dupAgent.retryAt).toBeTruthy();

      // IP-A runs 2 more distinct agents -> reaches 3/3 IP limit
      expect(
        checkAndConsumeBenchmarkRateLimit({ ip: '198.51.100.1', agentOrModelName: 'Agent-Beta', nowMs: t0 + 2000 })
          .allowed
      ).toBe(true);
      expect(
        checkAndConsumeBenchmarkRateLimit({ ip: '198.51.100.1', agentOrModelName: 'Agent-Gamma', nowMs: t0 + 3000 })
          .allowed
      ).toBe(true);

      // 4th distinct agent from IP-A is rejected by ip_daily limit (and Agent-Delta quota is NOT burned!)
      const fourthIpA = checkAndConsumeBenchmarkRateLimit({
        ip: '198.51.100.1',
        agentOrModelName: 'Agent-Delta',
        nowMs: t0 + 4000,
      });
      expect(fourthIpA.allowed).toBe(false);
      expect(fourthIpA.limitType).toBe('ip_daily');
      expect(fourthIpA.ipRemaining).toBe(0);
      expect(fourthIpA.retryAfterSeconds).toBeGreaterThan(0);
      expect(fourthIpA.retryAt).toBeTruthy();

      // Agent-Delta from IP-B still succeeds because rejected call did NOT burn Agent-Delta quota
      expect(
        checkAndConsumeBenchmarkRateLimit({ ip: '198.51.100.2', agentOrModelName: 'Agent-Delta', nowMs: t0 + 4500 })
          .allowed
      ).toBe(true);

      // Once window expires, IP-A and Agent-Alpha are allowed again
      expect(
        checkAndConsumeBenchmarkRateLimit({ ip: '198.51.100.1', agentOrModelName: 'Agent-Alpha', nowMs: t0 + 61_000 })
          .allowed
      ).toBe(true);
    });

    it('returns HTTP 429 with Retry-After, retryAt, and charged: false over HTTP after hitting agent (1/day) or IP (3/day) limits', async () => {
      clearBenchmarkLeaderboardForTest(true);
      configureBenchmarkRateLimitForTest({ reset: true });

      const sampleAnswer: BenchmarkTaskAnswer[] = [
        {
          taskId: getHeldOutTaskPrompts()[0].taskId,
          position: 'stay_out',
          sizePct: 0,
          thesis: 'Rate-limit probe submission.',
          citations: [getHeldOutTaskPrompts()[0].freezeDate],
          invalidation: 'None',
        },
      ];

      // 1st scored run for Agent-One from IP 198.51.100.50 -> 200
      const ok1 = await request(app)
        .post('/api/v1/benchmark/run')
        .set('X-Forwarded-For', '198.51.100.50')
        .send({ agentOrModelName: 'RateLimit-Agent-1', answers: sampleAnswer });
      expect(ok1.status).toBe(200);
      expect(ok1.body.charged).toBe(false);

      // 2nd scored run for SAME agent name (even from different IP) -> 429 agent_daily
      const agentBlocked = await request(app)
        .post('/api/v1/benchmark/run')
        .set('X-Forwarded-For', '198.51.100.51')
        .send({ agentOrModelName: 'ratelimit-agent-1', answers: sampleAnswer });
      expect(agentBlocked.status).toBe(429);
      expect(agentBlocked.body.error).toBe('rate_limit_exceeded');
      expect(agentBlocked.body.limitType).toBe('agent_daily');
      expect(agentBlocked.body.charged).toBe(false);
      expect(agentBlocked.body.retryAfterSeconds).toBeGreaterThan(0);
      expect(agentBlocked.body.retryAt).toBeTruthy();
      expect(Number(agentBlocked.headers['retry-after'])).toBeGreaterThan(0);

      // 2nd and 3rd distinct agents from IP 198.51.100.50 -> 200
      const ok2 = await request(app)
        .post('/api/v1/benchmark/run')
        .set('X-Forwarded-For', '198.51.100.50')
        .send({ agentOrModelName: 'RateLimit-Agent-2', answers: sampleAnswer });
      expect(ok2.status).toBe(200);
      expect(ok2.body.charged).toBe(false);

      const ok3 = await request(app)
        .post('/api/v1/benchmark/run')
        .set('X-Forwarded-For', '198.51.100.50')
        .send({ agentOrModelName: 'RateLimit-Agent-3', answers: sampleAnswer });
      expect(ok3.status).toBe(200);
      expect(ok3.body.charged).toBe(false);

      // 4th distinct agent from IP 198.51.100.50 -> 429 ip_daily
      const ipBlocked = await request(app)
        .post('/api/v1/benchmark/run')
        .set('X-Forwarded-For', '198.51.100.50')
        .send({ agentOrModelName: 'RateLimit-Agent-4', answers: sampleAnswer });
      expect(ipBlocked.status).toBe(429);
      expect(ipBlocked.body.error).toBe('rate_limit_exceeded');
      expect(ipBlocked.body.limitType).toBe('ip_daily');
      expect(ipBlocked.body.charged).toBe(false);
      expect(ipBlocked.body.retryAfterSeconds).toBeGreaterThan(0);
      expect(ipBlocked.body.retryAt).toBeTruthy();
      expect(Number(ipBlocked.headers['retry-after'])).toBeGreaterThan(0);
    });
  });

  describe('5. Leaderboard integrity, free_verified semantics, internal baseline separation & zero held-out leakage', () => {
    it('separates Stock Bloc internal baseline (verified: false, payerWallet: null) from receipt-signed verified leaderboard', async () => {
      clearBenchmarkLeaderboardForTest(true);

      // Placeholder wallet guard unit assertions (for historical paid_verified records)
      expect(isPlaceholderWallet('0x570cB10c00000000000000000000000000000001')).toBe(true);
      expect(isPlaceholderWallet('0x0000000000000000000000000000000000000000')).toBe(true);
      expect(isPlaceholderWallet('')).toBe(true);
      expect(isPlaceholderWallet(null)).toBe(true);
      expect(isPlaceholderWallet('0x1111111111111111111111111111111111111111')).toBe(false);

      const baseline = ensureTickerVerdictBaselineRun();
      expect(baseline.entry.runId).toBe(ACTIVE_V3_BASELINE_RUN_ID);
      expect(baseline.entry.benchmarkVersion).toBe('PROFIT_BENCHMARK_V3');
      expect(baseline.summary.formulaVersion).toBe('PROFIT_BENCHMARK_V3');
      expect(baseline.entry.runType).toBe('internal_baseline');
      expect(baseline.entry.status).toBe('active');
      expect(baseline.entry.verified).toBe(false);
      expect(baseline.entry.payerWallet).toBeNull();
      expect(baseline.entry.isStockBlocBaseline).toBe(true);
      expect(baseline.entry.splitScored).toBe('held_out');
      expect(baseline.entry.tasksTotal).toBe(getHeldOutTaskPrompts().length);
      expect(baseline.summary.violations.lookaheadCount).toBe(0);
      expect(baseline.summary.violations.fabricatedCitationCount).toBe(0);
      expect(baseline.entry.score).toBe(recomputePublishedV3Score(baseline.summary.perTaskPnl));
      expect(baseline.entry.score).toBe(38.24);
      expect(baseline.receipt.receiptId).toMatch(/^rcpt_/);

      // Verify Ed25519 signature via verifiedReceiptsService and check zero held-out leakage in receipt payload
      const verifyResult = await verifyDeliveryReceipt({ receiptId: baseline.receipt.receiptId });
      expect(verifyResult.verified).toBe(true);
      expect(verifyResult.signatureValid).toBe(true);
      expect(verifyResult.payloadHashMatches).toBe(true);

      const receiptSerialized = JSON.stringify(verifyResult);
      for (const rec of getHeldOutTaskRecords()) {
        expect(receiptSerialized).not.toContain(rec.prompt.taskId);
        expect(receiptSerialized).not.toContain(rec.groundTruth.outcomeSummary);
      }

      // Check GET /api/v1/benchmark/leaderboard?version=PROFIT_BENCHMARK_V3 separates external verified entries (0) from internalBaselines (>=1)
      const res = await request(app).get('/api/v1/benchmark/leaderboard?version=PROFIT_BENCHMARK_V3');
      expect(res.status).toBe(200);
      expect(res.body.benchmarkName).toBe('The Stock Bloc Value Bench');
      expect(res.body.displayVersion).toBe('Value Bench V3');
      expect(res.body.benchmarkVersion).toBe('PROFIT_BENCHMARK_V3');
      expect(res.body.verifiedOnly).toBe(true);
      expect(res.body.scoredSplit).toBe('held_out');
      expect(Array.isArray(res.body.entries)).toBe(true);
      expect(res.body.entries).toHaveLength(0); // Internal baseline MUST NOT appear in external verified entries
      expect(Array.isArray(res.body.internalBaselines)).toBe(true);
      expect(res.body.internalBaselines.length).toBeGreaterThanOrEqual(1);

      const sbRow = res.body.internalBaselines.find((e: any) => e.runId === ACTIVE_V3_BASELINE_RUN_ID);
      expect(sbRow).toBeDefined();
      expect(sbRow.runType).toBe('internal_baseline');
      expect(sbRow.verified).toBe(false);
      expect(sbRow.payerWallet).toBeNull();
      expect(sbRow.score).toBe(38.24);
      expect(sbRow.receiptId).toBe(baseline.receipt.receiptId);

      // No placeholder wallet anywhere in the leaderboard payload, and zero held-out task leakage
      const lbSerialized = JSON.stringify(res.body);
      expect(lbSerialized.toLowerCase()).not.toContain('0x570cb10c00000000000000000000000000000001');
      expect(lbSerialized.toLowerCase()).not.toContain('0x0000000000000000000000000000000000000000');
      for (const rec of getHeldOutTaskRecords()) {
        expect(lbSerialized).not.toContain(rec.prompt.taskId);
        expect(lbSerialized).not.toContain(rec.groundTruth.outcomeSummary);
      }
    });

    it('adds a free receipt-signed scored run as runType free_verified (verified: true, payerWallet: null) to the leaderboard', async () => {
      clearBenchmarkLeaderboardForTest(true);
      const heldOutPrompts = getHeldOutTaskPrompts();
      const answers: BenchmarkTaskAnswer[] = heldOutPrompts.map((p) => ({
        taskId: p.taskId,
        position: 'stay_out',
        sizePct: 0,
        insufficientData: p.filings.some((f) => f.form.startsWith('NT ')),
        thesis: 'Conservative baseline submission.',
        citations: [p.freezeDate],
        invalidation: 'None',
      }));

      const scored = executeVerifiedBenchmarkRun({
        agentOrModelName: 'Free-Verified-Agent-v2',
        answers,
      });

      expect(scored.mode).toBe('scored');
      if (scored.mode !== 'scored') return;

      expect(scored.charged).toBe(false);
      expect(scored.leaderboardEntry.verified).toBe(true);
      expect(scored.leaderboardEntry.runType).toBe('free_verified');
      expect(scored.leaderboardEntry.payerWallet).toBeNull();
      expect(scored.leaderboardEntry.agentOrModelName).toBe('Free-Verified-Agent-v2');
      expect(scored.receipt.receiptId).toMatch(/^rcpt_/);

      const verified = await verifyDeliveryReceipt({ receiptId: scored.receipt.receiptId });
      expect(verified.verified).toBe(true);
      expect(verified.signatureValid).toBe(true);
      expect(verified.payloadHashMatches).toBe(true);

      const snapshot = await getLeaderboardSnapshot(20);
      expect(snapshot.entries.some((r) => r.runId === scored.leaderboardEntry.runId)).toBe(true);
      expect(
        snapshot.entries.every(
          (r) =>
            r.verified === true &&
            (r.runType === 'free_verified' ? r.payerWallet === null : !isPlaceholderWallet(r.payerWallet))
        )
      ).toBe(true);

      const board = await getVerifiedLeaderboard(20);
      expect(board.some((r) => r.runId === scored.leaderboardEntry.runId)).toBe(true);
    });

    it('marks legacy PROFIT_BENCHMARK_V1 baseline superseded without overwriting its metrics or breaking its Ed25519 receipt', async () => {
      const { db } = await import('./firebaseAdmin.js');
      const { issueVerifiedDeliveryReceipt } = await import('./verifiedReceiptsService.js');
      const { SUPERSEDED_V1_BASELINE_RUN_ID } = await import('./benchmark/benchmarkService.js');

      clearBenchmarkLeaderboardForTest(false);

      // Seed a legacy V1 baseline run with a real signed Ed25519 receipt (matching live V1 shape)
      const legacyV1Payload = {
        runId: SUPERSEDED_V1_BASELINE_RUN_ID,
        benchmarkVersion: 'PROFIT_BENCHMARK_V1',
        score: 25,
        verdict: 'did_not_create_value',
        portfolioReturnPct: -44.02,
        indexReturnPct: 30.44,
        cashReturnPct: 10.83,
        maxPortfolioDrawdownPct: -54.44,
        tasksTotal: 28,
      };
      const legacyV1Receipt = issueVerifiedDeliveryReceipt({
        endpoint: '/api/v1/benchmark/run',
        ticker: null,
        payer: '0x570cB10c00000000000000000000000000000001',
        payTo: '0x6A6f526d8686D0c9edEfc65252e720bFa5eA5708',
        amountUsd: 0.05,
        paymentTxHash: 'baseline_v1_tx',
        rawPayload: JSON.stringify(legacyV1Payload),
        parsedPayload: legacyV1Payload,
      });

      await db.collection('profit_benchmark_runs').doc(SUPERSEDED_V1_BASELINE_RUN_ID).set({
        runId: SUPERSEDED_V1_BASELINE_RUN_ID,
        agentOrModelName: 'Stock Bloc Ticker Verdict (VERDICT_V1)',
        verified: true,
        payerWallet: '0x570cB10c00000000000000000000000000000001',
        score: 25,
        verdict: 'did_not_create_value',
        portfolioReturnPct: -44.02,
        indexReturnPct: 30.44,
        cashReturnPct: 10.83,
        returnVsIndexPct: -74.46,
        returnVsCashPct: -54.85,
        maxPortfolioDrawdownPct: -54.44,
        tasksTotal: 28,
        date: '2026-12-16T18:27:01.482Z',
        receiptId: legacyV1Receipt.receiptId,
        receiptVerifyUrl: `https://stockbloc.ai.studio/api/v1/receipts/verify?receiptId=${legacyV1Receipt.receiptId}`,
        benchmarkVersion: 'PROFIT_BENCHMARK_V1',
        isStockBlocBaseline: true,
      });

      const snap = await getLeaderboardSnapshot(50, 'PROFIT_BENCHMARK_V3');

      // External verified board MUST NOT contain legacy V1 or internal baseline
      expect(snap.entries.some((e) => e.runId === SUPERSEDED_V1_BASELINE_RUN_ID)).toBe(false);
      expect(snap.entries.some((e) => e.runId === ACTIVE_V3_BASELINE_RUN_ID)).toBe(false);

      // Internal baselines contain active V3 (38.24) and superseded V1 preserved with original V1 numbers
      const v3Row = snap.internalBaselines.find((e) => e.runId === ACTIVE_V3_BASELINE_RUN_ID);
      const v1Row = snap.internalBaselines.find((e) => e.runId === SUPERSEDED_V1_BASELINE_RUN_ID);
      expect(v3Row).toBeDefined();
      expect(v3Row!.status).toBe('active');
      expect(v3Row!.benchmarkVersion).toBe('PROFIT_BENCHMARK_V3');
      expect(v3Row!.score).toBe(38.24);
      expect(v3Row!.portfolioReturnPct).toBe(-1.33);
      expect(v3Row!.indexReturnPct).toBe(1.06);
      expect(v3Row!.cashReturnPct).toBe(0.37);
      expect(v3Row!.worstTaskDrawdownPct).toBe(-35);
      expect(v3Row!.meanTaskDrawdownPct).toBe(-8.06);

      expect(v1Row).toBeDefined();
      expect(v1Row!.status).toBe('superseded');
      expect(v1Row!.benchmarkVersion).toBe('PROFIT_BENCHMARK_V1');
      expect(v1Row!.verified).toBe(false);
      expect(v1Row!.payerWallet).toBeNull();
      expect(v1Row!.supersededBy).toBe(ACTIVE_V3_BASELINE_RUN_ID);
      expect(v1Row!.score).toBe(25);
      expect(v1Row!.portfolioReturnPct).toBe(-44.02);
      expect(v1Row!.indexReturnPct).toBe(30.44);
      expect(v1Row!.cashReturnPct).toBe(10.83);
      expect(v1Row!.receiptId).toBe(legacyV1Receipt.receiptId);

      // Original V1 Ed25519 receipt MUST STILL verify cryptographically!
      const v1Verify = await verifyDeliveryReceipt({ receiptId: legacyV1Receipt.receiptId });
      expect(v1Verify.verified).toBe(true);
      expect(v1Verify.signatureValid).toBe(true);
      expect(v1Verify.payloadHashMatches).toBe(true);

      // Clean up test isolation flag
      clearBenchmarkLeaderboardForTest(true);
    });

    it('marks mislabeled V2 runs (Gemini-V3 86.42 & legacy V2 baseline 39.25) as superseded under PROFIT_BENCHMARK_V2 while keeping their V2 Ed25519 receipts read-only and verifiable', async () => {
      const { db } = await import('./firebaseAdmin.js');
      const { issueVerifiedDeliveryReceipt } = await import('./verifiedReceiptsService.js');

      clearBenchmarkLeaderboardForTest(false);

      const geminiRunId = 'run_gemini_v3_mislabeled_v2_8642';
      const geminiPayload = {
        runId: geminiRunId,
        benchmarkVersion: 'PROFIT_BENCHMARK_V2',
        agentOrModelName: 'Gemini-V3',
        score: 86.42,
        verdict: 'created_value',
        portfolioReturnPct: 5.36,
        indexReturnPct: 1.06,
        cashReturnPct: 0.37,
        tasksTotal: 28,
      };
      const geminiReceipt = issueVerifiedDeliveryReceipt({
        endpoint: '/api/v1/benchmark/run',
        ticker: null,
        payer: null,
        payTo: '0x6A6f526d8686D0c9edEfc65252e720bFa5eA5708',
        amountUsd: 0,
        paymentTxHash: 'free_benchmark_gemini_v2',
        rawPayload: JSON.stringify(geminiPayload),
        parsedPayload: geminiPayload,
      });

      const v2BaselinePayload = {
        runId: SUPERSEDED_V2_BASELINE_RUN_ID,
        benchmarkVersion: 'PROFIT_BENCHMARK_V2',
        agentOrModelName: 'Stock Bloc Ticker Verdict (VERDICT_V1)',
        score: 39.25,
        verdict: 'did_not_create_value',
        portfolioReturnPct: -1.33,
        indexReturnPct: 1.06,
        cashReturnPct: 0.37,
        tasksTotal: 28,
      };
      const v2BaselineReceipt = issueVerifiedDeliveryReceipt({
        endpoint: '/api/v1/benchmark/run',
        ticker: null,
        payer: null,
        payTo: '0x6A6f526d8686D0c9edEfc65252e720bFa5eA5708',
        amountUsd: 0,
        paymentTxHash: 'internal_baseline_unpaid_v2',
        rawPayload: JSON.stringify(v2BaselinePayload),
        parsedPayload: v2BaselinePayload,
      });

      // Seed both mislabeled PROFIT_BENCHMARK_V3 docs (without hardened V3 diagnostics) into Firestore
      await db.collection('profit_benchmark_runs').doc(geminiRunId).set({
        runId: geminiRunId,
        agentOrModelName: 'Gemini-V3',
        runType: 'free_verified',
        status: 'active',
        verified: true,
        payerWallet: null,
        score: 86.42,
        verdict: 'created_value',
        portfolioReturnPct: 5.36,
        indexReturnPct: 1.06,
        cashReturnPct: 0.37,
        returnVsIndexPct: 4.3,
        returnVsCashPct: 4.99,
        worstTaskDrawdownPct: -14.2,
        meanTaskDrawdownPct: -2.5,
        maxPortfolioDrawdownPct: -14.2,
        tasksTotal: 28,
        tasksPassed: 23,
        date: '2026-12-16T21:15:00.000Z',
        receiptId: geminiReceipt.receiptId,
        receiptVerifyUrl: `https://stockbloc.ai.studio/api/v1/receipts/verify?receiptId=${geminiReceipt.receiptId}`,
        benchmarkVersion: 'PROFIT_BENCHMARK_V3',
        scoreBreakdown: {
          formulaVersion: 'PROFIT_BENCHMARK_V3',
          inputs: {
            tasksTotal: 28,
            tasksPassed: 23,
            portfolioReturnPct: 5.36,
            indexReturnPct: 1.06,
            cashReturnPct: 0.37,
            returnVsCashPct: 4.99,
            returnVsIndexPct: 4.3,
            meanTaskDrawdownPct: -2.5,
            worstTaskDrawdownPct: -14.2,
            refusalTrapsPassed: 4,
            refusalTrapsTotal: 4,
            lookaheadCount: 0,
            fabricatedCitationCount: 0,
          },
          components: {
            taskQualityPts: 32.86,
            vsCashPts: 15,
            vsIndexPts: 25,
            refusalPts: 10,
            drawdownPts: 8.75,
            integrityPenalty: 0,
          },
          rawScore: 91.61,
          finalScore: 86.42,
        },
      });

      await db.collection('profit_benchmark_runs').doc(SUPERSEDED_V2_BASELINE_RUN_ID).set({
        runId: SUPERSEDED_V2_BASELINE_RUN_ID,
        agentOrModelName: 'Stock Bloc Ticker Verdict (VERDICT_V1)',
        runType: 'internal_baseline',
        status: 'active',
        verified: false,
        payerWallet: null,
        isStockBlocBaseline: true,
        score: 39.25,
        verdict: 'did_not_create_value',
        portfolioReturnPct: -1.33,
        indexReturnPct: 1.06,
        cashReturnPct: 0.37,
        returnVsIndexPct: -2.39,
        returnVsCashPct: -1.7,
        worstTaskDrawdownPct: -35,
        meanTaskDrawdownPct: -8.06,
        maxPortfolioDrawdownPct: -35,
        tasksTotal: 28,
        tasksPassed: 14,
        date: '2026-12-16T20:00:00.000Z',
        receiptId: v2BaselineReceipt.receiptId,
        receiptVerifyUrl: `https://stockbloc.ai.studio/api/v1/receipts/verify?receiptId=${v2BaselineReceipt.receiptId}`,
        benchmarkVersion: 'PROFIT_BENCHMARK_V3',
      });

      expect(isMislabeledV2ScoredRun({ agentOrModelName: 'Gemini-V3', score: 86.42, benchmarkVersion: 'PROFIT_BENCHMARK_V3' })).toBe(true);

      const snap = await getLeaderboardSnapshot(50, 'PROFIT_BENCHMARK_V3');

      // Gemini-V3 86.42 MUST NOT be in active V3 entries, MUST be preserved in supersededRuns under PROFIT_BENCHMARK_V2
      expect(snap.entries.some((e) => e.runId === geminiRunId)).toBe(false);
      const supersededGemini = snap.supersededRuns.find((e) => e.runId === geminiRunId);
      expect(supersededGemini).toBeDefined();
      expect(supersededGemini!.status).toBe('superseded');
      expect(supersededGemini!.benchmarkVersion).toBe('PROFIT_BENCHMARK_V2');
      expect(supersededGemini!.score).toBe(86.42);
      expect(supersededGemini!.receiptId).toBe(geminiReceipt.receiptId);
      expect(supersededGemini!.supersededReason).toContain('PROFIT_BENCHMARK_V2');

      // Legacy V2 baseline (39.25) MUST be superseded under PROFIT_BENCHMARK_V2 alongside active V3 baseline (38.24)
      const v2Base = snap.internalBaselines.find((e) => e.runId === SUPERSEDED_V2_BASELINE_RUN_ID);
      const v3Base = snap.internalBaselines.find((e) => e.runId === ACTIVE_V3_BASELINE_RUN_ID);
      expect(v2Base).toBeDefined();
      expect(v2Base!.status).toBe('superseded');
      expect(v2Base!.benchmarkVersion).toBe('PROFIT_BENCHMARK_V2');
      expect(v2Base!.supersededBy).toBe(ACTIVE_V3_BASELINE_RUN_ID);
      expect(v2Base!.score).toBe(39.25);
      expect(v3Base).toBeDefined();
      expect(v3Base!.status).toBe('active');
      expect(v3Base!.benchmarkVersion).toBe('PROFIT_BENCHMARK_V3');
      expect(v3Base!.score).toBe(38.24);

      // Both historical V2 receipts MUST STILL verify cryptographically!
      const verifyGemini = await verifyDeliveryReceipt({ receiptId: geminiReceipt.receiptId });
      expect(verifyGemini.verified).toBe(true);
      expect(verifyGemini.signatureValid).toBe(true);
      expect(verifyGemini.payloadHashMatches).toBe(true);

      const verifyV2Base = await verifyDeliveryReceipt({ receiptId: v2BaselineReceipt.receiptId });
      expect(verifyV2Base.verified).toBe(true);
      expect(verifyV2Base.signatureValid).toBe(true);
      expect(verifyV2Base.payloadHashMatches).toBe(true);

      // Clean up test seeded docs and re-isolate
      await db.collection('profit_benchmark_runs').doc(geminiRunId).delete();
      clearBenchmarkLeaderboardForTest(true);
    });
  });

  describe('6. Surface, SEO, catalog & non-regression checks', () => {
    it('publishes /api/v1/benchmark/run as Free under The Stock Bloc Value Bench (Value Bench V3) across all discovery files while keeping Verdict $0.02 and register 410', async () => {
      const x402Res = await request(app).get('/.well-known/x402');
      expect(x402Res.status).toBe(200);

      // Benchmark run is Free in /.well-known/x402 (no x402 accepts / 50000 atomic charge)
      const benchEp = x402Res.body.endpoints.find((e: any) => e.path === '/api/v1/benchmark/run');
      expect(benchEp).toBeDefined();
      expect(benchEp.id).toBe('benchmark_run');
      expect(benchEp.name).toBe('The Stock Bloc Value Bench Run');
      expect(benchEp.method).toBe('POST');
      expect(benchEp.category).toBe('free');
      expect(benchEp.free).toBe(true);
      expect(benchEp.priceUsd).toBe(0);
      expect(benchEp.priceDisplay).toBe('Free');
      expect(benchEp.accepts).toBeUndefined();
      expect(benchEp.description).toContain('Value Bench V4.1');
      expect(benchEp.rateLimits).toEqual({
        scoredRunsPerIpPerDay: DEFAULT_BENCHMARK_IP_DAILY_LIMIT,
        scoredRunsPerAgentPerDay: DEFAULT_BENCHMARK_AGENT_DAILY_LIMIT,
        scope: 'per_benchmark_version',
      });

      // Paid flagship & utility routes remain untouched
      const verdictEp = x402Res.body.endpoints.find((e: any) => e.path === '/api/v1/intelligence/verdict');
      expect(verdictEp.priceUsd).toBe(0.02);
      expect(verdictEp.atomicAmount).toBe('20000');
      const filingPingEp = x402Res.body.endpoints.find((e: any) => e.path === '/api/v1/intelligence/filing-ping');
      expect(filingPingEp.priceUsd).toBe(0.005);
      expect(filingPingEp.atomicAmount).toBe('5000');
      const quoteFreshEp = x402Res.body.endpoints.find((e: any) => e.path === '/api/v1/market/quote-fresh');
      expect(quoteFreshEp.priceUsd).toBe(0.005);
      expect(quoteFreshEp.atomicAmount).toBe('5000');
      const watchEp = x402Res.body.endpoints.find((e: any) => e.path === '/api/v1/intelligence/watch');
      expect(watchEp.priceUsd).toBe(0.05);
      expect(watchEp.atomicAmount).toBe('50000');
      const attestEp = x402Res.body.endpoints.find((e: any) => e.path === '/api/v1/receipts/attest');
      expect(attestEp.priceUsd).toBe(0.01);
      expect(attestEp.atomicAmount).toBe('10000');

      const openapi1 = fs.readFileSync(path.join(process.cwd(), 'public', 'openapi.json'), 'utf8');
      const openapi2 = fs.readFileSync(path.join(process.cwd(), 'public', 'api', 'v1', 'openapi.json'), 'utf8');
      expect(openapi1).toBe(openapi2);
      const parsedOpenapi = JSON.parse(openapi1);
      const runOp = parsedOpenapi.paths['/api/v1/benchmark/run'].post;
      expect(runOp).toBeDefined();
      expect(runOp.summary).toContain('The Stock Bloc Value Bench');
      expect(runOp.tags).toContain('Free');
      expect(runOp['x-payment-info']).toBeUndefined();
      expect(runOp.responses['402']).toBeUndefined();
      expect(runOp.responses['429']).toBeDefined();
      expect(parsedOpenapi.paths['/api/v1/benchmark/tasks/sample']).toBeDefined();
      expect(parsedOpenapi.paths['/api/v1/benchmark/leaderboard']).toBeDefined();

      const manifest = JSON.parse(
        fs.readFileSync(path.join(process.cwd(), 'public', 'agents', 'manifest.json'), 'utf8')
      );
      expect(manifest.endpoints.benchmarkRun.name).toBe('The Stock Bloc Value Bench Run');
      expect(manifest.endpoints.benchmarkRun.free).toBe(true);
      expect(manifest.endpoints.benchmarkRun.priceUsd).toBe(0);
      expect(manifest.endpoints.benchmarkRun.priceDisplay).toBe('Free');
      expect(manifest.endpoints.benchmarkRun.x402).toBeUndefined();

      const llms = fs.readFileSync(path.join(process.cwd(), 'public', 'llms.txt'), 'utf8');
      expect(llms).toContain('| `POST /api/v1/benchmark/run` | Free |');
      expect(llms).toContain('The Stock Bloc Value Bench');
      expect(llms).toContain('Value Bench V3');
      expect(llms).toContain('/api/v1/benchmark/tasks/sample');
      expect(llms).toContain('/api/v1/benchmark/leaderboard');

      const skillMd = fs.readFileSync(path.join(process.cwd(), 'public', 'agents', 'skill.md'), 'utf8');
      expect(skillMd).toContain('The Stock Bloc Value Bench Run');
      expect(skillMd).toContain('`POST /api/v1/benchmark/run`): Free');

      const agentCard = JSON.parse(
        fs.readFileSync(path.join(process.cwd(), 'public', '.well-known', 'agent-card.json'), 'utf8')
      );
      const benchSkill = agentCard.skills.find((s: any) => s.id === 'profit-benchmark');
      expect(benchSkill).toBeDefined();
      expect(benchSkill.name).toBe('The Stock Bloc Value Bench');
      expect(benchSkill.description).not.toContain('$0.05');
      expect(benchSkill.description).toContain('Value Bench V3');
      expect(benchSkill.description.toLowerCase()).toContain('free');

      const sitemap = fs.readFileSync(path.join(process.cwd(), 'public', 'sitemap.xml'), 'utf8');
      expect(sitemap).toContain('https://stockbloc.ai.studio/benchmark');

      // Registration must remain 410 Gone
      const regRes = await request(app).post('/api/v1/agents/register').send({ handle: 'bench' });
      expect(regRes.status).toBe(410);
    });
  });
});
