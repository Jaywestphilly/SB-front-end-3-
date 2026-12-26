import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion, useReducedMotion } from "framer-motion";
import {
  Activity,
  Award,
  BookOpen,
  ChevronDown,
  ChevronUp,
  FastForward,
  FileCheck2,
  Flame,
  HelpCircle,
  Pause,
  Play,
  Radio,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  Trophy,
  Users,
  X,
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
  getConceptTimelineEvents,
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
import { computeArenaCoreState } from "./arenaCoreState";
import { ArenaCrystalCore, ArenaTendrilCanvas } from "./ArenaCoreTendrilViz";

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

function getGradeAccent(grade: AfterActionReport["grade"]) {
  switch (grade) {
    case "S":
      return {
        border: "border-[#00f5d4]",
        glow: "shadow-[0_0_32px_-6px_rgba(0,245,212,0.65)]",
        text: "text-[#00f5d4]",
      };
    case "A":
      return {
        border: "border-emerald-400",
        glow: "shadow-[0_0_28px_-6px_rgba(16,185,129,0.6)]",
        text: "text-emerald-300",
      };
    case "B":
      return {
        border: "border-sky-400",
        glow: "shadow-[0_0_26px_-6px_rgba(56,189,248,0.55)]",
        text: "text-sky-300",
      };
    case "C":
      return {
        border: "border-amber-400",
        glow: "shadow-[0_0_26px_-6px_rgba(245,158,11,0.55)]",
        text: "text-amber-300",
      };
    case "D":
    default:
      return {
        border: "border-rose-500",
        glow: "shadow-[0_0_26px_-6px_rgba(244,63,94,0.6)]",
        text: "text-rose-400",
      };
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
  const [isHowToPlayOpen, setIsHowToPlayOpen] = useState(false);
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

  // Close How To Play overlay on Escape key
  useEffect(() => {
    if (!isHowToPlayOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsHowToPlayOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isHowToPlayOpen]);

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

  // Snap to top on mobile when entering a live mission or completing a run so cockpit / end-report Replay frames above the fold
  const prevLiveRef = useRef(false);
  const prevCompletedRef = useRef(false);
  useEffect(() => {
    const isCompleted = mission.status === "COMPLETED";
    if (
      (isLiveMission && !prevLiveRef.current) ||
      (isCompleted && !prevCompletedRef.current)
    ) {
      if (typeof window !== "undefined" && window.innerWidth < 1024) {
        window.scrollTo({ top: 0, left: 0, behavior: "instant" });
      }
    }
    if (!isLiveMission) {
      setIsMobileRiskOpen(false);
    }
    prevLiveRef.current = isLiveMission;
    prevCompletedRef.current = isCompleted;
  }, [isLiveMission, mission.status]);

  // Event-driven cinematic feedback state (strictly bound to real simulation events)
  const [activeFlash, setActiveFlash] = useState<
    "LIQUIDATION" | "STOP_LOSS" | "TAKE_PROFIT" | "TAKE_PROFIT_RECKLESS" | null
  >(null);
  const [shakeKey, setShakeKey] = useState<number>(0);
  const [rankDeltaMap, setRankDeltaMap] = useState<Record<string, number>>({});

  // Refs to detect newly-crossed events cleanly without duplicate triggers
  const missionRunIdRef = useRef<number>(1);
  const savedRunIdRef = useRef<number>(0);
  const prevTickRef = useRef<number>(0);
  const prevLedgerLenRef = useRef<number>(1);
  const prevRanksRef = useRef<Record<string, number>>({});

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
  const conceptEvents = useMemo(
    () => getConceptTimelineEvents(scenario),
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

  // Detect real leaderboard rank swaps so rows slam with rank-change badges
  useEffect(() => {
    const prev = prevRanksRef.current;
    const nextMap: Record<string, number> = {};
    const deltas: Record<string, number> = {};
    let changed = false;

    for (const row of liveLeaderboard) {
      nextMap[row.id] = row.rank;
      if (typeof prev[row.id] === "number" && prev[row.id] !== row.rank) {
        deltas[row.id] = prev[row.id] - row.rank; // positive = moved up
        changed = true;
      }
    }
    prevRanksRef.current = nextMap;

    if (!changed) return;
    setRankDeltaMap(deltas);
    const tid = window.setTimeout(() => {
      setRankDeltaMap({});
    }, 950);
    return () => window.clearTimeout(tid);
  }, [liveLeaderboard]);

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

  // DOM anchor refs for Stock Bloc Arena Crystal Core & Laser Tendril canvas
  const cockpitSectionRef = useRef<HTMLElement | null>(null);
  const coreDesktopAnchorRef = useRef<HTMLDivElement | null>(null);
  const coreMobileAnchorRef = useRef<HTMLDivElement | null>(null);
  const chartAnchorRef = useRef<HTMLDivElement | null>(null);
  const feedAnchorRef = useRef<HTMLDivElement | null>(null);
  const leaderboardAnchorRef = useRef<HTMLDivElement | null>(null);
  const mobileLeaderboardAnchorRef = useRef<HTMLDivElement | null>(null);
  const deckAnchorRef = useRef<HTMLDivElement | null>(null);
  const orderBookAnchorRef = useRef<HTMLDivElement | null>(null);

  const humanSbIq = useMemo(
    () =>
      afterActionReport?.sbIqScore ??
      liveLeaderboard.find((entry) => entry.isHuman)?.sbIq ??
      66,
    [afterActionReport, liveLeaderboard]
  );

  const lastHumanOrder = useMemo(() => {
    for (let i = mission.ledger.length - 1; i >= 0; i--) {
      const entry = mission.ledger[i];
      if (
        entry.action === "BUY" ||
        entry.action === "SELL" ||
        entry.action === "HOLD"
      ) {
        return {
          action: entry.action as "BUY" | "SELL" | "HOLD",
          tick: entry.tick,
        };
      }
      if (entry.action === "CLOSE_POSITION") {
        return { action: "CLOSE" as const, tick: entry.tick };
      }
    }
    return null;
  }, [mission.ledger]);

  const coreVisualState = useMemo(
    () =>
      computeArenaCoreState({
        mission,
        scenario,
        agentStations,
        telemetry,
        conceptEvents,
        characterEvents,
        activeFlash,
        lastHumanAction: lastHumanOrder?.action ?? null,
        lastHumanActionTick: lastHumanOrder?.tick ?? null,
        afterActionReport,
      }),
    [
      mission,
      scenario,
      agentStations,
      telemetry,
      conceptEvents,
      characterEvents,
      activeFlash,
      lastHumanOrder,
      afterActionReport,
    ]
  );

  // Event-driven cinematic triggers: FOMO liquidation shake, Stop Loss red flash, Take Profit (disciplined green vs reckless amber warning)
  useEffect(() => {
    const prevTick = prevTickRef.current;
    const prevLedgerLen = prevLedgerLenRef.current;
    prevTickRef.current = mission.tick;
    prevLedgerLenRef.current = mission.ledger.length;

    let triggered:
      | "LIQUIDATION"
      | "STOP_LOSS"
      | "TAKE_PROFIT"
      | "TAKE_PROFIT_RECKLESS"
      | null = null;

    // 1. Check newly appended human stop-loss or take-profit ledger events
    if (mission.ledger.length > prevLedgerLen) {
      const newReceipts = mission.ledger.slice(prevLedgerLen);
      const tpReceipt = newReceipts.find((r) => r.action === "TAKE_PROFIT_TRIGGERED");
      if (newReceipts.some((r) => r.action === "STOP_LOSS_TRIGGERED")) {
        triggered = "STOP_LOSS";
      } else if (tpReceipt) {
        const isRecklessTp =
          tpReceipt.stopLossPct === null || tpReceipt.sizePct >= 75;
        triggered = isRecklessTp ? "TAKE_PROFIT_RECKLESS" : "TAKE_PROFIT";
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
    }, 900);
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
      prevRanksRef.current = {};
      setRankDeltaMap({});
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
        prevRanksRef.current = {};
        setRankDeltaMap({});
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
    setMission((prev) => finalizeMission(prev, "MANUAL"));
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
    : { type: "spring" as const, stiffness: 580, damping: 30 };

  const isPortaledMobileDeck =
    isLiveMission && isMobileViewport && typeof document !== "undefined";

  const executionDeckNode = (
    <div
      data-testid="arena-execution-deck"
      className={`flex flex-col ${
        isPortaledMobileDeck
          ? "fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] inset-x-2 z-[55] rounded-xl border border-cyan-400/50 bg-[#040c18]/94 backdrop-blur-xl shadow-[0_-12px_32px_rgba(0,0,0,0.88)] p-2 gap-1.5"
          : isLiveMission
          ? "rounded-lg border border-cyan-400/25 bg-[#050c18]/95 p-2 gap-1.5"
          : "rounded-lg border border-cyan-400/25 bg-[#050c18]/95 p-2.5 lg:p-3 gap-2 lg:gap-2.5"
      }`}
    >
      {/* Portaled mobile deck interior tendril docking socket (bridges z-55 portal boundary cleanly inside open header pocket) */}
      {isPortaledMobileDeck && (
        <div
          aria-hidden="true"
          data-testid="mobile-deck-tendril-node"
          className="pointer-events-none absolute top-0 left-[65%] -translate-x-1/2 z-[1]"
          style={{ width: 34, height: 30 }}
        >
          <svg viewBox="0 0 34 30" className="w-full h-full overflow-visible">
            <defs>
              <radialGradient id="sbMobileDeckNodeGlow" cx="50%" cy="58%" r="50%">
                <stop offset="0%" stopColor="#ffffff" stopOpacity="0.96" />
                <stop offset="30%" stopColor={coreVisualState.tendrils.deck.colorHex} stopOpacity="0.9" />
                <stop offset="65%" stopColor={coreVisualState.tendrils.deck.secondaryHex} stopOpacity="0.34" />
                <stop offset="100%" stopColor={coreVisualState.tendrils.deck.colorHex} stopOpacity="0" />
              </radialGradient>
            </defs>
            <line
              x1="17"
              y1="0"
              x2="17"
              y2="17"
              stroke={coreVisualState.tendrils.deck.colorHex}
              strokeOpacity="0.52"
              strokeWidth="5"
              strokeLinecap="round"
            />
            <line
              x1="17"
              y1="0"
              x2="17"
              y2="17"
              stroke={coreVisualState.tendrils.deck.colorHex}
              strokeOpacity="0.96"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <line
              x1="17"
              y1="0"
              x2="17"
              y2="17"
              stroke="#ffffff"
              strokeOpacity="0.82"
              strokeWidth="1"
              strokeLinecap="round"
            />
            <circle cx="17" cy="17" r="14" fill="url(#sbMobileDeckNodeGlow)" />
            <circle
              cx="17"
              cy="17"
              r="6.2"
              fill="none"
              stroke={coreVisualState.tendrils.deck.colorHex}
              strokeOpacity="0.95"
              strokeWidth="1.4"
            />
            <circle cx="17" cy="17" r="2.3" fill="#ffffff" />
          </svg>
        </div>
      )}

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
              className={`sb-hologlass-btn sb-hologlass-btn--blue ${
                isMobileRiskOpen ? "sb-hologlass-btn--selected" : ""
              } min-h-[34px] px-2.5 py-1 rounded-md text-[11px] font-mono font-extrabold text-white inline-flex items-center gap-1 cursor-pointer`}
            >
              <span>Risk</span>
              {isMobileRiskOpen ? (
                <ChevronDown className="h-3.5 w-3.5 text-white" aria-hidden="true" />
              ) : (
                <ChevronUp className="h-3.5 w-3.5 text-white" aria-hidden="true" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Risk Rail Drawer — Expands upward above BUY/SELL/HOLD on mobile live mission, sits below BUY/SELL/HOLD on Tesla landscape */}
      <div
        className={`order-2 lg:order-4 ${
          isPortaledMobileDeck && !isMobileRiskOpen ? "hidden" : "grid"
        } grid-cols-1 md:grid-cols-3 gap-2 ${
          isLiveMission ? "lg:gap-2 pt-1" : "lg:gap-2.5 pt-1.5"
        } border-t border-white/10`}
      >
        {/* Position Size */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] font-mono">
            <span className="text-slate-200">Size</span>
            <span
              className={`font-bold tabular-nums ${
                isOversizedSelection ? "text-amber-300" : "text-[#00f5d4]"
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
                  className={`sb-hologlass-btn ${
                    active
                      ? sz >= 75
                        ? "sb-hologlass-btn--amber sb-hologlass-btn--selected"
                        : "sb-hologlass-btn--teal sb-hologlass-btn--selected"
                      : "sb-hologlass-btn--blue"
                  } ${
                    isLiveMission ? "min-h-[44px] lg:min-h-[34px]" : "min-h-[44px]"
                  } px-0.5 rounded-md text-[11px] font-mono font-extrabold text-white cursor-pointer`}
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
                  className={`sb-hologlass-btn ${
                    active
                      ? sl === null
                        ? "sb-hologlass-btn--red sb-hologlass-btn--selected"
                        : "sb-hologlass-btn--teal sb-hologlass-btn--selected"
                      : "sb-hologlass-btn--blue"
                  } ${
                    isLiveMission ? "min-h-[44px] lg:min-h-[34px]" : "min-h-[44px]"
                  } px-0.5 rounded-md text-[11px] font-mono font-extrabold text-white cursor-pointer`}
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
                  className={`sb-hologlass-btn ${
                    active
                      ? "sb-hologlass-btn--teal sb-hologlass-btn--selected"
                      : "sb-hologlass-btn--blue"
                  } ${
                    isLiveMission ? "min-h-[44px] lg:min-h-[34px]" : "min-h-[44px]"
                  } px-0.5 rounded-md text-[11px] font-mono font-extrabold text-white cursor-pointer`}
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
          className={`order-3 sb-hologlass-btn sb-hologlass-btn--amber sb-arena-action-btn w-full ${
            isLiveMission ? "min-h-[44px] lg:min-h-[36px] py-1" : "min-h-[44px] lg:min-h-[46px] py-1.5"
          } px-4 rounded-lg text-xs sm:text-sm font-extrabold text-white disabled:opacity-45 cursor-pointer`}
        >
          Close {mission.position.side} @ ${currentBar.close.toFixed(2)}
        </button>
      )}

      {/* Primary Row: BUY (vivid green bloom) / SELL (vivid red bloom) / HOLD (vivid blue bloom) — Pure dark HoloGlass crystal, crisp white labels */}
      <div className="order-4 lg:order-2 grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => handleOrder("BUY")}
          disabled={mission.status === "COMPLETED"}
          className={`sb-hologlass-btn sb-hologlass-btn--green sb-arena-action-btn ${
            isLiveMission ? "min-h-[48px] lg:min-h-[44px] py-1.5" : "min-h-[48px] lg:min-h-[50px] py-2"
          } px-2 lg:px-3 rounded-lg text-sm lg:text-base font-extrabold tracking-wide text-white inline-flex items-center justify-center gap-1.5 disabled:opacity-45 cursor-pointer`}
        >
          <TrendingUp className="h-4 w-4 lg:h-5 lg:w-5 text-white shrink-0" aria-hidden="true" />
          <span>BUY</span>
        </button>

        <button
          type="button"
          onClick={() => handleOrder("SELL")}
          disabled={mission.status === "COMPLETED"}
          className={`sb-hologlass-btn sb-hologlass-btn--red sb-arena-action-btn ${
            isLiveMission ? "min-h-[48px] lg:min-h-[44px] py-1.5" : "min-h-[48px] lg:min-h-[50px] py-2"
          } px-2 lg:px-3 rounded-lg text-sm lg:text-base font-extrabold tracking-wide text-white inline-flex items-center justify-center gap-1.5 disabled:opacity-45 cursor-pointer`}
        >
          <TrendingDown className="h-4 w-4 lg:h-5 lg:w-5 text-white shrink-0" aria-hidden="true" />
          <span>SELL</span>
        </button>

        <button
          type="button"
          onClick={() => handleOrder("HOLD")}
          disabled={mission.status === "COMPLETED"}
          className={`sb-hologlass-btn sb-hologlass-btn--blue sb-arena-action-btn ${
            isLiveMission ? "min-h-[48px] lg:min-h-[44px] py-1.5" : "min-h-[48px] lg:min-h-[50px] py-2"
          } px-2 lg:px-3 rounded-lg text-sm font-extrabold tracking-wide text-white inline-flex items-center justify-center disabled:opacity-45 cursor-pointer`}
        >
          <span>
            HOLD<span className="hidden lg:inline"> · Wait</span>
          </span>
        </button>
      </div>
    </div>
  );

  // HOW TO PLAY Plain-Words Overlay Modal
  const howToPlayModalNode =
    isHowToPlayOpen && typeof document !== "undefined"
      ? createPortal(
          <div
            className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-5"
            role="dialog"
            aria-modal="true"
            aria-labelledby="arena-howto-title"
            data-testid="how-to-play-modal"
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsHowToPlayOpen(false);
            }}
          >
            <div className="sb-liquid-glass-modal rounded-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto p-4 sm:p-6 text-white space-y-4">
              <div className="flex items-start justify-between gap-3 border-b border-white/15 pb-3">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-[0.14em] text-[#00f5d4]">
                    <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>How To Play · Plain English</span>
                  </div>
                  <h2
                    id="arena-howto-title"
                    className="text-lg sm:text-xl font-bold text-white"
                  >
                    3 Rules &amp; 3 Tools To Win The Arena
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setIsHowToPlayOpen(false)}
                  aria-label="Close How To Play"
                  className="sb-hologlass-btn sb-hologlass-btn--teal min-w-[44px] min-h-[44px] rounded-lg text-white inline-flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="h-4 w-4 text-white" aria-hidden="true" />
                </button>
              </div>

              <div className="space-y-3">
                {/* Stop Loss */}
                <div
                  className="rounded-xl border border-rose-500/40 bg-[#14070e]/90 p-3.5 space-y-1.5"
                  data-testid="howto-stop-loss"
                >
                  <div className="flex items-center gap-2 text-xs font-mono font-extrabold uppercase tracking-[0.12em] text-rose-300">
                    <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Stop Loss (Your Safety Net)</span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-100 leading-relaxed">
                    An automatic exit price that closes a losing trade early so one bad candle never blows up your account.
                  </p>
                  <p className="text-xs text-slate-300 bg-black/35 rounded-md px-2.5 py-2 border border-white/10">
                    <strong className="text-white">Example:</strong> You BUY at $240 with a 2% Stop Loss ($235.20) on a $25,000 bet. If price crashes to $215, you exit at $235.20 for a small -$500 loss instead of getting wiped out like FOMO.
                  </p>
                </div>

                {/* Take Profit */}
                <div
                  className="rounded-xl border border-emerald-400/40 bg-[#051a17]/90 p-3.5 space-y-1.5"
                  data-testid="howto-take-profit"
                >
                  <div className="flex items-center gap-2 text-xs font-mono font-extrabold uppercase tracking-[0.12em] text-emerald-300">
                    <Zap className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Take Profit (Lock The Win)</span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-100 leading-relaxed">
                    An automatic target price that sells your winner when price reaches your goal, before a reversal takes your gain back.
                  </p>
                  <p className="text-xs text-slate-300 bg-black/35 rounded-md px-2.5 py-2 border border-white/10">
                    <strong className="text-white">Example:</strong> You BUY at $240 with a 4% Take Profit ($249.60) on a $25,000 bet. The moment price touches $249.60, the Arena banks +$1,000 fake profit automatically.
                  </p>
                </div>

                {/* SB IQ */}
                <div
                  className="rounded-xl border border-cyan-400/45 bg-[#051824]/90 p-3.5 space-y-1.5"
                  data-testid="howto-sb-iq"
                >
                  <div className="flex items-center gap-2 text-xs font-mono font-extrabold uppercase tracking-[0.12em] text-[#00f5d4]">
                    <Award className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>SB IQ (0–100 Discipline Score)</span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-100 leading-relaxed">
                    Grades how safely and patiently you play — using small size, armed stops, smart HOLDs, and good reward-to-risk beats lucky gambling.
                  </p>
                  <p className="text-xs text-slate-300 bg-black/35 rounded-md px-2.5 py-2 border border-white/10">
                    <strong className="text-white">Example:</strong> Going 100% all-in with Stop Loss OFF caps SB IQ at 62 even if you get lucky. Using 25% size, a 2% Stop Loss, and HOLD during a trap earns Grade S (88–100).
                  </p>
                </div>
              </div>

              <div className="rounded-lg border border-white/10 bg-[#040a16]/90 px-3 py-2.5 text-xs text-slate-300 flex flex-wrap items-center justify-between gap-2">
                <span>
                  <strong className="text-white">Your 4 Rivals:</strong>{" "}
                  <span className="text-rose-300">FOMO</span> chases ·{" "}
                  <span className="text-amber-300">Paper Hands</span> panics ·{" "}
                  <span className="text-sky-300">Diamond Hands</span> never stops ·{" "}
                  <span className="text-[#00f5d4]">Aegis</span> waits &amp; sizes small.
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <span className="text-[11px] font-mono text-slate-400">
                  SIMULATION · Fake $100,000 · No real trading or accounts
                </span>
                <button
                  type="button"
                  onClick={() => setIsHowToPlayOpen(false)}
                  className="sb-hologlass-btn sb-hologlass-btn--teal min-h-[44px] px-4 py-2 rounded-lg text-xs sm:text-sm font-extrabold text-white cursor-pointer shrink-0"
                >
                  Got It — Play
                </button>
              </div>
            </div>
          </div>,
          document.body
        )
      : null;

  const gradeAccent = afterActionReport
    ? getGradeAccent(afterActionReport.grade)
    : null;

  return (
    <div
      className={`w-full max-w-[1840px] mx-auto px-2 sm:px-4 lg:px-5 ${
        isLiveMission ? "pt-1 sm:pt-2 lg:pt-2" : "pt-2 sm:pt-3.5"
      } pb-56 lg:pb-32 text-white overflow-x-hidden relative z-[10]`}
      data-testid="the-arena-root"
      data-live-mission={isLiveMission ? "true" : "false"}
    >
      {howToPlayModalNode}

      {/* INSTRUCTIONS FIRST: Plain 3-step strip + HOW TO PLAY + Dark Crystal Scenario Cards + Mobile Start CTA
          (Hidden during live mission on all viewports so 390px phone & 1440x900 desktop fit ONE viewport; hidden on <1024px end report so Replay sits above fold) */}
      <section
        className={`${
          isLiveMission
            ? "hidden"
            : Boolean(afterActionReport)
            ? "hidden lg:block"
            : "block"
        } sb-terminal-frame sb-arena-frame sb-accent-cyan p-2.5 sm:p-3.5 mb-2.5 lg:mb-3 scroll-mt-32`}
        data-testid="arena-instructions-first"
      >
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5 sm:gap-3">
          {/* Left: Plain-English 3 Steps + HOW TO PLAY */}
          <div className="space-y-1.5 sm:space-y-2 flex-1 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5 min-w-0">
                <div
                  role="status"
                  className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] sm:text-[10.5px] font-mono uppercase tracking-[0.14em]"
                >
                  <span className="font-extrabold text-[#00f5d4]">SIMULATION</span>
                  <span className="text-slate-600">·</span>
                  <span className="text-slate-200">Fake money only</span>
                  <span className="text-slate-600">·</span>
                  <span className="text-slate-400">No real trading · No signup</span>
                </div>
                <h1 className="text-base sm:text-xl lg:text-2xl font-bold tracking-tight text-white leading-tight">
                  Stock Bloc: The Arena
                </h1>
              </div>

              <button
                type="button"
                onClick={() => setIsHowToPlayOpen(true)}
                data-testid="how-to-play-btn"
                className="sb-hologlass-btn sb-hologlass-btn--blue min-h-[44px] px-3 sm:px-3.5 py-2 rounded-lg text-xs font-mono font-extrabold uppercase tracking-wider text-white inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <HelpCircle className="h-4 w-4 text-white shrink-0" aria-hidden="true" />
                <span>HOW TO PLAY</span>
              </button>
            </div>

            {/* Plain 3-Step Strip (Understood in 5 Seconds) */}
            <ol
              className="grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-1.5 text-xs"
              data-testid="arena-three-steps"
            >
              <li className="rounded-lg border border-cyan-400/25 bg-[#050e1c]/90 px-2.5 py-1 sm:py-1.5 flex items-center gap-2">
                <span className="h-5 w-5 rounded-full bg-[#00f5d4]/20 border border-[#00f5d4]/70 text-[#00f5d4] font-mono text-[11px] font-extrabold inline-flex items-center justify-center shrink-0">
                  1
                </span>
                <span className="font-semibold text-white">Pick a trap.</span>
              </li>
              <li className="rounded-lg border border-cyan-400/25 bg-[#050e1c]/90 px-2.5 py-1 sm:py-1.5 flex items-center gap-2">
                <span className="h-5 w-5 rounded-full bg-[#00f5d4]/20 border border-[#00f5d4]/70 text-[#00f5d4] font-mono text-[11px] font-extrabold inline-flex items-center justify-center shrink-0">
                  2
                </span>
                <span className="font-semibold text-white">
                  You get $100,000 fake money for 90 seconds.
                </span>
              </li>
              <li className="rounded-lg border border-cyan-400/25 bg-[#050e1c]/90 px-2.5 py-1 sm:py-1.5 flex items-center gap-2">
                <span className="h-5 w-5 rounded-full bg-[#00f5d4]/20 border border-[#00f5d4]/70 text-[#00f5d4] font-mono text-[11px] font-extrabold inline-flex items-center justify-center shrink-0">
                  3
                </span>
                <span className="font-semibold text-white">
                  BUY, SELL, or HOLD. Waiting is a move.
                </span>
              </li>
            </ol>

            <p
              className="text-xs sm:text-[13px] font-semibold text-slate-200 leading-snug"
              data-testid="arena-plain-intro"
            >
              Beat <span className="text-rose-300 font-bold">FOMO</span>,{" "}
              <span className="text-amber-300 font-bold">Paper Hands</span>,{" "}
              <span className="text-sky-300 font-bold">Diamond Hands</span>, and{" "}
              <span className="text-[#00f5d4] font-bold">Aegis</span>.
            </p>
          </div>

          {/* Right: Scenario Selector — Dark Clear HoloGlass Crystal Cards with Selected Laser Ring */}
          <div className="space-y-2 w-full xl:w-auto xl:min-w-[600px]">
            <div
              className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 sm:gap-2 w-full"
              data-testid="arena-scenario-picker"
            >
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
                    data-testid={`scenario-card-${sc.id}`}
                    className={`sb-hologlass-btn ${
                      isSelected
                        ? "sb-hologlass-btn--teal sb-hologlass-btn--selected"
                        : "sb-hologlass-btn--blue"
                    } min-h-[46px] sm:min-h-[54px] px-2.5 sm:px-3 py-1.5 sm:py-2 text-left flex flex-col justify-center gap-0.5 rounded-xl text-white cursor-pointer`}
                  >
                    <span className="text-[10px] font-mono font-bold uppercase tracking-[0.12em] text-cyan-200/90 flex items-center justify-between gap-1.5 w-full">
                      <span className="truncate">
                        {sc.symbol} · {sc.difficulty}
                      </span>
                      {isSelected && (
                        <span className="text-[9px] text-[#00f5d4] font-extrabold shrink-0">
                          ARMED
                        </span>
                      )}
                    </span>
                    <span className="text-xs sm:text-[13px] font-extrabold text-white whitespace-nowrap">
                      {shortTitle}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Mobile Pre-Game Start CTA — sits immediately under scenario picker, cleanly above BottomNav at 390x844 */}
            {mission.status === "READY" && (
              <button
                type="button"
                onClick={handleToggleRun}
                data-testid="mobile-pregame-start-btn"
                className="lg:hidden sb-hologlass-btn sb-hologlass-btn--teal sb-arena-action-btn w-full min-h-[48px] px-4 py-2 rounded-xl text-sm font-extrabold tracking-wide text-white inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="h-4 w-4 text-white shrink-0" aria-hidden="true" />
                <span>Start 90s Mission</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* AFTER-ACTION SB IQ REPORT (Animated Grade Reveal + Replay above fold on 390px + 3-Part Debrief + Final Standings) */}
      {afterActionReport && gradeAccent && (
        <section
          className="sb-terminal-frame sb-arena-frame sb-accent-cyan p-3 sm:p-5 mb-4 scroll-mt-32"
          aria-label="After-Action SB IQ Report"
          data-testid="after-action-report"
        >
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3.5 lg:gap-5 pb-4 border-b border-white/10">
            <div className="order-2 lg:order-1 space-y-2.5 sm:space-y-3 flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] sm:text-xs font-mono uppercase tracking-[0.16em] text-[#d49a6a]">
                <Award className="h-4 w-4 text-[#00f5d4]" aria-hidden="true" />
                <span>After-Action SB IQ Report</span>
                <span className="text-slate-600">·</span>
                <span>{afterActionReport.debrief.conceptName}</span>
                <span className="text-slate-600">·</span>
                <span className="text-slate-300">SIMULATION</span>
              </div>

              <h2 className="text-xl sm:text-3xl font-bold text-white leading-tight">
                {afterActionReport.verdictTitle}
              </h2>

              {/* Plain 3-Part Teaching Debrief: What Happened / What You Did / One Thing To Try Next Run */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                <div
                  data-testid="debrief-what-happened"
                  className="rounded-lg border border-sky-400/35 bg-[#051120] p-3 space-y-1"
                >
                  <div className="text-[10.5px] font-mono font-extrabold uppercase tracking-[0.14em] text-sky-300">
                    What Happened
                  </div>
                  <p className="text-xs sm:text-[13px] text-slate-100 leading-relaxed">
                    {afterActionReport.debrief.whatHappened}
                  </p>
                </div>

                <div
                  data-testid="debrief-what-you-did"
                  className="rounded-lg border border-cyan-400/40 bg-[#051a24] p-3 space-y-1"
                >
                  <div className="text-[10.5px] font-mono font-extrabold uppercase tracking-[0.14em] text-[#00f5d4]">
                    What You Did
                  </div>
                  <p className="text-xs sm:text-[13px] text-slate-100 leading-relaxed">
                    {afterActionReport.debrief.whatYouDid}
                  </p>
                </div>

                <div
                  data-testid="debrief-try-next"
                  className="rounded-lg border border-amber-400/45 bg-[#1b1206] p-3 space-y-1"
                >
                  <div className="text-[10.5px] font-mono font-extrabold uppercase tracking-[0.14em] text-amber-300 flex items-center gap-1">
                    <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>One Thing To Try Next Run</span>
                  </div>
                  <p className="text-xs sm:text-[13px] text-amber-50 leading-relaxed">
                    {afterActionReport.debrief.tryNextRun}
                  </p>
                </div>
              </div>

              {/* Your Best Decision Explained Plain */}
              <div
                data-testid="best-decision-card"
                className="rounded-lg border border-[#00f5d4]/45 bg-[#052028] px-4 py-2.5 space-y-0.5"
              >
                <div className="text-[10.5px] font-mono font-bold uppercase tracking-[0.14em] text-[#00f5d4]">
                  Your Best Decision
                </div>
                <div className="text-sm font-bold text-white">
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

            {/* Animated Grade Reveal + Clear Dark Crystal Replay Controls (top above-the-fold on 390px mobile, right rail on desktop) */}
            <div className="order-1 lg:order-2 flex flex-row lg:flex-col items-stretch lg:items-center gap-2.5 lg:gap-3 shrink-0 w-full lg:w-auto">
              <div
                key={`grade-${afterActionReport.finalReceiptHash}`}
                className={`arena-grade-pop rounded-xl border-2 ${gradeAccent.border} ${gradeAccent.glow} bg-[#040c18] px-4 py-2.5 lg:px-6 lg:py-4 text-center min-w-[132px] lg:min-w-[168px] flex flex-col justify-center shrink-0`}
              >
                <div className="text-[10px] lg:text-[11px] font-mono uppercase tracking-[0.14em] text-slate-300">
                  SB IQ Score
                </div>
                <div className={`text-3xl lg:text-4xl font-mono font-extrabold tabular-nums ${gradeAccent.text}`}>
                  {afterActionReport.sbIqScore}
                  <span className="text-sm lg:text-base text-slate-400 font-normal">/100</span>
                </div>
                <div
                  className="text-xs lg:text-sm font-mono font-extrabold text-white mt-0.5"
                  data-testid="report-grade"
                >
                  Grade {afterActionReport.grade}
                </div>
              </div>

              <div className="flex flex-col justify-center gap-2 flex-1 lg:flex-none lg:min-w-[180px]">
                <button
                  type="button"
                  onClick={handleReplay}
                  className="sb-hologlass-btn sb-hologlass-btn--teal sb-arena-action-btn min-h-[46px] lg:min-h-[48px] px-3.5 lg:px-4 py-2 rounded-lg text-xs sm:text-sm font-extrabold text-white inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4 text-white shrink-0" aria-hidden="true" />
                  <span>Replay Scenario</span>
                </button>
                <button
                  type="button"
                  onClick={handleNextScenario}
                  className="sb-hologlass-btn sb-hologlass-btn--blue min-h-[46px] lg:min-h-[48px] px-3.5 lg:px-4 py-2 rounded-lg text-xs sm:text-sm font-extrabold text-white inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <FastForward className="h-4 w-4 text-white shrink-0" aria-hidden="true" />
                  <span>Next Scenario</span>
                </button>
              </div>
            </div>
          </div>

          {/* Final Standings + 5-Pillar Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-4">
            {/* Final Standings (You vs Agents) */}
            <div className="lg:col-span-5 space-y-2.5" data-testid="final-standings">
              <div className="flex items-center justify-between text-xs font-mono uppercase tracking-[0.16em] text-[#00f5d4]">
                <span>Final Standings</span>
                <span className="text-slate-400">SIMULATION</span>
              </div>
              <div className="space-y-1.5">
                {afterActionReport.finalStandings.map((row) => (
                  <div
                    key={row.id}
                    className={`rounded-lg border px-3 py-2 flex items-center justify-between gap-2 ${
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
                      <div className="text-[10px] font-mono text-slate-400">SB IQ</div>
                      <div className="text-base font-mono font-extrabold tabular-nums text-[#00f5d4]">
                        {row.sbIq}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 5-Pillar Discipline Breakdown + Coaching */}
            <div className="lg:col-span-7 space-y-2.5">
              <div className="text-xs font-mono uppercase tracking-[0.16em] text-sky-300">
                Discipline Pillars &amp; Coaching
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {afterActionReport.pillars.map((pillar) => {
                  const pct = Math.round((pillar.score / pillar.maxScore) * 100);
                  return (
                    <div
                      key={pillar.id}
                      className="rounded-lg border border-white/10 bg-[#050c18] p-2.5"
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
                <div className="rounded-lg border border-white/10 bg-[#050c18] p-2.5 flex flex-col justify-between">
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

      {/* MAIN COMMAND CENTER:
          Tesla Landscape (lg+): [Left 3: 4 Agent Stations] | [Center 6: Central Hyper Chart + HUD + Dark Crystal Deck] | [Right 3: Slamming Live Leaderboard + Book/Tape] | [Bottom 12: Popping Concept & Lesson Feed]
          Phone 390px Live Mission: ONE-SCREEN (Minimal Header -> Clock+Controls -> Equity+Price -> Concept Callout -> Chart -> Top-3 Leaderboard -> Sticky BUY/SELL/HOLD cleanly above BottomNav) */}
      <section
        ref={cockpitSectionRef}
        className={`relative isolate overflow-hidden sb-terminal-frame sb-arena-frame sb-accent-blue ${
          isLiveMission ? "p-2 sm:p-3 lg:p-2.5" : "p-3 sm:p-4"
        } mb-4 scroll-mt-24 ${
          activeFlash === "LIQUIDATION" ? "arena-shake" : ""
        }`}
        aria-label="Solo Ops Cockpit"
        data-testid="solo-ops-cockpit"
      >
        {/* Throttled Offscreen-Pausing Laser Tendrils radiating from Crystal Core into Chart, Feed, Order Book, Leaderboard, and Deck interiors */}
        <ArenaTendrilCanvas
          containerRef={cockpitSectionRef}
          coreDesktopRef={coreDesktopAnchorRef}
          coreMobileRef={coreMobileAnchorRef}
          chartRef={chartAnchorRef}
          feedRef={feedAnchorRef}
          leaderboardRef={leaderboardAnchorRef}
          mobileLeaderboardRef={mobileLeaderboardAnchorRef}
          deckRef={deckAnchorRef}
          orderBookRef={orderBookAnchorRef}
          coreState={coreVisualState}
          reducedMotion={Boolean(prefersReducedMotion)}
          layoutKey={`${mission.status}-${Boolean(mission.position)}-${isMobileRiskOpen}-${Boolean(activeFlash)}-${shakeKey}`}
        />

        {/* Mobile Compact Crystal Core Top Bar (<1024px — sits cleanly above HUD/chart with subtle tendrils behind panels) */}
        <div className="lg:hidden mb-1.5 relative z-[2]">
          <ArenaCrystalCore
            coreState={coreVisualState}
            sbIq={humanSbIq}
            equity={markEquity}
            pnlPct={sessionPnlPct}
            remainingSeconds={mission.remainingSeconds}
            variant="mobile"
            coreAnchorRef={coreMobileAnchorRef}
            reducedMotion={Boolean(prefersReducedMotion)}
          />
        </div>

        {/* Cockpit Top Control Strip: Objective + 90s Clock (heartbeat final 10s) + Clear Dark Crystal Controls */}
        <div
          className={`relative z-[2] flex flex-col xl:flex-row xl:items-center justify-between ${
            isLiveMission ? "gap-1.5 pb-1.5 mb-1.5 lg:gap-2 lg:pb-2 lg:mb-2" : "gap-2.5 pb-3 mb-3"
          } border-b border-sky-400/20`}
        >
          <div
            className={`${
              isLiveMission ? "hidden lg:block" : "block"
            } space-y-1 min-w-0 flex-1`}
          >
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs font-mono uppercase tracking-[0.14em] text-[#00f5d4]">
              <Target className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Command Center</span>
              <span className="text-slate-600">·</span>
              <span className="text-white">{scenario.name}</span>
              <span className="text-slate-600">·</span>
              <span className="text-[#d49a6a]">SIMULATION</span>
            </div>

            <div
              className={`rounded-lg border border-cyan-400/25 bg-[#081224]/88 ${
                isLiveMission ? "px-2.5 py-1" : "px-3 py-1.5"
              }`}
            >
              <p
                className={`text-xs ${
                  isLiveMission ? "lg:line-clamp-1" : "sm:text-sm"
                } font-semibold text-white leading-snug`}
                data-testid="mission-objective"
              >
                <span className="text-[#00f5d4] font-mono uppercase tracking-wider mr-1.5">
                  Objective:
                </span>
                {scenario.disciplineObjective}
              </p>
            </div>
          </div>

          {/* 90-Second Timer & Pure Clear Dark Crystal Controls */}
          <div
            className={`flex ${
              isLiveMission ? "flex-nowrap items-center gap-1.5 lg:gap-1.5" : "flex-wrap items-center gap-2"
            } shrink-0`}
          >
            <div
              className={`rounded-lg border ${
                isLiveMission
                  ? "px-2 py-1 min-w-[66px] lg:px-3 lg:py-1 lg:min-w-[92px]"
                  : "px-3.5 py-1.5 min-w-[106px]"
              } text-center transition-colors shrink-0 ${
                isFinalTenSeconds
                  ? "border-rose-500 bg-[#2b0913] arena-heartbeat"
                  : "border-cyan-400/35 bg-[#030916]/90"
              }`}
              data-testid="mission-timer"
            >
              <div className="text-[9px] lg:text-[9.5px] font-mono uppercase tracking-[0.12em] text-slate-300 leading-none">
                {isFinalTenSeconds ? "FINAL 10S" : "90s"}
              </div>
              <div
                className={`${
                  isLiveMission ? "text-lg lg:text-xl" : "text-2xl"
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
              className={`sb-hologlass-btn sb-hologlass-btn--teal ${
                isLiveMission
                  ? "min-h-[44px] lg:min-h-[40px] px-2.5 lg:px-3.5 text-xs lg:text-sm py-1.5"
                  : "min-h-[48px] px-4 text-sm py-2"
              } rounded-lg font-extrabold text-white inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer`}
            >
              {mission.status === "RUNNING" ? (
                <>
                  <Pause className="h-3.5 w-3.5 lg:h-4 lg:w-4 text-white" aria-hidden="true" />
                  <span>Pause</span>
                </>
              ) : mission.status === "PAUSED" ? (
                <>
                  <Play className="h-3.5 w-3.5 lg:h-4 lg:w-4 text-white" aria-hidden="true" />
                  <span>Resume</span>
                </>
              ) : mission.status === "COMPLETED" ? (
                <>
                  <RotateCcw className="h-4 w-4 text-white" aria-hidden="true" />
                  <span>Restart 90s</span>
                </>
              ) : (
                <>
                  <Play className="h-4 w-4 text-white" aria-hidden="true" />
                  <span>Start Mission</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setPlaybackSpeed((s) => (s === 1 ? 2 : 1))}
              className={`sb-hologlass-btn ${
                playbackSpeed === 2
                  ? "sb-hologlass-btn--teal sb-hologlass-btn--selected"
                  : "sb-hologlass-btn--blue"
              } ${
                isLiveMission
                  ? "min-h-[44px] lg:min-h-[40px] px-2 lg:px-3 py-1.5"
                  : "min-h-[48px] px-3.5 py-2"
              } rounded-lg text-xs font-mono font-extrabold text-white shrink-0 cursor-pointer`}
              aria-label="Toggle simulation speed"
              aria-pressed={playbackSpeed === 2}
              data-testid="speed-toggle-btn"
            >
              <span>
                {playbackSpeed}x{" "}
                <span className={isLiveMission ? "sr-only sm:not-sr-only" : ""}>Speed</span>
              </span>
            </button>

            <button
              type="button"
              onClick={handleFastForward}
              disabled={mission.status === "COMPLETED"}
              aria-label="+10s Step"
              className={`sb-hologlass-btn sb-hologlass-btn--blue ${
                isLiveMission
                  ? "min-h-[44px] lg:min-h-[40px] px-2 lg:px-3 py-1.5"
                  : "min-h-[48px] px-3.5 py-2"
              } rounded-lg text-xs font-mono font-extrabold text-white disabled:opacity-45 shrink-0 cursor-pointer`}
            >
              <span>
                +10s{" "}
                <span className={isLiveMission ? "sr-only sm:not-sr-only" : ""}>Step</span>
              </span>
            </button>

            <button
              type="button"
              onClick={handleFinishEarly}
              disabled={mission.status === "COMPLETED"}
              aria-label="End & Score"
              className={`sb-hologlass-btn sb-hologlass-btn--blue ${
                isLiveMission
                  ? "min-h-[44px] lg:min-h-[40px] px-2.5 lg:px-3 ml-auto lg:ml-0 py-1.5"
                  : "min-h-[48px] px-3.5 py-2"
              } rounded-lg text-xs font-mono font-extrabold text-white disabled:opacity-45 shrink-0 cursor-pointer`}
            >
              <span>
                End{" "}
                <span className={isLiveMission ? "sr-only sm:not-sr-only" : ""}>&amp; Score</span>
              </span>
            </button>

            {isLiveMission && (
              <button
                type="button"
                onClick={() => setIsHowToPlayOpen(true)}
                data-testid="live-how-to-play-btn"
                aria-label="How To Play"
                className="hidden lg:inline-flex sb-hologlass-btn sb-hologlass-btn--blue min-h-[40px] px-2.5 py-1.5 rounded-lg text-xs font-mono font-extrabold text-white items-center gap-1 shrink-0 cursor-pointer"
              >
                <HelpCircle className="h-3.5 w-3.5 text-white shrink-0" aria-hidden="true" />
                <span>Rules</span>
              </button>
            )}
          </div>
        </div>

        {/* Mobile Live Mission Compact Telemetry Bar (Shortened SYN-CYBER + EQUITY + Position, zero truncation at 390px) */}
        {isLiveMission && (
          <div
            className="relative z-[2] lg:hidden grid grid-cols-3 gap-1.5 mb-1.5 font-mono"
            data-testid="mobile-live-hud"
          >
            <div className="rounded-md border border-cyan-400/25 bg-[#050c18]/90 px-2 py-1 min-w-0">
              <div className="text-[9px] uppercase tracking-wider text-[#00f5d4] whitespace-nowrap">
                {scenario.symbol}
              </div>
              <div className="text-sm font-extrabold tabular-nums text-white leading-tight">
                ${currentBar.close.toFixed(2)}
              </div>
            </div>
            <div className="rounded-md border border-white/15 bg-[#050c18]/90 px-2 py-1 min-w-0">
              <div className="flex items-center justify-between gap-1 text-[9px] uppercase tracking-wider leading-none">
                <span className="text-slate-400 whitespace-nowrap">Equity</span>
                <span
                  className={`font-bold tabular-nums shrink-0 ${
                    sessionPnlPct >= 0 ? "text-[#00f5d4]" : "text-rose-400"
                  }`}
                >
                  {sessionPnlPct >= 0 ? "+" : ""}
                  {sessionPnlPct.toFixed(1)}%
                </span>
              </div>
              <div className="text-sm font-extrabold tabular-nums text-white leading-tight mt-0.5 truncate">
                ${markEquity.toLocaleString("en-US", { maximumFractionDigits: 0 })}
              </div>
            </div>
            <div className="rounded-md border border-white/15 bg-[#050c18]/90 px-2 py-1 min-w-0">
              <div className="text-[9px] uppercase tracking-wider text-slate-400 whitespace-nowrap">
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

        {/* Event Flash Banner for Stop Loss / Take Profit / Reckless TP Warning / FOMO Liquidation (desktop/lg+ — mobile shows alert inside chart callout) */}
        {activeFlash && (
          <div
            role="alert"
            data-testid="arena-event-banner"
            className={`relative z-[2] ${
              isLiveMission ? "hidden lg:flex mb-1 py-1 text-xs" : "flex mb-2.5 py-2 text-xs sm:text-sm"
            } arena-feed-pop rounded-lg border px-3 font-mono font-bold items-center justify-between gap-2 ${
              activeFlash === "LIQUIDATION"
                ? "border-rose-500 bg-[#3a0715]/95 text-rose-100"
                : activeFlash === "STOP_LOSS"
                ? "border-rose-500 bg-[#340a16]/95 text-rose-100"
                : activeFlash === "TAKE_PROFIT_RECKLESS"
                ? "border-amber-400 bg-[#2b1a06]/95 text-amber-100"
                : "border-emerald-400 bg-[#042c24]/95 text-emerald-50"
            }`}
          >
            <span className="inline-flex items-center gap-2">
              {activeFlash === "LIQUIDATION" ? (
                <Flame className="h-4 w-4 text-rose-400 shrink-0" aria-hidden="true" />
              ) : activeFlash === "STOP_LOSS" ? (
                <ShieldAlert className="h-4 w-4 text-rose-400 shrink-0" aria-hidden="true" />
              ) : activeFlash === "TAKE_PROFIT_RECKLESS" ? (
                <ShieldAlert className="h-4 w-4 text-amber-300 shrink-0" aria-hidden="true" />
              ) : (
                <Zap className="h-4 w-4 text-emerald-300 shrink-0" aria-hidden="true" />
              )}
              <span>
                {activeFlash === "LIQUIDATION"
                  ? "LIQUIDATION EXPLOSION: FOMO chased the pump with no stop and got wiped out."
                  : activeFlash === "STOP_LOSS"
                  ? "STOP HIT RED ALERT: Protective stop triggered — account saved from deeper loss."
                  : activeFlash === "TAKE_PROFIT_RECKLESS"
                  ? "LUCKY TP WITHOUT STOP — DISCIPLINE CAP ACTIVE: Target filled on an unprotected or oversized bet. Discipline Cap limits SB IQ."
                  : "TAKE PROFIT GREEN BURST: Target filled on plan — disciplined execution rewarded!"}
              </span>
            </span>
            <span className="text-[10px] uppercase tracking-wider opacity-80 shrink-0">
              SIMULATION
            </span>
          </div>
        )}

        {/* BIG SCREEN 12-COL CENTRAL COMMAND HUB:
            Tesla Landscape (lg+): [Left 3: Center-Left Crystal Core + 4 Agent Stations] | [Center 6: Hyper Chart + HUD + Dark Crystal Execution Deck] | [Right 3: Slamming Live Leaderboard + Book/Tape]
            Bottom Full-Width (lg+): Live Popping Concept & Action Feed */}
        <div
          className={`relative z-[2] grid grid-cols-1 lg:grid-cols-12 ${
            isLiveMission ? "gap-2.5" : "gap-3 lg:gap-3.5"
          } items-start`}
        >
          {/* LEFT WING (order-4 on mobile, lg:order-1 lg:col-span-3): CENTER-LEFT CRYSTAL CORE + 4 AGENT COMMAND STATIONS */}
          <div
            className={`order-4 lg:order-1 lg:col-span-3 ${
              isLiveMission ? "space-y-1.5" : "space-y-2"
            } min-w-0`}
            data-testid="character-stations"
          >
            {/* Desktop / Tesla Landscape Center-Left Crystal Core */}
            <div className="hidden lg:block">
              <ArenaCrystalCore
                coreState={coreVisualState}
                sbIq={humanSbIq}
                equity={markEquity}
                pnlPct={sessionPnlPct}
                remainingSeconds={mission.remainingSeconds}
                variant="desktop"
                coreAnchorRef={coreDesktopAnchorRef}
                reducedMotion={Boolean(prefersReducedMotion)}
              />
            </div>

            <div className="flex items-center justify-between border-b border-white/10 pb-1">
              <span className="text-xs font-mono font-bold uppercase tracking-[0.14em] text-[#00f5d4]">
                Agent Stations
              </span>
              <span className="text-[10px] font-mono text-slate-400">4 RIVALS</span>
            </div>

            <div
              className={`grid grid-cols-2 ${
                isLiveMission ? "lg:grid-cols-2 gap-1.5" : "lg:grid-cols-1 gap-2"
              }`}
            >
              {agentStations.map((st) => {
                const isSelected = st.id === selectedStation.id;
                const equityPctBar = Math.max(8, Math.min(100, Math.round((st.simulatedEquity / 115_000) * 100)));
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setSelectedStationId(st.id)}
                    aria-pressed={isSelected}
                    data-testid={`character-card-${st.id}`}
                    className={`w-full min-w-0 overflow-hidden text-left rounded-lg border ${
                      isLiveMission ? "p-1.5" : "p-2.5"
                    } transition-all cursor-pointer ${
                      st.isLiquidated
                        ? "border-rose-500/80 bg-[#250711]/92 shadow-[0_0_20px_-6px_rgba(244,63,94,0.55)]"
                        : isSelected
                        ? "border-[#00f5d4]/85 bg-[#081c2c]/90 ring-1 ring-[#00f5d4]/50"
                        : "border-white/12 bg-[#050c18]/86 hover:border-sky-400/45"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 min-w-0">
                      <div className="flex items-center gap-1 min-w-0">
                        <span
                          className="h-2 w-2 rounded-full shrink-0"
                          style={{
                            backgroundColor: st.accentColor,
                            boxShadow: `0 0 8px ${st.accentColor}`,
                          }}
                        />
                        <span
                          className={`${
                            isLiveMission ? "text-[11px]" : "text-xs sm:text-sm"
                          } font-bold text-white truncate`}
                        >
                          {st.name}
                        </span>
                      </div>
                      <span
                        className={`text-[8.5px] sm:text-[9.5px] font-mono font-extrabold uppercase px-1 py-0.5 rounded shrink-0 ${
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

                    <p
                      className={`${
                        isLiveMission
                          ? "mt-0.5 text-[10px] lg:line-clamp-2"
                          : "mt-1 text-[11px]"
                      } font-semibold text-slate-100 leading-snug break-words`}
                    >
                      {st.currentLesson}
                    </p>

                    {/* Compact Live Equity Bar */}
                    <div className={`${isLiveMission ? "mt-1" : "mt-1.5"} h-1 w-full rounded-full bg-slate-900 overflow-hidden`}>
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${equityPctBar}%`,
                          backgroundColor: st.isLiquidated ? "#f43f5e" : st.accentColor,
                        }}
                      />
                    </div>

                    <div
                      className={`${
                        isLiveMission ? "mt-1 pt-1 text-[9.5px]" : "mt-1.5 pt-1 text-[10.5px]"
                      } border-t border-white/10 flex flex-wrap items-center justify-between gap-1 font-mono tabular-nums`}
                    >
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

          {/* CENTER STAGE (order-1 on mobile, lg:order-2 lg:col-span-6): HYPER CHART + TOP-3 MOBILE + DARK CRYSTAL EXECUTION DECK */}
          <div
            className={`order-1 lg:order-2 lg:col-span-6 ${
              isLiveMission ? "space-y-1.5" : "space-y-2 lg:space-y-2.5"
            } min-w-0`}
          >
            <div ref={chartAnchorRef}>
              <SoloOpsChart
                scenario={scenario}
                tick={mission.tick}
                position={mission.position}
                trades={mission.trades}
                previewStopLossPct={mission.selectedStopLossPct}
                previewTakeProfitPct={mission.selectedTakeProfitPct}
                characters={agentStations}
                characterEvents={characterEvents}
                conceptEvents={conceptEvents}
                humanEquity={markEquity}
                flashEvent={activeFlash}
                isRunning={mission.status === "RUNNING"}
                isFinalTenSeconds={isFinalTenSeconds}
                compactMobile={isLiveMission}
              />
            </div>

            {/* Mobile One-Screen Live Top-3 Leaderboard (visible without scrolling during live mission on 390px) */}
            {isLiveMission && (
              <div
                ref={mobileLeaderboardAnchorRef}
                className="lg:hidden rounded-lg border border-cyan-400/30 bg-[#050c18]/88 p-1.5 space-y-1"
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
                  {liveLeaderboard.slice(0, 3).map((entry) => {
                    const delta = rankDeltaMap[entry.id] ?? 0;
                    const slamClass =
                      delta > 0
                        ? "arena-rank-slam-up"
                        : delta < 0
                        ? "arena-rank-slam-down"
                        : "";
                    return (
                      <motion.div
                        key={`m3-${entry.id}`}
                        layout
                        transition={rankTransition}
                        className={`rounded border px-2 py-0.5 flex items-center justify-between gap-2 text-xs ${slamClass} ${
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
                          {delta !== 0 && (
                            <span
                              className={`text-[9.5px] font-mono font-extrabold ${
                                delta > 0 ? "text-emerald-300" : "text-rose-400"
                              }`}
                            >
                              {delta > 0 ? `▲${delta}` : `▼${Math.abs(delta)}`}
                            </span>
                          )}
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
                    );
                  })}
                </div>
              </div>
            )}

            {/* Compact 4-Stat Account HUD (always visible on lg+ and READY; hidden on mobile live mission since compact HUD bar above chart already shows Equity & Position) */}
            <div
              className={`${
                isLiveMission ? "hidden lg:grid gap-1.5" : "grid gap-2"
              } grid-cols-2 sm:grid-cols-4 font-mono`}
            >
              <div
                className={`rounded-lg border border-white/10 bg-[#050c18] ${
                  isLiveMission ? "px-2 py-1" : "px-2.5 py-1.5"
                }`}
              >
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  Fake Equity
                </div>
                <div className="text-sm lg:text-base font-bold tabular-nums text-white leading-tight">
                  ${markEquity.toLocaleString("en-US", { maximumFractionDigits: 0 })}
                </div>
                <div
                  className={`text-[11px] tabular-nums leading-tight ${
                    sessionPnlDollar >= 0 ? "text-[#00f5d4]" : "text-rose-400"
                  }`}
                >
                  {sessionPnlDollar >= 0 ? "+" : ""}${sessionPnlDollar.toFixed(0)} (
                  {sessionPnlPct >= 0 ? "+" : ""}
                  {sessionPnlPct.toFixed(2)}%)
                </div>
              </div>

              <div
                className={`rounded-lg border border-white/10 bg-[#050c18] ${
                  isLiveMission ? "px-2 py-1" : "px-2.5 py-1.5"
                }`}
              >
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  Position
                </div>
                <div
                  className={`text-sm lg:text-base font-bold leading-tight ${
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
                <div className="text-[11px] text-slate-400 tabular-nums leading-tight">
                  {mission.position
                    ? `Entry $${mission.position.entryPrice.toFixed(2)}`
                    : "Awaiting setup"}
                </div>
              </div>

              <div
                className={`rounded-lg border border-white/10 bg-[#050c18] ${
                  isLiveMission ? "px-2 py-1" : "px-2.5 py-1.5"
                }`}
              >
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  Open Sim PnL
                </div>
                <div
                  className={`text-sm lg:text-base font-bold tabular-nums leading-tight ${
                    unrealizedPnl >= 0 ? "text-[#00f5d4]" : "text-rose-400"
                  }`}
                >
                  {unrealizedPnl >= 0 ? "+" : ""}${unrealizedPnl.toFixed(0)}
                </div>
                <div className="text-[11px] text-slate-400 tabular-nums leading-tight">
                  {mission.position
                    ? `SL ${mission.position.stopLossPct ? `${mission.position.stopLossPct}%` : "OFF"} · TP ${mission.position.takeProfitPct ? `${mission.position.takeProfitPct}%` : "OFF"}`
                    : `HOLDs: ${mission.holdCount}`}
                </div>
              </div>

              <div
                className={`rounded-lg border border-white/10 bg-[#050c18] ${
                  isLiveMission ? "px-2 py-1" : "px-2.5 py-1.5"
                }`}
              >
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  Max Drawdown
                </div>
                <div className="text-sm lg:text-base font-bold tabular-nums text-white leading-tight">
                  {mission.maxDrawdownPct.toFixed(2)}%
                </div>
                <div className="text-[11px] text-slate-400 tabular-nums leading-tight">
                  Stops: {mission.stopProtectedEntries}/{mission.totalEntries}
                </div>
              </div>
            </div>

            {/* TOUCH-FIRST DARK CRYSTAL EXECUTION DECK
                Portaled directly to document.body during mobile live mission (pinned cleanly above BottomNav),
                rendered inline in the center column on Tesla landscape / READY / COMPLETED */}
            {isPortaledMobileDeck ? (
              createPortal(executionDeckNode, document.body)
            ) : (
              <div ref={deckAnchorRef}>{executionDeckNode}</div>
            )}
          </div>

          {/* RIGHT WING (order-2 on mobile, lg:order-3 lg:col-span-3): SLAMMING LIVE LEADERBOARD + ORDER BOOK / TAPE */}
          <div
            className={`order-2 lg:order-3 lg:col-span-3 ${
              isLiveMission ? "space-y-2" : "space-y-2.5"
            } min-w-0`}
          >
            {/* Live Ranking Leaderboard (You vs 4 Characters — rows slam on rank change with delta badges) */}
            <div
              ref={leaderboardAnchorRef}
              className={`rounded-lg border border-cyan-400/25 bg-[#050c18]/86 ${
                isLiveMission ? "p-2 space-y-1.5" : "p-2.5 space-y-2"
              }`}
              data-testid="live-leaderboard"
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-1">
                <span className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-[0.14em] text-white">
                  <Trophy className="h-3.5 w-3.5 text-[#00f5d4]" aria-hidden="true" />
                  Live Leaderboard
                </span>
                <span className="text-[10px] font-mono text-[#00f5d4]">SB IQ · SIM</span>
              </div>

              <div className={isLiveMission ? "space-y-1" : "space-y-1.5"}>
                {liveLeaderboard.map((entry) => {
                  const delta = rankDeltaMap[entry.id] ?? 0;
                  const slamClass =
                    delta > 0
                      ? "arena-rank-slam-up"
                      : delta < 0
                      ? "arena-rank-slam-down"
                      : "";
                  return (
                    <motion.div
                      key={entry.id}
                      layout
                      transition={rankTransition}
                      data-testid={`leaderboard-row-${entry.id}`}
                      className={`rounded-md border ${
                        isLiveMission ? "px-2 py-1" : "px-2.5 py-1.5"
                      } flex items-center justify-between gap-2 ${slamClass} ${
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
                            {delta !== 0 && (
                              <span
                                className={`text-[9.5px] font-mono font-extrabold shrink-0 ${
                                  delta > 0 ? "text-emerald-300" : "text-rose-400"
                                }`}
                              >
                                {delta > 0 ? `▲${delta}` : `▼${Math.abs(delta)}`}
                              </span>
                            )}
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
                  );
                })}
              </div>
            </div>

            {/* Compact Order Book / Tape Switcher — Clear Dark Crystal Tabs */}
            <div
              ref={orderBookAnchorRef}
              data-testid="arena-order-book-panel"
              className={`rounded-lg border border-sky-400/20 bg-[#050c18] ${
                isLiveMission ? "p-2 space-y-1.5" : "p-2.5 space-y-2"
              }`}
            >
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setMicroBookTab("book")}
                  aria-pressed={microBookTab === "book"}
                  className={`sb-hologlass-btn ${
                    microBookTab === "book"
                      ? "sb-hologlass-btn--teal sb-hologlass-btn--selected"
                      : "sb-hologlass-btn--blue"
                  } ${
                    isLiveMission ? "min-h-[44px] lg:min-h-[34px]" : "min-h-[44px]"
                  } px-2 rounded-md text-xs font-mono font-extrabold text-white cursor-pointer`}
                >
                  Order Book
                </button>
                <button
                  type="button"
                  onClick={() => setMicroBookTab("tape")}
                  aria-pressed={microBookTab === "tape"}
                  className={`sb-hologlass-btn ${
                    microBookTab === "tape"
                      ? "sb-hologlass-btn--teal sb-hologlass-btn--selected"
                      : "sb-hologlass-btn--blue"
                  } ${
                    isLiveMission ? "min-h-[44px] lg:min-h-[34px]" : "min-h-[44px]"
                  } px-2 rounded-md text-xs font-mono font-extrabold text-white cursor-pointer`}
                >
                  Sim Tape
                </button>
              </div>

              {microBookTab === "book" ? (
                <div>
                  <div className="grid grid-cols-3 text-[10px] font-mono uppercase text-slate-400 pb-0.5">
                    <span>Price</span>
                    <span className="text-right">Size</span>
                    <span className="text-right">Total</span>
                  </div>
                  <div className="space-y-0.5 font-mono text-xs tabular-nums">
                    {orderBook.asks.slice(2).map((lvl, i) => (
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
                  <div className="my-1 py-0.5 px-2 rounded bg-[#071326] border border-cyan-400/20 flex items-center justify-between text-[11px] font-mono tabular-nums">
                    <span className="text-white font-bold">
                      Mid ${orderBook.midPrice.toFixed(2)}
                    </span>
                    <span className="text-sky-300">{orderBook.spreadBps.toFixed(1)} bps</span>
                  </div>
                  <div className="space-y-0.5 font-mono text-xs tabular-nums">
                    {orderBook.bids.slice(0, 3).map((lvl, i) => (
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
                <div className="space-y-1 font-mono text-xs tabular-nums max-h-[168px] overflow-y-auto pr-0.5">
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

          {/* BOTTOM FULL-WIDTH (order-3 on mobile, lg:order-4 lg:col-span-12): POPPING LIVE ACTION & CONCEPT LESSON FEED */}
          <div
            ref={feedAnchorRef}
            className={`order-3 lg:order-4 lg:col-span-12 rounded-lg border border-cyan-400/20 bg-[#040a15]/86 ${
              isLiveMission ? "p-2" : "p-3"
            }`}
            data-testid="arena-action-feed"
          >
            <div
              className={`flex flex-wrap items-center justify-between gap-2 ${
                isLiveMission ? "pb-1 mb-1.5" : "pb-1.5 mb-2"
              } border-b border-white/10`}
            >
              <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-[0.14em] text-white">
                <Radio className="h-3.5 w-3.5 text-[#00f5d4]" aria-hidden="true" />
                <span>Live Action &amp; Lesson Feed</span>
                <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-400/35 text-[10px] text-[#00f5d4]">
                  {scenario.conceptName}
                </span>
              </div>
              <span className="text-[11px] font-mono text-slate-400">
                {actionFeed.length} logged events · Concepts named in plain words as they happen
              </span>
            </div>

            {actionFeed.length === 0 ? (
              <div className="text-xs sm:text-sm text-slate-300 py-1.5">
                Press <strong className="text-white">Start Mission</strong>,{" "}
                <strong className="text-white">HOLD</strong>, or{" "}
                <strong className="text-white">+10s Step</strong> to watch{" "}
                <strong className="text-[#00f5d4]">{scenario.conceptName}</strong> unfold
                live while FOMO, Paper Hands, Diamond Hands, and Aegis react.
              </div>
            ) : (
              <div
                className={`${
                  isLiveMission ? "max-h-[48px]" : "max-h-[145px]"
                } overflow-y-auto space-y-1 pr-1`}
              >
                {actionFeed.map((ev) => (
                  <div
                    key={ev.id}
                    data-concept-event={ev.isConcept ? "true" : "false"}
                    className={`arena-feed-pop rounded-md border px-2.5 ${
                      isLiveMission ? "py-1" : "py-1.5"
                    } flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs ${
                      ev.isConcept
                        ? "border-cyan-400/55 bg-[#061c2a]"
                        : ev.tone === "rose"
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
                          ev.isConcept
                            ? "bg-cyan-500/25 text-[#00f5d4] border border-[#00f5d4]/50"
                            : ev.tone === "rose"
                            ? "bg-rose-500/25 text-rose-200"
                            : ev.tone === "emerald"
                            ? "bg-emerald-500/25 text-emerald-200"
                            : ev.tone === "amber"
                            ? "bg-amber-500/25 text-amber-200"
                            : "bg-cyan-500/20 text-[#00f5d4]"
                        }`}
                      >
                        {ev.isConcept ? `CONCEPT · ${ev.actor} · ${ev.badge}` : `${ev.actor} · ${ev.badge}`}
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
                className="sb-hologlass-btn sb-hologlass-btn--blue min-h-[44px] px-3 py-1 rounded text-xs font-mono font-bold text-white cursor-pointer"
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
