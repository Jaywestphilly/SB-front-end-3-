// @vitest-environment jsdom
import React, { useRef } from "react";
import fs from "fs";
import path from "path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import {
  advanceMissionTick,
  computeAfterActionReport,
  computeSimulatedTelemetry,
  createInitialMissionState,
  executeMissionOrder,
  finalizeMission,
  getCharacterTimelineEvents,
  getConceptTimelineEvents,
  getScenarioById,
  getSimulatedAgentStations,
} from "./arenaSimulationEngine";
import { computeArenaCoreState, type ArenaCoreStateInput } from "./arenaCoreState";
import { ArenaCrystalCore, ArenaTendrilCanvas } from "./ArenaCoreTendrilViz";
import { TheArenaHub } from "./TheArenaHub";

function buildInput(
  overrides: Partial<ArenaCoreStateInput> = {},
  scenarioId: "breakout-trap" | "liquidity-sweep" | "volatility-squeeze" = "breakout-trap"
): ArenaCoreStateInput {
  const scenario = getScenarioById(scenarioId);
  const mission = overrides.mission ?? createInitialMissionState(scenarioId);
  const tick = mission.tick;
  return {
    mission,
    scenario,
    agentStations: getSimulatedAgentStations(scenario, tick),
    telemetry: computeSimulatedTelemetry(scenario, tick),
    conceptEvents: getConceptTimelineEvents(scenario),
    characterEvents: getCharacterTimelineEvents(scenario),
    activeFlash: null,
    lastHumanAction: null,
    lastHumanActionTick: null,
    afterActionReport: null,
    ...overrides,
  };
}

