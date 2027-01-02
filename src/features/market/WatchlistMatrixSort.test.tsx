// @vitest-environment jsdom
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { StockCard } from "./StockCard";
import { sortWatchlistStocks } from "./matrixSort";
import { StockTicker } from "../../types";

const NOW_MS = Date.parse("2027-01-01T21:00:00.000Z");

const baseLiveStock: StockTicker = {
  symbol: "NVDA",
  name: "NVIDIA Corporation",
  price: 140.5,
  change: 5.72,
  changePercent: 4.25,
  category: "ai_infra",
  sparkline: [
    120, 121, 123, 122, 125, 126, 128, 127, 130, 132, 131, 134, 136, 138, 139, 140.5,
  ],
  history: {},
  marketCap: "",
  high52: 152.89,
  low52: 75.6,
  volume: "52.4M",
  volumeNum: 52_400_000,
  avgVolumeNum: 42_000_000,
  description: "AI compute leader",
  tags: ["AI & Tech"],
  quantMetrics: {
    rsi14: 68.4,
    volatility: 48.2,
    sma20: 132,
    volumeVsAvg20Ratio: 1.25,
    percentile52Week: 84,
  },
  lastUpdatedIso: "2027-01-01T20:58:00.000Z",
  dataSource: "Third-party market data feed",
};

const pendingStock: StockTicker = {
  ...baseLiveStock,
  symbol: "PEND",
  name: "Pending Feed Ticker",
  price: 0,
  change: 0,
  changePercent: 0,
  quotePending: true,
  sparkline: [],
  volume: "—",
  volumeNum: null,
  quantMetrics: null,
  rsi: undefined,
};

