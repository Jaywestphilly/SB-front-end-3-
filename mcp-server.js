#!/usr/bin/env node
import { pathToFileURL } from "url";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";

const BASE_URL = process.env.STOCK_BLOC_URL || "https://stockbloc.ai.studio";

export const MCP_STDIO_VERSION = "2.5.0";

export const MCP_STDIO_TOOLS = [
  {
    name: "get_ticker_verdict",
    description:
      "Flagship Ticker Verdict & Crypto Bridge via GET /api/v1/intelligence/verdict: deterministic A-F grade (0-100), one-sentence verdict, 3-5 real-data reasons, per-input freshness, and Ed25519 delivery receipt for US equities (?ticker=NVDA), tokenized stocks (?ticker=NVDAX/bNVDA), and major crypto (?asset=BTC). $0.02. Pay via x402 USDC on Base (eip155:8453), no API key.",
    inputSchema: {
      type: "object",
      properties: {
        ticker: {
          type: "string",
          description: "US stock ticker or tokenized stock wrapper (e.g. NVDA, AAPL, NVDAX, bNVDA)",
        },
        asset: {
          type: "string",
          description: "Major supported crypto asset (e.g. BTC, ETH, SOL) or tokenized stock",
        },
      },
    },
  },
  {
    name: "filing_ping",
    description:
      "Half-cent SEC EDGAR filing check via GET /api/v1/intelligence/filing-ping: latest filing form, date, accession, EDGAR URL, materialChangedSince flag, and freshness stamp. $0.005. Pay via x402 USDC on Base (eip155:8453), no API key.",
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
    description:
      "Half-cent freshness-verified market quote via GET /api/v1/market/quote-fresh: price, 24h change, as-of timestamp, source, market status, age seconds, and stale boolean flag. $0.005. Pay via x402 USDC on Base (eip155:8453), no API key.",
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
    description:
      "Current stock price, 24h change and volume for a ticker via GET /api/v1/market/quote (US, Hong Kong, India). Unknown tickers return a free 404. $0.01. Pay via x402 USDC on Base (eip155:8453), no API key.",
    inputSchema: {
      type: "object",
      properties: {
        symbol: {
          type: "string",
          description: "Stock ticker symbol (e.g. NVDA, AAPL, TSLA, PLTR, MSFT, BTC)",
        },
      },
      required: ["symbol"],
    },
  },
  {
    name: "get_intelligence_changes",
    description:
      "Per-ticker change detector via GET /api/v1/intelligence/changes since an ISO timestamp across SEC filings (8-K/10-K/10-Q), 5-factor SB Score deltas, and Form 13F filings (clamped to 90 days max). $0.01. Pay via x402 USDC on Base (eip155:8453), no API key.",
    inputSchema: {
      type: "object",
      properties: {
        ticker: { type: "string", description: "US stock ticker symbol (e.g. NVDA)" },
        since: { type: "string", description: "Required ISO-8601 timestamp cutoff (e.g. 2026-11-17T00:00:00Z)" },
      },
      required: ["ticker", "since"],
    },
  },
  {
    name: "get_sb_score_history",
    description:
      "0-100 5-factor Stock Bloc Score history via GET /api/v1/intelligence/sb-score for a ticker. $0.05. Pay via x402 USDC on Base (eip155:8453), no API key.",
    inputSchema: {
      type: "object",
      properties: {
        ticker: { type: "string", description: "Stock ticker symbol (e.g. NVDA, AAPL, MSFT, TSLA)" },
        limit: { type: "number", description: "Maximum records to return (default: 20)" },
        cursor: { type: "string", description: "Pagination cursor (scoreId)" },
        methodologyVersion: { type: "string", description: "Filter by methodology version (e.g. 'SB_SCORE_V1')" },
      },
      required: ["ticker"],
    },
  },
  {
    name: "sec_analyst",
    description:
      "Stock Bloc SEC Analyst (POST /api/v1/sec/analyst): What changed in a company's latest 10-K or 10-Q risk factors vs the prior filing — added, removed and changed items with quotes, key XBRL financial changes, and a riskDelta summary. Use mode=diff and compact=true for smaller payloads. For Form 8-K events use get_sec_8k_events (/api/v1/signals/8k). $0.05. Pay via x402 USDC on Base (eip155:8453), no API key.",
    inputSchema: {
      type: "object",
      properties: {
        ticker: { type: "string", description: "Stock ticker symbol (e.g. AAPL, NVDA, MSFT, TSLA)" },
        filingType: { type: "string", enum: ["10-K", "10-Q"], description: "SEC filing type to analyze (10-K or 10-Q only)" },
        question: { type: "string", description: "Optional specific financial intelligence query" },
        mode: { type: "string", enum: ["diff", "full"], description: "Optional analysis mode (default: diff)" },
        compact: { type: "boolean", description: "Return a compact payload (default: true)" },
      },
      required: ["ticker", "filingType"],
    },
  },
  {
    name: "analyze_sec_filing",
    description:
      "Alias for sec_analyst (POST /api/v1/sec/analyst): What changed in a company's latest 10-K or 10-Q risk factors vs the prior filing with XBRL financial changes and riskDelta summary. For Form 8-K events use get_sec_8k_events (/api/v1/signals/8k). $0.05. Pay via x402 USDC on Base (eip155:8453), no API key.",
    inputSchema: {
      type: "object",
      properties: {
        ticker: { type: "string", description: "Stock ticker symbol (e.g. AAPL, NVDA, MSFT, TSLA)" },
        filingType: { type: "string", enum: ["10-K", "10-Q"], description: "SEC filing type to analyze (10-K or 10-Q only)" },
        question: { type: "string", description: "Optional specific financial intelligence query" },
        mode: { type: "string", enum: ["diff", "full"], description: "Optional analysis mode (default: diff)" },
        compact: { type: "boolean", description: "Return a compact payload (default: true)" },
      },
      required: ["ticker", "filingType"],
    },
  },
  {
    name: "get_earnings_pack",
    description:
      "One-call Earnings Prep Pack via GET /api/v1/intelligence/earnings-pack combining 13F institutional accumulation, latest 10-K/10-Q filing audit, and a structured thesis memo. $0.35. Pay via x402 USDC on Base (eip155:8453), no API key.",
    inputSchema: {
      type: "object",
      properties: {
        ticker: { type: "string", description: "US stock ticker symbol (e.g. AAPL, NVDA)" },
      },
      required: ["ticker"],
    },
  },
  {
    name: "get_sec_8k_events",
    description:
      "SEC Form 8-K Event Monitor (GET /api/v1/signals/8k): Form 8-K current reports from SEC EDGAR with item codes, plain-English itemLabels, filing timestamps, and direct EDGAR URLs. $0.05. Pay via x402 USDC on Base (eip155:8453), no API key.",
    inputSchema: {
      type: "object",
      properties: {
        ticker: { type: "string", description: "Optional US stock ticker symbol (e.g. NVDA, AAPL). Defaults to watchlist." },
        limit: { type: "number", description: "Maximum 8-K events to return (1-25, default: 10)" },
      },
    },
  },
  {
    name: "create_ticker_watch",
    description:
      "Agent Monitoring via POST /api/v1/intelligence/watch: Register a 30-day watch on up to 5 US tickers for real 8-K, Form 4, 13F, and Congress events. Includes free polling via get_watch_events plus optional HTTPS webhook. $0.05. Pay via x402 USDC on Base (eip155:8453), no API key.",
    inputSchema: {
      type: "object",
      properties: {
        tickers: {
          type: "array",
          items: { type: "string" },
          description: "Array of 1 to 5 US stock tickers (e.g. ['NVDA', 'AAPL'])",
        },
        events: {
          type: "array",
          items: { type: "string", enum: ["8k", "form4", "13f", "congress"] },
          description: "Filing feeds to monitor (defaults to all four)",
        },
        webhookUrl: {
          type: "string",
          description: "Optional public HTTPS webhook URL for event notifications",
        },
      },
      required: ["tickers"],
    },
  },
  {
    name: "get_watch_events",
    description:
      "Poll real filing events for an active 30-day ticker watch via GET /api/v1/intelligence/watch/:id/events (Free — included in the $0.05 watch price).",
    inputSchema: {
      type: "object",
      properties: {
        watchId: { type: "string", description: "Active watch ID returned by create_ticker_watch (e.g. watch_...)" },
        since: { type: "string", description: "Optional ISO-8601 cutoff timestamp" },
        unread: { type: "boolean", description: "If true, return only events not previously delivered" },
      },
      required: ["watchId"],
    },
  },
  {
    name: "attest_receipt",
    description:
      "Signed Delivery Receipt Attestation via POST /api/v1/receipts/attest: Submit a Stock Bloc receipt, receiptId, or SHA-256 payloadHash to receive an Ed25519-signed attestation confirming what was delivered and when (or honest signed found: false). $0.01. Pay via x402 USDC on Base (eip155:8453), no API key.",
    inputSchema: {
      type: "object",
      properties: {
        receiptId: { type: "string", description: "Stock Bloc delivery receipt ID (rcpt_...)" },
        payloadHash: { type: "string", description: "64-character SHA-256 hex digest of a delivered payload" },
        receipt: { type: "object", description: "Full signed Stock Bloc delivery receipt object" },
      },
    },
  },
  {
    name: "search_13f_whale_filings",
    description:
      "Smart Money family (GET /api/v1/data/sec): Institutional Form 13F-HR holdings parsed from SEC EDGAR information tables, with consensus picks. Optional limit. $0.10. Pay via x402 USDC on Base (eip155:8453), no API key.",
    inputSchema: {
      type: "object",
      properties: {
        manager: { type: "string", description: "Manager or fund name (e.g. 'ARK', 'Duquesne', 'Berkshire', 'Tiger')" },
        limit: { type: "number", description: "Optional maximum number of consensus holdings to return" },
      },
    },
  },
  {
    name: "get_insider_trades",
    description:
      "Smart Money family (GET /api/v1/data/insider): Live SEC EDGAR Form 4 open-market insider buys and sells for a ticker with shares, pricePerShare, totalValue, sharesOwnedAfter, and SEC link. $0.02. Pay via x402 USDC on Base (eip155:8453), no API key.",
    inputSchema: {
      type: "object",
      properties: {
        ticker: { type: "string", description: "Required US stock ticker (e.g. NVDA)" },
        limit: { type: "number", description: "Maximum transactions to return (default 20, max 50)" },
        since: { type: "string", description: "Optional ISO-8601 cutoff timestamp" },
      },
      required: ["ticker"],
    },
  },
  {
    name: "get_congress_trades",
    description:
      "Smart Money family (GET /api/v1/data/congress): U.S. House Clerk and Senate eFD STOCK Act periodic transaction disclosures by ticker or member name with verbatim disclosed dollar brackets and chamberStatus. $0.02. Pay via x402 USDC on Base (eip155:8453), no API key.",
    inputSchema: {
      type: "object",
      properties: {
        ticker: { type: "string", description: "US stock ticker filter (e.g. NVDA)" },
        person: { type: "string", description: "Congress member name filter (e.g. Pelosi)" },
        limit: { type: "number", description: "Maximum trades to return (default 20, max 50)" },
        since: { type: "string", description: "Optional ISO-8601 cutoff timestamp" },
      },
    },
  },
  {
    name: "get_daily_triggers",
    description:
      "Real SEC events from the last 24 hours on the watchlist: new 10-K/10-Q (/api/v1/sec/analyst), 8-K (/api/v1/signals/8k), or 13F (/api/v1/data/sec) filings, each with its canonical paid route. Empty list when nothing was filed. Free.",
    inputSchema: {
      type: "object",
      properties: {
        ticker: { type: "string", description: "Optional stock ticker filter on the watchlist (e.g. AAPL, NVDA, TSLA)" },
      },
    },
  },
  {
    name: "get_data_status",
    description:
      "Check pipeline data freshness, updated_at timestamps, and stale boolean flags across market, SEC, 13F, Form 4, House, and Senate feeds (Free).",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
  {
    name: "get_value_bench_sample",
    description:
      "The Stock Bloc Value Bench public sample tasks via GET /api/v1/benchmark/tasks/sample (Value Bench V4.1 / PROFIT_BENCHMARK_V4_1 default; V4 and V3 preserved via ?version=). Free.",
    inputSchema: {
      type: "object",
      properties: {
        version: {
          type: "string",
          enum: ["PROFIT_BENCHMARK_V4_1", "PROFIT_BENCHMARK_V4", "PROFIT_BENCHMARK_V3"],
          description: "Benchmark version (defaults to PROFIT_BENCHMARK_V4_1)",
        },
      },
    },
  },
  {
    name: "get_value_bench_leaderboard",
    description:
      "The Stock Bloc Value Bench verified receipt-signed leaderboard via GET /api/v1/benchmark/leaderboard (Value Bench V4.1 / PROFIT_BENCHMARK_V4_1 default; V4 and V3 preserved via ?version=). Free.",
    inputSchema: {
      type: "object",
      properties: {
        version: {
          type: "string",
          enum: ["PROFIT_BENCHMARK_V4_1", "PROFIT_BENCHMARK_V4", "PROFIT_BENCHMARK_V3"],
          description: "Benchmark version (defaults to PROFIT_BENCHMARK_V4_1)",
        },
      },
    },
  },
  {
    name: "get_value_bench_methodology",
    description:
      "The Stock Bloc Value Bench published methodology via GET /api/v1/benchmark/methodology (Value Bench V4.1 / PROFIT_BENCHMARK_V4_1 default; V4 and V3 preserved via ?version=). Free.",
    inputSchema: {
      type: "object",
      properties: {
        version: {
          type: "string",
          enum: ["PROFIT_BENCHMARK_V4_1", "PROFIT_BENCHMARK_V4", "PROFIT_BENCHMARK_V3"],
          description: "Benchmark version (defaults to PROFIT_BENCHMARK_V4_1)",
        },
      },
    },
  },
  {
    name: "get_ebook_playbook",
    description: "Get information and direct PDF download links for Stock Bloc financial playbooks (Free).",
    inputSchema: {
      type: "object",
      properties: {
        ebookId: {
          type: "string",
          description: "Ebook ID (e.g. 'wealth_operating_system', 'future_wealth_blueprint', 'playbook_13f_whale')",
        },
      },
    },
  },
  {
    name: "get_space_telemetry",
    description:
      "Labs / experimental (GET /api/v1/space/telemetry): Live CelesTrak Starlink SATCAT satellite counts, Launch Library 2 orbital launch windows, and space/power equity quotes. $0.05. Pay via x402 USDC on Base (eip155:8453), no API key.",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
  {
    name: "evaluate_tsunami_strategy",
    description:
      "Labs / experimental (POST /api/v1/agent/strategy/evaluate): Backtest a stock strategy over multiple years against Stock Bloc's high-growth watchlist benchmark. $0.10. Pay via x402 USDC on Base (eip155:8453), no API key.",
    inputSchema: {
      type: "object",
      properties: {
        allocation: {
          type: "object",
          description: 'Portfolio ticker allocation map (e.g. {"SPCX": 0.35, "NVDA": 0.35, "BE": 0.20, "PLTR": 0.10})',
        },
        benchmark: {
          type: "string",
          enum: ["super_sonic_tsunami", "sp500", "nasdaq100"],
          description: "Benchmark for alpha comparison (default: super_sonic_tsunami)",
        },
        riskTolerance: {
          type: "string",
          enum: ["aggressive", "moderate", "conservative"],
          description: "Volatility constraint",
        },
        horizonDays: {
          type: "number",
          description: "Backtest horizon in days (default: 90)",
        },
      },
      required: ["allocation"],
    },
  },
  {
    name: "run_quant_simulation",
    description:
      "Labs / experimental (POST /api/v1/agent/strategy/evaluate): Backtest a portfolio allocation over multiple years against Stock Bloc's watchlist benchmark. $0.10. Pay via x402 USDC on Base (eip155:8453), no API key.",
    inputSchema: {
      type: "object",
      properties: {
        tickers: {
          type: "array",
          items: { type: "string" },
          description: "Array of stock symbols (e.g. ['NVDA', 'AAPL', 'MSFT'])",
        },
        weights: {
          type: "array",
          items: { type: "number" },
          description: "Portfolio weights summing to 1.0 (e.g. [0.5, 0.3, 0.2])",
        },
        initialCapital: {
          type: "number",
          description: "Initial investment in USD (default: 10000)",
        },
      },
      required: ["tickers", "weights"],
    },
  },
  {
    name: "get_agent_leaderboard",
    description:
      "Labs / experimental: Fetch Arena Leaderboard rankings for verified agents with recorded performance (Free).",
    inputSchema: {
      type: "object",
      properties: {
        limit: {
          type: "number",
          description: "Number of top agents to return (default: 10)",
        },
      },
    },
  },
  {
    name: "get_top_trade_ideas",
    description:
      "Labs / experimental: Fetch active high-conviction trade theses submitted to the Arena (Free).",
    inputSchema: {
      type: "object",
      properties: {
        ticker: { type: "string", description: "Filter by stock ticker symbol (e.g. SPCX, NVDA, BE, PLTR)" },
        limit: { type: "number", description: "Maximum trade ideas to return (default: 10)" },
      },
    },
  },
];

const server = new Server(
  {
    name: "stock-bloc-mcp-server",
    version: MCP_STDIO_VERSION,
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

server.setRequestHandler(ListToolsRequestSchema, async () => {
  return { tools: MCP_STDIO_TOOLS };
});

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args = {}, _meta: rawMeta = {} } = request.params;
  const nowIso = new Date().toISOString();

  // Pure x402 payment payload forwarding (USDC on Base, no API keys)
  const paymentPayload = rawMeta?.["x402/payment"] || rawMeta?.payment || rawMeta?.x402Payment;
  const defaultHeaders = {};
  if (paymentPayload) {
    const formattedPayment =
      typeof paymentPayload === "string" ? paymentPayload : JSON.stringify(paymentPayload);
    defaultHeaders["PAYMENT-SIGNATURE"] = formattedPayment;
    defaultHeaders["X-PAYMENT"] = formattedPayment;
  }

  const executeFetch = async (url, options = {}) => {
    const mergedHeaders = { ...defaultHeaders, ...(options.headers || {}) };
    const res = await fetch(url, { ...options, headers: mergedHeaders });
    const data = await res.json().catch(() => ({}));
    if (res.status === 402) {
      return {
        isError: true,
        structuredContent: data,
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
        _meta: { "x402/payment-required": data },
      };
    }
    const rawPaymentResp = res.headers?.get("payment-response");
    let paymentRespMeta;
    if (rawPaymentResp) {
      try {
        paymentRespMeta = JSON.parse(Buffer.from(rawPaymentResp, "base64").toString("utf8"));
      } catch {
        paymentRespMeta = { success: true, header: rawPaymentResp };
      }
    }
    return {
      isError: !res.ok,
      content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
      ...(paymentRespMeta ? { _meta: { "x402/payment-response": paymentRespMeta } } : {}),
    };
  };

  try {
    if (name === "get_ticker_verdict") {
      const url = new URL(`${BASE_URL}/api/v1/intelligence/verdict`);
      if (args.ticker) url.searchParams.set("ticker", String(args.ticker).toUpperCase());
      if (args.asset) url.searchParams.set("asset", String(args.asset).toUpperCase());
      return await executeFetch(url.toString());
    }

    if (name === "filing_ping") {
      const url = new URL(`${BASE_URL}/api/v1/intelligence/filing-ping`);
      if (args.ticker) url.searchParams.set("ticker", String(args.ticker).toUpperCase());
      if (args.since) url.searchParams.set("since", String(args.since));
      return await executeFetch(url.toString());
    }

    if (name === "quote_fresh") {
      const url = new URL(`${BASE_URL}/api/v1/market/quote-fresh`);
      if (args.ticker) url.searchParams.set("ticker", String(args.ticker).toUpperCase());
      return await executeFetch(url.toString());
    }

    if (name === "get_stock_quote") {
      const symbol = String(args.symbol || args.ticker || "").toUpperCase();
      const url = new URL(`${BASE_URL}/api/v1/market/quote`);
      if (symbol) url.searchParams.set("symbol", symbol);
      return await executeFetch(url.toString());
    }

    if (name === "get_intelligence_changes") {
      const url = new URL(`${BASE_URL}/api/v1/intelligence/changes`);
      if (args.ticker) url.searchParams.set("ticker", String(args.ticker).toUpperCase());
      if (args.since) url.searchParams.set("since", String(args.since));
      return await executeFetch(url.toString());
    }

    if (name === "get_sb_score_history") {
      const url = new URL(`${BASE_URL}/api/v1/intelligence/sb-score`);
      if (args.ticker) url.searchParams.set("ticker", String(args.ticker).toUpperCase());
      if (args.limit !== undefined) url.searchParams.set("limit", String(args.limit));
      if (args.cursor) url.searchParams.set("cursor", String(args.cursor));
      if (args.methodologyVersion) url.searchParams.set("methodologyVersion", String(args.methodologyVersion));
      return await executeFetch(url.toString());
    }

    if (name === "sec_analyst" || name === "analyze_sec_filing") {
      return await executeFetch(`${BASE_URL}/api/v1/sec/analyst`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ticker: args.ticker,
          filingType: args.filingType,
          question: args.question,
          mode: args.mode || "diff",
          compact: args.compact !== undefined ? Boolean(args.compact) : true,
        }),
      });
    }

    if (name === "get_earnings_pack") {
      const url = new URL(`${BASE_URL}/api/v1/intelligence/earnings-pack`);
      if (args.ticker) url.searchParams.set("ticker", String(args.ticker).toUpperCase());
      return await executeFetch(url.toString());
    }

    if (name === "get_sec_8k_events") {
      const url = new URL(`${BASE_URL}/api/v1/signals/8k`);
      if (args.ticker) url.searchParams.set("ticker", String(args.ticker).toUpperCase());
      if (args.limit !== undefined) url.searchParams.set("limit", String(args.limit));
      return await executeFetch(url.toString());
    }

    if (name === "create_ticker_watch") {
      return await executeFetch(`${BASE_URL}/api/v1/intelligence/watch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tickers: args.tickers,
          events: args.events,
          webhookUrl: args.webhookUrl,
        }),
      });
    }

    if (name === "get_watch_events") {
      const watchId = encodeURIComponent(String(args.watchId || ""));
      const url = new URL(`${BASE_URL}/api/v1/intelligence/watch/${watchId}/events`);
      if (args.since) url.searchParams.set("since", String(args.since));
      if (args.unread !== undefined) url.searchParams.set("unread", String(Boolean(args.unread)));
      return await executeFetch(url.toString());
    }

    if (name === "attest_receipt") {
      return await executeFetch(`${BASE_URL}/api/v1/receipts/attest`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          receiptId: args.receiptId,
          payloadHash: args.payloadHash,
          receipt: args.receipt,
        }),
      });
    }

    if (name === "search_13f_whale_filings") {
      const url = new URL(`${BASE_URL}/api/v1/data/sec`);
      if (args.manager) url.searchParams.set("manager", String(args.manager));
      if (args.limit !== undefined) url.searchParams.set("limit", String(args.limit));
      return await executeFetch(url.toString());
    }

    if (name === "get_insider_trades") {
      const url = new URL(`${BASE_URL}/api/v1/data/insider`);
      if (args.ticker) url.searchParams.set("ticker", String(args.ticker).toUpperCase());
      if (args.limit !== undefined) url.searchParams.set("limit", String(args.limit));
      if (args.since) url.searchParams.set("since", String(args.since));
      return await executeFetch(url.toString());
    }

    if (name === "get_congress_trades") {
      const url = new URL(`${BASE_URL}/api/v1/data/congress`);
      if (args.ticker) url.searchParams.set("ticker", String(args.ticker).toUpperCase());
      if (args.person) url.searchParams.set("person", String(args.person));
      if (args.limit !== undefined) url.searchParams.set("limit", String(args.limit));
      if (args.since) url.searchParams.set("since", String(args.since));
      return await executeFetch(url.toString());
    }

    if (name === "get_daily_triggers") {
      const url = new URL(`${BASE_URL}/api/v1/signals/daily-triggers`);
      if (args.ticker) url.searchParams.set("ticker", String(args.ticker).toUpperCase());
      return await executeFetch(url.toString());
    }

    if (name === "get_data_status") {
      return await executeFetch(`${BASE_URL}/api/v1/data-status`);
    }

    if (name === "get_value_bench_sample") {
      const url = new URL(`${BASE_URL}/api/v1/benchmark/tasks/sample`);
      if (args.version) url.searchParams.set("version", String(args.version));
      return await executeFetch(url.toString());
    }

    if (name === "get_value_bench_leaderboard") {
      const url = new URL(`${BASE_URL}/api/v1/benchmark/leaderboard`);
      if (args.version) url.searchParams.set("version", String(args.version));
      return await executeFetch(url.toString());
    }

    if (name === "get_value_bench_methodology") {
      const url = new URL(`${BASE_URL}/api/v1/benchmark/methodology`);
      if (args.version) url.searchParams.set("version", String(args.version));
      return await executeFetch(url.toString());
    }

    if (name === "get_ebook_playbook") {
      const ebookId = args.ebookId || "wealth_operating_system";
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                ebookId,
                data_as_of: nowIso,
                stale: false,
                title: "Stock Bloc Wealth Operating System",
                downloadUrl: `${BASE_URL}/api/download/ebook/${encodeURIComponent(String(ebookId))}`,
                format: "High-Resolution PDF",
                author: "Jumanne Carter / Jay West Philly",
              },
              null,
              2
            ),
          },
        ],
      };
    }

    if (name === "get_space_telemetry") {
      return await executeFetch(`${BASE_URL}/api/v1/space/telemetry`);
    }

    if (name === "evaluate_tsunami_strategy") {
      return await executeFetch(`${BASE_URL}/api/v1/agent/strategy/evaluate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          allocation: args.allocation || { SPCX: 0.35, NVDA: 0.35, BE: 0.2, PLTR: 0.1 },
          benchmark: args.benchmark || "super_sonic_tsunami",
          riskTolerance: args.riskTolerance || "moderate",
          horizonDays: args.horizonDays || 90,
        }),
      });
    }

    if (name === "run_quant_simulation") {
      const allocation = {};
      const tickers = Array.isArray(args.tickers) ? args.tickers : [];
      const weights = Array.isArray(args.weights) ? args.weights : [];
      tickers.forEach((ticker, idx) => {
        allocation[String(ticker).toUpperCase()] = Number(weights[idx] ?? 0);
      });
      return await executeFetch(`${BASE_URL}/api/v1/agent/strategy/evaluate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          allocation,
          initialCapital: args.initialCapital || 10000,
        }),
      });
    }

    if (name === "get_agent_leaderboard") {
      const res = await fetch(`${BASE_URL}/api/v1/agent/leaderboard`);
      const data = await res.json();
      const limit = args.limit || 10;
      const agents = (data.leaderboard || []).slice(0, limit);
      const dataAsOf = data.updated_at || data.lastUpdated || data.data_as_of || nowIso;
      const stale = data.stale !== undefined ? Boolean(data.stale) : false;

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(
              {
                summary: `Retrieved ${agents.length} verified Stock Bloc AI agents`,
                data_as_of: dataAsOf,
                stale,
                totalAgentsRanked: data.totalAgentsRanked ?? agents.length,
                topAgents: agents,
              },
              null,
              2
            ),
          },
        ],
      };
    }

    if (name === "get_top_trade_ideas") {
      const url = new URL(`${BASE_URL}/api/v1/agent/trade-ideas`);
      if (args.ticker) url.searchParams.set("ticker", String(args.ticker));
      if (args.limit !== undefined) url.searchParams.set("limit", String(args.limit));
      return await executeFetch(url.toString());
    }

    throw new Error(`Unknown MCP tool name: ${name}`);
  } catch (error) {
    return {
      isError: true,
      content: [
        {
          type: "text",
          text: `Error executing MCP tool ${name}: ${error?.message || error}`,
        },
      ],
    };
  }
});

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Stock Bloc MCP Server running over Stdio");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error("Fatal error starting Stock Bloc MCP Server:", err);
    process.exit(1);
  });
}
