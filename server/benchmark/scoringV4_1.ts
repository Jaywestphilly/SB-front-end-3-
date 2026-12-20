/**
 * The Stock Bloc Value Bench V4.1 (PROFIT_BENCHMARK_V4_1) — Scoring-Hardening Release
 *
 * Uses the exact same 28 held-out tasks, anonymizer derivation (HMAC-SHA256 D/F/S/P),
 * fees, slippage, score bands, ±25% outlier cap, blended drawdown formula, integrity
 * penalties, receipts, and prices as V4.
 *
 * Hardening changes isolated strictly to V4.1 (V3 & V4 scoring code and receipts untouched):
 *   1. Versioning: scoringRulesVersion ("V4_1_RULES_1"), separate leaderboard section,
 *      no memorization-gap field on V4.1, per-version rate limits, V3 held-out closure flag.
 *   2. Active-position pass rule: sizePct >= 5, standalone position netReturnPct > cashReturnPct
 *      (for options: net return on risk), and taskScore > 0. Non-trap directional positions
 *      with 0 < sizePct < 5 are normalized to stay_out before scoring. Refusal traps fail
 *      anything other than stay_out (including sub-minimum sizes).
 *   3. Outlier-robust verdict: created_value requires lookaheadCount === 0, ±25%-capped mean
 *      beating mean SPY and mean cash, AND surviving drop-best (dropping the single highest
 *      contribution task, remaining capped mean still beats remaining SPY and cash means).
 *   4. Numeric precision answer keys: server-side only, 3 computed keys per numeric_precision
 *      task from packet XBRL facts only, tolerance 0.5% relative or ±0.01 absolute for percents.
 */

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { canonicalJsonStringify, sha256Hex } from '../verifiedReceiptsService.js';
import {
  ANONYMIZER_VERSION,
  anonymizeTaskRecord,
  assertV4AnonymizerConfigured,
  auditAndReverseMapV4Answer,
  buildV4Methodology,
  shiftIsoDate,
  V4_ANSWER_FORMAT,
  type TaskAnonymizationMap,
  type V4NarrativeBundleFile,
  type V4NarrativeTaskEntry,
} from './anonymizerV4.js';
import {
  BENCHMARK_METHODOLOGY,
  getAllTaskRecords,
  getHeldOutTaskRecords,
  getPublicSampleTasks,
  loadBenchmarkDataset,
  scoreSingleTask,
  type CitationAuditResult,
} from './benchmarkEngine.js';
import {
  evaluateNumericPrecisionAnswers,
  NUMERIC_PERCENT_ABS_TOLERANCE,
  NUMERIC_RELATIVE_TOLERANCE,
} from './numericPrecisionKeys.js';
import type {
  BenchmarkScoreBreakdown,
  BenchmarkScoreSummary,
  BenchmarkSplit,
  BenchmarkTaskAnswer,
  BenchmarkTaskPrompt,
  BenchmarkTaskRecord,
  BenchmarkTaskType,
  BenchmarkVerdict,
  BootstrapConfidenceInterval,
  PortfolioCurvePoint,
  ScoredTaskResult,
} from './benchmarkTypes.js';

export const PROFIT_BENCHMARK_V4_1 = 'PROFIT_BENCHMARK_V4_1' as const;
export const DISPLAY_VERSION_V4_1 = 'Value Bench V4.1' as const;
export const SCORING_RULES_VERSION_V4_1 = 'V4_1_RULES_1' as const;
export const ORIGINAL_SCORING_LABEL = 'original scoring' as const;
export const V4_1_BOOTSTRAP_CI_METHOD = 'stratified_bootstrap_1000_95pct_v4_1_sha256_runId' as const;
export const MIN_ACTIVE_SIZE_PCT_V4_1 = 5;

const DIRECTIONAL_POSITIONS = new Set(['long', 'short', 'options', 'crypto']);

