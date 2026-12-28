// @vitest-environment node
/**
 * Dedicated verification suite:
 *   1. Bare unpaid calls to paid x402 routes return HTTP 402 (with PAYMENT-REQUIRED header,
 *      exact atomic price, exact payTo wallet, and Bazaar metadata) BEFORE parameter validation.
 *   2. Malformed / unverified PAYMENT-SIGNATURE headers return HTTP 402 (never bypass payment).
 *   3. Valid paid requests (facilitator verified) with missing or invalid parameters return
 *      clear HTTP 400 (with code INVALID_INPUT, field, message, example, charged: false)
 *      AFTER payment verification without settling on-chain or executing downstream handlers.
 *   4. Preserves prices, payTo wallet, free /sample routes, and Ed25519 receipt issuance.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import request from 'supertest';
import { app } from '../server.impl.js';
import {
  BASE_USDC_CONTRACT,
  DEFAULT_X402_RECIPIENT_ADDRESS,
  clearX402SettlementRegistry,
  getX402RecipientAddress,
} from './x402PaymentService.js';
import {
  setFacilitatorVerifyHandler,
  setFacilitatorSettleHandler,
  resetFacilitatorMock,
} from './testSetup/facilitatorMock.js';
import { clearWatchesStore } from './watchService.js';

function decodePaymentRequired(headerValue?: string): any {
  expect(headerValue, 'PAYMENT-REQUIRED header must be present').toBeTruthy();
  return JSON.parse(Buffer.from(String(headerValue), 'base64').toString('utf8'));
}

function makeSignedHeader(nonce: string, amount = '20000', payer = '0xBuyerX402OrderTest'): string {
  return Buffer.from(
    JSON.stringify({
      x402Version: 2,
      payload: {
        signature: '0xvalid_test_signature',
        authorization: {
          from: payer,
          to: getX402RecipientAddress() || DEFAULT_X402_RECIPIENT_ADDRESS,
          value: amount,
          nonce,
        },
      },
    })
  ).toString('base64');
}

describe('x402 402-Before-Parameter-Validation & Post-Payment 400 Suite', () => {
  beforeEach(() => {
    resetFacilitatorMock();
    clearX402SettlementRegistry();
    clearWatchesStore();
  });

  afterEach(() => {
    resetFacilitatorMock();
    vi.restoreAllMocks();
  });

  it('1. Bare unpaid requests to Verdict, Filing Ping, Quote Fresh, Market Quote, Watch, Attest, and all other paid routes return HTTP 402 before parameter validation with preserved prices & wallet', async () => {
    const expectedWallet = (getX402RecipientAddress() || DEFAULT_X402_RECIPIENT_ADDRESS).toLowerCase();

    const cases: Array<{
      method: 'get' | 'post';
      path: string;
      expectedAmount: string;
      expectedPriceDisplay: string;
      body?: Record<string, any>;
    }> = [
      { method: 'get', path: '/api/v1/intelligence/verdict', expectedAmount: '20000', expectedPriceDisplay: '$0.02' },
      { method: 'get', path: '/api/v1/intelligence/filing-ping', expectedAmount: '5000', expectedPriceDisplay: '$0.005' },
      { method: 'get', path: '/api/v1/market/quote-fresh', expectedAmount: '5000', expectedPriceDisplay: '$0.005' },
      { method: 'get', path: '/api/v1/market/quote', expectedAmount: '10000', expectedPriceDisplay: '$0.01' },
      { method: 'post', path: '/api/v1/intelligence/watch', expectedAmount: '50000', expectedPriceDisplay: '$0.05', body: {} },
      { method: 'post', path: '/api/v1/receipts/attest', expectedAmount: '10000', expectedPriceDisplay: '$0.01', body: {} },
      { method: 'get', path: '/api/v1/intelligence/earnings-pack', expectedAmount: '350000', expectedPriceDisplay: '$0.35' },
      { method: 'post', path: '/api/v1/sec/analyst', expectedAmount: '50000', expectedPriceDisplay: '$0.05', body: {} },
      { method: 'post', path: '/api/v1/sec/job', expectedAmount: '50000', expectedPriceDisplay: '$0.05', body: {} },
      { method: 'get', path: '/api/v1/intelligence/changes', expectedAmount: '10000', expectedPriceDisplay: '$0.01' },
      { method: 'get', path: '/api/v1/signals/8k', expectedAmount: '50000', expectedPriceDisplay: '$0.05' },
      { method: 'get', path: '/api/v1/data/insider', expectedAmount: '20000', expectedPriceDisplay: '$0.02' },
      { method: 'get', path: '/api/v1/data/congress', expectedAmount: '20000', expectedPriceDisplay: '$0.02' },
      { method: 'get', path: '/api/v1/intelligence/sb-score/history', expectedAmount: '50000', expectedPriceDisplay: '$0.05' },
    ];

    for (const c of cases) {
      const res =
        c.method === 'post'
          ? await request(app).post(c.path).send(c.body)
          : await request(app).get(c.path);

      expect(res.status, `Expected HTTP 402 on bare unpaid ${c.method.toUpperCase()} ${c.path}`).toBe(402);
      expect(res.headers['cache-control']).toBe('no-store, private');

      const decoded = decodePaymentRequired(res.headers['payment-required']);
      expect(decoded.x402Version).toBe(2);
      expect(decoded.accepts).toHaveLength(1);
      expect(decoded.accepts[0].scheme).toBe('exact');
      expect(decoded.accepts[0].network).toBe('eip155:8453');
      expect(decoded.accepts[0].asset).toBe(BASE_USDC_CONTRACT);
      expect(decoded.accepts[0].amount).toBe(c.expectedAmount);
      expect(decoded.accepts[0].payTo.toLowerCase()).toBe(expectedWallet);
      expect(res.body?.paymentDetails?.priceDisplay).toBe(c.expectedPriceDisplay);
    }
  });

  it('2. Unpaid requests with invalid parameters and forged/malformed PAYMENT-SIGNATURE headers still return HTTP 402 (never bypass payment)', async () => {
    const invalidUnpaid = [
      request(app).get('/api/v1/intelligence/verdict?ticker=$$INVALID!!'),
      request(app).get('/api/v1/intelligence/filing-ping?ticker=NVDA&since=not-a-date'),
      request(app).get('/api/v1/market/quote-fresh?ticker=$$BAD!!'),
      request(app).post('/api/v1/intelligence/watch').send({ tickers: ['NVDA'], webhookUrl: 'http://127.0.0.1/hook' }),
      request(app).post('/api/v1/receipts/attest').send({ payloadHash: 'not-sha256' }),
    ];

    for (const reqPromise of invalidUnpaid) {
      const res = await reqPromise;
      expect(res.status).toBe(402);
      expect(res.headers['payment-required']).toBeDefined();
    }

    // Malformed header -> 402 INVALID_PAYMENT_HEADER
    const malformedRes = await request(app)
      .get('/api/v1/intelligence/verdict')
      .set('PAYMENT-SIGNATURE', 'not-valid-base64-or-json!!!');
    expect(malformedRes.status).toBe(402);

    // Unverified forged header (default facilitator mock rejects) -> 402
    const forgedRes = await request(app)
      .get('/api/v1/intelligence/verdict')
      .set('PAYMENT-SIGNATURE', makeSignedHeader('0xforged_verdict'));
    expect(forgedRes.status).toBe(402);
  });

  it('3. Valid paid requests with missing or invalid params return clear HTTP 400 AFTER payment verification (charged: false, zero settlement, SSRF blocked)', async () => {
    const verifySpy = vi.fn().mockResolvedValue({ isValid: true, payer: '0xBuyerX402OrderTest' });
    const settleSpy = vi.fn().mockResolvedValue({ success: true, txHash: '0xnever_called' });
    const fetchSpy = vi.spyOn(global, 'fetch');

    setFacilitatorVerifyHandler(verifySpy);
    setFacilitatorSettleHandler(settleSpy);

    const paidInvalidCases: Array<{
      label: string;
      method: 'get' | 'post';
      path: string;
      body?: Record<string, any>;
      expectedField?: string;
      expectedError?: string;
    }> = [
      { label: 'bare Verdict', method: 'get', path: '/api/v1/intelligence/verdict', expectedField: 'ticker' },
      { label: 'bad Verdict ticker', method: 'get', path: '/api/v1/intelligence/verdict?ticker=$$BAD!!', expectedField: 'ticker' },
      { label: 'bare Filing Ping', method: 'get', path: '/api/v1/intelligence/filing-ping', expectedField: 'ticker' },
      { label: 'bad Filing Ping since', method: 'get', path: '/api/v1/intelligence/filing-ping?ticker=NVDA&since=nope', expectedField: 'since' },
      { label: 'bare Quote Fresh', method: 'get', path: '/api/v1/market/quote-fresh', expectedField: 'ticker' },
      { label: 'bare Market Quote', method: 'get', path: '/api/v1/market/quote', expectedField: 'symbol' },
      { label: 'bare Watch', method: 'post', path: '/api/v1/intelligence/watch', body: {}, expectedField: 'tickers' },
      {
        label: 'Watch SSRF webhook',
        method: 'post',
        path: '/api/v1/intelligence/watch',
        body: { tickers: ['NVDA'], events: ['8k'], webhookUrl: 'https://169.254.169.254/latest/meta-data/' },
        expectedError: 'invalid_webhook_url',
      },
      { label: 'bare Attest', method: 'post', path: '/api/v1/receipts/attest', body: {}, expectedField: 'receiptId' },
      { label: 'bad Attest hash', method: 'post', path: '/api/v1/receipts/attest', body: { payloadHash: 'short' }, expectedField: 'payloadHash' },
      { label: 'bare Earnings Pack', method: 'get', path: '/api/v1/intelligence/earnings-pack', expectedField: 'ticker' },
      { label: 'bare SEC Analyst', method: 'post', path: '/api/v1/sec/analyst', body: {}, expectedField: 'ticker' },
    ];

    for (let i = 0; i < paidInvalidCases.length; i++) {
      const c = paidInvalidCases[i];
      const header = makeSignedHeader(`0xpaid_invalid_${i}`);
      const res =
        c.method === 'post'
          ? await request(app).post(c.path).set('PAYMENT-SIGNATURE', header).send(c.body)
          : await request(app).get(c.path).set('PAYMENT-SIGNATURE', header);

      expect(res.status, `Expected clear 400 on paid ${c.label}`).toBe(400);
      if (c.expectedError) {
        expect(res.body.error).toBe(c.expectedError);
      } else {
        expect(res.body.code).toBe('INVALID_INPUT');
        expect(res.body.field).toBe(c.expectedField);
      }
      expect(res.body.charged).toBe(false);
      expect(typeof res.body.message).toBe('string');
      expect(res.body.message.length).toBeGreaterThan(10);
      expect(res.headers['payment-required']).toBeUndefined();
    }

    expect(verifySpy).toHaveBeenCalledTimes(paidInvalidCases.length);
    expect(settleSpy).not.toHaveBeenCalled();
    // SSRF webhook URL must never have triggered an outbound fetch
    const calledUrls = fetchSpy.mock.calls.map((call) => String(call[0]));
    expect(calledUrls.some((u) => u.includes('169.254.169.254'))).toBe(false);
  });

  it('4. Valid paid requests with valid params settle once and return 200 with Ed25519 receipt; free /sample routes stay 200 unpaid', async () => {
    const samplePaths = [
      '/api/v1/intelligence/verdict/sample',
      '/api/v1/intelligence/filing-ping/sample',
      '/api/v1/market/quote-fresh/sample',
      '/api/v1/intelligence/watch/sample',
      '/api/v1/receipts/attest/sample',
    ];
    for (const p of samplePaths) {
      const sampleRes = await request(app).get(p);
      expect(sampleRes.status, `Expected free 200 on ${p}`).toBe(200);
      expect(sampleRes.body.sample).toBe(true);
    }

    const settleSpy = vi.fn().mockResolvedValue({
      success: true,
      payer: '0xBuyerX402OrderTest',
      txHash: '0x1111222233334444555566667777888899990000aaaabbbbccccddddeeeeffff',
    });
    setFacilitatorVerifyHandler(async () => ({ isValid: true, payer: '0xBuyerX402OrderTest' }));
    setFacilitatorSettleHandler(settleSpy);

    const paidWatch = await request(app)
      .post('/api/v1/intelligence/watch')
      .set('PAYMENT-SIGNATURE', makeSignedHeader('0xvalid_watch_200', '50000'))
      .send({ tickers: ['NVDA'], events: ['8k'] });

    expect(paidWatch.status).toBe(201);
    expect(settleSpy).toHaveBeenCalledTimes(1);
    expect(paidWatch.headers['payment-response']).toBeDefined();
    expect(paidWatch.body.receipt?.receiptId).toMatch(/^rcpt_/);
    expect(paidWatch.body.receipt?.signature).toBeTruthy();
  });
});
