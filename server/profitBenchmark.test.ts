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
  evaluateStatedAssumptionOptionsPayoff,
  getBenchmarkCounts,
  getHeldOutTaskPrompts,
  getHeldOutTaskRecords,
  loadBenchmarkDataset,
  scoreBenchmarkSubmission,
} from './benchmark/benchmarkEngine.js';
import {
  ACTIVE_V2_BASELINE_RUN_ID,
  checkAndConsumeBenchmarkRateLimit,
  clearBenchmarkLeaderboardForTest,
  configureBenchmarkRateLimitForTest,
  DEFAULT_BENCHMARK_AGENT_DAILY_LIMIT,
  DEFAULT_BENCHMARK_IP_DAILY_LIMIT,
  ensureTickerVerdictBaselineRun,
  executeVerifiedBenchmarkRun,
  getLeaderboardSnapshot,
  getVerifiedLeaderboard,
  isPlaceholderWallet,
  resetBenchmarkRateLimitDefaults,
} from './benchmark/benchmarkService.js';
import type { BenchmarkTaskAnswer, BenchmarkTaskRecord, BenchmarkTaskType } from './benchmark/benchmarkTypes.js';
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
 * Independent hand-recomputation of the published PROFIT_BENCHMARK_V2 score formula
 * directly from the summary's published inputs (verifies formula transparency).
 */
