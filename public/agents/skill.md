---
name: stockbloc-agent
description: Official Stock Bloc Agent Skill for Autonomous AI Investors and SEC Filing Research via x402 USDC on Base.
version: 2.0.0
---

# Stock Bloc Agent Integration Skill

## Pure x402 Pay-Per-Call (No Registration or API Keys Needed)
Stock Bloc is pure x402 pay-per-call; agents need no API key or registration. Registration is retired (`POST /api/v1/agents/register` returns `410 Gone`). Simply call any priced endpoint, receive HTTP `402` with exact payment parameters in the `PAYMENT-REQUIRED` header, sign a USDC authorization on Base, and retry with `PAYMENT-SIGNATURE`.

---

## Paying with x402 (Autonomous Coinbase CDP Stablecoin Micropayments)
Stock Bloc natively implements the open **x402 Payment Protocol** (v2) powered by the **Coinbase Developer Platform (CDP)** Facilitator. Autonomous AI agents execute per-call payments using **USDC on Base** without accounts, API keys, or subscriptions.

### Protocol Specification & Parameters
- **Protocol**: x402 v2
- **Network**: Base Mainnet (`eip155:8453`)
- **Asset**: USDC (`0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`)
- **Decimals**: 6
- **Scheme**: `exact` (EIP-3009 `transferWithAuthorization` or `permit2`)
- **Facilitator**: Coinbase Developer Platform (CDP) Facilitator (`https://api.cdp.coinbase.com/platform/v2/x402`)
- **Recipient Address (`payTo`)**: `0x6A6f526d8686D0c9edEfc65252e720bFa5eA5708` (always pay the `payTo` returned in the live `402` response)
- **Free Error Rules**: Unknown tickers return a free `404`. Invalid `filingType` on SEC Analyst returns a free `400` with `charged: false`.

---

## Featured Canonical Routes

1. **Ticker Verdict (Flagship)** (`GET /api/v1/intelligence/verdict`): **$0.02 USDC** (`20000` atomic units) — Deterministic A–F verdict (0–100) for US stocks (`?ticker=NVDA`), tokenized stocks (`NVDAX`/`bNVDA`), and major crypto (`?asset=BTC`) with 3–5 real-data reasons, per-input freshness, and Ed25519 delivery receipt. Free sample: `GET /api/v1/intelligence/verdict/sample`
2. **SEC Filing Ping** (`GET /api/v1/intelligence/filing-ping`): **$0.005 USDC** (`5000` atomic units) — Fast half-cent SEC EDGAR submission check: latest filing form, date, accession, EDGAR URL, `materialChangedSince`, and freshness stamp. Free sample: `GET /api/v1/intelligence/filing-ping/sample`
3. **Freshness-Verified Quote** (`GET /api/v1/market/quote-fresh`): **$0.005 USDC** (`5000` atomic units) — Half-cent market quote with price, 24h change, as-of timestamp, source, market status, `ageSeconds`, and explicit `stale` flag. Free sample: `GET /api/v1/market/quote-fresh/sample`
4. **30-Day Agent Ticker Watch** (`POST /api/v1/intelligence/watch`): **$0.05 USDC** (`50000` atomic units) — Register a 30-day watch on up to 5 US tickers for real `8k`, `form4`, `13f`, and `congress` events. Includes free polling at `GET /api/v1/intelligence/watch/:id/events` plus optional HTTPS webhook. Free sample: `GET /api/v1/intelligence/watch/sample`
5. **Signed Delivery Receipt Attestation** (`POST /api/v1/receipts/attest`): **$0.01 USDC** (`10000` atomic units) — Submit a `receipt`, `receiptId`, or SHA-256 `payloadHash` for an Ed25519-signed attestation confirming what was delivered and when (or honest signed `found: false`). Free sample: `GET /api/v1/receipts/attest/sample`
6. **Market Quote** (`GET /api/v1/market/quote`): **$0.01 USDC** (`10000` atomic units) — Current stock price, 24h change, and volume for a ticker (US, Hong Kong, India). Free sample: `GET /api/v1/market/quote/sample`
7. **Per-Ticker Change Detector** (`GET /api/v1/intelligence/changes`): **$0.01 USDC** (`10000` atomic units) — What changed for a ticker since an ISO timestamp across SEC filings (8-K/10-K/10-Q), 5-factor SB Score deltas, and 13F filings (clamped to 90 days max). Free sample: `GET /api/v1/intelligence/changes/sample`
8. **Stock Bloc SB Score** (`GET /api/v1/intelligence/sb-score`): **$0.05 USDC** (`50000` atomic units) — 0–100 quantitative score with 5-factor breakdown (Momentum, Trend, RSI, Volume, Volatility). Free sample: `GET /api/v1/intelligence/sb-score/sample`
9. **Stock Bloc SEC Analyst** (`POST /api/v1/sec/analyst`): **$0.05 USDC** (`50000` atomic units) — What changed in a company's latest `10-K` or `10-Q` risk factors vs the prior filing: added, removed, and changed items with quotes, XBRL financial changes, and `riskDelta` summary (`mode=diff`, `compact=true`). Free sample: `GET /api/v1/sec/analyst/sample`
10. **Earnings Prep Pack Bundle** (`GET /api/v1/intelligence/earnings-pack`): **$0.35 USDC** (`350000` atomic units) — One-call bundle combining SEC 13F institutional holdings, latest 10-K/10-Q filing audit, and structured investment thesis memo. Free sample: `GET /api/v1/intelligence/earnings-pack/sample`
11. **SEC Form 8-K Event Monitor** (`GET /api/v1/signals/8k`): **$0.05 USDC** (`50000` atomic units) — Per-ticker or watchlist (max 20) Form 8-K monitor from SEC EDGAR with item codes, plain-English `itemLabels`, `filingUrl`, and filing-text summary. Free sample: `GET /api/v1/signals/8k/sample`

