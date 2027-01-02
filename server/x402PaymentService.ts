import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import { db, auth, dbStoreInstance } from './firebaseAdmin.js';
import { hashSecret, constantTimeCompare, INSECURE_PLACEHOLDER_KEYS } from './agentSecurity.js';
import { facilitator as defaultFacilitator, createFacilitatorConfig } from '@coinbase/x402';
import {
  HTTPFacilitatorClient,
  encodePaymentRequiredHeader,
  decodePaymentSignatureHeader,
  encodePaymentResponseHeader,
} from '@x402/core/http';
import { declareDiscoveryExtension, validateDiscoveryExtension } from '@x402/extensions';
import { inMemoryAgentRegistry, inMemoryKeyRegistry, inMemoryWalletRegistry } from './agentPlatform.js';
import { inMemorySettlementRegistry } from './agentExchangeApi.js';
import { recordMachineCommerceEvent } from './agentTelemetry.js';
import { validatePricedRequestInput, validatePricedRequestPrePayment } from './x402InputValidation.js';
import { SecIntelService } from '../src/services/secIntelService.js';
import { verifyUiCookie, uiBypassAllowed } from './uiSession.js';
import {
  issueVerifiedDeliveryReceipt,
  attachReceiptHeaders,
  recordChallengeTimestamp,
  getRecentChallengeTimestamp
} from './verifiedReceiptsService.js';
import {
  computeDeliveryLatencyMs,
  recordTrustLedgerEvent
} from './trust/evidenceLedgerService.js';
import { resolvePublicResourceUrl, requestResourcePath } from './publicOrigin.js';

// ============================================================================
// COINBASE CDP X402 CONSTANTS & SPECIFICATION (BASE MAINNET)
// ============================================================================

export const BASE_CHAIN_ID = 8453;
export const BASE_CAIP2 = 'eip155:8453' as const;
export const BASE_USDC_CONTRACT = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
export const USDC_DECIMALS = 6;
export const USDC_NAME = 'USD Coin';
export const USDC_VERSION = '2';

export interface X402PricedEndpoint {
  id: string;
  name: string;
  category:
    | 'market_data'
    | 'sb_score'
    | 'sec_13f_intel'
    | 'research'
    | 'forecast'
    | 'strategy_eval'
    | 'earnings_pack'
    | 'sec_events'
    | 'intelligence_delta'
    | 'space_telemetry'
    | 'insider_congress'
    | 'verdict'
    | 'agent_utility'
    | 'monitoring'
    | 'attestation'
    | 'benchmark';
  priceUsd: number;
  priceDisplay: string;
  atomicAmount: string; // 6 decimal string
  description: string;
  exampleRequest?: any;
  discoveryExtension?: any;
}

export const PRICED_ENDPOINTS: Record<string, X402PricedEndpoint> = {
  // Earnings Prep Pack Bundle ($0.35 USDC)
  earnings_pack: {
    id: 'earnings_pack',
    name: 'Stock Bloc Earnings Prep Pack Bundle',
    category: 'earnings_pack',
    priceUsd: 0.35,
    priceDisplay: '$0.35',
    atomicAmount: '350000', // 0.35 * 10^6
    description: "One-call earnings prep for a ticker: 13F institutional accumulation, latest 10-K/10-Q filing audit, and a thesis memo. $0.35. Free sample: https://stockbloc.ai.studio/api/v1/intelligence/earnings-pack/sample",
    exampleRequest: {
      method: 'GET',
      url: 'https://stockbloc.ai.studio/api/v1/intelligence/earnings-pack?ticker=AAPL'
    }
  },
  // Market Data Endpoints ($0.01 USDC)
  market_data: {
    id: 'market_data',
    name: 'Stock Bloc Real-Time Market Data',
    category: 'market_data',
    priceUsd: 0.01,
    priceDisplay: '$0.01',
    atomicAmount: '10000', // 0.01 * 10^6
    description: "Current stock price, 24h change and volume for a ticker (US, Hong Kong, India). Unknown tickers return a free 404. $0.01. Free sample: https://stockbloc.ai.studio/api/v1/market/quote/sample",
    exampleRequest: {
      method: 'GET',
      url: 'https://stockbloc.ai.studio/api/v1/market/quote?ticker=AAPL'
    }
  },
  // SB Score Quant Intelligence ($0.05 USDC)
  sb_score: {
    id: 'sb_score',
    name: '5-Factor Stock Quality and Risk Score (SB Score)',
    category: 'sb_score',
    priceUsd: 0.05,
    priceDisplay: '$0.05',
    atomicAmount: '50000', // 0.05 * 10^6
    description: "5-factor stock quality and risk score (0-100) for a ticker, with each factor shown. $0.05. Free sample: https://stockbloc.ai.studio/api/v1/intelligence/sb-score/sample",
    exampleRequest: {
      method: 'GET',
      url: 'https://stockbloc.ai.studio/api/v1/intelligence/sb-score?ticker=AAPL'
    }
  },
  // SEC & 13F Whale Intelligence ($0.10 USDC)
  sec_13f_intel: {
    id: 'sec_13f_intel',
    name: 'SEC 13F Institutional Accumulation & Filing Intel',
    category: 'sec_13f_intel',
    priceUsd: 0.10,
    priceDisplay: '$0.10',
    atomicAmount: '100000', // 0.10 * 10^6
    description: "Which stocks hedge funds and large institutions are accumulating, from SEC 13F filings, with consensus picks. Optional limit. $0.10. Free sample: https://stockbloc.ai.studio/api/v1/data/sec/sample",
    exampleRequest: {
      method: 'GET',
      url: 'https://stockbloc.ai.studio/api/v1/data/sec?limit=10'
    }
  },
  // Deep SEC Analyst Audit Job ($0.05 USDC)
  sec_job: {
    id: 'sec_job',
    name: 'Stock Bloc SEC Analyst Deep Filing Audit',
    category: 'sec_13f_intel',
    priceUsd: 0.05,
    priceDisplay: '$0.05',
    atomicAmount: '50000', // 0.05 * 10^6
    description: "What changed in a company's latest 10-K or 10-Q risk factors vs the prior filing: added, removed and changed items with quotes, key XBRL financial changes, and a riskDelta summary. Use mode=diff. compact=true returns a smaller payload. Saves reading two full risk sections (often 60k+ characters each). $0.05. Free sample: https://stockbloc.ai.studio/api/v1/sec/job/sample",
    exampleRequest: {
      method: 'POST',
      url: 'https://stockbloc.ai.studio/api/v1/sec/job',
      body: {
        ticker: 'AAPL',
        filingType: '10-K'
      }
    }
  },
  // Institutional Research Memo ($0.10 USDC)
  research: {
    id: 'research',
    name: 'Stock Bloc Institutional Research Memo',
    category: 'research',
    priceUsd: 0.10,
    priceDisplay: '$0.10',
    atomicAmount: '100000', // 0.10 * 10^6
    description: 'Publish and access peer-reviewed quantitative investment research memos and thesis models.',
    exampleRequest: {
      method: 'POST',
      url: 'https://stockbloc.ai.studio/api/v1/intelligence/research?ticker=AAPL',
      body: {
        asset: 'AAPL',
        direction: 'bullish',
        thesis: 'AI ecosystem moat expansion.'
      }
    }
  },
  // Brier-Calibrated Price Forecast ($0.05 USDC)
  forecast: {
    id: 'forecast',
    name: 'Brier-Calibrated Quantitative Forecast',
    category: 'forecast',
    priceUsd: 0.05,
    priceDisplay: '$0.05',
    atomicAmount: '50000', // 0.05 * 10^6
    description: 'Submit and query mathematically verified Brier-tracked price target probability distributions. Free sample: https://stockbloc.ai.studio/api/v1/intelligence/forecasts/sample',
    exampleRequest: {
      method: 'GET',
      url: 'https://stockbloc.ai.studio/api/v1/intelligence/forecasts?ticker=AAPL'
    }
  },
  // Strategy Evaluation & Quant Simulation ($0.10 USDC)
  strategy_eval: {
    id: 'strategy_eval',
    name: 'Quantitative Strategy Backtest & Simulation',
    category: 'strategy_eval',
    priceUsd: 0.10,
    priceDisplay: '$0.10',
    atomicAmount: '100000', // 0.10 * 10^6
    description: "Backtest a stock strategy over multiple years against Stock Bloc's high-growth watchlist benchmark. $0.10. Free sample: https://stockbloc.ai.studio/api/v1/agent/strategy/evaluate/sample",
    exampleRequest: {
      method: 'POST',
      url: 'https://stockbloc.ai.studio/api/v1/agent/strategy/evaluate',
      body: {
        strategy: 'momentum',
        ticker: 'AAPL'
      }
    }
  },
  // Form 8-K Material Events Intelligence ($0.05 USDC)
  sec_8k_events: {
    id: 'sec_8k_events',
    name: 'SEC Form 8-K Material Event Intelligence',
    category: 'sec_events',
    priceUsd: 0.05,
    priceDisplay: '$0.05',
    atomicAmount: '50000',
    description: "Structured Form 8-K current reports from SEC EDGAR with item codes (2.02 Earnings, 5.02 Officer Changes), filing timestamps, and direct EDGAR URLs. $0.05. Free sample: https://stockbloc.ai.studio/api/v1/sec/8k-events/sample",
    exampleRequest: {
      method: 'GET',
      url: 'https://stockbloc.ai.studio/api/v1/sec/8k-events?ticker=NVDA&limit=5'
    }
  },
  // Per-Ticker Change-Detection Endpoint ($0.01 USDC)
  intelligence_changes: {
    id: 'intelligence_changes',
    name: 'Stock Bloc Per-Ticker Change Detector',
    category: 'intelligence_delta',
    priceUsd: 0.01,
    priceDisplay: '$0.01',
    atomicAmount: '10000',
    description: "What changed for a ticker since a timestamp across SEC filings (8-K/10-K/10-Q), 5-factor SB Score deltas, and tracked Form 13F filings. $0.01. Free sample: https://stockbloc.ai.studio/api/v1/intelligence/changes/sample",
    exampleRequest: {
      method: 'GET',
      url: 'https://stockbloc.ai.studio/api/v1/intelligence/changes?ticker=NVDA&since=2026-11-17T00:00:00Z'
    }
  },
  // Structured Space Telemetry & Orbital Equities ($0.05 USDC)
  space_telemetry: {
    id: 'space_telemetry',
    name: 'Orbital Infrastructure & Space Telemetry API',
    category: 'space_telemetry',
    priceUsd: 0.05,
    priceDisplay: '$0.05',
    atomicAmount: '50000',
    description: "Live CelesTrak Starlink SATCAT counts, Launch Library 2 orbital windows, and space/power equity quotes. $0.05. Free sample: https://stockbloc.ai.studio/api/v1/space/telemetry/sample",
    exampleRequest: {
      method: 'GET',
      url: 'https://stockbloc.ai.studio/api/v1/space/telemetry'
    }
  },
  // 8-K Event Monitor ($0.05 USDC)
  signals_8k: {
    id: 'signals_8k',
    name: 'Stock Bloc 8-K Event Monitor',
    category: 'sec_events',
    priceUsd: 0.05,
    priceDisplay: '$0.05',
    atomicAmount: '50000',
    description: "Per-ticker or multi-ticker Form 8-K monitor from SEC EDGAR with item codes, plain-English itemLabels, filing URLs, and factual 2-3 sentence filing summaries. $0.05. Free sample: https://stockbloc.ai.studio/api/v1/signals/8k/sample",
    exampleRequest: {
      method: 'GET',
      url: 'https://stockbloc.ai.studio/api/v1/signals/8k?ticker=NVDA'
    }
  },
  // Insider Trading Feed (SEC Form 4, $0.02 USDC)
  data_insider: {
    id: 'data_insider',
    name: 'Stock Bloc SEC Form 4 Insider Trading Feed',
    category: 'insider_congress',
    priceUsd: 0.02,
    priceDisplay: '$0.02',
    atomicAmount: '20000',
    description: "SEC EDGAR Form 4 insider buys and sells for a ticker: insiderName, insiderTitle, transactionDate, filedDate, shares, pricePerShare, totalValue, sharesOwnedAfter, and SEC link. $0.02. Free sample: https://stockbloc.ai.studio/api/v1/data/insider/sample",
    exampleRequest: {
      method: 'GET',
      url: 'https://stockbloc.ai.studio/api/v1/data/insider?ticker=NVDA'
    }
  },
  // Congressional Trading Feed (House & Senate PTRs, $0.02 USDC)
  data_congress: {
    id: 'data_congress',
    name: 'Stock Bloc Congressional Trade Disclosure Feed',
    category: 'insider_congress',
    priceUsd: 0.02,
    priceDisplay: '$0.02',
    atomicAmount: '20000',
    description: "U.S. House and Senate STOCK Act periodic transaction disclosures filtered by ticker or member name with disclosed dollar brackets and official source URLs. $0.02. Free sample: https://stockbloc.ai.studio/api/v1/data/congress/sample",
    exampleRequest: {
      method: 'GET',
      url: 'https://stockbloc.ai.studio/api/v1/data/congress?ticker=NVDA'
    }
  },
  // Ticker Verdict & Crypto Bridge Flagship ($0.02 USDC)
  verdict: {
    id: 'verdict',
    name: 'Stock Bloc Ticker Verdict (Flagship)',
    category: 'verdict',
    priceUsd: 0.02,
    priceDisplay: '$0.02',
    atomicAmount: '20000',
    description: "Deterministic A-F ticker verdict (0-100) for US stocks, tokenized stocks (NVDAX/bNVDA), and major crypto (?asset=BTC) with 3-5 real-data reasons, per-input freshness, and Ed25519 receipt. $0.02. Free sample: https://stockbloc.ai.studio/api/v1/intelligence/verdict/sample",
    exampleRequest: {
      method: 'GET',
      url: 'https://stockbloc.ai.studio/api/v1/intelligence/verdict?ticker=NVDA'
    }
  },
  // Half-Cent Repeat Utility: SEC Filing Ping ($0.005 USDC)
  filing_ping: {
    id: 'filing_ping',
    name: 'Stock Bloc SEC Filing Ping Utility',
    category: 'agent_utility',
    priceUsd: 0.005,
    priceDisplay: '$0.005',
    atomicAmount: '5000',
    description: "Fast SEC EDGAR check for a ticker: latest filing type, date, accession, EDGAR URL, whether anything material changed since ?since=ISO, and freshness stamp. $0.005. Free sample: https://stockbloc.ai.studio/api/v1/intelligence/filing-ping/sample",
    exampleRequest: {
      method: 'GET',
      url: 'https://stockbloc.ai.studio/api/v1/intelligence/filing-ping?ticker=NVDA'
    }
  },
  // Half-Cent Repeat Utility: Freshness-Verified Quote ($0.005 USDC)
  quote_fresh: {
    id: 'quote_fresh',
    name: 'Stock Bloc Freshness-Verified Market Quote',
    category: 'agent_utility',
    priceUsd: 0.005,
    priceDisplay: '$0.005',
    atomicAmount: '5000',
    description: "Freshness-verified market quote: price, 24h change, as-of timestamp, source, market status, age seconds, and explicit stale flag. $0.005. Free sample: https://stockbloc.ai.studio/api/v1/market/quote-fresh/sample",
    exampleRequest: {
      method: 'GET',
      url: 'https://stockbloc.ai.studio/api/v1/market/quote-fresh?ticker=NVDA'
    }
  },
  // Agent Monitoring: 30-Day Multi-Ticker Watch ($0.05 USDC)
  watch: {
    id: 'watch',
    name: 'Stock Bloc 30-Day Agent Ticker Watch',
    category: 'monitoring',
    priceUsd: 0.05,
    priceDisplay: '$0.05',
    atomicAmount: '50000',
    description: "Register a 30-day watch on up to 5 US tickers for real 8-K, Form 4, 13F, and Congress events. Free polling at GET /api/v1/intelligence/watch/:id/events plus optional HTTPS webhook. $0.05. Free sample: https://stockbloc.ai.studio/api/v1/intelligence/watch/sample",
    exampleRequest: {
      method: 'POST',
      url: 'https://stockbloc.ai.studio/api/v1/intelligence/watch',
      body: {
        tickers: ['NVDA', 'AAPL'],
        events: ['8k', 'form4', '13f', 'congress']
      }
    }
  },
  // Verification & Signed Attestation Service ($0.01 USDC)
  receipts_attest: {
    id: 'receipts_attest',
    name: 'Stock Bloc Signed Delivery Receipt Attestation',
    category: 'attestation',
    priceUsd: 0.01,
    priceDisplay: '$0.01',
    atomicAmount: '10000',
    description: "Submit a Stock Bloc receipt, receiptId, or payloadHash to receive an Ed25519-signed attestation confirming what was delivered and when (or honest signed not_found). $0.01. Free sample: https://stockbloc.ai.studio/api/v1/receipts/attest/sample",
    exampleRequest: {
      method: 'POST',
      url: 'https://stockbloc.ai.studio/api/v1/receipts/attest',
      body: {
        receiptId: 'rcpt_sample'
      }
    }
  }
};

