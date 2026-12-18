/**
 * Stock Bloc Ticker Verdict & Crypto Bridge Service ($0.02 USDC via x402)
 *
 * Flagship decision-ready verdict endpoint combining:
 *   - Deterministic 5-factor SB Score (Momentum, Trend, RSI, Volume, Volatility)
 *   - Live price context (price, 24h change, 52-week range position, volume)
 *   - Smart Money direction (SEC 13F institutional holders, Form 4 insider buys/sells,
 *     U.S. Congressional PTR disclosures)
 *   - Latest SEC EDGAR filing & material risk signal (8-K / 10-K / 10-Q)
 *   - Crypto bridge verdicts for major supported tokens (real market data only;
 *     never fabricates on-chain data) and tokenized stock wrappers mapped to
 *     real underlying US equities + SEC filings.
 *
 * Grading is 100% deterministic: identical inputs always produce the identical
 * score, grade (A-F), one-sentence verdict, and reasons.
 */

import { lookupTickerCik } from './secTickerLookup.js';
import { fetchRealStockQuote, isUSMarketOpen, normalizeYahooSymbol } from './marketQuoteService.js';
import { MarketDataService, computeQuantMetrics, calculateStockBlocSignal } from '../src/services/marketDataService.js';
import { SecIntelService } from '../src/services/secIntelService.js';
import { fetchInsiderTrades } from './insiderTradesService.js';
import { fetchCongressTrades } from './congressTradesService.js';
import { parse8kItemCodes, format8kItemLabels } from './signals8kService.js';
import {
  evaluateFeedFreshness,
  FRESHNESS_THRESHOLDS_SECONDS,
  getMarketThresholdSeconds,
  recordSourceFetchFailure,
  recordSourceFetchSuccess,
  type DataFreshnessStatus,
} from './dataStatusService.js';

const SEC_USER_AGENT = 'StockBloc-SEC-Analyst/2.0 (contact@stockbloc.ai)';

export type VerdictGrade = 'A' | 'B' | 'C' | 'D' | 'F';
export type VerdictAssetClass = 'equity' | 'crypto' | 'tokenized_equity';

export interface CryptoAssetDefinition {
  symbol: string;
  yahooSymbol: string;
  name: string;
}

export const SUPPORTED_CRYPTO_ASSETS: Record<string, CryptoAssetDefinition> = {
  BTC: { symbol: 'BTC', yahooSymbol: 'BTC-USD', name: 'Bitcoin' },
  ETH: { symbol: 'ETH', yahooSymbol: 'ETH-USD', name: 'Ethereum' },
  SOL: { symbol: 'SOL', yahooSymbol: 'SOL-USD', name: 'Solana' },
  DOGE: { symbol: 'DOGE', yahooSymbol: 'DOGE-USD', name: 'Dogecoin' },
  DOT: { symbol: 'DOT', yahooSymbol: 'DOT-USD', name: 'Polkadot' },
  AVAX: { symbol: 'AVAX', yahooSymbol: 'AVAX-USD', name: 'Avalanche' },
  LINK: { symbol: 'LINK', yahooSymbol: 'LINK-USD', name: 'Chainlink' },
  ADA: { symbol: 'ADA', yahooSymbol: 'ADA-USD', name: 'Cardano' },
  XRP: { symbol: 'XRP', yahooSymbol: 'XRP-USD', name: 'XRP' },
  BNB: { symbol: 'BNB', yahooSymbol: 'BNB-USD', name: 'BNB' },
  LTC: { symbol: 'LTC', yahooSymbol: 'LTC-USD', name: 'Litecoin' },
  SUI: { symbol: 'SUI', yahooSymbol: 'SUI-USD', name: 'Sui' },
};

export interface TokenizedStockDefinition {
  tokenSymbol: string;
  underlyingTicker: string;
  wrapperLabel: string;
}

export const SUPPORTED_TOKENIZED_STOCKS: Record<string, TokenizedStockDefinition> = {
  NVDAX: { tokenSymbol: 'NVDAX', underlyingTicker: 'NVDA', wrapperLabel: 'Tokenized NVIDIA (NVDA)' },
  BNVDA: { tokenSymbol: 'bNVDA', underlyingTicker: 'NVDA', wrapperLabel: 'Backed NVIDIA (NVDA)' },
  AAPLX: { tokenSymbol: 'AAPLX', underlyingTicker: 'AAPL', wrapperLabel: 'Tokenized Apple (AAPL)' },
  BAAPL: { tokenSymbol: 'bAAPL', underlyingTicker: 'AAPL', wrapperLabel: 'Backed Apple (AAPL)' },
  TSLAX: { tokenSymbol: 'TSLAX', underlyingTicker: 'TSLA', wrapperLabel: 'Tokenized Tesla (TSLA)' },
  BTSLA: { tokenSymbol: 'bTSLA', underlyingTicker: 'TSLA', wrapperLabel: 'Backed Tesla (TSLA)' },
  MSFTX: { tokenSymbol: 'MSFTX', underlyingTicker: 'MSFT', wrapperLabel: 'Tokenized Microsoft (MSFT)' },
  BMSFT: { tokenSymbol: 'bMSFT', underlyingTicker: 'MSFT', wrapperLabel: 'Backed Microsoft (MSFT)' },
  AMZNX: { tokenSymbol: 'AMZNX', underlyingTicker: 'AMZN', wrapperLabel: 'Tokenized Amazon (AMZN)' },
  GOOGLX: { tokenSymbol: 'GOOGLX', underlyingTicker: 'GOOGL', wrapperLabel: 'Tokenized Alphabet (GOOGL)' },
  METAX: { tokenSymbol: 'METAX', underlyingTicker: 'META', wrapperLabel: 'Tokenized Meta Platforms (META)' },
  COINX: { tokenSymbol: 'COINX', underlyingTicker: 'COIN', wrapperLabel: 'Tokenized Coinbase (COIN)' },
  BCOIN: { tokenSymbol: 'bCOIN', underlyingTicker: 'COIN', wrapperLabel: 'Backed Coinbase (COIN)' },
  MSTRX: { tokenSymbol: 'MSTRX', underlyingTicker: 'MSTR', wrapperLabel: 'Tokenized MicroStrategy (MSTR)' },
  PLTRX: { tokenSymbol: 'PLTRX', underlyingTicker: 'PLTR', wrapperLabel: 'Tokenized Palantir (PLTR)' },
  AVGOX: { tokenSymbol: 'AVGOX', underlyingTicker: 'AVGO', wrapperLabel: 'Tokenized Broadcom (AVGO)' },
  AMDX: { tokenSymbol: 'AMDX', underlyingTicker: 'AMD', wrapperLabel: 'Tokenized AMD (AMD)' },
};

