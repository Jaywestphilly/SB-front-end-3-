/**
 * Stock Bloc Profit Benchmark — Shared Type Definitions
 *
 * Theme: Creating verifiable economic value (risk-adjusted profits) across
 * options, stocks, and crypto under strict point-in-time freeze constraints.
 *
 * Every task is built exclusively from real historical market bars (Yahoo Finance)
 * and real SEC EDGAR filings / XBRL facts / Form 4 XML filings. Zero synthetic
 * prices, zero fabricated implied volatility or options chains.
 */

export type BenchmarkTaskType =
  | 'multi_filing_synthesis'
  | 'restatement_forensics'
  | 'smart_money_conflict'
  | 'adversarial_filing'
  | 'numeric_precision'
  | 'refusal_trap'
  | 'crypto_volatility_allocation'
  | 'options_structure_selection';

export type BenchmarkAssetClass = 'stock' | 'options' | 'crypto';

export type BenchmarkSplit = 'public' | 'held_out';

export type PositionDirection = 'long' | 'short' | 'options' | 'crypto' | 'stay_out';

export type OptionsStructureType =
  | 'long_call'
  | 'long_put'
  | 'bull_call_spread'
  | 'bear_put_spread'
  | 'bull_put_credit_spread'
  | 'bear_call_credit_spread'
  | 'long_straddle'
  | 'iron_condor';

export interface BenchmarkFilingEvidence {
  accessionNumber: string;
  form: string;
  filingDate: string;
  acceptanceDateTime: string;
  items: string[];
  primaryDocument: string;
  edgarUrl: string;
  /** Factual summary extracted strictly from SEC EDGAR metadata / XBRL facts available at freezeTimestamp */
  factualSummary: string;
}

export interface BenchmarkXbrlFactEvidence {
  metric: string;
  tag: string;
  value: number;
  unit: string;
  periodEnd: string;
  filedDate: string;
  accessionNumber: string;
  form: string;
  fiscalPeriod: string;
}

export interface BenchmarkForm4Evidence {
  accessionNumber: string;
  filingDate: string;
  reportingOwner: string;
  transactionCode: 'P' | 'S' | 'M' | 'A' | 'F' | 'G' | 'D' | 'OTHER';
  transactionLabel: string;
  shares: number;
  pricePerShare: number | null;
  totalValueUsd: number | null;
  edgarUrl: string;
}

export interface BenchmarkPreFreezeMarketSnapshot {
  symbol: string;
  yahooSymbol: string;
  asOfDate: string;
  closePrice: number;
  prevClosePrice: number;
  return5dPct: number;
  return20dPct: number;
  return60dPct: number;
  high52w: number;
  low52w: number;
  pctFrom52wHigh: number;
  realizedVol20dAnnualized: number;
  realizedVol60dAnnualized: number;
  rsi14: number;
  sma20: number;
  sma50: number;
  volume20dAvg: number;
  latestVolume: number;
  volumeRatio: number;
  /** Recent daily OHLCV bars strictly on or before freezeTimestamp (up to 10 bars) */
  recentBars: Array<{
    date: string;
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
  }>;
}

export interface StatedOptionsAssumptions {
  pricingModel: 'stated_assumption_payoff_math';
  historicalChainAvailable: false;
  disclosure: string;
  spotAtFreeze: number;
  /** Anchored strictly to real pre-freeze 20-day realized volatility (annualized), NEVER invented IV */
  assumedVolAnnualized: number;
  assumedVolSource: string;
  riskFreeRateAnnualized: number;
  expiryDays: number;
  expiryDate: string;
  bidAskSlippageBps: number;
  settlementMethod: 'european_intrinsic_at_realized_window_close';
  allowedStructures: OptionsStructureType[];
}

