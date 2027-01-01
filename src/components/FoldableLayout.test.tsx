import React from "react";
import fs from "node:fs";
import path from "node:path";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { Header } from "./Header";
import { TopNavbar } from "./TopNavbar";
import { BottomNav } from "./BottomNav";
import { WhatChangedHome } from "./WhatChangedHome";
import { EducationHub } from "../features/education/EducationHub";
import { StockDetailModal } from "./StockDetailModal";
import type { StockTicker } from "../types";

const SAMPLE_STOCK: StockTicker = {
  symbol: "NVDA",
  name: "NVIDIA Corp.",
  price: 140.25,
  change: 2.1,
  changePercent: 1.52,
  category: "tsunami",
  sparkline: [138, 139, 140.25],
  history: {
    "1D": [
      { time: "09:30", price: 138.15 },
      { time: "16:00", price: 140.25 },
    ],
    "1W": [],
    "1M": [],
    "1Y": [],
    ALL: [],
  },
  marketCap: "$3.4T",
  high52: 150,
  low52: 90,
  volume: "42M",
  description: "AI compute",
  tags: ["AI"],
  isPinned: false,
};

function setViewport(
  width: number,
  height: number,
  opts?: { horizontalSegments?: number; verticalSegments?: number }
) {
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    writable: true,
    value: width,
  });
  Object.defineProperty(window, "innerHeight", {
    configurable: true,
    writable: true,
    value: height,
  });

  const hSeg = opts?.horizontalSegments ?? 1;
  const vSeg = opts?.verticalSegments ?? 1;

  Object.defineProperty(window, "matchMedia", {
    configurable: true,
    writable: true,
    value: vi.fn((query: string) => {
      const normalized = query.replace(/\s+/g, " ").trim();
      let matches = false;
      if (normalized.includes("horizontal-viewport-segments: 2")) {
        matches = hSeg === 2;
      } else if (normalized.includes("vertical-viewport-segments: 2")) {
        matches = vSeg === 2;
      } else if (normalized.includes("max-height: 500px")) {
        matches = height <= 500;
      } else if (normalized.includes("min-width: 900px")) {
        matches = width >= 900;
      } else if (
        normalized.includes("min-width: 840px") &&
        normalized.includes("min-height: 900px")
      ) {
        matches = width >= 840 && height >= 900;
      } else if (normalized.includes("min-width: 768px")) {
        matches = width >= 768;
      }
      return {
        matches,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      };
    }),
  });
}

