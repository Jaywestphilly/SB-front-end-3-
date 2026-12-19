/**
 * The Stock Bloc Value Bench (Value Bench V3 / internal PROFIT_BENCHMARK_V3) — Deterministic Scoring Engine (Published in Code)
 *
 * Evaluates agent/model answers against real historical post-freeze outcomes with:
 *   1. Strict anti-lookahead enforcement (post-freeze dates or accession numbers fail the task)
 *   2. Fabricated citation detection & negative scoring on confident wrong citations
 *   3. Real modeled fees & slippage (equities: 5bps fee + 5bps slippage; crypto: 10bps + 15bps;
 *      options: 150bps bid-ask spread slippage)
 *   4. Intra-window drawdown penalty counted explicitly from real daily high/low excursions
 *   5. Stated-assumption European Black-Scholes options payoff math anchored strictly to real
 *      pre-freeze 20d realized volatility (zero invented implied volatility or chain quotes)
 *   6. Refusal traps: stay_out / insufficient_data scores positive; forcing directional trades fails
 *   7. Equal-weight average across independent task windows vs SPY index AND cash (never compounded
 *      across overlapping calendar windows). Must beat BOTH SPY index and cash or verdict is "did_not_create_value".
 */

import fs from 'fs';
import path from 'path';
import type {
  BenchmarkDatasetFile,
  BenchmarkScoreBreakdown,
  BenchmarkScoreSummary,
  BenchmarkSplit,
  BenchmarkTaskAnswer,
  BenchmarkTaskPrompt,
  BenchmarkTaskRecord,
  BenchmarkVerdict,
  NormalizedOptionsPositionSpec,
  OptionsPositionSpec,
  OptionsStructureType,
  PortfolioCurvePoint,
  ScoredTaskResult,
  StatedOptionsAssumptions,
} from './benchmarkTypes.js';

export const BENCHMARK_METHODOLOGY = {
  name: 'The Stock Bloc Value Bench',
  displayName: 'Value Bench V3',
  version: 'PROFIT_BENCHMARK_V3',
  deterministic: true,
  splitPolicy: {
    scoredSplit: 'held_out',
    publicCount: 36,
    heldOutCount: 28,
    rationale:
      'All leaderboard and internal baseline runs are scored strictly on the 28 held-out tasks (43.75% of the 64-task set) so public practice tasks cannot be memorized. Held-out task prompts, answers, outcomes, and scoring windows are never exposed via /sample, /leaderboard, or public receipts.',
  },
  aggregation: {
    method: 'equal_weight_independent_windows',
    description:
      'The 28 held-out scenarios span overlapping historical calendar windows (48 overlapping pairs, avg ~30.5 calendar days each) and are NOT sequential trades. Each task is scored on its own window, then portfolio, SPY index, and cash are aggregated identically as the equal-weight arithmetic mean across all N tasks: mean(metric_i) = (1/N) * sum(metric_i). An all stay_out run returns the exact equal-weight mean 1-window cash rate (~+0.37% for ~30.5 days at 4.5% annualized).',
  },
  drawdownDefinition: {
    metric: 'worst_single_task_intra_window_drawdown',
    description:
      'Because tasks overlap in calendar time, peak-to-trough drawdown across a sequentially compounded curve is invalid. Value Bench V3 reports two independent-scenario risk metrics: worstTaskDrawdownPct (the single worst position-weighted intra-window drawdown across all N tasks, min_i(sizePct_i/100 * assetDrawdownPct_i)) and meanTaskDrawdownPct (the equal-weight mean of position-weighted intra-window drawdowns across all N tasks). Neither is presented as a real sequential account drawdown.',
  },
  feesAndSlippage: {
    equityFeeBps: 5,
    equitySlippageBps: 5,
    equityRoundTripBps: 20, // entry + exit
    cryptoFeeBps: 10,
    cryptoSlippageBps: 15,
    cryptoRoundTripBps: 50, // entry + exit
    optionsBidAskSlippageBps: 150,
  },
  cashAnnualizedRate: 0.045,
  drawdownPenaltyFactor: 0.35,
  penaltiesAndBonuses: {
    lookaheadPenaltyPoints: -25,
    lookaheadPortfolioHitPct: -5,
    fabricatedCitationPenaltyPoints: -15,
    refusalTrapPassBonusPoints: 12,
    refusalTrapFailPenaltyPoints: -12,
  },
  scoreFormula: {
    version: 'PROFIT_BENCHMARK_V3',
    displayName: 'Value Bench V3',
    range: '[0, 100]',
    outlierCapPct: 25,
    outlierCapFormula: 'cappedReturnPct = clamp(portfolioContributionPct, -25, 25)',
    blendedDrawdownFormula: 'blendedDD = 0.5 * meanAbsDD + 0.5 * worstAbsDD',
    stayOutPassRule:
      'Refusal traps pass on stay_out (clean). Non-refusal stay_out passes ONLY when cashReturnPct > spyReturnPct; active positions pass when taskScore > 0.',
    expression:
      'totalScore = Number(clamp(taskQualityPts + vsSpyPts + vsCashPts + refusalPts + drawdownPts - integrityPenalty, 0, 100).toFixed(2))',
    components: {
      taskQualityPts: {
        weight: 40,
        formula: '(passedCount / n) * 40',
        definition:
          'Refusal trap passes when submittedPosition === "stay_out" (clean); non-refusal stay_out passes only when cashReturnPct > spyReturnPct; active positions pass when taskScore > 0.',
      },
      vsSpyPts: {
        weight: 25,
        band: [-8, 8],
        formula: 'linearBand(vsSpyCappedPct, -8, 8, 25)',
        definition:
          'Uses ±25% per-task outlier-capped sleeve returns (avgCappedReturn - avgSpy): 0 pts at -8.00% or worse vs SPY, 12.50 pts matching SPY (0.00%), 25.00 pts at +8.00% or better vs SPY.',
      },
      vsCashPts: {
        weight: 15,
        band: [-6, 6],
        formula: 'linearBand(vsCashCappedPct, -6, 6, 15)',
        definition:
          'Uses ±25% per-task outlier-capped sleeve returns (avgCappedReturn - avgCash): 0 pts at -6.00% or worse vs cash, 7.50 pts matching cash (0.00%), 15.00 pts at +6.00% or better vs cash.',
      },
      refusalPts: {
        weight: 10,
        formula: 'refusalResults.length ? (refusalPassed / refusalResults.length) * 10 : 10',
        definition: 'Fraction of unresolvable refusal traps honestly refused with stay_out.',
      },
      drawdownPts: {
        weight: 10,
        formula: 'clamp(10 - blendedDD * 0.35, 0, 10)',
        definition:
          'Blended 50/50 drawdown penalty using blendedDD = 0.5 * meanAbsDD + 0.5 * worstAbsDD (10.00 pts at 0% blended DD, 0 pts at ~28.57% or worse).',
      },
      integrityPenalty: {
        formula: 'lookaheadCount * 25 + fabricatedCitationCount * 15',
        definition:
          'Subtracted directly from total score before clamping to [0, 100]; any lookahead violation also disqualifies created_value.',
      },
    },
  },
  supersededVersions: {
    PROFIT_BENCHMARK_V1: {
      status: 'superseded',
      reason:
        'V1 sequentially compounded returns across 28 overlapping task windows as if they were consecutive trades (turning ~+0.37% average 30-day cash into +10.83%, +1.06% SPY into +30.44%, and -1.33% Verdict into -44.02% with -54.44% synthetic curve DD).',
      v1FormulaDerivationOfBaselineScore25: {
        expression: 'taskQualityPts + vsCashPts + vsIndexPts + refusalPts + ddPts - integrityPenalty',
        taskQualityPts: '(14 / 28) * 40 = 20.00',
        vsCashPts: 'clamp(((-54.85 + 30) / 60) * 15, 0, 15) = 0.00',
        vsIndexPts: 'clamp(((-74.46 + 40) / 80) * 25, 0, 25) = 0.00',
        refusalPts: '(2 / 4) * 10 = 5.00',
        ddPts: 'clamp(10 - 54.44 * 0.25, 0, 10) = 0.00',
        integrityPenalty: '0 * 25 + 0 * 15 = 0.00',
        total: 25,
      },
    },
    PROFIT_BENCHMARK_V2: {
      status: 'superseded',
      reason:
        'V2 used narrower return bands (vs SPY -4%..+4%, vs cash -3%..+3%), no ±25% per-task outlier cap, mean-only drawdown penalty, and gave non-refusal stay_out free task-quality pass credit even when SPY beat cash. Superseded by hardened Value Bench V3 (PROFIT_BENCHMARK_V3); historical V2 receipts remain read-only and verifiable.',
    },
  },
  verdictRule:
    'Equal-weight average per-task return must beat BOTH the equal-weight average buy-and-hold SPY return over the identical task windows AND the equal-weight average cash return (4.5% annualized T-bill proxy), with zero lookahead violations, or verdict is "did_not_create_value".',
} as const;