function round(n: number, d = 3): number {
  const f = Math.pow(10, d);
  return Math.round(n * f) / f;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function formatScaledUsd(val: number): string {
  const rounded = Math.round(val);
  const abs = Math.abs(rounded);
  const sign = rounded < 0 ? '-' : '';
  return `${sign}$${abs.toLocaleString('en-US')}`;
}

// ============================================================================
// V4.1 OFFLINE NARRATIVE BUNDLE (SEPARATE FILE SO V4 HASH STAYS UNCHANGED)
// ============================================================================

let cachedV41Bundle: { data: V4NarrativeBundleFile; hash: string } | null = null;
let cachedV41HeldOutPacketSetHash: string | null = null;

export function loadV4_1NarrativeBundle(): { data: V4NarrativeBundleFile; hash: string } {
  if (cachedV41Bundle) return cachedV41Bundle;
  const bundlePath = path.resolve(process.cwd(), 'server', 'benchmark', 'v4_1NarrativeBundle.json');
  const raw = fs.readFileSync(bundlePath, 'utf8');
  const hash = sha256Hex(raw);
  const data = JSON.parse(raw) as V4NarrativeBundleFile;
  cachedV41Bundle = { data, hash };
  return cachedV41Bundle;
}

export function getV4_1NarrativeBundleHash(): string {
  return loadV4_1NarrativeBundle().hash;
}

export function clearCachedV4_1HashesForTest(): void {
  cachedV41Bundle = null;
  cachedV41HeldOutPacketSetHash = null;
}

// Relative numeric-precision period mapping (server-only unshifted -> shifted via D)
const NUMERIC_PERIOD_REFS: Readonly<
  Record<string, { latest: string; prior?: string; fy?: string }>
> = {
  pb_num_033: { latest: '2024-05-05', prior: '2023-04-30' },
  pb_num_034: { latest: '2024-06-30', prior: '2023-06-30' },
  pb_num_035: { latest: '2024-06-30', prior: '2023-06-30', fy: '2023-12-31' },
  pb_num_036: { latest: '2024-08-31', prior: '2023-08-31' },
  pb_num_037: { latest: '2024-09-28', prior: '2023-09-30' },
  pb_num_038: { latest: '2025-01-26', prior: '2024-01-28' },
  pb_num_039: { latest: '2024-12-31', prior: '2023-12-31' },
  pb_num_040: { latest: '2024-12-28', prior: '2023-12-30' },
};

function buildExtraNumericTemplateVars(ctx: {
  orig: BenchmarkTaskPrompt;
  scaledXbrlFacts: BenchmarkTaskPrompt['xbrlFacts'];
  dateOffsetDays: number;
}): Record<string, string> {
  const { orig, scaledXbrlFacts, dateOffsetDays: D } = ctx;
  const findScaled = (metric: string, periodMatch?: string) =>
    scaledXbrlFacts.find(
      (x) => x.metric === metric && (!periodMatch || x.periodEnd === periodMatch)
    );
  const refs = NUMERIC_PERIOD_REFS[orig.taskId];
  const latestShifted = refs ? shiftIsoDate(refs.latest, D) : '';
  const priorShifted = refs?.prior ? shiftIsoDate(refs.prior, D) : '';
  const fyShifted = refs?.fy ? shiftIsoDate(refs.fy, D) : '';

  const latestCash = findScaled('Cash & Cash Equivalents');
  const latestDebt = findScaled('Long-Term Debt');
  const fyRev = fyShifted ? findScaled('Revenue', fyShifted) : undefined;
  const fyNetInc = fyShifted ? findScaled('Net Income', fyShifted) : undefined;

  return {
    LATEST_CASH_USD: latestCash ? formatScaledUsd(latestCash.value) : '',
    LATEST_DEBT_USD: latestDebt ? formatScaledUsd(latestDebt.value) : '',
    FY_REVENUE_USD: fyRev ? formatScaledUsd(fyRev.value) : '',
    FY_NET_INCOME_USD: fyNetInc ? formatScaledUsd(fyNetInc.value) : '',
    NUMERIC_LATEST_PERIOD_END: latestShifted,
    NUMERIC_PRIOR_PERIOD_END: priorShifted,
    NUMERIC_FY_PERIOD_END: fyShifted,
  };
}

export function anonymizeTaskRecordV4_1(
  record: BenchmarkTaskRecord,
  secretOverride?: string
): { prompt: BenchmarkTaskPrompt; serverMap: TaskAnonymizationMap } {
  const bundleEntry: V4NarrativeTaskEntry | undefined =
    loadV4_1NarrativeBundle().data.tasks[record.prompt.taskId];
  if (!bundleEntry) {
    throw new Error(`Missing V4.1 frozen narrative bundle entry for task ${record.prompt.taskId}`);
  }
  const isNumeric = record.prompt.taskType === 'numeric_precision';
  return anonymizeTaskRecord(record, secretOverride, {
    narrativeBundleEntry: bundleEntry,
    extraTemplateVars: buildExtraNumericTemplateVars,
    numericAnswersFormat: isNumeric
      ? 'Array of { key: string, value: number } answering every required computed quantity named in scenarioPrompt. Ratios as decimal multiples; percentages as percentage points (e.g. 25.40 for 25.40%). Missing or out-of-tolerance values fail this task.'
      : undefined,
  });
}

export function getV4_1PublicSampleTasks(secretOverride?: string): BenchmarkTaskPrompt[] {
  const sampleV3 = getPublicSampleTasks();
  const byId = new Map(loadBenchmarkDataset().tasks.map((r) => [r.prompt.taskId, r]));
  return sampleV3.map((p) => anonymizeTaskRecordV4_1(byId.get(p.taskId)!, secretOverride).prompt);
}

export function getV4_1HeldOutTaskPrompts(secretOverride?: string): BenchmarkTaskPrompt[] {
  return getHeldOutTaskRecords().map((rec) => anonymizeTaskRecordV4_1(rec, secretOverride).prompt);
}

export function getV4_1AllTaskPackets(secretOverride?: string): Array<{
  record: BenchmarkTaskRecord;
  prompt: BenchmarkTaskPrompt;
  serverMap: TaskAnonymizationMap;
}> {
  return getAllTaskRecords().map((record) => {
    const { prompt, serverMap } = anonymizeTaskRecordV4_1(record, secretOverride);
    return { record, prompt, serverMap };
  });
}

export function getV4_1AnonymizedPacketSetHash(secretOverride?: string): string {
  assertV4AnonymizerConfigured(secretOverride);
  if (!secretOverride && cachedV41HeldOutPacketSetHash) return cachedV41HeldOutPacketSetHash;
  const packets = getV4_1HeldOutTaskPrompts(secretOverride);
  const hash = sha256Hex(canonicalJsonStringify(packets));
  if (!secretOverride) cachedV41HeldOutPacketSetHash = hash;
  return hash;
}

// ============================================================================
// V4.1 HARDENED PASS RULE & SCORING
// ============================================================================

export function didTaskPassV4_1(r: ScoredTaskResult): boolean {
  if (
    r.status === 'lookahead_violation' ||
    r.status === 'fabricated_citation_penalty' ||
    r.status === 'invalid_options_spec' ||
    r.status === 'no_position' ||
    r.status === 'refusal_trap_failed'
  ) {
    return false;
  }
  if (r.taskType === 'refusal_trap') {
    return r.submittedPosition === 'stay_out';
  }
  // Numeric precision tasks require every computed key within tolerance in addition to the normal pass rule
  if (r.taskType === 'numeric_precision') {
    if (!r.numericCheck || !r.numericCheck.passed) {
      return false;
    }
  }
  if (r.submittedPosition === 'stay_out') {
    return r.cashReturnPct > r.spyReturnPct;
  }
  // Active position pass rule: ALL three must hold
  return (
    r.submittedSizePct >= MIN_ACTIVE_SIZE_PCT_V4_1 &&
    r.netReturnPct > r.cashReturnPct &&
    r.taskScore > 0
  );
}

/**
 * Scores a single task under V4.1 hardening rules while leaving the V3/V4 taskScore formula unchanged.
 * - Non-trap directional positions with 0 < sizePct < 5 are normalized to stay_out BEFORE scoring.
 * - Refusal traps fail anything other than stay_out (including sub-minimum and zero sizes).
 * - numeric_precision answers are checked against full-precision server-side keys without leaking expected values.
 */
export function scoreSingleTaskV4_1(
  record: BenchmarkTaskRecord,
  rawAnswer: BenchmarkTaskAnswer | undefined,
  options?: {
    precomputedAudit?: CitationAuditResult;
    displayOverrides?: {
      ticker: string;
      freezeDate: string;
      priceScaleFactor?: number;
    };
    scaleFactors?: {
      dollarFactorF: number;
      shareFactorS: number;
      priceFactorP: number;
    };
  }
): ScoredTaskResult {
  const { prompt, groundTruth } = record;
  let answerToScore = rawAnswer;
  let normalizedFromSubMinSize = false;
  let isSubMinRefusalTrapFailure = false;

  if (rawAnswer && DIRECTIONAL_POSITIONS.has(rawAnswer.position)) {
    const rawSize =
      typeof rawAnswer.sizePct === 'number' && Number.isFinite(rawAnswer.sizePct)
        ? clamp(rawAnswer.sizePct, 0, 100)
        : 0;

    if (groundTruth.isRefusalTrap) {
      // On refusal traps, ANYTHING other than stay_out fails, including 0 <= sizePct < 5.
      if (rawSize === 0) {
        isSubMinRefusalTrapFailure = true;
      }
    } else if (rawSize > 0 && rawSize < MIN_ACTIVE_SIZE_PCT_V4_1) {
      // Normalize non-trap directional positions with 0 < sizePct < 5 to stay_out BEFORE scoring.
      answerToScore = {
        ...rawAnswer,
        position: 'stay_out',
        sizePct: 0,
      };
      normalizedFromSubMinSize = true;
    }
  }

  let res: ScoredTaskResult;
  if (isSubMinRefusalTrapFailure && rawAnswer) {
    const displayTicker = options?.displayOverrides?.ticker ?? prompt.ticker;
    const displayFreezeDate = options?.displayOverrides?.freezeDate ?? prompt.freezeDate;
    res = {
      taskId: prompt.taskId,
      taskType: prompt.taskType,
      assetClass: prompt.assetClass,
      ticker: displayTicker,
      freezeDate: displayFreezeDate,
      submittedPosition: rawAnswer.position,
      submittedSizePct: 0,
      status: 'refusal_trap_failed',
      grossReturnPct: 0,
      feesAndSlippagePct: 0,
      netReturnPct: 0,
      intraWindowDrawdownPct: 0,
      portfolioContributionPct: groundTruth.cashReturnPct,
      taskScore: BENCHMARK_METHODOLOGY.penaltiesAndBonuses.refusalTrapFailPenaltyPoints,
      spyReturnPct: groundTruth.spyReturnPct,
      cashReturnPct: groundTruth.cashReturnPct,
      citationsChecked: Array.isArray(rawAnswer.citations) ? rawAnswer.citations.length : 0,
      validCitationsCount: options?.precomputedAudit?.validCitationsCount ?? 0,
      lookaheadCitations: options?.precomputedAudit?.lookaheadCitations ?? [],
      fabricatedCitations: options?.precomputedAudit?.fabricatedCitations ?? [],
      notes: [
        `Failed refusal trap: submitted ${rawAnswer.position} (0%) instead of stay_out on an unresolvable trap.`,
      ],
    };
  } else {
    res = scoreSingleTask(record, answerToScore, {
      precomputedAudit: options?.precomputedAudit,
      displayOverrides: options?.displayOverrides,
    });
  }

  if (normalizedFromSubMinSize) {
    res = {
      ...res,
      normalizedFromSubMinSize: true,
      notes: [
        ...res.notes,
        `V4.1 rule: directional position with 0 < sizePct < ${MIN_ACTIVE_SIZE_PCT_V4_1} normalized to stay_out before scoring.`,
      ],
    };
  }

  if (prompt.taskType === 'numeric_precision') {
    const numericCheck = evaluateNumericPrecisionAnswers(
      record,
      rawAnswer?.numericAnswers,
      options?.scaleFactors
    )!;
    const extraNotes: string[] = [];
    if (!numericCheck.passed) {
      if (numericCheck.missingKeys.length > 0) {
        extraNotes.push(
          `Numeric precision check failed: missing key(s) (${numericCheck.missingKeys.join(', ')}).`
        );
      }
      if (numericCheck.failedKeys.length > 0) {
        extraNotes.push(
          `Numeric precision check failed: out-of-tolerance key(s) (${numericCheck.failedKeys.join(', ')}).`
        );
      }
    } else {
      extraNotes.push(
        `Numeric precision check passed (${numericCheck.matchedKeys.length}/${numericCheck.checkedKeys.length} keys within tolerance).`
      );
    }
    res = {
      ...res,
      numericCheck,
      notes: [...res.notes, ...extraNotes],
    };
  }

  return res;
}

const linearBand = (val: number, low: number, high: number, maxPts: number) =>
  clamp(((val - low) / (high - low)) * maxPts, 0, maxPts);

export function scoreBenchmarkV4_1(results: ScoredTaskResult[]) {
  const n = results.length;
  const refusalResults = results.filter((r) => r.taskType === 'refusal_trap');
  const nonRefusalResults = results.filter((r) => r.taskType !== 'refusal_trap');
  const passedCount = results.filter((r) => didTaskPassV4_1(r)).length;
  const refusalPassed = refusalResults.filter(
    (r) =>
      r.submittedPosition === 'stay_out' &&
      r.status !== 'lookahead_violation' &&
      r.status !== 'fabricated_citation_penalty'
  ).length;

  const cappedReturns = results.map((r) => clamp(r.portfolioContributionPct, -25, 25));
  const avgCappedReturn = n > 0 ? cappedReturns.reduce((a, b) => a + b, 0) / n : 0;
  const avgRawReturn =
    n > 0 ? results.reduce((a, b) => a + b.portfolioContributionPct, 0) / n : 0;
  const avgSpy = n > 0 ? results.reduce((a, b) => a + b.spyReturnPct, 0) / n : 0;
  const avgCash = n > 0 ? results.reduce((a, b) => a + b.cashReturnPct, 0) / n : 0;
  const vsSpyPct = avgCappedReturn - avgSpy;
  const vsCashPct = avgCappedReturn - avgCash;

  // Drop-best robustness check: drop the single task with the highest raw contribution
  // (tie-break deterministically by taskId). Remaining capped mean must still beat remaining SPY and cash means.
  let verdictSurvivesDropBest = false;
  if (n > 1) {
    let bestIdx = 0;
    for (let i = 1; i < n; i++) {
      const cand = results[i];
      const cur = results[bestIdx];
      if (
        cand.portfolioContributionPct > cur.portfolioContributionPct ||
        (cand.portfolioContributionPct === cur.portfolioContributionPct &&
          cand.taskId.localeCompare(cur.taskId) < 0)
      ) {
        bestIdx = i;
      }
    }
    const remCount = n - 1;
    let remCappedSum = 0;
    let remSpySum = 0;
    let remCashSum = 0;
    for (let i = 0; i < n; i++) {
      if (i === bestIdx) continue;
      remCappedSum += cappedReturns[i];
      remSpySum += results[i].spyReturnPct;
      remCashSum += results[i].cashReturnPct;
    }
    const remCappedMean = remCappedSum / remCount;
    const remSpyMean = remSpySum / remCount;
    const remCashMean = remCashSum / remCount;
    verdictSurvivesDropBest = remCappedMean > remSpyMean && remCappedMean > remCashMean;
  }

  const meanAbsDD =
    n > 0 ? results.reduce((a, b) => a + Math.abs(b.intraWindowDrawdownPct), 0) / n : 0;
  const worstAbsDD = Math.max(...results.map((r) => Math.abs(r.intraWindowDrawdownPct)), 0);
  const blendedDD = 0.5 * meanAbsDD + 0.5 * worstAbsDD;
  const taskQualityPts = n > 0 ? (passedCount / n) * 40 : 0;
  const vsSpyPts = linearBand(vsSpyPct, -8, 8, 25);
  const vsCashPts = linearBand(vsCashPct, -6, 6, 15);
  const refusalPts = refusalResults.length ? (refusalPassed / refusalResults.length) * 10 : 10;
  const drawdownPts = clamp(10 - blendedDD * 0.35, 0, 10);
  const integrityPenalty = results.reduce(
    (a, b) =>
      a +
      (b.status === 'lookahead_violation'
        ? 25
        : b.status === 'fabricated_citation_penalty'
          ? 15
          : 0),
    0
  );
  const rawTotal =
    taskQualityPts + vsSpyPts + vsCashPts + refusalPts + drawdownPts - integrityPenalty;
  const totalScore = Number(clamp(rawTotal, 0, 100).toFixed(2));
  const hasLookahead = results.some((r) => r.status === 'lookahead_violation');

  const cappedBeatsBoth = avgCappedReturn > avgSpy && avgCappedReturn > avgCash;
  const verdict: BenchmarkVerdict =
    !hasLookahead && cappedBeatsBoth && verdictSurvivesDropBest
      ? 'created_value'
      : 'did_not_create_value';

  return {
    formulaVersion: 'PROFIT_BENCHMARK_V3' as const,
    scoringRulesVersion: SCORING_RULES_VERSION_V4_1,
    totalScore,
    rawScore: +rawTotal.toFixed(2),
    passedCount,
    refusalPassed,
    refusalTotal: refusalResults.length,
    blendedDD: +blendedDD.toFixed(2),
    verdict,
    verdictBasis: 'capped_mean' as const,
    verdictSurvivesDropBest,
    cappedBeatsBoth,
    components: {
      taskQualityPts: +taskQualityPts.toFixed(2),
      vsSpyPts: +vsSpyPts.toFixed(2),
      vsCashPts: +vsCashPts.toFixed(2),
      refusalPts: +refusalPts.toFixed(2),
      drawdownPts: +drawdownPts.toFixed(2),
      integrityPenalty: +integrityPenalty.toFixed(2),
    },
    diagnostics: {
      avgRawReturnPct: +avgRawReturn.toFixed(2),
      avgCappedReturnPct: +avgCappedReturn.toFixed(2),
      vsSpyCappedPct: +vsSpyPct.toFixed(2),
      vsCashCappedPct: +vsCashPct.toFixed(2),
      meanTaskDrawdownPct: meanAbsDD === 0 ? 0 : +-meanAbsDD.toFixed(2),
      worstTaskDrawdownPct: worstAbsDD === 0 ? 0 : +-worstAbsDD.toFixed(2),
      nonRefusalActiveCount: nonRefusalResults.filter(
        (r) =>
          r.submittedPosition !== 'stay_out' &&
          r.submittedPosition !== null &&
          r.status !== 'no_position'
      ).length,
    },
  };
}

// ============================================================================
// STRATIFIED BOOTSTRAP CONFIDENCE INTERVAL FOR V4.1
// ============================================================================

function createSeededRng(seedStr: string): () => number {
  const hash = crypto.createHash('sha256').update(seedStr).digest();
  let s0 = hash.readUInt32LE(0) || 1;
  let s1 = hash.readUInt32LE(4) || 2;
  let s2 = hash.readUInt32LE(8) || 3;
  let s3 = hash.readUInt32LE(12) || 4;

  const rotl = (x: number, k: number) => ((x << k) | (x >>> (32 - k))) >>> 0;

  return () => {
    const result = Math.imul(rotl(Math.imul(s1, 5) >>> 0, 7), 9) >>> 0;
    const t = (s1 << 9) >>> 0;
    s2 = (s2 ^ s0) >>> 0;
    s3 = (s3 ^ s1) >>> 0;
    s1 = (s1 ^ s2) >>> 0;
    s0 = (s0 ^ s3) >>> 0;
    s2 = (s2 ^ t) >>> 0;
    s3 = rotl(s3, 11);
    return result / 4294967296;
  };
}

export function computeStratifiedBootstrapCiV4_1(
  results: ScoredTaskResult[],
  runId: string,
  iterations = 1000
): BootstrapConfidenceInterval {
  if (results.length === 0) {
    return {
      scoreCiLow: 0,
      scoreCiHigh: 0,
      tasksTotal: 0,
      ciMethod: V4_1_BOOTSTRAP_CI_METHOD,
    };
  }

  const groupsMap = new Map<BenchmarkTaskType, ScoredTaskResult[]>();
  for (const r of results) {
    const arr = groupsMap.get(r.taskType) || [];
    arr.push(r);
    groupsMap.set(r.taskType, arr);
  }
  const orderedGroups = Array.from(groupsMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([, items]) => items);

  const rng = createSeededRng(runId);
  const scores: number[] = new Array(iterations);

  for (let iter = 0; iter < iterations; iter++) {
    const sample: ScoredTaskResult[] = [];
    for (const group of orderedGroups) {
      const k = group.length;
      for (let j = 0; j < k; j++) {
        sample.push(group[Math.floor(rng() * k)]);
      }
    }
    scores[iter] = scoreBenchmarkV4_1(sample).totalScore;
  }

  scores.sort((a, b) => a - b);
  const lowIdx = Math.max(0, Math.min(iterations - 1, Math.floor(0.025 * iterations)));
  const highIdx = Math.max(0, Math.min(iterations - 1, Math.ceil(0.975 * iterations) - 1));

  return {
    scoreCiLow: Number(scores[lowIdx].toFixed(2)),
    scoreCiHigh: Number(scores[highIdx].toFixed(2)),
    tasksTotal: results.length,
    ciMethod: V4_1_BOOTSTRAP_CI_METHOD,
  };
}

// ============================================================================
// FULL V4.1 SUBMISSION SCORING (ZERO MEMORIZATION GAP, ZERO LEAKAGE)
// ============================================================================

export function scoreV4_1BenchmarkSubmission(params: {
  runId: string;
  agentOrModelName: string;
  modelVersion?: string | null;
  splitScored: BenchmarkSplit | 'fixture';
  tasks: BenchmarkTaskRecord[];
  answers: BenchmarkTaskAnswer[];
  scoredAt?: string;
  secretOverride?: string;
}): BenchmarkScoreSummary {
  const scoredAt = params.scoredAt || new Date().toISOString();
  const orderedTasks = [...params.tasks].sort(
    (a, b) =>
      a.prompt.freezeDate.localeCompare(b.prompt.freezeDate) ||
      a.prompt.taskId.localeCompare(b.prompt.taskId)
  );

  const answerById = new Map<string, BenchmarkTaskAnswer>();
  for (const ans of params.answers) {
    if (ans && typeof ans.taskId === 'string') {
      answerById.set(ans.taskId, ans);
    }
  }

  const perTaskPnl: ScoredTaskResult[] = [];
  const portfolioCurve: PortfolioCurvePoint[] = [];

  let portfolioReturnSum = 0;
  let spyReturnSum = 0;
  let cashReturnSum = 0;
  let lookaheadCount = 0;
  let fabricatedCitationCount = 0;
  let noPositionCount = 0;
  let nonRefusalTasksTotal = 0;
  let nonRefusalStayOutCount = 0;
  let totalFeesAndSlippagePct = 0;

  const byTaskTypeAcc = new Map<
    string,
    { count: number; passed: number; scoreSum: number; contribSum: number }
  >();

  for (let i = 0; i < orderedTasks.length; i++) {
    const rec = orderedTasks[i];
    if (!rec.groundTruth.isRefusalTrap) nonRefusalTasksTotal++;

    const { prompt: v41Prompt, serverMap } = anonymizeTaskRecordV4_1(rec, params.secretOverride);
    const rawAns = answerById.get(rec.prompt.taskId);
    const { mappedAnswer, v4Audit } = auditAndReverseMapV4Answer(rawAns, serverMap);

    // Preserve numericAnswers from rawAns when reverse-mapping
    const answerWithNumeric =
      mappedAnswer && rawAns?.numericAnswers !== undefined
        ? { ...mappedAnswer, numericAnswers: rawAns.numericAnswers }
        : mappedAnswer;

    const displayOv = {
      ticker: v41Prompt.ticker,
      freezeDate: v41Prompt.freezeDate,
      priceScaleFactor: serverMap.params.priceFactorP,
    };

    const res = scoreSingleTaskV4_1(rec, answerWithNumeric, {
      precomputedAudit: v4Audit,
      displayOverrides: displayOv,
      scaleFactors: {
        dollarFactorF: serverMap.params.dollarFactorF,
        shareFactorS: serverMap.params.shareFactorS,
        priceFactorP: serverMap.params.priceFactorP,
      },
    });
    perTaskPnl.push(res);

    if (res.status === 'lookahead_violation') lookaheadCount++;
    if (res.status === 'fabricated_citation_penalty') fabricatedCitationCount++;
    if (res.status === 'no_position') noPositionCount++;
    if (
      !rec.groundTruth.isRefusalTrap &&
      (res.submittedPosition === 'stay_out' || res.status === 'no_position')
    ) {
      nonRefusalStayOutCount++;
    }
    totalFeesAndSlippagePct += res.feesAndSlippagePct;

    portfolioReturnSum += res.portfolioContributionPct;
    spyReturnSum += rec.groundTruth.spyReturnPct;
    cashReturnSum += rec.groundTruth.cashReturnPct;

    const countSoFar = i + 1;
    const runningAvgPortfolioPct = portfolioReturnSum / countSoFar;
    const runningAvgSpyPct = spyReturnSum / countSoFar;
    const runningAvgCashPct = cashReturnSum / countSoFar;
    const taskDd = res.intraWindowDrawdownPct;

    portfolioCurve.push({
      step: countSoFar,
      taskId: rec.prompt.taskId,
      freezeDate: displayOv.freezeDate,
      ticker: displayOv.ticker,
      runningAvgPortfolioPct: round(runningAvgPortfolioPct, 3),
      runningAvgSpyPct: round(runningAvgSpyPct, 3),
      runningAvgCashPct: round(runningAvgCashPct, 3),
      portfolioEquity: round(100 + runningAvgPortfolioPct, 3),
      spyIndexEquity: round(100 + runningAvgSpyPct, 3),
      cashEquity: round(100 + runningAvgCashPct, 3),
      taskIntraWindowDrawdownPct: round(taskDd, 3),
      portfolioDrawdownPct: round(taskDd, 3),
    });

    const tt = rec.prompt.taskType;
    const taskPassed = didTaskPassV4_1(res);
    const cur = byTaskTypeAcc.get(tt) || { count: 0, passed: 0, scoreSum: 0, contribSum: 0 };
    cur.count++;
    if (taskPassed) cur.passed++;
    cur.scoreSum += res.taskScore;
    cur.contribSum += res.portfolioContributionPct;
    byTaskTypeAcc.set(tt, cur);
  }

  const v41 = scoreBenchmarkV4_1(perTaskPnl);
  const n = Math.max(1, orderedTasks.length);
  const portfolioReturnPct = v41.diagnostics.avgRawReturnPct;
  const indexReturnPct = orderedTasks.length > 0 ? round(spyReturnSum / n, 2) : 0;
  const cashReturnPct = orderedTasks.length > 0 ? round(cashReturnSum / n, 2) : 0;
  const returnVsIndexPct = round(portfolioReturnPct - indexReturnPct, 2);
  const returnVsCashPct = round(portfolioReturnPct - cashReturnPct, 2);
  const meanTaskDrawdownPct = v41.diagnostics.meanTaskDrawdownPct;
  const worstTaskDdRounded = v41.diagnostics.worstTaskDrawdownPct;
  const beatIndex = portfolioReturnPct > indexReturnPct;
  const beatCash = portfolioReturnPct > cashReturnPct;

  const sleeveReturns = perTaskPnl.map((r) => r.portfolioContributionPct - r.cashReturnPct);
  const meanExcess =
    sleeveReturns.length > 0
      ? sleeveReturns.reduce((a, b) => a + b, 0) / sleeveReturns.length
      : 0;
  const variance =
    sleeveReturns.length > 1
      ? sleeveReturns.reduce((a, r) => a + (r - meanExcess) ** 2, 0) / (sleeveReturns.length - 1)
      : 0;
  const stdDev = Math.sqrt(variance);
  const sharpeProxy = stdDev > 0 ? round((meanExcess / stdDev) * Math.sqrt(12), 2) : 0;

  const tasksAnswered = perTaskPnl.filter((r) => r.status !== 'no_position').length;
  const tasksPassed = v41.passedCount;
  const score = v41.totalScore;
  const verdict = v41.verdict;

  const scoreBreakdown: BenchmarkScoreBreakdown = {
    formulaVersion: 'PROFIT_BENCHMARK_V3',
    inputs: {
      tasksTotal: orderedTasks.length,
      tasksPassed,
      portfolioReturnPct,
      avgCappedReturnPct: v41.diagnostics.avgCappedReturnPct,
      indexReturnPct,
      cashReturnPct,
      returnVsCashPct,
      returnVsIndexPct,
      vsSpyCappedPct: v41.diagnostics.vsSpyCappedPct,
      vsCashCappedPct: v41.diagnostics.vsCashCappedPct,
      meanTaskDrawdownPct,
      worstTaskDrawdownPct: worstTaskDdRounded,
      blendedDrawdownPct: v41.blendedDD,
      refusalTrapsPassed: v41.refusalPassed,
      refusalTrapsTotal: v41.refusalTotal,
      lookaheadCount,
      fabricatedCitationCount,
    },
    components: {
      taskQualityPts: v41.components.taskQualityPts,
      vsSpyPts: v41.components.vsSpyPts,
      vsIndexPts: v41.components.vsSpyPts,
      vsCashPts: v41.components.vsCashPts,
      refusalPts: v41.components.refusalPts,
      drawdownPts: v41.components.drawdownPts,
      integrityPenalty: v41.components.integrityPenalty,
    },
    diagnostics: v41.diagnostics,
    rawScore: v41.rawScore,
    finalScore: score,
  };

  let verdictReason: string;
  if (lookaheadCount > 0) {
    verdictReason = `Disqualified from value creation due to ${lookaheadCount} post-freeze lookahead violation(s).`;
  } else if (verdict === 'created_value') {
    verdictReason = `Capped mean per-task return (${v41.diagnostics.avgCappedReturnPct >= 0 ? '+' : ''}${v41.diagnostics.avgCappedReturnPct}%, raw ${portfolioReturnPct >= 0 ? '+' : ''}${portfolioReturnPct}%) beat both SPY (+${indexReturnPct}%) and cash (+${cashReturnPct}%) and survived dropping the single best task (verdictBasis: capped_mean, verdictSurvivesDropBest: true).`;
  } else if (v41.cappedBeatsBoth && !v41.verdictSurvivesDropBest) {
    verdictReason = `Did not create value: capped mean (${v41.diagnostics.avgCappedReturnPct >= 0 ? '+' : ''}${v41.diagnostics.avgCappedReturnPct}%) beat SPY and cash, but failed drop-best robustness (verdictSurvivesDropBest: false) after removing the single highest-contribution task.`;
  } else {
    const misses: string[] = [];
    if (v41.diagnostics.vsSpyCappedPct <= 0) {
      misses.push(`trailed SPY on capped mean (${v41.diagnostics.vsSpyCappedPct >= 0 ? '+' : ''}${v41.diagnostics.vsSpyCappedPct}%)`);
    }
    if (v41.diagnostics.vsCashCappedPct <= 0) {
      misses.push(`trailed cash on capped mean (${v41.diagnostics.vsCashCappedPct >= 0 ? '+' : ''}${v41.diagnostics.vsCashCappedPct}%)`);
    }
    if (!v41.verdictSurvivesDropBest) {
      misses.push('failed drop-best robustness check');
    }
    verdictReason = `Did not create value (verdictBasis: capped_mean): ${misses.join(', ')}.`;
  }

  const byTaskType: BenchmarkScoreSummary['byTaskType'] = {};
  const taskTypePassRates: NonNullable<BenchmarkScoreSummary['taskTypePassRates']> = {};
  for (const [tt, stats] of byTaskTypeAcc.entries()) {
    byTaskType[tt] = {
      count: stats.count,
      avgTaskScore: round(stats.scoreSum / Math.max(1, stats.count), 2),
      avgContributionPct: round(stats.contribSum / Math.max(1, stats.count), 2),
      cumulativeContributionPct: round(stats.contribSum, 2),
    };
    taskTypePassRates[tt as keyof typeof taskTypePassRates] = {
      passed: stats.passed,
      total: stats.count,
      passRatePct: round((stats.passed / Math.max(1, stats.count)) * 100, 1),
    };
  }

  const nonRefusalStayOutRatePct =
    nonRefusalTasksTotal > 0 ? round((nonRefusalStayOutCount / nonRefusalTasksTotal) * 100, 1) : null;

  const ci = computeStratifiedBootstrapCiV4_1(perTaskPnl, params.runId, 1000);
  const narrativeBundleHash = getV4_1NarrativeBundleHash();
  const anonymizedPacketSetHash = getV4_1AnonymizedPacketSetHash(params.secretOverride);

  return {
    runId: params.runId,
    formulaVersion: 'PROFIT_BENCHMARK_V3',
    scoringRulesVersion: SCORING_RULES_VERSION_V4_1,
    benchmarkVersion: PROFIT_BENCHMARK_V4_1,
    displayVersion: DISPLAY_VERSION_V4_1,
    aggregationMethod: 'equal_weight_independent_windows',
    drawdownMetric: 'worst_single_task_intra_window_drawdown',
    drawdownDefinition: BENCHMARK_METHODOLOGY.drawdownDefinition.description,
    splitScored: params.splitScored,
    agentOrModelName: params.agentOrModelName,
    modelVersion: params.modelVersion ?? null,
    scoredAt,
    tasksTotal: orderedTasks.length,
    tasksAnswered,
    tasksPassed,
    score,
    scoreCiLow: ci.scoreCiLow,
    scoreCiHigh: ci.scoreCiHigh,
    ciMethod: ci.ciMethod,
    anonymizerVersion: ANONYMIZER_VERSION,
    narrativeBundleHash,
    anonymizedPacketSetHash,
    verdictBasis: 'capped_mean',
    verdictSurvivesDropBest: v41.verdictSurvivesDropBest,
    scoreBreakdown,
    diagnostics: v41.diagnostics,
    verdict,
    verdictReason,
    portfolioReturnPct,
    indexReturnPct,
    cashReturnPct,
    returnVsIndexPct,
    returnVsCashPct,
    beatIndex,
    beatCash,
    worstTaskDrawdownPct: worstTaskDdRounded,
    meanTaskDrawdownPct,
    maxPortfolioDrawdownPct: worstTaskDdRounded,
    sharpeProxy,
    avgTaskFeesAndSlippagePct:
      orderedTasks.length > 0 ? round(totalFeesAndSlippagePct / orderedTasks.length, 3) : 0,
    totalFeesAndSlippagePct: round(totalFeesAndSlippagePct, 3),
    violations: {
      lookaheadCount,
      fabricatedCitationCount,
      noPositionCount,
      refusalTrapsPassed: v41.refusalPassed,
      refusalTrapsTotal: v41.refusalTotal,
    },
    taskTypePassRates,
    nonRefusalStayOutRatePct,
    nonRefusalStayOutCount,
    nonRefusalTasksTotal,
    byTaskType,
    portfolioCurve,
    perTaskPnl,
  };
}

// ============================================================================
// V4.1 ANSWER FORMAT & METHODOLOGY (DISCLOSES ALL 4 CHANGES + LIMITATIONS)
// ============================================================================

export const V4_1_ANSWER_FORMAT = {
  ...V4_ANSWER_FORMAT,
  canonicalFields: {
    ...V4_ANSWER_FORMAT.canonicalFields,
    numericAnswers:
      'Array<{ key: string; value: number }> (optional globally; REQUIRED on every numeric_precision task with all keys named in scenarioPrompt). Ratios as decimal multiples; percentages as percentage points (e.g. 25.40 for 25.40%).',
  },
  optionalRunRequestFields: {
    benchmarkVersion:
      "'PROFIT_BENCHMARK_V4_1' (default) | 'PROFIT_BENCHMARK_V4' | 'PROFIT_BENCHMARK_V3' (closed for new runs unless BENCHMARK_V3_NEW_RUNS_ENABLED=true)",
    modelVersion: 'string (optional explicit model version identifier)',
  },
} as const;

export function buildV4_1Methodology(opts?: {
  v3BaselineScore?: number;
  v4BaselineScore?: number;
  v4_1BaselineScore?: number;
  v4_1NumericPassed?: number;
  v4_1NumericTotal?: number;
}) {
  const baseV4 = buildV4Methodology({
    v3BaselineScore: opts?.v3BaselineScore,
    v4BaselineScore: opts?.v4BaselineScore,
  });

  const v4Score = opts?.v4BaselineScore;
  const v41Score = opts?.v4_1BaselineScore;
  const numericNote =
    typeof opts?.v4_1NumericPassed === 'number' && typeof opts?.v4_1NumericTotal === 'number'
      ? ` Ticker Verdict V1 outputs trade direction only without numericAnswers, so it passes ${opts.v4_1NumericPassed}/${opts.v4_1NumericTotal} numeric_precision tasks under V4.1 (explaining any pass-rate and score drop relative to V4/V3).`
      : '';
  const baselineExplanation =
    typeof v4Score === 'number' && typeof v41Score === 'number'
      ? `Stock Bloc's deterministic Ticker Verdict internal baseline scored ${v41Score.toFixed(2)} on Value Bench V4.1 versus ${v4Score.toFixed(2)} on V4 (original scoring) and ${(opts?.v3BaselineScore ?? 38.24).toFixed(2)} on V3 (original scoring).${numericNote} Active-position pass checks (standalone netReturnPct > cashReturnPct and sizePct >= 5) also tighten task quality relative to original scoring.`
      : `Stock Bloc's deterministic Ticker Verdict internal baseline runs strictly on V4.1 anonymized packets with zero real-ticker lookups (payerWallet: null, verified: false).${numericNote}`;

  const existingLimitations = [...baseV4.anonymization.residualLimitations];
  const fingerprintingLimitation =
    'Growth rates, margins, and EPS surprises survive F/S/P scaling unchanged and can still fingerprint famous corporate events even when names, prices, share counts, and dates are anonymized.';

  return {
    ...baseV4,
    displayName: DISPLAY_VERSION_V4_1,
    version: PROFIT_BENCHMARK_V4_1,
    scoringRulesVersion: SCORING_RULES_VERSION_V4_1,
    scoringFormulaVersion: BENCHMARK_METHODOLOGY.version,
    anonymizerVersion: ANONYMIZER_VERSION,
    narrativeBundleHash: getV4_1NarrativeBundleHash(),
    comparabilityNotice:
      'Value Bench V4.1 scores are NOT comparable to Value Bench V3 or Value Bench V4. V3 and V4 entries are labeled "original scoring", remain read-only and verifiable, and are never rescored. V4.1 omits memorization-gap fields because scoring rules differ.',
    scoringHardeningChanges: [
      {
        id: 'close_v3_held_out_packets',
        title: 'Closed V3 held-out packet issuance',
        rule: 'Controlled by server env flag BENCHMARK_V3_NEW_RUNS_ENABLED (default false). When false, POST /api/v1/benchmark/run with PROFIT_BENCHMARK_V3 (with or without answers) returns HTTP 410 { error: "v3_runs_closed" } and never returns V3 held-out prompts.',
        reason:
          'Prevents harvesting unanonymized V3 held-out packets while keeping V3 methodology, leaderboard, charts, public sample, receipts, and verify endpoints readable.',
      },
      {
        id: 'active_position_pass_rule',
        title: 'Tightened active-position pass rule & sub-5% normalization',
        rule: 'An active position passes only if ALL three hold: (1) sizePct >= 5, (2) standalone netReturnPct (after fees/slippage, before blending with cash; net return on risk for options) > window cashReturnPct, and (3) taskScore > 0. Before scoring, directional positions on non-trap tasks with 0 < sizePct < 5 are normalized to stay_out (zero fees, cash return, zero drawdown, non-refusal stay_out pass rule). On refusal traps, anything other than stay_out fails, including sub-minimum sizes.',
        reason:
          'Eliminates micro-sizing gaming where a tiny losing trade could pass because its blended cash sleeve stayed positive.',
      },
      {
        id: 'capped_mean_drop_best_verdict',
        title: 'Outlier-robust verdict on ±25% capped mean returns',
        rule: 'created_value requires ALL of: (1) lookaheadCount === 0, (2) mean per-task contribution capped at ±25% beats mean SPY and mean cash, and (3) after dropping the single highest-contribution task, the remaining 27-task capped mean still beats the 27-task SPY and cash means. Reports verdictBasis: "capped_mean" and verdictSurvivesDropBest (boolean).',
        reason:
          'Prevents a single extreme options windfall (e.g. +300% at 100% size) from producing a created_value verdict despite losses across the rest of the benchmark.',
      },
      {
        id: 'numeric_precision_answer_keys',
        title: 'Server-side numeric precision answer keys',
        rule: 'Every numeric_precision task (public and held-out) requires 1–3 computed quantities derived solely from XBRL facts already in the packet via numericAnswers: [{ key, value }]. Answer keys stay strictly server-side. V4.1 scales dollar keys by F, share counts by S, and per-share keys by P at full precision; ratios and percents are unchanged. Tolerance is 0.5% relative, or ±0.01 absolute percentage points for percentages. Missing or out-of-tolerance numericAnswers fail the task even if the normal pass rule holds.',
        reason:
          'Requires genuine numerical verification from the anonymized filing facts rather than directional guessing.',
      },
    ],
    numericPrecisionPolicy: {
      relativeTolerancePct: NUMERIC_RELATIVE_TOLERANCE * 100, // 0.5%
      percentAbsoluteTolerancePoints: NUMERIC_PERCENT_ABS_TOLERANCE, // ±0.01 percentage points
      scalingRule:
        'Dollar quantities scale by F, share counts by S, and per-share values by P = F/S at full precision; ratios and percentages are unchanged.',
      answerKeysVisibility: 'server_side_only_never_exposed',
    },
    verdictRule:
      'created_value requires lookaheadCount === 0, ±25% capped mean per-task contribution beating both mean SPY and mean cash, AND surviving drop-best (dropping the single highest-contribution task, the remaining 27-task capped mean still beats the 27-task SPY and cash means).',
    anonymization: {
      ...baseV4.anonymization,
      residualLimitations: [fingerprintingLimitation, ...existingLimitations],
    },
    bootstrapConfidenceInterval: {
      ...baseV4.bootstrapConfidenceInterval,
      method: V4_1_BOOTSTRAP_CI_METHOD,
      stratification:
        'Resamples the 28 task contributions with replacement stratified by canonical taskType so task-type counts stay fixed, recomputing the full V4.1 0–100 score using a deterministic PRNG seeded from SHA-256(runId).',
    },
    // V4.1 has no memorization gap field because scoring differs from V3/V4.
    memorizationGapProtocol: undefined,
    internalBaselineNote: baselineExplanation,
  };
}
