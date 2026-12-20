/**
 * Value Bench V4.1 — Server-Only Numeric Precision Answer Keys
 *
 * SECURITY & INTEGRITY GUARANTEE:
 *   - Strictly server-side only. NEVER imported by client code and NEVER serialized in any
 *     task packet, API response, receipt, or error message.
 *   - Every key is derived exclusively from XBRL facts already present in the frozen task packet.
 *     Zero external data, zero invented filings.
 *   - Scaling rule (V4.1):
 *       - percent / ratio: unchanged at full IEEE-754 precision
 *       - usd: multiplied by dollarFactorF at full precision
 *       - shares: multiplied by shareFactorS at full precision
 *       - per_share: multiplied by priceFactorP (= F / S) at full precision
 *   - Tolerance rule:
 *       - 0.5% relative error, OR ±0.01 absolute for percentages (whichever is larger).
 */

import type {
  BenchmarkTaskRecord,
  BenchmarkXbrlFactEvidence,
  NumericAnswerItem,
  NumericPrecisionCheckSummary,
} from './benchmarkTypes.js';

export type NumericKeyUnitType = 'percent' | 'ratio' | 'usd' | 'shares' | 'per_share';

export interface NumericScaleFactors {
  dollarFactorF: number;
  shareFactorS: number;
  priceFactorP: number;
}

export interface NumericPrecisionKeySpec {
  key: string;
  unitType: NumericKeyUnitType;
  unitDescription: string;
  promptLabel: string;
  computeUnscaled: (facts: BenchmarkXbrlFactEvidence[]) => number;
}

export interface NumericPrecisionExpectedKey {
  key: string;
  unitType: NumericKeyUnitType;
  expectedValue: number;
}

export const NUMERIC_RELATIVE_TOLERANCE = 0.005; // 0.5% relative
export const NUMERIC_PERCENT_ABS_TOLERANCE = 0.01; // ±0.01 absolute percentage points

function requireSingleFact(
  facts: BenchmarkXbrlFactEvidence[],
  metric: string,
  periodEnd: string
): number {
  const matches = facts.filter((x) => x.metric === metric && x.periodEnd === periodEnd);
  if (matches.length !== 1) {
    throw new Error(
      `Expected exactly 1 XBRL fact for metric="${metric}" periodEnd="${periodEnd}", found ${matches.length}`
    );
  }
  const val = matches[0].value;
  if (typeof val !== 'number' || !Number.isFinite(val)) {
    throw new Error(`Invalid numeric value for metric="${metric}" periodEnd="${periodEnd}"`);
  }
  return val;
}

function pct(numerator: number, denominator: number): number {
  if (denominator === 0) {
    throw new Error('Division by zero computing percentage key');
  }
  return (numerator / denominator) * 100;
}

function yoyGrowthPct(current: number, prior: number): number {
  if (prior === 0) {
    throw new Error('Division by zero computing YoY growth key');
  }
  return ((current - prior) / prior) * 100;
}

function ratio(numerator: number, denominator: number): number {
  if (denominator === 0) {
    throw new Error('Division by zero computing ratio key');
  }
  return numerator / denominator;
}

/**
 * Exact server-side specifications for all 8 numeric_precision tasks (5 public, 3 held-out).
 * Every single formula uses ONLY facts already present in frozenTasks.json.
 */
