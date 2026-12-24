import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion, useReducedMotion } from "framer-motion";
import {
  Activity,
  Award,
  ChevronDown,
  ChevronUp,
  FastForward,
  FileCheck2,
  Flame,
  Pause,
  Play,
  Radio,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Target,
  TrendingDown,
  TrendingUp,
  Trophy,
  Users,
  Zap,
} from "lucide-react";
import {
  ARENA_SCENARIOS,
  ARENA_STORAGE_KEY,
  advanceMissionTick,
  buildArenaActionFeed,
  computeAfterActionReport,
  computeLiveLeaderboard,
  computeMarkToMarketEquity,
  computeSimulatedTelemetry,
  computeUnrealizedPnl,
  createInitialMissionState,
  executeMissionOrder,
  finalizeMission,
  generateSimulatedOrderBook,
  generateSimulatedTape,
  getCharacterTimelineEvents,
  getScenarioById,
  getSimulatedAgentStations,
  getSimulatedHumanBenchmarks,
  type AfterActionReport,
  type ArenaCharacterId,
  type ArenaScenarioId,
  type LocalOperatorRecord,
  type MissionState,
} from "./arenaSimulationEngine";
import { BattlefieldChart, SoloOpsChart } from "./ArenaCharts";

const SIZE_OPTIONS = [10, 25, 50, 75, 100] as const;
const STOP_LOSS_OPTIONS: ReadonlyArray<number | null> = [null, 1, 2, 3.5, 5];
const TAKE_PROFIT_OPTIONS: ReadonlyArray<number | null> = [null, 2, 4, 6, 8];

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function loadLocalHistory(): LocalOperatorRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(ARENA_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, 12);
  } catch {
    return [];
  }
}