export const VERDICT_METHODOLOGY = {
  version: 'VERDICT_V1',
  deterministic: true,
  gradeThresholds: {
    A: '80-100',
    B: '65-79',
    C: '50-64',
    D: '35-49',
    F: '0-34',
  },
  equityFormula:
    'Integer score in [0, 100]: 55% deterministic 5-factor SB Score + 20% price/52-week momentum context + 25% baseline (12.5 neutral anchor) adjusted by real Smart Money direction (13F up to +8/-2, Form 4 insider +6/-4, Congress +3/-2) and latest SEC filing risk signal (+2/-12). Unavailable inputs contribute 0 adjustment and are flagged honestly in inputFreshness.',
  cryptoFormula:
    'Integer score in [0, 100]: 70% deterministic 5-factor SB Score from live daily market bars + 30% price/52-week momentum context. No synthetic or fabricated on-chain metrics are used.',
} as const;

export const VERDICT_DISCLAIMER =
  'NOT FINANCIAL ADVICE. Deterministic machine-readable synthesis of public market data and SEC filings for informational purposes only.';

export interface InputFreshnessEntry {
  source: string;
  asOf: string | null;
  ageSeconds: number | null;
  status: DataFreshnessStatus;
  stale: boolean;
  note?: string;
}

export interface VerdictGradingInputs {
  ticker: string;
  company: string;
  assetClass: VerdictAssetClass;
  underlyingTicker?: string;
  asOf: string;
  priceContext: {
    available: boolean;
    price: number | null;
    change: number | null;
    changePercent: number | null;
    previousClose: number | null;
    high52: number | null;
    low52: number | null;
    volume: number | null;
    priceLabel: string | null;
    asOf: string | null;
    source: string;
    stale: boolean;
  };
  sbScore: {
    available: boolean;
    score: number | null;
    signalLabel: string | null;
    factors: {
      momentum: number;
      trend: number;
      relativeStrength: number;
      volume: number;
      volatility: number;
    } | null;
    rsi14: number | null;
    sma20: number | null;
    sma50: number | null;
    volumeRatio: number | null;
    volatility: number | null;
    asOf: string | null;
    stale: boolean;
  };
  smartMoney: {
    thirteenF: {
      available: boolean;
      quarterCycle: string | null;
      fundCount: number;
      totalValueMillions: number | null;
      holdersAdded: number;
      holdersReduced: number;
      asOf: string | null;
      stale: boolean;
      note?: string;
    };
    insiderForm4: {
      available: boolean;
      buyCount: number;
      sellCount: number;
      netBuyValueUsd: number | null;
      latestFiledDate: string | null;
      asOf: string | null;
      stale: boolean;
      note?: string;
    };
    congress: {
      available: boolean;
      purchaseCount: number;
      saleCount: number;
      chamberStatus?: { house: string; senate: string };
      latestDisclosedDate: string | null;
      asOf: string | null;
      stale: boolean;
      note?: string;
    };
  };
  latestFiling: {
    available: boolean;
    form: string | null;
    filingDate: string | null;
    acceptanceDateTime: string | null;
    accessionNumber: string | null;
    filingUrl: string | null;
    items: string[];
    itemLabels: string[];
    riskFlags: string[];
    asOf: string | null;
    stale: boolean;
    note?: string;
  };
  inputFreshness: Record<string, InputFreshnessEntry>;
}

export interface VerdictResponsePayload {
  status: 'success';
  ticker: string;
  assetClass: VerdictAssetClass;
  underlyingTicker?: string;
  company: string;
  asOf: string;
  grade: VerdictGrade;
  score: number;
  verdict: string;
  reasons: string[];
  signals: {
    sbScore: VerdictGradingInputs['sbScore'];
    priceContext: VerdictGradingInputs['priceContext'];
    smartMoney: VerdictGradingInputs['smartMoney'] | null;
    latestFiling: VerdictGradingInputs['latestFiling'] | null;
    onChain?: {
      available: false;
      note: string;
    };
  };
  inputFreshness: Record<string, InputFreshnessEntry>;
  methodology: typeof VERDICT_METHODOLOGY;
  disclaimer: string;
}

export type ResolvedVerdictTarget =
  | {
      ok: true;
      requestedSymbol: string;
      assetClass: 'crypto';
      crypto: CryptoAssetDefinition;
    }
  | {
      ok: true;
      requestedSymbol: string;
      assetClass: 'tokenized_equity';
      tokenized: TokenizedStockDefinition;
      equityTicker: string;
      cik: string | null;
    }
  | {
      ok: true;
      requestedSymbol: string;
      assetClass: 'equity';
      equityTicker: string;
      cik: string | null;
    }
  | {
      ok: false;
      status: 404;
      error: 'unknown_asset' | 'unknown_ticker';
      message: string;
      supportedCryptoAssets: string[];
      supportedTokenizedStocks: string[];
      charged: false;
    };

export function normalizeCryptoLookupKey(raw: string): string {
  const upper = raw.trim().toUpperCase();
  if (upper.endsWith('-USD')) {
    return upper.slice(0, -4);
  }
  if (upper.endsWith('/USD')) {
    return upper.slice(0, -4);
  }
  return upper;
}

export function matchSupportedCrypto(raw: string): CryptoAssetDefinition | null {
  const key = normalizeCryptoLookupKey(raw);
  return SUPPORTED_CRYPTO_ASSETS[key] || null;
}

export function matchSupportedTokenizedStock(raw: string): TokenizedStockDefinition | null {
  const upper = raw.trim().toUpperCase();
  if (SUPPORTED_TOKENIZED_STOCKS[upper]) {
    return SUPPORTED_TOKENIZED_STOCKS[upper];
  }
  // Support <TICKER>-TOKEN or <TICKER>.ON aliases for known tokenized underlyings
  const cleaned = upper.replace(/(-TOKEN|\.ON|-ONDO)$/i, '');
  if (cleaned !== upper) {
    const knownMatch = Object.values(SUPPORTED_TOKENIZED_STOCKS).find(
      (def) => def.underlyingTicker === cleaned
    );
    if (knownMatch) {
      return {
        tokenSymbol: upper,
        underlyingTicker: knownMatch.underlyingTicker,
        wrapperLabel: `Tokenized ${knownMatch.underlyingTicker} (${upper})`,
      };
    }
  }
  return null;
}

export function listSupportedCryptoSymbols(): string[] {
  return Object.keys(SUPPORTED_CRYPTO_ASSETS);
}

export function listSupportedTokenizedSymbols(): string[] {
  return Object.values(SUPPORTED_TOKENIZED_STOCKS).map((t) => t.tokenSymbol);
}

/**
 * Resolves a ticker or asset query parameter into an equity, tokenized equity, or crypto asset.
 * Never fabricates support for unknown assets or tickers; returns a clean 404 descriptor.
 */
