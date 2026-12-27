import type {
  AfterActionReport,
  ArenaScenario,
  CharacterSimEvent,
  ConceptSimEvent,
  MissionState,
  SimulatedAgentStation,
  SimulatedTelemetry,
} from "./arenaSimulationEngine";

export type ArenaCoreMode =
  | "IDLE"
  | "BUY"
  | "SELL"
  | "HOLD"
  | "TRAP_WARNING"
  | "LIQUIDATION"
  | "TAKE_PROFIT"
  | "DISCIPLINE_CAP";

export type ArenaCoreFlashEvent =
  | "LIQUIDATION"
  | "STOP_LOSS"
  | "TAKE_PROFIT"
  | "TAKE_PROFIT_RECKLESS"
  | null;

export type ArenaTendrilTarget = "chart" | "feed" | "leaderboard" | "deck";

export type ArenaCoreShockwaveKind =
  | "NONE"
  | "LIQUIDATION_RED"
  | "TAKE_PROFIT_GREEN"
  | "DISCIPLINE_CAP_LOCK";

export interface ArenaTendrilMetric {
  target: ArenaTendrilTarget;
  /** Normalized 0..1 visual intensity */
  intensity: number;
  /** Stroke width in CSS pixels (bounded 1.3..4.4) */
  thickness: number;
  /** Plasma pulse frequency in cycles/sec (bounded 0.5..2.8) */
  pulseSpeed: number;
  /** Number of traveling laser packets along this tendril (1..3) */
  packetCount: number;
  /** Primary laser color hex */
  colorHex: string;
  /** Secondary highlight hex */
  secondaryHex: string;
}

export interface ArenaCoreTelemetryDrivers {
  signalStrength: number;
  priceVelocity: number;
  rivalEquityDelta: number;
  lessonActivity: number;
}

export interface ArenaCoreVisualState {
  mode: ArenaCoreMode;
  colorHex: string;
  secondaryHex: string;
  rgbTuple: string;
  label: string;
  sublabel: string;
  shouldShake: boolean;
  isLocked: boolean;
  shockwaveKind: ArenaCoreShockwaveKind;
  corePulseSpeed: number;
  ringScale: number;
  drivers: ArenaCoreTelemetryDrivers;
  tendrils: Record<ArenaTendrilTarget, ArenaTendrilMetric>;
}

export interface ArenaCoreStateInput {
  mission: MissionState;
  scenario: ArenaScenario;
  agentStations: SimulatedAgentStation[];
  telemetry: SimulatedTelemetry;
  conceptEvents: ConceptSimEvent[];
  characterEvents: CharacterSimEvent[];
  activeFlash: ArenaCoreFlashEvent;
  lastHumanAction: "BUY" | "SELL" | "HOLD" | "CLOSE" | null;
  lastHumanActionTick: number | null;
  afterActionReport: AfterActionReport | null;
}

const MODE_PALETTE: Record<
  ArenaCoreMode,
  {
    colorHex: string;
    secondaryHex: string;
    rgbTuple: string;
    label: string;
    sublabel: string;
  }
> = {
  IDLE: {
    colorHex: "#00f5d4",
    secondaryHex: "#38bdf8",
    rgbTuple: "0, 245, 212",
    label: "STANDBY",
    sublabel: "Paper sim · ready for orders",
  },
  BUY: {
    colorHex: "#10b981",
    secondaryHex: "#34d399",
    rgbTuple: "16, 185, 129",
    label: "BUY SURGE",
    sublabel: "Simulated LONG signal active",
  },
  SELL: {
    colorHex: "#f43f5e",
    secondaryHex: "#fb7185",
    rgbTuple: "244, 63, 94",
    label: "SELL FLOW",
    sublabel: "Simulated SHORT signal active",
  },
  HOLD: {
    colorHex: "#38bdf8",
    secondaryHex: "#60a5fa",
    rgbTuple: "56, 189, 248",
    label: "HOLD · WAIT",
    sublabel: "Patience shields paper equity",
  },
  TRAP_WARNING: {
    colorHex: "#f59e0b",
    secondaryHex: "#fbbf24",
    rgbTuple: "245, 158, 11",
    label: "TRAP WARNING",
    sublabel: "Sweep / trap danger — guard stops",
  },
  LIQUIDATION: {
    colorHex: "#f43f5e",
    secondaryHex: "#fda4af",
    rgbTuple: "244, 63, 94",
    label: "RIVAL LIQ",
    sublabel: "Simulated rival FOMO wiped — your account stays safe",
  },
  TAKE_PROFIT: {
    colorHex: "#10b981",
    secondaryHex: "#34d399",
    rgbTuple: "16, 185, 129",
    label: "TP BURST",
    sublabel: "Disciplined target filled on plan",
  },
  DISCIPLINE_CAP: {
    colorHex: "#f59e0b",
    secondaryHex: "#fbbf24",
    rgbTuple: "245, 158, 11",
    label: "DISCIPLINE CAP",
    sublabel: "Amber lock — missing stop or >=75% size",
  },
};

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function getRegimeVelocityBoost(regime: ArenaScenario["bars"][number]["regime"]): number {
  switch (regime) {
    case "Sweep":
      return 0.42;
    case "Expansion":
      return 0.3;
    case "Mean Revert":
      return 0.18;
    case "Trend":
      return 0.14;
    case "Compression":
    default:
      return 0.06;
  }
}