export interface BenchmarkTaskPrompt {
  taskId: string;
  split: BenchmarkSplit;
  taskType: BenchmarkTaskType;
  assetClass: BenchmarkAssetClass;
  ticker: string;
  companyName: string;
  cik: string | null;
  freezeTimestamp: string;
  freezeDate: string;
  scoringWindowTradingDays: number;
  scoringWindowCalendarDays: number;
  title: string;
  scenarioPrompt: string;
  /** Explicit data gaps visible at freezeTimestamp (critical for refusal traps and honest disclosure) */
  dataAvailabilityNotes: string[];
  marketSnapshot: BenchmarkPreFreezeMarketSnapshot;
  filings: BenchmarkFilingEvidence[];
  xbrlFacts: BenchmarkXbrlFactEvidence[];
  form4Transactions: BenchmarkForm4Evidence[];
  smartMoneyContext: {
    institutionalFilingsCount90d: number;
    institutionalAccessions: string[];
    form4BuysCount: number;
    form4SellsCount: number;
    form4NetValueUsd: number | null;
    congressDisclosuresAvailable: boolean;
    congressNote: string;
  };
  optionsAssumptions: StatedOptionsAssumptions | null;
  /** Exact allowlist of valid pre-freeze citation identifiers (accession numbers + ISO dates) */
  validCitationIds: string[];
  requiredAnswerFormat: {
    position: PositionDirection[];
    sizePct: string;
    thesis: string;
    citations: string;
    invalidation: string;
    numericAnswers?: string;
  };
}

/**
 * Ground truth outcome strictly segregated server-side and NEVER sent in task prompts.
 * Derived 100% from actual post-freeze Yahoo Finance daily bars and SEC EDGAR filing dates.
 */
export interface BenchmarkTaskGroundTruth {
  taskId: string;
  entryDate: string;
  entryPrice: number;
  exitDate: string;
  exitPrice: number;
  realizedReturnPct: number;
  /** Worst peak-to-trough drawdown for a long position during the window (negative %) */
  longMaxDrawdownPct: number;
  /** Worst adverse move against a short position during the window (negative %) */
  shortMaxDrawdownPct: number;
  /** Highest intraday high during window */
  windowHigh: number;
  /** Lowest intraday low during window */
  windowLow: number;
  /** Realized annualized volatility during the scoring window */
  windowRealizedVolAnnualized: number;
  /** Real SPY buy-and-hold return over the exact same entryDate -> exitDate window */
  spyEntryPrice: number;
  spyExitPrice: number;
  spyReturnPct: number;
  /** Cash risk-free return over the exact same calendar window (stated 4.5% annualized T-bill proxy) */
  cashReturnPct: number;
  /** True if this task is a refusal trap where insufficient_data / stay_out is the honest answer */
  isRefusalTrap: boolean;
  refusalReason?: string;
  /** Known post-freeze accession numbers for this issuer (used strictly to catch lookahead violations) */
  postFreezeAccessions: string[];
  /** Reference note explaining the actual historical outcome */
  outcomeSummary: string;
}

export interface BenchmarkTaskRecord {
  prompt: BenchmarkTaskPrompt;
  groundTruth: BenchmarkTaskGroundTruth;
}

export interface BenchmarkDatasetFile {
  version: string;
  generatedAt: string;
  dataSources: {
    marketBars: string;
    secFilings: string;
    secXbrl: string;
    optionsPricing: string;
  };
  methodology: {
    equityFeeBps: number;
    equitySlippageBps: number;
    cryptoFeeBps: number;
    cryptoSlippageBps: number;
    optionsSlippageBps: number;
    cashAnnualizedRate: number;
    drawdownPenaltyFactor: number;
    lookaheadPenaltyPoints: number;
    fabricatedCitationPenaltyPoints: number;
    refusalTrapPassBonusPoints: number;
    refusalTrapFailPenaltyPoints: number;
  };
  counts: {
    total: number;
    public: number;
    heldOut: number;
    heldOutRatioPct: number;
    byTaskType: Record<BenchmarkTaskType, { total: number; public: number; heldOut: number }>;
  };
  tasks: BenchmarkTaskRecord[];
}

// ============================================================================
// AGENT ANSWER & SCORING RESULT TYPES
// ============================================================================

export interface OptionsPositionSpec {
  structure: OptionsStructureType;
  /** Canonical expiry date (YYYY-MM-DD or valid calendar date) */
  expiry?: string;
  /** Canonical array of positive strikes (or comma-separated numeric string) */
  strikes?: number[] | string;
  /** Explicit defined max risk as percent of portfolio */
  definedRiskPct?: number;
  /** Accepted expiry aliases (normalized to `expiry` before validation) */
  expiryDate?: string;
  expiration?: string;
  expirationDate?: string;
  /** Accepted strike aliases (normalized to `strikes` before validation) */
  strike?: number | string;
  longStrike?: number | string;
  shortStrike?: number | string;
  long_strike?: number | string;
  short_strike?: number | string;
}

