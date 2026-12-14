import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { WhatChangedHome } from "./WhatChangedHome";
import type { StockTicker } from "../types";

const MOCK_STOCKS: StockTicker[] = [
  {
    symbol: "NVDA",
    name: "NVIDIA Corp.",
    price: 140.25,
    change: 2.1,
    changePercent: 1.52,
    category: "tsunami",
    sparkline: [138, 139, 140.25],
    history: { "1D": [], "1W": [], "1M": [], "1Y": [], ALL: [] },
    marketCap: "$3.4T",
    high52: 150,
    low52: 90,
    volume: "42M",
    description: "AI compute",
    tags: ["AI"],
    isPinned: false,
  },
];

describe("WhatChangedHome", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders the exact headline and shows the 24-hour empty card with plain ET checked time", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/api/v1/signals/daily-triggers")) {
        return new Response(
          JSON.stringify({
            asOf: "2026-12-14T14:04:00Z",
            windowHours: 24,
            triggers: [],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({ filings: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    render(
      <WhatChangedHome
        stocks={MOCK_STOCKS}
        onSelectStock={vi.fn()}
        onSelectTickerSymbol={vi.fn()}
      />
    );

    expect(
      screen.getByRole("heading", { name: /Know what changed before everyone else\./i })
    ).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText(/No material filings in the last 24 hours\./i)).toBeInTheDocument();
      expect(screen.getByText(/Checked 9:04 AM ET\./i)).toBeInTheDocument();
    });
    expect(screen.queryByText(/last 7 days/i)).not.toBeInTheDocument();

    expect(fetchSpy).toHaveBeenCalled();
  });

  it("renders feed rows from daily-triggers without fabricating delta badges and opens the ticker view on click", async () => {
    const todayIso = new Date().toISOString().slice(0, 10);
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/api/v1/signals/daily-triggers")) {
        return new Response(
          JSON.stringify({
            asOf: new Date().toISOString(),
            windowHours: 24,
            triggers: [
              {
                ticker: "NVDA",
                event: "8-K",
                filedDate: todayIso,
                items: ["2.02"],
              },
              {
                ticker: "AAPL",
                event: "10-Q",
                filedDate: todayIso,
                riskDelta: 2,
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({ filings: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    const onSelectStock = vi.fn();
    const onSelectTickerSymbol = vi.fn();

    render(
      <WhatChangedHome
        stocks={MOCK_STOCKS}
        onSelectStock={onSelectStock}
        onSelectTickerSymbol={onSelectTickerSymbol}
      />
    );

    await waitFor(() => {
      expect(screen.getByText("NVDA")).toBeInTheDocument();
      expect(screen.getByText("AAPL")).toBeInTheDocument();
    });

    // Only AAPL has a real riskDelta value; NVDA should have no fabricated badge
    expect(screen.getByText("Risk +2")).toBeInTheDocument();

    // Clicking NVDA opens the ticker view
    fireEvent.click(screen.getByText("NVDA").closest("button")!);
    expect(onSelectStock).toHaveBeenCalledWith(MOCK_STOCKS[0]);

    // Clicking AAPL (not in MOCK_STOCKS) falls back to onSelectTickerSymbol
    fireEvent.click(screen.getByText("AAPL").closest("button")!);
    expect(onSelectTickerSymbol).toHaveBeenCalledWith("AAPL");
  });

  it("opens the ticker view when searching a ticker symbol", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ triggers: [], filings: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    const onSelectStock = vi.fn();
    const onSelectTickerSymbol = vi.fn();

    render(
      <WhatChangedHome
        stocks={MOCK_STOCKS}
        onSelectStock={onSelectStock}
        onSelectTickerSymbol={onSelectTickerSymbol}
      />
    );

    const searchInput = screen.getByRole("textbox", { name: /search ticker/i });
    fireEvent.change(searchInput, { target: { value: "NVDA" } });
    fireEvent.keyDown(searchInput, { key: "Enter" });

    expect(onSelectStock).toHaveBeenCalledWith(MOCK_STOCKS[0]);
  });

  it("shows a plain error message with Retry when daily-triggers fails", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Network down"));

    render(
      <WhatChangedHome
        stocks={MOCK_STOCKS}
        onSelectStock={vi.fn()}
        onSelectTickerSymbol={vi.fn()}
      />
    );

    await waitFor(() => {
      expect(screen.getByRole("alert")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /retry/i })).toBeInTheDocument();
    });
  });
});
