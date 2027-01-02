// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { Header } from "./Header";
import { WatchlistIntelligenceHeader } from "./WatchlistIntelligenceHeader";
import { useMarketStore } from "../stores/marketStore";

describe("Data Status Single Truth Source (Header + WatchlistIntelligenceHeader)", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    useMarketStore.setState({
      marketDataUpdatedAt: null,
      marketDataIsStale: false,
      sharedDataStatus: null,
      sharedDataStatusError: false,
      sharedDataStatusLoading: true,
    });
  });

  afterEach(() => {
    cleanup();
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("NEVER contradicts Data status unavailable in Header with LIVE FRESH in WatchlistIntelligenceHeader", async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error("Network error")) as unknown as typeof fetch;

    render(
      <>
        <Header
          onOpenSearch={vi.fn()}
          onOpenAiAssistant={vi.fn()}
          onOpenLinktree={vi.fn()}
          onOpenShare={vi.fn()}
          onOpenAuth={vi.fn()}
          onOpenDataStatus={vi.fn()}
        />
        <WatchlistIntelligenceHeader
          isSyncing={false}
          onRefresh={vi.fn()}
          marketDataUpdatedAt={new Date().toISOString()}
          marketDataSource="Third-party market data feed"
          marketDataIsStale={false}
          totalStocks={109}
        />
      </>
    );

    await waitFor(() => {
      const headerStatusBtn = screen.getByRole("button", { name: /data feed status/i });
      expect(headerStatusBtn).toHaveAttribute("data-status-severity", "unavailable");
    });

    const watchlistBadge = screen.getByTestId("watchlist-freshness-badge");
    expect(watchlistBadge).toHaveAttribute("data-freshness-severity", "unavailable");
    expect(watchlistBadge.textContent).toContain("STATUS UNAVAILABLE");
    expect(watchlistBadge.textContent).not.toContain("LIVE FRESH");
  });

  it("shows unified LIVE FRESH when /api/v1/data-status verifies market feed is fresh", async () => {
    const nowIso = new Date().toISOString();
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        market: {
          updated_at: nowIso,
          last_successful_fetch: nowIso,
          source: "Third-party market data feed",
          status: "fresh",
          stale: false,
          data_age_seconds: 12,
        },
        sec: {
          updated_at: nowIso,
          last_successful_fetch: nowIso,
          source: "SEC EDGAR",
          status: "fresh",
          stale: false,
          data_age_seconds: 12,
        },
        server_time: nowIso,
      }),
    }) as unknown as typeof fetch;

    render(
      <>
        <Header
          onOpenSearch={vi.fn()}
          onOpenAiAssistant={vi.fn()}
          onOpenLinktree={vi.fn()}
          onOpenShare={vi.fn()}
          onOpenAuth={vi.fn()}
          onOpenDataStatus={vi.fn()}
        />
        <WatchlistIntelligenceHeader
          isSyncing={false}
          onRefresh={vi.fn()}
          marketDataUpdatedAt={nowIso}
          marketDataSource="Third-party market data feed"
          marketDataIsStale={false}
          totalStocks={109}
        />
      </>
    );

    await waitFor(() => {
      const headerStatusBtn = screen.getByRole("button", { name: /data feed status/i });
      expect(headerStatusBtn).toHaveAttribute("data-status-severity", "fresh");
    });

    const watchlistBadge = screen.getByTestId("watchlist-freshness-badge");
    expect(watchlistBadge).toHaveAttribute("data-freshness-severity", "fresh");
    expect(watchlistBadge.textContent).toContain("LIVE FRESH");
  });
});