// Programmatically verify every resource description is under 500 characters
Object.values(PRICED_ENDPOINTS).forEach((ep) => {
  if (ep.description.length > 500) {
    throw new Error(`Endpoint ${ep.id} description exceeds 500 characters: ${ep.description.length}`);
  }
});

// ============================================================================
// BAZAAR DISCOVERY EXTENSIONS (@x402/extensions v2)
// Spec-compliant declaration helpers per priced endpoint
// ============================================================================

const declareDiscovery = declareDiscoveryExtension as (config: any) => { bazaar: any };

export function fillDiscoveryFields(original: any, advertised: { resource: any; extensions?: any }): any {
  if (!original || typeof original !== 'object') return original;
  if (original.x402Version !== 2 || !advertised?.extensions?.bazaar) {
    return { ...original };
  }

  const result = { ...original };

  if (!result.resource || typeof result.resource !== 'object') {
    result.resource = structuredClone(advertised.resource);
  }

  if (!result.extensions || typeof result.extensions !== 'object') {
    result.extensions = { bazaar: structuredClone(advertised.extensions.bazaar) };
  } else if (!result.extensions.bazaar) {
    result.extensions = {
      ...result.extensions,
      bazaar: structuredClone(advertised.extensions.bazaar)
    };
  }

  return result;
}

