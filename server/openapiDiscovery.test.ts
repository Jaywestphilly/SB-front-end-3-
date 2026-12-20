// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import request from 'supertest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { app } from '../server.impl.js';
import {
  BAZAAR_DISCOVERY_EXTENSIONS,
  clearX402SettlementRegistry
} from './x402PaymentService.js';
import { validateDiscoveryExtension } from '@x402/extensions';
import {
  resetFacilitatorMock,
  setFacilitatorVerifyHandler,
  setFacilitatorSettleHandler
} from './testSetup/facilitatorMock.js';

const MOCK_13F_INFOTABLE_XML = `<informationTable>
  <infoTable>
    <nameOfIssuer>NVIDIA CORP</nameOfIssuer>
    <cusip>67066G104</cusip>
    <value>500000000</value>
    <shrsOrPrnAmt><sshPrnamt>2500000</sshPrnamt></shrsOrPrnAmt>
  </infoTable>
  <infoTable>
    <nameOfIssuer>APPLE INC</nameOfIssuer>
    <cusip>037833100</cusip>
    <value>400000000</value>
    <shrsOrPrnAmt><sshPrnamt>1800000</sshPrnamt></shrsOrPrnAmt>
  </infoTable>
  <infoTable>
    <nameOfIssuer>MICROSOFT CORP</nameOfIssuer>
    <cusip>594918104</cusip>
    <value>350000000</value>
    <shrsOrPrnAmt><sshPrnamt>900000</sshPrnamt></shrsOrPrnAmt>
  </infoTable>
  <infoTable>
    <nameOfIssuer>AMAZON COM INC</nameOfIssuer>
    <cusip>023135106</cusip>
    <value>300000000</value>
    <shrsOrPrnAmt><sshPrnamt>1400000</sshPrnamt></shrsOrPrnAmt>
  </infoTable>
  <infoTable>
    <nameOfIssuer>META PLATFORMS INC</nameOfIssuer>
    <cusip>30303M102</cusip>
    <value>250000000</value>
    <shrsOrPrnAmt><sshPrnamt>450000</sshPrnamt></shrsOrPrnAmt>
  </infoTable>
</informationTable>`;

const MOCK_COMPANY_TICKERS = {
  '0': { cik_str: 1045810, ticker: 'NVDA', title: 'NVIDIA CORP' },
  '1': { cik_str: 320193, ticker: 'AAPL', title: 'APPLE INC' },
  '2': { cik_str: 789019, ticker: 'MSFT', title: 'MICROSOFT CORP' },
  '3': { cik_str: 1018724, ticker: 'AMZN', title: 'AMAZON COM INC' },
  '4': { cik_str: 1326801, ticker: 'META', title: 'META PLATFORMS INC' }
};