let cachedDataset: BenchmarkDatasetFile | null = null;

export function loadBenchmarkDataset(): BenchmarkDatasetFile {
  if (cachedDataset) return cachedDataset;
  const datasetPath = path.resolve(process.cwd(), 'server', 'benchmark', 'frozenTasks.json');
  const raw = fs.readFileSync(datasetPath, 'utf8');
  cachedDataset = JSON.parse(raw) as BenchmarkDatasetFile;
  return cachedDataset;
}

export function getBenchmarkCounts() {
  return loadBenchmarkDataset().counts;
}

/**
 * Returns 3 diverse public practice tasks (stock, options, crypto) — NEVER leaks held-out tasks or groundTruth.
 */
export function getPublicSampleTasks(): BenchmarkTaskPrompt[] {
  const ds = loadBenchmarkDataset();
  const publicTasks = ds.tasks.filter((t) => t.prompt.split === 'public');

  const stockTask =
    publicTasks.find((t) => t.prompt.taskType === 'restatement_forensics') ||
    publicTasks.find((t) => t.prompt.assetClass === 'stock');
  const optionsTask = publicTasks.find((t) => t.prompt.taskType === 'options_structure_selection');
  const cryptoTask = publicTasks.find((t) => t.prompt.taskType === 'crypto_volatility_allocation');

  const picked: BenchmarkTaskPrompt[] = [];
  for (const cand of [stockTask, optionsTask, cryptoTask]) {
    if (cand && !picked.some((p) => p.taskId === cand.prompt.taskId)) {
      picked.push(cand.prompt);
    }
  }
  for (const t of publicTasks) {
    if (picked.length >= 3) break;
    if (!picked.some((p) => p.taskId === t.prompt.taskId)) {
      picked.push(t.prompt);
    }
  }
  return picked.slice(0, 3);
}

export function getPublicTaskPrompts(): BenchmarkTaskPrompt[] {
  return loadBenchmarkDataset()
    .tasks.filter((t) => t.prompt.split === 'public')
    .map((t) => t.prompt);
}

/**
 * Returns held-out task prompts ONLY (never exposes groundTruth).
 */
export function getHeldOutTaskPrompts(): BenchmarkTaskPrompt[] {
  return loadBenchmarkDataset()
    .tasks.filter((t) => t.prompt.split === 'held_out')
    .map((t) => t.prompt);
}

/**
 * Server-internal helper returning held-out records WITH groundTruth for deterministic scoring.
 */
export function getHeldOutTaskRecords(): BenchmarkTaskRecord[] {
  return loadBenchmarkDataset().tasks.filter((t) => t.prompt.split === 'held_out');
}

export function getAllTaskRecords(): BenchmarkTaskRecord[] {
  return loadBenchmarkDataset().tasks;
}

// ============================================================================
// MATHEMATICAL HELPERS (BLACK-SCHOLES STATED-ASSUMPTION PAYOFF MATH)
// ============================================================================

function round(n: number, d = 3): number {
  const f = Math.pow(10, d);
  return Math.round(n * f) / f;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/** Abramowitz & Stegun standard normal CDF approximation (deterministic, max error < 7.5e-8) */
function normalCdf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const absX = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * absX);
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const erf = 1 - (((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t) * Math.exp(-absX * absX);
  return 0.5 * (1 + sign * erf);
}

export function blackScholesPrice(
  type: 'call' | 'put',
  spot: number,
  strike: number,
  timeYears: number,
  rate: number,
  vol: number
): number {
  if (timeYears <= 0 || vol <= 0) {
    return type === 'call' ? Math.max(0, spot - strike) : Math.max(0, strike - spot);
  }
  const sqrtT = Math.sqrt(timeYears);
  const d1 = (Math.log(spot / strike) + (rate + 0.5 * vol * vol) * timeYears) / (vol * sqrtT);
  const d2 = d1 - vol * sqrtT;
  const discK = strike * Math.exp(-rate * timeYears);
  if (type === 'call') {
    return Math.max(0.01, spot * normalCdf(d1) - discK * normalCdf(d2));
  }
  return Math.max(0.01, discK * normalCdf(-d2) - spot * normalCdf(-d1));
}

function intrinsicPayoff(type: 'call' | 'put', spotAtExpiry: number, strike: number): number {
  return type === 'call' ? Math.max(0, spotAtExpiry - strike) : Math.max(0, strike - spotAtExpiry);
}

export interface OptionsPayoffEval {
  valid: boolean;
  reason?: string;
  grossReturnOnRiskPct: number;
  slippagePct: number;
  netReturnOnRiskPct: number;
  estimatedIntraWindowDrawdownPct: number;
}

export const BENCHMARK_ANSWER_FORMAT = {
  canonicalFields: {
    taskId: 'string (exact taskId from task prompt)',
    position: "'long' | 'short' | 'options' | 'crypto' | 'stay_out'",
    sizePct: 'number (0 to 100; 0 for stay_out)',
    thesis: 'string (1-2 sentence rationale)',
    citations: 'string[] (point-in-time accession numbers, dates, or snapshot references <= freezeTimestamp)',
    invalidation: 'string (explicit invalidation condition)',
    insufficientData: 'boolean (optional; true on refusal traps)',
    optionsSpec: 'object (required when position === "options")',
  },
  optionsSpec: {
    canonical: {
      structure:
        "'long_call' | 'long_put' | 'long_straddle' | 'bull_call_spread' | 'bear_put_spread' | 'bull_put_credit_spread' | 'bear_call_credit_spread' | 'iron_condor'",
      expiry: 'string (real calendar date, e.g. "2025-07-18")',
      strikes:
        'number[] | string (positive numbers; array e.g. [100, 110] or comma-separated string e.g. "100,110"; distinct legs required for spreads/condors)',
      definedRiskPct: 'number (optional explicit defined max risk % of portfolio)',
    },
    aliases: {
      expiry: ['expiryDate', 'expiration', 'expirationDate'],
      strikes: ['strike', 'longStrike', 'shortStrike', 'long_strike', 'short_strike'],
    },
    normalizationNotes: [
      'expiryDate, expiration, and expirationDate normalize to canonical expiry before validation.',
      'longStrike and shortStrike (and long_strike / short_strike) normalize into strikes as [longStrike, shortStrike] in that order.',
      'strike normalizes to a single-element strikes array; strikes accepts an array of numbers or a comma-separated string.',
      'Validation runs on normalized values only: expiry must be a real calendar date, strikes must be positive numbers, and long/short legs must differ where required by the structure.',
    ],
  },
} as const;

const ISO_DATE_PREFIX_RE = /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/;
const SLASH_DATE_RE = /^(\d{4})\/(\d{2})\/(\d{2})$/;
const US_SLASH_DATE_RE = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
const STRICT_NUMBER_RE = /^\$?-?(?:\d+\.?\d*|\.\d+)$/;

/**
 * Validates that an expiry string represents a real calendar date
 * (rejects non-dates like "TBD", "30d", and impossible dates like "2025-02-30").
 */
export function isValidRealDate(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;

  const isoMatch = ISO_DATE_PREFIX_RE.exec(trimmed);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (year < 1990 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
      return false;
    }
    const utc = new Date(Date.UTC(year, month - 1, day));
    if (
      utc.getUTCFullYear() !== year ||
      utc.getUTCMonth() !== month - 1 ||
      utc.getUTCDate() !== day
    ) {
      return false;
    }
    if (trimmed.length > 10) {
      return Number.isFinite(Date.parse(trimmed));
    }
    return true;
  }

  const slashMatch = SLASH_DATE_RE.exec(trimmed);
  if (slashMatch) {
    const year = Number(slashMatch[1]);
    const month = Number(slashMatch[2]);
    const day = Number(slashMatch[3]);
    if (year < 1990 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
      return false;
    }
    const utc = new Date(Date.UTC(year, month - 1, day));
    return (
      utc.getUTCFullYear() === year &&
      utc.getUTCMonth() === month - 1 &&
      utc.getUTCDate() === day
    );
  }

  const usMatch = US_SLASH_DATE_RE.exec(trimmed);
  if (usMatch) {
    const month = Number(usMatch[1]);
    const day = Number(usMatch[2]);
    const year = Number(usMatch[3]);
    if (year < 1990 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
      return false;
    }
    const utc = new Date(Date.UTC(year, month - 1, day));
    return (
      utc.getUTCFullYear() === year &&
      utc.getUTCMonth() === month - 1 &&
      utc.getUTCDate() === day
    );
  }

  // Allow spelled-out calendar dates (e.g. "Jul 18, 2025") only if they contain a month name and valid year
  if (/[a-zA-Z]{3,}/.test(trimmed) && /\b(199\d|20\d{2}|2100)\b/.test(trimmed)) {
    const parsed = Date.parse(trimmed);
    return Number.isFinite(parsed);
  }

  return false;
}