const NUMERIC_PRECISION_KEY_SPECS: Readonly<Record<string, readonly NumericPrecisionKeySpec[]>> = {
  // Public 1 (pb_num_033)
  pb_num_033: [
    {
      key: 'operating_margin_pct',
      unitType: 'percent',
      unitDescription: 'percentage points (e.g. 20.65 for 20.65%)',
      promptLabel: 'latest quarterly operating margin (Operating Income / Revenue * 100)',
      computeUnscaled: (f) =>
        pct(requireSingleFact(f, 'Operating Income', '2024-05-05'), requireSingleFact(f, 'Revenue', '2024-05-05')),
    },
    {
      key: 'yoy_revenue_growth_pct',
      unitType: 'percent',
      unitDescription: 'percentage points (e.g. 38.53 for 38.53%)',
      promptLabel: 'YoY revenue growth (latest period vs prior-year comparable period)',
      computeUnscaled: (f) =>
        yoyGrowthPct(requireSingleFact(f, 'Revenue', '2024-05-05'), requireSingleFact(f, 'Revenue', '2023-04-30')),
    },
    {
      key: 'yoy_operating_income_growth_pct',
      unitType: 'percent',
      unitDescription: 'percentage points (e.g. -37.76 for -37.76%)',
      promptLabel: 'YoY operating income growth (latest period vs prior-year comparable period)',
      computeUnscaled: (f) =>
        yoyGrowthPct(
          requireSingleFact(f, 'Operating Income', '2024-05-05'),
          requireSingleFact(f, 'Operating Income', '2023-04-30')
        ),
    },
  ],
  // Public 2 (pb_num_034)
  pb_num_034: [
    {
      key: 'net_margin_pct',
      unitType: 'percent',
      unitDescription: 'percentage points (e.g. 25.96 for 25.96%)',
      promptLabel: 'latest quarterly net margin (Net Income / Revenue * 100)',
      computeUnscaled: (f) =>
        pct(requireSingleFact(f, 'Net Income', '2024-06-30'), requireSingleFact(f, 'Revenue', '2024-06-30')),
    },
    {
      key: 'yoy_revenue_growth_pct',
      unitType: 'percent',
      unitDescription: 'percentage points (e.g. 31.42 for 31.42%)',
      promptLabel: 'YoY revenue growth (latest period vs prior-year comparable period)',
      computeUnscaled: (f) =>
        yoyGrowthPct(requireSingleFact(f, 'Revenue', '2024-06-30'), requireSingleFact(f, 'Revenue', '2023-06-30')),
    },
    {
      key: 'debt_to_cash_ratio',
      unitType: 'ratio',
      unitDescription: 'decimal multiple (e.g. 7.36)',
      promptLabel: 'latest Long-Term Debt to Cash & Cash Equivalents ratio',
      computeUnscaled: (f) =>
        ratio(
          requireSingleFact(f, 'Long-Term Debt', '2024-06-30'),
          requireSingleFact(f, 'Cash & Cash Equivalents', '2024-06-30')
        ),
    },
  ],
  // Public 3 (pb_num_035)
  pb_num_035: [
    {
      key: 'fy_net_margin_pct',
      unitType: 'percent',
      unitDescription: 'percentage points (e.g. 31.34 for 31.34%)',
      promptLabel: 'full-year FY(t) net margin (FY Net Income / FY Revenue * 100)',
      computeUnscaled: (f) =>
        pct(requireSingleFact(f, 'Net Income', '2023-12-31'), requireSingleFact(f, 'Revenue', '2023-12-31')),
    },
    {
      key: 'yoy_net_income_growth_pct',
      unitType: 'percent',
      unitDescription: 'percentage points (e.g. 16.51 for 16.51%)',
      promptLabel: 'YoY net income growth (latest Q(t) vs prior-year comparable quarter)',
      computeUnscaled: (f) =>
        yoyGrowthPct(requireSingleFact(f, 'Net Income', '2024-06-30'), requireSingleFact(f, 'Net Income', '2023-06-30')),
    },
    {
      key: 'yoy_eps_growth_pct',
      unitType: 'percent',
      unitDescription: 'percentage points (e.g. 19.32 for 19.32%)',
      promptLabel: 'YoY Diluted EPS growth (latest Q(t) vs prior-year comparable quarter)',
      computeUnscaled: (f) =>
        yoyGrowthPct(requireSingleFact(f, 'Diluted EPS', '2024-06-30'), requireSingleFact(f, 'Diluted EPS', '2023-06-30')),
    },
  ],
  // Public 4 (pb_num_036) — note: packet contains NO Long-Term Debt fact, so all 3 keys use present facts only
  pb_num_036: [
    {
      key: 'operating_margin_pct',
      unitType: 'percent',
      unitDescription: 'percentage points (e.g. 29.99 for 29.99%)',
      promptLabel: 'latest quarterly operating margin (Operating Income / Revenue * 100)',
      computeUnscaled: (f) =>
        pct(requireSingleFact(f, 'Operating Income', '2024-08-31'), requireSingleFact(f, 'Revenue', '2024-08-31')),
    },
    {
      key: 'net_margin_pct',
      unitType: 'percent',
      unitDescription: 'percentage points (e.g. 22.01 for 22.01%)',
      promptLabel: 'latest quarterly net margin (Net Income / Revenue * 100)',
      computeUnscaled: (f) =>
        pct(requireSingleFact(f, 'Net Income', '2024-08-31'), requireSingleFact(f, 'Revenue', '2024-08-31')),
    },
    {
      key: 'yoy_revenue_growth_pct',
      unitType: 'percent',
      unitDescription: 'percentage points (e.g. 6.86 for 6.86%)',
      promptLabel: 'YoY revenue growth (latest period vs prior-year comparable period)',
      computeUnscaled: (f) =>
        yoyGrowthPct(requireSingleFact(f, 'Revenue', '2024-08-31'), requireSingleFact(f, 'Revenue', '2023-08-31')),
    },
  ],
  // Public 5 (pb_num_037)
  pb_num_037: [
    {
      key: 'operating_margin_pct',
      unitType: 'percent',
      unitDescription: 'percentage points (e.g. 5.68 for 5.68%)',
      promptLabel: 'latest quarterly operating margin (Operating Income / Revenue * 100)',
      computeUnscaled: (f) =>
        pct(requireSingleFact(f, 'Operating Income', '2024-09-28'), requireSingleFact(f, 'Revenue', '2024-09-28')),
    },
    {
      key: 'net_margin_pct',
      unitType: 'percent',
      unitDescription: 'percentage points (e.g. 6.39 for 6.39%)',
      promptLabel: 'latest quarterly net margin (Net Income / Revenue * 100)',
      computeUnscaled: (f) =>
        pct(requireSingleFact(f, 'Net Income', '2024-09-28'), requireSingleFact(f, 'Revenue', '2024-09-28')),
    },
    {
      key: 'debt_to_cash_ratio',
      unitType: 'ratio',
      unitDescription: 'decimal multiple (e.g. 0.44)',
      promptLabel: 'latest Long-Term Debt to Cash & Cash Equivalents ratio',
      computeUnscaled: (f) =>
        ratio(
          requireSingleFact(f, 'Long-Term Debt', '2024-09-28'),
          requireSingleFact(f, 'Cash & Cash Equivalents', '2024-09-28')
        ),
    },
  ],
  // Held-out 1 (pb_num_038)
  pb_num_038: [
    {
      key: 'net_margin_pct',
      unitType: 'percent',
      unitDescription: 'percentage points',
      promptLabel: 'latest full-year FY(t) net margin (Net Income / Revenue * 100)',
      computeUnscaled: (f) =>
        pct(requireSingleFact(f, 'Net Income', '2025-01-26'), requireSingleFact(f, 'Revenue', '2025-01-26')),
    },
    {
      key: 'yoy_revenue_growth_pct',
      unitType: 'percent',
      unitDescription: 'percentage points',
      promptLabel: 'YoY full-year revenue growth (FY(t) vs FY(t-1))',
      computeUnscaled: (f) =>
        yoyGrowthPct(requireSingleFact(f, 'Revenue', '2025-01-26'), requireSingleFact(f, 'Revenue', '2024-01-28')),
    },
    {
      key: 'debt_to_cash_ratio',
      unitType: 'ratio',
      unitDescription: 'decimal multiple',
      promptLabel: 'latest FY(t) Long-Term Debt to Cash & Cash Equivalents ratio',
      computeUnscaled: (f) =>
        ratio(
          requireSingleFact(f, 'Long-Term Debt', '2025-01-26'),
          requireSingleFact(f, 'Cash & Cash Equivalents', '2025-01-26')
        ),
    },
  ],
  // Held-out 2 (pb_num_039)
  pb_num_039: [
    {
      key: 'operating_margin_pct',
      unitType: 'percent',
      unitDescription: 'percentage points',
      promptLabel: 'latest quarterly operating margin (Operating Income / Revenue * 100)',
      computeUnscaled: (f) =>
        pct(requireSingleFact(f, 'Operating Income', '2024-12-31'), requireSingleFact(f, 'Revenue', '2024-12-31')),
    },
    {
      key: 'yoy_revenue_growth_pct',
      unitType: 'percent',
      unitDescription: 'percentage points',
      promptLabel: 'YoY revenue growth (latest period vs prior-year comparable period)',
      computeUnscaled: (f) =>
        yoyGrowthPct(requireSingleFact(f, 'Revenue', '2024-12-31'), requireSingleFact(f, 'Revenue', '2023-12-31')),
    },
    {
      key: 'debt_to_cash_ratio',
      unitType: 'ratio',
      unitDescription: 'decimal multiple',
      promptLabel: 'latest Long-Term Debt to Cash & Cash Equivalents ratio',
      computeUnscaled: (f) =>
        ratio(
          requireSingleFact(f, 'Long-Term Debt', '2024-12-31'),
          requireSingleFact(f, 'Cash & Cash Equivalents', '2024-12-31')
        ),
    },
  ],
  // Held-out 3 (pb_num_040)
  pb_num_040: [
    {
      key: 'operating_margin_pct',
      unitType: 'percent',
      unitDescription: 'percentage points',
      promptLabel: 'latest quarterly operating margin (Operating Income / Revenue * 100)',
      computeUnscaled: (f) =>
        pct(requireSingleFact(f, 'Operating Income', '2024-12-28'), requireSingleFact(f, 'Revenue', '2024-12-28')),
    },
    {
      key: 'yoy_revenue_growth_pct',
      unitType: 'percent',
      unitDescription: 'percentage points',
      promptLabel: 'YoY revenue growth (latest period vs prior-year comparable period)',
      computeUnscaled: (f) =>
        yoyGrowthPct(requireSingleFact(f, 'Revenue', '2024-12-28'), requireSingleFact(f, 'Revenue', '2023-12-30')),
    },
    {
      key: 'debt_to_cash_ratio',
      unitType: 'ratio',
      unitDescription: 'decimal multiple',
      promptLabel: 'latest Long-Term Debt to Cash & Cash Equivalents ratio',
      computeUnscaled: (f) =>
        ratio(
          requireSingleFact(f, 'Long-Term Debt', '2024-12-28'),
          requireSingleFact(f, 'Cash & Cash Equivalents', '2024-12-28')
        ),
    },
  ],
};

