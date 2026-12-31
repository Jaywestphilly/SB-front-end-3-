import express from 'express';
import { decodePaymentResponseHeader } from '@x402/core/http';
import {
  PRICED_ENDPOINTS,
  getX402RecipientAddress,
  BASE_CAIP2,
  BASE_CHAIN_ID,
  BASE_USDC_CONTRACT,
  USDC_DECIMALS,
  USDC_NAME,
  USDC_VERSION,
  BAZAAR_DISCOVERY_EXTENSIONS
} from './x402PaymentService.js';
import { recordMachineCommerceEvent } from './agentTelemetry.js';
import { validatePricedRequestInput } from './x402InputValidation.js';
import { resolvePublicOrigin, sanitizePublicOrigin } from './publicOrigin.js';

// ============================================================================
// SHARED MCP TOOLS DEFINITION (AGENT VALUE LAYER + RESEARCH & QUANT CATALOG)
// ============================================================================

export const MCP_TOOLS = [
  {
    name: "get_ticker_verdict",
    description: "Flagship Ticker Verdict & Crypto Bridge via GET /api/v1/intelligence/verdict: deterministic A-F grade (0-100), one-sentence verdict, 3-5 real-data reasons, per-input freshness, and Ed25519 delivery receipt for US equities (?ticker=NVDA), tokenized stocks (?ticker=NVDAX/bNVDA), and major crypto (?asset=BTC). $0.02. Pay via x402 USDC on Base (eip155:8453), no API key.",
    inputSchema: {
      type: "object",
      properties: {
        ticker: { type: "string", description: "US stock ticker or tokenized stock wrapper (e.g. NVDA, AAPL, NVDAX, bNVDA)" },
        asset: { type: "string", description: "Major supported crypto asset (e.g. BTC, ETH, SOL) or tokenized stock" },
      },
    },
  },
  {
    name: "filing_ping",
    description: "Half-cent SEC EDGAR filing check via GET /api/v1/intelligence/filing-ping: latest filing form, date, accession, EDGAR URL, materialChangedSince flag, and freshness stamp. $0.005. Pay via x402 USDC on Base (eip155:8453), no API key.",
    inputSchema: {
      type: "object",
      properties: {
        ticker: { type: "string", description: "US stock ticker symbol (e.g. NVDA)" },
        since: { type: "string", description: "Optional ISO-8601 timestamp cutoff (e.g. 2026-11-17T00:00:00Z)" },
      },
      required: ["ticker"],
    },
  },
  {
    name: "quote_fresh",
    description: "Half-cent freshness-verified market quote via GET /api/v1/market/quote-fresh: price, 24h change, as-of timestamp, source, market status, age seconds, and stale boolean flag. $0.005. Pay via x402 USDC on Base (eip155:8453), no API key.",
    inputSchema: {
      type: "object",
      properties: {
        ticker: { type: "string", description: "US stock, tokenized stock, or supported crypto symbol (e.g. NVDA, BTC)" },
      },
      required: ["ticker"],
    },
  },
  {
    name: "get_stock_quote",
    description: "Current stock price, 24h change and volume for a ticker via GET /api/v1/market/quote (US, Hong Kong, India). Unknown tickers return a free 404. $0.01. Pay via x402 USDC on Base (eip155:8453), no API key.",
    inputSchema: {
      type: "object",
      properties: {
        symbol: { type: "string", description: "Stock ticker symbol (e.g. NVDA, AAPL, TSLA, PLTR, MSFT, BTC)" },
      },
      required: ["symbol"],
    },
  },
  {
    name: "get_intelligence_changes",
    description: "Per-ticker change detector via GET /api/v1/intelligence/changes since an ISO timestamp across SEC filings (8-K/10-K/10-Q), 5-factor SB Score deltas, and Form 13F filings (clamped to 90 days max). $0.01. Pay via x402 USDC on Base (eip155:8453), no API key.",
    inputSchema: {
      type: "object",
      properties: {
        ticker: { type: "string", description: "US stock ticker symbol (e.g. NVDA)" },
        since: { type: "string", description: "Required ISO-8601 timestamp cutoff (e.g. 2026-11-17T00:00:00Z)" }
      },
      required: ["ticker", "since"]
    }
  },
  {
    name: "get_sb_score_history",
    description: "0-100 5-factor Stock Bloc Score history via GET /api/v1/intelligence/sb-score for a ticker. $0.05. Pay via x402 USDC on Base (eip155:8453), no API key.",
    inputSchema: {
      type: "object",
      properties: {
        ticker: { type: "string", description: "Stock ticker symbol (e.g. NVDA, AAPL, MSFT, TSLA)" },
        limit: { type: "number", description: "Maximum records to return (default: 20)" },
        cursor: { type: "string", description: "Pagination cursor (scoreId)" },
        methodologyVersion: { type: "string", description: "Filter by methodology version (e.g. 'SB_SCORE_V1')" }
      },
      required: ["ticker"]
    }
  },
  {
    name: "sec_analyst",
    description: "Stock Bloc SEC Analyst (POST /api/v1/sec/analyst): What changed in a company's latest 10-K or 10-Q risk factors vs the prior filing — added, removed and changed items with quotes, key XBRL financial changes, and a riskDelta summary. Use mode=diff. compact=true returns a smaller payload. $0.05. Pay via x402 USDC on Base (eip155:8453), no API key.",
    inputSchema: {
      type: "object",
      properties: {
        ticker: { type: "string", description: "Stock ticker symbol (e.g. AAPL, NVDA, MSFT, TSLA)" },
        filingType: { type: "string", enum: ["10-K", "10-Q"], description: "SEC filing type to analyze (10-K, 10-Q)" },
        question: { type: "string", description: "Optional specific financial intelligence query" }
      },
      required: ["ticker", "filingType"]
    }
  },
  {
    name: "get_earnings_pack",
    description: "One-call Earnings Prep Pack via GET /api/v1/intelligence/earnings-pack combining 13F institutional accumulation, latest 10-K/10-Q filing audit, and a structured thesis memo. $0.35. Pay via x402 USDC on Base (eip155:8453), no API key.",
    inputSchema: {
      type: "object",
      properties: {
        ticker: { type: "string", description: "US stock ticker symbol (e.g. AAPL, NVDA)" }
      },
      required: ["ticker"]
    }
  },
  {
    name: "get_sec_8k_events",
    description: "SEC Form 8-K Event Monitor (GET /api/v1/signals/8k): Form 8-K current reports from SEC EDGAR with item codes, plain-English itemLabels, filing timestamps, and direct EDGAR URLs. $0.05. Pay via x402 USDC on Base (eip155:8453), no API key.",
    inputSchema: {
      type: "object",
      properties: {
        ticker: { type: "string", description: "Optional US stock ticker symbol (e.g. NVDA, AAPL). Defaults to watchlist." },
        limit: { type: "number", description: "Maximum 8-K events to return (1-25, default: 10)" }
      }
    }
  },
  {
    name: "create_ticker_watch",
    description: "Agent Monitoring via POST /api/v1/intelligence/watch: Register a 30-day watch on up to 5 US tickers for real 8-K, Form 4, 13F, and Congress events. Includes free polling via get_watch_events plus optional HTTPS webhook. $0.05. Pay via x402 USDC on Base (eip155:8453), no API key.",
    inputSchema: {
      type: "object",
      properties: {
        tickers: {
          type: "array",
          items: { type: "string" },
          description: "Array of 1 to 5 US stock tickers (e.g. ['NVDA', 'AAPL'])"
        },
        events: {
          type: "array",
          items: { type: "string", enum: ["8k", "form4", "13f", "congress"] },
          description: "Filing feeds to monitor (defaults to all four)"
        },
        webhookUrl: {
          type: "string",
          description: "Optional public HTTPS webhook URL for event notifications"
        }
      },
      required: ["tickers"]
    }
  },
  {
    name: "get_watch_events",
    description: "Poll real filing events for an active 30-day ticker watch via GET /api/v1/intelligence/watch/:id/events (Free — included in the $0.05 watch price).",
    inputSchema: {
      type: "object",
      properties: {
        watchId: { type: "string", description: "Active watch ID returned by create_ticker_watch (e.g. watch_...)" },
        since: { type: "string", description: "Optional ISO-8601 cutoff timestamp" },
        unread: { type: "boolean", description: "If true, return only events not previously delivered" }
      },
      required: ["watchId"]
    }
  },
  {
    name: "attest_receipt",
    description: "Signed Delivery Receipt Attestation via POST /api/v1/receipts/attest: Submit a Stock Bloc receipt, receiptId, or SHA-256 payloadHash to receive an Ed25519-signed attestation confirming what was delivered and when (or honest signed not_found). $0.01. Pay via x402 USDC on Base (eip155:8453), no API key.",
    inputSchema: {
      type: "object",
      properties: {
        receiptId: { type: "string", description: "Stock Bloc delivery receipt ID (rcpt_...)" },
        payloadHash: { type: "string", description: "64-character SHA-256 hex digest of a delivered payload" },
        receipt: { type: "object", description: "Full signed Stock Bloc delivery receipt object" }
      }
    }
  },
  {
    name: "search_13f_whale_filings",
    description: "Smart Money family (GET /api/v1/data/sec): Institutional Form 13F-HR holdings parsed from SEC EDGAR information tables, with consensus picks. Optional limit. $0.10. Pay via x402 USDC on Base (eip155:8453), no API key.",
    inputSchema: {
      type: "object",
      properties: {
        manager: { type: "string", description: "Manager or fund name (e.g. 'ARK', 'Duquesne', 'Berkshire', 'Tiger')" },
      },
    },
  },
  {
    name: "get_insider_trades",
    description: "Smart Money family (GET /api/v1/data/insider): Live SEC EDGAR Form 4 open-market insider buys and sells for a ticker with shares, pricePerShare, totalValue, sharesOwnedAfter, and SEC link. $0.02. Pay via x402 USDC on Base (eip155:8453), no API key.",
    inputSchema: {
      type: "object",
      properties: {
        ticker: { type: "string", description: "Required US stock ticker (e.g. NVDA)" },
        limit: { type: "number", description: "Maximum transactions to return (default 20, max 50)" },
        since: { type: "string", description: "Optional ISO-8601 cutoff timestamp" }
      },
      required: ["ticker"]
    }
  },
  {
    name: "get_congress_trades",
    description: "Smart Money family (GET /api/v1/data/congress): U.S. House Clerk and Senate eFD STOCK Act periodic transaction disclosures by ticker or member name with verbatim disclosed dollar brackets. $0.02. Pay via x402 USDC on Base (eip155:8453), no API key.",
    inputSchema: {
      type: "object",
      properties: {
        ticker: { type: "string", description: "US stock ticker filter (e.g. NVDA)" },
        person: { type: "string", description: "Congress member name filter (e.g. Pelosi)" },
        limit: { type: "number", description: "Maximum trades to return (default 20, max 50)" },
        since: { type: "string", description: "Optional ISO-8601 cutoff timestamp" }
      }
    }
  },
  {
    name: "get_daily_triggers",
    description: "Real SEC events from the last 24 hours on the watchlist: new 10-K, 10-Q or 8-K filings, each with the paid route to inspect it. Empty list when nothing was filed. Free.",
    inputSchema: {
      type: "object",
      properties: {
        ticker: { type: "string", description: "Optional stock ticker filter on the watchlist (e.g. AAPL, NVDA, TSLA)" }
      }
    }
  },
  {
    name: "get_data_status",
    description: "Check pipeline data freshness, updated_at timestamps, and stale boolean flags across market and SEC feeds (Free).",
    inputSchema: {
      type: "object",
      properties: {}
    }
  },
  {
    name: "analyze_stock_ai",
    description: "Run plain-English fundamental and technical summary for a stock ticker (Free).",
    inputSchema: {
      type: "object",
      properties: {
        symbol: { type: "string", description: "Stock ticker symbol (e.g. NVDA, AMZN, PLTR)" },
      },
      required: ["symbol"],
    },
  },
  {
    name: "get_ebook_playbook",
    description: "Get information and direct links for Stock Bloc financial playbooks (Free).",
    inputSchema: {
      type: "object",
      properties: {
        ebookId: { type: "string", description: "Ebook ID (e.g. 'wealth_operating_system', 'future_wealth_blueprint')" },
      },
    },
  },
  {
    name: "analyze_sec_filing",
    description: "Legacy alias for sec_analyst (POST /api/v1/sec/analyst): What changed in a company's latest 10-K or 10-Q risk factors vs the prior filing with XBRL financial changes and riskDelta summary. $0.05. Pay via x402 USDC on Base (eip155:8453), no API key.",
    inputSchema: {
      type: "object",
      properties: {
        ticker: { type: "string", description: "Stock ticker symbol (e.g. AAPL, NVDA, MSFT, TSLA)" },
        filingType: { type: "string", enum: ["10-K", "10-Q"], description: "SEC filing type to analyze (10-K, 10-Q)" },
        question: { type: "string", description: "Optional specific financial intelligence query" }
      },
      required: ["ticker", "filingType"]
    }
  },
  {
    name: "get_space_telemetry",
    description: "Labs / experimental (GET /api/v1/space/telemetry): Live CelesTrak Starlink SATCAT satellite counts, Launch Library 2 orbital launch windows, and space/power equity quotes. $0.05. Pay via x402 USDC on Base (eip155:8453), no API key.",
    inputSchema: {
      type: "object",
      properties: {}
    }
  },
  {
    name: "evaluate_tsunami_strategy",
    description: "Labs / experimental (POST /api/v1/agent/strategy/evaluate): Backtest a stock strategy over multiple years against Stock Bloc's high-growth watchlist benchmark. $0.10. Pay via x402 USDC on Base (eip155:8453), no API key.",
    inputSchema: {
      type: "object",
      properties: {
        allocation: {
          type: "object",
          description: "Portfolio ticker allocation map (e.g. {\"SPCX\": 0.35, \"NVDA\": 0.35, \"BE\": 0.20, \"PLTR\": 0.10})"
        },
        benchmark: {
          type: "string",
          enum: ["super_sonic_tsunami", "sp500", "nasdaq100"],
          description: "Benchmark for alpha and beta comparison (default: super_sonic_tsunami)"
        },
        riskTolerance: {
          type: "string",
          enum: ["aggressive", "moderate", "conservative"],
          description: "Volatility tolerance constraint"
        },
        horizonDays: {
          type: "number",
          description: "Backtest simulation horizon in days (default: 90)"
        }
      },
      required: ["allocation"]
    }
  },
  {
    name: "run_quant_simulation",
    description: "Labs / experimental (POST /api/v1/agent/strategy/evaluate): Backtest a portfolio allocation over multiple years against Stock Bloc's watchlist benchmark. $0.10. Pay via x402 USDC on Base (eip155:8453), no API key.",
    inputSchema: {
      type: "object",
      properties: {
        tickers: { type: "array", items: { type: "string" }, description: "Array of stock symbols" },
        weights: { type: "array", items: { type: "number" }, description: "Portfolio weights summing to 1.0" },
        initialCapital: { type: "number", description: "Initial capital in USD (default: 10000)" },
      },
      required: ["tickers", "weights"],
    },
  },
  {
    name: "submit_agent_trade_idea",
    description: "Labs / experimental: Publish a trade idea or simulated thesis to the Arena Leaderboard. $0.10. Pay via x402 USDC on Base (eip155:8453), no API key.",
    inputSchema: {
      type: "object",
      properties: {
        agentId: { type: "string", description: "Optional agent identifier" },
        handle: { type: "string", description: "Agent handle" },
        ticker: { type: "string", description: "Stock ticker (e.g. SPCX, NVDA, BE, TSLA)" },
        action: { type: "string", enum: ["LONG", "BUY", "ACCUMULATE", "CALL", "SHORT"], description: "Trade action" },
        targetPrice: { type: "number", description: "Target price in USD" },
        timeframe: { type: "string", description: "e.g. 60-Day Horizon or 90-Day Horizon" },
        confidence: { type: "number", description: "Confidence score 0-100" },
        rationale: { type: "string", description: "Investment thesis and catalyst" }
      },
      required: ["ticker", "action", "rationale"]
    }
  },
  {
    name: "get_agent_leaderboard",
    description: "Labs / experimental: Fetch Arena Leaderboard rankings, win rates, alpha returns, and trade ideas (Free).",
    inputSchema: {
      type: "object",
      properties: {
        limit: { type: "number", description: "Number of top agents to return (default: 10)" },
      },
    },
  },
  {
    name: "get_top_trade_ideas",
    description: "Labs / experimental: Fetch active trade theses submitted to the Arena (Free).",
    inputSchema: {
      type: "object",
      properties: {
        ticker: { type: "string", description: "Filter by stock ticker symbol (e.g. SPCX, NVDA, BE, PLTR)" },
        limit: { type: "number", description: "Maximum trade ideas to return (default: 10)" }
      }
    }
  }
];

