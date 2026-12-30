import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { StockCard } from "./StockCard";
import type { StockTicker } from "../../types";

const SAMPLE_LRCX: StockTicker = {
  symbol: "LRCX",
  name: "Lam Research",
  price: 185.93,
  change: 6.88,
  changePercent: 3.84,
  marketCap: "$238B",
  volume: "9.4M",
  peRatio: "26.4",
  sparkline: [179.1, 180.5, 179.8, 182.2, 181.4, 184.0, 185.93],
  history: { "1D": [], "1W": [], "1M": [], "1Y": [], "ALL": [] },
  high52: 439,
  low52: 171,
  description: "Semiconductor wafer fabrication equipment.",
  category: "ai_infra",
  tags: ["Semiconductors"],
  lastUpdatedIso: "2026-12-29T12:56:00.000Z",
  quotePending: false,
};

describe("StockCard portrait (<640px phones) and inline (>=640px tablet/desktop) sparklines", () => {
  it("renders a portrait-only full-width sparkline strip alongside the inline sparkline with strictly unique SVG defs IDs", () => {
    const onSelect = vi.fn();
    const { container } = render(
      <StockCard
        stock={SAMPLE_LRCX}
        onSelect={onSelect}
        onTogglePin={vi.fn()}
        onShare={vi.fn()}
        onAiAnalyze={vi.fn()}
      />
    );

    const portraitStrip = screen.getByTestId("stock-card-portrait-sparkline-strip");
    expect(portraitStrip.className).toContain("flex");
    expect(portraitStrip.className).toContain("sm:hidden");

    const portraitSpark = screen.getByTestId("stock-card-sparkline-portrait");
    const inlineSpark = screen.getByTestId("stock-card-sparkline-inline");
    expect(portraitSpark).toBeInTheDocument();
    expect(inlineSpark).toBeInTheDocument();

    // Ensure every SVG <linearGradient> and <filter> id is unique (no duplicate IDs breaking hidden-defs browsers)
    const defNodes = Array.from(container.querySelectorAll("svg defs [id]"));
    const ids = defNodes.map((el) => el.getAttribute("id")).filter(Boolean);
    expect(ids.length).toBeGreaterThanOrEqual(6);
    expect(new Set(ids).size).toBe(ids.length);

    // Tapping portrait sparkline opens the stock dossier
    fireEvent.click(portraitSpark);
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith(SAMPLE_LRCX);
  });

  it("renders honest pending telemetry in portrait strip when quote is pending", () => {
    const pendingStock: StockTicker = {
      ...SAMPLE_LRCX,
      price: 0,
      sparkline: [],
      quotePending: true,
    };
    render(
      <StockCard
        stock={pendingStock}
        onSelect={vi.fn()}
        onTogglePin={vi.fn()}
        onShare={vi.fn()}
        onAiAnalyze={vi.fn()}
      />
    );

    const portraitSpark = screen.getByTestId("stock-card-sparkline-portrait");
    expect(portraitSpark).toHaveTextContent(/Quote delayed/i);
  });
});