export async function resolveVerdictTarget(params: {
  ticker?: string;
  asset?: string;
}): Promise<ResolvedVerdictTarget> {
  const rawAsset = typeof params.asset === 'string' ? params.asset.trim() : '';
  const rawTicker = typeof params.ticker === 'string' ? params.ticker.trim() : '';
  const raw = rawAsset || rawTicker;
  const upper = raw.toUpperCase();

  // 1. Check supported crypto assets first (e.g. ?asset=BTC, ?asset=ETH-USD, ?ticker=SOL)
  const cryptoMatch = matchSupportedCrypto(upper);
  if (cryptoMatch) {
    return {
      ok: true,
      requestedSymbol: cryptoMatch.symbol,
      assetClass: 'crypto',
      crypto: cryptoMatch,
    };
  }

  // 2. Check supported tokenized stock forms (e.g. NVDAX, bNVDA, TSLAX, AAPLX)
  const tokenizedMatch = matchSupportedTokenizedStock(upper);
  if (tokenizedMatch) {
    let cik: string | null = null;
    try {
      const lookup = await lookupTickerCik(tokenizedMatch.underlyingTicker);
      cik = lookup.cik;
    } catch {
      cik = null;
    }
    return {
      ok: true,
      requestedSymbol: tokenizedMatch.tokenSymbol,
      assetClass: 'tokenized_equity',
      tokenized: tokenizedMatch,
      equityTicker: tokenizedMatch.underlyingTicker,
      cik,
    };
  }

  // 3. Check SEC EDGAR US equity directory
  try {
    const { cik, secReachable } = await lookupTickerCik(upper);
    if (cik) {
      return {
        ok: true,
        requestedSymbol: upper,
        assetClass: 'equity',
        equityTicker: upper,
        cik,
      };
    }
    if (secReachable) {
      return {
        ok: false,
        status: 404,
        error: rawAsset ? 'unknown_asset' : 'unknown_ticker',
        message: rawAsset
          ? `Asset "${upper}" is not supported with verified real market or SEC data.`
          : `Ticker "${upper}" was not found in U.S. SEC EDGAR or supported crypto/tokenized asset lists.`,
        supportedCryptoAssets: listSupportedCryptoSymbols(),
        supportedTokenizedStocks: listSupportedTokenizedSymbols(),
        charged: false,
      };
    }
  } catch {
    // Fall through if SEC unreachable — check if ticker is a known watchlist equity
  }

  return {
    ok: false,
    status: 404,
    error: rawAsset ? 'unknown_asset' : 'unknown_ticker',
    message: `No real data source available for "${upper}".`,
    supportedCryptoAssets: listSupportedCryptoSymbols(),
    supportedTokenizedStocks: listSupportedTokenizedSymbols(),
    charged: false,
  };
}

/**
 * Pure deterministic score -> letter grade mapping.
 */