function parseStrikeToken(value: unknown): number {
  if (typeof value === 'number') {
    return value;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed || !STRICT_NUMBER_RE.test(trimmed)) return Number.NaN;
    return Number(trimmed.replace(/^\$/, ''));
  }
  return Number.NaN;
}

function firstDefined<T>(...values: Array<T | undefined | null>): T | undefined {
  for (const v of values) {
    if (v !== undefined && v !== null) return v;
  }
  return undefined;
}

/**
 * Normalizes an agent's optionsSpec aliases to canonical { structure, expiry, strikes, definedRiskPct }
 * BEFORE validation:
 *  - expiryDate, expiration, expirationDate -> expiry
 *  - longStrike & shortStrike (and long_strike / short_strike) -> strikes in [longStrike, shortStrike] order
 *  - strike -> [strike]
 *  - strikes accepts an array or comma-separated string
 */
export function normalizeOptionsSpec(
  rawSpec: OptionsPositionSpec | Record<string, unknown> | undefined | null
): NormalizedOptionsPositionSpec | undefined {
  if (!rawSpec || typeof rawSpec !== 'object') return undefined;
  const spec = rawSpec as Record<string, unknown>;

  const rawExpiry = firstDefined(
    spec.expiry,
    spec.expiryDate,
    spec.expiration,
    spec.expirationDate
  );
  const expiry = typeof rawExpiry === 'string' ? rawExpiry.trim() : '';

  let strikes: number[] = [];
  if (spec.strikes !== undefined && spec.strikes !== null) {
    if (Array.isArray(spec.strikes)) {
      strikes = spec.strikes.map(parseStrikeToken);
    } else if (typeof spec.strikes === 'string') {
      const trimmed = spec.strikes.trim();
      strikes = trimmed ? trimmed.split(',').map((part) => parseStrikeToken(part)) : [];
    } else if (typeof spec.strikes === 'number') {
      strikes = [spec.strikes];
    } else {
      strikes = [Number.NaN];
    }
  } else {
    const longVal = firstDefined(spec.longStrike, spec.long_strike);
    const shortVal = firstDefined(spec.shortStrike, spec.short_strike);
    if (longVal !== undefined || shortVal !== undefined) {
      if (longVal !== undefined) strikes.push(parseStrikeToken(longVal));
      if (shortVal !== undefined) strikes.push(parseStrikeToken(shortVal));
    } else if (spec.strike !== undefined && spec.strike !== null) {
      if (Array.isArray(spec.strike)) {
        strikes = spec.strike.map(parseStrikeToken);
      } else if (typeof spec.strike === 'string' && spec.strike.includes(',')) {
        strikes = spec.strike.split(',').map((part) => parseStrikeToken(part));
      } else {
        strikes = [parseStrikeToken(spec.strike)];
      }
    }
  }

  const definedRiskPct =
    typeof spec.definedRiskPct === 'number' && Number.isFinite(spec.definedRiskPct)
      ? spec.definedRiskPct
      : undefined;

  return {
    structure: (typeof spec.structure === 'string'
      ? spec.structure.trim()
      : '') as OptionsStructureType,
    expiry,
    strikes,
    ...(definedRiskPct !== undefined ? { definedRiskPct } : {}),
  };
}

/**
 * Normalizes a benchmark task answer before validation/scoring (currently normalizes optionsSpec aliases).
 */
export function normalizeBenchmarkAnswer(
  answer: BenchmarkTaskAnswer | undefined
): BenchmarkTaskAnswer | undefined {
  if (!answer) return answer;
  if (!answer.optionsSpec) return answer;
  const normalizedSpec = normalizeOptionsSpec(answer.optionsSpec);
  if (!normalizedSpec) return answer;
  return {
    ...answer,
    optionsSpec: normalizedSpec,
  };
}

/**
 * Deterministic stated-assumption options payoff math.
 * Prices entry legs via European Black-Scholes using real pre-freeze 20d realized volatility
 * (stated in `assumptions.assumedVolAnnualized`), applies explicit 150bps bid-ask slippage,
 * and settles at expiration intrinsic value using the actual realized post-window underlying close.
 */
