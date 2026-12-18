// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import { DossierPriceChart } from './StockDetailModal/DossierPriceChart';
import { StockDetailModal } from './StockDetailModal';
import { BloombergTerminalModal } from './BloombergTerminalModal';
import { GlanceableStatsGrid } from './StockDetailModal/GlanceableStatsGrid';
import { DossierSbScoreBlock } from './StockDetailModal/DossierSbScoreBlock';
import { StockHeader } from './StockDetailModal/StockHeader';
import { MacroEconomicsBriefing } from '../features/intelligence/MacroEconomicsBriefing';
import { MacroBriefingHub } from '../features/research/MacroBriefingHub';
import { MarketIntelligenceHub } from '../features/intelligence/MarketIntelligenceHub';
import { EarningsCalendar } from '../features/intelligence/EarningsCalendar';
import { FinancialRankings } from '../features/intelligence/FinancialRankings';
import { IpoTracker } from '../features/intelligence/IpoTracker';
import { MaTracker } from '../features/intelligence/MaTracker';
import { RegulatoryCaptureTracker } from '../features/intelligence/RegulatoryCaptureTracker';
import { InterconnectionQueueRadar } from '../features/intelligence/InterconnectionQueueRadar';
import { ReportRepository } from '../features/intelligence/ReportRepository';
import { HedgeFund13F } from '../features/intelligence/HedgeFund13F';
import { WhaleConsensusMatrix } from '../features/intelligence/WhaleConsensusMatrix';
import { InvestopediaTab } from '../features/education/InvestopediaTab';
import { FINANCIAL_RANKINGS_DATA, EARNINGS_CALENDAR_DATA } from '../data/earnings_and_financials';
import { IPO_TRACKER_DATA, MA_TRACKER_DATA, REGULATORY_CAPTURE_DATA } from '../data/market_trackers';
import { HEDGE_FUND_PROFILES, FILINGS_13F_DATA } from '../data/hedge_funds';
import { computeDeterministicSignal } from '../utils/signalCalculator';
import type { StockTicker, PricePoint, ChartSummary } from '../types';

function makeStock(overrides: Partial<StockTicker> = {}): StockTicker {
  return {
    symbol: 'NVDA',
    name: 'NVIDIA Corporation',
    price: 136.25,
    change: 4.75,
    changePercent: 3.61,
    previousClose: 131.5,
    category: 'ai_infra',
    sparkline: [125.0, 128.4, 131.5, 136.25],
    lastUpdatedIso: '2026-12-16T21:00:00.000Z',
    high52: 153.13,
    low52: 86.62,
    marketCap: '$3.32T',
    volume: '48.2M',
    volumeNum: 48_200_000,
    avgVolumeNum: 42_000_000,
    volumeVsAvgRatio: 1.15,
    peRatio: '45.2x',
    dividendYield: '0.03%',
    rating: 'Buy',
    tags: ['AI', 'Semiconductors'],
    description: 'GPU and AI compute leader',
    isPinned: false,
    history: {},
    ...overrides,
  };
}

const SAMPLE_POINTS: PricePoint[] = [
  {
    time: 'Jan 10, 2024',
    timestamp: new Date('2024-01-10T21:00:00.000Z').getTime(),
    dateEt: '2024-01-10',
    fullDateEt: 'Jan 10, 2024',
    open: 53.0,
    high: 54.8,
    low: 52.5,
    close: 54.35,
    price: 54.35,
    volume: 38_000_000,
  },
  {
    time: 'Jun 15, 2025',
    timestamp: new Date('2025-06-15T20:00:00.000Z').getTime(),
    dateEt: '2025-06-15',
    fullDateEt: 'Jun 15, 2025',
    open: 112.0,
    high: 115.0,
    low: 110.8,
    close: 114.2,
    price: 114.2,
    volume: 41_500_000,
  },
  {
    time: 'Dec 16, 2026',
    timestamp: new Date('2026-12-16T21:00:00.000Z').getTime(),
    dateEt: '2026-12-16',
    fullDateEt: 'Dec 16, 2026',
    open: 134.0,
    high: 137.1,
    low: 133.5,
    close: 136.25,
    price: 136.25,
    volume: 48_200_000,
  },
];

const SAMPLE_SUMMARY: ChartSummary = {
  startDateEt: 'Jan 10, 2024',
  endDateEt: 'Dec 16, 2026',
  open: 53.0,
  high: 137.1,
  low: 52.5,
  close: 136.25,
  previousClose: 54.35,
  change: 81.9,
  changePercent: 150.69,
  volume: 48_200_000,
  high52: 153.13,
  low52: 86.62,
};