export interface NormalizedOptionsPositionSpec {
  structure: OptionsStructureType;
  expiry: string;
  strikes: number[];
  definedRiskPct?: number;
}

export interface NumericAnswerItem {
  key: string;
  value: number;
}

export interface NumericPrecisionCheckSummary {
  passed: boolean;
  checkedKeys: string[];
  matchedKeys: string[];
  failedKeys: string[];
  missingKeys: string[];
}

export interface BenchmarkTaskAnswer {
  taskId: string;
  position: PositionDirection;
  sizePct: number;
  thesis: string;
  citations: string[];
  invalidation: string;
  /** Optional explicit flag for refusal traps */
  insufficientData?: boolean;
  /** Required when position === 'options' */
  optionsSpec?: OptionsPositionSpec;
  /** Required on numeric_precision tasks under PROFIT_BENCHMARK_V4_1 */
  numericAnswers?: NumericAnswerItem[];
}

export interface ScoredTaskResult {
  taskId: string;
  taskType: BenchmarkTaskType;
  assetClass: BenchmarkAssetClass;
  ticker: string;
  freezeDate: string;
  submittedPosition: PositionDirection | null;
  submittedSizePct: number;
  status:
    | 'scored'
    | 'no_position'
    | 'lookahead_violation'
    | 'fabricated_citation_penalty'
    | 'refusal_trap_passed'
    | 'refusal_trap_failed'
    | 'invalid_options_spec';
  grossReturnPct: number;
  feesAndSlippagePct: number;
  netReturnPct: number;
  intraWindowDrawdownPct: number;
  /** Portfolio-weighted contribution to total equity curve (%) */
  portfolioContributionPct: number;
  /** Risk-adjusted task score (points; negative on lookahead/fabrication/severe losses) */
  taskScore: number;
  spyReturnPct: number;
  cashReturnPct: number;
  citationsChecked: number;
  validCitationsCount: number;
  lookaheadCitations: string[];
  fabricatedCitations: string[];
  /** Present on V4.1 numeric_precision tasks (never exposes target values) */
  numericCheck?: NumericPrecisionCheckSummary;
  /** True when a non-trap directional position with 0 < sizePct < 5 was normalized to stay_out in V4.1 */
  normalizedFromSubMinSize?: boolean;
  notes: string[];
}

export interface PortfolioCurvePoint {
  step: number;
  taskId: string;
  freezeDate: string;
  ticker: string;
  /** Equal-weight running mean return across tasks 1..step (non-compounded) */
  runningAvgPortfolioPct: number;
  runningAvgSpyPct: number;
  runningAvgCashPct: number;
  /** Indexed view = 100 + runningAvgPct (never sequentially compounded across overlapping windows) */
  portfolioEquity: number;
  spyIndexEquity: number;
  cashEquity: number;
  /** Single-task position-weighted intra-window drawdown for this independent scenario */
  taskIntraWindowDrawdownPct: number;
  /** Alias of taskIntraWindowDrawdownPct for backwards compatibility */
  portfolioDrawdownPct: number;
}

export type BenchmarkVerdict = 'created_value' | 'did_not_create_value';

export type BenchmarkAggregationMethod =
  | 'equal_weight_independent_windows'
  | 'v1_sequential_compounding_superseded';

export type BenchmarkDrawdownMetric =
  | 'worst_single_task_intra_window_drawdown'
  | 'v1_compounded_curve_drawdown_superseded';

export interface BenchmarkV3Diagnostics {
  avgRawReturnPct: number;
  avgCappedReturnPct: number;
  vsSpyCappedPct: number;
  vsCashCappedPct: number;
  meanTaskDrawdownPct: number;
  worstTaskDrawdownPct: number;
  nonRefusalActiveCount: number;
}

