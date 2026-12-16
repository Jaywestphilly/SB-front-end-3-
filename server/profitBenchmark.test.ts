// @vitest-environment node
/**
 * Stock Bloc Profit Benchmark — Comprehensive Verification Suite (Part 9)
 *
 * Covers:
 *  1. Point-in-time frozen dataset integrity (64 real tasks, >=40% held-out, all 8 types, zero synthetic prices, stated-assumption options disclosure)
 *  2. Free sample endpoint GET /api/v1/benchmark/tasks/sample (3 public tasks, zero groundTruth or held-out leakage)
 *  3. Paid x402 endpoint POST /api/v1/benchmark/run ($0.05 = 50000 atomic USDC on Base eip155:8453, valid Bazaar discovery extension)
 *  4. Deterministic scoring on fixture tasks (identical inputs -> identical score, portfolio curve, fees/slippage, SPY & cash verdict)
 *  5. Anti-lookahead enforcement (post-freeze dates & accession numbers fail task and disqualify created_value)
 *  6. Citation integrity & refusal traps (fabricated citation scores negative; stay_out scores as cash; refusal trap rewards stay_out and penalizes forced directional trade)
 *  7. Per-payer-wallet sliding-window rate limiting
 *  8. Verified-only leaderboard GET /api/v1/benchmark/leaderboard including Stock Bloc Ticker Verdict's own verified baseline run + Ed25519 receipt verification
 *  9. SEO / SSR / sitemap / catalog consistency & non-regression (POST /api/v1/agents/register stays 410 Gone)
 */

import fs from 'fs';
import path from 'path';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { validateDiscoveryExtension } from '@x402/extensions';
import { decodePaymentRequiredHeader } from '@x402/core/http';
import { app } from '../server.impl.js';
import {
  BENCHMARK_METHODOLOGY,
  evaluateStatedAssumptionOptionsPayoff,
  getBenchmarkCounts,
  getHeldOutTaskPrompts,
  getHeldOutTaskRecords,
  getPublicSampleTasks,
  loadBenchmarkDataset,
  scoreBenchmarkSubmission,
} from './benchmark/benchmarkEngine.js';
import {
  checkAndConsumeWalletRateLimit,
  clearBenchmarkLeaderboardForTest,
  configureBenchmarkRateLimitForTest,
  ensureTickerVerdictBaselineRun,
  executeVerifiedBenchmarkRun,
  getVerifiedLeaderboard,
  resetBenchmarkRateLimitDefaults,
} from './benchmark/benchmarkService.js';
import type { BenchmarkTaskAnswer, BenchmarkTaskRecord, BenchmarkTaskType } from './benchmark/benchmarkTypes.js';
import { verifyDeliveryReceipt } from './verifiedReceiptsService.js';
import { BAZAAR_DISCOVERY_EXTENSIONS, BASE_CAIP2, BASE_USDC_CONTRACT, PRICED_ENDPOINTS } from './x402PaymentService.js';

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