describe("Stock Bloc Arena Crystal Core & Laser Tendril State Mapping", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("maps every Arena action & simulation event to its exact color, shockwave, shake, and lock state", () => {
    // 1. IDLE (pre-game standby)
    const idle = computeArenaCoreState(buildInput());
    expect(idle.mode).toBe("IDLE");
    expect(idle.colorHex).toBe("#00f5d4");
    expect(idle.shouldShake).toBe(false);
    expect(idle.isLocked).toBe(false);
    expect(idle.shockwaveKind).toBe("NONE");

    // 2. BUY -> green (#10b981)
    let buyMission = createInitialMissionState("breakout-trap");
    buyMission = executeMissionOrder(buyMission, "BUY");
    const buyState = computeArenaCoreState(
      buildInput({
        mission: buyMission,
        lastHumanAction: "BUY",
        lastHumanActionTick: buyMission.tick,
      })
    );
    expect(buyState.mode).toBe("BUY");
    expect(buyState.colorHex).toBe("#10b981");
    expect(buyState.tendrils.deck.colorHex).toBe("#10b981");

    // 3. SELL -> red (#f43f5e)
    let sellMission = createInitialMissionState("breakout-trap");
    sellMission = executeMissionOrder(sellMission, "SELL");
    const sellState = computeArenaCoreState(
      buildInput({
        mission: sellMission,
        lastHumanAction: "SELL",
        lastHumanActionTick: sellMission.tick,
      })
    );
    expect(sellState.mode).toBe("SELL");
    expect(sellState.colorHex).toBe("#f43f5e");
    expect(sellState.tendrils.chart.colorHex).toBe("#f43f5e");

    // 4. HOLD -> blue (#38bdf8)
    let holdMission = createInitialMissionState("breakout-trap");
    holdMission = executeMissionOrder(holdMission, "HOLD");
    const holdState = computeArenaCoreState(
      buildInput({
        mission: holdMission,
        lastHumanAction: "HOLD",
        lastHumanActionTick: holdMission.tick,
      })
    );
    expect(holdState.mode).toBe("HOLD");
    expect(holdState.colorHex).toBe("#38bdf8");
    expect(holdState.tendrils.feed.colorHex).toBe("#38bdf8");

    // 5. TRAP WARNING -> amber (#f59e0b) + shake
    const sc = getScenarioById("breakout-trap");
    const trapTick = getConceptTimelineEvents(sc).find(
      (ev) => ev.tone === "rose" || ev.tone === "amber"
    )!.tick;
    const trapMission = {
      ...createInitialMissionState("breakout-trap"),
      status: "RUNNING" as const,
      tick: trapTick,
      remainingSeconds: 90 - trapTick,
    };
    const trapState = computeArenaCoreState(buildInput({ mission: trapMission }));
    expect(trapState.mode).toBe("TRAP_WARNING");
    expect(trapState.colorHex).toBe("#f59e0b");
    expect(trapState.shouldShake).toBe(true);

    // 6. LIQUIDATION -> red shockwave + shake
    const liqState = computeArenaCoreState(
      buildInput({ mission: trapMission, activeFlash: "LIQUIDATION" })
    );
    expect(liqState.mode).toBe("LIQUIDATION");
    expect(liqState.colorHex).toBe("#f43f5e");
    expect(liqState.shockwaveKind).toBe("LIQUIDATION_RED");
    expect(liqState.shouldShake).toBe(true);

    // 7. TAKE PROFIT (disciplined) -> green burst
    const tpState = computeArenaCoreState(
      buildInput({ mission: buyMission, activeFlash: "TAKE_PROFIT" })
    );
    expect(tpState.mode).toBe("TAKE_PROFIT");
    expect(tpState.colorHex).toBe("#10b981");
    expect(tpState.shockwaveKind).toBe("TAKE_PROFIT_GREEN");
    expect(tpState.isLocked).toBe(false);

    // 8. DISCIPLINE CAP -> amber lock (via reckless TP flash, reckless open position, or report cap)
    const capFlash = computeArenaCoreState(
      buildInput({ mission: buyMission, activeFlash: "TAKE_PROFIT_RECKLESS" })
    );
    expect(capFlash.mode).toBe("DISCIPLINE_CAP");
    expect(capFlash.colorHex).toBe("#f59e0b");
    expect(capFlash.shockwaveKind).toBe("DISCIPLINE_CAP_LOCK");
    expect(capFlash.isLocked).toBe(true);

    let recklessOpen = {
      ...createInitialMissionState("breakout-trap"),
      selectedSizePct: 100,
      selectedStopLossPct: null,
    };
    recklessOpen = executeMissionOrder(recklessOpen, "BUY");
    const capOpen = computeArenaCoreState(
      buildInput({
        mission: recklessOpen,
        lastHumanAction: "BUY",
        lastHumanActionTick: recklessOpen.tick,
      })
    );
    expect(capOpen.mode).toBe("DISCIPLINE_CAP");
    expect(capOpen.isLocked).toBe(true);
    expect(capOpen.colorHex).toBe("#f59e0b");

    // Also locks when completed After-Action Report has recklessProfitWarning
    for (let i = 0; i < 12; i++) recklessOpen = advanceMissionTick(recklessOpen);
    recklessOpen = executeMissionOrder(recklessOpen, "CLOSE");
    recklessOpen = finalizeMission(recklessOpen, "MANUAL");
    const capReport = computeAfterActionReport(recklessOpen);
    expect(capReport.recklessProfitWarning).toBe(true);
    const postCapState = computeArenaCoreState(
      buildInput({ mission: recklessOpen, afterActionReport: capReport })
    );
    expect(postCapState.mode).toBe("DISCIPLINE_CAP");
    expect(postCapState.isLocked).toBe(true);
  });

  it("scales tendril thickness and pulse speed with signal strength, price velocity, rival equity delta, and lesson events", () => {
    const scenario = getScenarioById("breakout-trap");

    // Quiet baseline at tick 0 with 10% size
    const calmMission = {
      ...createInitialMissionState("breakout-trap"),
      selectedSizePct: 10,
    };
    const calm = computeArenaCoreState(buildInput({ mission: calmMission }));

    // High signal strength (50% open LONG)
    let strongSignalMission = {
      ...createInitialMissionState("breakout-trap"),
      selectedSizePct: 50,
    };
    strongSignalMission = executeMissionOrder(strongSignalMission, "BUY");
    const strongSignal = computeArenaCoreState(buildInput({ mission: strongSignalMission }));
    expect(strongSignal.drivers.signalStrength).toBeGreaterThan(calm.drivers.signalStrength);
    expect(strongSignal.tendrils.deck.thickness).toBeGreaterThan(calm.tendrils.deck.thickness);
    expect(strongSignal.tendrils.deck.pulseSpeed).toBeGreaterThan(calm.tendrils.deck.pulseSpeed);

    // High price velocity + rival liquidation + active lesson event at tick 22 (FOMO liquidated)
    const sweepMission = {
      ...createInitialMissionState("breakout-trap"),
      status: "RUNNING" as const,
      tick: 22,
      remainingSeconds: 68,
    };
    const intense = computeArenaCoreState(buildInput({ mission: sweepMission }));
    expect(scenario.bars[22]).toBeDefined();
    expect(intense.drivers.priceVelocity).toBeGreaterThan(calm.drivers.priceVelocity);
    expect(intense.drivers.rivalEquityDelta).toBeGreaterThan(calm.drivers.rivalEquityDelta);
    expect(intense.drivers.lessonActivity).toBeGreaterThan(calm.drivers.lessonActivity);

    expect(intense.tendrils.chart.thickness).toBeGreaterThan(calm.tendrils.chart.thickness);
    expect(intense.tendrils.leaderboard.thickness).toBeGreaterThan(
      calm.tendrils.leaderboard.thickness
    );
    expect(intense.tendrils.feed.pulseSpeed).toBeGreaterThan(calm.tendrils.feed.pulseSpeed);
  });

  it("respects prefers-reduced-motion, pauses rAF when offscreen or hidden, and cleans up observers without memory leaks", () => {
    const rafSpy = vi
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation(() => 42);
    const cancelSpy = vi
      .spyOn(window, "cancelAnimationFrame")
      .mockImplementation(() => {});

    let intersectCb: ((entries: Array<{ isIntersecting: boolean }>) => void) | null = null;
    const disconnectIO = vi.fn();
    const disconnectRO = vi.fn();

    class MockIntersectionObserver {
      constructor(cb: (entries: Array<{ isIntersecting: boolean }>) => void) {
        intersectCb = cb;
      }
      observe() {}
      disconnect() {
        disconnectIO();
      }
    }
    class MockResizeObserver {
      observe() {}
      disconnect() {
        disconnectRO();
      }
    }

    const origIO = globalThis.IntersectionObserver;
    const origRO = globalThis.ResizeObserver;
    globalThis.IntersectionObserver =
      MockIntersectionObserver as unknown as typeof IntersectionObserver;
    globalThis.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;

    const mockCtx = {
      save: vi.fn(),
      restore: vi.fn(),
      setTransform: vi.fn(),
      clearRect: vi.fn(),
      beginPath: vi.fn(),
      arc: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      bezierCurveTo: vi.fn(),
      setLineDash: vi.fn(),
      createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
      createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
      globalCompositeOperation: "source-over",
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 1,
      lineCap: "butt",
    };

    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      mockCtx as unknown as CanvasRenderingContext2D
    );

    const sampleState = computeArenaCoreState(buildInput());

    const Harness: React.FC<{ reduced: boolean }> = ({ reduced }) => {
      const containerRef = useRef<HTMLDivElement | null>(null);
      const refA = useRef<HTMLDivElement | null>(null);
      const refB = useRef<HTMLDivElement | null>(null);
      return (
        <div ref={containerRef}>
          <div ref={refA} />
          <div ref={refB} />
          <ArenaTendrilCanvas
            containerRef={containerRef}
            coreDesktopRef={refA}
            coreMobileRef={refB}
            chartRef={refB}
            feedRef={refB}
            leaderboardRef={refB}
            mobileLeaderboardRef={refB}
            deckRef={refB}
            coreState={sampleState}
            reducedMotion={reduced}
          />
        </div>
      );
    };

    try {
      // 1. Reduced motion: zero rAF loop scheduled
      const { unmount: unmountReduced } = render(<Harness reduced={true} />);
      expect(rafSpy).not.toHaveBeenCalled();
      expect(screen.getByTestId("arena-tendril-canvas").getAttribute("data-reduced-motion")).toBe(
        "true"
      );
      unmountReduced();
      expect(disconnectIO).toHaveBeenCalledTimes(1);
      expect(disconnectRO).toHaveBeenCalledTimes(1);

      // 2. Active motion: schedules rAF, pauses cleanly when offscreen, and cancels on unmount
      const { unmount } = render(<Harness reduced={false} />);
      expect(rafSpy).toHaveBeenCalled();

      // Simulate scrolling offscreen -> cancels rAF
      intersectCb?.([{ isIntersecting: false }]);
      expect(cancelSpy).toHaveBeenCalledWith(42);

      // Simulate returning to view -> resumes rAF
      const callsBeforeResume = rafSpy.mock.calls.length;
      intersectCb?.([{ isIntersecting: true }]);
      expect(rafSpy.mock.calls.length).toBeGreaterThan(callsBeforeResume);

      // Unmount cleans up rAF + observers
      unmount();
      expect(cancelSpy).toHaveBeenCalled();
      expect(disconnectIO).toHaveBeenCalledTimes(2);
      expect(disconnectRO).toHaveBeenCalledTimes(2);
    } finally {
      globalThis.IntersectionObserver = origIO;
      globalThis.ResizeObserver = origRO;
    }
  });

  it("integrates live Arena Core & Tendril Viz inside TheArenaHub with live BUY/SELL/HOLD/CAP color shifts and CSS reduced-motion coverage", () => {
    render(<TheArenaHub />);

    const desktopCore = screen.getByTestId("arena-crystal-core-desktop");
    const mobileCore = screen.getByTestId("arena-crystal-core-mobile");
    const canvas = screen.getByTestId("arena-tendril-canvas");

    expect(desktopCore.getAttribute("data-core-mode")).toBe("IDLE");
    expect(mobileCore.getAttribute("data-core-mode")).toBe("IDLE");
    expect(canvas.getAttribute("data-core-mode")).toBe("IDLE");

    // Simulation / paper labels stay visible; zero Grok branding or leverage claims
    const combinedText = `${desktopCore.textContent} ${mobileCore.textContent}`;
    expect(combinedText).toMatch(/SIM|PAPER/i);
    expect(combinedText).not.toMatch(/grok|leverage/i);

    // Live BUY -> green (#10b981)
    fireEvent.click(screen.getByRole("button", { name: /^BUY$/i }));
    expect(desktopCore.getAttribute("data-core-mode")).toBe("BUY");
    expect(desktopCore.getAttribute("data-core-color")).toBe("#10b981");

    // Live HOLD -> blue (#38bdf8)
    fireEvent.click(screen.getByRole("button", { name: /^HOLD/i }));
    expect(desktopCore.getAttribute("data-core-mode")).toBe("HOLD");
    expect(desktopCore.getAttribute("data-core-color")).toBe("#38bdf8");

    // Close LONG then SELL -> red (#f43f5e)
    fireEvent.click(screen.getByRole("button", { name: /^SELL$/i }));
    fireEvent.click(screen.getByRole("button", { name: /^SELL$/i }));
    expect(desktopCore.getAttribute("data-core-mode")).toBe("SELL");
    expect(desktopCore.getAttribute("data-core-color")).toBe("#f43f5e");

    // Reckless YOLO (100% + SL Off) BUY -> DISCIPLINE_CAP amber lock (#f59e0b) + warning
    fireEvent.click(screen.getByRole("button", { name: /^BUY$/i })); // closes SHORT
    fireEvent.click(screen.getByTestId("preset-yolo"));
    expect(screen.getByTestId("yolo-discipline-warning")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^BUY$/i }));
    expect(desktopCore.getAttribute("data-core-mode")).toBe("DISCIPLINE_CAP");
    expect(desktopCore.getAttribute("data-core-color")).toBe("#f59e0b");
    expect(screen.getByTestId("core-discipline-lock-desktop")).toBeInTheDocument();

    // Verify CSS includes Arena Core shell + reduced-motion overrides
    const css = fs.readFileSync(
      path.join(process.cwd(), "src", "styles", "design-tokens.css"),
      "utf8"
    );
    expect(css).toContain(".sb-arena-core-shell");
    const reducedSection = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
    expect(reducedSection).toContain(".sb-arena-core-ring-outer");
    expect(reducedSection).toContain(".sb-arena-core-prism");
    expect(reducedSection).toContain(".sb-arena-core-shockwave");
    expect(reducedSection).toContain(".sb-arena-core-trap-shake");
  });

  it("renders ArenaCrystalCore cleanly in both desktop and mobile variants with SB IQ, equity, and countdown", () => {
    const state = computeArenaCoreState(buildInput());
    render(
      <>
        <ArenaCrystalCore
          coreState={state}
          sbIq={84}
          equity={102500}
          pnlPct={2.5}
          remainingSeconds={75}
          variant="desktop"
        />
        <ArenaCrystalCore
          coreState={state}
          sbIq={84}
          equity={102500}
          pnlPct={2.5}
          remainingSeconds={75}
          variant="mobile"
        />
      </>
    );

    expect(screen.getByTestId("arena-crystal-core-desktop").textContent).toContain("84");
    expect(screen.getByTestId("arena-crystal-core-desktop").textContent).toContain("01:15");
    expect(screen.getByTestId("arena-crystal-core-desktop").textContent).toContain("$102,500");
    expect(screen.getByTestId("arena-crystal-core-mobile").textContent).toContain("84");
    expect(screen.getByTestId("arena-crystal-core-mobile").textContent).toContain("01:15");
  });

  it("maintains elevated IDLE visibility floor, interior screen-blended canvas layer, and full curved Bezier reduced-motion rendering", () => {
    // 1. Pre-mission IDLE visibility floor: every tendril has strong thickness & >=2 bright plasma packets
    const idle = computeArenaCoreState(buildInput());
    for (const key of ["chart", "leaderboard", "feed", "deck"] as const) {
      expect(idle.tendrils[key].thickness).toBeGreaterThanOrEqual(2.8);
      expect(idle.tendrils[key].packetCount).toBeGreaterThanOrEqual(2);
    }

    // 2. Interior screen-blended overlay inside isolated solo-ops-cockpit; Pro Desk reveals Order Book & telemetry bars
    const { unmount: unmountHub } = render(<TheArenaHub />);
    const cockpit = screen.getByTestId("solo-ops-cockpit");
    const hubCanvas = screen.getByTestId("arena-tendril-canvas");
    expect(cockpit.className).toContain("isolate");
    expect(hubCanvas.className).toContain("z-[3]");
    expect(hubCanvas.className).toContain("mix-blend-screen");
    expect(hubCanvas.getAttribute("data-tendril-layer")).toBe("interior-screen");
    expect(screen.getByTestId("arcade-shield-card")).toBeInTheDocument();
    expect(screen.queryByTestId("arena-order-book-panel")).toBeNull();
    expect(screen.queryByTestId("core-telemetry-bars")).toBeNull();

    fireEvent.click(screen.getByTestId("pro-desk-toggle"));
    expect(screen.getByTestId("arena-order-book-panel")).toBeInTheDocument();
    expect(screen.getByTestId("core-telemetry-bars")).toBeInTheDocument();
    unmountHub();

    // 3. Reduced motion draws full curved Bezier tendrils + interior socket glows (never bare straight lines) with 0 rAF calls
    const rafSpy = vi.spyOn(window, "requestAnimationFrame").mockImplementation(() => 77);
    const mockCtx = {
      save: vi.fn(),
      restore: vi.fn(),
      setTransform: vi.fn(),
      clearRect: vi.fn(),
      beginPath: vi.fn(),
      arc: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      bezierCurveTo: vi.fn(),
      setLineDash: vi.fn(),
      createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
      createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
      globalCompositeOperation: "source-over",
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 1,
      lineCap: "butt",
    };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      mockCtx as unknown as CanvasRenderingContext2D
    );
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (
      this: HTMLElement
    ) {
      const id = this.getAttribute("data-box");
      if (id === "container") return { left: 0, top: 0, right: 1200, bottom: 720, width: 1200, height: 720, x: 0, y: 0, toJSON: () => ({}) };
      if (id === "core") return { left: 40, top: 100, right: 116, bottom: 176, width: 76, height: 76, x: 40, y: 100, toJSON: () => ({}) };
      if (id === "chart") return { left: 320, top: 80, right: 860, bottom: 420, width: 540, height: 340, x: 320, y: 80, toJSON: () => ({}) };
      if (id === "board") return { left: 880, top: 80, right: 1180, bottom: 380, width: 300, height: 300, x: 880, y: 80, toJSON: () => ({}) };
      if (id === "book") return { left: 880, top: 400, right: 1180, bottom: 600, width: 300, height: 200, x: 880, y: 400, toJSON: () => ({}) };
      if (id === "deck") return { left: 320, top: 440, right: 860, bottom: 600, width: 540, height: 160, x: 320, y: 440, toJSON: () => ({}) };
      if (id === "feed") return { left: 20, top: 610, right: 1180, bottom: 710, width: 1160, height: 100, x: 20, y: 610, toJSON: () => ({}) };
      return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0, toJSON: () => ({}) };
    });

    const buyMission = executeMissionOrder(createInitialMissionState("breakout-trap"), "BUY");
    const buyState = computeArenaCoreState(
      buildInput({ mission: buyMission, lastHumanAction: "BUY", lastHumanActionTick: buyMission.tick })
    );

    const ReducedHarness: React.FC<{ state: ReturnType<typeof computeArenaCoreState> }> = ({ state }) => {
      const containerRef = useRef<HTMLDivElement | null>(null);
      const coreRef = useRef<HTMLDivElement | null>(null);
      const mobileCoreRef = useRef<HTMLDivElement | null>(null);
      const chartRef = useRef<HTMLDivElement | null>(null);
      const boardRef = useRef<HTMLDivElement | null>(null);
      const bookRef = useRef<HTMLDivElement | null>(null);
      const deckRef = useRef<HTMLDivElement | null>(null);
      const feedRef = useRef<HTMLDivElement | null>(null);
      return (
        <div ref={containerRef} data-box="container">
          <div ref={coreRef} data-box="core" />
          <div ref={chartRef} data-box="chart" />
          <div ref={boardRef} data-box="board" />
          <div ref={bookRef} data-box="book" />
          <div ref={deckRef} data-box="deck" />
          <div ref={feedRef} data-box="feed" />
          <ArenaTendrilCanvas
            containerRef={containerRef}
            coreDesktopRef={coreRef}
            coreMobileRef={mobileCoreRef}
            chartRef={chartRef}
            feedRef={feedRef}
            leaderboardRef={boardRef}
            mobileLeaderboardRef={mobileCoreRef}
            deckRef={deckRef}
            orderBookRef={bookRef}
            coreState={state}
            reducedMotion={true}
          />
        </div>
      );
    };

    const { rerender, unmount } = render(<ReducedHarness state={idle} />);
    expect(rafSpy).not.toHaveBeenCalled();
    // 5 desktop tendrils (chart, leaderboard, feed, deck, orderBook) x 4 curved passes = 20 bezierCurveTo calls
    expect(mockCtx.bezierCurveTo.mock.calls.length).toBeGreaterThanOrEqual(20);
    expect(mockCtx.arc.mock.calls.length).toBeGreaterThanOrEqual(15);

    const callsBeforeUpdate = mockCtx.bezierCurveTo.mock.calls.length;
    rerender(<ReducedHarness state={buyState} />);
    expect(rafSpy).not.toHaveBeenCalled();
    expect(mockCtx.bezierCurveTo.mock.calls.length).toBeGreaterThan(callsBeforeUpdate);
    unmount();
  });
});