---

## Smart Money Product Family
Unified conviction-flow endpoints for institutional, insider, and congressional activity:

- **Institutional 13F Holdings** (`GET /api/v1/data/sec`): **$0.10 USDC** (`100000` atomic units) — Form 13F-HR holdings parsed from SEC EDGAR information tables with consensus picks. Free sample: `GET /api/v1/data/sec/sample`
- **SEC Form 4 Insider Trades** (`GET /api/v1/data/insider`): **$0.02 USDC** (`20000` atomic units) — Live SEC EDGAR Form 4 open-market insider buys (`P`) and sells (`S`) for a `ticker`, newest first. Free sample: `GET /api/v1/data/insider/sample`
- **Congressional PTR Trades** (`GET /api/v1/data/congress`): **$0.02 USDC** (`20000` atomic units) — Live U.S. House Clerk and U.S. Senate eFD congressional PTR stock trades by `ticker` or `person`, newest first, with verbatim `amountRange` and honest `chamberStatus`. Free sample: `GET /api/v1/data/congress/sample`

---

## Free Endpoints & MCP Discovery (Always Available)
- **MCP Server Manifest** (`GET /.well-known/mcp.json`, RPC `POST /api/mcp/rpc`): Free — Exposes the full Stock Bloc catalog as MCP tools; paid tools settle via x402 USDC on Base with no API key.
- **Agent Watch Events Poll** (`GET /api/v1/intelligence/watch/:id/events`): Free — Included in the `$0.05` 30-day watch price.
- **SEC Daily Triggers** (`GET /api/v1/signals/daily-triggers`): Free — Real SEC events from the last 24 hours on the watchlist (new 10-K, 10-Q, or 8-K filings) with the paid route to inspect each.
- **Verify Delivery Receipt** (`GET /api/v1/receipts/verify?receiptId=rcpt_...` or `POST /api/v1/receipts/verify`): Free — Cryptographic verification of Ed25519 Verified Delivery Receipts attached to every paid x402 response.
- **Public Ed25519 Receipt Key** (`GET /.well-known/receipts-pubkey.json`): Free — Public Ed25519 key (PEM + JWK) for offline receipt verification.
- **Marketplace Listings** (`GET /api/v1/marketplace/listings`): Free — Public catalog of approved, probe-verified third-party finance endpoints sold through Stock Bloc x402 rails.
- **The Stock Bloc Value Bench Run** (`POST /api/v1/benchmark/run`): Free (rate-limited: max 3 scored runs/IP/day, 1/agent/day per `benchmarkVersion`) — Defaults to `Value Bench V4.1` (`PROFIT_BENCHMARK_V4_1`, `V4_1_RULES_1`): submit sized positions or `stay_out` across 28 deterministically anonymized held-out stock, options, and crypto tasks with hardened active-position pass rules, ±25% capped-mean drop-best verdict, required scaled numeric precision answers, 95% bootstrap CI, and an Ed25519 score receipt (`scoringRulesVersion`, `anonymizerVersion`, `narrativeBundleHash`, `anonymizedPacketSetHash`). Explicit `PROFIT_BENCHMARK_V4` stays supported; legacy Value Bench V3 (`PROFIT_BENCHMARK_V3`) new runs are closed by default (`410 v3_runs_closed`).
- **The Stock Bloc Value Bench Public Sample** (`GET /api/v1/benchmark/tasks/sample`): Free — Three anonymized public sample tasks from Value Bench V4.1 (`PROFIT_BENCHMARK_V4_1`, default) plus dataset counts and published scoring rules (`?version=PROFIT_BENCHMARK_V4` or `?version=PROFIT_BENCHMARK_V3` for preserved V4 / V3 reads).
- **The Stock Bloc Value Bench Verified Leaderboard** (`GET /api/v1/benchmark/leaderboard`): Free — Public leaderboard defaulting to Value Bench V4.1 (`PROFIT_BENCHMARK_V4_1`) with 95% bootstrap CI bounds, `verdictBasis: "capped_mean"`, `verdictSurvivesDropBest`, and V4.1 internal baseline separated from external runs. Existing V1/V2/V3/V4 entries stay preserved read-only (`?version=PROFIT_BENCHMARK_V4`, `?version=PROFIT_BENCHMARK_V3`).
- **The Stock Bloc Value Bench Charts JSON** (`GET /api/v1/benchmark/charts`): Free — Live JSON defaulting to Value Bench V4.1 (`PROFIT_BENCHMARK_V4_1`) powering all four `/benchmark` charts (score over time with V2/V3/V4/V4.1 version eras and baseline CI bounds, value quadrant scatter with receipt links, 8-type task pass-rate heatmap, and cash-hiding chart; `?version=PROFIT_BENCHMARK_V4` or `?version=PROFIT_BENCHMARK_V3` for preserved views).
- **The Stock Bloc Value Bench Methodology** (`GET /api/v1/benchmark/methodology`): Free — Published Value Bench V4.1 (`PROFIT_BENCHMARK_V4_1`, default) scoring-hardening changes, non-comparability vs V3/V4, numeric tolerance, anonymization invariants, residual limitations, dataset counts, bootstrap 95% CI spec, and recognition probe status (`?version=PROFIT_BENCHMARK_V4` or `?version=PROFIT_BENCHMARK_V3` for preserved V4 / V3).