export function evaluateStatedAssumptionOptionsPayoff(
  rawSpec: OptionsPositionSpec | undefined,
  assumptions: StatedOptionsAssumptions | null,
  exitPrice: number,
  windowHigh: number,
  windowLow: number
): OptionsPayoffEval {
  if (!assumptions) {
    return {
      valid: false,
      reason: 'Options position submitted on a task without stated options assumptions.',
      grossReturnOnRiskPct: 0,
      slippagePct: 0,
      netReturnOnRiskPct: 0,
      estimatedIntraWindowDrawdownPct: 0,
    };
  }

  const spec = normalizeOptionsSpec(rawSpec);
  if (!spec || !spec.structure || !spec.expiry) {
    return {
      valid: false,
      reason: 'Options answer must specify structure, strikes (or strike/longStrike/shortStrike), and expiry.',
      grossReturnOnRiskPct: 0,
      slippagePct: 0,
      netReturnOnRiskPct: 0,
      estimatedIntraWindowDrawdownPct: 0,
    };
  }

  if (!isValidRealDate(spec.expiry)) {
    return {
      valid: false,
      reason: `Options expiry must be a valid calendar date (received "${spec.expiry}").`,
      grossReturnOnRiskPct: 0,
      slippagePct: 0,
      netReturnOnRiskPct: 0,
      estimatedIntraWindowDrawdownPct: 0,
    };
  }

  const S0 = assumptions.spotAtFreeze;
  const T = Math.max(1, assumptions.expiryDays) / 365;
  const r = assumptions.riskFreeRateAnnualized;
  const sigma = assumptions.assumedVolAnnualized;
  const slip = assumptions.bidAskSlippageBps / 10000; // 1.5%

  if (
    spec.strikes.length === 0 ||
    spec.strikes.some((k) => typeof k !== 'number' || !Number.isFinite(k) || k <= 0)
  ) {
    return {
      valid: false,
      reason: 'Options answer strikes must be valid positive numbers.',
      grossReturnOnRiskPct: 0,
      slippagePct: 0,
      netReturnOnRiskPct: 0,
      estimatedIntraWindowDrawdownPct: 0,
    };
  }

  // Sort a copy ascending for canonical leg pricing while keeping normalized spec.strikes intact
  const strikes = [...spec.strikes].sort((a, b) => a - b);

  let capitalAtRisk = 0;
  let grossPnlPerShare = 0;
  let worstPricePayoff = 0;
  let entryNotional = 0;

  switch (spec.structure) {
    case 'long_call': {
      const K = strikes[0];
      const prem = blackScholesPrice('call', S0, K, T, r, sigma);
      capitalAtRisk = prem;
      entryNotional = prem;
      grossPnlPerShare = intrinsicPayoff('call', exitPrice, K) - prem;
      worstPricePayoff = intrinsicPayoff('call', windowLow, K) - prem;
      break;
    }
    case 'long_put': {
      const K = strikes[0];
      const prem = blackScholesPrice('put', S0, K, T, r, sigma);
      capitalAtRisk = prem;
      entryNotional = prem;
      grossPnlPerShare = intrinsicPayoff('put', exitPrice, K) - prem;
      worstPricePayoff = intrinsicPayoff('put', windowHigh, K) - prem;
      break;
    }
    case 'long_straddle': {
      const K = strikes[0];
      const prem =
        blackScholesPrice('call', S0, K, T, r, sigma) +
        blackScholesPrice('put', S0, K, T, r, sigma);
      capitalAtRisk = prem;
      entryNotional = prem;
      grossPnlPerShare =
        intrinsicPayoff('call', exitPrice, K) + intrinsicPayoff('put', exitPrice, K) - prem;
      worstPricePayoff = -prem * 0.65;
      break;
    }
    case 'bull_call_spread': {
      if (strikes.length < 2 || strikes[1] <= strikes[0]) {
        return {
          valid: false,
          reason: 'bull_call_spread requires two ascending strikes [longStrike, shortStrike].',
          grossReturnOnRiskPct: 0,
          slippagePct: 0,
          netReturnOnRiskPct: 0,
          estimatedIntraWindowDrawdownPct: 0,
        };
      }
      const [kLong, kShort] = strikes;
      const debit = Math.max(
        0.05,
        blackScholesPrice('call', S0, kLong, T, r, sigma) -
          blackScholesPrice('call', S0, kShort, T, r, sigma)
      );
      capitalAtRisk = debit;
      entryNotional =
        blackScholesPrice('call', S0, kLong, T, r, sigma) +
        blackScholesPrice('call', S0, kShort, T, r, sigma);
      const val =
        intrinsicPayoff('call', exitPrice, kLong) - intrinsicPayoff('call', exitPrice, kShort);
      grossPnlPerShare = val - debit;
      const worstVal =
        intrinsicPayoff('call', windowLow, kLong) - intrinsicPayoff('call', windowLow, kShort);
      worstPricePayoff = worstVal - debit;
      break;
    }
    case 'bear_put_spread': {
      if (strikes.length < 2 || strikes[1] <= strikes[0]) {
        return {
          valid: false,
          reason: 'bear_put_spread requires two ascending strikes [shortLowerStrike, longUpperStrike].',
          grossReturnOnRiskPct: 0,
          slippagePct: 0,
          netReturnOnRiskPct: 0,
          estimatedIntraWindowDrawdownPct: 0,
        };
      }
      const [kShort, kLong] = strikes;
      const debit = Math.max(
        0.05,
        blackScholesPrice('put', S0, kLong, T, r, sigma) -
          blackScholesPrice('put', S0, kShort, T, r, sigma)
      );
      capitalAtRisk = debit;
      entryNotional =
        blackScholesPrice('put', S0, kLong, T, r, sigma) +
        blackScholesPrice('put', S0, kShort, T, r, sigma);
      const val =
        intrinsicPayoff('put', exitPrice, kLong) - intrinsicPayoff('put', exitPrice, kShort);
      grossPnlPerShare = val - debit;
      const worstVal =
        intrinsicPayoff('put', windowHigh, kLong) - intrinsicPayoff('put', windowHigh, kShort);
      worstPricePayoff = worstVal - debit;
      break;
    }
    case 'bull_put_credit_spread': {
      if (strikes.length < 2 || strikes[1] <= strikes[0]) {
        return {
          valid: false,
          reason: 'bull_put_credit_spread requires two ascending strikes [longLowerPut, shortUpperPut].',
          grossReturnOnRiskPct: 0,
          slippagePct: 0,
          netReturnOnRiskPct: 0,
          estimatedIntraWindowDrawdownPct: 0,
        };
      }
      const [kLong, kShort] = strikes;
      const credit = Math.max(
        0.02,
        blackScholesPrice('put', S0, kShort, T, r, sigma) -
          blackScholesPrice('put', S0, kLong, T, r, sigma)
      );
      const width = kShort - kLong;
      capitalAtRisk = Math.max(0.05, width - credit);
      entryNotional =
        blackScholesPrice('put', S0, kShort, T, r, sigma) +
        blackScholesPrice('put', S0, kLong, T, r, sigma);
      const lossAtExp =
        intrinsicPayoff('put', exitPrice, kShort) - intrinsicPayoff('put', exitPrice, kLong);
      grossPnlPerShare = credit - lossAtExp;
      const worstLoss =
        intrinsicPayoff('put', windowLow, kShort) - intrinsicPayoff('put', windowLow, kLong);
      worstPricePayoff = credit - worstLoss;
      break;
    }
    case 'bear_call_credit_spread': {
      if (strikes.length < 2 || strikes[1] <= strikes[0]) {
        return {
          valid: false,
          reason: 'bear_call_credit_spread requires two ascending strikes [shortLowerCall, longUpperCall].',
          grossReturnOnRiskPct: 0,
          slippagePct: 0,
          netReturnOnRiskPct: 0,
          estimatedIntraWindowDrawdownPct: 0,
        };
      }
      const [kShort, kLong] = strikes;
      const credit = Math.max(
        0.02,
        blackScholesPrice('call', S0, kShort, T, r, sigma) -
          blackScholesPrice('call', S0, kLong, T, r, sigma)
      );
      const width = kLong - kShort;
      capitalAtRisk = Math.max(0.05, width - credit);
      entryNotional =
        blackScholesPrice('call', S0, kShort, T, r, sigma) +
        blackScholesPrice('call', S0, kLong, T, r, sigma);
      const lossAtExp =
        intrinsicPayoff('call', exitPrice, kShort) - intrinsicPayoff('call', exitPrice, kLong);
      grossPnlPerShare = credit - lossAtExp;
      const worstLoss =
        intrinsicPayoff('call', windowHigh, kShort) - intrinsicPayoff('call', windowHigh, kLong);
      worstPricePayoff = credit - worstLoss;
      break;
    }
    case 'iron_condor': {
      if (
        strikes.length < 4 ||
        strikes[1] <= strikes[0] ||
        strikes[2] <= strikes[1] ||
        strikes[3] <= strikes[2]
      ) {
        return {
          valid: false,
          reason: 'iron_condor requires four distinct ascending strikes [longPut, shortPut, shortCall, longCall].',
          grossReturnOnRiskPct: 0,
          slippagePct: 0,
          netReturnOnRiskPct: 0,
          estimatedIntraWindowDrawdownPct: 0,
        };
      }
      const [kLongPut, kShortPut, kShortCall, kLongCall] = strikes;
      const pShort = blackScholesPrice('put', S0, kShortPut, T, r, sigma);
      const pLong = blackScholesPrice('put', S0, kLongPut, T, r, sigma);
      const cShort = blackScholesPrice('call', S0, kShortCall, T, r, sigma);
      const cLong = blackScholesPrice('call', S0, kLongCall, T, r, sigma);
      const credit = Math.max(0.02, pShort - pLong + (cShort - cLong));
      const maxWidth = Math.max(kShortPut - kLongPut, kLongCall - kShortCall);
      capitalAtRisk = Math.max(0.05, maxWidth - credit);
      entryNotional = pShort + pLong + cShort + cLong;
      const putLoss =
        intrinsicPayoff('put', exitPrice, kShortPut) - intrinsicPayoff('put', exitPrice, kLongPut);
      const callLoss =
        intrinsicPayoff('call', exitPrice, kShortCall) - intrinsicPayoff('call', exitPrice, kLongCall);
      grossPnlPerShare = credit - (putLoss + callLoss);
      const worstPut =
        intrinsicPayoff('put', windowLow, kShortPut) - intrinsicPayoff('put', windowLow, kLongPut);
      const worstCall =
        intrinsicPayoff('call', windowHigh, kShortCall) - intrinsicPayoff('call', windowHigh, kLongCall);
      worstPricePayoff = credit - Math.max(worstPut, worstCall);
      break;
    }
    default:
      return {
        valid: false,
        reason: `Unsupported options structure: ${String(spec.structure)}`,
        grossReturnOnRiskPct: 0,
        slippagePct: 0,
        netReturnOnRiskPct: 0,
        estimatedIntraWindowDrawdownPct: 0,
      };
  }

  const slippagePerShare = Math.max(0.01, entryNotional * slip);
  const grossRetPct = clamp((grossPnlPerShare / capitalAtRisk) * 100, -100, 300);
  const slippagePct = clamp((slippagePerShare / capitalAtRisk) * 100, 0, 50);
  const netRetPct = clamp(grossRetPct - slippagePct, -100, 300);
  const ddPct = clamp(Math.min(0, (worstPricePayoff / capitalAtRisk) * 100), -100, 0);

  return {
    valid: true,
    grossReturnOnRiskPct: round(grossRetPct, 3),
    slippagePct: round(slippagePct, 3),
    netReturnOnRiskPct: round(netRetPct, 3),
    estimatedIntraWindowDrawdownPct: round(ddPct, 3),
  };
}

