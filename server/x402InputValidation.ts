import { lookupTickerCik } from './secTickerLookup.js';
import {
  resolveVerdictTarget,
  matchSupportedCrypto,
  matchSupportedTokenizedStock,
  listSupportedCryptoSymbols,
  listSupportedTokenizedSymbols,
} from './verdictService.js';
import {
  WATCH_MAX_TICKERS,
  WATCH_ALLOWED_EVENTS,
  normalizeWatchEvents,
  validateWebhookUrl,
} from './watchService.js';
import {
  isTrackedSourceKnownUnavailable,
  getTrackedSourceError,
} from './dataStatusService.js';

export interface ValidationSuccess {
  valid: true;
}

export interface ValidationFailure {
  valid: false;
  status: number;
  code: string;
  error: string;
  message: string;
  field?: string;
  example?: any;
  charged: false;
  allowHeader?: string;
  customJson?: any;
}

export type PricedValidationResult = ValidationSuccess | ValidationFailure;

// Accepted symbol format: starts with alphanumeric, followed by up to 19 valid characters
// Accepts NVDA, BRK.B, 0700.HK, RELIANCE.NS, 500325.BO, BTC-USD
const SYMBOL_REGEX = /^[A-Z0-9][A-Z0-9._-]{0,19}$/;

export function isValidSymbolFormat(symbol: string): boolean {
  if (!symbol || typeof symbol !== 'string') return false;
  const trimmed = symbol.trim().toUpperCase();
  return SYMBOL_REGEX.test(trimmed);
}

export interface ValidatePricedOptions {
  /**
   * When true, skips strict parameter checks for legacy callers expecting probe behavior.
   * For HTTP paid routes, requireX402Payment now runs validatePricedRequestPrePayment
   * before 402 (HTTP method 405 and known-unavailable upstream 503 only) and runs full
   * validatePricedRequestInput (pre402Probe: false) after x402 payment verification.
   */
  pre402Probe?: boolean;
}

const ENDPOINT_ALLOWED_METHODS: Record<string, string[]> = {
  market_data: ['GET'],
  sb_score: ['GET'],
  earnings_pack: ['GET'],
  sec_job: ['POST'],
  sec_13f_intel: ['GET'],
  research: ['POST', 'PUT'],
  forecast: ['POST'],
  strategy_eval: ['POST'],
  sec_8k_events: ['GET'],
  intelligence_changes: ['GET'],
  space_telemetry: ['GET'],
  signals_8k: ['GET'],
  data_insider: ['GET'],
  data_congress: ['GET'],
  verdict: ['GET'],
  filing_ping: ['GET'],
  quote_fresh: ['GET'],
  watch: ['POST'],
  receipts_attest: ['POST'],
};

/**
 * Protocol-level pre-payment gate run before issuing HTTP 402 on paid routes.
 * Enforces ONLY HTTP method (405) and known-unavailable upstream availability (503)
 * for queried insider/congress feeds. Never runs parameter validation before 402 so
 * bare unpaid probes on all paid routes receive a clean x402 HTTP 402 challenge.
 */
export function validatePricedRequestPrePayment(
  endpointId: string,
  method: string,
  query: any = {}
): PricedValidationResult {
  const normMethod = (method || 'GET').toUpperCase();
  const allowed = ENDPOINT_ALLOWED_METHODS[endpointId];
  if (allowed && !allowed.includes(normMethod)) {
    const allowHeader = allowed.join(', ');
    return {
      valid: false,
      status: 405,
      code: 'METHOD_NOT_ALLOWED',
      error: `Method Not Allowed. ${endpointId} requires ${allowHeader}.`,
      message: `Method Not Allowed. ${endpointId} requires ${allowHeader}.`,
      allowHeader,
      charged: false
    };
  }

  // Known-unavailable upstream 503 gate when a real query target is provided
  // (Bare unpaid probes without ticker/person still receive HTTP 402.)
  if (endpointId === 'data_insider') {
    const rawTicker = query?.ticker || query?.symbol;
    const tickerStr = rawTicker !== undefined ? String(rawTicker).trim() : '';
    if (tickerStr && isTrackedSourceKnownUnavailable('form4_insider')) {
      return {
        valid: false,
        status: 503,
        code: 'UPSTREAM_UNAVAILABLE',
        error: 'sec_edgar_unavailable',
        message: getTrackedSourceError('form4_insider') || 'SEC EDGAR Form 4 insider trading feed is temporarily unavailable.',
        customJson: {
          status: 'error',
          code: 'UPSTREAM_UNAVAILABLE',
          error: 'sec_edgar_unavailable',
          message: getTrackedSourceError('form4_insider') || 'SEC EDGAR Form 4 insider trading feed is temporarily unavailable.',
          retryable: true,
          charged: false
        },
        charged: false
      };
    }
  }

  if (endpointId === 'data_congress') {
    const rawTicker = query?.ticker || query?.symbol;
    const tickerStr = rawTicker !== undefined ? String(rawTicker).trim() : '';
    const personStr = query?.person !== undefined ? String(query.person).trim() : '';
    if (
      (tickerStr || personStr) &&
      isTrackedSourceKnownUnavailable('house_disclosures') &&
      isTrackedSourceKnownUnavailable('senate_disclosures')
    ) {
      return {
        valid: false,
        status: 503,
        code: 'UPSTREAM_UNAVAILABLE',
        error: 'congress_feeds_unavailable',
        message: 'Both U.S. House Clerk and Senate eFD disclosure feeds are temporarily unavailable.',
        customJson: {
          status: 'error',
          code: 'UPSTREAM_UNAVAILABLE',
          error: 'congress_feeds_unavailable',
          message: 'Both U.S. House Clerk and Senate eFD disclosure feeds are temporarily unavailable.',
          chamberStatus: {
            house: 'unavailable',
            senate: 'unavailable'
          },
          retryable: true,
          charged: false
        },
        charged: false
      };
    }
  }

  return { valid: true };
}

/**
 * Validates request parameters and constraints (run AFTER x402 payment verification
 * on HTTP paid routes, or before charging on MCP tool calls).
 * Ensures malformed or missing-parameter paid requests return a clear HTTP 400
 * (charged: false) without settling on-chain or executing downstream handlers.
 */
