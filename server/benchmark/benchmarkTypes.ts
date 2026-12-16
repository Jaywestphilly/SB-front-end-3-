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
  /** Primary strike (or array of strikes sorted ascending for multi-leg structures) */
  strike?: number;
  strikes?: number[];
  expiry: string;
  /** Explicit defined max risk as percent of portfolio (required for options) */
  definedRiskPct?: number;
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
  notes: string[];
}

export interface PortfolioCurvePoint {
  step: number;
  taskId: string;
  freezeDate: string;
  ticker: string;
  portfolioEquity: number;
  spyIndexEquity: number;
  cashEquity: number;
  portfolioDrawdownPct: number;
}

export type BenchmarkVerdict = 'created_value' | 'did_not_create_value';

export interface BenchmarkScoreSummary {
  runId: string;
  benchmarkVersion: string;
  splitScored: BenchmarkSplit | 'fixture';
  agentOrModelName: string;
  scoredAt: string;
  tasksTotal: number;
  tasksAnswered: number;
  tasksPassed: number;
  /** Normalized 0–100 score (may be negative if heavy lookahead/fabrication penalties occur) */
  score: number;
  verdict: BenchmarkVerdict;
  verdictReason: string;
  portfolioReturnPct: number;
  indexReturnPct: number;
  cashReturnPct: number;
  returnVsIndexPct: number;
  returnVsCashPct: number;
  beatIndex: boolean;
  beatCash: boolean;
  maxPortfolioDrawdownPct: number;
  sharpeProxy: number;
  totalFeesAndSlippagePct: number;
  violations: {
    lookaheadCount: number;
    fabricatedCitationCount: number;
    noPositionCount: number;
    refusalTrapsPassed: number;
    refusalTrapsTotal: number;
  };
  byTaskType: Record<
    string,
    {
      count: number;
      avgTaskScore: number;
      cumulativeContributionPct: number;
    }
  >;
  portfolioCurve: PortfolioCurvePoint[];
  perTaskPnl: ScoredTaskResult[];
}

export interface BenchmarkLeaderboardEntry {
  runId: string;
  agentOrModelName: string;
  verified: true;
  payerWallet: string;
  score: number;
  verdict: BenchmarkVerdict;
  portfolioReturnPct: number;
  indexReturnPct: number;
  cashReturnPct: number;
  returnVsIndexPct: number;
  returnVsCashPct: number;
  maxPortfolioDrawdownPct: number;
  tasksTotal: number;
  date: string;
  receiptId: string;
  receiptVerifyUrl: string;
  benchmarkVersion: string;
  isStockBlocBaseline?: boolean;
}
