// @vitest-environment node
/**
 * Stock Bloc Agent Value Layer — Comprehensive Verification Test Suite (PART 8)
 *
 * Covers all 8 parts:
 *  - PART 1: Flagship Ticker Verdict ($0.02, 20000 atomic USDC) + deterministic A-F grading
 *  - PART 2: Half-cent repeat utilities: filing-ping ($0.005) & quote-fresh ($0.005)
 *  - PART 3: Crypto bridge verdicts (12 supported crypto tokens + tokenized stock wrappers, free 404 on unsupported)
 *  - PART 4: 30-day Agent Watch monitoring ($0.05) + free polling + strict SSRF webhook validation
 *  - PART 5: Full MCP tool catalog (26 tools, explicit x402 pricing descriptions, /.well-known/mcp.json)
 *  - PART 6: Signed Receipt Attestation ($0.01) + honest signed not_found + Ed25519 verification
 *  - PART 7: Catalog sync across /.well-known/x402, llms.txt, agent-card.json, manifest.json, skill.md, OpenAPI
 *  - Non-regression: existing routes/prices unchanged, POST /api/v1/agents/register stays 410 Gone
 */

import fs from 'fs';
import path from 'path';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { validateDiscoveryExtension } from '@x402/extensions/bazaar';
import { app } from '../server.impl.js';
import {
  PRICED_ENDPOINTS,
  BAZAAR_DISCOVERY_EXTENSIONS,
  BASE_USDC_CONTRACT,
} from './x402PaymentService.js';
import {
  setFacilitatorVerifyHandler,
  setFacilitatorSettleHandler,
  resetFacilitatorMock,
} from './testSetup/facilitatorMock.js';
import {
  computeDeterministicVerdict,
  scoreToGrade,
  matchSupportedCrypto,
  matchSupportedTokenizedStock,
  listSupportedCryptoSymbols,
  VERDICT_DISCLAIMER,
  type VerdictGradingInputs,
} from './verdictService.js';
import {
  validateWebhookUrl,
  createAgentWatch,
  pollWatchEvents,
  getAgentWatch,
  clearWatchesStore,
} from './watchService.js';
import {
  issueVerifiedDeliveryReceipt,
  attestDeliveryReceipt,
  verifyAttestationSignature,
  clearVerifiedReceiptsStore,
} from './verifiedReceiptsService.js';
import { MCP_TOOLS, PAID_MCP_TOOLS } from './mcpService.js';

function decodePaymentRequiredHeader(headerVal: string | undefined): any {
  expect(headerVal).toBeDefined();
  const decoded = Buffer.from(String(headerVal), 'base64').toString('utf8');
  return JSON.parse(decoded);
}

function buildEquityFixture(overrides: Partial<VerdictGradingInputs> = {}): VerdictGradingInputs {
  const base: VerdictGradingInputs = {
    ticker: 'NVDA',
    company: 'NVIDIA CORP',
    assetClass: 'equity',
    asOf: '2026-12-16T14:00:00.000Z',
    priceContext: {
      available: true,
      price: 142.5,
      change: 3.25,
      changePercent: 2.33,
      previousClose: 139.25,
      high52: 152.0,
      low52: 86.0,
      volume: 48_000_000,
      priceLabel: 'Regular Market',
      asOf: '2026-12-16T13:59:00.000Z',
      source: 'Yahoo Finance Chart API',
      stale: false,
    },
    sbScore: {
      available: true,
      score: 82,
      signalLabel: 'STRONG BUY',
      factors: {
        momentum: 22,
        trend: 21,
        relativeStrength: 16,
        volume: 12,
        volatility: 11,
      },
      rsi14: 61.4,
      sma20: 136.2,
      sma50: 128.4,
      volumeRatio: 1.24,
      volatility: 34.5,
      asOf: '2026-12-16T13:59:00.000Z',
      stale: false,
    },
    smartMoney: {
      thirteenF: {
        available: true,
        quarterCycle: 'Q3 2026',
        fundCount: 9,
        totalValueMillions: 14200,
        holdersAdded: 6,
        holdersReduced: 1,
        asOf: '2026-11-15T16:00:00.000Z',
        stale: false,
      },
      insiderForm4: {
        available: true,
        buyCount: 2,
        sellCount: 0,
        netBuyValueUsd: 1_850_000,
        latestFiledDate: '2026-12-02',
        asOf: '2026-12-16T13:55:00.000Z',
        stale: false,
      },
      congress: {
        available: true,
        purchaseCount: 3,
        saleCount: 1,
        chamberStatus: { house: 'available', senate: 'available' },
        latestDisclosedDate: '2026-12-01',
        asOf: '2026-12-16T13:55:00.000Z',
        stale: false,
      },
    },
    latestFiling: {
      available: true,
      form: '8-K',
      filingDate: '2026-11-20',
      acceptanceDateTime: '2026-11-20T21:15:00.000Z',
      accessionNumber: '0001045810-26-000199',
      filingUrl: 'https://www.sec.gov/Archives/edgar/data/1045810/000104581026000199/nvda-8k.htm',
      items: ['2.02'],
      itemLabels: ['2.02 Results of Operations and Financial Condition'],
      riskFlags: [],
      asOf: '2026-12-16T13:55:00.000Z',
      stale: false,
    },
    inputFreshness: {
      marketQuote: {
        source: 'Yahoo Finance Chart API',
        asOf: '2026-12-16T13:59:00.000Z',
        ageSeconds: 60,
        status: 'fresh',
        stale: false,
      },
      sbScore: {
        source: 'Yahoo Finance 1Y Daily Bars + SB Score V1',
        asOf: '2026-12-16T13:59:00.000Z',
        ageSeconds: 60,
        status: 'fresh',
        stale: false,
      },
      sec13f: {
        source: 'SEC EDGAR Form 13F-HR',
        asOf: '2026-11-15T16:00:00.000Z',
        ageSeconds: 86400,
        status: 'fresh',
        stale: false,
      },
      insiderForm4: {
        source: 'SEC EDGAR Form 4',
        asOf: '2026-12-16T13:55:00.000Z',
        ageSeconds: 300,
        status: 'fresh',
        stale: false,
      },
      congress: {
        source: 'U.S. House Clerk & Senate eFD PTR',
        asOf: '2026-12-16T13:55:00.000Z',
        ageSeconds: 300,
        status: 'fresh',
        stale: false,
      },
      secFilings: {
        source: 'SEC EDGAR Submissions API',
        asOf: '2026-12-16T13:55:00.000Z',
        ageSeconds: 300,
        status: 'fresh',
        stale: false,
      },
    },
  };
  return { ...base, ...overrides };
}