/**
 * Pure deterministic state mapper for the Stock Bloc Arena Crystal Core and
 * its 4 laser tendrils (Chart, Order Book / Lesson Feed, Rival Leaderboard, Execution Deck).
 * Zero randomness and zero game-math side effects.
 */
export function computeArenaCoreState(input: ArenaCoreStateInput): ArenaCoreVisualState {
  const {
    mission,
    scenario,
    agentStations,
    telemetry,
    conceptEvents,
    characterEvents,
    activeFlash,
    lastHumanAction,
    lastHumanActionTick,
    afterActionReport,
  } = input;

  const safeTick = Math.max(0, Math.min(mission.tick, scenario.bars.length - 1));
  const currentBar = scenario.bars[safeTick];
  const prevBar = scenario.bars[Math.max(0, safeTick - 1)];

  // 1. Compute normalized [0..1] simulation drivers
  const barDeltaPct =
    prevBar.close > 0 ? Math.abs((currentBar.close - prevBar.close) / prevBar.close) * 100 : 0;
  const priceVelocity = clamp01(
    barDeltaPct / 2.0 + getRegimeVelocityBoost(currentBar.regime)
  );

  const effectiveSizePct = mission.position?.sizePct ?? mission.selectedSizePct;
  const flowImbalanceFactor = clamp01(Math.abs(telemetry.flowImbalancePct) / 35);
  const positionActiveBoost = mission.position ? 0.25 : 0;
  const signalStrength = clamp01(
    (effectiveSizePct / 100) * 0.55 + flowImbalanceFactor * 0.3 + positionActiveBoost
  );

  const maxRivalSwingPct = agentStations.reduce(
    (acc, st) => Math.max(acc, Math.abs(st.simulatedPnlPct)),
    0
  );
  const anyRivalLiquidated = agentStations.some((st) => st.isLiquidated);
  const anyRivalPanic = agentStations.some((st) => st.status === "PANIC_OUT");
  const rivalEquityDelta = clamp01(
    maxRivalSwingPct / 30 + (anyRivalLiquidated ? 0.38 : anyRivalPanic ? 0.18 : 0)
  );

  const latestConceptTick = conceptEvents.reduce(
    (latest, ev) => (ev.tick <= safeTick && ev.tick > latest ? ev.tick : latest),
    -999
  );
  const latestCharTick = characterEvents.reduce(
    (latest, ev) => (ev.tick <= safeTick && ev.tick > latest ? ev.tick : latest),
    -999
  );
  const latestEventAge = safeTick - Math.max(latestConceptTick, latestCharTick);
  const lessonActivity =
    safeTick === 0
      ? 0.16
      : latestEventAge <= 1
      ? 1
      : latestEventAge <= 3
      ? 0.78
      : latestEventAge <= 7
      ? 0.52
      : 0.28;

  // 2. Determine active visual mode with strict priority
  const isRecklessOpenPosition =
    mission.position !== null &&
    (mission.position.stopLossPct === null || mission.position.sizePct >= 75);

  const recentHumanActionActive =
    lastHumanAction !== null &&
    lastHumanAction !== "CLOSE" &&
    lastHumanActionTick !== null &&
    safeTick >= lastHumanActionTick &&
    safeTick - lastHumanActionTick <= 2;

  const recentTrapConcept = conceptEvents.some(
    (ev) =>
      ev.tick <= safeTick &&
      safeTick - ev.tick <= 2 &&
      (ev.tone === "rose" || ev.tone === "amber") &&
      safeTick > 0
  );

  const isTrapDanger =
    activeFlash === "STOP_LOSS" ||
    (safeTick > 0 && currentBar.regime === "Sweep") ||
    recentTrapConcept;

  let mode: ArenaCoreMode = "IDLE";
  let shockwaveKind: ArenaCoreShockwaveKind = "NONE";
  let shouldShake = false;
  let isLocked = false;

  if (activeFlash === "LIQUIDATION") {
    mode = "LIQUIDATION";
    shockwaveKind = "LIQUIDATION_RED";
    shouldShake = true;
  } else if (activeFlash === "TAKE_PROFIT_RECKLESS") {
    mode = "DISCIPLINE_CAP";
    shockwaveKind = "DISCIPLINE_CAP_LOCK";
    isLocked = true;
  } else if (activeFlash === "TAKE_PROFIT") {
    mode = "TAKE_PROFIT";
    shockwaveKind = "TAKE_PROFIT_GREEN";
  } else if (afterActionReport?.recklessProfitWarning || isRecklessOpenPosition) {
    mode = "DISCIPLINE_CAP";
    shockwaveKind = "DISCIPLINE_CAP_LOCK";
    isLocked = true;
  } else if (recentHumanActionActive) {
    mode = lastHumanAction;
  } else if (isTrapDanger) {
    mode = "TRAP_WARNING";
    shouldShake = true;
  } else if (mission.position?.side === "LONG") {
    mode = "BUY";
  } else if (mission.position?.side === "SHORT") {
    mode = "SELL";
  } else if (mission.holdCount > 0 && mission.status === "RUNNING") {
    mode = "HOLD";
  } else {
    mode = "IDLE";
  }

  const palette = MODE_PALETTE[mode];

  // Mode energy boost for active trading actions & simulation events
  const eventSurge =
    mode === "LIQUIDATION"
      ? 0.36
      : mode === "TAKE_PROFIT" || mode === "TRAP_WARNING" || mode === "DISCIPLINE_CAP"
      ? 0.26
      : mode === "BUY" || mode === "SELL"
      ? 0.2
      : mode === "HOLD"
      ? 0.14
      : 0.08;

  const makeTendril = (
    target: ArenaTendrilTarget,
    rawDrive: number
  ): ArenaTendrilMetric => {
    // Baseline floor guarantees clear pre-mission IDLE visibility while remaining strictly monotonic in rawDrive
    const intensity = round2(clamp01(0.32 + rawDrive * 0.68 + eventSurge));
    const thickness = round2(2.05 + intensity * 2.55);
    const pulseSpeed = round2(0.68 + intensity * 2.12);
    const packetCount = intensity >= 0.68 ? 3 : 2;
    return {
      target,
      intensity,
      thickness,
      pulseSpeed,
      packetCount,
      colorHex: palette.colorHex,
      secondaryHex: palette.secondaryHex,
    };
  };

  const chartDrive = priceVelocity * 0.65 + signalStrength * 0.35;
  const feedDrive = lessonActivity * 0.72 + priceVelocity * 0.28;
  const leaderboardDrive = rivalEquityDelta * 0.75 + lessonActivity * 0.25;
  const deckDrive = signalStrength * 0.75 + priceVelocity * 0.25;

  const compositeEnergy = clamp01(
    signalStrength * 0.25 +
      priceVelocity * 0.35 +
      rivalEquityDelta * 0.2 +
      lessonActivity * 0.2 +
      eventSurge
  );

  const corePulseSpeed = round2(0.65 + compositeEnergy * 2.05);
  const ringScale = round2(1 + compositeEnergy * 0.12);

  return {
    mode,
    colorHex: palette.colorHex,
    secondaryHex: palette.secondaryHex,
    rgbTuple: palette.rgbTuple,
    label: palette.label,
    sublabel:
      activeFlash === "STOP_LOSS"
        ? "Stop hit — paper equity protected"
        : palette.sublabel,
    shouldShake,
    isLocked,
    shockwaveKind,
    corePulseSpeed,
    ringScale,
    drivers: {
      signalStrength: round2(signalStrength),
      priceVelocity: round2(priceVelocity),
      rivalEquityDelta: round2(rivalEquityDelta),
      lessonActivity: round2(lessonActivity),
    },
    tendrils: {
      chart: makeTendril("chart", chartDrive),
      feed: makeTendril("feed", feedDrive),
      leaderboard: makeTendril("leaderboard", leaderboardDrive),
      deck: makeTendril("deck", deckDrive),
    },
  };
}