describe("Foldable, dual-screen viewport segments, and landscape phone layouts", () => {
  const tokensCssPath = path.resolve(process.cwd(), "src/styles/design-tokens.css");
  const tokensCss = fs.readFileSync(tokensCssPath, "utf8");

  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("defines viewport-segment media queries, hinge-safe env() spacing, two-pane breakpoints, landscape rules, and Credit Hub terminal frames in design-tokens.css", () => {
    expect(tokensCss).toContain("@media (horizontal-viewport-segments: 2)");
    expect(tokensCss).toContain("@media (vertical-viewport-segments: 2)");
    expect(tokensCss).toContain("env(viewport-segment-width 0 0");
    expect(tokensCss).toContain("env(viewport-segment-left 1 0");
    expect(tokensCss).toContain("env(viewport-segment-top 0 1");
    expect(tokensCss).toContain("env(viewport-segment-height 0 0");
    expect(tokensCss).toContain("@media (min-width: 900px), (min-width: 840px) and (min-height: 900px)");
    expect(tokensCss).toContain("@media (max-height: 500px)");
    expect(tokensCss).toContain(".sb-fold-two-pane");
    expect(tokensCss).toContain(".sb-fold-pane-left");
    expect(tokensCss).toContain(".sb-fold-pane-right");
    expect(tokensCss).toContain(".sb-fold-bottom-nav");
    expect(tokensCss).toContain(".sb-fold-header");
    expect(tokensCss).toContain(".sb-terminal-frame");
    expect(tokensCss).toContain("border-radius: 0 !important");
  });

  it("390x844 folded: preserves single-column mobile layout, reachable BottomNav, and zero regressions", async () => {
    setViewport(390, 844);

    expect(window.matchMedia("(min-width: 900px)").matches).toBe(false);
    expect(window.matchMedia("(horizontal-viewport-segments: 2)").matches).toBe(false);
    expect(window.matchMedia("(max-height: 500px)").matches).toBe(false);

    const { container } = render(
      <>
        <Header
          onOpenSearch={vi.fn()}
          onOpenAiAssistant={vi.fn()}
          onOpenLinktree={vi.fn()}
          onOpenShare={vi.fn()}
          onOpenAuth={vi.fn()}
          onOpenBloombergTerminal={vi.fn()}
        />
        <EducationHub onSelectTab={vi.fn()} />
        <BottomNav activeTab="education" onSelectTab={vi.fn()} />
      </>
    );

    const bottomNav = screen.getByRole("navigation", { name: /mobile bottom navigation/i });
    expect(bottomNav).toBeInTheDocument();
    expect(bottomNav.className).toContain("sb-fold-bottom-nav");
    expect(bottomNav.className).toContain("left-1/2");
    expect(bottomNav.className).toContain("-translate-x-1/2");
    expect(bottomNav.className).not.toContain("md:right-6");

    const eduTwoPane = screen.getByTestId("education-two-pane");
    expect(eduTwoPane.className).toContain("sb-fold-two-pane");
    expect(screen.getByTestId("education-lesson-pane").className).toContain("sb-fold-detail-pane");
    expect(container.querySelector(".sb-terminal-frame")).not.toBeNull();
  });

  it("884x1104 unfolded: renders two-pane layouts with Credit Hub terminal frames across Ticker Dossier, What Changed, and Education Hub", async () => {
    setViewport(884, 1104);
    expect(window.matchMedia("(min-width: 840px) and (min-height: 900px)").matches).toBe(true);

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
      return new Response(JSON.stringify({ filings: [], funds: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });

    // 1. What Changed two-pane: feed list left, selected filing detail right
    const { unmount: unmountHome } = render(
      <WhatChangedHome
        stocks={[SAMPLE_STOCK]}
        onSelectStock={vi.fn()}
        onSelectTickerSymbol={vi.fn()}
      />
    );

    await waitFor(() => {
      expect(screen.getByTestId("what-changed-two-pane")).toBeInTheDocument();
    });
    expect(screen.getByTestId("what-changed-feed-pane").className).toContain("sb-fold-pane-left");
    const detailPane = screen.getByTestId("what-changed-detail-pane");
    expect(detailPane.className).toContain("sb-fold-pane-right");
    expect(detailPane.querySelector(".sb-terminal-frame")).not.toBeNull();
    expect(detailPane.textContent).toContain("$NVDA");

    // Hovering AAPL row updates the right-hand filing detail pane
    fireEvent.mouseEnter(screen.getByText("AAPL").closest("button")!);
    expect(detailPane.textContent).toContain("$AAPL");
    expect(detailPane.textContent).toContain("Form 10-Q");
    unmountHome();

    // 2. Education Hub two-pane: track list left, lesson preview right
    const { unmount: unmountEdu } = render(<EducationHub onSelectTab={vi.fn()} />);
    expect(screen.getByTestId("education-track-list-pane").className).toContain("sb-fold-pane-left");
    const lessonPane = screen.getByTestId("education-lesson-pane");
    expect(lessonPane.className).toContain("sb-fold-pane-right");
    expect(lessonPane.querySelector(".sb-terminal-frame")).not.toBeNull();
    expect(lessonPane.textContent).toContain("1. What AI Actually Is, and What It Is Not");

    const glossaryLink = screen
      .getAllByRole("link")
      .find((a) => a.getAttribute("href") === "/education/ai-glossary")!;
    fireEvent.mouseEnter(glossaryLink);
    expect(lessonPane.textContent).toContain("AI Glossary");
    unmountEdu();

    // 3. Ticker Dossier two-pane: SB Score & chart left, SEC Risk Diff & Smart Money right
    render(
      <StockDetailModal
        stock={SAMPLE_STOCK}
        onClose={vi.fn()}
        onTogglePin={vi.fn()}
        onShare={vi.fn()}
      />
    );

    const dialog = screen.getByRole("dialog", { name: /NVDA Ticker Dossier/i });
    expect(dialog.className).toContain("sb-fold-modal-dialog");
    expect(dialog.querySelector(".sb-terminal-frame.sb-fold-modal-panel")).not.toBeNull();
    expect(screen.getByTestId("dossier-two-pane").className).toContain("sb-fold-two-pane");
    const leftPane = screen.getByTestId("dossier-pane-left");
    const rightPane = screen.getByTestId("dossier-pane-right");
    expect(leftPane.className).toContain("sb-fold-pane-left");
    expect(rightPane.className).toContain("sb-fold-pane-right");
    expect(leftPane.textContent).toMatch(/SB Score/i);
    expect(rightPane.textContent).toMatch(/SEC Risk Diff/i);
    expect(rightPane.textContent).toMatch(/Smart Money/i);
  });

  it("1812x2176 dual-screen segments: matches horizontal-viewport-segments: 2 and isolates left/right panes around the hinge", () => {
    setViewport(1812, 2176, { horizontalSegments: 2 });
    expect(window.matchMedia("(horizontal-viewport-segments: 2)").matches).toBe(true);
    expect(window.matchMedia("(min-width: 900px)").matches).toBe(true);

    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({}), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );

    render(
      <StockDetailModal
        stock={SAMPLE_STOCK}
        onClose={vi.fn()}
        onTogglePin={vi.fn()}
        onShare={vi.fn()}
      />
    );

    const twoPane = screen.getByTestId("dossier-two-pane");
    expect(twoPane.className).toContain("sb-fold-two-pane");
    expect(screen.getByTestId("dossier-pane-left").className).toContain("sb-fold-pane-left");
    expect(screen.getByTestId("dossier-pane-right").className).toContain("sb-fold-pane-right");
  });

  it("844x390 landscape phone: activates max-height 500px hooks to shrink header and keep bottom nav compact & reachable", () => {
    setViewport(844, 390);
    expect(window.matchMedia("(max-height: 500px)").matches).toBe(true);
    expect(window.matchMedia("(min-width: 900px)").matches).toBe(false);
    expect(window.matchMedia("(min-width: 840px) and (min-height: 900px)").matches).toBe(false);

    const { container } = render(
      <>
        <Header
          onOpenSearch={vi.fn()}
          onOpenAiAssistant={vi.fn()}
          onOpenLinktree={vi.fn()}
          onOpenShare={vi.fn()}
          onOpenAuth={vi.fn()}
          onOpenBloombergTerminal={vi.fn()}
        />
        <TopNavbar activeTab="what_changed" onSelectTab={vi.fn()} />
        <BottomNav activeTab="what_changed" onSelectTab={vi.fn()} />
      </>
    );

    const headerEl = container.querySelector("header.sb-fold-header");
    expect(headerEl).not.toBeNull();
    expect(headerEl?.querySelector(".sb-fold-header-inner")).not.toBeNull();
    expect(headerEl?.querySelector(".sb-fold-header-sub")).not.toBeNull();

    const topNav = screen.getByRole("navigation", { name: /desktop top navigation/i });
    expect(topNav.className).toContain("sb-fold-top-nav");

    const bottomNav = screen.getByRole("navigation", { name: /mobile bottom navigation/i });
    expect(bottomNav.className).toContain("sb-fold-bottom-nav");
    const dockBtns = bottomNav.querySelectorAll(".sb-fold-dock-btn");
    expect(dockBtns.length).toBe(5);
  });
});