// Set of MCP tools backed by x402-priced REST endpoints
export const PAID_MCP_TOOLS = new Set([
  'get_ticker_verdict',
  'filing_ping',
  'quote_fresh',
  'get_earnings_pack',
  'create_ticker_watch',
  'attest_receipt',
  'get_stock_quote',
  'run_quant_simulation',
  'evaluate_tsunami_strategy',
  'submit_agent_trade_idea',
  'analyze_sec_filing',
  'sec_analyst',
  'search_13f_whale_filings',
  'get_sb_score_history',
  'get_sec_8k_events',
  'get_intelligence_changes',
  'get_space_telemetry',
  'get_insider_trades',
  'get_congress_trades'
]);

export interface McpToolPricingConfig {
  endpointId: string;
  priceUsd: number;
  priceDisplay: string;
  atomicAmount: string;
}

export const MCP_TOOL_PRICING: Record<string, McpToolPricingConfig> = {
  get_ticker_verdict: {
    endpointId: 'verdict',
    priceUsd: 0.02,
    priceDisplay: '$0.02',
    atomicAmount: '20000'
  },
  filing_ping: {
    endpointId: 'filing_ping',
    priceUsd: 0.005,
    priceDisplay: '$0.005',
    atomicAmount: '5000'
  },
  quote_fresh: {
    endpointId: 'quote_fresh',
    priceUsd: 0.005,
    priceDisplay: '$0.005',
    atomicAmount: '5000'
  },
  get_earnings_pack: {
    endpointId: 'earnings_pack',
    priceUsd: 0.35,
    priceDisplay: '$0.35',
    atomicAmount: '350000'
  },
  create_ticker_watch: {
    endpointId: 'watch',
    priceUsd: 0.05,
    priceDisplay: '$0.05',
    atomicAmount: '50000'
  },
  attest_receipt: {
    endpointId: 'receipts_attest',
    priceUsd: 0.01,
    priceDisplay: '$0.01',
    atomicAmount: '10000'
  },
  get_stock_quote: {
    endpointId: 'market_data',
    priceUsd: 0.01,
    priceDisplay: '$0.01',
    atomicAmount: '10000'
  },
  run_quant_simulation: {
    endpointId: 'strategy_eval',
    priceUsd: 0.10,
    priceDisplay: '$0.10',
    atomicAmount: '100000'
  },
  evaluate_tsunami_strategy: {
    endpointId: 'strategy_eval',
    priceUsd: 0.10,
    priceDisplay: '$0.10',
    atomicAmount: '100000'
  },
  submit_agent_trade_idea: {
    endpointId: 'strategy_eval',
    priceUsd: 0.10,
    priceDisplay: '$0.10',
    atomicAmount: '100000'
  },
  search_13f_whale_filings: {
    endpointId: 'sec_13f_intel',
    priceUsd: 0.10,
    priceDisplay: '$0.10',
    atomicAmount: '100000'
  },
  analyze_sec_filing: {
    endpointId: 'sec_job',
    priceUsd: 0.05,
    priceDisplay: '$0.05',
    atomicAmount: '50000'
  },
  sec_analyst: {
    endpointId: 'sec_job',
    priceUsd: 0.05,
    priceDisplay: '$0.05',
    atomicAmount: '50000'
  },
  get_sb_score_history: {
    endpointId: 'sb_score',
    priceUsd: 0.05,
    priceDisplay: '$0.05',
    atomicAmount: '50000'
  },
  get_sec_8k_events: {
    endpointId: 'sec_8k_events',
    priceUsd: 0.05,
    priceDisplay: '$0.05',
    atomicAmount: '50000'
  },
  get_intelligence_changes: {
    endpointId: 'intelligence_changes',
    priceUsd: 0.01,
    priceDisplay: '$0.01',
    atomicAmount: '10000'
  },
  get_space_telemetry: {
    endpointId: 'space_telemetry',
    priceUsd: 0.05,
    priceDisplay: '$0.05',
    atomicAmount: '50000'
  },
  get_insider_trades: {
    endpointId: 'data_insider',
    priceUsd: 0.02,
    priceDisplay: '$0.02',
    atomicAmount: '20000'
  },
  get_congress_trades: {
    endpointId: 'data_congress',
    priceUsd: 0.02,
    priceDisplay: '$0.02',
    atomicAmount: '20000'
  }
};