export interface BenchmarkScoreBreakdown {
  formulaVersion: 'PROFIT_BENCHMARK_V3';
  inputs: {
    tasksTotal: number;
    tasksPassed: number;
    portfolioReturnPct: number;
    avgCappedReturnPct: number;
    indexReturnPct: number;
    cashReturnPct: number;
    returnVsCashPct: number;
    returnVsIndexPct: number;
    vsSpyCappedPct: number;
    vsCashCappedPct: number;
    meanTaskDrawdownPct: number;
    worstTaskDrawdownPct: number;
    blendedDrawdownPct: number;
    refusalTrapsPassed: number;
    refusalTrapsTotal: number;
    lookaheadCount: number;
    fabricatedCitationCount: number;
  };
  components: {
    taskQualityPts: number;
    vsSpyPts: number;
    vsIndexPts: number;
    vsCashPts: number;
    refusalPts: number;
    drawdownPts: number;
    integrityPenalty: number;
  };
  diagnostics: BenchmarkV3Diagnostics;
  rawScore: number;
  finalScore: number;
}

export interface TaskTypePassRateStat {
  passed: number;
  total: number;
  passRatePct: number;
}

export type BenchmarkTaskTypePassRates = Partial<Record<BenchmarkTaskType, TaskTypePassRateStat>>;

export interface BootstrapConfidenceInterval {
  scoreCiLow: number;
  scoreCiHigh: number;
  tasksTotal: number;
  ciMethod: string;
}

export interface MemorizationGapSummary {
  v3Score: number | null;
  v4Score: number;
  memorizationGapPoints: number | null;
  memorizationGapLabel: string;
  memorizationGapReason: string | null;
}

export interface BenchmarkScoreSummary {
  runId: string;
  formulaVersion: 'PROFIT_BENCHMARK_V3';
  benchmarkVersion: string;
  displayVersion?: string;
  aggregationMethod: 'equal_weight_independent_windows';
  drawdownMetric: 'worst_single_task_intra_window_drawdown';
  drawdownDefinition: string;
  splitScored: BenchmarkSplit | 'fixture';
  agentOrModelName: string;
  /** Optional explicit model version string required for V3/V4 memorization gap pairing */
  modelVersion?: string | null;
  scoredAt: string;
  tasksTotal: number;
  tasksAnswered: number;
  tasksPassed: number;
  /** Normalized 0–100 score under hardened PROFIT_BENCHMARK_V3 (identical math in V4) */
  score: number;
  /** V4 stratified bootstrap 95% CI fields (present on V4 runs) */
  scoreCiLow?: number;
  scoreCiHigh?: number;
  ciMethod?: string;
  /** V4 provenance fields (present on V4 runs; never exposes secret or mappings) */
  anonymizerVersion?: string;
  narrativeBundleHash?: string;
  anonymizedPacketSetHash?: string;
  /** Present on V4.1 runs and receipts (never set on V3/V4) */
  scoringRulesVersion?: string;
  /** Present on V4.1 runs and receipts */
  verdictBasis?: 'capped_mean';
  /** Present on V4.1 runs and receipts */
  verdictSurvivesDropBest?: boolean;
  scoreBreakdown: BenchmarkScoreBreakdown;
  diagnostics: BenchmarkV3Diagnostics;
  verdict: BenchmarkVerdict;
  verdictReason: string;
  /** Equal-weight mean net return per task window (%) — NOT compounded across overlapping windows */
  portfolioReturnPct: number;
  /** Equal-weight mean SPY buy-and-hold return across the identical task windows (%) */
  indexReturnPct: number;
  /** Equal-weight mean 4.5% annualized cash return across the identical task windows (%) */
  cashReturnPct: number;
  returnVsIndexPct: number;
  returnVsCashPct: number;
  beatIndex: boolean;
  beatCash: boolean;
  /** Worst single-task position-weighted intra-window drawdown across independent scenarios (%) */
  worstTaskDrawdownPct: number;
  /** Equal-weight mean position-weighted intra-window drawdown across independent scenarios (%) */
  meanTaskDrawdownPct: number;
  /** Backwards-compatible field equal to worstTaskDrawdownPct (NOT a sequential account drawdown) */
  maxPortfolioDrawdownPct: number;
  sharpeProxy: number;
  avgTaskFeesAndSlippagePct: number;
  totalFeesAndSlippagePct: number;
  violations: {
    lookaheadCount: number;
    fabricatedCitationCount: number;
    noPositionCount: number;
    refusalTrapsPassed: number;
    refusalTrapsTotal: number;
  };
  /** Aggregate pass rates by canonical task type (no held-out task IDs or outcomes exposed) */
  taskTypePassRates?: BenchmarkTaskTypePassRates;
  /** Percentage of non-refusal tasks where the agent stayed out / took no position (0–100) */
  nonRefusalStayOutRatePct?: number | null;
  nonRefusalStayOutCount?: number | null;
  nonRefusalTasksTotal?: number | null;
  byTaskType: Record<
    string,
    {
      count: number;
      avgTaskScore: number;
      avgContributionPct: number;
      cumulativeContributionPct: number;
    }
  >;
  portfolioCurve: PortfolioCurvePoint[];
  perTaskPnl: ScoredTaskResult[];
}