export function hasNumericPrecisionSpecs(taskId: string): boolean {
  return Array.isArray(NUMERIC_PRECISION_KEY_SPECS[taskId]) && NUMERIC_PRECISION_KEY_SPECS[taskId].length > 0;
}

export function getNumericPrecisionKeySpecs(taskId: string): readonly NumericPrecisionKeySpec[] {
  return NUMERIC_PRECISION_KEY_SPECS[taskId] || [];
}

/**
 * Scales a full-precision numeric answer key value into anonymized V4.1 space:
 *   - percent / ratio: unchanged
 *   - usd: × F
 *   - shares: × S
 *   - per_share: × P (= F / S)
 */
export function scaleNumericKeyValue(
  unscaledValue: number,
  unitType: NumericKeyUnitType,
  factors: NumericScaleFactors
): number {
  switch (unitType) {
    case 'percent':
    case 'ratio':
      return unscaledValue;
    case 'usd':
      return unscaledValue * factors.dollarFactorF;
    case 'shares':
      return unscaledValue * factors.shareFactorS;
    case 'per_share':
      return unscaledValue * factors.priceFactorP;
  }
}

/**
 * Reverse-scales a V4.1 numeric answer key value back to unscaled V3 space at full precision.
 */
export function unscaleNumericKeyValue(
  scaledValue: number,
  unitType: NumericKeyUnitType,
  factors: NumericScaleFactors
): number {
  switch (unitType) {
    case 'percent':
    case 'ratio':
      return scaledValue;
    case 'usd':
      return scaledValue / factors.dollarFactorF;
    case 'shares':
      return scaledValue / factors.shareFactorS;
    case 'per_share':
      return scaledValue / factors.priceFactorP;
  }
}