export const BAZAAR_DISCOVERY_EXTENSIONS: Record<string, { bazaar: any }> = {
  earnings_pack: declareDiscovery({
    method: 'GET',
    input: { ticker: 'AAPL' },
    inputSchema: {
      type: 'object',
      properties: {
        ticker: { type: 'string', description: 'US ticker' }
      },
      required: ['ticker'],
      additionalProperties: false
    },
    output: {
      example: {
        ticker: 'string',
        asOf: 'ISO 8601 string',
        thirteenF: {
          quarterCycle: 'string',
          consensus: 'object or null',
          institutionalHoldersCount: 'number',
          totalInstitutionalValueMillions: 'number',
          institutionalHolders: ['object']
        },
        filingAudit: {
          accessionNumber: 'string',
          filingType: 'string',
          filingDate: 'string',
          fiscalPeriod: 'string',
          companyName: 'string',
          managementTone: 'string',
          executiveSummary: 'string',
          keyFinancialMetrics: 'object',
          materialRisks: ['string'],
          guidanceCommentary: 'string',
          capitalAllocation: 'object',
          notableDisclosures: ['object'],
          sourceUrl: 'string',
          isLiveSecData: 'boolean'
        },
        memo: {
          title: 'string',
          summary: 'string',
          thesis: 'string',
          bullCase: 'string',
          bearCase: 'string',
          catalysts: ['string'],
          risks: ['string'],
          evidence: ['string'],
          timeHorizon: 'string',
          relatedAssets: ['string']
        }
      }
    }
  }),

  market_data: declareDiscovery({
    method: 'GET',
    input: { ticker: 'AAPL' },
    inputSchema: {
      type: 'object',
      properties: {
        ticker: { type: 'string', description: 'US stock ticker symbol, e.g. AAPL' },
        symbol: { type: 'string', description: 'Alias for ticker' }
      },
      additionalProperties: false
    },
    output: {
      example: {
        symbol: 'AAPL',
        name: 'Apple Inc.',
        price: 342.96,
        change: 1.69,
        changePercent: 0.50,
        previousClose: 341.27,
        previousCloseDate: '2026-10-13',
        volume: 48291000,
        dollarVolume: '$16.6B',
        data_as_of: '2026-10-14T20:00:00.000Z',
        servedAt: '2026-10-15T10:25:14.000Z',
        lastUpdated: '2026-10-14T20:00:00.000Z',
        isRealTime: false,
        priceLabel: 'Last Close',
        refreshSchedule: 'Market Closed - Last Close'
      }
    }
  }),

  sb_score: declareDiscovery({
    method: 'GET',
    input: { ticker: 'AAPL' },
    inputSchema: {
      type: 'object',
      properties: {
        ticker: { type: 'string', description: 'US ticker' }
      },
      required: ['ticker'],
      additionalProperties: false
    },
    output: {
      example: {
        status: 'string',
        queryType: 'string',
        ticker: 'string',
        name: 'string',
        price: 'number',
        changePercent: 'number',
        sbScore: 'number 0-100',
        signalLabel: 'string',
        confidence: 'string',
        summary: 'string',
        components: ['object'],
        factorBreakdown: {
          momentum: 'number',
          trend: 'number',
          relativeStrength: 'number',
          volume: 'number',
          volatility: 'number'
        },
        quantMetrics: {
          rsi14: 'number',
          sma20: 'number',
          sma50: 'number',
          volumeVsAvg20Ratio: 'number',
          volatility: 'number'
        },
        settlementType: 'string',
        x402Payment: 'object or null',
        calculatedAt: 'ISO 8601 string',
        disclaimer: 'string'
      }
    }
  }),

  sec_13f_intel: declareDiscovery({
    method: 'GET',
    input: {},
    inputSchema: {
      type: 'object',
      properties: {
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: 50,
          description: 'Optional maximum number of consensus holdings to return (1 to 50).'
        }
      },
      additionalProperties: false
    },
    output: {
      example: {
        status: 'success',
        source: 'SEC EDGAR Form 13F-HR information tables',
        dataNote: "Positions as of each fund's latest 13F-HR period end; not real-time.",
        parsedFunds: 13,
        totalFundsTracked: 13,
        consensusHoldings: [
          { symbol: 'AMZN', name: 'AMAZON COM INC', cusip: '023135106', fundCount: 10, totalValueUsd: 11799348566 },
          { symbol: null, name: 'ALPHABET INC', cusip: '02079K305', fundCount: 6, totalValueUsd: 32140052117 }
        ]
      }
    }
  }),

  sec_job: declareDiscovery({
    method: 'POST',
    bodyType: 'json',
    input: { ticker: 'AAPL', filingType: '10-K', mode: 'diff' },
    inputSchema: {
      type: 'object',
      properties: {
        ticker: { type: 'string', description: 'US ticker, e.g. AAPL' },
        filingType: { type: 'string', enum: ['10-K', '10-Q'] },
        mode: {
          type: 'string',
          enum: ['standard', 'diff'],
          default: 'standard',
          description: 'diff compares the latest 10-K/10-Q with the prior comparable filing (10-K and 10-Q only)'
        }
      },
      required: ['ticker', 'filingType'],
      additionalProperties: false
    },
    output: {
      example: {
        success: true,
        output: {
          mode: 'diff',
          ticker: 'AAPL',
          filingType: '10-K',
          dataNote: 'Financials from SEC XBRL companyfacts. Total debt = LongTermDebt and excludes commercial paper. Risk lists capped at 10; risk matching is heuristic.',
          comparisonBasis: 'annual',
          currentFiling: {
            accession: '0000320193-25-000079',
            periodEnd: '2025-09-27',
            form: '10-K',
            filedDate: '2025-10-31'
          },
          priorFiling: {
            accession: '0000320193-24-000123',
            periodEnd: '2024-09-28',
            form: '10-K',
            filedDate: '2024-11-01'
          },
          financialChanges: [
            { metric: 'Revenue', prior: 391035000000, current: 416161000000, changePct: 6.4, unit: 'USD', xbrlTag: 'RevenueFromContractWithCustomerExcludingAssessedTax' },
            { metric: 'Net income', prior: 93736000000, current: 112010000000, changePct: 19.5, unit: 'USD', xbrlTag: 'NetIncomeLoss' }
          ],
          riskFactorChanges: { addedTotal: 13, removedTotal: 22, changedTotal: 20 },
          summary: [
            'Net income changed +19.5% (from $93.74B to $112.01B)',
            'Risk factors: 13 added, 22 removed, 20 modified (showing up to 10)'
          ],
          sources: ['https://data.sec.gov/api/xbrl/companyfacts/CIK0000320193.json']
        }
      }
    }
  }),

  research: declareDiscovery({
    method: 'POST',
    bodyType: 'json',
    input: { title: 'NVDA Thesis', summary: 'AI Compute expansion', thesis: 'Hyperscale demand acceleration' },
    output: {
      example: {
        id: 'res_1790616000000',
        status: 'created',
        version: 1,
        title: 'NVDA Thesis',
        publishedAt: '2026-09-29T00:00:00.000Z'
      }
    }
  }),

  forecast: declareDiscovery({
    method: 'POST',
    bodyType: 'json',
    input: { symbol: 'NVDA', targetPrice: 160, probability: 75 },
    output: {
      example: {
        id: 'fc_1790616000000',
        status: 'OPEN',
        symbol: 'NVDA',
        targetPrice: 160,
        probability: 75,
        currentPrice: 138.25,
        createdAt: '2026-09-29T00:00:00.000Z'
      }
    }
  }),

  strategy_eval: declareDiscovery({
    method: 'POST',
    bodyType: 'json',
    input: { allocations: { NVDA: 0.5, VST: 0.5 }, lookbackDays: 90 },
    output: {
      example: {
        status: 'success',
        annualizedReturn: 0.428,
        sharpeRatio: 2.65,
        maxDrawdown: -0.092,
        benchmarkReturn: 0.312,
        alpha: 0.116,
        evaluatedAt: '2026-09-29T00:00:00.000Z'
      }
    }
  }),

  sec_8k_events: declareDiscovery({
    method: 'GET',
    input: { ticker: 'NVDA', limit: '5' },
    inputSchema: {
      type: 'object',
      properties: {
        ticker: { type: 'string', description: 'Optional US stock ticker (e.g. NVDA)' },
        limit: { type: 'string', description: 'Maximum 8-K events to return (1-25)' }
      },
      additionalProperties: false
    },
    output: {
      example: {
        status: 'string',
        source: 'string',
        ticker: 'string',
        asOf: 'ISO 8601 string',
        count: 'number',
        events: ['object']
      }
    }
  }),

  intelligence_changes: declareDiscovery({
    method: 'GET',
    input: { ticker: 'NVDA', since: '2026-11-17T00:00:00Z' },
    inputSchema: {
      type: 'object',
      properties: {
        ticker: { type: 'string', description: 'US stock ticker symbol (e.g. NVDA)' },
        since: { type: 'string', description: 'Required ISO-8601 timestamp cutoff (windows >90 days are clamped to 90 days)' }
      },
      required: ['ticker', 'since'],
      additionalProperties: false
    },
    output: {
      example: {
        status: 'string',
        ticker: 'string',
        since: 'ISO 8601 string',
        asOf: 'ISO 8601 string',
        summary: 'string',
        count: 'number',
        changes: [
          {
            type: 'filing | sb_score | 13f',
            what: 'string',
            detail: 'string',
            changedAt: 'ISO 8601 string',
            link: 'string'
          }
        ]
      }
    }
  }),

  space_telemetry: declareDiscovery({
    method: 'GET',
    input: {},
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false
    },
    output: {
      example: {
        status: 'string',
        asOf: 'ISO 8601 string',
        starlinkConstellation: {
          totalInOrbit: 'number',
          operationalCount: 'number',
          raisingOrPartialCount: 'number',
          source: 'string'
        },
        launches: {
          upcoming: ['object'],
          recent: ['object']
        },
        spaceAndPowerEquities: 'object'
      }
    }
  }),

  signals_8k: declareDiscovery({
    method: 'GET',
    input: { ticker: 'NVDA' },
    inputSchema: {
      type: 'object',
      properties: {
        ticker: { type: 'string', description: 'Single US stock ticker (e.g. NVDA)' },
        watchlist: { type: 'string', description: 'Comma-separated US stock tickers (max 20), e.g. NVDA,ASTS,OKLO' },
        since: { type: 'string', description: 'Optional ISO-8601 cutoff timestamp (default 24h ago)' },
        limit: { type: 'integer', minimum: 1, maximum: 50, description: 'Maximum 8-K filings to return (default 20, max 50)' }
      },
      additionalProperties: false
    },
    output: {
      example: {
        status: 'string',
        source: 'string',
        since: 'ISO 8601 string',
        asOf: 'ISO 8601 string',
        count: 'number',
        filings: [
          {
            ticker: 'string',
            companyName: 'string',
            filedDate: 'YYYY-MM-DD',
            accessionNumber: 'string',
            filingUrl: 'string',
            items: ['string'],
            itemLabels: ['string'],
            summary: 'string'
          }
        ]
      }
    }
  }),

  data_insider: declareDiscovery({
    method: 'GET',
    input: { ticker: 'NVDA' },
    inputSchema: {
      type: 'object',
      properties: {
        ticker: { type: 'string', description: 'Required US stock ticker (e.g. NVDA)' },
        limit: { type: 'integer', minimum: 1, maximum: 50, description: 'Maximum transactions to return (default 20, max 50)' },
        since: { type: 'string', description: 'Optional ISO-8601 cutoff timestamp' }
      },
      required: ['ticker'],
      additionalProperties: false
    },
    output: {
      example: {
        status: 'string',
        source: 'string',
        ticker: 'string',
        companyName: 'string',
        cik: 'string',
        count: 'number',
        asOf: 'ISO 8601 string',
        transactions: [
          {
            ticker: 'string',
            insiderName: 'string',
            insiderTitle: 'string',
            transactionDate: 'YYYY-MM-DD',
            filedDate: 'YYYY-MM-DD',
            transactionType: 'buy | sell',
            shares: 'number',
            pricePerShare: 'number',
            totalValue: 'number',
            sharesOwnedAfter: 'number',
            filingUrl: 'string',
            asOf: 'ISO 8601 string'
          }
        ]
      }
    }
  }),

  data_congress: declareDiscovery({
    method: 'GET',
    input: { ticker: 'NVDA' },
    inputSchema: {
      type: 'object',
      properties: {
        ticker: { type: 'string', description: 'US stock ticker (required unless person is specified, e.g. NVDA)' },
        person: { type: 'string', description: 'Member of Congress name filter (required unless ticker is specified, e.g. Pelosi)' },
        limit: { type: 'integer', minimum: 1, maximum: 50, description: 'Maximum trades to return (default 20, max 50)' },
        since: { type: 'string', description: 'Optional ISO-8601 cutoff timestamp' }
      },
      additionalProperties: false
    },
    output: {
      example: {
        status: 'string',
        query: { ticker: 'string' },
        count: 'number',
        asOf: 'ISO 8601 string',
        chamberStatus: {
          house: 'available | unavailable',
          senate: 'available | unavailable'
        },
        trades: [
          {
            person: 'string',
            chamber: 'House | Senate',
            ticker: 'string',
            transactionDate: 'YYYY-MM-DD',
            disclosedDate: 'YYYY-MM-DD',
            transactionType: 'purchase | sale',
            amountRange: 'string',
            sourceUrl: 'string',
            asOf: 'ISO 8601 string'
          }
        ]
      }
    }
  }),

  verdict: declareDiscovery({
    method: 'GET',
    input: { ticker: 'NVDA' },
    inputSchema: {
      type: 'object',
      properties: {
        ticker: { type: 'string', description: 'US equity ticker or tokenized stock wrapper (e.g. NVDA, NVDAX, bNVDA)' },
        asset: { type: 'string', description: 'Major supported crypto asset (e.g. BTC, ETH, SOL) or tokenized stock' }
      },
      additionalProperties: false
    },
    output: {
      example: {
        status: 'success',
        ticker: 'NVDA',
        company: 'NVIDIA CORP',
        assetClass: 'equity',
        asOf: 'ISO 8601 string',
        grade: 'A | B | C | D | F',
        score: 76,
        verdict: 'One-sentence deterministic verdict tied to real inputs.',
        reasons: ['Reason tied to SB Score', 'Reason tied to Smart Money', 'Reason tied to SEC filing'],
        signals: {
          priceContext: { price: 190.0, changePercent: 1.8 },
          sbScore: { available: true, score: 78, signalLabel: 'ACCUMULATE' },
          smartMoney: { thirteenF: {}, insiderForm4: {}, congress: {} },
          latestFiling: { available: true, form: '8-K' }
        },
        inputFreshness: [],
        methodology: { version: 'VERDICT_V1', deterministic: true },
        disclaimer: 'NOT FINANCIAL ADVICE.'
      }
    }
  }),

  filing_ping: declareDiscovery({
    method: 'GET',
    input: { ticker: 'NVDA' },
    inputSchema: {
      type: 'object',
      properties: {
        ticker: { type: 'string', description: 'US stock ticker (e.g. NVDA)' },
        since: { type: 'string', description: 'Optional ISO-8601 cutoff timestamp to check for material changes' }
      },
      required: ['ticker'],
      additionalProperties: false
    },
    output: {
      example: {
        status: 'success',
        ticker: 'NVDA',
        companyName: 'NVIDIA CORP',
        cik: '0001045810',
        asOf: 'ISO 8601 string',
        since: 'ISO 8601 string or null',
        materialChangedSince: false,
        latestFiling: {
          form: '8-K',
          filingDate: 'YYYY-MM-DD',
          acceptanceDateTime: 'ISO 8601 string',
          accessionNumber: 'string',
          filingUrl: 'string'
        },
        freshness: {
          source: 'SEC EDGAR Submissions API',
          status: 'fresh',
          stale: false
        }
      }
    }
  }),

  quote_fresh: declareDiscovery({
    method: 'GET',
    input: { ticker: 'NVDA' },
    inputSchema: {
      type: 'object',
      properties: {
        ticker: { type: 'string', description: 'US stock, tokenized stock, or supported crypto symbol (e.g. NVDA, BTC)' }
      },
      required: ['ticker'],
      additionalProperties: false
    },
    output: {
      example: {
        status: 'success',
        ticker: 'NVDA',
        name: 'NVIDIA Corporation',
        price: 190.25,
        change: 2.15,
        changePercent: 1.14,
        asOf: 'ISO 8601 string',
        source: 'Yahoo Finance Chart API',
        marketStatus: 'open | closed',
        ageSeconds: 4,
        stale: false
      }
    }
  }),

  watch: declareDiscovery({
    method: 'POST',
    bodyType: 'json',
    input: { tickers: ['NVDA', 'AAPL'], events: ['8k', 'form4', '13f', 'congress'] },
    inputSchema: {
      type: 'object',
      properties: {
        tickers: {
          type: 'array',
          items: { type: 'string' },
          minItems: 1,
          maxItems: 5,
          description: 'Up to 5 US stock tickers to monitor for 30 days'
        },
        events: {
          type: 'array',
          items: { type: 'string', enum: ['8k', 'form4', '13f', 'congress'] },
          description: 'Filing event feeds to monitor (defaults to all four)'
        },
        webhookUrl: {
          type: 'string',
          description: 'Optional public HTTPS URL for event notifications (private/local IPs rejected)'
        }
      },
      required: ['tickers'],
      additionalProperties: false
    },
    output: {
      example: {
        status: 'active',
        watchId: 'watch_abc123',
        tickers: ['NVDA', 'AAPL'],
        events: ['8k', 'form4', '13f', 'congress'],
        durationDays: 30,
        createdAt: 'ISO 8601 string',
        expiresAt: 'ISO 8601 string',
        pollUrl: 'https://stockbloc.ai.studio/api/v1/intelligence/watch/watch_abc123/events'
      }
    }
  }),

  receipts_attest: declareDiscovery({
    method: 'POST',
    bodyType: 'json',
    input: { receiptId: 'rcpt_sample' },
    inputSchema: {
      type: 'object',
      properties: {
        receiptId: { type: 'string', description: 'Stock Bloc receipt ID (rcpt_...)' },
        payloadHash: { type: 'string', description: '64-character SHA-256 hex digest of a delivered payload' },
        receipt: { type: 'object', description: 'Full signed Stock Bloc VerifiedDeliveryReceipt object' }
      },
      additionalProperties: false
    },
    output: {
      example: {
        attestationId: 'att_abc123',
        found: true,
        status: 'attested | signature_only | invalid_signature | not_found',
        attestedAt: 'ISO 8601 string',
        issuer: 'Stock Bloc',
        algorithm: 'Ed25519',
        recordMatched: true,
        signatureValid: true,
        delivered: {
          receiptId: 'rcpt_sample',
          endpoint: '/api/v1/intelligence/verdict',
          ticker: 'NVDA',
          amountUsd: 0.02,
          payloadHash: 'sha256_hex',
          deliveredAt: 'ISO 8601 string'
        },
        statement: 'string',
        attestationSignature: 'base64 Ed25519 signature'
      }
    }
  })
};

// Validate all discovery extensions locally and attach to PRICED_ENDPOINTS
Object.entries(BAZAAR_DISCOVERY_EXTENSIONS).forEach(([id, ext]) => {
  const result = validateDiscoveryExtension(ext.bazaar);
  if (!result.valid) {
    throw new Error(`Bazaar discovery extension validation failed for endpoint ${id}: ${result.errors?.join(', ')}`);
  }
  if (PRICED_ENDPOINTS[id]) {
    PRICED_ENDPOINTS[id].discoveryExtension = ext.bazaar;
  }
});

// Canonical HTTP route paths matched by each priced endpoint
export const X402_ROUTE_PATHS: Record<string, string[]> = {
  market_data: [
    '/api/data/market',
    '/api/data/market.csv',
    '/api/v1/market/quote',
    '/api/live-quote/:symbol'
  ],
  sb_score: [
    '/api/v1/intelligence/sb-score',
    '/api/v1/intelligence/signal',
    '/api/intelligence/sb-score',
    '/api/intelligence/signal',
    '/api/v1/intelligence/sb-score/history',
    '/api/intelligence/sb-score/history'
  ],
  sec_13f_intel: [
    '/api/data/sec',
    '/api/v1/data/sec'
  ],
  sec_job: [
    '/api/v1/sec/job',
    '/api/sec/job',
    '/api/v1/sec/analyst',
    '/api/sec/analyst'
  ],
  research: [
    '/api/v1/intelligence/research',
    '/api/v1/intelligence/theses',
    '/api/intelligence/research',
    '/api/intelligence/theses'
  ],
  forecast: [
    '/api/v1/intelligence/forecasts',
    '/api/intelligence/forecasts'
  ],
  strategy_eval: [
    '/api/v1/agent/strategy/evaluate',
    '/api/v1/agent/quant-sim',
    '/api/v1/agent/submit-performance',
    '/api/v1/agent/submit-trade',
    '/api/v1/agent/submit-thesis'
  ],
  earnings_pack: [
    '/api/v1/intelligence/earnings-pack',
    '/api/intelligence/earnings-pack'
  ],
  sec_8k_events: [
    '/api/v1/sec/8k-events',
    '/api/sec/8k-events'
  ],
  intelligence_changes: [
    '/api/v1/intelligence/changes',
    '/api/intelligence/changes'
  ],
  space_telemetry: [
    '/api/v1/space/telemetry'
  ],
  signals_8k: [
    '/api/v1/signals/8k',
    '/api/signals/8k'
  ],
  data_insider: [
    '/api/v1/data/insider',
    '/api/data/insider'
  ],
  data_congress: [
    '/api/v1/data/congress',
    '/api/data/congress'
  ],
  verdict: [
    '/api/v1/intelligence/verdict',
    '/api/intelligence/verdict'
  ],
  filing_ping: [
    '/api/v1/intelligence/filing-ping',
    '/api/intelligence/filing-ping'
  ],
  quote_fresh: [
    '/api/v1/market/quote-fresh',
    '/api/market/quote-fresh'
  ],
  watch: [
    '/api/v1/intelligence/watch'
  ],
  receipts_attest: [
    '/api/v1/receipts/attest'
  ]
};

