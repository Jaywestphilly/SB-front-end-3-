/**
 * Stock Bloc: The Arena — Deterministic Action Tape & Server Replay Anti-Cheat
 *
 * Pure, dependency-free module shared between the browser cockpit (recorder)
 * and the Express/Firestore server (anti-cheat verifier).
 *
 * Zero browser globals, zero mutations to arenaSimulationEngine math.
 * Every submitted score MUST match a fresh server-side replay from tick 0..endTick.
 */

import {
  ARENA_MISSION_DURATION_SECONDS,
  advanceMissionTick,
  computeAfterActionReport,
  computeMarkToMarketEquity,
  createInitialMissionState,
  executeMissionOrder,
  finalizeMission,
  type AfterActionReport,
  type ArenaScenarioId,
  type LocalOperatorRecord,
  type MissionState,
} from "./arenaSimulationEngine.js";
import {
  evaluateArenaRunStars,
  parseArenaScenarioId,
  type ArenaStarEvaluation,
  type ParsedArenaScenarioMeta,
} from "./arenaLevels.js";

export const ARENA_ACTION_TAPE_VERSION = 1 as const;
export const ARENA_MAX_TAPE_EVENTS = 250;

export const ARENA_ALLOWED_SIZES = [10, 25, 50, 75, 100] as const;
export const ARENA_ALLOWED_STOP_LOSSES: ReadonlyArray<number | null> = [
  null,
  1,
  2,
  3.5,
  5,
];
export const ARENA_ALLOWED_TAKE_PROFITS: ReadonlyArray<number | null> = [
  null,
  2,
  4,
  6,
  8,
];

export type ArenaTapeOrderAction = "BUY" | "SELL" | "HOLD" | "CLOSE";
export type ArenaEndReason = "TIMER" | "MANUAL";

export interface ArenaTapeConfigEvent {
  tick: number;
  kind: "CONFIG";
  sizePct: number;
  stopLossPct: number | null;
  takeProfitPct: number | null;
}

export interface ArenaTapeOrderEvent {
  tick: number;
  kind: "ORDER";
  action: ArenaTapeOrderAction;
}

export type ArenaActionTapeEvent = ArenaTapeConfigEvent | ArenaTapeOrderEvent;

export interface ArenaActionTape {
  version: typeof ARENA_ACTION_TAPE_VERSION;
  scenarioId: ArenaScenarioId;
  levelSeed?: number;
  endTick: number;
  endReason: ArenaEndReason;
  events: ArenaActionTapeEvent[];
}

export interface ArenaClaimedSummary {
  sbIqScore?: number;
  grade?: AfterActionReport["grade"];
  endingEquity?: number;
  finalReceiptHash?: string;
  levelSeed?: number;
  stars?: number;
}

export interface StoredLocalArenaRecord extends LocalOperatorRecord {
  clientRunId?: string;
  endingEquity?: number;
  actionTape?: ArenaActionTape;
  claimedServerRunId?: string;
  verifiedReceiptId?: string;
  recordedAt?: string;
  stars?: 0 | 1 | 2 | 3;
  levelNumber?: number | null;
  levelSeed?: number;
  dailyDateUtc?: string | null;
}

export const ARENA_RANKING_POLICY = {
  primaryMetric: "verified_sb_iq",
  rankedByEquity: false,
  disciplineCapMaxSbIq: 62,
  tieBreakers: [
    "bestSbIq_desc",
    "avgSbIq_desc",
    "stopUsagePct_desc",
    "bestDrawdownPct_asc",
    "verifiedRunsCount_desc",
    "achievedAt_asc",
  ],
  summary:
    "Ranked by server-verified SB IQ (stop-loss discipline, position sizing, target planning, and patience) — NOT raw fake equity. Unprotected or 75%+ YOLO bets remain capped at 62 SB IQ even if lucky.",
} as const;

const ALLOWED_SIZE_SET = new Set<number>(ARENA_ALLOWED_SIZES);
const ALLOWED_SL_SET = new Set<number | null>(ARENA_ALLOWED_STOP_LOSSES);
const ALLOWED_TP_SET = new Set<number | null>(ARENA_ALLOWED_TAKE_PROFITS);
const ALLOWED_ORDER_ACTIONS = new Set<string>(["BUY", "SELL", "HOLD", "CLOSE"]);