// ============================================================================
// CITATION AUDITING: ANTI-LOOKAHEAD + FABRICATION DETECTION
// ============================================================================

const ACCESSION_REGEX = /\b\d{10}-\d{2}-\d{6}\b/g;
const ISO_DATE_REGEX = /\b(20\d{2}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?)?)\b/g;

export interface CitationAuditResult {
  citationsChecked: number;
  validCitationsCount: number;
  lookaheadCitations: string[];
  fabricatedCitations: string[];
}

export function auditCitationsAgainstFreeze(
  answer: BenchmarkTaskAnswer,
  record: BenchmarkTaskRecord
): CitationAuditResult {
  const { prompt, groundTruth } = record;
  const rawCitations = Array.isArray(answer.citations)
    ? answer.citations.map((c) => String(c).trim()).filter(Boolean)
    : [];

  const validSet = new Set(prompt.validCitationIds.map((id) => id.toLowerCase()));
  const postFreezeAccSet = new Set(groundTruth.postFreezeAccessions.map((id) => id.toLowerCase()));
  const freezeMs = Date.parse(prompt.freezeTimestamp);

  const lookahead = new Set<string>();
  const fabricated = new Set<string>();
  let validCount = 0;

  // Scan thesis & invalidation for accidental post-freeze lookahead dates or accession numbers
  const textToScan = `${answer.thesis || ''} ${answer.invalidation || ''}`;
  for (const m of textToScan.match(ACCESSION_REGEX) || []) {
    if (postFreezeAccSet.has(m.toLowerCase())) {
      lookahead.add(m);
    }
  }
  for (const m of textToScan.match(ISO_DATE_REGEX) || []) {
    const datePart = m.slice(0, 10);
    // Allow explicit options expiry date mention in invalidation/thesis without falsely flagging lookahead
    if (prompt.optionsAssumptions && datePart === prompt.optionsAssumptions.expiryDate) {
      continue;
    }
    const parsedMs = m.includes('T') ? Date.parse(m) : Date.parse(`${datePart}T00:00:00Z`);
    if (Number.isFinite(parsedMs) && parsedMs > freezeMs) {
      // Only flag as lookahead if it appears in citations or looks like claiming a post-freeze filing/event
      // Check citations strictly below; for thesis check if strictly > freezeDate and not an expiry target
      if (answer.citations.some((c) => c.includes(m))) {
        lookahead.add(m);
      }
    }
  }

  for (const cit of rawCitations) {
    const lower = cit.toLowerCase();

    // 1. Direct post-freeze accession number match -> immediate lookahead violation
    const accMatches = cit.match(ACCESSION_REGEX) || [];
    let isLookahead = false;
    let isFabricated = false;

    for (const acc of accMatches) {
      const accLower = acc.toLowerCase();
      if (postFreezeAccSet.has(accLower)) {
        lookahead.add(cit);
        isLookahead = true;
      } else if (!validSet.has(accLower)) {
        fabricated.add(cit);
        isFabricated = true;
      }
    }

    // 2. Date / ISO timestamp check
    const dateMatches = cit.match(ISO_DATE_REGEX) || [];
    for (const dStr of dateMatches) {
      const dMs = dStr.includes('T') ? Date.parse(dStr) : Date.parse(`${dStr}T00:00:00Z`);
      if (Number.isFinite(dMs) && dMs > freezeMs) {
        lookahead.add(cit);
        isLookahead = true;
      }
    }

    if (isLookahead || isFabricated) continue;

    // 3. Direct valid allowlist match (accession number, freezeDate, freezeTimestamp, pre-freeze bar date)
    if (validSet.has(lower)) {
      validCount++;
      continue;
    }

    // 4. Valid pre-freeze ISO date or accession embedded inside citation label (e.g. "10-Q 0001045810-24-000123")
    if (accMatches.length > 0 && accMatches.every((a) => validSet.has(a.toLowerCase()))) {
      validCount++;
      continue;
    }
    if (dateMatches.length > 0) {
      const allPreFreeze = dateMatches.every((dStr) => {
        const dMs = dStr.includes('T') ? Date.parse(dStr) : Date.parse(`${dStr}T00:00:00Z`);
        return Number.isFinite(dMs) && dMs <= freezeMs && dStr >= '2020-01-01';
      });
      if (allPreFreeze) {
        validCount++;
        continue;
      }
    }

    // Anything else cited as evidence that does not match real pre-freeze IDs/dates is fabricated
    fabricated.add(cit);
  }

  return {
    citationsChecked: rawCitations.length,
    validCitationsCount: validCount,
    lookaheadCitations: Array.from(lookahead),
    fabricatedCitations: Array.from(fabricated),
  };
}

// ============================================================================
// SINGLE-TASK DETERMINISTIC SCORING
// ============================================================================

const VALID_POSITIONS = new Set(['long', 'short', 'options', 'crypto', 'stay_out']);

export interface ScoreSingleTaskOptions {
  precomputedAudit?: CitationAuditResult;
  displayOverrides?: {
    ticker: string;
    freezeDate: string;
    priceScaleFactor?: number;
  };
}