function saveLocalHistory(records: LocalOperatorRecord[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ARENA_STORAGE_KEY, JSON.stringify(records.slice(0, 12)));
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export interface TheArenaHubProps {
  onMissionActiveChange?: (isLive: boolean) => void;
}

export const TheArenaHub: React.FC<TheArenaHubProps> = ({
  onMissionActiveChange,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [mission, setMission] = useState<MissionState>(() =>
    createInitialMissionState("breakout-trap")
  );
  const [playbackSpeed, setPlaybackSpeed] = useState<1 | 2>(1);
  const [selectedStationId, setSelectedStationId] =
    useState<ArenaCharacterId>("char-aegis");
  const [microBookTab, setMicroBookTab] = useState<"book" | "tape">("book");
  const [isMobileRiskOpen, setIsMobileRiskOpen] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return false;
    }
    return window.matchMedia("(max-width: 1023px)").matches;
  });
  const [localHistory, setLocalHistory] = useState<LocalOperatorRecord[]>(() =>
    loadLocalHistory()
  );

  const isLiveMission =
    mission.status === "RUNNING" || mission.status === "PAUSED";

  // Track mobile (<1024px) viewport so live-mission sticky Execution Deck portals to document.body (immune to ancestor transforms/backdrop-filter)
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mq = window.matchMedia("(max-width: 1023px)");
    const update = () => setIsMobileViewport(mq.matches);
    update();
    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", update);
      return () => mq.removeEventListener("change", update);
    }
    mq.addListener(update);
    return () => mq.removeListener(update);
  }, []);

  // Notify App shell to shrink mobile sticky header & hide Senate/SEC banner during live mission
  useEffect(() => {
    onMissionActiveChange?.(isLiveMission);
  }, [isLiveMission, onMissionActiveChange]);

  useEffect(() => {
    return () => {
      onMissionActiveChange?.(false);
    };
  }, [onMissionActiveChange]);

  // Snap to top on mobile when entering a live mission so the one-screen cockpit frames instantly
  const prevLiveRef = useRef(false);
  useEffect(() => {
    if (isLiveMission && !prevLiveRef.current) {
      if (typeof window !== "undefined" && window.innerWidth < 1024) {
        window.scrollTo({ top: 0, left: 0, behavior: "instant" });
      }
    }
    if (!isLiveMission) {
      setIsMobileRiskOpen(false);
    }
    prevLiveRef.current = isLiveMission;
  }, [isLiveMission]);

  // Event-driven cinematic feedback state (strictly bound to real simulation events)
  const [activeFlash, setActiveFlash] = useState<
    "LIQUIDATION" | "STOP_LOSS" | "TAKE_PROFIT" | null
  >(null);
  const [shakeKey, setShakeKey] = useState<number>(0);

  // Refs to detect newly-crossed events cleanly without duplicate triggers
  const missionRunIdRef = useRef<number>(1);
  const savedRunIdRef = useRef<number>(0);
  const prevTickRef = useRef<number>(0);
  const prevLedgerLenRef = useRef<number>(1);

  const scenario = useMemo(
    () => getScenarioById(mission.scenarioId),
    [mission.scenarioId]
  );

  const currentBar = scenario.bars[Math.min(mission.tick, scenario.bars.length - 1)];
  const telemetry = useMemo(
    () => computeSimulatedTelemetry(scenario, mission.tick),
    [scenario, mission.tick]
  );
  const orderBook = useMemo(
    () => generateSimulatedOrderBook(scenario, mission.tick),
    [scenario, mission.tick]
  );
  const tape = useMemo(
    () => generateSimulatedTape(scenario, mission.tick, 9),
    [scenario, mission.tick]
  );
  const characterEvents = useMemo(
    () => getCharacterTimelineEvents(scenario),
    [scenario]
  );
  const agentStations = useMemo(
    () => getSimulatedAgentStations(scenario, mission.tick),
    [scenario, mission.tick]
  );
  const liveLeaderboard = useMemo(
    () => computeLiveLeaderboard(mission, scenario),
    [mission, scenario]
  );
  const actionFeed = useMemo(
    () => buildArenaActionFeed(mission, scenario),
    [mission, scenario]
  );

  const selectedStation =
    agentStations.find((s) => s.id === selectedStationId) ?? agentStations[0];
  const fomoStation =
    agentStations.find((s) => s.id === "char-fomo") ??
    agentStations[agentStations.length - 1];

  const humanBenchmarks = useMemo(
    () => getSimulatedHumanBenchmarks(localHistory),
    [localHistory]
  );

  const markEquity = useMemo(() => computeMarkToMarketEquity(mission), [mission]);
  const unrealizedPnl = useMemo(
    () => computeUnrealizedPnl(mission.position, currentBar.close),
    [mission.position, currentBar.close]
  );
  const sessionPnlDollar = markEquity - mission.startingCapital;
  const sessionPnlPct = (sessionPnlDollar / mission.startingCapital) * 100;

  const afterActionReport: AfterActionReport | null = useMemo(() => {
    if (mission.status !== "COMPLETED") return null;
    return computeAfterActionReport(mission);
  }, [mission]);

  // Event-driven cinematic triggers: FOMO liquidation shake, Stop Loss red flash, Take Profit green burst
  useEffect(() => {
    const prevTick = prevTickRef.current;
    const prevLedgerLen = prevLedgerLenRef.current;
    prevTickRef.current = mission.tick;
    prevLedgerLenRef.current = mission.ledger.length;

    let triggered: "LIQUIDATION" | "STOP_LOSS" | "TAKE_PROFIT" | null = null;

    // 1. Check newly appended human stop-loss or take-profit ledger events
    if (mission.ledger.length > prevLedgerLen) {
      const newReceipts = mission.ledger.slice(prevLedgerLen);
      if (newReceipts.some((r) => r.action === "STOP_LOSS_TRIGGERED")) {
        triggered = "STOP_LOSS";
      } else if (newReceipts.some((r) => r.action === "TAKE_PROFIT_TRIGGERED")) {
        triggered = "TAKE_PROFIT";
      }
    }

    // 2. Check if FOMO liquidation tick was just crossed
    if (mission.tick > prevTick) {
      const crossedLiq = characterEvents.some(
        (ev) =>
          ev.type === "LIQUIDATED" &&
          ev.tick > prevTick &&
          ev.tick <= mission.tick
      );
      if (crossedLiq) {
        triggered = "LIQUIDATION";
        setShakeKey((k) => k + 1);
      }
    }

    if (!triggered) return;
    setActiveFlash(triggered);
    const timeoutId = window.setTimeout(() => {
      setActiveFlash((curr) => (curr === triggered ? null : curr));
    }, 820);
    return () => window.clearTimeout(timeoutId);
  }, [mission.tick, mission.ledger, characterEvents]);

  // Persist each completed run once with its exact Trust Ledger final receipt hash
  useEffect(() => {
    if (!afterActionReport) return;
    const activeRunId = missionRunIdRef.current;
    if (savedRunIdRef.current === activeRunId) return;
    savedRunIdRef.current = activeRunId;

    const latestLedgerHash =
      mission.ledger[mission.ledger.length - 1]?.receiptHash ??
      afterActionReport.finalReceiptHash;

    const record: LocalOperatorRecord = {
      id: `run-${activeRunId}-${afterActionReport.scenarioId}-${latestLedgerHash}`,
      scenarioId: afterActionReport.scenarioId,
      scenarioName: afterActionReport.scenarioName,
      sbIqScore: afterActionReport.sbIqScore,
      grade: afterActionReport.grade,
      netPnlPct: afterActionReport.netPnlPct,
      maxDrawdownPct: afterActionReport.maxDrawdownPct,
      stopUsagePct: afterActionReport.stopUsagePct,
      finalReceiptHash: latestLedgerHash,
    };

    setLocalHistory((prev) => {
      const next = [record, ...prev].slice(0, 12);
      saveLocalHistory(next);
      return next;
    });
  }, [afterActionReport, mission.ledger]);

  // 90-second deterministic simulation timer loop — volatility regimes subtly accelerate tape pace
  useEffect(() => {
    if (mission.status !== "RUNNING") return;
    const isHighVol =
      currentBar.regime === "Expansion" || currentBar.regime === "Sweep";
    const baseMs = playbackSpeed === 2 ? 500 : 1000;
    const intervalMs = isHighVol ? Math.round(baseMs * 0.78) : baseMs;
    const timer = window.setInterval(() => {
      setMission((prev) => advanceMissionTick(prev));
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [mission.status, playbackSpeed, currentBar.regime]);

  const startFreshScenario = useCallback(
    (scenarioId: ArenaScenarioId, autoStart = false) => {
      missionRunIdRef.current += 1;
      prevTickRef.current = 0;
      prevLedgerLenRef.current = 1;
      setActiveFlash(null);
      setPlaybackSpeed(1);
      const fresh = createInitialMissionState(scenarioId);
      setMission(autoStart ? { ...fresh, status: "RUNNING" } : fresh);
    },
    []
  );

  const handleSelectScenario = useCallback(
    (scenarioId: ArenaScenarioId) => {
      startFreshScenario(scenarioId, false);
    },
    [startFreshScenario]
  );

  const handleToggleRun = useCallback(() => {
    setMission((prev) => {
      if (prev.status === "COMPLETED") {
        missionRunIdRef.current += 1;
        prevTickRef.current = 0;
        prevLedgerLenRef.current = 1;
        setActiveFlash(null);
        setPlaybackSpeed(1);
        return { ...createInitialMissionState(prev.scenarioId), status: "RUNNING" };
      }
      if (prev.status === "RUNNING") {
        return { ...prev, status: "PAUSED" };
      }
      return { ...prev, status: "RUNNING" };
    });
  }, []);

  const handleFastForward = useCallback(() => {
    setMission((prev) => {
      if (prev.status === "COMPLETED") return prev;
      let next: MissionState =
        prev.status === "READY" || prev.status === "PAUSED"
          ? { ...prev, status: "RUNNING" }
          : prev;
      for (let i = 0; i < 10; i++) {
        if (next.status === "COMPLETED") break;
        next = advanceMissionTick(next);
      }
      return next;
    });
  }, []);

  const handleFinishEarly = useCallback(() => {
    setMission((prev) => finalizeMission(prev));
  }, []);

  const handleOrder = useCallback((action: "BUY" | "SELL" | "HOLD" | "CLOSE") => {
    setMission((prev) => executeMissionOrder(prev, action));
  }, []);

  const handleReplay = useCallback(() => {
    startFreshScenario(mission.scenarioId, false);
  }, [mission.scenarioId, startFreshScenario]);

  const handleNextScenario = useCallback(() => {
    const idx = ARENA_SCENARIOS.findIndex((s) => s.id === mission.scenarioId);
    const nextScenario = ARENA_SCENARIOS[(idx + 1) % ARENA_SCENARIOS.length];
    startFreshScenario(nextScenario.id, false);
  }, [mission.scenarioId, startFreshScenario]);

  const handleClearLocalHistory = useCallback(() => {
    setLocalHistory([]);
    saveLocalHistory([]);
  }, []);

  const plannedRrRatio =
    mission.selectedStopLossPct && mission.selectedTakeProfitPct
      ? (mission.selectedTakeProfitPct / mission.selectedStopLossPct).toFixed(2)
      : null;
  const maxRiskDollar = mission.selectedStopLossPct
    ? Math.round(
        ((mission.cashEquity * mission.selectedSizePct) / 100) *
          (mission.selectedStopLossPct / 100)
      )
    : null;

  const isOversizedSelection = mission.selectedSizePct >= 75;
  const isUnprotectedSelection = mission.selectedStopLossPct === null;
  const isFinalTenSeconds =
    mission.status === "RUNNING" &&
    mission.remainingSeconds > 0 &&
    mission.remainingSeconds <= 10;

  const recentLedger = useMemo(
    () => [...mission.ledger].reverse().slice(0, 14),
    [mission.ledger]
  );

  const rankTransition = prefersReducedMotion
    ? { duration: 0 }
    : { type: "spring" as const, stiffness: 520, damping: 34 };

  const isPortaledMobileDeck =
    isLiveMission && isMobileViewport && typeof document !== "undefined";

  const executionDeckNode = (
    <div
      data-testid="arena-execution-deck"
      className={`flex flex-col ${
        isPortaledMobileDeck
          ? "fixed bottom-[calc(4.65rem+env(safe-area-inset-bottom,0px))] inset-x-2 z-[55] rounded-xl border border-cyan-400/55 bg-[#040c18]/96 backdrop-blur-xl shadow-[0_-12px_32px_rgba(0,0,0,0.88)] p-2.5 gap-1.5"
          : "rounded-lg border border-cyan-400/25 bg-[#050c18] p-3 lg:p-3.5 gap-2.5 lg:gap-3"
      }`}
    >
      {/* Header / Mobile Live Risk Rail Toggle */}
      <div className="order-1 flex items-center justify-between gap-2">
        <span className="text-[11px] lg:text-xs font-mono font-bold uppercase tracking-[0.12em] text-white truncate">
          {isPortaledMobileDeck ? (
            <span className="text-[#00f5d4]">
              Size {mission.selectedSizePct}% · SL{" "}
              {mission.selectedStopLossPct !== null
                ? `-${mission.selectedStopLossPct}%`
                : "OFF"}{" "}
              · TP{" "}
              {mission.selectedTakeProfitPct !== null
                ? `+${mission.selectedTakeProfitPct}%`
                : "OFF"}
            </span>
          ) : (
            "Execution Deck"
          )}
        </span>

        <div className="flex items-center gap-2 shrink-0">
          <span
            className={`${
              isPortaledMobileDeck ? "hidden" : "inline"
            } text-[11px] font-mono text-slate-300 tabular-nums`}
          >
            R:R{" "}
            <strong className="text-white">
              {plannedRrRatio ? `${plannedRrRatio}:1` : "Off"}
            </strong>{" "}
            · Max Risk{" "}
            <strong className="text-sky-300">
              {maxRiskDollar !== null
                ? `-$${maxRiskDollar.toLocaleString()}`
                : "Uncapped"}
            </strong>
          </span>

          {isPortaledMobileDeck && (
            <button
              type="button"
              onClick={() => setIsMobileRiskOpen((v) => !v)}
              aria-expanded={isMobileRiskOpen}
              className="sb-hologlass-btn sb-hologlass-btn--blue sb-crystal-ink sb-crystal-ink--blue min-h-[34px] px-2.5 py-1 rounded-md text-[11px] font-mono font-extrabold text-slate-950 inline-flex items-center gap-1"
            >
              <span>Risk</span>
              {isMobileRiskOpen ? (
                <ChevronDown className="h-3.5 w-3.5 text-slate-950" aria-hidden="true" />
              ) : (
                <ChevronUp className="h-3.5 w-3.5 text-slate-950" aria-hidden="true" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Risk Rail Drawer — Expands upward above BUY/SELL/HOLD on mobile live mission, sits below BUY/SELL/HOLD on Tesla landscape */}
      <div
        className={`order-2 lg:order-4 ${
          isPortaledMobileDeck && !isMobileRiskOpen ? "hidden" : "grid"
        } grid-cols-1 md:grid-cols-3 gap-2.5 lg:gap-3 pt-1.5 border-t border-white/10`}
      >
        {/* Position Size */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] font-mono">
            <span className="text-slate-200">Size</span>
            <span
              className={`font-bold tabular-nums ${
                isOversizedSelection ? "text-[#d49a6a]" : "text-[#00f5d4]"
              }`}
            >
              {mission.selectedSizePct}%
            </span>
          </div>
          <div className="grid grid-cols-5 gap-1">
            {SIZE_OPTIONS.map((sz) => {
              const active = mission.selectedSizePct === sz;
              return (
                <button
                  key={sz}
                  type="button"
                  onClick={() =>
                    setMission((prev) => ({ ...prev, selectedSizePct: sz }))
                  }
                  aria-pressed={active}
                  className={`sb-hologlass-btn sb-crystal-ink ${
                    active
                      ? sz >= 75
                        ? "sb-hologlass-btn--amber sb-crystal-ink--amber sb-crystal-ink--selected"
                        : "sb-hologlass-btn--teal sb-crystal-ink--teal sb-crystal-ink--selected"
                      : "sb-hologlass-btn--blue sb-crystal-ink--blue"
                  } min-h-[44px] px-0.5 rounded-md text-[11px] font-mono font-extrabold text-slate-950`}
                >
                  {sz}%
                </button>
              );
            })}
          </div>
        </div>

        {/* Stop Loss */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] font-mono">
            <span className="text-slate-200">Stop Loss</span>
            <span
              className={`font-bold tabular-nums ${
                isUnprotectedSelection ? "text-rose-400" : "text-white"
              }`}
            >
              {mission.selectedStopLossPct !== null
                ? `-${mission.selectedStopLossPct}%`
                : "OFF"}
            </span>
          </div>
          <div className="grid grid-cols-5 gap-1">
            {STOP_LOSS_OPTIONS.map((sl) => {
              const active = mission.selectedStopLossPct === sl;
              return (
                <button
                  key={String(sl)}
                  type="button"
                  onClick={() =>
                    setMission((prev) => ({ ...prev, selectedStopLossPct: sl }))
                  }
                  aria-pressed={active}
                  className={`sb-hologlass-btn sb-crystal-ink ${
                    active
                      ? sl === null
                        ? "sb-hologlass-btn--rose sb-crystal-ink--rose sb-crystal-ink--selected"
                        : "sb-hologlass-btn--teal sb-crystal-ink--teal sb-crystal-ink--selected"
                      : "sb-hologlass-btn--blue sb-crystal-ink--blue"
                  } min-h-[44px] px-0.5 rounded-md text-[11px] font-mono font-extrabold text-slate-950`}
                >
                  {sl === null ? "Off" : `${sl}%`}
                </button>
              );
            })}
          </div>
        </div>

        {/* Take Profit */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] font-mono">
            <span className="text-slate-200">Take Profit</span>
            <span className="font-bold tabular-nums text-[#00f5d4]">
              {mission.selectedTakeProfitPct !== null
                ? `+${mission.selectedTakeProfitPct}%`
                : "OFF"}
            </span>
          </div>
          <div className="grid grid-cols-5 gap-1">
            {TAKE_PROFIT_OPTIONS.map((tp) => {
              const active = mission.selectedTakeProfitPct === tp;
              return (
                <button
                  key={String(tp)}
                  type="button"
                  onClick={() =>
                    setMission((prev) => ({ ...prev, selectedTakeProfitPct: tp }))
                  }
                  aria-pressed={active}
                  className={`sb-hologlass-btn sb-crystal-ink ${
                    active
                      ? "sb-hologlass-btn--teal sb-crystal-ink--teal sb-crystal-ink--selected"
                      : "sb-hologlass-btn--blue sb-crystal-ink--blue"
                  } min-h-[44px] px-0.5 rounded-md text-[11px] font-mono font-extrabold text-slate-950`}
                >
                  {tp === null ? "Off" : `${tp}%`}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {mission.position && (
        <button
          type="button"
          onClick={() => handleOrder("CLOSE")}
          disabled={mission.status === "COMPLETED"}
          className="order-3 sb-hologlass-btn sb-hologlass-btn--amber sb-crystal-ink sb-crystal-ink--amber w-full min-h-[44px] lg:min-h-[46px] px-4 py-1.5 rounded-lg text-xs sm:text-sm font-extrabold text-slate-950 disabled:opacity-45"
        >
          Close {mission.position.side} @ ${currentBar.close.toFixed(2)}
        </button>
      )}

      {/* Primary Row: BUY / SELL / HOLD — Always 3 columns side-by-side; top of deck on Tesla, thumb zone on phone */}
      <div className="order-4 lg:order-2 grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => handleOrder("BUY")}
          disabled={mission.status === "COMPLETED"}
          className="sb-hologlass-btn sb-hologlass-btn--green sb-crystal-ink sb-crystal-ink--green min-h-[48px] lg:min-h-[50px] px-2 lg:px-3 py-2 rounded-lg text-sm lg:text-base font-extrabold tracking-wide text-slate-950 inline-flex items-center justify-center gap-1.5 disabled:opacity-45"
        >
          <TrendingUp className="h-4 w-4 lg:h-5 lg:w-5 text-slate-950 shrink-0" aria-hidden="true" />
          BUY
        </button>

        <button
          type="button"
          onClick={() => handleOrder("SELL")}
          disabled={mission.status === "COMPLETED"}
          className="sb-hologlass-btn sb-hologlass-btn--rose sb-crystal-ink sb-crystal-ink--rose min-h-[48px] lg:min-h-[50px] px-2 lg:px-3 py-2 rounded-lg text-sm lg:text-base font-extrabold tracking-wide text-slate-950 inline-flex items-center justify-center gap-1.5 disabled:opacity-45"
        >
          <TrendingDown className="h-4 w-4 lg:h-5 lg:w-5 text-slate-950 shrink-0" aria-hidden="true" />
          SELL
        </button>

        <button
          type="button"
          onClick={() => handleOrder("HOLD")}
          disabled={mission.status === "COMPLETED"}
          className="sb-hologlass-btn sb-hologlass-btn--blue sb-crystal-ink sb-crystal-ink--blue min-h-[48px] lg:min-h-[50px] px-2 lg:px-3 py-2 rounded-lg text-sm font-extrabold tracking-wide text-slate-950 inline-flex items-center justify-center disabled:opacity-45"
        >
          HOLD<span className="hidden lg:inline"> · Skip Trap</span>
        </button>
      </div>
    </div>
  );

  return (
    <div
      className={`w-full max-w-[1780px] mx-auto px-2 sm:px-5 lg:px-6 ${
        isLiveMission ? "pt-1.5 sm:pt-3 lg:pt-3" : "pt-3 sm:pt-4"
      } pb-56 lg:pb-32 text-white overflow-x-hidden relative z-[10]`}
      data-testid="the-arena-root"
      data-live-mission={isLiveMission ? "true" : "false"}
    >
      {/* FIRST SCREEN: Plain-English Hero + Scenario Selector (hidden on mobile during live mission so 390px cockpit fits on ONE screen) */}
      <section
        className={`${
          isLiveMission ? "hidden lg:block" : "block"
        } sb-terminal-frame sb-arena-frame sb-accent-cyan p-3.5 sm:p-4 mb-3 scroll-mt-32`}
      >
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="space-y-1 max-w-3xl min-w-0">
            <div
              role="status"
              className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-mono uppercase tracking-[0.14em]"
            >
              <span className="font-extrabold text-[#00f5d4]">SIMULATION</span>
              <span className="text-slate-600">·</span>
              <span className="text-slate-200">Fake money only</span>
              <span className="text-slate-600">·</span>
              <span className="text-slate-400">Not live market data · No signup</span>
            </div>

            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              Stock Bloc: The Arena
            </h1>

            <p
              className="text-sm sm:text-[15px] font-semibold text-white leading-snug"
              data-testid="arena-plain-intro"
            >
              90 seconds. Fake money. Do not chase the pump. HOLD is a winning move in a trap.
            </p>
          </div>

          {/* Scenario Selector — High-Contrast Dark Ink on Luminous Crystal Glass */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 w-full xl:w-auto xl:min-w-[660px]">
            {ARENA_SCENARIOS.map((sc) => {
              const isSelected = sc.id === mission.scenarioId;
              const shortTitle = sc.name.replace(/^Scenario\s+/i, "");
              return (
                <button
                  key={sc.id}
                  type="button"
                  title={sc.name}
                  onClick={() => handleSelectScenario(sc.id)}
                  aria-pressed={isSelected}
                  className={`sb-hologlass-btn sb-crystal-ink ${
                    isSelected
                      ? "sb-hologlass-btn--teal sb-crystal-ink--teal sb-crystal-ink--selected"
                      : "sb-hologlass-btn--blue sb-crystal-ink--blue"
                  } min-h-[48px] px-3 py-1.5 text-left flex flex-col justify-center gap-0.5 rounded-lg text-slate-950`}
                >
                  <span className="text-[10px] font-mono font-bold uppercase tracking-[0.12em] text-slate-900">
                    {sc.symbol} · {sc.difficulty}
                  </span>
                  <span className="text-xs sm:text-[13px] font-extrabold text-slate-950 whitespace-nowrap">
                    {shortTitle}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* AFTER-ACTION SB IQ REPORT (Grade Reveal + Final Standings + Your Best Decision) */}
      {afterActionReport && (
        <section
          className="sb-terminal-frame sb-arena-frame sb-accent-amber p-4 sm:p-6 mb-5 scroll-mt-32"
          aria-label="After-Action SB IQ Report"
          data-testid="after-action-report"
        >
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5 pb-5 border-b border-white/10">
            <div className="space-y-2.5 max-w-2xl">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono uppercase tracking-[0.16em] text-[#d49a6a]">
                <Award className="h-4 w-4 text-[#00f5d4]" aria-hidden="true" />
                <span>After-Action SB IQ Report</span>
                <span className="text-slate-600">·</span>
                <span>SIMULATION</span>
                <span className="text-slate-600">·</span>
                <span className="text-slate-300">{afterActionReport.scenarioName}</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold text-white">
                {afterActionReport.verdictTitle}
              </h2>
              <p className="text-sm text-slate-200 leading-relaxed">
                {afterActionReport.verdictSummary}
              </p>

              {/* Your Best Decision Explained Plain */}
              <div
                data-testid="best-decision-card"
                className="rounded-lg border border-[#00f5d4]/45 bg-[#052028] px-4 py-3 space-y-1"
              >
                <div className="text-[11px] font-mono font-bold uppercase tracking-[0.14em] text-[#00f5d4]">
                  Your Best Decision
                </div>
                <div className="text-sm sm:text-base font-bold text-white">
                  {afterActionReport.bestDecision.title}
                </div>
                <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                  {afterActionReport.bestDecision.explanation}
                </p>
              </div>

              {afterActionReport.recklessProfitWarning && (
                <div className="rounded-lg border border-[#c8925a]/60 bg-[#24140a]/85 px-3.5 py-2.5 text-xs sm:text-sm text-amber-100 flex items-start gap-2.5">
                  <ShieldAlert
                    className="h-4 w-4 mt-0.5 shrink-0 text-[#d49a6a]"
                    aria-hidden="true"
                  />
                  <span>
                    <strong className="text-white">Discipline Cap Applied:</strong> Your run
                    finished green on simulated PnL, but oversized sizing or missing stop-loss
                    rails capped SB IQ at {afterActionReport.sbIqScore}/100.
                  </span>
                </div>
              )}
            </div>

            {/* Animated Grade Reveal + Replay Controls */}
            <div className="flex flex-wrap items-center gap-4">
              <div
                key={`grade-${afterActionReport.finalReceiptHash}`}
                className="arena-grade-pop rounded-lg border-2 border-[#00f5d4]/70 bg-[#040c18] px-6 py-4 text-center min-w-[152px]"
              >
                <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-slate-300">
                  SB IQ Score
                </div>
                <div className="text-4xl font-mono font-extrabold tabular-nums text-[#00f5d4]">
                  {afterActionReport.sbIqScore}
                  <span className="text-base text-slate-400 font-normal">/100</span>
                </div>
                <div
                  className="text-sm font-mono font-extrabold text-white mt-0.5"
                  data-testid="report-grade"
                >
                  Grade {afterActionReport.grade}
                </div>
              </div>

              <div className="flex flex-col gap-2 min-w-[180px]">
                <button
                  type="button"
                  onClick={handleReplay}
                  className="sb-hologlass-btn sb-hologlass-btn--teal sb-crystal-ink sb-crystal-ink--teal min-h-[48px] px-4 py-2 rounded-lg text-sm font-extrabold text-slate-950 inline-flex items-center justify-center gap-2"
                >
                  <RotateCcw className="h-4 w-4 text-slate-950" aria-hidden="true" />
                  Replay Scenario
                </button>
                <button
                  type="button"
                  onClick={handleNextScenario}
                  className="sb-hologlass-btn sb-hologlass-btn--blue sb-crystal-ink sb-crystal-ink--blue min-h-[48px] px-4 py-2 rounded-lg text-sm font-extrabold text-slate-950 inline-flex items-center justify-center gap-2"
                >
                  <FastForward className="h-4 w-4 text-slate-950" aria-hidden="true" />
                  Next Scenario
                </button>
              </div>
            </div>
          </div>

          {/* Final Standings + 5-Pillar Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-5">
            {/* Final Standings (You vs Agents) */}
            <div className="lg:col-span-5 space-y-3" data-testid="final-standings">
              <div className="flex items-center justify-between text-xs font-mono uppercase tracking-[0.16em] text-[#00f5d4]">
                <span>Final Standings</span>
                <span className="text-slate-400">SIMULATION</span>
              </div>
              <div className="space-y-2">
                {afterActionReport.finalStandings.map((row) => (
                  <div
                    key={row.id}
                    className={`rounded-lg border px-3 py-2.5 flex items-center justify-between gap-2 ${
                      row.isHuman
                        ? "border-[#00f5d4]/70 bg-[#07202b]"
                        : row.isLiquidated
                        ? "border-rose-500/50 bg-[#210810]"
                        : "border-white/10 bg-[#050c18]"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-mono text-sm font-extrabold text-slate-300 w-6 shrink-0">
                        #{row.rank}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="h-2 w-2 rounded-full shrink-0"
                            style={{ backgroundColor: row.accentColor }}
                          />
                          <span className="text-sm font-bold text-white truncate">
                            {row.name}
                          </span>
                          <span
                            className={`text-[10px] font-mono uppercase ${
                              row.isLiquidated ? "text-rose-400 font-bold" : "text-slate-400"
                            }`}
                          >
                            {row.statusLabel}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono text-slate-300 tabular-nums">
                          ${row.equity.toLocaleString()} ({row.pnlPct >= 0 ? "+" : ""}
                          {row.pnlPct.toFixed(1)}%)
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs font-mono text-slate-400">SB IQ</div>
                      <div className="text-base font-mono font-extrabold tabular-nums text-[#00f5d4]">
                        {row.sbIq}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 5-Pillar Discipline Breakdown + Coaching */}
            <div className="lg:col-span-7 space-y-3">
              <div className="text-xs font-mono uppercase tracking-[0.16em] text-sky-300">
                Discipline Pillars &amp; Coaching
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {afterActionReport.pillars.map((pillar) => {
                  const pct = Math.round((pillar.score / pillar.maxScore) * 100);
                  return (
                    <div
                      key={pillar.id}
                      className="rounded-lg border border-white/10 bg-[#050c18] p-3"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                        <span className="font-semibold text-white">{pillar.label}</span>
                        <span className="font-mono font-bold tabular-nums text-[#00f5d4]">
                          {pillar.score} / {pillar.maxScore}
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 w-full rounded bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-[#2563eb] via-[#38bdf8] to-[#00f5d4]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="mt-1 text-[11px] font-mono text-slate-300">
                        {pillar.summary}
                      </div>
                    </div>
                  );
                })}
                <div className="rounded-lg border border-white/10 bg-[#050c18] p-3 flex flex-col justify-between">
                  <div className="text-[11px] font-mono text-slate-400">Final Sim Receipt</div>
                  <div className="text-xs font-mono font-bold text-[#00f5d4] break-all">
                    {afterActionReport.finalReceiptHash}
                  </div>
                  <div className="text-[11px] font-mono text-slate-300 tabular-nums">
                    Trades {afterActionReport.tradesCount} · HOLDs {afterActionReport.holdCount} · DD{" "}
                    {afterActionReport.maxDrawdownPct.toFixed(2)}%
                  </div>
                </div>
              </div>

              <ul className="space-y-1.5 text-xs sm:text-sm text-slate-100">
                {afterActionReport.coachingPoints.map((pt, i) => (
                  <li
                    key={i}
                    className="rounded-lg border border-white/10 bg-[#050c18] px-3 py-2 flex items-start gap-2"
                  >
                    <ShieldCheck
                      className="h-4 w-4 mt-0.5 shrink-0 text-[#00f5d4]"
                      aria-hidden="true"
                    />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      )}

      {/* MAIN COMMAND CENTER: Tesla Landscape (Stations Left | Chart + Controls Center | Leaderboard Right | Feed Bottom)
          Phone 390px Live Mission: ONE-SCREEN (Shrunk Header -> Clock + Equity + Chart + Top-3 Leaderboard -> Sticky BUY/SELL/HOLD above BottomNav) */}
      <section
        key={shakeKey > 0 ? `cockpit-shake-${shakeKey}` : "cockpit-steady"}
        className={`sb-terminal-frame sb-arena-frame sb-accent-blue ${
          isLiveMission ? "p-2.5 sm:p-4 lg:p-5" : "p-3.5 sm:p-5"
        } mb-4 lg:mb-5 scroll-mt-24 ${
          activeFlash === "LIQUIDATION" ? "arena-shake" : ""
        }`}
        aria-label="Solo Ops Cockpit"
        data-testid="solo-ops-cockpit"
      >
        {/* Cockpit Top Control Strip: Objective + 90s Clock (heartbeat final 10s) + Playback */}
        <div
          className={`flex flex-col xl:flex-row xl:items-center justify-between ${
            isLiveMission ? "gap-2 pb-2 mb-2 lg:gap-3.5 lg:pb-4 lg:mb-4" : "gap-3.5 pb-4 mb-4"
          } border-b border-sky-400/20`}
        >
          <div
            className={`${
              isLiveMission ? "hidden lg:block" : "block"
            } space-y-1.5 min-w-0 flex-1`}
          >
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono uppercase tracking-[0.14em] text-[#00f5d4]">
              <Target className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Command Center</span>
              <span className="text-slate-600">·</span>
              <span className="text-white">{scenario.name}</span>
              <span className="text-slate-600">·</span>
              <span className="text-[#d49a6a]">SIMULATION</span>
            </div>

            <div className="rounded-lg border border-cyan-400/25 bg-[#081224] px-3 py-2">
              <p
                className="text-xs sm:text-sm font-semibold text-white leading-snug"
                data-testid="mission-objective"
              >
                <span className="text-[#00f5d4] font-mono uppercase tracking-wider mr-1.5">
                  Objective:
                </span>
                {scenario.disciplineObjective}
              </p>
            </div>
          </div>

          {/* 90-Second Timer & Crystal Dark-Ink Controls (single compact row on 390px live mission) */}
          <div
            className={`flex ${
              isLiveMission ? "flex-nowrap items-center gap-1.5 lg:gap-2" : "flex-wrap items-center gap-2"
            } shrink-0`}
          >
            <div
              className={`rounded-lg border ${
                isLiveMission
                  ? "px-2 py-1 min-w-[66px] lg:px-3.5 lg:py-2 lg:min-w-[106px]"
                  : "px-3.5 py-2 min-w-[106px]"
              } text-center transition-colors shrink-0 ${
                isFinalTenSeconds
                  ? "border-rose-500 bg-[#2b0913] arena-heartbeat"
                  : "border-cyan-400/35 bg-[#030916]"
              }`}
              data-testid="mission-timer"
            >
              <div className="text-[9px] lg:text-[10px] font-mono uppercase tracking-[0.12em] text-slate-300 leading-none">
                {isFinalTenSeconds ? "FINAL 10S" : "90s"}
              </div>
              <div
                className={`${
                  isLiveMission ? "text-lg lg:text-2xl" : "text-2xl"
                } font-mono font-extrabold tabular-nums leading-tight ${
                  mission.remainingSeconds <= 10 && mission.status === "RUNNING"
                    ? "text-rose-400"
                    : "text-[#00f5d4]"
                }`}
              >
                {formatCountdown(mission.remainingSeconds)}
              </div>
            </div>

            <button
              type="button"
              onClick={handleToggleRun}
              className={`sb-hologlass-btn sb-hologlass-btn--teal sb-crystal-ink sb-crystal-ink--teal ${
                isLiveMission
                  ? "min-h-[44px] lg:min-h-[48px] px-2.5 lg:px-4 text-xs lg:text-sm"
                  : "min-h-[48px] px-4 text-sm"
              } py-2 rounded-lg font-extrabold text-slate-950 inline-flex items-center justify-center gap-1 shrink-0`}
            >
              {mission.status === "RUNNING" ? (
                <>
                  <Pause className="h-3.5 w-3.5 lg:h-4 lg:w-4 text-slate-950" aria-hidden="true" />
                  <span>Pause</span>
                </>
              ) : mission.status === "PAUSED" ? (
                <>
                  <Play className="h-3.5 w-3.5 lg:h-4 lg:w-4 text-slate-950" aria-hidden="true" />
                  <span>Resume</span>
                </>
              ) : mission.status === "COMPLETED" ? (
                <>
                  <RotateCcw className="h-4 w-4 text-slate-950" aria-hidden="true" />
                  <span>Restart 90s</span>
                </>
              ) : (
                <>
                  <Play className="h-4 w-4 text-slate-950" aria-hidden="true" />
                  <span>Start Mission</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setPlaybackSpeed((s) => (s === 1 ? 2 : 1))}
              className={`sb-hologlass-btn sb-hologlass-btn--blue sb-crystal-ink sb-crystal-ink--blue ${
                playbackSpeed === 2 ? "sb-crystal-ink--selected" : ""
              } ${
                isLiveMission
                  ? "min-h-[44px] lg:min-h-[48px] px-2 lg:px-3.5"
                  : "min-h-[48px] px-3.5"
              } py-2 rounded-lg text-xs font-mono font-extrabold text-slate-950 shrink-0`}
              aria-label="Toggle simulation speed"
              aria-pressed={playbackSpeed === 2}
              data-testid="speed-toggle-btn"
            >
              {playbackSpeed}x{" "}
              <span className={isLiveMission ? "sr-only sm:not-sr-only" : ""}>Speed</span>
            </button>

            <button
              type="button"
              onClick={handleFastForward}
              disabled={mission.status === "COMPLETED"}
              aria-label="+10s Step"
              className={`sb-hologlass-btn sb-hologlass-btn--blue sb-crystal-ink sb-crystal-ink--blue ${
                isLiveMission
                  ? "min-h-[44px] lg:min-h-[48px] px-2 lg:px-3.5"
                  : "min-h-[48px] px-3.5"
              } py-2 rounded-lg text-xs font-mono font-extrabold text-slate-950 disabled:opacity-45 shrink-0`}
            >
              +10s{" "}
              <span className={isLiveMission ? "sr-only sm:not-sr-only" : ""}>Step</span>
            </button>

            <button
              type="button"
              onClick={handleFinishEarly}
              disabled={mission.status === "COMPLETED"}
              aria-label="End & Score"
              className={`sb-hologlass-btn sb-hologlass-btn--amber sb-crystal-ink sb-crystal-ink--amber ${
                isLiveMission
                  ? "min-h-[44px] lg:min-h-[48px] px-2.5 lg:px-3.5 ml-auto lg:ml-0"
                  : "min-h-[48px] px-3.5"
              } py-2 rounded-lg text-xs font-mono font-extrabold text-slate-950 disabled:opacity-45 shrink-0`}
            >
              End{" "}
              <span className={isLiveMission ? "sr-only sm:not-sr-only" : ""}>&amp; Score</span>
            </button>
          </div>
        </div>

        {/* Mobile Live Mission Compact Telemetry Bar (Price + Fake Equity + Position in 1 crisp strip) */}
        {isLiveMission && (
          <div
            className="lg:hidden grid grid-cols-3 gap-1.5 mb-2 font-mono"
            data-testid="mobile-live-hud"
          >
            <div className="rounded-md border border-cyan-400/25 bg-[#050c18] px-2 py-1.5 min-w-0">
              <div className="text-[9px] uppercase tracking-wider text-[#00f5d4] truncate">
                SIM · {scenario.symbol}
              </div>
              <div className="text-sm font-extrabold tabular-nums text-white leading-tight">
                ${currentBar.close.toFixed(2)}
              </div>
            </div>
            <div className="rounded-md border border-white/15 bg-[#050c18] px-2 py-1.5 min-w-0">
              <div className="text-[9px] uppercase tracking-wider text-slate-400 truncate">
                Fake Equity
              </div>
              <div className="text-sm font-extrabold tabular-nums text-white leading-tight">
                ${markEquity.toLocaleString("en-US", { maximumFractionDigits: 0 })}
                <span
                  className={`ml-1 text-[10px] ${
                    sessionPnlPct >= 0 ? "text-[#00f5d4]" : "text-rose-400"
                  }`}
                >
                  {sessionPnlPct >= 0 ? "+" : ""}
                  {sessionPnlPct.toFixed(1)}%
                </span>
              </div>
            </div>
            <div className="rounded-md border border-white/15 bg-[#050c18] px-2 py-1.5 min-w-0">
              <div className="text-[9px] uppercase tracking-wider text-slate-400 truncate">
                Position
              </div>
              <div
                className={`text-xs font-extrabold leading-tight truncate mt-0.5 ${
                  mission.position?.side === "LONG"
                    ? "text-[#00f5d4]"
                    : mission.position?.side === "SHORT"
                    ? "text-rose-400"
                    : "text-slate-200"
                }`}
              >
                {mission.position
                  ? `${mission.position.side} ${mission.position.sizePct}%`
                  : "FLAT (CASH)"}
              </div>
            </div>
          </div>
        )}

        {/* Event Flash Banner for Stop Loss / Take Profit / FOMO Liquidation (hidden on <1024px live mission since compact chart lesson bar displays the alert inline) */}
        {activeFlash && (
          <div
            role="alert"
            data-testid="arena-event-banner"
            className={`${
              isLiveMission ? "hidden lg:flex" : "flex"
            } mb-3 rounded-lg border px-3.5 py-2 text-xs sm:text-sm font-mono font-bold items-center justify-between gap-2 ${
              activeFlash === "LIQUIDATION"
                ? "border-rose-500 bg-[#3a0715] text-rose-100"
                : activeFlash === "STOP_LOSS"
                ? "border-rose-500 bg-[#340a16] text-rose-100"
                : "border-[#00f5d4] bg-[#042c28] text-cyan-50"
            }`}
          >
            <span className="inline-flex items-center gap-2">
              {activeFlash === "LIQUIDATION" ? (
                <Flame className="h-4 w-4 text-rose-400 shrink-0" aria-hidden="true" />
              ) : activeFlash === "STOP_LOSS" ? (
                <ShieldAlert className="h-4 w-4 text-rose-400 shrink-0" aria-hidden="true" />
              ) : (
                <Zap className="h-4 w-4 text-[#00f5d4] shrink-0" aria-hidden="true" />
              )}
              <span>
                {activeFlash === "LIQUIDATION"
                  ? "LIQUIDATION EVENT: FOMO chased the pump with no stop and got wiped out."
                  : activeFlash === "STOP_LOSS"
                  ? "STOP LOSS ALERT: Protective stop triggered — account saved from deeper loss."
                  : "TAKE PROFIT HIT: Target filled on plan — disciplined execution rewarded!"}
              </span>
            </span>
            <span className="text-[10px] uppercase tracking-wider opacity-80 shrink-0">
              SIMULATION
            </span>
          </div>
        )}

        {/* BIG SCREEN 12-COL COMMAND GRID:
            Tesla Landscape (lg+): [Left 3: 4 Character Stations] | [Center 6: Chart + Execution Deck] | [Right 3: Live Leaderboard + Book/Tape]
            Bottom Full-Width (lg+): Live Scrolling Action Feed
            Phone 390px: 1. Chart + Execution Deck -> 2. Live Leaderboard -> 3. Action Feed -> 4. Character Stations */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* LEFT RAIL ON BIG SCREEN (order-4 on mobile, lg:order-1 lg:col-span-3): 4 CHARACTERS THAT TEACH
              2x2 grid on phone (390px) — fits 100% phone width with ZERO right-edge clipping */}
          <div
            className="order-4 lg:order-1 lg:col-span-3 space-y-2 min-w-0"
            data-testid="character-stations"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
              <span className="text-xs font-mono font-bold uppercase tracking-[0.14em] text-[#00f5d4]">
                Characters on Chart
              </span>
              <span className="text-[10px] font-mono text-slate-400">4 AGENTS</span>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-1 gap-2">
              {agentStations.map((st) => {
                const isSelected = st.id === selectedStation.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setSelectedStationId(st.id)}
                    aria-pressed={isSelected}
                    data-testid={`character-card-${st.id}`}
                    className={`w-full min-w-0 overflow-hidden text-left rounded-lg border p-2.5 lg:p-3 transition-colors ${
                      st.isLiquidated
                        ? "border-rose-500/75 bg-[#250711]"
                        : isSelected
                        ? "border-[#00f5d4]/85 bg-[#081c2c] ring-1 ring-[#00f5d4]/50"
                        : "border-white/10 bg-[#050c18] hover:border-sky-400/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5 min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: st.accentColor }}
                        />
                        <span className="text-xs sm:text-sm font-bold text-white truncate">
                          {st.name}
                        </span>
                      </div>
                      <span
                        className={`text-[9px] sm:text-[10px] font-mono font-extrabold uppercase px-1.5 py-0.5 rounded shrink-0 ${
                          st.isLiquidated
                            ? "bg-rose-500/25 text-rose-300 border border-rose-500/60"
                            : st.status === "PANIC_OUT"
                            ? "bg-amber-500/20 text-amber-300 border border-amber-400/50"
                            : st.status === "PROFIT_TAKEN"
                            ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/50"
                            : "bg-slate-800 text-slate-200 border border-white/10"
                        }`}
                      >
                        {st.isLiquidated
                          ? "LIQ"
                          : st.status === "PANIC_OUT"
                          ? "PANIC"
                          : st.status === "PROFIT_TAKEN"
                          ? "PROFIT"
                          : st.status === "WAITING"
                          ? "WAIT"
                          : "LIVE"}
                      </span>
                    </div>

                    <p className="mt-1.5 text-[11px] sm:text-xs font-semibold text-slate-100 leading-snug break-words">
                      {st.currentLesson}
                    </p>

                    <div className="mt-2 pt-1.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-1 text-[10.5px] sm:text-[11px] font-mono tabular-nums">
                      <span
                        className={
                          st.simulatedPnlPct >= 0 ? "text-[#00f5d4]" : "text-rose-400"
                        }
                      >
                        ${Math.round(st.simulatedEquity / 1000)}k ({st.simulatedPnlPct >= 0 ? "+" : ""}
                        {st.simulatedPnlPct.toFixed(0)}%)
                      </span>
                      <span className="text-slate-300">
                        IQ <strong className="text-white">{st.simulatedSbIq}</strong>
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* CENTER STAGE (order-1 on mobile, lg:order-2 lg:col-span-6): HYPER CHART + TOP-3 MOBILE + EXECUTION DECK */}
          <div className="order-1 lg:order-2 lg:col-span-6 space-y-2.5 lg:space-y-3 min-w-0">
            <SoloOpsChart
              scenario={scenario}
              tick={mission.tick}
              position={mission.position}
              trades={mission.trades}
              previewStopLossPct={mission.selectedStopLossPct}
              previewTakeProfitPct={mission.selectedTakeProfitPct}
              characters={agentStations}
              characterEvents={characterEvents}
              flashEvent={activeFlash}
              isRunning={mission.status === "RUNNING"}
              compactMobile={isLiveMission}
            />

            {/* Mobile One-Screen Live Top-3 Leaderboard (visible without scrolling during live mission on 390px) */}
            {isLiveMission && (
              <div
                className="lg:hidden rounded-lg border border-cyan-400/30 bg-[#050c18] p-2 space-y-1"
                data-testid="mobile-top3-leaderboard"
              >
                <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-[0.1em] px-1 whitespace-nowrap">
                  <span className="inline-flex items-center gap-1 font-bold text-[#00f5d4]">
                    <Trophy className="h-3 w-3 shrink-0" aria-hidden="true" />
                    Top 3 Live
                  </span>
                  <span className="text-slate-400">Full board &amp; feed ↓</span>
                </div>
                <div className="space-y-1">
                  {liveLeaderboard.slice(0, 3).map((entry) => (
                    <motion.div
                      key={`m3-${entry.id}`}
                      layout
                      transition={rankTransition}
                      className={`rounded border px-2 py-0.5 flex items-center justify-between gap-2 text-xs ${
                        entry.isHuman
                          ? "border-[#00f5d4]/80 bg-[#072330]"
                          : entry.isLiquidated
                          ? "border-rose-500/60 bg-[#250811]"
                          : "border-white/10 bg-[#030812]"
                      }`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className={`font-mono text-[11px] font-extrabold w-5 shrink-0 ${
                            entry.rank === 1 ? "text-[#00f5d4]" : "text-slate-400"
                          }`}
                        >
                          #{entry.rank}
                        </span>
                        <span
                          className="h-2 w-2 rounded-full shrink-0"
                          style={{ backgroundColor: entry.accentColor }}
                        />
                        <span className="font-bold text-white truncate">
                          {entry.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 font-mono tabular-nums shrink-0 text-[11px]">
                        <span
                          className={
                            entry.pnlPct >= 0 ? "text-[#00f5d4]" : "text-rose-400"
                          }
                        >
                          ${entry.equity.toLocaleString()}
                        </span>
                        <span className="font-extrabold text-white">
                          IQ {entry.sbIq}
                        </span>
                      </div>
                    </motion.div>
                  ))}
                </div>
              </div>
            )}

            {/* Compact 4-Stat Account HUD (always visible on lg+ and READY; hidden on mobile live mission since compact HUD bar above chart already shows Equity & Position) */}
            <div
              className={`${
                isLiveMission ? "hidden lg:grid" : "grid"
              } grid-cols-2 sm:grid-cols-4 gap-2 font-mono`}
            >
              <div className="rounded-lg border border-white/10 bg-[#050c18] px-3 py-2">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  Fake Equity
                </div>
                <div className="text-base font-bold tabular-nums text-white">
                  ${markEquity.toLocaleString("en-US", { maximumFractionDigits: 0 })}
                </div>
                <div
                  className={`text-[11px] tabular-nums ${
                    sessionPnlDollar >= 0 ? "text-[#00f5d4]" : "text-rose-400"
                  }`}
                >
                  {sessionPnlDollar >= 0 ? "+" : ""}${sessionPnlDollar.toFixed(0)} (
                  {sessionPnlPct >= 0 ? "+" : ""}
                  {sessionPnlPct.toFixed(2)}%)
                </div>
              </div>

              <div className="rounded-lg border border-white/10 bg-[#050c18] px-3 py-2">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  Position
                </div>
                <div
                  className={`text-base font-bold ${
                    mission.position?.side === "LONG"
                      ? "text-[#00f5d4]"
                      : mission.position?.side === "SHORT"
                      ? "text-rose-400"
                      : "text-slate-200"
                  }`}
                  data-testid="active-position-side"
                >
                  {mission.position
                    ? `${mission.position.side} ${mission.position.sizePct}%`
                    : "FLAT (CASH)"}
                </div>
                <div className="text-[11px] text-slate-400 tabular-nums">
                  {mission.position
                    ? `Entry $${mission.position.entryPrice.toFixed(2)}`
                    : "Awaiting setup"}
                </div>
              </div>

              <div className="rounded-lg border border-white/10 bg-[#050c18] px-3 py-2">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  Open Sim PnL
                </div>
                <div
                  className={`text-base font-bold tabular-nums ${
                    unrealizedPnl >= 0 ? "text-[#00f5d4]" : "text-rose-400"
                  }`}
                >
                  {unrealizedPnl >= 0 ? "+" : ""}${unrealizedPnl.toFixed(0)}
                </div>
                <div className="text-[11px] text-slate-400 tabular-nums">
                  {mission.position
                    ? `SL ${mission.position.stopLossPct ? `${mission.position.stopLossPct}%` : "OFF"} · TP ${mission.position.takeProfitPct ? `${mission.position.takeProfitPct}%` : "OFF"}`
                    : `HOLDs: ${mission.holdCount}`}
                </div>
              </div>

              <div className="rounded-lg border border-white/10 bg-[#050c18] px-3 py-2">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  Max Drawdown
                </div>
                <div className="text-base font-bold tabular-nums text-white">
                  {mission.maxDrawdownPct.toFixed(2)}%
                </div>
                <div className="text-[11px] text-slate-400 tabular-nums">
                  Stops: {mission.stopProtectedEntries}/{mission.totalEntries}
                </div>
              </div>
            </div>

            {/* TOUCH-FIRST EXECUTION DECK
                Portaled directly to document.body during mobile live mission (pinned cleanly above BottomNav, immune to ancestor transforms/clip-path),
                rendered inline in the center column on Tesla landscape / READY / COMPLETED */}
            {isPortaledMobileDeck
              ? createPortal(executionDeckNode, document.body)
              : executionDeckNode}
          </div>

          {/* RIGHT RAIL (order-2 on mobile, lg:order-3 lg:col-span-3): ANIMATED LIVE LEADERBOARD + ORDER BOOK / TAPE */}
          <div className="order-2 lg:order-3 lg:col-span-3 space-y-3 min-w-0">
            {/* Live Ranking Leaderboard (You vs 4 Characters — rows spring/slam on rank change) */}
            <div
              className="rounded-lg border border-cyan-400/25 bg-[#050c18] p-3 space-y-2.5"
              data-testid="live-leaderboard"
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-[0.14em] text-white">
                  <Trophy className="h-3.5 w-3.5 text-[#00f5d4]" aria-hidden="true" />
                  Live Leaderboard
                </span>
                <span className="text-[10px] font-mono text-[#00f5d4]">SB IQ · SIM</span>
              </div>

              <div className="space-y-1.5">
                {liveLeaderboard.map((entry) => (
                  <motion.div
                    key={entry.id}
                    layout
                    transition={rankTransition}
                    data-testid={`leaderboard-row-${entry.id}`}
                    className={`rounded-md border px-2.5 py-2 flex items-center justify-between gap-2 ${
                      entry.isHuman
                        ? "border-[#00f5d4]/80 bg-[#072330]"
                        : entry.isLiquidated
                        ? "border-rose-500/60 bg-[#250811]"
                        : "border-white/10 bg-[#030812]"
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`font-mono text-xs font-extrabold w-5 text-center shrink-0 ${
                          entry.rank === 1
                            ? "text-[#00f5d4]"
                            : entry.isLiquidated
                            ? "text-rose-400"
                            : "text-slate-400"
                        }`}
                      >
                        #{entry.rank}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="h-2 w-2 rounded-full shrink-0"
                            style={{ backgroundColor: entry.accentColor }}
                          />
                          <span className="text-xs font-bold text-white truncate">
                            {entry.name}
                          </span>
                        </div>
                        <div className="text-[10px] font-mono text-slate-300 tabular-nums truncate">
                          ${entry.equity.toLocaleString()}{" "}
                          <span
                            className={
                              entry.pnlPct >= 0 ? "text-[#00f5d4]" : "text-rose-400"
                            }
                          >
                            {entry.pnlPct >= 0 ? "+" : ""}
                            {entry.pnlPct.toFixed(1)}%
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-sm font-mono font-extrabold tabular-nums text-white leading-none">
                        {entry.sbIq}
                      </div>
                      <div
                        className={`text-[9.5px] font-mono uppercase mt-0.5 ${
                          entry.isLiquidated ? "text-rose-400 font-bold" : "text-slate-400"
                        }`}
                      >
                        {entry.statusLabel}
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>

            {/* Compact Order Book / Tape Switcher (keeps big screen tidy without vertical bloat) */}
            <div className="rounded-lg border border-sky-400/20 bg-[#050c18] p-3 space-y-2.5">
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setMicroBookTab("book")}
                  aria-pressed={microBookTab === "book"}
                  className={`sb-hologlass-btn sb-crystal-ink ${
                    microBookTab === "book"
                      ? "sb-hologlass-btn--teal sb-crystal-ink--teal sb-crystal-ink--selected"
                      : "sb-hologlass-btn--blue sb-crystal-ink--blue"
                  } min-h-[44px] px-2 rounded-md text-xs font-mono font-extrabold text-slate-950`}
                >
                  Order Book
                </button>
                <button
                  type="button"
                  onClick={() => setMicroBookTab("tape")}
                  aria-pressed={microBookTab === "tape"}
                  className={`sb-hologlass-btn sb-crystal-ink ${
                    microBookTab === "tape"
                      ? "sb-hologlass-btn--teal sb-crystal-ink--teal sb-crystal-ink--selected"
                      : "sb-hologlass-btn--blue sb-crystal-ink--blue"
                  } min-h-[44px] px-2 rounded-md text-xs font-mono font-extrabold text-slate-950`}
                >
                  Sim Tape
                </button>
              </div>

              {microBookTab === "book" ? (
                <div>
                  <div className="grid grid-cols-3 text-[10px] font-mono uppercase text-slate-400 pb-1">
                    <span>Price</span>
                    <span className="text-right">Size</span>
                    <span className="text-right">Total</span>
                  </div>
                  <div className="space-y-0.5 font-mono text-xs tabular-nums">
                    {orderBook.asks.slice(1).map((lvl, i) => (
                      <div
                        key={`ask-${i}`}
                        className="relative grid grid-cols-3 items-center py-0.5 px-1 rounded overflow-hidden"
                      >
                        <div
                          className="absolute inset-y-0 right-0 bg-rose-500/15 pointer-events-none"
                          style={{
                            width: `${Math.min(100, Math.round(lvl.depthRatio * 100))}%`,
                          }}
                        />
                        <span className="relative text-rose-300 font-semibold">
                          {lvl.price.toFixed(2)}
                        </span>
                        <span className="relative text-right text-slate-200">{lvl.size}</span>
                        <span className="relative text-right text-slate-400">{lvl.total}</span>
                      </div>
                    ))}
                  </div>
                  <div className="my-1 py-1 px-2 rounded bg-[#071326] border border-cyan-400/20 flex items-center justify-between text-[11px] font-mono tabular-nums">
                    <span className="text-white font-bold">
                      Mid ${orderBook.midPrice.toFixed(2)}
                    </span>
                    <span className="text-sky-300">{orderBook.spreadBps.toFixed(1)} bps</span>
                  </div>
                  <div className="space-y-0.5 font-mono text-xs tabular-nums">
                    {orderBook.bids.slice(0, 4).map((lvl, i) => (
                      <div
                        key={`bid-${i}`}
                        className="relative grid grid-cols-3 items-center py-0.5 px-1 rounded overflow-hidden"
                      >
                        <div
                          className="absolute inset-y-0 right-0 bg-[#00f5d4]/15 pointer-events-none"
                          style={{
                            width: `${Math.min(100, Math.round(lvl.depthRatio * 100))}%`,
                          }}
                        />
                        <span className="relative text-[#00f5d4] font-semibold">
                          {lvl.price.toFixed(2)}
                        </span>
                        <span className="relative text-right text-slate-200">{lvl.size}</span>
                        <span className="relative text-right text-slate-400">{lvl.total}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-1 font-mono text-xs tabular-nums max-h-[225px] overflow-y-auto pr-0.5">
                  <div className="grid grid-cols-4 text-[10px] uppercase text-slate-400 pb-1">
                    <span>Time</span>
                    <span className="text-right">Price</span>
                    <span className="text-right">Qty</span>
                    <span className="text-right">Flow</span>
                  </div>
                  {tape.map((print) => (
                    <div
                      key={print.id}
                      className="grid grid-cols-4 items-center py-0.5 border-b border-white/5 last:border-b-0"
                    >
                      <span className="text-slate-400">{print.timeLabel}</span>
                      <span
                        className={`text-right font-semibold ${
                          print.side === "BUY" ? "text-[#00f5d4]" : "text-rose-400"
                        }`}
                      >
                        {print.price.toFixed(2)}
                      </span>
                      <span className="text-right text-slate-200">{print.size}</span>
                      <span className="text-right text-[10px] text-slate-400">
                        {print.aggressor}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* BOTTOM FULL-WIDTH (order-3 on mobile, lg:order-4 lg:col-span-12): SCROLLING LIVE ACTION FEED */}
          <div
            className="order-3 lg:order-4 lg:col-span-12 rounded-lg border border-cyan-400/20 bg-[#040a15] p-3.5"
            data-testid="arena-action-feed"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2 border-b border-white/10">
              <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-[0.14em] text-white">
                <Radio className="h-3.5 w-3.5 text-[#00f5d4]" aria-hidden="true" />
                <span>Live Action &amp; Lesson Feed</span>
              </div>
              <span className="text-[11px] font-mono text-slate-400">
                {actionFeed.length} logged events · Every move teaches a plain lesson
              </span>
            </div>

            {actionFeed.length === 0 ? (
              <div className="text-xs sm:text-sm text-slate-300 py-2">
                Press <strong className="text-white">Start Mission</strong>,{" "}
                <strong className="text-white">HOLD</strong>, or{" "}
                <strong className="text-white">+10s Step</strong> to watch FOMO, Paper Hands,
                Diamond Hands, and Aegis act in real time.
              </div>
            ) : (
              <div className="max-h-[175px] overflow-y-auto space-y-1.5 pr-1">
                {actionFeed.map((ev) => (
                  <div
                    key={ev.id}
                    className={`rounded-md border px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs ${
                      ev.tone === "rose"
                        ? "border-rose-500/45 bg-[#230911]"
                        : ev.tone === "emerald"
                        ? "border-emerald-400/40 bg-[#06211c]"
                        : ev.tone === "amber"
                        ? "border-amber-400/40 bg-[#221607]"
                        : ev.isHuman
                        ? "border-[#00f5d4]/45 bg-[#061c26]"
                        : "border-white/10 bg-[#06101f]"
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span className="font-mono text-[10.5px] text-slate-400 tabular-nums shrink-0">
                        {ev.timeLabel}
                      </span>
                      <span
                        className={`font-mono text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded shrink-0 ${
                          ev.tone === "rose"
                            ? "bg-rose-500/25 text-rose-200"
                            : ev.tone === "emerald"
                            ? "bg-emerald-500/25 text-emerald-200"
                            : ev.tone === "amber"
                            ? "bg-amber-500/25 text-amber-200"
                            : "bg-cyan-500/20 text-[#00f5d4]"
                        }`}
                      >
                        {ev.actor} · {ev.badge}
                      </span>
                      <span className="text-slate-100 font-medium leading-snug">
                        {ev.lesson}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                      ${ev.price.toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* TRADER DETAIL BELOW: Simulated Market Telemetry Strip */}
      <section
        className="sb-terminal-card sb-arena-frame sb-accent-cyan p-4 sm:p-5 mb-5 scroll-mt-32"
        aria-label="Simulated Market Telemetry"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-[0.16em] text-sky-300">
            <Activity className="h-3.5 w-3.5 text-[#00f5d4]" aria-hidden="true" />
            <span>Simulated Market Telemetry</span>
          </div>
          <span className="text-[11px] font-mono text-slate-400">
            SIMULATION · Tick {telemetry.activeTick}/{telemetry.totalTicks} · Seeded Stream
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          <div className="rounded-lg border border-cyan-400/20 bg-[#040a15] px-3 py-2.5 min-w-0">
            <div className="text-[11px] font-mono text-slate-400 uppercase tracking-wider">
              Sim Index
            </div>
            <div className="mt-0.5 text-lg font-mono font-bold tabular-nums text-white">
              {telemetry.arenaIndex.toFixed(2)}
            </div>
            <div
              className={`text-xs font-mono tabular-nums ${
                telemetry.arenaIndexChangePct >= 0 ? "text-[#00f5d4]" : "text-rose-400"
              }`}
            >
              {telemetry.arenaIndexChangePct >= 0 ? "+" : ""}
              {telemetry.arenaIndexChangePct.toFixed(2)}%
            </div>
          </div>

          <div className="rounded-lg border border-cyan-400/20 bg-[#040a15] px-3 py-2.5 min-w-0">
            <div className="text-[11px] font-mono text-slate-400 uppercase tracking-wider">
              Sim Volatility
            </div>
            <div className="mt-0.5 text-lg font-mono font-bold tabular-nums text-white">
              {telemetry.simVolatility.toFixed(1)}
            </div>
            <div className="text-xs font-mono text-sky-300">{telemetry.regime}</div>
          </div>

          <div className="rounded-lg border border-cyan-400/20 bg-[#040a15] px-3 py-2.5 min-w-0">
            <div className="text-[11px] font-mono text-slate-400 uppercase tracking-wider">
              Book Depth
            </div>
            <div className="mt-0.5 text-lg font-mono font-bold tabular-nums text-white">
              ${telemetry.liquidityDepthM.toFixed(1)}M
            </div>
            <div className="text-xs font-mono text-slate-400">Synthetic Pool</div>
          </div>

          <div className="rounded-lg border border-cyan-400/20 bg-[#040a15] px-3 py-2.5 min-w-0">
            <div className="text-[11px] font-mono text-slate-400 uppercase tracking-wider">
              Sim Spread
            </div>
            <div className="mt-0.5 text-lg font-mono font-bold tabular-nums text-white">
              {telemetry.spreadBps.toFixed(1)} bps
            </div>
            <div className="text-xs font-mono text-slate-400">L2 Synthetic</div>
          </div>

          <div className="rounded-lg border border-cyan-400/20 bg-[#040a15] px-3 py-2.5 min-w-0">
            <div className="text-[11px] font-mono text-slate-400 uppercase tracking-wider">
              Flow Imbalance
            </div>
            <div
              className={`mt-0.5 text-lg font-mono font-bold tabular-nums ${
                telemetry.flowImbalancePct >= 0 ? "text-[#00f5d4]" : "text-rose-400"
              }`}
            >
              {telemetry.flowImbalancePct >= 0 ? "+" : ""}
              {telemetry.flowImbalancePct.toFixed(1)}%
            </div>
            <div className="text-xs font-mono text-slate-400">Bid / Ask Skew</div>
          </div>

          <div className="rounded-lg border border-cyan-400/20 bg-[#040a15] px-3 py-2.5 min-w-0">
            <div className="text-[11px] font-mono text-slate-400 uppercase tracking-wider">
              Mission Status
            </div>
            <div className="mt-0.5 text-lg font-mono font-bold text-[#00f5d4]">
              {mission.status}
            </div>
            <div className="text-xs font-mono text-slate-400 tabular-nums">
              {formatCountdown(mission.remainingSeconds)} left
            </div>
          </div>
        </div>
      </section>

      {/* SIMULATED BATTLEFIELD EQUITY CURVE COMPARISON */}
      <section className="sb-terminal-card sb-arena-frame sb-accent-cyan p-4 sm:p-5 mb-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-white/10">
          <div>
            <div className="text-xs font-mono uppercase tracking-[0.16em] text-[#00f5d4]">
              Simulated Battlefield · Fake Equity Curve
            </div>
            <h2 className="text-base sm:text-lg font-bold text-white">
              You vs {selectedStation.name} vs FOMO
            </h2>
          </div>
          <span className="text-xs font-mono text-slate-400">
            SIMULATION · Base 100
          </span>
        </div>
        <BattlefieldChart
          scenario={scenario}
          tick={mission.tick}
          selectedStation={selectedStation}
          chaserStation={fomoStation}
          humanEquityHistory={mission.equityHistory}
          startingCapital={mission.startingCapital}
        />
      </section>

      {/* LOWER COMMAND ROW: Human Operators Panel + Trust Ledger Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Human Operators Panel */}
        <section
          className="lg:col-span-6 sb-terminal-card sb-arena-frame sb-accent-cyan p-4 sm:p-5"
          aria-label="Human Operators Panel"
        >
          <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-white/10">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-[#00f5d4]" aria-hidden="true" />
              <div>
                <h2 className="text-base font-bold text-white">Human Operators</h2>
                <div className="text-[11px] font-mono text-slate-400">
                  Local Browser History + Simulated Reference Benches · No Accounts
                </div>
              </div>
            </div>
            {localHistory.length > 0 && (
              <button
                type="button"
                onClick={handleClearLocalHistory}
                className="sb-hologlass-btn sb-hologlass-btn--blue sb-crystal-ink sb-crystal-ink--blue min-h-[44px] px-3 py-1 rounded text-xs font-mono font-bold text-slate-950"
              >
                Clear Local Runs
              </button>
            )}
          </div>

          <div className="space-y-2.5" data-testid="human-operators-list">
            {humanBenchmarks.map((op) => (
              <div
                key={op.id}
                className={`rounded-lg border p-3 ${
                  op.isLocalHuman
                    ? "border-[#00f5d4]/45 bg-[#071828]"
                    : "border-white/10 bg-[#040a14]"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-white">{op.callsign}</div>
                    <div className="text-[11px] font-mono text-sky-300">{op.tier}</div>
                  </div>
                  <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
                    <div>
                      <span className="text-slate-400">SB IQ </span>
                      <strong className="text-[#00f5d4]">
                        {op.runsLogged > 0 ? op.avgSbIq : "—"}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-400">SL </span>
                      <strong className="text-white">
                        {op.runsLogged > 0 ? `${op.stopUsagePct}%` : "—"}
                      </strong>
                    </div>
                    <div className="text-slate-300">{op.runsLogged} runs</div>
                  </div>
                </div>
                <p className="mt-1.5 text-xs text-slate-300">{op.styleNote}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Trust Ledger Panel */}
        <section
          className="lg:col-span-6 sb-terminal-card sb-arena-frame sb-accent-blue p-4 sm:p-5"
          aria-label="Simulated Trust Ledger Panel"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-white/10">
            <div className="flex items-center gap-2">
              <FileCheck2 className="h-4 w-4 text-[#00f5d4]" aria-hidden="true" />
              <div>
                <h2 className="text-base font-bold text-white">Trust Ledger</h2>
                <div className="text-[11px] font-mono text-slate-400">
                  Deterministic Local Action Receipts · Hash-Chained Simulation Log
                </div>
              </div>
            </div>
            <span className="text-[11px] font-mono text-[#00f5d4]">
              {mission.ledger.length} receipts · SIMULATION
            </span>
          </div>

          <div
            className="space-y-2 max-h-[340px] overflow-y-auto pr-1"
            data-testid="arena-trust-ledger"
          >
            {recentLedger.map((entry) => (
              <div
                key={`${entry.seq}-${entry.receiptHash}`}
                className="rounded-lg border border-white/10 bg-[#040a14] px-3 py-2.5 text-xs font-mono space-y-1"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-slate-500">#{entry.seq}</span>
                    <span className="font-bold text-[#00f5d4]">{entry.action}</span>
                    <span className="text-slate-300 tabular-nums">
                      {entry.timeLabel} · ${entry.price.toFixed(2)}
                    </span>
                  </div>
                  <span className="text-[11px] text-sky-300">{entry.receiptHash}</span>
                </div>
                <div className="text-slate-200 font-sans text-xs">{entry.note}</div>
                <div className="text-[10px] text-slate-500 truncate">
                  prev {entry.prevHash} · SL{" "}
                  {entry.stopLossPct !== null ? `${entry.stopLossPct}%` : "OFF"} · TP{" "}
                  {entry.takeProfitPct !== null ? `${entry.takeProfitPct}%` : "OFF"}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};

export default TheArenaHub;