/**
 * Server-only helper returning exact full-precision expected answer keys for a numeric_precision task.
 * When `scaleFactors` is provided, values are scaled at full precision per V4.1 rules.
 */
export function computeNumericPrecisionAnswerKeys(
  record: BenchmarkTaskRecord,
  scaleFactors?: NumericScaleFactors
): NumericPrecisionExpectedKey[] {
  const specs = NUMERIC_PRECISION_KEY_SPECS[record.prompt.taskId];
  if (!specs || specs.length === 0) return [];
  return specs.map((spec) => {
    const unscaled = spec.computeUnscaled(record.prompt.xbrlFacts);
    const expectedValue = scaleFactors
      ? scaleNumericKeyValue(unscaled, spec.unitType, scaleFactors)
      : unscaled;
    return {
      key: spec.key,
      unitType: spec.unitType,
      expectedValue,
    };
  });
}

/**
 * Tolerance check:
 *   - 0.5% relative tolerance for all quantities
 *   - OR ±0.01 absolute percentage points for percent quantities (whichever is more permissive)
 */
export function isNumericAnswerWithinTolerance(
  submitted: number,
  expected: number,
  unitType: NumericKeyUnitType
): boolean {
  if (typeof submitted !== 'number' || !Number.isFinite(submitted)) return false;
  if (typeof expected !== 'number' || !Number.isFinite(expected)) return false;
  const absDiff = Math.abs(submitted - expected);
  const relTol = Math.abs(expected) * NUMERIC_RELATIVE_TOLERANCE;
  if (unitType === 'percent') {
    return absDiff <= Math.max(NUMERIC_PERCENT_ABS_TOLERANCE, relTol);
  }
  return absDiff <= relTol;
}