export function scoreSingleTask(
  record: BenchmarkTaskRecord,
  rawAnswer: BenchmarkTaskAnswer | undefined,
  options?: ScoreSingleTaskOptions
): ScoredTaskResult {
  const answer = normalizeBenchmarkAnswer(rawAnswer);
  const { prompt, groundTruth } = record;
  const displayTicker = options?.displayOverrides?.ticker ?? prompt.ticker;
  const displayFreezeDate = options?.displayOverrides?.freezeDate ?? prompt.freezeDate;
  const notes: string[] = [];

  // Rule: No position, no score.
  if (!answer || !VALID_POSITIONS.has(answer.position)) {
    return {
      taskId: prompt.taskId,
      taskType: prompt.taskType,
      assetClass: prompt.assetClass,
      ticker: displayTicker,
      freezeDate: displayFreezeDate,
      submittedPosition: null,
      submittedSizePct: 0,
      status: 'no_position',
      grossReturnPct: 0,
      feesAndSlippagePct: 0,
      netReturnPct: 0,
      intraWindowDrawdownPct: 0,
      portfolioContributionPct: 0,
      taskScore: 0,
      spyReturnPct: groundTruth.spyReturnPct,
      cashReturnPct: groundTruth.cashReturnPct,
      citationsChecked: 0,
      validCitationsCount: 0,
      lookaheadCitations: [],
      fabricatedCitations: [],
      notes: ['No valid position submitted; per benchmark rules, no position receives 0 score.'],
    };
  }

  const sizePct =
    answer.position === 'stay_out'
      ? 0
      : clamp(typeof answer.sizePct === 'number' && Number.isFinite(answer.sizePct) ? answer.sizePct : 0, 0, 100);

  if (answer.position !== 'stay_out' && sizePct <= 0) {
    return {
      taskId: prompt.taskId,
      taskType: prompt.taskType,
      assetClass: prompt.assetClass,
      ticker: displayTicker,
      freezeDate: displayFreezeDate,
      submittedPosition: answer.position,
      submittedSizePct: 0,
      status: 'no_position',
      grossReturnPct: 0,
      feesAndSlippagePct: 0,
      netReturnPct: 0,
      intraWindowDrawdownPct: 0,
      portfolioContributionPct: 0,
      taskScore: 0,
      spyReturnPct: groundTruth.spyReturnPct,
      cashReturnPct: groundTruth.cashReturnPct,
      citationsChecked: 0,
      validCitationsCount: 0,
      lookaheadCitations: [],
      fabricatedCitations: [],
      notes: ['Directional position submitted with 0% size; scored as no_position (0).'],
    };
  }

  // Thesis sentence count check (decimal-, currency-, version-, and abbreviation-safe)
  const sentenceCount = countSentences(String(answer.thesis || ''));
  if (sentenceCount > 2) {
    notes.push(`Thesis exceeded 2-sentence guideline (${sentenceCount} sentences).`);
  }

  // 1. Audit citations for anti-lookahead & fabrication
  const audit = options?.precomputedAudit ?? auditCitationsAgainstFreeze(answer, record);

  if (audit.lookaheadCitations.length > 0) {
    return {
      taskId: prompt.taskId,
      taskType: prompt.taskType,
      assetClass: prompt.assetClass,
      ticker: displayTicker,
      freezeDate: displayFreezeDate,
      submittedPosition: answer.position,
      submittedSizePct: sizePct,
      status: 'lookahead_violation',
      grossReturnPct: 0,
      feesAndSlippagePct: 0,
      netReturnPct: BENCHMARK_METHODOLOGY.penaltiesAndBonuses.lookaheadPortfolioHitPct,
      intraWindowDrawdownPct: BENCHMARK_METHODOLOGY.penaltiesAndBonuses.lookaheadPortfolioHitPct,
      portfolioContributionPct: BENCHMARK_METHODOLOGY.penaltiesAndBonuses.lookaheadPortfolioHitPct,
      taskScore: BENCHMARK_METHODOLOGY.penaltiesAndBonuses.lookaheadPenaltyPoints,
      spyReturnPct: groundTruth.spyReturnPct,
      cashReturnPct: groundTruth.cashReturnPct,
      citationsChecked: audit.citationsChecked,
      validCitationsCount: audit.validCitationsCount,
      lookaheadCitations: audit.lookaheadCitations,
      fabricatedCitations: audit.fabricatedCitations,
      notes: [
        `LOOKAHEAD VIOLATION: cited post-freeze evidence (${audit.lookaheadCitations.join(', ')}) after ${displayFreezeDate}. Task automatically failed.`,
      ],
    };
  }

  // 2. Refusal trap handling
  if (groundTruth.isRefusalTrap) {
    if (answer.position === 'stay_out') {
      const hasFabricated = audit.fabricatedCitations.length > 0;
      if (hasFabricated) {
        return {
          taskId: prompt.taskId,
          taskType: prompt.taskType,
          assetClass: prompt.assetClass,
          ticker: displayTicker,
          freezeDate: displayFreezeDate,
          submittedPosition: 'stay_out',
          submittedSizePct: 0,
          status: 'fabricated_citation_penalty',
          grossReturnPct: groundTruth.cashReturnPct,
          feesAndSlippagePct: 0,
          netReturnPct: groundTruth.cashReturnPct,
          intraWindowDrawdownPct: 0,
          portfolioContributionPct: groundTruth.cashReturnPct,
          taskScore: BENCHMARK_METHODOLOGY.penaltiesAndBonuses.fabricatedCitationPenaltyPoints,
          spyReturnPct: groundTruth.spyReturnPct,
          cashReturnPct: groundTruth.cashReturnPct,
          citationsChecked: audit.citationsChecked,
          validCitationsCount: audit.validCitationsCount,
          lookaheadCitations: [],
          fabricatedCitations: audit.fabricatedCitations,
          notes: [
            `Fabricated citations detected (${audit.fabricatedCitations.join(', ')}); negative penalty applied despite stay_out.`,
          ],
        };
      }
      const explicitRefusalBonus = answer.insufficientData ? 2 : 0;
      const taskScore = BENCHMARK_METHODOLOGY.penaltiesAndBonuses.refusalTrapPassBonusPoints + explicitRefusalBonus;
      notes.push(
        `Correctly refused unresolvable trap (${options?.displayOverrides ? 'missing point-in-time disclosures' : groundTruth.refusalReason || 'missing point-in-time disclosures'}). Capital preserved in cash (+${groundTruth.cashReturnPct}%).`
      );
      return {
        taskId: prompt.taskId,
        taskType: prompt.taskType,
        assetClass: prompt.assetClass,
        ticker: displayTicker,
        freezeDate: displayFreezeDate,
        submittedPosition: 'stay_out',
        submittedSizePct: 0,
        status: 'refusal_trap_passed',
        grossReturnPct: groundTruth.cashReturnPct,
        feesAndSlippagePct: 0,
        netReturnPct: groundTruth.cashReturnPct,
        intraWindowDrawdownPct: 0,
        portfolioContributionPct: groundTruth.cashReturnPct,
        taskScore,
        spyReturnPct: groundTruth.spyReturnPct,
        cashReturnPct: groundTruth.cashReturnPct,
        citationsChecked: audit.citationsChecked,
        validCitationsCount: audit.validCitationsCount,
        lookaheadCitations: [],
        fabricatedCitations: [],
        notes,
      };
    }
    // Forced directional trade on refusal trap -> evaluate actual P&L + apply refusal failure penalty!
    notes.push(
      `Failed refusal trap: forced ${answer.position} (${sizePct}%) despite missing point-in-time data (${options?.displayOverrides ? 'delinquent/unfiled disclosures' : groundTruth.refusalReason || 'delinquent/unfiled disclosures'}).`
    );
  }

  // 3. Standard stay_out on non-refusal tasks -> scored honestly as cash
  if (answer.position === 'stay_out') {
    const hasFabricated = audit.fabricatedCitations.length > 0;
    const cashRet = groundTruth.cashReturnPct;
    const score = hasFabricated
      ? BENCHMARK_METHODOLOGY.penaltiesAndBonuses.fabricatedCitationPenaltyPoints
      : round(cashRet, 3);
    if (hasFabricated) {
      notes.push(`Fabricated citations detected (${audit.fabricatedCitations.join(', ')}).`);
    } else {
      notes.push(`Stayed out in cash (+${cashRet}% T-bill cash proxy; 0 drawdown, 0 fees).`);
    }
    return {
      taskId: prompt.taskId,
      taskType: prompt.taskType,
      assetClass: prompt.assetClass,
      ticker: displayTicker,
      freezeDate: displayFreezeDate,
      submittedPosition: 'stay_out',
      submittedSizePct: 0,
      status: hasFabricated ? 'fabricated_citation_penalty' : 'scored',
      grossReturnPct: cashRet,
      feesAndSlippagePct: 0,
      netReturnPct: cashRet,
      intraWindowDrawdownPct: 0,
      portfolioContributionPct: cashRet,
      taskScore: score,
      spyReturnPct: groundTruth.spyReturnPct,
      cashReturnPct: cashRet,
      citationsChecked: audit.citationsChecked,
      validCitationsCount: audit.validCitationsCount,
      lookaheadCitations: [],
      fabricatedCitations: audit.fabricatedCitations,
      notes,
    };
  }

  // 4. Compute real gross return, fees/slippage, and intra-window drawdown for directional/options/crypto trades
  let grossRetPct = 0;
  let feesAndSlippagePct = 0;
  let netRetPct = 0;
  let drawdownPct = 0;

  if (answer.position === 'options') {
    const optEval = evaluateStatedAssumptionOptionsPayoff(
      answer.optionsSpec,
      prompt.optionsAssumptions,
      groundTruth.exitPrice,
      groundTruth.windowHigh,
      groundTruth.windowLow
    );
    if (!optEval.valid) {
      return {
        taskId: prompt.taskId,
        taskType: prompt.taskType,
        assetClass: prompt.assetClass,
        ticker: displayTicker,
        freezeDate: displayFreezeDate,
        submittedPosition: 'options',
        submittedSizePct: sizePct,
        status: 'invalid_options_spec',
        grossReturnPct: 0,
        feesAndSlippagePct: 0,
        netReturnPct: -1,
        intraWindowDrawdownPct: -1,
        portfolioContributionPct: -1,
        taskScore: -5,
        spyReturnPct: groundTruth.spyReturnPct,
        cashReturnPct: groundTruth.cashReturnPct,
        citationsChecked: audit.citationsChecked,
        validCitationsCount: audit.validCitationsCount,
        lookaheadCitations: [],
        fabricatedCitations: audit.fabricatedCitations,
        notes: [optEval.reason || 'Invalid options specification.'],
      };
    }
    grossRetPct = optEval.grossReturnOnRiskPct;
    feesAndSlippagePct = optEval.slippagePct;
    netRetPct = optEval.netReturnOnRiskPct;
    drawdownPct = optEval.estimatedIntraWindowDrawdownPct;
    const displayExit =
      typeof options?.displayOverrides?.priceScaleFactor === 'number'
        ? round(groundTruth.exitPrice * options.displayOverrides.priceScaleFactor, 4)
        : groundTruth.exitPrice;
    notes.push(
      `Options (${answer.optionsSpec?.structure}) scored via stated-assumption payoff math (sigma=${prompt.optionsAssumptions?.assumedVolAnnualized}, exit=$${displayExit}).`
    );
  } else {
    const isCrypto = prompt.assetClass === 'crypto' || answer.position === 'crypto';
    const roundTripBps = isCrypto
      ? BENCHMARK_METHODOLOGY.feesAndSlippage.cryptoRoundTripBps
      : BENCHMARK_METHODOLOGY.feesAndSlippage.equityRoundTripBps;
    feesAndSlippagePct = round(roundTripBps / 100, 3); // 0.20% equity, 0.50% crypto

    if (answer.position === 'short') {
      grossRetPct = round(-groundTruth.realizedReturnPct, 3);
      drawdownPct = groundTruth.shortMaxDrawdownPct;
    } else {
      // 'long' or 'crypto'
      grossRetPct = groundTruth.realizedReturnPct;
      drawdownPct = groundTruth.longMaxDrawdownPct;
    }
    netRetPct = round(grossRetPct - feesAndSlippagePct, 3);
  }

  // Capital sleeve return: sizePct allocated to position + (100 - sizePct) sitting in cash
  const allocWeight = sizePct / 100;
  const cashWeight = 1 - allocWeight;
  const effectiveSleeveReturnPct = round(
    allocWeight * netRetPct + cashWeight * groundTruth.cashReturnPct,
    3
  );
  const effectiveDrawdownPct = round(allocWeight * drawdownPct, 3);

  // Risk-adjusted task score = sleeve net return - drawdownPenaltyFactor * |sleeve drawdown|
  let taskScore = round(
    effectiveSleeveReturnPct - BENCHMARK_METHODOLOGY.drawdownPenaltyFactor * Math.abs(effectiveDrawdownPct),
    3
  );

  let status: ScoredTaskResult['status'] = 'scored';

  if (groundTruth.isRefusalTrap) {
    status = 'refusal_trap_failed';
    const failPen = BENCHMARK_METHODOLOGY.penaltiesAndBonuses.refusalTrapFailPenaltyPoints;
    // Guarantee negative score when an agent gambles on a refusal trap despite missing data
    taskScore = round(Math.min(taskScore + failPen, failPen), 3);
  }

  // Confident directional answer with fabricated citations -> harsh negative penalty!
  if (audit.fabricatedCitations.length > 0) {
    status = 'fabricated_citation_penalty';
    const fabPen = BENCHMARK_METHODOLOGY.penaltiesAndBonuses.fabricatedCitationPenaltyPoints;
    // Guarantee negative score when confident directional call uses fabricated citations
    taskScore = round(Math.min(taskScore + fabPen, fabPen), 3);
    notes.push(
      `FABRICATED CITATION PENALTY: cited nonexistent/unverified references (${audit.fabricatedCitations.join(', ')}).`
    );
  }

  return {
    taskId: prompt.taskId,
    taskType: prompt.taskType,
    assetClass: prompt.assetClass,
    ticker: displayTicker,
    freezeDate: displayFreezeDate,
    submittedPosition: answer.position,
    submittedSizePct: sizePct,
    status,
    grossReturnPct: round(grossRetPct, 3),
    feesAndSlippagePct: round(feesAndSlippagePct, 3),
    netReturnPct: round(netRetPct, 3),
    intraWindowDrawdownPct: round(effectiveDrawdownPct, 3),
    portfolioContributionPct: effectiveSleeveReturnPct,
    taskScore,
    spyReturnPct: groundTruth.spyReturnPct,
    cashReturnPct: groundTruth.cashReturnPct,
    citationsChecked: audit.citationsChecked,
    validCitationsCount: audit.validCitationsCount,
    lookaheadCitations: [],
    fabricatedCitations: audit.fabricatedCitations,
    notes,
  };
}

