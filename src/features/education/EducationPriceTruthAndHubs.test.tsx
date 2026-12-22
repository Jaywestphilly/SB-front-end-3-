// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { AiBasicsHub, STOCK_BLOC_AGENT_PRICES } from "./AiBasicsHub";
import { InvestopediaTab } from "./InvestopediaTab";
import { PlaybooksHub } from "./PlaybooksHub";
import { ProductStorePricing } from "../../components/ProductStorePricing";
import { AiRevolutionHub } from "../research/AiRevolutionHub";
import { RealEstateHub } from "../portfolio/RealEstateHub";
import { CreditBuildingHub } from "../portfolio/CreditBuildingHub";
import {
  CmbsPrivateCreditRadar,
  CMBS_DELINQUENCY_RATES,
  CREDIT_YIELD_SPECTRUM,
  TOKENIZED_RWA_CREDIT,
  DEFAULT_PRIVATE_CREDIT_ALL_IN_YIELD_PCT,
} from "../credit/CmbsPrivateCreditRadar";
import { REAL_ESTATE_STRATEGIES } from "../../data/realestate";
import { PRICED_ENDPOINTS } from "../../../server/x402PaymentService";

if (typeof globalThis.ResizeObserver === "undefined") {
  (globalThis as any).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}
if (typeof Element !== "undefined" && !Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = () => {};
}