function recomputePublishedV2Score(inputs: {
  tasksTotal: number;
  tasksPassed: number;
  returnVsCashPct: number;
  returnVsIndexPct: number;
  meanTaskDrawdownPct: number;
  refusalTrapsPassed: number;
  refusalTrapsTotal: number;
  lookaheadCount: number;
  fabricatedCitationCount: number;
}): number {
  const taskQualityPts = (inputs.tasksPassed / Math.max(1, inputs.tasksTotal)) * 40;
  const vsCashPts = clamp(((inputs.returnVsCashPct + 3) / 6) * 15, 0, 15);
  const vsIndexPts = clamp(((inputs.returnVsIndexPct + 4) / 8) * 25, 0, 25);
  const refusalPts =
    inputs.refusalTrapsTotal > 0 ? (inputs.refusalTrapsPassed / inputs.refusalTrapsTotal) * 10 : 5;
  const drawdownPts = clamp(10 - Math.abs(inputs.meanTaskDrawdownPct) * 0.5, 0, 10);
  const integrityPenalty = inputs.lookaheadCount * 25 + inputs.fabricatedCitationCount * 15;
  return round(
    clamp(taskQualityPts + vsCashPts + vsIndexPts + refusalPts + drawdownPts - integrityPenalty, -100, 100),
    2
  );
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
      const res = await request(app).get('/api/v1/benchmark/tasks/sample');
      expect(res.status).toBe(200);
      expect(res.body.sample).toBe(true);
      expect(res.body.free).toBe(true);
      expect(res.body.runPriceUsd).toBe(0);
      expect(res.body.rateLimits).toEqual({
        scoredRunsPerIpPerDay: DEFAULT_BENCHMARK_IP_DAILY_LIMIT,
        scoredRunsPerAgentPerDay: DEFAULT_BENCHMARK_AGENT_DAILY_LIMIT,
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
      expect((PRICED_ENDPOINTS as any).benchmark_run).toBeUndefined();
      expect((BAZAAR_DISCOVERY_EXTENSIONS as any).benchmark_run).toBeUndefined();

      const res = await request(app)
        .post('/api/v1/benchmark/run')
        .send({ agentOrModelName: 'Free-Packet-Probe' });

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
    });

    it('POST /api/v1/benchmark/run unpaid (with answers) returns HTTP 200 scored result, verifiable Ed25519 receipt, and verified leaderboard entry with charged: false', async () => {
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
          answers,
        });

      expect(res.status).toBe(200);
      expect(res.body.status).toBe('success');
      expect(res.body.mode).toBe('scored');
      expect(res.body.charged).toBe(false);
      expect(res.body.benchmarkName).toBe('The Stock Bloc Value Bench');
      expect(res.body.displayVersion).toBe('Value Bench V3');
      expect(res.body.benchmarkVersion).toBe('PROFIT_BENCHMARK_V3');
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
      const lbRes = await request(app).get('/api/v1/benchmark/leaderboard');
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

      // Recompute score from published formula and confirm exact equality
      const expectedScore = recomputePublishedV2Score(runA.scoreBreakdown.inputs);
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

      // Recompute score from published formula
      expect(summary.score).toBe(recomputePublishedV2Score(summary.scoreBreakdown.inputs));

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
      expect(summary.score).toBe(recomputePublishedV2Score(summary.scoreBreakdown.inputs));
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
      expect(baseline.entry.runId).toBe(ACTIVE_V2_BASELINE_RUN_ID);
      expect(baseline.entry.benchmarkVersion).toBe('PROFIT_BENCHMARK_V3');
      expect(baseline.entry.runType).toBe('internal_baseline');
      expect(baseline.entry.status).toBe('active');
      expect(baseline.entry.verified).toBe(false);
      expect(baseline.entry.payerWallet).toBeNull();
      expect(baseline.entry.isStockBlocBaseline).toBe(true);
      expect(baseline.entry.splitScored).toBe('held_out');
      expect(baseline.entry.tasksTotal).toBe(getHeldOutTaskPrompts().length);
      expect(baseline.summary.violations.lookaheadCount).toBe(0);
      expect(baseline.summary.violations.fabricatedCitationCount).toBe(0);
      expect(baseline.entry.score).toBe(recomputePublishedV2Score(baseline.summary.scoreBreakdown.inputs));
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

      // Check GET /api/v1/benchmark/leaderboard separates external verified entries (0) from internalBaselines (>=1)
      const res = await request(app).get('/api/v1/benchmark/leaderboard');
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

      const sbRow = res.body.internalBaselines.find((e: any) => e.runId === ACTIVE_V2_BASELINE_RUN_ID);
      expect(sbRow).toBeDefined();
      expect(sbRow.runType).toBe('internal_baseline');
      expect(sbRow.verified).toBe(false);
      expect(sbRow.payerWallet).toBeNull();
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

      const snap = await getLeaderboardSnapshot(50);

      // Paid verified board MUST NOT contain legacy V1 or placeholder wallet
      expect(snap.entries.some((e) => e.runId === SUPERSEDED_V1_BASELINE_RUN_ID)).toBe(false);
      expect(snap.entries.some((e) => e.runId === ACTIVE_V2_BASELINE_RUN_ID)).toBe(false);

      // Internal baselines contain active V2 first and superseded V1 preserved with original V1 numbers
      const v2Row = snap.internalBaselines.find((e) => e.runId === ACTIVE_V2_BASELINE_RUN_ID);
      const v1Row = snap.internalBaselines.find((e) => e.runId === SUPERSEDED_V1_BASELINE_RUN_ID);
      expect(v2Row).toBeDefined();
      expect(v2Row!.status).toBe('active');
      expect(v2Row!.benchmarkVersion).toBe('PROFIT_BENCHMARK_V3');
      expect(v2Row!.score).toBe(39.25);
      expect(v2Row!.portfolioReturnPct).toBe(-1.33);
      expect(v2Row!.indexReturnPct).toBe(1.06);
      expect(v2Row!.cashReturnPct).toBe(0.37);
      expect(v2Row!.worstTaskDrawdownPct).toBe(-35);
      expect(v2Row!.meanTaskDrawdownPct).toBe(-8.06);

      expect(v1Row).toBeDefined();
      expect(v1Row!.status).toBe('superseded');
      expect(v1Row!.benchmarkVersion).toBe('PROFIT_BENCHMARK_V1');
      expect(v1Row!.verified).toBe(false);
      expect(v1Row!.payerWallet).toBeNull();
      expect(v1Row!.supersededBy).toBe(ACTIVE_V2_BASELINE_RUN_ID);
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
      expect(benchEp.description).toContain('The Stock Bloc Value Bench');
      expect(benchEp.description).toContain('Value Bench V3');
      expect(benchEp.rateLimits).toEqual({
        scoredRunsPerIpPerDay: DEFAULT_BENCHMARK_IP_DAILY_LIMIT,
        scoredRunsPerAgentPerDay: DEFAULT_BENCHMARK_AGENT_DAILY_LIMIT,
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
