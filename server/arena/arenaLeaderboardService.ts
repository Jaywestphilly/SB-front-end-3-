/**
 * Stock Bloc: The Arena — Phase 2 Persistent Human vs. AI Agent Leaderboard Service
 *
 * - Strictly separates Humans (Firebase Auth ID token) vs. AI Agents (machine API).
 * - Server-side deterministic replay anti-cheat verifies EVERY run before ranking.
 * - Never trusts or persists client-supplied scores, grades, or equity.
 * - Signs every verified run with a real Ed25519 receipt via verifiedReceiptsService.
 * - Ranks strictly by Verified SB IQ (NOT raw fake equity).
 * - Enforces daily free rate limit for AI Agents (no x402 tournament yet).
 * - Supports post-login migration/claiming of local guest runs with replay verification + idempotency.
 * - Zero synthetic leaderboard records — honest empty boards until real verified runs exist.
 */

import crypto from 'crypto';
import { db, dbStoreInstance } from '../firebaseAdmin.js';
import {
  canonicalJsonStringify,
  issueVerifiedDeliveryReceipt,
  sha256Hex,
  type VerifiedDeliveryReceipt,
} from '../verifiedReceiptsService.js';
import {
  ARENA_RANKING_POLICY,
  isValidArenaScenarioId,
  replayArenaActionTape,
  type ArenaActionTape,
  type ArenaClaimedSummary,
} from '../../src/features/arena/arenaActionTape.js';
import {
  ARENA_SCENARIOS,
  type AfterActionReport,
  type ArenaScenarioId,
} from '../../src/features/arena/arenaSimulationEngine.js';
import {
  applyRunResultToLevelProgress,
  createDefaultArenaLevelProgress,
  getArenaLevelMetadata,
  getDailyScenarioId,
  getTodayUtcDateString,
  getYesterdayUtcDateString,
  parseArenaScenarioId,
  sanitizeArenaLevelProgress,
  type ArenaLevelMetadata,
  type ArenaLevelProgressState,
  type ArenaRunMode,
  type ArenaStarEvaluation,
  type ArenaTierId,
} from '../../src/features/arena/arenaLevels.js';

export type ArenaParticipantType = 'human' | 'agent';

export const ARENA_COLLECTIONS = {
  profiles: 'arena_profiles',
  handles: 'arena_handles',
  runs: 'arena_runs',
  leaderboard: 'arena_leaderboard',
  rateLimits: 'arena_rate_limits',
} as const;

const ARENA_PAYTO_WALLET =
  process.env.X402_PAYTO_WALLET || '0x6A6f526d8686D0c9edEfc65252e720bFa5eA5708';

const HANDLE_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9_-]{2,19}$/;
const AGENT_ID_REGEX = /^[a-zA-Z0-9._:-]{3,48}$/;

const RESERVED_HANDLES = new Set([
  'admin',
  'administrator',
  'root',
  'system',
  'stockbloc',
  'stock_bloc',
  'stock-bloc',
  'official',
  'support',
  'moderator',
  'mod',
  'aegis',
  'fomo',
  'paperhands',
  'paper_hands',
  'paper-hands',
  'diamondhands',
  'diamond_hands',
  'diamond-hands',
  'you',
  'guest',
  'anonymous',
  'null',
  'undefined',
  'api',
  'arena',
  'leaderboard',
  'human',
  'agent',
]);

const BLOCKED_HANDLE_SUBSTRINGS = [
  'fuck',
  'shit',
  'bitch',
  'cunt',
  'nigger',
  'faggot',
  'retard',
  'nazi',
  'hitler',
  'porn',
  'rape',
];

export interface ArenaScenarioBest {
  scenarioId: ArenaScenarioId;
  bestSbIq: number;
  bestGrade: AfterActionReport['grade'];
  bestRunId: string;
  endingEquity: number;
  netPnlPct: number;
  maxDrawdownPct: number;
  stopUsagePct: number;
  verifiedReceiptId: string;
  achievedAt: string;
}

export interface ArenaProfileRecord {
  participantId: string;
  participantType: ArenaParticipantType;
  ownerUid: string | null;
  agentId: string | null;
  handle: string | null;
  handleLower: string | null;
  modelLabel: string | null;
  isPublic: boolean;
  bio: string | null;
  bestSbIq: number;
  avgSbIq: number;
  totalSbIqSum: number;
  bestGrade: AfterActionReport['grade'] | null;
  avgStopUsagePct: number;
  totalStopUsageSum: number;
  bestDrawdownPct: number;
  verifiedRunsCount: number;
  scenariosCleared: ArenaScenarioId[];
  scenarioBests: Partial<Record<ArenaScenarioId, ArenaScenarioBest>>;
  bestRunId: string | null;
  latestReceiptId: string | null;
  claimedClientRunIds: string[];
  levelProgress: ArenaLevelProgressState;
  createdAt: string;
  updatedAt: string;
}

export interface ArenaVerifiedRunRecord {
  runId: string;
  participantId: string;
  participantType: ArenaParticipantType;
  ownerUid: string | null;
  agentId: string | null;
  handle: string;
  modelLabel: string | null;
  clientRunId: string | null;
  scenarioId: ArenaScenarioId;
  scenarioName: string;
  symbol: string;
  runMode?: ArenaRunMode;
  levelNumber?: number | null;
  tierId?: ArenaTierId | null;
  dailyDateUtc?: string | null;
  levelSeed?: number;
  starsEarned?: 0 | 1 | 2 | 3;
  passedLevel?: boolean;
  unlockedNextLevel?: number | null;
  placedTier?: ArenaTierId | null;
  sbIqScore: number;
  grade: AfterActionReport['grade'];
  endingEquity: number;
  netPnlDollar: number;
  netPnlPct: number;
  maxDrawdownPct: number;
  stopUsagePct: number;
  avgPositionSizePct: number;
  tradesCount: number;
  holdCount: number;
  recklessProfitWarning: boolean;
  disciplineCapActive: boolean;
  endTick: number;
  endReason: 'TIMER' | 'MANUAL';
  simLedgerHash: string;
  actionTapeHash: string;
  actionTape: ArenaActionTape;
  receiptId: string;
  receiptSignature: string;
  receiptPayloadHash: string;
  receipt: VerifiedDeliveryReceipt;
  verifiedByServerReplay: true;
  simulationOnly: true;
  createdAt: string;
}

export interface ArenaLeaderboardDoc {
  entryId: string;
  participantId: string;
  participantType: ArenaParticipantType;
  handle: string;
  modelLabel: string | null;
  bestSbIq: number;
  avgSbIq: number;
  bestGrade: AfterActionReport['grade'];
  stopUsagePct: number;
  bestDrawdownPct: number;
  bestEndingEquity: number;
  bestNetPnlPct: number;
  verifiedRunsCount: number;
  scenariosClearedCount: number;
  scenariosCleared: ArenaScenarioId[];
  scenarioBests: Partial<Record<ArenaScenarioId, ArenaScenarioBest>>;
  bestRunId: string;
  latestReceiptId: string;
  isPublic: boolean;
  achievedAt: string;
  updatedAt: string;
}

export interface RankedArenaLeaderboardEntry {
  rank: number;
  participantId: string;
  participantType: ArenaParticipantType;
  handle: string;
  modelLabel: string | null;
  verifiedSbIq: number;
  avgSbIq: number;
  grade: AfterActionReport['grade'];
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

export interface AgentRateLimitStatus {
  limit: number;
  used: number;
  remaining: number;
  ipLimit: number;
  ipUsed: number;
  ipRemaining: number;
  dayUtc: string;
  resetAtUtc: string;
  tier: 'free_daily_no_x402';
}

export function getAgentDailyLimit(): number {
  const parsed = Number(process.env.ARENA_AGENT_DAILY_LIMIT);
  if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 1000) return parsed;
  return 5;
}