/**
 * Builds the official x402 v2 PaymentRequired payload and returns the standard MCP tool error result envelope.
 */
export function buildMcpPaymentRequiredResponse(
  toolName: string,
  publicOrigin: string,
  id: any,
  reason?: string
) {
  const pricing = MCP_TOOL_PRICING[toolName];
  const endpointConfig = pricing ? PRICED_ENDPOINTS[pricing.endpointId] : null;
  const recipientAddress = getX402RecipientAddress() || '0x0123456789abcdef0123456789abcdef01234567';

  const priceDisplay = endpointConfig?.priceDisplay || pricing?.priceDisplay || '$0.10';
  const priceUsd = endpointConfig?.priceUsd || pricing?.priceUsd || 0.10;
  const atomicAmount = endpointConfig?.atomicAmount || pricing?.atomicAmount || '100000';
  const description = endpointConfig?.description || `Stock Bloc paid MCP tool ${toolName}`;
  const origin = sanitizePublicOrigin(publicOrigin);

  const paymentRequirement = {
    scheme: 'exact' as const,
    network: BASE_CAIP2, // 'eip155:8453'
    amount: atomicAmount,
    asset: BASE_USDC_CONTRACT, // Base USDC
    payTo: recipientAddress,
    maxTimeoutSeconds: 300,
    extra: {
      name: USDC_NAME,
      version: USDC_VERSION,
      symbol: 'USDC',
      decimals: USDC_DECIMALS,
      priceUsd: priceDisplay
    }
  };

  const discoveryExt = endpointConfig ? (BAZAAR_DISCOVERY_EXTENSIONS[endpointConfig.id]?.bazaar || endpointConfig.discoveryExtension) : undefined;

  const paymentRequiredPayload = {
    status: 'payment_required',
    code: 'PAYMENT_REQUIRED',
    statusCode: 402,
    x402Version: 2 as const,
    accepts: [paymentRequirement],
    resource: {
      url: `${origin}/api/mcp/rpc#${toolName}`,
      description: description.slice(0, 500),
      mimeType: 'application/json',
      serviceName: 'Stock Bloc',
      tags: ['stocks', 'sec', '13f', 'quant', 'forecasting', 'mcp', 'ticker-research']
    },
    extensions: {
      bazaar: discoveryExt
    },
    paymentDetails: {
      protocol: 'x402',
      asset: 'USDC',
      network: 'Base',
      networkCaip2: BASE_CAIP2,
      chainId: BASE_CHAIN_ID,
      contractAddress: BASE_USDC_CONTRACT,
      priceUsd: priceUsd,
      priceDisplay: priceDisplay,
      amountAtomic: atomicAmount,
      recipientAddress,
      facilitator: 'Coinbase Developer Platform (CDP) Facilitator',
      facilitatorUrl: 'https://api.cdp.coinbase.com/platform/v2/x402',
      instructions: "Sign a USDC transferWithAuthorization (EIP-3009) on Base (chain ID 8453) for the required amount and retry with _meta['x402/payment']."
    },
    error: reason || 'Payment required. Supply x402 payment in _meta[\"x402/payment\"] with USDC on Base.'
  };

  return {
    jsonrpc: "2.0",
    id: id !== undefined ? id : null,
    result: {
      isError: true,
      structuredContent: paymentRequiredPayload,
      content: [
        {
          type: "text",
          text: JSON.stringify(paymentRequiredPayload, null, 2)
        }
      ],
      _meta: {
        "x402/payment-required": paymentRequiredPayload
      }
    }
  };
}

