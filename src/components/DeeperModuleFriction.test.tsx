import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { getRouteFromLocation, resolveLabsLegacyRedirect, ROUTE_MAP } from "../app/router";
import { NotFoundPage } from "./NotFoundPage";
import { CommandPalette } from "./CommandPalette";
import { StockDetailModal } from "./StockDetailModal";
import { StockCard } from "../features/market/StockCard";
import { BloombergTerminalModal } from "./BloombergTerminalModal";
import { CreditBuildingHub } from "../features/portfolio/CreditBuildingHub";
import {
  CmbsPrivateCreditRadar,
  DEFAULT_PRIVATE_CREDIT_ALL_IN_YIELD_PCT,
} from "../features/credit/CmbsPrivateCreditRadar";
import { NewsHub } from "../features/intelligence/NewsHub";
import { Footer } from "./Footer";
import { EDUCATION_TRACKS } from "../features/education/educationCatalog";
import type { StockTicker } from "../types";

// Stub ResizeObserver & scrollIntoView for jsdom
class MockResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
if (typeof globalThis.ResizeObserver === "undefined") {
  (globalThis as any).ResizeObserver = MockResizeObserver;
}
if (typeof Element !== "undefined" && !Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = () => {};
}

const SAMPLE_LIVE_NVDA: StockTicker = {
  symbol: "NVDA",
  name: "NVIDIA Corporation",
  price: 120.0,
  change: 1.5,
  changePercent: 1.27,
  marketCap: "",
  volume: "42.1M",
  peRatio: "48.2",
  sparkline: [118, 119, 120],
  history: { "1D": [], "1W": [], "1M": [], "1Y": [], "ALL": [] },
  high52: 145,
  low52: 85,
  description: "AI compute and GPU platform.",
  category: "ai_infra",
  tags: ["AI", "Semiconductors"],
  lastUpdatedIso: new Date().toISOString(),
  quotePending: false,
};

describe("Client routing: direct links, redirects, ticker/stock cold open, and 404 state", () => {
  afterEach(() => {
    window.history.pushState({}, "", "/");
  });

  it("redirects /markets -> /watchlist and /shop -> /merch", () => {
    expect(resolveLabsLegacyRedirect("/markets")).toBe("/watchlist");
    expect(resolveLabsLegacyRedirect("/shop")).toBe("/merch");

    window.history.pushState({}, "", "/markets");
    expect(getRouteFromLocation().tab).toBe("watchlist");

    window.history.pushState({}, "", "/shop");
    expect(getRouteFromLocation().tab).toBe("pricing");
  });

  it("opens ticker dossier cold for both /ticker/:symbol and /stock/:symbol", () => {
    window.history.pushState({}, "", "/ticker/nvda");
    const tickerRoute = getRouteFromLocation();
    expect(tickerRoute.tab).toBe("watchlist");
    expect(tickerRoute.stockSymbol).toBe("NVDA");

    window.history.pushState({}, "", "/stock/ant");
    const stockRoute = getRouteFromLocation();
    expect(stockRoute.tab).toBe("watchlist");
    expect(stockRoute.stockSymbol).toBe("ANT");
  });

  it("returns tab='not_found' for unknown paths and removed dead routes (/podcasts, /watch, /apple-watch)", () => {
    for (const badPath of ["/unknown-page-404", "/podcasts", "/watch", "/apple-watch"]) {
      window.history.pushState({}, "", badPath);
      const route = getRouteFromLocation();
      expect(route.tab, `Expected ${badPath} to return not_found`).toBe("not_found");
    }
  });

  it("renders NotFoundPage with honest 404 message and working navigation buttons", () => {
    const onSelectTab = vi.fn();
    render(<NotFoundPage requestedPath="/does-not-exist" onSelectTab={onSelectTab} />);

    expect(screen.getByTestId("not-found-page")).toBeInTheDocument();
    expect(screen.getByText(/HTTP 404/i)).toBeInTheDocument();
    expect(screen.getByText("/does-not-exist")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /what changed home/i }));
    expect(onSelectTab).toHaveBeenCalledWith("what_changed");
  });

  it("resolves /terminal cleanly, relocates AI & Tech under Education, and moves Defense & The Bloc to Footer", () => {
    expect(ROUTE_MAP["/terminal"]).toBe("watchlist");
    window.history.pushState({}, "", "/terminal");
    const termRoute = getRouteFromLocation();
    expect(termRoute.tab).toBe("watchlist");
    expect(termRoute.isTerminalOpen).toBe(true);

    expect(EDUCATION_TRACKS.some((t) => t.id === "ai_revolution")).toBe(true);

    const onSelectTab = vi.fn();
    render(
      <Footer
        onSelectTab={onSelectTab}
        onOpenLinktree={vi.fn()}
        onOpenDataStatus={vi.fn()}
      />
    );
    const defenseLink = screen.getByRole("link", { name: /defense & aerospace/i });
    expect(defenseLink).toHaveAttribute("href", "/war-gov-ufo");
    const blocLink = screen.getByRole("link", { name: /the bloc/i });
    expect(blocLink).toHaveAttribute("href", "/bloc");
  });
});