export function getAgentIpDailyLimit(): number {
  const parsed = Number(process.env.ARENA_AGENT_IP_DAILY_LIMIT);
  if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 5000) return parsed;
  return 10;
}

function getUtcDayWindow(now: Date = new Date()): { dayUtc: string; resetAtUtc: string } {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const dayUtc = `${y}-${m}-${d}`;
  const nextMidnight = new Date(Date.UTC(y, now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0, 0));
  return { dayUtc, resetAtUtc: nextMidnight.toISOString() };
}

export function validateArenaHandle(raw: unknown): { ok: true; handle: string; handleLower: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Handle must be a string (3–20 letters, numbers, _ or -).' };
  }
  const trimmed = raw.trim().replace(/^@+/, '');
  if (!HANDLE_REGEX.test(trimmed)) {
    return {
      ok: false,
      error: 'Handle must be 3–20 characters, start with a letter or number, and use only letters, numbers, underscores, or hyphens.',
    };
  }
  const lower = trimmed.toLowerCase();
  if (RESERVED_HANDLES.has(lower)) {
    return { ok: false, error: `Handle "@${trimmed}" is reserved. Choose another handle.` };
  }
  for (const blocked of BLOCKED_HANDLE_SUBSTRINGS) {
    if (lower.includes(blocked)) {
      return { ok: false, error: 'Handle contains a disallowed term. Choose another handle.' };
    }
  }
  return { ok: true, handle: trimmed, handleLower: lower };
}

export function validateAgentId(raw: unknown): { ok: true; agentId: string; agentIdLower: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'agentId is required (3–48 characters: letters, numbers, ., _, :, -).' };
  }
  const trimmed = raw.trim();
  if (!AGENT_ID_REGEX.test(trimmed)) {
    return {
      ok: false,
      error: 'agentId must be 3–48 characters using only letters, numbers, dots, underscores, colons, or hyphens.',
    };
  }
  return { ok: true, agentId: trimmed, agentIdLower: trimmed.toLowerCase() };
}

function sanitizeModelLabel(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().replace(/\s+/g, ' ').slice(0, 48);
  return trimmed.length > 0 ? trimmed : null;
}

function humanParticipantId(uid: string): string {
  return `human__${uid}`;
}

function agentParticipantId(agentIdLower: string): string {
  return `agent__${agentIdLower}`;
}

function leaderboardDocId(participantType: ArenaParticipantType, participantId: string): string {
  return `${participantType}__${participantId}`;
}

function buildFallbackHumanHandle(uid: string): string {
  const hash = crypto.createHash('sha256').update(uid).digest('hex').slice(0, 8);
  return `pilot_${hash}`;
}

function compareRankedEntries(
  a: Omit<RankedArenaLeaderboardEntry, 'rank'>,
  b: Omit<RankedArenaLeaderboardEntry, 'rank'>
): number {
  // Primary sort: Verified SB IQ descending (NEVER raw equity!)
  if (b.verifiedSbIq !== a.verifiedSbIq) return b.verifiedSbIq - a.verifiedSbIq;
  if (b.avgSbIq !== a.avgSbIq) return b.avgSbIq - a.avgSbIq;
  if (b.stopUsagePct !== a.stopUsagePct) return b.stopUsagePct - a.stopUsagePct;
  if (a.maxDrawdownPct !== b.maxDrawdownPct) return a.maxDrawdownPct - b.maxDrawdownPct;
  if (b.verifiedRunsCount !== a.verifiedRunsCount) return b.verifiedRunsCount - a.verifiedRunsCount;
  return a.achievedAt.localeCompare(b.achievedAt);
}

function gradeFromSbIq(sbIq: number): AfterActionReport['grade'] {
  return sbIq >= 88 ? 'S' : sbIq >= 76 ? 'A' : sbIq >= 64 ? 'B' : sbIq >= 50 ? 'C' : 'D';
}

function createEmptyProfile(params: {
  participantId: string;
  participantType: ArenaParticipantType;
  ownerUid: string | null;
  agentId: string | null;
  handle: string | null;
  modelLabel: string | null;
  nowIso: string;
}): ArenaProfileRecord {
  return {
    participantId: params.participantId,
    participantType: params.participantType,
    ownerUid: params.ownerUid,
    agentId: params.agentId,
    handle: params.handle,
    handleLower: params.handle ? params.handle.toLowerCase() : null,
    modelLabel: params.modelLabel,
    isPublic: true,
    bio: null,
    bestSbIq: 0,
    avgSbIq: 0,
    totalSbIqSum: 0,
    bestGrade: null,
    avgStopUsagePct: 0,
    totalStopUsageSum: 0,
    bestDrawdownPct: 0,
    verifiedRunsCount: 0,
    scenariosCleared: [],
    scenarioBests: {},
    bestRunId: null,
    latestReceiptId: null,
    claimedClientRunIds: [],
    levelProgress: createDefaultArenaLevelProgress(params.nowIso),
    createdAt: params.nowIso,
    updatedAt: params.nowIso,
  };
}

function issueArenaRunReceipt(params: {
  endpoint: '/api/v1/arena/runs' | '/api/v1/arena/runs/claim' | '/api/v1/arena/agent/runs';
  runId: string;
  participantId: string;
  participantType: ArenaParticipantType;
  handle: string;
  modelLabel: string | null;
  tape: ArenaActionTape;
  actionTapeHash: string;
  report: AfterActionReport;
  endingEquity: number;
  verifiedAt: string;
  runMode?: ArenaRunMode;
  levelNumber?: number | null;
  tierId?: ArenaTierId | null;
  dailyDateUtc?: string | null;
  levelSeed?: number;
  starsEarned?: 0 | 1 | 2 | 3;
}): VerifiedDeliveryReceipt {
  const canonicalPayload = {
    schemaVersion: 'arena_verified_run_v1',
    simulationOnly: true,
    verifiedByServerReplay: true,
    runId: params.runId,
    participantId: params.participantId,
    participantType: params.participantType,
    handle: params.handle,
    ...(params.modelLabel ? { modelLabel: params.modelLabel } : {}),
    scenarioId: params.tape.scenarioId,
    scenarioName: params.report.scenarioName,
    symbol: params.report.symbol,
    ...(params.runMode && params.runMode !== 'classic'
      ? {
          runMode: params.runMode,
          ...(params.levelNumber != null ? { levelNumber: params.levelNumber } : {}),
          ...(params.tierId ? { tierId: params.tierId } : {}),
          ...(params.dailyDateUtc ? { dailyDateUtc: params.dailyDateUtc } : {}),
          ...(params.levelSeed != null ? { levelSeed: params.levelSeed } : {}),
          ...(params.starsEarned != null ? { starsEarned: params.starsEarned } : {}),
        }
      : {}),
    endTick: params.tape.endTick,
    endReason: params.tape.endReason,
    actionTapeHash: params.actionTapeHash,
    simLedgerHash: params.report.finalReceiptHash,
    sbIqScore: params.report.sbIqScore,
    grade: params.report.grade,
    endingEquity: params.endingEquity,
    netPnlDollar: params.report.netPnlDollar,
    netPnlPct: params.report.netPnlPct,
    maxDrawdownPct: params.report.maxDrawdownPct,
    stopUsagePct: params.report.stopUsagePct,
    avgPositionSizePct: params.report.avgPositionSizePct,
    tradesCount: params.report.tradesCount,
    holdCount: params.report.holdCount,
    recklessProfitWarning: params.report.recklessProfitWarning,
    verifiedAt: params.verifiedAt,
  };

  const rawPayload = canonicalJsonStringify(canonicalPayload);
  return issueVerifiedDeliveryReceipt({
    endpoint: params.endpoint,
    ticker: params.report.symbol,
    payer: `${params.participantType}:${params.participantId}`,
    payTo: ARENA_PAYTO_WALLET,
    amountUsd: 0,
    paymentTxHash: `arena_sim_free_${params.runId}`,
    rawPayload,
    parsedPayload: canonicalPayload,
    deliveredAt: params.verifiedAt,
    paidAt: params.verifiedAt,
    challengedAt: params.verifiedAt,
  });
}

