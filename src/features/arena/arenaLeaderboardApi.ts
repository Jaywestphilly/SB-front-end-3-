/**
 * Stock Bloc: The Arena — Phase 2 Persistent Leaderboard Client API
 *
 * Thin fetch wrapper for /api/v1/arena/* endpoints.
 * Guest play never requires calls here to start or play; signed-in Firebase users
 * attach real Firebase ID tokens to save rank, reserve @handle, and claim guest runs.
 */

import type {
  ArenaActionTape,
  ArenaClaimedSummary,
} from "./arenaActionTape";
import type {
  AfterActionReport,
  ArenaScenarioId,
} from "./arenaSimulationEngine";
import type {
  ArenaLevelMetadata,
  ArenaLevelProgressState,
  ArenaStarEvaluation,
} from "./arenaLevels";

export type ArenaBoardType = "human" | "agent";

export interface ArenaLeaderboardRow {
  rank: number;
  participantId: string;
  participantType: ArenaBoardType;
  handle: string;
  modelLabel: string | null;
  verifiedSbIq: number;
  avgSbIq: number;
  grade: AfterActionReport["grade"];
  stopUsagePct: number;
  maxDrawdownPct: number;
  endingEquity: number;
  netPnlPct: number;
  verifiedRunsCount: number;
  scenariosClearedCount: number;
  bestRunId: string;
  receiptId: string;
  achievedAt: string;
  updatedAt: string;
}

export interface ArenaLeaderboardResponse {
  status: "ok";
  simulationOnly: true;
  board: ArenaBoardType;
  scenarioId: ArenaScenarioId | "all";
  totalParticipants: number;
  entries: ArenaLeaderboardRow[];
  rankingPolicy: {
    primaryMetric: string;
    rankedByEquity: boolean;
    disciplineCapMaxSbIq: number;
    summary: string;
  };
  agentPolicy: {
    dailyFreeRunsPerAgent: number;
    dailyFreeRunsPerIp: number;
    requiresX402Payment: boolean;
    submitEndpoint: string;
  };
}

export interface ArenaProfileSummary {
  participantId: string;
  participantType: ArenaBoardType;
  handle: string | null;
  bestSbIq: number;
  avgSbIq: number;
  bestGrade: AfterActionReport["grade"] | null;
  avgStopUsagePct: number;
  bestDrawdownPct: number;
  verifiedRunsCount: number;
  scenariosCleared: ArenaScenarioId[];
  bestRunId: string | null;
  latestReceiptId: string | null;
  claimedClientRunIds: string[];
  levelProgress?: ArenaLevelProgressState;
  updatedAt: string;
}

export interface ArenaMyProfileResponse {
  status: "ok";
  profile: ArenaProfileSummary | null;
  levelProgress?: ArenaLevelProgressState;
  rank: number | null;
  recentRuns: Array<{
    runId: string;
    scenarioId: ArenaScenarioId;
    scenarioName: string;
    sbIqScore: number;
    grade: AfterActionReport["grade"];
    endingEquity: number;
    netPnlPct: number;
    maxDrawdownPct: number;
    stopUsagePct: number;
    receiptId: string;
    createdAt: string;
  }>;
}

export interface ArenaDailyChallengeResponse {
  status: "ok";
  simulationOnly: true;
  dateUtc: string;
  resetAtUtc: string;
  challenge: ArenaLevelMetadata;
}

export interface ArenaSubmitRunResponse {
  status: "ok";
  duplicate?: boolean;
  board: "human";
  rank: number | null;
  run: {
    runId: string;
    handle: string;
    scenarioId: ArenaScenarioId;
    sbIqScore: number;
    grade: AfterActionReport["grade"];
    endingEquity: number;
    receiptId: string;
    starsEarned?: 0 | 1 | 2 | 3;
    passedLevel?: boolean;
  };
  profile: ArenaProfileSummary;
  levelProgress?: ArenaLevelProgressState;
  starEvaluation?: ArenaStarEvaluation;
  receipt: {
    receiptId: string;
    signature: string;
    payloadHash: string;
    deliveredAt: string;
  };
  verifyReceiptUrl: string;
}

export interface ArenaClaimGuestRunsResponse {
  status: "ok";
  board: "human";
  claimed: Array<{
    clientRunId: string | null;
    runId: string;
    scenarioId: ArenaScenarioId;
    sbIqScore: number;
    grade: AfterActionReport["grade"];
    starsEarned?: 0 | 1 | 2 | 3;
    receiptId: string;
  }>;
  skippedDuplicates: string[];
  rejected: Array<{
    index: number;
    clientRunId: string | null;
    code: string;
    error: string;
  }>;
  profile: ArenaProfileSummary | null;
  levelProgress?: ArenaLevelProgressState;
  rank: number | null;
}

