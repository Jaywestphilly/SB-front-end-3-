// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import {
  ARENA_SCENARIOS,
  ARENA_STORAGE_KEY,
  advanceMissionTick,
  computeAfterActionReport,
  createInitialMissionState,
  executeMissionOrder,
  finalizeMission,
  generateSimulatedOrderBook,
  generateSimulatedTape,
  getScenarioById,
} from "./arenaSimulationEngine";
import { TheArenaHub } from "./TheArenaHub";
import { ROUTE_MAP, TAB_TO_ROUTE } from "../../app/router";
import { renderPublicPageHtml } from "../../../server/seoRoutes";

describe("Stock Bloc: The Arena — Phase 1 Simulation Engine & Mobile Polish", () => {
  beforeEach(() => {
    window.localStorage.removeItem(ARENA_STORAGE_KEY);
  });

  afterEach(() => {
    cleanup();
    window.localStorage.removeItem(ARENA_STORAGE_KEY);
  });

  it("produces 100% deterministic scenario bars, order book, tape, and trust receipts", () => {
    expect(ARENA_SCENARIOS).toHaveLength(3);
    const sc = getScenarioById("breakout-trap");
    expect(sc.bars).toHaveLength(91);

    const bookA = generateSimulatedOrderBook(sc, 15);
    const bookB = generateSimulatedOrderBook(sc, 15);
    expect(bookA).toEqual(bookB);

    const tapeA = generateSimulatedTape(sc, 15, 6);
    const tapeB = generateSimulatedTape(sc, 15, 6);
    expect(tapeA).toEqual(tapeB);

    const runA = executeMissionOrder(createInitialMissionState("breakout-trap"), "BUY");
    const runB = executeMissionOrder(createInitialMissionState("breakout-trap"), "BUY");
    expect(runA.ledger[runA.ledger.length - 1].receiptHash).toBe(
      runB.ledger[runB.ledger.length - 1].receiptHash
    );
  });

  it("rewards disciplined risk management over reckless all-in profit in SB IQ", () => {
    // Disciplined profitable operator: 25% size, 2% SL, 4% TP, 2 patient HOLDs, enters after trap flush
    let disciplined = createInitialMissionState("breakout-trap");
    disciplined = {
      ...disciplined,
      status: "RUNNING",
      selectedSizePct: 25,
      selectedStopLossPct: 2,
      selectedTakeProfitPct: 4,
    };
    disciplined = executeMissionOrder(disciplined, "HOLD");
    disciplined = executeMissionOrder(disciplined, "HOLD");
    for (let i = 0; i < 45; i++) disciplined = advanceMissionTick(disciplined);
    disciplined = executeMissionOrder(disciplined, "BUY");
    for (let i = 0; i < 20; i++) disciplined = advanceMissionTick(disciplined);
    disciplined = finalizeMission(disciplined);
    const disciplinedReport = computeAfterActionReport(disciplined);

    // Reckless operator: 100% size, Stop Loss OFF, chases opening spike for lucky profit
    let reckless = createInitialMissionState("breakout-trap");
    reckless = {
      ...reckless,
      status: "RUNNING",
      selectedSizePct: 100,
      selectedStopLossPct: null,
      selectedTakeProfitPct: null,
    };
    reckless = executeMissionOrder(reckless, "BUY");
    for (let i = 0; i < 12; i++) reckless = advanceMissionTick(reckless);
    reckless = executeMissionOrder(reckless, "CLOSE");
    reckless = finalizeMission(reckless);
    const recklessReport = computeAfterActionReport(reckless);

    expect(recklessReport.netPnlDollar).toBeGreaterThan(0);
    expect(recklessReport.recklessProfitWarning).toBe(true);
    expect(recklessReport.sbIqScore).toBeLessThanOrEqual(62);
    expect(disciplinedReport.recklessProfitWarning).toBe(false);
    expect(disciplinedReport.netPnlDollar).toBeGreaterThan(0);
    expect(disciplinedReport.grade).toBe("S");
    expect(disciplinedReport.sbIqScore).toBeGreaterThan(recklessReport.sbIqScore);
  });

  it("prevents a losing run stopped out early from scoring Grade S while still rewarding discipline", () => {
    // Chases opening spike on Breakout Trap with disciplined 25% size & 1% SL -> stopped out early for a loss
    let stoppedOut = createInitialMissionState("breakout-trap");
    stoppedOut = {
      ...stoppedOut,
      status: "RUNNING",
      selectedSizePct: 25,
      selectedStopLossPct: 1,
      selectedTakeProfitPct: 4,
    };
    stoppedOut = executeMissionOrder(stoppedOut, "HOLD");
    stoppedOut = executeMissionOrder(stoppedOut, "HOLD");
    for (let i = 0; i < 14; i++) stoppedOut = advanceMissionTick(stoppedOut);
    stoppedOut = executeMissionOrder(stoppedOut, "BUY");
    // Advance through the bull trap flush so 1% stop triggers early (tick < 45)
    for (let i = 0; i < 18; i++) stoppedOut = advanceMissionTick(stoppedOut);
    stoppedOut = finalizeMission(stoppedOut);
    const report = computeAfterActionReport(stoppedOut);

    expect(stoppedOut.trades.some((t) => t.exitReason === "STOP_LOSS")).toBe(true);
    expect(report.netPnlDollar).toBeLessThan(0);
    expect(report.grade).not.toBe("S");
    expect(report.sbIqScore).toBeLessThanOrEqual(79);
    // Discipline is still rewarded meaningfully above reckless gamblers
    expect(report.sbIqScore).toBeGreaterThanOrEqual(70);
  });

  it("renders plain first screen, dark-ink crystal buttons with clear selected state, safe padding, and resets speed to 1x on Replay and Next Scenario with consistent trust receipts", () => {
    render(<TheArenaHub />);

    const root = screen.getByTestId("the-arena-root");
    expect(root.className).toContain("pb-32");
    expect(screen.getByTestId("arena-plain-intro").textContent).toBe(
      "90 seconds. Fake money. Do not chase the pump. HOLD is a winning move in a trap."
    );
    expect(screen.getByTestId("mission-objective").textContent).toContain("Objective:");

    // Core buttons use dark ink on luminous crystal glass (never white on white)
    const buyBtn = screen.getByRole("button", { name: /^BUY$/i });
    const sellBtn = screen.getByRole("button", { name: /^SELL$/i });
    const holdBtn = screen.getByRole("button", { name: /^HOLD/i });
    const startBtn = screen.getByRole("button", { name: /Start Mission/i });
    const speedBtn = screen.getByTestId("speed-toggle-btn");
    const stepBtn = screen.getByRole("button", { name: /\+10s Step/i });
    const endBtn = screen.getByRole("button", { name: /End & Score/i });

    for (const btn of [buyBtn, sellBtn, holdBtn, startBtn, speedBtn, stepBtn, endBtn]) {
      expect(btn.className).toContain("sb-crystal-ink");
      expect(btn.className).toContain("text-slate-950");
      expect(btn.className).not.toContain("text-white");
    }

    // Selected state clearly visible on default 25% size button
    const size25Btn = screen.getByRole("button", { name: "25%" });
    expect(size25Btn.getAttribute("aria-pressed")).toBe("true");
    expect(size25Btn.className).toContain("sb-crystal-ink--selected");

    // Toggle speed to 2x, execute BUY + HOLD, end run
    fireEvent.click(speedBtn);
    expect(speedBtn.textContent).toContain("2x Speed");

    fireEvent.click(buyBtn);
    expect(screen.getByTestId("active-position-side").textContent).toContain("LONG 25%");
    fireEvent.click(holdBtn);
    fireEvent.click(stepBtn);
    fireEvent.click(endBtn);

    const report1 = screen.getByTestId("after-action-report");
    expect(report1.textContent).toContain("After-Action SB IQ Report");
    expect(screen.getByTestId("human-operators-list").textContent).toContain("1 runs");

    // Replay Scenario must reset speed to 1x
    fireEvent.click(screen.getByRole("button", { name: /Replay Scenario/i }));
    expect(screen.getByTestId("speed-toggle-btn").textContent).toContain("1x Speed");

    // Second run with 2x speed -> finish -> operator runs increments consistently to 2 runs
    fireEvent.click(screen.getByTestId("speed-toggle-btn"));
    expect(screen.getByTestId("speed-toggle-btn").textContent).toContain("2x Speed");
    fireEvent.click(screen.getByRole("button", { name: /End & Score/i }));
    expect(screen.getByTestId("human-operators-list").textContent).toContain("2 runs");

    // Next Scenario must also reset speed to 1x
    fireEvent.click(screen.getByRole("button", { name: /Next Scenario/i }));
    expect(screen.getByTestId("speed-toggle-btn").textContent).toContain("1x Speed");
    expect(screen.getByTestId("solo-ops-cockpit").textContent).toContain("Scenario 02");
  });

  it("wires /the-arena as a new isolated route without modifying /arena or /labs/arena", () => {
    expect(ROUTE_MAP["/the-arena"]).toBe("the_arena");
    expect(TAB_TO_ROUTE.the_arena).toBe("/the-arena");

    // Existing routes remain completely intact
    expect(ROUTE_MAP["/arena"]).toBe("labs_arena");
    expect(ROUTE_MAP["/labs/arena"]).toBe("labs_arena");
    expect(TAB_TO_ROUTE.labs_arena).toBe("/labs/arena");

    // Cold-load SSR route returns 200 OK (notFound: false) with noindex
    const template =
      '<!doctype html><html><head><title>x</title></head><body><div id="root"></div></body></html>';
    const rendered = renderPublicPageHtml(template, "/the-arena");
    expect(rendered.notFound).toBe(false);
    expect(rendered.noindex).toBe(true);
    expect(rendered.html).toContain("Stock Bloc: The Arena");
  });

  it("renders FOMO, Paper Hands, Diamond Hands, and Aegis with live liquidation lessons, live leaderboard, action feed, and plain best decision on end screen", () => {
    render(<TheArenaHub />);

    const stations = screen.getByTestId("character-stations");
    expect(stations.textContent).toContain("Aegis");
    expect(stations.textContent).toContain("Diamond Hands");
    expect(stations.textContent).toContain("Paper Hands");
    expect(stations.textContent).toContain("FOMO");

    const leaderboard = screen.getByTestId("live-leaderboard");
    expect(leaderboard.textContent).toContain("You");
    expect(leaderboard.textContent).toContain("Aegis");
    expect(leaderboard.textContent).toContain("FOMO");

    // Log 2 disciplined HOLDs and fast-forward 30 seconds past FOMO's liquidation tick (tick 22)
    fireEvent.click(screen.getByRole("button", { name: /^HOLD/i }));
    fireEvent.click(screen.getByRole("button", { name: /^HOLD/i }));
    const stepBtn = screen.getByRole("button", { name: /\+10s Step/i });
    fireEvent.click(stepBtn);
    fireEvent.click(stepBtn);
    fireEvent.click(stepBtn);

    // FOMO is liquidated with plain lesson label & action feed logs both HOLD and liquidation
    expect(screen.getByTestId("character-card-char-fomo").textContent).toContain(
      "FOMO chased. Liquidated."
    );
    expect(screen.getByTestId("character-card-char-aegis").textContent).toContain(
      "Aegis waited. Still alive."
    );

    const feed = screen.getByTestId("arena-action-feed");
    expect(feed.textContent).toContain("FOMO chased. Liquidated.");
    expect(feed.textContent).toContain("Aegis waited. Still alive.");
    expect(feed.textContent).toContain("You chose HOLD");

    // End run and confirm final standings + plain-English best decision appear
    fireEvent.click(screen.getByRole("button", { name: /End & Score/i }));
    expect(screen.getByTestId("final-standings").textContent).toContain("LIQUIDATED");
    expect(screen.getByTestId("best-decision-card").textContent).toContain("Your Best Decision");
    expect(screen.getByTestId("best-decision-card").textContent).toContain("HOLD");
  });

  it("activates one-screen mobile live cockpit with sticky execution deck, Top-3 standings, and chrome shrink callback during a live mission", () => {
    const origMatchMedia = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: query.includes("1023px"),
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    })) as typeof window.matchMedia;

    try {
      const states: boolean[] = [];
      render(<TheArenaHub onMissionActiveChange={(live) => states.push(live)} />);

      expect(states[states.length - 1]).toBe(false);
      expect(screen.queryByTestId("mobile-top3-leaderboard")).toBeNull();

      // Start live mission
      fireEvent.click(screen.getByRole("button", { name: /Start Mission/i }));
      expect(states[states.length - 1]).toBe(true);
      expect(screen.getByTestId("the-arena-root").getAttribute("data-live-mission")).toBe("true");
      expect(screen.getByTestId("mobile-live-hud").textContent).toContain("Fake Equity");
      expect(screen.getByTestId("mobile-top3-leaderboard").textContent).toContain("Top 3 Live");

      // Execution deck portals to document.body as fixed sticky bar above BottomNav on mobile
      const deck = screen.getByTestId("arena-execution-deck");
      expect(deck.parentElement).toBe(document.body);
      expect(deck.className).toContain("fixed");

      // Ending mission restores chrome and un-portals execution deck
      fireEvent.click(screen.getByRole("button", { name: /End & Score/i }));
      expect(states[states.length - 1]).toBe(false);
      expect(screen.queryByTestId("mobile-top3-leaderboard")).toBeNull();
      expect(screen.getByTestId("arena-execution-deck").parentElement).not.toBe(document.body);
    } finally {
      window.matchMedia = origMatchMedia;
    }
  });
});