function applyVerifiedRunToProfile(
  profile: ArenaProfileRecord,
  run: ArenaVerifiedRunRecord,
  clientRunId?: string | null
): { updatedProfile: ArenaProfileRecord; leaderboardDoc: ArenaLeaderboardDoc } {
  const prevCount = profile.verifiedRunsCount || 0;
  const nextCount = prevCount + 1;
  const nextSbIqSum = (profile.totalSbIqSum || 0) + run.sbIqScore;
  const nextStopSum = (profile.totalStopUsageSum || 0) + run.stopUsagePct;
  const nextAvgSbIq = Math.round((nextSbIqSum / nextCount) * 10) / 10;
  const nextAvgStop = Math.round(nextStopSum / nextCount);

  const isNewOverallBest =
    prevCount === 0 ||
    run.sbIqScore > profile.bestSbIq ||
    (run.sbIqScore === profile.bestSbIq && run.maxDrawdownPct < profile.bestDrawdownPct);

  const bestSbIq = isNewOverallBest ? run.sbIqScore : profile.bestSbIq;
  const bestGrade = isNewOverallBest ? run.grade : (profile.bestGrade ?? gradeFromSbIq(bestSbIq));
  const bestRunId = isNewOverallBest ? run.runId : (profile.bestRunId ?? run.runId);
  const bestDrawdownPct =
    prevCount === 0 ? run.maxDrawdownPct : Math.min(profile.bestDrawdownPct, run.maxDrawdownPct);

  const prevScenarioBests: Partial<Record<ArenaScenarioId, ArenaScenarioBest>> = {
    ...(profile.scenarioBests || {}),
  };
  const prevScBest = prevScenarioBests[run.scenarioId];
  if (
    !prevScBest ||
    run.sbIqScore > prevScBest.bestSbIq ||
    (run.sbIqScore === prevScBest.bestSbIq && run.maxDrawdownPct < prevScBest.maxDrawdownPct)
  ) {
    prevScenarioBests[run.scenarioId] = {
      scenarioId: run.scenarioId,
      bestSbIq: run.sbIqScore,
      bestGrade: run.grade,
      bestRunId: run.runId,
      endingEquity: run.endingEquity,
      netPnlPct: run.netPnlPct,
      maxDrawdownPct: run.maxDrawdownPct,
      stopUsagePct: run.stopUsagePct,
      verifiedReceiptId: run.receiptId,
      achievedAt: run.createdAt,
    };
  }

  const clearedSet = new Set<ArenaScenarioId>(profile.scenariosCleared || []);
  if (run.passedLevel === true) {
    clearedSet.add(run.scenarioId);
  }
  const scenariosCleared = Array.from(clearedSet);

  const claimedSet = new Set<string>(profile.claimedClientRunIds || []);
  if (clientRunId) claimedSet.add(clientRunId);
  const claimedClientRunIds = Array.from(claimedSet).slice(-100);

  const bestScenarioRec = Object.values(prevScenarioBests).find((s) => s?.bestRunId === bestRunId);

  const updatedProfile: ArenaProfileRecord = {
    ...profile,
    handle: run.handle,
    handleLower: run.handle.toLowerCase(),
    modelLabel: run.modelLabel ?? profile.modelLabel,
    bestSbIq,
    avgSbIq: nextAvgSbIq,
    totalSbIqSum: nextSbIqSum,
    bestGrade,
    avgStopUsagePct: nextAvgStop,
    totalStopUsageSum: nextStopSum,
    bestDrawdownPct,
    verifiedRunsCount: nextCount,
    scenariosCleared,
    scenarioBests: prevScenarioBests,
    bestRunId,
    latestReceiptId: run.receiptId,
    claimedClientRunIds,
    levelProgress: sanitizeArenaLevelProgress(profile.levelProgress),
    updatedAt: run.createdAt,
  };

  const leaderboardDoc: ArenaLeaderboardDoc = {
    entryId: leaderboardDocId(updatedProfile.participantType, updatedProfile.participantId),
    participantId: updatedProfile.participantId,
    participantType: updatedProfile.participantType,
    handle: run.handle,
    modelLabel: updatedProfile.modelLabel,
    bestSbIq,
    avgSbIq: nextAvgSbIq,
    bestGrade: bestGrade ?? run.grade,
    stopUsagePct: nextAvgStop,
    bestDrawdownPct,
    bestEndingEquity: bestScenarioRec?.endingEquity ?? run.endingEquity,
    bestNetPnlPct: bestScenarioRec?.netPnlPct ?? run.netPnlPct,
    verifiedRunsCount: nextCount,
    scenariosClearedCount: scenariosCleared.length,
    scenariosCleared,
    scenarioBests: prevScenarioBests,
    bestRunId,
    latestReceiptId: run.receiptId,
    isPublic: updatedProfile.isPublic !== false,
    achievedAt: isNewOverallBest ? run.createdAt : (bestScenarioRec?.achievedAt ?? run.createdAt),
    updatedAt: run.createdAt,
  };

  return { updatedProfile, leaderboardDoc };
}

/**
 * Reserves or verifies ownership of a handle atomically inside a Firestore transaction.
 */
async function reserveHandleInTx(
  tx: any,
  participantId: string,
  participantType: ArenaParticipantType,
  handle: string,
  oldHandleLower: string | null,
  nowIso: string
): Promise<{ ok: true } | { ok: false; code: 'HANDLE_TAKEN'; error: string }> {
  const newLower = handle.toLowerCase();
  const handleRef = db.collection(ARENA_COLLECTIONS.handles).doc(newLower);
  const snap = await tx.get(handleRef);
  if (snap?.exists) {
    const data = snap.data();
    if (data && data.participantId && data.participantId !== participantId) {
      return {
        ok: false,
        code: 'HANDLE_TAKEN',
        error: `Handle "@${handle}" is already claimed by another player or agent.`,
      };
    }
  }

  if (oldHandleLower && oldHandleLower !== newLower) {
    const oldRef = db.collection(ARENA_COLLECTIONS.handles).doc(oldHandleLower);
    const oldSnap = await tx.get(oldRef);
    if (oldSnap?.exists && oldSnap.data()?.participantId === participantId) {
      tx.delete(oldRef);
    }
  }

  tx.set(handleRef, {
    handle,
    handleLower: newLower,
    participantId,
    participantType,
    updatedAt: nowIso,
  });

  return { ok: true };
}

// ============================================================================
// PUBLIC LEADERBOARD QUERIES (STRICTLY SEPARATED HUMAN vs. AI AGENT BOARDS)
// ============================================================================