export type ReplayArenaTapeResult =
  | {
      ok: true;
      tape: ArenaActionTape;
      mission: MissionState;
      report: AfterActionReport;
      endingEquity: number;
      scenarioMeta: ParsedArenaScenarioMeta;
      starEvaluation: ArenaStarEvaluation;
    }
  | {
      ok: false;
      status: 400 | 422;
      code: "TAMPERED_ACTION_TAPE" | "TAMPERED_SCORE" | "TAMPERED_LEVEL_SEED";
      error: string;
      expected?: {
        sbIqScore: number;
        grade: AfterActionReport["grade"];
        endingEquity: number;
        finalReceiptHash: string;
        levelSeed?: number;
        stars?: number;
      };
      claimed?: ArenaClaimedSummary;
    };

export function isValidArenaScenarioId(value: unknown): value is ArenaScenarioId {
  return typeof value === "string" && parseArenaScenarioId(value) !== null;
}

/**
 * Strictly validates an untrusted action tape payload before deterministic replay.
 */
export function validateArenaActionTape(
  raw: unknown
): { ok: true; tape: ArenaActionTape } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "actionTape must be a JSON object." };
  }

  const candidate = raw as Record<string, unknown>;
  if (candidate.version !== ARENA_ACTION_TAPE_VERSION) {
    return {
      ok: false,
      error: `Unsupported actionTape.version (expected ${ARENA_ACTION_TAPE_VERSION}).`,
    };
  }

  if (!isValidArenaScenarioId(candidate.scenarioId)) {
    return { ok: false, error: "Unknown or invalid actionTape.scenarioId." };
  }

  if (candidate.levelSeed !== undefined) {
    if (
      typeof candidate.levelSeed !== "number" ||
      !Number.isInteger(candidate.levelSeed) ||
      candidate.levelSeed <= 0
    ) {
      return {
        ok: false,
        error: "actionTape.levelSeed must be a positive integer when provided.",
      };
    }
  }

  if (
    typeof candidate.endTick !== "number" ||
    !Number.isInteger(candidate.endTick) ||
    candidate.endTick < 0 ||
    candidate.endTick > ARENA_MISSION_DURATION_SECONDS
  ) {
    return {
      ok: false,
      error: `actionTape.endTick must be an integer between 0 and ${ARENA_MISSION_DURATION_SECONDS}.`,
    };
  }

  if (candidate.endReason !== "TIMER" && candidate.endReason !== "MANUAL") {
    return {
      ok: false,
      error: 'actionTape.endReason must be "TIMER" or "MANUAL".',
    };
  }

  if (
    candidate.endReason === "TIMER" &&
    candidate.endTick !== ARENA_MISSION_DURATION_SECONDS
  ) {
    return {
      ok: false,
      error: `TIMER completion requires endTick === ${ARENA_MISSION_DURATION_SECONDS}.`,
    };
  }

  if (!Array.isArray(candidate.events)) {
    return { ok: false, error: "actionTape.events must be an array." };
  }

  if (candidate.events.length > ARENA_MAX_TAPE_EVENTS) {
    return {
      ok: false,
      error: `actionTape.events exceeds max limit (${ARENA_MAX_TAPE_EVENTS}).`,
    };
  }

  const normalizedEvents: ArenaActionTapeEvent[] = [];
  let prevTick = 0;

  for (let i = 0; i < candidate.events.length; i++) {
    const item = candidate.events[i];
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      return { ok: false, error: `actionTape.events[${i}] must be an object.` };
    }
    const ev = item as Record<string, unknown>;
    if (
      typeof ev.tick !== "number" ||
      !Number.isInteger(ev.tick) ||
      ev.tick < 0 ||
      ev.tick > candidate.endTick
    ) {
      return {
        ok: false,
        error: `actionTape.events[${i}].tick (${String(ev.tick)}) is out of bounds [0, ${candidate.endTick}].`,
      };
    }
    if (ev.tick < prevTick) {
      return {
        ok: false,
        error: `actionTape.events[${i}].tick (${ev.tick}) is non-monotonic (previous tick ${prevTick}).`,
      };
    }
    prevTick = ev.tick;

    if (ev.kind === "CONFIG") {
      const sizePct = ev.sizePct;
      const stopLossPct = ev.stopLossPct === undefined ? null : ev.stopLossPct;
      const takeProfitPct =
        ev.takeProfitPct === undefined ? null : ev.takeProfitPct;

      if (typeof sizePct !== "number" || !ALLOWED_SIZE_SET.has(sizePct)) {
        return {
          ok: false,
          error: `actionTape.events[${i}].sizePct (${String(sizePct)}) is not an allowed Arena size.`,
        };
      }
      if (
        (stopLossPct !== null && typeof stopLossPct !== "number") ||
        !ALLOWED_SL_SET.has(stopLossPct as number | null)
      ) {
        return {
          ok: false,
          error: `actionTape.events[${i}].stopLossPct (${String(stopLossPct)}) is not an allowed Stop Loss.`,
        };
      }
      if (
        (takeProfitPct !== null && typeof takeProfitPct !== "number") ||
        !ALLOWED_TP_SET.has(takeProfitPct as number | null)
      ) {
        return {
          ok: false,
          error: `actionTape.events[${i}].takeProfitPct (${String(takeProfitPct)}) is not an allowed Take Profit.`,
        };
      }

      normalizedEvents.push({
        tick: ev.tick,
        kind: "CONFIG",
        sizePct,
        stopLossPct: stopLossPct as number | null,
        takeProfitPct: takeProfitPct as number | null,
      });
    } else if (ev.kind === "ORDER") {
      if (
        typeof ev.action !== "string" ||
        !ALLOWED_ORDER_ACTIONS.has(ev.action)
      ) {
        return {
          ok: false,
          error: `actionTape.events[${i}].action (${String(ev.action)}) is invalid.`,
        };
      }
      normalizedEvents.push({
        tick: ev.tick,
        kind: "ORDER",
        action: ev.action as ArenaTapeOrderAction,
      });
    } else {
      return {
        ok: false,
        error: `actionTape.events[${i}].kind (${String(ev.kind)}) must be "CONFIG" or "ORDER".`,
      };
    }
  }

  return {
    ok: true,
    tape: {
      version: ARENA_ACTION_TAPE_VERSION,
      scenarioId: candidate.scenarioId,
      ...(typeof candidate.levelSeed === "number"
        ? { levelSeed: candidate.levelSeed }
        : {}),
      endTick: candidate.endTick,
      endReason: candidate.endReason,
      events: normalizedEvents,
    },
  };
}

