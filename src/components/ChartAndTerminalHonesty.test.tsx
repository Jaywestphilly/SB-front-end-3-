// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { DossierPriceChart } from './StockDetailModal/DossierPriceChart';
import { BloombergTerminalModal } from './BloombergTerminalModal';
import { GlanceableStatsGrid } from './StockDetailModal/GlanceableStatsGrid';
import { DossierSbScoreBlock } from './StockDetailModal/DossierSbScoreBlock';
import { StockHeader } from './StockDetailModal/StockHeader';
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
});