afterEach(() => {
  cleanup();
});

describe('Chart Detail, ET Year Labels, Log Scale, and Terminal Honesty', () => {
  it('1. DossierPriceChart renders all 9 ranges, ET timezone, month/day/year axis labels, header OHLCV + real 52W, log scale default on ALL, stale badge, and hover full date+year+price', () => {
    const setTimeframe = vi.fn();
    const setHoverIndex = vi.fn();

    const { rerender } = render(
      <DossierPriceChart
        stock={makeStock()}
        timeframe="ALL"
        setTimeframe={setTimeframe}
        points={SAMPLE_POINTS}
        hoverIndex={null}
        setHoverIndex={setHoverIndex}
        isQuotePending={false}
        chartLoading={false}
        chartMeta={{
          summary: SAMPLE_SUMMARY,
          timezoneLabel: 'ET',
          dataAsOf: '2026-12-16T21:00:00.000Z',
          isStale: true,
          unavailable: false,
        }}
      />
    );

    // All 9 required ranges
    for (const tf of ['1D', '1W', '1M', '3M', '6M', 'YTD', '1Y', '5Y', 'ALL']) {
      expect(screen.getByRole('tab', { name: tf })).toBeTruthy();
    }

    // Timezone explicitly ET + Stale label shown
    expect(screen.getByTestId('chart-timezone-badge').textContent).toContain('ET');
    expect(screen.getByTestId('chart-stale-badge').textContent).toMatch(/Stale/i);

    // Log scale active by default on ALL
    const scaleBtn = screen.getByTestId('chart-scale-toggle');
    expect(scaleBtn.textContent).toMatch(/Log/i);

    // X-axis labels include month, day, AND year
    const xTicks = screen.getAllByTestId('chart-x-tick').map((el) => el.textContent || '');
    expect(xTicks.some((t) => t.includes('Jan 10, 2024'))).toBe(true);
    expect(xTicks.some((t) => t.includes('Dec 16, 2026'))).toBe(true);

    // Header stats: start/end, open/high/low/close, change, volume, real 52W
    const headerStats = screen.getByTestId('chart-header-stats').textContent || '';
    expect(headerStats).toContain('Jan 10, 2024');
    expect(headerStats).toContain('Dec 16, 2026');
    expect(headerStats).toContain('$53.00');
    expect(headerStats).toContain('$137.10');
    expect(headerStats).toContain('$52.50');
    expect(headerStats).toContain('$136.25');
    expect(headerStats).toContain('48.20M');
    expect(headerStats).toContain('$86.62');
    expect(headerStats).toContain('$153.13');

    // Hover readout shows full date with year + exact price
    rerender(
      <DossierPriceChart
        stock={makeStock()}
        timeframe="ALL"
        setTimeframe={setTimeframe}
        points={SAMPLE_POINTS}
        hoverIndex={1}
        setHoverIndex={setHoverIndex}
        isQuotePending={false}
        chartLoading={false}
        chartMeta={{
          summary: SAMPLE_SUMMARY,
          timezoneLabel: 'ET',
          dataAsOf: '2026-12-16T21:00:00.000Z',
          isStale: true,
          unavailable: false,
        }}
      />
    );
    const hoverTooltip = screen.getByTestId('chart-hover-tooltip').textContent || '';
    expect(hoverTooltip).toContain('Jun 15, 2025');
    expect(hoverTooltip).toContain('$114.20');
  });

  it('2. DossierPriceChart shows honest Chart unavailable state when data is missing or unavailable (never fake 7 points)', () => {
    render(
      <DossierPriceChart
        stock={makeStock({ symbol: 'ZZZZFAKE', price: 0, quotePending: true })}
        timeframe="1M"
        setTimeframe={vi.fn()}
        points={[]}
        hoverIndex={null}
        setHoverIndex={vi.fn()}
        isQuotePending={true}
        chartLoading={false}
        chartMeta={{ unavailable: true, error: 'Chart data unavailable' }}
      />
    );

    const unavailableBox = screen.getByTestId('chart-unavailable-state');
    expect(unavailableBox.textContent).toMatch(/Chart unavailable/i);
    expect(screen.queryByTestId('chart-interactive-surface')).toBeNull();
  });

  it('3. BloombergTerminalModal contains ZERO hardcoded FedWatch probabilities, Treasury yields, yield spreads, macro CPI/PCE, analyst consensus price formulas, fake L2 order book, or LATENCY: 12ms', () => {
    const stocks = [makeStock()];
    const { container } = render(
      <BloombergTerminalModal
        isOpen={true}
        onClose={vi.fn()}
        stocks={stocks}
        selectedStock={stocks[0]}
      />
    );

    const checkNoHardcodedTerminalData = (text: string) => {
      expect(text).not.toContain('72.4%');
      expect(text).not.toContain('4.75% - 5.00%');
      expect(text).not.toContain('5.32%');
      expect(text).not.toContain('5.25%');
      expect(text).not.toContain('4.25%');
      expect(text).not.toContain('4.22%');
      expect(text).not.toContain('+0.03%');
      expect(text).not.toContain('-1.03%');
      expect(text).not.toContain('LATENCY: 12ms');
      expect(text).not.toContain('Goldman Sachs');
      expect(text).not.toContain('Morgan Stanley');
      expect(text).not.toContain('STRONG BUY (92%)');
      expect(text).not.toContain('Spread: $0.09');
    };

    // Default QUAD mode
    checkNoHardcodedTerminalData(container.textContent || '');

    // Switch through ANR, YCRV, L2, ECST modes via command buttons
    for (const mode of ['ANR', 'YCRV', 'L2', 'ECST']) {
      const btn = screen.getAllByRole('button').find((b) =>
        (b.textContent || '').trim().startsWith(mode)
      );
      expect(btn).toBeTruthy();
      fireEvent.click(btn!);
      checkNoHardcodedTerminalData(container.textContent || '');
    }
  });

  it('4. No-data / unavailable ticker NEVER gets an SB Score, Bullish badge, 0.72/1.28 52W defaults, 54.2 RSI, or 38.4M/34.2M fake volume', () => {
    const noDataStock = makeStock({
      symbol: 'ZZZZNOTREAL',
      name: 'Unknown Symbol',
      price: 0,
      change: 0,
      changePercent: 0,
      previousClose: null,
      high52: 0,
      low52: 0,
      volume: '',
      volumeNum: 0,
      avgVolumeNum: null,
      volumeVsAvgRatio: null,
      peRatio: 'N/A',
      dividendYield: 'N/A',
      rsi: undefined,
      sparkline: [],
      quotePending: true,
    });

    const { container: headerContainer } = render(
      <StockHeader
        stock={noDataStock}
        onClose={vi.fn()}
        onShare={vi.fn()}
        timeframe="1D"
        hoverIndex={null}
        hoveredPoint={null}
        points={[]}
        stockBasePrice={0}
        dossierUnavailable={true}
      />
    );
    expect(headerContainer.textContent).not.toMatch(/SB\s+\d+/);
    expect(headerContainer.textContent).not.toMatch(/Bullish/i);

    const { container: scoreContainer } = render(
      <DossierSbScoreBlock
        stock={noDataStock}
        sbScoreData={null}
        isQuotePending={true}
        dossierUnavailable={true}
      />
    );
    expect(scoreContainer.textContent).toMatch(/Unavailable/i);
    expect(scoreContainer.textContent).not.toMatch(/Bullish/i);

    const { container: gridContainer } = render(<GlanceableStatsGrid stock={noDataStock} />);
    const gridText = gridContainer.textContent || '';
    expect(gridText).not.toContain('38.4M');
    expect(gridText).not.toContain('34.2M');
    expect(gridText).not.toContain('54.2');
    expect(gridText).not.toContain('31.2x');
    expect(gridText).not.toContain('0.52%');
    expect(gridText).not.toContain('3 Buy');
    expect(gridText).not.toContain('12 Buy');
    expect(gridText).not.toMatch(/STRONG BUY/i);
    expect(gridText).toContain('UNAVAILABLE');
  });

  it('5. All 9 range tabs wire to /api/stock-chart/:symbol?range=... and header labels volume strictly as Latest Session Vol (never 0 or weekly/monthly sum)', async () => {
    const requestedUrls: string[] = [];
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      requestedUrls.push(url);
      if (url.startsWith('/api/stock-chart/NVDA')) {
        const rangeMatch = url.match(/range=([A-Z0-9]+)/);
        const range = rangeMatch ? rangeMatch[1] : '1D';
        return new Response(
          JSON.stringify({
            symbol: 'NVDA',
            range,
            timezone: 'America/New_York',
            timezoneLabel: 'ET',
            points: SAMPLE_POINTS,
            summary: { ...SAMPLE_SUMMARY, volumeLabel: 'Latest Session Vol' },
            dataAsOf: '2026-12-16T21:00:00.000Z',
            isStale: false,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(JSON.stringify({}), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    render(
      <StockDetailModal
        stock={makeStock()}
        onClose={vi.fn()}
        onTogglePin={vi.fn()}
        onShare={vi.fn()}
      />
    );

    const ranges = ['1D', '1W', '1M', '3M', '6M', 'YTD', '1Y', '5Y', 'ALL'] as const;
    for (const tf of ranges) {
      fireEvent.click(screen.getByRole('tab', { name: tf }));
      await waitFor(() => {
        expect(requestedUrls.some((u) => u.includes(`/api/stock-chart/NVDA?range=${tf}`))).toBe(true);
      });
    }

    // Header explicitly labels volume as Latest Session Vol
    expect(screen.getByTestId('chart-volume-label').textContent).toContain('Latest Session Vol');
    expect(screen.getByTestId('chart-volume-value').textContent).toContain('48.20M');

    fetchSpy.mockRestore();
    cleanup();

    // When volume is 0 or missing on a traded range (e.g. ALL), NEVER render "0" — show "Unavailable"
    render(
      <DossierPriceChart
        stock={makeStock({ volumeNum: 0 })}
        timeframe="ALL"
        setTimeframe={vi.fn()}
        points={SAMPLE_POINTS.map((p) => ({ ...p, volume: 0 }))}
        hoverIndex={null}
        setHoverIndex={vi.fn()}
        isQuotePending={false}
        chartLoading={false}
        chartMeta={{
          summary: { ...SAMPLE_SUMMARY, volume: null },
          timezoneLabel: 'ET',
          unavailable: false,
        }}
      />
    );
    expect(screen.getByTestId('chart-volume-label').textContent).toContain('Latest Session Vol');
    expect(screen.getByTestId('chart-volume-value').textContent).toContain('Unavailable');
    expect(screen.getByTestId('chart-volume-value').textContent).not.toMatch(/^0\b/);
  });

  it('6. NVDA SB Score parity across StockHeader, DossierSbScoreBlock, and computeDeterministicSignal at identical price', () => {
    const nvda20Closes = [
      121.4, 122.8, 120.9, 123.5, 125.1, 124.4, 126.8, 127.9, 126.2, 128.5,
      129.8, 131.2, 130.4, 132.6, 133.1, 134.8, 133.9, 135.4, 136.0, 137.77,
    ];
    const nvdaStock = makeStock({
      price: 137.77,
      change: 1.77,
      changePercent: 1.3,
      sparkline: nvda20Closes,
      volumeNum: 382_040_245,
      avgVolumeNum: 328_519_270,
      volumeVsAvgRatio: 1.16,
      high52: 153.13,
      low52: 86.62,
      sbScore: undefined,
    });

    const canonical = computeDeterministicSignal(nvdaStock);
    expect(canonical.score).not.toBeNull();

    const { container: headerEl } = render(
      <StockHeader
        stock={nvdaStock}
        onClose={vi.fn()}
        onShare={vi.fn()}
        timeframe="1D"
        hoverIndex={null}
        hoveredPoint={null}
        points={SAMPLE_POINTS}
        stockBasePrice={136.0}
      />
    );
    const { container: blockEl } = render(
      <DossierSbScoreBlock
        stock={nvdaStock}
        sbScoreData={null}
        isQuotePending={false}
      />
    );

    expect(headerEl.textContent).toContain(`SB ${canonical.score}`);
    expect(blockEl.textContent).toContain(String(canonical.score));
  });

  it('7. Market Intelligence Hub (MacroEconomicsBriefing & MacroBriefingHub) renders zero hardcoded macro/yield/liquidity values and preserves Credit Hub terminal frames', () => {
    const { container: econContainer } = render(<MacroEconomicsBriefing />);

    const assertNoHardcodedMacro = (text: string) => {
      for (const forbidden of [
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
        '1.82%',
      ]) {
        expect(text).not.toContain(forbidden);
      }
      expect(text).toMatch(/Unavailable/i);
    };

    // Check default Liquidity tab + Yield Curve + Intermarket + Central Banks tabs
    assertNoHardcodedMacro(econContainer.textContent || '');
    expect(econContainer.querySelectorAll('.sb-terminal-card').length).toBeGreaterThan(0);

    for (const tabLabel of ['Yield Curve', 'Intermarket', 'Central Banks']) {
      const btn = screen.getAllByRole('button').find((b) =>
        (b.textContent || '').includes(tabLabel)
      );
      expect(btn).toBeTruthy();
      fireEvent.click(btn!);
      assertNoHardcodedMacro(econContainer.textContent || '');
    }

    cleanup();

    const { container: hubContainer } = render(
      <MacroBriefingHub stocks={[makeStock()]} onSelectTicker={vi.fn()} />
    );
    assertNoHardcodedMacro(hubContainer.textContent || '');
    expect(hubContainer.querySelectorAll('.sb-terminal-card').length).toBeGreaterThan(0);
  });

  it('8. Hardcoded editorial arrays (rankings, earnings, IPOs, M&A, regulatory capture, 13F mock arrays) are completely purged from the bundle exports', () => {
    expect(FINANCIAL_RANKINGS_DATA).toEqual([]);
    expect(EARNINGS_CALENDAR_DATA).toEqual([]);
    expect(IPO_TRACKER_DATA).toEqual([]);
    expect(MA_TRACKER_DATA).toEqual([]);
    expect(REGULATORY_CAPTURE_DATA).toEqual([]);
    expect(HEDGE_FUND_PROFILES).toEqual([]);
    expect(FILINGS_13F_DATA).toEqual([]);
  });

  it('9. All Market Intelligence Hub tabs render live-sourced data or honest Unavailable state with zero hardcoded Tesla earnings, company rankings, M&A spreads/antitrust risk, regulatory moat scores, IPO pipeline, or fake grid queues', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ error: 'Unavailable' }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    const FORBIDDEN_EDITORIAL = [
      'Q2 2026',
      '$0.48',
      '$0.52',
      '$24.6 Billion',
      '$25.5 Billion',
      '$620.4B',
      '620.4',
      '$35.0 Billion',
      '$95B+',
      'High Antitrust Risk',
      '9.5/10',
      '$15B+',
      'Dominant Moat',
      '$350B+',
      'CoreWeave',
      'Q-PJM-8841',
      '835 MW',
      '$210.0 Billion',
      '$6.6B ARR',
      '$72.8 BILLION',
      '98/100',
    ];

    const assertCleanPanel = (container: HTMLElement, requireUnavailable = true) => {
      const text = container.textContent || '';
      for (const bad of FORBIDDEN_EDITORIAL) {
        expect(text).not.toContain(bad);
      }
      if (requireUnavailable) {
        expect(text).toMatch(/Unavailable/i);
      }
      expect(container.querySelectorAll('.sb-terminal-card').length).toBeGreaterThan(0);
    };

    const panels = [
      <EarningsCalendar key="earn" />,
      <FinancialRankings key="rank" />,
      <IpoTracker key="ipo" />,
      <MaTracker key="ma" />,
      <RegulatoryCaptureTracker key="reg" />,
      <InterconnectionQueueRadar key="queue" />,
      <ReportRepository key="rep" />,
    ];

    for (const panel of panels) {
      const { container } = render(panel);
      assertCleanPanel(container, true);
      cleanup();
    }

    const { container: hedgeContainer } = render(<HedgeFund13F />);
    await waitFor(() => {
      expect(hedgeContainer.textContent).toMatch(/Unavailable/i);
    });
    assertCleanPanel(hedgeContainer, true);
    cleanup();

    const { container: whaleContainer } = render(<WhaleConsensusMatrix />);
    await waitFor(() => {
      expect(whaleContainer.textContent).toMatch(/unavailable/i);
    });
    assertCleanPanel(whaleContainer, true);
    cleanup();

    const { container: hubContainer } = render(<MarketIntelligenceHub />);
    expect(hubContainer.textContent).not.toContain('Q2/Q3 Live');
    expect(hubContainer.textContent).not.toContain('Top 100');
    expect(hubContainer.textContent).not.toContain('Antitrust Risk');
    expect(hubContainer.textContent).not.toContain('Lobbying Intel');
    expect(hubContainer.textContent).not.toContain('Live FERC / NRC');
    expect(hubContainer.querySelectorAll('.sb-terminal-card').length).toBeGreaterThan(0);
    cleanup();

    const { container: eduContainer } = render(<InvestopediaTab />);
    expect(eduContainer.textContent).toMatch(/Dated Educational & Historical Reference/i);
    expect(eduContainer.textContent).toContain('Investopedia & SEC EDGAR');

    fetchSpy.mockRestore();
  });
});