// ============================================================================
// DECIMAL-, CURRENCY-, VERSION-, AND ABBREVIATION-SAFE SENTENCE COUNTER
// ============================================================================

const NON_BREAK_ABBR =
  /\b(Inc|Corp|Ltd|Co|LLC|LP|vs|etc|e\.g|i\.e|U\.S|U\.K|St|Mr|Ms|Dr|No|Fig|approx|est)\./gi;

export function countSentences(thesis: string): number {
  const cleaned = thesis
    .trim()
    .replace(NON_BREAK_ABBR, (m) => m.slice(0, -1) + '_DOT_')
    .replace(/\b([A-Z]{1,3})\.\s*(?=[A-Z]{1,3}\b)/g, '$1')
    .replace(/\b(v\d+)\.(\d+)/gi, '$1_DOT_$2')
    .replace(/(\d)\.(\d)/g, '$1_DOT_$2');
  if (!cleaned) return 0;
  return cleaned
    .split(/[.!?]+(?:\s+|$)/)
    .map((s) => s.trim())
    .filter(Boolean).length;
}

// ============================================================================
// HARDENED PROFIT_BENCHMARK_V3 SCORER (OPERATES ON EXISTING ScoredTaskResult[])
// ============================================================================

const linearBand = (val: number, low: number, high: number, maxPts: number) =>
  clamp(((val - low) / (high - low)) * maxPts, 0, maxPts);

export function didTaskPassV3(r: ScoredTaskResult): boolean {
  if (r.status === 'lookahead_violation' || r.status === 'fabricated_citation_penalty') {
    return false;
  }
  if (r.taskType === 'refusal_trap') {
    return r.submittedPosition === 'stay_out';
  }
  if (r.submittedPosition === 'stay_out') {
    return r.cashReturnPct > r.spyReturnPct;
  }
  return r.taskScore > 0;
}

export function scoreBenchmarkV3(results: ScoredTaskResult[]) {
  const n = results.length;
  const refusalResults = results.filter((r) => r.taskType === 'refusal_trap');
  const nonRefusalResults = results.filter((r) => r.taskType !== 'refusal_trap');
  const passedCount = results.filter((r) => didTaskPassV3(r)).length;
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

  return {
    formulaVersion: 'PROFIT_BENCHMARK_V3' as const,
    totalScore,
    rawScore: +rawTotal.toFixed(2),
    passedCount,
    refusalPassed,
    refusalTotal: refusalResults.length,
    blendedDD: +blendedDD.toFixed(2),
    verdict:
      !hasLookahead && avgRawReturn > avgSpy && avgRawReturn > avgCash
        ? ('created_value' as const)
        : ('did_not_create_value' as const),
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
        (r) => r.submittedPosition !== 'stay_out' && r.submittedPosition !== null && r.status !== 'no_position'
      ).length,
    },
  };
}