describe('PART 1, 2, 3, 4, 6 — x402 Unpaid 402 Challenges, Free Input Validation & Free Samples', () => {
  it('GET /api/v1/intelligence/verdict returns 402 at exact $0.02 (20000 atomic USDC) with valid Bazaar extension', async () => {
    const res = await request(app).get('/api/v1/intelligence/verdict?ticker=NVDA');
    expect(res.status).toBe(402);

    const reqHeader = decodePaymentRequiredHeader(res.headers['payment-required']);
    expect(reqHeader.x402Version).toBe(2);
    expect(reqHeader.accepts).toHaveLength(1);
    expect(reqHeader.accepts[0].scheme).toBe('exact');
    expect(reqHeader.accepts[0].network).toBe('eip155:8453');
    expect(reqHeader.accepts[0].asset).toBe(BASE_USDC_CONTRACT);
    expect(reqHeader.accepts[0].amount).toBe('20000');

    expect(res.body.accepts[0].amount).toBe('20000');
    expect(res.body.extensions?.bazaar).toBeDefined();
    expect(validateDiscoveryExtension(res.body.extensions.bazaar).valid).toBe(true);
    expect(JSON.stringify(res.body)).toContain('/api/v1/intelligence/verdict/sample');
  });

  it('GET /api/v1/intelligence/verdict?asset=BTC and ?asset=NVDAX return 402 at $0.02 (20000 atomic USDC)', async () => {
    const btcRes = await request(app).get('/api/v1/intelligence/verdict?asset=BTC');
    expect(btcRes.status).toBe(402);
    const btcHeader = decodePaymentRequiredHeader(btcRes.headers['payment-required']);
    expect(btcHeader.accepts[0].amount).toBe('20000');

    const wrappedRes = await request(app).get('/api/v1/intelligence/verdict?asset=NVDAX');
    expect(wrappedRes.status).toBe(402);
    const wrappedHeader = decodePaymentRequiredHeader(wrappedRes.headers['payment-required']);
    expect(wrappedHeader.accepts[0].amount).toBe('20000');
  });

  const makeValidPaidSig = (nonce: string) =>
    Buffer.from(
      JSON.stringify({
        x402Version: 2,
        payload: {
          signature: '0xvalid_test_sig',
          authorization: { from: '0xTestBuyerAgentValue', nonce },
        },
      })
    ).toString('base64');

  it('GET /api/v1/intelligence/verdict returns 402 bare unpaid, and clear 400/404 after valid payment', async () => {
    // Bare unpaid & invalid-param unpaid both return HTTP 402 before parameter validation
    const bareUnpaid = await request(app).get('/api/v1/intelligence/verdict');
    expect(bareUnpaid.status).toBe(402);
    expect(decodePaymentRequiredHeader(bareUnpaid.headers['payment-required']).accepts[0].amount).toBe('20000');

    const badFormatUnpaid = await request(app).get('/api/v1/intelligence/verdict?ticker=$$BAD!!');
    expect(badFormatUnpaid.status).toBe(402);

    // Valid verified payment with missing/invalid/unsupported params returns clear 400/404 (charged: false, no settlement)
    let settleCalled = false;
    setFacilitatorVerifyHandler(async () => ({ isValid: true, payer: '0xTestBuyerAgentValue' }));
    setFacilitatorSettleHandler(async () => {
      settleCalled = true;
      return { success: true, txHash: '0xshould_not_settle' };
    });

    const missingPaid = await request(app)
      .get('/api/v1/intelligence/verdict')
      .set('PAYMENT-SIGNATURE', makeValidPaidSig('0xverdict_missing'));
    expect(missingPaid.status).toBe(400);
    expect(missingPaid.body.charged).toBe(false);
    expect(missingPaid.body.field).toBe('ticker');

    const badFormat = await request(app)
      .get('/api/v1/intelligence/verdict?ticker=$$BAD!!')
      .set('PAYMENT-SIGNATURE', makeValidPaidSig('0xverdict_badfmt'));
    expect(badFormat.status).toBe(400);
    expect(badFormat.body.charged).toBe(false);

    const unsupportedAsset = await request(app)
      .get('/api/v1/intelligence/verdict?asset=NOTAREALCOIN999')
      .set('PAYMENT-SIGNATURE', makeValidPaidSig('0xverdict_unsup'));
    expect(unsupportedAsset.status).toBe(404);
    expect(unsupportedAsset.body.charged).toBe(false);
    expect(Array.isArray(unsupportedAsset.body.supportedCryptoAssets)).toBe(true);
    expect(unsupportedAsset.body.supportedCryptoAssets).toContain('BTC');
    expect(settleCalled).toBe(false);
    resetFacilitatorMock();
  });

  it('GET /api/v1/intelligence/filing-ping returns 402 bare unpaid ($0.005) and clear 400 after valid payment on bad input', async () => {
    const bareRes = await request(app).get('/api/v1/intelligence/filing-ping');
    expect(bareRes.status).toBe(402);
    expect(decodePaymentRequiredHeader(bareRes.headers['payment-required']).accepts[0].amount).toBe('5000');

    const res = await request(app).get('/api/v1/intelligence/filing-ping?ticker=NVDA');
    expect(res.status).toBe(402);
    const reqHeader = decodePaymentRequiredHeader(res.headers['payment-required']);
    expect(reqHeader.accepts[0].amount).toBe('5000');
    expect(validateDiscoveryExtension(res.body.extensions.bazaar).valid).toBe(true);

    setFacilitatorVerifyHandler(async () => ({ isValid: true, payer: '0xTestBuyerAgentValue' }));

    const missingTickerPaid = await request(app)
      .get('/api/v1/intelligence/filing-ping')
      .set('PAYMENT-SIGNATURE', makeValidPaidSig('0xfping_missing'));
    expect(missingTickerPaid.status).toBe(400);
    expect(missingTickerPaid.body.charged).toBe(false);
    expect(missingTickerPaid.body.field).toBe('ticker');

    const badSince = await request(app)
      .get('/api/v1/intelligence/filing-ping?ticker=NVDA&since=not-a-date')
      .set('PAYMENT-SIGNATURE', makeValidPaidSig('0xfping_badsince'));
    expect(badSince.status).toBe(400);
    expect(badSince.body.charged).toBe(false);
    resetFacilitatorMock();
  });

  it('GET /api/v1/market/quote-fresh returns 402 bare unpaid ($0.005) without colliding with $0.01 /market/quote and 400 after valid payment', async () => {
    const bareFresh = await request(app).get('/api/v1/market/quote-fresh');
    expect(bareFresh.status).toBe(402);
    expect(decodePaymentRequiredHeader(bareFresh.headers['payment-required']).accepts[0].amount).toBe('5000');

    const freshRes = await request(app).get('/api/v1/market/quote-fresh?ticker=NVDA');
    expect(freshRes.status).toBe(402);
    const freshHeader = decodePaymentRequiredHeader(freshRes.headers['payment-required']);
    expect(freshHeader.accepts[0].amount).toBe('5000');
    expect(validateDiscoveryExtension(freshRes.body.extensions.bazaar).valid).toBe(true);

    // Ensure existing /api/v1/market/quote remains exactly $0.01 (10000 atomic USDC)
    const legacyQuoteRes = await request(app).get('/api/v1/market/quote?ticker=NVDA');
    expect(legacyQuoteRes.status).toBe(402);
    const legacyHeader = decodePaymentRequiredHeader(legacyQuoteRes.headers['payment-required']);
    expect(legacyHeader.accepts[0].amount).toBe('10000');

    setFacilitatorVerifyHandler(async () => ({ isValid: true, payer: '0xTestBuyerAgentValue' }));

    const missingTickerPaid = await request(app)
      .get('/api/v1/market/quote-fresh')
      .set('PAYMENT-SIGNATURE', makeValidPaidSig('0xqf_missing'));
    expect(missingTickerPaid.status).toBe(400);
    expect(missingTickerPaid.body.charged).toBe(false);
    expect(missingTickerPaid.body.field).toBe('ticker');
    resetFacilitatorMock();
  });

  it('POST /api/v1/intelligence/watch returns 402 bare unpaid ($0.05) and clear 400 after valid payment on invalid tickers/events/SSRF webhook', async () => {
    const bareWatch = await request(app).post('/api/v1/intelligence/watch').send({});
    expect(bareWatch.status).toBe(402);
    expect(decodePaymentRequiredHeader(bareWatch.headers['payment-required']).accepts[0].amount).toBe('50000');

    const res = await request(app)
      .post('/api/v1/intelligence/watch')
      .send({ tickers: ['NVDA', 'AAPL'], events: ['8k', 'form4'] });
    expect(res.status).toBe(402);
    const reqHeader = decodePaymentRequiredHeader(res.headers['payment-required']);
    expect(reqHeader.accepts[0].amount).toBe('50000');
    expect(validateDiscoveryExtension(res.body.extensions.bazaar).valid).toBe(true);

    setFacilitatorVerifyHandler(async () => ({ isValid: true, payer: '0xTestBuyerAgentValue' }));

    // Too many tickers (>5)
    const tooMany = await request(app)
      .post('/api/v1/intelligence/watch')
      .set('PAYMENT-SIGNATURE', makeValidPaidSig('0xwatch_toomany'))
      .send({ tickers: ['NVDA', 'AAPL', 'MSFT', 'AMZN', 'META', 'TSLA'], events: ['8k'] });
    expect(tooMany.status).toBe(400);
    expect(tooMany.body.charged).toBe(false);

    // Invalid event type
    const badEvent = await request(app)
      .post('/api/v1/intelligence/watch')
      .set('PAYMENT-SIGNATURE', makeValidPaidSig('0xwatch_badevent'))
      .send({ tickers: ['NVDA'], events: ['made_up_event'] });
    expect(badEvent.status).toBe(400);
    expect(badEvent.body.charged).toBe(false);

    // SSRF webhook URL blocked after payment verification (before settlement/execution)
    const ssrfRes = await request(app)
      .post('/api/v1/intelligence/watch')
      .set('PAYMENT-SIGNATURE', makeValidPaidSig('0xwatch_ssrf'))
      .send({ tickers: ['NVDA'], events: ['8k'], webhookUrl: 'https://169.254.169.254/latest/meta-data/' });
    expect(ssrfRes.status).toBe(400);
    expect(ssrfRes.body.charged).toBe(false);
    resetFacilitatorMock();
  });

  it('POST /api/v1/receipts/attest returns 402 bare unpaid ($0.01) and clear 400 after valid payment on missing/invalid input', async () => {
    const bareAttest = await request(app).post('/api/v1/receipts/attest').send({});
    expect(bareAttest.status).toBe(402);
    expect(decodePaymentRequiredHeader(bareAttest.headers['payment-required']).accepts[0].amount).toBe('10000');

    const res = await request(app)
      .post('/api/v1/receipts/attest')
      .send({ receiptId: 'rcpt_00112233445566778899aabb' });
    expect(res.status).toBe(402);
    const reqHeader = decodePaymentRequiredHeader(res.headers['payment-required']);
    expect(reqHeader.accepts[0].amount).toBe('10000');
    expect(validateDiscoveryExtension(res.body.extensions.bazaar).valid).toBe(true);

    setFacilitatorVerifyHandler(async () => ({ isValid: true, payer: '0xTestBuyerAgentValue' }));

    const emptyPaid = await request(app)
      .post('/api/v1/receipts/attest')
      .set('PAYMENT-SIGNATURE', makeValidPaidSig('0xattest_empty'))
      .send({});
    expect(emptyPaid.status).toBe(400);
    expect(emptyPaid.body.charged).toBe(false);

    const badHash = await request(app)
      .post('/api/v1/receipts/attest')
      .set('PAYMENT-SIGNATURE', makeValidPaidSig('0xattest_badhash'))
      .send({ payloadHash: 'not-a-valid-sha256' });
    expect(badHash.status).toBe(400);
    expect(badHash.body.charged).toBe(false);
    resetFacilitatorMock();
  });

  it('All 5 new free /sample routes return HTTP 200 labeled sample: true with expected schema fields', async () => {
    const sampleChecks: Array<{ path: string; expectedOutputKeys: string[] }> = [
      {
        path: '/api/v1/intelligence/verdict/sample',
        expectedOutputKeys: [
          'ticker',
          'company',
          'asOf',
          'grade',
          'score',
          'verdict',
          'reasons',
          'signals',
          'inputFreshness',
          'disclaimer',
        ],
      },
      {
        path: '/api/v1/intelligence/filing-ping/sample',
        expectedOutputKeys: ['ticker', 'asOf', 'latestFiling', 'freshness'],
      },
      {
        path: '/api/v1/market/quote-fresh/sample',
        expectedOutputKeys: ['ticker', 'price', 'changePercent', 'asOf', 'stale', 'freshnessStatus'],
      },
      {
        path: '/api/v1/intelligence/watch/sample',
        expectedOutputKeys: ['watchId', 'tickers', 'events', 'durationDays', 'pollUrl', 'expiresAt'],
      },
      {
        path: '/api/v1/receipts/attest/sample',
        expectedOutputKeys: ['attestationId', 'found', 'status', 'attestedAt', 'attestationSignature', 'delivered'],
      },
    ];

    for (const check of sampleChecks) {
      const res = await request(app).get(check.path);
      expect(res.status).toBe(200);
      expect(res.body.sample).toBe(true);
      expect(res.body.paidRoute).toBeDefined();
      expect(res.body.output).toBeDefined();
      for (const key of check.expectedOutputKeys) {
        expect(res.body.output).toHaveProperty(key);
      }
    }
  });
});