describe("StockCard active Matrix Sort crystal chip UI", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders compact crystal chip with rank, metric label, real value, freshness, and source when a Matrix Sort is active", () => {
    const [entry] = sortWatchlistStocks([baseLiveStock, pendingStock], "rsi", "desc", {
      marketDataUpdatedAt: "2027-01-01T20:58:00.000Z",
      marketDataSource: "Third-party market data feed",
      nowMs: NOW_MS,
    });

    render(
      <StockCard
        stock={entry.stock}
        activeSortBadge={entry.badge}
        onSelect={vi.fn()}
        onTogglePin={vi.fn()}
        onShare={vi.fn()}
        onAiAnalyze={vi.fn()}
      />
    );

    const chip = screen.getByTestId("stock-card-active-sort-chip");
    expect(chip).toHaveAttribute("data-sort-field", "rsi");
    expect(chip).toHaveAttribute("data-sort-available", "true");
    expect(screen.getByTestId("stock-card-sort-rank")).toHaveTextContent("#1");
    expect(chip.textContent).toContain("RSI (14)");
    expect(screen.getByTestId("stock-card-sort-value")).toHaveTextContent("68.4");
    expect(screen.getByTestId("stock-card-sort-freshness")).toHaveTextContent("2m ago");
    expect(screen.getByTestId("stock-card-sort-source")).toHaveTextContent("1M Closes · Feed");
  });

  it("renders honest UNRANKED + Data unavailable state on cards missing the sorted metric", () => {
    const entries = sortWatchlistStocks([baseLiveStock, pendingStock], "volatility", "asc", {
      marketDataUpdatedAt: "2027-01-01T20:58:00.000Z",
      marketDataSource: "Third-party market data feed",
      nowMs: NOW_MS,
    });
    const missingEntry = entries[1];
    expect(missingEntry.stock.symbol).toBe("PEND");

    render(
      <StockCard
        stock={missingEntry.stock}
        activeSortBadge={missingEntry.badge}
        onSelect={vi.fn()}
        onTogglePin={vi.fn()}
        onShare={vi.fn()}
        onAiAnalyze={vi.fn()}
      />
    );

    const chip = screen.getByTestId("stock-card-active-sort-chip");
    expect(chip).toHaveAttribute("data-sort-available", "false");
    expect(screen.getByTestId("stock-card-sort-rank")).toHaveTextContent("UNRANKED");
    expect(screen.getByTestId("stock-card-sort-value")).toHaveTextContent("Data unavailable");
    expect(screen.getByTestId("stock-card-sort-freshness")).toHaveTextContent("Pending");
  });

  it("omits active sort chip in default curated stack mode", () => {
    const [entry] = sortWatchlistStocks([baseLiveStock], "stack", "desc", { nowMs: NOW_MS });
    expect(entry.badge).toBeNull();

    render(
      <StockCard
        stock={entry.stock}
        activeSortBadge={entry.badge}
        onSelect={vi.fn()}
        onTogglePin={vi.fn()}
        onShare={vi.fn()}
        onAiAnalyze={vi.fn()}
      />
    );

    expect(screen.queryByTestId("stock-card-active-sort-chip")).not.toBeInTheDocument();
  });

  it("renders FINRA settlement date, Delayed (Biweekly) freshness, detail DTC, and wrapped VOL+RSI telemetry on StockCard", () => {
    const nvdaWithFundamentals: StockTicker = {
      ...baseLiveStock,
      shortInterest: 1.53,
      fundamentalsMeta: {
        shortInterest: {
          sharesShort: 368_321_563,
          percentOfSecShares: 1.53,
          daysToCover: 1.4,
          averageDailyVolume: 263_000_000,
          changePercent: 4.2,
          settlementDate: "2026-12-15",
          delayedLabel: "Delayed (Biweekly)",
          source: "FINRA Consolidated Short Interest",
          sourceUrl: "https://www.finra.org/finra-data/browse-catalog/equity-short-interest/data",
        },
      },
    };

    const [entry] = sortWatchlistStocks([nvdaWithFundamentals], "shortInterest", "desc", {
      nowMs: NOW_MS,
    });

    render(
      <StockCard
        stock={entry.stock}
        activeSortBadge={entry.badge}
        onSelect={vi.fn()}
        onTogglePin={vi.fn()}
        onShare={vi.fn()}
        onAiAnalyze={vi.fn()}
      />
    );

    expect(screen.getByTestId("stock-card-sort-value")).toHaveTextContent("1.53%");
    expect(screen.getByTestId("stock-card-sort-detail")).toHaveTextContent("368.3M sh · 1.4d DTC");
    expect(screen.getByTestId("stock-card-sort-freshness")).toHaveTextContent("Delayed (Biweekly)");
    expect(screen.getByTestId("stock-card-sort-source")).toHaveTextContent("FINRA · 2026-12-15");

    // Bottom telemetry strip uses flex-wrap so VOL and RSI both stay visible on narrow phones
    const telemetry = screen.getByTestId("stock-card-bottom-telemetry");
    expect(telemetry.className).toContain("flex-wrap");
    expect(telemetry.textContent).toContain("VOL");
    expect(telemetry.textContent).toContain("52.4M");
    expect(telemetry.textContent).toContain("RSI");
    expect(telemetry.textContent).toContain("68.4");
  });

  it("renders honest Neg EPS label on UNRANKED P/E sort chip for negative-earnings tickers", () => {
    const lossTicker: StockTicker = {
      ...baseLiveStock,
      symbol: "LOSS",
      peStatus: "negative_eps",
      fundamentalsMeta: {
        pe: {
          value: null,
          status: "negative_eps",
          epsTtm: -2.15,
          filingDate: "2026-11-10",
          source: "SEC EDGAR 10-Q",
          rule: "Negative EPS sorts last",
        },
      },
    };
    const [entry] = sortWatchlistStocks([lossTicker], "peRatio", "asc", { nowMs: NOW_MS });

    render(
      <StockCard
        stock={entry.stock}
        activeSortBadge={entry.badge}
        onSelect={vi.fn()}
        onTogglePin={vi.fn()}
        onShare={vi.fn()}
        onAiAnalyze={vi.fn()}
      />
    );

    expect(screen.getByTestId("stock-card-sort-rank")).toHaveTextContent("UNRANKED");
    expect(screen.getByTestId("stock-card-sort-value")).toHaveTextContent("Neg EPS ($-2.15)");
  });
});
