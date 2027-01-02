// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import request from 'supertest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import {
  PROD_SEC_FETCH_CONFIG,
  SEC_USER_AGENT,
  configureSecFetchForTest,
  getHoldings,
  resetSecFetchConfig,
  runWithLimit,
  secFetchWithRetry,
} from './sec13fHoldings.js';
import { SecIntelService, type SecFundData } from '../src/services/secIntelService.js';
import { app } from '../server.impl.js';

function makeValidFundRecord(
  id: string,
  fundName: string,
  cik: string,
  manager: string,
  opts?: {
    filingDate?: string;
    periodEnd?: string;
    accession?: string;
    sourceUrl?: string;
    lastSuccessfulRefreshAt?: string;
    symbol?: string;
    issuer?: string;
    cusip?: string;
    valueUsd?: number;
  }
): SecFundData {
  const filingDate = opts?.filingDate ?? '2026-11-16';
  const periodEnd = opts?.periodEnd ?? '2026-09-30';
  const accession = opts?.accession ?? `${cik}-26-000004`;
  const cikInt = parseInt(cik, 10);
  const cleanAcc = accession.replace(/-/g, '');
  const sourceUrl =
    opts?.sourceUrl ?? `https://www.sec.gov/Archives/edgar/data/${cikInt}/${cleanAcc}/infotable.xml`;
  const refreshedAt = opts?.lastSuccessfulRefreshAt ?? new Date().toISOString();

  return {
    id,
    fund_name: fundName,
    fundName,
    cik,
    manager,
    filing_date: filingDate,
    filingDate,
    holdingsFiledOn: filingDate,
    holdingsAsOf: periodEnd,
    quarter: `13F-HR period ending ${periodEnd}`,
    doc_url: `https://www.sec.gov/edgar/browse/?CIK=${cik}`,
    holdings_status: 'parsed_13f_information_table',
    holdingsAccession: accession,
    holdingsSourceUrl: sourceUrl,
    totalValueUsd: opts?.valueUsd ?? 500_000_000,
    stale: false,
    lastSuccessfulRefreshAt: refreshedAt,
    lastAttemptAt: refreshedAt,
    failureReasonCategory: null,
    holdingsError: null,
    nextRetryAt: null,
    filings: [
      {
        form_type: '13F-HR',
        filing_date: filingDate,
        description: 'SEC Form 13F-HR Submission',
        doc_url: sourceUrl,
      },
    ],
    topHoldings: [
      {
        symbol: opts?.symbol ?? 'AMZN',
        name: opts?.issuer ?? 'AMAZON COM INC',
        cusip: opts?.cusip ?? '023135106',
        shares: '1.0M',
        valueUsd: opts?.valueUsd ?? 500_000_000,
        portfolioPercent: 20.0,
      },
    ],
    sectorAllocation: [],
    quarterFlows: {
      newPositionsCount: 0,
      increasedCount: 0,
      decreasedCount: 0,
      soldOutCount: 0,
      totalPositions: 1,
    },
  };
}