describe('OpenAPI & Bazaar Discovery Compliance Suite', () => {
  const TARGET_PAY_TO = '0x6A6f526d8686D0c9edEfc65252e720bFa5eA5708';
  const openapiPath = path.join(process.cwd(), 'public', 'openapi.json');
  const openapiDoc = JSON.parse(fs.readFileSync(openapiPath, 'utf8'));
  const originalFetch = globalThis.fetch;
  const originalDataDir = process.env.SB_DATA_DIR;
  let tempDataDir: string;

  beforeAll(() => {
    tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'stockbloc-openapi-'));
    process.env.SB_DATA_DIR = tempDataDir;
  });

  afterAll(() => {
    if (originalDataDir === undefined) {
      delete process.env.SB_DATA_DIR;
    } else {
      process.env.SB_DATA_DIR = originalDataDir;
    }
    try {
      fs.rmSync(tempDataDir, { recursive: true, force: true });
    } catch {
      // ignore temp cleanup failure
    }
  });

  beforeEach(() => {
    resetFacilitatorMock();
    clearX402SettlementRegistry();
    globalThis.fetch = vi.fn().mockImplementation(async (input: any, init?: any) => {
      const url = typeof input === 'string' ? input : String(input?.url || input);
      if (url.includes('www.sec.gov/files/company_tickers.json')) {
        return new Response(JSON.stringify(MOCK_COMPANY_TICKERS), {
          status: 200,
          headers: { 'Content-Type': 'application/json' }
        });
      }
      const subMatch = url.match(/data\.sec\.gov\/submissions\/CIK(\d{10})\.json/);
      if (subMatch) {
        const cik = subMatch[1];
        return new Response(
          JSON.stringify({
            name: `Mock Institutional Fund ${cik}`,
            filings: {
              recent: {
                form: ['13F-HR'],
                filingDate: ['2026-08-14'],
                reportDate: ['2026-06-30'],
                accessionNumber: [`${cik}-26-000004`],
                primaryDocument: ['primary_doc.xml'],
                primaryDocDescription: ['Form 13F-HR']
              }
            }
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('www.sec.gov/Archives/edgar/data/') && url.endsWith('/index.json')) {
        return new Response(
          JSON.stringify({
            directory: { item: [{ name: 'infotable.xml', size: MOCK_13F_INFOTABLE_XML.length }] }
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('www.sec.gov/Archives/edgar/data/') && url.endsWith('/infotable.xml')) {
        return new Response(MOCK_13F_INFOTABLE_XML, {
          status: 200,
          headers: { 'Content-Type': 'application/xml' }
        });
      }
      if (url.includes('sec.gov')) {
        return new Response(JSON.stringify({ error: 'mocked_sec_not_found' }), { status: 404 });
      }
      return originalFetch(input, init);
    }) as typeof fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
    resetFacilitatorMock();
    clearX402SettlementRegistry();
  });

  it('1. Every paid operation in public/openapi.json has a non-empty parameters or a requestBody', () => {
    let paidOpCount = 0;
    for (const [routePath, methods] of Object.entries<any>(openapiDoc.paths)) {
      for (const [method, operation] of Object.entries<any>(methods)) {
        if (operation['x-payment-info']) {
          paidOpCount++;
          const hasParams = Array.isArray(operation.parameters) && operation.parameters.length > 0;
          const hasBody = Boolean(operation.requestBody);
          expect(
            hasParams || hasBody,
            `Paid endpoint ${method.toUpperCase()} ${routePath} must have non-empty parameters or requestBody`
          ).toBe(true);
        }
      }
    }
    expect(paidOpCount).toBeGreaterThan(0);
  });

  it('2. Legacy alias routes are omitted from canonical public/openapi.json while remaining alive on the server', async () => {
    expect(openapiDoc.paths['/api/data/market']).toBeUndefined();
    expect(openapiDoc.paths['/api/data/sec']).toBeUndefined();
    expect(openapiDoc.paths['/api/v1/agent/evaluate-strategy']).toBeUndefined();
    expect(openapiDoc.paths['/api/v1/sec/job']).toBeUndefined();
    expect(openapiDoc.paths['/api/v1/sec/8k-events']).toBeUndefined();

    // Canonical routes remain present
    expect(openapiDoc.paths['/api/v1/market/quote']?.get).toBeDefined();
    expect(openapiDoc.paths['/api/v1/data/sec']?.get).toBeDefined();
    expect(openapiDoc.paths['/api/v1/sec/analyst']?.post).toBeDefined();
    expect(openapiDoc.paths['/api/v1/signals/8k']?.get).toBeDefined();

    // Legacy routes stay alive and still challenge with 402
    const legacyMarket = await request(app).get('/api/data/market');
    expect(legacyMarket.status).toBe(402);
    const legacySec = await request(app).get('/api/data/sec');
    expect(legacySec.status).toBe(402);
  });

  it('3. GET /api/v1/data/sec with limit query param handling and unpaid probe behavior', async () => {
    // A. Unpaid request with limit=abc must return HTTP 402 with PAYMENT-REQUIRED header
    const unpaidRes = await request(app).get('/api/v1/data/sec?limit=abc');
    expect(unpaidRes.status).toBe(402);
    expect(unpaidRes.headers['payment-required']).toBeDefined();

    // Mock facilitator to approve valid payments for 0.10 USDC ($100000 atomic)
    setFacilitatorVerifyHandler(async () => ({ isValid: true, payer: '0xTestPayer13F' }));
    setFacilitatorSettleHandler(async () => ({ success: true, txHash: '0x_tx_13f', payer: '0xTestPayer13F' }));

    const validPaidPayload = {
      x402Version: 2,
      payload: {
        signature: '0x_sig_13f',
        authorization: {
          from: '0xTestPayer13F',
          to: TARGET_PAY_TO,
          value: '100000',
          nonce: '0x_nonce_13f'
        }
      },
      accepted: {
        scheme: 'exact',
        network: 'eip155:8453',
        amount: '100000',
        asset: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913',
        payTo: TARGET_PAY_TO
      }
    };

    // B. Paid request with limit=3 returns exactly 3 consensusHoldings
    const paidResValid = await request(app)
      .get('/api/v1/data/sec?limit=3')
      .set('payment-signature', JSON.stringify(validPaidPayload));

    expect(paidResValid.status).toBe(200);
    expect(Array.isArray(paidResValid.body.consensusHoldings)).toBe(true);
    expect(paidResValid.body.consensusHoldings.length).toBe(3);

    // C. Paid request with limit=0 returns HTTP 400
    const payloadLimit0 = {
      ...validPaidPayload,
      payload: {
        ...validPaidPayload.payload,
        authorization: { ...validPaidPayload.payload.authorization, nonce: '0x_nonce_limit0' }
      }
    };
    const paidResZero = await request(app)
      .get('/api/v1/data/sec?limit=0')
      .set('payment-signature', JSON.stringify(payloadLimit0));

    expect(paidResZero.status).toBe(400);
    expect(paidResZero.body.status).toBe('error');

    // D. Paid request with limit=abc returns HTTP 400
    const payloadLimitAbc = {
      ...validPaidPayload,
      payload: {
        ...validPaidPayload.payload,
        authorization: { ...validPaidPayload.payload.authorization, nonce: '0x_nonce_limitabc' }
      }
    };
    const paidResAbc = await request(app)
      .get('/api/v1/data/sec?limit=abc')
      .set('payment-signature', JSON.stringify(payloadLimitAbc));

    expect(paidResAbc.status).toBe(400);
    expect(paidResAbc.body.status).toBe('error');
  });

  it('4. For sb_score and earnings_pack, output.properties.example is an object and validateDiscoveryExtension passes', () => {
    ['sb_score', 'earnings_pack'].forEach((key) => {
      const ext = BAZAAR_DISCOVERY_EXTENSIONS[key];
      expect(ext, `Extension for ${key} must exist`).toBeDefined();

      const exampleSchema = ext.bazaar.schema?.properties?.output?.properties?.example;
      expect(typeof exampleSchema).toBe('object');
      expect(exampleSchema).not.toBeNull();

      const validation = validateDiscoveryExtension(ext.bazaar);
      expect(validation.valid, `validateDiscoveryExtension for ${key} must return valid: true`).toBe(true);
    });
  });

  it('5. No example value in sb_score and earnings_pack output is a number (type placeholders only)', () => {
    function assertNoNumericValues(obj: any, currentPath = '') {
      expect(typeof obj).not.toBe('number');
      if (typeof obj === 'object' && obj !== null) {
        for (const [k, v] of Object.entries(obj)) {
          assertNoNumericValues(v, currentPath ? `${currentPath}.${k}` : k);
        }
      }
    }

    ['sb_score', 'earnings_pack'].forEach((key) => {
      const outputExample = BAZAAR_DISCOVERY_EXTENSIONS[key].bazaar.info.output.example;
      expect(outputExample).toBeDefined();
      expect(typeof outputExample).toBe('object');
      assertNoNumericValues(outputExample, key);
    });
  });
});
