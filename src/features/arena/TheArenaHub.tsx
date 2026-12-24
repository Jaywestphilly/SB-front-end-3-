import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  Award,
  Cpu,
  FastForward,
  FileCheck2,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Target,
  TrendingDown,
  TrendingUp,
  Users,
} from "lucide-react";
import {
  ARENA_SCENARIOS,
  ARENA_STORAGE_KEY,
  advanceMissionTick,
  computeAfterActionReport,
  computeMarkToMarketEquity,
  computeSimulatedTelemetry,
  computeUnrealizedPnl,
  createInitialMissionState,
  executeMissionOrder,
  finalizeMission,
  generateSimulatedOrderBook,
  generateSimulatedTape,
  getScenarioById,
  getSimulatedAgentStations,
  getSimulatedHumanBenchmarks,
  type AfterActionReport,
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

export const TheArenaHub: React.FC = () => {
  const [mission, setMission] = useState<MissionState>(() =>
    createInitialMissionState("breakout-trap")
  );
  const [playbackSpeed, setPlaybackSpeed] = useState<1 | 2>(1);
  const [selectedStationId, setSelectedStationId] = useState<string>("station-aegis");
  const [localHistory, setLocalHistory] = useState<LocalOperatorRecord[]>(() =>
    loadLocalHistory()
  );

  // Monotonic run counter ensures every completed mission is recorded cleanly once without dropping identical replays
  const missionRunIdRef = useRef<number>(1);
  const savedRunIdRef = useRef<number>(0);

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
  const agentStations = useMemo(
    () => getSimulatedAgentStations(scenario, mission.tick),
    [scenario, mission.tick]
  );
  const selectedStation =
    agentStations.find((s) => s.id === selectedStationId) ?? agentStations[0];
  const chaserStation =
    agentStations.find((s) => s.id === "station-apex") ??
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

  // 90-second deterministic simulation timer loop
  useEffect(() => {
    if (mission.status !== "RUNNING") return;
    const intervalMs = playbackSpeed === 2 ? 500 : 1000;
    const timer = window.setInterval(() => {
      setMission((prev) => advanceMissionTick(prev));
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [mission.status, playbackSpeed]);

  const startFreshScenario = useCallback(
    (scenarioId: ArenaScenarioId, autoStart = false) => {
      missionRunIdRef.current += 1;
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

  const recentLedger = useMemo(
    () => [...mission.ledger].reverse().slice(0, 14),
    [mission.ledger]
  );

  return (
    <div
      className="w-full max-w-[1680px] mx-auto px-3 sm:px-5 lg:px-6 pt-4 sm:pt-6 pb-32 sm:pb-36 text-white overflow-x-hidden relative z-[10]"
      data-testid="the-arena-root"
    >
      {/* FIRST SCREEN: Plain-English Hero for Regular People + Compact Simulation Notice (ZERO cyan blob) */}
      <section className="sb-terminal-frame sb-arena-frame sb-accent-cyan p-4 sm:p-5 lg:p-6 mb-4 scroll-mt-32">
        <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
          <div className="space-y-2.5 max-w-3xl min-w-0">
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

            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-white">
              Stock Bloc: The Arena
            </h1>

            <p
              className="text-base sm:text-lg font-semibold text-white leading-snug"
              data-testid="arena-plain-intro"
            >
              90 seconds. Fake money. Do not chase the pump. HOLD is a winning move in a trap.
            </p>
          </div>

          {/* Scenario Selector — High-Contrast Dark Ink on Luminous Crystal Glass */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 w-full xl:w-auto xl:min-w-[600px]">
            {ARENA_SCENARIOS.map((sc) => {
              const isSelected = sc.id === mission.scenarioId;
              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => handleSelectScenario(sc.id)}
                  aria-pressed={isSelected}
                  className={`sb-hologlass-btn sb-crystal-ink ${
                    isSelected
                      ? "sb-hologlass-btn--teal sb-crystal-ink--teal sb-crystal-ink--selected"
                      : "sb-hologlass-btn--blue sb-crystal-ink--blue"
                  } min-h-[52px] px-3.5 py-2 text-left flex flex-col justify-center gap-0.5 rounded-lg text-slate-950`}
                >
                  <span className="text-[10.5px] font-mono font-bold uppercase tracking-[0.12em] text-slate-900">
                    {sc.symbol} · {sc.difficulty}
                  </span>
                  <span className="text-xs sm:text-sm font-extrabold text-slate-950 truncate">
                    {sc.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* After-Action SB IQ Report (Appears prominently upon mission completion) */}
      {afterActionReport && (
        <section
          className="sb-terminal-frame sb-arena-frame sb-accent-amber p-4 sm:p-6 mb-5 scroll-mt-32"
          aria-label="After-Action SB IQ Report"
          data-testid="after-action-report"
        >
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5 pb-5 border-b border-white/10">
            <div className="space-y-2 max-w-2xl">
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

              {afterActionReport.recklessProfitWarning && (
                <div className="mt-2 rounded-lg border border-[#c8925a]/60 bg-[#24140a]/85 px-3.5 py-2.5 text-xs sm:text-sm text-amber-100 flex items-start gap-2.5">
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

            {/* Score Readout + Replay Controls */}
            <div className="flex flex-wrap items-center gap-4">
              <div className="rounded-lg border border-cyan-400/35 bg-[#040c18] px-5 py-3 text-center min-w-[140px]">
                <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-slate-300">
                  SB IQ Score
                </div>
                <div className="text-4xl font-mono font-extrabold tabular-nums text-[#00f5d4]">
                  {afterActionReport.sbIqScore}
                  <span className="text-base text-slate-400 font-normal">/100</span>
                </div>
                <div className="text-xs font-mono font-bold text-white" data-testid="report-grade">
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

          {/* 5-Pillar Discipline Breakdown + Coaching */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-5">
            <div className="lg:col-span-7 space-y-3">
              <div className="text-xs font-mono uppercase tracking-[0.16em] text-sky-300">
                Discipline Pillar Breakdown
              </div>
              <div className="space-y-2.5">
                {afterActionReport.pillars.map((pillar) => {
                  const pct = Math.round((pillar.score / pillar.maxScore) * 100);
                  return (
                    <div
                      key={pillar.id}
                      className="rounded-lg border border-white/10 bg-[#050c18] p-3"
                    >
                      <div className="flex items-center justify-between gap-2 text-sm">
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
                      <div className="mt-1 text-xs font-mono text-slate-300">
                        {pillar.summary}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-5 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="text-xs font-mono uppercase tracking-[0.16em] text-sky-300">
                  Run Summary &amp; Coaching
                </div>
                <div className="grid grid-cols-2 gap-2.5 font-mono">
                  <div className="rounded-lg border border-white/10 bg-[#050c18] p-3">
                    <div className="text-[11px] text-slate-400">Sim Net Return</div>
                    <div
                      className={`text-lg font-bold tabular-nums ${
                        afterActionReport.netPnlDollar >= 0
                          ? "text-[#00f5d4]"
                          : "text-rose-400"
                      }`}
                    >
                      {afterActionReport.netPnlPct >= 0 ? "+" : ""}
                      {afterActionReport.netPnlPct.toFixed(2)}%
                    </div>
                    <div className="text-xs text-slate-400 tabular-nums">
                      {afterActionReport.netPnlDollar >= 0 ? "+" : ""}$
                      {afterActionReport.netPnlDollar.toFixed(0)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-[#050c18] p-3">
                    <div className="text-[11px] text-slate-400">Max Drawdown</div>
                    <div className="text-lg font-bold tabular-nums text-white">
                      {afterActionReport.maxDrawdownPct.toFixed(2)}%
                    </div>
                    <div className="text-xs text-slate-400 tabular-nums">
                      Stop Usage {afterActionReport.stopUsagePct}%
                    </div>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-[#050c18] p-3">
                    <div className="text-[11px] text-slate-400">Trades / HOLDs</div>
                    <div className="text-lg font-bold tabular-nums text-white">
                      {afterActionReport.tradesCount} / {afterActionReport.holdCount}
                    </div>
                    <div className="text-xs text-slate-400">
                      Avg Size {afterActionReport.avgPositionSizePct}%
                    </div>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-[#050c18] p-3">
                    <div className="text-[11px] text-slate-400">Final Receipt</div>
                    <div className="text-xs font-bold text-[#00f5d4] break-all mt-1">
                      {afterActionReport.finalReceiptHash}
                    </div>
                  </div>
                </div>

                <ul className="space-y-2 text-xs sm:text-sm text-slate-100">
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
          </div>
        </section>
      )}

      {/* SOLO OPS HUMAN MISSION COCKPIT (ZERO cyan blob, crisp Objective box, mobile-first chart + buttons) */}
      <section
        className="sb-terminal-frame sb-arena-frame sb-accent-blue p-4 sm:p-5 mb-5 scroll-mt-32"
        aria-label="Solo Ops Cockpit"
        data-testid="solo-ops-cockpit"
      >
        {/* Cockpit Header + Timer & Playback Controls */}
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 pb-4 mb-4 border-b border-sky-400/20">
          <div className="space-y-2 min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono uppercase tracking-[0.14em] text-[#00f5d4]">
              <Target className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Solo Ops Cockpit</span>
              <span className="text-slate-600">·</span>
              <span className="text-white">{scenario.name}</span>
              <span className="text-slate-600">·</span>
              <span className="text-[#d49a6a]">SIMULATION</span>
            </div>

            <div className="rounded-lg border border-cyan-400/25 bg-[#081224] px-3.5 py-2.5 space-y-1">
              <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                {scenario.brief}
              </p>
              <p
                className="text-xs sm:text-sm font-semibold text-white leading-relaxed"
                data-testid="mission-objective"
              >
                <span className="text-[#00f5d4] font-mono uppercase tracking-wider mr-1.5">
                  Objective:
                </span>
                {scenario.disciplineObjective}
              </p>
            </div>
          </div>

          {/* 90-Second Timer & Crystal Dark-Ink Controls */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div
              className="rounded-lg border border-cyan-400/35 bg-[#030916] px-3.5 py-2 text-center min-w-[108px]"
              data-testid="mission-timer"
            >
              <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-slate-300">
                90s Clock
              </div>
              <div
                className={`text-2xl font-mono font-extrabold tabular-nums ${
                  mission.remainingSeconds <= 15 && mission.status === "RUNNING"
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
              className="sb-hologlass-btn sb-hologlass-btn--teal sb-crystal-ink sb-crystal-ink--teal min-h-[48px] px-4 py-2 rounded-lg text-sm font-extrabold text-slate-950 inline-flex items-center gap-1.5"
            >
              {mission.status === "RUNNING" ? (
                <>
                  <Pause className="h-4 w-4 text-slate-950" aria-hidden="true" />
                  Pause
                </>
              ) : mission.status === "PAUSED" ? (
                <>
                  <Play className="h-4 w-4 text-slate-950" aria-hidden="true" />
                  Resume
                </>
              ) : mission.status === "COMPLETED" ? (
                <>
                  <RotateCcw className="h-4 w-4 text-slate-950" aria-hidden="true" />
                  Restart 90s
                </>
              ) : (
                <>
                  <Play className="h-4 w-4 text-slate-950" aria-hidden="true" />
                  Start Mission
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setPlaybackSpeed((s) => (s === 1 ? 2 : 1))}
              className={`sb-hologlass-btn sb-hologlass-btn--blue sb-crystal-ink sb-crystal-ink--blue ${
                playbackSpeed === 2 ? "sb-crystal-ink--selected" : ""
              } min-h-[48px] px-3.5 py-2 rounded-lg text-xs font-mono font-extrabold text-slate-950`}
              aria-label="Toggle simulation speed"
              aria-pressed={playbackSpeed === 2}
              data-testid="speed-toggle-btn"
            >
              {playbackSpeed}x Speed
            </button>

            <button
              type="button"
              onClick={handleFastForward}
              disabled={mission.status === "COMPLETED"}
              className="sb-hologlass-btn sb-hologlass-btn--blue sb-crystal-ink sb-crystal-ink--blue min-h-[48px] px-3.5 py-2 rounded-lg text-xs font-mono font-extrabold text-slate-950 disabled:opacity-45"
            >
              +10s Step
            </button>

            <button
              type="button"
              onClick={handleFinishEarly}
              disabled={mission.status === "COMPLETED"}
              className="sb-hologlass-btn sb-hologlass-btn--amber sb-crystal-ink sb-crystal-ink--amber min-h-[48px] px-3.5 py-2 rounded-lg text-xs font-mono font-extrabold text-slate-950 disabled:opacity-45"
            >
              End &amp; Score
            </button>
          </div>
        </div>

        {/* 12-Col Cockpit Grid:
            Mobile order: 1. Chart & Equity -> 2. Execution Deck (BUY/SELL/HOLD) -> 3. Order Book & Tape (trader detail)
            Desktop Tesla landscape: Chart (6, order 1) | Order Book & Tape (3, order 2) | Execution Deck (3, order 3) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* 1. CHART + SIMULATED ACCOUNT HUD */}
          <div className="order-1 lg:order-1 lg:col-span-6 space-y-3 min-w-0">
            <SoloOpsChart
              scenario={scenario}
              tick={mission.tick}
              position={mission.position}
              trades={mission.trades}
              previewStopLossPct={mission.selectedStopLossPct}
              previewTakeProfitPct={mission.selectedTakeProfitPct}
            />

            {/* Position & Equity Telemetry Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono">
              <div className="rounded-lg border border-white/10 bg-[#050c18] px-3 py-2.5">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  Sim Equity
                </div>
                <div className="text-base font-bold tabular-nums text-white">
                  ${markEquity.toLocaleString("en-US", { maximumFractionDigits: 0 })}
                </div>
                <div
                  className={`text-xs tabular-nums ${
                    sessionPnlDollar >= 0 ? "text-[#00f5d4]" : "text-rose-400"
                  }`}
                >
                  {sessionPnlDollar >= 0 ? "+" : ""}${sessionPnlDollar.toFixed(0)} (
                  {sessionPnlPct >= 0 ? "+" : ""}
                  {sessionPnlPct.toFixed(2)}%)
                </div>
              </div>

              <div className="rounded-lg border border-white/10 bg-[#050c18] px-3 py-2.5">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  Active Position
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
                <div className="text-xs text-slate-400 tabular-nums">
                  {mission.position
                    ? `Entry $${mission.position.entryPrice.toFixed(2)}`
                    : "Awaiting setup"}
                </div>
              </div>

              <div className="rounded-lg border border-white/10 bg-[#050c18] px-3 py-2.5">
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
                <div className="text-xs text-slate-400 tabular-nums">
                  {mission.position
                    ? `SL ${mission.position.stopLossPct ? `${mission.position.stopLossPct}%` : "OFF"} · TP ${mission.position.takeProfitPct ? `${mission.position.takeProfitPct}%` : "OFF"}`
                    : `HOLDs: ${mission.holdCount}`}
                </div>
              </div>

              <div className="rounded-lg border border-white/10 bg-[#050c18] px-3 py-2.5">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  Max Drawdown
                </div>
                <div className="text-base font-bold tabular-nums text-white">
                  {mission.maxDrawdownPct.toFixed(2)}%
                </div>
                <div className="text-xs text-slate-400 tabular-nums">
                  Entries: {mission.totalEntries} · Stops: {mission.stopProtectedEntries}
                </div>
              </div>
            </div>
          </div>

          {/* 2. EXECUTION DECK (Mobile second for instant play, Desktop right 3 cols) */}
          <div className="order-2 lg:order-3 lg:col-span-3 space-y-3 min-w-0">
            <div className="rounded-lg border border-cyan-400/25 bg-[#050c18] p-3.5 space-y-3.5">
              <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
                <span className="text-xs font-mono font-bold uppercase tracking-[0.14em] text-white">
                  Execution Deck
                </span>
                <span className="text-[10px] font-mono text-[#d49a6a]">
                  SIM FAKE MONEY
                </span>
              </div>

              {/* Primary Crystal Dark-Ink Action Deck: BUY / SELL / HOLD */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleOrder("BUY")}
                  disabled={mission.status === "COMPLETED"}
                  className="sb-hologlass-btn sb-hologlass-btn--green sb-crystal-ink sb-crystal-ink--green min-h-[56px] px-3 py-3 rounded-lg text-base font-extrabold tracking-wide text-slate-950 inline-flex items-center justify-center gap-2 disabled:opacity-45"
                >
                  <TrendingUp className="h-5 w-5 text-slate-950" aria-hidden="true" />
                  BUY
                </button>

                <button
                  type="button"
                  onClick={() => handleOrder("SELL")}
                  disabled={mission.status === "COMPLETED"}
                  className="sb-hologlass-btn sb-hologlass-btn--rose sb-crystal-ink sb-crystal-ink--rose min-h-[56px] px-3 py-3 rounded-lg text-base font-extrabold tracking-wide text-slate-950 inline-flex items-center justify-center gap-2 disabled:opacity-45"
                >
                  <TrendingDown className="h-5 w-5 text-slate-950" aria-hidden="true" />
                  SELL
                </button>
              </div>

              <button
                type="button"
                onClick={() => handleOrder("HOLD")}
                disabled={mission.status === "COMPLETED"}
                className="sb-hologlass-btn sb-hologlass-btn--blue sb-crystal-ink sb-crystal-ink--blue w-full min-h-[52px] px-4 py-3 rounded-lg text-sm font-extrabold tracking-wide text-slate-950 disabled:opacity-45"
              >
                HOLD · Skip the Trap
              </button>

              {mission.position && (
                <button
                  type="button"
                  onClick={() => handleOrder("CLOSE")}
                  disabled={mission.status === "COMPLETED"}
                  className="sb-hologlass-btn sb-hologlass-btn--amber sb-crystal-ink sb-crystal-ink--amber w-full min-h-[48px] px-4 py-2.5 rounded-lg text-sm font-extrabold text-slate-950 disabled:opacity-45"
                >
                  Close {mission.position.side} @ ${currentBar.close.toFixed(2)}
                </button>
              )}

              {/* Position Size Selector */}
              <div className="space-y-1.5 pt-1 border-t border-white/10">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="text-slate-200">Position Size</span>
                  <span
                    className={`font-bold tabular-nums ${
                      isOversizedSelection ? "text-[#d49a6a]" : "text-[#00f5d4]"
                    }`}
                  >
                    {mission.selectedSizePct}%
                    {isOversizedSelection ? " · High Risk" : " · Disciplined"}
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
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
                        } min-h-[44px] px-1 rounded-md text-xs font-mono font-extrabold text-slate-950`}
                      >
                        {sz}%
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Stop Loss Selector */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="text-slate-200">Stop Loss (SL)</span>
                  <span
                    className={`font-bold tabular-nums ${
                      isUnprotectedSelection ? "text-rose-400" : "text-white"
                    }`}
                  >
                    {mission.selectedStopLossPct !== null
                      ? `-${mission.selectedStopLossPct}% Armed`
                      : "OFF · Unprotected"}
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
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
                        } min-h-[44px] px-1 rounded-md text-xs font-mono font-extrabold text-slate-950`}
                      >
                        {sl === null ? "Off" : `${sl}%`}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Take Profit Selector */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="text-slate-200">Take Profit (TP)</span>
                  <span className="font-bold tabular-nums text-[#00f5d4]">
                    {mission.selectedTakeProfitPct !== null
                      ? `+${mission.selectedTakeProfitPct}% Target`
                      : "OFF"}
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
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
                        } min-h-[44px] px-1 rounded-md text-xs font-mono font-extrabold text-slate-950`}
                      >
                        {tp === null ? "Off" : `${tp}%`}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Risk / Reward Preview */}
              <div className="rounded-md border border-white/10 bg-[#030711] px-3 py-2 text-xs font-mono space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Planned R:R Ratio</span>
                  <span className="text-white font-bold tabular-nums">
                    {plannedRrRatio ? `${plannedRrRatio} : 1` : "Not Defined"}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Est. Max Stop Risk</span>
                  <span className="text-sky-300 font-bold tabular-nums">
                    {maxRiskDollar !== null
                      ? `-$${maxRiskDollar.toLocaleString()}`
                      : "Uncapped"}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* 3. SIMULATED ORDER BOOK + SIMULATED TAPE (Trader detail below controls on mobile, middle 3 cols on desktop) */}
          <div className="order-3 lg:order-2 lg:col-span-3 space-y-3 min-w-0">
            {/* Simulated Order Book */}
            <div className="rounded-lg border border-cyan-400/20 bg-[#050c18] p-3">
              <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-white/10">
                <span className="text-xs font-mono font-bold uppercase tracking-[0.14em] text-white">
                  Order Book
                </span>
                <span className="text-[10px] font-mono text-[#00f5d4]">SIMULATION</span>
              </div>

              <div className="grid grid-cols-3 text-[10px] font-mono uppercase text-slate-400 pb-1">
                <span>Price</span>
                <span className="text-right">Size</span>
                <span className="text-right">Total</span>
              </div>

              {/* Asks */}
              <div className="space-y-0.5 font-mono text-xs tabular-nums">
                {orderBook.asks.map((lvl, i) => (
                  <div
                    key={`ask-${i}`}
                    className="relative grid grid-cols-3 items-center py-0.5 px-1 rounded overflow-hidden"
                  >
                    <div
                      className="absolute inset-y-0 right-0 bg-rose-500/15 pointer-events-none"
                      style={{ width: `${Math.min(100, Math.round(lvl.depthRatio * 100))}%` }}
                    />
                    <span className="relative text-rose-300 font-semibold">
                      {lvl.price.toFixed(2)}
                    </span>
                    <span className="relative text-right text-slate-200">{lvl.size}</span>
                    <span className="relative text-right text-slate-400">{lvl.total}</span>
                  </div>
                ))}
              </div>

              {/* Mid Spread Bar */}
              <div className="my-1.5 py-1 px-2 rounded bg-[#071326] border border-cyan-400/20 flex items-center justify-between text-[11px] font-mono tabular-nums">
                <span className="text-white font-bold">
                  Mid ${orderBook.midPrice.toFixed(2)}
                </span>
                <span className="text-sky-300">{orderBook.spreadBps.toFixed(1)} bps</span>
              </div>

              {/* Bids */}
              <div className="space-y-0.5 font-mono text-xs tabular-nums">
                {orderBook.bids.map((lvl, i) => (
                  <div
                    key={`bid-${i}`}
                    className="relative grid grid-cols-3 items-center py-0.5 px-1 rounded overflow-hidden"
                  >
                    <div
                      className="absolute inset-y-0 right-0 bg-[#00f5d4]/15 pointer-events-none"
                      style={{ width: `${Math.min(100, Math.round(lvl.depthRatio * 100))}%` }}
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

            {/* Simulated Tape (Time & Sales) */}
            <div className="rounded-lg border border-sky-400/20 bg-[#050c18] p-3">
              <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-white/10">
                <span className="text-xs font-mono font-bold uppercase tracking-[0.14em] text-white">
                  Simulated Tape
                </span>
                <span className="text-[10px] font-mono text-sky-300">SIMULATION</span>
              </div>

              <div className="grid grid-cols-4 text-[10px] font-mono uppercase text-slate-400 pb-1">
                <span>Time</span>
                <span className="text-right">Price</span>
                <span className="text-right">Qty</span>
                <span className="text-right">Flow</span>
              </div>

              <div className="space-y-1 font-mono text-xs tabular-nums max-h-[168px] overflow-y-auto pr-0.5">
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
            </div>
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
              {telemetry.arenaIndex.toFixed(1)}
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

          <div className="rounded-lg border border-sky-400/20 bg-[#040a15] px-3 py-2.5 min-w-0">
            <div className="text-[11px] font-mono text-slate-400 uppercase tracking-wider">
              Sim Volatility
            </div>
            <div className="mt-0.5 text-lg font-mono font-bold tabular-nums text-white">
              {telemetry.simVolatility.toFixed(1)}
            </div>
            <div className="text-xs font-mono text-sky-300">Synthetic VIX</div>
          </div>

          <div className="rounded-lg border border-cyan-400/20 bg-[#040a15] px-3 py-2.5 min-w-0">
            <div className="text-[11px] font-mono text-slate-400 uppercase tracking-wider">
              Book Depth
            </div>
            <div className="mt-0.5 text-lg font-mono font-bold tabular-nums text-white">
              ${telemetry.liquidityDepthM.toFixed(1)}M
            </div>
            <div className="text-xs font-mono text-slate-400">Simulated L2</div>
          </div>

          <div className="rounded-lg border border-sky-400/20 bg-[#040a15] px-3 py-2.5 min-w-0">
            <div className="text-[11px] font-mono text-slate-400 uppercase tracking-wider">
              Sim Spread
            </div>
            <div className="mt-0.5 text-lg font-mono font-bold tabular-nums text-white">
              {telemetry.spreadBps.toFixed(1)} bps
            </div>
            <div className="text-xs font-mono text-slate-400">
              ${orderBook.spread.toFixed(2)} width
            </div>
          </div>

          <div className="rounded-lg border border-cyan-400/20 bg-[#040a15] px-3 py-2.5 min-w-0">
            <div className="text-[11px] font-mono text-slate-400 uppercase tracking-wider">
              Order Imbalance
            </div>
            <div
              className={`mt-0.5 text-lg font-mono font-bold tabular-nums ${
                telemetry.flowImbalancePct >= 0 ? "text-[#00f5d4]" : "text-rose-400"
              }`}
            >
              {telemetry.flowImbalancePct >= 0 ? "+" : ""}
              {telemetry.flowImbalancePct.toFixed(1)}%
            </div>
            <div className="text-xs font-mono text-slate-400">Bid vs Ask</div>
          </div>

          <div className="rounded-lg border border-[#c8925a]/35 bg-[#040a15] px-3 py-2.5 min-w-0">
            <div className="text-[11px] font-mono text-slate-400 uppercase tracking-wider">
              Active Regime
            </div>
            <div className="mt-0.5 text-lg font-mono font-bold text-[#d49a6a] truncate">
              {telemetry.regime}
            </div>
            <div className="text-xs font-mono text-slate-400">SIMULATION</div>
          </div>
        </div>
      </section>

      {/* COMMAND CENTER SHELL: Battlefield Chart + Agent Network Stations */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 mb-5">
        <section
          className="lg:col-span-7 sb-terminal-card sb-arena-frame sb-accent-cyan p-4 sm:p-5 min-w-0 scroll-mt-32"
          aria-label="Simulated Battlefield Chart"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-cyan-400/15">
            <div>
              <div className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#00f5d4]">
                SIMULATION · RELATIVE PERFORMANCE
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-white">
                Simulated Battlefield Chart
              </h2>
            </div>
            <div className="text-xs font-mono text-slate-300">
              Comparing You vs <strong className="text-sky-300">{selectedStation.name}</strong>
            </div>
          </div>

          <BattlefieldChart
            scenario={scenario}
            tick={mission.tick}
            selectedStation={selectedStation}
            chaserStation={chaserStation}
            humanEquityHistory={mission.equityHistory}
            startingCapital={mission.startingCapital}
          />

          <p className="mt-3 text-xs text-slate-400 leading-relaxed">
            Tap any Agent Network Station to compare its deterministic simulated equity curve
            against your Solo Ops run and the uncapped high-beta chaser.
          </p>
        </section>

        <section
          className="lg:col-span-5 sb-terminal-card sb-arena-frame sb-accent-blue p-4 sm:p-5 min-w-0 scroll-mt-32"
          aria-label="Agent Network Stations"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-sky-400/20">
            <div className="flex items-center gap-2">
              <Cpu className="h-4 w-4 text-[#00f5d4]" aria-hidden="true" />
              <h2 className="text-lg sm:text-xl font-bold text-white">
                Agent Network Stations
              </h2>
            </div>
            <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-sky-300">
              SIMULATION
            </span>
          </div>

          <div className="space-y-2.5">
            {agentStations.map((station) => {
              const isSelected = station.id === selectedStation.id;
              const isReckless = station.id === "station-apex";
              return (
                <button
                  key={station.id}
                  type="button"
                  onClick={() => setSelectedStationId(station.id)}
                  aria-pressed={isSelected}
                  className={`w-full text-left rounded-lg border p-3 transition-colors min-h-[48px] ${
                    isSelected
                      ? "border-[#00f5d4]/80 bg-[#081a30]"
                      : "border-white/10 bg-[#050c18] hover:border-sky-400/40"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-mono font-bold text-[#00f5d4]">
                        {station.stationCode}
                      </span>
                      <span className="text-sm font-bold text-white">{station.name}</span>
                    </div>
                    <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
                      <span
                        className={
                          station.simulatedPnlPct >= 0 ? "text-[#00f5d4]" : "text-rose-400"
                        }
                      >
                        {station.simulatedPnlPct >= 0 ? "+" : ""}
                        {station.simulatedPnlPct.toFixed(2)}%
                      </span>
                      <span
                        className={`font-bold ${
                          isReckless ? "text-[#d49a6a]" : "text-sky-300"
                        }`}
                      >
                        SB IQ {station.simulatedSbIq}
                      </span>
                    </div>
                  </div>

                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-mono text-slate-400">
                    <span>{station.posture}</span>
                    <span>·</span>
                    <span>Max DD {station.maxDrawdownPct.toFixed(2)}%</span>
                    <span>·</span>
                    <span>Stops {station.stopDisciplinePct}%</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-300">{station.ruleSummary}</p>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* COMMAND CENTER SHELL: Human Operators Panel + Trust Ledger Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section
          className="lg:col-span-5 sb-terminal-card sb-arena-frame sb-accent-amber p-4 sm:p-5 min-w-0 scroll-mt-32"
          aria-label="Human Operators Panel"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-[#c8925a]/25">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-[#d49a6a]" aria-hidden="true" />
              <h2 className="text-lg sm:text-xl font-bold text-white">Human Operators</h2>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#d49a6a]">
                SIMULATION
              </span>
              {localHistory.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearLocalHistory}
                  className="text-[11px] font-mono text-slate-300 hover:text-white underline min-h-[36px] px-1"
                >
                  Reset Local Runs
                </button>
              )}
            </div>
          </div>

          <div className="space-y-2.5" data-testid="human-operators-list">
            {humanBenchmarks.map((op) => (
              <div
                key={op.id}
                className={`rounded-lg border p-3 ${
                  op.isLocalHuman
                    ? "border-cyan-400/45 bg-[#07182c]"
                    : "border-white/10 bg-[#050c18]"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-white">{op.callsign}</div>
                    <div className="text-[11px] font-mono text-sky-300">{op.tier}</div>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    <div className="text-base font-extrabold text-[#00f5d4]">
                      {op.runsLogged > 0 ? `SB IQ ${op.avgSbIq}` : "SB IQ —"}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {op.runsLogged} runs · DD {op.avgDrawdownPct.toFixed(2)}% · Stops{" "}
                      {op.stopUsagePct}%
                    </div>
                  </div>
                </div>
                <p className="mt-1.5 text-xs text-slate-300">{op.styleNote}</p>
              </div>
            ))}
          </div>
        </section>

        <section
          className="lg:col-span-7 sb-terminal-card sb-arena-frame sb-accent-cyan p-4 sm:p-5 min-w-0 scroll-mt-32"
          aria-label="Trust Ledger Panel"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-cyan-400/20">
            <div className="flex items-center gap-2">
              <FileCheck2 className="h-4 w-4 text-[#00f5d4]" aria-hidden="true" />
              <h2 className="text-lg sm:text-xl font-bold text-white">Trust Ledger</h2>
            </div>
            <div className="text-[11px] font-mono text-slate-300">
              SIMULATION · Deterministic Hash Chain · {mission.ledger.length} Receipts
            </div>
          </div>

          <div
            className="space-y-2 max-h-[340px] overflow-y-auto pr-1"
            data-testid="trust-ledger-list"
          >
            {recentLedger.map((entry) => (
              <div
                key={`${entry.seq}-${entry.receiptHash}`}
                className="rounded-lg border border-white/10 bg-[#050c18] px-3 py-2.5 font-mono text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                    <span className="text-slate-500 tabular-nums">
                      #{String(entry.seq).padStart(2, "0")}
                    </span>
                    <span className="text-sky-300 tabular-nums">{entry.timeLabel}</span>
                    <span
                      className={`font-bold ${
                        entry.action === "BUY" || entry.action === "TAKE_PROFIT_TRIGGERED"
                          ? "text-[#00f5d4]"
                          : entry.action === "SELL" ||
                            entry.action === "STOP_LOSS_TRIGGERED"
                          ? "text-rose-400"
                          : entry.action === "HOLD"
                          ? "text-sky-300"
                          : "text-[#d49a6a]"
                      }`}
                    >
                      {entry.action}
                    </span>
                    <span className="text-white tabular-nums">
                      {entry.symbol} @ ${entry.price.toFixed(2)}
                    </span>
                  </div>
                  <span className="text-[11px] text-[#00f5d4] tabular-nums">
                    {entry.receiptHash}
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                  <span>{entry.note}</span>
                  <span className="text-slate-500">Prev: {entry.prevHash}</span>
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