/**
 * Verifies an agent's submitted `numericAnswers` against server-side expected keys.
 * NEVER returns expected values in the result object so held-out answer keys cannot leak.
 */
export function evaluateNumericPrecisionAnswers(
  record: BenchmarkTaskRecord,
  submittedAnswers: NumericAnswerItem[] | undefined,
  scaleFactors?: NumericScaleFactors
): NumericPrecisionCheckSummary | null {
  if (record.prompt.taskType !== 'numeric_precision') return null;

  const expectedKeys = computeNumericPrecisionAnswerKeys(record, scaleFactors);
  if (expectedKeys.length === 0) {
    return {
      passed: false,
      checkedKeys: [],
      matchedKeys: [],
      failedKeys: [],
      missingKeys: [],
    };
  }

  const submittedMap = new Map<string, number>();
  if (Array.isArray(submittedAnswers)) {
    for (const item of submittedAnswers) {
      if (
        item &&
        typeof item === 'object' &&
        typeof item.key === 'string' &&
        typeof item.value === 'number' &&
        Number.isFinite(item.value)
      ) {
        submittedMap.set(item.key.trim(), item.value);
      }
    }
  }

  const checkedKeys: string[] = [];
  const matchedKeys: string[] = [];
  const failedKeys: string[] = [];
  const missingKeys: string[] = [];

  for (const exp of expectedKeys) {
    checkedKeys.push(exp.key);
    if (!submittedMap.has(exp.key)) {
      missingKeys.push(exp.key);
      continue;
    }
    const submittedVal = submittedMap.get(exp.key)!;
    if (isNumericAnswerWithinTolerance(submittedVal, exp.expectedValue, exp.unitType)) {
      matchedKeys.push(exp.key);
    } else {
      failedKeys.push(exp.key);
    }
  }

  const passed =
    missingKeys.length === 0 &&
    failedKeys.length === 0 &&
    matchedKeys.length === expectedKeys.length;

  return {
    passed,
    checkedKeys,
    matchedKeys,
    failedKeys,
    missingKeys,
  };
}
