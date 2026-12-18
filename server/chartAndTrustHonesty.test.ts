// @vitest-environment node
import { describe, it, expect, vi, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { computeSessionQuoteMetrics, getNYDateStr } from './marketQuoteService.js';
import { normalizeYahooChartResponse, VALID_CHART_RANGES } from './stockChartService.js';
import { buildUiDossierPayload } from './dossierService.js';
import { parseYahooWatchlistQuote, computeQuantMetrics, calculateStockBlocSignal } from '../src/services/marketDataService.js';
import { computeDeterministicSignal } from '../src/utils/signalCalculator.js';

describe('Chart & Trust Layer Data Honesty (Server & Quant)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('1. MU and NVDA daily change uses actual previous trading session close and sparkline ends at latest quote session', () => {
    // Case A: MU intraday/latest session on Wed Dec 16, 2026 while Yahoo daily bars already include Wed Dec 16
    const muTimestamps = [
      Math.floor(new Date('2026-12-10T21:00:00Z').getTime() / 1000), // Thu Dec 10 ET
      Math.floor(new Date('2026-12-11T21:00:00Z').getTime() / 1000), // Fri Dec 11 ET
      Math.floor(new Date('2026-12-14T21:00:00Z').getTime() / 1000), // Mon Dec 14 ET
      Math.floor(new Date('2026-12-15T21:00:00Z').getTime() / 1000), // Tue Dec 15 ET (prior trading session close = 100.00)
      Math.floor(new Date('2026-12-16T20:30:00Z').getTime() / 1000), // Wed Dec 16 ET (current session = 104.50)
    ];
    const muCloses = [95.0, 97.5, 98.2, 100.0, 104.5];
    const muVolumes = [21_000_000, 19_000_000, 22_000_000, 24_000_000, 18_500_000];
    const muPriceTsSec = Math.floor(new Date('2026-12-16T21:00:00Z').getTime() / 1000);

    const muMetrics = computeSessionQuoteMetrics({
      price: 105.0, // slightly newer tick than last bar close
      priceTsSec: muPriceTsSec,
      timestamps: muTimestamps,
      closes: muCloses,
      volumes: muVolumes,
      metaPreviousClose: 95.0, // stale 5D chartPreviousClose — must NOT be used!
    });
    expect(muMetrics.previousClose).toBe(100.0);
    expect(muMetrics.previousCloseDate).toBe('2026-12-15');
    expect(muMetrics.change).toBe(5.0);
    expect(muMetrics.changePercent).toBe(5.0);
    // Sparkline must end at the latest quote session price (105.00)
    expect(muMetrics.sparkline[muMetrics.sparkline.length - 1]).toBe(105.0);
    // Real avgVolume from >= 2 prior daily sessions (mean of [21M, 19M, 22M, 24M] = 21.5M), NOT today's single-day volume
    expect(muMetrics.avgVolume).toBe(21_500_000);
    expect(muMetrics.avgVolume).not.toBe(18_500_000);

    // Case B: NVDA where Yahoo daily bars end at prior trading session (Tue Dec 15) and latest quote is Wed Dec 16
    const nvdaTimestamps = [
      Math.floor(new Date('2026-12-11T21:00:00Z').getTime() / 1000),
      Math.floor(new Date('2026-12-14T21:00:00Z').getTime() / 1000),
      Math.floor(new Date('2026-12-15T21:00:00Z').getTime() / 1000), // Tue Dec 15 ET close = 130.00
    ];
    const nvdaCloses = [125.0, 128.0, 130.0];
    const nvdaVolumes = [40_000_000, 44_000_000, 42_000_000];
    const nvdaPriceTsSec = Math.floor(new Date('2026-12-16T18:00:00Z').getTime() / 1000);

    const nvdaMetrics = computeSessionQuoteMetrics({
      price: 133.9, // Wed Dec 16 live tick (+3.90 / +3.00% vs Tue Dec 15 close 130.00)
      priceTsSec: nvdaPriceTsSec,
      timestamps: nvdaTimestamps,
      closes: nvdaCloses,
      volumes: nvdaVolumes,
      metaPreviousClose: 125.0,
    });
    expect(nvdaMetrics.previousClose).toBe(130.0);
    expect(nvdaMetrics.previousCloseDate).toBe('2026-12-15');
    expect(nvdaMetrics.change).toBe(3.9);
    expect(nvdaMetrics.changePercent).toBe(3.0);
    // Sparkline must append the latest quote session (133.90)
    expect(nvdaMetrics.sparkline[nvdaMetrics.sparkline.length - 1]).toBe(133.9);
    expect(nvdaMetrics.avgVolume).toBe(42_000_000);

    // Also verify parseYahooWatchlistQuote in marketDataService produces the exact same truth for MU & NVDA
    const muWatchlist = parseYahooWatchlistQuote('MU', {
      chart: {
        result: [
          {
            meta: {
              regularMarketPrice: 105.0,
              regularMarketTime: muPriceTsSec,
              chartPreviousClose: 95.0,
              regularMarketVolume: 26_000_000,
              fiftyTwoWeekHigh: 120,
              fiftyTwoWeekLow: 70,
            },
            timestamp: muTimestamps,
            indicators: { quote: [{ close: muCloses, volume: muVolumes }] },
          },
        ],
      },
    });
    expect(muWatchlist?.previousClose).toBe(100.0);
    expect(muWatchlist?.change).toBe(5.0);
    expect(muWatchlist?.percent_change).toBe(5.0);
    expect(muWatchlist?.sparkline?.[muWatchlist.sparkline.length - 1]).toBe(105.0);
    expect(muWatchlist?.avgVolume).toBe(21_500_000);

    const nvdaWatchlist = parseYahooWatchlistQuote('NVDA', {
      chart: {
        result: [
          {
            meta: {
              regularMarketPrice: 133.9,
              regularMarketTime: nvdaPriceTsSec,
              chartPreviousClose: 125.0,
              regularMarketVolume: 31_000_000,
              fiftyTwoWeekHigh: 153.13,
              fiftyTwoWeekLow: 86.62,
            },
            timestamp: nvdaTimestamps,
            indicators: { quote: [{ close: nvdaCloses, volume: nvdaVolumes }] },
          },
        ],
      },
    });
    expect(nvdaWatchlist?.previousClose).toBe(130.0);
    expect(nvdaWatchlist?.change).toBe(3.9);
    expect(nvdaWatchlist?.percent_change).toBe(3.0);
    expect(nvdaWatchlist?.sparkline?.[nvdaWatchlist.sparkline.length - 1]).toBe(133.9);
    expect(nvdaWatchlist?.avgVolume).toBe(42_000_000);
  });

  it('2. 1M chart includes latest trading session, formats ET month/day/year labels, supports all 9 ranges, and never fabricates placeholder volume 15000', () => {
    expect([...VALID_CHART_RANGES]).toEqual(['1D', '1W', '1M', '3M', '6M', 'YTD', '1Y', '5Y', 'ALL']);

    const yahoo1MData = {
      chart: {
        result: [
          {
            meta: {
              symbol: 'NVDA',
              currency: 'USD',
              regularMarketPrice: 136.25,
              regularMarketTime: Math.floor(new Date('2026-12-16T21:00:00Z').getTime() / 1000),
              regularMarketDayHigh: 137.1,
              regularMarketDayLow: 133.5,
              regularMarketOpen: 134.0,
              regularMarketVolume: 48_200_000,
              fiftyTwoWeekHigh: 153.13,
              fiftyTwoWeekLow: 86.62,
            },
            timestamp: [
              Math.floor(new Date('2026-11-18T21:00:00Z').getTime() / 1000),
              Math.floor(new Date('2026-12-01T21:00:00Z').getTime() / 1000),
              Math.floor(new Date('2026-12-15T21:00:00Z').getTime() / 1000), // Lagging bar — Dec 16 missing from daily bars
            ],
            indicators: {
              quote: [
                {
                  open: [118.0, 124.0, 130.0],
                  high: [120.5, 126.2, 132.4],
                  low: [117.2, 123.1, 129.0],
                  close: [119.4, 125.8, 131.5],
                  volume: [null, undefined, 41_000_000], // missing volumes must stay null, NEVER 15000
                },
              ],
            },
          },
        ],
      },
    };

    const payload = normalizeYahooChartResponse('NVDA', '1M', yahoo1MData);
    expect(payload).not.toBeNull();
    expect(payload!.timezone).toBe('America/New_York');
    expect(payload!.timezoneLabel).toBe('ET');

    // Must include the latest Dec 16, 2026 trading session appended from regularMarketTime
    const lastPt = payload!.points[payload!.points.length - 1];
    expect(getNYDateStr(Math.floor(lastPt.timestamp / 1000))).toBe('2026-12-16');
    expect(lastPt.price).toBe(136.25);
    expect(lastPt.fullDateEt).toBe('Dec 16, 2026');

    // No placeholder volume 15000 anywhere; missing volume must be null
    expect(payload!.points[0].volume).toBeNull();
    expect(payload!.points[1].volume).toBeNull();
    for (const pt of payload!.points) {
      expect(pt.volume).not.toBe(15000);
    }

    // Real header summary OHLC + 52W
    expect(payload!.summary.startDateEt).toBe('Nov 18, 2026');
    expect(payload!.summary.endDateEt).toBe('Dec 16, 2026');
    expect(payload!.summary.high52).toBe(153.13);
    expect(payload!.summary.low52).toBe(86.62);
    expect(payload!.summary.close).toBe(136.25);
  });

  it('3. avgVolume is null (never equals volume) when fewer than 2 prior sessions exist, and quant volume ratio is null (never 1.0)', () => {
    const tsSec = Math.floor(new Date('2026-12-16T21:00:00Z').getTime() / 1000);
    const singleSessionMetrics = computeSessionQuoteMetrics({
      price: 50.0,
      priceTsSec: tsSec,
      timestamps: [tsSec],
      closes: [50.0],
      volumes: [5_000_000],
    });
    expect(singleSessionMetrics.avgVolume).toBeNull();

    const quant = computeQuantMetrics({
      price: 50.0,
      volume: 5_000_000,
      avgVolume: null,
      sparkline: [48, 49, 50],
    });
    expect(quant.volumeVsAvg20Ratio).toBeNull();
    expect(quant.rsi14).toBeNull(); // < 15 points -> never defaults to 50 or 54
  });

  it('4. No-data / pending ticker gets NO SB Score and NO Bullish label (returns null score and UNAVAILABLE)', () => {
    const emptyTicker = {
      symbol: 'ZZZZFAKE',
      name: 'Unknown Corp',
      price: 0,
      change: 0,
      percent_change: 0,
      changePercent: 0,
      quotePending: true,
      sparkline: [],
    };

    const det = computeDeterministicSignal(emptyTicker);
    expect(det.score).toBeNull();
    expect(det.unavailable).toBe(true);
    expect(det.label).toBe('UNAVAILABLE');
    expect(det.label).not.toMatch(/BULLISH/i);

    const quant = computeQuantMetrics(emptyTicker);
    const sig = calculateStockBlocSignal(emptyTicker, quant);
    expect(sig.signalScore).toBeNull();
    expect(sig.unavailable).toBe(true);
    expect(sig.signalLabel).toBe('Unavailable');
    expect(sig.signalLabel).not.toMatch(/Bullish/i);
  });

  it('5. Unknown ticker dossier returns status: unavailable / ticker_not_found (never ok)', async () => {
    // Mock network fetches so the unknown ticker cleanly resolves to no quote, no SEC CIK, no filings
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      return new Response(JSON.stringify({}), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const payload = await buildUiDossierPayload({
      ticker: 'ZZZZNOTREAL',
      getSecFeed: async () => ({ funds: [] }),
    });

    expect(payload.status).toBe('unavailable');
    expect(payload.error).toBe('ticker_not_found');
    expect(payload.ticker).toBe('ZZZZNOTREAL');
  });

  it('6. Server chart & dossier endpoints have zero placeholder volume 15000, zero 7-point fallback, and return 404 on unavailable dossier', () => {
    const serverSrc = fs.readFileSync(path.resolve(process.cwd(), 'server.impl.ts'), 'utf-8');
    // Chart handler must NOT contain placeholder volume 15000 or Point ${i + 1} synthetic fallback
    expect(serverSrc).not.toContain('volume: 15000');
    expect(serverSrc).not.toContain('Point ${i + 1}');
    // Dossier route returns 404 when status === 'unavailable'
    expect(serverSrc).toMatch(/payload\.status\s*===\s*['"]unavailable['"]/);
    expect(serverSrc).toMatch(/res\.status\(404\)\.json\(payload\)/);
  });
});
