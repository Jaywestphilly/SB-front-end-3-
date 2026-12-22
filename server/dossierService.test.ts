// @vitest-environment node
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import express from 'express';
import { extractInstitutionalHoldersForTicker, formatMarketCapUsd } from './dossierService.js';
import {
  requireX402Payment,
  PRICED_ENDPOINTS,
  clearX402SettlementRegistry,
} from './x402PaymentService.js';
import { issueUiCookie, verifyUiCookie, uiBypassAllowed, resetUiBypassLimiter } from './uiSession.js';
import { recordSourceFetchSuccess, resetSourceFetchRegistry } from './dataStatusService.js';

describe('Server-Side Ticker Dossier & External x402 Preservation', () => {
  const originalEnv = { ...process.env };
  let app: express.Application;
  let validCookie = '';

  beforeAll(() => {
    process.env.SB_UI_COOKIE_SECRET = 'test_dossier_cookie_secret_32bytes_min_len!';
    process.env.X402_RECIPIENT_ADDRESS = '0x6A6f526d8686D0c9edEfc65252e720bFa5eA5708';
    clearX402SettlementRegistry();
    resetUiBypassLimiter();
    resetSourceFetchRegistry();
    recordSourceFetchSuccess('form4_insider');
    recordSourceFetchSuccess('house_disclosures');
    recordSourceFetchSuccess('senate_disclosures');

    const dummyRes: any = {
      cookie: (_name: string, val: string) => {
        validCookie = val;
      },
      setHeader: () => {},
    };
    validCookie = issueUiCookie(dummyRes);

    app = express();
    app.use(express.json());

    // Paid external routes (unchanged pricing & middleware)
    app.get('/api/v1/data/sec', requireX402Payment(PRICED_ENDPOINTS.sec_13f_intel), (_req, res) => {
      res.json({ ok: true });
    });
    app.get('/api/v1/data/insider', requireX402Payment(PRICED_ENDPOINTS.data_insider), (_req, res) => {
      res.json({ ok: true });
    });
    app.get('/api/v1/data/congress', requireX402Payment(PRICED_ENDPOINTS.data_congress), (_req, res) => {
      res.json({ ok: true });
    });

    // Server-side UI dossier gate
    app.get('/api/ui/dossier/:ticker', (req, res) => {
      if (!verifyUiCookie(req)) {
        return res.status(403).json({ status: 'error', error: 'ui_session_required' });
      }
      if (!uiBypassAllowed(req)) {
        return res.status(429).json({ status: 'error', error: 'rate_limited' });
      }
      return res.json({ status: 'ok', ticker: String(req.params.ticker).toUpperCase() });
    });
  });

  afterAll(() => {
    process.env = { ...originalEnv };
  });

  it('extracts all verified SEC 13F NVDA institutional holders across symbol, CUSIP, and normalized issuer name, sorted newest filing first then value descending', async () => {
    const mockSecFeed = {
      funds: [
        {
          fundName: 'ARK Investment Management LLC',
          manager: 'Cathie Wood',
          cik: '0001697748',
          filingDate: '2026-11-13',
          holdingsAsOf: '2026-09-30',
          quarter: '13F-HR',
          holdings_status: 'parsed_13f_information_table',
          holdingsSourceUrl: 'https://www.sec.gov/Archives/edgar/data/1697748/000169774826000010/infotable.xml',
          topHoldings: [
            { symbol: 'NVDA', name: 'NVIDIA Corp', cusip: '67066G104', shares: '2.6M', valueUsd: 584932116, portfolioPercent: 3.37 },
          ],
        },
        {
          fundName: 'Citadel Advisors LLC',
          manager: 'Ken Griffin',
          cik: '0001423053',
          filingDate: '2026-11-16',
          holdingsAsOf: '2026-09-30',
          quarter: '13F-HR',
          holdings_status: 'parsed_13f_information_table',
          holdingsSourceUrl: 'https://www.sec.gov/Archives/edgar/data/1423053/000142305326000010/infotable.xml',
          topHoldings: [
            { symbol: null, name: 'NVIDIA CORPORATION', cusip: '67066G104', shares: '11.7M', valueUsd: 2663091220, portfolioPercent: 1.46 },
          ],
        },
        {
          fundName: 'Millennium Management LLC',
          manager: 'Israel Englander',
          cik: '0001273087',
          filingDate: '2026-11-16',
          holdingsAsOf: '2026-09-30',
          quarter: '13F-HR',
          holdings_status: 'parsed_13f_information_table',
          holdingsSourceUrl: 'https://www.sec.gov/Archives/edgar/data/1273087/000127308726000010/infotable.xml',
          topHoldings: [
            { symbol: null, name: 'NVIDIA  CORPORATION', cusip: '67066G104', shares: '13.0M', valueUsd: 2978481488, portfolioPercent: 2.17 },
          ],
        },
        {
          fundName: 'Tiger Global Management LLC',
          manager: 'Chase Coleman',
          cik: '0001167483',
          filingDate: '2026-11-16',
          holdingsAsOf: '2026-09-30',
          quarter: '13F-HR',
          holdings_status: 'parsed_13f_information_table',
          holdingsSourceUrl: 'https://www.sec.gov/Archives/edgar/data/1167483/000116748326000010/infotable.xml',
          topHoldings: [
            { symbol: null, name: 'NVIDIA CORPORATION', cusip: null, shares: '12.0M', valueUsd: 2740560000, portfolioPercent: 13.59 },
          ],
        },
        {
          fundName: 'Berkshire Hathaway Inc.',
          manager: 'Warren Buffett',
          cik: '0001067983',
          filingDate: '2026-11-16',
          holdingsAsOf: '2026-09-30',
          quarter: '13F-HR',
          holdings_status: 'parsed_13f_information_table',
          holdingsSourceUrl: 'https://www.sec.gov/Archives/edgar/data/1067983/000106798326000010/infotable.xml',
          topHoldings: [
            { symbol: 'AAPL', name: 'Apple Inc.', cusip: '037833100', shares: '300M', valueUsd: 67500000000, portfolioPercent: 23.7 },
          ],
        },
      ],
    };

    const { trackedFundsTotal, parsedFundsCount, holders } = await extractInstitutionalHoldersForTicker(
      'NVDA',
      mockSecFeed,
      'NVIDIA Corporation'
    );

    expect(trackedFundsTotal).toBe(5);
    expect(parsedFundsCount).toBe(5);
    expect(holders.length).toBe(4);
    expect(holders.map((h) => h.fundName)).toEqual([
      'Millennium Management LLC',
      'Tiger Global Management LLC',
      'Citadel Advisors LLC',
      'ARK Investment Management LLC',
    ]);
    for (const h of holders) {
      expect(h.docUrl).toMatch(/^https:\/\/www\.sec\.gov\//);
    }
  });

  it('rejects unparsed/synthetic 13F entries lacking parsed_13f_information_table or official sec.gov provenance', async () => {
    const mockUnverifiedFeed = {
      funds: [
        {
          fundName: 'Pershing Square Capital Management',
          manager: 'Bill Ackman',
          cik: '0001336528',
          filingDate: '2026-11-16',
          holdings_status: 'metadata_only',
          topHoldings: [
            { symbol: 'NVDA', name: 'NVIDIA Corp', shares: '50M', valueUsd: 9876540000 },
          ],
        },
        {
          fundName: 'Duquesne Family Office LLC',
          manager: 'Stanley Druckenmiller',
          cik: '0001536411',
          filingDate: '2026-11-16',
          holdings_status: 'parsed_13f_information_table',
          holdingsSourceUrl: 'https://example.com/fake-13f.xml',
          topHoldings: [
            { symbol: 'NVDA', name: 'NVIDIA Corp', shares: '20M', valueUsd: 5432100000 },
          ],
        },
      ],
    };

    const { parsedFundsCount, holders } = await extractInstitutionalHoldersForTicker(
      'NVDA',
      mockUnverifiedFeed,
      'NVIDIA Corporation'
    );

    expect(parsedFundsCount).toBe(0);
    expect(holders).toEqual([]);
  });

  it('formats real computed market cap accurately and returns null for missing/invalid values', () => {
    expect(formatMarketCapUsd(125.11 * 24_000_000_000)).toBe('$3.00T');
    expect(formatMarketCapUsd(345_600_000_000)).toBe('$345.60B');
    expect(formatMarketCapUsd(850_000_000)).toBe('$850.0M');
    expect(formatMarketCapUsd(null)).toBeNull();
    expect(formatMarketCapUsd(0)).toBeNull();
    expect(formatMarketCapUsd(-100)).toBeNull();
  });

  it('keeps external paid endpoints returning 402 with unchanged prices ($0.10, $0.02, $0.02) to unpaid callers', async () => {
    const resSec = await request(app).get('/api/v1/data/sec');
    expect(resSec.status).toBe(402);
    expect(resSec.headers['payment-required']).toBeDefined();
    expect(resSec.body?.paymentDetails?.priceUsd).toBe(0.10);

    const resInsider = await request(app).get('/api/v1/data/insider?ticker=NVDA');
    expect(resInsider.status).toBe(402);
    expect(resInsider.headers['payment-required']).toBeDefined();
    expect(resInsider.body?.paymentDetails?.priceUsd).toBe(0.02);

    const resCongress = await request(app).get('/api/v1/data/congress?ticker=NVDA');
    expect(resCongress.status).toBe(402);
    expect(resCongress.headers['payment-required']).toBeDefined();
    expect(resCongress.body?.paymentDetails?.priceUsd).toBe(0.02);
  });

  it('rejects /api/ui/dossier/:ticker without valid sb_ui cookie (403) and allows valid sb_ui cookie (200)', async () => {
    const unauth = await request(app)
      .get('/api/ui/dossier/NVDA')
      .set('Referer', 'https://stockbloc.ai.studio')
      .set('sec-fetch-site', 'same-origin');
    expect(unauth.status).toBe(403);

    const auth = await request(app)
      .get('/api/ui/dossier/NVDA')
      .set('Cookie', `sb_ui=${validCookie}`);
    expect(auth.status).toBe(200);
    expect(auth.body).toEqual({ status: 'ok', ticker: 'NVDA' });
  });
});