export async function getArenaLeaderboard(params: {
  board: ArenaParticipantType;
  scenarioId?: string | null;
  limit?: number;
}): Promise<{
  board: ArenaParticipantType;
  scenarioId: ArenaScenarioId | 'all';
  totalParticipants: number;
  entries: RankedArenaLeaderboardEntry[];
  rankingPolicy: typeof ARENA_RANKING_POLICY;
  availableScenarios: ReadonlyArray<{ id: ArenaScenarioId; name: string; symbol: string }>;
}> {
  const board: ArenaParticipantType = params.board === 'agent' ? 'agent' : 'human';
  const scenarioFilter: ArenaScenarioId | 'all' =
    params.scenarioId && params.scenarioId !== 'all' && isValidArenaScenarioId(params.scenarioId)
      ? params.scenarioId
      : 'all';
  const limit = Math.min(Math.max(Number(params.limit) || 50, 1), 100);

  // Single-field auto-indexed query — works on production Firestore with zero composite index setup
  const snap = await db
    .collection(ARENA_COLLECTIONS.leaderboard)
    .where('participantType', '==', board)
    .limit(250)
    .get();

  const rawEntries: Array<Omit<RankedArenaLeaderboardEntry, 'rank'>> = [];

  if (snap && Array.isArray(snap.docs)) {
    for (const doc of snap.docs) {
      const data = doc.data() as ArenaLeaderboardDoc | undefined;
      if (!data) continue;
      // Strict double-check board separation + public visibility
      if (data.participantType !== board) continue;
      if (data.isPublic === false) continue;
      if (!data.verifiedRunsCount || data.verifiedRunsCount <= 0) continue;

      if (scenarioFilter === 'all') {
        rawEntries.push({
          participantId: data.participantId,
          participantType: board,
          handle: data.handle,
          modelLabel: data.modelLabel ?? null,
          verifiedSbIq: data.bestSbIq,
          avgSbIq: data.avgSbIq,
          grade: data.bestGrade,
          stopUsagePct: data.stopUsagePct,
          maxDrawdownPct: data.bestDrawdownPct,
          endingEquity: data.bestEndingEquity,
          netPnlPct: data.bestNetPnlPct,
          verifiedRunsCount: data.verifiedRunsCount,
          scenariosClearedCount: data.scenariosClearedCount ?? (data.scenariosCleared?.length || 1),
          bestRunId: data.bestRunId,
          receiptId: data.latestReceiptId,
          achievedAt: data.achievedAt || data.updatedAt,
          updatedAt: data.updatedAt,
        });
      } else {
        const scBest = data.scenarioBests?.[scenarioFilter];
        if (!scBest) continue;
        rawEntries.push({
          participantId: data.participantId,
          participantType: board,
          handle: data.handle,
          modelLabel: data.modelLabel ?? null,
          verifiedSbIq: scBest.bestSbIq,
          avgSbIq: data.avgSbIq,
          grade: scBest.bestGrade,
          stopUsagePct: scBest.stopUsagePct,
          maxDrawdownPct: scBest.maxDrawdownPct,
          endingEquity: scBest.endingEquity,
          netPnlPct: scBest.netPnlPct,
          verifiedRunsCount: data.verifiedRunsCount,
          scenariosClearedCount: data.scenariosClearedCount ?? (data.scenariosCleared?.length || 1),
          bestRunId: scBest.bestRunId,
          receiptId: scBest.verifiedReceiptId,
          achievedAt: scBest.achievedAt,
          updatedAt: data.updatedAt,
        });
      }
    }
  }

  rawEntries.sort(compareRankedEntries);
  const totalParticipants = rawEntries.length;
  const entries: RankedArenaLeaderboardEntry[] = rawEntries
    .slice(0, limit)
    .map((entry, idx) => ({
      rank: idx + 1,
      ...entry,
    }));

  return {
    board,
    scenarioId: scenarioFilter,
    totalParticipants,
    entries,
    rankingPolicy: ARENA_RANKING_POLICY,
    availableScenarios: ARENA_SCENARIOS.map((s) => ({
      id: s.id,
      name: s.name,
      symbol: s.symbol,
    })),
  };
}

export async function getParticipantRank(
  board: ArenaParticipantType,
  participantId: string
): Promise<number | null> {
  const result = await getArenaLeaderboard({ board, scenarioId: 'all', limit: 250 });
  const match = result.entries.find((e) => e.participantId === participantId);
  return match ? match.rank : null;
}

// ============================================================================
// HUMAN PROFILE, HANDLE RESERVATION, RUN SUBMISSION & GUEST MIGRATION
// ============================================================================

export function getDailyArenaChallengeInfo(now: Date = new Date()): {
  dateUtc: string;
  resetAtUtc: string;
  challenge: ArenaLevelMetadata;
} {
  const { dayUtc, resetAtUtc } = getUtcDayWindow(now);
  const scenarioId = getDailyScenarioId(dayUtc);
  const challenge = getArenaLevelMetadata(scenarioId)!;
  return {
    dateUtc: dayUtc,
    resetAtUtc,
    challenge,
  };
}

export async function getHumanArenaProfile(uid: string): Promise<{
  profile: ArenaProfileRecord | null;
  levelProgress: ArenaLevelProgressState;
  rank: number | null;
  recentRuns: Array<Omit<ArenaVerifiedRunRecord, 'actionTape'>>;
  rankingPolicy: typeof ARENA_RANKING_POLICY;
}> {
  const participantId = humanParticipantId(uid);
  const profSnap = await db.collection(ARENA_COLLECTIONS.profiles).doc(participantId).get();
  const rawProfile = profSnap?.exists ? (profSnap.data() as ArenaProfileRecord) : null;
  const levelProgress = sanitizeArenaLevelProgress(rawProfile?.levelProgress);
  const profile = rawProfile ? { ...rawProfile, levelProgress } : null;

  const runsSnap = await db
    .collection(ARENA_COLLECTIONS.runs)
    .where('participantId', '==', participantId)
    .limit(50)
    .get();

  const recentRuns: Array<Omit<ArenaVerifiedRunRecord, 'actionTape'>> = [];
  if (runsSnap && Array.isArray(runsSnap.docs)) {
    for (const doc of runsSnap.docs) {
      const data = doc.data() as ArenaVerifiedRunRecord | undefined;
      if (!data) continue;
      const { actionTape: _tape, ...summary } = data;
      recentRuns.push(summary);
    }
  }
  recentRuns.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const rank =
    profile && profile.verifiedRunsCount > 0
      ? await getParticipantRank('human', participantId)
      : null;

  return {
    profile,
    levelProgress,
    rank,
    recentRuns: recentRuns.slice(0, 20),
    rankingPolicy: ARENA_RANKING_POLICY,
  };
}

export async function setHumanArenaHandle(
  uid: string,
  rawHandle: unknown
): Promise<
  | { ok: true; profile: ArenaProfileRecord; rank: number | null }
  | { ok: false; status: 400 | 409; code: 'INVALID_HANDLE' | 'HANDLE_TAKEN'; error: string }