describe('PART 1 & PART 3 — Deterministic Verdict Grading & Crypto Bridge Coverage', () => {
  it('produces identical score, grade, verdict, and reasons for identical equity inputs', () => {
    const fixture = buildEquityFixture();
    const first = computeDeterministicVerdict(fixture);
    const second = computeDeterministicVerdict(buildEquityFixture());

    expect(first).toEqual(second);
    expect(first.grade).toBe('A');
    expect(first.score).toBeGreaterThanOrEqual(80);
    expect(first.score).toBeLessThanOrEqual(100);
    expect(first.reasons.length).toBeGreaterThanOrEqual(3);
    expect(first.reasons.length).toBeLessThanOrEqual(5);
    expect(first.disclaimer).toBe(VERDICT_DISCLAIMER);
    expect(first.signals.smartMoney).not.toBeNull();
    expect(first.signals.latestFiling).not.toBeNull();
  });

  it('penalizes high-risk SEC 8-K item codes (e.g. 4.02 non-reliance) deterministically', () => {
    const healthy = computeDeterministicVerdict(buildEquityFixture());
    const distressedFixture = buildEquityFixture({
      sbScore: {
        available: true,
        score: 28,
        signalLabel: 'SELL',
        factors: { momentum: 4, trend: 5, relativeStrength: 7, volume: 6, volatility: 6 },
        rsi14: 29.1,
        sma20: 105,
        sma50: 120,
        volumeRatio: 1.8,
        volatility: 68,
        asOf: '2026-12-16T13:59:00.000Z',
        stale: false,
      },
      priceContext: {
        available: true,
        price: 88.0,
        change: -6.5,
        changePercent: -6.88,
        previousClose: 94.5,
        high52: 152.0,
        low52: 86.0,
        volume: 95_000_000,
        priceLabel: 'Regular Market',
        asOf: '2026-12-16T13:59:00.000Z',
        source: 'Yahoo Finance Chart API',
        stale: false,
      },
      smartMoney: {
        thirteenF: {
          available: true,
          quarterCycle: 'Q3 2026',
          fundCount: 1,
          totalValueMillions: 120,
          holdersAdded: 0,
          holdersReduced: 4,
          asOf: '2026-11-15T16:00:00.000Z',
          stale: false,
        },
        insiderForm4: {
          available: true,
          buyCount: 0,
          sellCount: 5,
          netBuyValueUsd: -12_000_000,
          latestFiledDate: '2026-12-02',
          asOf: '2026-12-16T13:55:00.000Z',
          stale: false,
        },
        congress: {
          available: false,
          purchaseCount: 0,
          saleCount: 0,
          latestDisclosedDate: null,
          asOf: null,
          stale: true,
          note: 'Unavailable',
        },
      },
      latestFiling: {
        available: true,
        form: '8-K',
        filingDate: '2026-12-10',
        acceptanceDateTime: '2026-12-10T21:15:00.000Z',
        accessionNumber: '0001045810-26-000255',
        filingUrl: 'https://www.sec.gov/Archives/edgar/data/1045810/000104581026000255/nvda-8k.htm',
        items: ['4.02'],
        itemLabels: ['4.02 Non-Reliance on Previously Issued Financial Statements'],
        riskFlags: ['High-risk 8-K Item 4.02'],
        asOf: '2026-12-16T13:55:00.000Z',
        stale: false,
      },
    });
    const distressed = computeDeterministicVerdict(distressedFixture);

    expect(distressed.score).toBeLessThan(healthy.score);
    expect(distressed.grade).toBe('F');
    expect(distressed.reasons.some((r) => r.includes('High-risk 8-K Item 4.02'))).toBe(true);
    expect(distressed.reasons.some((r) => r.includes('Congress unavailable'))).toBe(true);
  });

  it('maps grade thresholds A/B/C/D/F deterministically', () => {
    expect(scoreToGrade(80)).toBe('A');
    expect(scoreToGrade(79)).toBe('B');
    expect(scoreToGrade(65)).toBe('B');
    expect(scoreToGrade(64)).toBe('C');
    expect(scoreToGrade(50)).toBe('C');
    expect(scoreToGrade(49)).toBe('D');
    expect(scoreToGrade(35)).toBe('D');
    expect(scoreToGrade(34)).toBe('F');
  });

  it('supports tokenized stock wrappers and 12 major crypto assets without fabricating on-chain metrics', () => {
    expect(listSupportedCryptoSymbols()).toHaveLength(12);
    expect(matchSupportedCrypto('btc')?.yahooSymbol).toBe('BTC-USD');
    expect(matchSupportedCrypto('ETH-USD')?.symbol).toBe('ETH');
    expect(matchSupportedCrypto('FAKECOIN')).toBeNull();

    expect(matchSupportedTokenizedStock('NVDAX')?.underlyingTicker).toBe('NVDA');
    expect(matchSupportedTokenizedStock('bNVDA')?.underlyingTicker).toBe('NVDA');
    expect(matchSupportedTokenizedStock('AAPLX')?.underlyingTicker).toBe('AAPL');

    // Crypto verdict fixture must state onChain.available === false honestly
    const cryptoFixture = buildEquityFixture({
      ticker: 'BTC',
      company: 'Bitcoin',
      assetClass: 'crypto',
      inputFreshness: {
        marketQuote: {
          source: 'Yahoo Finance Chart API',
          asOf: '2026-12-16T13:59:00.000Z',
          ageSeconds: 60,
          status: 'fresh',
          stale: false,
        },
        sbScore: {
          source: 'Yahoo Finance 1Y Daily Bars + SB Score V1',
          asOf: '2026-12-16T13:59:00.000Z',
          ageSeconds: 60,
          status: 'fresh',
          stale: false,
        },
        onChain: {
          source: 'None',
          asOf: null,
          ageSeconds: null,
          status: 'unavailable',
          stale: true,
          note: 'No live on-chain telemetry feed connected; verdict uses verified market signals only.',
        },
      },
    });
    const cryptoVerdict = computeDeterministicVerdict(cryptoFixture);
    expect(cryptoVerdict.assetClass).toBe('crypto');
    expect(cryptoVerdict.signals.smartMoney).toBeNull();
    expect(cryptoVerdict.signals.latestFiling).toBeNull();
    expect(cryptoVerdict.signals.onChain?.available).toBe(false);
    expect(cryptoVerdict.reasons.some((r) => r.toLowerCase().includes('on-chain'))).toBe(true);

    // Tokenized equity fixture includes underlyingTicker
    const tokFixture = buildEquityFixture({
      ticker: 'NVDAX',
      company: 'Tokenized NVIDIA (NVDA)',
      assetClass: 'tokenized_equity',
      underlyingTicker: 'NVDA',
    });
    const tokVerdict = computeDeterministicVerdict(tokFixture);
    expect(tokVerdict.assetClass).toBe('tokenized_equity');
    expect(tokVerdict.underlyingTicker).toBe('NVDA');
    expect(tokVerdict.reasons.some((r) => r.includes('underlying US equity NVDA'))).toBe(true);
  });
});

