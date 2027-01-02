// @vitest-environment jsdom
import React from "react";
import fs from "fs";
import path from "path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  ARENA_SCENARIOS,
  ARENA_STORAGE_KEY,
  advanceMissionTick,
  buildArenaActionFeed,
  computeAfterActionReport,
  createInitialMissionState,
  executeMissionOrder,
  finalizeMission,
  generateSimulatedOrderBook,
  generateSimulatedTape,
  getConceptTimelineEvents,
  getScenarioById,
} from "./arenaSimulationEngine";
import { replayArenaActionTape } from "./arenaActionTape";
import { TheArenaHub } from "./TheArenaHub";
import { ROUTE_MAP, TAB_TO_ROUTE } from "../../app/router";
import { renderPublicPageHtml } from "../../../server/seoRoutes";
import { useModalStore } from "../../stores/modalStore";

vi.setConfig({ testTimeout: 15000 });

describe("Stock Bloc: The Arena — Crystal Glass, Instructions, Hyper-Viz & Concept Teaching", () => {
  beforeEach(() => {
    window.localStorage.removeItem(ARENA_STORAGE_KEY);
  });

  afterEach(() => {
    cleanup();
    window.localStorage.removeItem(ARENA_STORAGE_KEY);
    useModalStore.getState().setIsSearchOpen(false);
  });

  it("produces 100% deterministic scenario bars, concept timelines, order book, tape, and trust receipts", () => {
    expect(ARENA_SCENARIOS).toHaveLength(3);
    expect(ARENA_SCENARIOS.map((s) => s.conceptName)).toEqual([
      "Breakout Trap",
      "Liquidity Sweep",
      "Volatility Squeeze",
    ]);

    const sc = getScenarioById("breakout-trap");
    expect(sc.bars).toHaveLength(91);

    for (const scenario of ARENA_SCENARIOS) {
      const conceptEvents = getConceptTimelineEvents(scenario);
      expect(conceptEvents.length).toBeGreaterThanOrEqual(4);
      expect(conceptEvents.every((ev) => ev.conceptName === scenario.conceptName)).toBe(true);
    }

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

  it("rewards disciplined risk management over reckless all-in profit in SB IQ and generates plain 3-part debriefs", () => {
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
    expect(recklessReport.debrief.whatHappened).toContain("Breakout Trap");
    expect(recklessReport.debrief.whatYouDid).toContain("0% with Stop Loss");
    expect(recklessReport.debrief.tryNextRun).toContain("Stop Loss");

    expect(disciplinedReport.recklessProfitWarning).toBe(false);
    expect(disciplinedReport.netPnlDollar).toBeGreaterThan(0);
    expect(disciplinedReport.grade).toBe("S");
    expect(disciplinedReport.sbIqScore).toBeGreaterThan(recklessReport.sbIqScore);
    expect(disciplinedReport.debrief.conceptName).toBe("Breakout Trap");
    expect(disciplinedReport.debrief.whatHappened).toContain("Breakout Trap");
    expect(disciplinedReport.debrief.whatYouDid).toContain("100% with Stop Loss");
  });

  it("prevents a losing run stopped out early from scoring Grade S while still rewarding discipline", () => {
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
    for (let i = 0; i < 18; i++) stoppedOut = advanceMissionTick(stoppedOut);
    stoppedOut = finalizeMission(stoppedOut);
    const report = computeAfterActionReport(stoppedOut);

    expect(stoppedOut.trades.some((t) => t.exitReason === "STOP_LOSS")).toBe(true);
    expect(report.netPnlDollar).toBeLessThan(0);
    expect(report.grade).not.toBe("S");
    expect(report.sbIqScore).toBeLessThanOrEqual(79);
    expect(report.sbIqScore).toBeGreaterThanOrEqual(70);
  });

  it("renders clear dark HoloGlass crystal buttons (no cloudy mint slabs), plain 3-step instructions, How To Play modal, and resets speed on Replay/Next Scenario", () => {
    render(<TheArenaHub />);

    const root = screen.getByTestId("the-arena-root");
    expect(root.className).toContain("pb-32");

    // Requirement 2: Plain 3-step instructions right at the top
    const steps = screen.getByTestId("arena-three-steps");
    expect(steps.textContent).toContain("Pick a trap.");
    expect(steps.textContent).toContain("You get $100,000 fake money for 90 seconds.");
    expect(steps.textContent).toContain("BUY, SELL, or HOLD. Waiting is a move.");
    expect(screen.getByTestId("arena-plain-intro").textContent).toContain(
      "Beat FOMO, Paper Hands, Diamond Hands, and Aegis."
    );
    expect(screen.getByTestId("mission-objective").textContent).toContain("Objective:");

    // Requirement 2: HOW TO PLAY button opens short overlay explaining Stop Loss, Take Profit, and SB IQ with 1 example each
    const howToPlayBtn = screen.getByTestId("how-to-play-btn");
    expect(howToPlayBtn.className).toContain("sb-hologlass-btn");
    expect(howToPlayBtn.className).toContain("text-white");
    fireEvent.click(howToPlayBtn);

    const modal = screen.getByTestId("how-to-play-modal");
    expect(modal.getAttribute("role")).toBe("dialog");
    expect(screen.getByTestId("howto-stop-loss").textContent).toContain("Example:");
    expect(screen.getByTestId("howto-take-profit").textContent).toContain("Example:");
    expect(screen.getByTestId("howto-sb-iq").textContent).toContain("Example:");
    fireEvent.click(screen.getByRole("button", { name: /Got It/i }));
    expect(screen.queryByTestId("how-to-play-modal")).toBeNull();

    // Requirement 1: Pure clear dark HoloGlass crystal buttons with crisp white labels & saturated color blooms (ZERO sb-crystal-ink / slate-950 slabs)
    const buyBtn = screen.getByRole("button", { name: /^BUY$/i });
    const sellBtn = screen.getByRole("button", { name: /^SELL$/i });
    const holdBtn = screen.getByRole("button", { name: /^HOLD/i });
    const startBtn = screen.getByRole("button", { name: /Start Mission/i });
    const speedBtn = screen.getByTestId("speed-toggle-btn");
    const stepBtn = screen.getByRole("button", { name: /\+10s Step/i });
    const endBtn = screen.getByRole("button", { name: /End & Score/i });
    const selectedScenarioBtn = screen.getByTestId("scenario-card-breakout-trap");

    expect(buyBtn.className).toContain("sb-hologlass-btn--green");
    expect(sellBtn.className).toContain("sb-hologlass-btn--red");
    expect(holdBtn.className).toContain("sb-hologlass-btn--blue");
    expect(startBtn.className).toContain("sb-hologlass-btn--teal");
    expect(selectedScenarioBtn.className).toContain("sb-hologlass-btn--selected");
    expect(selectedScenarioBtn.getAttribute("aria-pressed")).toBe("true");

    for (const btn of [
      buyBtn,
      sellBtn,
      holdBtn,
      startBtn,
      speedBtn,
      stepBtn,
      endBtn,
      selectedScenarioBtn,
      howToPlayBtn,
    ]) {
      expect(btn.className).toContain("sb-hologlass-btn");
      expect(btn.className).toContain("text-white");
      expect(btn.className).not.toContain("sb-crystal-ink");
      expect(btn.className).not.toContain("text-slate-950");
    }

    // Default SAFE preset (25% / -2% / +4%) is armed with laser ring; Tune reveals custom 25% button
    const safePresetBtn = screen.getByTestId("preset-safe");
    expect(safePresetBtn.getAttribute("aria-pressed")).toBe("true");
    expect(safePresetBtn.className).toContain("sb-hologlass-btn--selected");
    fireEvent.click(screen.getByTestId("risk-tune-btn"));
    const size25Btn = screen.getByRole("button", { name: "25%" });
    expect(size25Btn.getAttribute("aria-pressed")).toBe("true");
    expect(size25Btn.className).toContain("sb-hologlass-btn--selected");
    fireEvent.click(screen.getByTestId("risk-tune-btn"));

    // Toggle speed to 2x, execute BUY + HOLD, end run
    fireEvent.click(speedBtn);
    expect(speedBtn.textContent).toContain("2x Speed");

    fireEvent.click(buyBtn);
    expect(screen.getByTestId("active-position-side").textContent).toContain("LONG 25%");
    expect(screen.getByTestId("cash-out-btn").textContent).toContain("CASH OUT");
    fireEvent.click(holdBtn);
    fireEvent.click(stepBtn);
    fireEvent.click(endBtn);

    const report1 = screen.getByTestId("after-action-report");
    expect(report1.textContent).toContain("After-Action SB IQ Report");
    expect(screen.getByTestId("debrief-what-happened").textContent).toContain("Breakout Trap");
    expect(screen.getByTestId("debrief-what-you-did").textContent).toContain("1 trade");
    expect(screen.getByTestId("debrief-try-next").textContent?.length).toBeGreaterThan(20);
    expect(screen.getByTestId("human-operators-list").textContent).toContain("1 runs");

    // Failed 10s run must NOT show Best Decision, Next, or Continue; must show Retry, Levels, Home
    expect(report1.textContent).not.toContain("Your Best Decision");
    expect(screen.queryByTestId("debrief-next-btn")).toBeNull();
    expect(screen.getByTestId("debrief-retry-btn").textContent).toMatch(/Retry/i);
    expect(screen.getByTestId("debrief-levels-btn").textContent).toMatch(/Levels/i);
    expect(screen.getByTestId("debrief-home-btn").textContent).toMatch(/Home/i);

    // Retry must reset speed to 1x
    fireEvent.click(screen.getByTestId("debrief-retry-btn"));
    expect(screen.getByTestId("speed-toggle-btn").textContent).toContain("1x Speed");

    // Second run: legit pass (>=30s, 2 HOLDs, protected BUY) with 2x speed -> operator runs increments to 2 runs & unlocks Next Scenario
    fireEvent.click(screen.getByTestId("speed-toggle-btn"));
    expect(screen.getByTestId("speed-toggle-btn").textContent).toContain("2x Speed");
    fireEvent.click(screen.getByRole("button", { name: /^HOLD/i }));
    fireEvent.click(screen.getByRole("button", { name: /\+10s Step/i }));
    fireEvent.click(screen.getByRole("button", { name: /^HOLD/i }));
    for (let i = 0; i < 3; i++) {
      fireEvent.click(screen.getByRole("button", { name: /\+10s Step/i }));
    }
    fireEvent.click(screen.getByRole("button", { name: /^BUY/i }));
    fireEvent.click(screen.getByRole("button", { name: /\+10s Step/i }));
    fireEvent.click(screen.getByRole("button", { name: /End & Score/i }));
    expect(screen.getByTestId("human-operators-list").textContent).toContain("2 runs");

    // Passed run shows Next Scenario which resets speed to 1x and loads Scenario 02
    fireEvent.click(screen.getByTestId("debrief-next-btn"));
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

  it("renders racing character name+equity tags, concept lesson labels, FOMO liquidation explosion, live leaderboard, and plain debrief", () => {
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

    // Log 2 disciplined HOLDs and fast-forward 30 seconds past Breakout Trap concept ticks (8, 20) & FOMO liquidation (tick 22)
    fireEvent.click(screen.getByRole("button", { name: /^HOLD/i }));
    fireEvent.click(screen.getByRole("button", { name: /^HOLD/i }));
    const stepBtn = screen.getByRole("button", { name: /\+10s Step/i });
    fireEvent.click(stepBtn);
    fireEvent.click(stepBtn);
    fireEvent.click(stepBtn);

    // Chart renders character name tags WITH simulated equity
    const chartSurface = screen.getByTestId("arena-chart-surface");
    expect(chartSurface.textContent).toContain("AEGIS $100k");
    expect(chartSurface.textContent).toContain("FOMO $22k LIQ!");

    // FOMO is liquidated with plain lesson label & action feed logs concept + character + human lessons
    expect(screen.getByTestId("character-card-char-fomo").textContent).toContain(
      "FOMO chased. Liquidated."
    );
    expect(screen.getByTestId("character-card-char-aegis").textContent).toContain(
      "Aegis waited. Still alive."
    );

    const feed = screen.getByTestId("arena-action-feed");
    expect(feed.textContent).toContain("CONCEPT · Breakout Trap");
    expect(feed.textContent).toContain("FOMO chased. Liquidated.");
    expect(feed.textContent).toContain("Aegis waited. Still alive.");
    expect(feed.textContent).toContain("You chose HOLD");

    // Verify all 3 scenarios emit their real technical concept in the action feed when ticks advance
    for (const sc of ARENA_SCENARIOS) {
      const state = { ...createInitialMissionState(sc.id), status: "RUNNING" as const, tick: 60 };
      const scFeed = buildArenaActionFeed(state, sc);
      expect(scFeed.some((ev) => ev.isConcept && ev.conceptName === sc.conceptName)).toBe(true);
    }

    // End run and confirm final standings + plain 3-part debrief + truthful failed-run card appear (0 entries cannot pass)
    fireEvent.click(screen.getByRole("button", { name: /End & Score/i }));
    expect(screen.getByTestId("final-standings").textContent).toContain("LIQUIDATED");
    expect(screen.getByTestId("best-decision-card").textContent).toContain("Why This Run Did Not Pass");
    expect(screen.getByTestId("best-decision-card").textContent).not.toContain("Your Best Decision");
    expect(screen.getByTestId("debrief-what-happened").textContent).toContain("Breakout Trap");
    expect(screen.getByTestId("debrief-what-you-did").textContent).toContain("2 HOLDs");
    expect(screen.getByTestId("debrief-try-next").textContent).toContain("HOLD");
  });

  it("fits mobile Arena into a one-screen 100dvh cockpit with inline chart controls overlay, compact Sign In, inline execution deck, 24px Top-3 footer strip, and chrome shrink callback during a live mission", () => {
    const origMatchMedia = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: query.includes("899px"),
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
      expect(screen.getByTestId("arena-viewport-stage")).toBeInTheDocument();
      expect(screen.getByTestId("arena-chart-controls-overlay")).toBeInTheDocument();
      expect(screen.getByTestId("arena-header-signin-btn")).toBeInTheDocument();
      expect(screen.getByTestId("arena-stage-footer-strip").textContent).toContain("SIMULATED RIVALS");

      // Pre-mission chart is already seeded with photonic price curve + 4 rival tendrils + full rival names (zero DMND clipping)
      expect(screen.getByTestId("chart-photonic-price-core")).toBeInTheDocument();
      expect(screen.getByTestId("chart-rival-tendrils")).toBeInTheDocument();
      const chartText = screen.getByTestId("arena-chart-surface").textContent ?? "";
      expect(chartText).toContain("AEGIS");
      expect(chartText).toContain("FOMO");
      expect(chartText).toContain("DIAMOND HANDS");
      expect(chartText).toContain("PAPER HANDS");
      expect(chartText).not.toContain("DMND");

      // Pre-game mobile Start CTA renders cleanly below fold with clear dark crystal styling
      const mobileStartBtn = screen.getByTestId("mobile-pregame-start-btn");
      expect(mobileStartBtn.textContent).toContain("Start 90s Mission");
      expect(mobileStartBtn.className).toContain("sb-hologlass-btn--teal");
      expect(mobileStartBtn.className).toContain("text-white");

      // Start live mission from compact chart-corner controls overlay
      fireEvent.click(screen.getByRole("button", { name: /Start Mission/i }));
      expect(states[states.length - 1]).toBe(true);
      expect(screen.getByTestId("the-arena-root").getAttribute("data-live-mission")).toBe("true");
      expect(screen.getByTestId("arena-header-rank-slab")).toBeInTheDocument();
      expect(screen.getByTestId("mobile-top3-leaderboard").textContent).toContain("Top 3");

      // Execution deck stays inline inside the 100dvh viewport stage (never portaled to document.body)
      const deck = screen.getByTestId("arena-execution-deck");
      expect(deck.parentElement).not.toBe(document.body);
      expect(screen.getByTestId("arena-viewport-stage").contains(deck)).toBe(true);

      // Ending mission restores chrome and switches 24px footer back to pre-mission strip
      fireEvent.click(screen.getByRole("button", { name: /End & Score/i }));
      expect(states[states.length - 1]).toBe(false);
      expect(screen.queryByTestId("mobile-top3-leaderboard")).toBeNull();
      expect(screen.getByTestId("arena-stage-footer-strip")).toBeInTheDocument();
    } finally {
      window.matchMedia = origMatchMedia;
    }
  });

  it("warns on reckless Take Profit (SL Off or >=75% size) instead of cheering discipline, and logs Ended mission early on manual End", () => {
    // 1. Engine check: 100% size + Stop Loss OFF + 2% TP on Scenario 01 hits TP on early spike -> must warn, never cheer discipline
    let recklessTp = createInitialMissionState("breakout-trap");
    recklessTp = {
      ...recklessTp,
      status: "RUNNING",
      selectedSizePct: 100,
      selectedStopLossPct: null,
      selectedTakeProfitPct: 2,
    };
    recklessTp = executeMissionOrder(recklessTp, "BUY");
    for (let i = 0; i < 15; i++) {
      recklessTp = advanceMissionTick(recklessTp);
    }
    const tpReceipt = recklessTp.ledger.find((r) => r.action === "TAKE_PROFIT_TRIGGERED");
    expect(tpReceipt).toBeDefined();
    expect(tpReceipt?.note).toContain("Lucky TP");
    expect(tpReceipt?.note).toContain("Discipline Cap active");
    expect(tpReceipt?.note.toLowerCase()).not.toContain("discipline paid off");

    const feed = buildArenaActionFeed(recklessTp, getScenarioById("breakout-trap"));
    const tpFeedItem = feed.find((ev) => ev.badge === "LUCKY TP");
    expect(tpFeedItem).toBeDefined();
    expect(tpFeedItem?.tone).toBe("amber");
    expect(tpFeedItem?.lesson).toContain("Discipline Cap active");
    expect(tpFeedItem?.lesson.toLowerCase()).not.toContain("discipline paid off");

    // 2. Manual early end check: logs "Ended mission early", NEVER "timer expiration", and Best Decision never cheers reckless TP
    const endedEarly = finalizeMission(recklessTp, "MANUAL");
    const endReceipt = endedEarly.ledger[endedEarly.ledger.length - 1];
    expect(endReceipt.action).toBe("MISSION_END");
    expect(endReceipt.note).toContain("Ended mission early");
    expect(endReceipt.note.toLowerCase()).not.toContain("timer expiration");
    const recklessTpReport = computeAfterActionReport(endedEarly);
    expect(recklessTpReport.recklessProfitWarning).toBe(true);
    expect(recklessTpReport.bestDecision.title).not.toContain("Let your Take Profit hit");

    // 3. UI check: reckless TP shows amber warning callout/banner, and manual End logs "Ended mission early"
    render(<TheArenaHub />);
    fireEvent.click(screen.getByTestId("risk-tune-btn"));
    fireEvent.click(screen.getByRole("button", { name: "100%" }));
    const offButtons = screen.getAllByRole("button", { name: "Off" });
    fireEvent.click(offButtons[0]); // Stop Loss Off
    const twoPctButtons = screen.getAllByRole("button", { name: "2%" });
    fireEvent.click(twoPctButtons[twoPctButtons.length - 1]); // Take Profit 2%
    fireEvent.click(screen.getByRole("button", { name: /^BUY$/i }));
    fireEvent.click(screen.getByRole("button", { name: /\+10s Step/i }));

    const bannerText = screen.getByTestId("arena-event-banner").textContent ?? "";
    expect(bannerText).toContain("LUCKY TP");
    expect(bannerText).toContain("DISCIPLINE CAP ACTIVE");
    expect(bannerText.toLowerCase()).not.toContain("disciplined execution rewarded");

    const calloutText = screen.getByTestId("chart-lesson-callout").textContent ?? "";
    expect(calloutText).toContain("LUCKY TP");
    expect(calloutText).toContain("Discipline Cap active");

    fireEvent.click(screen.getByRole("button", { name: /End & Score/i }));
    const ledgerText = screen.getByTestId("arena-trust-ledger").textContent ?? "";
    expect(ledgerText).toContain("Ended mission early");
    expect(ledgerText.toLowerCase()).not.toContain("timer expiration");
  });

  it("delivers Simple Arcade beginner default (28s rolling chart, TP/SL bands, SAFE/BALANCED/YOLO presets, CASH OUT, zero jargon wall) and reveals quant tools via Pro Desk", () => {
    render(<TheArenaHub />);

    // 1. Hero chart defaults to 28s rolling follow zoom, renders green TP goal band + red SL safety net band, toggles cleanly to Full 90s
    const chartSurface = screen.getByTestId("arena-chart-surface");
    expect(chartSurface.getAttribute("data-zoom-mode")).toBe("FOLLOW");
    expect(screen.getByTestId("chart-tp-band")).toBeInTheDocument();
    expect(screen.getByTestId("chart-sl-band")).toBeInTheDocument();

    const zoomBtn = screen.getByTestId("chart-zoom-toggle");
    expect(zoomBtn.textContent).toContain("28s Zoom");
    fireEvent.click(zoomBtn);
    expect(chartSurface.getAttribute("data-zoom-mode")).toBe("FULL");
    expect(zoomBtn.textContent).toContain("Full 90s");
    fireEvent.click(zoomBtn);
    expect(chartSurface.getAttribute("data-zoom-mode")).toBe("FOLLOW");

    // 2. Beginner default has zero quant jargon wall (no bps, R:R, Max Drawdown, SIG/VEL/RIV/LES, Order Book, or Sim Tape)
    const cockpitText = screen.getByTestId("solo-ops-cockpit").textContent ?? "";
    expect(cockpitText).not.toMatch(/\bbps\b/i);
    expect(cockpitText).not.toContain("R:R");
    expect(cockpitText).not.toContain("Max Drawdown");
    expect(screen.queryByTestId("core-telemetry-bars")).toBeNull();
    expect(screen.queryByTestId("arena-order-book-panel")).toBeNull();
    expect(screen.queryByTestId("pro-market-telemetry")).toBeNull();
    expect(screen.queryByTestId("custom-risk-grid")).toBeNull();

    // 3. Presets switch cleanly: SAFE (default) -> BALANCED -> YOLO (shows warning & removes safety net band)
    expect(screen.getByTestId("preset-safe").getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByTestId("preset-balanced"));
    expect(screen.getByTestId("preset-balanced").getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByTestId("arcade-shield-card").textContent).toContain("50%");

    fireEvent.click(screen.getByTestId("preset-yolo"));
    expect(screen.getByTestId("preset-yolo").getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByTestId("yolo-discipline-warning").textContent).toContain("Discipline Cap");
    expect(screen.queryByTestId("chart-sl-band")).toBeNull();
    expect(screen.getByTestId("chart-no-safety-net")).toBeInTheDocument();

    // Back to SAFE -> open BUY -> CASH OUT closes trade cleanly with live PnL label
    fireEvent.click(screen.getByTestId("preset-safe"));
    expect(screen.getByTestId("chart-sl-band")).toBeInTheDocument();
    const buyBtn = screen.getByRole("button", { name: /^BUY$/i });
    const sellBtn = screen.getByRole("button", { name: /^SELL$/i });
    const holdBtn = screen.getByRole("button", { name: /^HOLD/i });
    expect(buyBtn.textContent).toContain("Up");
    expect(holdBtn.textContent).toContain("Wait");
    expect(sellBtn.textContent).toContain("Down");

    fireEvent.click(buyBtn);
    const cashOutBtn = screen.getByTestId("cash-out-btn");
    expect(cashOutBtn.textContent).toContain("CASH OUT");
    expect(cashOutBtn.textContent).toContain("LONG 25%");
    fireEvent.click(cashOutBtn);
    expect(screen.queryByTestId("cash-out-btn")).toBeNull();
    expect(screen.getByTestId("active-position-side").textContent).toContain("FLAT (CASH)");

    // 4. Pro Desk toggle reveals Order Book / Sim Tape, 4-Stat Telemetry, Core SIG/VEL/RIV/LES, R:R header, and Custom Risk Grid
    fireEvent.click(screen.getByTestId("pro-desk-toggle"));
    expect(screen.getByTestId("arena-order-book-panel")).toBeInTheDocument();
    expect(screen.getByTestId("pro-deck-metrics-header").textContent).toContain("R:R");
    expect(screen.getByTestId("pro-account-telemetry-hud").textContent).toContain("Max Drawdown");
    expect(screen.getByTestId("core-telemetry-bars")).toBeInTheDocument();
    expect(screen.getByTestId("pro-market-telemetry").textContent).toContain("bps");
    expect(screen.getByTestId("custom-risk-grid")).toBeInTheDocument();
  });

  it("defines dark crystal selected laser ring, vivid action buttons, Day Mode dark crystal preservation, and 60fps Arena hyper-viz animations with full prefers-reduced-motion overrides in CSS", () => {
    const css = fs.readFileSync(
      path.join(process.cwd(), "src", "styles", "design-tokens.css"),
      "utf8"
    );
    expect(css).toContain(".sb-hologlass-btn--red");
    expect(css).toContain(".sb-hologlass-btn--selected");
    expect(css).toContain(".sb-arena-action-btn");
    expect(css).toContain("rgba(10, 34, 62, 0.72)");
    expect(css).toContain(".arena-explosion-ring-outer");
    expect(css).toContain(".arena-explosion-shard");
    expect(css).toContain(".arena-tp-ring");
    expect(css).toContain(".arena-feed-pop");
    expect(css).toContain(".arena-rank-slam-up");
    expect(css).toContain(".arena-heartbeat-frame");

    const reducedMotionSection = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
    expect(reducedMotionSection).toContain(".arena-explosion-shard");
    expect(reducedMotionSection).toContain(".arena-heartbeat-frame");
    expect(reducedMotionSection).toContain(".arena-feed-pop");
    expect(reducedMotionSection).toContain(".arena-rank-slam-up");

    // Dark Crystal Only: Day Mode CSS has been completely removed while color-scheme remains dark
    const indexCss = fs.readFileSync(path.join(process.cwd(), "src", "index.css"), "utf8");
    expect(indexCss).toContain("color-scheme: dark;");
    expect(indexCss).not.toContain("html.day-mode");
    expect(indexCss).not.toContain(".day-mode");

    // Mobile Safari / WebView white-on-white guard: dedicated translucent dark crystal background-color, appearance:none, transparent ::before border ring (zero mask-composite fill hazard), and zero calc() inside rgba()
    expect(css).toContain("background-color: rgba(6, 40, 48, 0.44);");
    expect(css).toContain("background-color: rgba(6, 44, 34, 0.44);");
    expect(css).toContain("background-color: rgba(58, 12, 26, 0.48);");
    expect(css).toContain("background-color: rgba(8, 32, 62, 0.44);");
    expect(css).toContain("background-color: rgba(6, 42, 48, 0.44);");
    expect(css).toContain("-webkit-appearance: none;");
    expect(css).toContain("background: transparent;");
    expect(css).not.toMatch(/rgba\([^)]*calc\(/);

    const indexHtml = fs.readFileSync(path.join(process.cwd(), "index.html"), "utf8");
    expect(indexHtml).toContain('<meta name="color-scheme" content="dark" />');

    // Global Header, Home Arena CTAs, and TheArenaHub all use pure clear dark HoloGlass crystal (zero sb-crystal-ink mint slabs)
    for (const relPath of [
      "src/components/Header.tsx",
      "src/components/StockBlocHome.tsx",
      "src/features/arena/TheArenaHub.tsx",
    ]) {
      const src = fs.readFileSync(path.join(process.cwd(), relPath), "utf8");
      expect(src).not.toContain("sb-crystal-ink");
    }

    // Desktop / Tesla landscape Arena hides floating BottomNav dock & Header hides Senate/data status pill on /the-arena
    const appSrc = fs.readFileSync(path.join(process.cwd(), "src/app/App.tsx"), "utf8");
    expect(appSrc).toContain("hideOnDesktop={isArenaRoute}");
    expect(appSrc).toContain("hideDataStatus={isArenaRoute}");
    const headerSrc = fs.readFileSync(
      path.join(process.cwd(), "src/components/Header.tsx"),
      "utf8"
    );
    expect(headerSrc).toContain("!compact && !minimalMobile && !hideDataStatus");
    const bottomNavSrc = fs.readFileSync(
      path.join(process.cwd(), "src/components/BottomNav.tsx"),
      "utf8"
    );
    expect(bottomNavSrc).toContain('hideOnDesktop ? "lg:hidden" : ""');
    expect(appSrc).toContain("onOpenAuth={() => setIsAuthOpen(true)}");
  });

  it("keeps guest play 100% open, records a replay-valid Action Tape locally, shows separate Human vs AI Agent honest empty boards, and hands off optional login to AuthModal", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      const isAgent = url.includes("board=agent");
      return new Response(
        JSON.stringify({
          status: "ok",
          simulationOnly: true,
          board: isAgent ? "agent" : "human",
          scenarioId: "all",
          totalParticipants: 0,
          entries: [],
          rankingPolicy: {
            primaryMetric: "verified_sb_iq",
            rankedByEquity: false,
            disciplineCapMaxSbIq: 62,
            summary: "Ranked by verified SB IQ, not equity.",
          },
          agentPolicy: {
            dailyFreeRunsPerAgent: 5,
            dailyFreeRunsPerIp: 10,
            requiresX402Payment: false,
            submitEndpoint: "/api/v1/arena/agent/runs",
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    try {
      const onOpenAuth = vi.fn();
      render(<TheArenaHub onOpenAuth={onOpenAuth} authUserOverride={null} />);

      // Explicit SB IQ vs equity ranking policy banner & honest empty state
      expect(screen.getByTestId("sbiq-ranking-explainer").textContent).toContain(
        "Ranked by Verified SB IQ (0–100) — NOT raw fake equity."
      );
      await waitFor(() => {
        expect(screen.getByTestId("leaderboard-empty-state").textContent).toContain(
          "No verified human runs recorded yet."
        );
      });

      // Switch to AI Agents tab -> separate honest empty board & free daily agent API info
      fireEvent.click(screen.getByTestId("leaderboard-tab-agent"));
      await waitFor(() => {
        expect(screen.getByTestId("leaderboard-empty-state").textContent).toContain(
          "No verified AI agent runs recorded yet."
        );
      });
      fireEvent.click(screen.getByTestId("agent-api-guide-toggle"));
      expect(screen.getByTestId("agent-api-guide-panel").textContent).toContain(
        "POST /api/v1/arena/agent/runs"
      );

      // Guest completes a real mission with preset change + HOLD + BUY + +10s Step + End
      fireEvent.click(screen.getByTestId("preset-balanced"));
      fireEvent.click(screen.getByRole("button", { name: /^HOLD/i }));
      fireEvent.click(screen.getByRole("button", { name: /^BUY$/i }));
      fireEvent.click(screen.getByRole("button", { name: /\+10s Step/i }));
      fireEvent.click(screen.getByRole("button", { name: /End & Score/i }));

      // Recorded local guest run includes an exact Action Tape that replays identically!
      const storedRaw = window.localStorage.getItem(ARENA_STORAGE_KEY);
      expect(storedRaw).toBeTruthy();
      const stored = JSON.parse(storedRaw || "[]");
      expect(stored).toHaveLength(1);
      expect(stored[0].actionTape).toBeDefined();

      const replayed = replayArenaActionTape(stored[0].actionTape, {
        sbIqScore: stored[0].sbIqScore,
        grade: stored[0].grade,
        endingEquity: stored[0].endingEquity,
        finalReceiptHash: stored[0].finalReceiptHash,
      });
      expect(replayed.ok).toBe(true);

      // Debrief & Identity bar show optional Sign In CTA that calls onOpenAuth (existing AuthModal)
      expect(screen.getByTestId("debrief-guest-save-cta").textContent).toContain(
        "Guest Run Saved Locally"
      );
      fireEvent.click(screen.getByTestId("debrief-signin-btn"));
      expect(onOpenAuth).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId("arena-signin-cta").textContent).toContain(
        "Sign In & Claim (1)"
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("supports signed-in @handle editing, guest local run migration/claim, and verified Ed25519 debrief badges", async () => {
    // Seed 1 valid local guest run before signing in
    const validTape = {
      version: 1 as const,
      scenarioId: "breakout-trap" as const,
      endTick: 10,
      endReason: "MANUAL" as const,
      events: [{ tick: 0, kind: "ORDER" as const, action: "HOLD" as const }],
    };
    const replayed = replayArenaActionTape(validTape);
    expect(replayed.ok).toBe(true);
    if (!replayed.ok) return;

    window.localStorage.setItem(
      ARENA_STORAGE_KEY,
      JSON.stringify([
        {
          id: "local-guest-1",
          clientRunId: "guest-claim-001",
          scenarioId: "breakout-trap",
          scenarioName: replayed.report.scenarioName,
          sbIqScore: replayed.report.sbIqScore,
          grade: replayed.report.grade,
          netPnlPct: replayed.report.netPnlPct,
          maxDrawdownPct: replayed.report.maxDrawdownPct,
          stopUsagePct: replayed.report.stopUsagePct,
          finalReceiptHash: replayed.report.finalReceiptHash,
          endingEquity: replayed.endingEquity,
          actionTape: validTape,
        },
      ])
    );

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = (init?.method || "GET").toUpperCase();

      if (url.includes("/api/v1/arena/profile/me")) {
        return new Response(
          JSON.stringify({
            status: "ok",
            profile: null,
            rank: null,
            recentRuns: [],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url.includes("/api/v1/arena/profile/handle") && method === "PUT") {
        const body = JSON.parse(String(init?.body || "{}"));
        return new Response(
          JSON.stringify({
            status: "ok",
            rank: 1,
            profile: {
              participantId: "human__uid_signed",
              participantType: "human",
              handle: body.handle,
              bestSbIq: replayed.report.sbIqScore,
              avgSbIq: replayed.report.sbIqScore,
              bestGrade: replayed.report.grade,
              avgStopUsagePct: 100,
              bestDrawdownPct: 0,
              verifiedRunsCount: 1,
              scenariosCleared: ["breakout-trap"],
              bestRunId: "arun_claimed_1",
              latestReceiptId: "rcpt_ed25519_claimed_1",
              claimedClientRunIds: ["guest-claim-001"],
              updatedAt: new Date().toISOString(),
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url.includes("/api/v1/arena/runs/claim") && method === "POST") {
        return new Response(
          JSON.stringify({
            status: "ok",
            board: "human",
            rank: 1,
            claimed: [
              {
                clientRunId: "guest-claim-001",
                runId: "arun_claimed_1",
                scenarioId: "breakout-trap",
                sbIqScore: replayed.report.sbIqScore,
                grade: replayed.report.grade,
                receiptId: "rcpt_ed25519_claimed_1",
              },
            ],
            skippedDuplicates: [],
            rejected: [],
            profile: {
              participantId: "human__uid_signed",
              participantType: "human",
              handle: "JayRiskPro",
              bestSbIq: replayed.report.sbIqScore,
              avgSbIq: replayed.report.sbIqScore,
              bestGrade: replayed.report.grade,
              avgStopUsagePct: 100,
              bestDrawdownPct: 0,
              verifiedRunsCount: 1,
              scenariosCleared: ["breakout-trap"],
              bestRunId: "arun_claimed_1",
              latestReceiptId: "rcpt_ed25519_claimed_1",
              claimedClientRunIds: ["guest-claim-001"],
              updatedAt: new Date().toISOString(),
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url.includes("/api/v1/arena/runs") && method === "POST") {
        return new Response(
          JSON.stringify({
            status: "ok",
            board: "human",
            rank: 1,
            run: {
              runId: "arun_live_2",
              handle: "JayRiskPro",
              scenarioId: "breakout-trap",
              sbIqScore: replayed.report.sbIqScore,
              grade: replayed.report.grade,
              endingEquity: replayed.endingEquity,
              receiptId: "rcpt_ed25519_live_2",
            },
            profile: {
              participantId: "human__uid_signed",
              participantType: "human",
              handle: "JayRiskPro",
              bestSbIq: replayed.report.sbIqScore,
              avgSbIq: replayed.report.sbIqScore,
              bestGrade: replayed.report.grade,
              avgStopUsagePct: 100,
              bestDrawdownPct: 0,
              verifiedRunsCount: 2,
              scenariosCleared: ["breakout-trap"],
              bestRunId: "arun_live_2",
              latestReceiptId: "rcpt_ed25519_live_2",
              claimedClientRunIds: ["guest-claim-001"],
              updatedAt: new Date().toISOString(),
            },
            receipt: {
              receiptId: "rcpt_ed25519_live_2",
              signature: "sig_mock",
              payloadHash: "hash_mock",
              deliveredAt: new Date().toISOString(),
            },
            verifyReceiptUrl: "/api/v1/receipts/verify?receiptId=rcpt_ed25519_live_2",
          }),
          { status: 201, headers: { "Content-Type": "application/json" } }
        );
      }

      return new Response(
        JSON.stringify({
          status: "ok",
          simulationOnly: true,
          board: "human",
          scenarioId: "all",
          totalParticipants: 1,
          entries: [
            {
              rank: 1,
              participantId: "human__uid_signed",
              participantType: "human",
              handle: "JayRiskPro",
              modelLabel: null,
              verifiedSbIq: replayed.report.sbIqScore,
              avgSbIq: replayed.report.sbIqScore,
              grade: replayed.report.grade,
              stopUsagePct: 100,
              maxDrawdownPct: 0,
              endingEquity: replayed.endingEquity,
              netPnlPct: 0,
              verifiedRunsCount: 1,
              scenariosClearedCount: 1,
              bestRunId: "arun_claimed_1",
              receiptId: "rcpt_ed25519_claimed_1",
              achievedAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
          ],
          rankingPolicy: {
            primaryMetric: "verified_sb_iq",
            rankedByEquity: false,
            disciplineCapMaxSbIq: 62,
            summary: "Ranked by verified SB IQ, not equity.",
          },
          agentPolicy: {
            dailyFreeRunsPerAgent: 5,
            dailyFreeRunsPerIp: 10,
            requiresX402Payment: false,
            submitEndpoint: "/api/v1/arena/agent/runs",
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    try {
      render(
        <TheArenaHub
          authUserOverride={{
            uid: "uid_signed",
            displayName: "Jay",
            email: "jay@example.com",
            getIdToken: async () => "mock-firebase-token",
          }}
        />
      );

      // 1-tap Guest Run Claim banner appears for signed-in user with unclaimed local guest run
      expect(screen.getByTestId("arena-guest-claim-banner")).toBeInTheDocument();
      fireEvent.click(screen.getByTestId("arena-claim-guest-runs-btn"));
      await waitFor(() => {
        expect(screen.getByTestId("arena-claim-feedback").textContent).toContain(
          "Verified & claimed 1 guest run"
        );
      });

      // Reserve public @handle
      fireEvent.change(screen.getByTestId("arena-handle-input"), {
        target: { value: "JayRiskPro" },
      });
      fireEvent.click(screen.getByTestId("arena-handle-save-btn"));
      await waitFor(() => {
        expect(screen.getByTestId("arena-handle-status").textContent).toContain(
          "Reserved @JayRiskPro"
        );
      });

      // Complete a run while signed in -> auto-submits and displays verified Human rank + Ed25519 receipt link
      fireEvent.click(screen.getByRole("button", { name: /^HOLD/i }));
      fireEvent.click(screen.getByRole("button", { name: /End & Score/i }));
      await waitFor(() => {
        expect(screen.getByTestId("debrief-verified-status").textContent).toContain(
          "Verified on Human Board · Rank #1 · @JayRiskPro"
        );
        expect(screen.getByTestId("debrief-ed25519-receipt-link")).toBeInTheDocument();
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("renders 400-level campaign map with 4 tiers, plain tier instructions, locked vs unlocked tiles, Placement Trial, Daily Challenge, and guest sequential unlock", () => {
    window.localStorage.clear();
    render(<TheArenaHub />);

    expect(screen.getByTestId("arena-level-map")).toBeInTheDocument();
    expect(screen.getByTestId("highest-unlocked-level").textContent).toBe("Lv 1");
    expect(screen.getByTestId("tier-tab-beginner")).toBeInTheDocument();
    expect(screen.getByTestId("tier-tab-easy")).toBeInTheDocument();
    expect(screen.getByTestId("tier-tab-intermediate")).toBeInTheDocument();
    expect(screen.getByTestId("tier-tab-hard")).toBeInTheDocument();

    // Plain instructions switch cleanly for each tier
    expect(screen.getByTestId("tier-instructions-beginner").textContent).toMatch(/Stop Loss/i);
    fireEvent.click(screen.getByTestId("tier-tab-easy"));
    expect(screen.getByTestId("tier-instructions-easy").textContent).toMatch(/stop-runs/i);
    fireEvent.click(screen.getByTestId("tier-tab-intermediate"));
    expect(screen.getByTestId("tier-instructions-intermediate").textContent).toMatch(/dual-wave fakeouts/i);
    fireEvent.click(screen.getByTestId("tier-tab-hard"));
    expect(screen.getByTestId("tier-instructions-hard").textContent).toMatch(/tri-wave/i);

    // Return to Beginner tier: Level 1 unlocked, Level 2 locked
    fireEvent.click(screen.getByTestId("tier-tab-beginner"));
    expect(screen.getByTestId("level-tile-1")).not.toBeDisabled();
    expect(screen.getByTestId("level-tile-2")).toBeDisabled();

    // EXPLOIT CHECK: HOLD-only (0 entries) on Level 1 CANNOT pass or unlock Level 2!
    fireEvent.click(screen.getByTestId("level-tile-1"));
    expect(screen.getByTestId("cockpit-mode-badge").textContent).toMatch(/LEVEL · LV 1/i);
    fireEvent.click(screen.getByRole("button", { name: /^HOLD/i }));
    fireEvent.click(screen.getByRole("button", { name: /^HOLD/i }));
    for (let i = 0; i < 4; i++) {
      fireEvent.click(screen.getByRole("button", { name: /\+10s/i }));
    }
    fireEvent.click(screen.getByRole("button", { name: /End & Score/i }));

    expect(screen.getByTestId("after-action-level-outcome")).toHaveAttribute("data-passed", "false");
    expect(screen.getByTestId("after-action-level-outcome")).toHaveAttribute("data-failed-gate", "NO_ENTRIES");
    expect(screen.getByTestId("after-action-star-thresholds").textContent).toContain("1★ ≥ 64");
    expect(screen.getByTestId("after-action-report").textContent).not.toContain("100% stop-loss coverage");
    expect(screen.getByTestId("final-standings").textContent).toMatch(/Simulated Bots/i);
    expect(screen.getByTestId("highest-unlocked-level").textContent).toBe("Lv 1");
    expect(screen.getByTestId("level-tile-2")).toBeDisabled();

    // LEGIT PLAY: Retry Level 1 with HOLD + >=30s + protected BUY entry -> unlocks Level 2!
    fireEvent.click(screen.getByTestId("debrief-retry-btn"));
    fireEvent.click(screen.getByRole("button", { name: /^HOLD/i }));
    fireEvent.click(screen.getByRole("button", { name: /\+10s/i }));
    fireEvent.click(screen.getByRole("button", { name: /^HOLD/i }));
    for (let i = 0; i < 3; i++) {
      fireEvent.click(screen.getByRole("button", { name: /\+10s/i }));
    }
    fireEvent.click(screen.getByRole("button", { name: /^BUY/i }));
    fireEvent.click(screen.getByRole("button", { name: /\+10s/i }));
    fireEvent.click(screen.getByRole("button", { name: /End & Score/i }));

    expect(screen.getByTestId("after-action-level-outcome")).toHaveAttribute("data-passed", "true");
    expect(screen.getByTestId("highest-unlocked-level").textContent).toBe("Lv 2");
    expect(screen.getByTestId("level-tile-2")).not.toBeDisabled();
    expect(Number(screen.getByTestId("total-stars-earned").textContent)).toBeGreaterThanOrEqual(2);

    // 1-Round Placement Trial with legit BUY/HOLD >=30s skips tiers cleanly & shows PLACEMENT mode badge
    fireEvent.click(screen.getByTestId("start-placement-trial-btn"));
    expect(screen.getByTestId("cockpit-mode-badge").textContent).toMatch(/PLACEMENT TRIAL/i);
    fireEvent.click(screen.getByRole("button", { name: /^HOLD/i }));
    fireEvent.click(screen.getByRole("button", { name: /\+10s/i }));
    fireEvent.click(screen.getByRole("button", { name: /^HOLD/i }));
    for (let i = 0; i < 3; i++) {
      fireEvent.click(screen.getByRole("button", { name: /\+10s/i }));
    }
    fireEvent.click(screen.getByRole("button", { name: /^BUY/i }));
    fireEvent.click(screen.getByRole("button", { name: /\+10s/i }));
    fireEvent.click(screen.getByRole("button", { name: /End & Score/i }));
    expect(screen.getByTestId("debrief-mode-badge").textContent).toMatch(/PLACEMENT TRIAL/i);
    expect(screen.getByTestId("placement-status-text").textContent).toMatch(/Placed:/i);
    expect(screen.getByTestId("highest-unlocked-level").textContent).toMatch(/Lv (101|201|301)/);

    // Daily Challenge with legit BUY/HOLD >=30s clears today & debrief NEVER says "Level cleared"
    fireEvent.click(screen.getByTestId("play-daily-challenge-btn"));
    expect(screen.getByTestId("cockpit-mode-badge").textContent).toMatch(/DAILY CHALLENGE/i);
    fireEvent.click(screen.getByRole("button", { name: /^HOLD/i }));
    fireEvent.click(screen.getByRole("button", { name: /\+10s/i }));
    fireEvent.click(screen.getByRole("button", { name: /^HOLD/i }));
    for (let i = 0; i < 3; i++) {
      fireEvent.click(screen.getByRole("button", { name: /\+10s/i }));
    }
    fireEvent.click(screen.getByRole("button", { name: /^BUY/i }));
    fireEvent.click(screen.getByRole("button", { name: /\+10s/i }));
    fireEvent.click(screen.getByRole("button", { name: /End & Score/i }));
    expect(screen.getByTestId("debrief-mode-badge").textContent).toMatch(/DAILY CHALLENGE/i);
    expect(screen.getByTestId("after-action-level-outcome").textContent).toMatch(/Daily Challenge/i);
    expect(screen.getByTestId("after-action-level-outcome").textContent).not.toMatch(/Level cleared/i);
    expect(screen.getByTestId("daily-status-text").textContent).toMatch(/Cleared Today:/i);
  }, 20000);

  it("syncs signed-in cross-device levelProgress from /api/v1/arena/profile/me without affecting Simple Arcade default", async () => {
    window.localStorage.clear();
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/api/v1/arena/profile/me")) {
        return new Response(
          JSON.stringify({
            status: "ok",
            rank: 2,
            recentRuns: [],
            profile: {
              participantId: "human__uid_cross",
              participantType: "human",
              handle: "CrossSyncAce",
              bestSbIq: 91,
              avgSbIq: 88,
              bestGrade: "S",
              avgStopUsagePct: 100,
              bestDrawdownPct: 0.4,
              verifiedRunsCount: 3,
              scenariosCleared: ["placement-trial", "level-201"],
              bestRunId: "arun_cross_1",
              latestReceiptId: "rcpt_cross_1",
              claimedClientRunIds: [],
              updatedAt: new Date().toISOString(),
            },
            levelProgress: {
              highestUnlockedLevel: 205,
              completedLevels: {
                "201": {
                  stars: 3,
                  bestSbIq: 91,
                  bestGrade: "S",
                  verified: true,
                  updatedAt: new Date().toISOString(),
                },
              },
              placement: {
                completed: true,
                placedTier: "intermediate",
                unlockedLevel: 201,
                sbIqScore: 84,
                verified: true,
              },
              dailyCompletions: {},
              updatedAt: new Date().toISOString(),
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(
        JSON.stringify({
          status: "ok",
          simulationOnly: true,
          board: "human",
          scenarioId: "all",
          totalParticipants: 0,
          entries: [],
          rankingPolicy: {
            primaryMetric: "verified_sb_iq",
            rankedByEquity: false,
            disciplineCapMaxSbIq: 62,
            summary: "Ranked by verified SB IQ, not equity.",
          },
          agentPolicy: {
            dailyFreeRunsPerAgent: 5,
            dailyFreeRunsPerIp: 10,
            requiresX402Payment: false,
            submitEndpoint: "/api/v1/arena/agent/runs",
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    try {
      render(
        <TheArenaHub
          authUserOverride={{
            uid: "uid_cross",
            displayName: "CrossSyncAce",
            email: "cross@example.com",
            getIdToken: async () => "mock-token-cross",
          }}
        />
      );

      await waitFor(() => {
        expect(screen.getByTestId("highest-unlocked-level").textContent).toBe("Lv 205");
        expect(screen.getByTestId("total-stars-earned").textContent).toBe("3");
        expect(screen.getByTestId("level-sync-bar").textContent).toMatch(/Cloud Save Active/i);
      });
      // Simple Arcade remains default
      expect(screen.getByTestId("the-arena-root")).toHaveAttribute("data-arcade-mode", "simple");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("enforces truthful debrief labels on failed runs (YOLO no SL/TP, early end): never Best/Next/Continue, shows Retry/Levels/Home, actual duration, denominator math, and Stop loss Off / Take profit Off receipt", () => {
    const origMatchMedia = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: query.includes("899px"),
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    })) as typeof window.matchMedia;

    const onNavigateHome = vi.fn();
    try {
      render(<TheArenaHub onNavigateHome={onNavigateHome} />);

      // On mobile viewport, launch the live cockpit first via pre-game Start CTA
      fireEvent.click(screen.getByTestId("mobile-pregame-start-btn"));

      // Select YOLO preset (100% size, Stop loss Off, Take profit Off)
      fireEvent.click(screen.getByTestId("preset-yolo"));
      // Verify Game Plan spells out Stop loss Off & Take profit Off clearly
      expect(screen.getByTestId("game-plan-safety-net").textContent).toContain("Stop loss Off");
      expect(screen.getByTestId("game-plan-win-goal").textContent).toContain("Take profit Off");

      // Execute BUY, advance 10s, end early -> failed run (ENDED_TOO_EARLY / DISCIPLINE_CAP)
      fireEvent.click(screen.getByRole("button", { name: /^BUY/i }));
      fireEvent.click(screen.getByRole("button", { name: /\+10s/i }));
      fireEvent.click(screen.getByRole("button", { name: /End & Score/i }));

      const report = screen.getByTestId("after-action-report");
      expect(report).toHaveAttribute("data-run-passed", "false");
      expect(report.textContent).not.toContain("Your Best Decision");
      expect(report.textContent).not.toMatch(/Next Level|Next Scenario|Continue \(Lv/i);
      expect(screen.queryByTestId("debrief-next-btn")).toBeNull();

      // Failed decision card explains why it did not pass
      const failedCard = screen.getByTestId("best-decision-card");
      expect(failedCard).toHaveAttribute("data-outcome", "failed");
      expect(failedCard.textContent).toContain("Why This Run Did Not Pass");

      // Actual duration reported accurately (10s / 90s)
      expect(screen.getByTestId("debrief-actual-duration").textContent).toMatch(/Duration 10s \/ 90s/i);
      expect(screen.getByTestId("final-standings").textContent).toContain("10s run");

      // Pillar denominator math explained explicitly
      const denomText = screen.getByTestId("pillar-denominator-explanation").textContent || "";
      expect(denomText).toContain("28 + 24 + 18 + 18 + 12 = 100");

      // Final receipt spells out Stop loss Off & Take profit Off
      const receiptText = screen.getByTestId("final-sim-receipt").textContent || "";
      expect(receiptText).toContain("Stop loss Off");
      expect(receiptText).toContain("Take profit Off");
      expect(receiptText).toContain("10s / 90s");

      // Retry / Levels / Home buttons all present
      expect(screen.getByTestId("debrief-retry-btn").textContent).toMatch(/Retry/i);
      const levelsBtn = screen.getByTestId("debrief-levels-btn");
      expect(levelsBtn.textContent).toMatch(/Levels/i);
      const homeBtn = screen.getByTestId("debrief-home-btn");
      expect(homeBtn.textContent).toMatch(/Home/i);

      // Mobile Levels button reveals the level map from debrief
      expect(screen.queryByTestId("arena-level-map")).toBeNull();
      fireEvent.click(levelsBtn);
      expect(screen.getByTestId("arena-level-map")).toBeTruthy();

      // Home button invokes onNavigateHome
      fireEvent.click(homeBtn);
      expect(onNavigateHome).toHaveBeenCalledTimes(1);
    } finally {
      window.matchMedia = origMatchMedia;
    }
  });

  it("shows entry-anchored TP/SL rail during and after a legit passed run, plus Your Best Decision, Next, actual duration, and explicit SL/TP receipt", () => {
    render(<TheArenaHub />);

    // Select Level 1 and play a legit SAFE run: 2 HOLDs + >=30s + protected BUY
    fireEvent.click(screen.getByTestId("level-tile-1"));
    fireEvent.click(screen.getByRole("button", { name: /^HOLD/i }));
    fireEvent.click(screen.getByRole("button", { name: /\+10s/i }));
    fireEvent.click(screen.getByRole("button", { name: /^HOLD/i }));
    for (let i = 0; i < 3; i++) {
      fireEvent.click(screen.getByRole("button", { name: /\+10s/i }));
    }
    fireEvent.click(screen.getByRole("button", { name: /^BUY/i }));

    // Chart entry rail and entry-anchored TP/SL bands must be active while in position
    expect(screen.getByTestId("chart-entry-rail")).toBeTruthy();
    expect(screen.getByTestId("chart-tp-band")).toHaveAttribute("data-entry-anchored", "true");
    expect(screen.getByTestId("chart-sl-band")).toHaveAttribute("data-entry-anchored", "true");

    fireEvent.click(screen.getByRole("button", { name: /\+10s/i }));
    fireEvent.click(screen.getByRole("button", { name: /End & Score/i }));

    const report = screen.getByTestId("after-action-report");
    expect(report).toHaveAttribute("data-run-passed", "true");
    expect(screen.getByTestId("best-decision-card")).toHaveAttribute("data-outcome", "passed");
    expect(screen.getByTestId("best-decision-card").textContent).toContain("Your Best Decision");
    expect(screen.getByTestId("debrief-actual-duration").textContent).toMatch(/Duration 50s \/ 90s/i);
    expect(screen.getByTestId("debrief-next-btn")).toBeTruthy();
    expect(screen.getByTestId("debrief-retry-btn")).toBeTruthy();
    expect(screen.getByTestId("debrief-levels-btn")).toBeTruthy();
    expect(screen.getByTestId("debrief-home-btn")).toBeTruthy();

    const receiptText = screen.getByTestId("final-sim-receipt").textContent || "";
    expect(receiptText).toContain("Stop loss -2%");
    expect(receiptText).toContain("Take profit +4%");
    expect(receiptText).toContain("entry");
  });

  it("renders upgraded Arena crystal material (header rank slab, hex gems, photonic chart + rival tendrils, 56px risk cards, curved arc deck, honest footer) and executes BUY/HOLD/SELL/CASH OUT end-to-end", () => {
    render(<TheArenaHub />);

    // 1. Header rank slab + plain paper money strip + hex crystal gems
    const rankSlab = screen.getByTestId("arena-header-rank-slab");
    expect(rankSlab.textContent).toContain("Local Rank · Waiting");
    expect(rankSlab.textContent).toContain("$100,000");

    const simStrip = screen.getByTestId("arena-sim-strip");
    expect(simStrip.textContent).toContain("Paper money only");
    expect(simStrip.textContent).toContain("AI rivals");

    // Search hex gem opens global search modal; Menu hex gem opens How To Play modal
    expect(useModalStore.getState().isSearchOpen).toBe(false);
    fireEvent.click(screen.getByTestId("arena-hex-search"));
    expect(useModalStore.getState().isSearchOpen).toBe(true);
    useModalStore.getState().setIsSearchOpen(false);

    fireEvent.click(screen.getByTestId("arena-hex-menu"));
    expect(screen.getByTestId("how-to-play-modal")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Got It/i }));
    expect(screen.queryByTestId("how-to-play-modal")).toBeNull();
    expect(screen.getByTestId("arena-hex-trophy")).toBeInTheDocument();

    // 2. Risk cards (min-h-[56px]) & curved hologram arc deck
    for (const id of ["preset-safe", "preset-balanced", "preset-yolo", "risk-tune-btn"]) {
      expect(screen.getByTestId(id).className).toContain("min-h-[56px]");
    }
    const arcDeck = screen.getByTestId("arena-curved-arc-deck");
    expect(arcDeck.querySelector(".sb-arena-hold-ring")).toBeTruthy();

    // 3. End-to-end mission flow: BUY -> CASH OUT -> HOLD -> +10s (photonic core + tendrils) -> SELL -> CASH OUT -> End & Score
    fireEvent.click(screen.getByRole("button", { name: /^BUY$/i }));
    expect(screen.getByTestId("chart-tp-band")).toBeInTheDocument();
    expect(screen.getByTestId("chart-sl-band")).toBeInTheDocument();
    expect(screen.getByTestId("chart-end-orb-spark")).toBeInTheDocument();
    expect(screen.getByTestId("chart-current-price-tag")).toBeInTheDocument();

    const cashOutLong = screen.getByTestId("cash-out-btn");
    expect(cashOutLong.className).toContain("min-h-[56px]");
    fireEvent.click(cashOutLong);
    expect(screen.getByTestId("active-position-side").textContent).toContain("FLAT (CASH)");

    fireEvent.click(screen.getByRole("button", { name: /^HOLD/i }));
    fireEvent.click(screen.getByRole("button", { name: /\+10s/i }));
    expect(screen.getByTestId("chart-photonic-price-core")).toBeInTheDocument();
    expect(screen.getByTestId("chart-rival-tendrils")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^SELL$/i }));
    expect(screen.getByTestId("active-position-side").textContent).toContain("SHORT 25%");
    const cashOutShort = screen.getByTestId("cash-out-btn");
    expect(cashOutShort.className).toContain("min-h-[56px]");
    fireEvent.click(cashOutShort);
    expect(screen.getByTestId("active-position-side").textContent).toContain("FLAT (CASH)");

    fireEvent.click(screen.getByRole("button", { name: /End & Score/i }));
    expect(screen.getByTestId("after-action-report")).toBeInTheDocument();

    // 4. Honest footer + Arena crystal CSS rules (Dark Crystal Only, one-screen stage, reduced-motion, zero pink/purple/amber)
    const honestFooter = screen.getByTestId("arena-honest-footer");
    expect(honestFooter.textContent).toContain("Paper Simulation Only");
    expect(honestFooter.textContent).toContain("Simulated rivals / bots");

    const crystalCss = fs.readFileSync(
      path.join(process.cwd(), "src", "styles", "crystalTheme.css"),
      "utf8"
    );
    const arenaSection = crystalCss.slice(crystalCss.indexOf(".sb-arena-chart-command"));
    expect(arenaSection).toContain(".sb-arena-rank-slab");
    expect(arenaSection).toContain(".sb-arena-hex-gem");
    expect(arenaSection).toContain(".sb-arena-risk-slab--selected");
    expect(arenaSection).toContain(".sb-arena-arc-stage");
    expect(arenaSection).toContain(".sb-arena-hold-ring");
    expect(arenaSection).toContain(".sb-arena-viewport-stage");
    expect(crystalCss).not.toContain("html.day-mode");
    expect(arenaSection).toContain("@media (prefers-reduced-motion: reduce)");
    // Zero pink, purple, orange, or amber hues introduced in Arena crystal theme section
    expect(arenaSection).not.toMatch(/#(ec4899|f472b6|a855f7|c084fc|9333ea|f97316|fb923c|f59e0b|fbbf24)/i);
  });

  it("enforces mobile one-screen proportions (unclipped Local Rank capsule, non-overlapping chart controls flex slot, dock safe-area clearance above floating dock, and BUY/HOLD/SELL/CASH OUT flow)", () => {
    const origMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes("max-width: 899px"),
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    try {
      const onNavigateHome = vi.fn();
      render(<TheArenaHub onNavigateHome={onNavigateHome} />);

      // 1. 56px single-row header: Stock Bloc logo emblem/wordmark left tappable home + full unclipped LOCAL RANK center + trophy inside + compact Sign In
      const header = screen.getByTestId("arena-header-rank-slab");
      expect(header.className).toContain("h-[56px]");
      const homeLogo = screen.getByTestId("arena-header-home-logo");
      expect(homeLogo.getAttribute("href")).toBe("/");
      expect(homeLogo.textContent).toContain("STOCK");
      expect(homeLogo.textContent).toContain("BLOC");
      fireEvent.click(homeLogo);
      expect(onNavigateHome).toHaveBeenCalledTimes(1);
      const rankName = screen.getByTestId("arena-rank-name");
      expect(rankName.className).toContain("whitespace-nowrap");
      expect(rankName.className).not.toContain("truncate");
      expect(rankName.textContent).toContain("Local Rank");
      const suffixSpan = rankName.querySelector("span.hidden.sm\\:inline");
      expect(suffixSpan).toBeTruthy();
      expect(screen.getByTestId("arena-hex-trophy")).toBeInTheDocument();
      expect(screen.getByTestId("arena-header-signin-btn")).toBeInTheDocument();

      // 2. Chart controls live in their own non-overlapping flex slot ABOVE the SVG (not absolute over TP bands)
      const controlsSlot = screen.getByTestId("arena-chart-controls-slot");
      expect(controlsSlot.className).not.toContain("absolute");
      expect(controlsSlot.className).toContain("shrink-0");
      expect(screen.getByTestId("arena-chart-controls-overlay")).toBeInTheDocument();
      expect(screen.getByTestId("chart-tp-band")).toBeInTheDocument();
      expect(screen.getByTestId("chart-sl-band")).toBeInTheDocument();

      // 3. Stage clears the floating dock (94px + safe-area) so simulated rivals footer strip is fully visible above dock
      const stage = screen.getByTestId("arena-viewport-stage");
      expect(stage.className).toContain("pb-[calc(94px+env(safe-area-inset-bottom,0px))]");
      expect(screen.getByTestId("arena-stage-footer-strip").textContent).toContain(
        "SIMULATED RIVALS"
      );

      // 4. Root scroll container reserves dock clearance + 48px so last row & footer disclaimer clear Safari bar
      const root = screen.getByTestId("the-arena-root");
      expect(root.className).toContain("pb-[calc(var(--sb-x-dock-clear)+48px)]");

      // 5. Exercise live mission flow on mobile: Start -> BUY -> CASH OUT -> HOLD -> SELL -> CASH OUT -> End
      fireEvent.click(screen.getByTestId("cockpit-start-mission-btn"));
      expect(screen.getByTestId("arena-viewport-stage").className).toContain(
        "h-[calc(100dvh-96px-env(safe-area-inset-top,0px))]"
      );
      expect(screen.getByTestId("mobile-top3-leaderboard")).toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: /^BUY$/i }));
      const cashOutLong = screen.getByTestId("cash-out-btn");
      expect(cashOutLong.className).toContain("min-h-[56px]");
      fireEvent.click(cashOutLong);

      fireEvent.click(screen.getByRole("button", { name: /^HOLD/i }));
      fireEvent.click(screen.getByRole("button", { name: /\+10s/i }));
      fireEvent.click(screen.getByRole("button", { name: /^SELL$/i }));
      fireEvent.click(screen.getByTestId("cash-out-btn"));
      fireEvent.click(screen.getByRole("button", { name: /End & Score/i }));
      expect(screen.getByTestId("after-action-report")).toBeInTheDocument();
    } finally {
      window.matchMedia = origMatchMedia;
    }
  });

  it("scales /the-arena for 900px+ landscape tablet, Tesla, and desktop (max-w-1500px, 42dvh full-width 16px+ chart, equal-height risk cards, 420x120 BUY/SELL + 150px HOLD circle, centered dock)", () => {
    const origMatchMedia = window.matchMedia;
    // Simulate 900px+ landscape viewport (e.g. 1180x820 Tesla / 1366x768 / 1920x1080) -> max-width: 899px is false
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    try {
      const onNavigateHome = vi.fn();
      render(<TheArenaHub onNavigateHome={onNavigateHome} />);

      // 1. Centered 1500px max-width root with zero horizontal overflow and scroll clearance
      const root = screen.getByTestId("the-arena-root");
      expect(root.className).toContain("max-w-[1500px]");
      expect(root.className).toContain("overflow-x-hidden");

      // 2. Full-row header with tappable Stock Bloc logo, Local Rank capsule, Sign In, Search, Menu
      const header = screen.getByTestId("arena-header-rank-slab");
      expect(header.className).toContain("min-[900px]:h-[60px]");
      expect(screen.getByTestId("arena-header-home-logo")).toBeInTheDocument();
      expect(screen.getByTestId("arena-rank-name").textContent).toContain("Local Rank");
      expect(screen.getByTestId("arena-header-signin-btn")).toBeInTheDocument();
      expect(screen.getByTestId("arena-hex-search")).toBeInTheDocument();
      expect(screen.getByTestId("arena-hex-menu")).toBeInTheDocument();

      // 3. Full-width 42dvh chart with 1:1 responsive SVG aspect, non-overlapping top controls, and 16px+ SVG labels
      const chartSurface = screen.getByTestId("arena-chart-surface");
      expect(chartSurface.className).toContain("sb-arena-chart-bigscreen");
      expect(chartSurface.className).toContain("h-[42dvh]");
      const svg = chartSurface.querySelector("svg[aria-label]");
      expect(svg).toBeTruthy();
      expect(svg?.getAttribute("preserveAspectRatio")).toBe("none");

      const svgTextSizes = Array.from(svg?.querySelectorAll("text") ?? [])
        .map((el) => Number(el.getAttribute("font-size")))
        .filter((n) => Number.isFinite(n) && n > 0);
      expect(svgTextSizes.length).toBeGreaterThan(6);
      expect(Math.min(...svgTextSizes)).toBeGreaterThanOrEqual(16);

      const controlsSlot = screen.getByTestId("arena-chart-controls-slot");
      expect(controlsSlot.className).not.toContain("absolute");
      expect(screen.getByTestId("mission-timer")).toBeInTheDocument();
      expect(screen.getByTestId("cockpit-start-mission-btn")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /\+10s/i })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /End & Score/i })).toBeInTheDocument();

      // 4. Centered max-w-[1060px] deck with equal-height 4-column risk cards and 420x120 BUY/SELL + 150px HOLD circle
      const deck = screen.getByTestId("arena-execution-deck");
      expect(deck.className).toContain("max-w-[1060px]");
      for (const id of ["preset-safe", "preset-balanced", "preset-yolo", "risk-tune-btn"]) {
        expect(screen.getByTestId(id).className).toContain("sb-arena-risk-card--bigscreen");
      }
      const arcDeck = screen.getByTestId("arena-curved-arc-deck");
      expect(arcDeck.className).toContain("sb-arena-arc-stage--bigscreen");
      expect(screen.getByRole("button", { name: /^BUY$/i }).className).toContain("sb-arena-arc-wing--bigscreen");
      expect(screen.getByRole("button", { name: /^SELL$/i }).className).toContain("sb-arena-arc-wing--bigscreen");
      expect(screen.getByRole("button", { name: /^HOLD/i }).className).toContain("sb-arena-hold-ring--bigscreen");

      // 5. Footer visible above dock pre-mission; live Top 3 strip visible during live mission; leaderboard below fold
      expect(screen.getByTestId("arena-stage-footer-strip").textContent).toContain("SIMULATED RIVALS");
      expect(screen.getByTestId("live-leaderboard")).toBeInTheDocument();

      fireEvent.click(screen.getByTestId("cockpit-start-mission-btn"));
      expect(screen.getByTestId("mobile-top3-leaderboard")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: /^BUY$/i }));
      fireEvent.click(screen.getByTestId("cash-out-btn"));
      fireEvent.click(screen.getByRole("button", { name: /End & Score/i }));
      expect(screen.getByTestId("after-action-report")).toBeInTheDocument();

      // 6. Verify centered BottomNav dock + 900px+ CSS rules (420px x 120px BUY/SELL, 150px HOLD, centered transform)
      const bottomNavSource = fs.readFileSync(
        path.join(process.cwd(), "src", "components", "BottomNav.tsx"),
        "utf8"
      );
      expect(bottomNavSource).toContain("left-1/2 -translate-x-1/2");
      expect(bottomNavSource).not.toContain("md:right-6");
      expect(bottomNavSource).not.toContain("md:left-auto");

      const crystalCss = fs.readFileSync(
        path.join(process.cwd(), "src", "styles", "crystalTheme.css"),
        "utf8"
      );
      expect(crystalCss).toContain("transform: translateX(-50%) !important;");
      expect(crystalCss).toContain("max-width: 420px;");
      expect(crystalCss).toContain("height: 120px;");
      expect(crystalCss).toContain("width: 150px !important;");
      expect(crystalCss).toContain("@media (min-width: 900px) and (max-height: 800px)");
    } finally {
      window.matchMedia = origMatchMedia;
    }
  });

  it("enforces chart hierarchy: plain AI bots legend, rivals dim toggle, single right-rail TP/SL chips, non-truncated lesson, bright transparent laser tendrils, and phone landscape cockpit", () => {
    render(<TheArenaHub />);

    // 1. Plain AI bot explanation & compact chart legend (PRICE, AI RIVALS, TP, SL)
    const simStrip = screen.getByTestId("arena-sim-strip");
    expect(simStrip.textContent).toContain("4 AI rivals (bots, not humans)");

    const legendBar = screen.getByTestId("chart-legend-bar");
    expect(legendBar.textContent).toContain("PRICE");
    expect(legendBar.textContent).toContain("AI RIVALS");
    expect(legendBar.textContent).toContain("4 labeled AI bots, not humans");
    expect(legendBar.textContent).toContain("bot paper equity");
    expect(legendBar.textContent).toContain("TP");
    expect(legendBar.textContent).toContain("SL");

    // 2. Rivals dim toggle defaults dimmed (visible but secondary to price hero) and toggles cleanly
    const chartSurface = screen.getByTestId("arena-chart-surface");
    expect(chartSurface.getAttribute("data-rivals-dimmed")).toBe("true");
    const dimToggle = screen.getByTestId("chart-rivals-dim-toggle");
    expect(dimToggle.textContent).toContain("Rivals: Dim");
    fireEvent.click(dimToggle);
    expect(chartSurface.getAttribute("data-rivals-dimmed")).toBe("false");
    expect(dimToggle.textContent).toContain("Rivals: Bright");

    // 3. Start mission + BUY + +10s: ZERO duplicate in-plot TP/SL pills; single right-rail TP/SL chips only
    fireEvent.click(screen.getByTestId("cockpit-start-mission-btn"));
    fireEvent.click(screen.getByRole("button", { name: /^BUY$/i }));
    fireEvent.click(screen.getByRole("button", { name: /\+10s Step/i }));

    const svgEl = chartSurface.querySelector('svg[role="img"]');
    expect(svgEl).not.toBeNull();
    const svgText = svgEl?.textContent || "";
    expect(svgText).not.toContain("TP +4% (ENTRY)");
    expect(svgText).not.toContain("SL -2% (ENTRY)");
    expect(svgText).not.toContain("GOAL · TP");
    expect(svgText).not.toContain("SAFETY NET · SL");
    expect(svgText).toContain("TP +4%");
    expect(svgText).toContain("SL -2%");

    // 4. Full non-truncated lesson strip (no Tailwind truncate class)
    const lessonCallout = screen.getByTestId("chart-lesson-callout");
    expect(lessonCallout.innerHTML).not.toContain("truncate");
    expect((lessonCallout.textContent || "").length).toBeGreaterThan(24);

    // 5. Bright transparent cyan/teal/emerald/sapphire laser tendrils layer present behind Arena
    const tendrilsLayer = screen.getByTestId("arena-bg-laser-tendrils");
    expect(tendrilsLayer).toBeInTheDocument();
    expect(tendrilsLayer.innerHTML).toContain("#00f5d4");
    expect(tendrilsLayer.innerHTML).toContain("#10b981");
    expect(tendrilsLayer.innerHTML).toContain("#38bdf8");
    expect(tendrilsLayer.innerHTML).not.toMatch(
      /#(ec4899|f472b6|a855f7|c084fc|9333ea|f97316|fb923c|f59e0b|fbbf24)/i
    );
  });

  it("renders unified full-width phone landscape cockpit without dock overlap at 844x390", () => {
    const origMatchMedia = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches:
        query.includes("max-width: 899px") ||
        query.includes("max-height: 520px"),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })) as unknown as typeof window.matchMedia;

    try {
      render(<TheArenaHub />);
      const stage = screen.getByTestId("arena-viewport-stage");
      expect(stage.className).toContain("sb-arena-landscape-stage");
      expect(screen.getByTestId("arena-chart-surface").className).toContain(
        "sb-arena-chart-landscape"
      );
      expect(screen.getByTestId("risk-presets-bar").className).toContain(
        "sb-arena-risk-row--landscape"
      );
      expect(screen.getByTestId("arena-curved-arc-deck").className).toContain(
        "sb-arena-arc-stage--landscape"
      );
      // Left-edge SVG rival rail active on wide landscape phone
      expect(screen.getByTestId("chart-rival-left-legend")).toBeInTheDocument();
    } finally {
      window.matchMedia = origMatchMedia;
    }
  });
});



