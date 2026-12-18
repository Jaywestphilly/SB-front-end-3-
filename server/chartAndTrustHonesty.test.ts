// @vitest-environment node
import { describe, it, expect, vi, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { computeSessionQuoteMetrics, getNYDateStr } from './marketQuoteService.js';
import {
  getYahooChartParams,
  normalizeYahooChartResponse,
  VALID_CHART_RANGES,
} from './stockChartService.js';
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

    // Real header summary OHLC + 52W + Latest Session Vol label
    expect(payload!.summary.startDateEt).toBe('Nov 18, 2026');
    expect(payload!.summary.endDateEt).toBe('Dec 16, 2026');
    expect(payload!.summary.high52).toBe(153.13);
    expect(payload!.summary.low52).toBe(86.62);
    expect(payload!.summary.close).toBe(136.25);
    expect(payload!.summary.volume).toBe(48_200_000);
    expect(payload!.summary.volumeLabel).toBe('Latest Session Vol');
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

  it('7. All 9 chart ranges normalize cleanly with Latest Session Vol ONLY (never range total, never weekly/monthly sum, never 0)', () => {
    const baseTs1 = Math.floor(new Date('2026-11-02T21:00:00Z').getTime() / 1000);
    const baseTs2 = Math.floor(new Date('2026-12-15T21:00:00Z').getTime() / 1000);
    const baseTs3 = Math.floor(new Date('2026-12-16T21:00:00Z').getTime() / 1000);

    for (const range of VALID_CHART_RANGES) {
      const params = getYahooChartParams(range);
      expect(params.interval).toBeTruthy();
      expect(params.yahooRange).toBeTruthy();

      const payload = normalizeYahooChartResponse('NVDA', range, {
        chart: {
          result: [
            {
              meta: {
                symbol: 'NVDA',
                currency: 'USD',
                regularMarketPrice: 138.0,
                regularMarketTime: baseTs3,
                regularMarketPreviousClose: 135.0,
                regularMarketVolume: 44_500_000,
                fiftyTwoWeekHigh: 153.13,
                fiftyTwoWeekLow: 86.62,
              },
              timestamp: [baseTs1, baseTs2, baseTs3],
              indicators: {
                quote: [
                  {
                    open: [120.0, 134.0, 136.0],
                    high: [122.0, 135.5, 138.5],
                    low: [119.0, 133.5, 135.5],
                    close: [121.0, 135.0, 138.0],
                    // Weekly/monthly ranges have huge aggregated bar volumes; summary.volume must stay latest session (44.5M)
                    volume: [300_000_000, 420_000_000, 510_000_000],
                  },
                ],
              },
            },
          ],
        },
      });

      expect(payload).not.toBeNull();
      expect(payload!.range).toBe(range);
      expect(payload!.timezoneLabel).toBe('ET');
      expect(payload!.summary.volumeLabel).toBe('Latest Session Vol');
      // Must be strictly regularMarketVolume (44.5M), NEVER summed (1.23B) and NEVER weekly/monthly bar sum (510M)
      expect(payload!.summary.volume).toBe(44_500_000);
      expect(payload!.summary.open).toBe(120.0);
      expect(payload!.summary.close).toBe(138.0);
      expect(payload!.summary.startDateEt).toMatch(/2026/);
      expect(payload!.summary.endDateEt).toMatch(/2026/);
    }

    // Zero volume on a traded range or missing regularMarketVolume on 5Y/ALL must return null (Unavailable), NEVER 0 or weekly/monthly sum
    const zeroVolPayload = normalizeYahooChartResponse('NVDA', '1M', {
      chart: {
        result: [
          {
            meta: {
              symbol: 'NVDA',
              regularMarketPrice: 138.0,
              regularMarketTime: baseTs3,
              regularMarketVolume: 0,
            },
            timestamp: [baseTs1, baseTs2, baseTs3],
            indicators: {
              quote: [
                {
                  open: [120, 134, 136],
                  high: [122, 135, 138],
                  low: [119, 133, 135],
                  close: [121, 135, 138],
                  volume: [0, 0, 0],
                },
              ],
            },
          },
        ],
      },
    });
    expect(zeroVolPayload!.summary.volume).toBeNull();
    expect(zeroVolPayload!.points.every((p) => p.volume === null)).toBe(true);

    const monthlyNoMetaVol = normalizeYahooChartResponse('NVDA', 'ALL', {
      chart: {
        result: [
          {
            meta: {
              symbol: 'NVDA',
              regularMarketPrice: 138.0,
              regularMarketTime: baseTs3,
            },
            timestamp: [baseTs1, baseTs2, baseTs3],
            indicators: {
              quote: [
                {
                  open: [120, 134, 136],
                  high: [122, 135, 138],
                  low: [119, 133, 135],
                  close: [121, 135, 138],
                  volume: [900_000_000, 1_100_000_000, 850_000_000],
                },
              ],
            },
          },
        ],
      },
    });
    // On ALL (monthly interval), never pass a monthly aggregated bar total (850M) as Latest Session Vol
    expect(monthlyNoMetaVol!.summary.volume).toBeNull();
  });

  it('8. SB Score Parity: NVDA produces the EXACT same integer SB Score across Watchlist, Single Quote, Client StockTicker, and Verdict at the same price', () => {
    // Realistic 20-session daily NVDA Yahoo Finance chart payload
    const startMs = new Date('2026-11-18T21:00:00Z').getTime();
    const closes = [
      121.4, 122.8, 120.9, 123.5, 125.1, 124.4, 126.8, 127.9, 126.2, 128.5,
      129.8, 131.2, 130.4, 132.6, 133.1, 134.8, 133.9, 135.4, 136.0, 137.77,
    ];
    const volumes = [
      310_000_000, 295_000_000, 340_000_000, 325_000_000, 315_000_000,
      290_000_000, 330_000_000, 355_000_000, 305_000_000, 320_000_000,
      345_000_000, 360_000_000, 312_000_000, 338_000_000, 328_000_000,
      350_000_000, 318_000_000, 342_000_000, 335_000_000, 382_040_245,
    ];
    // Generate 20 distinct weekday ET dates
    const timestamps: number[] = [];
    let cursor = startMs;
    while (timestamps.length < closes.length) {
      const day = new Date(cursor).getUTCDay();
      if (day !== 0 && day !== 6) {
        timestamps.push(Math.floor(cursor / 1000));
      }
      cursor += 24 * 60 * 60 * 1000;
    }
    const latestTsSec = timestamps[timestamps.length - 1];

    const yahooPayload = {
      chart: {
        result: [
          {
            meta: {
              symbol: 'NVDA',
              shortName: 'NVIDIA Corporation',
              regularMarketPrice: 137.77,
              regularMarketTime: latestTsSec,
              regularMarketPreviousClose: 136.0,
              regularMarketVolume: 382_040_245,
              fiftyTwoWeekHigh: 153.13,
              fiftyTwoWeekLow: 86.62,
            },
            timestamp: timestamps,
            indicators: { quote: [{ close: closes, volume: volumes }] },
          },
        ],
      },
    };

    // Path 1: Watchlist feed parser + MarketDataService
    const watchlistItem = parseYahooWatchlistQuote('NVDA', yahooPayload);
    expect(watchlistItem).not.toBeNull();
    const watchlistQuant = computeQuantMetrics(watchlistItem!);
    const watchlistSignal = calculateStockBlocSignal(watchlistItem as any, watchlistQuant);

    // Path 2: Single-ticker quote parser (WITHOUT pre-computing quant manually)
    const singleMetrics = computeSessionQuoteMetrics({
      price: 137.77,
      priceTsSec: latestTsSec,
      timestamps,
      closes,
      volumes,
      metaPreviousClose: 136.0,
    });
    const singleDet = computeDeterministicSignal({
      symbol: 'NVDA',
      price: 137.77,
      change: singleMetrics.change,
      percent_change: singleMetrics.changePercent,
      high52: 153.13,
      low52: 86.62,
      volume: 382_040_245,
      avgVolume: singleMetrics.avgVolume,
      sparkline: singleMetrics.sparkline,
    });

    // Path 3: Client StockTicker shape (StockCard / Dossier / Header)
    const clientDet = computeDeterministicSignal({
      symbol: 'NVDA',
      name: 'NVIDIA Corporation',
      price: 137.77,
      change: watchlistItem!.change,
      changePercent: watchlistItem!.percent_change,
      high52: 153.13,
      low52: 86.62,
      volume: '382.0M',
      volumeNum: 382_040_245,
      avgVolumeNum: watchlistItem!.avgVolume,
      sparkline: watchlistItem!.sparkline,
      quantMetrics: watchlistQuant,
    });

    // Path 4: Verdict service shape (22-bar daily series + prior avgVolume)
    const verdictObj = {
      symbol: 'NVDA',
      name: 'NVIDIA Corporation',
      price: 137.77,
      change: singleMetrics.change ?? 0,
      percent_change: singleMetrics.changePercent ?? 0,
      volume: 382_040_245,
      avgVolume: singleMetrics.avgVolume,
      high52: 153.13,
      low52: 86.62,
      sparkline: closes.slice(-22),
    };
    const verdictQuant = computeQuantMetrics(verdictObj);
    const verdictSig = calculateStockBlocSignal(verdictObj as any, verdictQuant);

    // All four paths MUST produce the EXACT same integer SB Score (never 52 vs 67 drift)
    expect(watchlistSignal.signalScore).not.toBeNull();
    expect(singleDet.score).toBe(watchlistSignal.signalScore);
    expect(clientDet.score).toBe(watchlistSignal.signalScore);
    expect(verdictSig.signalScore).toBe(watchlistSignal.signalScore);
    // All 5 factors should be real and available (since 20 sessions provide RSI14, SMA20, Volatility, Volume ratio, 52W)
    expect(watchlistQuant.rsi14).not.toBeNull();
    expect(watchlistQuant.sma20).not.toBeNull();
    expect(watchlistQuant.sma50).toBeNull(); // Never fabricated from 20 sessions
    expect(watchlistQuant.sma200).toBeNull(); // Never fabricated from 20 sessions
    expect(watchlistQuant.volatility).not.toBeNull();
  });

  it('9. Market Intelligence & Macro hubs contain zero hardcoded macro, yield curve, spread, or net liquidity arrays', () => {
    const macroEconSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/features/intelligence/MacroEconomicsBriefing.tsx'),
      'utf-8'
    );
    const macroHubSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/features/research/MacroBriefingHub.tsx'),
      'utf-8'
    );
    const combined = `${macroEconSrc}\n${macroHubSrc}`;

    for (const forbidden of [
      'FED_LIQUIDITY_SERIES',
      'YIELD_CURVE_POINTS',
      'INTERMARKET_INDICATORS',
      '10Y', // allow label "10Y" in official descriptions? Wait — check specific fabricated values below!
    ]) {
      if (forbidden === '10Y') continue;
      expect(combined).not.toContain(forbidden);
    }

    for (const fabricatedValue of [
      '4.05',
      '3.98%',
      '$6.08 Trillion',
      '5.25% - 5.50%',
      '102.45',
      '318 bps',
      '74.2%',
      '104.2 TRILLION',
      '$78.40',
      '103.85',
      '4.18%',
      '+$120B',
      '+7 bps',
    ]) {
      expect(combined).not.toContain(fabricatedValue);
    }
  });
});