export function scoreToGrade(score: number): VerdictGrade {
  if (score >= 80) return 'A';
  if (score >= 65) return 'B';
  if (score >= 50) return 'C';
  if (score >= 35) return 'D';
  return 'F';
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function computePriceMomentumSubscore(priceCtx: VerdictGradingInputs['priceContext']): number {
  if (!priceCtx.available || priceCtx.price === null) return 50;

  let sub = 50;

  // Daily percent change contribution (-15 to +15)
  if (typeof priceCtx.changePercent === 'number' && !Number.isNaN(priceCtx.changePercent)) {
    sub += clamp(priceCtx.changePercent * 3, -15, 15);
  }

  // 52-week range position contribution (-20 to +25)
  if (
    typeof priceCtx.high52 === 'number' &&
    typeof priceCtx.low52 === 'number' &&
    priceCtx.high52 > priceCtx.low52
  ) {
    const pct = clamp((priceCtx.price - priceCtx.low52) / (priceCtx.high52 - priceCtx.low52), 0, 1);
    sub += (pct - 0.5) * 45;
  }

  return clamp(Math.round(sub), 0, 100);
}

const HIGH_RISK_8K_ITEMS = new Set(['1.03', '2.04', '2.06', '3.01', '4.02']);
const MODERATE_RISK_8K_ITEMS = new Set(['4.01', '5.02']);
const CONSTRUCTIVE_8K_ITEMS = new Set(['1.01', '2.02', '8.01']);

/**
 * Pure deterministic verdict engine.
 * Given identical `VerdictGradingInputs`, always returns the exact same score, grade, verdict, and reasons.
 */
export function computeDeterministicVerdict(inputs: VerdictGradingInputs): VerdictResponsePayload {
  const sbAnchor = inputs.sbScore.available && inputs.sbScore.score !== null ? inputs.sbScore.score : 50;
  const priceSub = computePriceMomentumSubscore(inputs.priceContext);

  let rawScore: number;
  let smartMoneyAdj = 0;
  let filingAdj = 0;

  if (inputs.assetClass === 'crypto') {
    rawScore = 0.7 * sbAnchor + 0.3 * priceSub;
  } else {
    // Equity or tokenized equity:
    // 55% SB Score + 20% price/52-week momentum + 25% neutral base (12.5) + real smart money & filing adjustments
    const tf = inputs.smartMoney.thirteenF;
    if (tf.available) {
      if (tf.fundCount >= 5) smartMoneyAdj += 6;
      else if (tf.fundCount >= 2) smartMoneyAdj += 3;
      else if (tf.fundCount === 1) smartMoneyAdj += 1;

      if (tf.holdersAdded > tf.holdersReduced) smartMoneyAdj += 2;
      else if (tf.holdersReduced > tf.holdersAdded) smartMoneyAdj -= 2;
    }

    const f4 = inputs.smartMoney.insiderForm4;
    if (f4.available) {
      if (f4.buyCount > 0 && f4.sellCount === 0) smartMoneyAdj += 6;
      else if (f4.buyCount > f4.sellCount) smartMoneyAdj += 4;
      else if (f4.sellCount > f4.buyCount * 2 && f4.sellCount >= 3) smartMoneyAdj -= 4;
      else if (f4.sellCount > f4.buyCount) smartMoneyAdj -= 2;
    }

    const cg = inputs.smartMoney.congress;
    if (cg.available) {
      if (cg.purchaseCount > cg.saleCount) smartMoneyAdj += 3;
      else if (cg.saleCount > cg.purchaseCount) smartMoneyAdj -= 2;
    }

    const lf = inputs.latestFiling;
    if (lf.available) {
      const hasHighRisk = lf.items.some((code) => HIGH_RISK_8K_ITEMS.has(code));
      const hasModerateRisk = lf.items.some((code) => MODERATE_RISK_8K_ITEMS.has(code));
      const hasConstructive = lf.items.some((code) => CONSTRUCTIVE_8K_ITEMS.has(code));
      if (hasHighRisk) filingAdj -= 12;
      else if (hasModerateRisk) filingAdj -= 3;
      else if (hasConstructive) filingAdj += 2;
    }

    rawScore = 0.55 * sbAnchor + 0.2 * priceSub + 12.5 + clamp(smartMoneyAdj, -15, 15) + clamp(filingAdj, -12, 5);
  }

  const score = clamp(Math.round(rawScore), 0, 100);
  const grade = scoreToGrade(score);

  // Build 3 to 5 concrete reasons tied strictly to real inputs
  const reasons: string[] = [];

  // Reason 1: SB Score quant factors
  if (inputs.sbScore.available && inputs.sbScore.score !== null && inputs.sbScore.factors) {
    const f = inputs.sbScore.factors;
    const factorPairs: Array<[string, number]> = [
      ['Momentum', f.momentum],
      ['Trend', f.trend],
      ['Relative Strength', f.relativeStrength],
      ['Volume', f.volume],
      ['Volatility', f.volatility],
    ];
    const sorted = [...factorPairs].sort((a, b) => b[1] - a[1]);
    const strongest = sorted[0];
    const weakest = sorted[sorted.length - 1];
    reasons.push(
      `5-factor SB Score is ${inputs.sbScore.score}/100 (${inputs.sbScore.signalLabel || 'QUANT'}), led by ${strongest[0]} (${strongest[1]}) with ${weakest[0]} (${weakest[1]}) as the softest factor.`
    );
  } else {
    reasons.push(
      '5-factor SB Score daily bar series was unavailable for this request; quant anchor defaulted neutrally to 50/100.'
    );
  }

  // Reason 2: Price & 52-week context
  if (inputs.priceContext.available && inputs.priceContext.price !== null) {
    const chgPct =
      typeof inputs.priceContext.changePercent === 'number'
        ? `${inputs.priceContext.changePercent >= 0 ? '+' : ''}${inputs.priceContext.changePercent.toFixed(2)}%`
        : 'n/a';
    let rangeNote = '';
    if (
      typeof inputs.priceContext.high52 === 'number' &&
      typeof inputs.priceContext.low52 === 'number' &&
      inputs.priceContext.high52 > inputs.priceContext.low52
    ) {
      const pct = Math.round(
        clamp(
          ((inputs.priceContext.price - inputs.priceContext.low52) /
            (inputs.priceContext.high52 - inputs.priceContext.low52)) *
            100,
          0,
          100
        )
      );
      rangeNote = ` (${pct}% of its 52-week range $${inputs.priceContext.low52.toFixed(2)}-$${inputs.priceContext.high52.toFixed(2)})`;
    }
    reasons.push(
      `Last verified price is $${inputs.priceContext.price.toFixed(2)} (${chgPct} vs prior close${rangeNote}) via ${inputs.priceContext.source}.`
    );
  } else {
    reasons.push('Live market quote was unavailable at evaluation time and is flagged as unavailable.');
  }

  // Reason 3 & 4: Asset-class-specific real signals
  if (inputs.assetClass === 'crypto') {
    const rsiStr =
      inputs.sbScore.rsi14 !== null ? `14-day RSI at ${inputs.sbScore.rsi14.toFixed(1)}` : 'RSI unavailable';
    const volStr =
      inputs.sbScore.volatility !== null
        ? `annualized volatility at ${inputs.sbScore.volatility.toFixed(1)}%`
        : 'volatility unavailable';
    reasons.push(
      `Crypto market structure shows ${rsiStr} and ${volStr} from verified daily USD chart bars.`
    );
    reasons.push(
      'On-chain telemetry is not connected for this asset; grade reflects verified market price, trend, and volatility signals only.'
    );
  } else {
    // Smart Money reason
    const smParts: string[] = [];
    const unavailableSources: string[] = [];
    if (inputs.smartMoney.thirteenF.available) {
      smParts.push(
        `13F: ${inputs.smartMoney.thirteenF.fundCount} tracked fund${inputs.smartMoney.thirteenF.fundCount === 1 ? '' : 's'} (${inputs.smartMoney.thirteenF.quarterCycle || 'latest 13F'})`
      );
    } else {
      unavailableSources.push('13F');
    }
    if (inputs.smartMoney.insiderForm4.available) {
      smParts.push(
        `Form 4 insiders: ${inputs.smartMoney.insiderForm4.buyCount} buy / ${inputs.smartMoney.insiderForm4.sellCount} sell`
      );
    } else {
      unavailableSources.push('Form 4');
    }
    if (inputs.smartMoney.congress.available) {
      smParts.push(
        `Congress PTR: ${inputs.smartMoney.congress.purchaseCount} purchase / ${inputs.smartMoney.congress.saleCount} sale`
      );
    } else {
      unavailableSources.push('Congress');
    }

    if (smParts.length > 0) {
      const unavailSuffix =
        unavailableSources.length > 0
          ? ` (${unavailableSources.join(', ')} unavailable and excluded from score).`
          : '.';
      reasons.push(`Smart Money positioning — ${smParts.join('; ')}${unavailSuffix}`);
    } else {
      reasons.push(
        'Smart Money feeds (13F, Form 4 insider, Congressional PTR) were unavailable at evaluation time and contributed 0 adjustment.'
      );
    }

    // Latest SEC filing reason
    if (inputs.latestFiling.available && inputs.latestFiling.form) {
      const itemsText =
        inputs.latestFiling.itemLabels.length > 0
          ? ` (${inputs.latestFiling.itemLabels.slice(0, 2).join('; ')})`
          : '';
      const riskText =
        inputs.latestFiling.riskFlags.length > 0
          ? ` Risk flags: ${inputs.latestFiling.riskFlags.join(', ')}.`
          : ' No acute adverse filing item codes detected.';
      reasons.push(
        `Latest SEC filing is Form ${inputs.latestFiling.form} filed ${inputs.latestFiling.filingDate || 'recently'}${itemsText}.${riskText}`
      );
    } else {
      reasons.push(
        'Latest SEC EDGAR filing metadata was unavailable at evaluation time and contributed 0 risk adjustment.'
      );
    }

    if (inputs.assetClass === 'tokenized_equity' && inputs.underlyingTicker) {
      reasons.push(
        `Tokenized equity wrapper ${inputs.ticker} is evaluated against underlying US equity ${inputs.underlyingTicker} market and SEC EDGAR disclosures.`
      );
    }
  }

  // Deterministic one-sentence verdict
  const posture =
    grade === 'A'
      ? 'high-conviction constructive setup'
      : grade === 'B'
        ? 'constructive setup with solid signal alignment'
        : grade === 'C'
          ? 'mixed or neutral setup with balanced signals'
          : grade === 'D'
            ? 'cautious setup with soft momentum or risk headwinds'
            : 'weak setup with broad quantitative or filing headwinds';

  const verdict = `${inputs.ticker} (${inputs.company}) earns Grade ${grade} (${score}/100): a ${posture} based on verified ${
    inputs.assetClass === 'crypto' ? 'market price and momentum' : 'market, SB Score, Smart Money, and SEC filing'
  } inputs as of ${inputs.asOf}.`;

  return {
    status: 'success',
    ticker: inputs.ticker,
    assetClass: inputs.assetClass,
    ...(inputs.underlyingTicker ? { underlyingTicker: inputs.underlyingTicker } : {}),
    company: inputs.company,
    asOf: inputs.asOf,
    grade,
    score,
    verdict,
    reasons: reasons.slice(0, 5),
    signals: {
      sbScore: inputs.sbScore,
      priceContext: inputs.priceContext,
      smartMoney: inputs.assetClass === 'crypto' ? null : inputs.smartMoney,
      latestFiling: inputs.assetClass === 'crypto' ? null : inputs.latestFiling,
      ...(inputs.assetClass === 'crypto'
        ? {
            onChain: {
              available: false as const,
              note: 'No live on-chain telemetry feed connected; grade is computed solely from verified daily market bars and quotes.',
            },
          }
        : {}),
    },
    inputFreshness: inputs.inputFreshness,
    methodology: VERDICT_METHODOLOGY,
    disclaimer: VERDICT_DISCLAIMER,
  };
}

interface DailyBar {
  ts: number;
  iso: string;
  close: number;
  high: number;
  low: number;
  volume: number;
}

async function fetchDailyBarsForVerdict(yahooSymbol: string): Promise<{ bars: DailyBar[]; asOf: string | null }> {
  const urls = [
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSymbol)}?range=1y&interval=1d`,
    `https://query2.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSymbol)}?range=1y&interval=1d`,
  ];

  for (const url of urls) {
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        },
        signal: AbortSignal.timeout(4000),
      });
      if (!res.ok) continue;
      const data: any = await res.json();
      const result = data?.chart?.result?.[0];
      const timestamps: number[] = result?.timestamp || [];
      const quote = result?.indicators?.quote?.[0] || {};
      const closes: number[] = quote.close || [];
      const highs: number[] = quote.high || [];
      const lows: number[] = quote.low || [];
      const vols: number[] = quote.volume || [];

      const bars: DailyBar[] = [];
      for (let i = 0; i < timestamps.length; i++) {
        const c = closes[i];
        if (typeof c === 'number' && !Number.isNaN(c) && c > 0) {
          const tsMs = timestamps[i] * 1000;
          bars.push({
            ts: tsMs,
            iso: new Date(tsMs).toISOString(),
            close: c,
            high: typeof highs[i] === 'number' && highs[i] > 0 ? highs[i] : c,
            low: typeof lows[i] === 'number' && lows[i] > 0 ? lows[i] : c,
            volume: typeof vols[i] === 'number' && vols[i] >= 0 ? vols[i] : 0,
          });
        }
      }
      if (bars.length >= 2) {
        bars.sort((a, b) => a.ts - b.ts);
        return { bars, asOf: bars[bars.length - 1].iso };
      }
    } catch {
      // failover mirror
    }
  }
  return { bars: [], asOf: null };
}