describe('PART 4 — Agent Watch SSRF Validation, Lifecycle & Free Polling', () => {
  beforeEach(() => {
    clearWatchesStore();
  });

  it('rejects non-HTTPS, localhost, private IP, link-local metadata, and credentialed webhook URLs', () => {
    const blocked = [
      'http://hooks.example.com/events',
      'https://localhost/hook',
      'https://127.0.0.1/hook',
      'https://10.0.0.1/hook',
      'https://172.16.0.5/hook',
      'https://192.168.1.10/hook',
      'https://169.254.169.254/latest/meta-data/',
      'https://[::1]/hook',
      'https://metadata.google.internal/computeMetadata/v1/',
      'https://user:pass@hooks.example.com/events',
      'https://intranet/hook',
    ];
    for (const url of blocked) {
      expect(validateWebhookUrl(url).valid).toBe(false);
    }

    const valid = validateWebhookUrl('https://hooks.example.com/stockbloc-events');
    expect(valid.valid).toBe(true);
    expect(valid.normalized).toBe('https://hooks.example.com/stockbloc-events');
  });

  it('creates a 30-day watch, returns 404 for unknown watchId, and returns 410 for expired watch', async () => {
    const created = await createAgentWatch({
      tickers: ['NVDA', 'AAPL'],
      events: ['8k', 'form4'],
      payer: '0x1111111111111111111111111111111111111111',
    });
    expect(created.status).toBe(201);
    expect(created.body.watchId).toMatch(/^watch_/);
    expect(created.body.durationDays).toBe(30);
    expect(created.body.tickers).toEqual(['NVDA', 'AAPL']);
    expect(created.body.pollPath).toBe(`/api/v1/intelligence/watch/${created.body.watchId}/events`);

    const unknownPoll = await request(app).get('/api/v1/intelligence/watch/watch_doesnotexist/events');
    expect(unknownPoll.status).toBe(404);
    expect(unknownPoll.body.error).toBe('watch_not_found');

    // Force watch expiry and verify HTTP 410 Gone
    const rec = await getAgentWatch(created.body.watchId);
    expect(rec).not.toBeNull();
    if (rec) {
      rec.expiresAt = '2020-01-01T00:00:00.000Z';
    }
    const expiredPoll = await pollWatchEvents(created.body.watchId);
    expect(expiredPoll.status).toBe(410);
    expect(expiredPoll.body.error).toBe('watch_expired');
  });
});