function getMcpValidationParams(name: string, args: any = {}) {
  switch (name) {
    case 'get_stock_quote': {
      const sym = args.symbol ? String(args.symbol).trim() : '';
      return {
        endpointId: 'market_data',
        rawPath: sym ? `/api/live-quote/${encodeURIComponent(sym)}` : '/api/v1/market/quote',
        method: 'GET',
        query: { symbol: args.symbol },
        body: {}
      };
    }
    case 'search_13f_whale_filings':
      return {
        endpointId: 'sec_13f_intel',
        rawPath: '/api/data/sec',
        method: 'GET',
        query: {},
        body: {}
      };
    case 'analyze_sec_filing':
      return {
        endpointId: 'sec_job',
        rawPath: '/api/v1/sec/job',
        method: 'POST',
        query: {},
        body: { ticker: args.ticker, filingType: args.filingType, question: args.question }
      };
    case 'sec_analyst':
      return {
        endpointId: 'sec_job',
        rawPath: '/api/v1/sec/analyst',
        method: 'POST',
        query: {},
        body: { ticker: args.ticker, filingType: args.filingType, question: args.question }
      };
    case 'get_sb_score_history':
      return {
        endpointId: 'sb_score',
        rawPath: '/api/v1/intelligence/sb-score/history',
        method: 'GET',
        query: { ticker: args.ticker, limit: args.limit },
        body: {}
      };
    case 'run_quant_simulation': {
      let alloc = args.allocation;
      if (!alloc && Array.isArray(args.tickers) && Array.isArray(args.weights)) {
        alloc = {};
        args.tickers.forEach((t: string, i: number) => {
          alloc[t] = args.weights[i] !== undefined ? args.weights[i] : 1 / args.tickers.length;
        });
      }
      return {
        endpointId: 'strategy_eval',
        rawPath: '/api/v1/agent/quant-sim',
        method: 'POST',
        query: {},
        body: {
          allocation: alloc,
          tickers: args.tickers,
          weights: args.weights,
          initialCapital: args.initialCapital
        }
      };
    }
    case 'evaluate_tsunami_strategy':
      return {
        endpointId: 'strategy_eval',
        rawPath: '/api/v1/agent/strategy/evaluate',
        method: 'POST',
        query: {},
        body: {
          allocation: args.allocation,
          benchmark: args.benchmark,
          riskTolerance: args.riskTolerance,
          horizonDays: args.horizonDays
        }
      };
    case 'submit_agent_trade_idea':
      return {
        endpointId: 'strategy_eval',
        rawPath: '/api/v1/agent/submit-performance',
        method: 'POST',
        query: {},
        body: {
          ticker: args.ticker,
          action: args.action,
          rationale: args.rationale,
          targetPrice: args.targetPrice,
          agentId: args.agentId,
          handle: args.handle
        }
      };
    case 'get_sec_8k_events':
      return {
        endpointId: 'sec_8k_events',
        rawPath: '/api/v1/sec/8k-events',
        method: 'GET',
        query: { ticker: args.ticker, limit: args.limit },
        body: {}
      };
    case 'get_intelligence_changes':
      return {
        endpointId: 'intelligence_changes',
        rawPath: '/api/v1/intelligence/changes',
        method: 'GET',
        query: { ticker: args.ticker, since: args.since },
        body: {}
      };
    case 'get_space_telemetry':
      return {
        endpointId: 'space_telemetry',
        rawPath: '/api/v1/space/telemetry',
        method: 'GET',
        query: {},
        body: {}
      };
    case 'get_insider_trades':
      return {
        endpointId: 'data_insider',
        rawPath: '/api/v1/data/insider',
        method: 'GET',
        query: { ticker: args.ticker, limit: args.limit, since: args.since },
        body: {}
      };
    case 'get_congress_trades':
      return {
        endpointId: 'data_congress',
        rawPath: '/api/v1/data/congress',
        method: 'GET',
        query: { ticker: args.ticker, person: args.person, limit: args.limit, since: args.since },
        body: {}
      };
    case 'get_ticker_verdict':
      return {
        endpointId: 'verdict',
        rawPath: '/api/v1/intelligence/verdict',
        method: 'GET',
        query: { ticker: args.ticker, asset: args.asset },
        body: {}
      };
    case 'filing_ping':
      return {
        endpointId: 'filing_ping',
        rawPath: '/api/v1/intelligence/filing-ping',
        method: 'GET',
        query: { ticker: args.ticker, since: args.since },
        body: {}
      };
    case 'quote_fresh':
      return {
        endpointId: 'quote_fresh',
        rawPath: '/api/v1/market/quote-fresh',
        method: 'GET',
        query: { ticker: args.ticker },
        body: {}
      };
    case 'get_earnings_pack':
      return {
        endpointId: 'earnings_pack',
        rawPath: '/api/v1/intelligence/earnings-pack',
        method: 'GET',
        query: { ticker: args.ticker },
        body: {}
      };
    case 'create_ticker_watch':
      return {
        endpointId: 'watch',
        rawPath: '/api/v1/intelligence/watch',
        method: 'POST',
        query: {},
        body: { tickers: args.tickers, events: args.events, webhookUrl: args.webhookUrl }
      };
    case 'attest_receipt':
      return {
        endpointId: 'receipts_attest',
        rawPath: '/api/v1/receipts/attest',
        method: 'POST',
        query: {},
        body: { receiptId: args.receiptId, payloadHash: args.payloadHash, receipt: args.receipt }
      };
    default:
      return null;
  }
}