function seed13FundPersistedDataset(
  dataDir: string,
  overridesById?: Record<string, Partial<SecFundData>>,
  updatedAtIso?: string
) {
  const refreshed = updatedAtIso ?? new Date().toISOString();
  const funds = SecIntelService.TRACKED_CIKS.map((meta) => {
    const base = makeValidFundRecord(meta.id, meta.name, meta.cik, meta.manager, {
      lastSuccessfulRefreshAt: refreshed,
      ...(meta.id === 'thirdpoint'
        ? {
            accession: '0001040273-26-000004',
            symbol: 'META',
            issuer: 'META PLATFORMS INC',
            cusip: '30303M102',
            valueUsd: 474_992_900,
          }
        : {}),
      ...(meta.id === 'point72'
        ? {
            accession: '0000919574-26-008126',
            symbol: 'AMZN',
            issuer: 'AMAZON COM INC',
            cusip: '023135106',
            valueUsd: 1_087_444_824,
          }
        : {}),
      ...(meta.id === 'berkshire'
        ? {
            accession: '0001193125-26-463399',
            sourceUrl:
              'https://www.sec.gov/Archives/edgar/data/1067983/000119312526463399/60471.xml',
            symbol: 'AAPL',
            issuer: 'APPLE INC',
            cusip: '037833100',
            valueUsd: 75_901_188_420,
          }
        : {}),
    });
    return overridesById?.[meta.id] ? ({ ...base, ...overridesById[meta.id] } as SecFundData) : base;
  });

  const coverage = SecIntelService.buildCoverageSummary(funds);
  const payload = {
    status: coverage.status,
    partial: coverage.partial,
    stale: coverage.stale,
    updated_at: refreshed,
    source: 'SEC EDGAR Form 13F-HR information tables',
    parsedFunds: coverage.parsedFunds,
    freshFunds: coverage.freshFunds,
    totalFundsTracked: funds.length,
    periodsCovered: coverage.periodsCovered,
    unavailableFunds: coverage.unavailableFunds,
    quarterCycle: 'SEC Form 13F Filings',
    funds,
    consensusHoldings: SecIntelService.computeConsensusAndSummary(funds).consensusHoldings,
    macroSummary: coverage.coverageNote,
  };

  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(path.join(dataDir, 'sec_intel_data.json'), JSON.stringify(payload, null, 2), 'utf-8');
  return payload;
}