> {
  const validated = validateArenaHandle(rawHandle);
  if ('error' in validated) {
    return { ok: false, status: 400, code: 'INVALID_HANDLE', error: validated.error };
  }

  const participantId = humanParticipantId(uid);
  const nowIso = new Date().toISOString();

  const txResult = await db.runTransaction(async (tx: any) => {
    const profileRef = db.collection(ARENA_COLLECTIONS.profiles).doc(participantId);
    const lbRef = db
      .collection(ARENA_COLLECTIONS.leaderboard)
      .doc(leaderboardDocId('human', participantId));

    const profSnap = await tx.get(profileRef);
    const lbSnap = await tx.get(lbRef);

    const existing: ArenaProfileRecord = profSnap?.exists
      ? (profSnap.data() as ArenaProfileRecord)
      : createEmptyProfile({
          participantId,
          participantType: 'human',
          ownerUid: uid,
          agentId: null,
          handle: null,
          modelLabel: null,
          nowIso,
        });

    const reserve = await reserveHandleInTx(
      tx,
      participantId,
      'human',
      validated.handle,
      existing.handleLower,
      nowIso
    );
    if ('error' in reserve) {
      return reserve;
    }

    const updatedProfile: ArenaProfileRecord = {
      ...existing,
      handle: validated.handle,
      handleLower: validated.handleLower,
      updatedAt: nowIso,
    };

    tx.set(profileRef, updatedProfile);
    if (lbSnap?.exists) {
      tx.set(
        lbRef,
        {
          ...(lbSnap.data() as ArenaLeaderboardDoc),
          handle: validated.handle,
          updatedAt: nowIso,
        },
        { merge: true }
      );
    }

    return { ok: true as const, profile: updatedProfile };
  });

  if ('error' in txResult) {
    return {
      ok: false,
      status: 409,
      code: 'HANDLE_TAKEN',
      error: txResult.error,
    };
  }

  const rank =
    txResult.profile.verifiedRunsCount > 0
      ? await getParticipantRank('human', participantId)
      : null;

  return { ok: true, profile: txResult.profile, rank };
}

export async function submitHumanArenaRun(params: {
  uid: string;
  actionTape: unknown;
  claimedSummary?: ArenaClaimedSummary | null;
  handle?: unknown;
  clientRunId?: string | null;
  endpoint?: '/api/v1/arena/runs' | '/api/v1/arena/runs/claim';
}): Promise<
  | {
      ok: true;
      duplicate?: boolean;
      run: ArenaVerifiedRunRecord;
      profile: ArenaProfileRecord;
      levelProgress: ArenaLevelProgressState;
      starEvaluation: ArenaStarEvaluation;
      rank: number | null;
      receipt: VerifiedDeliveryReceipt;
    }
  | {
      ok: false;
      status: 400 | 403 | 409 | 422;
      code:
        | 'TAMPERED_ACTION_TAPE'
        | 'TAMPERED_SCORE'
        | 'TAMPERED_LEVEL_SEED'
        | 'LEVEL_LOCKED'
        | 'INVALID_DAILY_DATE'
        | 'INVALID_HANDLE'
        | 'HANDLE_TAKEN';
      error: string;
      expected?: {
        sbIqScore: number;
        grade: AfterActionReport['grade'];
        endingEquity: number;
        finalReceiptHash: string;
        levelSeed?: number;
        stars?: number;
      };
      claimed?: ArenaClaimedSummary;
    }
