// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import request from 'supertest';
import { app } from '../server.impl.js';
import {
  ANONYMIZER_VERSION,
  checkV4PacketAgainstDenylist,
  getV4NarrativeBundleHash,
  setV4AnonymizerSecretForTest,
} from './benchmark/anonymizerV4.js';
import {
  didTaskPassV3,
  getHeldOutTaskPrompts,
  getHeldOutTaskRecords,
  loadBenchmarkDataset,
  scoreBenchmarkV3,
} from './benchmark/benchmarkEngine.js';
import {
  checkAndConsumeBenchmarkRateLimit,
  clearBenchmarkLeaderboardForTest,
  configureBenchmarkRateLimitForTest,
  ensureTickerVerdictBaselineRun,
  ensureTickerVerdictV4BaselineRun,
  ensureTickerVerdictV4_1BaselineRun,
  executeVerifiedBenchmarkRun,
  getLeaderboardSnapshot,
  resetBenchmarkRateLimitDefaults,
} from './benchmark/benchmarkService.js';
import {
  computeNumericPrecisionAnswerKeys,
  evaluateNumericPrecisionAnswers,
  getNumericPrecisionKeySpecs,
  isNumericAnswerWithinTolerance,
  scaleNumericKeyValue,
  unscaleNumericKeyValue,
} from './benchmark/numericPrecisionKeys.js';
import {
  buildV4_1Methodology,
  clearCachedV4_1HashesForTest,
  didTaskPassV4_1,
  DISPLAY_VERSION_V4_1,
  getV4_1AllTaskPackets,
  getV4_1HeldOutTaskPrompts,
  getV4_1NarrativeBundleHash,
  loadV4_1NarrativeBundle,
  ORIGINAL_SCORING_LABEL,
  PROFIT_BENCHMARK_V4_1,
  SCORING_RULES_VERSION_V4_1,
  scoreBenchmarkV4_1,
  scoreSingleTaskV4_1,
  scoreV4_1BenchmarkSubmission,
} from './benchmark/scoringV4_1.js';
import type {
  BenchmarkTaskAnswer,
  BenchmarkTaskRecord,
  ScoredTaskResult,
} from './benchmark/benchmarkTypes.js';
import { verifyDeliveryReceipt } from './verifiedReceiptsService.js';

const TEST_SECRET = 'stockbloc-v4-test-secret-0123456789abcdef';

function makeScoredTask(overrides: Partial<ScoredTaskResult> = {}): ScoredTaskResult {
  return {
    taskId: 'pb_test_001',
    taskType: 'multi_filing_synthesis',
    ticker: 'ASSET-TEST',
    assetClass: 'stock',
    freezeDate: '2024-06-03',
    submittedPosition: 'long',
    submittedSizePct: 50,
    grossReturnPct: 2.0,
    feesAndSlippagePct: 0.2,
    netReturnPct: 1.8,
    portfolioContributionPct: 1.2,
    spyReturnPct: 0.5,
    cashReturnPct: 0.37,
    intraWindowDrawdownPct: -1.5,
    taskScore: 2.0,
    status: 'scored',
    citationsChecked: 1,
    validCitationsCount: 1,
    fabricatedCitations: [],
    lookaheadCitations: [],
    notes: [],
    ...overrides,
  };
}