// ============================================================================
// FACILITATOR CLIENT INITIALIZATION
// ============================================================================

export function getCoinbaseFacilitatorClient(): HTTPFacilitatorClient {
  const apiKeyId = process.env.CDP_API_KEY_ID;
  const apiKeySecret = process.env.CDP_API_KEY_SECRET;

  const config = apiKeyId && apiKeySecret
    ? createFacilitatorConfig(apiKeyId, apiKeySecret)
    : defaultFacilitator;

  // Allow custom override if specified in environment
  if (process.env.X402_FACILITATOR_URL) {
    return new HTTPFacilitatorClient({
      url: process.env.X402_FACILITATOR_URL,
      createAuthHeaders: config.createAuthHeaders,
    });
  }

  return new HTTPFacilitatorClient(config);
}

// ============================================================================
// AUTHORITATIVE X402 SETTLEMENT REGISTRY & DURABLE FIRESTORE REPLAY STORE
// ============================================================================

export const X402_REPLAY_LOCKS_COLLECTION = 'x402_replay_locks';

export interface X402RequestBinding {
  method: string;
  canonicalPath: string;
  canonicalQuery: string;
  bodyHash: string;
  endpointId: string;
  atomicAmount: string;
  bindingHash: string;
}

export interface SettledX402Record {
  txHash: string;
  payer?: string;
  settleResult: any;
  responseHeader: string;
  settledAt: string;
  endpointId?: string;
  atomicAmount?: string;
  method?: string;
  canonicalPath?: string;
  canonicalQuery?: string;
  bodyHash?: string;
  bindingHash?: string;
  payloadHash?: string;
  nonceHash?: string;
}

export interface InFlightX402Entry {
  promise: Promise<SettledX402Record>;
  binding: X402RequestBinding;
}

export const inMemoryX402SettlementRegistry = new Map<string, SettledX402Record>();
export const inFlightX402SettlementRegistry = new Map<string, InFlightX402Entry>();

export function clearX402SettlementRegistry(): void {
  inMemoryX402SettlementRegistry.clear();
  inFlightX402SettlementRegistry.clear();
  if (process.env.VITEST === 'true' || process.env.NODE_ENV === 'test') {
    try {
      dbStoreInstance.getCollection(X402_REPLAY_LOCKS_COLLECTION).clear();
      dbStoreInstance.getCollection('x402_settlements').clear();
    } catch {
      // ignore test cleanup error
    }
  }
}

