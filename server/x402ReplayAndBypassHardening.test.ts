// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import request from 'supertest';
import express from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { app } from '../server.impl.js';
import { db } from './firebaseAdmin.js';
import {
  requireX402Payment,
  PRICED_ENDPOINTS,
  DEFAULT_X402_RECIPIENT_ADDRESS,
  HUMAN_UI_FREE_PATHS,
  X402_REPLAY_LOCKS_COLLECTION,
  inMemoryX402SettlementRegistry,
  clearX402SettlementRegistry,
  extractPaymentIdempotencyKeys,
} from './x402PaymentService.js';
import { issueUiCookie, uiBypassAllowed, resetUiBypassLimiter } from './uiSession.js';
import { validateProductionStartupSafety } from './agentSecurity.js';
import {
  recordSourceFetchFailure,
  recordSourceFetchSuccess,
  resetSourceFetchRegistry,
} from './dataStatusService.js';
import { clearInsiderTradesCache } from './insiderTradesService.js';
import { clearCongressTradesCache } from './congressTradesService.js';
import {
  setFacilitatorVerifyHandler,
  setFacilitatorSettleHandler,
  resetFacilitatorMock,
} from './testSetup/facilitatorMock.js';

const VALID_PAY_TO = '0x6A6f526d8686D0c9edEfc65252e720bFa5eA5708';
const USDC_ASSET = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';

function makeSignedX402Header(params: {
  from?: string;
  nonce: string;
  amount?: string;
  sigSuffix?: string;
}): string {
  const payload = {
    x402Version: 2,
    payload: {
      signature: `0x_sig_${params.nonce}_${params.sigSuffix || 'a'}`,
      authorization: {
        from: params.from || '0x1111111111111111111111111111111111111111',
        to: VALID_PAY_TO,
        value: params.amount || '5000',
        nonce: params.nonce,
      },
    },
    accepted: {
      scheme: 'exact',
      network: 'eip155:8453',
      amount: params.amount || '5000',
      asset: USDC_ASSET,
      payTo: VALID_PAY_TO,
    },
  };
  return Buffer.from(JSON.stringify(payload)).toString('base64');
}