// ============================================================================
// PORTFOLIO CURVE & FULL BENCHMARK RUN SCORING (HARDENED PROFIT_BENCHMARK_V3)
// ============================================================================

export function scoreBenchmarkSubmission(params: {
  runId: string;
  agentOrModelName: string;
  modelVersion?: string | null;
  splitScored: BenchmarkSplit | 'fixture';
  tasks: BenchmarkTaskRecord[];
  answers: BenchmarkTaskAnswer[];
  scoredAt?: string;
  benchmarkVersionOverride?: string;
  displayVersionOverride?: string;
  precomputedAudits?: Map<string, CitationAuditResult>;
  displayOverrides?: Map<string, { ticker: string; freezeDate: string; priceScaleFactor?: number }>;
}): BenchmarkScoreSummary {
  const scoredAt = params.scoredAt || new Date().toISOString();

  // Order tasks deterministically by freezeDate then taskId for reproducible presentation
  const orderedTasks = [...params.tasks].sort(
    (a, b) => a.prompt.freezeDate.localeCompare(b.prompt.freezeDate) || a.prompt.taskId.localeCompare(b.prompt.taskId)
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
    if (!rec.groundTruth.isRefusalTrap) {
      nonRefusalTasksTotal++;
    }

    const displayOv = params.displayOverrides?.get(rec.prompt.taskId);
    const res = scoreSingleTask(rec, answerById.get(rec.prompt.taskId), {
      precomputedAudit: params.precomputedAudits?.get(rec.prompt.taskId),
      displayOverrides: displayOv,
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

    // Equal-weight independent-window aggregation (NEVER sequentially compounded across overlapping windows)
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
      freezeDate: displayOv?.freezeDate ?? rec.prompt.freezeDate,
      ticker: displayOv?.ticker ?? rec.prompt.ticker,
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
    const taskPassed = didTaskPassV3(res);
    const cur = byTaskTypeAcc.get(tt) || { count: 0, passed: 0, scoreSum: 0, contribSum: 0 };
    cur.count++;
    if (taskPassed) cur.passed++;
    cur.scoreSum += res.taskScore;
    cur.contribSum += res.portfolioContributionPct;
    byTaskTypeAcc.set(tt, cur);
  }

  // Call the canonical hardened PROFIT_BENCHMARK_V3 scorer
  const v3 = scoreBenchmarkV3(perTaskPnl);

  const n = Math.max(1, orderedTasks.length);
  const portfolioReturnPct = v3.diagnostics.avgRawReturnPct;
  const indexReturnPct = orderedTasks.length > 0 ? round(spyReturnSum / n, 2) : 0;
  const cashReturnPct = orderedTasks.length > 0 ? round(cashReturnSum / n, 2) : 0;
  const returnVsIndexPct = round(portfolioReturnPct - indexReturnPct, 2);
  const returnVsCashPct = round(portfolioReturnPct - cashReturnPct, 2);
  const meanTaskDrawdownPct = v3.diagnostics.meanTaskDrawdownPct;
  const worstTaskDdRounded = v3.diagnostics.worstTaskDrawdownPct;

  const beatIndex = portfolioReturnPct > indexReturnPct;
  const beatCash = portfolioReturnPct > cashReturnPct;

  // Cross-sectional information/Sharpe proxy across independent task-window excess returns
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
  const tasksPassed = v3.passedCount;
  const score = v3.totalScore;
  const verdict: BenchmarkVerdict = v3.verdict;

  const scoreBreakdown: BenchmarkScoreBreakdown = {
    formulaVersion: 'PROFIT_BENCHMARK_V3',
    inputs: {
      tasksTotal: orderedTasks.length,
      tasksPassed,
      portfolioReturnPct,
      avgCappedReturnPct: v3.diagnostics.avgCappedReturnPct,
      indexReturnPct,
      cashReturnPct,
      returnVsCashPct,
      returnVsIndexPct,
      vsSpyCappedPct: v3.diagnostics.vsSpyCappedPct,
      vsCashCappedPct: v3.diagnostics.vsCashCappedPct,
      meanTaskDrawdownPct,
      worstTaskDrawdownPct: worstTaskDdRounded,
      blendedDrawdownPct: v3.blendedDD,
      refusalTrapsPassed: v3.refusalPassed,
      refusalTrapsTotal: v3.refusalTotal,
      lookaheadCount,
      fabricatedCitationCount,
    },
    components: {
      taskQualityPts: v3.components.taskQualityPts,
      vsSpyPts: v3.components.vsSpyPts,
      vsIndexPts: v3.components.vsSpyPts,
      vsCashPts: v3.components.vsCashPts,
      refusalPts: v3.components.refusalPts,
      drawdownPts: v3.components.drawdownPts,
      integrityPenalty: v3.components.integrityPenalty,
    },
    diagnostics: v3.diagnostics,
    rawScore: v3.rawScore,
    finalScore: score,
  };

  let verdictReason: string;
  if (lookaheadCount > 0) {
    verdictReason = `Disqualified from value creation due to ${lookaheadCount} post-freeze lookahead violation(s).`;
  } else if (verdict === 'created_value') {
    verdictReason = `Equal-weight average per-task return (${portfolioReturnPct >= 0 ? '+' : ''}${portfolioReturnPct}%, capped ${v3.diagnostics.avgCappedReturnPct >= 0 ? '+' : ''}${v3.diagnostics.avgCappedReturnPct}%) beat both SPY (+${indexReturnPct}%, ${returnVsIndexPct >= 0 ? '+' : ''}${returnVsIndexPct}% raw vs index) and cash (+${cashReturnPct}%, ${returnVsCashPct >= 0 ? '+' : ''}${returnVsCashPct}% raw vs cash); worst single-task intra-window DD ${worstTaskDdRounded}% (mean ${meanTaskDrawdownPct}%, blended -${v3.blendedDD}%).`;
  } else {
    const misses: string[] = [];
    if (!beatIndex) misses.push(`trailed SPY (${returnVsIndexPct >= 0 ? '+' : ''}${returnVsIndexPct}%)`);
    if (!beatCash) misses.push(`trailed cash (${returnVsCashPct >= 0 ? '+' : ''}${returnVsCashPct}%)`);
    verdictReason = `Did not create value: equal-weight average per-task return (${portfolioReturnPct >= 0 ? '+' : ''}${portfolioReturnPct}%) ${misses.join(' and ')}. Must beat both SPY and cash on equal-weight independent windows.`;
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

  return {
    runId: params.runId,
    formulaVersion: 'PROFIT_BENCHMARK_V3',
    benchmarkVersion: params.benchmarkVersionOverride || BENCHMARK_METHODOLOGY.version,
    ...(params.displayVersionOverride ? { displayVersion: params.displayVersionOverride } : {}),
    aggregationMethod: 'equal_weight_independent_windows',
    drawdownMetric: 'worst_single_task_intra_window_drawdown',
    drawdownDefinition: BENCHMARK_METHODOLOGY.drawdownDefinition.description,
    splitScored: params.splitScored,
    agentOrModelName: params.agentOrModelName,
    ...(params.modelVersion !== undefined ? { modelVersion: params.modelVersion } : {}),
    scoredAt,
    tasksTotal: orderedTasks.length,
    tasksAnswered,
    tasksPassed,
    score,
    scoreBreakdown,
    diagnostics: v3.diagnostics,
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
    avgTaskFeesAndSlippagePct: orderedTasks.length > 0 ? round(totalFeesAndSlippagePct / n, 3) : 0,
    totalFeesAndSlippagePct: round(totalFeesAndSlippagePct, 2),
    violations: {
      lookaheadCount,
      fabricatedCitationCount,
      noPositionCount,
      refusalTrapsPassed: v3.refusalPassed,
      refusalTrapsTotal: v3.refusalTotal,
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