describe('13F Missing-Data Fragility, SEC Pacing, Stale Cache Preservation & Pre-Payment Transparency', () => {
  const originalEnv = { ...process.env };
  const originalFetch = global.fetch;
  let tempDir: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-13f-fragility-'));
    process.env.SB_DATA_DIR = tempDir;
    process.env.X402_RECIPIENT_ADDRESS = '0x6A6f526d8686D0c9edEfc65252e720bFa5eA5708';
    resetSecFetchConfig();
    SecIntelService.resetTestConfig();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    resetSecFetchConfig();
    SecIntelService.resetTestConfig();
    process.env = { ...originalEnv };
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {
      // ignore cleanup errors
    }
    vi.restoreAllMocks();
  });

  it('1. Fixtures for Third Point (0001040273), Point72 (0001603466), and Berkshire Hathaway (0001067983) parse holdings with filingDate 2026-11-16 and period ending 2026-09-30', async () => {
    const seenUserAgents: string[] = [];

    global.fetch = vi.fn().mockImplementation(async (url: any, init?: any) => {
      const u = String(url);
      if (!u.includes('company_tickers.json') && init?.headers?.['User-Agent']) {
        seenUserAgents.push(init.headers['User-Agent']);
      }

      if (u.includes('company_tickers.json')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            '0': { cik_str: 320193, ticker: 'AAPL', title: 'Apple Inc.' },
            '1': { cik_str: 1018724, ticker: 'AMZN', title: 'Amazon.com, Inc.' },
            '2': { cik_str: 1326801, ticker: 'META', title: 'Meta Platforms, Inc.' },
          }),
        } as any;
      }

      // Third Point LLC (0001040273)
      if (u.includes('CIK0001040273.json')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            filings: {
              recent: {
                form: ['4', '13F-HR'],
                accessionNumber: ['0001040273-26-000009', '0001040273-26-000004'],
                filingDate: ['2026-12-01', '2026-11-16'],
                reportDate: ['2026-11-30', '2026-09-30'],
                primaryDocument: ['form4.xml', 'xslForm13F_X02/primary_doc.xml'],
              },
            },
          }),
        } as any;
      }
      if (u.includes('1040273/000104027326000004/index.json')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            directory: {
              item: [
                { name: 'primary_doc.xml', size: 2200 },
                { name: 'infotable.xml', size: 84000 },
              ],
            },
          }),
        } as any;
      }
      if (u.includes('1040273/000104027326000004/infotable.xml')) {
        return {
          ok: true,
          status: 200,
          text: async () => `
            <informationTable>
              <infoTable>
                <nameOfIssuer>META PLATFORMS INC</nameOfIssuer>
                <cusip>30303M102</cusip>
                <value>474992900</value>
                <shrsOrPrnAmt><sshPrnamt>655000</sshPrnamt></shrsOrPrnAmt>
              </infoTable>
              <infoTable>
                <nameOfIssuer>AMAZON COM INC</nameOfIssuer>
                <cusip>023135106</cusip>
                <value>390000000</value>
                <shrsOrPrnAmt><sshPrnamt>2100000</sshPrnamt></shrsOrPrnAmt>
              </infoTable>
            </informationTable>`,
        } as any;
      }

      // Point72 Asset Management, L.P. (0001603466) — namespaced XML + options filtered out
      if (u.includes('CIK0001603466.json')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            filings: {
              recent: {
                form: ['13G', '13F-HR'],
                accessionNumber: ['0000919574-26-009001', '0000919574-26-008126'],
                filingDate: ['2026-12-10', '2026-11-16'],
                reportDate: ['2026-12-01', '2026-09-30'],
                primaryDocument: ['sc13g.htm', 'xslForm13F_X02/primary_doc.xml'],
              },
            },
          }),
        } as any;
      }
      if (u.includes('1603466/000091957426008126/index.json')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            directory: {
              item: [
                { name: 'primary_doc.xml', size: 3100 },
                { name: 'infotable.xml', size: 4200000 },
              ],
            },
          }),
        } as any;
      }
      if (u.includes('1603466/000091957426008126/infotable.xml')) {
        return {
          ok: true,
          status: 200,
          text: async () => `
            <ns1:informationTable xmlns:ns1="http://www.sec.gov/edgar/document/thirteenf/informationtable">
              <ns1:infoTable xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
                <ns1:nameOfIssuer>AMAZON COM INC</ns1:nameOfIssuer>
                <ns1:cusip>023135106</ns1:cusip>
                <ns1:value>1087444824</ns1:value>
                <ns1:shrsOrPrnAmt><ns1:sshPrnamt>4400000</ns1:sshPrnamt></ns1:shrsOrPrnAmt>
              </ns1:infoTable>
              <ns1:infoTable>
                <ns1:nameOfIssuer>SPDR S&amp;P 500 PUT</ns1:nameOfIssuer>
                <ns1:cusip>78462F103</ns1:cusip>
                <ns1:value>999999999</ns1:value>
                <ns1:shrsOrPrnAmt><ns1:sshPrnamt>1000000</ns1:sshPrnamt></ns1:shrsOrPrnAmt>
                <ns1:putCall>Put</ns1:putCall>
              </ns1:infoTable>
            </ns1:informationTable>`,
        } as any;
      }

      // Berkshire Hathaway Inc. (0001067983) — numeric XML filename 60471.xml (not named infotable)
      if (u.includes('CIK0001067983.json')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            filings: {
              recent: {
                form: ['8-K', '13F-HR'],
                accessionNumber: ['0001193125-26-490001', '0001193125-26-463399'],
                filingDate: ['2026-12-15', '2026-11-16'],
                reportDate: ['2026-12-14', '2026-09-30'],
                primaryDocument: ['d8k.htm', 'xslForm13F_X02/primary_doc.xml'],
              },
            },
          }),
        } as any;
      }
      if (u.includes('1067983/000119312526463399/index.json')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            directory: {
              item: [
                { name: 'primary_doc.xml', size: 4200 },
                { name: 'FilingSummary.xml', size: 9100 },
                { name: '60471.xml', size: 128000 },
              ],
            },
          }),
        } as any;
      }
      if (u.includes('1067983/000119312526463399/60471.xml')) {
        return {
          ok: true,
          status: 200,
          text: async () => `
            <informationTable>
              <infoTable>
                <nameOfIssuer>APPLE INC</nameOfIssuer>
                <cusip>037833100</cusip>
                <value>75901188420</value>
                <shrsOrPrnAmt><sshPrnamt>227900000</sshPrnamt></shrsOrPrnAmt>
              </infoTable>
            </informationTable>`,
        } as any;
      }

      return { ok: false, status: 404, headers: new Headers() } as any;
    });

    const [tp, p72, brk] = await Promise.all([
      getHoldings('0001040273', 'thirdpoint'),
      getHoldings('0001603466', 'point72'),
      getHoldings('0001067983', 'berkshire'),
    ]);

    for (const [label, res, expectedTopCusip] of [
      ['Third Point', tp, '30303M102'],
      ['Point72', p72, '023135106'],
      ['Berkshire', brk, '037833100'],
    ] as const) {
      expect(res.ok, `${label} ok`).toBe(true);
      expect(res.holdingsFiledOn).toBe('2026-11-16');
      expect(res.holdingsAsOf).toBe('2026-09-30');
      expect(res.topHoldings.length).toBeGreaterThan(0);
      expect(res.topHoldings[0].cusip).toBe(expectedTopCusip);
    }

    expect(brk.holdingsSourceUrl).toContain('60471.xml');
    expect(p72.topHoldings.find((h: any) => h.cusip === '78462F103')).toBeUndefined();
    expect(seenUserAgents.length).toBeGreaterThan(0);
    for (const ua of seenUserAgents) {
      expect(ua).toBe(SEC_USER_AGENT);
    }
  });

  it('2. Bounded retry respects maxAttempts, honors Retry-After, applies exponential backoff with jitter, paces globally under SEC fair-access limits, and never retries non-transient 403/404', async () => {
    let virtualNow = 1_800_000_000_000;
    const sleepCalls: number[] = [];
    const fetchTimestamps: number[] = [];

    configureSecFetchForTest({
      ...PROD_SEC_FETCH_CONFIG,
      now: () => virtualNow,
      sleep: async (ms: number) => {
        sleepCalls.push(ms);
        virtualNow += ms;
      },
      random: () => 0.5, // deterministic jitter
    });

    // (a) Transient 429 with Retry-After: 3, then 503, then 200 on attempt 3
    let attempt = 0;
    global.fetch = vi.fn().mockImplementation(async () => {
      attempt++;
      fetchTimestamps.push(virtualNow);
      if (attempt === 1) {
        return { ok: false, status: 429, headers: new Headers({ 'Retry-After': '3' }) } as any;
      }
      if (attempt === 2) {
        return { ok: false, status: 503, headers: new Headers() } as any;
      }
      return { ok: true, status: 200, headers: new Headers(), json: async () => ({ ok: true }) } as any;
    });

    const res = await secFetchWithRetry('https://data.sec.gov/submissions/CIK0001040273.json', {
      stage: 'submissions',
    });
    expect(res.ok).toBe(true);
    expect(attempt).toBe(3);
    // Retry-After: 3 => >= 3000ms pause honored
    expect(sleepCalls.some((ms) => ms >= 3000)).toBe(true);
    // Second retry exponential backoff with 0.5 jitter on 600*2 = 1200 => 1200 + round(1200*0.35*0.5) = 1410ms
    expect(sleepCalls).toContain(1410);

    // (b) Bounded maxAttempts: persistent 429 stops strictly at 3 attempts (no retry storm)
    let stormCount = 0;
    global.fetch = vi.fn().mockImplementation(async () => {
      stormCount++;
      return { ok: false, status: 429, headers: new Headers({ 'Retry-After': '1' }) } as any;
    });
    await expect(
      secFetchWithRetry('https://data.sec.gov/submissions/CIK0001603466.json', { stage: 'submissions' })
    ).rejects.toThrow('submissions_http_429');
    expect(stormCount).toBe(3);

    // (c) Non-transient 403 fails immediately after 1 attempt (never retried)
    let forbiddenCount = 0;
    global.fetch = vi.fn().mockImplementation(async () => {
      forbiddenCount++;
      return { ok: false, status: 403, headers: new Headers() } as any;
    });
    await expect(
      secFetchWithRetry('https://data.sec.gov/submissions/CIK0001067983.json', { stage: 'submissions' })
    ).rejects.toThrow('submissions_http_403');
    expect(forbiddenCount).toBe(1);

    // (d) Global SEC pacing spaces concurrent requests by at least minIntervalMs (220ms)
    configureSecFetchForTest({
      ...PROD_SEC_FETCH_CONFIG,
      now: () => virtualNow,
      sleep: async (ms: number) => {
        // Yield macrotask tick like real setTimeout so prior worker's fetch starts before virtual clock advances
        await new Promise((r) => setImmediate(r));
        virtualNow += ms;
      },
      random: () => 0,
    });
    const concurrentStarts: number[] = [];
    global.fetch = vi.fn().mockImplementation(async () => {
      concurrentStarts.push(virtualNow);
      return { ok: true, status: 200, headers: new Headers(), json: async () => ({ ok: true }) } as any;
    });

    await runWithLimit([1, 2, 3, 4, 5], 3, async (idx) =>
      secFetchWithRetry(`https://data.sec.gov/submissions/CIK000000000${idx}.json`, {
        stage: 'submissions',
      })
    );
    expect(concurrentStarts).toHaveLength(5);
    for (let i = 1; i < concurrentStarts.length; i++) {
      expect(concurrentStarts[i] - concurrentStarts[i - 1]).toBeGreaterThanOrEqual(
        PROD_SEC_FETCH_CONFIG.minIntervalMs
      );
    }
  });

  it('3. Failed refresh keeps last valid holdings/filingDate/period/accession/sourceUrl, marks stale with nextRetryAt, skips during cooldown, and recovers after cooldown', async () => {
    let virtualNow = Date.parse('2027-01-02T19:00:00.000Z');
    const priorRefreshIso = '2027-01-02T18:00:00.000Z';
    seed13FundPersistedDataset(tempDir, undefined, priorRefreshIso);

    SecIntelService.configureForTest({
      now: () => virtualNow,
      retryCooldownMs: 5 * 60 * 1000,
    });

    const failingCiks = new Set(['0001040273', '0001603466', '0001067983']);
    const fetchCallsByCik: Record<string, number> = {};

    const mockSec = (failTargetCiks: boolean) => {
      global.fetch = vi.fn().mockImplementation(async (url: any) => {
        const u = String(url);
        if (u.includes('company_tickers.json')) {
          return { ok: true, status: 200, json: async () => ({}) } as any;
        }
        const cikMatch = u.match(/CIK(\d{10})\.json/);
        if (cikMatch) {
          const cik = cikMatch[1];
          fetchCallsByCik[cik] = (fetchCallsByCik[cik] || 0) + 1;
          if (failTargetCiks && failingCiks.has(cik)) {
            if (cik === '0001040273') {
              return { ok: false, status: 429, headers: new Headers({ 'Retry-After': '0' }) } as any;
            }
            if (cik === '0001603466') {
              const err: any = new Error('timeout');
              err.name = 'TimeoutError';
              throw err;
            }
            return { ok: false, status: 503, headers: new Headers() } as any;
          }
          return {
            ok: true,
            status: 200,
            json: async () => ({
              filings: {
                recent: {
                  form: ['13F-HR'],
                  accessionNumber: [`${cik}-26-000004`],
                  filingDate: ['2026-11-16'],
                  reportDate: ['2026-09-30'],
                  primaryDocument: ['primary_doc.xml'],
                },
              },
            }),
          } as any;
        }
        if (u.includes('index.json')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({ directory: { item: [{ name: 'infotable.xml', size: 1024 }] } }),
          } as any;
        }
        if (u.includes('infotable.xml')) {
          return {
            ok: true,
            status: 200,
            text: async () => `
              <informationTable>
                <infoTable>
                  <nameOfIssuer>AMAZON COM INC</nameOfIssuer>
                  <cusip>023135106</cusip>
                  <value>500000000</value>
                  <sshPrnamt>1000000</sshPrnamt>
                </infoTable>
              </informationTable>`,
          } as any;
        }
        return { ok: false, status: 404, headers: new Headers() } as any;
      });
    };

    // Trigger live refresh where Third Point (429), Point72 (timeout), Berkshire (503) fail transiently
    mockSec(true);
    const degraded = await SecIntelService.fetchLiveSecData(true);

    // Must report partial — NEVER full success!
    expect(degraded.status).toBe('partial');
    expect(degraded.partial).toBe(true);
    expect(degraded.stale).toBe(true);
    expect(degraded.parsedFunds).toBe(13); // All 13 preserved valid holdings!
    expect(degraded.freshFunds).toBe(10);
    expect(degraded.totalFundsTracked).toBe(13);
    expect(degraded.unavailableFunds).toHaveLength(3);
    expect(degraded.macroSummary).toContain('Partial coverage');
    expect(degraded.macroSummary).toContain('Third Point LLC');
    expect(degraded.macroSummary).toContain('0001040273');
    expect(degraded.macroSummary).toContain('Point72 Asset Management, L.P.');
    expect(degraded.macroSummary).toContain('0001603466');
    expect(degraded.macroSummary).toContain('Berkshire Hathaway Inc.');
    expect(degraded.macroSummary).toContain('0001067983');

    const todayStr = new Date(virtualNow).toISOString().split('T')[0];

    const tp = degraded.funds.find((f) => f.id === 'thirdpoint')!;
    const p72 = degraded.funds.find((f) => f.id === 'point72')!;
    const brk = degraded.funds.find((f) => f.id === 'berkshire')!;

    for (const [fund, expectedCategory, expectedCusip] of [
      [tp, 'rate_limited_429', '30303M102'],
      [p72, 'timeout', '023135106'],
      [brk, 'upstream_5xx', '037833100'],
    ] as const) {
      // Valid holdings & metadata preserved — NEVER overwritten with empty or today!
      expect(fund.topHoldings.length).toBeGreaterThan(0);
      expect(fund.topHoldings[0].cusip).toBe(expectedCusip);
      expect(fund.filingDate).toBe('2026-11-16');
      expect(fund.filingDate).not.toBe(todayStr);
      expect(fund.holdingsAsOf).toBe('2026-09-30');
      expect(fund.holdingsAccession).toBeTruthy();
      expect(fund.holdingsSourceUrl).toBeTruthy();
      // Stale tracking metadata populated
      expect(fund.stale).toBe(true);
      expect(fund.lastSuccessfulRefreshAt).toBe(priorRefreshIso);
      expect(fund.lastAttemptAt).toBeTruthy();
      expect(fund.failureReasonCategory).toBe(expectedCategory);
      expect(fund.nextRetryAt).toBe('2027-01-02T19:05:00.000Z');
    }

    // Before cooldown expires (+2 min) with cache expired: skipped due to nextRetryAt cooldown
    SecIntelService.clearCache();
    const prevTpCalls = fetchCallsByCik['0001040273'];
    virtualNow += 2 * 60 * 1000;
    const duringCooldown = await SecIntelService.fetchLiveSecData(false);
    expect(duringCooldown.status).toBe('partial');
    expect(fetchCallsByCik['0001040273']).toBe(prevTpCalls); // Not hammered during cooldown

    // After cooldown expires (+6 min) and SEC recovers: retries cleanly and restores 13/13 success
    SecIntelService.clearCache();
    virtualNow += 6 * 60 * 1000;
    mockSec(false);
    const recovered = await SecIntelService.fetchLiveSecData(false);
    expect(recovered.status).toBe('success');
    expect(recovered.partial).toBe(false);
    expect(recovered.stale).toBe(false);
    expect(recovered.parsedFunds).toBe(13);
    expect(recovered.unavailableFunds).toHaveLength(0);
    expect(recovered.macroSummary).toContain('13 of 13 funds');
    expect(recovered.macroSummary).toContain('2026-09-30');
  });

  it('4. Missing filing date & period return null (NEVER today), and partial coverage lists unavailable funds by name and CIK before buyers pay in 402, free sample, and /api/13f/filings preview (payment settings unchanged)', async () => {
    const todayStr = new Date().toISOString().split('T')[0];

    // Seed partial dataset where Third Point, Point72, Berkshire have NO holdings and NO filing dates
    seed13FundPersistedDataset(tempDir, {
      thirdpoint: {
        filing_date: null,
        filingDate: null,
        holdingsFiledOn: null,
        holdingsAsOf: null,
        quarter: null,
        holdingsAccession: null,
        holdingsSourceUrl: null,
        holdings_status: 'metadata_only',
        topHoldings: [],
        stale: true,
        lastSuccessfulRefreshAt: null,
        failureReasonCategory: 'rate_limited_429',
        holdingsError: 'submissions_http_429',
        nextRetryAt: new Date(Date.now() + 300_000).toISOString(),
      },
      point72: {
        filing_date: null,
        filingDate: null,
        holdingsFiledOn: null,
        holdingsAsOf: null,
        quarter: null,
        holdingsAccession: null,
        holdingsSourceUrl: null,
        holdings_status: 'metadata_only',
        topHoldings: [],
        stale: true,
        lastSuccessfulRefreshAt: null,
        failureReasonCategory: 'timeout',
        holdingsError: 'timeout',
        nextRetryAt: new Date(Date.now() + 300_000).toISOString(),
      },
      berkshire: {
        filing_date: null,
        filingDate: null,
        holdingsFiledOn: null,
        holdingsAsOf: null,
        quarter: null,
        holdingsAccession: null,
        holdingsSourceUrl: null,
        holdings_status: 'metadata_only',
        topHoldings: [],
        stale: true,
        lastSuccessfulRefreshAt: null,
        failureReasonCategory: 'upstream_5xx',
        holdingsError: 'infotable_http_503',
        nextRetryAt: new Date(Date.now() + 300_000).toISOString(),
      },
    });

    // Warm in-memory cache from persisted partial file so routes don't trigger live network calls
    const persistedPartial = SecIntelService.loadPersistedData()!;
    vi.spyOn(SecIntelService, 'fetchLiveSecData').mockResolvedValue(persistedPartial);

    // (a) Preview: GET /api/13f/filings
    const previewRes = await request(app).get('/api/13f/filings').expect(200);
    expect(previewRes.body.status).toBe('partial');
    expect(previewRes.body.partial).toBe(true);
    expect(previewRes.body.parsedFunds).toBe(10);
    expect(previewRes.body.totalFundsTracked).toBe(13);
    expect(previewRes.body.unavailableFunds).toHaveLength(3);
    expect(previewRes.body.macroSummary).toContain('Partial coverage');

    for (const [id, name, cik] of [
      ['thirdpoint', 'Third Point LLC', '0001040273'],
      ['point72', 'Point72 Asset Management, L.P.', '0001603466'],
      ['berkshire', 'Berkshire Hathaway Inc.', '0001067983'],
    ] as const) {
      const f = previewRes.body.funds.find((x: any) => x.id === id);
      expect(f.filingDate).toBeNull();
      expect(f.filingDate).not.toBe(todayStr);
      expect(f.holdingsAsOf).toBeNull();
      expect(f.quarter).toBeNull();
      expect(f.topHoldings).toHaveLength(0);

      const u = previewRes.body.unavailableFunds.find((x: any) => x.cik === cik);
      expect(u).toBeDefined();
      expect(u.fundName).toBe(name);
      expect(u.lastValidFilingDate).toBeNull();
      expect(u.stale).toBe(true);
    }

    // (b) Free sample: GET /api/v1/data/sec/sample (0 network fetches!)
    const fetchSpy = vi.spyOn(global, 'fetch');
    const sampleRes = await request(app).get('/api/v1/data/sec/sample').expect(200);
    expect(fetchSpy).toHaveBeenCalledTimes(0);
    expect(sampleRes.body.sample).toBe(true);
    expect(sampleRes.body.dataCoverage.status).toBe('partial');
    expect(sampleRes.body.dataCoverage.parsedFunds).toBe(10);
    expect(sampleRes.body.dataCoverage.totalFundsTracked).toBe(13);
    expect(sampleRes.body.dataCoverage.unavailableFunds.map((u: any) => u.cik)).toEqual(
      expect.arrayContaining(['0001040273', '0001603466', '0001067983'])
    );

    // (c) Unpaid 402: GET /api/v1/data/sec — payment settings UNCHANGED + unavailableFunds disclosed BEFORE paying!
    const unpaid402 = await request(app).get('/api/v1/data/sec').expect(402);
    expect(unpaid402.headers['payment-required']).toBeDefined();
    const decoded402 = JSON.parse(
      Buffer.from(unpaid402.headers['payment-required'], 'base64').toString('utf8')
    );
    // Payment settings strictly unchanged
    expect(decoded402.accepts[0].amount).toBe('100000');
    expect(decoded402.accepts[0].network).toBe('eip155:8453');
    expect(decoded402.accepts[0].asset).toBe('0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913');
    expect(decoded402.accepts[0].payTo).toBe('0x6A6f526d8686D0c9edEfc65252e720bFa5eA5708');
    expect(unpaid402.body.paymentDetails.priceDisplay).toBe('$0.10');
    expect(unpaid402.body.paymentDetails.asset).toBe('USDC');

    // Unavailable funds disclosed by name and CIK BEFORE payment in BOTH 402 body AND Bazaar discovery
    expect(unpaid402.body.dataCoverage.status).toBe('partial');
    expect(unpaid402.body.dataCoverage.parsedFunds).toBe(10);
    expect(unpaid402.body.dataCoverage.totalFundsTracked).toBe(13);
    expect(unpaid402.body.dataCoverage.unavailableFunds).toHaveLength(3);
    expect(unpaid402.body.dataCoverage.unavailableFunds.map((u: any) => u.fundName)).toEqual(
      expect.arrayContaining([
        'Third Point LLC',
        'Point72 Asset Management, L.P.',
        'Berkshire Hathaway Inc.',
      ])
    );
    expect(unpaid402.body.dataCoverage.unavailableFunds.map((u: any) => u.cik)).toEqual(
      expect.arrayContaining(['0001040273', '0001603466', '0001067983'])
    );
    const bazaarExample = decoded402.extensions?.bazaar?.info?.output?.example;
    expect(bazaarExample?.status).toBe('partial');
    expect(bazaarExample?.unavailableFunds).toHaveLength(3);

    // (d) When all 13 of 13 are current, all three surfaces report 13 of 13 parsed with periods covered
    seed13FundPersistedDataset(tempDir);
    const persistedHealthy = SecIntelService.loadPersistedData()!;
    vi.spyOn(SecIntelService, 'fetchLiveSecData').mockResolvedValue(persistedHealthy);

    const healthyPreview = await request(app).get('/api/13f/filings').expect(200);
    expect(healthyPreview.body.status).toBe('success');
    expect(healthyPreview.body.parsedFunds).toBe(13);
    expect(healthyPreview.body.totalFundsTracked).toBe(13);
    expect(healthyPreview.body.unavailableFunds).toHaveLength(0);
    expect(healthyPreview.body.macroSummary).toContain('13 of 13 funds');
    expect(healthyPreview.body.macroSummary).toContain('2026-09-30');

    const healthySample = await request(app).get('/api/v1/data/sec/sample').expect(200);
    expect(healthySample.body.dataCoverage.status).toBe('success');
    expect(healthySample.body.dataCoverage.parsedFunds).toBe(13);
    expect(healthySample.body.dataCoverage.unavailableFunds).toHaveLength(0);
    expect(healthySample.body.dataCoverage.coverageNote).toContain('13 of 13 funds');

    const healthy402 = await request(app).get('/api/v1/data/sec').expect(402);
    expect(healthy402.body.dataCoverage.status).toBe('success');
    expect(healthy402.body.dataCoverage.parsedFunds).toBe(13);
    expect(healthy402.body.dataCoverage.unavailableFunds).toHaveLength(0);
    expect(healthy402.body.dataCoverage.coverageNote).toContain('13 of 13 funds');
  });
});