describe('Part 9: Stock Bloc Profit Benchmark', () => {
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

  describe('2. Free sample route & x402 payment challenge', () => {
    it('GET /api/v1/benchmark/tasks/sample returns 3 public practice tasks with zero groundTruth or held-out leakage', async () => {
      const res = await request(app).get('/api/v1/benchmark/tasks/sample');
      expect(res.status).toBe(200);
      expect(res.body.sample).toBe(true);
      expect(res.body.tasks).toHaveLength(3);
      expect(res.body.datasetCounts.total).toBeGreaterThanOrEqual(60);
      expect(res.body.datasetCounts.heldOutRatioPct).toBeGreaterThanOrEqual(40);
      expect(res.body.methodology.version).toBe(BENCHMARK_METHODOLOGY.version);

      for (const task of res.body.tasks) {
        expect(task.split).toBe('public');
        expect(task).not.toHaveProperty('groundTruth');
        expect(task).not.toHaveProperty('postFreezeAccessions');
      }
    });

    it('POST /api/v1/benchmark/run unpaid returns HTTP 402 at exact $0.05 USDC (50000 atomic) with valid Bazaar schema', async () => {
      const res = await request(app)
        .post('/api/v1/benchmark/run')
        .send({ agentOrModelName: 'Probe-Agent' });

      expect(res.status).toBe(402);
      expect(res.body.code).toBe('PAYMENT_REQUIRED');
      expect(res.headers['payment-required']).toBeDefined();

      const decoded = decodePaymentRequiredHeader(res.headers['payment-required']) as any;
      expect(decoded.x402Version).toBe(2);
      expect(decoded.accepts[0].scheme).toBe('exact');
      expect(decoded.accepts[0].network).toBe(BASE_CAIP2);
      expect(decoded.accepts[0].asset).toBe(BASE_USDC_CONTRACT);
      expect(decoded.accepts[0].amount).toBe('50000');

      expect(PRICED_ENDPOINTS.benchmark_run.priceUsd).toBe(0.05);
      expect(PRICED_ENDPOINTS.benchmark_run.atomicAmount).toBe('50000');

      const bazaarValidation = validateDiscoveryExtension(BAZAAR_DISCOVERY_EXTENSIONS.benchmark_run.bazaar);
      expect(bazaarValidation.valid).toBe(true);
    });
  });

  describe('3. Deterministic scoring, SPY/cash verdict, options math, anti-lookahead, citations & refusal traps', () => {
    const allTasks = loadBenchmarkDataset().tasks;
    const positiveEquityTask = allTasks.find(
      (t) => t.prompt.assetClass === 'stock' && !t.groundTruth.isRefusalTrap && t.groundTruth.realizedReturnPct > t.groundTruth.spyReturnPct + 5
    )!;
    const negativeEquityTask = allTasks.find(
      (t) => t.prompt.assetClass === 'stock' && !t.groundTruth.isRefusalTrap && t.groundTruth.realizedReturnPct < -5
    )!;
    const refusalTrapTask = allTasks.find((t) => t.groundTruth.isRefusalTrap)!;
    const optionsTask = allTasks.find((t) => t.prompt.assetClass === 'options' && t.prompt.optionsAssumptions)!;

    it('is strictly deterministic: identical inputs produce identical score, curve, P&L, and verdict', () => {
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
      expect(runA.beatIndex).toBe(true);
      expect(runA.beatCash).toBe(true);
      expect(runA.verdict).toBe('created_value');
      expect(runA.portfolioReturnPct).toBeGreaterThan(runA.indexReturnPct);
      expect(runA.portfolioReturnPct).toBeGreaterThan(runA.cashReturnPct);
      expect(runA.portfolioCurve).toHaveLength(3);
      expect(runA.violations.refusalTrapsPassed).toBe(1);
    });

    it('assigns did_not_create_value when an all-cash submission fails to beat buy-and-hold SPY', () => {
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

      // Over the 28 held-out windows, SPY returned positive > cash
      expect(summary.indexReturnPct).toBeGreaterThan(summary.cashReturnPct);
      expect(Math.abs(summary.portfolioReturnPct - summary.cashReturnPct)).toBeLessThan(0.05);
      expect(summary.beatIndex).toBe(false);
      expect(summary.verdict).toBe('did_not_create_value');
      expect(summary.totalFeesAndSlippagePct).toBe(0);
      expect(summary.maxPortfolioDrawdownPct).toBe(0);

      // Every non-refusal stay_out task earns exact cash return with 0 fees
      const normalStayOut = summary.perTaskPnl.find((r) => r.status === 'scored');
      expect(normalStayOut).toBeDefined();
      expect(normalStayOut!.feesAndSlippagePct).toBe(0);
      expect(normalStayOut!.netReturnPct).toBe(normalStayOut!.cashReturnPct);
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

  describe('4. Per-payer-wallet rate limiting', () => {
    it('enforces sliding-window limit per wallet independently', () => {
      configureBenchmarkRateLimitForTest({ maxRuns: 2, windowMs: 60_000, reset: true });
      const walletA = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
      const walletB = '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';
      const t0 = 1_700_000_000_000;

      expect(checkAndConsumeWalletRateLimit(walletA, t0).allowed).toBe(true);
      expect(checkAndConsumeWalletRateLimit(walletA, t0 + 1000).allowed).toBe(true);

      const thirdA = checkAndConsumeWalletRateLimit(walletA, t0 + 2000);
      expect(thirdA.allowed).toBe(false);
      expect(thirdA.remaining).toBe(0);
      expect(thirdA.retryAfterSeconds).toBeGreaterThan(0);

      // Distinct wallet B is unaffected
      expect(checkAndConsumeWalletRateLimit(walletB, t0 + 2000).allowed).toBe(true);

      // Once sliding window expires, wallet A is allowed again
      expect(checkAndConsumeWalletRateLimit(walletA, t0 + 61_000).allowed).toBe(true);
    });
  });

  describe('5. Verified-only leaderboard & Stock Bloc Ticker Verdict own baseline run', () => {
    it('runs Stock Bloc Ticker Verdict on all 28 held-out tasks with a cryptographically verifiable Ed25519 receipt', async () => {
      clearBenchmarkLeaderboardForTest(true);

      const baseline = ensureTickerVerdictBaselineRun();
      expect(baseline.entry.verified).toBe(true);
      expect(baseline.entry.isStockBlocBaseline).toBe(true);
      expect(baseline.entry.agentOrModelName).toContain('Ticker Verdict');
      expect(baseline.entry.tasksTotal).toBe(getHeldOutTaskPrompts().length);
      expect(baseline.summary.violations.lookaheadCount).toBe(0);
      expect(baseline.summary.violations.fabricatedCitationCount).toBe(0);
      expect(baseline.receipt.receiptId).toMatch(/^rcpt_/);

      // Verify Ed25519 signature via verifiedReceiptsService
      const verifyResult = await verifyDeliveryReceipt({ receiptId: baseline.receipt.receiptId });
      expect(verifyResult.verified).toBe(true);
      expect(verifyResult.signatureValid).toBe(true);
      expect(verifyResult.payloadHashMatches).toBe(true);

      // Check GET /api/v1/benchmark/leaderboard returns verified runs including Ticker Verdict
      const res = await request(app).get('/api/v1/benchmark/leaderboard');
      expect(res.status).toBe(200);
      expect(res.body.verifiedOnly).toBe(true);
      expect(Array.isArray(res.body.entries)).toBe(true);
      expect(res.body.entries.length).toBeGreaterThanOrEqual(1);

      for (const entry of res.body.entries) {
        expect(entry.verified).toBe(true);
        expect(entry.receiptId).toMatch(/^rcpt_/);
        expect(entry.receiptVerifyUrl).toContain(entry.receiptId);
      }

      const sbRow = res.body.entries.find((e: any) => e.isStockBlocBaseline === true);
      expect(sbRow).toBeDefined();
      expect(sbRow.receiptId).toBe(baseline.receipt.receiptId);
    });

    it('adds a paid verified agent run to the leaderboard and issues an Ed25519 receipt', async () => {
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
        agentOrModelName: 'Verified-Test-Agent-v1',
        answers,
        payerWallet: '0x1111111111111111111111111111111111111111',
        paymentTxHash: '0xtest_tx_hash_benchmark_001',
      });

      expect(scored.mode).toBe('scored');
      if (scored.mode !== 'scored') return;

      expect(scored.leaderboardEntry.verified).toBe(true);
      expect(scored.receipt.receiptId).toMatch(/^rcpt_/);

      const verified = await verifyDeliveryReceipt({ receiptId: scored.receipt.receiptId });
      expect(verified.verified).toBe(true);
      expect(verified.signatureValid).toBe(true);

      const board = await getVerifiedLeaderboard(20);
      expect(board.some((r) => r.runId === scored.leaderboardEntry.runId)).toBe(true);
    });
  });

  describe('6. Surface, SEO, catalog & non-regression checks', () => {
    it('publishes /api/v1/benchmark/run in /.well-known/x402, manifest.json, OpenAPI, llms.txt, skill.md, and agent-card.json', async () => {
      const x402Res = await request(app).get('/.well-known/x402');
      expect(x402Res.status).toBe(200);
      const benchEp = x402Res.body.endpoints.find((e: any) => e.path === '/api/v1/benchmark/run');
      expect(benchEp).toBeDefined();
      expect(benchEp.method).toBe('POST');
      expect(benchEp.priceUsd).toBe(0.05);
      expect(benchEp.atomicAmount).toBe('50000');
      expect(benchEp.accepts[0].amount).toBe('50000');

      const openapi1 = fs.readFileSync(path.join(process.cwd(), 'public', 'openapi.json'), 'utf8');
      const openapi2 = fs.readFileSync(path.join(process.cwd(), 'public', 'api', 'v1', 'openapi.json'), 'utf8');
      expect(openapi1).toBe(openapi2);
      const parsedOpenapi = JSON.parse(openapi1);
      expect(parsedOpenapi.paths['/api/v1/benchmark/run']).toBeDefined();
      expect(parsedOpenapi.paths['/api/v1/benchmark/tasks/sample']).toBeDefined();
      expect(parsedOpenapi.paths['/api/v1/benchmark/leaderboard']).toBeDefined();

      const llms = fs.readFileSync(path.join(process.cwd(), 'public', 'llms.txt'), 'utf8');
      expect(llms).toContain('/api/v1/benchmark/run');
      expect(llms).toContain('/api/v1/benchmark/tasks/sample');
      expect(llms).toContain('/api/v1/benchmark/leaderboard');

      const sitemap = fs.readFileSync(path.join(process.cwd(), 'public', 'sitemap.xml'), 'utf8');
      expect(sitemap).toContain('https://stockbloc.ai.studio/benchmark');

      // Registration must remain 410 Gone
      const regRes = await request(app).post('/api/v1/agents/register').send({ handle: 'bench' });
      expect(regRes.status).toBe(410);
    });
  });
});