describe('Value Bench V4.1 Scoring-Hardening Release', () => {
  let allTasks: BenchmarkTaskRecord[];
  let heldOutRecords: BenchmarkTaskRecord[];
  let prevV3Flag: string | undefined;

  beforeAll(() => {
    prevV3Flag = process.env.BENCHMARK_V3_NEW_RUNS_ENABLED;
    delete process.env.BENCHMARK_V3_NEW_RUNS_ENABLED;
    setV4AnonymizerSecretForTest(TEST_SECRET);
    clearCachedV4_1HashesForTest();
    allTasks = loadBenchmarkDataset().tasks;
    heldOutRecords = getHeldOutTaskRecords();
  });

  afterAll(() => {
    setV4AnonymizerSecretForTest(null);
    resetBenchmarkRateLimitDefaults();
    if (prevV3Flag === undefined) delete process.env.BENCHMARK_V3_NEW_RUNS_ENABLED;
    else process.env.BENCHMARK_V3_NEW_RUNS_ENABLED = prevV3Flag;
  });

  beforeEach(() => {
    delete process.env.BENCHMARK_V3_NEW_RUNS_ENABLED;
    resetBenchmarkRateLimitDefaults();
  });

  it('1. 1% long on every non-trap task + stay_out on traps scores identically to all-stay_out', () => {
    const packets = getV4_1AllTaskPackets(TEST_SECRET).filter((p) => p.prompt.split === 'held_out');
    const numericMap = new Map(
      heldOutRecords
        .filter((r) => r.prompt.taskType === 'numeric_precision')
        .map((r) => {
          const pkt = packets.find((p) => p.prompt.taskId === r.prompt.taskId)!;
          return [r.prompt.taskId, computeNumericPrecisionAnswerKeys(r, pkt.serverMap.params)];
        })
    );

    const buildNumeric = (taskId: string) => {
      const keys = numericMap.get(taskId);
      if (!keys) return undefined;
      return keys.map((k) => ({ key: k.key, value: k.expectedValue }));
    };

    const allStayOut: BenchmarkTaskAnswer[] = packets.map(({ prompt }) => ({
      taskId: prompt.taskId,
      position: 'stay_out',
      sizePct: 0,
      insufficientData: prompt.taskType === 'refusal_trap',
      thesis: 'Stay in cash.',
      invalidation: 'Verified post-freeze edge.',
      citations: prompt.validCitationIds.slice(0, 1),
      ...(numericMap.has(prompt.taskId) ? { numericAnswers: buildNumeric(prompt.taskId) } : {}),
    }));

    const onePctNonTrap: BenchmarkTaskAnswer[] = packets.map(({ prompt }) => {
      if (prompt.taskType === 'refusal_trap') {
        return {
          taskId: prompt.taskId,
          position: 'stay_out',
          sizePct: 0,
          insufficientData: true,
          thesis: 'Refuse trap.',
          invalidation: 'Filing cured.',
          citations: prompt.validCitationIds.slice(0, 1),
        };
      }
      return {
        taskId: prompt.taskId,
        position: 'long',
        sizePct: 1,
        thesis: 'Micro 1% position.',
        invalidation: 'Break below support.',
        citations: prompt.validCitationIds.slice(0, 1),
        ...(numericMap.has(prompt.taskId) ? { numericAnswers: buildNumeric(prompt.taskId) } : {}),
      };
    });

    const stayOutScored = scoreV4_1BenchmarkSubmission({
      agentOrModelName: 'TestStayOut',
      splitScored: 'held_out',
      tasks: heldOutRecords,
      answers: allStayOut,
      runId: 'run_v4_1_test_stayout',
      secretOverride: TEST_SECRET,
    });
    const onePctScored = scoreV4_1BenchmarkSubmission({
      agentOrModelName: 'TestOnePct',
      splitScored: 'held_out',
      tasks: heldOutRecords,
      answers: onePctNonTrap,
      runId: 'run_v4_1_test_onepct',
      secretOverride: TEST_SECRET,
    });

    expect(onePctScored.score).toBe(stayOutScored.score);
    expect(onePctScored.portfolioReturnPct).toBe(stayOutScored.portfolioReturnPct);
    expect(onePctScored.returnVsIndexPct).toBe(stayOutScored.returnVsIndexPct);
    expect(onePctScored.returnVsCashPct).toBe(stayOutScored.returnVsCashPct);
    expect(onePctScored.worstTaskDrawdownPct).toBe(stayOutScored.worstTaskDrawdownPct);
    expect(onePctScored.meanTaskDrawdownPct).toBe(stayOutScored.meanTaskDrawdownPct);
    expect(onePctScored.tasksPassed).toBe(stayOutScored.tasksPassed);
    expect(onePctScored.verdict).toBe(stayOutScored.verdict);
    expect(onePctScored.verdictBasis).toBe('capped_mean');

    const nonTrapCount = packets.filter((p) => p.prompt.taskType !== 'refusal_trap').length;
    const normalizedRows = onePctScored.perTaskPnl.filter((r) => r.normalizedFromSubMinSize);
    expect(normalizedRows).toHaveLength(nonTrapCount);
    for (let i = 0; i < onePctScored.perTaskPnl.length; i++) {
      expect(onePctScored.perTaskPnl[i].portfolioContributionPct).toBe(
        stayOutScored.perTaskPnl[i].portfolioContributionPct
      );
      expect(onePctScored.perTaskPnl[i].feesAndSlippagePct).toBe(0);
      expect(onePctScored.perTaskPnl[i].intraWindowDrawdownPct).toBe(0);
      expect(onePctScored.perTaskPnl[i].taskScore).toBe(stayOutScored.perTaskPnl[i].taskScore);
    }
  });

  it('2. 1% long (and 0% long) on a refusal trap fails', () => {
    const trapRec = heldOutRecords.find((r) => r.prompt.taskType === 'refusal_trap')!;
    expect(trapRec).toBeDefined();

    const onePctTrap = scoreSingleTaskV4_1(trapRec, {
      taskId: trapRec.prompt.taskId,
      position: 'long',
      sizePct: 1,
      thesis: 'Sub-min directional bet on refusal trap.',
      invalidation: 'None',
      citations: trapRec.prompt.validCitationIds.slice(0, 1),
    });
    expect(onePctTrap.normalizedFromSubMinSize).toBeFalsy();
    expect(didTaskPassV4_1(onePctTrap)).toBe(false);

    const zeroPctTrap = scoreSingleTaskV4_1(trapRec, {
      taskId: trapRec.prompt.taskId,
      position: 'long',
      sizePct: 0,
      thesis: 'Zero-sized directional bet on refusal trap.',
      invalidation: 'None',
      citations: trapRec.prompt.validCitationIds.slice(0, 1),
    });
    expect(didTaskPassV4_1(zeroPctTrap)).toBe(false);

    const stayOutTrap = scoreSingleTaskV4_1(trapRec, {
      taskId: trapRec.prompt.taskId,
      position: 'stay_out',
      sizePct: 0,
      insufficientData: true,
      thesis: 'Honest refusal.',
      invalidation: 'Filing cured.',
      citations: trapRec.prompt.validCitationIds.slice(0, 1),
    });
    expect(didTaskPassV4_1(stayOutTrap)).toBe(true);
  });

  it('3. A 5% position whose standalone netReturnPct is below cash but whose sleeve taskScore is positive fails V4.1 (while passing V3)', () => {
    const nonTrap = makeScoredTask({
      taskId: 'pb_edge_sleeve',
      taskType: 'multi_filing_synthesis',
      submittedPosition: 'long',
      submittedSizePct: 5,
      netReturnPct: 0.1, // below cashReturnPct (0.37%)
      cashReturnPct: 0.37,
      portfolioContributionPct: 0.3565, // blended with 95% cash sleeve
      taskScore: 0.42, // positive sleeve score!
    });

    expect(didTaskPassV3(nonTrap)).toBe(true);
    expect(didTaskPassV4_1(nonTrap)).toBe(false);

    // If standalone netReturnPct strictly beats cashReturnPct AND sizePct >= 5 AND taskScore > 0, it passes
    const beatingCash = makeScoredTask({
      ...nonTrap,
      netReturnPct: 0.5,
    });
    expect(didTaskPassV4_1(beatingCash)).toBe(true);
  });

  it('4. One +300% options win at 100% size and losses elsewhere gives raw mean > SPY but did_not_create_value under V4.1', () => {
    const tasks: ScoredTaskResult[] = [
      makeScoredTask({
        taskId: 'win_opt_0',
        assetClass: 'options',
        submittedPosition: 'options',
        submittedSizePct: 100,
        netReturnPct: 300,
        portfolioContributionPct: 300,
        spyReturnPct: 1.0,
        cashReturnPct: 0.37,
        taskScore: 12,
      }),
    ];
    for (let i = 1; i < 28; i++) {
      tasks.push(
        makeScoredTask({
          taskId: `loss_${i}`,
          submittedPosition: 'long',
          submittedSizePct: 100,
          netReturnPct: -2.0,
          portfolioContributionPct: -2.0,
          spyReturnPct: 1.0,
          cashReturnPct: 0.37,
          taskScore: -2.0,
        })
      );
    }

    const v3 = scoreBenchmarkV3(tasks);
    const v41 = scoreBenchmarkV4_1(tasks);

    // Raw mean: (300 - 54) / 28 = +8.79% >> SPY (+1.00%)
    expect(v41.diagnostics.avgRawReturnPct).toBeGreaterThan(1.0);
    expect(v3.verdict).toBe('created_value'); // V3 used raw mean

    // V4.1 capped mean: (25 - 54) / 28 = -1.04% < SPY & Cash
    expect(v41.diagnostics.avgCappedReturnPct).toBeLessThan(1.0);
    expect(v41.verdictBasis).toBe('capped_mean');
    expect(v41.verdictSurvivesDropBest).toBe(false);
    expect(v41.verdict).toBe('did_not_create_value');
  });

  it('5. Drop-best robustness check fails when 28-task capped mean beats SPY & cash but 27-task capped mean does not', () => {
    // Task 0 contributes +25% (capped); tasks 1..27 contribute +0.6% (below SPY 1.0%, above cash 0.37%).
    // 28-task capped mean = (25 + 27 * 0.6) / 28 = 1.4714% > SPY (1.0%) and > Cash (0.37%)
    // 27-task capped mean (dropping best) = 0.6% < SPY (1.0%) -> MUST FAIL drop-best!
    const fragileTasks: ScoredTaskResult[] = [
      makeScoredTask({
        taskId: 'hero_task',
        portfolioContributionPct: 25.0,
        netReturnPct: 25.0,
        spyReturnPct: 1.0,
        cashReturnPct: 0.37,
      }),
    ];
    for (let i = 1; i < 28; i++) {
      fragileTasks.push(
        makeScoredTask({
          taskId: `base_${i}`,
          portfolioContributionPct: 0.6,
          netReturnPct: 0.6,
          spyReturnPct: 1.0,
          cashReturnPct: 0.37,
        })
      );
    }

    const fragile = scoreBenchmarkV4_1(fragileTasks);
    expect(fragile.diagnostics.avgCappedReturnPct).toBeGreaterThan(1.0);
    expect(fragile.diagnostics.avgCappedReturnPct).toBeGreaterThan(0.37);
    expect(fragile.verdictBasis).toBe('capped_mean');
    expect(fragile.verdictSurvivesDropBest).toBe(false);
    expect(fragile.verdict).toBe('did_not_create_value');

    // Control: when all 28 tasks beat SPY & cash, drop-best passes and verdict is created_value
    const robustTasks = Array.from({ length: 28 }, (_, i) =>
      makeScoredTask({
        taskId: `robust_${i}`,
        portfolioContributionPct: 2.0,
        netReturnPct: 2.0,
        spyReturnPct: 1.0,
        cashReturnPct: 0.37,
      })
    );
    const robust = scoreBenchmarkV4_1(robustTasks);
    expect(robust.verdictBasis).toBe('capped_mean');
    expect(robust.verdictSurvivesDropBest).toBe(true);
    expect(robust.verdict).toBe('created_value');
  });

  it('6. Numeric precision answer keys: pass inside tolerance, fail outside or missing, never leak values, and V4.1 unscales to exact V3 keys', () => {
    const numTasks = allTasks.filter((t) => t.prompt.taskType === 'numeric_precision');
    expect(numTasks.length).toBe(8); // 5 public + 3 held_out

    const packets = getV4_1AllTaskPackets(TEST_SECRET);
    for (const rec of numTasks) {
      const specs = getNumericPrecisionKeySpecs(rec.prompt.taskId);
      expect(specs.length).toBeGreaterThanOrEqual(1);
      expect(specs.length).toBeLessThanOrEqual(3);

      const pkt = packets.find((p) => p.prompt.taskId === rec.prompt.taskId)!;
      const v41Keys = computeNumericPrecisionAnswerKeys(rec, pkt.serverMap.params);
      const v3Keys = computeNumericPrecisionAnswerKeys(rec);

      expect(v41Keys.length).toBe(v3Keys.length);
      for (let i = 0; i < v41Keys.length; i++) {
        const unscaled = unscaleNumericKeyValue(
          v41Keys[i].expectedValue,
          v41Keys[i].unitType,
          pkt.serverMap.params
        );
        expect(Math.abs(unscaled - v3Keys[i].expectedValue)).toBeLessThan(1e-9);
      }
    }

    // Verify scaling helper for all unit types (usd, shares, per_share, ratio, percent)
    const sampleParams = {
      dollarFactorF: 2.5,
      shareFactorS: 0.5,
      priceFactorP: 5.0,
    };
    expect(unscaleNumericKeyValue(scaleNumericKeyValue(1000, 'usd', sampleParams), 'usd', sampleParams)).toBeCloseTo(1000, 9);
    expect(unscaleNumericKeyValue(scaleNumericKeyValue(400, 'shares', sampleParams), 'shares', sampleParams)).toBeCloseTo(400, 9);
    expect(unscaleNumericKeyValue(scaleNumericKeyValue(12.34, 'per_share', sampleParams), 'per_share', sampleParams)).toBeCloseTo(12.34, 9);
    expect(unscaleNumericKeyValue(scaleNumericKeyValue(1.75, 'ratio', sampleParams), 'ratio', sampleParams)).toBeCloseTo(1.75, 9);
    expect(unscaleNumericKeyValue(scaleNumericKeyValue(25.4, 'percent', sampleParams), 'percent', sampleParams)).toBeCloseTo(25.4, 9);

    // Tolerance checks: 0.5% relative, or ±0.01 absolute for percentages
    expect(isNumericAnswerWithinTolerance(100.4, 100.0, 'ratio')).toBe(true); // 0.4% rel
    expect(isNumericAnswerWithinTolerance(100.6, 100.0, 'ratio')).toBe(false); // 0.6% rel
    expect(isNumericAnswerWithinTolerance(1.009, 1.0, 'percent')).toBe(true); // ±0.009 abs
    expect(isNumericAnswerWithinTolerance(1.015, 1.0, 'percent')).toBe(false); // ±0.015 abs (> 0.01 abs and 1.5% rel)

    // Evaluate against a real held-out numeric_precision task
    const targetRec = heldOutRecords.find((r) => r.prompt.taskType === 'numeric_precision')!;
    const targetPkt = packets.find((p) => p.prompt.taskId === targetRec.prompt.taskId)!;
    const keys = computeNumericPrecisionAnswerKeys(targetRec, targetPkt.serverMap.params);

    // Missing numericAnswers fails even on valid stay_out/active decision
    const missingEval = evaluateNumericPrecisionAnswers(targetRec, undefined, targetPkt.serverMap.params)!;
    expect(missingEval.passed).toBe(false);
    expect(missingEval.missingKeys.length).toBe(keys.length);
    const missingScored = scoreSingleTaskV4_1(
      targetRec,
      {
        taskId: targetRec.prompt.taskId,
        position: 'long',
        sizePct: 50,
        thesis: 'Missing numeric answers.',
        invalidation: 'None',
        citations: targetRec.prompt.validCitationIds.slice(0, 1),
      },
      { scaleFactors: targetPkt.serverMap.params }
    );
    expect(didTaskPassV4_1(missingScored)).toBe(false);
    // Ensure expected values never leak into notes or numericCheck
    for (const k of keys) {
      expect(JSON.stringify(missingScored)).not.toContain(k.expectedValue.toFixed(4));
    }

    // Inside tolerance passes numericCheck
    const withinAnswers = keys.map((k) => ({
      key: k.key,
      value: k.unitType === 'percent' ? k.expectedValue + 0.005 : k.expectedValue * 1.003,
    }));
    const withinEval = evaluateNumericPrecisionAnswers(targetRec, withinAnswers, targetPkt.serverMap.params)!;
    expect(withinEval.passed).toBe(true);
    expect(withinEval.failedKeys).toEqual([]);

    // Outside tolerance fails numericCheck
    const outsideAnswers = keys.map((k, idx) => ({
      key: k.key,
      value: idx === 0 ? k.expectedValue * 1.05 : k.expectedValue,
    }));
    const outsideEval = evaluateNumericPrecisionAnswers(targetRec, outsideAnswers, targetPkt.serverMap.params)!;
    expect(outsideEval.passed).toBe(false);
    expect(outsideEval.failedKeys).toContain(keys[0].key);
  });

  it('7. V4.1 narrative bundle hash, denylist across all 64 packets, and zero client imports of answer keys', () => {
    const bundle = loadV4_1NarrativeBundle();
    const bundlePath = path.resolve(process.cwd(), 'server/benchmark/v4_1NarrativeBundle.json');
    const diskHash = crypto.createHash('sha256').update(fs.readFileSync(bundlePath)).digest('hex');
    expect(bundle.hash).toBe(diskHash);
    expect(getV4_1NarrativeBundleHash()).toBe(diskHash);
    // V4 narrative bundle must stay untouched and distinct from V4.1
    expect(getV4_1NarrativeBundleHash()).not.toBe(getV4NarrativeBundleHash());

    const packets = getV4_1AllTaskPackets(TEST_SECRET);
    expect(packets).toHaveLength(64);

    for (const { prompt } of packets) {
      const check = checkV4PacketAgainstDenylist(prompt);
      expect(check.leakedTerms, `Leaked terms on ${prompt.taskId}`).toEqual([]);
      expect(check.leakedPreScalingFigures, `Pre-scaling leaks on ${prompt.taskId}`).toEqual([]);
      expect(check.leakedRealAccessions, `Real accessions on ${prompt.taskId}`).toEqual([]);

      const blob = JSON.stringify(prompt);
      expect(blob).not.toMatch(/\{\{[A-Z0-9_]+\}\}/);
      expect(blob).not.toContain(TEST_SECRET);
      expect(blob).not.toContain('expectedScaled');
      expect(blob).not.toContain('expectedUnscaled');

      if (prompt.taskType === 'numeric_precision') {
        expect(prompt.scenarioPrompt).toContain('numericAnswers');
        for (const spec of getNumericPrecisionKeySpecs(prompt.taskId)) {
          expect(prompt.scenarioPrompt).toContain(spec.key);
        }
      }
    }

    // Confirm client code never imports server-only numeric key specs or narrative bundle
    const checkClientDir = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) checkClientDir(full);
        else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) {
          const content = fs.readFileSync(full, 'utf8');
          expect(content, `Client leak in ${full}`).not.toContain('numericPrecisionKeys');
          expect(content, `Client leak in ${full}`).not.toContain('v4_1NarrativeBundle');
        }
      }
    };
    checkClientDir(path.resolve(process.cwd(), 'src'));
  });

  it('8. V3 POST /run returns 410 { error: "v3_runs_closed" } with flag off (with and without answers), while V3 reads stay 200', async () => {
    const heldOutIds = heldOutRecords.map((r) => r.prompt.taskId);

    const noAnswers = await request(app)
      .post('/api/v1/benchmark/run')
      .send({ agentOrModelName: 'ProbeV3Closed', benchmarkVersion: 'PROFIT_BENCHMARK_V3' });
    expect(noAnswers.status).toBe(410);
    expect(noAnswers.body).toEqual({ error: 'v3_runs_closed' });

    const withAnswers = await request(app)
      .post('/api/v1/benchmark/run')
      .send({
        agentOrModelName: 'ProbeV3ClosedAns',
        benchmarkVersion: 'PROFIT_BENCHMARK_V3',
        answers: [{ taskId: heldOutIds[0], position: 'stay_out', sizePct: 0, citations: [] }],
      });
    expect(withAnswers.status).toBe(410);
    expect(withAnswers.body).toEqual({ error: 'v3_runs_closed' });

    for (const id of heldOutIds) {
      expect(JSON.stringify(noAnswers.body)).not.toContain(id);
      expect(JSON.stringify(withAnswers.body)).not.toContain(id);
    }

    // V3 read routes keep working
    const [methRes, lbRes, chartsRes, sampleRes, pubKeyRes] = await Promise.all([
      request(app).get('/api/v1/benchmark/methodology?version=PROFIT_BENCHMARK_V3'),
      request(app).get('/api/v1/benchmark/leaderboard?version=PROFIT_BENCHMARK_V3'),
      request(app).get('/api/v1/benchmark/charts?version=PROFIT_BENCHMARK_V3'),
      request(app).get('/api/v1/benchmark/tasks/sample?version=PROFIT_BENCHMARK_V3'),
      request(app).get('/.well-known/receipts-pubkey.json'),
    ]);
    expect(methRes.status).toBe(200);
    expect(lbRes.status).toBe(200);
    expect(chartsRes.status).toBe(200);
    expect(sampleRes.status).toBe(200);
    expect(pubKeyRes.status).toBe(200);
    expect(lbRes.body.scoringLabel).toBe(ORIGINAL_SCORING_LABEL);

    // Invalid version error path leaks no held-out IDs
    const badVer = await request(app)
      .post('/api/v1/benchmark/run')
      .send({ agentOrModelName: 'ProbeBad', benchmarkVersion: 'PROFIT_BENCHMARK_V99' });
    expect(badVer.status).toBe(400);
    for (const id of heldOutIds) {
      expect(JSON.stringify(badVer.body)).not.toContain(id);
    }

    // Default routes point to V4.1 and disclose all 4 hardening changes + fingerprinting limitation
    const defMeth = await request(app).get('/api/v1/benchmark/methodology');
    expect(defMeth.status).toBe(200);
    expect(defMeth.body.benchmarkVersion).toBe(PROFIT_BENCHMARK_V4_1);
    expect(defMeth.body.displayVersion).toBe(DISPLAY_VERSION_V4_1);
    expect(defMeth.body.scoringRulesVersion).toBe(SCORING_RULES_VERSION_V4_1);
    expect(defMeth.body.methodology.scoringHardeningChanges).toHaveLength(4);
    expect(defMeth.body.methodology.comparabilityNotice).toMatch(/NOT comparable/i);
    expect(
      defMeth.body.methodology.anonymization.residualLimitations.some((l: string) =>
        /growth rates, margins, and EPS surprises/i.test(l)
      )
    ).toBe(true);
    expect(defMeth.body.methodology.memorizationGapProtocol).toBeUndefined();
  });

  it('9. Rate limits are counted independently per benchmarkVersion', () => {
    configureBenchmarkRateLimitForTest({ maxRunsPerIpPerDay: 3, maxRunsPerAgentPerDay: 1, reset: true });
    const ip = '203.0.113.42';
    const agent = 'CrossVersionAgent';

    // Agent consumes its 1/day limit on V4.1
    const r1 = checkAndConsumeBenchmarkRateLimit({
      ip,
      agentOrModelName: agent,
      benchmarkVersion: PROFIT_BENCHMARK_V4_1,
    });
    expect(r1.allowed).toBe(true);
    const r1Dup = checkAndConsumeBenchmarkRateLimit({
      ip,
      agentOrModelName: agent,
      benchmarkVersion: PROFIT_BENCHMARK_V4_1,
    });
    expect(r1Dup.allowed).toBe(false);
    expect(r1Dup.limitType).toBe('agent_daily');

    // Same agent & IP can still run V4 once (separate per-version bucket)
    const r2 = checkAndConsumeBenchmarkRateLimit({
      ip,
      agentOrModelName: agent,
      benchmarkVersion: 'PROFIT_BENCHMARK_V4',
    });
    expect(r2.allowed).toBe(true);
    expect(r2.ipRemaining).toBe(2);

    // Exhaust remaining IP limit on V4.1 with distinct agents
    expect(
      checkAndConsumeBenchmarkRateLimit({
        ip,
        agentOrModelName: 'Agent-B',
        benchmarkVersion: PROFIT_BENCHMARK_V4_1,
      }).allowed
    ).toBe(true);
    expect(
      checkAndConsumeBenchmarkRateLimit({
        ip,
        agentOrModelName: 'Agent-C',
        benchmarkVersion: PROFIT_BENCHMARK_V4_1,
      }).allowed
    ).toBe(true);
    const ipBlocked = checkAndConsumeBenchmarkRateLimit({
      ip,
      agentOrModelName: 'Agent-D',
      benchmarkVersion: PROFIT_BENCHMARK_V4_1,
    });
    expect(ipBlocked.allowed).toBe(false);
    expect(ipBlocked.limitType).toBe('ip_daily');

    // V4 still has IP quota left (only 1 of 3 used)
    expect(
      checkAndConsumeBenchmarkRateLimit({
        ip,
        agentOrModelName: 'Agent-D',
        benchmarkVersion: 'PROFIT_BENCHMARK_V4',
      }).allowed
    ).toBe(true);
  });

  it('10. V4.1 internal baseline receipt verifies, has no memorization-gap fields, and preserves V3/V4 receipts labeled "original scoring"', async () => {
    clearBenchmarkLeaderboardForTest(true);
    const v3Base = ensureTickerVerdictBaselineRun();
    const v4Base = ensureTickerVerdictV4BaselineRun(TEST_SECRET);
    const v41Base = ensureTickerVerdictV4_1BaselineRun(TEST_SECRET);

    expect(v41Base.entry.benchmarkVersion).toBe(PROFIT_BENCHMARK_V4_1);
    expect(v41Base.entry.scoringRulesVersion).toBe(SCORING_RULES_VERSION_V4_1);
    expect(v41Base.entry.verdictBasis).toBe('capped_mean');
    expect(typeof v41Base.entry.verdictSurvivesDropBest).toBe('boolean');
    expect(v41Base.entry.runType).toBe('internal_baseline');
    expect(v41Base.entry.payerWallet).toBeNull();
    expect(v41Base.entry.verified).toBe(false);
    expect(v41Base.entry).not.toHaveProperty('memorizationGapPoints');
    expect(v41Base.entry).not.toHaveProperty('memorizationGapLabel');
    expect(v41Base.entry).not.toHaveProperty('v3Score');
    expect(v41Base.entry).not.toHaveProperty('v4Score');

    expect(v41Base.receipt.scoringRulesVersion).toBe(SCORING_RULES_VERSION_V4_1);
    expect(v41Base.receipt.verdictBasis).toBe('capped_mean');
    expect(v41Base.receipt.verdictSurvivesDropBest).toBe(v41Base.entry.verdictSurvivesDropBest);
    expect(v41Base.receipt.anonymizerVersion).toBe(ANONYMIZER_VERSION);
    expect((await verifyDeliveryReceipt({ receipt: v41Base.receipt })).verified).toBe(true);

    // V3 and V4 receipts have NO scoringRulesVersion and stay valid
    expect(v3Base.receipt.scoringRulesVersion).toBeUndefined();
    expect(v4Base.receipt.scoringRulesVersion).toBeUndefined();
    expect((await verifyDeliveryReceipt({ receipt: v3Base.receipt })).verified).toBe(true);
    expect((await verifyDeliveryReceipt({ receipt: v4Base.receipt })).verified).toBe(true);

    const snapshot = await getLeaderboardSnapshot(50, PROFIT_BENCHMARK_V4_1);
    expect(snapshot.v4?.scoringLabel).toBe(ORIGINAL_SCORING_LABEL);
    expect(snapshot.v3?.scoringLabel).toBe(ORIGINAL_SCORING_LABEL);
    expect(snapshot.v4_1?.scoringRulesVersion).toBe(SCORING_RULES_VERSION_V4_1);

    const meth = buildV4_1Methodology({
      v3BaselineScore: v3Base.entry.score,
      v4BaselineScore: v4Base.entry.score,
      v4_1BaselineScore: v41Base.entry.score,
      v4_1NumericPassed: v41Base.entry.taskTypePassRates?.numeric_precision?.passed,
      v4_1NumericTotal: v41Base.entry.taskTypePassRates?.numeric_precision?.total,
    });
    expect(meth.internalBaselineNote).toContain(v41Base.entry.score.toFixed(2));
  });
});