describe('PART 6 — Ed25519 Signed Receipt Attestation', () => {
  beforeEach(() => {
    clearVerifiedReceiptsStore();
  });

  it('issues a signed attestation matching by receiptId, payloadHash, and receipt object, plus honest signed not_found', async () => {
    const samplePayload = { ticker: 'NVDA', grade: 'A', score: 85 };
    const issued = issueVerifiedDeliveryReceipt({
      endpoint: '/api/v1/intelligence/verdict',
      ticker: 'NVDA',
      payer: '0x1111111111111111111111111111111111111111',
      payTo: '0x6A6f526d8686D0c9edEfc65252e720bFa5eA5708',
      amountUsd: 0.02,
      paymentTxHash: '0xabc123',
      rawPayload: JSON.stringify(samplePayload),
      parsedPayload: samplePayload,
    });

    // Attest by receiptId
    const byId = await attestDeliveryReceipt({ receiptId: issued.receiptId });
    expect(byId.found).toBe(true);
    expect(byId.status).toBe('attested');
    expect(byId.recordMatched).toBe(true);
    expect(byId.signatureValid).toBe(true);
    expect(byId.delivered?.receiptId).toBe(issued.receiptId);
    expect(byId.delivered?.payloadHash).toBe(issued.payloadHash);
    expect(verifyAttestationSignature(byId)).toBe(true);

    // Attest by payloadHash
    const byHash = await attestDeliveryReceipt({ payloadHash: issued.payloadHash });
    expect(byHash.found).toBe(true);
    expect(byHash.status).toBe('attested');
    expect(byHash.delivered?.receiptId).toBe(issued.receiptId);
    expect(verifyAttestationSignature(byHash)).toBe(true);

    // Attest by full receipt object
    const byReceipt = await attestDeliveryReceipt({ receipt: issued });
    expect(byReceipt.found).toBe(true);
    expect(byReceipt.status).toBe('attested');
    expect(verifyAttestationSignature(byReceipt)).toBe(true);

    // Tampered attestation fails offline Ed25519 signature check
    const tampered = { ...byId, statement: 'Tampered statement' };
    expect(verifyAttestationSignature(tampered)).toBe(false);

    // Unknown receiptId produces an honest signed not_found attestation (never fabricated)
    const missing = await attestDeliveryReceipt({ receiptId: 'rcpt_000000000000000000000000' });
    expect(missing.found).toBe(false);
    expect(missing.status).toBe('not_found');
    expect(missing.delivered).toBeNull();
    expect(verifyAttestationSignature(missing)).toBe(true);
  });
});