async function fetchLatestSecFilingForCik(
  cik: string
): Promise<{
  available: boolean;
  companyName: string | null;
  form: string | null;
  filingDate: string | null;
  acceptanceDateTime: string | null;
  accessionNumber: string | null;
  filingUrl: string | null;
  items: string[];
  itemLabels: string[];
  riskFlags: string[];
  asOf: string | null;
  error?: string;
}> {
  const padded = cik.padStart(10, '0');
  const cikNum = String(parseInt(padded, 10));
  try {
    const res = await fetch(`https://data.sec.gov/submissions/CIK${padded}.json`, {
      headers: { 'User-Agent': SEC_USER_AGENT },
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) {
      return {
        available: false,
        companyName: null,
        form: null,
        filingDate: null,
        acceptanceDateTime: null,
        accessionNumber: null,
        filingUrl: null,
        items: [],
        itemLabels: [],
        riskFlags: [],
        asOf: null,
        error: `SEC EDGAR HTTP ${res.status}`,
      };
    }
    const data: any = await res.json();
    const companyName = typeof data?.name === 'string' ? data.name : null;
    const recent = data?.filings?.recent || {};
    const forms: string[] = recent.form || [];
    const filingDates: string[] = recent.filingDate || [];
    const acceptanceDateTimes: string[] = recent.acceptanceDateTime || [];
    const accessionNumbers: string[] = recent.accessionNumber || [];
    const primaryDocuments: string[] = recent.primaryDocument || [];
    const rawItems: any[] = recent.items || [];

    const trackedForms = new Set(['8-K', '10-K', '10-Q', '20-F', '6-K']);
    for (let i = 0; i < forms.length; i++) {
      const form = String(forms[i] || '').toUpperCase().trim();
      if (!trackedForms.has(form)) continue;
      const accession = String(accessionNumbers[i] || '');
      const accessionNoDash = accession.replace(/-/g, '');
      const doc = String(primaryDocuments[i] || '');
      const filingUrl =
        accessionNoDash && doc
          ? `https://www.sec.gov/Archives/edgar/data/${cikNum}/${accessionNoDash}/${doc}`
          : accessionNoDash
            ? `https://www.sec.gov/Archives/edgar/data/${cikNum}/${accessionNoDash}/`
            : null;
      const items = form === '8-K' ? parse8kItemCodes(rawItems[i]) : [];
      const itemLabels = items.length > 0 ? format8kItemLabels(items) : [];
      const riskFlags: string[] = [];
      for (const code of items) {
        if (HIGH_RISK_8K_ITEMS.has(code)) riskFlags.push(`High-risk 8-K Item ${code}`);
        else if (MODERATE_RISK_8K_ITEMS.has(code)) riskFlags.push(`Governance/audit 8-K Item ${code}`);
      }
      return {
        available: true,
        companyName,
        form,
        filingDate: filingDates[i] || null,
        acceptanceDateTime: acceptanceDateTimes[i] || null,
        accessionNumber: accession || null,
        filingUrl,
        items,
        itemLabels,
        riskFlags,
        asOf: new Date().toISOString(),
      };
    }

    return {
      available: true,
      companyName,
      form: forms[0] || null,
      filingDate: filingDates[0] || null,
      acceptanceDateTime: acceptanceDateTimes[0] || null,
      accessionNumber: accessionNumbers[0] || null,
      filingUrl: null,
      items: [],
      itemLabels: [],
      riskFlags: [],
      asOf: new Date().toISOString(),
    };
  } catch (err: any) {
    return {
      available: false,
      companyName: null,
      form: null,
      filingDate: null,
      acceptanceDateTime: null,
      accessionNumber: null,
      filingUrl: null,
      items: [],
      itemLabels: [],
      riskFlags: [],
      asOf: null,
      error: err?.message || 'SEC EDGAR request failed',
    };
  }
}

/**
 * Live orchestrator for GET /api/v1/intelligence/verdict
 */
export async function buildLiveVerdict(params: {
  ticker?: string;
  asset?: string;
}): Promise<{ status: number; body: any }> {
  const target = await resolveVerdictTarget(params);
  if (target.ok === false) {
    const failed = target as Extract<ResolvedVerdictTarget, { ok: false }>;
    return {
      status: failed.status,
      body: {
        error: failed.error,
        message: failed.message,
        supportedCryptoAssets: failed.supportedCryptoAssets,
        supportedTokenizedStocks: failed.supportedTokenizedStocks,
        charged: false,
      },
    };
  }

  const nowIso = new Date().toISOString();
  const nowMs = Date.parse(nowIso);
  const marketOpen = isUSMarketOpen();
  const marketStatus: 'open' | 'closed' = marketOpen ? 'open' : 'closed';
  const marketThreshold = getMarketThresholdSeconds(marketStatus);

  const querySymbol =
    target.assetClass === 'crypto' ? target.crypto.symbol : target.equityTicker;
  const yahooSymbol =
    target.assetClass === 'crypto' ? target.crypto.yahooSymbol : normalizeYahooSymbol(target.equityTicker);

  // Parallel live data fetch (all real sources, honest degradation if any upstream fails)
  const [quoteRes, barsRes, sec13fRes, insiderRes, congressRes, filingRes] = await Promise.all([
    fetchRealStockQuote(querySymbol, false, 4000).catch(() => null),
    fetchDailyBarsForVerdict(yahooSymbol).catch(() => ({ bars: [] as DailyBar[], asOf: null })),
    target.assetClass === 'crypto'
      ? Promise.resolve(null)
      : SecIntelService.fetchLiveSecData()
          .then((d) => {
            if (d?.updated_at) recordSourceFetchSuccess('sec_13f', d.updated_at);
            return d;
          })
          .catch(() => SecIntelService.loadPersistedData()),
    target.assetClass === 'crypto'
      ? Promise.resolve(null)
      : fetchInsiderTrades({ ticker: target.equityTicker, limit: 15 }).catch(() => null),
    target.assetClass === 'crypto'
      ? Promise.resolve(null)
      : fetchCongressTrades({ ticker: target.equityTicker, limit: 15 }).catch(() => null),
    target.assetClass === 'crypto' || !target.cik
      ? Promise.resolve(null)
      : fetchLatestSecFilingForCik(target.cik).catch(() => null),
  ]);

  // If crypto and neither quote nor bars could be fetched, be honest with 503 (never fabricate)
  if (!quoteRes && barsRes.bars.length < 2) {
    return {
      status: 503,
      body: {
        error: 'upstream_market_data_unavailable',
        ticker: target.requestedSymbol,
        message: `Live market data for "${target.requestedSymbol}" is temporarily unavailable from upstream providers.`,
        charged: false,
      },
    };
  }

  // Build real price context
  const lastBar = barsRes.bars.length > 0 ? barsRes.bars[barsRes.bars.length - 1] : null;
  const prevBar = barsRes.bars.length > 1 ? barsRes.bars[barsRes.bars.length - 2] : null;
  const price = quoteRes?.price ?? (lastBar ? Number(lastBar.close.toFixed(2)) : null);
  const previousClose = quoteRes?.previousClose ?? (prevBar ? Number(prevBar.close.toFixed(2)) : null);
  const change =
    quoteRes?.change ??
    (price !== null && previousClose !== null ? Number((price - previousClose).toFixed(2)) : null);
  const changePercent =
    quoteRes?.changePercent ??
    (price !== null && previousClose !== null && previousClose > 0
      ? Number((((price - previousClose) / previousClose) * 100).toFixed(2))
      : null);
  const high52 =
    quoteRes?.high52 ??
    (barsRes.bars.length > 0 ? Number(Math.max(...barsRes.bars.map((b) => b.high)).toFixed(2)) : null);
  const low52 =
    quoteRes?.low52 ??
    (barsRes.bars.length > 0 ? Number(Math.min(...barsRes.bars.map((b) => b.low)).toFixed(2)) : null);
  const volume =
    typeof quoteRes?.volume === 'number'
      ? quoteRes.volume
      : lastBar
        ? lastBar.volume
        : null;
  const quoteAsOf = quoteRes?.data_as_of || quoteRes?.lastUpdated || lastBar?.iso || null;
  const quoteSource = quoteRes?.isStale
    ? 'Stock Bloc Verified Snapshot Cache'
    : 'Yahoo Finance Chart API';

  const marketFresh = evaluateFeedFreshness({
    updatedAt: quoteAsOf,
    source: quoteSource,
    thresholdSeconds: target.assetClass === 'crypto' ? 15 * 60 : marketThreshold,
    nowMs,
    explicitDelayed: Boolean(quoteRes?.isStale),
  });

  // Compute deterministic 5-factor SB Score from real daily bars or quote
  let sbScoreInput: VerdictGradingInputs['sbScore'] = {
    available: false,
    score: null,
    signalLabel: null,
    factors: null,
    rsi14: null,
    sma20: null,
    sma50: null,
    volumeRatio: null,
    volatility: null,
    asOf: null,
    stale: true,
  };

  if (price !== null && price > 0) {
    // Prefer canonical watchlist entry when ticker & price match so Verdict SB Score === Watchlist / Single / Dossier SB Score
    const persisted = MarketDataService.loadPersistedData();
    const persistedMatch = persisted?.watchlist?.find(
      (s: any) =>
        s?.symbol?.toUpperCase() === querySymbol.toUpperCase() &&
        typeof s.price === 'number' &&
        s.price > 0 &&
        !s.quotePending
    );

    const quoteSpark =
      Array.isArray(quoteRes?.sparkline) && quoteRes!.sparkline.length >= 3
        ? quoteRes!.sparkline.slice(-22)
        : undefined;
    const barSpark =
      barsRes.bars.length >= 3 ? barsRes.bars.slice(-22).map((b) => b.close) : undefined;
    const persistedSpark =
      Array.isArray(persistedMatch?.sparkline) && persistedMatch!.sparkline.length >= 3
        ? persistedMatch!.sparkline.slice(-22)
        : undefined;

    const samePriceAsWatchlist =
      persistedMatch && Math.abs(persistedMatch.price - price) <= Math.max(0.02, price * 0.0005);

    const sparkline = samePriceAsWatchlist
      ? (persistedSpark ?? quoteSpark ?? barSpark)
      : (quoteSpark ?? barSpark ?? persistedSpark);

    const priorBarVols = barsRes.bars
      .slice(0, -1)
      .slice(-20)
      .map((b) => b.volume)
      .filter((v) => typeof v === 'number' && Number.isFinite(v) && v > 0);
    const barAvgVol =
      priorBarVols.length >= 2
        ? Math.round(priorBarVols.reduce((a, b) => a + b, 0) / priorBarVols.length)
        : null;
    const realAvgVol =
      samePriceAsWatchlist && typeof persistedMatch?.avgVolume === 'number' && persistedMatch.avgVolume > 0
        ? persistedMatch.avgVolume
        : typeof quoteRes?.avgVolume === 'number' && quoteRes.avgVolume > 0
          ? quoteRes.avgVolume
          : barAvgVol;

    const realHigh52 =
      high52 !== null && high52 > 0
        ? high52
        : samePriceAsWatchlist && typeof persistedMatch?.high52 === 'number' && persistedMatch.high52 > 0
          ? persistedMatch.high52
          : null;
    const realLow52 =
      low52 !== null && low52 > 0
        ? low52
        : samePriceAsWatchlist && typeof persistedMatch?.low52 === 'number' && persistedMatch.low52 > 0
          ? persistedMatch.low52
          : null;

    const stockObj: any = {
      symbol: querySymbol,
      name: quoteRes?.name || (target.assetClass === 'crypto' ? target.crypto.name : querySymbol),
      price,
      change: change ?? 0,
      percent_change: changePercent ?? 0,
      volume: volume !== null && volume > 0 ? volume : null,
      avgVolume: realAvgVol,
      high52: realHigh52,
      low52: realLow52,
      ...(sparkline ? { sparkline } : {}),
    };
    const quant = computeQuantMetrics(stockObj);
    const sig = calculateStockBlocSignal(stockObj, quant);
    const getFactor = (substr: string) =>
      Math.round(sig.components.find((c) => c.name.toLowerCase().includes(substr))?.score ?? 0);

    if (!sig.unavailable && sig.signalScore !== null) {
      sbScoreInput = {
        available: true,
        score: Math.round(sig.signalScore),
        signalLabel: sig.signalLabel,
        factors: {
          momentum: getFactor('momentum'),
          trend: getFactor('trend'),
          relativeStrength: getFactor('strength'),
          volume: getFactor('volume'),
          volatility: getFactor('volatility'),
        },
        rsi14: typeof quant.rsi14 === 'number' ? Number(quant.rsi14.toFixed(2)) : null,
        sma20: typeof quant.sma20 === 'number' ? Number(quant.sma20.toFixed(2)) : null,
        sma50: typeof quant.sma50 === 'number' ? Number(quant.sma50.toFixed(2)) : null,
        volumeRatio:
          typeof quant.volumeVsAvg20Ratio === 'number'
            ? Number(quant.volumeVsAvg20Ratio.toFixed(2))
            : null,
        volatility: typeof quant.volatility === 'number' ? Number(quant.volatility.toFixed(2)) : null,
        asOf: quoteAsOf,
        stale: marketFresh.stale,
      };
    }
  }

  // Build Smart Money & Filing inputs (equities & tokenized equities only)
  let thirteenFInput: VerdictGradingInputs['smartMoney']['thirteenF'] = {
    available: false,
    quarterCycle: null,
    fundCount: 0,
    totalValueMillions: null,
    holdersAdded: 0,
    holdersReduced: 0,
    asOf: null,
    stale: true,
    note: target.assetClass === 'crypto' ? 'Not applicable to spot crypto assets.' : '13F feed unavailable.',
  };

  if (target.assetClass !== 'crypto' && sec13fRes) {
    const eqTicker = target.equityTicker;
    const holders = (sec13fRes.funds || []).flatMap((fund: any) => {
      const h = fund.topHoldings?.find(
        (x: any) => x.symbol && x.symbol.toUpperCase() === eqTicker
      );
      return h ? [h] : [];
    });
    const consensus = sec13fRes.consensusHoldings?.find(
      (h: any) => h.symbol && h.symbol.toUpperCase() === eqTicker
    );
    const holdersAdded = holders.filter(
      (h: any) =>
        String(h.changeType || '').toUpperCase().includes('NEW') ||
        String(h.changeType || '').toUpperCase().includes('ADD') ||
        (typeof h.changePercent === 'number' && h.changePercent > 0)
    ).length;
    const holdersReduced = holders.filter(
      (h: any) =>
        String(h.changeType || '').toUpperCase().includes('REDUC') ||
        String(h.changeType || '').toUpperCase().includes('TRIM') ||
        (typeof h.changePercent === 'number' && h.changePercent < 0)
    ).length;

    const tfAsOf = sec13fRes.updated_at || null;
    const tfFresh = evaluateFeedFreshness({
      updatedAt: tfAsOf,
      source: 'SEC EDGAR Form 13F-HR',
      thresholdSeconds: FRESHNESS_THRESHOLDS_SECONDS.sec_13f,
      nowMs,
    });

    thirteenFInput = {
      available: true,
      quarterCycle: sec13fRes.quarterCycle || null,
      fundCount: consensus?.fundCount ?? holders.length,
      totalValueMillions:
        consensus?.totalValueMillions ??
        (consensus?.totalValueUsd ? Math.round(consensus.totalValueUsd / 1e6) : null),
      holdersAdded,
      holdersReduced,
      asOf: tfAsOf,
      stale: tfFresh.stale,
    };
  }

  let insiderInput: VerdictGradingInputs['smartMoney']['insiderForm4'] = {
    available: false,
    buyCount: 0,
    sellCount: 0,
    netBuyValueUsd: null,
    latestFiledDate: null,
    asOf: null,
    stale: true,
    note:
      target.assetClass === 'crypto'
        ? 'Not applicable to spot crypto assets.'
        : 'SEC Form 4 insider feed unavailable.',
  };

  if (target.assetClass !== 'crypto' && insiderRes && insiderRes.status === 200 && insiderRes.body?.transactions) {
    const txs: any[] = insiderRes.body.transactions;
    const buys = txs.filter((t) => t.transactionType === 'buy');
    const sells = txs.filter((t) => t.transactionType === 'sell');
    const buyVal = buys.reduce((acc, t) => acc + (Number(t.totalValue) || 0), 0);
    const sellVal = sells.reduce((acc, t) => acc + (Number(t.totalValue) || 0), 0);
    insiderInput = {
      available: true,
      buyCount: buys.length,
      sellCount: sells.length,
      netBuyValueUsd: Math.round(buyVal - sellVal),
      latestFiledDate: txs[0]?.filedDate || null,
      asOf: insiderRes.body.asOf || nowIso,
      stale: false,
    };
  }

  let congressInput: VerdictGradingInputs['smartMoney']['congress'] = {
    available: false,
    purchaseCount: 0,
    saleCount: 0,
    latestDisclosedDate: null,
    asOf: null,
    stale: true,
    note:
      target.assetClass === 'crypto'
        ? 'Not applicable to spot crypto assets.'
        : 'Congressional PTR disclosure feed unavailable.',
  };

  if (target.assetClass !== 'crypto' && congressRes && congressRes.status === 200 && congressRes.body?.trades) {
    const ch = congressRes.body.chamberStatus;
    const anyChamberUp = ch?.house === 'available' || ch?.senate === 'available';
    const trades: any[] = congressRes.body.trades;
    const purchases = trades.filter((t) => t.transactionType === 'purchase').length;
    const sales = trades.filter((t) => t.transactionType === 'sale').length;
    congressInput = {
      available: anyChamberUp,
      purchaseCount: purchases,
      saleCount: sales,
      chamberStatus: ch,
      latestDisclosedDate: trades[0]?.disclosedDate || null,
      asOf: congressRes.body.asOf || nowIso,
      stale: !anyChamberUp,
      ...(!anyChamberUp
        ? { note: 'Both House Clerk and Senate eFD feeds were unavailable at evaluation time.' }
        : ch?.senate === 'unavailable'
          ? { note: 'House Clerk available; Senate eFD currently unavailable.' }
          : ch?.house === 'unavailable'
            ? { note: 'Senate eFD available; House Clerk currently unavailable.' }
            : {}),
    };
  }

  let latestFilingInput: VerdictGradingInputs['latestFiling'] = {
    available: false,
    form: null,
    filingDate: null,
    acceptanceDateTime: null,
    accessionNumber: null,
    filingUrl: null,
    items: [],
    itemLabels: [],
    riskFlags: [],
    asOf: null,
    stale: true,
    note:
      target.assetClass === 'crypto'
        ? 'Not applicable to spot crypto assets.'
        : filingRes?.error || 'SEC EDGAR submissions unavailable.',
  };

  if (target.assetClass !== 'crypto' && filingRes?.available) {
    latestFilingInput = {
      available: true,
      form: filingRes.form,
      filingDate: filingRes.filingDate,
      acceptanceDateTime: filingRes.acceptanceDateTime,
      accessionNumber: filingRes.accessionNumber,
      filingUrl: filingRes.filingUrl,
      items: filingRes.items,
      itemLabels: filingRes.itemLabels,
      riskFlags: filingRes.riskFlags,
      asOf: filingRes.asOf,
      stale: false,
    };
  }

  // Per-input freshness map
  const inputFreshness: Record<string, InputFreshnessEntry> = {
    marketQuote: {
      source: quoteSource,
      asOf: quoteAsOf,
      ageSeconds: marketFresh.data_age_seconds,
      status: marketFresh.status,
      stale: marketFresh.stale,
      ...(quoteRes?.staleReason ? { note: quoteRes.staleReason } : {}),
    },
    sbScore: {
      source: barsRes.bars.length >= 2 ? 'Yahoo Finance 1Y Daily Bars + SB Score V1' : 'Quote Snapshot + SB Score V1',
      asOf: sbScoreInput.asOf,
      ageSeconds: marketFresh.data_age_seconds,
      status: sbScoreInput.available ? marketFresh.status : 'unavailable',
      stale: !sbScoreInput.available || marketFresh.stale,
    },
  };

  if (target.assetClass === 'crypto') {
    inputFreshness.onChain = {
      source: 'None',
      asOf: null,
      ageSeconds: null,
      status: 'unavailable',
      stale: true,
      note: 'No live on-chain telemetry feed connected; verdict uses verified market signals only.',
    };
  } else {
    const tfFresh = evaluateFeedFreshness({
      updatedAt: thirteenFInput.asOf,
      source: 'SEC EDGAR Form 13F-HR',
      thresholdSeconds: FRESHNESS_THRESHOLDS_SECONDS.sec_13f,
      nowMs,
      unavailable: !thirteenFInput.available,
    });
    inputFreshness.sec13f = {
      source: 'SEC EDGAR Form 13F-HR',
      asOf: thirteenFInput.asOf,
      ageSeconds: tfFresh.data_age_seconds,
      status: tfFresh.status,
      stale: tfFresh.stale,
      ...(thirteenFInput.note ? { note: thirteenFInput.note } : {}),
    };
    inputFreshness.insiderForm4 = {
      source: 'SEC EDGAR Form 4',
      asOf: insiderInput.asOf,
      ageSeconds: insiderInput.asOf ? Math.max(0, Math.floor((nowMs - Date.parse(insiderInput.asOf)) / 1000)) : null,
      status: insiderInput.available ? 'fresh' : 'unavailable',
      stale: !insiderInput.available,
      ...(insiderInput.note ? { note: insiderInput.note } : {}),
    };
    inputFreshness.congress = {
      source: 'U.S. House Clerk & Senate eFD PTR',
      asOf: congressInput.asOf,
      ageSeconds: congressInput.asOf ? Math.max(0, Math.floor((nowMs - Date.parse(congressInput.asOf)) / 1000)) : null,
      status: congressInput.available ? 'fresh' : 'unavailable',
      stale: !congressInput.available,
      ...(congressInput.note ? { note: congressInput.note } : {}),
    };
    inputFreshness.secFilings = {
      source: 'SEC EDGAR Submissions API',
      asOf: latestFilingInput.asOf,
      ageSeconds: latestFilingInput.asOf
        ? Math.max(0, Math.floor((nowMs - Date.parse(latestFilingInput.asOf)) / 1000))
        : null,
      status: latestFilingInput.available ? 'fresh' : 'unavailable',
      stale: !latestFilingInput.available,
      ...(latestFilingInput.note ? { note: latestFilingInput.note } : {}),
    };
  }

  const companyName =
    target.assetClass === 'crypto'
      ? target.crypto.name
      : target.assetClass === 'tokenized_equity'
        ? `${target.tokenized.wrapperLabel} (${filingRes?.companyName || quoteRes?.name || target.equityTicker})`
        : filingRes?.companyName || quoteRes?.name || target.equityTicker;

  const payload = computeDeterministicVerdict({
    ticker: target.requestedSymbol,
    company: companyName,
    assetClass: target.assetClass,
    ...(target.assetClass === 'tokenized_equity' ? { underlyingTicker: target.equityTicker } : {}),
    asOf: nowIso,
    priceContext: {
      available: price !== null,
      price,
      change,
      changePercent,
      previousClose,
      high52,
      low52,
      volume,
      priceLabel: quoteRes?.priceLabel || (target.assetClass === 'crypto' ? '24/7 Spot' : 'Last Close'),
      asOf: quoteAsOf,
      source: quoteSource,
      stale: marketFresh.stale,
    },
    sbScore: sbScoreInput,
    smartMoney: {
      thirteenF: thirteenFInput,
      insiderForm4: insiderInput,
      congress: congressInput,
    },
    latestFiling: latestFilingInput,
    inputFreshness,
  });

  if (target.assetClass !== 'crypto' && !sec13fRes) {
    recordSourceFetchFailure('sec_13f', 'SEC 13F data unavailable during verdict synthesis');
  }

  return { status: 200, body: payload };
}
