// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { StockDetailModal } from "./index";
import type { StockTicker } from "../../types";

function makeStock(overrides: Partial<StockTicker> = {}): StockTicker {
  return {
    symbol: "NVDA",
    name: "NVIDIA Corporation",
    price: 127.53,
    change: 1.96,
    changePercent: 1.56,
    category: "ai_infra",
    sparkline: [125.57, 126.8, 127.53],
    lastUpdatedIso: "2026-12-11T21:00:00.000Z", // Fri, Dec 11, 4:00 PM ET
    high52: 153.13,
    low52: 86.62,
    marketCap: "$3.12T",
    volume: "42.5M",
    peRatio: "N/A",
    dividendYield: "N/A",
    rating: "Strong Buy",
    targetPrice: 165,
    tags: ["AI", "Semiconductors"],
    description: "GPU and AI compute leader",
    isPinned: false,
    history: {
      "1D": [
        { time: "2026-12-11T14:30:00Z", price: 125.57 },
        { time: "2026-12-11T17:00:00Z", price: 126.8 },
        { time: "2026-12-11T21:00:00Z", price: 127.53 },
      ],
      "1W": [
        { time: "2026-12-07T21:00:00Z", price: 121.0 },
        { time: "2026-12-11T21:00:00Z", price: 127.53 },
      ],
      "1M": [
        { time: "2026-11-11T21:00:00Z", price: 118.0 },
        { time: "2026-12-11T21:00:00Z", price: 127.53 },
      ],
      "1Y": [
        { time: "2025-12-11T21:00:00Z", price: 95.0 },
        { time: "2026-12-11T21:00:00Z", price: 127.53 },
      ],
      ALL: [
        { time: "2024-12-11T21:00:00Z", price: 50.0 },
        { time: "2026-12-11T21:00:00Z", price: 127.53 },
      ],
    },
    ...overrides,
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("StockDetailModal Ticker Dossier", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("renders exactly three blocks, single clean chart, 5 SB factors, hides N/A metrics, SEC diff, and unified Smart Money ledger newest first", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();

      if (url.startsWith("/api/stock-chart/")) {
        return jsonResponse({
          points: [
            { time: "2026-12-11T14:30:00Z", price: 125.57 },
            { time: "2026-12-11T17:00:00Z", price: 126.9 },
            { time: "2026-12-11T21:00:00Z", price: 127.53 },
          ],
        });
      }

      if (url.startsWith("/api/v1/intelligence/sb-score")) {
        return jsonResponse({
          ticker: "NVDA",
          sbScore: 84,
          signalLabel: "Strong Momentum",
          calculatedAt: "2026-12-11T21:00:00.000Z",
          components: [
            { name: "Momentum", score: 88, detail: "Strong 20D relative advance" },
            { name: "Trend", score: 82, detail: "Above 20D and 50D averages" },
            { name: "Volume", score: 79, detail: "1.3x 20D average volume" },
            { name: "Volatility", score: 71, detail: "Contained realized swing" },
          ],
          quantMetrics: { rsi14: 61.4 },
        });
      }

      if (url.startsWith("/api/v1/intelligence/earnings-pack")) {
        return jsonResponse({
          ticker: "NVDA",
          asOf: "2026-12-11T21:00:00.000Z",
          filingAudit: {
            filingType: "10-Q",
            filingDate: "2026-12-08",
            sourceUrl: "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
            keyFinancialMetrics: { revenue: { value: "$35.1B" } },
          },
          thirteenF: {
            institutionalHolders: [],
          },
        });
      }

      if (url === "/api/v1/sec/job") {
        return jsonResponse({
          ticker: "NVDA",
          filingType: "10-Q",
          currentFiling: {
            form: "10-Q",
            filedDate: "2026-12-08",
            url: "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm",
          },
          priorFiling: { form: "10-Q", filedDate: "2026-09-08" },
          riskDelta: {
            added: 1,
            removed: 1,
            changed: 1,
            netNewRisks: 0,
            headline: "Export-control language expanded while supply-bottleneck language narrowed.",
          },
          riskFactorChanges: {
            added: [
              {
                title: "Expanded semiconductor export licensing rules",
                snippet: "New licensing thresholds could restrict shipments of advanced accelerators.",
              },
            ],
            changed: [
              {
                title: "Cloud customer concentration",
                snippet: "Top four hyperscale buyers now represent a higher share of quarterly revenue.",
              },
            ],
            removed: [
              {
                title: "Legacy packaging lead-time constraint",
                snippet: "Removed prior warning tied to CoWoS allocation delays.",
              },
            ],
          },
        });
      }

      if (url === "/api/13f/filings") {
        return jsonResponse({
          funds: [
            {
              fundName: "Bridgewater Associates",
              manager: "Ray Dalio",
              cik: "0001350694",
              filingDate: "2026-11-14",
              doc_url: "https://www.sec.gov/edgar/bridgewater-13f",
              topHoldings: [
                { symbol: "NVDA", name: "NVIDIA Corp", shares: 4200000, value: 535000000, changeType: "ADDED", changePercent: 14.2 },
              ],
            },
          ],
        });
      }

      if (url.startsWith("/api/v1/data/insider")) {
        return jsonResponse({
          ticker: "NVDA",
          transactions: [
            {
              insiderName: "Jensen Huang",
              insiderTitle: "President & CEO",
              transactionDate: "2026-12-10",
              transactionType: "sell",
              shares: 120000,
              totalValue: 15300000,
              filingUrl: "https://www.sec.gov/edgar/form4-nvda",
            },
          ],
        });
      }

      if (url.startsWith("/api/v1/data/congress")) {
        return jsonResponse({
          ticker: "NVDA",
          chamberStatus: { house: "available", senate: "unavailable" },
          trades: [
            {
              person: "Rep. Nancy Pelosi",
              chamber: "House",
              ticker: "NVDA",
              transactionDate: "2026-12-01",
              transactionType: "purchase",
              amountRange: "$15,001 - $50,000",
              sourceUrl: "https://disclosures-clerk.house.gov/ptr-123",
            },
          ],
        });
      }

      return jsonResponse({}, 404);
    });

    render(
      <StockDetailModal
        stock={makeStock()}
        onClose={vi.fn()}
        onTogglePin={vi.fn()}
        onShare={vi.fn()}
      />
    );

    // Three dossier headings present
    expect(screen.getByRole("heading", { name: "SB Score" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "SEC Risk Diff" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Smart Money" })).toBeTruthy();

    // Only 1D / 1W / 1M / 1Y / ALL range tabs in chart
    for (const tf of ["1D", "1W", "1M", "1Y", "ALL"]) {
      expect(screen.getByRole("tab", { name: tf })).toBeTruthy();
    }

    // Old clutter completely absent
    for (const removedText of [
      "Beam",
      "HOLO-CHAMBER",
      "Robinhood",
      "TradingView",
      "Options Chain",
      "Portfolio Position Tracker",
      "Detailed Trade Setup",
      "MACD",
    ]) {
      expect(screen.queryByText(new RegExp(removedText, "i"))).toBeNull();
    }

    // Prior-day quote date labeling preserved (Fri close, never Today)
    expect(screen.getByText("Fri close")).toBeTruthy();
    expect(screen.getByText("Fri")).toBeTruthy();
    expect(screen.queryByText(/^Today$/)).toBeNull();

    // Block 1: SB Score 5-factor breakdown + hides N/A metrics
    await waitFor(() => {
      expect(screen.getByText("84")).toBeTruthy();
    });
    expect(screen.getByText("Momentum")).toBeTruthy();
    expect(screen.getByText("Trend")).toBeTruthy();
    expect(screen.getByText("RSI")).toBeTruthy();
    expect(screen.getByText("61.4")).toBeTruthy();
    expect(screen.getAllByText("Volume").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Volatility")).toBeTruthy();
    expect(screen.getByText("$3.12T")).toBeTruthy();
    expect(screen.getByText("Strong Buy")).toBeTruthy();
    expect(screen.queryByText("N/A")).toBeNull();
    expect(screen.queryByText("P/E")).toBeNull();
    expect(screen.queryByText("Dividend Yield")).toBeNull();

    // Block 2: SEC Risk Diff added, changed, removed, riskDelta, filing link
    await waitFor(() => {
      expect(screen.getByText("Expanded semiconductor export licensing rules")).toBeTruthy();
    });
    expect(screen.getByText("Cloud customer concentration")).toBeTruthy();
    expect(screen.getByText("Legacy packaging lead-time constraint")).toBeTruthy();
    expect(screen.getByText("+1 Added")).toBeTruthy();
    expect(screen.getByText("-1 Removed")).toBeTruthy();
    expect(screen.getByText("~1 Changed")).toBeTruthy();
    const secLink = screen.getByRole("link", { name: /10-Q/i });
    expect(secLink.getAttribute("href")).toBe(
      "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10q.htm"
    );

    // Block 3: Smart Money unified ledger newest first + verbatim amountRange + chamberStatus
    await waitFor(() => {
      expect(screen.getByText("Jensen Huang")).toBeTruthy();
    });
    expect(screen.getByText("Rep. Nancy Pelosi")).toBeTruthy();
    expect(screen.getByText("Bridgewater Associates")).toBeTruthy();

    // Verbatim congressional amountRange preserved (never converted)
    expect(screen.getByText("$15,001 - $50,000")).toBeTruthy();
    expect(screen.queryByText("$32,500")).toBeNull();

    // Plain chamberStatus notice surfaced
    expect(screen.getByText("Senate disclosures delayed.")).toBeTruthy();

    // Verify newest-first chronological order: Dec 10 (Jensen) -> Dec 1 (Pelosi) -> Nov 14 (Bridgewater)
    const ledgerSection = screen.getByRole("heading", { name: "Smart Money" }).closest("section")!;
    const rows = Array.from(ledgerSection.querySelectorAll("li"));
    expect(rows.length).toBe(3);
    expect(rows[0].textContent).toContain("Jensen Huang");
    expect(rows[1].textContent).toContain("Rep. Nancy Pelosi");
    expect(rows[2].textContent).toContain("Bridgewater Associates");

    // Filter pills work individually
    fireEvent.click(screen.getByRole("button", { name: "Congress (PTR disclosures)" }));
    const congressRows = Array.from(ledgerSection.querySelectorAll("li"));
    expect(congressRows.length).toBe(1);
    expect(congressRows[0].textContent).toContain("Rep. Nancy Pelosi");
    expect(congressRows[0].textContent).toContain("$15,001 - $50,000");

    fireEvent.click(screen.getByRole("button", { name: "Insiders (Form 4)" }));
    const insiderRows = Array.from(ledgerSection.querySelectorAll("li"));
    expect(insiderRows.length).toBe(1);
    expect(insiderRows[0].textContent).toContain("Jensen Huang");

    fireEvent.click(screen.getByRole("button", { name: "Institutions (13F)" }));
    const instRows = Array.from(ledgerSection.querySelectorAll("li"));
    expect(instRows.length).toBe(1);
    expect(instRows[0].textContent).toContain("Bridgewater Associates");
  });

  it("shows clean empty states for SEC Risk Diff and Smart Money source pills with no trades", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();

      if (url.startsWith("/api/stock-chart/")) {
        return jsonResponse({ points: [] });
      }
      if (url.startsWith("/api/v1/intelligence/sb-score")) {
        return jsonResponse({ ticker: "AAPL", sbScore: 72 });
      }
      if (url.startsWith("/api/v1/intelligence/earnings-pack")) {
        return jsonResponse({
          ticker: "AAPL",
          filingAudit: {
            filingType: "10-K",
            filingDate: "2026-10-30",
            sourceUrl: "https://www.sec.gov/Archives/edgar/data/320193/aapl-10k.htm",
          },
          thirteenF: { institutionalHolders: [] },
        });
      }
      if (url === "/api/v1/sec/job") {
        return jsonResponse({
          ticker: "AAPL",
          riskFactorsStatus: "no_material_changes_referenced_10K",
          riskFactorChanges: { added: [], removed: [], changed: [] },
        });
      }
      if (url === "/api/13f/filings") {
        return jsonResponse({ funds: [] });
      }
      if (url.startsWith("/api/v1/data/insider")) {
        return jsonResponse({ ticker: "AAPL", transactions: [] });
      }
      if (url.startsWith("/api/v1/data/congress")) {
        return jsonResponse({
          ticker: "AAPL",
          chamberStatus: { house: "available", senate: "available" },
          trades: [],
        });
      }
      return jsonResponse({}, 404);
    });

    render(
      <StockDetailModal
        stock={makeStock({ symbol: "AAPL", name: "Apple Inc." })}
        onClose={vi.fn()}
        onTogglePin={vi.fn()}
        onShare={vi.fn()}
      />
    );

    // Block 2 clean empty state
    await waitFor(() => {
      expect(
        screen.getByText("No material filing changes in the last 7 days.")
      ).toBeTruthy();
    });

    // Latest SEC filing link still available
    const link = screen.getByRole("link", { name: /10-K/i });
    expect(link.getAttribute("href")).toBe(
      "https://www.sec.gov/Archives/edgar/data/320193/aapl-10k.htm"
    );

    // Block 3 empty source pill shows "No recent trades"
    fireEvent.click(screen.getByRole("button", { name: "Insiders (Form 4)" }));
    await waitFor(() => {
      expect(screen.getByText("No recent trades")).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: "Congress (PTR disclosures)" }));
    expect(screen.getByText("No recent trades")).toBeTruthy();
  });
});