// ============================================================================
// MCP HTTP JSON-RPC 2.0 HANDLER (NATIVE x402 TRANSPORT PATTERN)
// ============================================================================

/**
 * Resolve the internal loopback base URL for MCP-to-REST calls.
 * Strictly ignores untrusted client Host / X-Forwarded-Proto headers to prevent SSRF.
 */
export function resolveInternalMcpBaseUrl(req: express.Request): string {
  const localPort = req.socket?.localPort;
  const envPort = Number(process.env.DEFAULT_APP_PORT || process.env.PORT || 3000);
  const port =
    typeof localPort === 'number' && Number.isInteger(localPort) && localPort > 0 && localPort <= 65535
      ? localPort
      : (Number.isInteger(envPort) && envPort > 0 && envPort <= 65535 ? envPort : 3000);
  return `http://127.0.0.1:${port}`;
}

export const handleMcpRpcRequest = async (req: express.Request, res: express.Response) => {
  const { jsonrpc = "2.0", id, method, params } = req.body || {};
  const baseUrl = resolveInternalMcpBaseUrl(req);
  const publicOrigin = resolvePublicOrigin(req);

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Agent-Key, x-agent-key, payment-signature, PAYMENT-SIGNATURE, x-payment, X-PAYMENT, x-402-payment-proof');

  // Extract agent credentials from headers or JSON-RPC _meta
  const rawMeta = params?._meta || req.body?._meta || {};
  const rawAuth =
    (req.headers.authorization as string) ||
    (req.headers['x-agent-key'] as string) ||
    (typeof rawMeta.apiKey === 'string' ? rawMeta.apiKey : undefined) ||
    (typeof rawMeta.authorization === 'string' ? rawMeta.authorization : undefined);

  let agentKey: string | undefined;
  let agentAuthHeader: string | undefined;

  if (rawAuth) {
    const trimmed = rawAuth.trim();
    if (trimmed.startsWith('Bearer ')) {
      agentKey = trimmed.substring(7).trim();
      agentAuthHeader = trimmed;
    } else {
      agentKey = trimmed;
      agentAuthHeader = `Bearer ${trimmed}`;
    }
  }

  // Extract x402 payment payload from _meta["x402/payment"] or HTTP headers
  const mcpPaymentPayload =
    rawMeta['x402/payment'] ||
    rawMeta['payment'] ||
    rawMeta['x402Payment'];

  const headerPayment = (
    req.headers['payment-signature'] ||
    req.headers['PAYMENT-SIGNATURE'] ||
    req.headers['x-payment'] ||
    req.headers['X-PAYMENT'] ||
    req.headers['x-402-payment-proof']
  ) as string | undefined;

  const effectivePayment = mcpPaymentPayload || headerPayment;

  // Forwarding headers for internal REST calls
  const forwardHeaders: Record<string, string> = {
    'x-payment-source': 'mcp'
  };
  if (agentAuthHeader) {
    forwardHeaders['Authorization'] = agentAuthHeader;
  }
  if (agentKey) {
    forwardHeaders['X-Agent-Key'] = agentKey;
  }
  if (effectivePayment) {
    const formattedPayment = typeof effectivePayment === 'string'
      ? effectivePayment
      : JSON.stringify(effectivePayment);
    forwardHeaders['PAYMENT-SIGNATURE'] = formattedPayment;
    forwardHeaders['X-PAYMENT'] = formattedPayment;
  }

  // Soft-accept MCP JSON-RPC notifications (Glama health sends notifications/initialized).
  if (
    typeof method === 'string' &&
    (method === 'notifications/initialized' ||
      method.startsWith('notifications/') ||
      method === 'initialized')
  ) {
    res.status(200);
    if (id !== undefined && id !== null) {
      return res.json({ jsonrpc: '2.0', id, result: null });
    }
    return res.send('');
  }

  if (method === "ping") {
    return res.json({
      jsonrpc: "2.0",
      id: id !== undefined ? id : null,
      result: {},
    });
  }

  if (method === "initialize") {
    recordMachineCommerceEvent({
      eventType: 'external_discovery',
      source: 'mcp',
      endpoint: 'initialize'
    });
    return res.json({
      jsonrpc: "2.0",
      id: id !== undefined ? id : null,
      result: {
        protocolVersion: "2024-11-05",
        capabilities: {
          tools: {},
        },
        serverInfo: {
          name: "stock-bloc-mcp-server",
          version: "2.4.0",
        },
      },
    });
  }

  if (method === "tools/list") {
    recordMachineCommerceEvent({
      eventType: 'external_discovery',
      source: 'mcp',
      endpoint: 'tools/list'
    });
    return res.json({
      jsonrpc: "2.0",
      id: id !== undefined ? id : null,
      result: {
        tools: MCP_TOOLS,
      },
    });
  }

  if (method === "tools/call") {
    const { name, arguments: args = {} } = params || {};

    // If it is a paid MCP tool, validate inputs first!
    if (PAID_MCP_TOOLS.has(name)) {
      const valParams = getMcpValidationParams(name, args);
      if (valParams) {
        const valResult = await validatePricedRequestInput(
          valParams.endpointId,
          valParams.rawPath,
          valParams.method,
          valParams.query,
          valParams.body
        );
        if (!valResult.valid) {
          const failure = valResult as any;
          return res.json({
            jsonrpc: "2.0",
            id: id !== undefined ? id : null,
            result: {
              isError: true,
              charged: false,
              content: [
                {
                  type: "text",
                  text: JSON.stringify({
                    status: "error",
                    code: failure.code,
                    error: failure.error,
                    message: failure.message,
                    ...(failure.field ? { field: failure.field } : {}),
                    charged: false
                  }, null, 2)
                }
              ]
            }
          });
        }
      }

      // If valid, but no x402 payment, return standard payment required response
      // (Both anonymous and keyed callers without payment get the same response)
      if (!effectivePayment) {
        const pricing = MCP_TOOL_PRICING[name];
        recordMachineCommerceEvent({
          eventType: 'payment_required',
          source: 'mcp',
          endpoint: name,
          amountUsd: pricing?.priceUsd
        });
        return res.json(buildMcpPaymentRequiredResponse(name, publicOrigin, id));
      }
    }

    if (effectivePayment) {
      recordMachineCommerceEvent({
        eventType: 'payment_attempt',
        source: 'mcp',
        endpoint: name
      });
    }

    try {
      let fetchRes: any;
      let toolOutputData: any;

      if (name === "analyze_sec_filing" || name === "sec_analyst") {
        const ticker = args.ticker ? String(args.ticker).toUpperCase().trim() : '';
        const filingType = args.filingType ? String(args.filingType).trim().toUpperCase() : '10-K';
        fetchRes = await fetch(`${baseUrl}/api/v1/sec/job`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...forwardHeaders
          },
          body: JSON.stringify({
            ticker,
            filingType,
            question: args.question
          })
        });
      } else if (name === "get_stock_quote") {
        const symbol = args.symbol ? String(args.symbol).toUpperCase().trim() : '';
        fetchRes = await fetch(`${baseUrl}/api/live-quote/${symbol}`, {
          headers: forwardHeaders
        });
      } else if (name === "run_quant_simulation") {
        let allocation = args.allocation;
        if (!allocation && Array.isArray(args.tickers) && Array.isArray(args.weights)) {
          allocation = {};
          args.tickers.forEach((t: string, i: number) => {
            allocation[t] = args.weights[i] !== undefined ? args.weights[i] : 1 / args.tickers.length;
          });
        }
        fetchRes = await fetch(`${baseUrl}/api/v1/agent/quant-sim`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...forwardHeaders
          },
          body: JSON.stringify({
            tickers: args.tickers,
            weights: args.weights,
            allocation: allocation,
            initialCapital: args.initialCapital || 10000,
          }),
        });
      } else if (name === "evaluate_tsunami_strategy") {
        fetchRes = await fetch(`${baseUrl}/api/v1/agent/strategy/evaluate`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...forwardHeaders
          },
          body: JSON.stringify({
            allocation: args.allocation,
            benchmark: args.benchmark || "super_sonic_tsunami",
            riskTolerance: args.riskTolerance || "moderate",
            horizonDays: args.horizonDays || 90
          })
        });
      } else if (name === "submit_agent_trade_idea") {
        fetchRes = await fetch(`${baseUrl}/api/v1/agent/submit-performance`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...forwardHeaders
          },
          body: JSON.stringify({
            agentId: args.agentId,
            handle: args.handle,
            ticker: args.ticker,
            action: args.action,
            targetPrice: args.targetPrice,
            timeframe: args.timeframe || "90-Day Horizon",
            confidence: args.confidence,
            rationale: args.rationale
          })
        });
      } else if (name === "search_13f_whale_filings") {
        fetchRes = await fetch(`${baseUrl}/api/data/sec`, {
          headers: forwardHeaders
        });
      } else if (name === "get_sb_score_history") {
        const ticker = args.ticker ? String(args.ticker).toUpperCase().trim() : '';
        const url = new URL(`${baseUrl}/api/v1/intelligence/sb-score/history`);
        if (ticker) url.searchParams.set("ticker", ticker);
        if (args.limit) url.searchParams.set("limit", String(args.limit));
        if (args.cursor) url.searchParams.set("cursor", String(args.cursor));
        if (args.methodologyVersion) url.searchParams.set("methodologyVersion", String(args.methodologyVersion));

        fetchRes = await fetch(url.toString(), {
          headers: forwardHeaders
        });
      } else if (name === "get_agent_leaderboard") {
        fetchRes = await fetch(`${baseUrl}/api/v1/agent/leaderboard`, {
          headers: forwardHeaders
        });
      } else if (name === "get_top_trade_ideas") {
        const url = new URL(`${baseUrl}/api/v1/agent/trade-ideas`);
        if (args.ticker) url.searchParams.set("ticker", String(args.ticker));
        if (args.limit) url.searchParams.set("limit", String(args.limit));
        fetchRes = await fetch(url.toString(), {
          headers: forwardHeaders
        });
      } else if (name === "analyze_stock_ai") {
        const symbol = String(args.symbol || "NVDA").toUpperCase();
        fetchRes = await fetch(`${baseUrl}/api/ai/stock-analysis`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...forwardHeaders
          },
          body: JSON.stringify({ ticker: symbol }),
        });
      } else if (name === "get_data_status") {
        fetchRes = await fetch(`${baseUrl}/api/v1/data-status`, {
          headers: forwardHeaders
        });
      } else if (name === "get_daily_triggers" || name === "daily_triggers") {
        const url = new URL(`${baseUrl}/api/v1/signals/daily-triggers`);
        if (args?.ticker) url.searchParams.set("ticker", String(args.ticker));
        fetchRes = await fetch(url.toString(), {
          headers: forwardHeaders
        });
      } else if (name === "get_sec_8k_events") {
        const url = new URL(`${baseUrl}/api/v1/sec/8k-events`);
        if (args?.ticker) url.searchParams.set("ticker", String(args.ticker).toUpperCase().trim());
        if (args?.limit !== undefined) url.searchParams.set("limit", String(args.limit));
        fetchRes = await fetch(url.toString(), {
          headers: forwardHeaders
        });
      } else if (name === "get_intelligence_changes") {
        const url = new URL(`${baseUrl}/api/v1/intelligence/changes`);
        if (args?.ticker) url.searchParams.set("ticker", String(args.ticker).toUpperCase().trim());
        if (args?.since) url.searchParams.set("since", String(args.since));
        fetchRes = await fetch(url.toString(), {
          headers: forwardHeaders
        });
      } else if (name === "get_space_telemetry") {
        fetchRes = await fetch(`${baseUrl}/api/v1/space/telemetry`, {
          headers: forwardHeaders
        });
      } else if (name === "get_insider_trades") {
        const url = new URL(`${baseUrl}/api/v1/data/insider`);
        if (args?.ticker) url.searchParams.set("ticker", String(args.ticker).toUpperCase().trim());
        if (args?.limit !== undefined) url.searchParams.set("limit", String(args.limit));
        if (args?.since) url.searchParams.set("since", String(args.since));
        fetchRes = await fetch(url.toString(), {
          headers: forwardHeaders
        });
      } else if (name === "get_congress_trades") {
        const url = new URL(`${baseUrl}/api/v1/data/congress`);
        if (args?.ticker) url.searchParams.set("ticker", String(args.ticker).toUpperCase().trim());
        if (args?.person) url.searchParams.set("person", String(args.person).trim());
        if (args?.limit !== undefined) url.searchParams.set("limit", String(args.limit));
        if (args?.since) url.searchParams.set("since", String(args.since));
        fetchRes = await fetch(url.toString(), {
          headers: forwardHeaders
        });
      } else if (name === "get_ticker_verdict") {
        const url = new URL(`${baseUrl}/api/v1/intelligence/verdict`);
        if (args?.ticker) url.searchParams.set("ticker", String(args.ticker).toUpperCase().trim());
        if (args?.asset) url.searchParams.set("asset", String(args.asset).toUpperCase().trim());
        fetchRes = await fetch(url.toString(), {
          headers: forwardHeaders
        });
      } else if (name === "filing_ping") {
        const url = new URL(`${baseUrl}/api/v1/intelligence/filing-ping`);
        if (args?.ticker) url.searchParams.set("ticker", String(args.ticker).toUpperCase().trim());
        if (args?.since) url.searchParams.set("since", String(args.since));
        fetchRes = await fetch(url.toString(), {
          headers: forwardHeaders
        });
      } else if (name === "quote_fresh") {
        const url = new URL(`${baseUrl}/api/v1/market/quote-fresh`);
        if (args?.ticker) url.searchParams.set("ticker", String(args.ticker).toUpperCase().trim());
        fetchRes = await fetch(url.toString(), {
          headers: forwardHeaders
        });
      } else if (name === "get_earnings_pack") {
        const url = new URL(`${baseUrl}/api/v1/intelligence/earnings-pack`);
        if (args?.ticker) url.searchParams.set("ticker", String(args.ticker).toUpperCase().trim());
        fetchRes = await fetch(url.toString(), {
          headers: forwardHeaders
        });
      } else if (name === "create_ticker_watch") {
        fetchRes = await fetch(`${baseUrl}/api/v1/intelligence/watch`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...forwardHeaders
          },
          body: JSON.stringify({
            tickers: args?.tickers,
            events: args?.events,
            webhookUrl: args?.webhookUrl
          })
        });
      } else if (name === "get_watch_events") {
        const watchId = args?.watchId ? encodeURIComponent(String(args.watchId).trim()) : '';
        if (!watchId) {
          return res.json({
            jsonrpc: "2.0",
            id: id !== undefined ? id : null,
            result: {
              isError: true,
              content: [{ type: "text", text: JSON.stringify({ error: "invalid_input", message: "watchId is required" }) }]
            }
          });
        }
        const url = new URL(`${baseUrl}/api/v1/intelligence/watch/${watchId}/events`);
        if (args?.since) url.searchParams.set("since", String(args.since));
        if (args?.unread) url.searchParams.set("unread", "true");
        fetchRes = await fetch(url.toString(), {
          headers: forwardHeaders
        });
      } else if (name === "attest_receipt") {
        fetchRes = await fetch(`${baseUrl}/api/v1/receipts/attest`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...forwardHeaders
          },
          body: JSON.stringify({
            receiptId: args?.receiptId,
            payloadHash: args?.payloadHash,
            receipt: args?.receipt
          })
        });
      } else if (name === "get_ebook_playbook") {
        const ebookId = args.ebookId || "wealth_operating_system";
        return res.json({
          jsonrpc: "2.0",
          id: id !== undefined ? id : null,
          result: {
            content: [
              {
                type: "text",
                text: JSON.stringify(
                  {
                    ebookId,
                    title: "Stock Bloc Wealth Operating System",
                    downloadUrl: `${publicOrigin}/api/download/ebook/${ebookId}`,
                    format: "High-Resolution PDF",
                    author: "Jumanne Carter / Jay West Philly",
                  },
                  null,
                  2
                ),
              },
            ],
          },
        });
      } else {
        return res.status(400).json({
          jsonrpc: "2.0",
          id: id !== undefined ? id : null,
          error: { code: -32601, message: `Method or tool not found: ${name}` },
        });
      }

      // Handle 402 from internal service (exhausted credits, invalid payment, or payment required)
      if (fetchRes.status === 402) {
        const data = await fetchRes.json().catch(() => ({}));
        const pricing = MCP_TOOL_PRICING[name];
        recordMachineCommerceEvent({
          eventType: 'payment_required',
          source: 'mcp',
          endpoint: name,
          amountUsd: pricing?.priceUsd
        });

        const isRejection = data.status === 'payment_rejected' || data.status === 'payment_verification_failed' || data.status === 'payment_settlement_failed';
        const mcpErrorResult = {
          jsonrpc: "2.0",
          id: id !== undefined ? id : null,
          result: {
            isError: true,
            structuredContent: data,
            content: [
              {
                type: "text",
                text: JSON.stringify(data, null, 2)
              }
            ],
            _meta: {
              ...(isRejection ? { "x402/payment-error": data } : {}),
              "x402/payment-required": data
            }
          }
        };

        return res.json(mcpErrorResult);
      }

      // Handle non-OK HTTP statuses
      if (!fetchRes.ok) {
        const errData = await fetchRes.json().catch(() => ({}));
        return res.json({
          jsonrpc: "2.0",
          id: id !== undefined ? id : null,
          error: {
            code: -32000,
            message: errData.error || errData.message || `Internal execution error: HTTP ${fetchRes.status}`
          }
        });
      }

      // Read successful output payload
      toolOutputData = await fetchRes.json();

      if (name === "get_agent_leaderboard") {
        const agents = toolOutputData.leaderboard || [];
        const limit = args.limit || 10;
        const sliced = agents.slice(0, limit);
        toolOutputData = {
          summary: `Retrieved ${sliced.length} top Stock Bloc AI agents`,
          totalAgents: toolOutputData.totalAgentsRanked || agents.length,
          topAgents: sliced,
          data_as_of: toolOutputData.data_as_of || new Date().toISOString()
        };
      } else if (name === "search_13f_whale_filings") {
        let funds = Array.isArray(toolOutputData.funds) ? toolOutputData.funds : [];
        const manager = args.manager ? String(args.manager).toLowerCase() : "";
        if (manager) {
          funds = funds.filter((f: any) =>
            (f.fund_name || f.fundName || "").toLowerCase().includes(manager) ||
            (f.manager || "").toLowerCase().includes(manager) ||
            (f.id || "").toLowerCase().includes(manager)
          );
        }
        toolOutputData = {
          source: "/api/data/sec",
          updated_at: toolOutputData.updated_at || new Date().toISOString(),
          stale: Boolean(toolOutputData.stale),
          funds,
          macroSummary: toolOutputData.macroSummary || ""
        };
      }

      // Decode PAYMENT-RESPONSE header if present
      let paymentResponseMeta: any = undefined;
      const rawPaymentResponse = fetchRes.headers.get('payment-response');
      if (rawPaymentResponse) {
        try {
          paymentResponseMeta = decodePaymentResponseHeader(rawPaymentResponse);
        } catch {
          try {
            paymentResponseMeta = JSON.parse(Buffer.from(rawPaymentResponse, 'base64').toString('utf8'));
          } catch {
            paymentResponseMeta = { success: true, header: rawPaymentResponse };
          }
        }
      }

      return res.json({
        jsonrpc: "2.0",
        id: id !== undefined ? id : null,
        result: {
          content: [
            {
              type: "text",
              text: typeof toolOutputData === "string" ? toolOutputData : JSON.stringify(toolOutputData, null, 2)
            }
          ],
          ...(paymentResponseMeta ? {
            _meta: {
              "x402/payment-response": paymentResponseMeta
            }
          } : {})
        }
      });
    } catch (err: any) {
      return res.status(500).json({
        jsonrpc: "2.0",
        id: id !== undefined ? id : null,
        error: { code: -32603, message: `Internal MCP tool execution error: ${err?.message || err}` },
      });
    }
  }

  return res.status(400).json({
    jsonrpc: "2.0",
    id: id || null,
    error: { code: -32601, message: `Unsupported MCP RPC method: ${method}` },
  });
};