export async function validatePricedRequestInput(
  endpointId: string,
  rawPath: string,
  method: string,
  query: any = {},
  body: any = {},
  options: ValidatePricedOptions = {}
): Promise<PricedValidationResult> {
  const pre402Probe = Boolean(options.pre402Probe);
  const normMethod = (method || 'GET').toUpperCase();
  if (normMethod === 'OPTIONS') {
    return { valid: true };
  }
  const normalizedPath = rawPath.split('?')[0].toLowerCase();

  // 1. market_data
  if (endpointId === 'market_data') {
    // GET only, except POST /api/live-quotes/batch
    if (normalizedPath === '/api/live-quotes/batch') {
      if (normMethod !== 'POST') {
        return {
          valid: false,
          status: 405,
          code: 'METHOD_NOT_ALLOWED',
          error: 'Method Not Allowed. Use POST for batch live quotes.',
          message: 'Method Not Allowed. Use POST for batch live quotes.',
          allowHeader: 'POST',
          charged: false
        };
      }
      if (pre402Probe) {
        return { valid: true };
      }
      if (body?.symbols !== undefined) {
        if (!Array.isArray(body.symbols) || body.symbols.length === 0) {
          return {
            valid: false,
            status: 400,
            code: 'INVALID_INPUT',
            error: 'Invalid input: "symbols" must be a non-empty array of strings.',
            message: 'Invalid input: "symbols" must be a non-empty array of strings.',
            field: 'symbols',
            charged: false
          };
        }
        for (const s of body.symbols) {
          if (!isValidSymbolFormat(String(s))) {
            return {
              valid: false,
              status: 400,
              code: 'INVALID_INPUT',
              error: `Invalid symbol format: "${s}".`,
              message: `Invalid symbol format: "${s}".`,
              field: 'symbols',
              charged: false
            };
          }
        }
      }
      return { valid: true };
    }

    if (normMethod !== 'GET') {
      return {
        valid: false,
        status: 405,
        code: 'METHOD_NOT_ALLOWED',
        error: 'Method Not Allowed. market_data endpoints require GET.',
        message: 'Method Not Allowed. market_data endpoints require GET.',
        allowHeader: 'GET',
        charged: false
      };
    }

    // Exact /api/v1/market/quote and /api/live-quote (requires symbol or ticker)
    if (normalizedPath === '/api/v1/market/quote' || normalizedPath === '/api/live-quote') {
      const sym = query.symbol || query.ticker;
      if (!sym || typeof sym !== 'string' || !sym.trim()) {
        return {
          valid: false,
          status: 400,
          code: 'INVALID_INPUT',
          error: 'Validation error: "symbol" or "ticker" query parameter is required.',
          message: 'Validation error: "symbol" or "ticker" query parameter is required.',
          field: 'symbol',
          example: {
            method: 'GET',
            url: 'https://stockbloc.ai.studio/api/v1/market/quote?ticker=AAPL'
          },
          charged: false
        };
      }
      if (!isValidSymbolFormat(String(sym))) {
        return {
          valid: false,
          status: 400,
          code: 'INVALID_INPUT',
          error: `Invalid symbol format: "${sym}".`,
          message: `Invalid symbol format: "${sym}".`,
          field: 'symbol',
          example: {
            method: 'GET',
            url: 'https://stockbloc.ai.studio/api/v1/market/quote?ticker=AAPL'
          },
          charged: false
        };
      }
      try {
        const { cik, secReachable } = await lookupTickerCik(String(sym));
        if (!cik && secReachable) {
          return {
            valid: false,
            status: 404,
            code: 'UNKNOWN_TICKER',
            error: 'unknown_ticker',
            message: 'unknown_ticker',
            customJson: { error: 'unknown_ticker' },
            charged: false
          } as any;
        }
      } catch {}
      return { valid: true };
    }

    // Param path forms: /api/v1/market/quote/:symbol and /api/live-quote/:symbol
    if (normalizedPath.startsWith('/api/v1/market/quote/') || normalizedPath.startsWith('/api/live-quote/')) {
      const prefix = normalizedPath.startsWith('/api/v1/market/quote/')
        ? '/api/v1/market/quote/'
        : '/api/live-quote/';
      const rawSegment = normalizedPath.substring(prefix.length);
      const decoded = decodeURIComponent(rawSegment.split('/')[0] || '').trim();
      if (!decoded || !isValidSymbolFormat(decoded)) {
        return {
          valid: false,
          status: 400,
          code: 'INVALID_INPUT',
          error: `Invalid symbol format in path: "${decoded}".`,
          message: `Invalid symbol format in path: "${decoded}".`,
          field: 'symbol',
          example: {
            method: 'GET',
            url: 'https://stockbloc.ai.studio/api/v1/market/quote?symbol=AAPL'
          },
          charged: false
        };
      }
      try {
        const { cik, secReachable } = await lookupTickerCik(decoded);
        if (!cik && secReachable) {
          return {
            valid: false,
            status: 404,
            code: 'UNKNOWN_TICKER',
            error: 'unknown_ticker',
            message: 'unknown_ticker',
            customJson: { error: 'unknown_ticker' },
            charged: false
          } as any;
        }
      } catch {}
      return { valid: true };
    }

    // GET /api/data/market and /api/data/market.csv
    if (normalizedPath === '/api/data/market' || normalizedPath === '/api/data/market.csv') {
      const sym = query.symbol || query.ticker;
      if (pre402Probe) {
        return { valid: true };
      }
      if (sym && !isValidSymbolFormat(String(sym))) {
        return {
          valid: false,
          status: 400,
          code: 'INVALID_INPUT',
          error: `Invalid symbol format: "${sym}".`,
          message: `Invalid symbol format: "${sym}".`,
          field: 'symbol',
          charged: false
        };
      }
      return { valid: true };
    }

    // Any other path that matched only by prefix returns 400 unknown_route
    return {
      valid: false,
      status: 400,
      code: 'INVALID_INPUT',
      error: 'unknown_route: Unrecognized market_data path.',
      message: 'unknown_route: Unrecognized market_data path.',
      charged: false
    };
  }

  // 2. sb_score
  if (endpointId === 'sb_score') {
    if (normMethod !== 'GET') {
      return {
        valid: false,
        status: 405,
        code: 'METHOD_NOT_ALLOWED',
        error: 'Method Not Allowed. sb_score endpoints require GET.',
        message: 'Method Not Allowed. sb_score endpoints require GET.',
        allowHeader: 'GET',
        charged: false
      };
    }
    const isHistory = normalizedPath.includes('/sb-score/history');
    const ticker = query.ticker || query.symbol;
    if (isHistory) {
      if (!ticker || typeof ticker !== 'string' || !ticker.trim()) {
        return {
          valid: false,
          status: 400,
          code: 'INVALID_INPUT',
          error: 'Validation error: "ticker" query parameter is required for score history.',
          message: 'Validation error: "ticker" query parameter is required for score history.',
          field: 'ticker',
          charged: false
        };
      }
      if (!isValidSymbolFormat(String(ticker))) {
        return {
          valid: false,
          status: 400,
          code: 'INVALID_INPUT',
          error: `Invalid ticker format: "${ticker}".`,
          message: `Invalid ticker format: "${ticker}".`,
          field: 'ticker',
          charged: false
        };
      }
      return { valid: true };
    }
    if (pre402Probe) {
      return { valid: true };
    }
    if (ticker && !isValidSymbolFormat(String(ticker))) {
      return {
        valid: false,
        status: 400,
        code: 'INVALID_INPUT',
        error: `Invalid ticker format: "${ticker}".`,
        message: `Invalid ticker format: "${ticker}".`,
        field: 'ticker',
        charged: false
      };
    }
    return { valid: true };
  }

  // 3. earnings_pack
  if (endpointId === 'earnings_pack') {
    if (normMethod !== 'GET') {
      return {
        valid: false,
        status: 405,
        code: 'METHOD_NOT_ALLOWED',
        error: 'Method Not Allowed. earnings_pack requires GET.',
        message: 'Method Not Allowed. earnings_pack requires GET.',
        allowHeader: 'GET',
        charged: false
      };
    }
    const ticker = query.ticker || query.symbol;
    if (!ticker || typeof ticker !== 'string' || !ticker.trim()) {
      return {
        valid: false,
        status: 400,
        code: 'INVALID_INPUT',
        error: 'Validation error: "ticker" query parameter is required for earnings pack.',
        message: 'Validation error: "ticker" query parameter is required for earnings pack.',
        field: 'ticker',
        example: {
          method: 'GET',
          url: 'https://stockbloc.ai.studio/api/v1/intelligence/earnings-pack?ticker=AAPL'
        },
        charged: false
      };
    }
    if (!isValidSymbolFormat(String(ticker))) {
      return {
        valid: false,
        status: 400,
        code: 'INVALID_INPUT',
        error: `Invalid ticker format: "${ticker}".`,
        message: `Invalid ticker format: "${ticker}".`,
        field: 'ticker',
        example: {
          method: 'GET',
          url: 'https://stockbloc.ai.studio/api/v1/intelligence/earnings-pack?ticker=AAPL'
        },
        charged: false
      };
    }
    try {
      const { cik, secReachable } = await lookupTickerCik(String(ticker));
      if (!cik && secReachable) {
        return {
          valid: false,
          status: 404,
          code: 'UNKNOWN_TICKER',
          error: 'unknown_ticker',
          message: 'unknown_ticker',
          customJson: { error: 'unknown_ticker', charged: false },
          charged: false
        } as any;
      }
    } catch {}
    return { valid: true };
  }

  // 4. sec_job
  if (endpointId === 'sec_job') {
    if (normMethod !== 'POST') {
      return {
        valid: false,
        status: 405,
        code: 'METHOD_NOT_ALLOWED',
        error: 'Method Not Allowed. sec_job endpoints require POST.',
        message: 'Method Not Allowed. sec_job endpoints require POST.',
        allowHeader: 'POST',
        charged: false
      };
    }
    const { ticker, filingType, mode } = body || {};
    const hasExplicitFilingType =
      filingType !== undefined && filingType !== null && String(filingType).trim() !== '';
    const normFilingType = hasExplicitFilingType ? String(filingType).trim().toUpperCase() : '';

    const secJobExample = {
      method: 'POST',
      url: normalizedPath.includes('/analyst')
        ? 'https://stockbloc.ai.studio/api/v1/sec/analyst'
        : 'https://stockbloc.ai.studio/api/v1/sec/job',
      body: {
        ticker: 'AAPL',
        filingType: '10-K'
      }
    };

    const allowedTypes = ['10-K', '10-Q'];

    // Always reject an explicitly supplied invalid filingType free (400, charged: false), even before 402.
    if (hasExplicitFilingType) {
      if (normFilingType === '8-K' || normFilingType === '8K') {
        return {
          valid: false,
          status: 400,
          code: 'INVALID_INPUT',
          error: '8-K analysis is not available yet. Use filingType 10-K or 10-Q.',
          message: '8-K analysis is not available yet. Use filingType 10-K or 10-Q.',
          customJson: {
            error: '8-K analysis is not available yet. Use filingType 10-K or 10-Q.',
            supportedFilingTypes: ['10-K', '10-Q'],
            charged: false
          },
          charged: false
        };
      }
      if (!allowedTypes.includes(normFilingType)) {
        return {
          valid: false,
          status: 400,
          code: 'INVALID_INPUT',
          error: `Validation error: "filingType" must be one of: ${allowedTypes.join(', ')}.`,
          message: `Validation error: "filingType" must be one of: ${allowedTypes.join(', ')}.`,
          field: 'filingType',
          example: secJobExample,
          charged: false
        };
      }
    }

    const hasExplicitTicker = typeof ticker === 'string' && ticker.trim().length > 0;

    // Missing ticker always returns free 400 (charged: false) before 402.
    if (!hasExplicitTicker) {
      return {
        valid: false,
        status: 400,
        code: 'INVALID_INPUT',
        error: 'Validation error: "ticker" is required and cannot be empty.',
        message: 'Validation error: "ticker" is required and cannot be empty.',
        field: 'ticker',
        example: secJobExample,
        charged: false
      };
    }
    if (!isValidSymbolFormat(String(ticker))) {
      return {
        valid: false,
        status: 400,
        code: 'INVALID_INPUT',
        error: `Invalid ticker format: "${ticker}".`,
        message: `Invalid ticker format: "${ticker}".`,
        field: 'ticker',
        example: secJobExample,
        charged: false
      };
    }

    if (pre402Probe) {
      try {
        const { cik, secReachable } = await lookupTickerCik(String(ticker));
        if (!cik) {
          if (!secReachable) {
            return {
              valid: false,
              status: 503,
              code: 'SEC_UNREACHABLE',
              error: 'Service Unavailable: U.S. SEC EDGAR system unreachable.',
              message: 'Service Unavailable: U.S. SEC EDGAR system unreachable.',
              charged: false
            };
          }
          return {
            valid: false,
            status: 404,
            code: 'TICKER_NOT_FOUND',
            error: `Ticker "${ticker.toUpperCase().trim()}" not found in U.S. SEC EDGAR directory.`,
            message: `Ticker "${ticker.toUpperCase().trim()}" not found in U.S. SEC EDGAR directory.`,
            field: 'ticker',
            charged: false
          };
        }
      } catch {
        return {
          valid: false,
          status: 503,
          code: 'SEC_UNREACHABLE',
          error: 'Service Unavailable: SEC directory check failed.',
          message: 'Service Unavailable: SEC directory check failed.',
          charged: false
        };
      }
      return { valid: true };
    }

    if (!normFilingType || !allowedTypes.includes(normFilingType)) {
      return {
        valid: false,
        status: 400,
        code: 'INVALID_INPUT',
        error: `Validation error: "filingType" must be one of: ${allowedTypes.join(', ')}.`,
        message: `Validation error: "filingType" must be one of: ${allowedTypes.join(', ')}.`,
        field: 'filingType',
        example: secJobExample,
        charged: false
      };
    }

    if (mode !== undefined && mode !== null) {
      if (typeof mode !== 'string' || (mode !== 'standard' && mode !== 'diff')) {
        return {
          valid: false,
          status: 400,
          code: 'INVALID_INPUT',
          error: 'Validation error: "mode" must be one of: standard, diff.',
          message: 'Validation error: "mode" must be one of: standard, diff.',
          field: 'mode',
          example: secJobExample,
          charged: false
        };
      }
    }

    // CIK lookup before settlement
    try {
      const { cik, secReachable } = await lookupTickerCik(String(ticker));
      if (!cik) {
        if (!secReachable) {
          return {
            valid: false,
            status: 503,
            code: 'SEC_UNREACHABLE',
            error: 'Service Unavailable: U.S. SEC EDGAR system unreachable.',
            message: 'Service Unavailable: U.S. SEC EDGAR system unreachable.',
            charged: false
          };
        }
        return {
          valid: false,
          status: 404,
          code: 'TICKER_NOT_FOUND',
          error: `Ticker "${ticker.toUpperCase().trim()}" not found in U.S. SEC EDGAR directory.`,
          message: `Ticker "${ticker.toUpperCase().trim()}" not found in U.S. SEC EDGAR directory.`,
          field: 'ticker',
          charged: false
        };
      }
    } catch {
      return {
        valid: false,
        status: 503,
        code: 'SEC_UNREACHABLE',
        error: 'Service Unavailable: SEC directory check failed.',
        message: 'Service Unavailable: SEC directory check failed.',
        charged: false
      };
    }

    return { valid: true };
  }

  // 5. sec_13f_intel
  if (endpointId === 'sec_13f_intel') {
    if (normMethod !== 'GET') {
      return {
        valid: false,
        status: 405,
        code: 'METHOD_NOT_ALLOWED',
        error: 'Method Not Allowed. sec_13f_intel requires GET.',
        message: 'Method Not Allowed. sec_13f_intel requires GET.',
        allowHeader: 'GET',
        charged: false
      };
    }
    return { valid: true };
  }

  // 6. research
  if (endpointId === 'research') {
    if (normMethod !== 'POST') {
      return {
        valid: false,
        status: 405,
        code: 'METHOD_NOT_ALLOWED',
        error: 'Method Not Allowed. research endpoints require POST.',
        message: 'Method Not Allowed. research endpoints require POST.',
        allowHeader: 'POST',
        charged: false
      };
    }
    if (pre402Probe) {
      return { valid: true };
    }
    if (normalizedPath.endsWith('/theses')) {
      const { asset, direction, thesis } = body || {};
      if (!asset || !direction || !thesis) {
        const missing = !asset ? 'asset' : (!direction ? 'direction' : 'thesis');
        return {
          valid: false,
          status: 400,
          code: 'INVALID_INPUT',
          error: `Validation error: "${missing}" is required for research thesis.`,
          message: `Validation error: "${missing}" is required for research thesis.`,
          field: missing,
          charged: false
        };
      }
    } else {
      const { title, summary, thesis } = body || {};
      if (!title || !summary || !thesis) {
        const missing = !title ? 'title' : (!summary ? 'summary' : 'thesis');
        return {
          valid: false,
          status: 400,
          code: 'INVALID_INPUT',
          error: `Validation error: "${missing}" is required for research memo.`,
          message: `Validation error: "${missing}" is required for research memo.`,
          field: missing,
          charged: false
        };
      }
    }
    return { valid: true };
  }

  // 7. forecast
  if (endpointId === 'forecast') {
    if (normMethod !== 'POST') {
      return {
        valid: false,
        status: 405,
        code: 'METHOD_NOT_ALLOWED',
        error: 'Method Not Allowed. forecast endpoints require POST.',
        message: 'Method Not Allowed. forecast endpoints require POST.',
        allowHeader: 'POST',
        charged: false
      };
    }
    if (pre402Probe) {
      return { valid: true };
    }
    const { question, asset, direction, timeHorizon, resolutionCriteria, probability } = body || {};
    const required = [
      { key: 'question', val: question },
      { key: 'asset', val: asset },
      { key: 'direction', val: direction },
      { key: 'timeHorizon', val: timeHorizon },
      { key: 'resolutionCriteria', val: resolutionCriteria }
    ];
    for (const r of required) {
      if (!r.val || typeof r.val !== 'string' || !r.val.trim()) {
        return {
          valid: false,
          status: 400,
          code: 'INVALID_INPUT',
          error: `Validation error: "${r.key}" is required for forecast.`,
          message: `Validation error: "${r.key}" is required for forecast.`,
          field: r.key,
          charged: false
        };
      }
    }
    if (typeof probability !== 'number' || isNaN(probability) || probability < 0 || probability > 100) {
      return {
        valid: false,
        status: 400,
        code: 'INVALID_INPUT',
        error: 'Validation error: "probability" must be a numeric value between 0 and 100.',
        message: 'Validation error: "probability" must be a numeric value between 0 and 100.',
        field: 'probability',
        charged: false
      };
    }
    return { valid: true };
  }

  // 8. strategy_eval
  if (endpointId === 'strategy_eval') {
    if (normMethod !== 'POST') {
      return {
        valid: false,
        status: 405,
        code: 'METHOD_NOT_ALLOWED',
        error: 'Method Not Allowed. strategy_eval endpoints require POST.',
        message: 'Method Not Allowed. strategy_eval endpoints require POST.',
        allowHeader: 'POST',
        charged: false
      };
    }
    if (pre402Probe) {
      return { valid: true };
    }
    if (
      normalizedPath.endsWith('/submit-performance') ||
      normalizedPath.endsWith('/submit-trade') ||
      normalizedPath.endsWith('/submit-thesis')
    ) {
      const tickerOrAsset = body?.ticker || body?.asset;
      const rationaleOrThesis = body?.rationale || body?.thesis;
      if (!tickerOrAsset || !rationaleOrThesis) {
        const missing = !tickerOrAsset ? 'ticker' : 'rationale';
        return {
          valid: false,
          status: 400,
          code: 'INVALID_INPUT',
          error: `Validation error: "${missing}" is required for performance submission.`,
          message: `Validation error: "${missing}" is required for performance submission.`,
          field: missing,
          charged: false
        };
      }
      if (body?.action !== undefined) {
        const allowedActions = ['LONG', 'BUY', 'ACCUMULATE', 'CALL', 'SHORT', 'HEDGE'];
        const actionStr = String(body.action).trim().toUpperCase();
        if (!allowedActions.includes(actionStr)) {
          return {
            valid: false,
            status: 400,
            code: 'INVALID_INPUT',
            error: `Validation error: "action" must be one of: ${allowedActions.join(', ')}.`,
            message: `Validation error: "action" must be one of: ${allowedActions.join(', ')}.`,
            field: 'action',
            charged: false
          };
        }
      }
      return { valid: true };
    }

    if (body?.allocation !== undefined) {
      const alloc = body.allocation;
      if (!alloc || typeof alloc !== 'object' || Array.isArray(alloc) || Object.keys(alloc).length === 0) {
        return {
          valid: false,
          status: 400,
          code: 'INVALID_INPUT',
          error: 'Validation error: "allocation" must be a non-empty object with non-negative numeric weights.',
          message: 'Validation error: "allocation" must be a non-empty object with non-negative numeric weights.',
          field: 'allocation',
          charged: false
        };
      }
      for (const [k, v] of Object.entries(alloc)) {
        if (typeof v !== 'number' || isNaN(v) || (v as number) < 0) {
          return {
            valid: false,
            status: 400,
            code: 'INVALID_INPUT',
            error: `Validation error: allocation for "${k}" must be a non-negative number.`,
            message: `Validation error: allocation for "${k}" must be a non-negative number.`,
            field: 'allocation',
            charged: false
          };
        }
      }
    }
    return { valid: true };
  }

  // 9. sec_8k_events
  if (endpointId === 'sec_8k_events') {
    if (normMethod !== 'GET') {
      return {
        valid: false,
        status: 405,
        code: 'METHOD_NOT_ALLOWED',
        error: 'Method Not Allowed. sec_8k_events requires GET.',
        message: 'Method Not Allowed. sec_8k_events requires GET.',
        allowHeader: 'GET',
        charged: false
      };
    }
    if (pre402Probe) {
      return { valid: true };
    }
    const ticker = query?.ticker || query?.symbol;
    if (ticker !== undefined && String(ticker).trim().length > 0 && !isValidSymbolFormat(String(ticker))) {
      return {
        valid: false,
        status: 400,
        code: 'INVALID_INPUT',
        error: `Invalid ticker format: "${ticker}".`,
        message: `Invalid ticker format: "${ticker}".`,
        field: 'ticker',
        charged: false
      };
    }
    if (query?.limit !== undefined) {
      const lim = Number(query.limit);
      if (!Number.isInteger(lim) || lim < 1 || lim > 25) {
        return {
          valid: false,
          status: 400,
          code: 'INVALID_INPUT',
          error: 'Validation error: "limit" must be an integer between 1 and 25.',
          message: 'Validation error: "limit" must be an integer between 1 and 25.',
          field: 'limit',
          charged: false
        };
      }
    }
    return { valid: true };
  }

  // 10. intelligence_changes (GET /api/v1/intelligence/changes)
  if (endpointId === 'intelligence_changes') {
    if (normMethod !== 'GET') {
      return {
        valid: false,
        status: 405,
        code: 'METHOD_NOT_ALLOWED',
        error: 'Method Not Allowed. intelligence_changes requires GET.',
        message: 'Method Not Allowed. intelligence_changes requires GET.',
        allowHeader: 'GET',
        charged: false
      };
    }

    const rawTicker = query?.ticker || query?.symbol;
    const tickerStr = rawTicker !== undefined ? String(rawTicker).trim() : '';

    if (!tickerStr) {
      return {
        valid: false,
        status: 400,
        code: 'INVALID_INPUT',
        error: 'Query parameter "ticker" is required (e.g. ?ticker=NVDA&since=2026-11-17T00:00:00Z).',
        message: 'Query parameter "ticker" is required (e.g. ?ticker=NVDA&since=2026-11-17T00:00:00Z).',
        field: 'ticker',
        example: {
          method: 'GET',
          url: 'https://stockbloc.ai.studio/api/v1/intelligence/changes?ticker=NVDA&since=2026-11-17T00:00:00Z'
        },
        charged: false
      };
    }

    if (!isValidSymbolFormat(tickerStr)) {
      return {
        valid: false,
        status: 400,
        code: 'INVALID_INPUT',
        error: `Invalid ticker format: "${tickerStr}".`,
        message: `Invalid ticker format: "${tickerStr}".`,
        field: 'ticker',
        charged: false
      };
    }

    if (pre402Probe) {
      try {
        const { cik, secReachable } = await lookupTickerCik(tickerStr);
        if (!cik && secReachable) {
          return {
            valid: false,
            status: 404,
            code: 'UNKNOWN_TICKER',
            error: 'unknown_ticker',
            message: `Ticker "${tickerStr.toUpperCase()}" was not found in U.S. SEC EDGAR directory.`,
            customJson: {
              error: 'unknown_ticker',
              message: `Ticker "${tickerStr.toUpperCase()}" was not found in U.S. SEC EDGAR directory.`,
              charged: false
            },
            charged: false
          } as any;
        }
      } catch {}
      return { valid: true };
    }

    const rawSince = query?.since !== undefined ? String(query.since).trim() : '';
    const parsedSince = rawSince ? Date.parse(rawSince) : NaN;
    if (!rawSince || !/^\d{4}-\d{2}-\d{2}/.test(rawSince) || Number.isNaN(parsedSince)) {
      return {
        valid: false,
        status: 400,
        code: 'INVALID_INPUT',
        error: 'Query parameter "since" is required and must be a valid ISO-8601 timestamp (e.g. 2026-11-17T00:00:00Z).',
        message: 'Query parameter "since" is required and must be a valid ISO-8601 timestamp (e.g. 2026-11-17T00:00:00Z).',
        field: 'since',
        example: {
          method: 'GET',
          url: 'https://stockbloc.ai.studio/api/v1/intelligence/changes?ticker=NVDA&since=2026-11-17T00:00:00Z'
        },
        charged: false
      };
    }

    try {
      const { cik, secReachable } = await lookupTickerCik(tickerStr);
      if (!cik && secReachable) {
        return {
          valid: false,
          status: 404,
          code: 'UNKNOWN_TICKER',
          error: 'unknown_ticker',
          message: `Ticker "${tickerStr.toUpperCase()}" was not found in U.S. SEC EDGAR directory.`,
          customJson: {
            error: 'unknown_ticker',
            message: `Ticker "${tickerStr.toUpperCase()}" was not found in U.S. SEC EDGAR directory.`,
            charged: false
          },
          charged: false
        } as any;
      }
    } catch {}

    return { valid: true };
  }

  // 11. space_telemetry
  if (endpointId === 'space_telemetry') {
    if (normMethod !== 'GET') {
      return {
        valid: false,
        status: 405,
        code: 'METHOD_NOT_ALLOWED',
        error: 'Method Not Allowed. space_telemetry requires GET.',
        message: 'Method Not Allowed. space_telemetry requires GET.',
        allowHeader: 'GET',
        charged: false
      };
    }
    return { valid: true };
  }

  // 12. signals_8k (GET /api/v1/signals/8k)
  if (endpointId === 'signals_8k') {
    if (normMethod !== 'GET') {
      return {
        valid: false,
        status: 405,
        code: 'METHOD_NOT_ALLOWED',
        error: 'Method Not Allowed. signals_8k requires GET.',
        message: 'Method Not Allowed. signals_8k requires GET.',
        allowHeader: 'GET',
        charged: false
      };
    }

    if (pre402Probe) {
      const singleTicker = query?.ticker || query?.symbol;
      if (singleTicker !== undefined) {
        const tickerStr = String(singleTicker).trim();
        if (tickerStr && isValidSymbolFormat(tickerStr)) {
          try {
            const { cik, secReachable } = await lookupTickerCik(tickerStr);
            if (!cik && secReachable) {
              return {
                valid: false,
                status: 404,
                code: 'UNKNOWN_TICKER',
                error: 'unknown_ticker',
                message: `Ticker "${tickerStr.toUpperCase()}" was not found in U.S. SEC EDGAR directory.`,
                customJson: {
                  error: 'unknown_ticker',
                  message: `Ticker "${tickerStr.toUpperCase()}" was not found in U.S. SEC EDGAR directory.`,
                  charged: false
                },
                charged: false
              } as any;
            }
          } catch {}
        }
      } else if (query?.watchlist !== undefined) {
        const list = Array.from(
          new Set(
            String(query.watchlist)
              .split(',')
              .map((t) => t.trim().toUpperCase())
              .filter(Boolean)
          )
        );
        if (list.length > 0 && list.length <= 20 && list.every((sym) => isValidSymbolFormat(sym))) {
          try {
            const checks = await Promise.all(list.map((sym) => lookupTickerCik(sym)));
            const secReachable = checks.some((c) => c.secReachable);
            const foundCount = checks.filter((c) => Boolean(c.cik)).length;
            if (foundCount === 0 && secReachable) {
              return {
                valid: false,
                status: 404,
                code: 'UNKNOWN_TICKER',
                error: 'unknown_ticker',
                message: `None of the requested watchlist tickers (${list.join(', ')}) were found in U.S. SEC EDGAR directory.`,
                customJson: {
                  error: 'unknown_ticker',
                  message: `None of the requested watchlist tickers (${list.join(', ')}) were found in U.S. SEC EDGAR directory.`,
                  charged: false
                },
                charged: false
              } as any;
            }
          } catch {}
        }
      }
      return { valid: true };
    }

    if (query?.since !== undefined && String(query.since).trim().length > 0) {
      const sinceRaw = String(query.since).trim();
      const parsed = Date.parse(sinceRaw);
      if (!/^\d{4}-\d{2}-\d{2}/.test(sinceRaw) || Number.isNaN(parsed)) {
        return {
          valid: false,
          status: 400,
          code: 'INVALID_INPUT',
          error: 'Invalid "since" timestamp. Provide a valid ISO-8601 timestamp (e.g. 2026-11-17T00:00:00Z).',
          message: 'Invalid "since" timestamp. Provide a valid ISO-8601 timestamp (e.g. 2026-11-17T00:00:00Z).',
          field: 'since',
          example: {
            method: 'GET',
            url: 'https://stockbloc.ai.studio/api/v1/signals/8k?watchlist=NVDA,ASTS,OKLO&since=2026-11-17T00:00:00Z'
          },
          charged: false
        };
      }
    }

    if (query?.limit !== undefined && String(query.limit).trim().length > 0) {
      const limStr = String(query.limit).trim();
      if (!/^\d+$/.test(limStr)) {
        return {
          valid: false,
          status: 400,
          code: 'INVALID_INPUT',
          error: 'Validation error: "limit" must be an integer between 1 and 50.',
          message: 'Validation error: "limit" must be an integer between 1 and 50.',
          field: 'limit',
          charged: false
        };
      }
      const lim = parseInt(limStr, 10);
      if (lim < 1 || lim > 50) {
        return {
          valid: false,
          status: 400,
          code: 'INVALID_INPUT',
          error: 'Validation error: "limit" must be an integer between 1 and 50.',
          message: 'Validation error: "limit" must be an integer between 1 and 50.',
          field: 'limit',
          charged: false
        };
      }
    }

    const singleTicker = query?.ticker || query?.symbol;
    if (singleTicker !== undefined) {
      const tickerStr = String(singleTicker).trim();
      if (!tickerStr || !isValidSymbolFormat(tickerStr)) {
        return {
          valid: false,
          status: 400,
          code: 'INVALID_INPUT',
          error: `Invalid ticker format: "${singleTicker}".`,
          message: `Invalid ticker format: "${singleTicker}".`,
          field: 'ticker',
          example: {
            method: 'GET',
            url: 'https://stockbloc.ai.studio/api/v1/signals/8k?ticker=NVDA'
          },
          charged: false
        };
      }
      try {
        const { cik, secReachable } = await lookupTickerCik(tickerStr);
        if (!cik && secReachable) {
          return {
            valid: false,
            status: 404,
            code: 'UNKNOWN_TICKER',
            error: 'unknown_ticker',
            message: `Ticker "${tickerStr.toUpperCase()}" was not found in U.S. SEC EDGAR directory.`,
            customJson: {
              error: 'unknown_ticker',
              message: `Ticker "${tickerStr.toUpperCase()}" was not found in U.S. SEC EDGAR directory.`,
              charged: false
            },
            charged: false
          } as any;
        }
      } catch {}
    } else if (query?.watchlist !== undefined) {
      const rawWatchlist = String(query.watchlist);
      const list = Array.from(
        new Set(
          rawWatchlist
            .split(',')
            .map((t) => t.trim().toUpperCase())
            .filter(Boolean)
        )
      );
      if (list.length === 0) {
        return {
          valid: false,
          status: 400,
          code: 'INVALID_INPUT',
          error: 'Validation error: "watchlist" must contain at least 1 valid ticker (max 20).',
          message: 'Validation error: "watchlist" must contain at least 1 valid ticker (max 20).',
          field: 'watchlist',
          charged: false
        };
      }
      if (list.length > 20) {
        return {
          valid: false,
          status: 400,
          code: 'INVALID_INPUT',
          error: 'Validation error: "watchlist" supports at most 20 tickers per request.',
          message: 'Validation error: "watchlist" supports at most 20 tickers per request.',
          field: 'watchlist',
          charged: false
        };
      }
      for (const sym of list) {
        if (!isValidSymbolFormat(sym)) {
          return {
            valid: false,
            status: 400,
            code: 'INVALID_INPUT',
            error: `Invalid ticker format in watchlist: "${sym}".`,
            message: `Invalid ticker format in watchlist: "${sym}".`,
            field: 'watchlist',
            charged: false
          };
        }
      }
      try {
        const checks = await Promise.all(list.map((sym) => lookupTickerCik(sym)));
        const secReachable = checks.some((c) => c.secReachable);
        const foundCount = checks.filter((c) => Boolean(c.cik)).length;
        if (foundCount === 0 && secReachable) {
          return {
            valid: false,
            status: 404,
            code: 'UNKNOWN_TICKER',
            error: 'unknown_ticker',
            message: `None of the requested watchlist tickers (${list.join(', ')}) were found in U.S. SEC EDGAR directory.`,
            customJson: {
              error: 'unknown_ticker',
              message: `None of the requested watchlist tickers (${list.join(', ')}) were found in U.S. SEC EDGAR directory.`,
              charged: false
            },
            charged: false
          } as any;
        }
      } catch {}
    }

    return { valid: true };
  }

  // 13. data_insider (GET /api/v1/data/insider)
  if (endpointId === 'data_insider') {
    if (normMethod !== 'GET') {
      return {
        valid: false,
        status: 405,
        code: 'METHOD_NOT_ALLOWED',
        error: 'Method Not Allowed. data_insider requires GET.',
        message: 'Method Not Allowed. data_insider requires GET.',
        allowHeader: 'GET',
        charged: false
      };
    }

    const rawTicker = query?.ticker || query?.symbol;
    const tickerStr = rawTicker !== undefined ? String(rawTicker).trim() : '';

    if (!tickerStr) {
      return {
        valid: false,
        status: 400,
        code: 'INVALID_INPUT',
        error: 'Query parameter "ticker" is required (e.g. ?ticker=NVDA).',
        message: 'Query parameter "ticker" is required (e.g. ?ticker=NVDA).',
        field: 'ticker',
        example: {
          method: 'GET',
          url: 'https://stockbloc.ai.studio/api/v1/data/insider?ticker=NVDA'
        },
        charged: false
      };
    }

    if (!isValidSymbolFormat(tickerStr)) {
      return {
        valid: false,
        status: 400,
        code: 'INVALID_INPUT',
        error: `Invalid ticker format: "${tickerStr}".`,
        message: `Invalid ticker format: "${tickerStr}".`,
        field: 'ticker',
        charged: false
      };
    }

    // Upstream Form 4 availability gate: return free 503 BEFORE issuing HTTP 402
    if (isTrackedSourceKnownUnavailable('form4_insider')) {
      return {
        valid: false,
        status: 503,
        code: 'UPSTREAM_UNAVAILABLE',
        error: 'sec_edgar_unavailable',
        message: getTrackedSourceError('form4_insider') || 'SEC EDGAR Form 4 insider trading feed is temporarily unavailable.',
        customJson: {
          status: 'error',
          code: 'UPSTREAM_UNAVAILABLE',
          error: 'sec_edgar_unavailable',
          message: getTrackedSourceError('form4_insider') || 'SEC EDGAR Form 4 insider trading feed is temporarily unavailable.',
          retryable: true,
          charged: false
        },
        charged: false
      };
    }

    if (pre402Probe) {
      try {
        const { cik, secReachable } = await lookupTickerCik(tickerStr);
        if (!cik && !secReachable) {
          return {
            valid: false,
            status: 503,
            code: 'UPSTREAM_UNAVAILABLE',
            error: 'sec_edgar_unavailable',
            message: 'SEC EDGAR Form 4 insider trading feed is temporarily unavailable.',
            customJson: {
              status: 'error',
              code: 'UPSTREAM_UNAVAILABLE',
              error: 'sec_edgar_unavailable',
              message: 'SEC EDGAR Form 4 insider trading feed is temporarily unavailable.',
              retryable: true,
              charged: false
            },
            charged: false
          };
        }
        if (!cik && secReachable) {
          return {
            valid: false,
            status: 404,
            code: 'UNKNOWN_TICKER',
            error: 'unknown_ticker',
            message: `Ticker "${tickerStr.toUpperCase()}" was not found in U.S. SEC EDGAR directory.`,
            customJson: {
              error: 'unknown_ticker',
              message: `Ticker "${tickerStr.toUpperCase()}" was not found in U.S. SEC EDGAR directory.`,
              charged: false
            },
            charged: false
          } as any;
        }
      } catch {}
      return { valid: true };
    }

    if (query?.since !== undefined && String(query.since).trim().length > 0) {
      const sinceRaw = String(query.since).trim();
      const parsed = Date.parse(sinceRaw);
      if (!/^\d{4}-\d{2}-\d{2}/.test(sinceRaw) || Number.isNaN(parsed)) {
        return {
          valid: false,
          status: 400,
          code: 'INVALID_INPUT',
          error: 'Invalid "since" timestamp. Provide a valid ISO-8601 timestamp (e.g. 2026-09-01T00:00:00Z).',
          message: 'Invalid "since" timestamp. Provide a valid ISO-8601 timestamp (e.g. 2026-09-01T00:00:00Z).',
          field: 'since',
          charged: false
        };
      }
    }

    if (query?.limit !== undefined && String(query.limit).trim().length > 0) {
      const limStr = String(query.limit).trim();
      if (!/^\d+$/.test(limStr)) {
        return {
          valid: false,
          status: 400,
          code: 'INVALID_INPUT',
          error: 'Validation error: "limit" must be an integer between 1 and 50.',
          message: 'Validation error: "limit" must be an integer between 1 and 50.',
          field: 'limit',
          charged: false
        };
      }
      const lim = parseInt(limStr, 10);
      if (lim < 1 || lim > 50) {
        return {
          valid: false,
          status: 400,
          code: 'INVALID_INPUT',
          error: 'Validation error: "limit" must be an integer between 1 and 50.',
          message: 'Validation error: "limit" must be an integer between 1 and 50.',
          field: 'limit',
          charged: false
        };
      }
    }

    try {
      const { cik, secReachable } = await lookupTickerCik(tickerStr);
      if (!cik && !secReachable) {
        return {
          valid: false,
          status: 503,
          code: 'UPSTREAM_UNAVAILABLE',
          error: 'sec_edgar_unavailable',
          message: 'SEC EDGAR Form 4 insider trading feed is temporarily unavailable.',
          customJson: {
            status: 'error',
            code: 'UPSTREAM_UNAVAILABLE',
            error: 'sec_edgar_unavailable',
            message: 'SEC EDGAR Form 4 insider trading feed is temporarily unavailable.',
            retryable: true,
            charged: false
          },
          charged: false
        };
      }
      if (!cik && secReachable) {
        return {
          valid: false,
          status: 404,
          code: 'UNKNOWN_TICKER',
          error: 'unknown_ticker',
          message: `Ticker "${tickerStr.toUpperCase()}" was not found in U.S. SEC EDGAR directory.`,
          customJson: {
            error: 'unknown_ticker',
            message: `Ticker "${tickerStr.toUpperCase()}" was not found in U.S. SEC EDGAR directory.`,
            charged: false
          },
          charged: false
        } as any;
      }
    } catch {}

    return { valid: true };
  }

  // 14. data_congress (GET /api/v1/data/congress)
  if (endpointId === 'data_congress') {
    if (normMethod !== 'GET') {
      return {
        valid: false,
        status: 405,
        code: 'METHOD_NOT_ALLOWED',
        error: 'Method Not Allowed. data_congress requires GET.',
        message: 'Method Not Allowed. data_congress requires GET.',
        allowHeader: 'GET',
        charged: false
      };
    }

    const rawTicker = query?.ticker || query?.symbol;
    const tickerStr = rawTicker !== undefined ? String(rawTicker).trim() : '';
    const personStr = query?.person !== undefined ? String(query.person).trim() : '';

    if (!tickerStr && !personStr) {
      return {
        valid: false,
        status: 400,
        code: 'INVALID_INPUT',
        error: 'Provide at least one query parameter: "ticker" (e.g. ?ticker=NVDA) or "person" (e.g. ?person=Pelosi).',
        message: 'Provide at least one query parameter: "ticker" (e.g. ?ticker=NVDA) or "person" (e.g. ?person=Pelosi).',
        field: 'ticker',
        example: {
          method: 'GET',
          url: 'https://stockbloc.ai.studio/api/v1/data/congress?ticker=NVDA'
        },
        charged: false
      };
    }

    if (tickerStr && !isValidSymbolFormat(tickerStr)) {
      return {
        valid: false,
        status: 400,
        code: 'INVALID_INPUT',
        error: `Invalid ticker format: "${tickerStr}".`,
        message: `Invalid ticker format: "${tickerStr}".`,
        field: 'ticker',
        charged: false
      };
    }

    // Upstream Congress availability gate: return free 503 BEFORE issuing HTTP 402 when both chambers are down
    if (
      isTrackedSourceKnownUnavailable('house_disclosures') &&
      isTrackedSourceKnownUnavailable('senate_disclosures')
    ) {
      return {
        valid: false,
        status: 503,
        code: 'UPSTREAM_UNAVAILABLE',
        error: 'congress_feeds_unavailable',
        message: 'Both U.S. House Clerk and Senate eFD disclosure feeds are temporarily unavailable.',
        customJson: {
          status: 'error',
          code: 'UPSTREAM_UNAVAILABLE',
          error: 'congress_feeds_unavailable',
          message: 'Both U.S. House Clerk and Senate eFD disclosure feeds are temporarily unavailable.',
          chamberStatus: {
            house: 'unavailable',
            senate: 'unavailable'
          },
          retryable: true,
          charged: false
        },
        charged: false
      };
    }

    if (pre402Probe) {
      return { valid: true };
    }

    if (query?.since !== undefined && String(query.since).trim().length > 0) {
      const sinceRaw = String(query.since).trim();
      const parsed = Date.parse(sinceRaw);
      if (!/^\d{4}-\d{2}-\d{2}/.test(sinceRaw) || Number.isNaN(parsed)) {
        return {
          valid: false,
          status: 400,
          code: 'INVALID_INPUT',
          error: 'Invalid "since" timestamp. Provide a valid ISO-8601 timestamp (e.g. 2026-01-01T00:00:00Z).',
          message: 'Invalid "since" timestamp. Provide a valid ISO-8601 timestamp (e.g. 2026-01-01T00:00:00Z).',
          field: 'since',
          charged: false
        };
      }
    }

    if (query?.limit !== undefined && String(query.limit).trim().length > 0) {
      const limStr = String(query.limit).trim();
      if (!/^\d+$/.test(limStr)) {
        return {
          valid: false,
          status: 400,
          code: 'INVALID_INPUT',
          error: 'Validation error: "limit" must be an integer between 1 and 50.',
          message: 'Validation error: "limit" must be an integer between 1 and 50.',
          field: 'limit',
          charged: false
        };
      }
      const lim = parseInt(limStr, 10);
      if (lim < 1 || lim > 50) {
        return {
          valid: false,
          status: 400,
          code: 'INVALID_INPUT',
          error: 'Validation error: "limit" must be an integer between 1 and 50.',
          message: 'Validation error: "limit" must be an integer between 1 and 50.',
          field: 'limit',
          charged: false
        };
      }
    }

    return { valid: true };
  }

  // 15. verdict (GET /api/v1/intelligence/verdict)
  if (endpointId === 'verdict') {
    if (normMethod !== 'GET') {
      return {
        valid: false,
        status: 405,
        code: 'METHOD_NOT_ALLOWED',
        error: 'Method Not Allowed. verdict requires GET.',
        message: 'Method Not Allowed. verdict requires GET.',
        allowHeader: 'GET',
        charged: false
      };
    }

    const rawTicker = query?.ticker !== undefined ? String(query.ticker).trim() : (query?.symbol !== undefined ? String(query.symbol).trim() : '');
    const rawAsset = query?.asset !== undefined ? String(query.asset).trim() : '';

    if (!rawTicker && !rawAsset) {
      return {
        valid: false,
        status: 400,
        code: 'INVALID_INPUT',
        error: 'Provide query parameter "ticker" (e.g. ?ticker=NVDA or ?ticker=NVDAX) or "asset" (e.g. ?asset=BTC).',
        message: 'Provide query parameter "ticker" (e.g. ?ticker=NVDA or ?ticker=NVDAX) or "asset" (e.g. ?asset=BTC).',
        field: 'ticker',
        example: {
          method: 'GET',
          url: 'https://stockbloc.ai.studio/api/v1/intelligence/verdict?ticker=NVDA'
        },
        charged: false
      };
    }

    const candidate = rawTicker || rawAsset;
    if (!isValidSymbolFormat(candidate)) {
      return {
        valid: false,
        status: 400,
        code: 'INVALID_INPUT',
        error: `Invalid symbol format: "${candidate}".`,
        message: `Invalid symbol format: "${candidate}".`,
        field: rawTicker ? 'ticker' : 'asset',
        charged: false
      };
    }

    const target = await resolveVerdictTarget({
      ticker: rawTicker || undefined,
      asset: rawAsset || undefined
    });
    if (target.ok === false) {
      const failed = target as Extract<typeof target, { ok: false }>;
      return {
        valid: false,
        status: failed.status,
        code: failed.error.toUpperCase(),
        error: failed.error,
        message: failed.message,
        customJson: {
          error: failed.error,
          message: failed.message,
          ...(failed.supportedCryptoAssets ? { supportedCryptoAssets: failed.supportedCryptoAssets } : {}),
          ...(failed.supportedTokenizedStocks ? { supportedTokenizedStocks: failed.supportedTokenizedStocks } : {}),
          charged: false
        },
        charged: false
      };
    }

    return { valid: true };
  }

  // 16. filing_ping (GET /api/v1/intelligence/filing-ping)
  if (endpointId === 'filing_ping') {
    if (normMethod !== 'GET') {
      return {
        valid: false,
        status: 405,
        code: 'METHOD_NOT_ALLOWED',
        error: 'Method Not Allowed. filing_ping requires GET.',
        message: 'Method Not Allowed. filing_ping requires GET.',
        allowHeader: 'GET',
        charged: false
      };
    }

    if (query?.since !== undefined && String(query.since).trim().length > 0) {
      const rawSince = String(query.since).trim();
      const parsed = Date.parse(rawSince);
      if (!/^\d{4}-\d{2}-\d{2}/.test(rawSince) || Number.isNaN(parsed)) {
        return {
          valid: false,
          status: 400,
          code: 'INVALID_INPUT',
          error: 'Invalid "since" timestamp. Provide a valid ISO-8601 timestamp (e.g. 2026-11-17T00:00:00Z).',
          message: 'Invalid "since" timestamp. Provide a valid ISO-8601 timestamp (e.g. 2026-11-17T00:00:00Z).',
          field: 'since',
          charged: false
        };
      }
    }

    const rawTicker = query?.ticker ?? query?.symbol;
    const tickerStr = rawTicker !== undefined ? String(rawTicker).trim() : '';

    if (!tickerStr) {
      return {
        valid: false,
        status: 400,
        code: 'INVALID_INPUT',
        error: 'Query parameter "ticker" is required (e.g. ?ticker=NVDA).',
        message: 'Query parameter "ticker" is required (e.g. ?ticker=NVDA).',
        field: 'ticker',
        example: {
          method: 'GET',
          url: 'https://stockbloc.ai.studio/api/v1/intelligence/filing-ping?ticker=NVDA'
        },
        charged: false
      };
    }

    if (!isValidSymbolFormat(tickerStr)) {
      return {
        valid: false,
        status: 400,
        code: 'INVALID_INPUT',
        error: `Invalid ticker format: "${tickerStr}".`,
        message: `Invalid ticker format: "${tickerStr}".`,
        field: 'ticker',
        charged: false
      };
    }

    try {
      const { cik, secReachable } = await lookupTickerCik(tickerStr);
      if (!cik && secReachable) {
        return {
          valid: false,
          status: 404,
          code: 'UNKNOWN_TICKER',
          error: 'unknown_ticker',
          message: `Ticker "${tickerStr.toUpperCase()}" was not found in U.S. SEC EDGAR directory.`,
          customJson: {
            error: 'unknown_ticker',
            message: `Ticker "${tickerStr.toUpperCase()}" was not found in U.S. SEC EDGAR directory.`,
            charged: false
          },
          charged: false
        };
      }
    } catch {}

    return { valid: true };
  }

  // 17. quote_fresh (GET /api/v1/market/quote-fresh)
  if (endpointId === 'quote_fresh') {
    if (normMethod !== 'GET') {
      return {
        valid: false,
        status: 405,
        code: 'METHOD_NOT_ALLOWED',
        error: 'Method Not Allowed. quote_fresh requires GET.',
        message: 'Method Not Allowed. quote_fresh requires GET.',
        allowHeader: 'GET',
        charged: false
      };
    }

    const rawTicker = query?.ticker ?? query?.symbol ?? query?.asset;
    const tickerStr = rawTicker !== undefined ? String(rawTicker).trim() : '';

    if (!tickerStr) {
      return {
        valid: false,
        status: 400,
        code: 'INVALID_INPUT',
        error: 'Query parameter "ticker" is required (e.g. ?ticker=NVDA).',
        message: 'Query parameter "ticker" is required (e.g. ?ticker=NVDA).',
        field: 'ticker',
        example: {
          method: 'GET',
          url: 'https://stockbloc.ai.studio/api/v1/market/quote-fresh?ticker=NVDA'
        },
        charged: false
      };
    }

    if (!isValidSymbolFormat(tickerStr)) {
      return {
        valid: false,
        status: 400,
        code: 'INVALID_INPUT',
        error: `Invalid ticker format: "${tickerStr}".`,
        message: `Invalid ticker format: "${tickerStr}".`,
        field: 'ticker',
        charged: false
      };
    }

    // Allow supported crypto assets and tokenized stock wrappers directly; otherwise check SEC directory
    const isCrypto = Boolean(matchSupportedCrypto(tickerStr));
    const tokenized = matchSupportedTokenizedStock(tickerStr);
    if (!isCrypto) {
      const lookupSym = tokenized ? tokenized.underlyingTicker : tickerStr;
      try {
        const { cik, secReachable } = await lookupTickerCik(lookupSym);
        if (!cik && secReachable) {
          return {
            valid: false,
            status: 404,
            code: 'UNKNOWN_TICKER',
            error: 'unknown_ticker',
            message: `Ticker "${tickerStr.toUpperCase()}" was not found in U.S. SEC EDGAR directory.`,
            customJson: {
              error: 'unknown_ticker',
              message: `Ticker "${tickerStr.toUpperCase()}" was not found in U.S. SEC EDGAR directory.`,
              supportedCryptoAssets: listSupportedCryptoSymbols(),
              supportedTokenizedStocks: listSupportedTokenizedSymbols(),
              charged: false
            },
            charged: false
          };
        }
      } catch {}
    }

    return { valid: true };
  }

  // 18. watch (POST /api/v1/intelligence/watch)
  if (endpointId === 'watch') {
    if (normMethod !== 'POST') {
      return {
        valid: false,
        status: 405,
        code: 'METHOD_NOT_ALLOWED',
        error: 'Method Not Allowed. watch requires POST.',
        message: 'Method Not Allowed. watch requires POST.',
        allowHeader: 'POST',
        charged: false
      };
    }

    const { tickers, events, webhookUrl } = body || {};
    const hasTickers = tickers !== undefined;
    const hasEvents = events !== undefined;
    const hasWebhook = webhookUrl !== undefined && webhookUrl !== null && String(webhookUrl).trim() !== '';

    if (hasEvents) {
      const evCheck = normalizeWatchEvents(events);
      if (!evCheck.valid) {
        return {
          valid: false,
          status: 400,
          code: 'INVALID_INPUT',
          error: evCheck.error || 'Invalid watch events.',
          message: evCheck.error || 'Invalid watch events.',
          field: 'events',
          customJson: {
            error: 'invalid_events',
            message: evCheck.error,
            allowedEvents: [...WATCH_ALLOWED_EVENTS],
            charged: false
          },
          charged: false
        };
      }
    }

    if (hasWebhook) {
      const whCheck = validateWebhookUrl(webhookUrl);
      if (!whCheck.valid) {
        return {
          valid: false,
          status: 400,
          code: 'INVALID_INPUT',
          error: whCheck.error || 'Invalid webhookUrl.',
          message: whCheck.error || 'Invalid webhookUrl.',
          field: 'webhookUrl',
          customJson: {
            error: 'invalid_webhook_url',
            message: whCheck.error,
            charged: false
          },
          charged: false
        };
      }
    }

    if (!hasTickers) {
      if (pre402Probe) {
        return { valid: true };
      }
      return {
        valid: false,
        status: 400,
        code: 'INVALID_INPUT',
        error: `Field "tickers" is required (array of 1 to ${WATCH_MAX_TICKERS} US tickers).`,
        message: `Field "tickers" is required (array of 1 to ${WATCH_MAX_TICKERS} US tickers).`,
        field: 'tickers',
        example: {
          method: 'POST',
          url: 'https://stockbloc.ai.studio/api/v1/intelligence/watch',
          body: { tickers: ['NVDA', 'AAPL'], events: ['8k', 'form4', '13f', 'congress'] }
        },
        charged: false
      };
    }

    if (!Array.isArray(tickers) || tickers.length === 0 || tickers.length > WATCH_MAX_TICKERS) {
      return {
        valid: false,
        status: 400,
        code: 'INVALID_INPUT',
        error: `Field "tickers" must be an array containing 1 to ${WATCH_MAX_TICKERS} US tickers.`,
        message: `Field "tickers" must be an array containing 1 to ${WATCH_MAX_TICKERS} US tickers.`,
        field: 'tickers',
        charged: false
      };
    }

    const cleaned = Array.from(new Set(tickers.map((t: any) => String(t || '').trim().toUpperCase()).filter(Boolean)));
    if (cleaned.length === 0 || cleaned.length > WATCH_MAX_TICKERS) {
      return {
        valid: false,
        status: 400,
        code: 'INVALID_INPUT',
        error: `Field "tickers" must contain 1 to ${WATCH_MAX_TICKERS} non-empty US tickers.`,
        message: `Field "tickers" must contain 1 to ${WATCH_MAX_TICKERS} non-empty US tickers.`,
        field: 'tickers',
        charged: false
      };
    }

    for (const sym of cleaned) {
      if (!isValidSymbolFormat(sym)) {
        return {
          valid: false,
          status: 400,
          code: 'INVALID_INPUT',
          error: `Invalid ticker format in "tickers": "${sym}".`,
          message: `Invalid ticker format in "tickers": "${sym}".`,
          field: 'tickers',
          charged: false
        };
      }
    }

    try {
      const checks = await Promise.all(cleaned.map((sym) => lookupTickerCik(sym)));
      const secReachable = checks.some((c) => c.secReachable);
      const unknown = cleaned.filter((_, idx) => !checks[idx].cik);
      if (secReachable && unknown.length > 0) {
        return {
          valid: false,
          status: 404,
          code: 'UNKNOWN_TICKER',
          error: 'unknown_ticker',
          message: `Ticker(s) not found in U.S. SEC EDGAR directory: ${unknown.join(', ')}.`,
          customJson: {
            error: 'unknown_ticker',
            unknownTickers: unknown,
            message: `Ticker(s) not found in U.S. SEC EDGAR directory: ${unknown.join(', ')}.`,
            charged: false
          },
          charged: false
        };
      }
    } catch {}

    return { valid: true };
  }

  // 19. receipts_attest (POST /api/v1/receipts/attest)
  if (endpointId === 'receipts_attest') {
    if (normMethod !== 'POST') {
      return {
        valid: false,
        status: 405,
        code: 'METHOD_NOT_ALLOWED',
        error: 'Method Not Allowed. receipts_attest requires POST.',
        message: 'Method Not Allowed. receipts_attest requires POST.',
        allowHeader: 'POST',
        charged: false
      };
    }

    const { receipt, receiptId, payloadHash } = body || {};
    const hasReceipt = receipt !== undefined && receipt !== null;
    const hasReceiptId = receiptId !== undefined && receiptId !== null && String(receiptId).trim() !== '';
    const hasPayloadHash = payloadHash !== undefined && payloadHash !== null && String(payloadHash).trim() !== '';

    if (hasReceipt && (typeof receipt !== 'object' || Array.isArray(receipt))) {
      return {
        valid: false,
        status: 400,
        code: 'INVALID_INPUT',
        error: 'Field "receipt" must be a JSON object.',
        message: 'Field "receipt" must be a JSON object.',
        field: 'receipt',
        charged: false
      };
    }

    if (hasPayloadHash && !/^[a-fA-F0-9]{64}$/.test(String(payloadHash).trim())) {
      return {
        valid: false,
        status: 400,
        code: 'INVALID_INPUT',
        error: 'Field "payloadHash" must be a valid 64-character SHA-256 hex digest.',
        message: 'Field "payloadHash" must be a valid 64-character SHA-256 hex digest.',
        field: 'payloadHash',
        charged: false
      };
    }

    if (!hasReceipt && !hasReceiptId && !hasPayloadHash) {
      if (pre402Probe) {
        return { valid: true };
      }
      return {
        valid: false,
        status: 400,
        code: 'INVALID_INPUT',
        error: 'Provide at least one of: "receipt", "receiptId", or "payloadHash".',
        message: 'Provide at least one of: "receipt", "receiptId", or "payloadHash".',
        field: 'receiptId',
        example: {
          method: 'POST',
          url: 'https://stockbloc.ai.studio/api/v1/receipts/attest',
          body: { receiptId: 'rcpt_sample' }
        },
        charged: false
      };
    }

    return { valid: true };
  }

  return { valid: true };
}

/**
 * Validates the optional 'limit' query parameter for SEC 13F intelligence (GET /api/data/sec, /api/v1/data/sec).
 * Valid limits are integers between 1 and 50 inclusive.
 * Rejects bad values with 400 (to be evaluated AFTER payment verification).
 */
export function validateSecLimit(limitParam: any): { valid: boolean; limit?: number; error?: string } {
  if (limitParam === undefined || limitParam === null || limitParam === '') {
    return { valid: true };
  }
  const str = String(limitParam).trim();
  if (!/^-?\d+$/.test(str)) {
    return { valid: false, error: 'Query parameter "limit" must be an integer between 1 and 50.' };
  }
  const parsed = parseInt(str, 10);
  if (parsed < 1 || parsed > 50) {
    return { valid: false, error: 'Query parameter "limit" must be an integer between 1 and 50.' };
  }
  return { valid: true, limit: parsed };
}