> {
  // 1. Validate optional handle override BEFORE replay/transaction
  let requestedHandle: string | null = null;
  if (params.handle !== undefined && params.handle !== null && String(params.handle).trim() !== '') {
    const validatedHandle = validateArenaHandle(params.handle);
    if ('error' in validatedHandle) {
      return { ok: false, status: 400, code: 'INVALID_HANDLE', error: validatedHandle.error };
    }
    requestedHandle = validatedHandle.handle;
  }

  // 2. Deterministic server-side replay anti-cheat (hard-rejects tampered seeds/scores 422 & invalid tapes 400)
  const replayed = replayArenaActionTape(params.actionTape, params.claimedSummary);
  if ('error' in replayed) {
    return replayed;
  }

  // 2b. Daily Challenge UTC date window check (allow today or yesterday UTC grace window)
  if (replayed.scenarioMeta.mode === 'daily' && replayed.scenarioMeta.dailyDateUtc) {
    const todayUtc = getTodayUtcDateString();
    const yesterdayUtc = getYesterdayUtcDateString();
    if (
      replayed.scenarioMeta.dailyDateUtc !== todayUtc &&
      replayed.scenarioMeta.dailyDateUtc !== yesterdayUtc
    ) {
      return {
        ok: false,
        status: 422,
        code: 'INVALID_DAILY_DATE',
        error: `Daily Challenge date ${replayed.scenarioMeta.dailyDateUtc} is outside the active UTC window (${yesterdayUtc}–${todayUtc}).`,
      };
    }
  }

  const participantId = humanParticipantId(params.uid);
  const normalizedClientRunId =
    typeof params.clientRunId === 'string' && params.clientRunId.trim().length > 0
      ? params.clientRunId.trim().slice(0, 96)
      : null;
  const nowIso = new Date().toISOString();
  const actionTapeHash = sha256Hex(canonicalJsonStringify(replayed.tape));
  const runId = `arun_${crypto.randomBytes(10).toString('hex')}`;
  const endpoint = params.endpoint || '/api/v1/arena/runs';

  // 3. Atomic Firestore transaction: unlock check + handle check + dedupe + receipt issuance + profile/progress & Human leaderboard update
  const txResult = await db.runTransaction(async (tx: any) => {
    const profileRef = db.collection(ARENA_COLLECTIONS.profiles).doc(participantId);
    const lbRef = db
      .collection(ARENA_COLLECTIONS.leaderboard)
      .doc(leaderboardDocId('human', participantId));

    const profSnap = await tx.get(profileRef);
    const existingRaw: ArenaProfileRecord = profSnap?.exists
      ? (profSnap.data() as ArenaProfileRecord)
      : createEmptyProfile({
          participantId,
          participantType: 'human',
          ownerUid: params.uid,
          agentId: null,
          handle: null,
          modelLabel: null,
          nowIso,
        });
    const currentLevelProgress = sanitizeArenaLevelProgress(existingRaw.levelProgress);
    const existing: ArenaProfileRecord = {
      ...existingRaw,
      levelProgress: currentLevelProgress,
    };

    // Idempotent dedupe for migrated guest runs
    if (
      normalizedClientRunId &&
      Array.isArray(existing.claimedClientRunIds) &&
      existing.claimedClientRunIds.includes(normalizedClientRunId)
    ) {
      return {
        ok: true as const,
        duplicate: true as const,
        profile: existing,
        levelProgress: currentLevelProgress,
      };
    }

    // Sequential unlock anti-cheat for campaign levels 1..400
    if (
      replayed.scenarioMeta.mode === 'level' &&
      replayed.scenarioMeta.levelNumber !== null &&
      replayed.scenarioMeta.levelNumber > currentLevelProgress.highestUnlockedLevel
    ) {
      return {
        ok: false as const,
        code: 'LEVEL_LOCKED' as const,
        error: `Level ${replayed.scenarioMeta.levelNumber} is locked. Highest unlocked level is ${currentLevelProgress.highestUnlockedLevel}. Clear prior levels or pass the Placement Trial first.`,
      };
    }

    const effectiveHandle =
      requestedHandle || existing.handle || buildFallbackHumanHandle(params.uid);

    // Reserve or confirm handle ownership atomically
    if (requestedHandle || !existing.handleLower) {
      const reserve = await reserveHandleInTx(
        tx,
        participantId,
        'human',
        effectiveHandle,
        existing.handleLower,
        nowIso
      );
      if (!reserve.ok) {
        return reserve;
      }
    }

    const receipt = issueArenaRunReceipt({
      endpoint,
      runId,
      participantId,
      participantType: 'human',
      handle: effectiveHandle,
      modelLabel: null,
      tape: replayed.tape,
      actionTapeHash,
      report: replayed.report,
      endingEquity: replayed.endingEquity,
      verifiedAt: nowIso,
      runMode: replayed.scenarioMeta.mode,
      levelNumber: replayed.scenarioMeta.levelNumber,
      tierId: replayed.scenarioMeta.tierId,
      dailyDateUtc: replayed.scenarioMeta.dailyDateUtc,
      levelSeed: replayed.scenarioMeta.expectedSeed ?? undefined,
      starsEarned: replayed.starEvaluation.stars,
    });

    const { progress: nextLevelProgress } = applyRunResultToLevelProgress(
      currentLevelProgress,
      {
        scenarioId: replayed.tape.scenarioId,
        sbIqScore: replayed.report.sbIqScore,
        grade: replayed.report.grade,
        recklessProfitWarning: replayed.report.recklessProfitWarning,
        totalEntries: replayed.mission.totalEntries,
        holdCount: replayed.mission.holdCount,
        completedAtTick: replayed.mission.tick,
        receiptId: receipt.receiptId,
        verified: true,
        nowIso,
      }
    );

    const runRecord: ArenaVerifiedRunRecord = {
      runId,
      participantId,
      participantType: 'human',
      ownerUid: params.uid,
      agentId: null,
      handle: effectiveHandle,
      modelLabel: null,
      clientRunId: normalizedClientRunId,
      scenarioId: replayed.tape.scenarioId,
      scenarioName: replayed.report.scenarioName,
      symbol: replayed.report.symbol,
      runMode: replayed.scenarioMeta.mode,
      levelNumber: replayed.scenarioMeta.levelNumber,
      tierId: replayed.scenarioMeta.tierId,
      dailyDateUtc: replayed.scenarioMeta.dailyDateUtc,
      levelSeed: replayed.scenarioMeta.expectedSeed ?? undefined,
      starsEarned: replayed.starEvaluation.stars,
      passedLevel: replayed.starEvaluation.passed,
      unlockedNextLevel: replayed.starEvaluation.unlockedNextLevel,
      placedTier: replayed.starEvaluation.placedTier,
      sbIqScore: replayed.report.sbIqScore,
      grade: replayed.report.grade,
      endingEquity: replayed.endingEquity,
      netPnlDollar: replayed.report.netPnlDollar,
      netPnlPct: replayed.report.netPnlPct,
      maxDrawdownPct: replayed.report.maxDrawdownPct,
      stopUsagePct: replayed.report.stopUsagePct,
      avgPositionSizePct: replayed.report.avgPositionSizePct,
      tradesCount: replayed.report.tradesCount,
      holdCount: replayed.report.holdCount,
      recklessProfitWarning: replayed.report.recklessProfitWarning,
      disciplineCapActive:
        replayed.mission.totalEntries > 0 &&
        (replayed.report.stopUsagePct < 50 || replayed.mission.oversizedEntries > 0),
      endTick: replayed.tape.endTick,
      endReason: replayed.tape.endReason,
      simLedgerHash: replayed.report.finalReceiptHash,
      actionTapeHash,
      actionTape: replayed.tape,
      receiptId: receipt.receiptId,
      receiptSignature: receipt.signature,
      receiptPayloadHash: receipt.payloadHash,
      receipt,
      verifiedByServerReplay: true,
      simulationOnly: true,
      createdAt: nowIso,
    };

    const { updatedProfile: baseUpdatedProfile, leaderboardDoc } = applyVerifiedRunToProfile(
      existing,
      runRecord,
      normalizedClientRunId
    );
    const updatedProfile: ArenaProfileRecord = {
      ...baseUpdatedProfile,
      levelProgress: nextLevelProgress,
    };

    tx.set(db.collection(ARENA_COLLECTIONS.runs).doc(runId), runRecord);
    tx.set(profileRef, updatedProfile);
    tx.set(lbRef, leaderboardDoc);

    return {
      ok: true as const,
      duplicate: false as const,
      run: runRecord,
      profile: updatedProfile,
      levelProgress: nextLevelProgress,
      receipt,
    };
  });

  if (!txResult.ok) {
    if (txResult.code === 'LEVEL_LOCKED') {
      return {
        ok: false,
        status: 403,
        code: 'LEVEL_LOCKED',
        error: txResult.error,
      };
    }
    return {
      ok: false,
      status: 409,
      code: 'HANDLE_TAKEN',
      error: txResult.error,
    };
  }

  const rank = await getParticipantRank('human', participantId);

  if (txResult.duplicate) {
    // Look up previously saved run with matching clientRunId if available
    const existingSnap = await db
      .collection(ARENA_COLLECTIONS.runs)
      .where('participantId', '==', participantId)
      .limit(50)
      .get();
    const matchedRun = existingSnap?.docs
      ?.map((d: any) => d.data() as ArenaVerifiedRunRecord)
      .find((r: ArenaVerifiedRunRecord) => r.clientRunId === normalizedClientRunId);

    if (matchedRun) {
      return {
        ok: true,
        duplicate: true,
        run: matchedRun,
        profile: txResult.profile,
        levelProgress: txResult.levelProgress,
        starEvaluation: replayed.starEvaluation,
        rank,
        receipt: matchedRun.receipt,
      };
    }
  }

  return {
    ok: true,
    duplicate: false,
    run: (txResult as any).run,
    profile: txResult.profile,
    levelProgress: txResult.levelProgress,
    starEvaluation: replayed.starEvaluation,
    rank,
    receipt: (txResult as any).receipt,
  };
}

export async function claimGuestArenaRuns(params: {
  uid: string;
  handle?: unknown;
  runs: Array<{
    clientRunId?: string;
    actionTape: unknown;
    claimedSummary?: ArenaClaimedSummary | null;
  }>;
}): Promise<
  | {
      ok: true;
      claimed: Array<{
        clientRunId: string | null;
        runId: string;
        scenarioId: ArenaScenarioId;
        sbIqScore: number;
        grade: AfterActionReport['grade'];
        starsEarned: 0 | 1 | 2 | 3;
        receiptId: string;
      }>;
      skippedDuplicates: string[];
      rejected: Array<{
        index: number;
        clientRunId: string | null;
        code: string;
        error: string;
      }>;
      profile: ArenaProfileRecord | null;
      levelProgress: ArenaLevelProgressState;
      rank: number | null;
    }
  | { ok: false; status: 400 | 409; code: string; error: string }
