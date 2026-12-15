// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { StockDetailModal } from "./index";
import { resolve13fAction } from "./DossierSmartMoneyBlock";
import { WatchlistIntelligenceHeader } from "../WatchlistIntelligenceHeader";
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

describe("resolve13fAction badge logic", () => {
  it("never returns BUY or ADD when changePercent is 0 (Change vs prior +0%)", () => {
    expect(resolve13fAction("BUY", 0)).toBe("UNCHANGED");
    expect(resolve13fAction("INCREASED", 0)).toBe("UNCHANGED");
    expect(resolve13fAction("ADDED", 0)).toBe("UNCHANGED");
    expect(resolve13fAction("HOLD", 0)).toBe("UNCHANGED");
    expect(resolve13fAction(null, 0)).toBe("UNCHANGED");
  });

  it("maps actual changes honestly to BUY/ADD, SELL/TRIM, NEW, EXITED, UNCHANGED, HELD", () => {
    expect(resolve13fAction("INCREASED", 14.2)).toBe("ADD");
    expect(resolve13fAction("BUY", 5)).toBe("BUY");
    expect(resolve13fAction("DECREASED", -8.5)).toBe("TRIM");
    expect(resolve13fAction("SELL", -12)).toBe("SELL");
    expect(resolve13fAction("NEW", 100)).toBe("NEW");
    expect(resolve13fAction("EXITED", -100)).toBe("EXITED");
    expect(resolve13fAction("SOLD_OUT", 0)).toBe("EXITED");
    expect(resolve13fAction(null, null)).toBe("HELD");
  });
});