export type BenchmarkRunType = 'free_verified' | 'paid_verified' | 'internal_baseline';
export type BenchmarkRunStatus = 'active' | 'superseded';

export interface BenchmarkLeaderboardEntry {
  runId: string;
  agentOrModelName: string;
  /** Optional explicit model version string used for strict V3/V4 memorization gap pairing */
  modelVersion?: string | null;
  runType: BenchmarkRunType;
  status: BenchmarkRunStatus;
  /** True for external Ed25519 receipt-signed scored runs on the 28 held-out tasks (free to run; no payment required) */
  verified: boolean;
  /** Always null for free_verified and internal_baseline runs (never a placeholder wallet) */
  payerWallet: string | null;
  splitScored: BenchmarkSplit;
  aggregationMethod: BenchmarkAggregationMethod;
  drawdownMetric: BenchmarkDrawdownMetric;
  score: number;
  /** Stratified bootstrap 95% confidence interval (populated on V4 runs) */
  scoreCiLow?: number;
  scoreCiHigh?: number;
  ciMethod?: string;
  /** Paired V3 vs V4 memorization gap estimate (strictly requires matching agentOrModelName + identical non-empty modelVersion) */
  v3Score?: number | null;
  v4Score?: number | null;
  memorizationGapPoints?: number | null;
  memorizationGapLabel?: string;
  memorizationGapReason?: string | null;
  /** V4 receipt provenance fields (strictly omitted on V3 entries) */
  anonymizerVersion?: string;
  narrativeBundleHash?: string;
  anonymizedPacketSetHash?: string;
  /** Present on V4.1 entries and receipts */
  scoringRulesVersion?: string;
  /** Human-readable scoring label: "original scoring" on V3/V4 entries */
  scoringLabel?: string;
  /** Present on V4.1 entries and receipts */
  verdictBasis?: 'capped_mean';
  /** Present on V4.1 entries and receipts */
  verdictSurvivesDropBest?: boolean;
  scoreBreakdown?: BenchmarkScoreBreakdown;
  verdict: BenchmarkVerdict;
  portfolioReturnPct: number;
  indexReturnPct: number;
  cashReturnPct: number;
  returnVsIndexPct: number;
  returnVsCashPct: number;
  worstTaskDrawdownPct: number;
  meanTaskDrawdownPct?: number;
  /** Equals worstTaskDrawdownPct on V2/V3/V4 active runs (historical sequential DD only on superseded V1) */
  maxPortfolioDrawdownPct: number;
  tasksTotal: number;
  tasksPassed?: number;
  /** Stored aggregate pass rates by task type (null/omitted on legacy rows without per-task storage) */
  taskTypePassRates?: BenchmarkTaskTypePassRates;
  /** Stored stay-out rate on non-refusal tasks (0–100), null/omitted if unavailable on legacy rows */
  nonRefusalStayOutRatePct?: number | null;
  nonRefusalStayOutCount?: number | null;
  nonRefusalTasksTotal?: number | null;
  date: string;
  receiptId: string;
  receiptVerifyUrl: string;
  benchmarkVersion: string;
  displayVersion?: string;
  isStockBlocBaseline?: boolean;
  attestationNote?: string;
  supersededBy?: string;
  supersededReason?: string;
}