> {
  if (!Array.isArray(params.runs) || params.runs.length === 0) {
    return {
      ok: false,
      status: 400,
      code: 'EMPTY_CLAIM_BATCH',
      error: 'Provide at least 1 guest run to claim.',
    };
  }

  if (params.runs.length > 25) {
    return {
      ok: false,
      status: 400,
      code: 'CLAIM_BATCH_TOO_LARGE',
      error: 'At most 25 guest runs may be claimed per request.',
    };
  }

  // Reserve optional handle up front so handle errors surface cleanly
  if (params.handle !== undefined && params.handle !== null && String(params.handle).trim() !== '') {
    const handleRes = await setHumanArenaHandle(params.uid, params.handle);
    if ('error' in handleRes) {
      return handleRes;
    }
  }

  // Sort indexed guest runs so Placement Trial claims first, then levels in ascending order,
  // ensuring valid sequential local unlocks claim smoothly without false LEVEL_LOCKED errors.
  const indexedRuns = params.runs.map((item, originalIndex) => {
    const scenarioId =
      item?.actionTape &&
      typeof item.actionTape === 'object' &&
      typeof (item.actionTape as any).scenarioId === 'string'
        ? (item.actionTape as any).scenarioId
        : '';
    const parsed = parseArenaScenarioId(scenarioId);
    const sortWeight =
      parsed?.mode === 'placement'
        ? 0
        : parsed?.mode === 'level'
        ? 10 + (parsed.levelNumber ?? 999)
        : 1000 + originalIndex;
    return { item, originalIndex, sortWeight };
  });
  indexedRuns.sort((a, b) => a.sortWeight - b.sortWeight);

  const claimed: Array<{
    clientRunId: string | null;
    runId: string;
    scenarioId: ArenaScenarioId;
    sbIqScore: number;
    grade: AfterActionReport['grade'];
    starsEarned: 0 | 1 | 2 | 3;
    receiptId: string;
  }> = [];
  const skippedDuplicates: string[] = [];
  const rejected: Array<{
    index: number;
    clientRunId: string | null;
    code: string;
    error: string;
  }> = [];

  let latestProfile: ArenaProfileRecord | null = null;
  let latestLevelProgress: ArenaLevelProgressState = createDefaultArenaLevelProgress();
  let latestRank: number | null = null;

  for (const { item, originalIndex } of indexedRuns) {
    const clientRunId =
      typeof item?.clientRunId === 'string' && item.clientRunId.trim().length > 0
        ? item.clientRunId.trim().slice(0, 96)
        : `guest_claim_${originalIndex}_${Date.now()}`;

    const res = await submitHumanArenaRun({
      uid: params.uid,
      actionTape: item?.actionTape,
      claimedSummary: item?.claimedSummary,
      clientRunId,
      endpoint: '/api/v1/arena/runs/claim',
    });

    if ('error' in res) {
      rejected.push({
        index: originalIndex,
        clientRunId,
        code: res.code,
        error: res.error,
      });
      continue;
    }

    latestProfile = res.profile;
    latestLevelProgress = res.levelProgress;
    latestRank = res.rank;

    if (res.duplicate) {
      skippedDuplicates.push(clientRunId);
    } else {
      claimed.push({
        clientRunId,
        runId: res.run.runId,
        scenarioId: res.run.scenarioId,
        sbIqScore: res.run.sbIqScore,
        grade: res.run.grade,
        starsEarned: res.starEvaluation.stars,
        receiptId: res.receipt.receiptId,
      });
    }
  }

  if (!latestProfile) {
    const fetched = await getHumanArenaProfile(params.uid);
    latestProfile = fetched.profile;
    latestLevelProgress = fetched.levelProgress;
    latestRank = fetched.rank;
  }

  return {
    ok: true,
    claimed,
    skippedDuplicates,
    rejected,
    profile: latestProfile,
    levelProgress: latestLevelProgress,
    rank: latestRank,
  };
}

// ============================================================================
// AI AGENT RUN SUBMISSION (FREE DAILY RATE LIMIT — NO x402 TOURNAMENT YET)
// ============================================================================

export async function submitAgentArenaRun(params: {
  agentId: unknown;
  handle: unknown;
  modelLabel?: unknown;
  actionTape: unknown;
  claimedSummary?: ArenaClaimedSummary | null;
  clientIp: string;
}): Promise<
  | {
      ok: true;
      run: ArenaVerifiedRunRecord;
      profile: ArenaProfileRecord;
      rank: number | null;
      receipt: VerifiedDeliveryReceipt;
      rateLimit: AgentRateLimitStatus;
    }
  | {
      ok: false;
      status: 400 | 409 | 422 | 429;
      code:
        | 'INVALID_AGENT_ID'
        | 'INVALID_HANDLE'
        | 'HANDLE_TAKEN'
        | 'TAMPERED_ACTION_TAPE'
        | 'TAMPERED_SCORE'
        | 'TAMPERED_LEVEL_SEED'
        | 'RATE_LIMIT_EXCEEDED';
      error: string;
      rateLimit?: AgentRateLimitStatus;
      expected?: {
        sbIqScore: number;
        grade: AfterActionReport['grade'];
        endingEquity: number;
        finalReceiptHash: string;
        levelSeed?: number;
        stars?: number;
      };
      claimed?: ArenaClaimedSummary;
    }