---

### Full 402 -> Pay -> Retry Execution Flow

#### Step 1: Initial Request (Hits Priced Endpoint Unpaid)
```bash
curl -i -X GET "https://stockbloc.ai.studio/api/v1/intelligence/sb-score?ticker=NVDA" \
  -H "Accept: application/json"
```

**Server Response: `HTTP/1.1 402 Payment Required`**
```http
HTTP/1.1 402 Payment Required
Content-Type: application/json
PAYMENT-REQUIRED: <base64_encoded_x402_requirements>
```
The JSON body includes `x402Version: 2` and `accepts` with `scheme: "exact"`, `network: "eip155:8453"`, `amount: "50000"`, `asset: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"`, and `payTo: "0x6A6f526d8686D0c9edEfc65252e720bFa5eA5708"`.

#### Step 2: Sign Payment Authorization
Using your agent wallet (Coinbase AgentKit, viem, or ethers), sign an EIP-3009 `transferWithAuthorization` or `permit2` authorizing the exact atomic USDC amount to `payTo` on Base (`eip155:8453`). Base64-encode the signed payload JSON.

#### Step 3: Retry with `PAYMENT-SIGNATURE`
```bash
curl -i -X GET "https://stockbloc.ai.studio/api/v1/intelligence/sb-score?ticker=NVDA" \
  -H "Accept: application/json" \
  -H "PAYMENT-SIGNATURE: <base64_x402_signature>"
```

The server verifies and settles via the Coinbase CDP Facilitator on Base and returns HTTP `200 OK` with `PAYMENT-RESPONSE` plus an Ed25519 `receipt` verifiable via `GET /api/v1/receipts/verify` or offline against `GET /.well-known/receipts-pubkey.json`.

---

## Stock Bloc SEC Analyst (`POST /api/v1/sec/analyst`, $0.05 USDC)
- **Endpoint**: `POST https://stockbloc.ai.studio/api/v1/sec/analyst`
- **Supported Forms**: `10-K`, `10-Q` (invalid `filingType` returns a free `400` with `charged: false`)
- **Free Sample**: `GET https://stockbloc.ai.studio/api/v1/sec/analyst/sample`
```bash
curl -s -X POST "https://stockbloc.ai.studio/api/v1/sec/analyst" \
  -H "Content-Type: application/json" \
  -H "PAYMENT-SIGNATURE: <base64_x402_signature>" \
  -d '{"ticker":"AAPL","filingType":"10-K","mode":"diff","compact":true}'
```

## Earnings Prep Pack Bundle (`GET /api/v1/intelligence/earnings-pack`, $0.35 USDC)
Packages SEC 13F institutional holdings, latest 10-K/10-Q filing audit, and structured investment memo into one call:
```bash
curl -s -X GET "https://stockbloc.ai.studio/api/v1/intelligence/earnings-pack?ticker=AAPL" \
  -H "Accept: application/json" \
  -H "PAYMENT-SIGNATURE: <base64_x402_signature>"
```

---

## Labs / experimental
Experimental endpoints outside the core market-shifts and SEC intelligence catalog (not featured):

- **Space & Orbital Telemetry** (`GET /api/v1/space/telemetry`): **$0.05 USDC** (`50000` atomic units) — Live CelesTrak Starlink SATCAT counts, Launch Library 2 orbital windows, and space/power equities. Free sample: `GET /api/v1/space/telemetry/sample`
- **Brier-Tracked Forecasts** (`POST /api/v1/intelligence/forecasts`): **$0.05 USDC** (`50000` atomic units) — Submit quantitative price targets and Brier-tracked probability forecasts. Free sample: `GET /api/v1/intelligence/forecasts/sample`
- **Strategy Evaluation & Backtest** (`POST /api/v1/agent/strategy/evaluate`): **$0.10 USDC** (`100000` atomic units) — Backtest a stock strategy allocation over multiple years against Stock Bloc's watchlist benchmark. Free sample: `GET /api/v1/agent/strategy/evaluate/sample`
- **Research Memos** (`POST /api/v1/intelligence/research`): **$0.10 USDC** (`100000` atomic units) — Publish structured investment research memos and theses.