describe("Item 5 UI fixes: CommandPalette auto-close, StockDetailModal timeframe delta, Credit 10.35%, CAP hiding & News stale badge", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("CommandPalette closes immediately on ticker click and on Enter key", () => {
    const onClose = vi.fn();
    const onSelectStock = vi.fn();
    const onSelectTab = vi.fn();

    const { rerender } = render(
      <CommandPalette
        isOpen={true}
        onClose={onClose}
        onSelectTab={onSelectTab}
        onSelectStock={onSelectStock}
        stocks={[SAMPLE_LIVE_NVDA]}
      />
    );

    const input = screen.getByPlaceholderText(/search tickers/i);
    fireEvent.change(input, { target: { value: "NVDA" } });

    const nvdaOption = screen.getByTestId("command-item-stock-NVDA");
    fireEvent.click(nvdaOption);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onSelectStock).toHaveBeenCalledWith(SAMPLE_LIVE_NVDA);

    onClose.mockClear();
    onSelectStock.mockClear();
    rerender(
      <CommandPalette
        isOpen={true}
        onClose={onClose}
        onSelectTab={onSelectTab}
        onSelectStock={onSelectStock}
        stocks={[SAMPLE_LIVE_NVDA]}
      />
    );

    fireEvent.change(screen.getByPlaceholderText(/search tickers/i), {
      target: { value: "NVDA" },
    });
    fireEvent.keyDown(screen.getByPlaceholderText(/search tickers/i), { key: "Enter" });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onSelectStock).toHaveBeenCalledWith(SAMPLE_LIVE_NVDA);
  });

  it("StockDetailModal clicking 1M highlights 1M and updates dollar & percent delta to the 1M window", async () => {
    global.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/stock-chart/NVDA") && url.includes("range=1M")) {
        return new Response(
          JSON.stringify({
            symbol: "NVDA",
            range: "1M",
            points: [
              { time: "2026-11-17", price: 100.0 },
              { time: "2026-12-01", price: 112.5 },
              { time: "2026-12-17", price: 120.0 },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.includes("/api/stock-chart/NVDA")) {
        return new Response(
          JSON.stringify({
            symbol: "NVDA",
            range: "1D",
            points: [
              { time: "09:30", price: 118.5 },
              { time: "16:00", price: 120.0 },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.includes("/api/v1/intelligence/sb-score")) {
        return new Response(JSON.stringify({ sbScore: 78, factorBreakdown: {} }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.includes("/api/ui/dossier/NVDA")) {
        return new Response(
          JSON.stringify({
            metrics: { marketCapFormatted: "$2.95T" },
            secDiff: { diffStatus: "unchanged", added: [], removed: [], changed: [] },
            institutions: { status: "ok", holders: [] },
            insider: { status: "ok", transactions: [] },
            congress: { status: "ok", trades: [] },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({ sources: {} }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    render(
      <StockDetailModal
        stock={SAMPLE_LIVE_NVDA}
        onClose={vi.fn()}
        onTogglePin={vi.fn()}
        onShare={vi.fn()}
      />
    );

    const tab1D = screen.getByRole("tab", { name: "1D" });
    const tab1M = screen.getByRole("tab", { name: "1M" });
    expect(tab1D).toHaveAttribute("aria-selected", "true");
    expect(tab1M).toHaveAttribute("aria-selected", "false");
    expect(screen.getByTestId("stock-header-delta")).toHaveTextContent("+$1.50 (+1.27%)");

    fireEvent.click(tab1M);
    expect(tab1M).toHaveAttribute("aria-selected", "true");
    expect(tab1D).toHaveAttribute("aria-selected", "false");

    await waitFor(() => {
      expect(screen.getByTestId("stock-header-delta")).toHaveTextContent("+$20.00 (+20.00%)");
    });
    expect(screen.getByTestId("stock-header-timeframe-label")).toHaveTextContent("Past 1M");
  });

  it("reconciles /credit-hub Private Credit yield to one shared 10.35% constant (no 10.5% mismatch)", () => {
    expect(DEFAULT_PRIVATE_CREDIT_ALL_IN_YIELD_PCT).toBe(10.35);

    const { container: hubContainer } = render(<CreditBuildingHub />);
    expect(hubContainer.textContent).toContain("10.35%");
    expect(hubContainer.textContent).not.toContain("10.5%");

    const { container: radarContainer } = render(<CmbsPrivateCreditRadar />);
    expect(radarContainer.textContent).toContain("10.35%");
    expect(radarContainer.textContent).not.toContain("10.5%");
  });

  it("hides blank CAP field on StockCard and hides blank Market Cap on BloombergTerminalModal DES view", () => {
    const { rerender } = render(
      <StockCard
        stock={{ ...SAMPLE_LIVE_NVDA, marketCap: "" }}
        onTogglePin={vi.fn()}
        onSelect={vi.fn()}
        onShare={vi.fn()}
        onAiAnalyze={vi.fn()}
      />
    );
    expect(screen.queryByText(/^CAP$/i)).not.toBeInTheDocument();
    expect(screen.getByTestId("stock-card-quote-session")).toBeInTheDocument();

    rerender(
      <StockCard
        stock={{ ...SAMPLE_LIVE_NVDA, marketCap: "$2.95T" }}
        onTogglePin={vi.fn()}
        onSelect={vi.fn()}
        onShare={vi.fn()}
        onAiAnalyze={vi.fn()}
      />
    );
    expect(screen.getByText(/^CAP$/i)).toBeInTheDocument();
    expect(screen.getByText("$2.95T")).toBeInTheDocument();

    global.fetch = vi.fn(async () =>
      new Response(JSON.stringify({ metrics: {} }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    ) as typeof fetch;

    render(
      <BloombergTerminalModal
        isOpen={true}
        onClose={vi.fn()}
        stocks={[{ ...SAMPLE_LIVE_NVDA, marketCap: "" }]}
        selectedStock={{ ...SAMPLE_LIVE_NVDA, marketCap: "" }}
      />
    );
    expect(screen.queryByText(/Market Capitalization/i)).not.toBeInTheDocument();
  });

  it("NewsHub renders visible stale badge with age when /api/v1/data-status marks news stale", async () => {
    global.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/api/v1/data-status")) {
        return new Response(
          JSON.stringify({
            sources: {
              news: {
                status: "stale",
                stale: true,
                data_age_seconds: 7200,
                updated_at: "2026-12-17T02:00:00Z",
              },
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({ articles: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    render(<NewsHub />);

    const badge = await screen.findByTestId("news-stale-badge");
    expect(badge).toBeInTheDocument();
    expect(badge.textContent).toMatch(/STALE FEED/i);
    expect(badge.textContent).toMatch(/2h old/i);
  });
});