describe("Education Price Truth, Last Updated Stamps, Tools Count, Real Estate Formatting & Credit Hub Empty Charts", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    cleanup();
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
    window.history.pushState({}, "", "/");
  });

  it("1. AI Basics prices match live PRICED_ENDPOINTS x402 catalog exactly with zero invented products", () => {
    const routeToExpectedPrice: Record<string, string> = {
      "GET /api/v1/intelligence/verdict": PRICED_ENDPOINTS.verdict.priceDisplay,
      "GET /api/v1/intelligence/filing-ping": PRICED_ENDPOINTS.filing_ping.priceDisplay,
      "GET /api/v1/market/quote-fresh": PRICED_ENDPOINTS.quote_fresh.priceDisplay,
      "GET /api/v1/market/quote": PRICED_ENDPOINTS.market_data.priceDisplay,
      "GET /api/v1/intelligence/changes": PRICED_ENDPOINTS.intelligence_changes.priceDisplay,
      "POST /api/v1/receipts/attest": PRICED_ENDPOINTS.receipts_attest.priceDisplay,
      "GET /api/v1/intelligence/sb-score": PRICED_ENDPOINTS.sb_score.priceDisplay,
      "POST /api/v1/sec/analyst": PRICED_ENDPOINTS.sec_job.priceDisplay,
      "GET /api/v1/signals/8k": PRICED_ENDPOINTS.signals_8k.priceDisplay,
      "POST /api/v1/intelligence/watch": PRICED_ENDPOINTS.watch.priceDisplay,
      "GET /api/v1/intelligence/earnings-pack": PRICED_ENDPOINTS.earnings_pack.priceDisplay,
      "GET /api/v1/data/sec": PRICED_ENDPOINTS.sec_13f_intel.priceDisplay,
      "GET /api/v1/data/insider": PRICED_ENDPOINTS.data_insider.priceDisplay,
      "GET /api/v1/data/congress": PRICED_ENDPOINTS.data_congress.priceDisplay,
      "GET /api/v1/signals/daily-triggers": "Free",
    };

    expect(STOCK_BLOC_AGENT_PRICES.length).toBe(Object.keys(routeToExpectedPrice).length);
    for (const row of STOCK_BLOC_AGENT_PRICES) {
      expect(routeToExpectedPrice[row.route], `Unexpected route in AI Basics: ${row.route}`).toBeDefined();
      expect(row.price).toBe(routeToExpectedPrice[row.route]);
    }

    const { container } = render(<AiBasicsHub onSelectTab={vi.fn()} />);
    expect(container.textContent).toContain("GET /api/v1/intelligence/verdict");
    expect(container.textContent).toContain("$0.005");
    expect(container.textContent).toContain("POST /api/v1/receipts/attest");
    for (const invented of ["Stock Lookup", "Market Overview", "SEC Filings", "AI Analyst", "Options Chain", "$0.03", "$0.25"]) {
      expect(container.textContent).not.toContain(invented);
    }
  });

  it("2. Displays visible Last updated stamps on Investopedia, Books, and Pricing (and removes invented Gumroad links)", () => {
    const { container: invContainer } = render(<InvestopediaTab />);
    expect(invContainer.textContent).toMatch(/Last updated:/i);
    expect(invContainer.textContent).toContain("RSI = 100 - (100 /");
    expect(invContainer.textContent).toContain("MACD Line = 12-Day EMA - 26-Day EMA");
    cleanup();

    const { container: pricingContainer } = render(<ProductStorePricing onSelectTab={vi.fn()} />);
    expect(pricingContainer.textContent).toMatch(/Last updated:/i);
    cleanup();

    const { container: playbooksContainer } = render(<PlaybooksHub onSelectTab={vi.fn()} />);
    expect(playbooksContainer.textContent?.match(/Last updated:/gi)?.length).toBeGreaterThanOrEqual(2);
    expect(playbooksContainer.textContent).not.toContain("gumroad.com");
  });

  it("3. Fixes AI Tools Directory count badge so it matches the actual 15 rendered tools", () => {
    render(<AiRevolutionHub initialTab="tools" />);
    expect(screen.getByText("15 Essential Tools")).toBeInTheDocument();
    expect(screen.queryByText("14 Essential Tools")).not.toBeInTheDocument();
  });

  it("4. Fixes Real Estate negative cash flow formatting (-$ instead of $-), strategy subtraction formulas, and empty macro state", async () => {
    expect(REAL_ESTATE_STRATEGIES[0].keyFormula).toContain("Total Mortgage - Rental Income");
    expect(REAL_ESTATE_STRATEGIES[1].keyFormula).toContain("(75% ARV) - Initial Purchase");

    globalThis.fetch = vi.fn(async () =>
      new Response(JSON.stringify({ error: "FRED_API_KEY is not configured." }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      })
    ) as typeof fetch;

    window.history.pushState({}, "", "/real-estate/calculator");
    const { container } = render(<RealEstateHub reitStocks={[]} onSelectStock={vi.fn()} />);

    // Default calculator inputs yield positive cash flow (+$...)
    const monthlyEl = screen.getByTestId("real-estate-monthly-cashflow");
    const annualEl = screen.getByTestId("real-estate-annual-cashflow");
    expect(monthlyEl.textContent).toMatch(/^\+\$\d/);

    // Lower monthly rent so cash flow turns negative — must render -$..., never $-...
    const numberInputs = container.querySelectorAll('input[type="number"]');
    expect(numberInputs.length).toBeGreaterThanOrEqual(2);
    fireEvent.change(numberInputs[1], { target: { value: "2000" } });

    expect(monthlyEl.textContent).toMatch(/^-\$\d/);
    expect(monthlyEl.textContent).not.toContain("$-");
    expect(annualEl.textContent).toMatch(/\(-\$\d/);
    expect(annualEl.textContent).not.toContain("$-");
    cleanup();

    // Live macro tab shows honest empty state on 401 rather than blank "%" / "K"
    window.history.pushState({}, "", "/real-estate/live_macro");
    render(<RealEstateHub reitStocks={[]} onSelectStock={vi.fn()} />);

    await waitFor(() => {
      expect(screen.getByTestId("real-estate-macro-empty-state")).toBeInTheDocument();
    });
  });

  it("5. Renders honest empty charts in Credit Hub with zero synthetic CMBS/yield/RWA data while preserving 10.35% calculator default", async () => {
    expect(CMBS_DELINQUENCY_RATES).toEqual([]);
    expect(CREDIT_YIELD_SPECTRUM).toEqual([]);
    expect(TOKENIZED_RWA_CREDIT).toEqual([]);
    expect(DEFAULT_PRIVATE_CREDIT_ALL_IN_YIELD_PCT).toBe(10.35);

    const { container: radarContainer } = render(<CmbsPrivateCreditRadar />);
    expect(screen.getByTestId("credit-cmbs-delinquency-empty-chart")).toBeInTheDocument();
    expect(screen.getByTestId("credit-yield-spectrum-empty-chart")).toBeInTheDocument();
    expect(screen.getByTestId("credit-rwa-empty-state")).toBeInTheDocument();
    expect(radarContainer.textContent).toContain("10.35%");

    for (const synthetic of ["7.85%", "5.92%", "4.60%", "3.42%", "0.72%", "$580M", "$420M", "Live Oracle Sync", "Live Trepp & Index Feeds"]) {
      expect(radarContainer.textContent).not.toContain(synthetic);
    }
    cleanup();

    globalThis.fetch = vi.fn(async () =>
      new Response(JSON.stringify({ error: "FRED_API_KEY is not configured." }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      })
    ) as typeof fetch;

    window.history.pushState({}, "", "/credit/live_macro");
    render(<CreditBuildingHub />);

    await waitFor(() => {
      expect(screen.getByTestId("credit-macro-empty-state")).toBeInTheDocument();
    });
  });
});