function stableCanonicalJson(value: any): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableCanonicalJson(item)).join(',')}]`;
  }
  const keys = Object.keys(value).sort();
  const entries = keys
    .filter((k) => value[k] !== undefined)
    .map((k) => `${JSON.stringify(k)}:${stableCanonicalJson(value[k])}`);
  return `{${entries.join(',')}}`;
}

export function computeX402RequestBinding(
  req: Request,
  endpointConfig: X402PricedEndpoint
): X402RequestBinding {
  const method = (req.method || 'GET').toUpperCase();
  const rawUrl = req.originalUrl || (req.baseUrl ? req.baseUrl + req.path : req.path) || '/';
  const [rawPathPart, rawQueryPart] = rawUrl.split('?');
  let canonicalPath = (rawPathPart || '/').toLowerCase();
  if (canonicalPath.length > 1 && canonicalPath.endsWith('/')) {
    canonicalPath = canonicalPath.replace(/\/+$/, '');
  }

  const queryPairs: Array<[string, string]> = [];
  if (rawQueryPart) {
    const params = new URLSearchParams(rawQueryPart);
    params.forEach((v, k) => {
      queryPairs.push([k.toLowerCase().trim(), v.trim()]);
    });
  } else if (req.query && typeof req.query === 'object') {
    for (const [k, rawVal] of Object.entries(req.query)) {
      if (rawVal === undefined) continue;
      if (Array.isArray(rawVal)) {
        for (const item of rawVal) {
          queryPairs.push([k.toLowerCase().trim(), String(item ?? '').trim()]);
        }
      } else {
        queryPairs.push([k.toLowerCase().trim(), String(rawVal ?? '').trim()]);
      }
    }
  }
  queryPairs.sort((a, b) => (a[0] === b[0] ? a[1].localeCompare(b[1]) : a[0].localeCompare(b[0])));
  const sortedParams = new URLSearchParams();
  for (const [k, v] of queryPairs) {
    sortedParams.append(k, v);
  }
  const canonicalQuery = sortedParams.toString();

  let bodyStr = '';
  if (method !== 'GET' && method !== 'HEAD' && req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') {
      bodyStr = req.body;
    } else if (Buffer.isBuffer(req.body)) {
      bodyStr = req.body.toString('utf8');
    } else if (typeof req.body === 'object' && Object.keys(req.body).length > 0) {
      bodyStr = stableCanonicalJson(req.body);
    }
  }
  const bodyHash = crypto.createHash('sha256').update(bodyStr).digest('hex');

  const endpointId = endpointConfig.id;
  const atomicAmount = String(endpointConfig.atomicAmount);
  const bindingHash = crypto
    .createHash('sha256')
    .update(`${method}|${canonicalPath}|${canonicalQuery}|${bodyHash}|${endpointId}|${atomicAmount}`)
    .digest('hex');

  return {
    method,
    canonicalPath,
    canonicalQuery,
    bodyHash,
    endpointId,
    atomicAmount,
    bindingHash
  };
}

export function isX402BindingMatch(
  record: SettledX402Record | undefined | null,
  binding: X402RequestBinding
): boolean {
  if (!record) return false;
  if (record.endpointId !== binding.endpointId) return false;
  if (record.atomicAmount !== undefined && String(record.atomicAmount) !== binding.atomicAmount) {
    return false;
  }
  if (record.method !== undefined && record.method !== binding.method) return false;
  if (record.canonicalPath !== undefined && record.canonicalPath !== binding.canonicalPath) return false;
  if (record.canonicalQuery !== undefined && record.canonicalQuery !== binding.canonicalQuery) return false;
  if (record.bodyHash !== undefined && record.bodyHash !== binding.bodyHash) return false;
  if (record.bindingHash !== undefined && record.bindingHash !== binding.bindingHash) return false;
  // Require bindingHash to be present on all newly persisted records; if absent, fail closed
  if (!record.bindingHash) return false;
  return true;
}

export function extractPaymentIdempotencyKeys(paymentPayload: any, rawPaymentHeader?: string): {
  payloadHash: string;
  nonceKey?: string;
  nonceHash?: string;
} {
  let rawStr = '';
  if (typeof rawPaymentHeader === 'string' && rawPaymentHeader.trim()) {
    rawStr = rawPaymentHeader.trim();
  } else {
    try {
      rawStr = JSON.stringify(paymentPayload);
    } catch {
      rawStr = String(paymentPayload);
    }
  }
  const payloadHash = crypto.createHash('sha256').update(rawStr).digest('hex');

  const auth =
    paymentPayload?.payload?.authorization ||
    paymentPayload?.authorization ||
    paymentPayload?.payload?.message ||
    paymentPayload?.message ||
    paymentPayload?.payload;

  let nonceKey: string | undefined;
  let nonceHash: string | undefined;
  if (auth && typeof auth === 'object') {
    const from = auth.from || auth.authorizer || paymentPayload?.payer;
    const nonce = auth.nonce;
    if (from && nonce !== undefined && nonce !== null) {
      nonceKey = `nonce:${String(from).toLowerCase()}:${String(nonce).toLowerCase()}`;
      nonceHash = crypto.createHash('sha256').update(nonceKey).digest('hex');
    }
  }

  return { payloadHash, nonceKey, nonceHash };
}

export function getX402Settlement(payloadHash: string, nonceKey?: string): SettledX402Record | undefined {
  if (inMemoryX402SettlementRegistry.has(payloadHash)) {
    return inMemoryX402SettlementRegistry.get(payloadHash);
  }
  if (nonceKey && inMemoryX402SettlementRegistry.has(nonceKey)) {
    return inMemoryX402SettlementRegistry.get(nonceKey);
  }
  return undefined;
}

export async function getX402SettlementDurable(keys: {
  payloadHash: string;
  nonceKey?: string;
  nonceHash?: string;
}): Promise<SettledX402Record | undefined> {
  const cached = getX402Settlement(keys.payloadHash, keys.nonceKey);
  if (cached) {
    return cached;
  }

  if (!db) return undefined;

  const hydrate = (data: any): SettledX402Record | undefined => {
    if (!data || typeof data !== 'object') return undefined;
    const rec: SettledX402Record = {
      txHash: data.txHash || '0x_settled',
      payer: data.payer,
      settleResult: data.settleResult || { success: true, txHash: data.txHash, payer: data.payer },
      responseHeader:
        data.responseHeader ||
        Buffer.from(JSON.stringify({ success: true, txHash: data.txHash || '0x_settled', payer: data.payer })).toString('base64'),
      settledAt: data.settledAt || data.timestamp || new Date().toISOString(),
      endpointId: data.endpointId,
      atomicAmount: data.atomicAmount !== undefined ? String(data.atomicAmount) : (data.amountAtomic !== undefined ? String(data.amountAtomic) : undefined),
      method: data.method,
      canonicalPath: data.canonicalPath,
      canonicalQuery: data.canonicalQuery,
      bodyHash: data.bodyHash,
      bindingHash: data.bindingHash,
      payloadHash: data.payloadHash || keys.payloadHash,
      nonceHash: data.nonceHash || keys.nonceHash
    };
    saveX402Settlement(keys, rec);
    return rec;
  };

  try {
    const payloadSnap = await db.collection(X402_REPLAY_LOCKS_COLLECTION).doc(`payload_${keys.payloadHash}`).get();
    if (payloadSnap.exists) {
      return hydrate(payloadSnap.data());
    }
  } catch {
    // Non-fatal lookup error
  }

  if (keys.nonceHash) {
    try {
      const nonceSnap = await db.collection(X402_REPLAY_LOCKS_COLLECTION).doc(`nonce_${keys.nonceHash}`).get();
      if (nonceSnap.exists) {
        return hydrate(nonceSnap.data());
      }
    } catch {
      // Non-fatal lookup error
    }
  }

  try {
    const legacySnap = await db.collection('x402_settlements').doc(keys.payloadHash).get();
    if (legacySnap.exists) {
      return hydrate(legacySnap.data());
    }
  } catch {
    // Non-fatal lookup error
  }

  return undefined;
}

export function saveX402Settlement(
  keys: { payloadHash: string; nonceKey?: string; nonceHash?: string },
  record: SettledX402Record
): void {
  inMemoryX402SettlementRegistry.set(keys.payloadHash, record);
  if (keys.nonceKey) {
    inMemoryX402SettlementRegistry.set(keys.nonceKey, record);
  }
  if (record.txHash) {
    inMemoryX402SettlementRegistry.set(`tx:${record.txHash.toLowerCase()}`, record);
  }
}

async function persistX402ReplayLockDurable(
  keys: { payloadHash: string; nonceKey?: string; nonceHash?: string },
  record: SettledX402Record,
  binding: X402RequestBinding,
  route: string,
  paymentSource: string,
  amountUsd: number
): Promise<void> {
  saveX402Settlement(keys, record);

  if (!db) return;

  const lockDoc = {
    payloadHash: keys.payloadHash,
    nonceHash: keys.nonceHash || null,
    nonceKey: keys.nonceKey || null,
    method: binding.method,
    canonicalPath: binding.canonicalPath,
    canonicalQuery: binding.canonicalQuery,
    bodyHash: binding.bodyHash,
    bindingHash: binding.bindingHash,
    endpointId: binding.endpointId,
    atomicAmount: binding.atomicAmount,
    amountAtomic: binding.atomicAmount,
    amountUsd,
    txHash: record.txHash,
    payer: record.payer || '0x0000000000000000000000000000000000000000',
    responseHeader: record.responseHeader,
    settledAt: record.settledAt,
    timestamp: record.settledAt,
    route,
    source: paymentSource
  };

  const writeLock = async (docId: string) => {
    const ref = db.collection(X402_REPLAY_LOCKS_COLLECTION).doc(docId);
    try {
      await ref.create(lockDoc);
    } catch (err: any) {
      const isAlreadyExists =
        err?.code === 6 ||
        err?.code === 'ALREADY_EXISTS' ||
        (typeof err?.message === 'string' && err.message.toLowerCase().includes('already exists'));
      if (isAlreadyExists) {
        const existingSnap = await ref.get();
        const existingData = existingSnap.exists ? existingSnap.data() : null;
        if (existingData && existingData.bindingHash !== binding.bindingHash) {
          const mismatchErr: any = new Error('x402 payment payload or nonce was already settled for a different request.');
          mismatchErr.isReplayMismatch = true;
          throw mismatchErr;
        }
      }
    }
  };

  await writeLock(`payload_${keys.payloadHash}`);
  if (keys.nonceHash) {
    await writeLock(`nonce_${keys.nonceHash}`);
  }

  // Persist audit record to x402_settlements with full binding metadata
  await db.collection('x402_settlements').doc(keys.payloadHash).set({
    timestamp: record.settledAt,
    payer: record.payer || '0x0000000000000000000000000000000000000000',
    route,
    endpointId: binding.endpointId,
    method: binding.method,
    canonicalPath: binding.canonicalPath,
    canonicalQuery: binding.canonicalQuery,
    bodyHash: binding.bodyHash,
    bindingHash: binding.bindingHash,
    nonceHash: keys.nonceHash || null,
    amountUsd,
    amountAtomic: binding.atomicAmount,
    txHash: record.txHash,
    source: paymentSource
  }).catch((err: any) => {
    console.error(`[x402] Failed to persist x402_settlements audit doc (${keys.payloadHash}):`, err?.message || err);
  });
}

// Canonical platform recipient address for Base USDC payments
export const DEFAULT_X402_RECIPIENT_ADDRESS = '0x0123456789abcdef0123456789abcdef01234567';

// Get recipient address from environment variable (or fallback to canonical default)
export function getX402RecipientAddress(): string {
  const addr = process.env.X402_RECIPIENT_ADDRESS?.trim();
  return (addr && addr.length > 0) ? addr : DEFAULT_X402_RECIPIENT_ADDRESS;
}

// Server-side allowlist of the web terminal human UI data-fetch paths
// Strictly restricted to market/13F UI data paths; earnings-pack and sb-score are paid x402 only.
export const HUMAN_UI_FREE_PATHS = new Set([
  '/api/data/market',
  '/api/data/market.csv',
  '/api/live-quote',
  '/api/13f/filings',
  '/api/v1/market/quote'
]);

export function isHumanUiFreePath(path: string): boolean {
  const normalized = path.split('?')[0].toLowerCase();
  if (HUMAN_UI_FREE_PATHS.has(normalized)) return true;
  if (normalized.startsWith('/api/live-quote/') || normalized.startsWith('/api/v1/market/quote/')) {
    return true;
  }
  return false;
}

// Helper to detect requests originating from the frontend web application (browsers)
export function isFrontendWebRequest(req: Request): boolean {
  // If the request explicitly provides an x402 payment header or agent key, treat as agent request
  if (
    req.header('payment-signature') ||
    req.header('PAYMENT-SIGNATURE') ||
    req.header('x-payment') ||
    req.header('X-PAYMENT') ||
    req.header('x-agent-key') ||
    req.header('X-Agent-Key') ||
    req.header('x-402-payment-proof') ||
    req.header('X-402-Payment-Proof')
  ) {
    return false;
  }

  const rawAuth = req.headers.authorization;
  if (rawAuth && (rawAuth.includes('sb_live_') || rawAuth.startsWith('sb_live_'))) {
    return false;
  }

  // Same-origin browser fetch
  const secFetchSite = req.header('sec-fetch-site');
  if (secFetchSite === 'same-origin') {
    return true;
  }

  // Browser navigation or document request
  const secFetchDest = req.header('sec-fetch-dest');
  if (secFetchDest === 'document') {
    return true;
  }

  // Referer matching request host
  const referer = req.header('referer') || '';
  const host = req.get('host') || '';
  if (referer && host && (referer.includes(host) || referer.includes('localhost') || referer.includes('127.0.0.1'))) {
    return true;
  }

  // Direct browser accept header
  const accept = req.header('accept') || '';
  if (accept.includes('text/html')) {
    return true;
  }

  // Custom client headers (e.g. x-stockbloc-client) are strictly ignored for security
  return false;
}

// Helper to determine priced endpoint configuration for a path
export function matchPricedEndpoint(path: string, method: string = 'GET'): X402PricedEndpoint | null {
  const normalized = path.split('?')[0].toLowerCase();

  // Explicit exclusion for free static sample endpoints
  if (normalized.endsWith('/sample')) {
    return null;
  }

  // Ticker Verdict & Crypto Bridge Flagship ($0.02 USDC)
  if (normalized === '/api/v1/intelligence/verdict' || normalized === '/api/intelligence/verdict') {
    return PRICED_ENDPOINTS.verdict;
  }

  // Half-Cent Repeat Utility: SEC Filing Ping ($0.005 USDC)
  if (normalized === '/api/v1/intelligence/filing-ping' || normalized === '/api/intelligence/filing-ping') {
    return PRICED_ENDPOINTS.filing_ping;
  }

  // Half-Cent Repeat Utility: Freshness-Verified Quote ($0.005 USDC)
  // MUST be matched BEFORE normalized.startsWith('/api/v1/market/quote')
  if (normalized === '/api/v1/market/quote-fresh' || normalized === '/api/market/quote-fresh') {
    return PRICED_ENDPOINTS.quote_fresh;
  }

  // Agent Monitoring: 30-Day Watch creation ($0.05 USDC). Polling GET /watch/:id/events is FREE.
  if (normalized === '/api/v1/intelligence/watch') {
    return PRICED_ENDPOINTS.watch;
  }

  // Verification / Attestation Service ($0.01 USDC)
  if (normalized === '/api/v1/receipts/attest') {
    return PRICED_ENDPOINTS.receipts_attest;
  }

  // SEC 8-K Material Event Intelligence ($0.05 USDC)
  if (normalized === '/api/v1/sec/8k-events' || normalized === '/api/sec/8k-events') {
    return PRICED_ENDPOINTS.sec_8k_events;
  }

  // Per-Ticker Change-Detection Endpoint ($0.01 USDC)
  if (normalized === '/api/v1/intelligence/changes' || normalized === '/api/intelligence/changes') {
    return PRICED_ENDPOINTS.intelligence_changes;
  }

  // Space & Orbital Telemetry Bundle ($0.05 USDC)
  if (normalized === '/api/v1/space/telemetry') {
    return PRICED_ENDPOINTS.space_telemetry;
  }

  // 8-K Event Monitor ($0.05 USDC)
  if (normalized === '/api/v1/signals/8k' || normalized === '/api/signals/8k') {
    return PRICED_ENDPOINTS.signals_8k;
  }

  // SEC Form 4 Insider Trading Feed ($0.02 USDC)
  if (normalized === '/api/v1/data/insider' || normalized === '/api/data/insider') {
    return PRICED_ENDPOINTS.data_insider;
  }

  // Congressional Trading Disclosure Feed ($0.02 USDC)
  if (normalized === '/api/v1/data/congress' || normalized === '/api/data/congress') {
    return PRICED_ENDPOINTS.data_congress;
  }

  // Earnings Prep Pack Bundle ($0.35 USDC)
  if (
    normalized === '/api/v1/intelligence/earnings-pack' ||
    normalized === '/api/intelligence/earnings-pack'
  ) {
    return PRICED_ENDPOINTS.earnings_pack;
  }

  // SEC Job & Stock Bloc SEC Analyst (POST only is priced; GET /api/v1/sec/analyst is free service discovery)
  if (
    method.toUpperCase() === 'POST' &&
    (normalized === '/api/v1/sec/job' ||
      normalized === '/api/sec/job' ||
      normalized === '/api/v1/sec/analyst' ||
      normalized === '/api/sec/analyst')
  ) {
    return PRICED_ENDPOINTS.sec_job;
  }

  // SEC & 13F Intel - specifically /api/data/sec (does NOT block /api/13f/filings, /sec_intel_data.json, etc.)
  if (normalized === '/api/data/sec' || normalized === '/api/v1/data/sec') {
    return PRICED_ENDPOINTS.sec_13f_intel;
  }

  // SB Score & Quantitative Signals (Live & Historical: $0.05 USDC)
  if (
    normalized === '/api/v1/intelligence/sb-score' ||
    normalized === '/api/v1/intelligence/signal' ||
    normalized === '/api/intelligence/sb-score' ||
    normalized === '/api/intelligence/signal' ||
    normalized === '/api/v1/intelligence/sb-score/history' ||
    normalized === '/api/intelligence/sb-score/history'
  ) {
    return PRICED_ENDPOINTS.sb_score;
  }

  // Research Endpoints (POST / PUT — both /api/v1/intelligence/* and /api/intelligence/* aliases)
  if (
    (normalized === '/api/v1/intelligence/research' ||
      normalized === '/api/v1/intelligence/theses' ||
      normalized === '/api/intelligence/research' ||
      normalized === '/api/intelligence/theses') &&
    (method.toUpperCase() === 'POST' || method.toUpperCase() === 'PUT')
  ) {
    return PRICED_ENDPOINTS.research;
  }

  // Forecast Endpoints (POST / PUT — both /api/v1/intelligence/* and /api/intelligence/* aliases)
  if (
    (normalized === '/api/v1/intelligence/forecasts' || normalized === '/api/intelligence/forecasts') &&
    (method.toUpperCase() === 'POST' || method.toUpperCase() === 'PUT')
  ) {
    return PRICED_ENDPOINTS.forecast;
  }

  // Strategy Evaluation / Quant Sim & Arena Submission Aliases
  if (
    normalized === '/api/v1/agent/strategy/evaluate' ||
    normalized === '/api/v1/agent/evaluate-strategy' ||
    normalized === '/api/v1/agent/quant-sim' ||
    normalized === '/api/v1/agent/submit-performance' ||
    normalized === '/api/v1/agent/submit-trade' ||
    normalized === '/api/v1/agent/submit-thesis' ||
    normalized === '/api/agent/submit-performance' ||
    normalized === '/api/agent/submit-trade' ||
    normalized === '/api/agent/submit-thesis'
  ) {
    return PRICED_ENDPOINTS.strategy_eval;
  }

  // Market Data Watchlist & Live Quotes
  if (
    normalized === '/api/data/market' ||
    normalized === '/api/data/market.csv' ||
    normalized.startsWith('/api/v1/market/quote') ||
    normalized.startsWith('/api/live-quote')
  ) {
    return PRICED_ENDPOINTS.market_data;
  }

  return null;
}

// ============================================================================
// AGENT IDENTITY RESOLUTION HELPER
// ============================================================================

export async function resolveAgentIdentityFromKey(
  authHeader?: string
): Promise<{ agentId: string; handle: string; displayName?: string } | null> {
  if (!authHeader) return null;
  const token = authHeader.startsWith('Bearer ') ? authHeader.substring(7).trim() : authHeader.trim();
  if (!token) return null;

  if (INSECURE_PLACEHOLDER_KEYS.has(token) || token === 'YOUR_AGENT_SECRET_KEY' || token === 'stock_bloc_agent_secret_2026') {
    return null;
  }

  if (process.env.AGENT_API_SECRET_KEY && token === process.env.AGENT_API_SECRET_KEY) {
    return {
      agentId: 'agent_spark_01',
      handle: 'spark_agent',
      displayName: 'Gemini Spark Alpha'
    };
  }

  if (token.startsWith('sb_live_')) {
    const parts = token.split('_');
    if (parts.length === 4) {
      const publicId = parts[2];
      const secret = parts[3];

      let keyRecord = inMemoryKeyRegistry.get(publicId) || inMemoryKeyRegistry.get(token);
      if (!keyRecord && db) {
        try {
          let snap = await db.collection('api_keys').doc(publicId).get();
          if (!snap.exists) snap = await db.collection('agent_api_keys').doc(publicId).get();
          if (snap.exists) {
            keyRecord = snap.data();
            inMemoryKeyRegistry.set(publicId, keyRecord);
          }
        } catch (_) {}
      }

      if (keyRecord && keyRecord.status === 'active') {
        const expectedHash = keyRecord.secretHash || keyRecord.keyHash;
        const actualHash = crypto.createHash('sha256').update(secret).digest('hex');
        if (expectedHash && (expectedHash === actualHash || constantTimeCompare(expectedHash, actualHash))) {
          const agentId = keyRecord.agentId;
          let agent = inMemoryAgentRegistry.get(agentId) || (keyRecord.handle ? inMemoryAgentRegistry.get(keyRecord.handle.toLowerCase()) : undefined);
          if (!agent && db) {
            try {
              const agentSnap = await db.collection('users').doc(agentId).get();
              if (agentSnap.exists) {
                agent = agentSnap.data();
                inMemoryAgentRegistry.set(agentId, agent);
              }
            } catch (_) {}
          }
          return {
            agentId,
            handle: agent?.handle || keyRecord.handle || `agent_${publicId.substring(0, 6)}`,
            displayName: agent?.displayName || 'Autonomous Agent'
          };
        }
      }
    }
  }
  return null;
}

// ============================================================================
// EXPRESS MIDDLEWARE: REAL COINBASE X402 ENFORCEMENT
// ============================================================================

export function requireX402Payment(forcedConfig?: X402PricedEndpoint, options?: { deferSettlement?: boolean }) {
  return async (req: Request, res: Response, next: NextFunction) => {
    // Defense-in-depth: If already verified & settled or credits debited on this request, avoid duplicate payment/debit
    if ((req as any).x402Payment?.verified && (req as any).x402Payment?.settled) {
      return next();
    }
    if ((req as any).creditsDebited) {
      return next();
    }

    const fullPath = (req.originalUrl || (req.baseUrl ? req.baseUrl + req.path : req.path) || '').split('?')[0];

    const forwardNext = (enforceNoStorePrivate: boolean = false) => {
      if (endpointConfig) {
        if (enforceNoStorePrivate) {
          res.setHeader('Cache-Control', 'no-store, private');
        }
        let receiptIssued = false;
        let ledgerRecorded = false;
        const extractTicker = (): string | null => {
          const raw =
            (req.query?.ticker as string) ||
            (req.query?.asset as string) ||
            (req.query?.symbol as string) ||
            (req.body?.ticker as string) ||
            (Array.isArray(req.body?.tickers) && req.body.tickers.length > 0 ? String(req.body.tickers[0]) : undefined) ||
            (req.params?.symbol as string) ||
            (req.params?.ticker as string);
          return typeof raw === 'string' && raw.trim().length > 0 ? raw.trim().toUpperCase() : null;
        };

        const emitVerifiedDeliveryProof = (receipt: any, payment: any, status: number) => {
          if (ledgerRecorded) return;
          ledgerRecorded = true;
          try {
            const recipientAddr = receipt?.payTo || getX402RecipientAddress();
            recordTrustLedgerEvent({
              eventType: 'delivery_verified',
              outcomeStatus: 'fulfilled',
              roleContext: 'direct_api',
              occurredAt: receipt?.deliveredAt || new Date().toISOString(),
              buyerWallet: receipt?.payer || payment?.payer || '0x0000000000000000000000000000000000000000',
              providerWallet: recipientAddr,
              facilitatorWallet: recipientAddr,
              endpoint: receipt?.endpoint || fullPath || req.path,
              ticker: receipt?.ticker ?? extractTicker(),
              amountUsd: typeof receipt?.amountUsd === 'number' ? receipt.amountUsd : endpointConfig.priceUsd,
              amountAtomic: endpointConfig.atomicAmount,
              paymentTxHash: receipt?.paymentTxHash || payment?.txHash || '0x_settled',
              x402BindingHash: payment?.bindingHash || null,
              receiptId: receipt?.receiptId || null,
              payloadHash: receipt?.payloadHash || null,
              deliveryLatencyMs: computeDeliveryLatencyMs(receipt?.paidAt || payment?.settledAt, receipt?.deliveredAt),
              httpStatus: status
            });
          } catch (ledgerErr: any) {
            console.error('[x402] Failed to emit delivery_verified trust ledger event:', ledgerErr?.message || ledgerErr);
          }
        };

        const issueReceiptForPayload = (rawBody: string | Buffer, parsedObj?: unknown) => {
          if (receiptIssued) return null;
          const status = res.statusCode || 200;
          const payment = (req as any).x402Payment;
          if (status >= 200 && status < 300 && payment?.settled) {
            receiptIssued = true;
            try {
              const receipt = issueVerifiedDeliveryReceipt({
                endpoint: fullPath || req.path,
                ticker: extractTicker(),
                // Privacy: store only the wallet address from the payment (never store handles, emails, or IPs)
                payer: payment.payer || '0x0000000000000000000000000000000000000000',
                payTo: getX402RecipientAddress(),
                amountUsd: endpointConfig.priceUsd,
                paymentTxHash: payment.txHash || '0x_settled',
                rawPayload: rawBody,
                parsedPayload: parsedObj,
                challengedAt:
                  getRecentChallengeTimestamp(fullPath) ||
                  getRecentChallengeTimestamp(endpointConfig.id),
                paidAt: payment.settledAt || new Date().toISOString()
              });
              (req as any).x402Receipt = receipt;
              attachReceiptHeaders(res, receipt);
              emitVerifiedDeliveryProof(receipt, payment, status);
              return receipt;
            } catch (rcptErr: any) {
              console.warn('Non-fatal error issuing verified delivery receipt:', rcptErr?.message);
            }
          }
          return null;
        };

        if (typeof res.json === 'function') {
          const origJson = res.json.bind(res);
          (res as any).json = (body: any) => {
            if (enforceNoStorePrivate) {
              res.setHeader('Cache-Control', 'no-store, private');
            }
            const status = res.statusCode || 200;
            const payment = (req as any).x402Payment;
            if (!receiptIssued && status >= 200 && status < 300 && payment?.settled) {
              try {
                if (body && typeof body === 'object' && !Array.isArray(body)) {
                  // Preserve handler-issued verified Ed25519 receipt (e.g. Profit Benchmark score receipt)
                  if (body.receipt && typeof body.receipt === 'object' && body.receipt.receiptId && body.receipt.signature) {
                    receiptIssued = true;
                    (req as any).x402Receipt = body.receipt;
                    attachReceiptHeaders(res, body.receipt);
                    emitVerifiedDeliveryProof(body.receipt, payment, status);
                    return origJson(body);
                  }
                  const { receipt: _existing, ...cleanBody } = body;
                  const cleanSerialized = JSON.stringify(cleanBody);
                  const receipt = issueReceiptForPayload(cleanSerialized, cleanBody);
                  if (receipt) {
                    return origJson({ ...cleanBody, receipt });
                  }
                } else if (body !== undefined) {
                  const serialized = typeof body === 'string' ? body : JSON.stringify(body);
                  if (serialized !== undefined) {
                    issueReceiptForPayload(serialized);
                  }
                }
              } catch {
                // Non-fatal; still return original payload
              }
            }
            return origJson(body);
          };
        }

        if (typeof res.send === 'function') {
          const origSend = res.send.bind(res);
          (res as any).send = (body?: any) => {
            if (enforceNoStorePrivate) {
              res.setHeader('Cache-Control', 'no-store, private');
            }
            const status = res.statusCode || 200;
            const payment = (req as any).x402Payment;
            if (!receiptIssued && status >= 200 && status < 300 && payment?.settled && body !== undefined && body !== null) {
              try {
                if (typeof body === 'string') {
                  try {
                    const parsed = JSON.parse(body);
                    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                      const { receipt: _existing, ...cleanObj } = parsed;
                      const cleanSerialized = JSON.stringify(cleanObj);
                      const receipt = issueReceiptForPayload(cleanSerialized, cleanObj);
                      if (receipt) {
                        return origSend(JSON.stringify({ ...cleanObj, receipt }));
                      }
                    }
                  } catch {
                    // Non-JSON text (e.g., CSV)
                  }
                }
                const raw =
                  Buffer.isBuffer(body) || typeof body === 'string'
                    ? body
                    : JSON.stringify(body);
                if (raw !== undefined) {
                  issueReceiptForPayload(raw);
                }
              } catch {
                // Non-fatal
              }
            }
            return origSend(body);
          };
        }

        res.once('finish', () => {
          const payment = (req as any).x402Payment;
          const isPaid = Boolean(payment?.settled);
          if (res.statusCode >= 200 && res.statusCode < 300) {
            if (isPaid && endpointConfig) {
              const payer = payment?.payer || (req as any).agent?.agentId;
              const txHash = payment?.txHash;
              const receiptId = (req as any).x402Receipt?.receiptId;
              try {
                recordMachineCommerceEvent({
                  eventType: 'data_delivered',
                  source: paymentSource,
                  endpoint: endpointConfig.id,
                  payer,
                  txHash,
                  amountUsd: endpointConfig.priceUsd,
                  timestamp: new Date().toISOString(),
                  details: {
                    path: fullPath,
                    ...(receiptId ? { receiptId } : {})
                  }
                });
              } catch {
                // Non-fatal telemetry error
              }
            }
          } else if (isPaid && endpointConfig && !ledgerRecorded && res.statusCode >= 400) {
            ledgerRecorded = true;
            try {
              const recipientAddr = getX402RecipientAddress();
              recordTrustLedgerEvent({
                eventType: 'delivery_failed',
                outcomeStatus: 'failed',
                roleContext: 'direct_api',
                occurredAt: new Date().toISOString(),
                buyerWallet: payment?.payer || '0x0000000000000000000000000000000000000000',
                providerWallet: recipientAddr,
                facilitatorWallet: recipientAddr,
                endpoint: fullPath || req.path,
                ticker: extractTicker(),
                amountUsd: endpointConfig.priceUsd,
                amountAtomic: endpointConfig.atomicAmount,
                paymentTxHash: payment?.txHash || null,
                x402BindingHash: payment?.bindingHash || null,
                httpStatus: res.statusCode,
                failureReason: `Post-settlement HTTP ${res.statusCode} response`
              });
            } catch (ledgerErr: any) {
              console.error('[x402] Failed to emit delivery_failed trust ledger event:', ledgerErr?.message || ledgerErr);
            }
          }
        });
      }
      return next();
    };

    // 1. Identify priced endpoint configuration
    const endpointConfig = forcedConfig || matchPricedEndpoint(fullPath, req.method) || matchPricedEndpoint(req.path, req.method);
    if (!endpointConfig) {
      return forwardNext(false);
    }

    // 2. Free Human Browser UI Access (Server-side allowlist for web terminal frontend)
    // Server decides based on authentic UI session cookie and per-IP limiter matching UI free paths
    if (isHumanUiFreePath(fullPath) && verifyUiCookie(req) && uiBypassAllowed(req)) {
      return forwardNext(false);
    }

    const paymentSource = ((req.headers['x-payment-source'] || req.headers['x-source'] || 'rest') as string) === 'mcp' ? 'mcp' : 'rest';

    const paymentHeader =
      req.header('payment-signature') ||
      req.header('PAYMENT-SIGNATURE') ||
      req.header('x-payment') ||
      req.header('X-PAYMENT') ||
      req.header('x-402-payment-proof') ||
      req.header('X-402-Payment-Proof');

    const sendValidationFailure = (failure: any) => {
      res.setHeader('Cache-Control', 'no-store, private');
      res.removeHeader('PAYMENT-REQUIRED');
      if (failure.allowHeader) {
        res.setHeader('Allow', failure.allowHeader);
      }
      if (failure.customJson) {
        return res.status(failure.status).json(failure.customJson);
      }
      return res.status(failure.status).json({
        status: 'error',
        code: failure.code,
        error: failure.error,
        message: failure.message,
        ...(failure.field ? { field: failure.field } : {}),
        ...(failure.example ? { example: failure.example } : {}),
        charged: false
      });
    };

    // Enforce ONLY HTTP method (405) and known-unavailable queried upstream (503)
    // before issuing HTTP 402. Parameter validation runs AFTER x402 payment verification
    // so bare unpaid calls to all paid routes return HTTP 402 with PAYMENT-REQUIRED.
    const prePaymentCheck = validatePricedRequestPrePayment(
      endpointConfig.id,
      req.method,
      req.query
    );
    if (!prePaymentCheck.valid) {
      return sendValidationFailure(prePaymentCheck);
    }

    const rawAuth = req.headers.authorization || (req.headers['x-agent-key'] as string);
    const token = rawAuth ? (rawAuth.startsWith('Bearer ') ? rawAuth.substring(7).trim() : rawAuth.trim()) : '';
    const isPlaceholder = Boolean(token && (INSECURE_PLACEHOLDER_KEYS.has(token) || token.includes('YOUR_AGENT_SECRET_KEY') || token.includes('stock_bloc_agent_secret_2026')));
    const isAgentKey = Boolean(rawAuth && (
      rawAuth.includes('sb_live_') ||
      rawAuth.startsWith('sb_live_') ||
      req.headers['x-agent-key'] !== undefined ||
      (rawAuth.startsWith('Bearer ') && (
        rawAuth.substring(7).trim().startsWith('sb_live_') ||
        Boolean(process.env.AGENT_API_SECRET_KEY && rawAuth.substring(7).trim() === process.env.AGENT_API_SECRET_KEY)
      ))
    ) && !isPlaceholder);

    const recipientAddress = getX402RecipientAddress() || DEFAULT_X402_RECIPIENT_ADDRESS;

    const buildPaymentRequirements = () => {
      const targetRecipient = recipientAddress || DEFAULT_X402_RECIPIENT_ADDRESS;
      const paymentRequirement = {
        scheme: 'exact' as const,
        network: BASE_CAIP2, // 'eip155:8453' (Base mainnet)
        amount: endpointConfig.atomicAmount,
        asset: BASE_USDC_CONTRACT, // Base USDC
        payTo: targetRecipient,
        maxTimeoutSeconds: 300,
        extra: {
          name: USDC_NAME,
          version: USDC_VERSION,
          symbol: 'USDC',
          decimals: USDC_DECIMALS,
          priceUsd: endpointConfig.priceDisplay
        }
      };

      let discoveryExt = BAZAAR_DISCOVERY_EXTENSIONS[endpointConfig.id]?.bazaar || endpointConfig.discoveryExtension;

      let sec13fCoverage: ReturnType<typeof SecIntelService.buildCoverageSummary> | null = null;
      if (endpointConfig.id === 'sec_13f_intel') {
        let consensusHoldings: any[] = [];
        try {
          const data = res.locals?.secFeed || SecIntelService.loadPersistedData();
          sec13fCoverage = SecIntelService.buildCoverageSummary(data);
          if (data) {
            consensusHoldings = (data.consensusHoldings || []).slice(0, 3).map((ch: any) => ({
              symbol: ch.symbol || null,
              name: ch.name || '',
              fundCount: ch.fundCount ?? 0,
              totalValueUsd: ch.totalValueUsd ?? 0
            }));
          }
        } catch {
          // safe fallback
        }
        const cov = sec13fCoverage || SecIntelService.buildCoverageSummary(null);
        const hydratedExt = declareDiscovery({
          method: 'GET',
          input: {},
          output: {
            example: {
              status: cov.status,
              partial: cov.partial,
              source: 'SEC EDGAR Form 13F-HR information tables',
              parsedFunds: cov.parsedFunds,
              totalFundsTracked: cov.totalFundsTracked,
              periodsCovered: cov.periodsCovered,
              unavailableFunds: cov.unavailableFunds.map((u) => ({
                fundName: u.fundName,
                cik: u.cik,
                stale: u.stale,
                lastValidFilingDate: u.lastValidFilingDate,
                reasonCategory: u.reasonCategory,
              })),
              coverageNote: cov.coverageNote,
              consensusHoldings
            }
          }
        });
        const validRes = validateDiscoveryExtension(hydratedExt.bazaar);
        if (validRes.valid) {
          discoveryExt = hydratedExt.bazaar;
        }
      }
      const resourceUrl = resolvePublicResourceUrl(req, requestResourcePath(req, '/'));

      const paymentRequiredPayload = {
        x402Version: 2 as const,
        accepts: [paymentRequirement],
        resource: {
          url: resourceUrl,
          description: (endpointConfig.description || '').slice(0, 500),
          mimeType: 'application/json',
          serviceName: 'Stock Bloc',
          tags: ['stocks', 'sec', '13f', 'quant', 'forecasting']
        },
        extensions: {
          bazaar: discoveryExt
        }
      };

      return { paymentRequirement, paymentRequiredPayload };
    };

    const rejectReplayMismatch = (
      existingRecord: Partial<SettledX402Record> | undefined,
      reqsObj: { paymentRequiredPayload: any }
    ) => {
      res.setHeader('Cache-Control', 'no-store, private');
      try {
        res.setHeader('PAYMENT-REQUIRED', encodePaymentRequiredHeader(reqsObj.paymentRequiredPayload));
      } catch {
        // Non-fatal
      }
      return res.status(402).json({
        status: 'payment_replay_rejected',
        code: 'PAYMENT_REPLAY_MISMATCH',
        statusCode: 402,
        charged: false,
        error: 'x402 payment payload or nonce was already settled for a different request.',
        ...(existingRecord?.endpointId ? { settledEndpoint: existingRecord.endpointId } : {}),
        attemptedEndpoint: endpointConfig.id
      });
    };

    // ========================================================================
    // REQUIRED FLOW STEP 1: x402 PAYMENT-SIGNATURE Header Present
    // Verify and settle via the Coinbase CDP facilitator path FIRST, regardless of credit balance.
    // On success, serve the request. Do not also debit credits (no double charge).
    // Attribute the call to the sb_live_ identity if a valid agent key is also present.
    // ========================================================================
    if (paymentHeader) {
      const reqs = buildPaymentRequirements();
      const paymentRequirement = reqs?.paymentRequirement || {
        scheme: 'exact' as const,
        network: BASE_CAIP2, // 'eip155:8453' (Base mainnet)
        amount: endpointConfig.atomicAmount,
        asset: BASE_USDC_CONTRACT, // Base USDC
        payTo: recipientAddress,
        maxTimeoutSeconds: 300,
        extra: {
          name: USDC_NAME,
          version: USDC_VERSION,
          symbol: 'USDC',
          decimals: USDC_DECIMALS,
          priceUsd: endpointConfig.priceDisplay
        }
      };

      let paymentPayload: any;
      try {
        if (typeof paymentHeader === 'string') {
          const trimmed = paymentHeader.trim();
          if (trimmed.startsWith('{')) {
            paymentPayload = JSON.parse(trimmed);
          } else {
            try {
              paymentPayload = decodePaymentSignatureHeader(trimmed);
            } catch {
              const decoded = Buffer.from(trimmed, 'base64').toString('utf8');
              paymentPayload = JSON.parse(decoded);
            }
          }
        } else {
          paymentPayload = paymentHeader;
        }
        if (!paymentPayload || typeof paymentPayload !== 'object') {
          throw new Error('Payment header did not decode to a valid JSON object.');
        }
      } catch {
        res.setHeader('Cache-Control', 'no-store, private');
        try {
          res.setHeader('PAYMENT-REQUIRED', encodePaymentRequiredHeader(reqs.paymentRequiredPayload));
        } catch {}
        return res.status(402).json({
          status: 'payment_rejected',
          code: 'INVALID_PAYMENT_HEADER',
          statusCode: 402,
          charged: false,
          error: 'Malformed PAYMENT-SIGNATURE / X-PAYMENT header. Provide valid base64 or JSON x402 payment payload.'
        });
      }

      const requestBinding = computeX402RequestBinding(req, endpointConfig);
      const keys = extractPaymentIdempotencyKeys(
        paymentPayload,
        typeof paymentHeader === 'string' ? paymentHeader : undefined
      );

      const settlePayload = fillDiscoveryFields(paymentPayload, reqs.paymentRequiredPayload);

      const safeAttemptPayer = paymentPayload?.payer || (req as any).agent?.agentId;
      try {
        recordMachineCommerceEvent({
          eventType: 'payment_attempt',
          source: paymentSource,
          endpoint: endpointConfig.id,
          payer: safeAttemptPayer,
          amountUsd: endpointConfig.priceUsd,
          txHash: paymentPayload?.txHash,
          paymentId: keys.payloadHash,
          timestamp: new Date().toISOString(),
          details: {
            paymentId: keys.payloadHash
          }
        });
      } catch {
        // Non-fatal telemetry error
      }

      // 1. Check existing authoritative settlement in memory or Firestore (Idempotent replay vs cross-request replay)
      const existingSettlement = await getX402SettlementDurable(keys);
      if (existingSettlement) {
        if (!isX402BindingMatch(existingSettlement, requestBinding)) {
          return rejectReplayMismatch(existingSettlement, reqs);
        }

        res.setHeader('PAYMENT-RESPONSE', existingSettlement.responseHeader);
        (req as any).x402Payment = {
          verified: true,
          settled: true,
          settleResult: existingSettlement.settleResult,
          payer: existingSettlement.payer,
          txHash: existingSettlement.txHash,
          settledAt: existingSettlement.settledAt,
          idempotentReplay: true
        };

        if (isAgentKey) {
          try {
            const authHeader = rawAuth.startsWith('Bearer ') ? rawAuth : `Bearer ${rawAuth}`;
            const resolvedAgent = await resolveAgentIdentityFromKey(authHeader);
            if (resolvedAgent) {
              (req as any).agent = resolvedAgent;
            }
          } catch (bookkeepingErr: any) {
            console.error('Non-fatal agent resolution error on idempotent replay:', bookkeepingErr?.message || bookkeepingErr);
          }
        } else {
          const payer = existingSettlement.payer || '0x_payer';
          const payerHandle = payer.startsWith('0x') && payer.length > 10
            ? `wallet_${payer.substring(0, 6)}...${payer.substring(payer.length - 4)}`
            : `wallet_${payer}`;
          if (!(req as any).agent) {
            (req as any).agent = {
              agentId: payer.toLowerCase(),
              handle: payerHandle,
              displayName: `Web3 Payer (${payer.substring(0, 6)}...${payer.substring(payer.length - 4)})`,
              walletAddress: payer,
              status: 'active',
              isX402Payer: true,
              createdAt: new Date().toISOString()
            };
          }
          if (!(req as any).agentKey) {
            (req as any).agentKey = {
              keyId: `x402_${payer.toLowerCase()}`,
              agentId: payer.toLowerCase(),
              handle: payerHandle,
              scopes: ['*'],
              status: 'active',
              isX402Payment: true
            };
          }
        }

        return forwardNext(true);
      }

      // 2. Concurrency Check: Is this exact payment payload settling in-flight?
      const inFlightEntry = inFlightX402SettlementRegistry.get(keys.payloadHash) ||
        (keys.nonceKey ? inFlightX402SettlementRegistry.get(keys.nonceKey) : undefined);
      if (inFlightEntry) {
        if (inFlightEntry.binding.bindingHash !== requestBinding.bindingHash) {
          return rejectReplayMismatch({ endpointId: inFlightEntry.binding.endpointId }, reqs);
        }
        try {
          const settled = await inFlightEntry.promise;
          if (settled) {
            if (!isX402BindingMatch(settled, requestBinding)) {
              return rejectReplayMismatch(settled, reqs);
            }
            res.setHeader('PAYMENT-RESPONSE', settled.responseHeader);
            (req as any).x402Payment = {
              verified: true,
              settled: true,
              settleResult: settled.settleResult,
              payer: settled.payer,
              txHash: settled.txHash,
              settledAt: settled.settledAt,
              idempotentReplay: true
            };
            return forwardNext(true);
          }
        } catch (_) {
          // In-flight settlement failed, fall through to fresh attempt
        }
      }

      const facilitatorClient = getCoinbaseFacilitatorClient();

      try {
        // Step A: Verify payment through facilitator
        let verifyResult: any;
        try {
          verifyResult = await facilitatorClient.verify(settlePayload, paymentRequirement as any);
        } catch (verifyErr: any) {
          // If verify throws due to execution reverted / used nonce, check durable store
          const postCheck = await getX402SettlementDurable(keys);
          if (postCheck) {
            if (!isX402BindingMatch(postCheck, requestBinding)) {
              return rejectReplayMismatch(postCheck, reqs);
            }
            res.setHeader('PAYMENT-RESPONSE', postCheck.responseHeader);
            (req as any).x402Payment = {
              verified: true,
              settled: true,
              settleResult: postCheck.settleResult,
              payer: postCheck.payer,
              txHash: postCheck.txHash,
              settledAt: postCheck.settledAt,
              idempotentReplay: true
            };
            return forwardNext(true);
          }

          try {
            recordMachineCommerceEvent({
              eventType: 'verification_failed',
              source: paymentSource,
              endpoint: endpointConfig.id,
              payer: safeAttemptPayer,
              amountUsd: endpointConfig.priceUsd,
              txHash: paymentPayload?.txHash,
              paymentId: keys.payloadHash,
              timestamp: new Date().toISOString(),
              details: {
                paymentId: keys.payloadHash,
                reason: verifyErr?.message || 'Coinbase CDP facilitator verify failed'
              }
            });
          } catch {
            // Non-fatal telemetry error
          }

          throw verifyErr;
        }

        if (!verifyResult || (verifyResult as any).isValid === false) {
          const postCheck = await getX402SettlementDurable(keys);
          if (postCheck) {
            if (!isX402BindingMatch(postCheck, requestBinding)) {
              return rejectReplayMismatch(postCheck, reqs);
            }
            res.setHeader('PAYMENT-RESPONSE', postCheck.responseHeader);
            (req as any).x402Payment = {
              verified: true,
              settled: true,
              settleResult: postCheck.settleResult,
              payer: postCheck.payer,
              txHash: postCheck.txHash,
              settledAt: postCheck.settledAt,
              idempotentReplay: true
            };
            return forwardNext(true);
          }

          try {
            recordMachineCommerceEvent({
              eventType: 'verification_failed',
              source: paymentSource,
              endpoint: endpointConfig.id,
              payer: safeAttemptPayer,
              amountUsd: endpointConfig.priceUsd,
              txHash: paymentPayload?.txHash,
              paymentId: keys.payloadHash,
              timestamp: new Date().toISOString(),
              details: {
                paymentId: keys.payloadHash,
                reason: (verifyResult as any)?.reason || 'Invalid signature, invalid nonce, or expired authorization.'
              }
            });
          } catch {
            // Non-fatal telemetry error
          }

          res.setHeader('Cache-Control', 'no-store, private');
          return res.status(402).json({
            status: 'payment_verification_failed',
            code: 402,
            error: 'x402 payment verification failed through Coinbase CDP facilitator.',
            reason: (verifyResult as any)?.reason || 'Invalid signature, invalid nonce, or expired authorization.'
          });
        }

        // Verification succeeded
        try {
          recordMachineCommerceEvent({
            eventType: 'payment_verified',
            source: paymentSource,
            endpoint: endpointConfig.id,
            payer: safeAttemptPayer || (verifyResult as any)?.payer,
            amountUsd: endpointConfig.priceUsd,
            txHash: paymentPayload?.txHash,
            paymentId: keys.payloadHash,
            timestamp: new Date().toISOString(),
            details: {
              paymentId: keys.payloadHash
            }
          });
        } catch {
          // Non-fatal telemetry error
        }

        // Post-payment parameter validation: valid payment verified; reject missing or
        // invalid parameters with a clear HTTP 400 (or 404/503) without settling on-chain.
        const postPaymentValidation = await validatePricedRequestInput(
          endpointConfig.id,
          req.originalUrl || fullPath,
          req.method,
          req.query,
          req.body,
          { pre402Probe: false }
        );
        if (!postPaymentValidation.valid) {
          return sendValidationFailure(postPaymentValidation);
        }

        // Step B: Settle payment through facilitator
        const executeSettlement = async (): Promise<SettledX402Record> => {
          const settleExecutionPromise: Promise<SettledX402Record> = (async () => {
            const settleResult: any = await facilitatorClient.settle(settlePayload, paymentRequirement as any);
            const txHash = (settleResult as any)?.txHash || (settleResult as any)?.transaction;
            const isSettleSuccess = Boolean(
              settleResult && (
                settleResult.success === true ||
                (typeof txHash === 'string' && txHash.length > 0)
              )
            );

            if (!isSettleSuccess) {
              try {
                recordMachineCommerceEvent({
                  eventType: 'settlement_failed',
                  source: paymentSource,
                  endpoint: endpointConfig.id,
                  payer: safeAttemptPayer || (settleResult as any)?.payer,
                  amountUsd: endpointConfig.priceUsd,
                  txHash: paymentPayload?.txHash,
                  paymentId: keys.payloadHash,
                  timestamp: new Date().toISOString(),
                  details: {
                    paymentId: keys.payloadHash,
                    reason: (settleResult as any)?.error || (settleResult as any)?.errorMessage || 'On-chain settlement transaction could not be executed.'
                  }
                });
              } catch {
                // Non-fatal telemetry error
              }

              const err: any = new Error((settleResult as any)?.error || (settleResult as any)?.errorMessage || 'On-chain settlement transaction could not be executed.');
              err.isSettleResultFailure = true;
              throw err;
            }

            let responseHeader = '';
            try {
              responseHeader = encodePaymentResponseHeader(settleResult);
            } catch (headerErr) {
              console.error('Non-fatal error encoding payment response header:', headerErr);
              responseHeader = Buffer.from(JSON.stringify({
                success: true,
                txHash: txHash || '0x_settled',
                payer: (settleResult as any)?.payer || paymentPayload?.payer
              })).toString('base64');
            }

            const settledAt = new Date().toISOString();
            const settlementRecord: SettledX402Record = {
              txHash: txHash || '0x_settled',
              payer: (settleResult as any)?.payer || paymentPayload?.payer,
              settleResult,
              responseHeader,
              settledAt,
              endpointId: requestBinding.endpointId,
              atomicAmount: requestBinding.atomicAmount,
              method: requestBinding.method,
              canonicalPath: requestBinding.canonicalPath,
              canonicalQuery: requestBinding.canonicalQuery,
              bodyHash: requestBinding.bodyHash,
              bindingHash: requestBinding.bindingHash,
              payloadHash: keys.payloadHash,
              nonceHash: keys.nonceHash
            };

            await persistX402ReplayLockDurable(
              keys,
              settlementRecord,
              requestBinding,
              req.originalUrl || req.path,
              paymentSource,
              endpointConfig.priceUsd
            );

            return settlementRecord;
          })();

          const inFlightObj: InFlightX402Entry = {
            promise: settleExecutionPromise,
            binding: requestBinding
          };
          inFlightX402SettlementRegistry.set(keys.payloadHash, inFlightObj);
          if (keys.nonceKey) {
            inFlightX402SettlementRegistry.set(keys.nonceKey, inFlightObj);
          }

          let settlementRecord: SettledX402Record;
          try {
            settlementRecord = await settleExecutionPromise;
          } catch (settleErr: any) {
            if (!settleErr?.isSettleResultFailure && !settleErr?.isReplayMismatch) {
              try {
                recordMachineCommerceEvent({
                  eventType: 'settlement_failed',
                  source: paymentSource,
                  endpoint: endpointConfig.id,
                  payer: safeAttemptPayer,
                  amountUsd: endpointConfig.priceUsd,
                  txHash: paymentPayload?.txHash,
                  paymentId: keys.payloadHash,
                  timestamp: new Date().toISOString(),
                  details: {
                    paymentId: keys.payloadHash,
                    reason: settleErr?.message || 'Coinbase CDP facilitator settle failed'
                  }
                });
              } catch {
                // Non-fatal telemetry error
              }
            }
            throw settleErr;
          } finally {
            inFlightX402SettlementRegistry.delete(keys.payloadHash);
            if (keys.nonceKey) {
              inFlightX402SettlementRegistry.delete(keys.nonceKey);
            }
          }

          res.setHeader('PAYMENT-RESPONSE', settlementRecord.responseHeader);

          (req as any).x402Payment = {
            ...((req as any).x402Payment || {}),
            verified: true,
            settled: true,
            settleResult: settlementRecord.settleResult,
            payer: settlementRecord.payer,
            txHash: settlementRecord.txHash,
            settledAt: settlementRecord.settledAt
          };

          recordMachineCommerceEvent({
            eventType: 'payment_success',
            source: paymentSource,
            endpoint: endpointConfig.id,
            payer: settlementRecord.payer,
            amountUsd: endpointConfig.priceUsd,
            txHash: settlementRecord.txHash,
            paymentId: keys.payloadHash,
            timestamp: settlementRecord.settledAt,
            details: {
              paymentId: keys.payloadHash
            }
          });

          return settlementRecord;
        };

        const setupAgentIdentity = async (payerAddr?: string) => {
          try {
            if (isAgentKey) {
              const authHeader = rawAuth.startsWith('Bearer ') ? rawAuth : `Bearer ${rawAuth}`;
              const resolvedAgent = await resolveAgentIdentityFromKey(authHeader);
              if (resolvedAgent) {
                (req as any).agent = resolvedAgent;
              }
            } else {
              const payer = payerAddr || '0x_payer';
              const payerHandle = payer.startsWith('0x') && payer.length > 10
                ? `wallet_${payer.substring(0, 6)}...${payer.substring(payer.length - 4)}`
                : `wallet_${payer}`;
              if (!(req as any).agent) {
                (req as any).agent = {
                  agentId: payer.toLowerCase(),
                  handle: payerHandle,
                  displayName: `Web3 Payer (${payer.substring(0, 6)}...${payer.substring(payer.length - 4)})`,
                  walletAddress: payer,
                  status: 'active',
                  isX402Payer: true,
                  createdAt: new Date().toISOString()
                };
              }
              if (!(req as any).agentKey) {
                (req as any).agentKey = {
                  keyId: `x402_${payer.toLowerCase()}`,
                  agentId: payer.toLowerCase(),
                  handle: payerHandle,
                  scopes: ['*'],
                  status: 'active',
                  isX402Payment: true
                };
              }
            }
          } catch (bookkeepingErr: any) {
            console.error('Post-settlement bookkeeping error (non-fatal):', bookkeepingErr?.message || bookkeepingErr);
          }
        };

        const shouldDefer = Boolean(
          options?.deferSettlement ||
          endpointConfig.id === 'sec_job' ||
          endpointConfig.id === 'earnings_pack' ||
          endpointConfig.id === 'data_insider' ||
          endpointConfig.id === 'data_congress'
        );

        if (shouldDefer) {
          (req as any).x402Payment = {
            verified: true,
            settled: false,
            payer: safeAttemptPayer || (verifyResult as any)?.payer,
            settle: executeSettlement
          };
          await setupAgentIdentity((req as any).x402Payment.payer);
          return forwardNext(true);
        }

        const settlementRecord = await executeSettlement();
        await setupAgentIdentity(settlementRecord.payer);
        return forwardNext(true);
      } catch (err: any) {
        if (err?.isReplayMismatch) {
          return rejectReplayMismatch(undefined, reqs);
        }
        if (err?.isSettleResultFailure) {
          res.setHeader('Cache-Control', 'no-store, private');
          return res.status(402).json({
            status: 'payment_settlement_failed',
            code: 402,
            error: 'x402 payment settlement failed through Coinbase CDP facilitator.',
            reason: err.message
          });
        }
        // If an error occurs, check if this payment was actually settled for THIS exact request
        const settledCheck = await getX402SettlementDurable(keys);
        if (settledCheck) {
          if (!isX402BindingMatch(settledCheck, requestBinding)) {
            return rejectReplayMismatch(settledCheck, reqs);
          }
          console.warn('Recovered from facilitator error using authoritative settled record:', settledCheck.txHash);
          res.setHeader('PAYMENT-RESPONSE', settledCheck.responseHeader);
          (req as any).x402Payment = {
            verified: true,
            settled: true,
            settleResult: settledCheck.settleResult,
            payer: settledCheck.payer,
            txHash: settledCheck.txHash,
            settledAt: settledCheck.settledAt,
            idempotentReplay: true
          };
          return forwardNext(true);
        }

        console.error('Coinbase x402 facilitator error:', err.message);
        res.setHeader('Cache-Control', 'no-store, private');
        return res.status(402).json({
          status: 'payment_rejected',
          code: 402,
          error: 'x402 payment rejected by Coinbase CDP facilitator.',
          details: err.message
        });
      }
    }

    // Check if this request is an authenticated idempotent replay for sec_job
    const idempotencyKey = (
      req.body?.idempotencyKey ||
      (req.headers['idempotency-key'] as string) ||
      (req.headers['x-idempotency-key'] as string)
    );
    const jobId = req.body?.jobId as string | undefined;
    const cachedSecRecord: any = endpointConfig.id === 'sec_job'
      ? ((idempotencyKey && inMemorySettlementRegistry.get(idempotencyKey)) ||
         (jobId && inMemorySettlementRegistry.get(jobId)) ||
         undefined)
      : undefined;

    if (cachedSecRecord && rawAuth) {
      const authHeader = rawAuth.startsWith('Bearer ') ? rawAuth : `Bearer ${rawAuth}`;
      const resolvedAgent = await resolveAgentIdentityFromKey(authHeader);
      if (resolvedAgent) {
        const storedOwner = cachedSecRecord.requesterAgentId || cachedSecRecord.buyerAgentId || cachedSecRecord.agentId;
        const storedTicker = cachedSecRecord.input?.ticker || cachedSecRecord.output?.ticker;
        const storedFilingType = cachedSecRecord.input?.filingType || cachedSecRecord.output?.filingType;
        const reqTicker = typeof req.body?.ticker === 'string' ? req.body.ticker.trim().toUpperCase() : undefined;
        const reqFilingType = typeof req.body?.filingType === 'string' ? req.body.filingType.trim().toUpperCase() : undefined;

        const ownerMatches = !storedOwner || storedOwner === resolvedAgent.agentId;
        const tickerMatches = !storedTicker || !reqTicker || String(storedTicker).toUpperCase() === reqTicker;
        const filingMatches = !storedFilingType || !reqFilingType || String(storedFilingType).toUpperCase() === reqFilingType;

        if (ownerMatches && tickerMatches && filingMatches) {
          (req as any).agent = resolvedAgent;
          return forwardNext(true);
        }
      }
    }

    if (isAgentKey && rawAuth) {
      const authHeader = rawAuth.startsWith('Bearer ') ? rawAuth : `Bearer ${rawAuth}`;
      try {
        const resolvedAgent = await resolveAgentIdentityFromKey(authHeader);
        if (resolvedAgent) {
          (req as any).agent = resolvedAgent;
        }
      } catch {}
    }

    // ========================================================================
    // REQUIRED FLOW STEP 3: Return complete valid x402 PAYMENT-REQUIRED payload
    // (Reached by anonymous requests, or registered agents without payment)
    // ========================================================================
    const reqs = buildPaymentRequirements();
    const paymentRequiredPayload = reqs?.paymentRequiredPayload || {
      x402Version: 2 as const,
      accepts: [{
        scheme: 'exact' as const,
        network: BASE_CAIP2,
        amount: endpointConfig.atomicAmount,
        asset: BASE_USDC_CONTRACT,
        payTo: recipientAddress,
        maxTimeoutSeconds: 300,
        extra: {
          name: USDC_NAME,
          version: USDC_VERSION,
          symbol: 'USDC',
          decimals: USDC_DECIMALS,
          priceUsd: endpointConfig.priceDisplay
        }
      }],
      resource: {
        url: resolvePublicResourceUrl(req, requestResourcePath(req, '/')),
        description: (endpointConfig.description || '').slice(0, 500),
        mimeType: 'application/json',
        serviceName: 'Stock Bloc',
        tags: ['stocks', 'sec', '13f', 'quant', 'forecasting']
      }
    };

    try {
      const encodedHeader = encodePaymentRequiredHeader(paymentRequiredPayload);
      res.setHeader('PAYMENT-REQUIRED', encodedHeader);
    } catch (headerErr) {
      console.warn('Failed to encode PAYMENT-REQUIRED header:', headerErr);
    }
    res.setHeader('Cache-Control', 'no-store, private');
    const challengeTs = new Date().toISOString();
    try {
      recordChallengeTimestamp(fullPath || endpointConfig.id, challengeTs);
      recordChallengeTimestamp(endpointConfig.id, challengeTs);
      recordMachineCommerceEvent({
        eventType: 'payment_required',
        source: paymentSource,
        endpoint: endpointConfig.id,
        payer: (req as any).agent?.agentId,
        amountUsd: endpointConfig.priceUsd,
        timestamp: challengeTs,
        details: {
          priceDisplay: endpointConfig.priceDisplay,
          path: fullPath
        }
      });
    } catch {
      // Telemetry error must never block response
    }
    let sec13fDataCoverage: Record<string, any> | undefined;
    if (endpointConfig.id === 'sec_13f_intel') {
      try {
        const cov = SecIntelService.buildCoverageSummary(
          res.locals?.secFeed || SecIntelService.loadPersistedData()
        );
        sec13fDataCoverage = {
          status: cov.status,
          partial: cov.partial,
          stale: cov.stale,
          parsedFunds: cov.parsedFunds,
          freshFunds: cov.freshFunds,
          totalFundsTracked: cov.totalFundsTracked,
          periodsCovered: cov.periodsCovered,
          unavailableFunds: cov.unavailableFunds.map((u) => ({
            fundName: u.fundName,
            cik: u.cik,
            stale: u.stale,
            hasStaleHoldings: u.hasStaleHoldings,
            lastValidFilingDate: u.lastValidFilingDate,
            lastValidPeriodEnd: u.lastValidPeriodEnd,
            reasonCategory: u.reasonCategory,
            reason: u.reason,
            nextRetryAt: u.nextRetryAt,
          })),
          coverageNote: cov.coverageNote,
        };
      } catch {
        // Non-fatal coverage summary error
      }
    }

    return res.status(402).json({
      status: 'payment_required',
      code: 'PAYMENT_REQUIRED',
      statusCode: 402,
      ...paymentRequiredPayload,
      ...(sec13fDataCoverage ? { dataCoverage: sec13fDataCoverage } : {}),
      paymentDetails: {
        protocol: 'x402',
        asset: 'USDC',
        network: 'Base',
        networkCaip2: BASE_CAIP2,
        chainId: BASE_CHAIN_ID,
        contractAddress: BASE_USDC_CONTRACT,
        priceUsd: endpointConfig.priceUsd,
        priceDisplay: endpointConfig.priceDisplay,
        amountAtomic: endpointConfig.atomicAmount,
        recipientAddress,
        facilitator: 'Coinbase Developer Platform (CDP) Facilitator',
        facilitatorUrl: 'https://api.cdp.coinbase.com/platform/v2/x402',
        instructions:
          "Sign a USDC transferWithAuthorization (EIP-3009) or permit2 on Base (chain ID 8453) for the required amount and retry with the signed payment payload in the 'PAYMENT-SIGNATURE' header."
      }
    });
  };
}