> {
  const validAgent = validateAgentId(params.agentId);
  if ('error' in validAgent) {
    return { ok: false, status: 400, code: 'INVALID_AGENT_ID', error: validAgent.error };
  }

  const validHandle = validateArenaHandle(params.handle);
  if ('error' in validHandle) {
    return { ok: false, status: 400, code: 'INVALID_HANDLE', error: validHandle.error };
  }

  const modelLabel = sanitizeModelLabel(params.modelLabel);
  const participantId = agentParticipantId(validAgent.agentIdLower);
  const agentLimit = getAgentDailyLimit();
  const ipLimit = getAgentIpDailyLimit();
  const { dayUtc, resetAtUtc } = getUtcDayWindow();
  const ipHash = sha256Hex(params.clientIp || 'unknown').slice(0, 20);
  const agentRateDocId = `agent_day__${validAgent.agentIdLower}__${dayUtc}`;
  const ipRateDocId = `ip_day__${ipHash}__${dayUtc}`;

  // 1. Pre-check daily free rate limit BEFORE running replay CPU work
  const [preAgentSnap, preIpSnap] = await Promise.all([
    db.collection(ARENA_COLLECTIONS.rateLimits).doc(agentRateDocId).get(),
    db.collection(ARENA_COLLECTIONS.rateLimits).doc(ipRateDocId).get(),
  ]);
  const preAgentUsed = preAgentSnap?.exists ? Number(preAgentSnap.data()?.count || 0) : 0;
  const preIpUsed = preIpSnap?.exists ? Number(preIpSnap.data()?.count || 0) : 0;

  if (preAgentUsed >= agentLimit || preIpUsed >= ipLimit) {
    const rateLimit: AgentRateLimitStatus = {
      limit: agentLimit,
      used: preAgentUsed,
      remaining: Math.max(0, agentLimit - preAgentUsed),
      ipLimit,
      ipUsed: preIpUsed,
      ipRemaining: Math.max(0, ipLimit - preIpUsed),
      dayUtc,
      resetAtUtc,
      tier: 'free_daily_no_x402',
    };
    return {
      ok: false,
      status: 429,
      code: 'RATE_LIMIT_EXCEEDED',
      error:
        preAgentUsed >= agentLimit
          ? `Daily free AI Agent Arena limit reached (${agentLimit} verified runs per UTC day). Resets at ${resetAtUtc}.`
          : `Daily free IP submission limit reached (${ipLimit} agent runs per UTC day). Resets at ${resetAtUtc}.`,
      rateLimit,
    };
  }

  // 2. Deterministic server-side replay anti-cheat (hard-rejects tampered scores 422 & invalid tapes 400)
  const replayed = replayArenaActionTape(params.actionTape, params.claimedSummary);
  if ('error' in replayed) {
    return replayed;
  }

  const nowIso = new Date().toISOString();
  const actionTapeHash = sha256Hex(canonicalJsonStringify(replayed.tape));
  const runId = `arun_${crypto.randomBytes(10).toString('hex')}`;

  // 3. Atomic Firestore transaction: re-verify quota + reserve handle + write run, profile & Agent board
  const txResult = await db.runTransaction(async (tx: any) => {
    const agentRateRef = db.collection(ARENA_COLLECTIONS.rateLimits).doc(agentRateDocId);
    const ipRateRef = db.collection(ARENA_COLLECTIONS.rateLimits).doc(ipRateDocId);
    const profileRef = db.collection(ARENA_COLLECTIONS.profiles).doc(participantId);
    const lbRef = db
      .collection(ARENA_COLLECTIONS.leaderboard)
      .doc(leaderboardDocId('agent', participantId));

    const [agentRateSnap, ipRateSnap, profSnap] = await Promise.all([
      tx.get(agentRateRef),
      tx.get(ipRateRef),
      tx.get(profileRef),
    ]);

    const currentAgentUsed = agentRateSnap?.exists ? Number(agentRateSnap.data()?.count || 0) : 0;
    const currentIpUsed = ipRateSnap?.exists ? Number(ipRateSnap.data()?.count || 0) : 0;

    if (currentAgentUsed >= agentLimit || currentIpUsed >= ipLimit) {
      return {
        ok: false as const,
        code: 'RATE_LIMIT_EXCEEDED' as const,
        rateLimit: {
          limit: agentLimit,
          used: currentAgentUsed,
          remaining: Math.max(0, agentLimit - currentAgentUsed),
          ipLimit,
          ipUsed: currentIpUsed,
          ipRemaining: Math.max(0, ipLimit - currentIpUsed),
          dayUtc,
          resetAtUtc,
          tier: 'free_daily_no_x402' as const,
        },
        error:
          currentAgentUsed >= agentLimit
            ? `Daily free AI Agent Arena limit reached (${agentLimit} verified runs per UTC day). Resets at ${resetAtUtc}.`
            : `Daily free IP submission limit reached (${ipLimit} agent runs per UTC day). Resets at ${resetAtUtc}.`,
      };
    }

    const existing: ArenaProfileRecord = profSnap?.exists
      ? (profSnap.data() as ArenaProfileRecord)
      : createEmptyProfile({
          participantId,
          participantType: 'agent',
          ownerUid: null,
          agentId: validAgent.agentId,
          handle: null,
          modelLabel,
          nowIso,
        });

    const reserve = await reserveHandleInTx(
      tx,
      participantId,
      'agent',
      validHandle.handle,
      existing.handleLower,
      nowIso
    );
    if (!reserve.ok) {
      return reserve;
    }

    const receipt = issueArenaRunReceipt({
      endpoint: '/api/v1/arena/agent/runs',
      runId,
      participantId,
      participantType: 'agent',
      handle: validHandle.handle,
      modelLabel: modelLabel ?? existing.modelLabel,
      tape: replayed.tape,
      actionTapeHash,
      report: replayed.report,
      endingEquity: replayed.endingEquity,
      verifiedAt: nowIso,
      runMode: replayed.scenarioMeta.mode,
      levelNumber: replayed.scenarioMeta.levelNumber,
      tierId: replayed.scenarioMeta.tierId,
      dailyDateUtc: replayed.scenarioMeta.dailyDateUtc,
      levelSeed: replayed.scenarioMeta.expectedSeed ?? undefined,
      starsEarned: replayed.starEvaluation.stars,
    });

    const runRecord: ArenaVerifiedRunRecord = {
      runId,
      participantId,
      participantType: 'agent',
      ownerUid: null,
      agentId: validAgent.agentId,
      handle: validHandle.handle,
      modelLabel: modelLabel ?? existing.modelLabel,
      clientRunId: null,
      scenarioId: replayed.tape.scenarioId,
      scenarioName: replayed.report.scenarioName,
      symbol: replayed.report.symbol,
      runMode: replayed.scenarioMeta.mode,
      levelNumber: replayed.scenarioMeta.levelNumber,
      tierId: replayed.scenarioMeta.tierId,
      dailyDateUtc: replayed.scenarioMeta.dailyDateUtc,
      levelSeed: replayed.scenarioMeta.expectedSeed ?? undefined,
      starsEarned: replayed.starEvaluation.stars,
      passedLevel: replayed.starEvaluation.passed,
      unlockedNextLevel: replayed.starEvaluation.unlockedNextLevel,
      placedTier: replayed.starEvaluation.placedTier,
      sbIqScore: replayed.report.sbIqScore,
      grade: replayed.report.grade,
      endingEquity: replayed.endingEquity,
      netPnlDollar: replayed.report.netPnlDollar,
      netPnlPct: replayed.report.netPnlPct,
      maxDrawdownPct: replayed.report.maxDrawdownPct,
      stopUsagePct: replayed.report.stopUsagePct,
      avgPositionSizePct: replayed.report.avgPositionSizePct,
      tradesCount: replayed.report.tradesCount,
      holdCount: replayed.report.holdCount,
      recklessProfitWarning: replayed.report.recklessProfitWarning,
      disciplineCapActive:
        replayed.mission.totalEntries > 0 &&
        (replayed.report.stopUsagePct < 50 || replayed.mission.oversizedEntries > 0),
      endTick: replayed.tape.endTick,
      endReason: replayed.tape.endReason,
      simLedgerHash: replayed.report.finalReceiptHash,
      actionTapeHash,
      actionTape: replayed.tape,
      receiptId: receipt.receiptId,
      receiptSignature: receipt.signature,
      receiptPayloadHash: receipt.payloadHash,
      receipt,
      verifiedByServerReplay: true,
      simulationOnly: true,
      createdAt: nowIso,
    };

    const { updatedProfile, leaderboardDoc } = applyVerifiedRunToProfile(existing, runRecord);

    const nextAgentUsed = currentAgentUsed + 1;
    const nextIpUsed = currentIpUsed + 1;

    tx.set(agentRateRef, {
      bucketKey: agentRateDocId,
      scope: 'agent',
      agentId: validAgent.agentIdLower,
      dayUtc,
      count: nextAgentUsed,
      updatedAt: nowIso,
    });
    tx.set(ipRateRef, {
      bucketKey: ipRateDocId,
      scope: 'ip',
      ipHash,
      dayUtc,
      count: nextIpUsed,
      updatedAt: nowIso,
    });
    tx.set(db.collection(ARENA_COLLECTIONS.runs).doc(runId), runRecord);
    tx.set(profileRef, updatedProfile);
    tx.set(lbRef, leaderboardDoc);

    return {
      ok: true as const,
      run: runRecord,
      profile: updatedProfile,
      receipt,
      rateLimit: {
        limit: agentLimit,
        used: nextAgentUsed,
        remaining: Math.max(0, agentLimit - nextAgentUsed),
        ipLimit,
        ipUsed: nextIpUsed,
        ipRemaining: Math.max(0, ipLimit - nextIpUsed),
        dayUtc,
        resetAtUtc,
        tier: 'free_daily_no_x402' as const,
      },
    };
  });

  if (!txResult.ok) {
    if (txResult.code === 'RATE_LIMIT_EXCEEDED') {
      return {
        ok: false,
        status: 429,
        code: 'RATE_LIMIT_EXCEEDED',
        error: txResult.error,
        rateLimit: txResult.rateLimit,
      };
    }
    return {
      ok: false,
      status: 409,
      code: 'HANDLE_TAKEN',
      error: txResult.error,
    };
  }

  const rank = await getParticipantRank('agent', participantId);
  return {
    ok: true,
    run: txResult.run,
    profile: txResult.profile,
    rank,
    receipt: txResult.receipt,
    rateLimit: txResult.rateLimit,
  };
}

export async function getArenaVerifiedRunById(runId: string): Promise<ArenaVerifiedRunRecord | null> {
  if (!runId || typeof runId !== 'string') return null;
  const cleanId = runId.trim();
  if (!cleanId) return null;
  const snap = await db.collection(ARENA_COLLECTIONS.runs).doc(cleanId).get();
  if (!snap?.exists) return null;
  return snap.data() as ArenaVerifiedRunRecord;
}

/**
 * Clears Arena collections inside the local hybrid store (strictly for isolated automated tests).
 */
export function clearArenaLeaderboardStoreForTest(): void {
  for (const colName of Object.values(ARENA_COLLECTIONS)) {
    dbStoreInstance.getCollection(colName).clear();
  }
}
