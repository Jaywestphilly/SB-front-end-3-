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

describe("Stock Bloc: The Arena — Phase 1 Simulation Engine & UI", () => {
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
    // Disciplined operator: 25% size, 2% SL, 4% TP, 2 patient HOLDs, modest gain or small loss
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
    for (let i = 0; i < 15; i++) disciplined = advanceMissionTick(disciplined);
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
    expect(disciplinedReport.sbIqScore).toBeGreaterThan(recklessReport.sbIqScore);
  });

  it("renders all Phase 1 Command Center modules with explicit SIMULATION labels and interactive Solo Ops cockpit", () => {
    render(<TheArenaHub />);

    expect(screen.getByTestId("the-arena-root")).toBeTruthy();
    expect(screen.getAllByText(/SIMULATION/i).length).toBeGreaterThan(4);
    expect(screen.getByText(/Simulated Market Telemetry/i)).toBeTruthy();
    expect(screen.getByText(/Simulated Battlefield Chart/i)).toBeTruthy();
    expect(screen.getByText(/Agent Network Stations/i)).toBeTruthy();
    expect(screen.getByText(/Human Operators/i)).toBeTruthy();
    expect(screen.getByText(/Trust Ledger/i)).toBeTruthy();
    expect(screen.getByText(/Order Book/i)).toBeTruthy();
    expect(screen.getByText(/Simulated Tape/i)).toBeTruthy();

    // Verify 90-second timer initializes at 01:30
    expect(screen.getByTestId("mission-timer").textContent).toContain("01:30");

    // Verify 3 scenarios are selectable
    expect(screen.getByRole("button", { name: /Scenario 01/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Scenario 02/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Scenario 03/i })).toBeTruthy();

    // Execute BUY and HOLD with large touch buttons
    const buyBtn = screen.getByRole("button", { name: /^BUY$/i });
    const holdBtn = screen.getByRole("button", { name: /^HOLD/i });
    expect(buyBtn.className).toContain("min-h-[56px]");
    expect(holdBtn.className).toContain("min-h-[52px]");

    fireEvent.click(buyBtn);
    expect(screen.getByTestId("active-position-side").textContent).toContain("LONG 25%");

    fireEvent.click(holdBtn);
    expect(screen.getByTestId("trust-ledger-list").textContent).toContain("HOLD");

    // Step forward +10s and complete mission to reveal After-Action SB IQ Report
    fireEvent.click(screen.getByRole("button", { name: /\+10s Step/i }));
    expect(screen.getByTestId("mission-timer").textContent).toContain("01:20");

    fireEvent.click(screen.getByRole("button", { name: /End & Score/i }));
    const report = screen.getByTestId("after-action-report");
    expect(report.textContent).toContain("After-Action SB IQ Report");
    expect(report.textContent).toContain("Risk Protection");
    expect(report.textContent).toContain("Position Sizing");
  });

  it("wires /the-arena as a new isolated route without modifying /arena or /labs/arena", () => {
    expect(ROUTE_MAP["/the-arena"]).toBe("the_arena");
    expect(TAB_TO_ROUTE.the_arena).toBe("/the-arena");

    // Existing routes remain completely intact
    expect(ROUTE_MAP["/arena"]).toBe("labs_arena");
    expect(ROUTE_MAP["/labs/arena"]).toBe("labs_arena");
    expect(TAB_TO_ROUTE.labs_arena).toBe("/labs/arena");

    // Cold-load SSR route returns 200 OK (notFound: false) with noindex
    const template = "<!doctype html><html><head><title>x</title></head><body><div id=\"root\"></div></body></html>";
    const rendered = renderPublicPageHtml(template, "/the-arena");
    expect(rendered.notFound).toBe(false);
    expect(rendered.noindex).toBe(true);
    expect(rendered.html).toContain("Stock Bloc: The Arena");
  });
});
