import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion, useReducedMotion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  Award,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  FastForward,
  FileCheck2,
  Flame,
  HelpCircle,
  Home,
  Layers,
  LogIn,
  Menu,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Star,
  Target,
  TrendingDown,
  TrendingUp,
  Trophy,
  Users,
  X,
  Zap,
} from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { useModalStore } from "../../stores/modalStore";
import {
  AccountMenuChip,
  resolveAccountDisplayIdentity,
} from "../../components/AccountMenuChip";
import { StockBlocLogo } from "../../components/StockBlocLogo";
import { CrystalFacetsOverlay } from "../../components/ui/CrystalSlab";
import {
  ArenaDiamondHexEmblem,
  ArenaDownTrendIcon,
  ArenaGaugeEmblem,
  ArenaRocketEmblem,
  ArenaScalesEmblem,
  ArenaShieldEmblem,
  ArenaUpTrendIcon,
} from "./ArenaCrystalIcons";

function resolveRivalCrystalColor(idOrName: string, fallbackColor: string): string {
  const key = idOrName.toLowerCase();
  const hex = fallbackColor.toLowerCase();
  if (key.includes("aegis")) return "#00f5d4";
  if (key.includes("fomo")) return "#f43f5e";
  if (key.includes("diamond")) return "#38bdf8";
  if (
    key.includes("paper") ||
    hex === "#f59e0b" ||
    hex === "#fbbf24" ||
    hex === "#d97706"
  ) {
    return "#bae6fd";
  }
  return fallbackColor;
}
import {
  ARENA_MISSION_DURATION_SECONDS,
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
  type MissionState,
} from "./arenaSimulationEngine";
import {
  ARENA_ACTION_TAPE_VERSION,
  type ArenaActionTape,
  type ArenaActionTapeEvent,
  type StoredLocalArenaRecord,
} from "./arenaActionTape";
import {
  claimGuestArenaRunsApi,
  fetchArenaLeaderboard,
  fetchMyArenaProfile,
  submitVerifiedHumanRun,
  updateMyArenaHandle,
  type ArenaBoardType,
  type ArenaLeaderboardRow,
  type ArenaProfileSummary,
} from "./arenaLeaderboardApi";
import { ArenaPersistentLeaderboard } from "./ArenaPersistentLeaderboard";
import { ArenaLevelMap } from "./ArenaLevelMap";
import {
  ARENA_TOTAL_LEVELS,
  applyRunResultToLevelProgress,
  createDefaultArenaLevelProgress,
  evaluateArenaRunStars,
  getArenaLevelMetadata,
  getLevelScenarioId,
  getScenarioObjectiveSpec,
  loadGuestArenaLevelProgress,
  parseArenaScenarioId,
  sanitizeArenaLevelProgress,
  saveGuestArenaLevelProgress,
  type ArenaLevelProgressState,
} from "./arenaLevels";
import { BattlefieldChart, SoloOpsChart } from "./ArenaCharts";
import { computeArenaCoreState } from "./arenaCoreState";
import { ArenaCrystalCore, ArenaTendrilCanvas } from "./ArenaCoreTendrilViz";

const SIZE_OPTIONS = [10, 25, 50, 75, 100] as const;
const STOP_LOSS_OPTIONS: ReadonlyArray<number | null> = [null, 1, 2, 3.5, 5];
const TAKE_PROFIT_OPTIONS: ReadonlyArray<number | null> = [null, 2, 4, 6, 8];

type RiskPresetId = "SAFE" | "BALANCED" | "YOLO";

interface RiskPreset {
  id: RiskPresetId;
  label: string;
  compactSub: string;
  sizePct: number;
  stopLossPct: number | null;
  takeProfitPct: number | null;
}

const RISK_PRESETS: ReadonlyArray<RiskPreset> = [
  {
    id: "SAFE",
    label: "SAFE",
    compactSub: "25% · -2/+4",
    sizePct: 25,
    stopLossPct: 2,
    takeProfitPct: 4,
  },
  {
    id: "BALANCED",
    label: "BALANCED",
    compactSub: "50% · -3.5/+6",
    sizePct: 50,
    stopLossPct: 3.5,
    takeProfitPct: 6,
  },
  {
    id: "YOLO",
    label: "YOLO",
    compactSub: "100% · No Stop",
    sizePct: 100,
    stopLossPct: null,
    takeProfitPct: null,
  },
];

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function loadLocalHistory(): StoredLocalArenaRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(ARENA_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, 25);
  } catch {
    return [];
  }
}

