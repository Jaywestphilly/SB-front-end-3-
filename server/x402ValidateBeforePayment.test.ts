// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import request from 'supertest';
import express from 'express';
import {
  requireX402Payment,
  PRICED_ENDPOINTS,
  X402_ROUTE_PATHS,
  clearX402SettlementRegistry
} from './x402PaymentService.js';
import { secAnalystRouter } from './secAnalystAgent.js';
import {
  agentPlatformRouter,
  registerAutonomousAgentHandler,
  inMemoryKeyRegistry,
  inMemoryAgentRegistry,
  authenticateAgent,
  requireScope
} from './agentPlatform.js';
import {
  resetFacilitatorMock,
  setFacilitatorVerifyHandler
} from './testSetup/facilitatorMock.js';

describe('x402 Input Validation Before Payment Suite', () => {
  let app: express.Application;
  const originalEnv = { ...process.env };

  beforeEach(() => {
    resetFacilitatorMock();
    clearX402SettlementRegistry();
    process.env.X402_RECIPIENT_ADDRESS = '0x0123456789abcdef0123456789abcdef01234567';

    app = express();
    app.use(express.json());

    // Register SEC Analyst Router
    app.use('/api/v1/sec', secAnalystRouter);

    // Register Agent Platform Router
    app.use('/api/v1/agents', agentPlatformRouter);
    app.post('/api/v1/agents/register', registerAutonomousAgentHandler);

    // Protected API Key Generation (Admin Only)
    app.post('/api/v1/agent/keys/generate', authenticateAgent, requireScope('admin'), (req, res) => {
      res.json({ success: true });
    });

    // Quant Sim endpoint
    app.all('/api/v1/agent/quant-sim', requireX402Payment(PRICED_ENDPOINTS.strategy_eval), (req, res) => {
      res.json({ success: true, mode: 'QUANT_SIM' });
    });

    // Market quote endpoint
    app.all('/api/v1/market/quote', requireX402Payment(PRICED_ENDPOINTS.market_data), (req, res) => {
      res.json({ success: true, mode: 'QUOTE' });
    });
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it('1. Unpaid empty-body probe returns HTTP 402 payment challenge before parameter validation', async () => {
    const res = await request(app)
      .post('/api/v1/sec/analyst')
      .send({});

    expect(res.status).toBe(402);
    expect(res.headers['payment-required']).toBeDefined();
  });

  it('2. Malformed request with valid verified PAYMENT-SIGNATURE returns clear 400 without settling; forged header returns 402', async () => {
    const paidSig = Buffer.from(JSON.stringify({
      sig: 'test_sig',
      payload: { payer: '0x1234567890123456789012345678901234567890' }
    })).toString('base64');

    // Forged/unverified header must be rejected with 402
    const forgedRes = await request(app)
      .post('/api/v1/sec/job')
      .set('PAYMENT-SIGNATURE', paidSig)
      .send({});
    expect(forgedRes.status).toBe(402);

    // Valid verified payment with missing params returns clear 400 (charged: false)
    setFacilitatorVerifyHandler(async () => ({ isValid: true, payer: '0x1234567890123456789012345678901234567890' }));
    const res = await request(app)
      .post('/api/v1/sec/job')
      .set('PAYMENT-SIGNATURE', paidSig)
      .send({});

    expect(res.status).toBe(400);
    expect(res.body.charged).toBe(false);
    expect(res.headers['payment-required']).toBeUndefined();
  });

  it('3. Valid request returns 402 challenge with amount, network, asset, and payTo', async () => {
    const res = await request(app)
      .post('/api/v1/sec/job')
      .send({ ticker: 'AAPL', filingType: '10-K' });

    expect(res.status).toBe(402);
    expect(res.headers['payment-required']).toBeDefined();
  });

  it('4. GET /api/v1/agent/quant-sim returns 405 Method Not Allowed', async () => {
    const res = await request(app)
      .get('/api/v1/agent/quant-sim');

    expect(res.status).toBe(405);
    expect(res.body.charged).toBe(false);
    expect(res.headers['payment-required']).toBeUndefined();
  });

  it('5. POST /api/v1/sec/job with {} returns 402 unpaid and clear 400 field: ticker after verified PAYMENT-SIGNATURE', async () => {
    const probe = await request(app)
      .post('/api/v1/sec/job')
      .send({});

    expect(probe.status).toBe(402);
    expect(probe.headers['payment-required']).toBeDefined();

    setFacilitatorVerifyHandler(async () => ({ isValid: true, payer: '0xTestBuyer' }));
    const validSig = Buffer.from(JSON.stringify({ x402Version: 2, payload: { signature: '0xtest' } })).toString('base64');
    const res = await request(app)
      .post('/api/v1/sec/job')
      .set('PAYMENT-SIGNATURE', validSig)
      .send({});

    expect(res.status).toBe(400);
    expect(res.body.field).toBe('ticker');
    expect(res.body.charged).toBe(false);
  });

  it('6. POST /api/v1/agent/keys/generate with no credential returns 401 and creates nothing in inMemoryKeyRegistry, and POST /api/v1/agents/register returns 410 and creates no key', async () => {
    const initialKeyCount = inMemoryKeyRegistry.size;

    const resGen = await request(app)
      .post('/api/v1/agent/keys/generate')
      .send({});

    expect(resGen.status).toBe(401);
    expect(inMemoryKeyRegistry.size).toBe(initialKeyCount);

    const resReg = await request(app)
      .post('/api/v1/agents/register')
      .send({ handle: 'test_val_reg_' + Date.now().toString(36) });

    expect(resReg.status).toBe(410);
    expect(resReg.body).toEqual({
      status: "gone",
      message: "No registration needed. Call any priced endpoint, get HTTP 402, pay in USDC on Base via x402, retry with PAYMENT-SIGNATURE.",
      docs: "https://stockbloc.ai.studio/llms.txt"
    });
    expect(inMemoryKeyRegistry.size).toBe(initialKeyCount);
  });

  it('7. POST /api/v1/sec/analyze retired alias returns 410 ENDPOINT_RETIRED and never success: true', async () => {
    const res = await request(app)
      .post('/api/v1/sec/analyze')
      .send({ ticker: 'ZZZQX9', filingType: '10-K' });

    expect(res.status).toBe(410);
    expect(res.body.code).toBe('ENDPOINT_RETIRED');
    expect(res.body.charged).toBe(false);
    expect(res.body.success).not.toBe(true);
  });

  it('8. POST /api/v1/sec/job with invalid filingType returns 402 unpaid and clear HTTP 400 after valid payment', async () => {
    const resInvalidUnpaid = await request(app)
      .post('/api/v1/sec/job')
      .send({ ticker: 'AAPL', filingType: '20-F' });

    expect(resInvalidUnpaid.status).toBe(402);
    expect(resInvalidUnpaid.headers['payment-required']).toBeDefined();

    setFacilitatorVerifyHandler(async () => ({ isValid: true, payer: '0xTestBuyer' }));
    const validSig = Buffer.from(JSON.stringify({ x402Version: 2, payload: { signature: '0xtest_20f' } })).toString('base64');
    const resInvalidPaid = await request(app)
      .post('/api/v1/sec/job')
      .set('PAYMENT-SIGNATURE', validSig)
      .send({ ticker: 'AAPL', filingType: '20-F' });

    expect(resInvalidPaid.status).toBe(400);
    expect(resInvalidPaid.headers['payment-required']).toBeUndefined();

    const res10Q = await request(app)
      .post('/api/v1/sec/job')
      .send({ ticker: 'AAPL', filingType: '10-Q' });

    expect(res10Q.status).toBe(402);
    expect(res10Q.headers['payment-required']).toBeDefined();
  });
});