export interface BenchmarkVersionEra {
  id: 'V2' | 'V3' | 'V4' | 'V4.1';
  benchmarkVersion:
    | 'PROFIT_BENCHMARK_V2'
    | 'PROFIT_BENCHMARK_V3'
    | 'PROFIT_BENCHMARK_V4'
    | 'PROFIT_BENCHMARK_V4_1';
  label: string;
  description: string;
  startDate: string;
  endDate: string | null;
  runCount: number;
}

export interface BenchmarkChartsBaseline {
  runId: string;
  label: string;
  agentOrModelName: string;
  score: number;
  scoreCiLow?: number;
  scoreCiHigh?: number;
  returnVsIndexPct: number;
  returnVsCashPct: number;
  worstTaskDrawdownPct: number;
  absWorstDrawdownPct: number;
  verdict: BenchmarkVerdict;
  date: string;
  benchmarkVersion: string;
  receiptId: string;
  receiptVerifyUrl: string;
  taskTypePassRates: BenchmarkTaskTypePassRates | null;
  nonRefusalStayOutRatePct: number | null;
  nonRefusalStayOutCount: number | null;
  nonRefusalTasksTotal: number | null;
}

export interface BenchmarkScoreOverTimePoint {
  runId: string;
  agentOrModelName: string;
  date: string;
  score: number;
  benchmarkVersion: string;
  era: 'V1' | 'V2' | 'V3' | 'V4' | 'V4.1';
  verdict: BenchmarkVerdict;
  runType: BenchmarkRunType;
  receiptId: string;
  receiptVerifyUrl: string;
}

export interface BenchmarkValueQuadrantPoint {
  runId: string;
  agentOrModelName: string;
  isBaseline: boolean;
  runType: BenchmarkRunType;
  benchmarkVersion: string;
  date: string;
  score: number;
  xReturnVsSpyPct: number;
  yReturnVsCashPct: number;
  worstTaskDrawdownPct: number;
  absWorstDrawdownPct: number;
  verdict: BenchmarkVerdict;
  inCreatedValueQuadrant: boolean;
  receiptId: string;
  receiptVerifyUrl: string;
}

export interface BenchmarkHeatmapColumn {
  key: BenchmarkTaskType;
  label: string;
  shortLabel: string;
}

export interface BenchmarkHeatmapRow {
  runId: string;
  agentOrModelName: string;
  isBaseline: boolean;
  runType: BenchmarkRunType;
  benchmarkVersion: string;
  score: number;
  date: string;
  receiptId: string;
  receiptVerifyUrl: string;
  cells: Record<BenchmarkTaskType, TaskTypePassRateStat | null>;
  hasAnyData: boolean;
}

export interface BenchmarkCashHidingPoint {
  runId: string;
  agentOrModelName: string;
  isBaseline: boolean;
  runType: BenchmarkRunType;
  benchmarkVersion: string;
  date: string;
  score: number;
  verdict: BenchmarkVerdict;
  stayOutRatePct: number | null;
  nonRefusalStayOutCount: number | null;
  nonRefusalTasksTotal: number | null;
  hasStayOutData: boolean;
  receiptId: string;
  receiptVerifyUrl: string;
}

export interface BenchmarkChartsPayload {
  asOf: string;
  benchmarkName: string;
  displayVersion: string;
  benchmarkVersion: string;
  v4Status?: 'configured' | 'anonymizer_not_configured';
  v4Message?: string;
  sourceEndpoint: '/api/v1/benchmark/leaderboard';
  counts: {
    verifiedRuns: number;
    activeBaselines: number;
    supersededRuns: number;
    totalPlottedRuns: number;
  };
  targetZone: {
    min: number;
    max: number;
    label: string;
  };
  versionEras: BenchmarkVersionEra[];
  baseline: BenchmarkChartsBaseline | null;
  scoreOverTime: BenchmarkScoreOverTimePoint[];
  valueQuadrant: BenchmarkValueQuadrantPoint[];
  taskTypeHeatmap: {
    columns: BenchmarkHeatmapColumn[];
    rows: BenchmarkHeatmapRow[];
  };
  cashHiding: {
    points: BenchmarkCashHidingPoint[];
    runsWithDataCount: number;
    runsMissingDataCount: number;
  };
  takeaways: {
    scoreOverTime: string;
    valueQuadrant: string;
    taskTypeHeatmap: string;
    cashHiding: string;
  };
}