function saveLocalHistory(records: StoredLocalArenaRecord[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ARENA_STORAGE_KEY, JSON.stringify(records.slice(0, 25)));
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
        border: "border-slate-300/75",
        glow: "shadow-[0_0_26px_-6px_rgba(186,230,253,0.45)]",
        text: "text-slate-100",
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

export interface ArenaAuthUserLike {
  uid: string;
  displayName?: string | null;
  email?: string | null;
  getIdToken: (forceRefresh?: boolean) => Promise<string>;
}

export interface TheArenaHubProps {
  onMissionActiveChange?: (isLive: boolean) => void;
  onOpenAuth?: () => void;
  onNavigateHome?: () => void;
  /** Optional auth hook override used strictly by automated tests */
  authUserOverride?: ArenaAuthUserLike | null;
}

export const TheArenaHub: React.FC<TheArenaHubProps> = ({
  onMissionActiveChange,
  onOpenAuth,
  onNavigateHome,
  authUserOverride,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [mission, setMission] = useState<MissionState>(() =>
    createInitialMissionState("breakout-trap")
  );
  const [playbackSpeed, setPlaybackSpeed] = useState<1 | 2>(1);
  const [selectedStationId, setSelectedStationId] =
    useState<ArenaCharacterId>("char-aegis");
  const [microBookTab, setMicroBookTab] = useState<"book" | "tape">("book");
  const [isProDesk, setIsProDesk] = useState(false);
  const [isTuneOpen, setIsTuneOpen] = useState(false);
  const [chartZoomMode, setChartZoomMode] = useState<"FOLLOW" | "FULL">("FOLLOW");
  const [isHowToPlayOpen, setIsHowToPlayOpen] = useState(false);
  const [showLevelsFromDebrief, setShowLevelsFromDebrief] = useState(false);
  const levelMapSectionRef = useRef<HTMLDivElement | null>(null);
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return false;
    }
    return window.matchMedia("(max-width: 899px)").matches;
  });
  const [isPhoneLandscape, setIsPhoneLandscape] = useState<boolean>(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return false;
    }
    return window.matchMedia("(max-height: 520px) and (min-width: 560px)").matches;
  });
  const [localHistory, setLocalHistory] = useState<StoredLocalArenaRecord[]>(() =>
    loadLocalHistory()
  );
  const [levelProgress, setLevelProgress] = useState<ArenaLevelProgressState>(() =>
    loadGuestArenaLevelProgress()
  );

  // Phase 2: Unified Firebase Auth (shared single AuthContext across site & Arena) + Persistent Leaderboard State
  const {
    user: authContextUser,
    arenaProfile: contextArenaProfile,
    arenaRank: contextArenaRank,
    arenaLevelProgress: contextArenaLevelProgress,
    syncArenaProfileSnapshot,
    signOutUser,
  } = useAuth();
  const arenaUserFromContext = useMemo<ArenaAuthUserLike | null>(() => {
    if (!authContextUser) return null;
    return {
      uid: authContextUser.uid,
      displayName: authContextUser.displayName,
      email: authContextUser.email,
      getIdToken: (forceRefresh?: boolean) => authContextUser.getIdToken(forceRefresh),
    };
  }, [authContextUser]);
  const [activeBoard, setActiveBoard] = useState<ArenaBoardType>("human");
  const [boardScenarioFilter, setBoardScenarioFilter] = useState<
    ArenaScenarioId | "all"
  >("all");
  const [leaderboardEntries, setLeaderboardEntries] = useState<
    ArenaLeaderboardRow[]
  >([]);
  const [leaderboardTotal, setLeaderboardTotal] = useState<number>(0);
  const [leaderboardLoading, setLeaderboardLoading] = useState<boolean>(false);
  const [leaderboardError, setLeaderboardError] = useState<string | null>(null);
  const [agentDailyFreeLimit, setAgentDailyFreeLimit] = useState<number>(5);
  const [myProfile, setMyProfile] = useState<ArenaProfileSummary | null>(null);
  const [myRank, setMyRank] = useState<number | null>(null);
  const [claimingGuestRuns, setClaimingGuestRuns] = useState<boolean>(false);
  const [claimFeedback, setClaimFeedback] = useState<{
    tone: "success" | "warn" | "error";
    text: string;
  } | null>(null);
  const [lastRunSyncState, setLastRunSyncState] = useState<{
    status: "idle" | "submitting" | "verified" | "error";
    runId?: string;
    rank?: number | null;
    handle?: string;
    receiptId?: string;
    verifyReceiptUrl?: string;
    error?: string;
  }>({ status: "idle" });

  // Action tape recorder refs (never mutate inside React setState updaters to remain StrictMode-safe)
  const missionRef = useRef<MissionState>(mission);
  missionRef.current = mission;
  const actionTapeEventsRef = useRef<ArenaActionTapeEvent[]>([]);
  const endReasonRef = useRef<"TIMER" | "MANUAL">("TIMER");

  const effectiveAuthUser =
    authUserOverride !== undefined ? authUserOverride : arenaUserFromContext;

  const isLiveMission =
    mission.status === "RUNNING" || mission.status === "PAUSED";

  const isMountedRef = useRef<boolean>(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const refreshPersistentLeaderboard = useCallback(
    async (
      board: ArenaBoardType = activeBoard,
      scenarioId: ArenaScenarioId | "all" = boardScenarioFilter
    ) => {
      setLeaderboardLoading(true);
      const res = await fetchArenaLeaderboard(board, scenarioId, 50);
      if (!isMountedRef.current) return;
      setLeaderboardLoading(false);
      if ("data" in res) {
        setLeaderboardEntries(res.data.entries);
        setLeaderboardTotal(res.data.totalParticipants);
        setAgentDailyFreeLimit(res.data.agentPolicy?.dailyFreeRunsPerAgent ?? 5);
        setLeaderboardError(null);
      } else if (res.status !== 0) {
        setLeaderboardError(res.error);
      }
    },
    [activeBoard, boardScenarioFilter]
  );

  useEffect(() => {
    void refreshPersistentLeaderboard(activeBoard, boardScenarioFilter);
  }, [activeBoard, boardScenarioFilter, refreshPersistentLeaderboard]);

  // Keep Arena local state synced immediately with AuthContext snapshot (avoids flicker across reloads & route switches)
  useEffect(() => {
    if (authUserOverride !== undefined) return;
    if (!authContextUser) {
      setMyProfile(null);
      setMyRank(null);
      setLastRunSyncState({ status: "idle" });
      setClaimFeedback(null);
      setLevelProgress(loadGuestArenaLevelProgress());
      setLocalHistory(loadLocalHistory());
      return;
    }
    if (contextArenaProfile) {
      setMyProfile(contextArenaProfile);
    }
    if (contextArenaRank !== null) {
      setMyRank(contextArenaRank);
    }
    if (contextArenaLevelProgress) {
      setLevelProgress(sanitizeArenaLevelProgress(contextArenaLevelProgress));
    }
  }, [
    authUserOverride,
    authContextUser,
    contextArenaProfile,
    contextArenaRank,
    contextArenaLevelProgress,
  ]);

  const refreshMyArenaProfile = useCallback(
    async (user: ArenaAuthUserLike | null) => {
      if (!user) {
        setMyProfile(null);
        setMyRank(null);
        setLastRunSyncState({ status: "idle" });
        setClaimFeedback(null);
        setLevelProgress(loadGuestArenaLevelProgress());
        setLocalHistory(loadLocalHistory());
        return;
      }
      try {
        let token = await user.getIdToken();
        let res = await fetchMyArenaProfile(token);
        if (!("data" in res) && res.status === 401) {
          token = await user.getIdToken(true);
          res = await fetchMyArenaProfile(token);
        }
        if (!isMountedRef.current) return;
        if ("data" in res) {
          setMyProfile(res.data.profile);
          setMyRank(res.data.rank);
          const serverProg =
            res.data.levelProgress ?? res.data.profile?.levelProgress;
          if (serverProg) {
            setLevelProgress(sanitizeArenaLevelProgress(serverProg));
          } else {
            setLevelProgress(createDefaultArenaLevelProgress());
          }
          if (authUserOverride === undefined) {
            syncArenaProfileSnapshot(
              res.data.profile,
              res.data.rank,
              serverProg ?? null
            );
          }
        }
      } catch {
        // Ignore silent token refresh failures when offline
      }
    },
    [authUserOverride, syncArenaProfileSnapshot]
  );

  useEffect(() => {
    void refreshMyArenaProfile(effectiveAuthUser);
  }, [effectiveAuthUser, refreshMyArenaProfile]);

  const handleOpenAuthModal = useCallback(() => {
    if (onOpenAuth) {
      onOpenAuth();
      return;
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("open-auth-modal"));
    }
  }, [onOpenAuth]);

  // Close How To Play overlay on Escape key
  useEffect(() => {
    if (!isHowToPlayOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsHowToPlayOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isHowToPlayOpen]);

  // Track mobile (<900px), phone landscape (<=520px height & >=560px width), vs big-screen Tesla/desktop (900px+) viewport
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return;
    }
    const mq = window.matchMedia("(max-width: 899px)");
    const mqLand = window.matchMedia("(max-height: 520px) and (min-width: 560px)");
    const update = () => {
      setIsMobileViewport(mq.matches);
      setIsPhoneLandscape(mqLand.matches);
    };
    update();
    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", update);
      mqLand.addEventListener("change", update);
      return () => {
        mq.removeEventListener("change", update);
        mqLand.removeEventListener("change", update);
      };
    }
    mq.addListener(update);
    mqLand.addListener(update);
    return () => {
      mq.removeListener(update);
      mqLand.removeListener(update);
    };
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
      if (typeof window !== "undefined" && window.innerWidth < 900) {
        window.scrollTo({ top: 0, left: 0, behavior: "instant" });
      }
    }
    if (!isLiveMission) {
      setIsTuneOpen(false);
    }
    prevLiveRef.current = isLiveMission;
    prevCompletedRef.current = isCompleted;
  }, [isLiveMission, mission.status]);

  // Keep mobile live round strictly zero-scroll (<=844px) by hiding page footer & outer gutter bleed only during an active mobile mission
  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    if (isLiveMission && isMobileViewport) {
      root.classList.add("arena-mobile-live");
    } else {
      root.classList.remove("arena-mobile-live");
    }
    return () => {
      root.classList.remove("arena-mobile-live");
    };
  }, [isLiveMission, isMobileViewport]);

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

  const activeLevelMeta = useMemo(
    () => getArenaLevelMetadata(mission.scenarioId),
    [mission.scenarioId]
  );

  const activeObjectiveSpec = useMemo(
    () => getScenarioObjectiveSpec(mission.scenarioId),
    [mission.scenarioId]
  );

  const activeParsedScenario = useMemo(
    () => parseArenaScenarioId(mission.scenarioId),
    [mission.scenarioId]
  );

  const activeModeBadge = useMemo(() => {
    if (!activeParsedScenario || activeParsedScenario.mode === "classic") {
      return {
        mode: "classic" as const,
        label: "CLASSIC PRACTICE",
        accentClass: "border-slate-400/50 bg-[#071525] text-slate-100",
      };
    }
    if (activeParsedScenario.mode === "placement") {
      return {
        mode: "placement" as const,
        label: "PLACEMENT TRIAL · TIER SKIP",
        accentClass: "border-[#00f5d4]/75 bg-[#05232b] text-[#5efce8]",
      };
    }
    if (activeParsedScenario.mode === "daily") {
      return {
        mode: "daily" as const,
        label: `DAILY CHALLENGE · ${activeParsedScenario.dailyDateUtc ?? "UTC"}`,
        accentClass: "border-sky-400/75 bg-[#061b30] text-sky-200",
      };
    }
    return {
      mode: "level" as const,
      label: `LEVEL · LV ${activeParsedScenario.levelNumber ?? 1} (${
        activeLevelMeta?.tierLabel ?? "Beginner"
      })`,
      accentClass: "border-[#00f5d4]/75 bg-[#05212a] text-[#00f5d4]",
    };
  }, [activeParsedScenario, activeLevelMeta]);

  const afterActionStarEval = useMemo(() => {
    if (!afterActionReport) return null;
    return evaluateArenaRunStars({
      scenarioId: afterActionReport.scenarioId,
      sbIqScore: afterActionReport.sbIqScore,
      recklessProfitWarning: afterActionReport.recklessProfitWarning,
      totalEntries: mission.totalEntries,
      holdCount: mission.holdCount,
      completedAtTick: mission.tick,
    });
  }, [afterActionReport, mission.totalEntries, mission.holdCount, mission.tick]);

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

  // Persist each completed run once with its exact Trust Ledger hash + deterministic Action Tape
  // If signed into Firebase Auth, automatically replay-verify on the server and save to the Human leaderboard.
  useEffect(() => {
    if (!afterActionReport) return;
    const activeRunId = missionRunIdRef.current;
    if (savedRunIdRef.current === activeRunId) return;
    savedRunIdRef.current = activeRunId;

    const latestLedgerHash =
      mission.ledger[mission.ledger.length - 1]?.receiptHash ??
      afterActionReport.finalReceiptHash;
    const endingEquity = computeMarkToMarketEquity(mission);
    const resolvedEndReason: "TIMER" | "MANUAL" =
      endReasonRef.current === "MANUAL"
        ? "MANUAL"
        : mission.tick === ARENA_MISSION_DURATION_SECONDS &&
          mission.remainingSeconds === 0
        ? "TIMER"
        : "MANUAL";

    const parsedScenario = parseArenaScenarioId(afterActionReport.scenarioId);
    const starEval = evaluateArenaRunStars({
      scenarioId: afterActionReport.scenarioId,
      sbIqScore: afterActionReport.sbIqScore,
      recklessProfitWarning: afterActionReport.recklessProfitWarning,
      totalEntries: mission.totalEntries,
      holdCount: mission.holdCount,
      completedAtTick: mission.tick,
    });

    const actionTape: ArenaActionTape = {
      version: ARENA_ACTION_TAPE_VERSION,
      scenarioId: afterActionReport.scenarioId,
      ...(parsedScenario?.mode !== "classic" && parsedScenario?.expectedSeed
        ? { levelSeed: parsedScenario.expectedSeed }
        : {}),
      endTick: mission.tick,
      endReason: resolvedEndReason,
      events: [...actionTapeEventsRef.current],
    };

    const clientRunId = `run-${activeRunId}-${afterActionReport.scenarioId}-${latestLedgerHash}-${Date.now()}`;

    const record: StoredLocalArenaRecord = {
      id: `run-${activeRunId}-${afterActionReport.scenarioId}-${latestLedgerHash}`,
      clientRunId,
      scenarioId: afterActionReport.scenarioId,
      scenarioName: afterActionReport.scenarioName,
      sbIqScore: afterActionReport.sbIqScore,
      grade: afterActionReport.grade,
      netPnlPct: afterActionReport.netPnlPct,
      maxDrawdownPct: afterActionReport.maxDrawdownPct,
      stopUsagePct: afterActionReport.stopUsagePct,
      finalReceiptHash: latestLedgerHash,
      endingEquity,
      actionTape,
      stars: starEval.stars,
      levelNumber: parsedScenario?.levelNumber ?? null,
      levelSeed: parsedScenario?.expectedSeed ?? undefined,
      dailyDateUtc: parsedScenario?.dailyDateUtc ?? null,
      recordedAt: new Date().toISOString(),
    };

    setLocalHistory((prev) => {
      const next = [record, ...prev].slice(0, 25);
      saveLocalHistory(next);
      return next;
    });

    if (!effectiveAuthUser) {
      if (parsedScenario && parsedScenario.mode !== "classic") {
        setLevelProgress((prev) => {
          const { progress: nextProg } = applyRunResultToLevelProgress(prev, {
            scenarioId: afterActionReport.scenarioId,
            sbIqScore: afterActionReport.sbIqScore,
            grade: afterActionReport.grade,
            recklessProfitWarning: afterActionReport.recklessProfitWarning,
            totalEntries: mission.totalEntries,
            holdCount: mission.holdCount,
            completedAtTick: mission.tick,
            verified: false,
          });
          saveGuestArenaLevelProgress(nextProg);
          return nextProg;
        });
      }
      setLastRunSyncState({ status: "idle" });
      return;
    }

    let cancelled = false;
    setLastRunSyncState({ status: "submitting" });
    void (async () => {
      try {
        let token = await effectiveAuthUser.getIdToken();
        const submitPayload = {
          actionTape,
          claimedSummary: {
            sbIqScore: afterActionReport.sbIqScore,
            grade: afterActionReport.grade,
            endingEquity,
            finalReceiptHash: latestLedgerHash,
            ...(parsedScenario?.mode !== "classic" && parsedScenario?.expectedSeed
              ? { levelSeed: parsedScenario.expectedSeed, stars: starEval.stars }
              : {}),
          },
          clientRunId,
        };
        let res = await submitVerifiedHumanRun(token, submitPayload);
        if (!("data" in res) && res.status === 401) {
          token = await effectiveAuthUser.getIdToken(true);
          res = await submitVerifiedHumanRun(token, submitPayload);
        }
        if (cancelled) return;
        if ("data" in res) {
          setMyProfile(res.data.profile);
          setMyRank(res.data.rank);
          const serverProg =
            res.data.levelProgress ?? res.data.profile?.levelProgress;
          if (serverProg) {
            setLevelProgress(sanitizeArenaLevelProgress(serverProg));
          }
          if (authUserOverride === undefined) {
            syncArenaProfileSnapshot(
              res.data.profile,
              res.data.rank,
              serverProg ?? null
            );
          }
          setLastRunSyncState({
            status: "verified",
            runId: res.data.run.runId,
            rank: res.data.rank,
            handle: res.data.run.handle,
            receiptId: res.data.receipt.receiptId,
            verifyReceiptUrl: res.data.verifyReceiptUrl,
          });
          setLocalHistory((prev) => {
            const next = prev.map((item) =>
              item.clientRunId === clientRunId
                ? {
                    ...item,
                    claimedServerRunId: res.data.run.runId,
                    verifiedReceiptId: res.data.receipt.receiptId,
                  }
                : item
            );
            saveLocalHistory(next);
            return next;
          });
          void refreshPersistentLeaderboard("human", boardScenarioFilter);
        } else {
          setLastRunSyncState({
            status: "error",
            error: res.error,
          });
        }
      } catch {
        if (!cancelled) {
          setLastRunSyncState({
            status: "error",
            error: "Could not verify run with server right now.",
          });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    afterActionReport,
    mission,
    effectiveAuthUser,
    refreshPersistentLeaderboard,
    boardScenarioFilter,
  ]);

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
      actionTapeEventsRef.current = [];
      endReasonRef.current = "TIMER";
      setLastRunSyncState({ status: "idle" });
      setRankDeltaMap({});
      setActiveFlash(null);
      setPlaybackSpeed(1);
      setShowLevelsFromDebrief(false);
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
    const current = missionRef.current;
    if (current.status === "COMPLETED") {
      startFreshScenario(current.scenarioId, true);
      return;
    }
    setMission((prev) => {
      if (prev.status === "RUNNING") {
        return { ...prev, status: "PAUSED" };
      }
      return { ...prev, status: "RUNNING" };
    });
  }, [startFreshScenario]);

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
    if (missionRef.current.status !== "COMPLETED") {
      endReasonRef.current = "MANUAL";
    }
    setMission((prev) => finalizeMission(prev, "MANUAL"));
  }, []);

  const handleOrder = useCallback((action: "BUY" | "SELL" | "HOLD" | "CLOSE") => {
    const current = missionRef.current;
    if (current.status !== "COMPLETED") {
      actionTapeEventsRef.current.push({
        tick: current.tick,
        kind: "ORDER",
        action,
      });
    }
    setMission((prev) => executeMissionOrder(prev, action));
  }, []);

  const handleReplay = useCallback(() => {
    startFreshScenario(mission.scenarioId, false);
  }, [mission.scenarioId, startFreshScenario]);

  const handleOpenLevelsFromDebrief = useCallback(() => {
    setShowLevelsFromDebrief(true);
    if (typeof window !== "undefined") {
      window.setTimeout(() => {
        const target =
          levelMapSectionRef.current ??
          (typeof document !== "undefined"
            ? (document.querySelector(
                '[data-testid="arena-level-map"]'
              ) as HTMLElement | null)
            : null);
        if (target && typeof target.scrollIntoView === "function") {
          target.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }, 0);
    }
  }, []);

  const handleNavigateHome = useCallback(() => {
    if (onNavigateHome) {
      onNavigateHome();
      return;
    }
    if (typeof window !== "undefined") {
      window.history.pushState({}, "", "/");
      window.dispatchEvent(new PopStateEvent("popstate"));
    }
  }, [onNavigateHome]);

  const handleSelectLevelMapScenario = useCallback(
    (scenarioId: ArenaScenarioId, autoStart = false) => {
      startFreshScenario(scenarioId, autoStart);
      if (
        typeof window !== "undefined" &&
        cockpitSectionRef.current &&
        typeof cockpitSectionRef.current.scrollIntoView === "function"
      ) {
        cockpitSectionRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    },
    [startFreshScenario]
  );

  const handleNextScenario = useCallback(() => {
    const parsed = parseArenaScenarioId(mission.scenarioId);
    if (parsed?.mode === "level" && parsed.levelNumber !== null) {
      const nextLvl = Math.min(ARENA_TOTAL_LEVELS, parsed.levelNumber + 1);
      if (nextLvl <= levelProgress.highestUnlockedLevel) {
        startFreshScenario(getLevelScenarioId(nextLvl), false);
        return;
      }
      startFreshScenario(getLevelScenarioId(levelProgress.highestUnlockedLevel), false);
      return;
    }
    if (parsed?.mode === "placement" || parsed?.mode === "daily") {
      startFreshScenario(getLevelScenarioId(levelProgress.highestUnlockedLevel), false);
      return;
    }
    const idx = ARENA_SCENARIOS.findIndex((s) => s.id === mission.scenarioId);
    const nextScenario = ARENA_SCENARIOS[(idx + 1) % ARENA_SCENARIOS.length];
    startFreshScenario(nextScenario.id, false);
  }, [mission.scenarioId, levelProgress.highestUnlockedLevel, startFreshScenario]);

  const handleClearLocalHistory = useCallback(() => {
    setLocalHistory([]);
    saveLocalHistory([]);
    setClaimFeedback(null);
  }, []);

  const handleSaveArenaHandle = useCallback(
    async (handle: string): Promise<{ ok: boolean; error?: string }> => {
      if (!effectiveAuthUser) {
        return { ok: false, error: "Sign in first to reserve your @handle." };
      }
      try {
        let token = await effectiveAuthUser.getIdToken();
        let res = await updateMyArenaHandle(token, handle);
        if (!("data" in res) && res.status === 401) {
          token = await effectiveAuthUser.getIdToken(true);
          res = await updateMyArenaHandle(token, handle);
        }
        if ("data" in res) {
          setMyProfile(res.data.profile);
          setMyRank(res.data.rank);
          if (authUserOverride === undefined) {
            syncArenaProfileSnapshot(res.data.profile, res.data.rank);
          }
          void refreshPersistentLeaderboard("human", boardScenarioFilter);
          return { ok: true };
        }
        return { ok: false, error: res.error };
      } catch {
        return { ok: false, error: "Could not save handle right now." };
      }
    },
    [
      effectiveAuthUser,
      authUserOverride,
      syncArenaProfileSnapshot,
      refreshPersistentLeaderboard,
      boardScenarioFilter,
    ]
  );

  const unclaimedGuestRuns = useMemo(
    () =>
      localHistory.filter(
        (rec) => Boolean(rec.actionTape) && !rec.claimedServerRunId
      ),
    [localHistory]
  );

  const handleClaimGuestRuns = useCallback(async () => {
    if (!effectiveAuthUser || unclaimedGuestRuns.length === 0) return;
    setClaimingGuestRuns(true);
    setClaimFeedback(null);
    try {
      let token = await effectiveAuthUser.getIdToken();
      const payloadRuns = unclaimedGuestRuns.map((rec, idx) => ({
        clientRunId: rec.clientRunId || rec.id || `local_${idx}`,
        actionTape: rec.actionTape!,
        claimedSummary: {
          sbIqScore: rec.sbIqScore,
          grade: rec.grade,
          ...(typeof rec.endingEquity === "number"
            ? { endingEquity: rec.endingEquity }
            : {}),
          finalReceiptHash: rec.finalReceiptHash,
          ...(typeof rec.levelSeed === "number" ? { levelSeed: rec.levelSeed } : {}),
          ...(typeof rec.stars === "number" ? { stars: rec.stars } : {}),
        },
      }));

      let res = await claimGuestArenaRunsApi(token, { runs: payloadRuns });
      if ("error" in res && res.status === 401) {
        token = await effectiveAuthUser.getIdToken(true);
        res = await claimGuestArenaRunsApi(token, { runs: payloadRuns });
      }
      if ("error" in res) {
        setClaimFeedback({ tone: "error", text: res.error });
        setClaimingGuestRuns(false);
        return;
      }

      if (res.data.profile) setMyProfile(res.data.profile);
      setMyRank(res.data.rank);
      const serverProg =
        res.data.levelProgress ?? res.data.profile?.levelProgress;
      if (serverProg) {
        setLevelProgress(sanitizeArenaLevelProgress(serverProg));
      }
      if (authUserOverride === undefined && res.data.profile) {
        syncArenaProfileSnapshot(
          res.data.profile,
          res.data.rank,
          serverProg ?? null
        );
      }

      const claimedMap = new Map(
        res.data.claimed
          .filter((c) => c.clientRunId)
          .map((c) => [c.clientRunId as string, c])
      );
      const dedupedSet = new Set(res.data.skippedDuplicates);

      setLocalHistory((prev) => {
        const next = prev.map((rec) => {
          const key = rec.clientRunId || rec.id;
          const match = key ? claimedMap.get(key) : undefined;
          if (match) {
            return {
              ...rec,
              claimedServerRunId: match.runId,
              verifiedReceiptId: match.receiptId,
            };
          }
          if (key && dedupedSet.has(key)) {
            return { ...rec, claimedServerRunId: "claimed_existing" };
          }
          return rec;
        });
        saveLocalHistory(next);
        return next;
      });

      const claimedCount = res.data.claimed.length;
      const rejectedCount = res.data.rejected.length;
      if (claimedCount > 0 && rejectedCount === 0) {
        setClaimFeedback({
          tone: "success",
          text: `Verified & claimed ${claimedCount} guest run${
            claimedCount === 1 ? "" : "s"
          } with Ed25519 receipt${claimedCount === 1 ? "" : "s"}${
            res.data.rank ? ` · Human Rank #${res.data.rank}` : ""
          }.`,
        });
      } else if (claimedCount > 0 && rejectedCount > 0) {
        setClaimFeedback({
          tone: "warn",
          text: `Claimed ${claimedCount} valid run(s); rejected ${rejectedCount} tampered/invalid run(s).`,
        });
      } else if (res.data.skippedDuplicates.length > 0) {
        setClaimFeedback({
          tone: "success",
          text: "All local guest runs were already verified on your profile.",
        });
      } else {
        setClaimFeedback({
          tone: "error",
          text:
            res.data.rejected[0]?.error ||
            "No valid guest runs could be verified.",
        });
      }

      void refreshPersistentLeaderboard("human", boardScenarioFilter);
    } catch {
      setClaimFeedback({
        tone: "error",
        text: "Failed to migrate guest runs right now.",
      });
    } finally {
      setClaimingGuestRuns(false);
    }
  }, [
    effectiveAuthUser,
    unclaimedGuestRuns,
    refreshPersistentLeaderboard,
    boardScenarioFilter,
  ]);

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
  const activePresetId: RiskPresetId | "CUSTOM" = useMemo(() => {
    const match = RISK_PRESETS.find(
      (p) =>
        p.sizePct === mission.selectedSizePct &&
        p.stopLossPct === mission.selectedStopLossPct &&
        p.takeProfitPct === mission.selectedTakeProfitPct
    );
    return match ? match.id : "CUSTOM";
  }, [
    mission.selectedSizePct,
    mission.selectedStopLossPct,
    mission.selectedTakeProfitPct,
  ]);

  const handleApplyPreset = useCallback((preset: RiskPreset) => {
    const current = missionRef.current;
    if (current.status !== "COMPLETED") {
      actionTapeEventsRef.current.push({
        tick: current.tick,
        kind: "CONFIG",
        sizePct: preset.sizePct,
        stopLossPct: preset.stopLossPct,
        takeProfitPct: preset.takeProfitPct,
      });
    }
    setMission((prev) => ({
      ...prev,
      selectedSizePct: preset.sizePct,
      selectedStopLossPct: preset.stopLossPct,
      selectedTakeProfitPct: preset.takeProfitPct,
    }));
  }, []);

  const handleSelectSize = useCallback((sz: number) => {
    const current = missionRef.current;
    if (current.status !== "COMPLETED") {
      actionTapeEventsRef.current.push({
        tick: current.tick,
        kind: "CONFIG",
        sizePct: sz,
        stopLossPct: current.selectedStopLossPct,
        takeProfitPct: current.selectedTakeProfitPct,
      });
    }
    setMission((prev) => ({ ...prev, selectedSizePct: sz }));
  }, []);

  const handleSelectStopLoss = useCallback((sl: number | null) => {
    const current = missionRef.current;
    if (current.status !== "COMPLETED") {
      actionTapeEventsRef.current.push({
        tick: current.tick,
        kind: "CONFIG",
        sizePct: current.selectedSizePct,
        stopLossPct: sl,
        takeProfitPct: current.selectedTakeProfitPct,
      });
    }
    setMission((prev) => ({ ...prev, selectedStopLossPct: sl }));
  }, []);

  const handleSelectTakeProfit = useCallback((tp: number | null) => {
    const current = missionRef.current;
    if (current.status !== "COMPLETED") {
      actionTapeEventsRef.current.push({
        tick: current.tick,
        kind: "CONFIG",
        sizePct: current.selectedSizePct,
        stopLossPct: current.selectedStopLossPct,
        takeProfitPct: tp,
      });
    }
    setMission((prev) => ({ ...prev, selectedTakeProfitPct: tp }));
  }, []);

  const showCustomRiskGrid = isTuneOpen || (isProDesk && !isMobileViewport);
  const openPositionPnlPct =
    mission.position && mission.position.notional > 0
      ? (unrealizedPnl / mission.position.notional) * 100
      : 0;
  const formattedUnrealizedDollar = `${unrealizedPnl >= 0 ? "+" : "-"}$${Math.abs(
    Math.round(unrealizedPnl)
  ).toLocaleString("en-US")}`;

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

  const isMobileLive = isLiveMission && isMobileViewport;

  const chartControlsOverlay = isMobileViewport ? (
    <div
      data-testid="arena-chart-controls-overlay"
      className="flex items-center justify-between gap-1.5"
    >
      <div className="flex items-center gap-1.5 min-w-0">
        <div
          data-testid="mission-timer"
          className={`px-1.5 py-0.5 rounded border font-mono font-extrabold tabular-nums text-[10.5px] leading-none shrink-0 ${
            isFinalTenSeconds
              ? "border-rose-400/75 bg-[#2a0714]/95 text-rose-300 arena-heartbeat"
              : "border-cyan-400/45 bg-[#04182a]/95 text-[#00f5d4]"
          }`}
        >
          {formatCountdown(mission.remainingSeconds)}
        </div>
        <span className="text-[10px] font-mono font-bold text-cyan-100/90 truncate">
          {scenario.symbol}
        </span>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={handleToggleRun}
          data-crystal-tone="cyan"
          data-testid="cockpit-start-mission-btn"
          aria-label={
            mission.status === "RUNNING"
              ? "Pause"
              : mission.status === "PAUSED"
              ? "Resume"
              : mission.status === "COMPLETED"
              ? "Restart 90s"
              : "Start Mission"
          }
          className="sb-hologlass-btn sb-hologlass-btn--teal min-h-[26px] px-2 py-0.5 rounded text-[10px] font-mono font-extrabold text-white inline-flex items-center gap-1 shrink-0 cursor-pointer"
        >
          {mission.status === "RUNNING" ? (
            <>
              <Pause className="h-2.5 w-2.5 text-white shrink-0" aria-hidden="true" />
              <span className="relative z-[2]">Pause</span>
            </>
          ) : mission.status === "PAUSED" ? (
            <>
              <Play className="h-2.5 w-2.5 text-[#5efce8] shrink-0" aria-hidden="true" />
              <span className="relative z-[2]">Resume</span>
            </>
          ) : mission.status === "COMPLETED" ? (
            <>
              <RotateCcw className="h-2.5 w-2.5 text-[#5efce8] shrink-0" aria-hidden="true" />
              <span className="relative z-[2]">Restart</span>
            </>
          ) : (
            <>
              <Play className="h-2.5 w-2.5 text-[#5efce8] shrink-0" aria-hidden="true" />
              <span className="relative z-[2]">Start</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => setPlaybackSpeed((s) => (s === 1 ? 2 : 1))}
          data-crystal-tone={playbackSpeed === 2 ? "teal" : "sapphire"}
          aria-label="Toggle simulation speed"
          aria-pressed={playbackSpeed === 2}
          data-testid="speed-toggle-btn"
          className={`sb-hologlass-btn ${
            playbackSpeed === 2
              ? "sb-hologlass-btn--teal sb-hologlass-btn--selected"
              : "sb-hologlass-btn--blue"
          } min-h-[26px] px-1.5 py-0.5 rounded text-[10px] font-mono font-extrabold text-white shrink-0 cursor-pointer`}
        >
          <span className="relative z-[2] text-white">{playbackSpeed}x</span>
        </button>

        <button
          type="button"
          onClick={handleFastForward}
          disabled={mission.status === "COMPLETED"}
          aria-label="+10s Step"
          data-crystal-tone="sapphire"
          className="sb-hologlass-btn sb-hologlass-btn--blue min-h-[26px] px-1.5 py-0.5 rounded text-[10px] font-mono font-extrabold text-white inline-flex items-center justify-center disabled:opacity-45 shrink-0 cursor-pointer"
        >
          <span className="relative z-[2] text-white">+10s</span>
        </button>

        <button
          type="button"
          onClick={handleFinishEarly}
          disabled={mission.status === "COMPLETED"}
          aria-label="End & Score"
          data-crystal-tone="diamond"
          className="sb-hologlass-btn sb-hologlass-btn--blue min-h-[26px] px-1.5 py-0.5 rounded text-[10px] font-mono font-extrabold text-white inline-flex items-center justify-center disabled:opacity-45 shrink-0 cursor-pointer"
        >
          <span className="relative z-[2] text-white">End</span>
        </button>
      </div>
    </div>
  ) : (
    /* 900px+ Big-Screen Landscape / Tesla / Desktop Spacious Chart Controls Bar (Dedicated Top Flex Slot — Clear of TP/SL) */
    <div
      data-testid="arena-chart-controls-overlay"
      className="flex items-center justify-between gap-3"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <div
          data-testid="mission-timer"
          className={`px-2.5 py-1 rounded-md border font-mono font-extrabold tabular-nums text-base leading-none shrink-0 ${
            isFinalTenSeconds
              ? "border-rose-400/75 bg-[#2a0714]/95 text-rose-300 arena-heartbeat"
              : "border-cyan-400/50 bg-[#04182a]/95 text-[#00f5d4]"
          }`}
        >
          {formatCountdown(mission.remainingSeconds)}
        </div>
        <span className="text-sm font-mono font-extrabold tracking-[0.06em] text-cyan-100 whitespace-nowrap shrink-0">
          {scenario.symbol}
        </span>
        <span className="text-base font-mono font-extrabold tabular-nums text-white whitespace-nowrap shrink-0">
          ${currentBar.close.toFixed(2)}
        </span>
        <span
          data-testid="cockpit-mode-badge"
          data-arena-mode={activeModeBadge.mode}
          className={`px-2 py-0.5 rounded border text-[11px] font-mono font-extrabold tracking-wider whitespace-nowrap shrink-0 ${activeModeBadge.accentClass}`}
        >
          {activeModeBadge.label}
        </span>
        <span className="hidden xl:inline text-xs font-mono font-bold text-slate-300 truncate">
          {scenario.name}
        </span>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => setChartZoomMode((m) => (m === "FOLLOW" ? "FULL" : "FOLLOW"))}
          data-testid="chart-zoom-toggle"
          aria-pressed={chartZoomMode === "FULL"}
          className={`sb-hologlass-btn ${
            chartZoomMode === "FOLLOW"
              ? "sb-hologlass-btn--teal sb-hologlass-btn--selected"
              : "sb-hologlass-btn--blue"
          } min-h-[38px] px-3 py-1 rounded-md text-xs font-mono font-extrabold uppercase tracking-wider text-white inline-flex items-center justify-center whitespace-nowrap cursor-pointer`}
        >
          <span className="relative z-[2] text-white">
            {chartZoomMode === "FOLLOW" ? "28s Zoom" : "Full 90s"}
          </span>
        </button>

        <button
          type="button"
          onClick={handleToggleRun}
          data-crystal-tone="cyan"
          data-testid="cockpit-start-mission-btn"
          aria-label={
            mission.status === "RUNNING"
              ? "Pause"
              : mission.status === "PAUSED"
              ? "Resume"
              : mission.status === "COMPLETED"
              ? "Restart 90s"
              : "Start Mission"
          }
          className="sb-hologlass-btn sb-hologlass-btn--teal min-h-[38px] px-4 py-1 rounded-md text-sm font-mono font-extrabold text-white inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
        >
          {mission.status === "RUNNING" ? (
            <>
              <Pause className="h-4 w-4 text-white shrink-0" aria-hidden="true" />
              <span className="relative z-[2]">Pause</span>
            </>
          ) : mission.status === "PAUSED" ? (
            <>
              <Play className="h-4 w-4 text-[#5efce8] shrink-0" aria-hidden="true" />
              <span className="relative z-[2]">Resume</span>
            </>
          ) : mission.status === "COMPLETED" ? (
            <>
              <RotateCcw className="h-4 w-4 text-[#5efce8] shrink-0" aria-hidden="true" />
              <span className="relative z-[2]">Restart</span>
            </>
          ) : (
            <>
              <Play className="h-4 w-4 text-[#5efce8] shrink-0" aria-hidden="true" />
              <span className="relative z-[2]">Start</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => setPlaybackSpeed((s) => (s === 1 ? 2 : 1))}
          data-crystal-tone={playbackSpeed === 2 ? "teal" : "sapphire"}
          aria-label="Toggle simulation speed"
          aria-pressed={playbackSpeed === 2}
          data-testid="speed-toggle-btn"
          className={`sb-hologlass-btn ${
            playbackSpeed === 2
              ? "sb-hologlass-btn--teal sb-hologlass-btn--selected"
              : "sb-hologlass-btn--blue"
          } min-h-[38px] px-3 py-1 rounded-md text-sm font-mono font-extrabold text-white shrink-0 cursor-pointer`}
        >
          <span className="relative z-[2] text-white">
            {playbackSpeed}x<span className="sr-only min-[1280px]:not-sr-only"> Speed</span>
          </span>
        </button>

        <button
          type="button"
          onClick={handleFastForward}
          disabled={mission.status === "COMPLETED"}
          aria-label="+10s Step"
          data-crystal-tone="sapphire"
          className="sb-hologlass-btn sb-hologlass-btn--blue min-h-[38px] px-3 py-1 rounded-md text-sm font-mono font-extrabold text-white inline-flex items-center justify-center disabled:opacity-45 shrink-0 cursor-pointer"
        >
          <span className="relative z-[2] text-white">+10s</span>
        </button>

        <button
          type="button"
          onClick={handleFinishEarly}
          disabled={mission.status === "COMPLETED"}
          aria-label="End & Score"
          data-crystal-tone="diamond"
          className="sb-hologlass-btn sb-hologlass-btn--blue min-h-[38px] px-3 py-1 rounded-md text-sm font-mono font-extrabold text-white inline-flex items-center justify-center disabled:opacity-45 shrink-0 cursor-pointer"
        >
          <span className="relative z-[2] text-white">End</span>
        </button>

        <button
          type="button"
          onClick={() => setIsProDesk((v) => !v)}
          aria-pressed={isProDesk}
          data-testid="pro-desk-toggle"
          className={`sb-hologlass-btn ${
            isProDesk
              ? "sb-hologlass-btn--teal sb-hologlass-btn--selected"
              : "sb-hologlass-btn--blue"
          } min-h-[38px] px-3 py-1 rounded-md text-xs font-mono font-extrabold text-white inline-flex items-center gap-1.5 shrink-0 cursor-pointer`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5 text-white shrink-0" aria-hidden="true" />
          <span className="relative z-[2]">{isProDesk ? "Pro ON" : "Pro Desk"}</span>
        </button>
      </div>
    </div>
  );

  const executionDeckNode = (
    <div
      data-testid="arena-execution-deck"
      className={`relative z-[6] flex flex-col sb-arena-deck-float ${
        isPhoneLandscape
          ? "pt-0.5 pb-0 gap-1"
          : isMobileViewport
          ? "pt-0.5 pb-0.5 gap-1"
          : "w-full max-w-[1060px] mx-auto pt-1 pb-0.5 gap-1.5"
      }`}
    >
      {/* Pro Desk Header Strip (R:R & Max Risk hidden in beginner Simple Arcade default) */}
      {isProDesk && !isMobileViewport && !isPhoneLandscape && (
        <div
          data-testid="pro-deck-metrics-header"
          className="flex items-center justify-between gap-2 pb-0.5"
        >
          <span className="text-xs font-mono font-bold uppercase tracking-[0.12em] text-white">
            Execution Deck · Pro Desk
          </span>
          <span className="text-xs font-mono text-slate-300 tabular-nums">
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
        </div>
      )}

      {/* Landscape compact CASH OUT bar above unified cockpit row so BUY/HOLD/SELL never collide with dock */}
      {isPhoneLandscape && mission.position && (
        <button
          type="button"
          onClick={() => handleOrder("CLOSE")}
          disabled={mission.status === "COMPLETED"}
          data-crystal-tone={unrealizedPnl >= 0 ? "emerald" : "crimson"}
          data-testid="cash-out-btn"
          className={`sb-hologlass-btn sb-crystal-slab sb-crystal-slab--interactive ${
            unrealizedPnl >= 0
              ? "sb-crystal-slab--emerald sb-hologlass-btn--green"
              : "sb-crystal-slab--crimson sb-hologlass-btn--red"
          } sb-arena-action-btn w-full min-h-[28px] h-[28px] px-2.5 py-0.5 text-[10.5px] font-extrabold text-white inline-flex items-center justify-between gap-2 disabled:opacity-45 cursor-pointer`}
        >
          <CrystalFacetsOverlay />
          <span className="inline-flex items-center gap-1.5 drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]">
            <Zap className="h-3 w-3 text-white shrink-0" aria-hidden="true" />
            <span className="tracking-wide">CASH OUT</span>
            <span className="text-[10px] font-mono font-bold text-slate-100">
              ({mission.position.side} {mission.position.sizePct}%)
            </span>
          </span>
          <span className="font-mono font-extrabold tabular-nums drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]">
            {formattedUnrealizedDollar} ({openPositionPnlPct >= 0 ? "+" : ""}
            {openPositionPnlPct.toFixed(1)}%)
          </span>
        </button>
      )}

      <div
        className={
          isPhoneLandscape
            ? "grid grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)] gap-2 items-center"
            : "flex flex-col gap-1 min-[900px]:gap-1.5"
        }
      >
      {/* Target-Matched Perspective-Tilted 3D Crystal Risk Cards (SAFE emerald · BALANCED sapphire · YOLO crimson · TUNE gauge) */}
      <div className={isPhoneLandscape ? "min-w-0" : "space-y-1"}>
        <div
          className={`sb-arena-risk-row grid ${
            isPhoneLandscape
              ? "sb-arena-risk-row--landscape grid-cols-[minmax(0,1fr)_minmax(0,1.06fr)_minmax(0,1.06fr)_minmax(50px,0.72fr)] gap-1.5 items-stretch"
              : isMobileViewport
              ? "grid-cols-[minmax(0,1fr)_minmax(0,1.06fr)_minmax(0,1.08fr)_minmax(58px,0.74fr)] gap-1.5 items-end px-0.5"
              : "sb-arena-risk-row--bigscreen grid-cols-4 gap-3.5 items-stretch px-1"
          }`}
          data-testid="risk-presets-bar"
        >
          {RISK_PRESETS.map((preset) => {
            const isSelected = activePresetId === preset.id;
            const isSafe = preset.id === "SAFE";
            const isBalanced = preset.id === "BALANCED";
            const isYolo = preset.id === "YOLO";
            const crystalTone = isYolo
              ? "crimson"
              : isSafe
              ? "emerald"
              : "sapphire";
            const cardVariantClass = isSafe
              ? "sb-arena-risk-card--safe sb-arena-risk-slab--left"
              : isBalanced
              ? "sb-arena-risk-card--balanced sb-arena-risk-slab--center"
              : "sb-arena-risk-card--yolo sb-arena-risk-slab--right";
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleApplyPreset(preset)}
                disabled={mission.status === "COMPLETED"}
                aria-pressed={isSelected}
                data-crystal-tone={crystalTone}
                data-testid={`preset-${preset.id.toLowerCase()}`}
                className={`relative min-w-0 sb-hologlass-btn sb-arena-risk-slab sb-arena-risk-card ${cardVariantClass} ${
                  isMobileViewport
                    ? "sb-arena-risk-card--stage"
                    : "sb-arena-risk-card--bigscreen"
                } ${
                  isSelected ? "sb-arena-risk-slab--selected" : ""
                } ${
                  isYolo
                    ? isSelected
                      ? "sb-hologlass-btn--red sb-hologlass-btn--selected"
                      : "sb-hologlass-btn--red"
                    : isSafe
                    ? isSelected
                      ? "sb-hologlass-btn--green sb-hologlass-btn--selected"
                      : "sb-hologlass-btn--green"
                    : isSelected
                    ? "sb-hologlass-btn--blue sb-hologlass-btn--selected"
                    : "sb-hologlass-btn--blue"
                } min-h-[56px] px-1.5 min-[900px]:px-3 py-1.5 min-[900px]:py-2 text-white flex flex-col items-center justify-center gap-0.5 min-[900px]:gap-1 leading-tight disabled:opacity-45 cursor-pointer`}
              >
                {/* Floating 100% crimson badge on YOLO card (matching target image) */}
                {isYolo && (
                  <span
                    aria-hidden="true"
                    className="sb-arena-yolo-badge pointer-events-none"
                  >
                    100%
                  </span>
                )}
                <span className="sb-arena-risk-icon-wrap relative z-[2] flex items-center justify-center">
                  {isSafe ? (
                    <ArenaShieldEmblem
                      className={
                        isPhoneLandscape
                          ? "w-4 h-4"
                          : isMobileViewport
                          ? "w-7 h-7"
                          : "w-9 h-9 min-[1200px]:w-10 min-[1200px]:h-10"
                      }
                    />
                  ) : isBalanced ? (
                    <ArenaScalesEmblem
                      className={
                        isPhoneLandscape
                          ? "w-4 h-4"
                          : isMobileViewport
                          ? "w-7 h-7"
                          : "w-9 h-9 min-[1200px]:w-10 min-[1200px]:h-10"
                      }
                    />
                  ) : (
                    <ArenaRocketEmblem
                      className={
                        isPhoneLandscape
                          ? "w-4 h-4"
                          : isMobileViewport
                          ? "w-7 h-7"
                          : "w-9 h-9 min-[1200px]:w-10 min-[1200px]:h-10"
                      }
                    />
                  )}
                </span>
                <span
                  className={`relative z-[2] font-extrabold uppercase tracking-[0.06em] whitespace-nowrap drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)] ${
                    isPhoneLandscape
                      ? "text-[9.5px]"
                      : isMobileViewport
                      ? "text-[10.5px] sm:text-[13px]"
                      : "text-base min-[1200px]:text-lg"
                  }`}
                >
                  {preset.label}
                </span>
                <span
                  className={`relative z-[2] font-mono font-semibold tracking-tight text-slate-100 tabular-nums whitespace-nowrap drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)] ${
                    isPhoneLandscape
                      ? "text-[8px]"
                      : isMobileViewport
                      ? "text-[8.5px] sm:text-[10px]"
                      : "text-xs min-[1200px]:text-sm"
                  }`}
                >
                  {preset.compactSub}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setIsTuneOpen((v) => !v)}
            aria-expanded={showCustomRiskGrid}
            data-crystal-tone={isTuneOpen || activePresetId === "CUSTOM" ? "cyan" : "diamond"}
            data-testid="risk-tune-btn"
            className={`relative min-w-0 sb-hologlass-btn sb-arena-risk-slab sb-arena-risk-card sb-arena-risk-card--tune sb-arena-risk-slab--tune ${
              isMobileViewport
                ? "sb-arena-risk-card--stage"
                : "sb-arena-risk-card--bigscreen"
            } ${
              isTuneOpen || activePresetId === "CUSTOM"
                ? "sb-arena-risk-slab--selected sb-hologlass-btn--teal sb-hologlass-btn--selected"
                : "sb-hologlass-btn--blue"
            } ${
              isPhoneLandscape ? "min-h-[46px] px-1 py-1" : "min-h-[56px] px-1.5 min-[900px]:px-3 py-1.5 min-[900px]:py-2"
            } text-white flex flex-col items-center justify-center gap-0.5 min-[900px]:gap-1 leading-tight cursor-pointer`}
          >
            <ArenaGaugeEmblem
              className={
                isPhoneLandscape
                  ? "w-4 h-4"
                  : isMobileViewport
                  ? "w-6 h-6"
                  : "w-9 h-9 min-[1200px]:w-10 min-[1200px]:h-10"
              }
            />
            <span
              className={`relative z-[2] inline-flex items-center gap-1 font-mono font-extrabold uppercase tracking-wider whitespace-nowrap drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)] ${
                isPhoneLandscape
                  ? "text-[9px]"
                  : isMobileViewport
                  ? "text-[9.5px] sm:text-[11px]"
                  : "text-base min-[1200px]:text-lg"
              }`}
            >
              <span>Tune</span>
              <Settings
                className={
                  isPhoneLandscape
                    ? "h-2.5 w-2.5 text-cyan-200 shrink-0"
                    : isMobileViewport
                    ? "h-3 w-3 text-cyan-200 shrink-0"
                    : "h-4 w-4 text-cyan-200 shrink-0"
                }
                aria-hidden="true"
              />
            </span>
          </button>
        </div>

        {/* YOLO / Unprotected Discipline Cap Teaching Warning (true negative crimson, never amber) */}
        {!isPhoneLandscape && (isUnprotectedSelection || isOversizedSelection) && (
          <div
            role="status"
            data-testid="yolo-discipline-warning"
            className="sb-crystal-cut sb-crystal-cut--crimson px-2.5 py-1 text-[10px] min-[900px]:text-xs font-mono text-rose-100 flex items-center gap-1.5 leading-tight"
          >
            <ShieldAlert className="h-3.5 w-3.5 text-rose-300 shrink-0" aria-hidden="true" />
            <span className="truncate">
              <strong className="text-rose-200">Discipline Cap:</strong>{" "}
              {isUnprotectedSelection
                ? isMobileViewport
                  ? "No safety net — SB IQ max 62."
                  : "No safety net — lucky wins still cap SB IQ at 62."
                : isMobileViewport
                ? "75%+ size caps SB IQ at 62."
                : "75%+ oversized bet caps SB IQ even if you get lucky."}
            </span>
          </div>
        )}
      </div>

      {/* Custom Size / Stop Loss / Take Profit Grid (revealed via Tune pill or Pro Desk mode) */}
      {showCustomRiskGrid && (
        <div
          data-testid="custom-risk-grid"
          className="grid grid-cols-1 md:grid-cols-3 gap-1.5 pt-1 border-t border-white/10"
        >
          {/* Position Size */}
          <div className="space-y-0.5">
            <div className="flex items-center justify-between text-[10.5px] font-mono leading-none">
              <span className="text-slate-200">Size</span>
              <span
                className={`font-bold tabular-nums ${
                  isOversizedSelection ? "text-rose-300" : "text-[#00f5d4]"
                }`}
              >
                {mission.selectedSizePct}%
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1">
              {SIZE_OPTIONS.map((sz) => {
                const active = mission.selectedSizePct === sz;
                const tone = active ? (sz >= 75 ? "crimson" : "teal") : "sapphire";
                return (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => handleSelectSize(sz)}
                    aria-pressed={active}
                    data-crystal-tone={tone}
                    className={`sb-hologlass-btn sb-crystal-slab sb-crystal-slab--${tone} sb-crystal-slab--interactive ${
                      active
                        ? sz >= 75
                          ? "sb-hologlass-btn--red sb-hologlass-btn--selected sb-crystal-slab--active"
                          : "sb-hologlass-btn--teal sb-hologlass-btn--selected sb-crystal-slab--active"
                        : "sb-hologlass-btn--blue"
                    } min-h-[34px] px-0.5 text-[10.5px] font-mono font-extrabold text-white inline-flex items-center justify-center cursor-pointer`}
                  >
                    <CrystalFacetsOverlay />
                    <span className="relative z-[2] text-white">{sz}%</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Stop Loss */}
          <div className="space-y-0.5">
            <div className="flex items-center justify-between text-[10.5px] font-mono leading-none">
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
                const tone = active ? (sl === null ? "crimson" : "teal") : "sapphire";
                return (
                  <button
                    key={String(sl)}
                    type="button"
                    onClick={() => handleSelectStopLoss(sl)}
                    aria-pressed={active}
                    data-crystal-tone={tone}
                    className={`sb-hologlass-btn sb-crystal-slab sb-crystal-slab--${tone} sb-crystal-slab--interactive ${
                      active
                        ? sl === null
                          ? "sb-hologlass-btn--red sb-hologlass-btn--selected sb-crystal-slab--active"
                          : "sb-hologlass-btn--teal sb-hologlass-btn--selected sb-crystal-slab--active"
                        : "sb-hologlass-btn--blue"
                    } min-h-[34px] px-0.5 text-[10.5px] font-mono font-extrabold text-white inline-flex items-center justify-center cursor-pointer`}
                  >
                    <CrystalFacetsOverlay />
                    <span className="relative z-[2] text-white">
                      {sl === null ? "Off" : `${sl}%`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Take Profit */}
          <div className="space-y-0.5">
            <div className="flex items-center justify-between text-[10.5px] font-mono leading-none">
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
                const tone = active ? "teal" : "sapphire";
                return (
                  <button
                    key={String(tp)}
                    type="button"
                    onClick={() => handleSelectTakeProfit(tp)}
                    aria-pressed={active}
                    data-crystal-tone={tone}
                    className={`sb-hologlass-btn sb-crystal-slab sb-crystal-slab--${tone} sb-crystal-slab--interactive ${
                      active
                        ? "sb-hologlass-btn--teal sb-hologlass-btn--selected sb-crystal-slab--active"
                        : "sb-hologlass-btn--blue"
                    } min-h-[34px] px-0.5 text-[10.5px] font-mono font-extrabold text-white inline-flex items-center justify-center cursor-pointer`}
                  >
                    <CrystalFacetsOverlay />
                    <span className="relative z-[2] text-white">
                      {tp === null ? "Off" : `${tp}%`}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* In-Trade CASH OUT Crystal Slab directly in the same execution deck with live simulated paper PnL */}
      {!isPhoneLandscape && mission.position && (
        <button
          type="button"
          onClick={() => handleOrder("CLOSE")}
          disabled={mission.status === "COMPLETED"}
          data-crystal-tone={unrealizedPnl >= 0 ? "emerald" : "crimson"}
          data-testid="cash-out-btn"
          className={`sb-hologlass-btn sb-crystal-slab sb-crystal-slab--interactive ${
            unrealizedPnl >= 0
              ? "sb-crystal-slab--emerald sb-hologlass-btn--green"
              : "sb-crystal-slab--crimson sb-hologlass-btn--red"
          } sb-arena-action-btn w-full min-h-[56px] px-3.5 py-2 text-xs sm:text-sm font-extrabold text-white inline-flex items-center justify-between gap-2 disabled:opacity-45 cursor-pointer`}
        >
          <CrystalFacetsOverlay />
          <span className="inline-flex items-center gap-1.5 drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]">
            <Zap className="h-4 w-4 text-white shrink-0" aria-hidden="true" />
            <span className="tracking-wide">CASH OUT</span>
            <span className="text-[11px] font-mono font-bold text-slate-100">
              ({mission.position.side} {mission.position.sizePct}%)
            </span>
          </span>
          <span className="font-mono font-extrabold tabular-nums drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]">
            {formattedUnrealizedDollar} ({openPositionPnlPct >= 0 ? "+" : ""}
            {openPositionPnlPct.toFixed(1)}%)
          </span>
        </button>
      )}

      {/* Target-Matched Curved Hologram Arc Action Deck: Sculpted Emerald BUY UP · Circular Sapphire HOLD WAIT Ring · Sculpted Crimson SELL DOWN */}
      <div
        className={`sb-arena-arc-stage ${
          isPhoneLandscape
            ? "sb-arena-arc-stage--landscape"
            : isMobileViewport
            ? "sb-arena-arc-stage--stage"
            : "sb-arena-arc-stage--bigscreen"
        }`}
        data-testid="arena-curved-arc-deck"
      >
        <svg
          viewBox="0 0 400 96"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="sb-arena-arc-svg"
        >
          <defs>
            <linearGradient id="sbArenaHorizonGlow" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.1" />
              <stop offset="22%" stopColor="#10b981" stopOpacity="0.58" />
              <stop offset="50%" stopColor="#5efce8" stopOpacity="0.95" />
              <stop offset="78%" stopColor="#f43f5e" stopOpacity="0.58" />
              <stop offset="100%" stopColor="#f43f5e" stopOpacity="0.1" />
            </linearGradient>
          </defs>
          {/* Wide soft cyan hologram horizon bloom */}
          <path
            d="M 4 44 Q 200 -8 396 44"
            fill="none"
            stroke="url(#sbArenaHorizonGlow)"
            strokeWidth="12"
            strokeOpacity="0.22"
          />
          {/* Primary curved cyan hologram arc line */}
          <path
            d="M 4 44 Q 200 -8 396 44"
            fill="none"
            stroke="url(#sbArenaHorizonGlow)"
            strokeWidth="2.4"
            strokeOpacity="0.88"
          />
          {/* Lower curved holographic tray arc */}
          <path
            d="M 18 82 Q 200 48 382 82"
            fill="none"
            stroke="#38bdf8"
            strokeWidth="1.2"
            strokeOpacity="0.30"
          />
        </svg>

        <div className="sb-arena-arc-grid">
          <button
            type="button"
            onClick={() => handleOrder("BUY")}
            disabled={mission.status === "COMPLETED"}
            data-crystal-tone="emerald"
            className={`sb-hologlass-btn sb-hologlass-btn--green sb-arena-action-btn sb-arena-arc-wing sb-arena-arc-wing--buy ${
              isMobileViewport
                ? "min-h-[76px] h-[clamp(76px,11.5dvh,96px)]"
                : "sb-arena-arc-wing--bigscreen"
            } px-2 min-[900px]:px-4 py-1.5 min-[900px]:py-2 text-white inline-flex flex-col items-center justify-center gap-0.5 min-[900px]:gap-1 leading-none disabled:opacity-45 cursor-pointer`}
          >
            {/* Internal sculpted emerald quartz crystal bevel facets + optic reticle glint */}
            <svg
              viewBox="0 0 160 112"
              preserveAspectRatio="none"
              aria-hidden="true"
              className="sb-arena-gem-facets pointer-events-none"
            >
              <polygon points="8,14 28,4 148,14 134,26 22,22" fill="#a7f3d0" fillOpacity="0.28" />
              <polygon points="8,14 22,22 28,96 14,104" fill="#34d399" fillOpacity="0.22" />
              <polygon points="148,14 134,26 128,90 144,98" fill="#047857" fillOpacity="0.36" />
              <polygon points="14,104 28,96 128,90 144,98" fill="#5efce8" fillOpacity="0.26" />
              <circle cx="132" cy="20" r="14" fill="none" stroke="#6ee7b7" strokeWidth="1.5" strokeOpacity="0.58" />
              <line x1="132" y1="2" x2="132" y2="38" stroke="#6ee7b7" strokeWidth="1.1" strokeOpacity="0.45" />
              <line x1="114" y1="20" x2="150" y2="20" stroke="#6ee7b7" strokeWidth="1.1" strokeOpacity="0.45" />
            </svg>
            <ArenaUpTrendIcon
              className={`relative z-[2] text-[#6ee7b7] drop-shadow-[0_0_8px_rgba(16,185,129,0.8)] ${
                isPhoneLandscape ? "w-4 h-3" : isMobileViewport ? "w-6 h-4" : "w-9 h-6"
              }`}
            />
            <span
              className={`relative z-[2] font-extrabold tracking-[0.06em] drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)] ${
                isPhoneLandscape
                  ? "text-sm"
                  : isMobileViewport
                  ? "text-lg"
                  : "text-3xl min-[1200px]:text-4xl"
              }`}
            >
              BUY
            </span>
            <span
              aria-hidden="true"
              className={`relative z-[2] font-mono font-extrabold uppercase tracking-[0.16em] text-emerald-100/95 ${
                isPhoneLandscape
                  ? "text-[8.5px]"
                  : isMobileViewport
                  ? "text-[10px] sm:text-xs"
                  : "text-sm min-[1200px]:text-base"
              }`}
            >
              Up
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleOrder("HOLD")}
            disabled={mission.status === "COMPLETED"}
            data-crystal-tone="sapphire"
            className={`sb-hologlass-btn sb-hologlass-btn--blue sb-arena-action-btn sb-arena-hold-ring ${
              isPhoneLandscape
                ? "sb-arena-hold-ring--landscape min-h-[48px]"
                : isMobileViewport
                ? "sb-arena-hold-ring--stage min-h-[76px]"
                : "sb-arena-hold-ring--bigscreen"
            } px-2 py-1 text-white inline-flex flex-col items-center justify-center gap-0.5 leading-none disabled:opacity-45 cursor-pointer`}
          >
            <span
              className={`relative z-[2] font-extrabold tracking-[0.07em] drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)] ${
                isPhoneLandscape
                  ? "text-xs"
                  : isMobileViewport
                  ? "text-base"
                  : "text-2xl min-[1200px]:text-3xl"
              }`}
            >
              HOLD
            </span>
            <span
              className={`relative z-[2] font-mono font-extrabold uppercase tracking-[0.16em] text-sky-200 ${
                isPhoneLandscape
                  ? "text-[8px]"
                  : isMobileViewport
                  ? "text-[9.5px] sm:text-xs"
                  : "text-sm min-[1200px]:text-base"
              }`}
            >
              Wait
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleOrder("SELL")}
            disabled={mission.status === "COMPLETED"}
            data-crystal-tone="crimson"
            className={`sb-hologlass-btn sb-hologlass-btn--red sb-arena-action-btn sb-arena-arc-wing sb-arena-arc-wing--sell ${
              isPhoneLandscape
                ? "min-h-[48px] h-[50px]"
                : isMobileViewport
                ? "min-h-[70px] h-[clamp(70px,10.2dvh,90px)]"
                : "sb-arena-arc-wing--bigscreen"
            } px-2 min-[900px]:px-4 py-1 min-[900px]:py-2 text-white inline-flex flex-col items-center justify-center gap-0.5 min-[900px]:gap-1 leading-none disabled:opacity-45 cursor-pointer`}
          >
            {/* Internal sculpted crimson ruby crystal bevel facets */}
            <svg
              viewBox="0 0 160 112"
              preserveAspectRatio="none"
              aria-hidden="true"
              className="sb-arena-gem-facets pointer-events-none"
            >
              <polygon points="12,14 132,4 152,14 138,22 26,26" fill="#fecdd3" fillOpacity="0.28" />
              <polygon points="152,14 138,22 132,96 146,104" fill="#fb7185" fillOpacity="0.24" />
              <polygon points="12,14 26,26 32,90 16,98" fill="#9f1239" fillOpacity="0.38" />
              <polygon points="16,98 32,90 132,96 146,104" fill="#fda4af" fillOpacity="0.26" />
            </svg>
            <ArenaDownTrendIcon
              className={`relative z-[2] text-[#fda4af] drop-shadow-[0_0_8px_rgba(244,63,94,0.8)] ${
                isPhoneLandscape ? "w-4 h-3" : isMobileViewport ? "w-6 h-4" : "w-9 h-6"
              }`}
            />
            <span
              className={`relative z-[2] font-extrabold tracking-[0.06em] drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)] ${
                isPhoneLandscape
                  ? "text-sm"
                  : isMobileViewport
                  ? "text-lg"
                  : "text-3xl min-[1200px]:text-4xl"
              }`}
            >
              SELL
            </span>
            <span
              aria-hidden="true"
              className={`relative z-[2] font-mono font-extrabold uppercase tracking-[0.16em] text-rose-100/95 ${
                isPhoneLandscape
                  ? "text-[8.5px]"
                  : isMobileViewport
                  ? "text-[10px] sm:text-xs"
                  : "text-sm min-[1200px]:text-base"
              }`}
            >
              Down
            </span>
          </button>
        </div>
      </div>
      </div>
    </div>
  );

  // HOW TO PLAY Plain-Words Overlay Modal
  const howToPlayModalNode =
    isHowToPlayOpen && typeof document !== "undefined"
      ? createPortal(
          <div
            className="fixed inset-0 z-[90] flex items-center justify-center bg-[#020a18]/62 backdrop-blur-md p-3 sm:p-5"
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
                  className="sb-crystal-cut sb-crystal-cut--crimson p-3.5 space-y-1.5"
                  data-testid="howto-stop-loss"
                >
                  <div className="flex items-center gap-2 text-xs font-mono font-extrabold uppercase tracking-[0.12em] text-rose-300">
                    <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Stop Loss (Your Safety Net)</span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-100 leading-relaxed">
                    An automatic exit price that closes a losing trade early so one bad candle never blows up your account.
                  </p>
                  <p className="text-xs text-slate-200 bg-[#071c32]/42 rounded-md px-2.5 py-2 border border-white/10">
                    <strong className="text-white">Example:</strong> You BUY at $240 with a 2% Stop Loss ($235.20) on a $25,000 bet. If price crashes to $215, you exit at $235.20 for a small -$500 loss instead of getting wiped out like FOMO.
                  </p>
                </div>

                {/* Take Profit */}
                <div
                  className="sb-crystal-cut sb-crystal-cut--emerald p-3.5 space-y-1.5"
                  data-testid="howto-take-profit"
                >
                  <div className="flex items-center gap-2 text-xs font-mono font-extrabold uppercase tracking-[0.12em] text-emerald-300">
                    <Zap className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Take Profit (Lock The Win)</span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-100 leading-relaxed">
                    An automatic target price that sells your winner when price reaches your goal, before a reversal takes your gain back.
                  </p>
                  <p className="text-xs text-slate-200 bg-[#071c32]/42 rounded-md px-2.5 py-2 border border-white/10">
                    <strong className="text-white">Example:</strong> You BUY at $240 with a 4% Take Profit ($249.60) on a $25,000 bet. The moment price touches $249.60, the Arena banks +$1,000 fake profit automatically.
                  </p>
                </div>

                {/* SB IQ */}
                <div
                  className="sb-crystal-cut sb-crystal-cut--cyan p-3.5 space-y-1.5"
                  data-testid="howto-sb-iq"
                >
                  <div className="flex items-center gap-2 text-xs font-mono font-extrabold uppercase tracking-[0.12em] text-[#00f5d4]">
                    <Award className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>SB IQ (0–100 Discipline Score)</span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-100 leading-relaxed">
                    Grades how safely and patiently you play — using small size, armed stops, smart HOLDs, and good reward-to-risk beats lucky gambling.
                  </p>
                  <p className="text-xs text-slate-200 bg-[#071c32]/42 rounded-md px-2.5 py-2 border border-white/10">
                    <strong className="text-white">Example:</strong> Going 100% all-in with Stop Loss OFF caps SB IQ at 62 even if you get lucky. Using 25% size, a 2% Stop Loss, and HOLD during a trap earns Grade S (88–100).
                  </p>
                </div>
              </div>

              <div className="sb-crystal-cut sb-crystal-cut--diamond px-3 py-2.5 text-xs text-slate-200 flex flex-wrap items-center justify-between gap-2">
                <span>
                  <strong className="text-white">Your 4 Rivals:</strong>{" "}
                  <span className="text-[#DCEBFF] font-semibold">FOMO</span> chases ·{" "}
                  <span className="text-cyan-200">Paper Hands</span> panics ·{" "}
                  <span className="text-sky-300">Diamond Hands</span> never stops ·{" "}
                  <span className="text-[#00f5d4]">Aegis</span> waits &amp; sizes small.
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[11px] font-mono text-slate-400">
                  SIMULATION · Fake $100,000 · No real trading or accounts
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setIsHowToPlayOpen(false);
                      window.dispatchEvent(new CustomEvent("open-crystal-menu"));
                    }}
                    data-testid="howto-open-site-menu-btn"
                    className="sb-hologlass-btn sb-hologlass-btn--blue min-h-[44px] px-3 py-2 rounded-lg text-xs font-mono font-extrabold text-white inline-flex items-center justify-center cursor-pointer"
                  >
                    <span className="relative z-[2] text-white">Site Menu</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsHowToPlayOpen(false)}
                    className="sb-hologlass-btn sb-hologlass-btn--teal min-h-[44px] px-4 py-2 rounded-lg text-xs sm:text-sm font-extrabold text-white inline-flex items-center justify-center cursor-pointer"
                  >
                    <span className="relative z-[2] text-white">Got It — Play</span>
                  </button>
                </div>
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
      className={`w-full max-w-[1500px] mx-auto px-2 sm:px-4 min-[900px]:px-5 ${
        isMobileLive
          ? "pt-1 pb-0"
          : "pt-1 sm:pt-2 pb-[calc(var(--sb-x-dock-clear)+48px)] min-[900px]:pb-32"
      } text-white overflow-x-hidden relative z-[10]`}
      data-testid="the-arena-root"
      data-live-mission={isLiveMission ? "true" : "false"}
      data-arcade-mode={isProDesk ? "pro" : "simple"}
    >
      {isMobileLive && (
        <style>{`
          html.arena-mobile-live footer { display: none !important; }
          html.arena-mobile-live .sb-fold-main { padding-bottom: 0 !important; min-height: 0 !important; }
          html.arena-mobile-live, html.arena-mobile-live body { background: #041120 !important; }
        `}</style>
      )}
      {howToPlayModalNode}

      {/* BRIGHT TRANSPARENT OPTICAL LASER TENDRILS (CYAN · TEAL · EMERALD · SAPPHIRE ONLY)
          Sweeping behind Arena chart, lesson strip, risk controls, and BUY/HOLD/SELL on portrait, landscape, and Tesla.
          Static luminous beams preserved under prefers-reduced-motion: reduce. */}
      <div
        data-testid="arena-bg-laser-tendrils"
        data-reduced-motion={prefersReducedMotion ? "true" : "false"}
        aria-hidden="true"
        className="sb-arena-bg-tendrils fixed inset-0 pointer-events-none z-[0] overflow-hidden"
      >
        <svg
          viewBox="0 0 1440 900"
          preserveAspectRatio="xMidYMid slice"
          className="w-full h-full block"
        >
          <defs>
            <linearGradient id="sbArenaTendrilCyanEmerald" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#0284c7" stopOpacity="0.10" />
              <stop offset="22%" stopColor="#00f5d4" stopOpacity="0.92" />
              <stop offset="56%" stopColor="#10b981" stopOpacity="0.88" />
              <stop offset="84%" stopColor="#38bdf8" stopOpacity="0.80" />
              <stop offset="100%" stopColor="#0284c7" stopOpacity="0.08" />
            </linearGradient>
            <linearGradient id="sbArenaTendrilSapphireTeal" x1="100%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.10" />
              <stop offset="24%" stopColor="#38bdf8" stopOpacity="0.88" />
              <stop offset="54%" stopColor="#14b8a6" stopOpacity="0.92" />
              <stop offset="82%" stopColor="#00f5d4" stopOpacity="0.84" />
              <stop offset="100%" stopColor="#047857" stopOpacity="0.08" />
            </linearGradient>
            <linearGradient id="sbArenaTendrilEmeraldArc" x1="0%" y1="50%" x2="100%" y2="50%">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.06" />
              <stop offset="22%" stopColor="#34d399" stopOpacity="0.82" />
              <stop offset="50%" stopColor="#67e8f9" stopOpacity="0.95" />
              <stop offset="78%" stopColor="#2dd4bf" stopOpacity="0.82" />
              <stop offset="100%" stopColor="#0284c7" stopOpacity="0.06" />
            </linearGradient>
            <radialGradient id="sbArenaCausticChart" cx="50%" cy="38%" r="52%">
              <stop offset="0%" stopColor="#00f5d4" stopOpacity="0.22" />
              <stop offset="42%" stopColor="#14b8a6" stopOpacity="0.12" />
              <stop offset="78%" stopColor="#0284c7" stopOpacity="0.05" />
              <stop offset="100%" stopColor="#020a18" stopOpacity="0" />
            </radialGradient>
            <radialGradient id="sbArenaCausticDeck" cx="50%" cy="76%" r="50%">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.22" />
              <stop offset="46%" stopColor="#10b981" stopOpacity="0.11" />
              <stop offset="100%" stopColor="#020a18" stopOpacity="0" />
            </radialGradient>
            <filter id="sbArenaTendrilSoftBlur" x="-15%" y="-15%" width="130%" height="130%">
              <feGaussianBlur stdDeviation="8" />
            </filter>
            <filter id="sbArenaTendrilMedBlur" x="-15%" y="-15%" width="130%" height="130%">
              <feGaussianBlur stdDeviation="3.2" />
            </filter>
          </defs>

          {/* Ambient sapphire-teal-emerald caustic glows behind chart & execution deck */}
          <rect x="0" y="0" width="1440" height="900" fill="url(#sbArenaCausticChart)" />
          <rect x="0" y="0" width="1440" height="900" fill="url(#sbArenaCausticDeck)" />

          {/* Tendril 1: Sweeping Upper-Left -> Chart Center -> Lower-Right Cyan/Emerald Laser Ribbon */}
          <g className="sb-arena-tendril-beam sb-arena-tendril-beam--a">
            <path
              d="M -120 110 C 260 220, 520 265, 760 390 C 1010 520, 1210 615, 1560 760"
              fill="none"
              stroke="url(#sbArenaTendrilCyanEmerald)"
              strokeWidth="34"
              strokeOpacity="0.22"
              strokeLinecap="round"
              filter="url(#sbArenaTendrilSoftBlur)"
            />
            <path
              d="M -120 110 C 260 220, 520 265, 760 390 C 1010 520, 1210 615, 1560 760"
              fill="none"
              stroke="url(#sbArenaTendrilCyanEmerald)"
              strokeWidth="12"
              strokeOpacity="0.38"
              strokeLinecap="round"
              filter="url(#sbArenaTendrilMedBlur)"
            />
            <path
              d="M -120 110 C 260 220, 520 265, 760 390 C 1010 520, 1210 615, 1560 760"
              fill="none"
              stroke="url(#sbArenaTendrilCyanEmerald)"
              strokeWidth="3.2"
              strokeOpacity="0.88"
              strokeLinecap="round"
            />
            <path
              d="M -120 110 C 260 220, 520 265, 760 390 C 1010 520, 1210 615, 1560 760"
              fill="none"
              stroke="#e0faff"
              strokeWidth="1.05"
              strokeOpacity="0.62"
              strokeLinecap="round"
            />
          </g>

          {/* Tendril 2: Counter-Sweeping Upper-Right -> Chart & Lesson Strip -> Lower-Left Sapphire/Teal Laser Ribbon */}
          <g className="sb-arena-tendril-beam sb-arena-tendril-beam--b">
            <path
              d="M 1560 130 C 1180 260, 920 310, 690 465 C 460 620, 220 690, -120 825"
              fill="none"
              stroke="url(#sbArenaTendrilSapphireTeal)"
              strokeWidth="32"
              strokeOpacity="0.22"
              strokeLinecap="round"
              filter="url(#sbArenaTendrilSoftBlur)"
            />
            <path
              d="M 1560 130 C 1180 260, 920 310, 690 465 C 460 620, 220 690, -120 825"
              fill="none"
              stroke="url(#sbArenaTendrilSapphireTeal)"
              strokeWidth="11"
              strokeOpacity="0.38"
              strokeLinecap="round"
              filter="url(#sbArenaTendrilMedBlur)"
            />
            <path
              d="M 1560 130 C 1180 260, 920 310, 690 465 C 460 620, 220 690, -120 825"
              fill="none"
              stroke="url(#sbArenaTendrilSapphireTeal)"
              strokeWidth="3"
              strokeOpacity="0.86"
              strokeLinecap="round"
            />
            <path
              d="M 1560 130 C 1180 260, 920 310, 690 465 C 460 620, 220 690, -120 825"
              fill="none"
              stroke="#e0faff"
              strokeWidth="1"
              strokeOpacity="0.56"
              strokeLinecap="round"
            />
          </g>

          {/* Tendril 3: Luminous Horizontal Emerald-Cyan Wave crossing behind Lesson Strip & Risk Cards */}
          <g className="sb-arena-tendril-beam sb-arena-tendril-beam--c">
            <path
              d="M -100 565 C 240 485, 510 625, 755 548 C 1015 470, 1230 595, 1540 520"
              fill="none"
              stroke="url(#sbArenaTendrilEmeraldArc)"
              strokeWidth="28"
              strokeOpacity="0.20"
              strokeLinecap="round"
              filter="url(#sbArenaTendrilSoftBlur)"
            />
            <path
              d="M -100 565 C 240 485, 510 625, 755 548 C 1015 470, 1230 595, 1540 520"
              fill="none"
              stroke="url(#sbArenaTendrilEmeraldArc)"
              strokeWidth="9.5"
              strokeOpacity="0.34"
              strokeLinecap="round"
              filter="url(#sbArenaTendrilMedBlur)"
            />
            <path
              d="M -100 565 C 240 485, 510 625, 755 548 C 1015 470, 1230 595, 1540 520"
              fill="none"
              stroke="url(#sbArenaTendrilEmeraldArc)"
              strokeWidth="2.6"
              strokeOpacity="0.82"
              strokeLinecap="round"
            />
            <path
              d="M -100 565 C 240 485, 510 625, 755 548 C 1015 470, 1230 595, 1540 520"
              fill="none"
              stroke="#e0faff"
              strokeWidth="0.9"
              strokeOpacity="0.54"
              strokeLinecap="round"
            />
          </g>

          {/* Tendril 4: Lower Energy Tendril crossing behind BUY / HOLD / SELL crystal controls */}
          <g className="sb-arena-tendril-beam sb-arena-tendril-beam--a">
            <path
              d="M -90 745 C 290 660, 560 795, 760 712 C 990 620, 1210 770, 1530 695"
              fill="none"
              stroke="url(#sbArenaTendrilSapphireTeal)"
              strokeWidth="24"
              strokeOpacity="0.18"
              strokeLinecap="round"
              filter="url(#sbArenaTendrilSoftBlur)"
            />
            <path
              d="M -90 745 C 290 660, 560 795, 760 712 C 990 620, 1210 770, 1530 695"
              fill="none"
              stroke="url(#sbArenaTendrilSapphireTeal)"
              strokeWidth="8.5"
              strokeOpacity="0.34"
              strokeLinecap="round"
              filter="url(#sbArenaTendrilMedBlur)"
            />
            <path
              d="M -90 745 C 290 660, 560 795, 760 712 C 990 620, 1210 770, 1530 695"
              fill="none"
              stroke="url(#sbArenaTendrilSapphireTeal)"
              strokeWidth="2.4"
              strokeOpacity="0.80"
              strokeLinecap="round"
            />
          </g>

          {/* Tendril 5: Fine Secondary Emerald-Cyan Upper Filament crossing behind top of chart */}
          <path
            d="M -80 270 C 310 175, 620 295, 930 205 C 1180 135, 1340 235, 1520 195"
            fill="none"
            stroke="url(#sbArenaTendrilEmeraldArc)"
            strokeWidth="7"
            strokeOpacity="0.26"
            strokeLinecap="round"
            filter="url(#sbArenaTendrilMedBlur)"
          />
          <path
            d="M -80 270 C 310 175, 620 295, 930 205 C 1180 135, 1340 235, 1520 195"
            fill="none"
            stroke="url(#sbArenaTendrilEmeraldArc)"
            strokeWidth="1.9"
            strokeOpacity="0.70"
            strokeLinecap="round"
          />

          {/* Subtle refractive caustic nodes where tendrils intersect */}
          <circle cx="725" cy="430" r="5" fill="#67e8f9" fillOpacity="0.48" />
          <circle cx="725" cy="430" r="20" fill="#00f5d4" fillOpacity="0.14" filter="url(#sbArenaTendrilSoftBlur)" />
          <circle cx="485" cy="560" r="4" fill="#34d399" fillOpacity="0.44" />
          <circle cx="965" cy="542" r="4.5" fill="#38bdf8" fillOpacity="0.46" />
        </svg>
      </div>

      {/* SYSTEM-WIDE 56px SINGLE-ROW ARENA HEADER: Stock Bloc Logo Emblem+Wordmark Left · Center Crystal Rank Capsule (Diamond + Full LOCAL RANK + Equity % + Trophy) · Right Sign In / Account Chip + Search & Menu Hex Gems */}
      <header
        data-testid="arena-header-rank-slab"
        className={`relative z-[2] shrink-0 mb-1 flex items-center justify-between ${
          isPhoneLandscape
            ? "h-[38px] gap-1.5"
            : "h-[56px] min-[900px]:h-[60px] gap-1 sm:gap-1.5 min-[900px]:gap-3"
        }`}
      >
        {/* Left: Tappable Stock Bloc Logo Emblem + Wordmark -> Home */}
        <a
          href="/"
          data-testid="arena-header-home-logo"
          aria-label="Stock Bloc Home"
          title="Stock Bloc Home"
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
            e.preventDefault();
            if (onNavigateHome) {
              onNavigateHome();
            } else if (typeof window !== "undefined") {
              window.location.href = "/";
            }
          }}
          className="sb-arena-home-logo shrink-0 h-[44px] sm:h-[46px] min-[900px]:h-[50px] pl-1 pr-1.5 sm:pl-2 sm:pr-2.5 min-[900px]:px-3.5 flex items-center gap-1 sm:gap-1.5 min-[900px]:gap-2.5 group cursor-pointer"
        >
          <StockBlocLogo
            size="sm"
            showText={false}
            className="w-6 h-6 sm:w-8 sm:h-8 min-[900px]:w-9 min-[900px]:h-9 shrink-0 group-hover:scale-105 transition-transform drop-shadow-[0_0_10px_rgba(0,245,212,0.58)]"
          />
          <span className="sm:hidden font-display text-[8.5px] min-[430px]:text-[9.5px] font-black tracking-[0.05em] sb-glow-sapphire uppercase leading-[1.04] flex flex-col">
            <span>STOCK</span>
            <span>
              BLOC<span className="text-[#38bdf8]">.</span>
            </span>
          </span>
          <span className="hidden sm:inline font-display text-xs md:text-sm min-[900px]:text-base font-black tracking-[0.12em] sb-glow-sapphire uppercase whitespace-nowrap leading-none">
            STOCK BLOC<span className="text-[#38bdf8]">.</span>
          </span>
        </a>

        {/* Center: Crystal Rank Capsule with 3D Faceted Diamond Hex, Full Unclipped Rank Name, Equity %, and Trophy Inside */}
        <div className="sb-arena-rank-slab flex-1 min-w-0 h-[44px] sm:h-[46px] min-[900px]:h-[50px] pl-1 pr-1 sm:pr-1.5 min-[900px]:px-2.5 py-0.5 flex items-center justify-between gap-1 min-[900px]:gap-2">
          <div className="flex items-center gap-1 sm:gap-1.5 min-[900px]:gap-2.5 flex-1 min-w-0">
            <div className="shrink-0 drop-shadow-[0_0_10px_rgba(56,189,248,0.55)]" aria-hidden="true">
              <ArenaDiamondHexEmblem className="w-[18px] h-[18px] min-[430px]:w-7 min-[430px]:h-7 sm:w-9 sm:h-9 min-[900px]:w-10 min-[900px]:h-10" />
            </div>
            <div className="min-w-0 flex-1 leading-tight">
              <div className="flex items-center gap-1">
                <span
                  data-testid="arena-rank-name"
                  className="text-[8.5px] min-[430px]:text-[10.5px] sm:text-xs min-[900px]:text-sm font-mono font-extrabold uppercase tracking-[0.01em] sm:tracking-[0.06em] text-white whitespace-nowrap"
                >
                  {myRank ? (
                    <>Global #{myRank}</>
                  ) : effectiveAuthUser ? (
                    <>
                      Verified<span className="hidden sm:inline"> · Unranked</span>
                    </>
                  ) : (
                    <>
                      Local Rank<span className="hidden sm:inline"> · Waiting</span>
                    </>
                  )}
                </span>
              </div>
              <div className="flex items-center gap-0.5 min-[430px]:gap-1 min-[900px]:gap-1.5 text-[8px] min-[410px]:text-[8.5px] min-[430px]:text-[10.5px] sm:text-xs min-[900px]:text-sm font-mono tracking-tight min-[430px]:tracking-normal tabular-nums whitespace-nowrap">
                <span className="font-extrabold text-white">
                  ${markEquity.toLocaleString("en-US", { maximumFractionDigits: 0 })}
                </span>
                <span
                  data-testid="arena-header-equity-pct"
                  className={`font-extrabold ${
                    sessionPnlPct >= 0 ? "text-[#00f5d4]" : "text-rose-400"
                  }`}
                >
                  ({sessionPnlPct >= 0 ? "+" : ""}
                  {sessionPnlPct.toFixed(1)}%)
                </span>
                <span className="hidden md:inline text-slate-500">·</span>
                <span className="hidden md:inline text-[10.5px] min-[900px]:text-sm text-cyan-200/90 whitespace-nowrap">
                  SB IQ <strong className="text-[#00f5d4]">{humanSbIq}</strong>
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              const el = document.querySelector(
                '[data-testid="arena-persistent-leaderboard"]'
              );
              el?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
            data-testid="arena-hex-trophy"
            aria-label="Jump to Arena Leaderboard"
            title="Leaderboard"
            className="sb-arena-trophy-orb shrink-0 cursor-pointer"
          >
            <Trophy className="h-3.5 w-3.5 sm:h-4 sm:w-4 min-[900px]:h-5 min-[900px]:w-5 text-[#5efce8]" aria-hidden="true" />
          </button>
        </div>

        {/* Right Controls: Compact Sign In (signed out) OR Verified AccountMenuChip (signed in) + Search & Menu Hex Crystal Gems */}
        <div className="flex items-center gap-1 sm:gap-1.5 min-[900px]:gap-2 shrink-0">
          {effectiveAuthUser ? (
            <AccountMenuChip
              onOpenAuth={handleOpenAuthModal}
              variant="header"
              testIdPrefix="arena-header-account"
              overrideSignedIn={Boolean(effectiveAuthUser)}
              overrideHandle={myProfile?.handle ?? null}
              overrideEmail={effectiveAuthUser?.email ?? null}
              overrideDisplayName={effectiveAuthUser?.displayName ?? null}
              overrideSbIq={
                myProfile && myProfile.verifiedRunsCount > 0
                  ? myProfile.bestSbIq
                  : null
              }
              overrideRank={myRank}
              overrideOnSignOut={async () => {
                if (authUserOverride === undefined) {
                  await signOutUser();
                }
                setMyProfile(null);
                setMyRank(null);
                setLevelProgress(loadGuestArenaLevelProgress());
                setLocalHistory(loadLocalHistory());
              }}
            />
          ) : (
            <button
              type="button"
              onClick={handleOpenAuthModal}
              data-testid="arena-header-signin-btn"
              data-crystal-tone="cyan"
              className="sb-hologlass-btn sb-hologlass-btn--teal min-h-[34px] sm:min-h-[38px] min-[900px]:min-h-[44px] px-1.5 sm:px-2.5 min-[900px]:px-4 py-0.5 rounded-lg text-[9.5px] min-[430px]:text-[10.5px] sm:text-xs min-[900px]:text-sm font-mono font-extrabold text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogIn className="hidden sm:inline h-3 w-3 min-[900px]:h-4 min-[900px]:w-4 text-[#5efce8] shrink-0" aria-hidden="true" />
              <span className="relative z-[2] text-white">Sign In</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => useModalStore.getState().setIsSearchOpen(true)}
            data-testid="arena-hex-search"
            aria-label="Search symbols and scenarios"
            title="Search"
            className="sb-arena-hex-gem cursor-pointer"
          >
            <Search className="h-3.5 w-3.5 sm:h-4 sm:w-4 min-[900px]:h-5 min-[900px]:w-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setIsHowToPlayOpen(true)}
            data-testid="arena-hex-menu"
            aria-label="Open Arena Rules and How To Play"
            title="Arena Rules"
            className="sb-arena-hex-gem sb-arena-hex-gem--sapphire cursor-pointer"
          >
            <Menu className="h-3.5 w-3.5 sm:h-4 sm:w-4 min-[900px]:h-5 min-[900px]:w-5" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* TARGET-MATCHED 28px RAZOR-CLEAN SIMULATION PAPER MONEY STRIP (Plain AI bot explanation, zero clipped quotes; tucked out of height budget on 390px landscape where chart legend already carries it) */}
      <div
        role="status"
        data-testid="arena-sim-strip"
        className={`relative z-[2] sb-arena-sim-ribbon shrink-0 mb-1 px-1.5 sm:px-3 min-[900px]:px-4 py-0.5 flex-wrap items-center justify-center gap-x-1 gap-y-0 min-[430px]:gap-x-1.5 min-[900px]:gap-x-2 text-[8px] min-[420px]:text-[9.5px] sm:text-[11px] min-[900px]:text-[12.5px] font-mono tracking-normal sm:tracking-[0.03em] leading-tight text-center ${
          isPhoneLandscape ? "hidden" : "min-h-[24px] h-auto min-[900px]:h-[30px] flex"
        }`}
      >
        <span className="font-extrabold uppercase text-[#00f5d4] shrink-0">SIMULATION</span>
        <span className="text-cyan-400/60 shrink-0" aria-hidden="true">·</span>
        <span className="font-bold text-slate-100 shrink-0">
          Paper money only ($100k)
        </span>
        <span className="text-cyan-400/60 shrink-0" aria-hidden="true">·</span>
        <span className="font-bold text-cyan-200 shrink-0">
          4 AI rivals (bots, not humans)
        </span>
        <span className="hidden min-[900px]:inline text-cyan-400/60 shrink-0" aria-hidden="true">·</span>
        <span className="hidden min-[900px]:inline text-slate-300 shrink-0">
          Lines = bot paper equity · Candles = price
        </span>
      </div>

      {/* AFTER-ACTION SB IQ REPORT (Truthful Passed vs Failed Debrief + Retry/Levels/Home + Actual Duration + Explained Denominators) */}
      {afterActionReport &&
        gradeAccent &&
        (() => {
          const isPassedRun = Boolean(afterActionStarEval?.passed);
          const actualDurationSec = afterActionReport.completedAtTick;
          const totalDurationSec = scenario.durationSeconds;
          const rawPillarSum = afterActionReport.pillars.reduce(
            (sum, p) => sum + p.score,
            0
          );
          const isScoreCapped = rawPillarSum > afterActionReport.sbIqScore;

          const lastExecutedTrade =
            mission.trades.length > 0
              ? mission.trades[mission.trades.length - 1]
              : null;
          const receiptSlPct = lastExecutedTrade
            ? lastExecutedTrade.stopLossPct
            : mission.selectedStopLossPct;
          const receiptTpPct = lastExecutedTrade
            ? lastExecutedTrade.takeProfitPct
            : mission.selectedTakeProfitPct;
          const receiptSide = lastExecutedTrade ? lastExecutedTrade.side : "LONG";
          const receiptEntryPrice = lastExecutedTrade
            ? lastExecutedTrade.entryPrice
            : null;
          const receiptSlPrice =
            receiptEntryPrice !== null && receiptSlPct !== null
              ? Number(
                  (
                    receiptEntryPrice *
                    (receiptSide === "SHORT"
                      ? 1 + receiptSlPct / 100
                      : 1 - receiptSlPct / 100)
                  ).toFixed(2)
                )
              : null;
          const receiptTpPrice =
            receiptEntryPrice !== null && receiptTpPct !== null
              ? Number(
                  (
                    receiptEntryPrice *
                    (receiptSide === "SHORT"
                      ? 1 - receiptTpPct / 100
                      : 1 + receiptTpPct / 100)
                  ).toFixed(2)
                )
              : null;

          const receiptStopLossLabel =
            receiptSlPct !== null
              ? `Stop loss ${receiptSide === "SHORT" ? "+" : "-"}${receiptSlPct}%${
                  receiptSlPrice !== null && receiptEntryPrice !== null
                    ? ` ($${receiptSlPrice.toFixed(2)} from $${receiptEntryPrice.toFixed(2)} entry)`
                    : " (from entry)"
                }`
              : "Stop loss Off";
          const receiptTakeProfitLabel =
            receiptTpPct !== null
              ? `Take profit ${receiptSide === "SHORT" ? "-" : "+"}${receiptTpPct}%${
                  receiptTpPrice !== null && receiptEntryPrice !== null
                    ? ` ($${receiptTpPrice.toFixed(2)} from $${receiptEntryPrice.toFixed(2)} entry)`
                    : " (from entry)"
                }`
              : "Take profit Off";

          const failedGate = afterActionStarEval?.failedGate ?? "SCORE_BELOW_PASS";
          const minSec = afterActionStarEval?.minMissionSeconds ?? activeObjectiveSpec.minMissionSeconds;
          const passThreshold = afterActionStarEval?.passSbIq ?? 64;

          let failedReasonTitle: string;
          let failedReasonExplanation: string;
          if (failedGate === "ENDED_TOO_EARLY") {
            failedReasonTitle = `Ended at ${actualDurationSec}s before the ${minSec}s minimum`;
            failedReasonExplanation = `Rounds ended before ${minSec}s cannot qualify. Let the round run at least ${minSec}s (out of ${totalDurationSec}s) before scoring.`;
          } else if (failedGate === "NO_ENTRIES") {
            failedReasonTitle = `0 trades executed across ${actualDurationSec}s (${afterActionReport.holdCount} HOLD${
              afterActionReport.holdCount === 1 ? "" : "s"
            })`;
            failedReasonExplanation = `Staying flat avoided drawdown, but clearing this mission requires at least ${
              afterActionStarEval?.minEntries ?? 1
            } sized BUY or SELL entry with a Stop Loss.`;
          } else if (failedGate === "PATIENT_WAIT_INCOMPLETE") {
            failedReasonTitle =
              mission.totalEntries > 0
                ? `Entered ${mission.totalEntries} trade${
                    mission.totalEntries === 1 ? "" : "s"
                  } inside a Patient-Wait trap`
                : `Logged ${afterActionReport.holdCount} of ${activeObjectiveSpec.minHolds} required HOLDs`;
            failedReasonExplanation = `This Patient-Wait trap requires 0 entries, at least ${activeObjectiveSpec.minHolds} deliberate HOLD confirmations, and staying flat past ${minSec}s.`;
          } else if (failedGate === "DISCIPLINE_CAP") {
            failedReasonTitle = `Discipline Cap limited score to ${afterActionReport.sbIqScore}/100`;
            failedReasonExplanation =
              "Profitable simulated PnL without a Stop Loss or with 75%+ sizing does not qualify. Arm a Stop Loss and size at 10%–50% on retry.";
          } else {
            failedReasonTitle = `Scored ${afterActionReport.sbIqScore}/100 (${passThreshold}/100 required to pass)`;
            failedReasonExplanation =
              mission.stopProtectedEntries < mission.totalEntries
                ? `Only ${mission.stopProtectedEntries} of ${mission.totalEntries} entries had a Stop Loss armed. Arm a 2% Stop Loss at 25% size before entering.`
                : `Tighten sizing to 25%, arm a 2% Stop Loss and 4% Take Profit from entry, and use HOLD through trap spikes to reach ${passThreshold}+ SB IQ.`;
          }

          const forwardCtaLabel =
            afterActionStarEval?.mode === "level" &&
            afterActionStarEval.unlockedNextLevel
              ? `Next Level (Lv ${afterActionStarEval.unlockedNextLevel})`
              : afterActionStarEval?.mode === "placement" ||
                afterActionStarEval?.mode === "daily"
              ? `Continue (Lv ${levelProgress.highestUnlockedLevel})`
              : "Next Scenario";

          return (
            <section
              className="sb-terminal-frame sb-arena-frame sb-accent-cyan px-3.5 py-3.5 sm:p-5 mb-4 scroll-mt-32"
              aria-label="After-Action SB IQ Report"
              data-testid="after-action-report"
              data-run-passed={isPassedRun ? "true" : "false"}
            >
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3.5 lg:gap-5 pb-4 border-b border-white/10">
                <div className="order-2 lg:order-1 space-y-2.5 sm:space-y-3 flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] sm:text-xs font-mono uppercase tracking-[0.14em] text-[#00f5d4]">
                    <Award className="h-4 w-4 text-[#00f5d4]" aria-hidden="true" />
                    <span
                      data-testid="debrief-mode-badge"
                      data-arena-mode={activeModeBadge.mode}
                      className={`px-2 py-0.5 rounded border text-[10px] font-extrabold tracking-wider ${activeModeBadge.accentClass}`}
                    >
                      {activeModeBadge.label}
                    </span>
                    <span className="text-slate-600">·</span>
                    <span>After-Action SB IQ Report</span>
                    <span className="text-slate-600">·</span>
                    <span
                      data-testid="debrief-actual-duration"
                      className="px-1.5 py-0.5 rounded border border-cyan-400/35 bg-[#082c40]/52 text-[10px] font-extrabold text-cyan-200 tabular-nums"
                    >
                      Duration {actualDurationSec}s / {totalDurationSec}s
                    </span>
                    <span className="text-slate-600">·</span>
                    <span>{afterActionReport.debrief.conceptName}</span>
                    <span className="text-slate-600">·</span>
                    <span className="text-slate-300">SIMULATION</span>
                  </div>

                  <h2 className="text-xl sm:text-3xl font-bold text-white leading-tight">
                    {afterActionReport.verdictTitle}
                  </h2>

                  {/* Plain 3-Part Teaching Debrief */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                    <div
                      data-testid="debrief-what-happened"
                      className="sb-crystal-cut sb-crystal-cut--sapphire p-3 space-y-1"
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
                      className="sb-crystal-cut sb-crystal-cut--cyan p-3 space-y-1"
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
                      className="sb-crystal-cut sb-crystal-cut--teal p-3 space-y-1"
                    >
                      <div className="text-[10.5px] font-mono font-extrabold uppercase tracking-[0.14em] text-[#5efce8] flex items-center gap-1">
                        <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>
                          {isPassedRun
                            ? "One Thing To Try Next Run"
                            : "What To Fix On Retry"}
                        </span>
                      </div>
                      <p className="text-xs sm:text-[13px] text-slate-100 leading-relaxed">
                        {afterActionReport.debrief.tryNextRun}
                      </p>
                    </div>
                  </div>

                  {/* Truthful Outcome Diagnosis: 'Your Best Decision' ONLY when passed; 'Why This Run Did Not Pass' when failed */}
                  {isPassedRun ? (
                    <div
                      data-testid="best-decision-card"
                      data-outcome="passed"
                      className="sb-crystal-cut sb-crystal-cut--cyan px-4 py-2.5 space-y-0.5"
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
                  ) : (
                    <div
                      data-testid="best-decision-card"
                      data-outcome="failed"
                      className="sb-crystal-cut sb-crystal-cut--crimson px-4 py-2.5 space-y-0.5"
                    >
                      <div className="text-[10.5px] font-mono font-bold uppercase tracking-[0.14em] text-rose-300">
                        Why This Run Did Not Pass
                      </div>
                      <div className="text-sm font-bold text-white">
                        {failedReasonTitle}
                      </div>
                      <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                        {failedReasonExplanation}
                      </p>
                    </div>
                  )}

                  {afterActionStarEval && (
                    <div
                      data-testid="after-action-level-outcome"
                      data-passed={afterActionStarEval.passed ? "true" : "false"}
                      data-failed-gate={afterActionStarEval.failedGate}
                      className={`sb-crystal-cut px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                        afterActionStarEval.passed
                          ? "sb-crystal-cut--cyan"
                          : "sb-crystal-cut--crimson"
                      }`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono font-extrabold uppercase tracking-[0.12em]">
                          <span
                            className={
                              afterActionStarEval.passed
                                ? "text-[#00f5d4]"
                                : "text-rose-300"
                            }
                          >
                            {afterActionStarEval.mode === "placement"
                              ? "Placement Trial Result"
                              : afterActionStarEval.mode === "daily"
                              ? "Daily Challenge Result"
                              : afterActionStarEval.mode === "level"
                              ? "Campaign Level Result"
                              : "Classic Practice Result"}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9.5px] border ${
                              afterActionStarEval.passed
                                ? "border-emerald-400/60 bg-emerald-500/20 text-emerald-200"
                                : "border-rose-400/60 bg-rose-500/20 text-rose-200"
                            }`}
                          >
                            {afterActionStarEval.passed ? "CLEARED" : "NOT QUALIFIED"}
                          </span>
                          {activeLevelMeta && (
                            <span className="text-slate-400">
                              · Seed #{activeLevelMeta.seed}
                            </span>
                          )}
                        </div>
                        <p className="text-xs sm:text-sm font-semibold text-white leading-snug">
                          {afterActionStarEval.summary}
                        </p>
                        <p
                          data-testid="after-action-star-thresholds"
                          className="text-[11px] font-mono text-slate-300 leading-snug"
                        >
                          {afterActionStarEval.starThresholdsText}
                        </p>
                      </div>
                      <div
                        className="flex items-center gap-1 shrink-0"
                        aria-label={`${afterActionStarEval.stars} of 3 stars earned`}
                        data-testid="after-action-stars"
                      >
                        {[1, 2, 3].map((sIdx) => (
                          <Star
                            key={sIdx}
                            className={`h-5 w-5 ${
                              afterActionStarEval.stars >= sIdx
                                ? "text-[#00f5d4] fill-[#00f5d4]"
                                : "text-slate-600"
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                  )}

                  {afterActionReport.recklessProfitWarning && (
                    <div className="sb-crystal-cut sb-crystal-cut--crimson px-3.5 py-2.5 text-xs sm:text-sm text-rose-100 flex items-start gap-2.5">
                      <ShieldAlert
                        className="h-4 w-4 mt-0.5 shrink-0 text-rose-300"
                        aria-hidden="true"
                      />
                      <span>
                        <strong className="text-white">Discipline Cap Applied:</strong>{" "}
                        Your run finished green on simulated PnL, but oversized sizing
                        or missing stop-loss rails capped SB IQ at{" "}
                        {afterActionReport.sbIqScore}/100.
                      </span>
                    </div>
                  )}
                </div>

                {/* Animated Grade Reveal + Clear Dark Crystal Debrief Actions (Retry / Levels / Home; Next/Continue ONLY on passed runs) */}
                <div className="order-1 lg:order-2 flex flex-row lg:flex-col items-stretch lg:items-center gap-2.5 lg:gap-3 shrink-0 w-full lg:w-auto">
                  <div
                    key={`grade-${afterActionReport.finalReceiptHash}`}
                    className={`arena-grade-pop sb-crystal-cut sb-crystal-cut--diamond border-2 ${gradeAccent.border} ${gradeAccent.glow} px-3.5 py-2.5 lg:px-5 lg:py-3.5 text-center min-w-[126px] lg:min-w-[186px] flex flex-col justify-center shrink-0`}
                  >
                    <div className="text-[10px] lg:text-[11px] font-mono uppercase tracking-[0.14em] text-slate-300">
                      SB IQ Score
                    </div>
                    <div
                      className={`text-3xl lg:text-4xl font-mono font-extrabold tabular-nums ${gradeAccent.text}`}
                    >
                      {afterActionReport.sbIqScore}
                      <span className="text-sm lg:text-base text-slate-400 font-normal">
                        /100
                      </span>
                    </div>
                    <div className="text-[9.5px] font-mono text-slate-400">
                      out of 100 max pts
                    </div>
                    <div
                      className="text-xs lg:text-sm font-mono font-extrabold text-white mt-0.5"
                      data-testid="report-grade"
                    >
                      Grade {afterActionReport.grade}
                    </div>
                    <div className="text-[9.5px] font-mono text-cyan-200/90 tabular-nums mt-0.5">
                      {actualDurationSec}s of {totalDurationSec}s played
                    </div>
                  </div>

                  <div
                    className="flex flex-col justify-center gap-1.5 flex-1 lg:flex-none lg:min-w-[196px]"
                    data-testid="debrief-action-buttons"
                  >
                    {isPassedRun && (
                      <button
                        type="button"
                        onClick={handleNextScenario}
                        data-testid="debrief-next-btn"
                        className="sb-hologlass-btn sb-hologlass-btn--teal sb-arena-action-btn min-h-[44px] lg:min-h-[46px] px-3 lg:px-4 py-2 rounded-lg text-xs sm:text-sm font-extrabold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <FastForward
                          className="h-4 w-4 text-white shrink-0"
                          aria-hidden="true"
                        />
                        <span>{forwardCtaLabel}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleReplay}
                      data-testid="debrief-retry-btn"
                      className={`sb-hologlass-btn ${
                        isPassedRun
                          ? "sb-hologlass-btn--blue"
                          : "sb-hologlass-btn--teal sb-arena-action-btn"
                      } min-h-[44px] lg:min-h-[46px] px-3 lg:px-4 py-2 rounded-lg text-xs sm:text-sm font-extrabold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer`}
                    >
                      <RotateCcw
                        className="h-4 w-4 text-white shrink-0"
                        aria-hidden="true"
                      />
                      <span>Retry</span>
                    </button>

                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={handleOpenLevelsFromDebrief}
                        data-testid="debrief-levels-btn"
                        className="sb-hologlass-btn sb-hologlass-btn--blue min-h-[44px] px-2.5 py-2 rounded-lg text-xs font-extrabold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Layers
                          className="h-3.5 w-3.5 text-white shrink-0"
                          aria-hidden="true"
                        />
                        <span>Levels</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleNavigateHome}
                        data-testid="debrief-home-btn"
                        className="sb-hologlass-btn sb-hologlass-btn--blue min-h-[44px] px-2.5 py-2 rounded-lg text-xs font-extrabold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Home
                          className="h-3.5 w-3.5 text-white shrink-0"
                          aria-hidden="true"
                        />
                        <span>Home</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Phase 2: Optional Sign-In CTA for Guests OR Live Server-Replay Verification & Ed25519 Receipt Status */}
              <div className="pt-3">
                {!effectiveAuthUser ? (
                  <div
                    data-testid="debrief-guest-save-cta"
                    className="sb-crystal-cut sb-crystal-cut--cyan px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="text-[11px] font-mono font-extrabold uppercase tracking-[0.12em] text-[#00f5d4]">
                        Guest Run Saved Locally · Optional Global Rank
                      </div>
                      <p className="text-xs text-slate-200 leading-snug">
                        Sign in with Google or Email to replay-verify this run on our
                        server, mint an Ed25519 receipt, and claim your permanent Human
                        rank (ranked by SB IQ, not equity).
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleOpenAuthModal}
                      data-testid="debrief-signin-btn"
                      className="sb-hologlass-btn sb-hologlass-btn--teal min-h-[44px] px-3.5 py-2 rounded-lg text-xs font-extrabold text-white inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <LogIn
                        className="h-4 w-4 text-white shrink-0"
                        aria-hidden="true"
                      />
                      <span>Sign In to Save Rank</span>
                    </button>
                  </div>
                ) : (
                  <div
                    data-testid="debrief-verified-status"
                    className={`sb-crystal-cut px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                      lastRunSyncState.status === "verified"
                        ? "sb-crystal-cut--emerald"
                        : lastRunSyncState.status === "error"
                        ? "sb-crystal-cut--crimson"
                        : "sb-crystal-cut--cyan"
                    }`}
                  >
                    <div className="flex items-center gap-2 text-xs font-mono min-w-0">
                      <CheckCircle2
                        className={`h-4 w-4 shrink-0 ${
                          lastRunSyncState.status === "verified"
                            ? "text-emerald-300"
                            : lastRunSyncState.status === "error"
                            ? "text-rose-400"
                            : "text-[#00f5d4]"
                        }`}
                        aria-hidden="true"
                      />
                      <span className="text-slate-100 truncate">
                        {lastRunSyncState.status === "submitting" &&
                          "Replaying Action Tape on server & signing Ed25519 receipt..."}
                        {lastRunSyncState.status === "verified" &&
                          `Verified on Human Board · ${
                            lastRunSyncState.rank
                              ? `Rank #${lastRunSyncState.rank}`
                              : "Ranked"
                          } · @${lastRunSyncState.handle || myProfile?.handle || "pilot"}`}
                        {lastRunSyncState.status === "error" &&
                          `Verification rejected: ${
                            lastRunSyncState.error || "Unknown error"
                          }`}
                        {lastRunSyncState.status === "idle" &&
                          "Signed in — ready to save verified runs."}
                      </span>
                    </div>
                    {lastRunSyncState.status === "verified" &&
                      lastRunSyncState.receiptId && (
                        <a
                          href={
                            lastRunSyncState.verifyReceiptUrl ||
                            `/api/v1/receipts/verify?receiptId=${encodeURIComponent(
                              lastRunSyncState.receiptId
                            )}`
                          }
                          target="_blank"
                          rel="noreferrer"
                          data-testid="debrief-ed25519-receipt-link"
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-emerald-400/45 bg-[#06362d]/55 text-[11px] font-mono font-bold text-emerald-200 hover:border-emerald-300 shrink-0"
                        >
                          <span>
                            Ed25519 {lastRunSyncState.receiptId.slice(0, 14)}…
                          </span>
                          <ExternalLink
                            className="h-3 w-3 shrink-0"
                            aria-hidden="true"
                          />
                        </a>
                      )}
                  </div>
                )}
              </div>

              {/* Final Standings + 5-Pillar Breakdown */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-4">
                {/* Final Standings (You vs 4 Local Simulated Rivals — Separate from Global Verified Leaderboard) */}
                <div className="lg:col-span-5 space-y-2.5" data-testid="final-standings">
                  <div className="space-y-0.5">
                    <div className="flex items-center justify-between text-xs font-mono uppercase tracking-[0.14em] text-[#00f5d4]">
                      <span>Mission Rivals · Simulated Bots</span>
                      <span className="text-slate-400">LOCAL RUN · NOT GLOBAL</span>
                    </div>
                    <p className="text-[11px] text-slate-400">
                      Your {actualDurationSec}s run (of {totalDurationSec}s) vs 4
                      scripted AI personas — separate from the Global Verified
                      Leaderboard below.
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    {afterActionReport.finalStandings.map((row) => {
                      const rowCrystalColor = resolveRivalCrystalColor(row.id, row.accentColor);
                      return (
                      <div
                        key={row.id}
                        className={`sb-crystal-cut px-3 py-2 flex items-center justify-between gap-2 ${
                          row.isHuman
                            ? "sb-crystal-cut--cyan"
                            : row.isLiquidated
                            ? "sb-crystal-cut--crimson"
                            : "sb-crystal-cut--diamond"
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="font-mono text-sm font-extrabold text-slate-300 w-6 shrink-0">
                            #{row.rank}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className="h-2 w-2 rounded-full shrink-0"
                                style={{
                                  backgroundColor: rowCrystalColor,
                                  boxShadow: `0 0 8px ${rowCrystalColor}`,
                                }}
                              />
                              <span className="text-sm font-bold text-white whitespace-nowrap">
                                {row.name}
                              </span>
                              <span
                                className={`text-[10px] font-mono uppercase ${
                                  row.isLiquidated
                                    ? "text-rose-400 font-bold"
                                    : "text-slate-400"
                                }`}
                              >
                                {row.statusLabel}
                              </span>
                            </div>
                            <div className="text-[11px] font-mono text-slate-300 tabular-nums">
                              ${row.equity.toLocaleString()} (
                              {row.pnlPct >= 0 ? "+" : ""}
                              {row.pnlPct.toFixed(1)}%)
                            </div>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-[10px] font-mono text-slate-400">
                            SB IQ / 100
                          </div>
                          <div className="text-base font-mono font-extrabold tabular-nums text-[#00f5d4]">
                            {row.sbIq}
                          </div>
                        </div>
                      </div>
                      );
                    })}
                  </div>
                </div>

                {/* 5-Pillar Discipline Breakdown + Denominator Explanation + Final Sim Receipt */}
                <div className="lg:col-span-7 space-y-2.5">
                  <div className="space-y-1">
                    <div className="text-xs font-mono uppercase tracking-[0.16em] text-sky-300">
                      Discipline Pillars &amp; Coaching
                    </div>
                    <p
                      data-testid="pillar-denominator-explanation"
                      className="text-[11px] font-mono text-slate-300 leading-snug"
                    >
                      Each pillar shows points earned out of its weight (28 + 24 + 18 +
                      18 + 12 = 100 max SB IQ points).
                      {isScoreCapped && (
                        <span className="text-cyan-200 font-semibold">
                          {" "}
                          Raw pillar sum: {rawPillarSum}/100 → Capped at{" "}
                          {afterActionReport.sbIqScore}/100 by risk or duration rules.
                        </span>
                      )}
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {afterActionReport.pillars.map((pillar) => {
                      const pct = Math.round((pillar.score / pillar.maxScore) * 100);
                      return (
                        <div
                          key={pillar.id}
                          className="sb-crystal-cut sb-crystal-cut--diamond p-2.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                            <span className="font-semibold text-white">
                              {pillar.label}
                            </span>
                            <span className="font-mono font-bold tabular-nums text-[#00f5d4]">
                              {pillar.score} / {pillar.maxScore} pts
                            </span>
                          </div>
                          <div className="mt-1.5 h-1.5 w-full rounded bg-[#072038]/55 overflow-hidden">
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
                    <div
                      data-testid="final-sim-receipt"
                      className="sb-crystal-cut sb-crystal-cut--cyan p-2.5 flex flex-col justify-between gap-1"
                    >
                      <div className="text-[11px] font-mono text-slate-300">
                        Final Sim Receipt
                      </div>
                      <div className="text-xs font-mono font-bold text-[#00f5d4] break-all">
                        {afterActionReport.finalReceiptHash}
                      </div>
                      <div className="text-[11px] font-mono text-slate-200 tabular-nums">
                        Duration {actualDurationSec}s / {totalDurationSec}s · Trades{" "}
                        {afterActionReport.tradesCount} · HOLDs{" "}
                        {afterActionReport.holdCount} · DD{" "}
                        {afterActionReport.maxDrawdownPct.toFixed(2)}%
                      </div>
                      <div className="text-[10.5px] font-mono text-cyan-200/90 tabular-nums">
                        {receiptStopLossLabel} · {receiptTakeProfitLabel}
                      </div>
                    </div>
                  </div>

                  <ul className="space-y-1.5 text-xs sm:text-sm text-slate-100">
                    {afterActionReport.coachingPoints.map((pt, i) => (
                      <li
                        key={i}
                        className="sb-crystal-cut sb-crystal-cut--diamond px-3 py-2 flex items-start gap-2"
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
          );
        })()}

      {/* MAIN COMMAND CENTER:
          Simple Arcade Desktop Default (lg+): [Left 3: Crystal Core + 4 Rivals] | [Center 6: Huge 352-372px Zoomed Rolling Chart + Presets & BUY/HOLD/SELL Deck] | [Right 3: Live Leaderboard + Plain-English Trade Shield] | [Bottom 12: Live Lesson Feed]
          Pro Desk Toggle (lg+): Reveals Order Book / Sim Tape, 4-Stat Telemetry HUD, Core SIG/VEL/RIV/LES bars, R:R/Max Risk, and always-open Custom Risk Grid
          Phone 390x844 Live Round (ZERO SCROLL, ZERO DUPLICATES): [Unified Top Strip: Mini Core + Timer + Cash/PnL + SB IQ + Pause/End] -> [Plain Callout + 268px Zoomed Rolling Chart] -> [Slim 1-Row Rival Bar] -> [Sticky Thumb Deck: Presets + CASH OUT + BUY/HOLD/SELL cleanly above BottomNav] */}
      <section
        ref={cockpitSectionRef}
        className={`relative z-[2] isolate overflow-x-clip sb-arena-command-stage ${
          isPhoneLandscape
            ? "px-0.5 py-0 mb-0"
            : isLiveMission
            ? "p-1 sm:p-1.5 mb-1 lg:mb-2"
            : "px-0.5 py-1 sm:p-2 mb-3"
        } scroll-mt-28 sm:scroll-mt-32 ${
          activeFlash === "LIQUIDATION" ? "arena-shake" : ""
        }`}
        aria-label="Solo Ops Cockpit"
        data-testid="solo-ops-cockpit"
      >
        {/* Throttled Offscreen-Pausing Laser Tendrils radiating from Crystal Core into Chart, Feed, Shield/Order Book, Leaderboard, and Deck interiors */}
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
          layoutKey={`${mission.status}-${Boolean(mission.position)}-${isTuneOpen}-${isProDesk}-${chartZoomMode}-${Boolean(activeFlash)}-${shakeKey}`}
        />

        {/* Event Flash Banner for Stop Loss / Take Profit / Reckless TP Warning / FOMO Liquidation (mobile shows alert inside chart callout) */}
        {activeFlash && (
          <div
            role="alert"
            data-testid="arena-event-banner"
            className={`relative z-[4] ${
              isLiveMission ? "hidden min-[900px]:flex mb-1 py-1 text-xs" : "flex mb-2 py-1.5 text-xs sm:text-sm"
            } arena-feed-pop rounded-lg border px-3 font-mono font-bold items-center justify-between gap-2 ${
              activeFlash === "LIQUIDATION"
                ? "border-rose-500/75 bg-[#3a0715]/68 backdrop-blur-md text-rose-100"
                : activeFlash === "STOP_LOSS"
                ? "border-rose-500/75 bg-[#340a16]/68 backdrop-blur-md text-rose-100"
                : activeFlash === "TAKE_PROFIT_RECKLESS"
                ? "border-rose-400/75 bg-[#270914]/68 backdrop-blur-md text-rose-100"
                : "border-emerald-400/75 bg-[#06382d]/68 backdrop-blur-md text-emerald-50"
            }`}
          >
            <span className="inline-flex items-center gap-2">
              {activeFlash === "LIQUIDATION" ? (
                <Flame className="h-4 w-4 text-rose-400 shrink-0" aria-hidden="true" />
              ) : activeFlash === "STOP_LOSS" ? (
                <ShieldAlert className="h-4 w-4 text-rose-400 shrink-0" aria-hidden="true" />
              ) : activeFlash === "TAKE_PROFIT_RECKLESS" ? (
                <ShieldAlert className="h-4 w-4 text-rose-300 shrink-0" aria-hidden="true" />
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

        {/* FULL-WIDTH ONE-SCREEN HERO COMMAND STAGE (Mobile <900px exact 100dvh; Big Screen 900px+ full-width 42dvh chart + centered deck + visible footer above dock, with Rivals/Core/Leaderboard/Feed cleanly below fold) */}
        <div
          className={`relative grid grid-cols-1 min-[900px]:grid-cols-12 ${
            isLiveMission ? "gap-1.5 min-[900px]:gap-3" : "gap-3 min-[900px]:gap-4"
          } items-start`}
        >
          {/* BELOW-FOLD LEFT WING (min-[900px]:order-3 min-[900px]:col-span-4): CRYSTAL CORE + 4 RIVALS */}
          <div
            className={`${
              isLiveMission && isMobileViewport ? "hidden" : "order-4 min-[900px]:order-3"
            } min-[900px]:col-span-4 space-y-2 min-w-0`}
            data-testid="character-stations"
          >
            {/* Desktop / Tesla Landscape Crystal Core */}
            <div className="hidden min-[900px]:block relative z-[4]">
              <ArenaCrystalCore
                coreState={coreVisualState}
                sbIq={humanSbIq}
                equity={markEquity}
                pnlPct={sessionPnlPct}
                pnlDollar={sessionPnlDollar}
                remainingSeconds={mission.remainingSeconds}
                variant="desktop"
                coreAnchorRef={coreDesktopAnchorRef}
                reducedMotion={Boolean(prefersReducedMotion)}
                showTelemetryBars={isProDesk}
              />
            </div>

            <div className="relative z-[4] flex items-center justify-between border-b border-white/10 pb-1">
              <span className="text-xs font-mono font-bold uppercase tracking-[0.14em] text-[#00f5d4]">
                Rivals
              </span>
              <span className="text-[10px] font-mono text-slate-400">4 BOTS</span>
            </div>

            <div
              className={`grid ${
                isLiveMission
                  ? "grid-cols-2 lg:grid-cols-2 gap-1.5"
                  : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2"
              }`}
            >
              {agentStations.map((st) => {
                const isSelected = st.id === selectedStation.id;
                const equityPctBar = Math.max(8, Math.min(100, Math.round((st.simulatedEquity / 115_000) * 100)));
                const botCrystalColor = resolveRivalCrystalColor(st.id, st.accentColor);
                const cutToneClass = st.isLiquidated
                  ? "sb-crystal-cut--crimson shadow-[0_0_20px_-6px_rgba(244,63,94,0.55)]"
                  : isSelected
                  ? "sb-crystal-cut--cyan ring-1 ring-[#00f5d4]/55"
                  : "sb-crystal-cut--diamond hover:brightness-110";
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setSelectedStationId(st.id)}
                    aria-pressed={isSelected}
                    data-testid={`character-card-${st.id}`}
                    data-crystal-color={botCrystalColor}
                    className={`sb-crystal-cut ${cutToneClass} w-full min-w-0 text-left ${
                      isLiveMission ? "p-1.5" : "p-2.5 sm:p-3"
                    } transition-all cursor-pointer`}
                  >
                    <div className="relative z-[4] flex items-center justify-between gap-1.5 min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          data-testid={`character-dot-${st.id}`}
                          className="h-2 w-2 rounded-full shrink-0"
                          style={{
                            backgroundColor: botCrystalColor,
                            boxShadow: `0 0 8px ${botCrystalColor}`,
                          }}
                        />
                        <span
                          data-testid={`character-name-${st.id}`}
                          className={`${
                            isLiveMission ? "text-[11px]" : "text-xs sm:text-[13px]"
                          } font-bold text-white whitespace-nowrap`}
                        >
                          {st.name}
                        </span>
                      </div>
                      <span
                        className={`sb-crystal-gem-pill text-[8.5px] sm:text-[9.5px] font-mono font-extrabold uppercase px-2 py-0.5 shrink-0 ${
                          st.isLiquidated
                            ? "bg-rose-500/25 text-rose-200 border border-rose-400/65"
                            : st.status === "PANIC_OUT"
                            ? "bg-rose-500/20 text-rose-200 border border-rose-400/55"
                            : st.status === "PROFIT_TAKEN"
                            ? "bg-emerald-500/20 text-emerald-200 border border-emerald-400/55"
                            : "bg-[#082438]/55 text-cyan-100 border border-[#88eeff]/30"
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
                      className={`relative z-[4] ${
                        isLiveMission
                          ? "mt-0.5 text-[10px] lg:line-clamp-2"
                          : "mt-1.5 text-[11.5px]"
                      } font-semibold text-cyan-50/90 leading-snug break-words`}
                    >
                      {st.currentLesson}
                    </p>

                    <div className={`relative z-[4] ${isLiveMission ? "mt-1" : "mt-2"} sb-crystal-score-track !h-1.5`}>
                      <div
                        data-testid={`character-bar-${st.id}`}
                        className="sb-crystal-score-fill"
                        style={{
                          width: `${equityPctBar}%`,
                          background: st.isLiquidated
                            ? "linear-gradient(90deg, #9f1239 0%, #f43f5e 75%, #fda4af 100%)"
                            : `linear-gradient(90deg, ${botCrystalColor}88 0%, ${botCrystalColor} 82%, #ffffff 100%)`,
                        }}
                      />
                    </div>

                    <div
                      className={`relative z-[4] ${
                        isLiveMission ? "mt-1 pt-1 text-[9.5px]" : "mt-2 pt-1.5 text-[10.5px]"
                      } border-t border-[#88eeff]/15 flex flex-wrap items-center justify-between gap-1 font-mono tabular-nums`}
                    >
                      <span
                        className={
                          st.simulatedPnlPct >= 0 ? "text-[#00f5d4]" : "text-rose-400"
                        }
                      >
                        ${Math.round(st.simulatedEquity / 1000)}k ({st.simulatedPnlPct >= 0 ? "+" : ""}
                        {st.simulatedPnlPct.toFixed(0)}%)
                      </span>
                      <span className="text-cyan-100/80">
                        IQ <strong className="text-white">{st.simulatedSbIq}</strong>
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* PRIMARY ABOVE-THE-FOLD STAGE (order-1, full 12-col width on BOTH mobile <900px AND big-screen 900px+): HERO CHART + CENTERED RISK & ARCADE DECK + VISIBLE STAGE FOOTER ABOVE DOCK */}
          <div
            data-testid="arena-viewport-stage"
            className={`order-1 min-[900px]:col-span-12 min-w-0 sb-arena-viewport-stage flex flex-col ${
              isPhoneLandscape
                ? "sb-arena-landscape-stage justify-start gap-1 h-[calc(100dvh-46px-env(safe-area-inset-top,0px))] max-h-[calc(100dvh-46px-env(safe-area-inset-top,0px))] overflow-hidden pb-[calc(52px+env(safe-area-inset-bottom,0px))]"
                : isMobileViewport
                ? `justify-between gap-1 ${
                    isLiveMission
                      ? "h-[calc(100dvh-96px-env(safe-area-inset-top,0px))] max-h-[calc(100dvh-96px-env(safe-area-inset-top,0px))] overflow-hidden pb-[calc(94px+env(safe-area-inset-bottom,0px))]"
                      : "min-h-[calc(100dvh-96px-env(safe-area-inset-top,0px))] pb-[calc(94px+env(safe-area-inset-bottom,0px))]"
                  }`
                : `sb-arena-bigscreen-stage justify-between gap-1.5 pb-[calc(112px+env(safe-area-inset-bottom,0px))] ${
                    isLiveMission
                      ? "h-[calc(100dvh-100px)] max-h-[calc(100dvh-100px)] overflow-hidden"
                      : "min-h-[calc(100dvh-100px)]"
                  }`
            }`}
          >
            <div ref={chartAnchorRef} className="shrink-0 w-full">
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
                compactMobile={isMobileViewport}
                compactTuneOpen={isMobileViewport && isTuneOpen}
                zoomMode={chartZoomMode}
                onToggleZoomMode={() =>
                  setChartZoomMode((m) => (m === "FOLLOW" ? "FULL" : "FOLLOW"))
                }
                simpleMode={!isProDesk}
                isMobileViewport={isMobileViewport}
                isPhoneLandscape={isPhoneLandscape}
                mobileControlsOverlay={chartControlsOverlay}
                bigScreenCompactHeight={!isMobileViewport && (Boolean(mission.position) || isTuneOpen || isProDesk)}
              />
            </div>

            {/* Pro Desk Only: 4-Stat Account Telemetry HUD (hidden in beginner Simple Arcade default) */}
            {isProDesk && !isMobileViewport && (
              <div
                data-testid="pro-account-telemetry-hud"
                className="relative z-[4] w-full max-w-[1060px] mx-auto grid grid-cols-4 gap-2 font-mono"
              >
                <div className="sb-crystal-cut sb-crystal-cut--diamond px-2.5 py-1">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    Fake Equity
                  </div>
                  <div className="text-sm font-bold tabular-nums text-white leading-tight">
                    ${markEquity.toLocaleString("en-US", { maximumFractionDigits: 0 })}
                  </div>
                  <div
                    className={`text-[10.5px] tabular-nums leading-tight ${
                      sessionPnlDollar >= 0 ? "text-[#00f5d4]" : "text-rose-400"
                    }`}
                  >
                    {sessionPnlDollar >= 0 ? "+" : ""}${sessionPnlDollar.toFixed(0)} (
                    {sessionPnlPct >= 0 ? "+" : ""}
                    {sessionPnlPct.toFixed(1)}%)
                  </div>
                </div>

                <div className="sb-crystal-cut sb-crystal-cut--diamond px-2.5 py-1">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    Position
                  </div>
                  <div
                    className={`text-sm font-bold leading-tight ${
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
                  <div className="text-[10.5px] text-slate-400 tabular-nums leading-tight">
                    {mission.position
                      ? `Entry $${mission.position.entryPrice.toFixed(2)}`
                      : "Awaiting setup"}
                  </div>
                </div>

                <div className="sb-crystal-cut sb-crystal-cut--diamond px-2.5 py-1">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    Open Sim PnL
                  </div>
                  <div
                    className={`text-sm font-bold tabular-nums leading-tight ${
                      unrealizedPnl >= 0 ? "text-[#00f5d4]" : "text-rose-400"
                    }`}
                  >
                    {unrealizedPnl >= 0 ? "+" : ""}${unrealizedPnl.toFixed(0)}
                  </div>
                  <div className="text-[10.5px] text-slate-400 tabular-nums leading-tight">
                    {mission.position
                      ? `SL ${mission.position.stopLossPct ? `${mission.position.stopLossPct}%` : "OFF"} · TP ${mission.position.takeProfitPct ? `${mission.position.takeProfitPct}%` : "OFF"}`
                      : `HOLDs: ${mission.holdCount}`}
                  </div>
                </div>

                <div className="sb-crystal-cut sb-crystal-cut--diamond px-2.5 py-1">
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    Max Drawdown
                  </div>
                  <div className="text-sm font-bold tabular-nums text-white leading-tight">
                    {mission.maxDrawdownPct.toFixed(2)}%
                  </div>
                  <div className="text-[10.5px] text-slate-400 tabular-nums leading-tight">
                    Stops: {mission.stopProtectedEntries}/{mission.totalEntries}
                  </div>
                </div>
              </div>
            )}

            {/* INLINE TOUCH-FIRST SIMPLE ARCADE EXECUTION DECK (Centered max-width on 900px+; stays rock-solid inside 100dvh stage) */}
            <div ref={deckAnchorRef} className="shrink-0 w-full">
              {executionDeckNode}
            </div>

            {/* VISIBLE STAGE FOOTER STRIP ABOVE FLOATING DOCK (both portrait mobile & 900px+ Tesla/desktop; hidden on 390px phone landscape where legend carries AI bots notice) */}
            {!isPhoneLandscape && (
            <div
              ref={mobileLeaderboardAnchorRef}
              data-testid={isLiveMission ? "mobile-top3-leaderboard" : "arena-stage-footer-strip"}
              className={`shrink-0 rounded-md border border-cyan-400/32 bg-[#071f36]/46 backdrop-blur-md flex items-center justify-between gap-2 overflow-hidden font-mono tabular-nums ${
                isMobileViewport
                  ? "h-[24px] px-2 text-[9px]"
                  : "h-[30px] px-4 text-xs min-[1200px]:text-sm"
              }`}
            >
              {isLiveMission ? (
                <>
                  <span className="inline-flex items-center gap-1.5 font-extrabold uppercase tracking-wider text-[#00f5d4] shrink-0">
                    <Trophy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      Top 3<span className="sr-only"> Live</span>
                    </span>
                  </span>
                  <div className="flex items-center gap-2 min-[900px]:gap-4 min-w-0 overflow-hidden">
                    {liveLeaderboard.slice(0, 3).map((entry) => {
                      const entryColor = resolveRivalCrystalColor(entry.id, entry.accentColor);
                      return (
                        <span
                          key={`m3-${entry.id}`}
                          className={`inline-flex items-center gap-1.5 whitespace-nowrap ${
                            entry.isHuman
                              ? "text-white font-extrabold"
                              : entry.isLiquidated
                              ? "text-rose-300"
                              : "text-slate-200"
                          }`}
                        >
                          <span className="text-slate-400 font-bold">#{entry.rank}</span>
                          <span
                            className="h-1.5 w-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: entryColor }}
                          />
                          <span className="font-bold truncate max-w-[74px] min-[900px]:max-w-[160px]">
                            {entry.name}
                          </span>
                          <span className="text-[#00f5d4] font-extrabold">{entry.sbIq}</span>
                        </span>
                      );
                    })}
                  </div>
                </>
              ) : (
                <div className="w-full flex items-center justify-between gap-1.5 uppercase tracking-[0.04em] whitespace-nowrap">
                  <span className="text-[#00f5d4] font-extrabold shrink-0">
                    SIMULATED RIVALS: 4 AI BOTS (NOT HUMANS)
                  </span>
                  <span className="text-slate-200 font-bold shrink-0">
                    PAPER ONLY
                  </span>
                </div>
              )}
            </div>
            )}
          </div>

          {/* BELOW-FOLD MISSION BRIEF BAR ON 900px+ (keeps Objective & star thresholds accessible below 100dvh fold without stealing chart/deck height) */}
          {!isMobileViewport && (
            <div className="order-2 min-[900px]:col-span-12 mt-4 pt-4 border-t border-cyan-400/18">
              <div className="sb-crystal-cut sb-crystal-cut--cyan px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <p
                  className="text-sm font-semibold text-white leading-snug"
                  data-testid="mission-objective"
                >
                  <span className="text-[#00f5d4] font-mono uppercase tracking-wider mr-1.5">
                    {activeObjectiveSpec.objectiveMode === "patient-wait"
                      ? "Patient-Wait:"
                      : "Objective:"}
                  </span>
                  {scenario.disciplineObjective}
                </p>
                <p className="text-xs font-mono text-slate-300">
                  <span className="text-sky-300 font-bold">{activeObjectiveSpec.badgeLabel}</span>
                  {activeLevelMeta && (
                    <span>
                      {" "}
                      · 1★ ≥ {activeLevelMeta.passSbIq} · 2★ ≥ {activeLevelMeta.twoStarSbIq} · 3★ ≥{" "}
                      {activeLevelMeta.threeStarSbIq} SB IQ
                    </span>
                  )}
                </p>
              </div>
            </div>
          )}

          {/* BELOW-FOLD MIDDLE WING (min-[900px]:order-4 min-[900px]:col-span-4): LIVE LEADERBOARD + YOUR GAME PLAN / ORDER BOOK */}
          <div
            className={`${
              isLiveMission && isMobileViewport ? "hidden" : "order-2 mt-3 min-[900px]:mt-0 min-[900px]:order-4"
            } min-[900px]:col-span-4 space-y-2.5 min-w-0`}
          >
            {/* Live Ranking Leaderboard (You vs 4 Characters) — Carved Smoked-Obsidian Crystal Slabs */}
            <div
              ref={leaderboardAnchorRef}
              className={`sb-crystal-cut sb-crystal-cut--cyan ${
                isLiveMission ? "p-2 space-y-1.5" : "p-2.5 sm:p-3 space-y-2"
              }`}
              data-testid="live-leaderboard"
            >
              <div className="relative z-[4] flex items-center justify-between border-b border-[#88eeff]/18 pb-1.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-[0.12em] text-white">
                  <Trophy className="h-3.5 w-3.5 text-[#00f5d4]" aria-hidden="true" />
                  Simulated Rivals
                </span>
                <span className="text-[10px] font-mono text-[#00f5d4]">4 BOTS · LOCAL</span>
              </div>

              <div className={isLiveMission ? "space-y-1" : "space-y-1.5"}>
                {liveLeaderboard.map((entry) => {
                  const delta = rankDeltaMap[entry.id] ?? 0;
                  const entryColor = resolveRivalCrystalColor(entry.id, entry.accentColor);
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
                      className={`sb-crystal-cut ${
                        isLiveMission ? "px-2 py-1" : "px-2.5 py-1.5"
                      } flex items-center justify-between gap-2 ${slamClass} ${
                        entry.isHuman
                          ? "sb-crystal-cut--cyan"
                          : entry.isLiquidated
                          ? "sb-crystal-cut--crimson"
                          : "sb-crystal-cut--diamond"
                      }`}
                    >
                      <div className="relative z-[4] flex items-center gap-2 min-w-0">
                        <span
                          className={`font-mono text-xs font-extrabold w-5 text-center shrink-0 ${
                            entry.rank === 1
                              ? "text-[#00f5d4]"
                              : entry.isLiquidated
                              ? "text-rose-400"
                              : "text-cyan-100/75"
                          }`}
                        >
                          #{entry.rank}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className="h-2 w-2 rounded-full shrink-0"
                              style={{
                                backgroundColor: entryColor,
                                boxShadow: `0 0 8px ${entryColor}`,
                              }}
                            />
                            <span
                              data-testid={`leaderboard-name-${entry.id}`}
                              className="text-xs font-bold text-white whitespace-nowrap"
                            >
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
                          <div className="text-[10px] font-mono text-cyan-100/80 tabular-nums whitespace-nowrap">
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

                      <div className="relative z-[4] text-right shrink-0">
                        <div className="text-sm font-mono font-extrabold tabular-nums text-white leading-none">
                          {entry.sbIq}
                        </div>
                        <div
                          className={`text-[9.5px] font-mono uppercase mt-0.5 ${
                            entry.isLiquidated ? "text-rose-400 font-bold" : "text-cyan-100/70"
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

            {/* Right-Bottom Card: Beginner Plain-English Trade Shield by default; Order Book / Sim Tape when Pro Desk is toggled ON */}
            {!isProDesk ? (
              <div
                ref={orderBookAnchorRef}
                data-testid="arcade-shield-card"
                className="sb-crystal-cut sb-crystal-cut--sapphire p-2.5 sm:p-3 space-y-2"
              >
                <div className="relative z-[4] flex items-center justify-between border-b border-[#88eeff]/18 pb-1.5">
                  <span className="inline-flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-[0.14em] text-[#00f5d4]">
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Your Game Plan</span>
                  </span>
                  <span className="sb-crystal-gem-pill px-2 py-0.5 text-[10px] font-mono font-bold uppercase text-cyan-100 border border-[#88eeff]/30 bg-[#082c40]/52">
                    {activePresetId}
                  </span>
                </div>

                <div className="space-y-1.5 text-xs font-mono">
                  <div className="sb-crystal-cut sb-crystal-cut--diamond flex items-center justify-between gap-2 px-2.5 py-1.5">
                    <span className="relative z-[4] text-cyan-100/80">Position</span>
                    <span
                      data-testid="active-position-side"
                      className={`relative z-[4] font-extrabold tabular-nums ${
                        mission.position?.side === "LONG"
                          ? "text-[#00f5d4]"
                          : mission.position?.side === "SHORT"
                          ? "text-rose-400"
                          : "text-white"
                      }`}
                    >
                      {mission.position
                        ? `${mission.position.side} ${mission.position.sizePct}% @ $${mission.position.entryPrice.toFixed(2)}`
                        : "FLAT (CASH)"}
                    </span>
                  </div>

                  <div className="sb-crystal-cut sb-crystal-cut--diamond flex items-center justify-between gap-2 px-2.5 py-1.5">
                    <span className="relative z-[4] text-cyan-100/80">Bet Size</span>
                    <span className="relative z-[4] font-bold text-white tabular-nums">
                      ${Math.round(
                        mission.position
                          ? mission.position.notional
                          : (mission.cashEquity * mission.selectedSizePct) / 100
                      ).toLocaleString()}{" "}
                      ({mission.position ? mission.position.sizePct : mission.selectedSizePct}%)
                    </span>
                  </div>

                  <div className="sb-crystal-cut sb-crystal-cut--crimson flex items-center justify-between gap-2 px-2.5 py-1.5">
                    <span className="relative z-[4] text-rose-200">Safety Net</span>
                    <span
                      data-testid="game-plan-safety-net"
                      className="relative z-[4] font-bold text-rose-200 tabular-nums text-right"
                    >
                      {mission.position
                        ? mission.position.stopLossPct !== null &&
                          mission.position.stopPrice !== null
                          ? `${mission.position.side === "SHORT" ? "+" : "-"}${mission.position.stopLossPct}% @ $${mission.position.stopPrice.toFixed(2)}`
                          : "Stop loss Off · Cap 62"
                        : mission.selectedStopLossPct !== null
                        ? `-${mission.selectedStopLossPct}% from entry (~-$${(maxRiskDollar ?? 0).toLocaleString()})`
                        : "Stop loss Off · Cap 62"}
                    </span>
                  </div>

                  <div className="sb-crystal-cut sb-crystal-cut--emerald flex items-center justify-between gap-2 px-2.5 py-1.5">
                    <span className="relative z-[4] text-emerald-200">Win Goal</span>
                    <span
                      data-testid="game-plan-win-goal"
                      className="relative z-[4] font-bold text-emerald-200 tabular-nums text-right"
                    >
                      {mission.position
                        ? mission.position.takeProfitPct !== null &&
                          mission.position.takeProfitPrice !== null
                          ? `${mission.position.side === "SHORT" ? "-" : "+"}${mission.position.takeProfitPct}% @ $${mission.position.takeProfitPrice.toFixed(2)}`
                          : "Take profit Off"
                        : mission.selectedTakeProfitPct !== null
                        ? `+${mission.selectedTakeProfitPct}% from entry (~+$${Math.round(
                            ((mission.cashEquity * mission.selectedSizePct) / 100) *
                              (mission.selectedTakeProfitPct / 100)
                          ).toLocaleString()})`
                        : "Take profit Off"}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              /* Pro Desk: Compact Order Book / Tape Switcher — Clear Dark Crystal Tabs */
              <div
                ref={orderBookAnchorRef}
                data-testid="arena-order-book-panel"
                className={`sb-crystal-cut sb-crystal-cut--sapphire ${
                  isLiveMission ? "p-2 space-y-1.5" : "p-2.5 space-y-2"
                }`}
              >
                <div className="relative z-[4] grid grid-cols-2 gap-1.5">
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
                    } px-2 rounded-md text-xs font-mono font-extrabold text-white inline-flex items-center justify-center cursor-pointer`}
                  >
                    <span className="relative z-[2] text-white">Order Book</span>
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
                    } px-2 rounded-md text-xs font-mono font-extrabold text-white inline-flex items-center justify-center cursor-pointer`}
                  >
                    <span className="relative z-[2] text-white">Sim Tape</span>
                  </button>
                </div>

                {microBookTab === "book" ? (
                  <div className="relative z-[4]">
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
                    <div className="my-1 py-0.5 px-2 rounded bg-[#082640]/50 border border-cyan-400/25 flex items-center justify-between text-[11px] font-mono tabular-nums">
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
                  <div className="relative z-[4] space-y-1 font-mono text-xs tabular-nums max-h-[168px] overflow-y-auto pr-0.5">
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
            )}
          </div>

          {/* BELOW-FOLD RIGHT WING (min-[900px]:order-5 min-[900px]:col-span-4): LIVE ACTION & LESSON FEED */}
          <div
            ref={feedAnchorRef}
            className={`${
              isLiveMission && isMobileViewport ? "hidden" : "order-3 p-3 sm:p-3.5"
            } min-[900px]:order-5 min-[900px]:col-span-4 sb-crystal-cut sb-crystal-cut--cyan scroll-mt-28`}
            data-testid="arena-action-feed"
          >
            <div
              className={`relative z-[4] flex flex-wrap items-center justify-between gap-2 ${
                isLiveMission ? "pb-0.5 mb-0.5" : "pb-1.5 mb-2"
              } border-b border-[#88eeff]/18`}
            >
              <div className="flex items-center gap-2 text-[11px] font-mono font-bold uppercase tracking-[0.14em] text-white">
                <Radio className="h-3.5 w-3.5 text-[#00f5d4]" aria-hidden="true" />
                <span>Live Action &amp; Lesson Feed</span>
                <span className="sb-crystal-gem-pill px-2 py-0.5 bg-cyan-500/15 border border-cyan-400/35 text-[9.5px] text-[#00f5d4]">
                  {scenario.conceptName}
                </span>
              </div>
              <span className="text-[10.5px] font-mono text-cyan-100/70">
                {actionFeed.length} logged events · Concepts named in plain words as they happen
              </span>
            </div>

            {actionFeed.length === 0 ? (
              <div className="relative z-[4] text-xs sm:text-sm text-cyan-50/90 py-1">
                Press <strong className="text-white">Start Mission</strong>,{" "}
                <strong className="text-white">HOLD</strong>, or{" "}
                <strong className="text-white">+10s Step</strong> to watch{" "}
                <strong className="text-[#00f5d4]">{scenario.conceptName}</strong> unfold
                live while FOMO, Paper Hands, Diamond Hands, and Aegis react.
              </div>
            ) : (
              <div
                className={`${
                  isLiveMission ? "max-h-[30px]" : "max-h-[155px]"
                } overflow-y-auto space-y-1.5 pr-1`}
              >
                {actionFeed.map((ev) => (
                  <div
                    key={ev.id}
                    data-concept-event={ev.isConcept ? "true" : "false"}
                    className={`arena-feed-pop sb-crystal-cut px-2.5 ${
                      isLiveMission ? "py-0.5" : "py-1.5"
                    } flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs ${
                      ev.isConcept
                        ? "sb-crystal-cut--cyan"
                        : ev.tone === "rose" || ev.tone === "amber"
                        ? "sb-crystal-cut--crimson"
                        : ev.tone === "emerald"
                        ? "sb-crystal-cut--emerald"
                        : ev.isHuman
                        ? "sb-crystal-cut--cyan"
                        : "sb-crystal-cut--diamond"
                    }`}
                  >
                    <div className="relative z-[4] flex flex-wrap items-center gap-2 min-w-0">
                      <span className="font-mono text-[10.5px] text-cyan-100/70 tabular-nums shrink-0">
                        {ev.timeLabel}
                      </span>
                      <span
                        className={`sb-crystal-gem-pill font-mono text-[10px] font-extrabold uppercase px-2 py-0.5 shrink-0 ${
                          ev.isConcept
                            ? "bg-cyan-500/22 text-[#00f5d4] border border-[#00f5d4]/50"
                            : ev.tone === "rose" || ev.tone === "amber"
                            ? "bg-rose-500/22 text-rose-200 border border-rose-400/45"
                            : ev.tone === "emerald"
                            ? "bg-emerald-500/22 text-emerald-200 border border-emerald-400/45"
                            : "bg-cyan-500/18 text-[#00f5d4] border border-[#00f5d4]/40"
                        }`}
                      >
                        {ev.isConcept ? `CONCEPT · ${ev.actor} · ${ev.badge}` : `${ev.actor} · ${ev.badge}`}
                      </span>
                      <span className="text-white font-medium leading-snug">
                        {ev.lesson}
                      </span>
                    </div>
                    <span className="relative z-[4] font-mono text-[11px] text-cyan-100/80 tabular-nums shrink-0">
                      ${ev.price.toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* SCENARIO PICKER, 3-STEP QUICK GUIDE, PLACEMENT TEST & ACCOUNT STRIP (Cleanly below the Hero Chart + Risk Cards + Curved Arc Deck) */}
      <section
        className={`${
          isLiveMission
            ? "hidden"
            : Boolean(afterActionReport)
            ? "hidden lg:block"
            : "block"
        } sb-crystal-cut sb-crystal-cut--cyan px-3.5 py-3 sm:p-4 mb-3 scroll-mt-32`}
        data-testid="arena-instructions-first"
      >
        <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-2.5 sm:gap-3">
          {/* Left: Plain-English 3 Steps + Account Chip + HOW TO PLAY */}
          <div className="space-y-2 flex-1 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5 min-w-0">
                <h1 className="text-base sm:text-xl lg:text-2xl font-bold tracking-tight text-white leading-tight">
                  Stock Bloc: The Arena
                </h1>
                <p className="text-[11px] font-mono text-cyan-200/85">
                  Paper money only ($100,000 fake cash · $0 real money) · AI rivals (bots)
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <AccountMenuChip
                  onOpenAuth={handleOpenAuthModal}
                  variant="arena"
                  testIdPrefix="arena-account"
                  overrideSignedIn={Boolean(effectiveAuthUser)}
                  overrideHandle={myProfile?.handle ?? null}
                  overrideEmail={effectiveAuthUser?.email ?? null}
                  overrideDisplayName={effectiveAuthUser?.displayName ?? null}
                  overrideSbIq={
                    myProfile && myProfile.verifiedRunsCount > 0
                      ? myProfile.bestSbIq
                      : null
                  }
                  overrideRank={myRank}
                  overrideOnSignOut={async () => {
                    if (authUserOverride === undefined) {
                      await signOutUser();
                    }
                    setMyProfile(null);
                    setMyRank(null);
                    setLevelProgress(loadGuestArenaLevelProgress());
                    setLocalHistory(loadLocalHistory());
                  }}
                />

                <button
                  type="button"
                  onClick={() => setIsHowToPlayOpen(true)}
                  data-crystal-tone="sapphire"
                  data-testid="how-to-play-btn"
                  className="sb-hologlass-btn sb-hologlass-btn--blue sb-crystal-slab sb-crystal-slab--sapphire sb-crystal-slab--interactive min-h-[48px] px-3.5 py-2 text-xs font-mono font-extrabold uppercase tracking-wider text-white inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <CrystalFacetsOverlay />
                  <HelpCircle className="h-4 w-4 text-sky-200 shrink-0" aria-hidden="true" />
                  <span>HOW TO PLAY</span>
                </button>
              </div>
            </div>

            {/* Auth Visibility Strip */}
            <div
              data-testid="arena-first-screen-auth-bar"
              className={`sb-crystal-cut ${
                effectiveAuthUser ? "sb-crystal-cut--emerald" : "sb-crystal-cut--cyan"
              } px-3 py-2 flex flex-wrap items-center justify-between gap-2`}
            >
              {effectiveAuthUser ? (
                <>
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span
                      aria-hidden="true"
                      className="w-2 h-2 rounded-full bg-emerald-400 shrink-0"
                    />
                    <span
                      data-testid="arena-playing-as-label"
                      className="text-xs sm:text-[13px] font-mono font-extrabold text-emerald-200 truncate"
                    >
                      {
                        resolveAccountDisplayIdentity({
                          arenaHandle: myProfile?.handle ?? null,
                          email: effectiveAuthUser.email ?? null,
                          displayName: effectiveAuthUser.displayName ?? null,
                        }).playingAsLabel
                      }
                    </span>
                    <span className="text-slate-600">·</span>
                    <span className="text-[11px] font-mono text-slate-200 tabular-nums">
                      SB IQ{" "}
                      <strong className="text-[#00f5d4]">
                        {myProfile && myProfile.verifiedRunsCount > 0
                          ? myProfile.bestSbIq
                          : "—"}
                      </strong>
                      {myRank ? (
                        <>
                          {" "}
                          · Rank <strong className="text-[#00f5d4]">#{myRank}</strong>
                        </>
                      ) : null}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[10.5px] font-mono font-bold text-emerald-300 shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                    <span>Sync On</span>
                  </span>
                </>
              ) : (
                <>
                  <div className="text-xs text-slate-100 min-w-0">
                    <strong className="text-white font-bold">Guest Play Open:</strong>{" "}
                    Progress saves on this device automatically. Sign in anytime to save permanent rank.
                  </div>
                  <button
                    type="button"
                    onClick={handleOpenAuthModal}
                    data-crystal-tone="cyan"
                    data-testid="arena-first-screen-signin-save-rank"
                    className="sb-hologlass-btn sb-hologlass-btn--teal sb-crystal-slab sb-crystal-slab--cyan sb-crystal-slab--interactive min-h-[48px] px-3.5 py-1.5 text-xs font-extrabold text-white inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <CrystalFacetsOverlay />
                    <LogIn className="h-3.5 w-3.5 text-[#00f5d4] shrink-0" aria-hidden="true" />
                    <span>Sign In to Save Rank</span>
                  </button>
                </>
              )}
            </div>

            {/* Plain 3-Step Strip */}
            <ol
              className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 text-xs"
              data-testid="arena-three-steps"
            >
              <li className="sb-crystal-cut sb-crystal-cut--diamond px-2.5 py-1.5 flex items-center gap-2">
                <span className="sb-crystal-gem-pill inline-flex items-center justify-center px-2 bg-[#083044]/55 text-[#00f5d4] font-mono text-[11px] font-extrabold shrink-0">
                  1
                </span>
                <span className="font-semibold text-white">Pick a trap.</span>
              </li>
              <li className="sb-crystal-cut sb-crystal-cut--diamond px-2.5 py-1.5 flex items-center gap-2">
                <span className="sb-crystal-gem-pill inline-flex items-center justify-center px-2 bg-[#083044]/55 text-[#00f5d4] font-mono text-[11px] font-extrabold shrink-0">
                  2
                </span>
                <span className="font-semibold text-white">
                  You get $100,000 fake money for 90 seconds.
                </span>
              </li>
              <li className="sb-crystal-cut sb-crystal-cut--diamond px-2.5 py-1.5 flex items-center gap-2">
                <span className="sb-crystal-gem-pill inline-flex items-center justify-center px-2 bg-[#083044]/55 text-[#00f5d4] font-mono text-[11px] font-extrabold shrink-0">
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
              <span className="text-cyan-200 font-bold">Paper Hands</span>,{" "}
              <span className="text-sky-300 font-bold">Diamond Hands</span>, and{" "}
              <span className="text-[#00f5d4] font-bold">Aegis</span>.
            </p>
          </div>

          {/* Right: Scenario Selector + Placement Test + Mobile Start CTA */}
          <div className="space-y-2 w-full xl:w-[688px] xl:shrink-0">
            <div
              className="grid grid-cols-1 sm:grid-cols-[minmax(0,0.94fr)_minmax(0,0.96fr)_minmax(0,1.24fr)] gap-1.5 sm:gap-2 w-full"
              data-testid="arena-scenario-picker"
            >
              {ARENA_SCENARIOS.map((sc) => {
                const isSelected = sc.id === mission.scenarioId;
                const shortTitle = sc.name.replace(/^Scenario\s+/i, "");
                const tone = isSelected ? "cyan" : "sapphire";
                return (
                  <button
                    key={sc.id}
                    type="button"
                    title={sc.name}
                    onClick={() => handleSelectScenario(sc.id)}
                    aria-pressed={isSelected}
                    data-crystal-tone={tone}
                    data-testid={`scenario-card-${sc.id}`}
                    className={`sb-hologlass-btn sb-crystal-slab sb-crystal-slab--${tone} sb-crystal-slab--interactive ${
                      isSelected
                        ? "sb-hologlass-btn--teal sb-hologlass-btn--selected sb-crystal-slab--active"
                        : "sb-hologlass-btn--blue"
                    } min-h-[54px] px-2.5 py-2 text-left flex flex-col justify-center gap-0.5 text-white cursor-pointer`}
                  >
                    <CrystalFacetsOverlay />
                    <span className="text-[9.5px] font-mono font-bold uppercase tracking-[0.03em] text-cyan-100/95 flex items-center justify-between gap-1 w-full">
                      <span
                        data-testid={`scenario-meta-${sc.id}`}
                        className="whitespace-nowrap"
                      >
                        {sc.symbol} · {sc.difficulty}
                      </span>
                      {isSelected && (
                        <span className="text-[8.5px] text-[#00f5d4] font-extrabold shrink-0">
                          ARMED
                        </span>
                      )}
                    </span>
                    <span
                      data-testid={`scenario-title-${sc.id}`}
                      className="text-[11.5px] xl:text-xs font-extrabold text-white whitespace-nowrap w-full drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]"
                    >
                      {shortTitle}
                    </span>
                  </button>
                );
              })}
            </div>

            <div
              data-testid="arena-placement-explainer"
              className="sb-crystal-cut sb-crystal-cut--teal px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div className="space-y-0.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-[10.5px] font-mono font-extrabold uppercase tracking-[0.12em] text-[#00f5d4]">
                  <Target className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>Placement Test · Before You Start</span>
                </div>
                <p className="text-xs text-slate-100 leading-snug">
                  Your <strong className="text-white">first scored run</strong> sets your starting{" "}
                  <strong className="text-[#00f5d4]">SB IQ (0–100)</strong> and places your Arena level tier.{" "}
                  <strong className="text-white">Paper simulation only — no real money.</strong>{" "}
                  Guest play is open; sign in anytime to save rank.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleSelectLevelMapScenario("placement-trial", true)}
                data-crystal-tone="teal"
                data-testid="hero-start-placement-btn"
                className="sb-hologlass-btn sb-hologlass-btn--teal sb-crystal-slab sb-crystal-slab--teal sb-crystal-slab--interactive min-h-[48px] px-3.5 py-1.5 text-xs font-mono font-extrabold text-white inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
              >
                <CrystalFacetsOverlay />
                <Zap className="h-3.5 w-3.5 text-[#5efce8] shrink-0" aria-hidden="true" />
                <span>
                  {levelProgress.placement.completed ? "Retake Placement" : "Run Placement Test"}
                </span>
              </button>
            </div>

            {mission.status === "READY" && (
              <button
                type="button"
                onClick={handleToggleRun}
                data-crystal-tone="cyan"
                data-testid="mobile-pregame-start-btn"
                className="lg:hidden sb-hologlass-btn sb-hologlass-btn--teal sb-crystal-slab sb-crystal-slab--cyan sb-crystal-slab--interactive sb-arena-action-btn w-full min-h-[52px] px-4 py-2.5 text-sm font-extrabold tracking-wide text-white inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <CrystalFacetsOverlay />
                <Play className="h-4 w-4 text-[#5efce8] shrink-0" aria-hidden="true" />
                <span>Start 90s Mission</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* GLOBAL VERIFIED LEADERBOARD (Below the fold on mobile; hidden during live mission so zero scroll) */}
      {!isLiveMission && !isMobileLive && (
        <ArenaPersistentLeaderboard
          activeBoard={activeBoard}
          onSelectBoard={(b) => setActiveBoard(b)}
          scenarioFilter={boardScenarioFilter}
          onSelectScenarioFilter={(sc) => setBoardScenarioFilter(sc)}
          entries={leaderboardEntries}
          totalParticipants={leaderboardTotal}
          loading={leaderboardLoading}
          error={leaderboardError}
          onRefresh={() => void refreshPersistentLeaderboard(activeBoard, boardScenarioFilter)}
          agentDailyFreeLimit={agentDailyFreeLimit}
          isSignedIn={Boolean(effectiveAuthUser)}
          authDisplayLabel={
            effectiveAuthUser?.displayName ||
            effectiveAuthUser?.email?.split("@")[0] ||
            null
          }
          myProfile={myProfile}
          myRank={myRank}
          onOpenAuth={handleOpenAuthModal}
          onSaveHandle={handleSaveArenaHandle}
          unclaimedGuestRunsCount={unclaimedGuestRuns.length}
          claimingGuestRuns={claimingGuestRuns}
          claimFeedback={claimFeedback}
          onClaimGuestRuns={() => void handleClaimGuestRuns()}
        />
      )}

      {/* PHASE 1: 400-LEVEL CAMPAIGN MAP, 1-ROUND PLACEMENT TRIAL & DAILY CHALLENGE
          Hidden during live mission so mobile 390px zero-scroll cockpit & desktop command center stay clean;
          revealed on mobile debrief whenever user taps the debrief 'Levels' button */}
      {!isLiveMission &&
        (!(Boolean(afterActionReport) && isMobileViewport) || showLevelsFromDebrief) && (
          <div ref={levelMapSectionRef} className="scroll-mt-24">
            <ArenaLevelMap
              activeScenarioId={mission.scenarioId}
              progress={levelProgress}
              isSignedIn={Boolean(effectiveAuthUser)}
              unclaimedGuestRunsCount={unclaimedGuestRuns.length}
              claimingGuestRuns={claimingGuestRuns}
              onSelectScenario={handleSelectLevelMapScenario}
              onOpenAuth={handleOpenAuthModal}
              onClaimGuestRuns={() => void handleClaimGuestRuns()}
            />
          </div>
        )}

      {/* PRO DESK ONLY: Simulated Market Telemetry Strip (bps, depth, flow skew hidden in beginner Simple Arcade default) */}
      {isProDesk && !isMobileLive && (
        <section
          className="sb-terminal-card sb-arena-frame sb-accent-cyan p-4 sm:p-5 mb-5 scroll-mt-32"
          aria-label="Simulated Market Telemetry"
          data-testid="pro-market-telemetry"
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
            <div className="sb-crystal-cut sb-crystal-cut--diamond px-3 py-2.5 min-w-0">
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

            <div className="sb-crystal-cut sb-crystal-cut--diamond px-3 py-2.5 min-w-0">
              <div className="text-[11px] font-mono text-slate-400 uppercase tracking-wider">
                Sim Volatility
              </div>
              <div className="mt-0.5 text-lg font-mono font-bold tabular-nums text-white">
                {telemetry.simVolatility.toFixed(1)}
              </div>
              <div className="text-xs font-mono text-sky-300">{telemetry.regime}</div>
            </div>

            <div className="sb-crystal-cut sb-crystal-cut--diamond px-3 py-2.5 min-w-0">
              <div className="text-[11px] font-mono text-slate-400 uppercase tracking-wider">
                Book Depth
              </div>
              <div className="mt-0.5 text-lg font-mono font-bold tabular-nums text-white">
                ${telemetry.liquidityDepthM.toFixed(1)}M
              </div>
              <div className="text-xs font-mono text-slate-400">Synthetic Pool</div>
            </div>

            <div className="sb-crystal-cut sb-crystal-cut--diamond px-3 py-2.5 min-w-0">
              <div className="text-[11px] font-mono text-slate-400 uppercase tracking-wider">
                Sim Spread
              </div>
              <div className="mt-0.5 text-lg font-mono font-bold tabular-nums text-white">
                {telemetry.spreadBps.toFixed(1)} bps
              </div>
              <div className="text-xs font-mono text-slate-400">L2 Synthetic</div>
            </div>

            <div className="sb-crystal-cut sb-crystal-cut--diamond px-3 py-2.5 min-w-0">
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

            <div className="sb-crystal-cut sb-crystal-cut--diamond px-3 py-2.5 min-w-0">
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
      )}

      {/* BATTLEFIELD + OPERATORS + TRUST LEDGER (hidden during zero-scroll mobile live round) */}
      {!isMobileLive && (
        <>
        <section className="sb-terminal-card sb-arena-frame sb-arena-crystal-panel sb-accent-cyan p-4 sm:p-5 mb-5">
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
                className="sb-hologlass-btn sb-hologlass-btn--blue min-h-[44px] px-3 py-1 rounded text-xs font-mono font-bold text-white inline-flex items-center justify-center cursor-pointer"
              >
                <span className="relative z-[2] text-white">Clear Local Runs</span>
              </button>
            )}
          </div>

          <div className="space-y-2.5" data-testid="human-operators-list">
            {humanBenchmarks.map((op) => (
              <div
                key={op.id}
                className={`sb-crystal-cut p-3 ${
                  op.isLocalHuman
                    ? "sb-crystal-cut--cyan"
                    : "sb-crystal-cut--diamond"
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
            {recentLedger.map((entry) => {
              const lastTrade =
                mission.trades.length > 0
                  ? mission.trades[mission.trades.length - 1]
                  : null;
              const isEndReceipt = entry.action === "MISSION_END";
              const effectiveSl = isEndReceipt
                ? lastTrade
                  ? lastTrade.stopLossPct
                  : mission.selectedStopLossPct
                : entry.stopLossPct;
              const effectiveTp = isEndReceipt
                ? lastTrade
                  ? lastTrade.takeProfitPct
                  : mission.selectedTakeProfitPct
                : entry.takeProfitPct;
              const isShortEntry =
                entry.action === "SELL" ||
                (isEndReceipt && lastTrade?.side === "SHORT");
              const slText =
                effectiveSl !== null
                  ? `Stop loss ${isShortEntry ? "+" : "-"}${effectiveSl}%`
                  : "Stop loss Off";
              const tpText =
                effectiveTp !== null
                  ? `Take profit ${isShortEntry ? "-" : "+"}${effectiveTp}%`
                  : "Take profit Off";
              return (
                <div
                  key={`${entry.seq}-${entry.receiptHash}`}
                  className="sb-crystal-cut sb-crystal-cut--diamond px-3 py-2.5 text-xs font-mono space-y-1"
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
                  <div className="text-[10px] text-slate-400 truncate">
                    prev {entry.prevHash} · {slText} · {tpText}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Target-Matched Honest Arena Footer (Simulated Rivals · 4 Bots · Local Rank Waiting · Paper Simulation Only) */}
      <div
        data-testid="arena-honest-footer"
        className="sb-arena-honest-footer mt-5 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[10.5px] sm:text-[11px] font-mono text-slate-300"
      >
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 uppercase tracking-[0.07em]">
          <span className="font-extrabold text-[#00f5d4]">
            Paper Simulation Only
          </span>
          <span className="text-slate-600">·</span>
          <span>
            Simulated rivals / bots · 4 bots (Aegis, FOMO, Diamond Hands, Paper Hands) · $0 real money
          </span>
        </div>
        <div className="text-cyan-200/85 tabular-nums uppercase tracking-[0.06em] shrink-0">
          {myRank
            ? `Verified Global Rank #${myRank}`
            : effectiveAuthUser
            ? "Local · Global rank waiting"
            : `Local · $${markEquity.toLocaleString("en-US", { maximumFractionDigits: 0 })} · Rank waiting`}
        </div>
      </div>
        </>
      )}
    </div>
  );
};

export default TheArenaHub;