describe('Audit Branch 1: x402 Replay & Bypass Hardening Suite', () => {
  const originalEnv = { ...process.env };
  let tmpDir: string;

  beforeEach(() => {
    vi.restoreAllMocks();
    resetFacilitatorMock();
    clearX402SettlementRegistry();
    resetUiBypassLimiter();
    resetSourceFetchRegistry();
    clearInsiderTradesCache();
    clearCongressTradesCache();
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-hardening-'));
    process.env.SB_DATA_DIR = tmpDir;
    process.env.X402_RECIPIENT_ADDRESS = VALID_PAY_TO;
    process.env.SB_UI_COOKIE_SECRET = 'test_hardening_ui_cookie_secret_32bytes_min!';
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
    resetFacilitatorMock();
    clearX402SettlementRegistry();
    resetSourceFetchRegistry();
    try {
      if (tmpDir && fs.existsSync(tmpDir)) {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      }
    } catch {
      // ignore cleanup errors
    }
  });

  describe('1. Durable Firestore-bound x402 replay protection', () => {
    const buildReplayTestApp = () => {
      const testApp = express();
      testApp.use(express.json());
      testApp.use(requireX402Payment());

      testApp.get('/api/v1/market/quote-fresh', (req, res) => {
        res.setHeader('Cache-Control', 'public, max-age=120'); // intentionally public to confirm middleware overrides
        res.json({ status: 'ok', ticker: req.query.ticker, endpoint: 'quote_fresh' });
      });

      testApp.get('/api/v1/intelligence/earnings-pack', (req, res) => {
        res.json({ status: 'ok', ticker: req.query.ticker, endpoint: 'earnings_pack' });
      });

      testApp.get('/api/v1/data/sec', (_req, res) => {
        res.json({ status: 'ok', endpoint: 'sec_13f_intel' });
      });

      testApp.post('/api/v1/intelligence/forecasts', (req, res) => {
        res.status(201).json({ status: 'created', question: req.body.question });
      });

      return testApp;
    };

    it('rejects cross-endpoint, cross-ticker, cross-amount, and cross-body replay with HTTP 402 PAYMENT_REPLAY_MISMATCH while allowing exact-match idempotent retry', async () => {
      vi.spyOn(global, 'fetch').mockImplementation(async (input: any) => {
        const url = String(input);
        if (url.includes('company_tickers.json')) {
          return new Response(
            JSON.stringify({
              '0': { cik_str: 1045810, ticker: 'NVDA', title: 'NVIDIA CORP' },
              '1': { cik_str: 320193, ticker: 'AAPL', title: 'APPLE INC' },
            }),
            { status: 200 }
          );
        }
        return new Response('{}', { status: 404 });
      });

      const verifySpy = vi.fn().mockResolvedValue({ isValid: true, payer: '0x1111111111111111111111111111111111111111' });
      const settleSpy = vi.fn().mockResolvedValue({
        success: true,
        payer: '0x1111111111111111111111111111111111111111',
        txHash: '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
      });
      setFacilitatorVerifyHandler(verifySpy);
      setFacilitatorSettleHandler(settleSpy);

      const testApp = buildReplayTestApp();
      const header = makeSignedX402Header({ nonce: '0xreplay_cross_001', amount: '5000' });

      // 1. Legitimate $0.005 call on quote-fresh?ticker=NVDA settles once
      const res1 = await request(testApp)
        .get('/api/v1/market/quote-fresh?ticker=NVDA')
        .set('PAYMENT-SIGNATURE', header);
      expect(res1.status).toBe(200);
      expect(res1.headers['cache-control']).toBe('no-store, private');
      expect(settleSpy).toHaveBeenCalledTimes(1);

      // 2. Exact same request retry succeeds idempotently without settling again
      const resRetry = await request(testApp)
        .get('/api/v1/market/quote-fresh?ticker=NVDA')
        .set('PAYMENT-SIGNATURE', header);
      expect(resRetry.status).toBe(200);
      expect(settleSpy).toHaveBeenCalledTimes(1);

      // 3. Cross-endpoint + higher-amount replay ($0.005 -> $0.35 earnings-pack) REJECTED with 402
      const resCrossEndpoint = await request(testApp)
        .get('/api/v1/intelligence/earnings-pack?ticker=NVDA')
        .set('PAYMENT-SIGNATURE', header);
      expect(resCrossEndpoint.status).toBe(402);
      expect(resCrossEndpoint.body.code).toBe('PAYMENT_REPLAY_MISMATCH');
      expect(resCrossEndpoint.body.charged).toBe(false);
      expect(resCrossEndpoint.headers['cache-control']).toBe('no-store, private');
      expect(settleSpy).toHaveBeenCalledTimes(1);

      // 4. Cross-endpoint replay ($0.005 -> $0.10 /api/v1/data/sec) REJECTED with 402
      const resCrossSec = await request(testApp)
        .get('/api/v1/data/sec')
        .set('PAYMENT-SIGNATURE', header);
      expect(resCrossSec.status).toBe(402);
      expect(resCrossSec.body.code).toBe('PAYMENT_REPLAY_MISMATCH');
      expect(settleSpy).toHaveBeenCalledTimes(1);

      // 5. Same endpoint, DIFFERENT ticker/query (?ticker=AAPL) REJECTED with 402
      const resDiffTicker = await request(testApp)
        .get('/api/v1/market/quote-fresh?ticker=AAPL')
        .set('PAYMENT-SIGNATURE', header);
      expect(resDiffTicker.status).toBe(402);
      expect(resDiffTicker.body.code).toBe('PAYMENT_REPLAY_MISMATCH');
      expect(settleSpy).toHaveBeenCalledTimes(1);

      // 6. Same wallet + nonce with re-encoded payload header on different endpoint REJECTED with 402
      const sameNonceDiffHeader = makeSignedX402Header({
        nonce: '0xreplay_cross_001',
        amount: '350000',
        sigSuffix: 'mutated_wrapper',
      });
      const resSameNonce = await request(testApp)
        .get('/api/v1/intelligence/earnings-pack?ticker=NVDA')
        .set('PAYMENT-SIGNATURE', sameNonceDiffHeader);
      expect(resSameNonce.status).toBe(402);
      expect(resSameNonce.body.code).toBe('PAYMENT_REPLAY_MISMATCH');
      expect(settleSpy).toHaveBeenCalledTimes(1);
    });

    it('rejects POST body-hash mismatch replay and persists durable Firestore replay locks across memory wipe', async () => {
      const settleSpy = vi.fn().mockResolvedValue({
        success: true,
        payer: '0x2222222222222222222222222222222222222222',
        txHash: '0xbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
      });
      setFacilitatorVerifyHandler(async () => ({ isValid: true, payer: '0x2222222222222222222222222222222222222222' }));
      setFacilitatorSettleHandler(settleSpy);

      const testApp = buildReplayTestApp();
      const header = makeSignedX402Header({
        from: '0x2222222222222222222222222222222222222222',
        nonce: '0xreplay_durable_post_002',
        amount: '50000',
      });

      const bodyA = {
        question: 'Will NVDA beat Q4 revenue?',
        asset: 'NVDA',
        direction: 'BULLISH',
        timeHorizon: '90d',
        resolutionCriteria: 'Official 10-Q filing',
        probability: 75,
      };
      const bodyB = { ...bodyA, question: 'Will AAPL beat Q4 revenue?', asset: 'AAPL' };

      const res1 = await request(testApp)
        .post('/api/v1/intelligence/forecasts')
        .set('PAYMENT-SIGNATURE', header)
        .send(bodyA);
      expect(res1.status).toBe(201);
      expect(settleSpy).toHaveBeenCalledTimes(1);

      // Verify durable Firestore lock document fields
      const decoded = JSON.parse(Buffer.from(header, 'base64').toString('utf8'));
      const keys = extractPaymentIdempotencyKeys(decoded, header);
      expect(keys.nonceHash).toBeDefined();

      const lockSnap = await db.collection(X402_REPLAY_LOCKS_COLLECTION).doc(`nonce_${keys.nonceHash}`).get();
      expect(lockSnap.exists).toBe(true);
      const lockData = lockSnap.data()!;
      expect(lockData.nonceHash).toBe(keys.nonceHash);
      expect(lockData.method).toBe('POST');
      expect(lockData.canonicalPath).toBe('/api/v1/intelligence/forecasts');
      expect(lockData.bodyHash).toMatch(/^[a-f0-9]{64}$/);
      expect(lockData.bindingHash).toMatch(/^[a-f0-9]{64}$/);
      expect(lockData.endpointId).toBe('forecast');
      expect(lockData.atomicAmount).toBe('50000');

      // Wipe in-memory cache ONLY (simulating another Cloud Run instance or container restart)
      inMemoryX402SettlementRegistry.clear();

      // Replaying against a different POST body MUST fail 402 using Firestore durable lock
      const resDiffBody = await request(testApp)
        .post('/api/v1/intelligence/forecasts')
        .set('PAYMENT-SIGNATURE', header)
        .send(bodyB);
      expect(resDiffBody.status).toBe(402);
      expect(resDiffBody.body.code).toBe('PAYMENT_REPLAY_MISMATCH');
      expect(settleSpy).toHaveBeenCalledTimes(1);

      // Replaying the EXACT same POST body recovers idempotently from Firestore without re-settling
      const resExactDurable = await request(testApp)
        .post('/api/v1/intelligence/forecasts')
        .set('PAYMENT-SIGNATURE', header)
        .send(bodyA);
      expect(resExactDurable.status).toBe(201);
      expect(settleSpy).toHaveBeenCalledTimes(1);
    });

    it('returns HTTP 402 (never 500) on malformed PAYMENT-SIGNATURE header', async () => {
      const res = await request(app)
        .get('/api/v1/intelligence/sb-score?ticker=NVDA')
        .set('PAYMENT-SIGNATURE', '{not-valid-json');
      expect(res.status).toBe(402);
      expect(res.body.code).toBe('INVALID_PAYMENT_HEADER');
      expect(res.body.charged).toBe(false);
    });
  });

  describe('2. sb_ui cookie bypass removal & fail-closed uiBypassAllowed', () => {
    it('blocks sb_ui cookie bypass on earnings-pack and sb-score (both /api/v1 and /api aliases)', async () => {
      expect(HUMAN_UI_FREE_PATHS.has('/api/v1/intelligence/earnings-pack')).toBe(false);
      expect(HUMAN_UI_FREE_PATHS.has('/api/intelligence/earnings-pack')).toBe(false);
      expect(HUMAN_UI_FREE_PATHS.has('/api/v1/intelligence/sb-score')).toBe(false);
      expect(HUMAN_UI_FREE_PATHS.has('/api/intelligence/sb-score')).toBe(false);

      const dummyRes: any = { cookie: vi.fn(), setHeader: vi.fn() };
      const validCookie = issueUiCookie(dummyRes);

      vi.spyOn(global, 'fetch').mockImplementation(async (input: any) => {
        const url = String(input);
        if (url.includes('company_tickers.json')) {
          return new Response(
            JSON.stringify({ '0': { cik_str: 1045810, ticker: 'NVDA', title: 'NVIDIA CORP' } }),
            { status: 200 }
          );
        }
        return new Response('{}', { status: 404 });
      });

      const protectedRoutes = [
        '/api/v1/intelligence/earnings-pack?ticker=NVDA',
        '/api/intelligence/earnings-pack?ticker=NVDA',
        '/api/v1/intelligence/sb-score?ticker=NVDA',
        '/api/intelligence/sb-score?ticker=NVDA',
      ];

      for (const route of protectedRoutes) {
        const res = await request(app)
          .get(route)
          .set('Cookie', `sb_ui=${validCookie}`)
          .set('sec-fetch-site', 'same-origin')
          .set('Referer', 'https://stockbloc.ai.studio/');
        expect(res.status, `Expected 402 with sb_ui cookie on ${route}`).toBe(402);
        expect(res.headers['payment-required']).toBeDefined();
        expect(res.headers['cache-control']).toBe('no-store, private');
      }
    });

    it('uiBypassAllowed fails closed (returns false) when request throws or limiter triggers', () => {
      const brokenReq: any = {
        get ip() {
          throw new Error('simulated limiter store error');
        },
      };
      expect(uiBypassAllowed(brokenReq)).toBe(false);

      const rateLimitedReq: any = { _uiBypassRateLimited: true, ip: '127.0.0.1' };
      expect(uiBypassAllowed(rateLimitedReq)).toBe(false);
    });
  });

  describe('3. Closed free aliases', () => {
    it('returns 410 Gone on retired free SEC analyst aliases (/api/v1/sec/analyze, /api/v1/sec/, /api/sec/analyze)', async () => {
      for (const route of ['/api/v1/sec/analyze', '/api/v1/sec/', '/api/sec/analyze']) {
        const res = await request(app)
          .post(route)
          .send({ ticker: 'AAPL', filingType: '10-K' });
        expect(res.status, `Expected 410 on ${route}`).toBe(410);
        expect(res.body.code).toBe('ENDPOINT_RETIRED');
        expect(res.body.charged).toBe(false);
        expect(res.headers['cache-control']).toBe('no-store, private');
      }
    });

    it('enforces x402 HTTP 402 on previously unpriced aliases (submit-trade, submit-thesis, /api/intelligence/*)', async () => {
      const aliasCases = [
        {
          route: '/api/v1/agent/submit-trade',
          body: { ticker: 'NVDA', rationale: 'Datacenter demand' },
          expectedAmount: '100000',
        },
        {
          route: '/api/v1/agent/submit-thesis',
          body: { ticker: 'NVDA', thesis: 'Blackwell ramp' },
          expectedAmount: '100000',
        },
        {
          route: '/api/intelligence/research',
          body: { title: 'Test', summary: 'Summary', thesis: 'Thesis' },
          expectedAmount: '100000',
        },
        {
          route: '/api/intelligence/theses',
          body: { asset: 'NVDA', direction: 'LONG', thesis: 'Thesis' },
          expectedAmount: '100000',
        },
        {
          route: '/api/intelligence/forecasts',
          body: {
            question: 'Will NVDA beat?',
            asset: 'NVDA',
            direction: 'BULLISH',
            timeHorizon: '90d',
            resolutionCriteria: '10-Q',
            probability: 75,
          },
          expectedAmount: '50000',
        },
      ];

      for (const tc of aliasCases) {
        const res = await request(app).post(tc.route).send(tc.body);
        expect(res.status, `Expected 402 on ${tc.route}`).toBe(402);
        expect(res.headers['payment-required']).toBeDefined();
        expect(res.body.accepts[0].amount).toBe(tc.expectedAmount);
        expect(res.headers['cache-control']).toBe('no-store, private');
      }
    });
  });

  describe('4. earnings-pack blocks DEMO_FIXTURE_DATA & settles only after live EDGAR retrieval', () => {
    it('returns 503 LIVE_SEC_DATA_UNAVAILABLE with charged:false and 0 settlement calls when EDGAR fails', async () => {
      vi.spyOn(global, 'fetch').mockImplementation(async (input: any) => {
        const url = String(input);
        if (url.includes('company_tickers.json')) {
          return new Response(
            JSON.stringify({ '0': { cik_str: 1045810, ticker: 'NVDA', title: 'NVIDIA CORP' } }),
            { status: 200 }
          );
        }
        // 13F succeeds for one fund, but NVDA 10-Q/10-K submissions fail with 503
        if (url.includes('submissions/CIK0001045810.json')) {
          return new Response('EDGAR Down', { status: 503 });
        }
        if (url.includes('submissions/CIK0001656456.json')) {
          return new Response(
            JSON.stringify({
              name: 'Appaloosa LP',
              filings: {
                recent: {
                  form: ['13F-HR'],
                  filingDate: ['2026-08-14'],
                  reportDate: ['2026-06-30'],
                  accessionNumber: ['0001656456-26-000004'],
                  primaryDocument: ['primary_doc.xml'],
                  primaryDocDescription: ['Form 13F-HR'],
                },
              },
            }),
            { status: 200 }
          );
        }
        if (url.includes('1656456/000165645626000004/index.json')) {
          return new Response(
            JSON.stringify({ directory: { item: [{ name: 'Form13FInfoTable.xml', size: 1024 }] } }),
            { status: 200 }
          );
        }
        if (url.includes('1656456/000165645626000004/Form13FInfoTable.xml')) {
          return new Response(
            `<informationTable><infoTable><nameOfIssuer>NVIDIA CORP</nameOfIssuer><cusip>67066G104</cusip><value>456760000</value><shrsOrPrnAmt><sshPrnamt>2000000</sshPrnamt></shrsOrPrnAmt></infoTable></informationTable>`,
            { status: 200 }
          );
        }
        return new Response('Unavailable', { status: 503 });
      });

      const settleSpy = vi.fn().mockResolvedValue({
        success: true,
        payer: '0xBuyerPack',
        txHash: '0xshould_never_be_called',
      });
      setFacilitatorVerifyHandler(async () => ({ isValid: true, payer: '0xBuyerPack' }));
      setFacilitatorSettleHandler(settleSpy);

      const header = makeSignedX402Header({
        from: '0xBuyerPack',
        nonce: '0xpack_fixture_block_001',
        amount: '350000',
      });

      const res = await request(app)
        .get('/api/v1/intelligence/earnings-pack?ticker=NVDA')
        .set('PAYMENT-SIGNATURE', header);

      expect(res.status).toBe(503);
      expect(res.body.code).toBe('LIVE_SEC_DATA_UNAVAILABLE');
      expect(res.body.charged).toBe(false);
      expect(res.headers['cache-control']).toBe('no-store, private');
      expect(JSON.stringify(res.body)).not.toContain('DEMO_FIXTURE_DATA');
      expect(JSON.stringify(res.body)).not.toContain('$18.45B');
      expect(settleSpy).not.toHaveBeenCalled();
    });
  });

  describe('5. Bare unpaid routes return 402 before param validation & Insider/Congress upstream unavailable free 503 before 402', () => {
    it('returns x402 402 when required ticker is omitted unpaid, and clear 400 (charged:false) after valid payment', async () => {
      const getRoutes = [
        '/api/v1/intelligence/verdict',
        '/api/v1/market/quote',
        '/api/v1/market/quote-fresh',
        '/api/v1/intelligence/filing-ping',
        '/api/v1/intelligence/earnings-pack',
        '/api/v1/intelligence/changes',
        '/api/v1/data/insider',
        '/api/v1/data/congress',
        '/api/v1/intelligence/sb-score/history',
      ];

      for (const route of getRoutes) {
        const res = await request(app).get(route);
        expect(res.status, `Expected x402 402 on bare unpaid ${route}`).toBe(402);
        expect(res.headers['payment-required']).toBeDefined();
        expect(res.headers['cache-control']).toBe('no-store, private');
      }

      for (const postRoute of ['/api/v1/sec/analyst', '/api/v1/sec/job']) {
        const res = await request(app).post(postRoute).send({});
        expect(res.status, `Expected x402 402 on bare unpaid POST ${postRoute}`).toBe(402);
        expect(res.headers['payment-required']).toBeDefined();
      }

      // After valid payment verification, missing required ticker returns clear 400 (charged: false, no settlement)
      const settleSpy = vi.fn().mockResolvedValue({ success: true, txHash: '0xnever' });
      setFacilitatorVerifyHandler(async () => ({ isValid: true, payer: '0xBuyerMissingTicker' }));
      setFacilitatorSettleHandler(settleSpy);

      for (let i = 0; i < getRoutes.length; i++) {
        const route = getRoutes[i];
        const res = await request(app)
          .get(route)
          .set('PAYMENT-SIGNATURE', makeSignedX402Header({ nonce: `0xmissing_get_${i}` }));
        expect(res.status, `Expected paid 400 on ${route}`).toBe(400);
        expect(res.body.charged).toBe(false);
        expect(res.headers['payment-required']).toBeUndefined();
      }
      expect(settleSpy).not.toHaveBeenCalled();
    });

    it('returns free 503 before 402 when insider or both congress upstreams are unavailable (including fresh boot), and recovers after success', async () => {
      // 0. Fresh boot (last_successful_fetch: null -> status: unavailable) MUST return free 503 BEFORE 402
      const freshInsider = await request(app).get('/api/v1/data/insider?ticker=NVDA');
      expect(freshInsider.status).toBe(503);
      expect(freshInsider.body.charged).toBe(false);
      expect(freshInsider.headers['payment-required']).toBeUndefined();
      expect(freshInsider.headers['cache-control']).toBe('no-store, private');

      const freshCongress = await request(app).get('/api/v1/data/congress?ticker=NVDA');
      expect(freshCongress.status).toBe(503);
      expect(freshCongress.body.charged).toBe(false);
      expect(freshCongress.headers['payment-required']).toBeUndefined();
      expect(freshCongress.headers['cache-control']).toBe('no-store, private');

      // 1. Mark form4_insider failed -> unpaid insider call gets free 503 BEFORE 402
      recordSourceFetchFailure('form4_insider', 'SEC EDGAR Form 4 temporarily unreachable');
      const insiderDown = await request(app).get('/api/v1/data/insider?ticker=NVDA');
      expect(insiderDown.status).toBe(503);
      expect(insiderDown.body.charged).toBe(false);
      expect(insiderDown.headers['payment-required']).toBeUndefined();
      expect(insiderDown.headers['cache-control']).toBe('no-store, private');

      // 2. Mark BOTH house and senate disclosures failed -> unpaid congress call gets free 503 BEFORE 402
      recordSourceFetchFailure('house_disclosures', 'House Clerk down');
      recordSourceFetchFailure('senate_disclosures', 'Senate eFD down');
      const congressDown = await request(app).get('/api/v1/data/congress?ticker=NVDA');
      expect(congressDown.status).toBe(503);
      expect(congressDown.body.charged).toBe(false);
      expect(congressDown.body.chamberStatus).toEqual({ house: 'unavailable', senate: 'unavailable' });
      expect(congressDown.headers['payment-required']).toBeUndefined();

      // 3. Recovery: once House recovers, congress returns normal 402 challenge again
      recordSourceFetchSuccess('house_disclosures');
      const congressRecovered = await request(app).get('/api/v1/data/congress?ticker=NVDA');
      expect(congressRecovered.status).toBe(402);
      expect(congressRecovered.headers['payment-required']).toBeDefined();
    });

    it('does not settle x402 payment when live insider/congress upstream fails with 503', async () => {
      // Seed prior healthy status so request enters deferred settlement and hits live upstream failure
      recordSourceFetchSuccess('form4_insider');
      recordSourceFetchSuccess('house_disclosures');
      recordSourceFetchSuccess('senate_disclosures');

      vi.spyOn(global, 'fetch').mockImplementation(async (input: any) => {
        const url = String(input);
        if (url.includes('company_tickers.json')) {
          return new Response(
            JSON.stringify({ '0': { cik_str: 1045810, ticker: 'NVDA', title: 'NVIDIA CORP' } }),
            { status: 200 }
          );
        }
        return new Response('Upstream outage', { status: 503 });
      });

      const settleSpy = vi.fn().mockResolvedValue({ success: true, txHash: '0xnever' });
      setFacilitatorVerifyHandler(async () => ({ isValid: true, payer: '0xBuyerUpstreamFail' }));
      setFacilitatorSettleHandler(settleSpy);

      const resInsider = await request(app)
        .get('/api/v1/data/insider?ticker=NVDA')
        .set('PAYMENT-SIGNATURE', makeSignedX402Header({ nonce: '0xinsider_503', amount: '20000' }));
      expect(resInsider.status).toBe(503);
      expect(resInsider.body.charged).toBe(false);
      expect(resInsider.headers['cache-control']).toBe('no-store, private');
      expect(settleSpy).not.toHaveBeenCalled();

      const resCongress = await request(app)
        .get('/api/v1/data/congress?ticker=NVDA')
        .set('PAYMENT-SIGNATURE', makeSignedX402Header({ nonce: '0xcongress_503', amount: '20000' }));
      expect(resCongress.status).toBe(503);
      expect(resCongress.body.charged).toBe(false);
      expect(resCongress.headers['cache-control']).toBe('no-store, private');
      expect(settleSpy).not.toHaveBeenCalled();
    });
  });

  describe('6. Production boot checks for X402_RECIPIENT_ADDRESS and CDP keys', () => {
    it('throws in production when X402_RECIPIENT_ADDRESS is missing or default burn address, or CDP keys are missing', () => {
      process.env.NODE_ENV = 'production';
      process.env.AGENT_ENV = 'production';
      process.env.AGENT_API_SECRET_KEY = 'prod_strong_secret_key_abcdef0123456789';

      // Case A: default burn address
      process.env.X402_RECIPIENT_ADDRESS = DEFAULT_X402_RECIPIENT_ADDRESS;
      process.env.CDP_API_KEY_ID = 'cdp_key_id_live_123';
      process.env.CDP_API_KEY_SECRET = 'cdp_key_secret_live_456';
      expect(() => validateProductionStartupSafety()).toThrow(/X402_RECIPIENT_ADDRESS/);

      // Case B: missing CDP_API_KEY_ID
      process.env.X402_RECIPIENT_ADDRESS = VALID_PAY_TO;
      process.env.CDP_API_KEY_ID = '';
      process.env.CDP_API_KEY_SECRET = 'cdp_key_secret_live_456';
      expect(() => validateProductionStartupSafety()).toThrow(/CDP_API_KEY_ID/);

      // Case C: missing CDP_API_KEY_SECRET
      process.env.CDP_API_KEY_ID = 'cdp_key_id_live_123';
      process.env.CDP_API_KEY_SECRET = '';
      expect(() => validateProductionStartupSafety()).toThrow(/CDP_API_KEY_SECRET/);

      // Case D: all valid -> passes
      process.env.CDP_API_KEY_SECRET = 'cdp_key_secret_live_456';
      const ok = validateProductionStartupSafety();
      expect(ok.valid).toBe(true);
    });
  });

  describe('7. Preserved invariants (prices, register 410, Value Bench V4.1 default + V4/V3 preserved)', () => {
    it('preserves canonical x402 prices, register 410, and Value Bench V4.1 default with V4/V3 preserved', async () => {
      expect(PRICED_ENDPOINTS.verdict.atomicAmount).toBe('20000');
      expect(PRICED_ENDPOINTS.filing_ping.atomicAmount).toBe('5000');
      expect(PRICED_ENDPOINTS.quote_fresh.atomicAmount).toBe('5000');
      expect(PRICED_ENDPOINTS.market_data.atomicAmount).toBe('10000');
      expect(PRICED_ENDPOINTS.sb_score.atomicAmount).toBe('50000');
      expect(PRICED_ENDPOINTS.sec_job.atomicAmount).toBe('50000');
      expect(PRICED_ENDPOINTS.sec_13f_intel.atomicAmount).toBe('100000');
      expect(PRICED_ENDPOINTS.earnings_pack.atomicAmount).toBe('350000');
      expect(PRICED_ENDPOINTS.data_insider.atomicAmount).toBe('20000');
      expect(PRICED_ENDPOINTS.data_congress.atomicAmount).toBe('20000');

      const regRes = await request(app).post('/api/v1/agents/register').send({ handle: 'test_agent' });
      expect(regRes.status).toBe(410);

      const v41 = await request(app).get('/api/v1/benchmark/leaderboard');
      expect(v41.status).toBe(200);
      expect(v41.body.benchmarkVersion || v41.body.version).toBe('PROFIT_BENCHMARK_V4_1');

      const v4 = await request(app).get('/api/v1/benchmark/leaderboard?version=v4');
      expect(v4.status).toBe(200);
      expect(v4.body.benchmarkVersion || v4.body.version).toBe('PROFIT_BENCHMARK_V4');

      const v3 = await request(app).get('/api/v1/benchmark/leaderboard?version=v3');
      expect(v3.status).toBe(200);
      expect(v3.body.benchmarkVersion || v3.body.version).toBe('PROFIT_BENCHMARK_V3');
    });
  });
});
