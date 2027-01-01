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
});
