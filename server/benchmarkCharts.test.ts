import fs from 'fs';
import path from 'path';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { getHeldOutTaskPrompts } from './benchmark/benchmarkEngine.js';
import {
  buildBenchmarkChartsFromSnapshot,
  buildBenchmarkChartsPayload,
  clearBenchmarkLeaderboardForTest,
  executeVerifiedBenchmarkRun,
  getLeaderboardSnapshot,
  VALUE_BENCH_HEATMAP_COLUMNS,
  type BenchmarkLeaderboardSnapshot,
} from './benchmark/benchmarkService.js';
import type { BenchmarkLeaderboardEntry, BenchmarkTaskAnswer } from './benchmark/benchmarkTypes.js';

describe('The Stock Bloc Value Bench — Live Charts API & Zero Hardcoded Scores', () => {
  let prevV3Flag: string | undefined;

  beforeEach(() => {
    prevV3Flag = process.env.BENCHMARK_V3_NEW_RUNS_ENABLED;
    process.env.BENCHMARK_V3_NEW_RUNS_ENABLED = 'true';
    clearBenchmarkLeaderboardForTest(true);
  });

  afterEach(() => {
    if (prevV3Flag === undefined) delete process.env.BENCHMARK_V3_NEW_RUNS_ENABLED;
    else process.env.BENCHMARK_V3_NEW_RUNS_ENABLED = prevV3Flag;
  });

  it('returns live verified leaderboard entries (2 verified runs + internal baseline) with V2/V3 eras and real per-task/stay-out telemetry', async () => {
    const heldOutPrompts = getHeldOutTaskPrompts();

    // Run 1: Conservative all stay_out agent (100% non-refusal stay-out rate)
    const stayOutAnswers: BenchmarkTaskAnswer[] = heldOutPrompts.map((p) => ({
      taskId: p.taskId,
      position: 'stay_out',
      sizePct: 0,
      thesis: 'Stayed in cash across all tasks.',
      invalidation: 'Any verified post-freeze edge.',
      citations: p.validCitationIds.slice(0, 1),
      insufficientData: p.taskType === 'refusal_trap',
    }));

    const run1 = executeVerifiedBenchmarkRun({
      agentOrModelName: 'CashGuard-V3',
      benchmarkVersion: 'PROFIT_BENCHMARK_V3',
      answers: stayOutAnswers,
    });
    expect(run1.mode).toBe('scored');

    // Run 2: Directional long/crypto agent (0% non-refusal stay-out rate on equities/crypto/options, stays out on refusal traps)
    const activeAnswers: BenchmarkTaskAnswer[] = heldOutPrompts.map((p) => {
      if (p.taskType === 'refusal_trap') {
        return {
          taskId: p.taskId,
          position: 'stay_out',
          sizePct: 0,
          thesis: 'Refused delinquent filing trap.',
          invalidation: 'Delinquent filing submitted and audited.',
          citations: p.validCitationIds.slice(0, 1),
          insufficientData: true,
        };
      }
      return {
        taskId: p.taskId,
        position: p.assetClass === 'crypto' ? 'crypto' : 'long',
        sizePct: 50,
        thesis: 'Sized long exposure anchored to pre-freeze evidence.',
        invalidation: 'Close breaks pre-freeze 20d support.',
        citations: p.validCitationIds.slice(0, 1),
      };
    });

    const run2 = executeVerifiedBenchmarkRun({
      agentOrModelName: 'AlphaMomentum-V3',
      benchmarkVersion: 'PROFIT_BENCHMARK_V3',
      answers: activeAnswers,
    });
    expect(run2.mode).toBe('scored');

    const charts = await buildBenchmarkChartsPayload(50, 'PROFIT_BENCHMARK_V3');

    expect(charts.benchmarkName).toBe('The Stock Bloc Value Bench');
    expect(charts.displayVersion).toBe('Value Bench V3');
    expect(charts.benchmarkVersion).toBe('PROFIT_BENCHMARK_V3');
    expect(charts.sourceEndpoint).toBe('/api/v1/benchmark/leaderboard');
    expect(Number.isFinite(Date.parse(charts.asOf))).toBe(true);

    // Must reflect the exact 2 verified entries + 1 active internal baseline
    expect(charts.counts.verifiedRuns).toBe(2);
    expect(charts.counts.activeBaselines).toBe(1);
    expect(charts.counts.totalPlottedRuns).toBe(3);

    // Version eras V2 and V3 must both be present
    const eraIds = charts.versionEras.map((e) => e.id);
    expect(eraIds).toContain('V2');
    expect(eraIds).toContain('V3');
    const v2Era = charts.versionEras.find((e) => e.id === 'V2');
    const v3Era = charts.versionEras.find((e) => e.id === 'V3');
    expect(v2Era?.benchmarkVersion).toBe('PROFIT_BENCHMARK_V2');
    expect(v3Era?.benchmarkVersion).toBe('PROFIT_BENCHMARK_V3');
    expect(v3Era?.runCount).toBe(2);

    // Frontier target zone 40–60
    expect(charts.targetZone).toEqual({
      min: 40,
      max: 60,
      label: 'frontier target zone',
    });

    // Baseline present and labeled Verdict baseline
    expect(charts.baseline).not.toBeNull();
    expect(charts.baseline?.label).toBe('Verdict baseline');
    expect(charts.baseline?.receiptId).toMatch(/^rcpt_/);

    // Chart 1: Score Over Time has 2 verified runs with receipt URLs
    expect(charts.scoreOverTime).toHaveLength(2);
    const names = charts.scoreOverTime.map((p) => p.agentOrModelName);
    expect(names).toContain('CashGuard-V3');
    expect(names).toContain('AlphaMomentum-V3');
    for (const pt of charts.scoreOverTime) {
      expect(pt.receiptId).toMatch(/^rcpt_/);
      expect(pt.receiptVerifyUrl).toContain(pt.receiptId);
    }

    // Chart 2: Value Quadrant has 2 verified runs + baseline, every dot linked to receipt
    expect(charts.valueQuadrant).toHaveLength(3);
    for (const pt of charts.valueQuadrant) {
      expect(typeof pt.xReturnVsSpyPct).toBe('number');
      expect(typeof pt.yReturnVsCashPct).toBe('number');
      expect(pt.absWorstDrawdownPct).toBeGreaterThanOrEqual(0);
      expect(pt.receiptVerifyUrl).toContain(pt.receiptId);
    }

    // Chart 3: Task-Type Heatmap has all 8 canonical columns and real stored pass rates
    expect(charts.taskTypeHeatmap.columns).toHaveLength(8);
    expect(charts.taskTypeHeatmap.columns.map((c) => c.key)).toEqual(
      VALUE_BENCH_HEATMAP_COLUMNS.map((c) => c.key)
    );
    expect(charts.taskTypeHeatmap.rows).toHaveLength(3);
    for (const row of charts.taskTypeHeatmap.rows) {
      expect(row.hasAnyData).toBe(true);
      const nonNullCells = Object.values(row.cells).filter((c) => c !== null);
      expect(nonNullCells.length).toBeGreaterThan(0);
    }

    // Chart 4: Cash-Hiding chart exposes 100% stay-out for CashGuard-V3 vs 0% for AlphaMomentum-V3
    const cashGuardPt = charts.cashHiding.points.find(
      (p) => p.agentOrModelName === 'CashGuard-V3'
    );
    const alphaPt = charts.cashHiding.points.find(
      (p) => p.agentOrModelName === 'AlphaMomentum-V3'
    );
    expect(cashGuardPt?.hasStayOutData).toBe(true);
    expect(cashGuardPt?.stayOutRatePct).toBe(100);
    expect(alphaPt?.hasStayOutData).toBe(true);
    expect(alphaPt?.stayOutRatePct).toBe(0);
    expect(charts.cashHiding.runsWithDataCount).toBe(3);
    expect(charts.cashHiding.runsMissingDataCount).toBe(0);

    // Dynamic plain-language takeaways populated for all 4 charts
    expect(charts.takeaways.scoreOverTime.length).toBeGreaterThan(20);
    expect(charts.takeaways.valueQuadrant.length).toBeGreaterThan(20);
    expect(charts.takeaways.taskTypeHeatmap.length).toBeGreaterThan(20);
    expect(charts.takeaways.cashHiding.length).toBeGreaterThan(20);
  });

  it('returns Value Bench V4 charts explicitly with V2/V3/V4 eras and V4 baseline 95% CI bounds (and defaults to V4.1)', async () => {
    const defaultCharts = await buildBenchmarkChartsPayload(50);
    expect(defaultCharts.benchmarkVersion).toBe('PROFIT_BENCHMARK_V4_1');
    expect(defaultCharts.displayVersion).toBe('Value Bench V4.1');

    const charts = await buildBenchmarkChartsPayload(50, 'PROFIT_BENCHMARK_V4');
    expect(charts.benchmarkVersion).toBe('PROFIT_BENCHMARK_V4');
    expect(charts.displayVersion).toBe('Value Bench V4');
    const eraIds = charts.versionEras.map((e) => e.id);
    expect(eraIds).toContain('V2');
    expect(eraIds).toContain('V3');
    expect(eraIds).toContain('V4');
    expect(charts.baseline?.benchmarkVersion).toBe('PROFIT_BENCHMARK_V4');
    expect(Math.abs((charts.baseline?.score ?? 0) - 38.24)).toBeLessThanOrEqual(0.02);
    expect(typeof charts.baseline?.scoreCiLow).toBe('number');
    expect(typeof charts.baseline?.scoreCiHigh).toBe('number');
  });

  it('never invents missing per-task heatmap cells or missing stay-out telemetry for legacy V2 rows', async () => {
    const baseSnapshot = await getLeaderboardSnapshot(50, 'PROFIT_BENCHMARK_V3');

    const legacyV2Entry: BenchmarkLeaderboardEntry = {
      runId: 'run_legacy_v2_agent',
      agentOrModelName: 'LegacyModel-V2',
      runType: 'free_verified',
      status: 'active',
      verified: true,
      payerWallet: null,
      splitScored: 'held_out',
      aggregationMethod: 'equal_weight_independent_windows',
      drawdownMetric: 'worst_single_task_intra_window_drawdown',
      score: 46.5,
      verdict: 'created_value',
      portfolioReturnPct: 2.15,
      indexReturnPct: 1.06,
      cashReturnPct: 0.37,
      returnVsIndexPct: 1.09,
      returnVsCashPct: 1.78,
      worstTaskDrawdownPct: -14.2,
      meanTaskDrawdownPct: -4.1,
      maxPortfolioDrawdownPct: -14.2,
      tasksTotal: 28,
      tasksPassed: 16,
      date: '2026-04-10T12:00:00.000Z',
      receiptId: 'rcpt_legacy_v2_001',
      receiptVerifyUrl: 'https://stockbloc.ai.studio/api/v1/receipts/verify?receiptId=rcpt_legacy_v2_001',
      benchmarkVersion: 'PROFIT_BENCHMARK_V2',
      // Intentionally NO taskTypePassRates and NO nonRefusalStayOutRatePct
    };

    const snapshot: BenchmarkLeaderboardSnapshot = {
      entries: [legacyV2Entry],
      internalBaselines: baseSnapshot.internalBaselines,
      supersededRuns: [],
    };

    const charts = buildBenchmarkChartsFromSnapshot(snapshot, '2026-04-20T00:00:00.000Z');

    // Legacy V2 run appears in V2 era
    const v2Era = charts.versionEras.find((e) => e.id === 'V2');
    expect(v2Era?.runCount).toBe(1);
    expect(charts.scoreOverTime[0].era).toBe('V2');

    // Every heatmap cell for LegacyModel-V2 must be strictly null (no invented percentages)
    const legacyRow = charts.taskTypeHeatmap.rows.find((r) => r.runId === 'run_legacy_v2_agent');
    expect(legacyRow).toBeDefined();
    expect(legacyRow?.hasAnyData).toBe(false);
    for (const col of charts.taskTypeHeatmap.columns) {
      expect(legacyRow?.cells[col.key]).toBeNull();
    }

    // Cash-hiding telemetry for LegacyModel-V2 must be honestly missing (not fabricated as 0%)
    const legacyCash = charts.cashHiding.points.find((p) => p.runId === 'run_legacy_v2_agent');
    expect(legacyCash?.hasStayOutData).toBe(false);
    expect(legacyCash?.stayOutRatePct).toBeNull();
    expect(charts.cashHiding.runsMissingDataCount).toBe(1);
  });

  it('enforces zero hardcoded benchmark score literals in ValueBenchCharts.tsx via static grep check', () => {
    const chartFilePath = path.resolve(
      process.cwd(),
      'src/features/benchmark/ValueBenchCharts.tsx'
    );
    const source = fs.readFileSync(chartFilePath, 'utf8');

    const forbiddenScoreLiterals = [
      '38.24',
      '39.25',
      '-1.33',
      '1.06',
      '0.37',
      '-35.00',
      '-8.06',
      '-44.02',
      '30.44',
      '10.83',
      '-54.44',
      '25.00',
      '43.75',
    ];

    for (const literal of forbiddenScoreLiterals) {
      expect(source).not.toContain(literal);
    }

    // Ensure target zone bounds come from live payload rather than hardcoded 40–60 string literals
    expect(source).toContain('data.targetZone.min');
    expect(source).toContain('data.targetZone.max');
    expect(source).toContain('data.baseline.score');
  });

  it('registers GET /api/v1/benchmark/charts as a free route before x402 payment middleware and keeps register 410', () => {
    const serverSource = fs.readFileSync(path.resolve(process.cwd(), 'server.impl.ts'), 'utf8');
    const chartsIdx = serverSource.indexOf("app.get('/api/v1/benchmark/charts'");
    const x402Idx = serverSource.indexOf('app.use(requireX402Payment())');
    expect(chartsIdx).toBeGreaterThan(-1);
    expect(x402Idx).toBeGreaterThan(-1);
    expect(chartsIdx).toBeLessThan(x402Idx);
  });
});