describe("StockDetailModal Ticker Dossier", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("renders three blocks, real computed Market Cap (ignoring stale $321.0B), full 13F holders with shares & period end, real Form 4 with shares/price, Congress PTR with chamberStatus, and zero chart switcher", async () => {
    const fetchedUrls: string[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      fetchedUrls.push(url);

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

      if (url.startsWith("/api/ui/dossier/NVDA")) {
        return jsonResponse({
          status: "ok",
          ticker: "NVDA",
          asOf: "2026-12-14T15:00:00Z",
          metrics: {
            marketCapUsd: 3002640000000,
            marketCapFormatted: "$3.00T",
            sharesOutstanding: 24000000000,
            sharesAsOf: "2026-12-09",
            quotePriceUsed: 125.11,
            secRevenueFormatted: "$130.50B",
            secRevenueAsOf: "2026-01-26",
            latestFiling: {
              filingType: "10-K",
              filingDate: "2026-02-25",
              sourceUrl: "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10k.htm",
            },
          },
          institutions: {
            status: "ok",
            trackedFundsTotal: 13,
            holderCount: 3,
            holders: [
              {
                fundName: "Millennium Management LLC",
                manager: "Israel Englander",
                cik: "0001273087",
                filingDate: "2026-11-16",
                holdingsAsOf: "2026-09-30",
                quarter: "13F-HR",
                shares: "13.0M",
                valueUsd: 2978481488,
                portfolioPercent: 2.17,
                changeType: "BUY",
                changePercent: 0, // Must render UNCHANGED, never BUY!
                docUrl: "https://www.sec.gov/edgar/millennium",
              },
              {
                fundName: "Tiger Global Management LLC",
                manager: "Chase Coleman",
                cik: "0001167483",
                filingDate: "2026-11-16",
                holdingsAsOf: "2026-09-30",
                quarter: "13F-HR",
                shares: "12.0M",
                valueUsd: 2740560000,
                portfolioPercent: 13.59,
                changeType: "INCREASED",
                changePercent: 14.2,
                docUrl: "https://www.sec.gov/edgar/tiger",
              },
              {
                fundName: "ARK Investment Management LLC",
                manager: "Cathie Wood",
                cik: "0001697748",
                filingDate: "2026-11-13",
                holdingsAsOf: "2026-09-30",
                quarter: "13F-HR",
                shares: "2.6M",
                valueUsd: 584932116,
                portfolioPercent: 3.37,
                changeType: null,
                changePercent: null,
                docUrl: "https://www.sec.gov/edgar/ark",
              },
            ],
          },
          insider: {
            status: "ok",
            transactions: [
              {
                insiderName: "Kress Colette",
                insiderTitle: "EVP & Chief Financial Officer",
                transactionDate: "2026-12-10",
                filedDate: "2026-12-11",
                transactionType: "sell",
                shares: 5691,
                pricePerShare: 131.67,
                totalValue: 749329.42,
                filingUrl: "https://www.sec.gov/edgar/form4-nvda",
              },
            ],
          },
          congress: {
            status: "ok",
            chamberStatus: { house: "available", senate: "unavailable" },
            trades: [
              {
                person: "Hon. Maria Elvira Salazar",
                chamber: "House",
                ticker: "NVDA",
                transactionDate: "2026-11-30",
                disclosedDate: "2026-12-08",
                transactionType: "purchase",
                amountRange: "$1,001 - $15,000",
                sourceUrl: "https://disclosures-clerk.house.gov/ptr-20037940.pdf",
              },
            ],
          },
          secDiff: {
            diffStatus: "computed",
            filingType: "10-K",
            filedDate: "2026-02-25",
            filingUrl: "https://www.sec.gov/Archives/edgar/data/1045810/nvda-10k.htm",
            priorFilingType: "10-K",
            priorFiledDate: "2025-02-26",
            riskDelta: {
              added: 42,
              removed: 29,
              changed: 10,
              netNewRisks: 13,
              headline: "NVDA 10-K: 42 risk factors added, 29 removed, 10 changed vs prior filing.",
            },
            added: [
              {
                title: "Expanded semiconductor export licensing rules",
                snippet: "New licensing thresholds could restrict shipments of advanced accelerators.",
              },
            ],
            changed: [],
            removed: [],
          },
        });
      }

      return jsonResponse({}, 404);
    });

    render(
      <StockDetailModal
        stock={makeStock({ marketCap: "$321.0B" })}
        onClose={vi.fn()}
        onTogglePin={vi.fn()}
        onShare={vi.fn()}
      />
    );

    // Three dossier headings present, range tabs 1D/1W/1M/1Y/ALL only, no Candles switcher
    expect(screen.getByRole("heading", { name: "SB Score" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "SEC Risk Diff" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Smart Money" })).toBeTruthy();
    for (const tf of ["1D", "1W", "1M", "1Y", "ALL"]) {
      expect(screen.getByRole("tab", { name: tf })).toBeTruthy();
    }
    expect(screen.queryByText(/Candles/i)).toBeNull();

    // Prior-day quote date labeling preserved
    expect(screen.getByText("Fri close")).toBeTruthy();
    expect(screen.getByText("Fri")).toBeTruthy();
    expect(screen.queryByText(/^Today$/)).toBeNull();

    // Block 1: SB Score 5-factor breakdown + real computed Market Cap (never stale $321.0B) + hides N/A metrics
    await waitFor(() => {
      expect(screen.getByText("84")).toBeTruthy();
      expect(screen.getByText("$3.00T")).toBeTruthy();
    });
    expect(screen.queryByText("$321.0B")).toBeNull();
    expect(screen.getByText("Momentum")).toBeTruthy();
    expect(screen.getByText("Trend")).toBeTruthy();
    expect(screen.getByText("RSI")).toBeTruthy();
    expect(screen.getAllByText("Volume").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Volatility")).toBeTruthy();
    expect(screen.queryByText("N/A")).toBeNull();

    // Verify dossier never calls legacy earnings-pack fixture endpoint
    expect(fetchedUrls.some((u) => u.includes("/api/v1/intelligence/earnings-pack"))).toBe(false);

    // Block 2: SEC Risk Diff computed with riskDelta
    await waitFor(() => {
      expect(screen.getByText("Expanded semiconductor export licensing rules")).toBeTruthy();
    });
    expect(screen.getByText("+42 Added")).toBeTruthy();
    expect(screen.getByText("-29 Removed")).toBeTruthy();
    expect(screen.getByText("~10 Changed")).toBeTruthy();

    // Block 3: Smart Money — real Form 4, real Congress PTR, full 13F holders, honest tracked count
    await waitFor(() => {
      expect(screen.getByText("Kress Colette")).toBeTruthy();
    });
    expect(screen.getByText("Hon. Maria Elvira Salazar")).toBeTruthy();
    expect(screen.getByText("$1,001 - $15,000")).toBeTruthy();
    expect(screen.getByText("Senate disclosures delayed.")).toBeTruthy();
    expect(screen.getByText("3 tracked holders (of 13 tracked 13F funds)")).toBeTruthy();

    // Verify chronological order + position value tie-breaking:
    // Dec 10 (Kress) -> Nov 30 (Salazar) -> Nov 16 ($2.98B Millennium) -> Nov 16 ($2.74B Tiger) -> Nov 13 ($585M ARK)
    const ledgerSection = screen.getByRole("heading", { name: "Smart Money" }).closest("section")!;
    const rows = Array.from(ledgerSection.querySelectorAll("li"));
    expect(rows.length).toBe(5);
    expect(rows[0].textContent).toContain("Kress Colette");
    expect(rows[0].textContent).toContain("5,691 shs @ $131.67");
    expect(rows[0].textContent).toContain("$749.3K");
    expect(rows[1].textContent).toContain("Hon. Maria Elvira Salazar");
    expect(rows[2].textContent).toContain("Millennium Management LLC");
    expect(rows[2].textContent).toContain("13.0M shs");
    expect(rows[2].textContent).toContain("Period end Sep 30, 2026");
    expect(rows[3].textContent).toContain("Tiger Global Management LLC");
    expect(rows[4].textContent).toContain("ARK Investment Management LLC");

    // Verify row with Change vs prior 0% does NOT carry a BUY badge (shows UNCHANGED)
    expect(rows[2].textContent).toContain("UNCHANGED");
    expect(rows[2].textContent).not.toContain("BUY");
    expect(rows[3].textContent).toContain("ADD");
    expect(rows[4].textContent).toContain("HELD");
  });

  it("hides Market Cap when computed value is null (never falls back to static $321.0B), shows honest 'Risk diff unavailable for the latest filing.', '1 tracked holder', and 'No recent trades' without unavailable warning", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();

      if (url.startsWith("/api/stock-chart/")) return jsonResponse({ points: [] });
      if (url.startsWith("/api/v1/intelligence/sb-score")) return jsonResponse({ ticker: "SMCI", sbScore: 55 });
      if (url.startsWith("/api/ui/dossier/SMCI")) {
        return jsonResponse({
          status: "ok",
          ticker: "SMCI",
          asOf: "2026-12-14T15:00:00Z",
          metrics: {
            marketCapUsd: null,
            marketCapFormatted: null,
            sharesOutstanding: null,
            sharesAsOf: null,
            quotePriceUsed: null,
            secRevenueFormatted: null,
            secRevenueAsOf: null,
            latestFiling: {
              filingType: "10-Q",
              filingDate: "2026-11-05",
              sourceUrl: "https://www.sec.gov/Archives/edgar/data/1375365/smci-10q.htm",
            },
          },
          institutions: {
            status: "ok",
            trackedFundsTotal: 13,
            holderCount: 1,
            holders: [
              {
                fundName: "Citadel Advisors LLC",
                manager: "Ken Griffin",
                cik: "0001423053",
                filingDate: "2026-11-16",
                holdingsAsOf: "2026-09-30",
                quarter: "13F-HR",
                shares: "1.1M",
                valueUsd: 52000000,
                portfolioPercent: 0.1,
                changeType: null,
                changePercent: null,
                docUrl: "https://www.sec.gov/edgar/citadel",
              },
            ],
          },
          insider: { status: "ok", transactions: [] },
          congress: {
            status: "ok",
            chamberStatus: { house: "available", senate: "available" },
            trades: [],
          },
          secDiff: {
            diffStatus: "unavailable",
            added: [],
            removed: [],
            changed: [],
            riskDelta: null,
          },
        });
      }
      return jsonResponse({}, 404);
    });

    render(
      <StockDetailModal
        stock={makeStock({ symbol: "SMCI", name: "Super Micro Computer", marketCap: "$321.0B" })}
        onClose={vi.fn()}
        onTogglePin={vi.fn()}
        onShare={vi.fn()}
      />
    );

    // Honest unavailable SEC Risk Diff message + SEC filing link preserved
    await waitFor(() => {
      expect(screen.getByText("Risk diff unavailable for the latest filing.")).toBeTruthy();
    });
    expect(screen.queryByText(/Risk factors unchanged/i)).toBeNull();
    expect(screen.queryByText("$321.0B")).toBeNull();
    expect(screen.queryByText("Market Cap")).toBeNull();

    const secLink = screen.getByRole("link", { name: /10-Q/i });
    expect(secLink.getAttribute("href")).toBe(
      "https://www.sec.gov/Archives/edgar/data/1375365/smci-10q.htm"
    );

    // Honest 1 tracked holder label
    expect(screen.getByText("1 tracked holder (of 13 tracked 13F funds)")).toBeTruthy();

    // Insiders & Congress with 0 trades show "No recent trades" with NO unavailable banner
    fireEvent.click(screen.getByRole("button", { name: "Insiders (Form 4)" }));
    expect(screen.getByText("No recent trades")).toBeTruthy();
    expect(screen.queryByRole("status")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Congress (PTR disclosures)" }));
    expect(screen.getByText("No recent trades")).toBeTruthy();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("shows 'Risk factors unchanged vs prior filing.' only when a real diff was computed and confirmed unchanged", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.startsWith("/api/stock-chart/")) return jsonResponse({ points: [] });
      if (url.startsWith("/api/v1/intelligence/sb-score")) return jsonResponse({ ticker: "AAPL", sbScore: 76 });
      if (url.startsWith("/api/ui/dossier/AAPL")) {
        return jsonResponse({
          status: "ok",
          ticker: "AAPL",
          asOf: "2026-12-14T15:00:00Z",
          metrics: {
            marketCapUsd: null,
            marketCapFormatted: null,
            sharesOutstanding: null,
            sharesAsOf: null,
            quotePriceUsed: null,
            secRevenueFormatted: null,
            secRevenueAsOf: null,
            latestFiling: null,
          },
          institutions: { status: "ok", trackedFundsTotal: 13, holderCount: 0, holders: [] },
          insider: { status: "ok", transactions: [] },
          congress: {
            status: "ok",
            chamberStatus: { house: "available", senate: "available" },
            trades: [],
          },
          secDiff: {
            diffStatus: "unchanged",
            filingType: "10-Q",
            filedDate: "2026-11-01",
            filingUrl: "https://www.sec.gov/Archives/edgar/data/320193/aapl-10q.htm",
            priorFilingType: "10-K",
            priorFiledDate: "2025-10-31",
            riskFactorsStatus: "no_material_changes_referenced_10K",
            riskDelta: { added: 0, removed: 0, changed: 0, netNewRisks: 0 },
            added: [],
            removed: [],
            changed: [],
          },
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

    await waitFor(() => {
      expect(screen.getByText("Risk factors unchanged vs prior filing.")).toBeTruthy();
    });
    expect(screen.getByText("+0 Added")).toBeTruthy();
  });

  it("never renders synthetic or fallback rows when the dossier endpoint fails", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.startsWith("/api/stock-chart/")) return jsonResponse({ points: [] });
      if (url.startsWith("/api/v1/intelligence/sb-score")) return jsonResponse({ ticker: "NVDA", sbScore: 70 });
      if (url.startsWith("/api/ui/dossier/NVDA")) return jsonResponse({ status: "error" }, 503);
      return jsonResponse({}, 404);
    });

    render(
      <StockDetailModal
        stock={makeStock({ marketCap: "$321.0B" })}
        onClose={vi.fn()}
        onTogglePin={vi.fn()}
        onShare={vi.fn()}
      />
    );

    await waitFor(() => {
      expect(screen.getByText("No recent trades")).toBeTruthy();
    });
    expect(screen.getByText("13F institutional holdings feed unavailable.")).toBeTruthy();
    expect(screen.getByText("SEC Form 4 insider feed unavailable.")).toBeTruthy();
    expect(screen.getByText("Congressional disclosure feeds unavailable.")).toBeTruthy();
    expect(screen.queryByText(/Pershing/i)).toBeNull();
    expect(screen.queryByText(/Duquesne/i)).toBeNull();
    expect(screen.queryByText(/Scion/i)).toBeNull();
    expect(screen.queryByText(/9,876,540/)).toBeNull();
    expect(screen.queryByText("$321.0B")).toBeNull();
  });

  it("shows real /api/v1/data-status source status in Smart Money empty states instead of a blank area", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.startsWith("/api/stock-chart/")) return jsonResponse({ points: [] });
      if (url.startsWith("/api/v1/intelligence/sb-score")) return jsonResponse({ ticker: "PLTR", sbScore: 72 });
      if (url.startsWith("/api/ui/dossier/PLTR")) {
        return jsonResponse({
          status: "ok",
          ticker: "PLTR",
          asOf: "2026-12-14T15:00:00Z",
          metrics: {
            marketCapUsd: null,
            marketCapFormatted: null,
            sharesOutstanding: null,
            sharesAsOf: null,
            quotePriceUsed: null,
            secRevenueFormatted: null,
            secRevenueAsOf: null,
            latestFiling: null,
          },
          institutions: { status: "ok", trackedFundsTotal: 13, holderCount: 0, holders: [] },
          insider: { status: "ok", transactions: [] },
          congress: {
            status: "ok",
            chamberStatus: { house: "available", senate: "unavailable" },
            trades: [],
          },
          secDiff: {
            diffStatus: "unavailable",
            added: [],
            removed: [],
            changed: [],
            riskDelta: null,
          },
        });
      }
      if (url === "/api/v1/data-status") {
        return jsonResponse({
          sources: {
            sec_13f: { status: "fresh", last_successful_fetch: "2026-12-14T14:55:00Z", data_age_seconds: 300 },
            form4_insider: { status: "unavailable", last_successful_fetch: null, data_age_seconds: null },
            house_disclosures: { status: "fresh", chamberStatus: "available", last_successful_fetch: "2026-12-14T14:50:00Z", data_age_seconds: 600 },
            senate_disclosures: { status: "delayed", chamberStatus: "unavailable", last_successful_fetch: "2026-12-14T00:00:00Z", data_age_seconds: 54000 },
          },
        });
      }
      return jsonResponse({}, 404);
    });

    render(
      <StockDetailModal
        stock={makeStock({ symbol: "PLTR", name: "Palantir Technologies" })}
        onClose={vi.fn()}
        onTogglePin={vi.fn()}
        onShare={vi.fn()}
      />
    );

    await waitFor(() => {
      expect(screen.getByText("Form 4 insider trades unavailable (not yet fetched).")).toBeTruthy();
    });
    expect(screen.getByText("Senate disclosures delayed.")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Insiders (Form 4)" }));
    expect(screen.getByText("Source status: Form 4 insider trades unavailable (not yet fetched).")).toBeTruthy();
  });

  it("removes the Line/Candles chart switcher from WatchlistIntelligenceHeader", () => {
    render(
      <WatchlistIntelligenceHeader
        isSyncing={false}
        onRefresh={vi.fn()}
        marketDataUpdatedAt="2026-12-11T21:00:00.000Z"
        marketDataSource="Verified Market Feed"
        marketDataIsStale={false}
        totalStocks={42}
      />
    );

    expect(screen.queryByText(/^Candles$/i)).toBeNull();
    expect(screen.queryByText(/^Line$/i)).toBeNull();
  });
});