export interface ArenaApiError {
  ok: false;
  status: number;
  code: string;
  error: string;
}

export type ArenaApiResult<T> = { ok: true; data: T } | ArenaApiError;

async function parseJsonResponse<T>(res: Response): Promise<ArenaApiResult<T>> {
  let payload: any = null;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }

  if (!res.ok) {
    return {
      ok: false,
      status: res.status,
      code: payload?.code || "REQUEST_FAILED",
      error: payload?.error || `Request failed (${res.status})`,
    };
  }

  return { ok: true, data: payload as T };
}

export async function fetchArenaLeaderboard(
  board: ArenaBoardType,
  scenarioId: ArenaScenarioId | "all" = "all",
  limit = 50
): Promise<ArenaApiResult<ArenaLeaderboardResponse>> {
  try {
    const params = new URLSearchParams({
      board,
      scenarioId,
      limit: String(limit),
    });
    const res = await fetch(`/api/v1/arena/leaderboard?${params.toString()}`, {
      method: "GET",
      headers: { Accept: "application/json" },
    });
    return await parseJsonResponse<ArenaLeaderboardResponse>(res);
  } catch {
    return {
      ok: false,
      status: 0,
      code: "NETWORK_ERROR",
      error: "Could not reach the Arena leaderboard API.",
    };
  }
}

export async function fetchMyArenaProfile(
  idToken: string
): Promise<ArenaApiResult<ArenaMyProfileResponse>> {
  try {
    const res = await fetch("/api/v1/arena/profile/me", {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${idToken}`,
      },
    });
    return await parseJsonResponse<ArenaMyProfileResponse>(res);
  } catch {
    return {
      ok: false,
      status: 0,
      code: "NETWORK_ERROR",
      error: "Could not load your Arena profile.",
    };
  }
}

export async function updateMyArenaHandle(
  idToken: string,
  handle: string
): Promise<
  ArenaApiResult<{ status: "ok"; profile: ArenaProfileSummary; rank: number | null }>
> {
  try {
    const res = await fetch("/api/v1/arena/profile/handle", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ handle }),
    });
    return await parseJsonResponse(res);
  } catch {
    return {
      ok: false,
      status: 0,
      code: "NETWORK_ERROR",
      error: "Could not save handle right now.",
    };
  }
}

export async function submitVerifiedHumanRun(
  idToken: string,
  payload: {
    actionTape: ArenaActionTape;
    claimedSummary?: ArenaClaimedSummary;
    handle?: string;
    clientRunId?: string;
  }
): Promise<ArenaApiResult<ArenaSubmitRunResponse>> {
  try {
    const res = await fetch("/api/v1/arena/runs", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(payload),
    });
    return await parseJsonResponse<ArenaSubmitRunResponse>(res);
  } catch {
    return {
      ok: false,
      status: 0,
      code: "NETWORK_ERROR",
      error: "Could not reach the Arena replay verifier.",
    };
  }
}

export async function claimGuestArenaRunsApi(
  idToken: string,
  payload: {
    handle?: string;
    runs: Array<{
      clientRunId: string;
      actionTape: ArenaActionTape;
      claimedSummary?: ArenaClaimedSummary;
    }>;
  }
): Promise<ArenaApiResult<ArenaClaimGuestRunsResponse>> {
  try {
    const res = await fetch("/api/v1/arena/runs/claim", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(payload),
    });
    return await parseJsonResponse<ArenaClaimGuestRunsResponse>(res);
  } catch {
    return {
      ok: false,
      status: 0,
      code: "NETWORK_ERROR",
      error: "Could not migrate guest runs right now.",
    };
  }
}

export async function fetchDailyArenaChallenge(): Promise<
  ArenaApiResult<ArenaDailyChallengeResponse>
> {
  try {
    const res = await fetch("/api/v1/arena/daily", {
      method: "GET",
      headers: { Accept: "application/json" },
    });
    return await parseJsonResponse<ArenaDailyChallengeResponse>(res);
  } catch {
    return {
      ok: false,
      status: 0,
      code: "NETWORK_ERROR",
      error: "Could not reach the Daily Challenge endpoint.",
    };
  }
}