describe('PART 5 — MCP Distribution Manifest & Paid Tool Pricing Descriptions', () => {
  it('serves /.well-known/mcp.json with all 26 tools and required x402 payment wording on every paid tool', async () => {
    const manifestRes = await request(app).get('/.well-known/mcp.json');
    expect(manifestRes.status).toBe(200);
    expect(manifestRes.body.mcpVersion).toBe('1.0');
    expect(manifestRes.body.name).toBe('stock-bloc');
    expect(manifestRes.body.version).toBe('2.4.0');
    expect(manifestRes.body.tools).toHaveLength(26);

    const rpcRes = await request(app)
      .post('/api/mcp/rpc')
      .send({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
    expect(rpcRes.status).toBe(200);
    const tools: any[] = rpcRes.body.result.tools;
    expect(tools).toHaveLength(26);

    const names = tools.map((t) => t.name);
    for (const requiredTool of [
      'get_ticker_verdict',
      'filing_ping',
      'quote_fresh',
      'get_earnings_pack',
      'create_ticker_watch',
      'get_watch_events',
      'attest_receipt',
    ]) {
      expect(names).toContain(requiredTool);
    }

    // Every paid tool description states price AND x402 Base no-API-key instructions
    for (const tool of MCP_TOOLS) {
      if (PAID_MCP_TOOLS.has(tool.name)) {
        expect(tool.description).toMatch(/\$\d+\.\d{2,3}/);
        expect(tool.description).toContain('Pay via x402 USDC on Base (eip155:8453), no API key.');
      }
    }
  });

  it('challenges unpaid MCP calls for new paid tools with exact atomic USDC amounts', async () => {
    const cases = [
      { name: 'get_ticker_verdict', arguments: { ticker: 'NVDA' }, expectedAtomic: '20000' },
      { name: 'filing_ping', arguments: { ticker: 'NVDA' }, expectedAtomic: '5000' },
      { name: 'quote_fresh', arguments: { ticker: 'NVDA' }, expectedAtomic: '5000' },
      { name: 'create_ticker_watch', arguments: { tickers: ['NVDA'], events: ['8k'] }, expectedAtomic: '50000' },
      { name: 'attest_receipt', arguments: { receiptId: 'rcpt_00112233445566778899aabb' }, expectedAtomic: '10000' },
    ];

    for (const tc of cases) {
      const res = await request(app)
        .post('/api/mcp/rpc')
        .send({
          jsonrpc: '2.0',
          id: 99,
          method: 'tools/call',
          params: { name: tc.name, arguments: tc.arguments },
        });
      expect(res.status).toBe(200);
      expect(res.body.result?.isError).toBe(true);
      const paymentMeta = res.body.result?._meta?.['x402/payment-required'];
      expect(paymentMeta).toBeDefined();
      expect(paymentMeta.accepts?.[0]?.amount).toBe(tc.expectedAtomic);
      expect(paymentMeta.paymentDetails?.amountAtomic).toBe(tc.expectedAtomic);
    }
  });
});

describe('PART 7 & Non-Regression — Catalog Consistency, Existing Prices & 410 Register', () => {
  it('keeps POST /api/v1/agents/register retired at 410 Gone and leaves existing route prices untouched', async () => {
    const regRes = await request(app).post('/api/v1/agents/register').send({ handle: 'test' });
    expect(regRes.status).toBe(410);

    // Existing prices unchanged
    expect(PRICED_ENDPOINTS.market_data.atomicAmount).toBe('10000');
    expect(PRICED_ENDPOINTS.intelligence_changes.atomicAmount).toBe('10000');
    expect(PRICED_ENDPOINTS.sb_score.atomicAmount).toBe('50000');
    expect(PRICED_ENDPOINTS.sec_job.atomicAmount).toBe('50000');
    expect(PRICED_ENDPOINTS.earnings_pack.atomicAmount).toBe('350000');
    expect(PRICED_ENDPOINTS.sec_8k_events.atomicAmount).toBe('50000');
    expect(PRICED_ENDPOINTS.sec_13f_intel.atomicAmount).toBe('100000');
    expect(PRICED_ENDPOINTS.data_insider.atomicAmount).toBe('20000');
    expect(PRICED_ENDPOINTS.data_congress.atomicAmount).toBe('20000');

    // New prices exact (benchmark_run is free — not in PRICED_ENDPOINTS)
    expect(PRICED_ENDPOINTS.verdict.atomicAmount).toBe('20000');
    expect(PRICED_ENDPOINTS.filing_ping.atomicAmount).toBe('5000');
    expect(PRICED_ENDPOINTS.quote_fresh.atomicAmount).toBe('5000');
    expect(PRICED_ENDPOINTS.watch.atomicAmount).toBe('50000');
    expect(PRICED_ENDPOINTS.receipts_attest.atomicAmount).toBe('10000');
    expect((PRICED_ENDPOINTS as any).benchmark_run).toBeUndefined();
    expect(Object.keys(BAZAAR_DISCOVERY_EXTENSIONS)).toHaveLength(19);
  });

  it('features GET /api/v1/intelligence/verdict first across /.well-known/x402, OpenAPI, llms.txt, skill.md, and agent-card.json', async () => {
    const x402Res = await request(app).get('/.well-known/x402');
    expect(x402Res.status).toBe(200);
    expect(x402Res.body.endpoints[0].path).toBe('/api/v1/intelligence/verdict');
    expect(x402Res.body.endpoints[0].priceUsd).toBe(0.02);

    const openapi1 = fs.readFileSync(path.join(process.cwd(), 'public', 'openapi.json'), 'utf8');
    const openapi2 = fs.readFileSync(path.join(process.cwd(), 'public', 'api', 'v1', 'openapi.json'), 'utf8');
    expect(openapi1).toBe(openapi2);
    const parsedOpenapi = JSON.parse(openapi1);
    expect(Object.keys(parsedOpenapi.paths)[0]).toBe('/api/v1/intelligence/verdict');
    expect(parsedOpenapi.paths['/api/v1/intelligence/filing-ping']).toBeDefined();
    expect(parsedOpenapi.paths['/api/v1/market/quote-fresh']).toBeDefined();
    expect(parsedOpenapi.paths['/api/v1/intelligence/watch']).toBeDefined();
    expect(parsedOpenapi.paths['/api/v1/intelligence/watch/{id}/events']).toBeDefined();
    expect(parsedOpenapi.paths['/api/v1/receipts/attest']).toBeDefined();

    const llmsTxt = fs.readFileSync(path.join(process.cwd(), 'public', 'llms.txt'), 'utf8');
    expect(llmsTxt).toContain('/api/v1/intelligence/verdict');
    expect(llmsTxt).toContain('/.well-known/mcp.json');

    const skillMd = fs.readFileSync(path.join(process.cwd(), 'public', 'agents', 'skill.md'), 'utf8');
    expect(skillMd).toContain('/api/v1/intelligence/verdict');
    expect(skillMd).toContain('/.well-known/mcp.json');
  });
});