/**
 * Deterministically replays a validated action tape using the exact Arena engine
 * and strictly verifies level seed + claimed score/stars anti-cheat (`422`).
 */
export function replayArenaActionTape(
  rawTape: unknown,
  claimedSummary?: ArenaClaimedSummary | null
): ReplayArenaTapeResult {
  const validated = validateArenaActionTape(rawTape);
  if ("error" in validated) {
    return {
      ok: false,
      status: 400,
      code: "TAMPERED_ACTION_TAPE",
      error: validated.error,
    };
  }

  const tape = validated.tape;
  const scenarioMeta = parseArenaScenarioId(tape.scenarioId);
  if (!scenarioMeta || scenarioMeta.expectedSeed === null) {
    return {
      ok: false,
      status: 400,
      code: "TAMPERED_ACTION_TAPE",
      error: "Unable to resolve canonical seed for scenarioId.",
    };
  }

  // Strict server seed verification:
  // - For level / placement / daily runs, levelSeed MUST be present and match server seed.
  // - If levelSeed is supplied on any tape or claimedSummary, it MUST match server seed.
  const suppliedSeed = tape.levelSeed ?? claimedSummary?.levelSeed;
  if (
    scenarioMeta.mode !== "classic" &&
    suppliedSeed !== scenarioMeta.expectedSeed
  ) {
    return {
      ok: false,
      status: 422,
      code: "TAMPERED_LEVEL_SEED",
      error: `Level seed verification failed for ${tape.scenarioId}: supplied ${String(
        suppliedSeed ?? "missing"
      )} != canonical ${scenarioMeta.expectedSeed}.`,
      claimed: claimedSummary ?? undefined,
    };
  }
  if (
    suppliedSeed !== undefined &&
    suppliedSeed !== scenarioMeta.expectedSeed
  ) {
    return {
      ok: false,
      status: 422,
      code: "TAMPERED_LEVEL_SEED",
      error: `Seed mismatch for ${tape.scenarioId}: supplied ${suppliedSeed} != canonical ${scenarioMeta.expectedSeed}.`,
      claimed: claimedSummary ?? undefined,
    };
  }

  let state: MissionState = {
    ...createInitialMissionState(tape.scenarioId),
    status: "RUNNING",
  };

  let eventIdx = 0;
  for (let t = 0; t <= tape.endTick; t++) {
    while (
      eventIdx < tape.events.length &&
      tape.events[eventIdx].tick === t
    ) {
      const ev = tape.events[eventIdx];
      eventIdx += 1;
      if (state.status === "COMPLETED") break;

      if (ev.kind === "CONFIG") {
        state = {
          ...state,
          selectedSizePct: ev.sizePct,
          selectedStopLossPct: ev.stopLossPct,
          selectedTakeProfitPct: ev.takeProfitPct,
        };
      } else {
        state = executeMissionOrder(state, ev.action);
      }
    }

    if (t < tape.endTick && state.status !== "COMPLETED") {
      state = advanceMissionTick(state);
    }
  }

  if (state.status !== "COMPLETED") {
    state = finalizeMission(state, tape.endReason);
  }

  const report = computeAfterActionReport(state);
  const endingEquity = computeMarkToMarketEquity(state);
  const starEvaluation = evaluateArenaRunStars({
    scenarioId: tape.scenarioId,
    sbIqScore: report.sbIqScore,
    recklessProfitWarning: report.recklessProfitWarning,
    totalEntries: state.totalEntries,
    holdCount: state.holdCount,
    completedAtTick: state.tick,
  });

  if (claimedSummary && typeof claimedSummary === "object") {
    const mismatches: string[] = [];

    if (
      claimedSummary.sbIqScore !== undefined &&
      claimedSummary.sbIqScore !== report.sbIqScore
    ) {
      mismatches.push(
        `sbIqScore claimed ${claimedSummary.sbIqScore} != replayed ${report.sbIqScore}`
      );
    }

    if (
      claimedSummary.grade !== undefined &&
      claimedSummary.grade !== report.grade
    ) {
      mismatches.push(
        `grade claimed ${claimedSummary.grade} != replayed ${report.grade}`
      );
    }

    if (
      claimedSummary.endingEquity !== undefined &&
      (!Number.isFinite(claimedSummary.endingEquity) ||
        Math.abs(claimedSummary.endingEquity - endingEquity) > 0.05)
    ) {
      mismatches.push(
        `endingEquity claimed ${claimedSummary.endingEquity} != replayed ${endingEquity}`
      );
    }

    if (
      claimedSummary.finalReceiptHash !== undefined &&
      claimedSummary.finalReceiptHash !== report.finalReceiptHash
    ) {
      mismatches.push(
        `finalReceiptHash claimed ${claimedSummary.finalReceiptHash} != replayed ${report.finalReceiptHash}`
      );
    }

    if (
      claimedSummary.stars !== undefined &&
      claimedSummary.stars !== starEvaluation.stars
    ) {
      mismatches.push(
        `stars claimed ${claimedSummary.stars} != replayed ${starEvaluation.stars}`
      );
    }

    if (mismatches.length > 0) {
      return {
        ok: false,
        status: 422,
        code: "TAMPERED_SCORE",
        error: `Anti-cheat replay mismatch rejected: ${mismatches.join("; ")}.`,
        expected: {
          sbIqScore: report.sbIqScore,
          grade: report.grade,
          endingEquity,
          finalReceiptHash: report.finalReceiptHash,
          levelSeed: scenarioMeta.expectedSeed,
          stars: starEvaluation.stars,
        },
        claimed: claimedSummary,
      };
    }
  }

  return {
    ok: true,
    tape,
    mission: state,
    report,
    endingEquity,
    scenarioMeta,
    starEvaluation,
  };
}
